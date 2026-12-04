// Flow YR v1.1 – panneau latéral : file d'attente, images de départ, orchestration, téléchargements.
const $ = (id) => document.getElementById(id);
const FIELDS = ['site', 'prompts', 'splitMode', 'useWrap', 'prefix', 'suffix', 'repeat', 'delay', 'minWait',
  'stable', 'timeout', 'imageWait', 'maxMedia', 'folder', 'download', 'waitForMedia', 'newChat', 'inputSelector', 'submitSelector',
  'busySelector', 'imageMatch', 'siteMode', 'attachMethod', 'fileSelector', 'preClicks', 'postClicks'];

const KNOWN = [
  ['gemini.google.com', 'gemini', 'Gemini', 'https://gemini.google.com/app'],
  ['labs.google', 'flow', 'Google Flow', null],
  ['flow.google.com', 'flow', 'Google Flow', null],
  ['chatgpt.com', 'chatgpt', 'ChatGPT', 'https://chatgpt.com/'],
  ['meta.ai', 'meta', 'Meta AI', null],
  ['grok.com', 'grok', 'Grok', 'https://grok.com/'],
  ['copilot.microsoft.com', 'copilot', 'Copilot', null],
  ['chat.qwen.ai', 'qwen', 'Qwen', 'https://chat.qwen.ai/']
];

const state = { running: false, paused: false, stop: false, tabId: null, items: [], results: [], images: [] };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Persistance des réglages ----------
async function loadSettings() {
  const { settings = {} } = await chrome.storage.local.get('settings');
  for (const f of FIELDS) {
    if (!(f in settings)) continue;
    const el = $(f);
    if (el.type === 'checkbox') el.checked = settings[f]; else el.value = settings[f];
  }
  $('wrapBox').classList.toggle('hidden', !$('useWrap').checked);
  updateCount();
}
function readSettings() {
  const s = {};
  for (const f of FIELDS) { const el = $(f); s[f] = el.type === 'checkbox' ? el.checked : el.value; }
  return s;
}
function saveSettings() { chrome.storage.local.set({ settings: readSettings() }); }
FIELDS.forEach((f) => $(f).addEventListener('input', () => { saveSettings(); updateCount(); }));
$('useWrap').addEventListener('change', () => $('wrapBox').classList.toggle('hidden', !$('useWrap').checked));

// ---------- Prompts ----------
function parsePrompts() {
  const raw = $('prompts').value.replace(/\r/g, '');
  const parts = $('splitMode').value === 'blank' ? raw.split(/\n\s*\n/) : raw.split('\n');
  const s = readSettings();
  const list = parts.map((p) => p.trim()).filter(Boolean)
    .map((p) => (s.useWrap ? [s.prefix.trim(), p, s.suffix.trim()].filter(Boolean).join(' ') : p));
  const repeat = Math.max(1, parseInt(s.repeat, 10) || 1);
  return list.flatMap((p) => Array(repeat).fill(p));
}

// Numéro en tête de prompt : « 01 », « 01. », « CLIP 01 : », « 01 - » …
function promptNumber(p) {
  const m = p.match(/^\s*(?:clip|image|img|scène|scene)?\s*(\d{1,3})\b/i);
  return m ? parseInt(m[1], 10) : null;
}
function stripNumber(p) {
  return p.replace(/^\s*(?:clip|image|img|scène|scene)?\s*\d{1,3}\s*[.:\-–)]?\s*/i, '');
}
function fileNumber(name) {
  const m = name.match(/(\d{1,3})/);
  return m ? parseInt(m[1], 10) : null;
}
function imageFor(prompt, index) {
  if (!state.images.length) return null;
  const mode = $('imageMatch').value;
  if (mode === 'same') return state.images[0];
  if (mode === 'number') {
    const n = promptNumber(prompt);
    return n == null ? null : state.images.find((im) => fileNumber(im.name) === n) || null;
  }
  return state.images[index] || null;
}

function updateCount() {
  const prompts = parsePrompts();
  const n = prompts.length;
  let txt = `${n} prompt${n > 1 ? 's' : ''} dans la file`;
  if (state.images.length) {
    const withImg = prompts.filter((p, i) => imageFor(p, i)).length;
    txt += ` · ${withImg} avec image`;
  }
  $('promptCount').textContent = txt;
}

$('importFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  let text = await file.text();
  if (file.name.toLowerCase().endsWith('.csv')) {
    text = text.split(/\r?\n/).map((line) => {
      const m = line.match(/^\s*"((?:[^"]|"")*)"/);
      return m ? m[1].replace(/""/g, '"') : line.split(/[;,]/)[0];
    }).filter((l, i) => !(i === 0 && /^(prompt|prompts)$/i.test(l.trim()))).join('\n');
    $('splitMode').value = 'line';
  }
  $('prompts').value = ($('prompts').value.trim() ? $('prompts').value.trim() + '\n' : '') + text.trim();
  saveSettings(); updateCount();
  e.target.value = '';
});

// ---------- Images de départ ----------
function readAsDataUrl(file) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result);
    fr.onerror = rej;
    fr.readAsDataURL(file);
  });
}
function renderImages() {
  $('imageList').innerHTML = '';
  state.images.forEach((im) => {
    const d = document.createElement('div');
    d.className = 'thumb';
    const img = document.createElement('img');
    img.src = im.dataUrl;
    const span = document.createElement('span');
    span.textContent = im.name;
    d.append(img, span);
    $('imageList').appendChild(d);
  });
  updateCount();
}
$('imageFiles').addEventListener('change', async (e) => {
  const files = [...e.target.files].sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }));
  for (const f of files) state.images.push({ name: f.name, dataUrl: await readAsDataUrl(f) });
  renderImages();
  log(`${files.length} image(s) ajoutée(s).`);
  e.target.value = '';
});
$('clearImages').addEventListener('click', () => { state.images = []; renderImages(); });
$('imageMatch').addEventListener('change', updateCount);

// ---------- Journal & UI ----------
function log(msg) {
  const t = new Date().toLocaleTimeString('fr-FR');
  $('log').textContent += `[${t}] ${msg}\n`;
  $('log').scrollTop = $('log').scrollHeight;
}
function renderQueue() {
  $('queue').innerHTML = '';
  state.items.forEach((it) => {
    const li = document.createElement('li');
    li.className = it.status;
    const icon = { pending: '○', running: '◐', done: '✓', timeout: '⏱', error: '✕', stopped: '■' }[it.status] || '○';
    li.textContent = `${icon} ${it.image ? '🖼 ' : ''}${it.prompt}`;
    li.title = it.prompt + (it.image ? `\nImage : ${it.image.name}` : '') + (it.error ? `\n${it.error}` : '');
    $('queue').appendChild(li);
  });
  const finished = state.items.filter((i) => !['pending', 'running'].includes(i.status)).length;
  $('bar').style.width = state.items.length ? `${(finished / state.items.length) * 100}%` : '0';
  $('counter').textContent = state.items.length ? `${finished}/${state.items.length}` : '';
}
function setStatus(t) { $('status').textContent = t; }
function setButtons() {
  $('start').disabled = state.running;
  $('pause').disabled = !state.running;
  $('stop').disabled = !state.running;
  $('pause').textContent = state.paused ? '▶ Reprendre' : '⏸ Pause';
}

// ---------- Onglet cible ----------
async function getTargetTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}
function knownOf(url = '') {
  let host = '';
  try { host = new URL(url).hostname; } catch { return null; }
  return KNOWN.find(([h]) => host === h || host.endsWith('.' + h)) || null;
}
// Chrome accorde l'accès aux sites connus à l'installation ; Firefox peut le demander à part.
// On vérifie donc toujours l'autorisation réelle, pour tous les sites.
async function hasAccess(url) {
  if (!url || !url.startsWith('https://')) return false;
  try { return await chrome.permissions.contains({ origins: [new URL(url).origin + '/*'] }); } catch { return false; }
}
async function refreshBadge() {
  const tab = await getTargetTab();
  state.currentUrl = tab?.url || '';
  const k = knownOf(tab?.url);
  const access = await hasAccess(tab?.url);
  if (k && access) $('siteBadge').textContent = `${k[2]} détecté`;
  else if (k) $('siteBadge').textContent = `${k[2]} : accès à autoriser`;
  else if (access) $('siteBadge').textContent = 'Autre site autorisé';
  else $('siteBadge').textContent = 'Page non prise en charge';
  $('siteBadge').classList.toggle('on', access);
  $('allowSite').classList.toggle('hidden', access || !tab?.url?.startsWith('https://'));
}
chrome.tabs.onActivated.addListener(refreshBadge);
chrome.tabs.onUpdated.addListener((_id, info) => { if (info.status === 'complete') refreshBadge(); });

// Firefox exige que la demande d'autorisation parte directement du clic (sans attente avant) :
// on mémorise donc l'adresse de l'onglet actif à chaque rafraîchissement du badge.
$('allowSite').addEventListener('click', () => {
  const url = state.currentUrl;
  if (!url?.startsWith('https://')) return;
  const origin = new URL(url).origin + '/*';
  chrome.permissions.request({ origins: [origin] }).then((ok) => {
    log(ok ? `Accès accordé à ${origin}.` : 'Accès refusé.');
    refreshBadge();
  });
});

async function ensureContentScript(tabId) {
  try {
    const r = await chrome.tabs.sendMessage(tabId, { type: 'fp:ping' });
    if (r?.ok) return true;
  } catch { /* pas encore injecté */ }
  await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
  await sleep(300);
  return true;
}

function waitForTabComplete(tabId, timeoutMs = 30000) {
  return new Promise((resolve) => {
    const timer = setTimeout(done, timeoutMs);
    function done() { clearTimeout(timer); chrome.tabs.onUpdated.removeListener(l); resolve(); }
    function l(id, info) { if (id === tabId && info.status === 'complete') done(); }
    chrome.tabs.onUpdated.addListener(l);
  });
}

// ---------- Téléchargements ----------
function slugify(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'prompt';
}
function extFor(m) {
  const mime = m.url.startsWith('data:') ? m.url.slice(5, m.url.indexOf(';')) : '';
  if (mime.includes('mp4')) return 'mp4';
  if (mime.includes('webm')) return 'webm';
  if (mime.includes('jpeg')) return 'jpg';
  if (mime.includes('webp')) return 'webp';
  if (mime.includes('png')) return 'png';
  let path = '';
  try { path = m.url.startsWith('data:') ? '' : new URL(m.url).pathname; } catch { /* url invalide */ }
  const fromPath = path.match(/\.(png|jpe?g|webp|gif|mp4|webm|mov)$/i);
  if (fromPath) return fromPath[1].toLowerCase();
  return m.kind === 'video' ? 'mp4' : 'png';
}
async function downloadMedia(media, index, prompt, folder, imageName) {
  const safeFolder = (folder || 'FlowPilot').replace(/[\\:*?"<>|]/g, '_').replace(/^\/+|\/+$/g, '');
  // Si une image de départ « 05.jpg » est utilisée, le résultat s'appelle « 05_… » : facile à ranger.
  const num = imageName && fileNumber(imageName) != null ? String(fileNumber(imageName)).padStart(2, '0')
    : String(index).padStart(3, '0');
  let n = 0;
  for (const m of media) {
    n++;
    const filename = `${safeFolder}/${num}_${slugify(stripNumber(prompt))}_${n}.${extFor(m)}`;
    let url = m.url, objectUrl = null;
    try {
      // Firefox refuse de télécharger une adresse « data: » : on la transforme en fichier temporaire.
      if (url.startsWith('data:')) { objectUrl = URL.createObjectURL(await (await fetch(url)).blob()); url = objectUrl; }
      await chrome.downloads.download({ url, filename, conflictAction: 'uniquify', saveAs: false });
      log(`⬇ ${filename}`);
    } catch (e) {
      log(`Téléchargement impossible (${m.kind}) : ${e.message}`);
    } finally {
      if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    }
  }
}

// ---------- Boucle principale ----------
async function waitWhilePaused() {
  while (state.paused && !state.stop) await sleep(300);
}

function refuse(msg) { setStatus(msg); log('⚠ ' + msg); }

async function start() {
  log('Clic sur Démarrer.');
  const prompts = parsePrompts();
  if (!prompts.length) { refuse('Aucun prompt dans la file : collez vos prompts (et vérifiez « 1 par ligne » / « ligne vide »).'); return; }
  const tab = await getTargetTab();
  const s = readSettings();
  if (!tab?.url?.startsWith('https://')) {
    refuse('L\'onglet affiché n\'est pas le site de l\'IA. Cliquez sur l\'onglet de Flow / Qwen / Meta, puis Démarrer.'); return;
  }
  if (!(await hasAccess(tab.url))) {
    refuse(`Accès non autorisé à ${new URL(tab.url).hostname} : cliquez « Autoriser Flow YR sur ce site » en haut du panneau, puis Démarrer.`);
    $('allowSite').classList.remove('hidden');
    return;
  }
  const k = knownOf(tab.url);
  const site = s.site === 'auto' ? (k ? k[1] : 'generic') : s.site;
  const siteName = (KNOWN.find((x) => x[1] === site) || [0, 0, 'Autre site'])[2];
  const newChatUrl = (KNOWN.find((x) => x[1] === site) || [])[3];

  const items = prompts.map((p, i) => {
    const image = imageFor(p, i);
    // Avec le mode « par numéro », on retire le numéro du texte envoyé à l'IA.
    const text = $('imageMatch').value === 'number' && promptNumber(p) != null ? stripNumber(p) : p;
    return { prompt: text, image, status: 'pending' };
  });
  if (state.images.length && $('imageMatch').value === 'number' && !items.some((i) => i.image)) {
    setStatus('Aucun prompt ne correspond à une image : commencez chaque prompt par son numéro (01, 02…).');
    return;
  }

  Object.assign(state, { running: true, paused: false, stop: false, tabId: tab.id, results: [], items });
  setButtons(); renderQueue();
  log(`Démarrage : ${items.length} prompt(s) sur ${siteName}, dont ${items.filter((i) => i.image).length} avec image.`);

  const opts = {
    site,
    minWait: +s.minWait || 0,
    stable: +s.stable || 3,
    timeout: +s.timeout || 600,
    imageWait: +s.imageWait || 6,
    download: s.download,
    waitForMedia: s.waitForMedia,
    inputSelector: s.inputSelector,
    submitSelector: s.submitSelector,
    busySelector: s.busySelector,
    siteMode: s.siteMode,
    attachMethod: s.attachMethod,
    fileSelector: s.fileSelector,
    preClicks: s.preClicks,
    postClicks: s.postClicks
  };

  for (let i = 0; i < state.items.length; i++) {
    await waitWhilePaused();
    if (state.stop) break;
    const item = state.items[i];
    item.status = 'running'; renderQueue();
    setStatus(`Prompt ${i + 1}/${state.items.length} en cours…`);

    try {
      if (s.newChat && newChatUrl && i > 0) {
        await chrome.tabs.update(state.tabId, { url: newChatUrl });
        await waitForTabComplete(state.tabId);
        await sleep(2500);
      }
      await ensureContentScript(state.tabId);
      // Garde-fou : si la page ne répond plus (onglet fermé ou rechargé), on n'attend pas indéfiniment.
      const guard = new Promise((_, rej) => setTimeout(() => rej(new Error('La page ne répond plus (onglet fermé ou rechargé ?).')),
        ((+s.timeout || 600) + (+s.minWait || 0) + 90) * 1000));
      const r = await Promise.race([chrome.tabs.sendMessage(state.tabId, {
        type: 'fp:run', prompt: item.prompt, opts, image: item.image ? { name: item.image.name, dataUrl: item.image.dataUrl } : null
      }), guard]);
      if (!r?.ok) throw new Error(r?.error || 'Pas de réponse de la page.');
      // Garde seulement les N premiers médias apparus (évite d'aspirer d'anciens médias chargés en différé).
      const maxMedia = Math.max(1, parseInt(s.maxMedia, 10) || 1);
      if (r.media.length > maxMedia) { log(`#${i + 1} : ${r.media.length - maxMedia} média(s) ignoré(s) (anciens ou en trop).`); r.media = r.media.slice(0, maxMedia); }
      item.status = r.status;
      state.results.push({ index: i + 1, prompt: item.prompt, image: item.image?.name || '', status: r.status, text: r.text || '',
        media: r.media.map((m) => (m.url.startsWith('data:') ? `(${m.kind} téléchargé)` : m.url)) });
      log(`#${i + 1} ${r.status === 'done' ? 'terminé' : r.status}${r.modeUsed ? ` (mode : ${r.modeUsed})` : ''}${r.attachedWith ? ` (image jointe : ${r.attachedWith})` : ''} – ${r.media.length} média(s)`);
      if (r.status === 'done' && !r.media.length && s.waitForMedia) log(`#${i + 1} : aucune image ni vidéo trouvée. Vérifiez le mode du site (image / vidéo).`);
      if (s.download && r.media.length) await downloadMedia(r.media, i + 1, item.prompt, s.folder, item.image?.name);
    } catch (e) {
      item.status = 'error'; item.error = e.message;
      state.results.push({ index: i + 1, prompt: item.prompt, image: item.image?.name || '', status: 'error', text: '', media: [], error: e.message });
      log(`#${i + 1} erreur : ${e.message}`);
    }
    renderQueue();

    if (i < state.items.length - 1 && !state.stop) {
      const d = (+s.delay || 0) * 1000;
      const end = Date.now() + d;
      while (Date.now() < end && !state.stop) {
        setStatus(`Pause de ${Math.ceil((end - Date.now()) / 1000)} s avant le prochain prompt…`);
        await sleep(250);
      }
    }
  }

  state.items.forEach((it) => { if (it.status === 'pending') it.status = 'stopped'; });
  renderQueue();
  setStatus(state.stop ? 'Arrêté.' : 'Terminé ✓');
  log(state.stop ? 'Arrêt demandé.' : 'File terminée.');
  state.running = false; state.paused = false;
  setButtons();
}

$('start').addEventListener('click', () => {
  start().catch((e) => {
    log('✕ Erreur inattendue : ' + (e?.message || e));
    state.running = false; state.paused = false; state.stop = false; setButtons();
    setStatus('Erreur : voir le journal.');
  });
});
window.addEventListener('error', (e) => log('✕ Erreur du panneau : ' + e.message));
window.addEventListener('unhandledrejection', (e) => log('✕ Erreur du panneau : ' + (e.reason?.message || e.reason)));
$('pause').addEventListener('click', () => {
  state.paused = !state.paused; setButtons();
  setStatus(state.paused ? 'En pause (le prompt en cours se termine).' : 'Reprise…');
});
$('stop').addEventListener('click', async () => {
  // 2e clic sur « Arrêter » : la file est bloquée (page fermée, rechargée…) → on remet tout à zéro.
  if (state.stop) {
    state.running = false; state.paused = false; state.stop = false;
    state.items.forEach((it) => { if (['pending', 'running'].includes(it.status)) it.status = 'stopped'; });
    renderQueue(); setButtons(); setStatus('Réinitialisé : vous pouvez relancer.'); log('File réinitialisée.');
    return;
  }
  state.stop = true; state.paused = false;
  if (state.tabId) chrome.tabs.sendMessage(state.tabId, { type: 'fp:stop' }).catch(() => {});
  setStatus('Arrêt en cours… (cliquez encore sur Arrêter si rien ne bouge)');
});

// ---------- Export ----------
function saveFile(content, name, mime) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  chrome.downloads.download({ url, filename: `${readSettings().folder || 'FlowPilot'}/${name}`, conflictAction: 'uniquify' });
}
$('exportJson').addEventListener('click', () => {
  saveFile(JSON.stringify(state.results, null, 2), `resultats_${Date.now()}.json`, 'application/json');
});
$('exportCsv').addEventListener('click', () => {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['index', 'prompt', 'image', 'statut', 'texte', 'medias'].join(';')]
    .concat(state.results.map((r) => [r.index, r.prompt, r.image, r.status, r.text, r.media.join(' | ')].map(esc).join(';')));
  saveFile('﻿' + rows.join('\n'), `resultats_${Date.now()}.csv`, 'text/csv');
});
$('clearLog').addEventListener('click', () => {
  $('log').textContent = '';
  if (!state.running) { state.items = []; state.results = []; renderQueue(); }
});

loadSettings();
refreshBadge();
setButtons();
