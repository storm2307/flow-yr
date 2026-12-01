// Flow Pilot – script injecté dans Gemini / Google Flow.
// Il reçoit un prompt du panneau latéral, le tape, lance la génération,
// attend la fin puis renvoie le texte et les médias nouvellement apparus.
(() => {
  if (window.__flowPilotLoaded) return;
  window.__flowPilotLoaded = true;

  const SITES = {
    gemini: {
      input: [
        'rich-textarea div[contenteditable="true"]',
        'div.ql-editor[contenteditable="true"]',
        'div[contenteditable="true"][role="textbox"]',
        'textarea'
      ],
      submit: [
        'button.send-button',
        'button[data-test-id="send-button"]',
        'button[aria-label*="Send" i]',
        'button[aria-label*="Envoyer" i]'
      ],
      submitIcons: ['send', 'arrow_upward'],
      busy: [
        'button[aria-label*="Stop" i]',
        'button[aria-label*="Arrêter" i]',
        'mat-icon[fonticon="stop"]',
        '.stop-icon'
      ],
      response: ['message-content', '.model-response-text', 'model-response']
    },
    flow: {
      input: [
        'textarea#PINHOLE_TEXT_AREA_ELEMENT_ID',
        'textarea',
        'div[contenteditable="true"]'
      ],
      submit: [
        'button[aria-label*="Create" i]',
        'button[aria-label*="Créer" i]',
        'button[aria-label*="Generate" i]',
        'button[aria-label*="Générer" i]',
        'button[aria-label*="Send" i]',
        'button[aria-label*="Envoyer" i]'
      ],
      submitIcons: ['arrow_forward', 'send', 'arrow_upward'],
      busy: ['[role="progressbar"]', '[aria-busy="true"]'],
      response: []
    }
  };

  let stopRequested = false;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function detectSite() {
    const h = location.hostname;
    if (h.includes('gemini.google.com')) return 'gemini';
    if (h.includes('labs.google')) return 'flow';
    return 'gemini';
  }

  function isVisible(el) {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  }

  function splitSelectors(custom) {
    return (custom || '').split('\n').map((s) => s.trim()).filter(Boolean);
  }

  function firstVisible(selectors) {
    for (const sel of selectors) {
      let list;
      try { list = document.querySelectorAll(sel); } catch { continue; }
      for (const el of list) if (isVisible(el)) return el;
    }
    return null;
  }

  function findInput(cfg, custom) {
    return firstVisible([...splitSelectors(custom), ...cfg.input]);
  }

  function findSubmit(cfg, custom, input) {
    const btn = firstVisible([...splitSelectors(custom), ...cfg.submit]);
    if (btn) return btn;
    // Repli : bouton dont l'icône Material porte un nom connu (ex. "arrow_forward").
    const buttons = [...document.querySelectorAll('button')].filter(isVisible);
    const byIcon = buttons.find((b) => {
      const t = (b.innerText || '').trim().toLowerCase();
      return cfg.submitIcons.some((n) => t === n || t.startsWith(n + '\n') || t.endsWith('\n' + n));
    });
    if (byIcon) return byIcon;
    // Dernier repli : bouton visible le plus proche de la zone de saisie.
    if (input) {
      const ir = input.getBoundingClientRect();
      let best = null, bestD = Infinity;
      for (const b of buttons) {
        const r = b.getBoundingClientRect();
        const d = Math.hypot(r.left - ir.right, r.top - ir.bottom);
        if (r.left >= ir.left && d < bestD && d < 200) { best = b; bestD = d; }
      }
      return best;
    }
    return null;
  }

  function isBusy(cfg, custom) {
    if (firstVisible([...splitSelectors(custom), ...cfg.busy])) return true;
    // Indicateur de progression textuel type "42%" (Google Flow).
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n, count = 0;
    while ((n = walker.nextNode()) && count < 5000) {
      count++;
      const t = n.nodeValue.trim();
      if (/^\d{1,2}\s?%$/.test(t) && isVisible(n.parentElement)) return true;
    }
    return false;
  }

  async function setText(el, text) {
    el.focus();
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(el, text);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      // contenteditable (Gemini) : on remplace le contenu via execCommand pour
      // que l'éditeur de la page détecte la saisie.
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(el);
      sel.removeAllRanges();
      sel.addRange(range);
      document.execCommand('delete');
      const ok = document.execCommand('insertText', false, text);
      if (!ok || !el.innerText.trim()) {
        el.textContent = text;
        el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
      }
    }
    await sleep(400);
  }

  function pressEnter(el) {
    const opts = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
    el.dispatchEvent(new KeyboardEvent('keydown', opts));
    el.dispatchEvent(new KeyboardEvent('keypress', opts));
    el.dispatchEvent(new KeyboardEvent('keyup', opts));
  }

  function mediaSnapshot() {
    const set = new Set();
    document.querySelectorAll('img').forEach((img) => {
      if (img.src && img.naturalWidth >= 256 && img.naturalHeight >= 256) set.add(img.src);
    });
    document.querySelectorAll('video').forEach((v) => {
      const src = v.currentSrc || v.src || v.querySelector('source')?.src;
      if (src) set.add(src);
    });
    return set;
  }

  function newMedia(before) {
    const out = [];
    const seen = new Set();
    document.querySelectorAll('img').forEach((img) => {
      if (img.src && img.naturalWidth >= 256 && img.naturalHeight >= 256 && !before.has(img.src) && !seen.has(img.src)) {
        seen.add(img.src); out.push({ url: img.src, kind: 'image' });
      }
    });
    document.querySelectorAll('video').forEach((v) => {
      const src = v.currentSrc || v.src || v.querySelector('source')?.src;
      if (src && !before.has(src) && !seen.has(src)) { seen.add(src); out.push({ url: src, kind: 'video' }); }
    });
    return out;
  }

  function lastResponseText(cfg) {
    for (const sel of cfg.response) {
      const list = document.querySelectorAll(sel);
      if (list.length) return list[list.length - 1].innerText.trim();
    }
    return '';
  }

  async function toDataUrl(url) {
    const blob = await (await fetch(url)).blob();
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(fr.result);
      fr.onerror = rej;
      fr.readAsDataURL(blob);
    });
  }

  async function waitForCompletion(cfg, opts, before) {
    const start = Date.now();
    let lastMutation = Date.now();
    const obs = new MutationObserver(() => { lastMutation = Date.now(); });
    obs.observe(document.body, { subtree: true, childList: true, characterData: true });
    try {
      await sleep(opts.minWait * 1000);
      while (true) {
        if (stopRequested) return { stopped: true };
        if (Date.now() - start > opts.timeout * 1000) return { timedOut: true };
        const busy = isBusy(cfg, opts.busySelector);
        const quiet = Date.now() - lastMutation > opts.stable * 1000;
        const mediaOk = !opts.waitForMedia || newMedia(before).length > 0;
        if (!busy && quiet && mediaOk) return { timedOut: false };
        await sleep(700);
      }
    } finally {
      obs.disconnect();
    }
  }

  async function runPrompt(prompt, opts) {
    stopRequested = false;
    const site = opts.site === 'auto' ? detectSite() : opts.site;
    const cfg = SITES[site];

    const input = findInput(cfg, opts.inputSelector);
    if (!input) throw new Error("Zone de saisie introuvable. Ouvrez la bonne page ou renseignez un sélecteur dans les réglages avancés.");

    const before = mediaSnapshot();
    await setText(input, prompt);

    const btn = findSubmit(cfg, opts.submitSelector, input);
    if (btn && !btn.disabled) {
      btn.click();
    } else {
      pressEnter(input);
    }

    const wait = await waitForCompletion(cfg, opts, before);
    if (wait.stopped) return { status: 'stopped' };

    let media = newMedia(before);
    if (opts.download) {
      media = await Promise.all(media.map(async (m) => {
        if (m.url.startsWith('blob:')) {
          try { return { ...m, url: await toDataUrl(m.url) }; } catch { return m; }
        }
        return m;
      }));
    }
    return {
      status: wait.timedOut ? 'timeout' : 'done',
      site,
      text: lastResponseText(cfg),
      media
    };
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === 'fp:ping') {
      sendResponse({ ok: true, site: detectSite() });
      return;
    }
    if (msg.type === 'fp:stop') {
      stopRequested = true;
      sendResponse({ ok: true });
      return;
    }
    if (msg.type === 'fp:run') {
      runPrompt(msg.prompt, msg.opts)
        .then((r) => sendResponse({ ok: true, ...r }))
        .catch((e) => sendResponse({ ok: false, error: e.message || String(e) }));
      return true; // réponse asynchrone
    }
  });
})();
