// Flow Pilot – panneau latéral : file d'attente, orchestration, téléchargements.
const $ = (id) => document.getElementById(id);
const FIELDS = ['site', 'prompts', 'splitMode', 'useWrap', 'prefix', 'suffix', 'repeat', 'delay', 'minWait',
  'stable', 'timeout', 'folder', 'download', 'waitForMedia', 'newChat', 'inputSelector', 'submitSelector', 'busySelector'];

const state = { running: false, paused: false, stop: false, tabId: null, items: [], results: [] };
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
function updateCount() {
  const n = parsePrompts().length;
  $('promptCount').textContent = `${n} prompt${n > 1 ? 's' : ''} dans la file`;
}

$('importFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  let text = await file.text();
  if (file.name.toLowerCase().endsWith('.csv')) {
    // On prend la 1re colonne de chaque ligne (en gérant les guillemets simples).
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
    li.textContent = `${icon} ${it.prompt}`;
    li.title = it.prompt + (it.error ? `\n${it.error}` : '');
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
function siteOfUrl(url = '') {
  if (url.includes('gemini.google.com')) return 'gemini';
  if (url.includes('labs.google')) return 'flow';
  return null;
}
async function refreshBadge() {
  const tab = await getTargetTab();
  const site = siteOfUrl(tab?.url);
  $('siteBadge').textContent = site === 'gemini' ? 'Gemini détecté' : site === 'flow' ? 'Google Flow détecté' : 'Page non prise en charge';
  $('siteBadge').classList.toggle('on', !!site);
}
chrome.tabs.onActivated.addListener(refreshBadge);
chrome.tabs.onUpdated.addListener((_id, info) => { if (info.status === 'complete') refreshBadge(); });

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
  const path = m.url.startsWith('data:') ? '' : new URL(m.url).pathname;
  const fromPath = path.match(/\.(png|jpe?g|webp|gif|mp4|webm|mov)$/i);
  if (fromPath) return fromPath[1].toLowerCase();
  return m.kind === 'video' ? 'mp4' : 'png';
}
async function downloadMedia(media, index, prompt, folder) {
  const safeFolder = (folder || 'FlowPilot').replace(/[\\:*?"<>|]/g, '_').replace(/^\/+|\/+$/g, '');
  let n = 0;
  for (const m of media) {
    n++;
    const filename = `${safeFolder}/${String(index).padStart(3, '0')}_${slugify(prompt)}_${n}.${extFor(m)}`;
    try {
      await chrome.downloads.download({ url: m.url, filename, conflictAction: 'uniquify', saveAs: false });
      log(`⬇ ${filename}`);
    } catch (e) {
      log(`Téléchargement impossible (${m.kind}) : ${e.message}`);
    }
  }
}

// ---------- Boucle principale ----------
async function waitWhilePaused() {
  while (state.paused && !state.stop) await sleep(300);
}

async function start() {
  const prompts = parsePrompts();
  if (!prompts.length) { setStatus('Ajoutez au moins un prompt.'); return; }
  const tab = await getTargetTab();
  const s = readSettings();
  const site = s.site === 'auto' ? siteOfUrl(tab?.url) : s.site;
  if (!site || !siteOfUrl(tab?.url)) {
    setStatus('Ouvrez Gemini ou Google Flow dans l\'onglet actif.');
    return;
  }

  Object.assign(state, { running: true, paused: false, stop: false, tabId: tab.id, results: [],
    items: prompts.map((p) => ({ prompt: p, status: 'pending' })) });
  setButtons(); renderQueue();
  log(`Démarrage : ${prompts.length} prompt(s) sur ${site === 'gemini' ? 'Gemini' : 'Google Flow'}.`);

  const opts = {
    site,
    minWait: +s.minWait || 0,
    stable: +s.stable || 3,
    timeout: +s.timeout || 600,
    download: s.download,
    waitForMedia: s.waitForMedia,
    inputSelector: s.inputSelector,
    submitSelector: s.submitSelector,
    busySelector: s.busySelector
  };

  for (let i = 0; i < state.items.length; i++) {
    await waitWhilePaused();
    if (state.stop) break;
    const item = state.items[i];
    item.status = 'running'; renderQueue();
    setStatus(`Prompt ${i + 1}/${state.items.length} en cours…`);

    try {
      if (s.newChat && site === 'gemini' && i > 0) {
        await chrome.tabs.update(state.tabId, { url: 'https://gemini.google.com/app' });
        await waitForTabComplete(state.tabId);
        await sleep(2500);
      }
      await ensureContentScript(state.tabId);
      const r = await chrome.tabs.sendMessage(state.tabId, { type: 'fp:run', prompt: item.prompt, opts });
      if (!r?.ok) throw new Error(r?.error || 'Pas de réponse de la page.');
      item.status = r.status;
      state.results.push({ index: i + 1, prompt: item.prompt, status: r.status, text: r.text || '',
        media: r.media.map((m) => (m.url.startsWith('data:') ? `(${m.kind} téléchargé)` : m.url)) });
      log(`#${i + 1} ${r.status === 'done' ? 'terminé' : r.status} – ${r.media.length} média(s)`);
      if (s.download && r.media.length) await downloadMedia(r.media, i + 1, item.prompt, s.folder);
    } catch (e) {
      item.status = 'error'; item.error = e.message;
      state.results.push({ index: i + 1, prompt: item.prompt, status: 'error', text: '', media: [], error: e.message });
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

$('start').addEventListener('click', start);
$('pause').addEventListener('click', () => {
  state.paused = !state.paused; setButtons();
  setStatus(state.paused ? 'En pause (le prompt en cours se termine).' : 'Reprise…');
});
$('stop').addEventListener('click', async () => {
  state.stop = true; state.paused = false;
  if (state.tabId) chrome.tabs.sendMessage(state.tabId, { type: 'fp:stop' }).catch(() => {});
  setStatus('Arrêt en cours…');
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
  const rows = [['index', 'prompt', 'statut', 'texte', 'medias'].join(';')]
    .concat(state.results.map((r) => [r.index, r.prompt, r.status, r.text, r.media.join(' | ')].map(esc).join(';')));
  saveFile('﻿' + rows.join('\n'), `resultats_${Date.now()}.csv`, 'text/csv');
});
$('clearLog').addEventListener('click', () => {
  $('log').textContent = '';
  if (!state.running) { state.items = []; state.results = []; renderQueue(); }
});

loadSettings();
refreshBadge();
setButtons();
