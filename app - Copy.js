// =====================================================================
//  DÉ(V)AULT — aplikasi utama (berjalan di browser)
//  Anda tidak perlu mengubah file ini untuk pemasangan biasa.
// =====================================================================

import { parseEpub, parseMobi, zipFiles, risRecord, risType } from '/formats.js';
import { cite, toHtml, toPlain, sortBiblio, STYLES } from '/cite.js';
import { mindMapEditor, mapFromText, mapToMarkdown, mapToOpml, mapToSvg, mapToPng, newMap } from '/mindmap.js';

const SUPABASE_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
const PDFJS_CDN = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';
const PDFJS_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
const BUCKET = 'books';

const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const THEME_COLORS = ['#1b2b4b', '#5b7fb3', '#2f5d7c', '#7a9cc6', '#3b4f8a', '#4f86a8', '#26466e', '#8aa7cf'];
const KINDS = ['buku', 'artikel', 'bab buku', 'tesis/disertasi', 'sumber primer', 'lainnya'];
const KIND_LABEL = { buku: 'Buku', artikel: 'Artikel jurnal', 'bab buku': 'Bab buku (book chapter)', 'tesis/disertasi': 'Tesis / disertasi', 'sumber primer': 'Sumber primer', lainnya: 'Lainnya' };
const kindLabel = (k) => KIND_LABEL[k] || k || 'Bacaan';
// Daftar bab hanya untuk jenis "buku".
const isBook = (b) => (b?.kind || 'buku') === 'buku';
// Label kolom identitas yang menyesuaikan jenis bacaan
function metaLabel(k, kind) {
  if (k === 'container') return kind === 'artikel' ? 'Nama jurnal' : kind === 'bab buku' ? 'Judul buku induk' : 'Jurnal / buku induk';
  if (k === 'editor') return kind === 'bab buku' ? 'Editor buku induk' : 'Editor';
  if (k === 'pages') return kind === 'artikel' || kind === 'bab buku' ? 'Halaman (mis. 23–45)' : 'Halaman';
  if (k === 'volume') return kind === 'artikel' ? 'Volume / nomor' : 'Volume / jilid';
  return (META_FIELDS.find(([x]) => x === k) || [k, k])[1];
}
const READING = { belum: 'Belum dibaca', sedang: 'Sedang dibaca', selesai: 'Selesai' };
const CH_STATUS = { belum: 'Belum dibaca', sedang: 'Sedang dibaca', selesai: 'Selesai' };
const CH_NOTE_FIELDS = [['summary', 'Isi bab (tentang apa)'], ['argument', 'Argumen'], ['critique', 'Kritik saya'], ['quotes', 'Kutipan penting'], ['notes', 'Catatan lain']];
const FILE_ACCEPT = '.pdf,.epub,.mobi,.azw,.prc,.txt,.md,application/pdf,application/epub+zip,text/plain,text/markdown';
// Identitas lengkap bacaan (disimpan di kolom books.meta)
const META_FIELDS = [
  ['editor', 'Editor'], ['translator', 'Penerjemah'], ['publisher', 'Penerbit'], ['place', 'Kota terbit'],
  ['edition', 'Edisi / cetakan'], ['container', 'Jurnal / buku induk'], ['volume', 'Volume / nomor'],
  ['pages', 'Halaman'], ['identifier', 'ISBN / DOI'], ['language', 'Bahasa'], ['url', 'Tautan (URL)'],
];
const PRIORITY = { rendah: 'Rendah', sedang: 'Sedang', tinggi: 'Tinggi' };
const TASK_STATUS = { belum: 'Belum mulai', proses: 'Dikerjakan', selesai: 'Selesai' };
const TARGET_STATUS = { aktif: 'Aktif', tercapai: 'Tercapai', ditunda: 'Ditunda' };

const NAV = [
  ['beranda', 'Beranda', '⌂'],
  ['jadwal', 'Jadwal & Target', '◷'],
  ['tugas', 'Tugas', '✓'],
  ['jam', 'Jam Belajar', '⏱'],
  ['perpustakaan', 'Perpustakaan', '❏'],
  ['kutipan', 'Bank Kutipan', '❝'],
  ['kosakata', 'Kosakata', 'Aa'],
  ['cari', 'Cari Isi', '⌕'],
  ['kerangka', 'Kerangka Berpikir', '✎'],
  ['diskusi', 'Diskusi', '❝'],
  ['pengaturan', 'Pengaturan', '⚙'],
];

const TABLES = {
  themes: 'themes', books: 'books', tasks: 'tasks', slots: 'schedule_slots',
  sessions: 'study_sessions', targets: 'targets', frameworks: 'frameworks', conversations: 'conversations',
  chapters: 'chapters', study_kinds: 'study_kinds', study_logs: 'study_logs',
  quotes: 'quotes', vocab: 'vocab', book_links: 'book_links',
};

let sb = null;
let CFG = {};
// Fitur diskusi hanya muncul bila ANTHROPIC_API_KEY diisi di Vercel.
const AI = () => Boolean(CFG.aiConfigured);
const S = {
  user: null,
  themes: [], books: [], tasks: [], slots: [], sessions: [], targets: [], frameworks: [], conversations: [], chapters: [], chOpen: new Set(), chExpand: new Set(), quotes: [], vocab: [], book_links: [], libTab: 'rak', mapAll: false, mapFocus: null, study_kinds: [], study_logs: [], studyPrefs: null, studyMode: null,
  msgs: {}, schemaMissing: [], fwTab: 'teks',
  view: 'beranda', bookId: null, frameworkId: null, convId: null,
  libTheme: 'all', libSearch: '', libStatus: 'all', libKind: 'all',
  taskFilter: 'aktif', searchQuery: '', searchScope: 'all', jadwalTab: 'mingguan', calMonth: firstOfMonth(new Date()),
  sending: false,
};

// ---------------------------------------------------------------------
//  Utilitas tampilan
// ---------------------------------------------------------------------
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  // Arah teks otomatis (Arab kanan-ke-kiri, Latin kiri-ke-kanan) untuk semua kolom isian
  if (tag === 'textarea' || (tag === 'input' && (!props || !props.type || ['text', 'search'].includes(props.type)))) el.dir = 'auto';
  let deferredValue;
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value') deferredValue = v;
      else if (k === 'checked') el.checked = true;
      else if (k === 'selected') el.selected = true;
      else if (k === 'disabled') el.disabled = true;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  appendKids(el, kids);
  if (deferredValue !== undefined) el.value = deferredValue;
  return el;
}
function appendKids(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}
const $ = (sel, root = document) => root.querySelector(sel);
function setKids(el, ...kids) { el.replaceChildren(); appendKids(el, kids); }

function toast(msg, kind = '') {
  const t = h('div', { class: `toast ${kind}` }, msg);
  $('#toasts').append(t);
  setTimeout(() => t.remove(), kind === 'bad' ? 7000 : 3200);
}

function errMsg(e) {
  const m = e?.message || String(e);
  if (/column .* does not exist|Could not find the '.*' column/i.test(m)) return 'Kolom database untuk fitur baru belum ada. Jalankan ulang file supabase.sql di Supabase (aman dijalankan ulang), lalu muat ulang halaman.';
  if (/relation .* does not exist|Could not find the table/i.test(m)) return 'Tabel database belum dibuat. Jalankan file supabase.sql di Supabase (lihat PANDUAN).';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Koneksi gagal. Periksa internet, atau proyek Supabase sedang di-pause.';
  if (/JWT|token/i.test(m) && /expired|invalid/i.test(m)) return 'Sesi login habis. Silakan muat ulang halaman dan login lagi.';
  return m;
}
async function run(fn, okMsg) {
  try {
    const r = await fn();
    if (okMsg) toast(okMsg, 'ok');
    return r;
  } catch (e) {
    console.error(e);
    toast(errMsg(e), 'bad');
    return undefined;
  }
}

function openModal(title, body, actions = [], opts = {}) {
  const actionsEl = h('div', { class: 'actions' });
  const box = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, h('h2', null, title), body, actionsEl);
  const ov = h('div', { class: 'overlay' }, box);
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape' && !opts.locked) close(); };
  document.addEventListener('keydown', onKey);
  let downOnOverlay = false;
  ov.addEventListener('mousedown', (e) => { downOnOverlay = e.target === ov; });
  ov.addEventListener('click', (e) => { if (e.target === ov && downOnOverlay && !opts.locked) close(); });
  for (const a of actions) {
    const b = h('button', { class: `btn ${a.kind || ''} ${a.left ? 'left' : ''}`, type: 'button' }, a.label);
    b.addEventListener('click', async () => {
      if (!a.onClick) return close();
      b.disabled = true;
      try {
        const keepOpen = await a.onClick();
        if (keepOpen !== true) close();
      } catch (e) {
        console.error(e);
        toast(errMsg(e), 'bad');
      } finally { b.disabled = false; }
    });
    actionsEl.append(b);
  }
  document.body.append(ov);
  const first = box.querySelector('input:not([type=checkbox]):not([type=color]), textarea, select');
  if (first && !opts.noFocus) setTimeout(() => first.focus(), 30);
  return { close, box };
}
function confirmDialog(message, okLabel = 'Hapus') {
  return new Promise((resolve) => {
    let answered = false;
    const m = openModal('Konfirmasi', h('p', { style: { whiteSpace: 'pre-line' } }, message), [
      { label: 'Batal', onClick: () => { answered = true; resolve(false); } },
      { label: okLabel, kind: 'primary', onClick: () => { answered = true; resolve(true); } },
    ], { noFocus: true });
    const obs = new MutationObserver(() => { if (!document.body.contains(m.box)) { obs.disconnect(); if (!answered) resolve(false); } });
    obs.observe(document.body, { childList: true });
  });
}
function progressModal(title) {
  const text = h('p', { class: 'muted' }, 'Memulai…');
  const bar = h('div');
  bar.style.width = '0%';
  const m = openModal(title, h('div', { class: 'stack' }, text, h('div', { class: 'progress' }, bar),
    h('p', { class: 'small muted' }, 'Jangan tutup tab ini sampai selesai.')), [], { locked: true, noFocus: true });
  return {
    set(msg, frac) { text.textContent = msg; if (frac != null) bar.style.width = `${Math.round(frac * 100)}%`; },
    close: m.close,
  };
}

function field(label, input, hint) {
  return h('label', { class: 'field' }, h('span', null, label), input, hint ? h('span', { class: 'hint' }, hint) : null);
}
function selectEl(options, value, props = {}) {
  return h('select', { ...props, value: value ?? '' },
    Object.entries(options).map(([v, l]) => h('option', { value: v }, l)));
}
function debounce(fn, ms) {
  let t;
  const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  d.cancel = () => clearTimeout(t);
  return d;
}


// ---------------------------------------------------------------------
//  Ikon & ilustrasi (SVG statis buatan sendiri; tidak memuat data pengguna)
// ---------------------------------------------------------------------
const NAVY = '#1b2b4b';
const ICON = {
  beranda: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  jadwal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  tugas: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>',
  perpustakaan: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  cari: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  kerangka: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  diskusi: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  pengaturan: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  kutipan: '<path d="M6 17c-1.7 0-3-1.3-3-3 0-3 2-6 5-7l.5 1C6.8 9 6 10.5 6 11.5c1.7 0 3 1.3 3 2.8S7.7 17 6 17zm10 0c-1.7 0-3-1.3-3-3 0-3 2-6 5-7l.5 1c-1.7 1-2.5 2.5-2.5 3.5 1.7 0 3 1.3 3 2.8S17.7 17 16 17z"/>',
  kosakata: '<path d="M4 19 8.5 6h1L14 19M5.6 15h6.8"/><path d="M15 12.5c.6-1 1.6-1.5 2.8-1.5 1.8 0 3 1 3 2.8V19m0-3.5c-.6-.4-1.4-.6-2.4-.6-1.7 0-3 .8-3 2.1 0 1.2 1 2 2.4 2 1.4 0 2.6-.8 3-2"/>',
  jam: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9.5 2h5M12 2v3"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  left: '<path d="M15 18l-6-6 6-6"/>',
  right: '<path d="M9 18l6-6-6-6"/>',
};
function iconSvg(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name] || ''}</svg>`;
}
function art(markup, cls, tag = 'div') {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  el.innerHTML = markup; // hanya SVG statis dari file ini
  return el;
}
// ---------- Kecerahan bertahap (0 = terang penuh, 100 = gelap penuh) ----------
function getTone() {
  const v = Number(document.documentElement.dataset.tone);
  return Number.isFinite(v) && document.documentElement.dataset.tone !== undefined ? v : (document.documentElement.dataset.theme === 'dark' ? 100 : 0);
}
function applyTone(t) {
  t = Math.max(0, Math.min(100, Math.round(Number(t) || 0)));
  const r = document.documentElement;
  r.dataset.tone = String(t);
  r.dataset.theme = t >= 50 ? 'dark' : 'light';
  r.style.setProperty('--dim', t < 50 ? (t / 50).toFixed(3) : '0');
  r.style.setProperty('--lift', t >= 50 ? ((100 - t) / 50).toFixed(3) : '0');
  return t;
}
function syncTone(el) {
  const t = getTone();
  const r = el.querySelector('input[type=range]');
  if (r && Number(r.value) !== t) r.value = String(t);
  const l = el.querySelector('.tone-val');
  if (l) l.textContent = `${t}%`;
  el.title = `Kecerahan halaman: ${t}% ke arah gelap`;
}
function setTone(t, save = true) {
  t = applyTone(t);
  if (save) { try { localStorage.setItem('devault-tone', String(t)); localStorage.setItem('devault-theme', t >= 50 ? 'dark' : 'light'); } catch { /* abaikan */ } }
  document.querySelectorAll('.tone-ctl').forEach(syncTone);
  window.dispatchEvent(new CustomEvent('devault-tone', { detail: t }));
}
function setTheme(t) { setTone(t === 'dark' ? 100 : 0); }
function toneControl(cls = '') {
  const range = h('input', { type: 'range', min: '0', max: '100', step: '1', value: String(getTone()), 'aria-label': 'Kecerahan halaman: 0 = terang penuh, 100 = gelap penuh', oninput: (e) => setTone(Number(e.target.value)) });
  const el = h('div', { class: `tone-ctl ${cls}` },
    h('button', { type: 'button', class: 'tone-ico', title: 'Terang penuh', onclick: () => setTone(0) }, art(iconSvg('sun'), null, 'span')),
    range,
    h('button', { type: 'button', class: 'tone-ico', title: 'Gelap penuh', onclick: () => setTone(100) }, art(iconSvg('moon'), null, 'span')),
    h('span', { class: 'tone-val' }));
  syncTone(el);
  return el;
}
function bookShadowOn() { return document.documentElement.dataset.bookshadow !== 'off'; }
function setBookShadow(on) {
  document.documentElement.dataset.bookshadow = on ? 'on' : 'off';
  try { localStorage.setItem('devault-bookshadow', on ? 'on' : 'off'); } catch { /* abaikan */ }
  document.querySelectorAll('.bookshadow-cb').forEach((cb) => { cb.checked = on; });
}
function bookShadowToggle() {
  return h('label', { class: 'row small bs-toggle' },
    h('input', { type: 'checkbox', class: 'bookshadow-cb', checked: bookShadowOn(), onchange: (e) => setBookShadow(e.target.checked) }),
    'Bayangan pada gambar buku');
}
// Tombol tampilan yang selalu ada di pojok kanan bawah setiap halaman
function toneFab() {
  const pop = h('div', { class: 'tone-pop hidden' },
    h('div', { class: 'tp-title' }, 'Kecerahan halaman'),
    toneControl(),
    h('p', { class: 'small muted', style: { margin: '.2rem 0 .5rem' } }, '0% = terang penuh · 100% = gelap penuh'),
    bookShadowToggle());
  const btn = h('button', { class: 'tone-fab', type: 'button', title: 'Atur kecerahan & tampilan', 'aria-label': 'Atur kecerahan & tampilan',
    onclick: (e) => { e.stopPropagation(); pop.classList.toggle('hidden'); } }, art(iconSvg('moon'), null, 'span'));
  document.addEventListener('click', (e) => { if (!pop.classList.contains('hidden') && !pop.contains(e.target) && e.target !== btn) pop.classList.add('hidden'); });
  return h('div', { class: 'tone-fab-wrap' }, pop, btn);
}

const ART = {
  // Bingkai layar masuk: garis luar bersudut lekuk + garis dalam persegi
  vaultFrame: `<svg viewBox="0 0 820 528" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M46 14H774A32 32 0 0 0 806 46V482A32 32 0 0 0 774 514H46A32 32 0 0 0 14 482V46A32 32 0 0 0 46 14Z" fill="none" stroke="#e6eef8" stroke-width="2.4"/>
    <rect x="27" y="27" width="766" height="474" fill="none" stroke="#e6eef8" stroke-width="2.4"/></svg>`,
  stack: `<svg viewBox="0 0 160 112" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect x="16" y="84" width="128" height="20" rx="4" fill="#cddcef"/><rect x="118" y="88" width="20" height="12" rx="2" fill="#fdfcf8"/>
    <rect x="28" y="65" width="106" height="19" rx="4" fill="#5b7fb3"/><rect x="108" y="69" width="20" height="11" rx="2" fill="#fdfcf8"/>
    <path d="M86 84h10v13l-5-4-5 4Z" fill="#e8c46a"/>
    <rect x="22" y="49" width="114" height="16" rx="4" fill="#e6eef8"/><rect x="110" y="52" width="20" height="10" rx="2" fill="#fdfcf8" stroke="#cddcef"/>
    <path d="M80 47C66 37 50 35 34 37V13C50 11 66 13 80 23Z" fill="#fdfcf8" stroke="#cddcef" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M80 47C94 37 110 35 126 37V13C110 11 94 13 80 23Z" fill="#fdfcf8" stroke="#cddcef" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M42 21c13-2 22 0 31 5M42 28c13-2 22 0 31 5M87 26c9-5 18-7 31-5M87 33c9-5 18-7 31-5" stroke="#8fb0d6" stroke-width="1.2" fill="none" stroke-linecap="round"/></svg>`,
};
function stackHeroSvg() {
  // Warna memakai variabel CSS (--st-*) agar serasi di mode terang & gelap.
  const books = [
    { w: 176, h: 30, x: 12, c: 'a', r: 'b' },
    { w: 160, h: 26, x: 26, c: 'b', r: null },
    { w: 170, h: 28, x: 8, c: 'c', r: 'page' },
    { w: 150, h: 24, x: 30, c: 'd', r: null },
    { w: 166, h: 28, x: 16, c: 'e', r: 'gold' },
    { w: 154, h: 24, x: 24, c: 'f', r: null },
    { w: 140, h: 26, x: 34, c: 'a', r: 'b' },
  ];
  const fill = (k) => (k === 'page' ? 'fill:#fdfcf8' : k === 'gold' ? 'fill:#e8c46a' : `fill:var(--st-${k})`);
  const st = 'stroke:var(--st-stroke)';
  let y = 252;
  let out = '<ellipse cx="100" cy="255" rx="94" ry="6" style="fill:var(--st-shadow)"/>';
  for (const b of books) {
    y -= b.h;
    const light = ['b', 'd', 'f'].includes(b.c);
    out += `<rect x="${b.x}" y="${y}" width="${b.w}" height="${b.h}" rx="7" style="${fill(b.c)};${st};stroke-width:1.6"/>`
      + `<rect x="${b.x + b.w - 26}" y="${y + 4}" width="19" height="${b.h - 8}" rx="3" style="fill:#fdfcf8;${st};stroke-width:1"/>`
      + `<path d="M${b.x + b.w - 24} ${y + b.h / 2}h15" style="stroke:#cddcef;stroke-width:1"/>`
      + `<rect x="${b.x + 16}" y="${y + b.h / 2 - 4}" width="${Math.round(b.w * 0.36)}" height="8" rx="4" style="fill:${light ? '#10234a' : '#fdfcf8'};opacity:${light ? 0.16 : 0.3}"/>`;
    if (b.r) out += `<path d="M${b.x + Math.round(b.w * 0.56)} ${y + b.h - 3}h12v21l-6-5-6 5Z" style="${fill(b.r)};${st};stroke-width:1.2;stroke-linejoin:round"/>`;
  }
  out += `<g transform="translate(54 ${y - 42})" style="${st};stroke-width:1.6;stroke-linejoin:round">
    <path d="M50 40C38 33 22 32 6 34V6C22 4 38 6 50 13Z" style="fill:#fdfcf8"/>
    <path d="M50 40C62 33 78 32 94 34V6C78 4 62 6 50 13Z" style="fill:#fdfcf8"/>
    <path d="M13 13c11-2 20 0 30 4M13 20c11-2 20 0 30 4M13 27c11-2 20 0 30 4M57 17c10-4 19-6 30-4M57 24c10-4 19-6 30-4" style="stroke:#8fb0d6;stroke-width:1.3;fill:none;stroke-linecap:round"/></g>`;
  return `<svg viewBox="0 0 200 262" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${out}</svg>`;
}
function safeColor(c) { return /^#[0-9a-f]{6}$/i.test(c || '') ? c : NAVY; }
function shade(hex, pct) {
  const n = parseInt(safeColor(hex).slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * (1 + pct / 100))));
  const r = f(n >> 16); const g = f((n >> 8) & 255); const b = f(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
function isLight(hex) {
  const n = parseInt(safeColor(hex).slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) > 170;
}
function miniBookSvg(color) {
  const c = safeColor(color);
  return `<svg viewBox="0 0 40 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect x="6" y="4" width="28" height="38" rx="3.5" fill="${c}" stroke="${NAVY}" stroke-width="1.2"/>
    <rect x="6.6" y="4.6" width="5" height="36.8" rx="2" fill="#000" opacity=".16"/>
    <rect x="9" y="37" width="23" height="5" rx="1.5" fill="#fdfcf8" stroke="${NAVY}" stroke-width=".8"/>
    <rect x="15" y="11" width="14" height="7" rx="1.5" fill="#fff" opacity=".85"/>
    <path d="M25 40v8l2.5-2 2.5 2v-8z" fill="#e8c46a"/></svg>`;
}
function allBooksSvg() {
  return `<svg viewBox="0 0 40 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect x="3" y="12" width="10" height="32" rx="2" fill="#1b2b4b"/><rect x="14" y="6" width="11" height="38" rx="2" fill="#8fb0d6" stroke="#1b2b4b" stroke-width="1"/>
    <rect x="26" y="14" width="10" height="30" rx="2" fill="#cddcef" stroke="#1b2b4b" stroke-width="1"/>
    <path d="M4 18h8M15 12h9M27 20h8M4 38h8M15 38h9M27 38h8" stroke="#fdfcf8" stroke-width="1.2" opacity=".8"/><rect x="1" y="44" width="38" height="3" rx="1.5" fill="#1b2b4b"/></svg>`;
}

// ---------- Sampul buku (gambar dari PDF/unggahan, atau sampul buatan) ----------
const RIBBON = { belum: '#cddcef', sedang: '#e8c46a', selesai: '#8fd1b6' };
function bookColor(b) { return safeColor(theme((b.theme_ids || []).find((id) => theme(id)))?.color); }
function fallbackCover(b) {
  const c = bookColor(b);
  return h('div', { class: `cover-fb ${isLight(c) ? 'light' : ''}` },
    h('div', { class: 'ct' }, b.title),
    h('div', null, h('div', { class: 'orn' }), h('div', { class: 'ca' }, b.author || kindLabel(b.kind).replace(/ \(.*\)$/, ''))));
}
function book3d(b, onclick) {
  const c = bookColor(b);
  const face = h('div', { class: 'face', style: { background: `linear-gradient(160deg, ${c} 0%, ${shade(c, -22)} 100%)` } });
  if (b.cover_path) {
    const img = h('img', { alt: `Sampul ${b.title}`, loading: 'lazy' });
    let failed = false;
    face.append(img);
    loadCover(img, b.cover_path, () => { if (failed) return; failed = true; img.remove(); face.append(fallbackCover(b)); });
  } else {
    face.append(fallbackCover(b));
  }
  return h('div', { class: 'book3d', onclick, title: `${b.title} — ${READING[b.reading_status] || ''}` },
    h('div', { class: 'board', style: { background: shade(c, -35) } }),
    h('div', { class: 'pages' }),
    face,
    h('div', { class: 'ribbon', style: { background: RIBBON[b.reading_status] || RIBBON.belum } }));
}
const coverCache = new Map();
let coverQueue = new Map();
let coverTimer = null;
function loadCover(img, path, onFail) {
  const hit = coverCache.get(path);
  if (hit && Date.now() - hit.t < 45 * 60 * 1000) { img.onerror = onFail; img.src = hit.url; return; }
  if (!coverQueue.has(path)) coverQueue.set(path, []);
  coverQueue.get(path).push({ img, onFail });
  if (!coverTimer) coverTimer = setTimeout(flushCovers, 0);
}
async function flushCovers() {
  const q = coverQueue;
  coverQueue = new Map();
  coverTimer = null;
  try {
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrls([...q.keys()], 3600);
    if (error) throw error;
    for (const item of data || []) {
      const waiters = q.get(item.path) || [];
      q.delete(item.path);
      if (item.signedUrl) {
        coverCache.set(item.path, { url: item.signedUrl, t: Date.now() });
        waiters.forEach((w) => { w.img.onerror = w.onFail; w.img.src = item.signedUrl; });
      } else waiters.forEach((w) => w.onFail());
    }
  } catch (e) { console.warn('Sampul gagal dimuat', e); }
  q.forEach((ws) => ws.forEach((w) => w.onFail()));
}

// ---------------------------------------------------------------------
//  Tanggal & waktu
// ---------------------------------------------------------------------
function pad(n) { return String(n).padStart(2, '0'); }
function dateKey(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function todayKey() { return dateKey(new Date()); }
function firstOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
function parseDateKey(k) { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); }
function fmtDate(d) {
  if (!d) return '';
  const x = typeof d === 'string' && d.length === 10 ? parseDateKey(d) : new Date(d);
  return x.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}
function fmtDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const hasTime = d.getHours() !== 23 || d.getMinutes() !== 59;
  return d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
    + (hasTime ? `, ${pad(d.getHours())}.${pad(d.getMinutes())}` : '');
}
function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${dateKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function hm(t) { return t ? String(t).slice(0, 5) : ''; }
function timeRange(o) { return o.start_time ? `${hm(o.start_time)}${o.end_time ? `–${hm(o.end_time)}` : ''}` : ''; }
function byTime(a, b) { return (a.start_time || '99').localeCompare(b.start_time || '99'); }
function byDue(a, b) {
  if (!a.due_at && !b.due_at) return 0;
  if (!a.due_at) return 1;
  if (!b.due_at) return -1;
  return new Date(a.due_at) - new Date(b.due_at);
}
function dueBadge(task) {
  if (!task.due_at) return h('span', { class: 'badge' }, 'tanpa deadline');
  if (task.status === 'selesai') return h('span', { class: 'badge ok' }, 'selesai');
  const due = new Date(task.due_at);
  const now = new Date();
  const days = Math.round((parseDateKey(dateKey(due)) - parseDateKey(dateKey(now))) / 86400000);
  if (due < now) return h('span', { class: 'badge bad' }, days === 0 ? 'lewat hari ini' : `terlambat ${-days} hari`);
  if (days === 0) return h('span', { class: 'badge bad' }, 'hari ini');
  if (days === 1) return h('span', { class: 'badge warn' }, 'besok');
  if (days <= 7) return h('span', { class: 'badge warn' }, `${days} hari lagi`);
  return h('span', { class: 'badge' }, `${days} hari lagi`);
}
function emptyToNull(v) { return v === '' || v == null ? null : v; }

// ---------------------------------------------------------------------
//  Data
// ---------------------------------------------------------------------
// Fitur baru butuh tabel/kolom baru. Bila supabase.sql belum dijalankan ulang, aplikasi tetap jalan
// dan hanya fitur barunya yang dinonaktifkan sambil menampilkan pemberitahuan.
async function probeSchema() {
  const checks = [['books', 'books', 'file_kind,file_link'], ['frameworks', 'frameworks', 'mindmap'], ['chapters', 'chapters', 'id'],
    ['study', 'study_logs', 'id,plan_seconds'], ['study', 'study_kinds', 'id'], ['study', 'study_prefs', 'user_id'],
    ['research', 'quotes', 'id'], ['research', 'vocab', 'id,box,due'], ['research', 'book_links', 'id']];
  const missing = [];
  await Promise.all(checks.map(async ([key, table, cols]) => {
    const { error } = await sb.from(table).select(cols).limit(1);
    if (error) missing.push(key);
  }));
  S.schemaMissing = [...new Set(missing)];
}
const hasSchema = (key) => !S.schemaMissing.includes(key);
async function loadAll() {
  await probeSchema();
  await Promise.all(Object.entries(TABLES).map(async ([key, table]) => {
    if (key === 'chapters' && !hasSchema('chapters')) { S.chapters = []; return; }
    if (key.startsWith('study_') && !hasSchema('study')) { S[key] = []; return; }
    if (['quotes', 'vocab', 'book_links'].includes(key) && !hasSchema('research')) { S[key] = []; return; }
    const { data, error } = await sb.from(table).select('*').order('created_at', { ascending: true });
    if (error) throw error;
    S[key] = data || [];
  }));
}
function schemaNotice() {
  if (!S.schemaMissing.length) return null;
  const names = { books: 'file e-book & tautan Drive', frameworks: 'peta pikiran', chapters: 'daftar bab', study: 'Jam Belajar', research: 'Bank Kutipan, Kosakata & tautan antarbacaan' };
  return h('div', { class: 'notice', style: { marginBottom: '1rem' } },
    h('strong', null, 'Database perlu diperbarui. '),
    `Fitur ${S.schemaMissing.map((k) => names[k]).join(', ')} belum aktif. Buka Supabase → SQL Editor, tempel isi file supabase.sql yang baru, klik Run, lalu muat ulang halaman ini. Data lama tidak terhapus.`);
}
async function upsert(key, row) {
  const table = TABLES[key];
  if (row.id) {
    const { id, user_id, created_at, ...rest } = row; // eslint-disable-line no-unused-vars
    const { data, error } = await sb.from(table).update(rest).eq('id', id).select().single();
    if (error) throw error;
    const i = S[key].findIndex((x) => x.id === id);
    if (i >= 0) S[key][i] = data; else S[key].push(data);
    return data;
  }
  const { data, error } = await sb.from(table).insert(row).select().single();
  if (error) throw error;
  S[key].push(data);
  return data;
}
async function patch(key, id, fields) { return upsert(key, { id, ...fields }); }
async function removeRow(key, id) {
  const { error } = await sb.from(TABLES[key]).delete().eq('id', id);
  if (error) throw error;
  S[key] = S[key].filter((x) => x.id !== id);
}
const theme = (id) => S.themes.find((t) => t.id === id);
const book = (id) => S.books.find((b) => b.id === id);

// Simpan otomatis: satu penyimpanan tertunda per kunci (mis. catatan buku, catatan tiap bab),
// semuanya dipaksa selesai saat pindah halaman.
const pendingJobs = new Map();
function scheduleSave(fn, indicator, key = 'main') {
  if (indicator) indicator.textContent = 'Belum tersimpan…';
  const prev = pendingJobs.get(key);
  if (prev) clearTimeout(prev.timer);
  const job = {
    fn, indicator,
    run: async () => {
      if (pendingJobs.get(key) === job) pendingJobs.delete(key);
      if (indicator) indicator.textContent = 'Menyimpan…';
      try { await fn(); if (indicator) indicator.textContent = `Tersimpan ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`; } catch (e) { if (indicator) indicator.textContent = 'Gagal menyimpan!'; toast(errMsg(e), 'bad'); }
    },
  };
  job.timer = setTimeout(job.run, 1200);
  pendingJobs.set(key, job);
}
async function flushSave() {
  const jobs = [...pendingJobs.values()];
  jobs.forEach((j) => clearTimeout(j.timer));
  for (const j of jobs) await j.run();
}
function cancelSaves() { pendingJobs.forEach((j) => clearTimeout(j.timer)); pendingJobs.clear(); }
window.addEventListener('beforeunload', (e) => { if (pendingJobs.size) { pendingJobs.forEach((j) => j.run()); e.preventDefault(); e.returnValue = ''; } });

// ---------------------------------------------------------------------
//  Navigasi
// ---------------------------------------------------------------------
function hashFor() {
  if (S.view === 'perpustakaan' && S.bookId) return `#buku/${S.bookId}`;
  if (S.view === 'kerangka' && S.frameworkId) return `#kerangka/${S.frameworkId}`;
  if (S.view === 'diskusi' && S.convId) return `#diskusi/${S.convId}`;
  return `#${S.view}`;
}
function applyHash() {
  const [v, id] = location.hash.replace(/^#/, '').split('/');
  S.bookId = null;
  if (v === 'buku') { S.view = 'perpustakaan'; S.bookId = id || null; return; }
  if (NAV.some((n) => n[0] === v)) S.view = v; else S.view = 'beranda';
  if (v === 'kerangka') S.frameworkId = id || S.frameworkId;
  if (v === 'diskusi') { if (!AI()) { S.view = 'beranda'; return; } S.convId = id || S.convId; }
}
async function go(view, params = {}) {
  await flushSave();
  S.view = view;
  if (view === 'perpustakaan') S.bookId = params.bookId ?? null;
  if ('frameworkId' in params) S.frameworkId = params.frameworkId;
  if ('convId' in params) S.convId = params.convId;
  const hsh = hashFor();
  if (location.hash !== hsh) history.pushState(null, '', hsh);
  renderMain();
  window.scrollTo(0, 0);
}
window.addEventListener('popstate', async () => { if (!S.user) return; await flushSave(); applyHash(); renderMain(); });

// Menu samping bisa disembunyikan agar halaman tengah memenuhi layar (diingat di perangkat ini).
function navHidden() { try { return localStorage.getItem('devault-nav') === 'hidden'; } catch { return false; } }
function setNavHidden(hide) {
  try { localStorage.setItem('devault-nav', hide ? 'hidden' : 'shown'); } catch { /* abaikan */ }
  document.querySelector('.shell')?.classList.toggle('nav-hidden', hide);
  window.dispatchEvent(new Event('resize')); // agar peta pikiran dsb. menyesuaikan lebar
}
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === '\\' && document.querySelector('.shell')) { e.preventDefault(); setNavHidden(!navHidden()); }
});
function renderShell() {
  const app = $('#app');
  app.replaceChildren(
    h('button', { class: 'nav-show', type: 'button', title: 'Tampilkan menu (Ctrl+\\)', 'aria-label': 'Tampilkan menu', onclick: () => setNavHidden(false) }, '☰', h('span', null, 'Menu')),
    h('div', { class: `shell ${navHidden() ? 'nav-hidden' : ''}` },
      h('nav', { class: 'nav', id: 'nav' }),
      h('main', { class: 'main', id: 'main' })),
    toneFab(),
  );
  renderNav();
  renderMain();
}
// Kartu kecil di bawah menu: bisa dibuka-tutup, pilihannya diingat di perangkat ini.
function vaultCard() {
  let open = true;
  try { open = localStorage.getItem('devault-vcard') !== 'closed'; } catch { /* abaikan */ }
  const body = h('div', { class: 'vc-body' },
    h('div', { class: 'vc-cap' }, 'neatly laid · gently made'),
    toneControl('on-dark'),
    h('button', { class: 'vc-link', onclick: showLanding }, 'Tampilan depan'));
  const card = h('div', { class: `vault-card ${open ? '' : 'closed'}` });
  const head = h('button', {
    class: 'vc-head', type: 'button', 'aria-expanded': String(open), title: open ? 'Tutup' : 'Buka',
    onclick: () => {
      const now = card.classList.toggle('closed');
      head.setAttribute('aria-expanded', String(!now));
      head.title = now ? 'Buka' : 'Tutup';
      try { localStorage.setItem('devault-vcard', now ? 'closed' : 'open'); } catch { /* abaikan */ }
    },
  }, h('span', null, 'Tampilan'), h('span', { class: 'vc-chev', 'aria-hidden': 'true' }, '▾'));
  setKids(card, head, body);
  return card;
}
function renderNav() {
  const nav = $('#nav');
  if (!nav) return;
  setKids(nav,
    h('div', { class: 'brand-row' },
      h('button', { class: 'brand', title: 'Kembali ke tampilan depan', onclick: showLanding }, 'DÉ(V)AULT', h('small', null, 'a quiet vault of words')),
      h('button', { class: 'nav-hide', type: 'button', title: 'Sembunyikan menu — layar penuh (Ctrl+\\)', 'aria-label': 'Sembunyikan menu', onclick: () => setNavHidden(true) }, '«')),
    h('div', { class: 'brand-rule' }),
    NAV.filter(([id]) => id !== 'diskusi' || AI()).map(([id, label]) => h('button', {
      class: `nav-item ${S.view === id ? 'active' : ''}`,
      onclick: () => go(id, id === 'perpustakaan' ? { bookId: null } : {}),
    }, art(iconSvg(id), 'ico', 'span'), label)),
    h('div', { class: 'spacer' }),
    toneControl('mobile-toggle'),
    vaultCard(),
    h('div', { class: 'who' }, S.user?.email || ''),
  );
}
function renderMain() {
  renderNav();
  const main = $('#main');
  if (!main) return;
  const views = {
    beranda: viewBeranda, jadwal: viewJadwal, tugas: viewTugas, perpustakaan: viewPerpustakaan,
    cari: viewCari, jam: viewJam, kutipan: viewKutipan, kosakata: viewKosakata, kerangka: viewKerangka, diskusi: AI() ? viewDiskusi : viewBeranda, pengaturan: viewPengaturan,
  };
  let content;
  try { content = (views[S.view] || viewBeranda)(); } catch (e) { console.error(e); content = h('div', { class: 'notice bad' }, `Terjadi kesalahan tampilan: ${e.message}`); }
  setKids(main, ['beranda', 'pengaturan'].includes(S.view) ? schemaNotice() : null, S.view === 'beranda' ? installBanner() : null, content);
  renderMiniTimer();
  studyTick();
}

// ---------------------------------------------------------------------
//  BERANDA
// ---------------------------------------------------------------------
function relDue(t) {
  if (!t.due_at) return 'tanpa deadline';
  const due = new Date(t.due_at);
  const now = new Date();
  const days = Math.round((parseDateKey(dateKey(due)) - parseDateKey(dateKey(now))) / 86400000);
  if (due < now) return days === 0 ? 'lewat hari ini' : `terlambat ${-days} hari`;
  if (days === 0) return 'hari ini';
  if (days === 1) return 'besok';
  return `${days} hari lagi`;
}
function catRow(onPick, activeId) {
  const counts = {};
  for (const b of S.books) for (const id of b.theme_ids || []) counts[id] = (counts[id] || 0) + 1;
  const cat = (id, label, svg, n) => h('button', { class: `cat ${activeId === id ? 'active' : ''}`, onclick: () => onPick(id), title: `${label} (${n} bacaan)` },
    art(svg, 'ci'), h('span', { class: 'cl' }, label));
  const noTheme = S.books.filter((b) => !(b.theme_ids || []).some((id) => theme(id))).length;
  return h('div', { class: 'cats' },
    cat('all', 'Semua', allBooksSvg(), S.books.length),
    S.themes.map((t) => cat(t.id, t.name, miniBookSvg(t.color), counts[t.id] || 0)),
    noTheme ? cat('none', 'Tanpa isu', miniBookSvg('#eaf1f9'), noTheme) : null,
    h('button', { class: 'cat add', onclick: () => themeModal(null), title: 'Buat isu baru' }, h('div', { class: 'ci' }, '+'), h('span', { class: 'cl' }, 'Isu baru')));
}
function bookTile(b) {
  const open = () => go('perpustakaan', { bookId: b.id });
  return h('div', { class: 'book-tile' },
    book3d(b, open),
    h('div', { class: 'book-meta' },
      h('div', { class: 'bt', onclick: open, style: { cursor: 'pointer' } }, b.title),
      h('div', { class: 'ba' }, [b.author, b.year].filter(Boolean).join(' · ') || kindLabel(b.kind))));
}
function viewBeranda() {
  const now = new Date();
  const dow = now.getDay();
  const tk = todayKey();
  const todayItems = [
    ...S.slots.filter((s) => s.day_of_week === dow).map((s) => ({ time: s.start_time, label: s.activity })),
    ...S.sessions.filter((s) => s.date === tk && !s.done).map((s) => ({ time: s.start_time, label: s.title })),
  ].sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  const openTasks = S.tasks.filter((t) => t.status !== 'selesai').sort(byDue);
  const activeTargets = S.targets.filter((t) => t.status === 'aktif').sort((a, b) => String(a.due_date || '9').localeCompare(String(b.due_date || '9')));

  const q = h('input', { type: 'search', placeholder: 'Cari judul atau penulis di perpustakaan…', onkeydown: (e) => { if (e.key === 'Enter') doFind(); } });
  const doFind = () => { S.libSearch = q.value.trim(); S.libTheme = 'all'; go('perpustakaan', { bookId: null }); };

  const tile = (ic, title, lines, onclick) => h('div', { class: 'tile', onclick },
    art(iconSvg(ic), 'ic'), h('div', null, h('div', { class: 't' }, title), lines.map((l) => h('div', { class: 'd' }, l))));

  const shelfBooks = [...S.books].sort((a, b) => ((a.reading_status === 'sedang' ? 0 : 1) - (b.reading_status === 'sedang' ? 0 : 1))
    || (new Date(b.updated_at) - new Date(a.updated_at))).slice(0, 14);
  const row = h('div', { class: 'shelf-row' }, shelfBooks.map(bookTile));

  return [
    h('div', { class: 'topbar' },
      h('div', { class: 'search-pill' }, art(iconSvg('cari'), null, 'span'), q,
        h('button', { class: 'btn gradient', onclick: doFind }, 'cari')),
      h('button', { class: 'btn round primary', title: 'Tambah bacaan', onclick: () => bookModal(null) }, art(iconSvg('plus'), null, 'span'))),

    h('section', { class: 'welcome' },
      h('div', { class: 'cypress-art', 'aria-hidden': 'true' }),
      art(stackHeroSvg(), 'stack-art'),
      h('div', null,
        h('div', { class: 'eyebrow' }, `DÉ(V)AULT · ${now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`),
        h('h1', null, 'Welcome here!'),
        h('p', { class: 'lead' }, h('strong', null, 'Devi Aulia Utami’s'), ' quiet vault of words neatly laid, thoughts gently made, and reflections kept from fade.'),
        h('div', { class: 'row' },
          h('button', { class: 'btn primary', onclick: () => go('perpustakaan', { bookId: null }) }, 'Buka perpustakaan'),
          h('button', { class: 'btn', onclick: () => go('kerangka') }, 'Kerangka berpikir'))),
      h('div', { class: 'agenda' },
        tile('tugas', 'Deadline terdekat',
          openTasks.length ? openTasks.slice(0, 2).map((t) => `${t.title} — ${relDue(t)}`) : ['Tidak ada tugas aktif.'],
          () => go('tugas')),
        tile('jadwal', `Hari ini (${DAYS[dow]})`,
          todayItems.length ? todayItems.slice(0, 2).map((x) => `${hm(x.time) ? `${hm(x.time)} · ` : ''}${x.label}`) : ['Tidak ada jadwal hari ini.'],
          () => { S.jadwalTab = 'mingguan'; go('jadwal'); }),
        tile('target', 'Target belajar',
          activeTargets.length ? activeTargets.slice(0, 2).map((t) => `${t.title} — ${t.progress}%`) : ['Belum ada target aktif.'],
          () => { S.jadwalTab = 'target'; go('jadwal'); }))),

    statsRow(),
    studyHomeCard(),
    h('div', { class: 'section-head' }, h('h2', null, 'Isu'),
      h('button', { class: 'btn small', onclick: () => go('perpustakaan', { bookId: null }) }, 'Kelola')),
    catRow((id) => { S.libTheme = id; S.libSearch = ''; go('perpustakaan', { bookId: null }); }, null),

    h('div', { class: 'section-head' }, h('h2', null, 'Rak bacaan'),
      h('div', { class: 'row' },
        h('button', { class: 'btn small', onclick: () => go('perpustakaan', { bookId: null }) }, 'Lihat semua'),
        h('button', { class: 'btn round small', title: 'Geser kiri', onclick: () => row.scrollBy({ left: -340 }) }, art(iconSvg('left'), null, 'span')),
        h('button', { class: 'btn round small', title: 'Geser kanan', onclick: () => row.scrollBy({ left: 340 }) }, art(iconSvg('right'), null, 'span')))),
    shelfBooks.length ? row : h('div', { class: 'empty' }, 'Rak masih kosong. Klik tombol + di atas untuk menambah bacaan pertama.'),
  ];
}

// ---------------------------------------------------------------------
//  JADWAL & TARGET
// ---------------------------------------------------------------------
function viewJadwal() {
  const tabs = [['mingguan', 'Jadwal mingguan'], ['kalender', 'Kalender'], ['target', 'Target belajar']];
  let body;
  if (S.jadwalTab === 'kalender') body = viewKalender();
  else if (S.jadwalTab === 'target') body = viewTarget();
  else body = viewMingguan();
  return [
    h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Jadwal & Target'),
      h('p', { class: 'muted' }, 'Jadwal mingguan berulang, kalender sesi & deadline, dan target belajar.'))),
    h('div', { class: 'tabs' }, tabs.map(([id, l]) => h('button', { class: S.jadwalTab === id ? 'active' : '', onclick: () => { S.jadwalTab = id; renderMain(); } }, l))),
    body,
  ];
}

function viewMingguan() {
  const today = new Date().getDay();
  return [
    h('p', { class: 'small muted' }, 'Klik + untuk menambah slot pada hari itu. Klik slot untuk mengubah atau menghapus.'),
    h('div', { class: 'week' }, WEEK_ORDER.map((d) => h('div', { class: `day-col ${d === today ? 'today' : ''}` },
      h('h4', null, DAYS[d], h('button', { class: 'btn small ghost', title: 'Tambah slot', onclick: () => slotModal({ day_of_week: d }) }, '+')),
      S.slots.filter((s) => s.day_of_week === d).sort(byTime).map((s) => h('div', { class: 'slot', onclick: () => slotModal(s) },
        h('div', { class: 'time' }, timeRange(s)),
        h('div', null, s.activity),
        s.target ? h('div', { class: 'small muted' }, `Target: ${s.target}`) : null))))),
  ];
}
function slotModal(slot) {
  const day = selectEl(Object.fromEntries(WEEK_ORDER.map((d) => [d, DAYS[d]])), String(slot.day_of_week ?? 1));
  const start = h('input', { type: 'time', value: hm(slot.start_time) || '08:00' });
  const end = h('input', { type: 'time', value: hm(slot.end_time) });
  const act = h('input', { type: 'text', value: slot.activity || '', placeholder: 'mis. Membaca literatur dekolonialisasi' });
  const tgt = h('input', { type: 'text', value: slot.target || '', placeholder: 'mis. 2 bab / 40 halaman / 1 ringkasan' });
  const actions = [
    { label: 'Batal' },
    {
      label: 'Simpan', kind: 'primary', onClick: async () => {
        if (!act.value.trim()) { toast('Isi nama kegiatan dulu.', 'bad'); return true; }
        await upsert('slots', { id: slot.id, day_of_week: Number(day.value), start_time: start.value || '08:00', end_time: emptyToNull(end.value), activity: act.value.trim(), target: tgt.value.trim() });
        renderMain();
      },
    },
  ];
  if (slot.id) actions.unshift({ label: 'Hapus', kind: 'danger', left: true, onClick: async () => { if (await confirmDialog('Hapus slot jadwal ini?')) { await removeRow('slots', slot.id); renderMain(); } } });
  openModal(slot.id ? 'Ubah slot jadwal' : 'Slot jadwal baru', h('div', { class: 'stack' },
    field('Hari', day), h('div', { class: 'row' }, field('Mulai', start), field('Selesai', end)),
    field('Kegiatan', act), field('Target sesi', tgt, 'Opsional: apa yang ingin dicapai di sesi ini.')), actions);
}

function eventsByDay() {
  const map = {};
  const add = (k, ev) => { (map[k] ||= []).push(ev); };
  for (const t of S.tasks) if (t.due_at) add(dateKey(new Date(t.due_at)), { type: 'task', item: t, label: t.title });
  for (const s of S.sessions) add(s.date, { type: 'session', item: s, label: `${hm(s.start_time) ? `${hm(s.start_time)} ` : ''}${s.title}` });
  for (const t of S.targets) if (t.due_date) add(t.due_date, { type: 'target', item: t, label: `🎯 ${t.title}` });
  return map;
}
function viewKalender() {
  const m = S.calMonth;
  const start = new Date(m.getFullYear(), m.getMonth(), 1 - ((m.getDay() + 6) % 7));
  const map = eventsByDay();
  const tk = todayKey();
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const k = dateKey(d);
    const evs = map[k] || [];
    cells.push(h('div', { class: `cell ${d.getMonth() !== m.getMonth() ? 'other' : ''} ${k === tk ? 'today' : ''}`, onclick: () => dayModal(k) },
      h('div', { class: 'num' }, d.getDate()),
      evs.slice(0, 4).map((e) => h('div', { class: `ev ${e.type} ${(e.item.status === 'selesai' || e.item.done) ? 'done' : ''}`, title: e.label }, e.label)),
      evs.length > 4 ? h('div', { class: 'small muted' }, `+${evs.length - 4} lagi`) : null));
  }
  const shift = (n) => { S.calMonth = new Date(m.getFullYear(), m.getMonth() + n, 1); renderMain(); };
  return [
    h('div', { class: 'row between', style: { marginBottom: '.7rem' } },
      h('div', { class: 'row' },
        h('button', { class: 'btn small', onclick: () => shift(-1) }, '‹'),
        h('h2', { style: { margin: 0 } }, `${MONTHS[m.getMonth()]} ${m.getFullYear()}`),
        h('button', { class: 'btn small', onclick: () => shift(1) }, '›'),
        h('button', { class: 'btn small ghost', onclick: () => { S.calMonth = firstOfMonth(new Date()); renderMain(); } }, 'Hari ini')),
      h('div', { class: 'row small' },
        h('span', { class: 'ev task' }, 'deadline tugas'), h('span', { class: 'ev session' }, 'sesi belajar'), h('span', { class: 'ev target' }, 'target'))),
    h('div', { class: 'cal-head' }, WEEK_ORDER.map((d) => h('div', null, DAYS[d].slice(0, 3)))),
    h('div', { class: 'cal' }, cells),
  ];
}
function dayModal(k) {
  const evs = eventsByDay()[k] || [];
  let modal;
  const body = h('div', { class: 'stack' },
    evs.length ? h('div', { class: 'list' }, evs.map((e) => h('div', { class: 'item' },
      h('span', { class: `ev ${e.type}` }, e.type === 'task' ? 'tugas' : e.type === 'session' ? 'sesi' : 'target'),
      h('div', { class: 'grow' }, e.label),
      h('button', {
        class: 'btn small', onclick: () => {
          modal.close();
          if (e.type === 'task') taskModal(e.item);
          else if (e.type === 'session') sessionModal(e.item);
          else targetModal(e.item);
        },
      }, 'Buka'))))
      : h('p', { class: 'muted' }, 'Belum ada apa pun di tanggal ini.'));
  modal = openModal(fmtDate(k), body, [
    { label: '+ Tugas dengan deadline ini', left: true, onClick: () => { taskModal({ due_at: new Date(`${k}T23:59`).toISOString() }); } },
    { label: '+ Sesi belajar', kind: 'primary', onClick: () => { sessionModal({ date: k }); } },
  ], { noFocus: true });
}
function sessionModal(s) {
  const date = h('input', { type: 'date', value: s.date || todayKey() });
  const start = h('input', { type: 'time', value: hm(s.start_time) });
  const end = h('input', { type: 'time', value: hm(s.end_time) });
  const title = h('input', { type: 'text', value: s.title || '', placeholder: 'mis. Membaca Angelika Neuwirth, bab 3' });
  const notes = h('textarea', { placeholder: 'Catatan / target sesi' });
  notes.value = s.notes || '';
  const done = h('input', { type: 'checkbox', checked: !!s.done });
  const actions = [
    { label: 'Batal' },
    {
      label: 'Simpan', kind: 'primary', onClick: async () => {
        if (!title.value.trim() || !date.value) { toast('Isi judul dan tanggal.', 'bad'); return true; }
        await upsert('sessions', { id: s.id, date: date.value, start_time: emptyToNull(start.value), end_time: emptyToNull(end.value), title: title.value.trim(), notes: notes.value, done: done.checked });
        renderMain();
      },
    },
  ];
  if (s.id) actions.unshift({ label: 'Hapus', kind: 'danger', left: true, onClick: async () => { if (await confirmDialog('Hapus sesi belajar ini?')) { await removeRow('sessions', s.id); renderMain(); } } });
  openModal(s.id ? 'Ubah sesi belajar' : 'Sesi belajar baru', h('div', { class: 'stack' },
    field('Judul', title), field('Tanggal', date), h('div', { class: 'row' }, field('Mulai', start), field('Selesai', end)),
    field('Catatan', notes), h('label', { class: 'row' }, done, 'Sudah dilaksanakan')), actions);
}

function viewTarget() {
  const order = { aktif: 0, ditunda: 1, tercapai: 2 };
  const list = [...S.targets].sort((a, b) => (order[a.status] - order[b.status]) || String(a.due_date || '9').localeCompare(String(b.due_date || '9')));
  return [
    h('div', { class: 'row between', style: { marginBottom: '.8rem' } },
      h('p', { class: 'small muted', style: { margin: 0 } }, 'Target jangka menengah, mis. "Menyelesaikan literatur review bab 2" atau "Membaca 6 karya tentang Qur\'an & late antiquity".'),
      h('button', { class: 'btn primary', onclick: () => targetModal({}) }, '+ Target baru')),
    list.length ? h('div', { class: 'grid two' }, list.map((t) => h('div', { class: 'card', style: { cursor: 'pointer' }, onclick: () => targetModal(t) },
      h('div', { class: 'row between' }, h('h3', { style: { margin: 0 } }, t.title),
        h('span', { class: `badge ${t.status === 'tercapai' ? 'ok' : t.status === 'ditunda' ? 'warn' : ''}` }, TARGET_STATUS[t.status] || t.status)),
      t.description ? h('p', { class: 'small muted', style: { marginTop: '.4rem' } }, t.description) : null,
      h('div', { class: 'progress', style: { margin: '.5rem 0 .3rem' } }, h('div', { style: { width: `${t.progress}%` } })),
      h('div', { class: 'small muted' }, `${t.progress}% ${t.due_date ? `· tenggat ${fmtDate(t.due_date)}` : ''}`))))
      : h('div', { class: 'empty' }, 'Belum ada target.'),
  ];
}
function targetModal(t) {
  const title = h('input', { type: 'text', value: t.title || '' });
  const desc = h('textarea', { placeholder: 'Ukuran keberhasilan, langkah-langkah, bacaan terkait…' });
  desc.value = t.description || '';
  const due = h('input', { type: 'date', value: t.due_date || '' });
  const progLabel = h('span', null, `${t.progress ?? 0}%`);
  const prog = h('input', { type: 'range', min: '0', max: '100', step: '5', value: String(t.progress ?? 0), oninput: () => { progLabel.textContent = `${prog.value}%`; } });
  const status = selectEl(TARGET_STATUS, t.status || 'aktif');
  const actions = [
    { label: 'Batal' },
    {
      label: 'Simpan', kind: 'primary', onClick: async () => {
        if (!title.value.trim()) { toast('Isi judul target.', 'bad'); return true; }
        await upsert('targets', { id: t.id, title: title.value.trim(), description: desc.value, due_date: emptyToNull(due.value), progress: Number(prog.value), status: status.value });
        renderMain();
      },
    },
  ];
  if (t.id) actions.unshift({ label: 'Hapus', kind: 'danger', left: true, onClick: async () => { if (await confirmDialog('Hapus target ini?')) { await removeRow('targets', t.id); renderMain(); } } });
  openModal(t.id ? 'Ubah target' : 'Target baru', h('div', { class: 'stack' },
    field('Judul target', title), field('Deskripsi', desc), h('div', { class: 'row' }, field('Tenggat', due), field('Status', status)),
    h('label', { class: 'field' }, h('span', null, 'Kemajuan: ', progLabel), prog)), actions);
}

// ---------------------------------------------------------------------
//  TUGAS
// ---------------------------------------------------------------------
function viewTugas() {
  const filters = [['aktif', 'Aktif'], ['semua', 'Semua'], ['selesai', 'Selesai']];
  let list = [...S.tasks];
  if (S.taskFilter === 'aktif') list = list.filter((t) => t.status !== 'selesai');
  if (S.taskFilter === 'selesai') list = list.filter((t) => t.status === 'selesai');
  list.sort(byDue);
  return [
    h('div', { class: 'page-head' },
      h('div', null, h('h1', null, 'Tugas'), h('p', { class: 'muted' }, 'Diurutkan dari deadline paling dekat.')),
      h('button', { class: 'btn primary', onclick: () => taskModal({}) }, '+ Tugas baru')),
    h('div', { class: 'tabs' }, filters.map(([id, l]) => h('button', { class: S.taskFilter === id ? 'active' : '', onclick: () => { S.taskFilter = id; renderMain(); } }, l))),
    list.length ? h('div', { class: 'card' }, h('div', { class: 'list' }, list.map((t) => {
      const th = theme(t.theme_id);
      return h('div', { class: `item ${t.status === 'selesai' ? 'done' : ''}` },
        h('input', {
          type: 'checkbox', checked: t.status === 'selesai', title: 'Tandai selesai', style: { marginTop: '.3rem' },
          onchange: (e) => run(async () => { await patch('tasks', t.id, { status: e.target.checked ? 'selesai' : 'belum' }); renderMain(); }),
        }),
        h('div', { class: 'grow', style: { cursor: 'pointer' }, onclick: () => taskModal(t) },
          h('div', { class: 'item-title' }, t.title),
          t.description ? h('div', { class: 'small muted' }, t.description.length > 160 ? `${t.description.slice(0, 160)}…` : t.description) : null,
          h('div', { class: 'row small', style: { marginTop: '.25rem' } },
            t.due_at ? h('span', { class: 'muted' }, fmtDateTime(t.due_at)) : null,
            h('span', { class: `badge ${t.priority === 'tinggi' ? 'bad' : t.priority === 'rendah' ? '' : 'warn'}` }, `prioritas ${PRIORITY[t.priority] || t.priority}`),
            t.status === 'proses' ? h('span', { class: 'badge' }, 'dikerjakan') : null,
            th ? themeChip(th) : null,
            studyBadge('task_id', t.id))),
        hasSchema('study') && t.status !== 'selesai' ? h('button', { class: 'btn small ghost', title: 'Mulai stopwatch untuk tugas ini', onclick: () => startStudyFrom({ task_id: t.id }) }, '⏱') : null,
        dueBadge(t));
    }))) : h('div', { class: 'empty' }, 'Tidak ada tugas di sini.'),
  ];
}
function taskModal(t) {
  const title = h('input', { type: 'text', value: t.title || '', placeholder: 'mis. Draft bab 2 untuk pembimbing' });
  const desc = h('textarea', { placeholder: 'Rincian, syarat, tautan…' });
  desc.value = t.description || '';
  const due = h('input', { type: 'datetime-local', value: toLocalInput(t.due_at) });
  const prio = selectEl(PRIORITY, t.priority || 'sedang');
  const status = selectEl(TASK_STATUS, t.status || 'belum');
  const th = h('select', { value: t.theme_id || '' }, h('option', { value: '' }, '— tidak ada —'), S.themes.map((x) => h('option', { value: x.id }, x.name)));
  const actions = [
    { label: 'Batal' },
    {
      label: 'Simpan', kind: 'primary', onClick: async () => {
        if (!title.value.trim()) { toast('Isi judul tugas.', 'bad'); return true; }
        await upsert('tasks', {
          id: t.id, title: title.value.trim(), description: desc.value,
          due_at: due.value ? new Date(due.value).toISOString() : null,
          priority: prio.value, status: status.value, theme_id: emptyToNull(th.value),
        });
        renderMain();
      },
    },
  ];
  if (t.id) actions.unshift({ label: 'Hapus', kind: 'danger', left: true, onClick: async () => { if (await confirmDialog('Hapus tugas ini?')) { await removeRow('tasks', t.id); renderMain(); } } });
  openModal(t.id ? 'Ubah tugas' : 'Tugas baru', h('div', { class: 'stack' },
    field('Judul', title), field('Deskripsi', desc),
    field('Deadline', due, 'Kosongkan jika tidak ada deadline.'),
    h('div', { class: 'row' }, field('Prioritas', prio), field('Status', status)),
    field('Isu terkait', th)), actions);
}

// ---------------------------------------------------------------------
//  PERPUSTAKAAN
// ---------------------------------------------------------------------
function themeChip(t) {
  return h('span', { class: 'chip' }, h('span', { class: 'dot', style: { background: safeColor(t.color) } }), t.name);
}
function textBadge(b) {
  if (!hasFile(b)) return h('span', { class: 'badge' }, 'tanpa file');
  const map = { ok: ['ok', 'teks siap'], no_text: ['warn', 'scan: teks tak terbaca'], processing: ['warn', 'teks belum selesai'], error: ['bad', 'gagal diproses'], none: ['', 'teks belum diproses'] };
  const [cls, l] = map[b.text_status] || map.none;
  return h('span', { class: `badge ${cls}` }, l);
}
function hasNotes(b) { return [b.argument, b.findings, b.critique].some((x) => x && x.trim()); }

function viewPerpustakaan() {
  if (S.bookId) {
    const b = book(S.bookId);
    if (b) return viewBook(b);
    S.bookId = null;
  }

  return [
    h('div', { class: 'page-head' },
      h('div', null, h('div', { class: 'eyebrow' }, 'Koleksi'), h('h1', null, 'Perpustakaan'),
        h('p', { class: 'muted' }, `${S.books.length} bacaan · ${S.books.filter((x) => x.reading_status === 'selesai').length} sudah dibaca · ${S.books.filter((x) => x.reading_status === 'sedang').length} sedang dibaca`)),
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: () => exportModal({ themeId: theme(S.libTheme) ? S.libTheme : null }) }, 'Ekspor catatan'),
        h('button', { class: 'btn', title: 'Identitas bacaan untuk Zotero/Mendeley', onclick: () => risModal({ bookIds: theme(S.libTheme) ? S.books.filter((b) => (b.theme_ids || []).includes(S.libTheme)).map((b) => b.id) : null }) }, 'Ekspor RIS'),
        h('button', { class: 'btn', title: 'Salin daftar pustaka (Chicago/APA/MLA/Turabian)', onclick: () => biblioModal(theme(S.libTheme) ? S.books.filter((b) => (b.theme_ids || []).includes(S.libTheme)).map((b) => b.id) : null) }, 'Daftar pustaka'),
        h('button', { class: 'btn primary', onclick: () => bookModal(null) }, '+ Tambah bacaan'))),
    hasSchema('research') ? h('div', { class: 'tabs' },
      [['rak', 'Rak buku'], ['peta', `Peta bacaan${S.book_links.length ? ` (${S.book_links.length})` : ''}`]].map(([k, l]) => h('button', { class: S.libTab === k ? 'active' : '', onclick: () => { S.libTab = k; renderMain(); } }, l))) : null,
    ...(S.libTab === 'peta' && hasSchema('research') ? [bookMapView()] : libShelf()),
  ];
}
function libGrid() {
  const active = S.libTheme;
  const grid = h('div', { class: 'books' });
  const fillGrid = () => {
    const q = S.libSearch.trim().toLowerCase();
    let list = S.books;
    if (active === 'none') list = list.filter((b) => !(b.theme_ids || []).some((id) => theme(id)));
    else if (active !== 'all') list = list.filter((b) => (b.theme_ids || []).includes(active));
    if (S.libStatus !== 'all') list = list.filter((b) => b.reading_status === S.libStatus);
    if (S.libKind !== 'all') list = list.filter((b) => (b.kind || 'buku') === S.libKind);
    if (q) list = list.filter((b) => `${b.title} ${b.author} ${b.year}`.toLowerCase().includes(q));
    list = [...list].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
    setKids(grid, list.length ? list.map((b) => {
      const tile = bookTile(b);
      const extra = [
        !isBook(b) ? h('span', { class: 'badge kind-badge' }, kindLabel(b.kind).replace(/ \(.*\)$/, '')) : null,
        hasFile(b) && b.text_status !== 'ok' ? textBadge(b) : null,
        !hasFile(b) ? h('span', { class: 'badge' }, 'tanpa file') : null,
        chapterBadge(b),
        hasNotes(b) ? h('span', { class: 'badge ok' }, 'ada catatan') : null,
      ].filter(Boolean);
      if (extra.length) tile.querySelector('.book-meta').append(h('div', { class: 'row' }, extra));
      return tile;
    }) : h('div', { class: 'empty', style: { gridColumn: '1 / -1' } }, S.books.length ? 'Tidak ada bacaan yang cocok.' : 'Perpustakaan masih kosong. Klik "+ Tambah bacaan".'));
  };
  fillGrid();
  libGrid.fill = fillGrid;
  return grid;
}
function libShelf() {
  const active = S.libTheme;
  const activeTheme = theme(active);
  const grid = libGrid();
  return [
    catRow((id) => { S.libTheme = id; renderMain(); }, active),
    activeTheme ? h('div', { class: 'theme-card' },
      h('div', { style: { flex: '1', minWidth: '240px' } },
        h('h2', { style: { margin: 0 } }, activeTheme.name),
        activeTheme.description ? h('p', { class: 'muted', style: { margin: '.4rem 0 0', whiteSpace: 'pre-wrap' } }, activeTheme.description) : null),
      h('div', { class: 'row' },
        AI() ? h('button', { class: 'btn small', onclick: () => newConversation({ book_ids: S.books.filter((b) => (b.theme_ids || []).includes(activeTheme.id)).map((b) => b.id), title: `Isu: ${activeTheme.name}` }) }, 'Diskusikan isu ini') : null,
        h('button', { class: 'btn small', onclick: () => { S.searchScope = activeTheme.id; go('cari'); } }, 'Cari di isi isu ini'),
        h('button', { class: 'btn small', onclick: () => themeModal(activeTheme) }, 'Ubah isu'))) : null,
    h('div', { class: 'lib-tools' },
      h('input', { type: 'search', placeholder: 'Cari judul atau penulis…', value: S.libSearch, oninput: (e) => { S.libSearch = e.target.value; libGrid.fill(); } }),
      selectEl({ all: 'Semua status', ...READING }, S.libStatus, { onchange: (e) => { S.libStatus = e.target.value; libGrid.fill(); } }),
      selectEl({ all: 'Semua jenis', ...Object.fromEntries(KINDS.map((k) => [k, kindLabel(k)])) }, S.libKind, { onchange: (e) => { S.libKind = e.target.value; libGrid.fill(); } }),
      h('span', { class: 'small muted', style: { alignSelf: 'center' } }, 'Warna pita: ',
        h('span', { class: 'chip', style: { background: RIBBON.belum, color: NAVY } }, 'belum'), ' ',
        h('span', { class: 'chip', style: { background: RIBBON.sedang, color: NAVY } }, 'sedang'), ' ',
        h('span', { class: 'chip', style: { background: RIBBON.selesai, color: NAVY } }, 'selesai'))),
    grid,
  ];
}

function themeModal(t) {
  const name = h('input', { type: 'text', value: t?.name || '', placeholder: 'mis. Gender, Dekolonialisasi, Qur\'an & Late Antiquity' });
  const desc = h('textarea', { placeholder: 'Pertanyaan pokok, cakupan, atau mengapa isu ini penting bagi Anda (opsional)' });
  desc.value = t?.description || '';
  const color = h('input', { type: 'color', value: t?.color || THEME_COLORS[S.themes.length % THEME_COLORS.length], style: { width: '60px', height: '36px', padding: '2px' } });
  const actions = [
    { label: 'Batal' },
    {
      label: 'Simpan', kind: 'primary', onClick: async () => {
        if (!name.value.trim()) { toast('Isi nama isu.', 'bad'); return true; }
        const saved = await upsert('themes', { id: t?.id, name: name.value.trim(), description: desc.value, color: color.value });
        if (!t) S.libTheme = saved.id;
        renderMain();
      },
    },
  ];
  if (t) {
    actions.unshift({
      label: 'Hapus isu', kind: 'danger', left: true, onClick: async () => {
        if (!(await confirmDialog(`Hapus isu "${t.name}"? Bacaannya TIDAK ikut terhapus, hanya dilepas dari isu ini.`))) return;
        for (const b of S.books.filter((x) => (x.theme_ids || []).includes(t.id))) await patch('books', b.id, { theme_ids: b.theme_ids.filter((id) => id !== t.id) });
        for (const f of S.frameworks.filter((x) => (x.theme_ids || []).includes(t.id))) await patch('frameworks', f.id, { theme_ids: f.theme_ids.filter((id) => id !== t.id) });
        await removeRow('themes', t.id);
        S.tasks.forEach((x) => { if (x.theme_id === t.id) x.theme_id = null; });
        S.libTheme = 'all';
        renderMain();
      },
    });
  }
  openModal(t ? 'Ubah isu' : 'Isu baru', h('div', { class: 'stack' }, field('Nama isu', name), field('Deskripsi', desc), field('Warna', color)), actions);
}

function themeCheckboxes(selected) {
  const set = new Set(selected || []);
  const wrap = h('div', { class: 'row', style: { gap: '.4rem' } },
    S.themes.length ? S.themes.map((t) => h('label', { class: 'chip', style: { cursor: 'pointer', background: '#fff', borderColor: 'var(--line)', color: 'var(--ink)' } },
      h('input', { type: 'checkbox', checked: set.has(t.id), onchange: (e) => { if (e.target.checked) set.add(t.id); else set.delete(t.id); } }),
      h('span', { class: 'dot', style: { background: t.color } }), t.name))
      : h('span', { class: 'small muted' }, 'Belum ada isu. Buat isu di sisi kiri Perpustakaan.'));
  return { el: wrap, get: () => [...set] };
}

// ---------------------------------------------------------------------
//  ISI IDENTITAS OTOMATIS DARI ISBN / DOI
//  DOI → Crossref (artikel, bab buku, buku ber-DOI); ISBN → Google Books, cadangan Open Library.
// ---------------------------------------------------------------------
function parseIdent(raw) {
  const s = String(raw || '').trim();
  const doi = s.match(/10\.\d{4,9}\/[^\s"<>]+/);
  if (doi) return { type: 'doi', value: decodeURIComponent(doi[0]).replace(/[.,;)\]]+$/, '') };
  const digits = s.replace(/^isbn[:\s-]*/i, '').replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{13}$/.test(digits) || /^\d{9}[\dX]$/.test(digits)) return { type: 'isbn', value: digits };
  return null;
}
async function fetchJson(url, ms = 12000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { Accept: 'application/json' } });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`Layanan pencarian membalas ${r.status}.`);
    return await r.json();
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Layanan pencarian tidak menjawab (lebih dari 12 detik). Coba lagi nanti.');
    if (e instanceof TypeError) throw new Error('Tidak bisa menghubungi layanan pencarian. Periksa koneksi internet, lalu coba lagi.');
    throw e;
  } finally { clearTimeout(t); }
}
const LANG = { en: 'English', id: 'Indonesia', ind: 'Indonesia', ar: 'Arab', ara: 'Arab', eng: 'English', fr: 'Prancis', de: 'Jerman', nl: 'Belanda', ms: 'Melayu', tr: 'Turki', fa: 'Persia' };
const personName = (p) => [p.given, p.family].filter(Boolean).join(' ') || p.name || p.literal || '';
async function lookupDoi(doi) {
  const j = await fetchJson(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
  const m = j?.message;
  if (!m) return null;
  const typeMap = { 'journal-article': 'artikel', 'book-chapter': 'bab buku', 'book-section': 'bab buku', 'book-part': 'bab buku', book: 'buku', monograph: 'buku', 'edited-book': 'buku', 'reference-book': 'buku', dissertation: 'tesis/disertasi' };
  const date = (m.issued || m['published-print'] || m['published-online'] || {})['date-parts']?.[0]?.[0];
  const isBookish = /book/.test(m.type || '') || m.type === 'monograph';
  const title = [m.title?.[0], m.subtitle?.[0]].filter(Boolean).join(': ').replace(/\s+/g, ' ').trim();
  const authors = (m.author || []).map(personName).filter(Boolean);
  const editors = (m.editor || []).map(personName).filter(Boolean);
  const isbn = (m.ISBN || []).map((x) => String(x).replace(/[^\dX]/gi, '')).find((x) => x.length === 13 || x.length === 10);
  const covers = isBookish && isbn ? coverCandidates(isbn, await googleCoverFor(isbn)) : [];
  return {
    source: 'Crossref', covers,
    kind: typeMap[m.type] || null,
    title,
    author: (authors.length ? authors : (m.type === 'edited-book' ? editors : [])).join('; '),
    year: date ? String(date) : '',
    meta: {
      editor: m.type === 'edited-book' && !authors.length ? '' : editors.join('; '),
      publisher: m.publisher || '', place: m['publisher-location'] || '',
      container: m.type === 'journal-article' || /chapter|section|part/.test(m.type || '') ? (m['container-title']?.[0] || '') : '',
      volume: [m.volume, m.issue ? `(${m.issue})` : ''].filter(Boolean).join(' '),
      pages: (m.page || '').replace(/-/g, '–'),
      identifier: doi,
      language: LANG[(m.language || '').toLowerCase()] || m.language || '',
      url: isBookish ? (m.URL || '') : '',
    },
  };
}
// Calon gambar sampul: Open Library (resolusi lebih besar) lalu Google Books.
function coverCandidates(isbn, gLinks, olCover) {
  const out = [];
  if (olCover?.large) out.push(olCover.large);
  if (isbn) out.push(`https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`);
  const g = gLinks?.large || gLinks?.medium || gLinks?.thumbnail || gLinks?.smallThumbnail;
  if (g) out.push(g.replace(/^http:/, 'https:').replace(/&edge=curl/, ''));
  return [...new Set(out)];
}
async function googleCoverFor(isbn) {
  try {
    const g = await fetchJson(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`);
    return g?.items?.[0]?.volumeInfo?.imageLinks || null;
  } catch { return null; }
}
// Mengambil gambar lewat /api/cover (server) lalu memastikan benar-benar gambar sampul.
async function fetchCover(urls) {
  for (const u of urls || []) {
    try {
      const r = await fetch(`/api/cover?u=${encodeURIComponent(u)}`);
      if (!r.ok) continue;
      const blob = await r.blob();
      const bmp = await createImageBitmap(blob);
      const okSize = bmp.width >= 60 && bmp.height >= 80 && bmp.height / bmp.width > 0.9 && bmp.height / bmp.width < 2.2;
      bmp.close?.();
      if (okSize) return blob;
    } catch { /* coba calon berikutnya */ }
  }
  return null;
}
async function lookupIsbn(isbn) {
  // 1) Google Books
  try {
    const g = await fetchJson(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`);
    const v = g?.items?.[0]?.volumeInfo;
    if (v && v.title) {
      return {
        source: 'Google Books', kind: 'buku', covers: coverCandidates(isbn, v.imageLinks),
        title: [v.title, v.subtitle].filter(Boolean).join(': '),
        author: (v.authors || []).join('; '),
        year: (v.publishedDate || '').slice(0, 4),
        meta: { publisher: v.publisher || '', identifier: isbn, language: LANG[(v.language || '').toLowerCase()] || v.language || '' },
      };
    }
  } catch (e) { console.warn('Google Books gagal', e); }
  // 2) Open Library
  const o = await fetchJson(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`);
  const d = o?.[`ISBN:${isbn}`];
  if (!d) return null;
  return {
    source: 'Open Library', kind: 'buku', covers: coverCandidates(isbn, null, d.cover),
    title: [d.title, d.subtitle].filter(Boolean).join(': '),
    author: (d.authors || []).map((a) => a.name).filter(Boolean).join('; '),
    year: (String(d.publish_date || '').match(/\d{4}/) || [''])[0],
    meta: { publisher: (d.publishers || []).map((p) => p.name).join('; '), place: (d.publish_places || []).map((p) => p.name).join('; '), identifier: isbn },
  };
}
async function lookupIdentity(raw) {
  const id = parseIdent(raw);
  if (!id) throw new Error('Tidak dikenali sebagai ISBN (10/13 angka) atau DOI (diawali 10.…).');
  const res = id.type === 'doi' ? await lookupDoi(id.value) : await lookupIsbn(id.value);
  if (!res || !res.title) throw new Error(id.type === 'doi' ? `DOI ${id.value} tidak ditemukan di Crossref. Periksa lagi DOI-nya (beberapa DOI terdaftar di lembaga lain, mis. DataCite).` : `ISBN ${id.value} tidak ditemukan di Google Books maupun Open Library. Buku terbitan lokal sering belum terdata; isi manual saja.`);
  return res;
}

function bookModal(b) {
  const isNew = !b;
  const file = h('input', { type: 'file', accept: FILE_ACCEPT });
  const cover = h('input', { type: 'file', accept: 'image/*' });
  const title = h('input', { type: 'text', value: b?.title || '' });
  const author = h('input', { type: 'text', value: b?.author || '' });
  const year = h('input', { type: 'text', value: b?.year || '', placeholder: 'mis. 2010' });
  const kind = selectEl(Object.fromEntries(KINDS.map((k) => [k, kindLabel(k)])), b?.kind || 'buku');
  const status = selectEl(READING, b?.reading_status || 'belum');
  const themes = themeCheckboxes(b?.theme_ids || (S.libTheme !== 'all' && S.libTheme !== 'none' ? [S.libTheme] : []));
  const link = h('input', { type: 'url', value: b?.file_link || '', placeholder: 'https://drive.google.com/…', disabled: !hasSchema('books') });
  const storeDefault = !(b && !b.file_path && b.file_name);
  const storeOpt = (v, label, hint) => h('label', { class: 'opt' },
    h('input', { type: 'radio', name: 'store-file', value: v, checked: (v === 'yes') === storeDefault }), h('span', null, label, h('small', null, hint)));
  const store = h('div', { class: 'export-opts' },
    storeOpt('yes', 'Simpan file di vault', 'Bisa dibuka dari perangkat mana pun. Memakai kuota penyimpanan Supabase (gratis 1 GB).'),
    storeOpt('no', 'Jangan simpan file', 'Hanya teks, sampul, dan daftar isinya yang diambil. File asli tetap di Google Drive/perangkat Anda; isi tautannya di bawah.'));
  const meta = b?.meta || {};
  const metaInputs = {};
  const metaBox = h('details', { class: 'meta-box', open: Object.values(meta).some((v) => v && String(v).trim()) },
    h('summary', null, 'Identitas lengkap (penerbit, edisi, ISBN/DOI, jurnal, dll.)'),
    h('div', { class: 'meta-grid' }, META_FIELDS.map(([k]) => {
      const inp = h('input', { type: 'text', value: meta[k] || '', placeholder: k === 'url' ? 'https://…' : '' });
      metaInputs[k] = inp;
      const f = field(metaLabel(k, kind.value), inp);
      f.dataset.meta = k;
      return f;
    })));
  const kindHint = h('span', { class: 'hint' });
  const syncKind = () => {
    metaBox.querySelectorAll('[data-meta]').forEach((f) => { f.querySelector('span').textContent = metaLabel(f.dataset.meta, kind.value); });
    kindHint.textContent = kind.value === 'buku' ? 'Buku bisa diberi daftar bab beserta status baca & catatan per bab.'
      : kind.value === 'artikel' ? 'Isi nama jurnal, volume/nomor, halaman, dan DOI di "Identitas lengkap".'
        : kind.value === 'bab buku' ? 'Isi judul buku induk, editor, dan halaman bab di "Identitas lengkap".' : '';
    if (kind.value === 'artikel' || kind.value === 'bab buku') metaBox.open = true;
  };
  kind.addEventListener('change', syncKind);
  const fileNote = h('p', { class: 'small muted hidden', style: { margin: 0 } });
  let pre = null; // e-book yang sudah dibaca saat file dipilih (dipakai ulang saat menyimpan)
  file.addEventListener('change', async () => {
    const f = file.files[0];
    pre = null;
    fileNote.classList.add('hidden');
    if (!f) return;
    if (!title.value.trim()) title.value = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
    const k = fileKind(f.name, f.type);
    if (k === 'unsupported') { fileNote.textContent = 'Format AZW3/KFX belum didukung. Ubah dulu ke EPUB (mis. dengan Calibre).'; fileNote.classList.remove('hidden'); return; }
    if (k !== 'epub' && k !== 'mobi') return;
    try {
      const eb = await parseEbook(f, k);
      pre = { file: f, eb };
      const m = eb.meta || {};
      const fill = (inp, v) => { if (v && !inp.value.trim()) inp.value = v; };
      if (!b) { kind.value = 'buku'; syncKind(); }
      if (m.title) title.value = title.value.trim() && title.value !== f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') ? title.value : m.title;
      fill(author, m.author); fill(year, m.year);
      fill(metaInputs.publisher, m.publisher); fill(metaInputs.language, m.language); fill(metaInputs.identifier, m.identifier);
      if (m.publisher || m.identifier || m.language) metaBox.open = true;
      fileNote.textContent = `E-book terbaca: ${eb.sections.length} bagian, ${eb.toc.length} entri daftar isi${eb.cover ? ', ada sampul' : ''}. Identitas diisi otomatis bila kolomnya kosong; periksa lagi.`;
      fileNote.classList.remove('hidden');
    } catch (e) {
      fileNote.textContent = `File tidak bisa dibaca: ${errMsg(e)}`;
      fileNote.classList.remove('hidden');
    }
  });
  syncKind();
  const identIn = h('input', { type: 'text', placeholder: 'mis. 9780801446979 atau 10.1017/S0020743800021619', value: meta.identifier || '' });
  const identNote = h('p', { class: 'small muted hidden', style: { margin: '.3rem 0 0' } });
  const identBtn = h('button', { class: 'btn primary', type: 'button', style: { whiteSpace: 'nowrap', flex: 'none' } }, 'Isi otomatis');
  let fetchedCover = null;
  const useCover = h('input', { type: 'checkbox' });
  const coverImg = h('img', { alt: 'Sampul dari katalog' });
  const coverBox = h('label', { class: 'cover-found hidden' }, coverImg,
    h('span', null, useCover, h('span', { class: 'cf-text' }, '')));
  const doLookup = async () => {
    if (!identIn.value.trim()) { toast('Isi ISBN atau DOI dulu.', 'bad'); return; }
    identBtn.disabled = true; identBtn.textContent = 'Mencari…';
    identNote.classList.add('hidden');
    fetchedCover = null; coverBox.classList.add('hidden');
    try {
      const r = await lookupIdentity(identIn.value);
      const targets = [['Judul', title, r.title], ['Penulis', author, r.author], ['Tahun', year, r.year],
        ...Object.entries(r.meta).map(([k, v]) => [metaLabel(k, r.kind || kind.value), metaInputs[k], v])].filter(([, el, v]) => el && v);
      const clash = targets.filter(([, el, v]) => el.value.trim() && el.value.trim() !== String(v).trim());
      let overwrite = false;
      if (clash.length) {
        overwrite = await confirmDialog(`Beberapa kolom sudah terisi dan berbeda dari data ${r.source}:\n\n${clash.map(([l, el, v]) => `• ${l}: "${el.value.trim()}" → "${v}"`).join('\n')}\n\nTimpa kolom-kolom itu? Pilih Batal untuk hanya mengisi kolom yang masih kosong.`, 'Timpa');
      }
      let n = 0;
      for (const [, el, v] of targets) { if (!el.value.trim() || overwrite) { if (el.value !== String(v)) n += 1; el.value = String(v); } }
      if (r.kind && (!b || overwrite || kind.value === 'buku') && r.kind !== kind.value) { kind.value = r.kind; n += 1; }
      syncKind();
      metaBox.open = true;
      fetchedCover = null; coverBox.classList.add('hidden');
      if (r.covers?.length) {
        identBtn.textContent = 'Mencari sampul…';
        fetchedCover = await fetchCover(r.covers);
        if (fetchedCover) {
          if (coverImg.src) URL.revokeObjectURL(coverImg.src);
          coverImg.src = URL.createObjectURL(fetchedCover);
          const hasOld = Boolean(b?.cover_path);
          useCover.checked = !hasOld;
          coverBox.querySelector('.cf-text').textContent = hasOld ? 'Ganti sampul lama dengan gambar ini' : 'Pakai sampul ini';
          coverBox.classList.remove('hidden');
        }
      }
      const coverMsg = !r.covers?.length ? ' Sampul tidak tersedia untuk jenis ini (artikel jurnal tidak punya sampul); website memakai sampul buatan.'
        : fetchedCover ? ' Sampul ditemukan — lihat pratinjau di bawah.' : ' Sampul tidak ditemukan di katalog; unggah gambar sendiri bila perlu.';
      identNote.textContent = `Ditemukan di ${r.source}: ${n} kolom diisi.${coverMsg} Periksa lagi — data katalog kadang kurang lengkap (mis. kota terbit, editor) atau ejaannya berbeda.`;
      identNote.classList.remove('hidden');
    } catch (e) {
      identNote.textContent = errMsg(e);
      identNote.classList.remove('hidden');
    } finally { identBtn.disabled = false; identBtn.textContent = 'Isi otomatis'; }
  };
  identBtn.addEventListener('click', doLookup);
  identIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doLookup(); } });
  openModal(isNew ? 'Tambah bacaan' : 'Ubah identitas bacaan', h('div', { class: 'stack' },
    h('div', { class: 'field ident-lookup' }, h('span', null, 'Isi identitas otomatis dari ISBN atau DOI'),
      h('div', { class: 'row', style: { flexWrap: 'nowrap' } }, identIn, identBtn),
      h('p', { class: 'small muted', style: { margin: '.3rem 0 0' } }, 'ISBN dicari di Google Books/Open Library, DOI di Crossref. Kolom yang masih kosong diisi; kolom yang sudah terisi ditanyakan dulu.'),
      identNote, coverBox),
    h('label', { class: 'field' }, h('span', null, 'Jenis bacaan'), kind, kindHint),
    field(isNew ? 'File (PDF, EPUB, MOBI, TXT, atau MD) — opsional' : 'Ganti file (opsional)', file,
      'Maks. 50 MB. Sampul diambil dari halaman pertama PDF atau dari e-book. PDF hasil scan tidak bisa dicari isinya kecuali sudah di-OCR. MOBI ber-DRM (dibeli dari Kindle) tidak bisa dibaca.'),
    fileNote,
    h('div', { class: 'field' }, h('span', null, 'Penyimpanan file'), store),
    field('Tautan file di Google Drive (opsional)', link, hasSchema('books') ? 'Untuk tombol "Buka" bila file tidak disimpan di vault. Pastikan tautan bisa dibuka akun Anda.' : 'Aktif setelah supabase.sql dijalankan ulang.'),
    field('Gambar sampul sendiri (opsional)', cover, 'Isi bila halaman pertama PDF bukan sampul, mis. untuk artikel. JPG/PNG.'),
    field('Judul', title), field('Penulis', author),
    h('div', { class: 'row' }, field('Tahun', year), field('Status baca', status)),
    metaBox,
    h('div', { class: 'field' }, h('span', null, 'Isu'), themes.el)), [
    { label: 'Batal' },
    {
      label: 'Simpan', kind: 'primary', onClick: async () => {
        if (!title.value.trim()) { toast('Isi judul bacaan.', 'bad'); return true; }
        const f = file.files[0];
        const cf = cover.files[0];
        const keep = store.querySelector('input:checked').value === 'yes';
        const lk = link.value.trim();
        if (f && f.size > 50 * 1024 * 1024) { toast('File lebih dari 50 MB. Kompres dulu atau pecah per bab.', 'bad'); return true; }
        if (f && fileKind(f.name, f.type) === 'unsupported') { toast('Format AZW3/KFX belum didukung. Ubah dulu ke EPUB.', 'bad'); return true; }
        if (lk && !/^https:\/\//i.test(lk)) { toast('Tautan harus diawali https://', 'bad'); return true; }
        if (f && !keep && b?.file_path && !(await confirmDialog(`File lama "${b.file_name || ''}" yang tersimpan di vault akan dihapus dari penyimpanan dan diganti teks dari file baru (file baru tidak disimpan). Lanjutkan?`, 'Lanjutkan'))) return true;
        if (!f && b && !keep && b.file_path && !(await confirmDialog(`Hapus file "${b.file_name || ''}" dari penyimpanan vault? Teks yang sudah terbaca, sampul, dan catatan tetap ada; tombol "Buka" akan memakai tautan Drive atau file dari perangkat.`, 'Hapus file dari vault'))) return true;
        const row = {
          id: b?.id, title: title.value.trim(), author: author.value.trim(), year: year.value.trim(),
          kind: kind.value, ...readingFields(b, status.value), theme_ids: themes.get(), updated_at: new Date().toISOString(),
          meta: Object.fromEntries(Object.entries(metaInputs).map(([k, el]) => [k, el.value.trim()]).filter(([, v]) => v)),
        };
        if (hasSchema('books') && lk !== (b?.file_link || '')) row.file_link = emptyToNull(lk);
        const saved = await upsert('books', row);
        if (!f && b && !keep && b.file_path) {
          await sb.storage.from(BUCKET).remove([b.file_path]);
          await patch('books', b.id, { file_path: null });
          toast('File dihapus dari penyimpanan vault.', 'ok');
        }
        const useFetched = !cf && fetchedCover && useCover.checked;
        if (cf) await run(async () => saveCover(saved, await downscaleImage(cf)));
        else if (useFetched) await run(async () => saveCover(saved, await downscaleImage(fetchedCover)));
        if (f) setTimeout(() => run(() => processFile(book(saved.id), f, { store: keep, makeCover: !cf && !useFetched, pre: pre?.file === f ? pre.eb : null })), 0);
        if (isNew) go('perpustakaan', { bookId: saved.id }); else renderMain();
      },
    },
  ]);
}

function coverModal(b) {
  const cover = h('input', { type: 'file', accept: 'image/*' });
  const isPdf = /\.pdf$/i.test(b.file_name || '');
  const page = h('input', { type: 'number', min: '1', value: '', placeholder: 'mis. 1', style: { maxWidth: '120px' } });
  const actions = [{ label: 'Batal' }, {
    label: 'Simpan', kind: 'primary', onClick: async () => {
      const cf = cover.files[0];
      if (cf) { await saveCover(b, await downscaleImage(cf)); renderMain(); return; }
      if (isPdf && page.value) { await coverFromPdf(b, Math.max(1, Number(page.value) || 1)); renderMain(); return; }
      toast('Pilih gambar, atau isi nomor halaman PDF.', 'bad');
      return true;
    },
  }];
  if (b.cover_path) {
    actions.unshift({
      label: 'Hapus sampul', kind: 'danger', left: true, onClick: async () => {
        await sb.storage.from(BUCKET).remove([b.cover_path]);
        coverCache.delete(b.cover_path);
        await patch('books', b.id, { cover_path: null });
        renderMain();
      },
    });
  }
  openModal('Ganti sampul', h('div', { class: 'stack' },
    field('Unggah gambar sampul', cover, 'JPG/PNG. Akan diperkecil otomatis agar hemat ruang.'),
    isPdf ? field('…atau ambil dari halaman PDF ke-', page, 'Berguna bila halaman 1 bukan sampul (mis. halaman judul ada di halaman 2).') : null,
    !b.cover_path ? h('p', { class: 'small muted' }, 'Tanpa gambar, bacaan ini memakai sampul buatan berwarna isu.') : null), actions, { noFocus: true });
}

async function downscaleImage(file, max = 640) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close?.();
  return new Promise((res, rej) => canvas.toBlob((bl) => (bl ? res(bl) : rej(new Error('Gagal memproses gambar.'))), 'image/jpeg', 0.85));
}
async function saveCover(b, blob) {
  const path = `${S.user.id}/${b.id}/cover_${Date.now()}.jpg`;
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
  if (error) throw error;
  const old = book(b.id)?.cover_path;
  await patch('books', b.id, { cover_path: path });
  if (old && old !== path) { await sb.storage.from(BUCKET).remove([old]); coverCache.delete(old); }
}
async function renderPdfPage(doc, n = 1, width = 520) {
  const page = await doc.getPage(Math.min(Math.max(1, n), doc.numPages));
  const base = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: width / base.width });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(vp.width);
  canvas.height = Math.round(vp.height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, canvas, viewport: vp }).promise;
  page.cleanup();
  return new Promise((res, rej) => canvas.toBlob((bl) => (bl ? res(bl) : rej(new Error('Gagal membuat gambar sampul.'))), 'image/jpeg', 0.85));
}
async function backfillCovers() {
  const list = S.books.filter((b) => !b.cover_path && b.file_path && bookKind(b) === 'pdf');
  if (!list.length) { toast('Semua PDF tersimpan sudah punya sampul.', 'ok'); return; }
  if (!(await confirmDialog(`Buat sampul dari halaman 1 untuk ${list.length} PDF tanpa sampul? (File yang tidak disimpan di vault dilewati.)`, 'Buat sampul'))) return;
  const prog = progressModal('Membuat sampul');
  let ok = 0;
  try {
    for (const [i, b] of list.entries()) {
      prog.set(`${i + 1}/${list.length}: ${b.title}`, i / list.length);
      try {
        const doc = await openPdf(await fetchStoredFile(b));
        try { await saveCover(b, await renderPdfPage(doc, 1)); ok += 1; } finally { await closePdf(doc); }
      } catch (e) { console.warn('Sampul gagal', b.title, e); }
    }
  } finally { prog.close(); }
  toast(`${ok} dari ${list.length} sampul dibuat.`, ok === list.length ? 'ok' : 'bad');
  renderMain();
}
async function coverFromPdf(b, n) {
  const prog = progressModal('Membuat sampul dari PDF');
  try {
    prog.set('Mengambil file…', 0.2);
    const f = await getBookFile(b);
    if (!f) { prog.close(); return; }
    prog.set(`Menggambar halaman ${n}…`, 0.6);
    const doc = await openPdf(f);
    try { await saveCover(b, await renderPdfPage(doc, n)); } finally { await closePdf(doc); }
    prog.close();
    toast('Sampul diperbarui.', 'ok');
  } catch (e) { prog.close(); throw e; }
}

function safeName(n) { return n.normalize('NFKD').replace(/[^\w.-]+/g, '_').replace(/_+/g, '_').slice(-120); }

// ---------- Jenis file & e-book ----------
function fileKind(name, type) {
  const n = String(name || '').toLowerCase();
  if (type === 'application/pdf' || n.endsWith('.pdf')) return 'pdf';
  if (type === 'application/epub+zip' || n.endsWith('.epub')) return 'epub';
  if (/\.(mobi|azw|prc)$/.test(n)) return 'mobi';
  if (/\.(azw3|kfx|azw4)$/.test(n)) return 'unsupported';
  return 'text';
}
function bookKind(b) { return b.file_kind || (b.file_name ? fileKind(b.file_name) : null); }
function hasFile(b) { return Boolean(b.file_path || b.file_name); }
function isEbook(b) { const k = bookKind(b); return k === 'epub' || k === 'mobi'; }
function locLabel(b, from, to) {
  if (from == null) return '';
  const unit = isEbook(b) ? 'bag.' : 'hlm.';
  return to && to !== from ? `${unit} ${from}–${to}` : `${unit} ${from}`;
}
const ebookCache = new Map(); // id bacaan -> e-book yang sudah dibaca (hanya selama tab terbuka)
const localFiles = new Map(); // id bacaan -> File dari perangkat (hanya selama tab terbuka)
function parseEbook(f, kind) { return kind === 'epub' ? parseEpub(f) : parseMobi(f); }

// Memilih file dari perangkat lewat jendela kecil (aman dari pemblokir pop-up).
function pickLocalFile(b, message) {
  return new Promise((resolve) => {
    let done = false;
    const inp = h('input', { type: 'file', accept: FILE_ACCEPT });
    const m = openModal('Pilih file dari perangkat', h('div', { class: 'stack' },
      h('p', { class: 'small', style: { margin: 0 } }, message || `File "${b.file_name || b.title}" tidak disimpan di vault. Pilih file yang sama dari perangkat Anda (mis. hasil unduhan dari Google Drive). File hanya dibaca di browser, tidak diunggah.`),
      inp,
      b.file_link ? h('p', { class: 'small muted', style: { margin: 0 } }, 'Belum punya filenya di perangkat? ', h('a', { href: b.file_link, target: '_blank', rel: 'noopener noreferrer' }, 'Buka tautan Drive'), ' lalu unduh.') : null),
    [{ label: 'Batal', onClick: () => { done = true; resolve(null); } }], { noFocus: true });
    inp.addEventListener('change', () => { if (inp.files[0] && !done) { done = true; m.close(); resolve(inp.files[0]); } });
    const obs = new MutationObserver(() => { if (!document.body.contains(m.box)) { obs.disconnect(); if (!done) { done = true; resolve(null); } } });
    obs.observe(document.body, { childList: true });
  });
}
async function fetchStoredFile(b) {
  const { data, error } = await sb.storage.from(BUCKET).download(b.file_path);
  if (error) throw error;
  return new File([data], b.file_name || 'file', { type: data.type || '' });
}
async function getBookFile(b) {
  if (b.file_path) return fetchStoredFile(b);
  if (localFiles.has(b.id)) return localFiles.get(b.id);
  const f = await pickLocalFile(b);
  if (f) localFiles.set(b.id, f);
  return f;
}

async function processFile(b, f, { store = true, makeCover = true, pre = null } = {}) {
  const kind = fileKind(f.name, f.type);
  if (kind === 'unsupported') throw new Error('Format AZW3/KFX belum didukung. Ubah dulu ke EPUB (mis. dengan Calibre), lalu unggah EPUB-nya.');
  const prog = progressModal(store ? 'Mengunggah & membaca file' : 'Membaca file (tidak disimpan)');
  try {
    const fields = { file_name: f.name, file_size: f.size, text_status: 'none' };
    if (hasSchema('books')) fields.file_kind = kind;
    if (store) {
      prog.set('Mengunggah file…', 0.05);
      const path = `${S.user.id}/${b.id}/${Date.now()}_${safeName(f.name)}`;
      const { error } = await sb.storage.from(BUCKET).upload(path, f, { upsert: true, contentType: f.type || undefined });
      if (error) throw error;
      if (b.file_path && b.file_path !== path) await sb.storage.from(BUCKET).remove([b.file_path]);
      fields.file_path = path;
    } else {
      if (b.file_path) await sb.storage.from(BUCKET).remove([b.file_path]);
      fields.file_path = null;
      localFiles.set(b.id, f);
    }
    ebookCache.delete(b.id);
    const updated = await patch('books', b.id, fields);
    const result = await indexBook(updated, f, prog, { makeCover, pre });
    prog.close();
    if (result.status === 'no_text') toast(`${store ? 'File tersimpan' : 'File terbaca'}, tetapi teksnya tidak terbaca (kemungkinan hasil scan).`, 'bad');
    else toast(store ? 'File tersimpan; isinya kini bisa dicari di menu Cari Isi.' : 'Teks diambil (file tidak disimpan); isinya kini bisa dicari.', 'ok');
    renderMain();
    await offerTocImport(book(b.id), result);
  } catch (e) {
    prog.close();
    await sb.from('books').update({ text_status: 'error' }).eq('id', b.id);
    const x = book(b.id); if (x) x.text_status = 'error';
    throw e;
  } finally {
    renderMain();
  }
}

// Menutup dokumen PDF dengan aman di berbagai versi pdf.js
async function closePdf(doc) {
  try { if (typeof doc?.destroy === 'function') await doc.destroy(); else await doc?.loadingTask?.destroy?.(); } catch { /* abaikan */ }
}
let pdfjsPromise = null;
function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import(PDFJS_CDN).then((lib) => { lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; return lib; })
      .catch((e) => { pdfjsPromise = null; throw new Error(`Pembaca PDF gagal dimuat (periksa internet): ${e.message}`); });
  }
  return pdfjsPromise;
}
async function openPdf(f) {
  const pdfjs = await loadPdfJs();
  return pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
}
async function pdfPages(doc, prog) {
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    let s = '';
    for (const it of tc.items) if ('str' in it) s += it.str + (it.hasEOL ? '\n' : ' ');
    s = s.replace(/[ \t ]+/g, ' ').replace(/(\p{L})-\s*\n\s*(\p{L})/gu, '$1$2').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    pages.push({ page: i, text: s });
    page.cleanup();
    if (i % 3 === 0 || i === doc.numPages) prog?.set(`Membaca teks halaman ${i} dari ${doc.numPages}…`, 0.15 + 0.55 * (i / doc.numPages));
  }
  return pages;
}
function makeChunks(pages, size = 1800) {
  const chunks = [];
  let cur = '';
  let from = null;
  let to = null;
  const push = () => { if (cur.trim()) chunks.push({ content: cur.trim(), page_from: from, page_to: to }); cur = ''; from = null; to = null; };
  for (const p of pages) {
    let t = p.text || '';
    while (t.length) {
      const room = size - cur.length;
      if (t.length <= room) {
        if (from == null) from = p.page;
        to = p.page;
        cur += (cur ? '\n' : '') + t;
        t = '';
      } else if (cur.length > size * 0.5) {
        push();
      } else {
        let cut = t.lastIndexOf('. ', room);
        if (cut < room * 0.5) cut = t.lastIndexOf(' ', room);
        cut = cut <= 0 ? room : cut + 1;
        if (from == null) from = p.page;
        to = p.page;
        cur += (cur ? '\n' : '') + t.slice(0, cut);
        t = t.slice(cut).trimStart();
        push();
      }
    }
  }
  push();
  return chunks;
}
// Daftar isi PDF (bookmark/outline) -> [{title, loc, level}]
async function pdfOutline(doc) {
  let outline = null;
  try { outline = await doc.getOutline(); } catch { return []; }
  if (!outline || !outline.length) return [];
  const res = [];
  const pageOf = async (dest) => {
    try {
      const d = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
      if (!d || !d[0]) return null;
      const idx = typeof d[0] === 'number' ? d[0] : await doc.getPageIndex(d[0]);
      return idx + 1;
    } catch { return null; }
  };
  const walk = async (items, level) => {
    for (const it of items) {
      if (res.length >= 300) return;
      res.push({ title: String(it.title || '').trim(), loc: await pageOf(it.dest), level });
      if (level < 1 && it.items?.length) await walk(it.items, level + 1);
    }
  };
  await walk(outline, 0);
  return res.filter((x) => x.title);
}
async function indexBook(b, f, prog, { makeCover = false, pre = null } = {}) {
  await patch('books', b.id, { text_status: 'processing' });
  const kind = fileKind(f.name || b.file_name, f.type);
  let pages;
  let toc = [];
  let pageCount = null;
  if (kind === 'pdf') {
    prog?.set('Menyiapkan pembaca PDF…', 0.1);
    const doc = await openPdf(f);
    try {
      if (makeCover) {
        prog?.set('Membuat gambar sampul dari halaman 1…', 0.12);
        try { await saveCover(b, await renderPdfPage(doc, 1)); } catch (e) { console.warn('Sampul gagal dibuat', e); }
      }
      toc = await pdfOutline(doc);
      pages = await pdfPages(doc, prog);
      pageCount = pages.length;
    } finally { await closePdf(doc); }
  } else if (kind === 'epub' || kind === 'mobi') {
    prog?.set('Membaca e-book…', 0.15);
    const eb = pre || await parseEbook(f, kind);
    ebookCache.set(b.id, eb);
    if (makeCover && eb.cover) {
      prog?.set('Menyimpan sampul e-book…', 0.25);
      try { await saveCover(b, await downscaleImage(eb.cover)); } catch (e) { console.warn('Sampul gagal dibuat', e); }
    }
    pages = eb.sections.map((sec, i) => ({ page: i + 1, text: sec.text || '' }));
    toc = eb.toc.map((t) => ({ title: t.title, loc: t.section + 1, level: t.level || 0 }));
  } else {
    const text = await f.text();
    pages = [];
    for (let i = 0; i < text.length; i += 3000) pages.push({ page: null, text: text.slice(i, i + 3000) });
  }
  const totalChars = pages.reduce((n, p) => n + p.text.length, 0);
  const { error: delErr } = await sb.from('book_chunks').delete().eq('book_id', b.id);
  if (delErr) throw delErr;
  if (totalChars < (kind === 'pdf' ? Math.max(300, pages.length * 80) : 200)) {
    await patch('books', b.id, { text_status: 'no_text', page_count: pageCount });
    return { status: 'no_text', toc, kind, pageCount };
  }
  const chunks = makeChunks(pages);
  const BATCH = 150;
  for (let i = 0; i < chunks.length; i += BATCH) {
    const rows = chunks.slice(i, i + BATCH).map((c, j) => ({ book_id: b.id, chunk_index: i + j, ...c }));
    const { error } = await sb.from('book_chunks').insert(rows);
    if (error) throw error;
    prog?.set(`Menyimpan potongan teks ${Math.min(i + BATCH, chunks.length)} dari ${chunks.length}…`, 0.7 + 0.3 * ((i + BATCH) / chunks.length));
  }
  await patch('books', b.id, { text_status: 'ok', page_count: pageCount });
  return { status: 'ok', toc, kind, pageCount };
}
async function reprocessBook(b) {
  const f = await getBookFile(b);
  if (!f) return;
  const prog = progressModal('Memproses ulang teks');
  try {
    prog.set('Membaca file…', 0.05);
    ebookCache.delete(b.id);
    if (hasSchema('books') && !b.file_kind) await patch('books', b.id, { file_kind: fileKind(f.name, f.type) });
    const r = await indexBook(book(b.id), f, prog, { makeCover: !book(b.id)?.cover_path });
    prog.close();
    toast(r.status === 'no_text' ? 'Teks tetap tidak terbaca (kemungkinan hasil scan).' : 'Teks siap; isinya kini bisa dicari.', r.status === 'no_text' ? 'bad' : 'ok');
    renderMain();
    await offerTocImport(book(b.id), r);
  } catch (e) {
    prog.close();
    await sb.from('books').update({ text_status: 'error' }).eq('id', b.id);
    const x = book(b.id); if (x) x.text_status = 'error';
    throw e;
  } finally { renderMain(); }
}

function textNotice(b) {
  if (!hasFile(b)) {
    return h('div', { class: 'notice' }, AI() ? 'Belum ada file. Anda tetap bisa menulis catatan; diskusi akan memakai catatan ini saja. ' : 'Belum ada file. Anda tetap bisa menulis catatan dan daftar bab di bawah. ',
      h('button', { class: 'btn small', onclick: () => bookModal(b) }, 'Tambahkan file'));
  }
  const pagesNote = b.page_count ? ` (${b.page_count} halaman)` : '';
  const notStored = !b.file_path ? ' File tidak disimpan di vault: tombol "Buka" memakai tautan Drive atau meminta Anda memilih file dari perangkat.' : '';
  switch (b.text_status) {
    case 'ok':
      return h('div', { class: 'notice ok' }, (b.page_count
        ? `Teks terbaca${pagesNote}: isi bacaan ini bisa dicari lewat menu "Cari Isi". Nomor halaman hasil pencarian adalah urutan halaman file PDF, belum tentu sama dengan nomor halaman cetak.`
        : isEbook(b) ? 'Teks terbaca: isi e-book ini bisa dicari lewat menu "Cari Isi". E-book tidak punya nomor halaman tetap, jadi hasilnya ditandai per "bagian" (bab/berkas di dalam e-book).'
          : 'Teks terbaca: isi bacaan ini bisa dicari lewat menu "Cari Isi". File teks tidak punya nomor halaman, jadi hasilnya ditandai per "bagian".') + notStored);
    case 'no_text':
      return h('div', { class: 'notice' }, 'File ini tampaknya hasil scan (gambar), jadi isinya tidak bisa dicari. Catatan tetap bisa ditulis. Solusi: jalankan OCR dulu (mis. Adobe Acrobat, atau situs OCR PDF), lalu ganti file lewat "Ubah identitas".');
    case 'processing':
      return h('div', { class: 'notice' }, 'Pemrosesan teks belum selesai (mungkin tab sempat ditutup). ',
        h('button', { class: 'btn small', onclick: () => run(() => reprocessBook(b)) }, 'Proses ulang'));
    case 'error':
      return h('div', { class: 'notice bad' }, 'Pemrosesan teks gagal. ', h('button', { class: 'btn small', onclick: () => run(() => reprocessBook(b)) }, 'Coba lagi'));
    default:
      return h('div', { class: 'notice' }, 'Teks belum diproses. ', h('button', { class: 'btn small', onclick: () => run(() => reprocessBook(b)) }, 'Proses sekarang'));
  }
}

function titleLine(b) {
  const wrap = h('div', { class: 'title-line' });
  const show = () => setKids(wrap,
    h('h1', null, b.title),
    h('button', { class: 'btn round small', title: 'Ganti nama bacaan', onclick: edit }, art(iconSvg('edit'), null, 'span')));
  const edit = () => {
    const inp = h('input', { type: 'text', value: b.title, 'aria-label': 'Judul baru' });
    const save = () => run(async () => {
      const v = inp.value.trim();
      if (!v) { toast('Judul tidak boleh kosong.', 'bad'); return; }
      if (v !== b.title) { await patch('books', b.id, { title: v, updated_at: new Date().toISOString() }); toast('Nama bacaan diganti.', 'ok'); }
      renderMain();
    });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') show(); });
    setKids(wrap, inp, h('button', { class: 'btn primary small', onclick: save }, 'Simpan'), h('button', { class: 'btn ghost small', onclick: show }, 'Batal'));
    inp.focus();
    inp.select();
  };
  show();
  return wrap;
}
function identityCard(b) {
  const meta = b.meta || {};
  const rows = [['Judul', b.title], ['Penulis', b.author], ['Tahun', b.year], ['Jenis', kindLabel(b.kind)],
    ...META_FIELDS.map(([k]) => [metaLabel(k, b.kind), meta[k], k])].filter(([, v]) => v && String(v).trim());
  const val = (v, k) => {
    const t = String(v).trim();
    if (k === 'url' && /^https:\/\//i.test(t)) return h('a', { href: t, target: '_blank', rel: 'noopener noreferrer' }, t);
    if (k === 'identifier' && /^10\.\d{4,9}\/\S+$/.test(t)) return h('a', { href: `https://doi.org/${t}`, target: '_blank', rel: 'noopener noreferrer' }, t);
    return t;
  };
  const missing = META_FIELDS.filter(([k]) => !meta[k]).length === META_FIELDS.length;
  return h('div', { class: 'card identity', style: { marginBottom: '1.2rem' } },
    h('div', { class: 'row between', style: { marginBottom: '.8rem' } }, h('h2', { style: { margin: 0 } }, 'Identitas bacaan'),
      h('button', { class: 'btn small', onclick: () => bookModal(b) }, 'Ubah identitas')),
    h('dl', null, rows.map(([l, v, k]) => h('div', null, h('dt', null, l), h('dd', null, val(v, k))))),
    missing ? h('p', { class: 'small muted', style: { margin: '.8rem 0 0' } }, 'Penerbit, kota, edisi, ISBN/DOI, dan lainnya bisa dilengkapi lewat "Ubah identitas".') : null);
}
function viewBook(b) {
  const saveState = h('span', { class: 'save-state' }, `Terakhir diubah ${new Date(b.updated_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}`);
  const fields = [
    ['argument', 'Argumen utama penulis', 'Apa klaim/tesis sentralnya? Bagaimana ia membangun argumen itu?', ''],
    ['findings', 'Temuan (findings)', 'Apa yang ditemukan atau ditunjukkan? Data/sumber apa yang dipakai?', ''],
    ['critique', 'Kritik saya', 'Asumsi yang dipertanyakan, celah metodologis, bias sumber, apa yang luput, dialog dengan bacaan lain…', 'full'],
    ['quotes', 'Kutipan penting (dengan halaman)', 'mis. "…" (hlm. 45)', ''],
    ['notes', 'Catatan lain', 'Ide, kaitan dengan proyek Anda, pertanyaan lanjutan…', ''],
  ];
  const inputs = {};
  const doSave = async () => {
    const vals = Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value]));
    await patch('books', b.id, { ...vals, updated_at: new Date().toISOString() });
  };
  const onEdit = () => scheduleSave(doSave, saveState);

  const status = selectEl(READING, b.reading_status, {
    style: { maxWidth: '190px' },
    onchange: (e) => run(async () => { await patch('books', b.id, readingFields(book(b.id), e.target.value)); renderMain(); }, 'Status disimpan'),
  });

  return [
    h('button', { class: 'btn ghost small', onclick: () => go('perpustakaan', { bookId: null }) }, '← Perpustakaan'),
    h('div', { class: 'book-detail', style: { marginTop: '1rem' } },
      h('div', { class: 'cover-col' },
        book3d(b, null),
        !b.cover_path && hasFile(b) && bookKind(b) === 'pdf'
          ? h('button', { class: 'btn small primary', style: { justifyContent: 'center', marginTop: '.6rem' }, title: 'Pakai halaman pertama PDF sebagai sampul', onclick: () => run(async () => { await coverFromPdf(b, 1); renderMain(); }) }, 'Ambil sampul dari hlm. 1') : null,
        h('button', { class: 'btn small', style: { justifyContent: 'center', marginTop: '.6rem' }, onclick: () => coverModal(b) }, 'Ganti sampul')),
      h('div', { class: 'stack', style: { gap: '.8rem' } },
        h('div', null,
          h('div', { class: 'eyebrow' }, kindLabel(b.kind)),
          titleLine(b),
          h('p', { class: 'muted', style: { margin: 0 } }, [b.author, b.year].filter(Boolean).join(' · ') || '—'),
          h('div', { class: 'row', style: { gap: '.3rem', marginTop: '.5rem' } }, (b.theme_ids || []).map(theme).filter(Boolean).map(themeChip))),
        h('div', { class: 'row' },
          h('button', { class: 'btn', onclick: () => bookModal(b) }, 'Ubah identitas'),
          hasFile(b) && !(b.file_link && !b.file_path) ? h('button', { class: 'btn primary', onclick: () => run(() => openBookAt(b, null)) }, isEbook(b) ? 'Baca e-book' : 'Buka file') : null,
          b.file_link ? h('a', { class: `btn ${b.file_path ? '' : 'primary'}`, href: b.file_link, target: '_blank', rel: 'noopener noreferrer' }, 'Buka di Drive') : null,
          !b.file_path && b.file_link && b.file_name ? h('button', { class: 'btn', title: 'Pilih file yang sama dari perangkat; bisa langsung ke halaman/bagian tertentu', onclick: () => run(() => openLocal(b, null)) }, 'Buka dari perangkat') : null,
          hasFile(b) ? h('button', { class: 'btn', onclick: () => run(() => reprocessBook(b)) }, 'Proses ulang teks') : null,
          h('button', { class: 'btn', onclick: () => risModal({ bookIds: [b.id] }) }, 'Ekspor RIS'),
          hasSchema('study') ? h('button', { class: 'btn', title: 'Mulai stopwatch untuk bacaan ini', onclick: () => startStudyFrom({ book_id: b.id, kind_id: S.study_kinds.find((k) => /baca/i.test(k.name))?.id || null }) }, '⏱ Mulai belajar') : null,
          h('button', { class: 'btn', onclick: () => exportModal({ bookId: b.id }) }, 'Ekspor catatan'),
          AI() ? h('button', { class: 'btn', onclick: () => newConversation({ book_ids: [b.id], title: `Diskusi: ${b.title}` }) }, 'Diskusikan') : null,
          h('button', {
            class: 'btn danger', onclick: () => run(async () => {
              if (!(await confirmDialog(`Hapus "${b.title}" beserta file, sampul, dan semua catatannya? Ini tidak bisa dibatalkan.`))) return;
              cancelSaves();
              const files = [b.file_path, b.cover_path].filter(Boolean);
              if (files.length) await sb.storage.from(BUCKET).remove(files);
              await removeRow('books', b.id);
              S.chapters = S.chapters.filter((c) => c.book_id !== b.id);
              S.study_logs.forEach((l) => { if (l.book_id === b.id) { l.book_id = null; l.chapter_id = null; } });
              S.quotes.forEach((q) => { if (q.book_id === b.id) { q.book_id = null; q.chapter_id = null; } });
              S.vocab.forEach((v) => { if (v.book_id === b.id) v.book_id = null; });
              S.book_links = S.book_links.filter((l) => l.from_id !== b.id && l.to_id !== b.id);
              ebookCache.delete(b.id); localFiles.delete(b.id);
              go('perpustakaan', { bookId: null });
            }, ''),
          }, 'Hapus')),
        h('div', { class: 'row' }, h('span', { class: 'small muted' }, 'Status baca:'), status,
          b.reading_status === 'selesai' ? [h('span', { class: 'small muted' }, 'selesai pada'),
            h('input', { type: 'date', value: b.finished_at || '', style: { maxWidth: '170px' }, title: 'Tanggal selesai dibaca (dipakai untuk hitungan per tahun/bulan)',
              onchange: (e) => run(async () => { await patch('books', b.id, { finished_at: emptyToNull(e.target.value) }); }, 'Tanggal disimpan') })] : null,
          b.file_name ? h('span', { class: 'small muted' }, `File: ${b.file_name}${b.file_path ? '' : ' (tidak disimpan di vault)'}`) : null,
          studyBadge('book_id', b.id)),
        textNotice(b))),
    identityCard(b),
    citeCard(b),
    chaptersCard(b),
    linksCard(b),
    h('div', { class: 'card' },
      h('div', { class: 'row between', style: { marginBottom: '.8rem' } }, h('h2', { style: { margin: 0 } }, 'Catatan bacaan'), saveState),
      isBook(b) && hasSchema('chapters') ? h('h3', { style: { margin: '0 0 .6rem' } }, 'Keseluruhan buku') : null,
      h('div', { class: 'notes-grid' }, fields.map(([key, label, ph, cls]) => {
        const ta = h('textarea', { placeholder: ph, oninput: onEdit });
        ta.value = b[key] || '';
        inputs[key] = ta;
        return h('label', { class: `field ${cls}` }, h('span', null, label), ta);
      })),
      chapterNotesSection(b),
      h('p', { class: 'small muted', style: { marginTop: '.7rem', marginBottom: 0 } }, AI() ? 'Catatan tersimpan otomatis. Saat berdiskusi, Claude membaca catatan ini bersama potongan teks bukunya.' : 'Catatan tersimpan otomatis.')),
    quotesCard(b),
  ];
}

// ---------------------------------------------------------------------
//  BAB / BAGIAN BACAAN
// ---------------------------------------------------------------------
function chaptersOf(id) {
  return S.chapters.filter((c) => c.book_id === id).sort((a, c) => (a.idx ?? 0) - (c.idx ?? 0) || String(a.created_at).localeCompare(String(c.created_at)));
}
function chapterProgress(id) { const l = chaptersOf(id); return { n: l.length, done: l.filter((c) => c.status === 'selesai').length, reading: l.filter((c) => c.status === 'sedang').length }; }
function chapterBadge(b) {
  if (!isBook(b)) return null;
  const { n, done } = chapterProgress(b.id);
  return n ? h('span', { class: `badge ${done === n ? 'ok' : ''}`, title: 'Bab selesai dibaca' }, `${done}/${n} bab`) : null;
}
// Bab yang memuat lokasi tertentu (halaman PDF / bagian e-book), berdasar kolom "lokasi di file".
function chapterAt(b, loc) {
  if (loc == null) return null;
  const list = chaptersOf(b.id).filter((c) => c.loc != null).sort((a, c) => a.loc - c.loc);
  let hit = null;
  for (const c of list) { if (c.loc <= loc) hit = c; else break; }
  return hit;
}
function chapterHasNotes(c) { return CH_NOTE_FIELDS.some(([k]) => c[k] && String(c[k]).trim()); }

// Catatan per bab di dalam kartu "Catatan bacaan"
function chapterNotesSection(b) {
  if (!isBook(b) || !hasSchema('chapters')) return null;
  const list = chaptersOf(b.id);
  const shown = list.filter((c) => chapterHasNotes(c) || S.chOpen.has(c.id));
  const others = list.filter((c) => !shown.includes(c));
  const pick = h('select', { 'aria-label': 'Pilih bab' }, h('option', { value: '' }, others.length ? '— pilih bab —' : '— semua bab sudah punya catatan —'),
    others.map((c) => h('option', { value: c.id }, `${list.indexOf(c) + 1}. ${c.title}`)));
  const addBtn = h('button', { class: 'btn small primary', disabled: !others.length, onclick: () => {
    if (!pick.value) { toast('Pilih babnya dulu.', 'bad'); return; }
    S.chOpen.add(pick.value); S.chExpand.add(pick.value); renderMain();
    setTimeout(() => { const el = document.getElementById(`chn-${pick.value}`); el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); el?.querySelector('textarea')?.focus(); }, 60);
  } }, '+ Tambah catatan bab');
  return h('div', { class: 'chn-section' },
    h('div', { class: 'row between', style: { alignItems: 'flex-end' } },
      h('div', null, h('h3', { style: { margin: 0 } }, 'Catatan per bab'),
        h('p', { class: 'small muted', style: { margin: '.2rem 0 0' } }, 'Isi, argumen penulis, kritik, dan kutipan untuk tiap bab. Catatan di atas tetap untuk keseluruhan buku.')),
      list.length ? h('div', { class: 'row' }, pick, addBtn)
        : h('button', { class: 'btn small', onclick: () => bulkChaptersModal(b) }, 'Buat daftar bab dulu')),
    !list.length ? h('p', { class: 'small muted', style: { margin: 0 } }, 'Buku ini belum punya daftar bab. Tambahkan lewat bagian "Bab / bagian" di atas (atau "Ambil dari daftar isi"), lalu pilih bab untuk dicatat.') : null,
    shown.length ? h('div', { class: 'chn-list' }, shown.map((c) => chapterNoteBlock(b, c, list.indexOf(c) + 1)))
      : list.length ? h('div', { class: 'empty small' }, 'Belum ada catatan bab. Pilih bab lalu klik "+ Tambah catatan bab".') : null);
}
function chapterNoteBlock(b, c, no) {
  const state = h('span', { class: 'save-state' }, chapterHasNotes(c) ? '' : 'Belum ada catatan');
  const tas = {};
  const save = () => scheduleSave(async () => {
    await patch('chapters', c.id, { ...Object.fromEntries(Object.entries(tas).map(([k, el]) => [k, el.value])), updated_at: new Date().toISOString() });
  }, state, `ch:${c.id}`);
  const det = h('details', { class: 'chn', id: `chn-${c.id}`, open: S.chExpand.has(c.id) || (!chapterHasNotes(c)) },
    h('summary', null,
      h('span', { class: 'ch-no' }, String(no)),
      h('span', { class: 'chn-title' }, c.title || '(tanpa judul)', c.author ? h('span', { class: 'muted small' }, ` — ${c.author}`) : null),
      h('span', { class: `badge ${c.status === 'selesai' ? 'ok' : ''}` }, CH_STATUS[c.status || 'belum'])),
    h('div', { class: 'notes-grid' }, CH_NOTE_FIELDS.map(([k, l]) => {
      const ta = h('textarea', { rows: k === 'summary' || k === 'critique' ? 4 : 3, oninput: save,
        placeholder: { summary: 'Bab ini membahas apa saja?', argument: 'Klaim/argumen penulis di bab ini', critique: 'Kritik saya terhadap bab ini', quotes: 'mis. "…" (hlm. 45)', notes: 'Kaitan dengan proyek, pertanyaan lanjutan…' }[k] });
      ta.value = c[k] || '';
      tas[k] = ta;
      return h('label', { class: `field ${k === 'summary' || k === 'critique' || k === 'argument' ? 'full' : ''}` }, h('span', null, l), ta);
    })),
    h('div', { class: 'row between chn-foot' }, state,
      h('div', { class: 'row' },
        h('button', { class: 'btn small ghost', onclick: () => downloadBlob(new Blob([chapterNoteMarkdown(b, { ...c, ...Object.fromEntries(Object.entries(tas).map(([k, el]) => [k, el.value])) })], { type: 'text/markdown;charset=utf-8' }), `${fileTitle(`${b.title} - ${c.title || 'bab'}`)}.md`) }, 'Ekspor bab ini'),
        h('button', { class: 'btn small ghost', onclick: () => run(async () => {
          if (chapterHasNotes(c) && !(await confirmDialog(`Kosongkan catatan bab "${c.title}"? Babnya sendiri tidak dihapus.`, 'Kosongkan'))) return;
          await flushSave();
          await patch('chapters', c.id, Object.fromEntries(CH_NOTE_FIELDS.map(([k]) => [k, ''])));
          S.chOpen.delete(c.id); S.chExpand.delete(c.id); renderMain();
        }) }, 'Kosongkan catatan'))));
  det.addEventListener('toggle', () => { if (det.open) S.chExpand.add(c.id); else S.chExpand.delete(c.id); });
  return det;
}
function chaptersCard(b) {
  if (!isBook(b)) return null;
  if (!hasSchema('chapters')) {
    return h('div', { class: 'card', style: { marginBottom: '1.2rem' } }, h('h2', { style: { marginTop: 0 } }, 'Bab / bagian'),
      h('div', { class: 'notice' }, 'Fitur daftar bab belum aktif. Jalankan ulang file supabase.sql di Supabase (SQL Editor → Run), lalu muat ulang halaman.'));
  }
  const list = chaptersOf(b.id);
  const { n, done } = chapterProgress(b.id);
  const canToc = hasFile(b) && ['pdf', 'epub', 'mobi'].includes(bookKind(b));
  return h('div', { class: 'card chapters', style: { marginBottom: '1.2rem' } },
    h('div', { class: 'row between', style: { marginBottom: '.7rem', alignItems: 'flex-start' } },
      h('div', null, h('h2', { style: { margin: 0 } }, 'Bab / bagian'),
        h('p', { class: 'small muted', style: { margin: '.2rem 0 0' } }, n ? `${done} dari ${n} bab selesai dibaca` : 'Daftar bab beserta isi ringkas dan status bacanya — berguna bila hanya membaca bab tertentu, atau untuk antologi/kumpulan artikel.')),
      h('div', { class: 'row' },
        canToc ? h('button', { class: 'btn small', title: 'Ambil daftar bab dari daftar isi (bookmark) file', onclick: () => run(() => importTocFromFile(b)) }, 'Ambil dari daftar isi') : null,
        h('button', { class: 'btn small', onclick: () => bulkChaptersModal(b) }, 'Tambah beberapa'),
        h('button', { class: 'btn small primary', onclick: () => chapterModal(b, null) }, '+ Bab'))),
    n ? h('div', { class: 'progress ch-progress', title: `${Math.round((done / n) * 100)}% bab selesai` }, h('div', { style: { width: `${Math.round((done / n) * 100)}%` } })) : null,
    n ? h('div', { class: 'ch-list' }, list.map((c, i) => chapterRow(b, c, i, list)))
      : h('div', { class: 'empty small' }, canToc ? 'Belum ada daftar bab. Klik "Ambil dari daftar isi" atau tambahkan manual.' : 'Belum ada daftar bab.'));
}
// Menu titik tiga (⋯) kecil
function moreMenu(items, label = 'Pilihan lain') {
  const menu = h('div', { class: 'more-pop hidden', role: 'menu' });
  const btn = h('button', { class: 'more-btn', type: 'button', title: label, 'aria-label': label, 'aria-haspopup': 'true' }, '⋯');
  const close = () => { menu.classList.add('hidden'); document.removeEventListener('click', onDoc, true); };
  const onDoc = (e) => { if (!wrap.contains(e.target)) close(); };
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('.more-pop:not(.hidden)').forEach((m) => m.classList.add('hidden'));
    menu.classList.toggle('hidden');
    if (!menu.classList.contains('hidden')) document.addEventListener('click', onDoc, true);
  });
  setKids(menu, items.filter(Boolean).map(([lb, fn, opts = {}]) => h('button', {
    type: 'button', role: 'menuitem', class: opts.danger ? 'danger' : '', disabled: Boolean(opts.disabled),
    onclick: () => { close(); fn(); },
  }, lb)));
  const wrap = h('div', { class: 'more-wrap' }, btn, menu);
  return wrap;
}
function chapterRow(b, c, i, list) {
  const st = selectEl(CH_STATUS, c.status || 'belum', {
    class: `ch-status s-${c.status || 'belum'}`, 'aria-label': `Status bab ${c.title}`,
    onchange: (e) => run(() => setChapterStatus(b, c, e.target.value)),
  });
  const sub = [c.author, c.pages ? `hlm. ${c.pages}` : null, c.status === 'selesai' && c.finished_at ? `selesai ${fmtDate(c.finished_at)}` : null].filter(Boolean).join(' · ');
  const canOpen = c.loc != null && hasFile(b);
  return h('div', { class: `ch-row s-${c.status || 'belum'}` },
    h('span', { class: 'ch-no' }, String(i + 1)),
    h('div', { class: 'ch-main' },
      h('button', { class: 'ch-title', title: 'Buka isi & catatan bab', onclick: () => chapterModal(b, c) }, c.title || '(tanpa judul)'),
      sub ? h('div', { class: 'small muted' }, sub) : null,
      c.summary ? h('div', { class: 'small ch-sum' }, c.summary.length > 240 ? `${c.summary.slice(0, 240)}…` : c.summary) : null),
    h('div', { class: 'ch-actions' },
      chapterHasNotes(c) ? h('span', { class: 'badge ok', title: 'Bab ini punya catatan' }, 'catatan') : null,
      st,
      canOpen ? h('button', { class: 'btn small ch-open', title: `Buka file di ${locLabel(b, c.loc)}`, onclick: () => run(() => openBookAt(b, c.loc)) }, 'Buka')
        : h('span', { class: 'ch-open-slot', 'aria-hidden': 'true' }),
      moreMenu([
        ['Ubah bab & catatan', () => chapterModal(b, c)],
        ['Tulis catatan bab di bawah', () => { S.chOpen.add(c.id); renderMain(); setTimeout(() => document.getElementById(`chn-${c.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); }],
        ['Pindah ke atas', () => run(() => moveChapter(list, i, -1)), { disabled: i === 0 }],
        ['Pindah ke bawah', () => run(() => moveChapter(list, i, 1)), { disabled: i === list.length - 1 }],
        ['Hapus bab', () => run(async () => {
          if (!(await confirmDialog(`Hapus bab "${c.title}" beserta catatannya?`))) return;
          await removeRow('chapters', c.id); renderMain();
        }), { danger: true }],
      ], `Pilihan untuk bab ${c.title}`)));
}
async function setChapterStatus(b, c, status) {
  await patch('chapters', c.id, { status, finished_at: status === 'selesai' ? (c.finished_at || todayKey()) : null, updated_at: new Date().toISOString() });
  const cur = book(b.id);
  const { n, done } = chapterProgress(b.id);
  if (status !== 'belum' && cur.reading_status === 'belum') {
    await patch('books', b.id, readingFields(cur, 'sedang'));
    toast('Status bacaan ikut menjadi "Sedang dibaca".', 'ok');
  }
  renderMain();
  if (status === 'selesai' && n && done === n && book(b.id).reading_status !== 'selesai'
    && await confirmDialog(`Semua ${n} bab "${cur.title}" sudah selesai. Tandai bacaan ini "Selesai" juga?`, 'Tandai selesai')) {
    await patch('books', b.id, readingFields(book(b.id), 'selesai'));
    toast('Bacaan ditandai selesai.', 'ok');
    renderMain();
  }
}
async function moveChapter(list, i, d) {
  const j = i + d;
  if (j < 0 || j >= list.length) return;
  const order = [...list];
  [order[i], order[j]] = [order[j], order[i]];
  for (let k = 0; k < order.length; k++) if (order[k].idx !== k) await patch('chapters', order[k].id, { idx: k });
  renderMain();
}
function nextIdx(bookId) { return chaptersOf(bookId).reduce((m, c) => Math.max(m, (c.idx ?? 0) + 1), 0); }
async function insertChapters(b, items) {
  if (!items.length) return [];
  const start = nextIdx(b.id);
  const rows = items.map((x, i) => ({ book_id: b.id, idx: start + i, title: String(x.title || '').slice(0, 300), author: x.author || '', pages: x.pages || '', loc: x.loc ?? null, status: 'belum' }));
  const out = [];
  for (let i = 0; i < rows.length; i += 100) {
    const { data, error } = await sb.from('chapters').insert(rows.slice(i, i + 100)).select();
    if (error) throw error;
    S.chapters.push(...(data || []));
    out.push(...(data || []));
  }
  return out;
}
function chapterModal(b, c) {
  const isNew = !c;
  const title = h('input', { type: 'text', value: c?.title || '' });
  const author = h('input', { type: 'text', value: c?.author || '', placeholder: 'isi bila berbeda dari penulis buku (antologi)' });
  const pages = h('input', { type: 'text', value: c?.pages || '', placeholder: 'mis. 45–78' });
  const loc = h('input', { type: 'number', min: '1', value: c?.loc ?? '', placeholder: isEbook(b) ? 'nomor bagian' : 'halaman PDF', style: { maxWidth: '150px' } });
  const status = selectEl(CH_STATUS, c?.status || 'belum');
  const tas = {};
  const notes = h('div', { class: 'notes-grid ch-notes' }, CH_NOTE_FIELDS.map(([k, l]) => {
    const ta = h('textarea', { rows: k === 'summary' ? 4 : 3, placeholder: k === 'summary' ? 'Bab ini membahas apa saja? Konsep, kasus, sumber yang dipakai…' : '' });
    ta.value = c?.[k] || '';
    tas[k] = ta;
    return h('label', { class: `field ${k === 'summary' || k === 'critique' ? 'full' : ''}` }, h('span', null, l), ta);
  }));
  const collect = () => ({
    title: title.value.trim(), author: author.value.trim(), pages: pages.value.trim(), loc: loc.value ? Math.max(1, parseInt(loc.value, 10) || 1) : null,
    ...Object.fromEntries(Object.entries(tas).map(([k, el]) => [k, el.value])), updated_at: new Date().toISOString(),
  });
  const actions = [];
  if (!isNew) {
    actions.push({
      label: 'Hapus', kind: 'danger', left: true, onClick: async () => {
        if (!(await confirmDialog(`Hapus bab "${c.title}" beserta catatannya?`))) return true;
        await removeRow('chapters', c.id);
        renderMain();
        return false;
      },
    });
    actions.push({
      label: 'Ekspor catatan bab', left: true, onClick: () => {
        const cur = { ...c, ...collect() };
        downloadBlob(new Blob([chapterNoteMarkdown(b, cur)], { type: 'text/markdown;charset=utf-8' }), `${fileTitle(`${b.title} - ${cur.title || 'bab'}`)}.md`);
        return true;
      },
    });
  }
  actions.push({ label: 'Batal' }, {
    label: 'Simpan', kind: 'primary', onClick: async () => {
      const v = collect();
      if (!v.title) { toast('Isi judul bab.', 'bad'); return true; }
      if (isNew) {
        const [row] = await insertChapters(b, [v]);
        if (CH_NOTE_FIELDS.some(([k]) => v[k])) await patch('chapters', row.id, v);
        if (status.value !== 'belum') { await setChapterStatus(b, S.chapters.find((x) => x.id === row.id), status.value); return false; }
      } else {
        const changed = (c.status || 'belum') !== status.value;
        await patch('chapters', c.id, v);
        if (changed) { await setChapterStatus(b, S.chapters.find((x) => x.id === c.id), status.value); return false; }
      }
      renderMain();
      return false;
    },
  });
  openModal(isNew ? 'Tambah bab' : 'Bab & catatannya', h('div', { class: 'stack' },
    field('Judul bab / artikel', title),
    h('div', { class: 'row' }, field('Penulis bab', author), field('Halaman cetak', pages)),
    h('div', { class: 'row' },
      hasFile(b) ? field(isEbook(b) ? 'Lokasi di e-book (bagian ke-)' : 'Lokasi di file (halaman PDF ke-)', loc, 'Untuk tombol "Buka" dan menandai bab pada hasil Cari Isi.') : null,
      field('Status baca', status)),
    notes), actions, { noFocus: !isNew });
}
function bulkChaptersModal(b) {
  const ta = h('textarea', { rows: 10, placeholder: 'Satu bab per baris. Boleh ditambah penulis dan halaman dengan tanda |\n\nPendahuluan\nBab 1: Kolonialitas dan Modernitas | Walter Mignolo | 1–34\nBab 2: … | | 35–60' });
  openModal('Tambah beberapa bab sekaligus', h('div', { class: 'stack' }, ta,
    h('p', { class: 'small muted', style: { margin: 0 } }, 'Format: Judul | Penulis | Halaman cetak. Penulis dan halaman boleh dikosongkan. Bab ditambahkan di akhir daftar.')), [
    { label: 'Batal' },
    {
      label: 'Tambahkan', kind: 'primary', onClick: async () => {
        const items = ta.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
          const [t, a, p] = l.split('|').map((x) => (x || '').trim());
          return { title: t.replace(/^[-*•]\s*/, ''), author: a || '', pages: p || '' };
        }).filter((x) => x.title);
        if (!items.length) { toast('Belum ada baris bab.', 'bad'); return true; }
        await insertChapters(b, items);
        toast(`${items.length} bab ditambahkan.`, 'ok');
        renderMain();
        return false;
      },
    }]);
}
// Daftar isi file -> calon daftar bab (level teratas; turun satu tingkat bila level atas terlalu sedikit)
function chaptersFromToc(toc, kind, pageCount) {
  let items = toc.filter((t) => (t.level || 0) === 0);
  if (items.length < 3 && toc.some((t) => (t.level || 0) === 1)) items = toc.filter((t) => (t.level || 0) <= 1);
  const seen = new Set();
  items = items.filter((t) => { const k = `${t.title}|${t.loc}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 200);
  return items.map((t, i) => {
    let pages = '';
    if (kind === 'pdf' && t.loc) {
      const next = items.slice(i + 1).find((x) => x.loc && x.loc > t.loc);
      const end = next ? next.loc - 1 : pageCount;
      pages = end && end > t.loc ? `${t.loc}–${end}` : String(t.loc);
    }
    return { title: t.title, loc: t.loc ?? null, pages: '', fileRange: pages };
  });
}
async function offerTocImport(b, result) {
  if (!b || !isBook(b) || !hasSchema('chapters') || !result?.toc?.length || chaptersOf(b.id).length) return;
  const items = chaptersFromToc(result.toc, result.kind, result.pageCount);
  if (items.length < 2) return;
  if (await confirmDialog(`Daftar isi file berisi ${items.length} bab/bagian (mis. "${items[0].title}"). Jadikan daftar bab bacaan ini? Anda tetap bisa mengubah, menghapus, atau menambah bab sesudahnya.`, 'Jadikan daftar bab')) {
    await run(async () => { await insertChapters(b, items); renderMain(); }, `${items.length} bab ditambahkan.`);
  }
}
async function importTocFromFile(b) {
  const f = await getBookFile(b);
  if (!f) return;
  const kind = fileKind(f.name, f.type);
  let toc = [];
  let pageCount = null;
  const prog = progressModal('Membaca daftar isi');
  try {
    prog.set('Membaca file…', 0.4);
    if (kind === 'pdf') {
      const doc = await openPdf(f);
      try { toc = await pdfOutline(doc); pageCount = doc.numPages; } finally { await closePdf(doc); }
    } else if (kind === 'epub' || kind === 'mobi') {
      const eb = ebookCache.get(b.id) || await parseEbook(f, kind);
      ebookCache.set(b.id, eb);
      toc = eb.toc.map((t) => ({ title: t.title, loc: t.section + 1, level: t.level || 0 }));
    }
  } finally { prog.close(); }
  const items = chaptersFromToc(toc, kind, pageCount);
  if (!items.length) {
    toast(kind === 'pdf' ? 'PDF ini tidak punya daftar isi digital (bookmark). Tambahkan bab manual lewat "Tambah beberapa".' : 'Daftar isi tidak ditemukan di file ini.', 'bad');
    return;
  }
  const existing = chaptersOf(b.id).length;
  let mode = 'add';
  if (existing) {
    mode = await choiceDialog(`Ditemukan ${items.length} entri daftar isi. Bacaan ini sudah punya ${existing} bab.`, [['add', 'Tambahkan di akhir'], ['replace', 'Ganti daftar lama']],
      '"Ganti daftar lama" menghapus bab yang ada beserta catatan per babnya.');
    if (!mode) return;
    if (mode === 'replace' && !(await confirmDialog(`Hapus ${existing} bab lama beserta catatannya, lalu ganti dengan ${items.length} bab dari daftar isi?`, 'Ganti'))) return;
  } else if (!(await confirmDialog(`Tambahkan ${items.length} bab dari daftar isi (mis. "${items[0].title}")?`, 'Tambahkan'))) return;
  if (mode === 'replace') {
    const { error } = await sb.from('chapters').delete().eq('book_id', b.id);
    if (error) throw error;
    S.chapters = S.chapters.filter((c) => c.book_id !== b.id);
  }
  await insertChapters(b, items);
  toast(`${items.length} bab ditambahkan.`, 'ok');
  renderMain();
}

// ---------------------------------------------------------------------
//  CARI ISI BACAAN
// ---------------------------------------------------------------------
function highlight(snippet) {
  // Penanda [[ ]] dari database diubah menjadi <mark> tanpa innerHTML.
  return String(snippet).split(/\[\[|\]\]/).map((part, i) => (i % 2 ? h('mark', null, part) : part));
}
async function openFileAtPage(b, page) {
  const w = window.open('', '_blank');
  const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(b.file_path, 3600);
  if (error) { w?.close(); throw error; }
  const url = data.signedUrl + (page ? `#page=${page}` : '');
  if (w) w.location.href = url; else location.href = url;
}
// Membuka bacaan di lokasi tertentu (halaman PDF atau bagian e-book), tersimpan di vault atau tidak.
// Membuka bacaan. File yang tidak disimpan di vault tapi punya tautan Drive selalu langsung dibuka di Drive.
function openBookAt(b, loc) {
  if (!b.file_path && b.file_link) {
    const w = window.open(b.file_link, '_blank');
    if (w) { try { w.opener = null; } catch { /* abaikan */ } }
    if (!w) toast('Tab Drive diblokir browser. Izinkan pop-up untuk situs ini.', 'bad');
    else if (loc) toast(`Google Drive tidak bisa langsung melompat ke ${locLabel(b, loc)}; gulir manual ke sana. Untuk langsung ke lokasi itu, pakai "Buka dari perangkat" di halaman bacaan.`);
    return Promise.resolve();
  }
  return openLocal(b, loc);
}
// Membuka dari vault, atau dari file di perangkat (bisa langsung ke halaman/bagian tertentu).
async function openLocal(b, loc) {
  const kind = bookKind(b);
  if (kind === 'epub' || kind === 'mobi') { await openReader(b, loc || 1); return; }
  if (b.file_path) { await openFileAtPage(b, kind === 'pdf' ? loc : null); return; }
  const f = await getBookFile(b);
  if (!f) return;
  showFileViewer(b, f, kind === 'pdf' ? loc : null);
}
function choiceDialog(message, options, hint) {
  return new Promise((resolve) => {
    let answered = false;
    const m = openModal('Buka file', h('div', { class: 'stack' }, h('p', { style: { margin: 0 } }, message), hint ? h('p', { class: 'small muted', style: { margin: 0 } }, hint) : null), [
      { label: 'Batal', onClick: () => { answered = true; resolve(null); } },
      ...options.map(([v, l], i) => ({ label: l, kind: i === options.length - 1 ? 'primary' : '', onClick: () => { answered = true; resolve(v); } }))], { noFocus: true });
    const obs = new MutationObserver(() => { if (!document.body.contains(m.box)) { obs.disconnect(); if (!answered) resolve(null); } });
    obs.observe(document.body, { childList: true });
  });
}
function readerShell(b, headExtra, body, onClose) {
  const ov = h('div', { class: 'reader-ov', role: 'dialog', 'aria-modal': 'true' });
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); onClose?.(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); ov.dispatchEvent(new CustomEvent('rkey', { detail: e })); };
  document.addEventListener('keydown', onKey);
  setKids(ov, h('div', { class: 'reader-head' },
    h('div', { class: 'reader-title' }, h('strong', null, b.title), h('span', { class: 'small muted' }, [b.author, b.file_name].filter(Boolean).join(' · '))),
    headExtra,
    h('button', { class: 'btn small', onclick: close }, 'Tutup ✕')), body);
  document.body.append(ov);
  return { ov, close };
}
// PDF/TXT dari perangkat ditampilkan di dalam situs (tanpa pop-up), langsung ke halaman yang diminta.
function showFileViewer(b, f, page) {
  const url = URL.createObjectURL(f);
  const isPdf = fileKind(f.name, f.type) === 'pdf';
  const frame = h('iframe', { class: 'reader-frame', title: b.title, src: url + (isPdf && page ? `#page=${page}` : '') });
  readerShell(b, isPdf && page ? h('span', { class: 'badge' }, `hlm. ${page}`) : null, frame, () => setTimeout(() => URL.revokeObjectURL(url), 2000));
}
async function openReader(b, loc = 1) {
  let eb = ebookCache.get(b.id);
  if (!eb) {
    const f = await getBookFile(b);
    if (!f) return;
    const prog = progressModal('Membuka e-book');
    try {
      prog.set('Membaca e-book…', 0.5);
      eb = await parseEbook(f, fileKind(f.name, f.type) === 'mobi' || bookKind(b) === 'mobi' ? 'mobi' : 'epub');
      ebookCache.set(b.id, eb);
    } finally { prog.close(); }
  }
  showReader(b, eb, Math.max(0, (Number(loc) || 1) - 1));
}
let readerFont = 1;
function showReader(b, eb, start) {
  const body = h('article', { class: 'reader-text' });
  const pos = h('span', { class: 'small muted reader-pos' });
  const toc = h('nav', { class: 'reader-toc' },
    h('div', { class: 'eyebrow' }, 'Daftar isi'),
    (eb.toc.length ? eb.toc : eb.sections.map((sec, i) => ({ title: sec.title || `Bagian ${i + 1}`, section: i, level: 0 })))
      .map((t) => h('button', { 'data-s': String(t.section), style: { paddingLeft: `${0.6 + (t.level || 0) * 0.9}rem` }, onclick: () => show(t.section) }, t.title)));
  let cur = start;
  const applyFont = () => { body.style.fontSize = `${readerFont}rem`; };
  async function show(i) {
    cur = Math.max(0, Math.min(eb.sections.length - 1, i));
    pos.textContent = `Bagian ${cur + 1} dari ${eb.sections.length}`;
    setKids(body, h('p', { class: 'muted' }, 'Memuat…'));
    try { setKids(body, await eb.render(cur)); } catch (e) { setKids(body, h('div', { class: 'notice bad' }, errMsg(e))); }
    body.parentElement && (body.parentElement.scrollTop = 0);
    let activeBtn = null;
    toc.querySelectorAll('button').forEach((x) => { const on = Number(x.dataset.s) === cur; x.classList.toggle('active', on); if (on && !activeBtn) activeBtn = x; });
    activeBtn?.scrollIntoView({ block: 'nearest' });
  }
  body.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-section]');
    if (a) { e.preventDefault(); show(Number(a.dataset.section)); }
  });
  const head = h('div', { class: 'row reader-tools' },
    h('button', { class: 'btn small', title: 'Bagian sebelumnya (←)', onclick: () => show(cur - 1) }, '‹'), pos,
    h('button', { class: 'btn small', title: 'Bagian berikutnya (→)', onclick: () => show(cur + 1) }, '›'),
    h('button', { class: 'btn small ghost', title: 'Perkecil huruf', onclick: () => { readerFont = Math.max(0.8, readerFont - 0.1); applyFont(); } }, 'A−'),
    h('button', { class: 'btn small ghost', title: 'Perbesar huruf', onclick: () => { readerFont = Math.min(1.6, readerFont + 0.1); applyFont(); } }, 'A+'));
  const { ov } = readerShell(b, head, h('div', { class: 'reader-main' }, toc, h('div', { class: 'reader-scroll' }, body)));
  ov.append(readerSelectionTools(b, body, () => cur));
  ov.addEventListener('rkey', (ev) => {
    const e = ev.detail;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return;
    if (e.key === 'ArrowRight') show(cur + 1);
    if (e.key === 'ArrowLeft') show(cur - 1);
  });
  applyFont();
  show(start);
}
function viewCari() {
  const input = h('input', { type: 'search', value: S.searchQuery, placeholder: 'mis. delinking   atau   "late antiquity"   atau   gender -barat', style: { flex: '1', minWidth: '220px' } });
  const scope = h('select', { value: S.searchScope, style: { maxWidth: '240px' } },
    h('option', { value: 'all' }, 'Semua bacaan'),
    S.themes.map((t) => h('option', { value: t.id }, `Isu: ${t.name}`)));
  const results = h('div', { class: 'stack' });
  const btn = h('button', { class: 'btn primary', type: 'submit' }, 'Cari');
  const withText = S.books.filter((b) => b.text_status === 'ok');
  const withoutText = S.books.filter((b) => hasFile(b) && b.text_status !== 'ok');

  const doSearch = async () => {
    const q = input.value.trim();
    S.searchQuery = q;
    S.searchScope = scope.value;
    if (!q) { results.replaceChildren(); return; }
    btn.disabled = true;
    results.replaceChildren(h('p', { class: 'muted' }, 'Mencari…'));
    try {
      const ids = scope.value === 'all' ? null : S.books.filter((b) => (b.theme_ids || []).includes(scope.value)).map((b) => b.id);
      if (ids && !ids.length) { results.replaceChildren(h('div', { class: 'empty' }, 'Isu ini belum punya bacaan.')); return; }
      const { data, error } = await sb.rpc('search_library', { q, filter_book_ids: ids, max_results: 80 });
      if (error) throw error;
      const hits = data || [];
      if (!hits.length) {
        results.replaceChildren(h('div', { class: 'empty' }, 'Tidak ditemukan. Coba kata lain, ejaan lain (mis. hadis / hadith / hadits), atau tanpa tanda kutip.'));
        return;
      }
      const groups = new Map();
      for (const x of hits) { if (!groups.has(x.book_id)) groups.set(x.book_id, []); groups.get(x.book_id).push(x); }
      setKids(results,
        h('p', { class: 'small muted' }, `${hits.length} tempat ditemukan di ${groups.size} bacaan${hits.length >= 80 ? ' (ditampilkan 80 teratas; persempit pencarian bila perlu)' : ''}.`),
        [...groups.entries()].map(([bookId, list]) => {
          const b = book(bookId);
          if (!b) return null;
          list.sort((a, c) => a.chunk_index - c.chunk_index);
          return h('div', { class: 'card stack', style: { gap: '.5rem' } },
            h('div', { class: 'row between' },
              h('div', null,
                h('a', { href: `#buku/${b.id}`, onclick: (e) => { e.preventDefault(); go('perpustakaan', { bookId: b.id }); }, style: { fontFamily: 'var(--serif)', fontWeight: 600, fontSize: '1.05rem' } }, b.title),
                h('div', { class: 'small muted' }, [b.author, b.year].filter(Boolean).join(' · '))),
              h('span', { class: 'badge' }, `${list.length} hasil`)),
            h('div', { class: 'list' }, list.map((x) => h('div', { class: 'item' },
              h('span', { class: 'badge', style: { minWidth: '62px', textAlign: 'center' } }, x.page_from == null ? `bag. ${x.chunk_index + 1}` : locLabel(b, x.page_from, x.page_to)),
              h('div', { class: 'grow small', style: { lineHeight: 1.6 } }, highlight(x.snippet), chapterAt(b, x.page_from) ? h('div', { class: 'muted', style: { fontSize: '.78rem' } }, `Bab: ${chapterAt(b, x.page_from).title}`) : null),
              hasSchema('research') ? h('button', { class: 'btn small ghost', title: 'Simpan potongan ini ke Bank Kutipan (bisa disunting dulu)', onclick: () => quoteModal(null, { book_id: b.id, chapter_id: chapterAt(b, x.page_from)?.id || null, text: String(x.snippet).replace(/\[\[|\]\]/g, '').replace(/\s*…\s*/g, ' … ').trim(), page: !isEbook(b) && x.page_from != null ? String(x.page_from) : '' }) }, '❝') : null,
              x.page_from != null && hasFile(b) ? h('button', { class: 'btn small', title: b.file_path ? 'Buka di lokasi ini' : 'File tidak disimpan di vault: buka lewat Drive atau pilih file dari perangkat', onclick: () => run(() => openBookAt(b, x.page_from)) }, 'Buka') : null))));
        }));
    } catch (e) {
      console.error(e);
      results.replaceChildren(h('div', { class: 'notice bad' }, /search_library/.test(e.message || '') ? 'Fungsi pencarian belum ada di database. Jalankan ulang file supabase.sql di Supabase (aman dijalankan ulang).' : errMsg(e)));
    } finally { btn.disabled = false; }
  };
  const form = h('form', { class: 'row', onsubmit: (e) => { e.preventDefault(); doSearch(); } }, input, scope, btn);
  if (S.searchQuery) setTimeout(doSearch, 0);
  setTimeout(() => input.focus(), 30);

  return [
    h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Cari Isi Bacaan'),
      h('p', { class: 'muted' }, `Mencari kata atau frasa di dalam teks ${withText.length} bacaan yang sudah terbaca — termasuk file yang tidak disimpan di vault (mis. tetap di Google Drive), selama teksnya sudah diambil.`))),
    h('div', { class: 'card stack' }, form,
      h('details', { class: 'small muted' }, h('summary', null, 'Cara menulis pencarian'),
        h('ul', { style: { margin: '.4rem 0 0', paddingLeft: '1.2em' } },
          h('li', null, h('code', null, 'kolonialitas modernitas'), ' — halaman yang memuat kedua kata'),
          h('li', null, h('code', null, '"late antiquity"'), ' — frasa persis (pakai tanda kutip)'),
          h('li', null, h('code', null, 'hadis or hadith or hadits'), ' — salah satu kata'),
          h('li', null, h('code', null, 'gender -barat'), ' — buang hasil yang memuat kata "barat"'),
          h('li', null, 'Huruf besar/kecil tidak berpengaruh, tetapi tanda diakritik berpengaruh (ḥadīth ≠ hadith). Pencarian mencocokkan kata utuh, bukan potongan kata.'))),
      withoutText.length ? h('p', { class: 'small', style: { margin: 0, color: 'var(--warn)' } },
        `${withoutText.length} bacaan tidak ikut dicari karena teksnya tidak terbaca atau belum diproses: `,
        withoutText.slice(0, 5).map((b, i) => [i ? ', ' : '', h('a', { href: `#buku/${b.id}`, onclick: (e) => { e.preventDefault(); go('perpustakaan', { bookId: b.id }); } }, b.title)]),
        withoutText.length > 5 ? ', …' : '') : null),
    results,
  ];
}

// ---------------------------------------------------------------------
//  KERANGKA BERPIKIR
// ---------------------------------------------------------------------
function bookPicker(selected, { height } = {}) {
  const set = new Set(selected || []);
  const boxes = [];
  const sync = () => boxes.forEach((cb) => { cb.checked = set.has(cb.dataset.id); });
  const search = h('input', { type: 'search', placeholder: 'Saring judul…' });
  const list = h('div', { class: 'check-list', style: height ? { maxHeight: height } : null });
  const groups = [...S.themes.map((t) => ({ name: t.name, books: S.books.filter((b) => (b.theme_ids || []).includes(t.id)) })),
    { name: 'Tanpa isu', books: S.books.filter((b) => !(b.theme_ids || []).some((id) => theme(id))) }].filter((g) => g.books.length);
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    boxes.length = 0;
    setKids(list, ...(groups.length ? groups.map((g) => {
      const items = g.books.filter((b) => !q || `${b.title} ${b.author}`.toLowerCase().includes(q));
      if (!items.length) return null;
      return [
        h('div', { class: 'group' }, h('span', null, g.name), h('button', {
          type: 'button', class: 'btn small ghost', onclick: () => {
            const all = items.every((b) => set.has(b.id));
            items.forEach((b) => (all ? set.delete(b.id) : set.add(b.id)));
            sync();
          },
        }, 'pilih/lepas semua')),
        items.map((b) => {
          const cb = h('input', { type: 'checkbox', 'data-id': b.id, checked: set.has(b.id), onchange: (e) => { if (e.target.checked) set.add(b.id); else set.delete(b.id); sync(); } });
          boxes.push(cb);
          return h('label', null, cb, h('span', null, b.title, h('span', { class: 'muted small' }, b.author ? ` — ${b.author}` : ''), ' ', b.text_status === 'ok' ? null : h('span', { class: 'badge' }, 'catatan saja')));
        }),
      ];
    }) : [h('div', { class: 'muted small' }, 'Perpustakaan masih kosong.')]));
  };
  search.addEventListener('input', draw);
  draw();
  return { el: h('div', { class: 'stack', style: { gap: '.4rem' } }, search, list), get: () => [...set].filter((id) => book(id)) };
}

function viewKerangka() {
  const list = [...S.frameworks].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
  if (!S.frameworkId || !S.frameworks.some((f) => f.id === S.frameworkId)) S.frameworkId = list[0]?.id || null;
  const f = S.frameworks.find((x) => x.id === S.frameworkId);
  const newFw = () => run(async () => {
    const x = await upsert('frameworks', { title: 'Kerangka tanpa judul', content: '' });
    go('kerangka', { frameworkId: x.id });
  });
  return [
    h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Kerangka Berpikir'),
      h('p', { class: 'muted' }, AI() ? 'Tulis posisi, pertanyaan, dan konsep kunci Anda sebagai teks atau peta pikiran; tautkan ke isu dan bacaan; lalu uji bersama Claude.' : 'Tulis posisi, pertanyaan, dan konsep kunci Anda sebagai teks atau peta pikiran, lalu tautkan ke isu dan bacaan.'))),
    h('div', { class: 'split' },
      h('aside', { class: 'card' },
        h('button', { class: 'btn primary', style: { width: '100%', justifyContent: 'center', marginBottom: '.6rem' }, onclick: newFw }, '+ Kerangka baru'),
        h('div', { class: 'side-list' }, list.map((x) => h('button', { class: x.id === S.frameworkId ? 'active' : '', onclick: () => go('kerangka', { frameworkId: x.id }) },
          x.title, h('span', { class: 'date' }, new Date(x.updated_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })))))),
      f ? frameworkEditor(f) : h('div', { class: 'empty' }, 'Belum ada kerangka berpikir. Klik "+ Kerangka baru".')),
  ];
}
function frameworkEditor(f) {
  const saveState = h('span', { class: 'save-state' }, 'Tersimpan otomatis');
  const title = h('input', { type: 'text', value: f.title, style: { fontFamily: 'var(--serif)', fontSize: '1.3rem', fontWeight: 600 } });
  const content = h('textarea', {
    class: 'big',
    placeholder: 'Contoh struktur:\n\n1. Pertanyaan pokok\n2. Posisi/argumen sementara saya\n3. Konsep kunci & definisi kerja\n4. Dengan siapa saya berdialog (setuju/menolak) dan mengapa\n5. Asumsi yang perlu diuji\n6. Celah penelitian\n\nTips: tulis sebagai poin bertingkat (1., 1.1, atau - dengan inden) agar bisa diubah otomatis menjadi peta pikiran.',
  });
  content.value = f.content || '';
  const themes = themeCheckboxes(f.theme_ids);
  const picker = bookPicker(f.book_ids, { height: '220px' });
  const mmOk = hasSchema('frameworks');
  let mm = null; // editor peta pikiran (dibuat saat tab Peta dibuka)
  const collect = () => {
    const row = { title: title.value.trim() || 'Kerangka tanpa judul', content: content.value, theme_ids: themes.get(), book_ids: picker.get(), updated_at: new Date().toISOString() };
    if (mmOk && mm) row.mindmap = mm.data;
    return row;
  };
  const doSave = () => patch('frameworks', f.id, collect());
  const onEdit = () => scheduleSave(doSave, saveState);
  title.addEventListener('input', onEdit);
  content.addEventListener('input', onEdit);
  themes.el.addEventListener('change', onEdit);
  picker.el.addEventListener('change', onEdit);
  picker.el.addEventListener('click', (e) => { if (e.target.tagName === 'BUTTON') onEdit(); });

  const textPane = h('div', { class: 'stack' }, content);
  const mapPane = h('div', { class: 'stack mm-pane' });
  const fname = () => fileTitle(title.value.trim() || 'Peta pikiran');
  const exportMap = async (kind) => {
    if (!mm) return;
    const d = mm.data;
    if (kind === 'png') downloadBlob(await mapToPng(d), `${fname()}.png`);
    if (kind === 'opml') downloadBlob(new Blob([mapToOpml(d)], { type: 'text/x-opml;charset=utf-8' }), `${fname()}.opml`);
    if (kind === 'md') downloadBlob(new Blob([mapToMarkdown(d)], { type: 'text/markdown;charset=utf-8' }), `${fname()}.md`);
    if (kind === 'pdf') {
      const w = window.open('', '_blank');
      if (!w) { toast('Jendela cetak diblokir browser. Izinkan pop-up untuk situs ini.', 'bad'); return; }
      w.document.open();
      w.document.write(`<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>${escHtml(fname())}</title><style>@page{size:landscape;margin:12mm}html,body{margin:0}body{font-family:Poppins,Arial,sans-serif;padding:8mm}h1{font:600 14pt Georgia,serif;color:#10234a;margin:0 0 6mm}svg{width:100%;height:auto;max-height:170mm}</style></head><body><h1>${escHtml(title.value.trim())}</h1>${mapToSvg(d, { background: false })}</body></html>`);
      w.document.close();
      setTimeout(() => { try { w.focus(); w.print(); } catch { /* abaikan */ } }, 500);
    }
  };
  const buildMap = () => {
    if (!mmOk) {
      setKids(mapPane, h('div', { class: 'notice' }, 'Peta pikiran belum aktif. Jalankan ulang file supabase.sql di Supabase (SQL Editor → Run), lalu muat ulang halaman.'));
      return;
    }
    if (mm) return;
    const cur = S.frameworks.find((x) => x.id === f.id) || f;
    const start = cur.mindmap && cur.mindmap.id ? cur.mindmap : (content.value.trim() ? mapFromText(content.value, title.value.trim() || 'Gagasan utama') : newMap(title.value.trim() || 'Gagasan utama'));
    mm = mindMapEditor({ value: JSON.parse(JSON.stringify(start)), title: title.value.trim(), onChange: onEdit });
    const fullBtn = h('button', { class: 'btn small ghost', title: 'Layar penuh', onclick: () => { mapPane.classList.toggle('mm-full'); fullBtn.textContent = mapPane.classList.contains('mm-full') ? 'Keluar layar penuh' : 'Layar penuh'; setTimeout(() => mm.fit(), 50); } }, 'Layar penuh');
    const tb = (label, fn, t) => h('button', { class: 'btn small', title: t || label, onclick: fn }, label);
    setKids(mapPane,
      h('div', { class: 'row mm-toolbar' },
        tb('+ Anak', () => mm.addChild(), 'Tambah cabang di bawah gagasan terpilih (Tab)'),
        tb('+ Saudara', () => mm.addSibling(), 'Tambah gagasan setingkat (Enter)'),
        tb('Ubah teks', () => mm.edit(), 'Ubah teks gagasan terpilih (F2 / klik dua kali)'),
        tb('Hapus', () => mm.remove(), 'Hapus gagasan terpilih (Delete)'),
        h('span', { class: 'mm-sep' }),
        tb('−', () => mm.zoom(1 / 1.2), 'Perkecil'), tb('+', () => mm.zoom(1.2), 'Perbesar'), tb('Pas layar', () => mm.fit()),
        fullBtn,
        h('span', { class: 'spacer' }),
        tb('Buat dari teks', async () => {
          if (!content.value.trim()) { toast('Tab Teks masih kosong.', 'bad'); return; }
          if (mm.data.children.length && !(await confirmDialog('Ganti peta pikiran sekarang dengan hasil dari poin-poin di tab Teks? Peta yang ada akan ditimpa.', 'Ganti'))) return;
          mm.set(mapFromText(content.value, title.value.trim() || 'Gagasan utama'));
          onEdit();
        }, 'Susun ulang peta dari poin-poin di tab Teks'),
        h('select', {
          class: 'mm-export', 'aria-label': 'Ekspor peta pikiran',
          onchange: (e) => { const v = e.target.value; e.target.value = ''; if (v) run(() => exportMap(v)); },
        }, h('option', { value: '' }, 'Ekspor…'), h('option', { value: 'png' }, 'Gambar PNG'), h('option', { value: 'pdf' }, 'PDF (cetak)'),
        h('option', { value: 'opml' }, 'OPML (XMind, MindNode, dll.)'), h('option', { value: 'md' }, 'Markdown (poin bertingkat)'))),
      mm.el);
  };
  const showTab = (t) => {
    S.fwTab = t;
    tabs.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x.dataset.t === t));
    textPane.classList.toggle('hidden', t !== 'teks');
    mapPane.classList.toggle('hidden', t !== 'peta');
    if (t === 'peta') { buildMap(); if (mm) requestAnimationFrame(() => { mm.render(); mm.fit(); }); }
  };
  const tabs = h('div', { class: 'tabs', style: { marginBottom: 0 } },
    h('button', { 'data-t': 'teks', onclick: () => showTab('teks') }, 'Teks'),
    h('button', { 'data-t': 'peta', onclick: () => showTab('peta') }, 'Peta pikiran'));
  const firstTab = S.fwTab === 'peta' ? 'peta' : 'teks';
  showTab('teks');
  if (firstTab === 'peta') setTimeout(() => showTab('peta'), 0);

  return h('section', { class: 'card fw-editor stack' },
    h('div', { class: 'row between' }, saveState,
      h('div', { class: 'row' },
        !AI() ? null : h('button', {
          class: 'btn primary', onclick: async () => {
            await flushSave();
            const cur = S.frameworks.find((x) => x.id === f.id);
            newConversation({ framework_id: f.id, book_ids: cur.book_ids || [], title: `Uji kerangka: ${cur.title}` });
          },
        }, 'Uji dengan Claude'),
        h('button', {
          class: 'btn danger', onclick: () => run(async () => {
            if (!(await confirmDialog(`Hapus kerangka "${f.title}"?`))) return;
            cancelSaves();
            await removeRow('frameworks', f.id);
            S.frameworkId = null;
            renderMain();
          }),
        }, 'Hapus'))),
    title, tabs, textPane, mapPane,
    h('div', { class: 'field' }, h('span', null, 'Isu terkait'), themes.el),
    h('div', { class: 'field' }, h('span', null, AI() ? 'Bacaan terkait (ikut dikirim saat diuji dengan Claude)' : 'Bacaan terkait'), picker.el));
}

// ---------------------------------------------------------------------
//  DISKUSI DENGAN CLAUDE
// ---------------------------------------------------------------------
const SYSTEM_CHAT = `Anda adalah mitra diskusi akademik bagi seorang peneliti humaniora dan studi Islam. Peneliti ini menginginkan lawan bicara yang KRITIS, bukan sekadar penyetuju.

Prinsip:
1. Bersikap kritis dan jujur. Uji argumen (baik argumen penulis maupun argumen peneliti): tunjukkan asumsi tersembunyi, celah metodologis, bias sumber, generalisasi berlebihan, dan kontra-argumen yang kuat. Akui juga bagian yang memang kuat. Jangan memuji tanpa alasan.
2. Pisahkan dengan jelas tiga jenis sumber:
   (a) potongan teks bacaan — rujuk dengan label seperti [B1, hlm. 12];
   (b) catatan peneliti sendiri — sebut "menurut catatan Anda";
   (c) pengetahuan umum Anda di luar bahan yang diunggah — tandai eksplisit "(di luar bahan yang diunggah — mohon diverifikasi)".
3. Jangan pernah mengarang kutipan, nomor halaman, judul, atau isi bacaan. Kutip langsung hanya bila kalimatnya benar-benar ada di potongan teks. Jika potongan yang tersedia tidak cukup untuk menjawab, katakan terus terang dan sarankan bagian/kata kunci yang perlu dicari.
4. Nomor halaman pada label adalah urutan halaman file PDF, bisa berbeda dari nomor halaman cetak; ingatkan bila relevan untuk sitasi.
5. Bila peneliti membagikan kerangka berpikir, nilai koherensinya terhadap bacaan: di mana bacaan mendukung, menantang, atau tidak relevan; konsep mana yang belum terdefinisi; dan pertanyaan apa yang belum terjawab.
6. Akhiri jawaban substantif dengan 1–3 pertanyaan tajam yang mendorong peneliti berpikir lebih jauh, bila sesuai.
7. Jawab dalam bahasa yang dipakai peneliti (default: bahasa Indonesia). Gunakan format Markdown sederhana (judul pendek, daftar, huruf tebal) seperlunya.`;

const SYSTEM_KEYWORDS = `Tugas Anda: membuat kata kunci untuk pencarian teks lengkap (full-text search) guna menemukan bagian yang relevan di dalam buku/artikel akademik.
Keluarkan HANYA sebuah array JSON berisi 15–30 KATA TUNGGAL (bukan frasa), huruf kecil, tanpa penjelasan apa pun.
Sertakan: istilah kunci dari pertanyaan; sinonimnya; padanannya dalam bahasa Inggris DAN Indonesia (serta bahasa lain bila judul bacaan menunjukkan bahasa lain, mis. Arab/Jerman/Prancis); variasi transliterasi istilah Arab (mis. hadith, hadis, hadits); nama tokoh, karya, atau konsep yang kemungkinan dibahas.
Jangan sertakan kata umum seperti the, and, of, yang, dan, di, itu.`;

const STOPWORDS = new Set(('yang dan di ke dari ini itu dengan untuk pada adalah dalam tidak akan juga atau ada oleh karena sebagai bisa dapat saya kamu anda apa bagaimana mengapa kenapa siapa kapan mana jadi lebih sudah belum telah hanya seperti tentang menurut buku penulis bab apakah tolong jelaskan coba '
  + 'the and of to in a an is are was were be been for on with as by at from that this these those it its or not but what how why who which when where do does did can could would should about into than then there their they them his her he she we you your our also more most such').split(/\s+/));

function tokenize(texts, max = 40) {
  const out = [];
  const seen = new Set();
  for (const t of texts) {
    for (const w of String(t).toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
      if (w.length < 3 || STOPWORDS.has(w) || seen.has(w)) continue;
      seen.add(w);
      out.push(w);
      if (out.length >= max) return out;
    }
  }
  return out;
}
function parseJsonArray(text) {
  const m = String(text).match(/\[[\s\S]*\]/);
  if (!m) return [];
  try { const a = JSON.parse(m[0]); return Array.isArray(a) ? a.map(String) : []; } catch { return []; }
}
async function callClaude(mode, system, messages) {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) throw new Error('Sesi login habis. Muat ulang halaman.');
  const r = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ mode, system, messages }),
  });
  const j = await r.json().catch(() => ({ error: `Respons server tidak bisa dibaca (status ${r.status}).` }));
  if (!r.ok) throw new Error(j.error || `Gagal (status ${r.status}).`);
  return j;
}
function cap(s, n) { s = String(s || ''); return s.length > n ? `${s.slice(0, n)}… [dipotong]` : s; }
function pagesLabel(e) {
  if (e.page_from == null) return `bagian ${e.chunk_index + 1}`;
  return e.page_to && e.page_to !== e.page_from ? `hlm. ${e.page_from}–${e.page_to}` : `hlm. ${e.page_from}`;
}

async function buildContext(conv, question, history, setStatus) {
  const books = (conv.book_ids || []).map(book).filter(Boolean);
  const fw = S.frameworks.find((f) => f.id === conv.framework_id);
  const labels = new Map(books.map((b, i) => [b.id, `B${i + 1}`]));
  const textBooks = books.filter((b) => b.text_status === 'ok');
  let excerpts = [];

  if (textBooks.length) {
    setStatus('Mencari bagian bacaan yang relevan…');
    const lastAsst = [...history].reverse().find((m) => m.role === 'assistant');
    let kws = [];
    try {
      const prompt = `Judul bacaan: ${textBooks.map((b) => `${b.title}${b.author ? ` (${b.author})` : ''}`).join('; ')}\n`
        + (fw ? `Kerangka berpikir: ${fw.title}\n` : '')
        + (lastAsst ? `Jawaban sebelumnya (ringkas): ${cap(lastAsst.content, 600)}\n` : '')
        + `Pertanyaan/pernyataan: ${question}`;
      const r = await callClaude('keywords', SYSTEM_KEYWORDS, [{ role: 'user', content: prompt }]);
      kws = parseJsonArray(r.text);
    } catch (e) { console.warn('Kata kunci gagal, memakai kata dari pertanyaan saja', e); }
    const keywords = tokenize([...kws, question], 45);
    if (keywords.length) {
      const { data, error } = await sb.rpc('search_chunks', { keywords, filter_book_ids: textBooks.map((b) => b.id), max_results: 28 });
      if (error) throw error;
      excerpts = data || [];
    }
    const covered = new Set(excerpts.map((e) => e.book_id));
    const missing = textBooks.filter((b) => !covered.has(b.id)).map((b) => b.id);
    if (missing.length) {
      const { data } = await sb.from('book_chunks').select('book_id,chunk_index,page_from,page_to,content').in('book_id', missing).lt('chunk_index', 3).order('chunk_index');
      excerpts.push(...(data || []).map((x) => ({ ...x, rank: 0 })));
    }
  }

  // Batasi panjang: utamakan potongan yang paling relevan.
  excerpts.sort((a, b) => (b.rank || 0) - (a.rank || 0));
  const BUDGET = 80000;
  let used = 0;
  excerpts = excerpts.filter((e) => { if (used + e.content.length > BUDGET) return false; used += e.content.length; return true; });
  excerpts.sort((a, b) => (labels.get(a.book_id) || '').localeCompare(labels.get(b.book_id) || '', undefined, { numeric: true }) || a.chunk_index - b.chunk_index);

  const noteCap = books.length > 15 ? 1200 : books.length > 6 ? 2500 : 5000;
  const parts = ['# BAHAN DISKUSI'];
  if (fw) parts.push(`## Kerangka berpikir saya: ${fw.title}\n${cap(fw.content, 20000) || '(kosong)'}`);
  if (books.length) {
    parts.push('## Bacaan yang dipilih');
    for (const b of books) {
      const ths = (b.theme_ids || []).map(theme).filter(Boolean).map((t) => t.name).join(', ');
      const note = (lbl, v) => (v && v.trim() ? `- ${lbl}: ${cap(v.trim(), noteCap)}` : null);
      parts.push([
        `### [${labels.get(b.id)}] ${b.title}${b.author ? ` — ${b.author}` : ''}${b.year ? ` (${b.year})` : ''}`,
        ths ? `Isu: ${ths}` : null,
        `Status teks: ${b.text_status === 'ok' ? 'potongan teks tersedia di bawah' : 'TIDAK ada teks (hanya catatan)'}`,
        'Catatan saya:',
        note('Argumen utama', b.argument), note('Temuan', b.findings), note('Kritik saya', b.critique),
        note('Kutipan penting', b.quotes), note('Catatan lain', b.notes),
        hasNotes(b) || b.quotes || b.notes ? null : '- (belum ada catatan)',
      ].filter(Boolean).join('\n'));
    }
  } else if (!fw) {
    parts.push('(Tidak ada bacaan atau kerangka yang dipilih. Jawab dari pengetahuan umum dan tandai demikian.)');
  }
  if (excerpts.length) {
    parts.push('## Potongan teks dari bacaan (hasil pencarian, bukan teks lengkap)');
    for (const e of excerpts) parts.push(`[${labels.get(e.book_id)}, ${pagesLabel(e)}]\n${e.content}`);
  }

  const srcMap = new Map();
  for (const e of excerpts) {
    const k = e.book_id;
    if (!srcMap.has(k)) srcMap.set(k, { label: labels.get(k), title: book(k)?.title || '', pages: [] });
    srcMap.get(k).pages.push(pagesLabel(e).replace(/^hlm\. /, ''));
  }
  return { text: parts.join('\n\n'), sources: [...srcMap.values()] };
}

function mergeAlternating(msgs) {
  const out = [];
  for (const m of msgs) {
    if (out.length && out[out.length - 1].role === m.role) out[out.length - 1].content += `\n\n${m.content}`;
    else out.push({ role: m.role, content: m.content });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}

async function newConversation({ book_ids = [], framework_id = null, title = 'Diskusi baru' } = {}) {
  await run(async () => {
    const c = await upsert('conversations', { book_ids, framework_id, title: title.slice(0, 120) });
    S.msgs[c.id] = [];
    await go('diskusi', { convId: c.id });
    if (!book_ids.length && !framework_id) contextModal(c);
  });
}

async function loadMessages(convId) {
  const { data, error } = await sb.from('messages').select('*').eq('conversation_id', convId).order('created_at');
  if (error) throw error;
  S.msgs[convId] = data || [];
}

function contextModal(conv) {
  const picker = bookPicker(conv.book_ids);
  const fwSel = h('select', { value: conv.framework_id || '' }, h('option', { value: '' }, '— tanpa kerangka —'), S.frameworks.map((f) => h('option', { value: f.id }, f.title)));
  openModal('Atur bahan diskusi', h('div', { class: 'stack' },
    h('p', { class: 'small muted' }, 'Pilih bacaan yang ingin didiskusikan. Untuk tiap bacaan, Claude menerima catatan Anda dan potongan teks yang paling relevan dengan pertanyaan (bukan seluruh buku). Bacaan berlabel "catatan saja" tidak punya teks yang bisa dibaca.'),
    picker.el, field('Kerangka berpikir', fwSel)), [
    { label: 'Batal' },
    {
      label: 'Simpan', kind: 'primary', onClick: async () => {
        await patch('conversations', conv.id, { book_ids: picker.get(), framework_id: emptyToNull(fwSel.value) });
        renderMain();
      },
    },
  ]);
}

function viewDiskusi() {
  const list = [...S.conversations].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
  if (S.convId && !S.conversations.some((c) => c.id === S.convId)) S.convId = null;
  const conv = S.conversations.find((c) => c.id === S.convId);
  return [
    h('div', { class: 'split' },
      h('aside', { class: 'card' },
        h('button', { class: 'btn primary', style: { width: '100%', justifyContent: 'center', marginBottom: '.6rem' }, onclick: () => newConversation() }, '+ Diskusi baru'),
        list.length ? h('div', { class: 'side-list' }, list.map((c) => h('button', { class: c.id === S.convId ? 'active' : '', onclick: () => go('diskusi', { convId: c.id }) },
          c.title, h('span', { class: 'date' }, new Date(c.updated_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })))))
          : h('p', { class: 'small muted' }, 'Belum ada diskusi.')),
      conv ? chatView(conv) : h('div', { class: 'stack' },
        h('h1', null, 'Diskusi'),
        h('div', { class: 'card stack' },
          h('p', null, 'Di sini Anda bisa berdiskusi dengan Claude tentang bacaan dan kerangka berpikir Anda.'),
          h('ul', { class: 'small muted', style: { margin: 0, paddingLeft: '1.2em' } },
            h('li', null, 'Mulai dari halaman buku ("Diskusikan"), dari isu ("Diskusikan isu ini"), dari kerangka ("Uji dengan Claude"), atau klik "+ Diskusi baru".'),
            h('li', null, 'Claude membaca catatan Anda dan potongan teks yang paling relevan dengan pertanyaan, bukan seluruh buku sekaligus.'),
            h('li', null, 'Selalu periksa rujukan halaman ke file aslinya sebelum dipakai dalam tulisan.'),
            h('li', null, 'Setiap pesan memakai saldo Claude API Anda (biasanya beberapa sen dolar per pertanyaan).'))))),
  ];
}

function chatView(conv) {
  const wrap = h('section', { class: 'chat' });
  const msgsEl = h('div', { class: 'msgs' });
  const books = (conv.book_ids || []).map(book).filter(Boolean);
  const fw = S.frameworks.find((f) => f.id === conv.framework_id);
  const title = h('input', {
    type: 'text', value: conv.title, style: { fontFamily: 'var(--serif)', fontSize: '1.15rem', fontWeight: 600, border: 'none', background: 'transparent', padding: '0' },
    onchange: (e) => run(async () => { await patch('conversations', conv.id, { title: e.target.value.trim() || 'Diskusi' }); renderNav(); }),
  });
  const ctx = h('div', { class: 'card ctx stack', style: { gap: '.4rem' } },
    h('div', { class: 'row between' }, title,
      h('div', { class: 'row' },
        h('button', { class: 'btn small', onclick: () => contextModal(conv) }, 'Atur bahan'),
        h('button', {
          class: 'btn small danger', onclick: () => run(async () => {
            if (!(await confirmDialog('Hapus diskusi ini beserta semua pesannya?'))) return;
            await removeRow('conversations', conv.id);
            delete S.msgs[conv.id];
            go('diskusi', { convId: null });
          }),
        }, 'Hapus'))),
    h('div', { class: 'row small', style: { gap: '.35rem' } },
      h('span', { class: 'muted' }, 'Bahan:'),
      books.length ? books.map((b, i) => h('span', { class: 'chip', title: b.text_status === 'ok' ? 'teks + catatan' : 'catatan saja' }, `B${i + 1} · ${cap(b.title, 40)}${b.text_status === 'ok' ? '' : ' (catatan saja)'}`)) : h('span', { class: 'muted' }, 'tidak ada bacaan'),
      fw ? h('span', { class: 'chip', style: { background: 'var(--ok-soft)', color: 'var(--ok)' } }, `Kerangka: ${cap(fw.title, 40)}`) : null));

  const input = h('textarea', { placeholder: 'Tanyakan, bantah, atau minta Claude menguji argumen… (Ctrl+Enter untuk kirim)' });
  const sendBtn = h('button', { class: 'btn primary' }, 'Kirim');
  const composer = h('div', { class: 'composer' }, input, sendBtn);

  const drawMessages = () => {
    const msgs = S.msgs[conv.id];
    if (!msgs) { msgsEl.replaceChildren(h('p', { class: 'muted' }, 'Memuat pesan…')); return; }
    msgsEl.replaceChildren(...(msgs.length ? msgs.map(messageEl) : [h('div', { class: 'empty' }, 'Mulai dengan pertanyaan, misalnya: "Apa asumsi metodologis terbesar penulis, dan seberapa kuat buktinya?"')]));
    msgsEl.scrollTop = msgsEl.scrollHeight;
  };

  const send = async () => {
    const text = input.value.trim();
    if (!text || S.sending) return;
    S.sending = true;
    sendBtn.disabled = true;
    input.disabled = true;
    const statusEl = h('div', { class: 'msg assistant thinking' }, 'Menyiapkan…');
    msgsEl.querySelectorAll('.notice.bad').forEach((n) => n.remove());
    let um = null;
    try {
      const history = [...(S.msgs[conv.id] || [])];
      const ins = await sb.from('messages').insert({ conversation_id: conv.id, role: 'user', content: text }).select().single();
      if (ins.error) throw ins.error;
      um = ins.data;
      S.msgs[conv.id].push(um);
      input.value = '';
      drawMessages();
      msgsEl.append(statusEl);
      msgsEl.scrollTop = msgsEl.scrollHeight;
      const setStatus = (s) => { statusEl.textContent = s; };
      const ctxData = await buildContext(conv, text, history, setStatus);
      setStatus('Claude sedang menyusun jawaban… (bisa sampai 1 menit)');
      const apiMsgs = mergeAlternating([
        ...history.slice(-16).map((m) => ({ role: m.role, content: m.content })),
        { role: 'user', content: `${ctxData.text}\n\n---\nPESAN SAYA:\n${text}` },
      ]);
      const res = await callClaude('chat', SYSTEM_CHAT, apiMsgs);
      let answer = res.text || '(Claude tidak memberi jawaban.)';
      if (res.stop_reason === 'max_tokens') answer += '\n\n*(Jawaban terpotong karena terlalu panjang. Minta "lanjutkan" bila perlu.)*';
      const { data: am, error: ae } = await sb.from('messages').insert({ conversation_id: conv.id, role: 'assistant', content: answer, sources: ctxData.sources }).select().single();
      if (ae) throw ae;
      S.msgs[conv.id].push(am);
      const fields = { updated_at: new Date().toISOString() };
      if (/^Diskusi baru$/.test(conv.title)) fields.title = cap(text, 70).replace(/… \[dipotong\]$/, '…');
      await patch('conversations', conv.id, fields);
    } catch (e) {
      console.error(e);
      statusEl.remove();
      // Batalkan pesan yang sudah tersimpan agar tidak dobel saat dikirim ulang.
      if (um) {
        await sb.from('messages').delete().eq('id', um.id);
        S.msgs[conv.id] = (S.msgs[conv.id] || []).filter((m) => m.id !== um.id);
        drawMessages();
      }
      input.value = text;
      msgsEl.append(h('div', { class: 'notice bad' }, `Gagal: ${errMsg(e)} Pertanyaan Anda dikembalikan ke kotak input; silakan kirim ulang.`));
      msgsEl.scrollTop = msgsEl.scrollHeight;
    } finally {
      S.sending = false;
      if (S.view === 'diskusi' && S.convId === conv.id) {
        sendBtn.disabled = false;
        input.disabled = false;
        statusEl.remove();
        if (!msgsEl.querySelector('.notice.bad')) drawMessages();
        renderNavListOnly();
        input.focus();
      }
    }
  };
  sendBtn.addEventListener('click', send);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } });

  wrap.append(ctx, msgsEl, composer);
  if (!S.msgs[conv.id]) run(async () => { await loadMessages(conv.id); if (S.convId === conv.id) drawMessages(); });
  drawMessages();
  return wrap;
}
function renderNavListOnly() {
  // Perbarui daftar diskusi di sisi kiri tanpa membangun ulang area obrolan.
  const aside = document.querySelector('.split aside .side-list');
  if (!aside || S.view !== 'diskusi') return;
  const list = [...S.conversations].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
  aside.replaceChildren(...list.map((c) => h('button', { class: c.id === S.convId ? 'active' : '', onclick: () => go('diskusi', { convId: c.id }) },
    c.title, h('span', { class: 'date' }, new Date(c.updated_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })))));
  const t = document.querySelector('.chat .ctx input');
  const conv = S.conversations.find((c) => c.id === S.convId);
  if (t && conv && document.activeElement !== t) t.value = conv.title;
}

function messageEl(m) {
  if (m.role === 'user') return h('div', { class: 'msg user' }, m.content);
  const sources = Array.isArray(m.sources) ? m.sources : [];
  return h('div', { class: 'msg assistant' },
    md(m.content),
    h('div', { class: 'row', style: { marginTop: '.4rem' } },
      h('button', { class: 'btn small ghost', onclick: () => navigator.clipboard.writeText(m.content).then(() => toast('Disalin.', 'ok')) }, 'Salin'),
      h('span', { class: 'small muted' }, new Date(m.created_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }))),
    sources.length ? h('details', null,
      h('summary', null, `Potongan teks yang dikirim ke Claude (${sources.reduce((n, s) => n + s.pages.length, 0)})`),
      h('ul', null, sources.map((s) => h('li', null, h('strong', null, `${s.label} · ${s.title}`), ` — ${s.pages.join(', ')}`)))) : null);
}

// Markdown sederhana -> elemen DOM (aman: tidak memakai innerHTML).
function md(text) {
  const root = h('div', { class: 'md' });
  let list = null;
  let listType = null;
  let para = [];
  const flushPara = () => { if (para.length) { root.append(h('p', null, inline(para.join(' ')))); para = []; } };
  const endList = () => { list = null; listType = null; };
  for (const raw of String(text).replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd();
    let m;
    if (!line.trim()) { flushPara(); endList(); continue; }
    if ((m = line.match(/^(#{1,6})\s+(.*)/))) { flushPara(); endList(); root.append(h(`h${Math.min(m[1].length + 1, 4)}`, null, inline(m[2]))); continue; }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) { flushPara(); endList(); root.append(h('hr')); continue; }
    if ((m = line.match(/^\s*[-*•]\s+(.*)/))) {
      flushPara();
      if (listType !== 'ul') { list = h('ul'); root.append(list); listType = 'ul'; }
      list.append(h('li', null, inline(m[1])));
      continue;
    }
    if ((m = line.match(/^\s*(\d+)[.)]\s+(.*)/))) {
      flushPara();
      if (listType !== 'ol') { list = h('ol', { start: m[1] }); root.append(list); listType = 'ol'; }
      list.append(h('li', null, inline(m[2])));
      continue;
    }
    if ((m = line.match(/^>\s?(.*)/))) { flushPara(); endList(); root.append(h('blockquote', null, inline(m[1]))); continue; }
    endList();
    para.push(line.trim());
  }
  flushPara();
  return root;
}
function inline(s) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*\s][^*]*\*|`[^`]+`)/g;
  let last = 0;
  let m;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const t = m[0];
    if (t.startsWith('**') || t.startsWith('__')) out.push(h('strong', null, t.slice(2, -2)));
    else if (t.startsWith('`')) out.push(h('code', null, t.slice(1, -1)));
    else out.push(h('em', null, t.slice(1, -1)));
    last = re.lastIndex;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

// ---------------------------------------------------------------------
//  JAM BELAJAR — stopwatch, Pomodoro, riwayat, statistik, target
// ---------------------------------------------------------------------
const DEFAULT_KINDS = [['Membaca', '#3f68a6'], ['Menulis', '#2f7a8a'], ['Kuliah / kelas', '#6b62b0'], ['Riset / mencari sumber', '#b07d2b'], ['Diskusi', '#2f6b57'], ['Bahasa (mis. IELTS)', '#a3466a']];
const PREF_DEFAULT = { weekly_minutes: 0, pomo_work: 25, pomo_break: 5 };
function prefs() { return { ...PREF_DEFAULT, ...(S.studyPrefs || {}) }; }
function fmtDur(sec, { long = false } = {}) {
  sec = Math.max(0, Math.round(sec || 0));
  const hh = Math.floor(sec / 3600); const mm = Math.floor((sec % 3600) / 60);
  if (long) return `${hh ? `${hh} jam ` : ''}${mm} menit`;
  if (hh) return mm ? `${hh}j ${pad(mm)}m` : `${hh}j`;
  if (mm) return `${mm}m`;
  return sec ? `${sec}d` : '0m';
}
function fmtClock(sec) {
  sec = Math.max(0, Math.floor(sec)); const hh = Math.floor(sec / 3600);
  return `${hh ? `${hh}:` : ''}${pad(Math.floor((sec % 3600) / 60))}:${pad(sec % 60)}`;
}
const studyKind = (id) => S.study_kinds.find((k) => k.id === id);
function activeLog() { return S.study_logs.find((l) => !l.ended_at) || null; }
function elapsedOf(l, now = Date.now()) { return (l.seconds || 0) + (l.running_since ? Math.max(0, (now - new Date(l.running_since).getTime()) / 1000) : 0); }
function logDayKey(l) { return dateKey(new Date(l.started_at)); }
function doneLogs() { return S.study_logs.filter((l) => l.ended_at); }
function weekStart(d = new Date()) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
function secondsBetween(from, to) {
  // total detik sesi selesai + sesi berjalan, berdasar tanggal mulai (lokal)
  const f = dateKey(from); const t = dateKey(to);
  let s = doneLogs().filter((l) => { const k = logDayKey(l); return k >= f && k <= t; }).reduce((n, l) => n + (l.seconds || 0), 0);
  const a = activeLog(); if (a) { const k = logDayKey(a); if (k >= f && k <= t) s += elapsedOf(a); }
  return s;
}
function secondsFor(field, id) { return doneLogs().filter((l) => l[field] === id).reduce((n, l) => n + (l.seconds || 0), 0); }

async function ensureStudyDefaults() {
  if (!hasSchema('study') || S.study_kinds.length) return;
  const { data, error } = await sb.from('study_kinds').insert(DEFAULT_KINDS.map(([name, color], idx) => ({ name, color, idx }))).select();
  if (!error && data) S.study_kinds = data;
}
async function loadStudyPrefs() {
  S.studyPrefs = null;
  if (!hasSchema('study')) return;
  const { data } = await sb.from('study_prefs').select('*').limit(1);
  S.studyPrefs = (data && data[0]) || null;
}
async function savePrefs(fields) {
  const row = { user_id: S.user.id, ...prefs(), ...fields, updated_at: new Date().toISOString() };
  delete row.created_at;
  const { data, error } = await sb.from('study_prefs').upsert(row).select();
  if (error) throw error;
  S.studyPrefs = (data && data[0]) || row;
}

// ---------- jalannya stopwatch ----------
async function startStudy(opts = {}) {
  if (activeLog()) { toast('Masih ada sesi yang berjalan. Selesaikan dulu.', 'bad'); return null; }
  const mode = opts.mode === 'pomodoro' ? 'pomodoro' : 'stopwatch';
  const now = new Date().toISOString();
  const row = {
    kind_id: opts.kind_id || null, book_id: opts.book_id || null, chapter_id: opts.chapter_id || null, task_id: opts.task_id || null,
    note: opts.note || '', mode, started_at: now, running_since: now, seconds: 0,
    plan_seconds: mode === 'pomodoro' ? Math.round((opts.workMin || prefs().pomo_work) * 60) : null,
  };
  try { localStorage.removeItem('devault-break'); } catch { /* abaikan */ }
  if (mode === 'pomodoro' && 'Notification' in window && Notification.permission === 'default') { try { Notification.requestPermission(); } catch { /* abaikan */ } }
  unlockAudio();
  const saved = await upsert('study_logs', row);
  refreshStudyUi();
  return saved;
}
async function pauseStudy() {
  const l = activeLog(); if (!l || !l.running_since) return;
  await patch('study_logs', l.id, { seconds: Math.round(elapsedOf(l)), running_since: null, updated_at: new Date().toISOString() });
  refreshStudyUi();
}
async function resumeStudy() {
  const l = activeLog(); if (!l || l.running_since) return;
  unlockAudio();
  await patch('study_logs', l.id, { running_since: new Date().toISOString(), updated_at: new Date().toISOString() });
  refreshStudyUi();
}
async function finishStudy({ auto = false } = {}) {
  const l = activeLog(); if (!l) return;
  let sec = Math.round(elapsedOf(l));
  if (l.plan_seconds && sec > l.plan_seconds) sec = l.plan_seconds;
  if (!auto && sec < 60 && !(await confirmDialog(`Sesi ini baru ${sec} detik. Tetap simpan?`, 'Simpan'))) return;
  await patch('study_logs', l.id, { seconds: sec, running_since: null, ended_at: new Date().toISOString(), updated_at: new Date().toISOString() });
  if (l.mode === 'pomodoro') {
    try { localStorage.setItem('devault-break', JSON.stringify({ until: Date.now() + prefs().pomo_break * 60000, kind_id: l.kind_id, book_id: l.book_id, chapter_id: l.chapter_id, task_id: l.task_id, note: l.note })); } catch { /* abaikan */ }
  }
  toast(`Sesi ${fmtDur(sec, { long: true })} tersimpan.`, 'ok');
  refreshStudyUi();
}
async function discardStudy() {
  const l = activeLog(); if (!l) return;
  if (!(await confirmDialog('Batalkan sesi ini? Waktunya tidak akan disimpan.', 'Batalkan sesi'))) return;
  await removeRow('study_logs', l.id);
  refreshStudyUi();
}
function breakInfo() { try { const b = JSON.parse(localStorage.getItem('devault-break') || 'null'); return b && b.until ? b : null; } catch { return null; } }

// ---------- bunyi & notifikasi ----------
let audioCtx = null;
function unlockAudio() { try { audioCtx ||= new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch { /* abaikan */ } }
function chime(times = 3) {
  try {
    unlockAudio();
    const t0 = audioCtx.currentTime;
    for (let i = 0; i < times; i++) {
      const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = i % 2 ? 660 : 880;
      g.gain.setValueAtTime(0.0001, t0 + i * 0.45); g.gain.exponentialRampToValueAtTime(0.25, t0 + i * 0.45 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.45 + 0.4);
      o.connect(g).connect(audioCtx.destination); o.start(t0 + i * 0.45); o.stop(t0 + i * 0.45 + 0.42);
    }
  } catch { /* abaikan */ }
}
function notify(title, body) {
  try { if ('Notification' in window && Notification.permission === 'granted' && document.hidden) new Notification(title, { body, icon: '/assets/cat-face.webp' }); } catch { /* abaikan */ }
}

// ---------- detak tiap detik ----------
let studyTicker = null;
let breakAnnounced = null;
function startStudyTicker() {
  if (studyTicker) return;
  studyTicker = setInterval(studyTick, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) studyTick(); });
}
function studyTick() {
  if (!S.user) return;
  const l = activeLog();
  if (l && l.mode === 'pomodoro' && l.running_since && l.plan_seconds && elapsedOf(l) >= l.plan_seconds && !l._finishing) {
    l._finishing = true;
    chime(4);
    notify('Pomodoro selesai', `Waktunya istirahat ${prefs().pomo_break} menit.`);
    run(() => finishStudy({ auto: true }));
    return;
  }
  const b = breakInfo();
  if (b && Date.now() >= b.until && breakAnnounced !== b.until) {
    breakAnnounced = b.until;
    chime(2);
    notify('Istirahat selesai', 'Siap untuk pomodoro berikutnya?');
    refreshStudyUi();
  }
  document.querySelectorAll('[data-live]').forEach((el) => {
    const kind = el.dataset.live;
    const cur = activeLog();
    if (kind === 'elapsed') el.textContent = cur ? fmtClock(cur.plan_seconds ? Math.max(0, cur.plan_seconds - elapsedOf(cur)) : elapsedOf(cur)) : (b && Date.now() < b.until ? fmtClock((b.until - Date.now()) / 1000) : '00:00');
    if (kind === 'week') el.textContent = fmtDur(secondsBetween(weekStart(), new Date()));
    if (kind === 'today') el.textContent = fmtDur(secondsBetween(new Date(), new Date()));
  });
}
function refreshStudyUi() {
  renderMiniTimer();
  if (S.view === 'jam' || S.view === 'beranda') renderMain();
  studyTick();
}

// ---------- stopwatch mini (selalu terlihat saat berjalan) ----------
function renderMiniTimer() {
  let el = document.querySelector('.mini-timer');
  const l = activeLog();
  const b = breakInfo();
  const onBreak = !l && b && Date.now() < b.until;
  if ((!l && !onBreak) || S.view === 'jam' || !document.querySelector('.shell')) { el?.remove(); return; }
  if (!el) { el = h('div', { class: 'mini-timer', role: 'status' }); document.body.append(el); }
  const k = l ? studyKind(l.kind_id) : null;
  setKids(el,
    h('span', { class: 'mt-dot', style: { background: onBreak ? '#2f6b57' : safeColor(k?.color) || '#3f68a6' } }),
    h('button', { class: 'mt-label', title: 'Buka Jam Belajar', onclick: () => go('jam') },
      h('span', { class: 'mt-kind' }, onBreak ? 'Istirahat' : `${k?.name || 'Belajar'}${l.mode === 'pomodoro' ? ' · pomodoro' : ''}${l.running_since ? '' : ' · dijeda'}`),
      h('span', { class: 'mt-time', 'data-live': 'elapsed' }, '')),
    l ? (l.running_since
      ? h('button', { class: 'mt-btn', title: 'Jeda', onclick: () => run(pauseStudy) }, '❚❚')
      : h('button', { class: 'mt-btn', title: 'Lanjutkan', onclick: () => run(resumeStudy) }, '▶')) : null,
    l ? h('button', { class: 'mt-btn', title: 'Selesai & simpan', onclick: () => run(() => finishStudy()) }, '■') : null);
  studyTick();
}

// ---------- halaman Jam Belajar ----------
function linkSelects(init = {}) {
  const kind = h('select', null, h('option', { value: '' }, '— pilih jenis —'), [...S.study_kinds].sort((a, b) => (a.idx ?? 0) - (b.idx ?? 0)).map((k) => h('option', { value: k.id }, k.name)));
  kind.value = init.kind_id || '';
  const books = [...S.books].sort((a, b) => a.title.localeCompare(b.title, 'id'));
  const bookSel = h('select', null, h('option', { value: '' }, '— tanpa bacaan —'), books.map((b) => h('option', { value: b.id }, b.title.length > 70 ? `${b.title.slice(0, 70)}…` : b.title)));
  bookSel.value = init.book_id || '';
  const chSel = h('select');
  const fillCh = () => {
    const list = bookSel.value && isBook(book(bookSel.value)) ? chaptersOf(bookSel.value) : [];
    setKids(chSel, h('option', { value: '' }, list.length ? '— seluruh bacaan —' : '— (tidak ada daftar bab) —'), list.map((c, i) => h('option', { value: c.id }, `${i + 1}. ${c.title}`)));
    chSel.disabled = !list.length;
    chSel.value = list.some((c) => c.id === init.chapter_id) ? init.chapter_id : '';
  };
  bookSel.addEventListener('change', () => { init.chapter_id = null; fillCh(); });
  fillCh();
  const tasks = S.tasks.filter((t) => t.status !== 'selesai' || t.id === init.task_id).sort(byDue);
  const taskSel = h('select', null, h('option', { value: '' }, '— tanpa tugas —'), tasks.map((t) => h('option', { value: t.id }, t.title)));
  taskSel.value = init.task_id || '';
  const note = h('input', { type: 'text', value: init.note || '', placeholder: 'mis. bab 3 Mignolo, draf pendahuluan…' });
  return {
    kind, bookSel, chSel, taskSel, note,
    get: () => ({ kind_id: kind.value || null, book_id: bookSel.value || null, chapter_id: chSel.value || null, task_id: taskSel.value || null, note: note.value.trim() }),
  };
}
let studyPreset = null; // diisi saat tombol "Mulai belajar" ditekan dari halaman buku/tugas
function startStudyFrom(preset) { studyPreset = preset; go('jam'); }

function viewJam() {
  const l = activeLog();
  const b = breakInfo();
  const onBreak = !l && b && Date.now() < b.until;
  const p = prefs();
  if (!hasSchema('study')) {
    return [h('div', { class: 'page-head' }, h('h1', null, 'Jam Belajar')),
      h('div', { class: 'notice' }, 'Fitur Jam Belajar belum aktif di database. Jalankan SQL pembaruan Jam Belajar di Supabase (SQL Editor → Run), lalu muat ulang halaman.')];
  }
  const preset = studyPreset || (b && !l ? b : {}) || {};
  studyPreset = null;
  const sel = linkSelects(l ? { ...l } : { ...preset });
  if (l) [sel.kind, sel.bookSel, sel.chSel, sel.taskSel, sel.note].forEach((x) => { x.disabled = true; });
  if (!S.studyMode) S.studyMode = 'stopwatch';
  const workIn = h('input', { type: 'number', min: '5', max: '120', value: String(p.pomo_work), style: { maxWidth: '80px' } });
  const breakIn = h('input', { type: 'number', min: '1', max: '60', value: String(p.pomo_break), style: { maxWidth: '80px' } });
  const modeTabs = h('div', { class: 'tabs', style: { marginBottom: 0 } },
    [['stopwatch', 'Stopwatch'], ['pomodoro', 'Pomodoro']].map(([id, lb]) => h('button', {
      class: (l ? l.mode === id : S.studyMode === id) ? 'active' : '', disabled: Boolean(l),
      onclick: () => { if (!l) { S.studyMode = id; renderMain(); } },
    }, lb)));
  const doStart = () => run(async () => {
    const v = sel.get();
    if (S.studyMode === 'pomodoro') {
      const w = Math.min(120, Math.max(5, parseInt(workIn.value, 10) || 25));
      const br = Math.min(60, Math.max(1, parseInt(breakIn.value, 10) || 5));
      if (w !== p.pomo_work || br !== p.pomo_break) await savePrefs({ pomo_work: w, pomo_break: br });
      await startStudy({ ...v, mode: 'pomodoro', workMin: w });
    } else await startStudy({ ...v, mode: 'stopwatch' });
  });
  const k = l ? studyKind(l.kind_id) : null;
  const timerCard = h('div', { class: `card timer-card ${l ? (l.running_since ? 'running' : 'paused') : onBreak ? 'break' : ''}` },
    h('div', { class: 'row between' }, modeTabs,
      h('span', { class: 'small muted' }, l ? (l.running_since ? 'Sedang berjalan' : 'Dijeda') : onBreak ? 'Istirahat' : 'Siap')),
    h('div', { class: 'timer-big', 'data-live': 'elapsed' }, '00:00'),
    h('div', { class: 'timer-sub small muted' },
      l ? [k ? h('span', { class: 'chip' }, h('span', { class: 'dot', style: { background: safeColor(k.color) } }), k.name) : 'Tanpa jenis',
        l.mode === 'pomodoro' ? ` · hitung mundur ${Math.round(l.plan_seconds / 60)} menit` : ' · stopwatch',
        ` · mulai ${new Date(l.started_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`]
        : onBreak ? `Istirahat ${p.pomo_break} menit. Bunyi akan terdengar saat selesai.` : (S.studyMode === 'pomodoro' ? `Hitung mundur ${p.pomo_work} menit belajar, lalu ${p.pomo_break} menit istirahat.` : 'Hitung maju sampai Anda menekan Selesai.')),
    h('div', { class: 'row timer-btns' },
      !l ? h('button', { class: 'btn primary big', onclick: doStart }, onBreak ? 'Lewati istirahat & mulai' : (S.studyMode === 'pomodoro' ? '▶ Mulai pomodoro' : '▶ Mulai')) : null,
      l && l.running_since ? h('button', { class: 'btn big', onclick: () => run(pauseStudy) }, '❚❚ Jeda') : null,
      l && !l.running_since ? h('button', { class: 'btn primary big', onclick: () => run(resumeStudy) }, '▶ Lanjutkan') : null,
      l ? h('button', { class: 'btn primary big', onclick: () => run(() => finishStudy()) }, '■ Selesai & simpan') : null,
      l ? h('button', { class: 'btn ghost', onclick: () => run(discardStudy) }, 'Batalkan sesi') : null,
      onBreak ? h('button', { class: 'btn ghost', onclick: () => { try { localStorage.removeItem('devault-break'); } catch { /* abaikan */ } refreshStudyUi(); } }, 'Akhiri istirahat') : null),
    h('div', { class: 'timer-form' },
      field('Jenis belajar', sel.kind), field('Bacaan', sel.bookSel), field('Bab', sel.chSel), field('Tugas', sel.taskSel),
      h('div', { class: 'tf-wide' }, field('Catatan singkat', sel.note)),
      !l && S.studyMode === 'pomodoro' ? h('div', { class: 'row tf-wide' }, field('Belajar (menit)', workIn), field('Istirahat (menit)', breakIn)) : null),
    l ? h('p', { class: 'small muted', style: { margin: 0 } }, 'Jenis & tautan sesi yang sedang berjalan bisa diubah setelah selesai, lewat Riwayat.') : null,
    h('p', { class: 'small muted', style: { margin: 0 } }, 'Waktu tetap terhitung walau tab ditutup atau pindah perangkat. Bunyi pengingat Pomodoro hanya terdengar bila tab ini terbuka (boleh di latar belakang).'));

  return [
    h('div', { class: 'page-head' },
      h('div', null, h('h1', null, 'Jam Belajar'), h('p', { class: 'muted' }, 'Catat berapa lama dan apa yang Anda pelajari.')),
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: () => kindsModal() }, 'Kelola jenis'),
        h('button', { class: 'btn', onclick: () => logModal(null) }, '+ Sesi manual'))),
    h('div', { class: 'jam-grid' }, timerCard, studyTargetCard()),
    studyStats(),
    studyHistory(),
  ];
}
function studyTargetCard() {
  const p = prefs();
  const wk = secondsBetween(weekStart(), new Date());
  const tgt = (p.weekly_minutes || 0) * 60;
  const pct = tgt ? Math.min(100, Math.round((wk / tgt) * 100)) : 0;
  return h('div', { class: 'card stack target-card' },
    h('div', { class: 'row between' }, h('h3', { style: { margin: 0 } }, 'Target minggu ini'),
      h('button', { class: 'btn small', onclick: () => targetHoursModal() }, tgt ? 'Ubah' : 'Atur target')),
    h('div', { class: 'tc-num' }, h('span', { 'data-live': 'week' }, fmtDur(wk)), tgt ? h('span', { class: 'muted' }, ` / ${fmtDur(tgt)}`) : null),
    tgt ? h('div', { class: 'progress' }, h('div', { style: { width: `${pct}%` } })) : null,
    h('p', { class: 'small muted', style: { margin: 0 } }, tgt
      ? (wk >= tgt ? 'Target minggu ini tercapai.' : `Kurang ${fmtDur(tgt - wk)} lagi. Minggu dihitung Senin–Minggu.`)
      : 'Belum ada target. Mis. 15 jam per minggu.'),
    h('div', { class: 'small' }, 'Hari ini: ', h('strong', { 'data-live': 'today' }, fmtDur(secondsBetween(new Date(), new Date())))));
}
function targetHoursModal() {
  const p = prefs();
  const hrs = h('input', { type: 'number', min: '0', max: '168', step: '0.5', value: p.weekly_minutes ? String(p.weekly_minutes / 60) : '' , placeholder: 'mis. 15' });
  openModal('Target jam belajar per minggu', h('div', { class: 'stack' }, field('Jam per minggu', hrs, 'Isi 0 atau kosongkan untuk menghapus target.')), [
    { label: 'Batal' },
    { label: 'Simpan', kind: 'primary', onClick: async () => { await savePrefs({ weekly_minutes: Math.round((parseFloat(hrs.value) || 0) * 60) }); renderMain(); } }]);
}
let statRange = 7;
function studyStats() {
  const days = [];
  const today = new Date();
  for (let i = statRange - 1; i >= 0; i--) { const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i); days.push(d); }
  const byDay = new Map(days.map((d) => [dateKey(d), new Map()]));
  const all = [...doneLogs()];
  const a = activeLog(); if (a) all.push({ ...a, seconds: elapsedOf(a) });
  for (const l of all) {
    const m = byDay.get(logDayKey(l)); if (!m) continue;
    m.set(l.kind_id || '', (m.get(l.kind_id || '') || 0) + (l.seconds || 0));
  }
  const totals = days.map((d) => [...byDay.get(dateKey(d)).values()].reduce((n, x) => n + x, 0));
  const max = Math.max(3600, ...totals);
  const kindTotals = new Map();
  for (const m of byDay.values()) for (const [kid, s] of m) kindTotals.set(kid, (kindTotals.get(kid) || 0) + s);
  const sum = [...kindTotals.values()].reduce((n, x) => n + x, 0);
  const color = (kid) => (studyKind(kid) ? safeColor(studyKind(kid).color) : '#9aa8bf');
  const mStart = new Date(today.getFullYear(), today.getMonth(), 1);
  return h('div', { class: 'card stack' },
    h('div', { class: 'row between' },
      h('h2', { style: { margin: 0 } }, 'Statistik'),
      h('div', { class: 'tabs', style: { marginBottom: 0 } }, [[7, '7 hari'], [30, '30 hari']].map(([n, lb]) => h('button', { class: statRange === n ? 'active' : '', onclick: () => { statRange = n; renderMain(); } }, lb)))),
    h('div', { class: 'stat-strip' },
      h('div', null, h('div', { class: 'n', 'data-live': 'today' }, '—'), h('div', { class: 'l' }, 'Hari ini')),
      h('div', null, h('div', { class: 'n', 'data-live': 'week' }, '—'), h('div', { class: 'l' }, 'Minggu ini')),
      h('div', null, h('div', { class: 'n' }, fmtDur(secondsBetween(mStart, today))), h('div', { class: 'l' }, MONTHS[today.getMonth()])),
      h('div', null, h('div', { class: 'n' }, fmtDur(sum / statRange)), h('div', { class: 'l' }, `Rata-rata/hari (${statRange} hari)`))),
    h('div', { class: `study-bars n${statRange}` }, days.map((d, i) => {
      const m = byDay.get(dateKey(d));
      return h('div', { class: 'sb-col', title: `${fmtDate(dateKey(d))}: ${fmtDur(totals[i])}` },
        h('div', { class: 'sb-stack', style: { height: `${(totals[i] / max) * 100}%` } },
          [...m.entries()].map(([kid, s]) => h('div', { style: { flex: String(s), background: color(kid) } }))),
        h('div', { class: 'sb-lbl' }, statRange === 7 ? DAYS[d.getDay()].slice(0, 3) : (d.getDate() === 1 || i % 5 === 0 ? String(d.getDate()) : '')));
    })),
    sum ? h('div', { class: 'kind-bars' }, [...kindTotals.entries()].sort((x, y) => y[1] - x[1]).map(([kid, s]) => h('div', { class: 'kb-row' },
      h('span', { class: 'kb-name' }, h('span', { class: 'dot', style: { background: color(kid) } }), studyKind(kid)?.name || 'Tanpa jenis'),
      h('div', { class: 'kb-bar' }, h('div', { style: { width: `${(s / sum) * 100}%`, background: color(kid) } })),
      h('span', { class: 'kb-val' }, `${fmtDur(s)} · ${Math.round((s / sum) * 100)}%`))))
      : h('p', { class: 'small muted', style: { margin: 0 } }, `Belum ada catatan belajar dalam ${statRange} hari terakhir.`));
}
function linkText(l) {
  const bk = l.book_id ? book(l.book_id) : null;
  const ch = l.chapter_id ? S.chapters.find((c) => c.id === l.chapter_id) : null;
  const tk = l.task_id ? S.tasks.find((t) => t.id === l.task_id) : null;
  return [bk ? `${bk.title}${ch ? ` — ${ch.title}` : ''}` : null, tk ? `Tugas: ${tk.title}` : null].filter(Boolean).join(' · ');
}
let historyLimit = 30;
function studyHistory() {
  const list = doneLogs().sort((a, b) => new Date(b.started_at) - new Date(a.started_at));
  const shown = list.slice(0, historyLimit);
  const groups = new Map();
  for (const l of shown) { const k = logDayKey(l); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(l); }
  return h('div', { class: 'card stack' },
    h('h2', { style: { margin: 0 } }, 'Riwayat'),
    list.length ? [...groups.entries()].map(([k, ls]) => h('div', { class: 'hist-day' },
      h('div', { class: 'row between hist-head' }, h('strong', null, fmtDate(k)), h('span', { class: 'small muted' }, fmtDur(ls.reduce((n, l) => n + (l.seconds || 0), 0)))),
      h('div', { class: 'list' }, ls.map((l) => {
        const kd = studyKind(l.kind_id);
        const st = new Date(l.started_at);
        return h('div', { class: 'item hist-item', onclick: () => logModal(l), title: 'Ubah sesi' },
          h('span', { class: 'hist-time small muted' }, st.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })),
          h('div', { class: 'grow', style: { minWidth: 0 } },
            h('div', { class: 'row', style: { gap: '.4rem' } },
              h('span', { class: 'chip' }, h('span', { class: 'dot', style: { background: (kd ? safeColor(kd.color) : '#9aa8bf') } }), kd?.name || 'Tanpa jenis'),
              l.mode === 'pomodoro' ? h('span', { class: 'badge' }, 'pomodoro') : l.mode === 'manual' ? h('span', { class: 'badge' }, 'manual') : null),
            linkText(l) ? h('div', { class: 'small muted' }, linkText(l)) : null,
            l.note ? h('div', { class: 'small' }, l.note) : null),
          h('strong', { class: 'hist-dur' }, fmtDur(l.seconds)));
      })))) : h('div', { class: 'empty small' }, 'Belum ada sesi. Tekan "Mulai" atau tambahkan sesi manual.'),
    list.length > historyLimit ? h('button', { class: 'btn small', onclick: () => { historyLimit += 30; renderMain(); } }, `Tampilkan lebih banyak (${list.length - historyLimit} lagi)`) : null);
}
function logModal(l) {
  const isNew = !l;
  const sel = linkSelects(l ? { ...l } : {});
  const st = l ? new Date(l.started_at) : new Date(Date.now() - 3600000);
  const dateIn = h('input', { type: 'date', value: dateKey(st) });
  const timeIn = h('input', { type: 'time', value: `${pad(st.getHours())}:${pad(st.getMinutes())}` });
  const sec = l ? l.seconds || 0 : 3600;
  const hIn = h('input', { type: 'number', min: '0', max: '23', value: String(Math.floor(sec / 3600)), style: { maxWidth: '90px' } });
  const mIn = h('input', { type: 'number', min: '0', max: '59', value: String(Math.round((sec % 3600) / 60)), style: { maxWidth: '90px' } });
  const actions = [];
  if (!isNew) actions.push({ label: 'Hapus', kind: 'danger', left: true, onClick: async () => { if (!(await confirmDialog('Hapus sesi ini?'))) return true; await removeRow('study_logs', l.id); renderMain(); return false; } });
  actions.push({ label: 'Batal' }, {
    label: 'Simpan', kind: 'primary', onClick: async () => {
      const dur = (parseInt(hIn.value, 10) || 0) * 3600 + (parseInt(mIn.value, 10) || 0) * 60;
      if (dur <= 0) { toast('Isi lama belajar.', 'bad'); return true; }
      if (!dateIn.value) { toast('Isi tanggal.', 'bad'); return true; }
      const [y, mo, d] = dateIn.value.split('-').map(Number);
      const [hh, mi] = (timeIn.value || '00:00').split(':').map(Number);
      const start = new Date(y, mo - 1, d, hh, mi);
      if (start.getTime() > Date.now()) { toast('Waktu mulai tidak boleh di masa depan.', 'bad'); return true; }
      const row = { ...sel.get(), started_at: start.toISOString(), ended_at: new Date(start.getTime() + dur * 1000).toISOString(), seconds: dur, running_since: null, updated_at: new Date().toISOString() };
      if (isNew) await upsert('study_logs', { ...row, mode: 'manual' }); else await patch('study_logs', l.id, row);
      renderMain();
      return false;
    },
  });
  openModal(isNew ? 'Tambah sesi manual' : 'Ubah sesi belajar', h('div', { class: 'stack' },
    h('div', { class: 'row' }, field('Tanggal', dateIn), field('Jam mulai', timeIn), field('Lama (jam)', hIn), field('menit', mIn)),
    field('Jenis belajar', sel.kind),
    h('div', { class: 'row' }, field('Bacaan', sel.bookSel), field('Bab', sel.chSel)),
    field('Tugas', sel.taskSel), field('Catatan singkat', sel.note)), actions, { noFocus: true });
}
function kindsModal() {
  const box = h('div', { class: 'stack' });
  const draw = () => {
    const list = [...S.study_kinds].sort((a, b) => (a.idx ?? 0) - (b.idx ?? 0));
    setKids(box,
      list.map((k) => {
        const name = h('input', { type: 'text', value: k.name });
        const col = h('input', { type: 'color', value: safeColor(k.color) || '#3f68a6', style: { width: '44px', padding: 0 } });
        const save = debounce(() => run(() => patch('study_kinds', k.id, { name: name.value.trim() || k.name, color: col.value })), 600);
        name.addEventListener('input', save); col.addEventListener('input', save);
        const used = S.study_logs.filter((l) => l.kind_id === k.id).length;
        return h('div', { class: 'row kind-row' }, col, name,
          h('button', { class: 'btn small danger', title: used ? `Dipakai di ${used} sesi; sesinya menjadi "Tanpa jenis"` : 'Hapus', onclick: () => run(async () => {
            if (!(await confirmDialog(used ? `Hapus jenis "${k.name}"? ${used} sesi yang memakainya akan menjadi "Tanpa jenis" (waktunya tetap tersimpan).` : `Hapus jenis "${k.name}"?`))) return;
            await removeRow('study_kinds', k.id);
            S.study_logs.forEach((l) => { if (l.kind_id === k.id) l.kind_id = null; });
            draw();
          }) }, 'Hapus'));
      }),
      h('button', { class: 'btn small', onclick: () => run(async () => {
        await upsert('study_kinds', { name: 'Jenis baru', color: THEME_COLORS[S.study_kinds.length % THEME_COLORS.length], idx: S.study_kinds.length });
        draw();
        box.querySelector('.kind-row:last-of-type input[type=text]')?.select();
      }) }, '+ Tambah jenis'));
  };
  draw();
  openModal('Jenis belajar', h('div', { class: 'stack' }, h('p', { class: 'small muted', style: { margin: 0 } }, 'Perubahan nama dan warna tersimpan otomatis.'), box), [{ label: 'Selesai', kind: 'primary', onClick: () => { renderMain(); } }], { noFocus: true });
}
// Ringkasan kecil untuk Beranda
function studyHomeCard() {
  if (!hasSchema('study')) return null;
  const p = prefs();
  const wk = secondsBetween(weekStart(), new Date());
  const tgt = (p.weekly_minutes || 0) * 60;
  const l = activeLog();
  return h('div', { class: 'card study-home' },
    h('div', { class: 'sh-main' },
      h('div', { class: 'eyebrow' }, 'Jam belajar'),
      h('div', { class: 'sh-num' }, h('span', { 'data-live': 'week' }, fmtDur(wk)), h('span', { class: 'muted' }, tgt ? ` / ${fmtDur(tgt)} minggu ini` : ' minggu ini')),
      tgt ? h('div', { class: 'progress' }, h('div', { style: { width: `${Math.min(100, Math.round((wk / tgt) * 100))}%` } })) : null,
      h('div', { class: 'small muted' }, 'Hari ini: ', h('span', { 'data-live': 'today' }, fmtDur(secondsBetween(new Date(), new Date()))))),
    h('div', { class: 'row' },
      l ? h('button', { class: 'btn primary', onclick: () => go('jam') }, h('span', { 'data-live': 'elapsed' }, ''), ' · lihat')
        : h('button', { class: 'btn primary', onclick: () => go('jam') }, '▶ Mulai belajar'),
      h('button', { class: 'btn', onclick: () => go('jam') }, 'Statistik')));
}
function studyBadge(field, id) {
  if (!hasSchema('study')) return null;
  const s = secondsFor(field, id);
  return s ? h('span', { class: 'badge', title: 'Total waktu belajar tercatat' }, `⏱ ${fmtDur(s)}`) : null;
}

// ---------------------------------------------------------------------
//  SITASI OTOMATIS
// ---------------------------------------------------------------------
function citePrefs() {
  try { return { style: 'chicago', lang: 'id', ...JSON.parse(localStorage.getItem('devault-cite') || '{}') }; } catch { return { style: 'chicago', lang: 'id' }; }
}
function setCitePrefs(p) { try { localStorage.setItem('devault-cite', JSON.stringify({ ...citePrefs(), ...p })); } catch { /* abaikan */ } }
// Salin dengan format (miring tetap miring saat ditempel ke Word/Google Docs)
async function copyRich(html, plain, msg = 'Disalin.') {
  try {
    if (window.ClipboardItem && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([plain], { type: 'text/plain' }) })]);
    } else await navigator.clipboard.writeText(plain);
    toast(msg, 'ok');
  } catch {
    // cadangan bila izin papan klip ditolak
    const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } }); ta.value = plain; document.body.append(ta); ta.select();
    try { document.execCommand('copy'); toast(msg, 'ok'); } catch { toast('Gagal menyalin. Blok teksnya lalu salin manual.', 'bad'); }
    ta.remove();
  }
}
function citeRows(r, style) {
  const rows = style === 'apa' || style === 'mla'
    ? [['Dalam teks', r.intext], ['Daftar pustaka', r.biblio]]
    : [['Catatan kaki pertama', r.note], ['Catatan kaki berikutnya', r.short], ['Daftar pustaka', r.biblio]];
  return rows.filter(([, v]) => v);
}
function citeCard(b) {
  const cp = citePrefs();
  const box = h('div', { class: 'cite-out' });
  const page = h('input', { type: 'text', placeholder: 'mis. 45 atau 45–47', style: { maxWidth: '150px' } });
  const chs = isBook(b) ? chaptersOf(b.id).filter((c) => c.author && c.author.trim()) : [];
  const chSel = chs.length ? h('select', { 'aria-label': 'Sitasi bab' }, h('option', { value: '' }, 'Seluruh buku'), chs.map((c) => h('option', { value: c.id }, `Bab: ${c.title}`))) : null;
  const styleTabs = h('div', { class: 'tabs', style: { marginBottom: 0 } });
  const langSel = selectEl({ id: 'Label Indonesia (terj., hlm., dkk.)', en: 'Label Inggris (trans., p., et al.)' }, cp.lang);
  const draw = () => {
    const p = citePrefs();
    setKids(styleTabs, Object.entries(STYLES).map(([k, l]) => h('button', { class: p.style === k ? 'active' : '', onclick: () => { setCitePrefs({ style: k }); draw(); } }, l.replace(' (catatan kaki)', ''))));
    const chapter = chSel?.value ? chs.find((c) => c.id === chSel.value) : null;
    const r = cite(b, p.style, { page: page.value, lang: p.lang, chapter });
    setKids(box, citeRows(r, p.style).map(([label, v]) => h('div', { class: 'cite-row' },
      h('div', { class: 'cite-label' }, label),
      h('div', { class: 'cite-text' }, ...citeNodes(v)),
      h('button', { class: 'btn small', onclick: () => copyRich(toHtml(v), toPlain(v), `${label} disalin.`) }, 'Salin'))),
    p.style === 'turabian' ? h('p', { class: 'small muted', style: { margin: 0 } }, 'Gaya catatan kaki Turabian 9 sama dengan Chicago 17; perbedaannya ada di format naskah (margin, judul bab), bukan di bentuk sitasi.') : null);
  };
  page.addEventListener('input', debounce(draw, 200));
  chSel?.addEventListener('change', draw);
  langSel.addEventListener('change', () => { setCitePrefs({ lang: langSel.value }); draw(); });
  draw();
  const missing = [];
  if (!b.author) missing.push('penulis');
  if (!b.year) missing.push('tahun');
  if (b.kind === 'artikel' && !(b.meta || {}).container) missing.push('nama jurnal');
  if (['buku', 'bab buku', 'tesis/disertasi'].includes(b.kind || 'buku') && !(b.meta || {}).publisher) missing.push('penerbit');
  return h('details', { class: 'card cite-card', style: { marginBottom: '1.2rem' }, open: localStorage.getItem('devault-cite-open') !== '0',
    ontoggle: (e) => { try { localStorage.setItem('devault-cite-open', e.target.open ? '1' : '0'); } catch { /* abaikan */ } } },
  h('summary', null, h('h2', { style: { margin: 0, display: 'inline' } }, 'Sitasi')),
  h('div', { class: 'stack', style: { marginTop: '.8rem' } },
    h('div', { class: 'row', style: { gap: '.6rem' } }, styleTabs, langSel),
    h('div', { class: 'row', style: { gap: '.6rem' } }, field('Halaman yang dikutip', page), chSel ? field('Sitasi untuk', chSel) : null),
    box,
    missing.length ? h('p', { class: 'small', style: { margin: 0, color: 'var(--warn, #b07d2b)' } }, `Belum lengkap: ${missing.join(', ')}. Lengkapi lewat "Ubah identitas" agar sitasinya benar.`) : null,
    h('p', { class: 'small muted', style: { margin: 0 } }, 'Nama tanpa koma dibaca "nama depan … nama belakang" (kata terakhir = nama keluarga). Untuk nama Indonesia/Arab yang berbeda aturannya, tulis dengan koma di kolom Penulis, mis. "Hamka" atau "Shihab, M. Quraish". Periksa lagi sebelum dipakai di naskah.')));
}
function citeNodes(v) {
  return String(v).split(/(\u0001[^\u0002]*\u0002)/).map((part) => (part.startsWith('\u0001') ? h('i', null, part.slice(1, -1)) : part));
}
function biblioModal(ids = null) {
  const picker = bookPicker(ids || S.books.map((b) => b.id), { height: '220px' });
  const cp = citePrefs();
  const style = selectEl(Object.fromEntries(Object.entries(STYLES).map(([k, l]) => [k, l])), cp.style);
  const lang = selectEl({ id: 'Label Indonesia', en: 'Label Inggris' }, cp.lang);
  openModal('Daftar pustaka', h('div', { class: 'stack' },
    h('div', { class: 'row' }, field('Gaya', style), field('Bahasa label', lang)),
    h('div', { class: 'field' }, h('span', null, 'Bacaan yang dimasukkan'), picker.el),
    h('p', { class: 'small muted', style: { margin: 0 } }, 'Disalin dengan format miring dan sudah diurutkan menurut abjad; tinggal tempel ke Word/Google Docs.')), [
    { label: 'Batal' },
    {
      label: 'Salin daftar pustaka', kind: 'primary', onClick: async () => {
        const sel = new Set(picker.get());
        const list = S.books.filter((b) => sel.has(b.id));
        if (!list.length) { toast('Centang minimal satu bacaan.', 'bad'); return true; }
        setCitePrefs({ style: style.value, lang: lang.value });
        const entries = sortBiblio(list.map((b) => cite(b, style.value, { lang: lang.value }).biblio));
        await copyRich(entries.map((e) => `<p style="margin-left:.5in;text-indent:-.5in">${toHtml(e)}</p>`).join(''), entries.map(toPlain).join('\n\n'), `${entries.length} entri daftar pustaka disalin.`);
        return false;
      },
    }], { noFocus: true });
}

// ---------------------------------------------------------------------
//  BANK KUTIPAN
// ---------------------------------------------------------------------
const QSORT = { baru: 'Terbaru', lama: 'Terlama', bacaan: 'Bacaan (A–Z)', halaman: 'Bacaan, lalu halaman' };
function quoteCitation(q, style = citePrefs().style, lang = citePrefs().lang) {
  const b = q.book_id ? book(q.book_id) : null;
  if (!b) return null;
  const ch = q.chapter_id ? S.chapters.find((c) => c.id === q.chapter_id) : null;
  return cite(b, style, { page: q.page, lang, chapter: ch && ch.author ? ch : null });
}
function copyQuote(q) {
  const c = quoteCitation(q);
  const st = citePrefs().style;
  const ref = c ? (st === 'apa' || st === 'mla' ? c.intext : c.note) : '';
  const qt = `“${q.text.trim()}”`;
  const plain = ref ? (st === 'apa' || st === 'mla' ? `${qt} ${toPlain(ref)}` : `${qt}\n\n${toPlain(ref)}`) : qt;
  const html = ref ? (st === 'apa' || st === 'mla' ? `${escHtml(qt)} ${toHtml(ref)}` : `<p>${escHtml(qt)}</p><p>${toHtml(ref)}</p>`) : escHtml(qt);
  copyRich(html, plain, ref ? `Kutipan + ${st === 'apa' || st === 'mla' ? 'sitasi dalam teks' : 'catatan kaki'} disalin.` : 'Kutipan disalin.');
}
function quoteModal(q, preset = {}) {
  const isNew = !q;
  const v = q || { text: '', page: '', comment: '', tags: '', starred: false, theme_ids: [], ...preset };
  const text = h('textarea', { rows: 6, placeholder: 'Tempel atau ketik kutipannya…' }); text.value = v.text || '';
  const page = h('input', { type: 'text', value: v.page || '', placeholder: 'mis. 45', style: { maxWidth: '140px' } });
  const sel = linkSelects({ book_id: v.book_id, chapter_id: v.chapter_id });
  const comment = h('textarea', { rows: 3, placeholder: 'Mengapa kutipan ini penting? Akan dipakai di bagian mana?' }); comment.value = v.comment || '';
  const tags = h('input', { type: 'text', value: v.tags || '', placeholder: 'mis. definisi, metodologi, wasatiyya' });
  const star = h('input', { type: 'checkbox', checked: Boolean(v.starred) });
  const themes = themeCheckboxes(v.theme_ids?.length ? v.theme_ids : (v.book_id ? book(v.book_id)?.theme_ids || [] : []));
  sel.bookSel.addEventListener('change', () => { /* isu ikut bacaan bila belum dipilih */ });
  const actions = [];
  if (!isNew) actions.push({ label: 'Hapus', kind: 'danger', left: true, onClick: async () => { if (!(await confirmDialog('Hapus kutipan ini?'))) return true; await removeRow('quotes', q.id); renderMain(); return false; } });
  actions.push({ label: 'Batal' }, {
    label: 'Simpan', kind: 'primary', onClick: async () => {
      if (!text.value.trim()) { toast('Isi kutipannya.', 'bad'); return true; }
      const s = sel.get();
      let th = themes.get();
      if (!th.length && s.book_id) th = book(s.book_id)?.theme_ids || [];
      await upsert('quotes', { id: q?.id, text: text.value.trim(), page: page.value.trim(), book_id: s.book_id, chapter_id: s.chapter_id, comment: comment.value.trim(), tags: tags.value.trim(), starred: star.checked, theme_ids: th, updated_at: new Date().toISOString() });
      toast(isNew ? 'Kutipan tersimpan di Bank Kutipan.' : 'Kutipan diperbarui.', 'ok');
      renderMain();
      return false;
    },
  });
  openModal(isNew ? 'Simpan kutipan' : 'Ubah kutipan', h('div', { class: 'stack' },
    field('Kutipan', text),
    h('div', { class: 'row' }, field('Halaman', page), h('label', { class: 'row small', style: { alignSelf: 'flex-end', gap: '.4rem' } }, star, '★ Bintangi')),
    h('div', { class: 'row' }, field('Bacaan', sel.bookSel), field('Bab', sel.chSel)),
    field('Komentar saya', comment), field('Tag (pisahkan dengan koma)', tags),
    h('div', { class: 'field' }, h('span', null, 'Isu'), themes.el)), actions, { noFocus: !isNew });
}
// Ambil kutipan dari kolom "Kutipan penting" (buku & bab) — dijalankan sekali atas izin pengguna
function quotesFromFields() {
  const out = [];
  const split = (txt) => String(txt || '').replace(/\r/g, '').split(/\n\s*\n|\n(?=\s*(?:[-•*]|\d+[.)])\s)/).map((x) => x.replace(/^\s*(?:[-•*]|\d+[.)])\s+/, '').trim()).filter((x) => x.length > 3);
  const pageOf = (s) => { const m = s.match(/\((?:hlm\.?|hal\.?|h\.|p\.|pp\.|page)\s*([\divxlc]+(?:\s*[-–]\s*[\divxlc]+)?)\)\s*\.?$/i); return m ? { page: m[1].replace(/\s*[-–]\s*/, '–'), text: s.slice(0, m.index).trim() } : { page: '', text: s }; };
  const clip = (s) => s.replace(/^["“”']+|["“”']+$/g, '').trim();
  for (const b of S.books) {
    for (const part of split(b.quotes)) { const p = pageOf(part); out.push({ book_id: b.id, chapter_id: null, text: clip(p.text), page: p.page, theme_ids: b.theme_ids || [] }); }
  }
  for (const c of S.chapters) {
    const b = book(c.book_id);
    for (const part of split(c.quotes)) { const p = pageOf(part); out.push({ book_id: c.book_id, chapter_id: c.id, text: clip(p.text), page: p.page, theme_ids: b?.theme_ids || [] }); }
  }
  const have = new Set(S.quotes.map((q) => `${q.book_id}|${q.text.trim()}`));
  return out.filter((q) => q.text && !have.has(`${q.book_id}|${q.text}`));
}
async function importQuotes() {
  const list = quotesFromFields();
  if (!list.length) { toast('Tidak ada kutipan baru di kolom "Kutipan penting".', 'ok'); return; }
  if (!(await confirmDialog(`Ditemukan ${list.length} kutipan di kolom "Kutipan penting" (buku dan bab). Salin semuanya ke Bank Kutipan sebagai entri terpisah? Kolom catatan aslinya tidak diubah. Halaman dibaca dari penanda seperti "(hlm. 45)".`, 'Impor'))) return;
  for (let i = 0; i < list.length; i += 100) {
    const { data, error } = await sb.from('quotes').insert(list.slice(i, i + 100)).select();
    if (error) throw error;
    S.quotes.push(...(data || []));
  }
  toast(`${list.length} kutipan diimpor.`, 'ok');
  renderMain();
}
let qState = { q: '', book: 'all', theme: 'all', star: false, sort: 'baru' };
function viewKutipan() {
  if (!hasSchema('research')) return [h('div', { class: 'page-head' }, h('h1', null, 'Bank Kutipan')), researchNotice()];
  const fromFields = quotesFromFields().length;
  const table = h('div', { class: 'q-table-wrap' });
  const count = h('span', { class: 'small muted' });
  const fill = () => {
    const words = qState.q.toLowerCase().split(/\s+/).filter(Boolean);
    let list = S.quotes.filter((q) => {
      if (qState.star && !q.starred) return false;
      if (qState.book !== 'all' && q.book_id !== qState.book) return false;
      if (qState.theme !== 'all' && !(q.theme_ids || []).includes(qState.theme)) return false;
      if (!words.length) return true;
      const b = q.book_id ? book(q.book_id) : null;
      const hay = `${q.text} ${q.comment} ${q.tags} ${b?.title || ''} ${b?.author || ''}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
    const bt = (q) => (q.book_id ? book(q.book_id)?.title || '' : '');
    const pn = (q) => parseInt(String(q.page).replace(/[^\d].*$/, ''), 10) || 0;
    list.sort(qState.sort === 'lama' ? (a, b) => String(a.created_at).localeCompare(String(b.created_at))
      : qState.sort === 'bacaan' ? (a, b) => bt(a).localeCompare(bt(b), 'id') || String(b.created_at).localeCompare(String(a.created_at))
        : qState.sort === 'halaman' ? (a, b) => bt(a).localeCompare(bt(b), 'id') || pn(a) - pn(b)
          : (a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    count.textContent = `${list.length} dari ${S.quotes.length} kutipan`;
    setKids(table, list.length ? h('table', { class: 'q-table' },
      h('thead', null, h('tr', null, h('th', { style: { width: '34px' } }, '★'), h('th', null, 'Kutipan'), h('th', { style: { width: '70px' } }, 'Hlm.'), h('th', { style: { width: '22%' } }, 'Bacaan'), h('th', { style: { width: '18%' } }, 'Komentar & tag'), h('th', { style: { width: '96px' } }, ''))),
      h('tbody', null, list.map((q) => {
        const b = q.book_id ? book(q.book_id) : null;
        const ch = q.chapter_id ? S.chapters.find((c) => c.id === q.chapter_id) : null;
        return h('tr', null,
          h('td', null, h('button', { class: `star-btn ${q.starred ? 'on' : ''}`, title: q.starred ? 'Hapus bintang' : 'Bintangi', onclick: () => run(async () => { await patch('quotes', q.id, { starred: !q.starred }); fill(); }) }, q.starred ? '★' : '☆')),
          h('td', { class: 'q-text bidi' }, q.text),
          h('td', null, q.page || '—'),
          h('td', null, b ? h('button', { class: 'linklike', onclick: () => go('perpustakaan', { bookId: b.id }) }, b.title) : h('span', { class: 'muted' }, '—'), ch ? h('div', { class: 'small muted' }, `Bab: ${ch.title}`) : null,
            h('div', { class: 'q-themes' }, (q.theme_ids || []).map(theme).filter(Boolean).map(themeChip))),
          h('td', { class: 'small bidi' }, q.comment || '', q.tags ? h('div', { class: 'q-tags' }, q.tags.split(',').map((t) => t.trim()).filter(Boolean).map((t) => h('span', { class: 'badge' }, `#${t}`))) : null),
          h('td', null, h('div', { class: 'row', style: { gap: '.25rem', flexWrap: 'nowrap' } },
            h('button', { class: 'btn small', title: 'Salin kutipan + sitasi', onclick: () => copyQuote(q) }, 'Salin'),
            h('button', { class: 'btn small ghost', title: 'Ubah', onclick: () => quoteModal(q) }, '✎'))));
      }))) : h('div', { class: 'empty' }, S.quotes.length ? 'Tidak ada kutipan yang cocok dengan pencarian/saringan.' : 'Belum ada kutipan. Simpan dari hasil Cari Isi, dari pembaca e-book (blok teksnya), dari halaman bacaan, atau klik "+ Kutipan".'));
  };
  const search = h('input', { type: 'search', value: qState.q, placeholder: 'Cari isi kutipan, komentar, tag, judul, penulis…', oninput: debounce((e) => { qState.q = e.target.value; fill(); }, 150) });
  const books = [...S.books].filter((b) => S.quotes.some((q) => q.book_id === b.id)).sort((a, b) => a.title.localeCompare(b.title, 'id'));
  const cp = citePrefs();
  setTimeout(fill, 0);
  return [
    h('div', { class: 'page-head' },
      h('div', null, h('div', { class: 'eyebrow' }, 'Koleksi'), h('h1', null, 'Bank Kutipan'),
        h('p', { class: 'muted' }, 'Semua kutipan dari semua bacaan dalam satu tabel. Tombol "Salin" menyalin kutipan beserta sitasinya.')),
      h('div', { class: 'row' },
        fromFields ? h('button', { class: 'btn', onclick: () => run(importQuotes) }, `Impor ${fromFields} dari catatan`) : null,
        h('button', { class: 'btn', onclick: () => exportQuotesCsv() }, 'Ekspor Excel (CSV)'),
        h('button', { class: 'btn primary', onclick: () => quoteModal(null) }, '+ Kutipan'))),
    h('div', { class: 'lib-tools' }, search,
      selectEl({ all: 'Semua bacaan', ...Object.fromEntries(books.map((b) => [b.id, b.title.length > 50 ? `${b.title.slice(0, 50)}…` : b.title])) }, qState.book, { onchange: (e) => { qState.book = e.target.value; fill(); } }),
      selectEl({ all: 'Semua isu', ...Object.fromEntries(S.themes.map((t) => [t.id, t.name])) }, qState.theme, { onchange: (e) => { qState.theme = e.target.value; fill(); } }),
      selectEl(QSORT, qState.sort, { onchange: (e) => { qState.sort = e.target.value; fill(); } }),
      h('label', { class: 'row small', style: { gap: '.35rem' } }, h('input', { type: 'checkbox', checked: qState.star, onchange: (e) => { qState.star = e.target.checked; fill(); } }), '★ saja'),
      selectEl(Object.fromEntries(Object.entries(STYLES).map(([k, l]) => [k, `Salin: ${l.replace(' (catatan kaki)', '')}`])), cp.style, { title: 'Gaya sitasi saat menyalin', onchange: (e) => setCitePrefs({ style: e.target.value }) })),
    h('div', { class: 'row between', style: { margin: '.2rem 0 .6rem' } }, count),
    table,
  ];
}
function csvCell(v) { const s = String(v ?? ''); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }
function exportQuotesCsv() {
  const rows = [['Kutipan', 'Halaman', 'Bacaan', 'Penulis', 'Tahun', 'Bab', 'Isu', 'Tag', 'Komentar', 'Bintang', 'Sitasi (catatan kaki Chicago)', 'Dibuat']];
  for (const q of [...S.quotes].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))) {
    const b = q.book_id ? book(q.book_id) : null;
    const ch = q.chapter_id ? S.chapters.find((c) => c.id === q.chapter_id) : null;
    const c = quoteCitation(q, 'chicago');
    rows.push([q.text, q.page, b?.title || '', b?.author || '', b?.year || '', ch?.title || '', (q.theme_ids || []).map(theme).filter(Boolean).map((t) => t.name).join(', '), q.tags, q.comment, q.starred ? 'ya' : '', c ? toPlain(c.note) : '', String(q.created_at || '').slice(0, 10)]);
  }
  // BOM + pemisah koma: Excel mengenali UTF-8 (huruf Arab tetap benar)
  downloadBlob(new Blob(['﻿', rows.map((r) => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), `Bank kutipan DEVAULT ${todayKey()}.csv`);
}
function quotesCard(b) {
  if (!hasSchema('research')) return null;
  const list = S.quotes.filter((q) => q.book_id === b.id).sort((a, c) => (parseInt(a.page, 10) || 0) - (parseInt(c.page, 10) || 0));
  return h('div', { class: 'card', style: { marginBottom: '1.2rem' } },
    h('div', { class: 'row between', style: { marginBottom: '.6rem' } },
      h('h2', { style: { margin: 0 } }, `Kutipan${list.length ? ` (${list.length})` : ''}`),
      h('div', { class: 'row' },
        list.length ? h('button', { class: 'btn small', onclick: () => { qState = { ...qState, book: b.id, q: '' }; go('kutipan'); } }, 'Lihat di Bank Kutipan') : null,
        h('button', { class: 'btn small primary', onclick: () => quoteModal(null, { book_id: b.id }) }, '+ Kutipan'))),
    list.length ? h('div', { class: 'list' }, list.slice(0, 8).map((q) => h('div', { class: 'item q-item' },
      h('div', { class: 'grow bidi' }, h('div', { class: 'q-text' }, `“${q.text}”`), h('div', { class: 'small muted' }, [q.page ? `hlm. ${q.page}` : null, q.chapter_id ? `Bab: ${S.chapters.find((c) => c.id === q.chapter_id)?.title || ''}` : null].filter(Boolean).join(' · '))),
      h('button', { class: 'btn small', onclick: () => copyQuote(q) }, 'Salin'),
      h('button', { class: 'btn small ghost', onclick: () => quoteModal(q) }, '✎'))))
      : h('p', { class: 'small muted', style: { margin: 0 } }, 'Belum ada kutipan dari bacaan ini. Simpan dari Cari Isi, dari pembaca e-book (blok teksnya), atau klik "+ Kutipan".'),
    list.length > 8 ? h('p', { class: 'small muted', style: { margin: '.5rem 0 0' } }, `+${list.length - 8} kutipan lain di Bank Kutipan.`) : null);
}

// ---------------------------------------------------------------------
//  KOSAKATA (Arab & Inggris) — kartu hafalan berjadwal (Leitner) + game
// ---------------------------------------------------------------------
const VLANG = { ar: 'Arab', en: 'Inggris', lain: 'Lainnya' };
const BOX_DAYS = [0, 1, 2, 4, 8, 16, 32]; // kotak 1..6 -> jeda hari
const isArabic = (s) => /[؀-ۿݐ-ݿࢠ-ࣿ]/.test(s || '');
// Bandingkan jawaban: abaikan harakat Arab, tanda baca, huruf besar/kecil
function normAns(s) {
  return String(s || '').toLowerCase().normalize('NFKD').replace(/[ً-ٰٟۖ-ۭـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
const dueVocab = () => S.vocab.filter((v) => !v.due || v.due <= todayKey());
function vocabModal(v, preset = {}) {
  const isNew = !v;
  const x = v || { lang: 'en', starred: false, ...preset };
  const term = h('input', { type: 'text', value: x.term || '', placeholder: 'kata / frasa' });
  const lang = selectEl(VLANG, x.lang || 'en');
  term.addEventListener('input', () => { if (isNew && isArabic(term.value) && lang.value !== 'ar') { lang.value = 'ar'; syncLang(); } });
  if (isNew && isArabic(x.term)) lang.value = 'ar';
  const reading = h('input', { type: 'text', value: x.reading || '', placeholder: 'transliterasi / pelafalan, mis. wasaṭiyyah' });
  const meaning = h('textarea', { rows: 2, placeholder: 'arti dalam bahasa Indonesia' }); meaning.value = x.meaning || '';
  const root = h('input', { type: 'text', value: x.root || '', placeholder: 'akar kata, mis. و س ط' });
  const example = h('textarea', { rows: 2, placeholder: 'contoh kalimat dari bacaan' }); example.value = x.example || '';
  const bookSel = h('select', null, h('option', { value: '' }, '— tanpa sumber —'), [...S.books].sort((a, b) => a.title.localeCompare(b.title, 'id')).map((b) => h('option', { value: b.id }, b.title.length > 70 ? `${b.title.slice(0, 70)}…` : b.title)));
  bookSel.value = x.book_id || '';
  const page = h('input', { type: 'text', value: x.page || '', style: { maxWidth: '110px' } });
  const star = h('input', { type: 'checkbox', checked: Boolean(x.starred) });
  const rootWrap = field('Akar kata (Arab)', root);
  const syncLang = () => rootWrap.classList.toggle('hidden', lang.value !== 'ar');
  lang.addEventListener('change', syncLang); syncLang();
  const actions = [];
  if (!isNew) actions.push({ label: 'Hapus', kind: 'danger', left: true, onClick: async () => { if (!(await confirmDialog(`Hapus "${v.term}"?`))) return true; await removeRow('vocab', v.id); renderMain(); return false; } });
  actions.push({ label: 'Batal' }, {
    label: 'Simpan', kind: 'primary', onClick: async () => {
      if (!term.value.trim() || !meaning.value.trim()) { toast('Isi kata dan artinya.', 'bad'); return true; }
      const dup = isNew && S.vocab.find((w) => normAns(w.term) === normAns(term.value));
      if (dup && !(await confirmDialog(`"${dup.term}" sudah ada di daftar (arti: ${dup.meaning}). Tetap tambahkan sebagai entri baru?`, 'Tetap tambahkan'))) return true;
      await upsert('vocab', { id: v?.id, term: term.value.trim(), lang: lang.value, reading: reading.value.trim(), meaning: meaning.value.trim(), root: lang.value === 'ar' ? root.value.trim() : '', example: example.value.trim(), book_id: bookSel.value || null, page: page.value.trim(), starred: star.checked, updated_at: new Date().toISOString(), ...(isNew ? { box: 1, due: todayKey() } : {}) });
      toast(isNew ? 'Kosakata tersimpan.' : 'Kosakata diperbarui.', 'ok');
      renderMain();
      return false;
    },
  });
  openModal(isNew ? 'Tambah kosakata' : 'Ubah kosakata', h('div', { class: 'stack' },
    h('div', { class: 'row' }, field('Kata / frasa', term), field('Bahasa', lang)),
    field('Arti', meaning),
    h('div', { class: 'row' }, field('Transliterasi / pelafalan', reading), rootWrap),
    field('Contoh kalimat', example),
    h('div', { class: 'row' }, field('Sumber', bookSel), field('Hlm.', page)),
    h('label', { class: 'row small', style: { gap: '.4rem' } }, star, '★ Bintangi (kata penting untuk diulang khusus)')), actions, { noFocus: !isNew });
}
let vState = { q: '', lang: 'all', star: false, tab: 'daftar' };
function vocabTerm(v, cls = '') { return h('span', { class: `v-term ${v.lang === 'ar' || isArabic(v.term) ? 'ar' : ''} ${cls}`, dir: 'auto' }, v.term); }
function viewKosakata() {
  if (!hasSchema('research')) return [h('div', { class: 'page-head' }, h('h1', null, 'Kosakata')), researchNotice()];
  const due = dueVocab().length;
  const tabs = h('div', { class: 'tabs' }, [['daftar', 'Daftar'], ['ulang', `Ulang (${due})`], ['game', 'Game']].map(([k, l]) => h('button', { class: vState.tab === k ? 'active' : '', onclick: () => { vState.tab = k; renderMain(); } }, l)));
  const head = h('div', { class: 'page-head' },
    h('div', null, h('div', { class: 'eyebrow' }, 'Bahasa'), h('h1', null, 'Kosakata'),
      h('p', { class: 'muted' }, `${S.vocab.length} kata · ${S.vocab.filter((v) => v.starred).length} berbintang · ${due} perlu diulang hari ini`)),
    h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => vocabModal(null) }, '+ Kosakata')));
  if (vState.tab === 'ulang') return [head, tabs, reviewPane()];
  if (vState.tab === 'game') return [head, tabs, gamePane()];
  const grid = h('div', { class: 'v-grid' });
  const fill = () => {
    const words = normAns(vState.q).split(' ').filter(Boolean);
    const list = S.vocab.filter((v) => (vState.lang === 'all' || v.lang === vState.lang) && (!vState.star || v.starred)
      && (!words.length || words.every((w) => normAns(`${v.term} ${v.meaning} ${v.reading} ${v.root}`).includes(w))))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    setKids(grid, list.length ? list.map((v) => h('div', { class: 'v-card' },
      h('div', { class: 'row between', style: { alignItems: 'flex-start', flexWrap: 'nowrap' } },
        h('div', { style: { minWidth: 0 } }, vocabTerm(v), v.reading ? h('div', { class: 'small muted' }, v.reading) : null),
        h('button', { class: `star-btn ${v.starred ? 'on' : ''}`, onclick: () => run(async () => { await patch('vocab', v.id, { starred: !v.starred }); fill(); }) }, v.starred ? '★' : '☆')),
      h('div', { class: 'v-mean' }, v.meaning),
      v.root ? h('div', { class: 'small' }, 'Akar: ', h('span', { class: 'ar-inline', dir: 'rtl' }, v.root)) : null,
      v.example ? h('div', { class: 'small muted v-ex bidi' }, v.example) : null,
      h('div', { class: 'row between v-foot' },
        h('span', { class: 'small muted' }, `${VLANG[v.lang]} · kotak ${v.box || 1}/6${v.due && v.due > todayKey() ? ` · ulang ${fmtDate(v.due)}` : ' · perlu diulang'}`),
        h('button', { class: 'btn small ghost', onclick: () => vocabModal(v) }, '✎'))))
      : h('div', { class: 'empty' }, S.vocab.length ? 'Tidak ada yang cocok.' : 'Belum ada kosakata. Klik "+ Kosakata", atau blok sebuah kata di pembaca e-book lalu pilih "Simpan kosakata".'));
  };
  setTimeout(fill, 0);
  return [head, tabs,
    h('div', { class: 'lib-tools' },
      h('input', { type: 'search', value: vState.q, placeholder: 'Cari kata, arti, transliterasi, akar…', oninput: debounce((e) => { vState.q = e.target.value; fill(); }, 150) }),
      selectEl({ all: 'Semua bahasa', ...VLANG }, vState.lang, { onchange: (e) => { vState.lang = e.target.value; fill(); } }),
      h('label', { class: 'row small', style: { gap: '.35rem' } }, h('input', { type: 'checkbox', checked: vState.star, onchange: (e) => { vState.star = e.target.checked; fill(); } }), '★ saja')),
    grid];
}
// ---- Ulang (kartu berjadwal) ----
let review = null;
function startReview(mode) {
  let pool = mode === 'star' ? S.vocab.filter((v) => v.starred) : mode === 'all' ? [...S.vocab] : dueVocab();
  if (vState.lang !== 'all') pool = pool.filter((v) => v.lang === vState.lang);
  pool = shuffle(pool).slice(0, 30);
  review = { mode, queue: pool.map((v) => v.id), flipped: false, done: 0, right: 0, again: new Set() };
  renderMain();
}
function shuffle(a) { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; }
function addDays(n) { const d = new Date(); d.setDate(d.getDate() + n); return dateKey(d); }
async function answerCard(ok) {
  const id = review.queue.shift();
  const v = S.vocab.find((x) => x.id === id);
  if (!v) { renderMain(); return; }
  const scheduled = review.mode === 'due';
  if (ok) {
    review.right += 1;
    if (scheduled || (v.due || '') <= todayKey()) {
      const box = Math.min(6, (v.box || 1) + (review.again.has(id) ? 0 : 1));
      await patch('vocab', id, { box, due: addDays(BOX_DAYS[box]), reviews: (v.reviews || 0) + 1, last_reviewed: new Date().toISOString() });
    } else await patch('vocab', id, { reviews: (v.reviews || 0) + 1, last_reviewed: new Date().toISOString() });
  } else {
    review.again.add(id);
    review.queue.push(id); // muncul lagi di akhir sesi
    await patch('vocab', id, { box: 1, due: todayKey(), lapses: (v.lapses || 0) + 1, last_reviewed: new Date().toISOString() });
  }
  review.done += 1;
  review.flipped = false;
  renderMain();
}
function reviewPane() {
  if (!review || !review.queue.length) {
    const finished = review && review.done;
    review = finished ? review : null;
    const due = dueVocab().length; const stars = S.vocab.filter((v) => v.starred).length;
    return h('div', { class: 'card stack v-start' },
      finished ? h('div', { class: 'notice ok' }, `Selesai! ${review.done} jawaban, ${review.right} benar. Kata yang lupa dijadwalkan lagi hari ini; yang ingat naik kotak dan muncul lebih jarang.`) : null,
      h('p', { style: { margin: 0 } }, 'Kartu dibalik untuk melihat arti. Tekan "Ingat" bila benar — kata naik kotak dan muncul makin jarang (1, 2, 4, 8, 16, 32 hari). Tekan "Lupa" — kata kembali ke kotak 1 dan muncul lagi di akhir sesi.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', disabled: !due, onclick: () => startReview('due') }, `Ulang yang jatuh tempo (${due})`),
        h('button', { class: 'btn', disabled: !stars, onclick: () => startReview('star') }, `Hanya berbintang (${stars})`),
        h('button', { class: 'btn', disabled: !S.vocab.length, onclick: () => startReview('all') }, 'Acak semua (maks. 30)')),
      selectEl({ all: 'Semua bahasa', ...VLANG }, vState.lang, { onchange: (e) => { vState.lang = e.target.value; } }),
      h('p', { class: 'small muted', style: { margin: 0 } }, 'Mode "berbintang" dan "acak semua" tidak menggeser jadwal kata yang belum jatuh tempo, kecuali Anda menekan "Lupa".'));
  }
  const v = S.vocab.find((x) => x.id === review.queue[0]);
  if (!v) { review.queue.shift(); return reviewPane(); }
  const card = h('div', { class: `flash ${review.flipped ? 'flipped' : ''}`, onclick: () => { review.flipped = !review.flipped; renderMain(); } },
    h('div', { class: 'small muted' }, `${VLANG[v.lang]} · kotak ${v.box || 1} · sisa ${review.queue.length}`),
    vocabTerm(v, 'big'),
    review.flipped ? [
      v.reading ? h('div', { class: 'muted' }, v.reading) : null,
      h('div', { class: 'flash-mean' }, v.meaning),
      v.root ? h('div', { class: 'small' }, 'Akar: ', h('span', { class: 'ar-inline', dir: 'rtl' }, v.root)) : null,
      v.example ? h('div', { class: 'small muted bidi', style: { maxWidth: '560px' } }, v.example) : null]
      : h('div', { class: 'small muted' }, 'Klik / tekan Spasi untuk membalik'));
  return h('div', { class: 'stack v-review' }, card,
    h('div', { class: 'row', style: { justifyContent: 'center' } },
      review.flipped ? [
        h('button', { class: 'btn big danger', onclick: () => run(() => answerCard(false)) }, '✗ Lupa (1)'),
        h('button', { class: 'btn big primary', onclick: () => run(() => answerCard(true)) }, '✓ Ingat (2)')]
        : h('button', { class: 'btn big', onclick: () => { review.flipped = true; renderMain(); } }, 'Balik kartu'),
      h('button', { class: 'btn ghost', onclick: () => { review = null; renderMain(); } }, 'Berhenti')));
}
document.addEventListener('keydown', (e) => {
  if (S.view !== 'kosakata' || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || document.querySelector('.overlay')) return;
  if (vState.tab === 'ulang' && review?.queue.length) {
    if (e.key === ' ') { e.preventDefault(); review.flipped = !review.flipped; renderMain(); }
    else if (review.flipped && e.key === '1') run(() => answerCard(false));
    else if (review.flipped && e.key === '2') run(() => answerCard(true));
  }
});
// ---- Game ----
let game = null;
function gamePool() {
  let pool = S.vocab;
  if (vState.lang !== 'all') pool = pool.filter((v) => v.lang === vState.lang);
  if (game?.starOnly) pool = pool.filter((v) => v.starred);
  return pool;
}
function newGame(kind, opts = {}) {
  const pool = shuffle(gamePool());
  if (kind === 'pilihan') game = { kind, dir: opts.dir || 'kata', starOnly: opts.starOnly, items: pool.slice(0, 10).map((v) => v.id), i: 0, score: 0, picked: null, options: null };
  if (kind === 'pasangan') {
    const sel = pool.slice(0, 6);
    const tiles = shuffle([...sel.map((v) => ({ id: v.id, side: 'term' })), ...sel.map((v) => ({ id: v.id, side: 'mean' }))]);
    game = { kind, starOnly: opts.starOnly, tiles, open: [], matched: new Set(), moves: 0, start: Date.now() };
  }
  if (kind === 'ketik') game = { kind, dir: opts.dir || 'arti', starOnly: opts.starOnly, items: pool.slice(0, 10).map((v) => v.id), i: 0, score: 0, answered: null };
  renderMain();
}
function gamePane() {
  const n = gamePool().length;
  const all = S.vocab.length;
  if (!game) {
    const starOnly = h('input', { type: 'checkbox' });
    const dir = selectEl({ kata: 'Lihat kata → pilih arti', arti: 'Lihat arti → pilih kata' }, 'kata');
    const dir2 = selectEl({ arti: 'Lihat arti → ketik katanya', kata: 'Lihat kata → ketik artinya' }, 'arti');
    const lang = selectEl({ all: 'Semua bahasa', ...VLANG }, vState.lang, { onchange: (e) => { vState.lang = e.target.value; } });
    const o = () => ({ starOnly: starOnly.checked });
    return h('div', { class: 'stack' },
      h('div', { class: 'row' }, lang, h('label', { class: 'row small', style: { gap: '.35rem' } }, starOnly, 'Hanya kata berbintang')),
      all < 4 ? h('div', { class: 'notice' }, `Game butuh minimal 4 kosakata (sekarang ${all}).`) : null,
      h('div', { class: 'game-grid' },
        h('div', { class: 'card stack game-card' }, h('h3', null, 'Pilihan ganda'), h('p', { class: 'small muted' }, '10 soal; pilih jawaban yang benar dari 4 pilihan.'), dir,
          h('button', { class: 'btn primary', disabled: all < 4, onclick: () => { newGame('pilihan', { ...o(), dir: dir.value }); if (game && gamePool().length < 4) { game = null; toast('Kata yang cocok dengan saringan kurang dari 4.', 'bad'); renderMain(); } } }, 'Main')),
        h('div', { class: 'card stack game-card' }, h('h3', null, 'Cocokkan pasangan'), h('p', { class: 'small muted' }, 'Kartu memori: buka dua kartu, cari pasangan kata dan artinya (6 pasang).'),
          h('button', { class: 'btn primary', disabled: all < 3, onclick: () => newGame('pasangan', o()) }, 'Main')),
        h('div', { class: 'card stack game-card' }, h('h3', null, 'Ketik jawaban'), h('p', { class: 'small muted' }, 'Harakat, huruf besar/kecil, dan tanda baca diabaikan saat dicocokkan.'), dir2,
          h('button', { class: 'btn primary', disabled: !all, onclick: () => newGame('ketik', { ...o(), dir: dir2.value }) }, 'Main'))),
      h('p', { class: 'small muted', style: { margin: 0 } }, `${n} kata tersedia dengan saringan bahasa ini. Game untuk latihan; jadwal ulang hanya diubah di tab "Ulang".`));
  }
  const quit = h('button', { class: 'btn ghost', onclick: () => { game = null; renderMain(); } }, 'Keluar');
  const vById = (id) => S.vocab.find((v) => v.id === id);
  if (game.kind === 'pilihan') {
    if (game.i >= game.items.length) return h('div', { class: 'card stack v-start' }, h('h2', null, `Skor: ${game.score} / ${game.items.length}`), h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => newGame('pilihan', { dir: game.dir, starOnly: game.starOnly }) }, 'Main lagi'), quit));
    const v = vById(game.items[game.i]);
    if (!game.options) {
      const others = shuffle(S.vocab.filter((x) => x.id !== v.id && normAns(x.meaning) !== normAns(v.meaning))).slice(0, 3);
      game.options = shuffle([v, ...others]).map((x) => x.id);
    }
    const showTerm = game.dir === 'kata';
    return h('div', { class: 'stack v-review' },
      h('div', { class: 'flash' }, h('div', { class: 'small muted' }, `Soal ${game.i + 1} dari ${game.items.length} · skor ${game.score}`),
        showTerm ? vocabTerm(v, 'big') : h('div', { class: 'flash-mean big' }, v.meaning)),
      h('div', { class: 'choice-grid' }, game.options.map((id) => {
        const o = vById(id);
        const state = game.picked ? (id === v.id ? 'right' : id === game.picked ? 'wrong' : '') : '';
        return h('button', { class: `choice ${state}`, disabled: Boolean(game.picked), onclick: () => { game.picked = id; if (id === v.id) game.score += 1; renderMain(); } },
          showTerm ? h('span', { class: 'bidi' }, o.meaning) : vocabTerm(o));
      })),
      h('div', { class: 'row', style: { justifyContent: 'center' } },
        game.picked ? h('button', { class: 'btn primary', onclick: () => { game.i += 1; game.picked = null; game.options = null; renderMain(); } }, game.i + 1 >= game.items.length ? 'Lihat skor' : 'Berikutnya →') : null, quit));
  }
  if (game.kind === 'pasangan') {
    const done = game.matched.size * 2 >= game.tiles.length;
    const grid = h('div', { class: 'match-grid' }, game.tiles.map((t, idx) => {
      const v = vById(t.id);
      const open = game.open.includes(idx) || game.matched.has(t.id);
      return h('button', { class: `match ${open ? 'open' : ''} ${game.matched.has(t.id) ? 'done' : ''}`, disabled: open && !done ? true : done, onclick: () => {
        if (game.open.length === 2) return;
        game.open.push(idx);
        if (game.open.length === 2) {
          game.moves += 1;
          const [a, b] = game.open.map((k) => game.tiles[k]);
          if (a.id === b.id && a.side !== b.side) { game.matched.add(a.id); game.open = []; renderMain(); }
          else { renderMain(); setTimeout(() => { if (game) { game.open = []; renderMain(); } }, 900); return; }
        }
        renderMain();
      } }, open ? (t.side === 'term' ? vocabTerm(v) : h('span', { class: 'bidi' }, v.meaning)) : '?');
    }));
    return h('div', { class: 'stack' },
      h('div', { class: 'row between' }, h('span', { class: 'small muted' }, `${game.matched.size} / ${game.tiles.length / 2} pasang · ${game.moves} langkah`), quit),
      grid,
      done ? h('div', { class: 'notice ok' }, `Selesai dalam ${game.moves} langkah (${Math.round((Date.now() - game.start) / 1000)} detik). `, h('button', { class: 'btn small', onclick: () => newGame('pasangan', { starOnly: game.starOnly }) }, 'Main lagi')) : null);
  }
  if (game.kind === 'ketik') {
    if (game.i >= game.items.length) return h('div', { class: 'card stack v-start' }, h('h2', null, `Skor: ${game.score} / ${game.items.length}`), h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => newGame('ketik', { dir: game.dir, starOnly: game.starOnly }) }, 'Main lagi'), quit));
    const v = vById(game.items[game.i]);
    const askMeaning = game.dir === 'kata';
    const inp = h('input', { type: 'text', placeholder: askMeaning ? 'ketik artinya…' : 'ketik katanya…', dir: 'auto', disabled: Boolean(game.answered), class: v.lang === 'ar' && !askMeaning ? 'ar-input' : '' });
    const check = () => {
      if (game.answered) return;
      const target = askMeaning ? v.meaning : v.term;
      // Arti boleh salah satu dari beberapa arti yang dipisah koma/titik koma
      const options = askMeaning ? target.split(/[,;/]/).map(normAns).filter(Boolean) : [normAns(target)];
      const ok = options.includes(normAns(inp.value));
      game.answered = { ok, value: inp.value };
      if (ok) game.score += 1;
      renderMain();
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (game.answered) { game.i += 1; game.answered = null; renderMain(); } else check(); } });
    setTimeout(() => inp.focus(), 30);
    return h('div', { class: 'stack v-review' },
      h('div', { class: 'flash' }, h('div', { class: 'small muted' }, `Soal ${game.i + 1} dari ${game.items.length} · skor ${game.score}`),
        askMeaning ? vocabTerm(v, 'big') : h('div', { class: 'flash-mean big' }, v.meaning),
        !askMeaning && v.reading ? h('div', { class: 'small muted' }, `petunjuk: ${v.reading.slice(0, 2)}…`) : null),
      h('div', { class: 'row', style: { justifyContent: 'center', flexWrap: 'nowrap', maxWidth: '560px', margin: '0 auto', width: '100%' } }, inp,
        game.answered ? null : h('button', { class: 'btn primary', onclick: check }, 'Periksa')),
      game.answered ? h('div', { class: `notice ${game.answered.ok ? 'ok' : 'bad'}`, style: { textAlign: 'center' } },
        game.answered.ok ? 'Benar! ' : 'Belum tepat. Jawaban: ', game.answered.ok ? null : (askMeaning ? v.meaning : vocabTerm(v))) : null,
      h('div', { class: 'row', style: { justifyContent: 'center' } },
        game.answered ? h('button', { class: 'btn primary', onclick: () => { game.i += 1; game.answered = null; renderMain(); } }, 'Berikutnya → (Enter)') : null, quit));
  }
  return null;
}

// ---------------------------------------------------------------------
//  TAUTAN ANTARBACAAN + PETA
// ---------------------------------------------------------------------
const RELATIONS = {
  mengkritik: ['mengkritik', 'dikritik oleh', '#a3466a'],
  mendukung: ['mendukung', 'didukung oleh', '#2f6b57'],
  mengembangkan: ['mengembangkan gagasan', 'dikembangkan oleh', '#3f68a6'],
  menanggapi: ['menanggapi', 'ditanggapi oleh', '#6b62b0'],
  memakai: ['memakai teori/kerangka', 'teorinya dipakai oleh', '#b07d2b'],
  membandingkan: ['dibandingkan dengan', 'dibandingkan dengan', '#2f7a8a'],
  berkaitan: ['berkaitan dengan', 'berkaitan dengan', '#7d8aa3'],
};
function linksOf(id) {
  return S.book_links.filter((l) => l.from_id === id || l.to_id === id).map((l) => {
    const out = l.from_id === id;
    const r = RELATIONS[l.relation] || RELATIONS.berkaitan;
    return { l, other: book(out ? l.to_id : l.from_id), label: out ? r[0] : r[1], color: r[2] };
  }).filter((x) => x.other);
}
function linkModal(b, l = null) {
  const others = [...S.books].filter((x) => x.id !== b.id).sort((a, c) => a.title.localeCompare(c.title, 'id'));
  const isOut = !l || l.from_id === b.id;
  const target = h('select', null, h('option', { value: '' }, '— pilih bacaan —'), others.map((x) => h('option', { value: x.id }, x.title.length > 80 ? `${x.title.slice(0, 80)}…` : x.title)));
  target.value = l ? (isOut ? l.to_id : l.from_id) : '';
  const rel = selectEl(Object.fromEntries(Object.entries(RELATIONS).map(([k, [a]]) => [k, `“${b.title.slice(0, 40)}${b.title.length > 40 ? '…' : ''}” ${a} …`])), l?.relation || 'mengkritik');
  const dirSel = selectEl({ out: 'Bacaan ini → bacaan lain', in: 'Bacaan lain → bacaan ini' }, isOut ? 'out' : 'in');
  const syncRel = () => { [...rel.options].forEach((o) => { const r = RELATIONS[o.value]; o.textContent = dirSel.value === 'out' ? `ini ${r[0]} …` : `ini ${r[1]} …`; }); };
  dirSel.addEventListener('change', syncRel); syncRel();
  const note = h('textarea', { rows: 3, placeholder: 'mis. Mengkritik konsep "tradisi" Hadler karena…' }); note.value = l?.note || '';
  const actions = [];
  if (l) actions.push({ label: 'Hapus', kind: 'danger', left: true, onClick: async () => { await removeRow('book_links', l.id); renderMain(); return false; } });
  actions.push({ label: 'Batal' }, {
    label: 'Simpan', kind: 'primary', onClick: async () => {
      if (!target.value) { toast('Pilih bacaan yang dituju.', 'bad'); return true; }
      const [from_id, to_id] = dirSel.value === 'out' ? [b.id, target.value] : [target.value, b.id];
      if (!l && S.book_links.some((x) => x.from_id === from_id && x.to_id === to_id && x.relation === rel.value)) { toast('Tautan yang sama sudah ada.', 'bad'); return true; }
      await upsert('book_links', { id: l?.id, from_id, to_id, relation: rel.value, note: note.value.trim(), updated_at: new Date().toISOString() });
      renderMain();
      return false;
    },
  });
  openModal(l ? 'Ubah tautan bacaan' : 'Tautkan ke bacaan lain', h('div', { class: 'stack' },
    field('Arah', dirSel), field('Hubungan', rel), field('Bacaan', target), field('Catatan (opsional)', note)), actions, { noFocus: true });
}
function linksCard(b) {
  if (!hasSchema('research')) return null;
  const list = linksOf(b.id);
  return h('div', { class: 'card', style: { marginBottom: '1.2rem' } },
    h('div', { class: 'row between', style: { marginBottom: '.6rem' } },
      h('div', null, h('h2', { style: { margin: 0 } }, 'Berdialog dengan'), h('p', { class: 'small muted', style: { margin: '.2rem 0 0' } }, 'Hubungan bacaan ini dengan bacaan lain: mengkritik, mendukung, mengembangkan, …')),
      h('div', { class: 'row' },
        S.book_links.length ? h('button', { class: 'btn small', onclick: () => { S.libTab = 'peta'; S.mapFocus = b.id; go('perpustakaan', { bookId: null }); } }, 'Lihat di peta') : null,
        h('button', { class: 'btn small primary', disabled: S.books.length < 2, onclick: () => linkModal(b) }, '+ Tautan'))),
    list.length ? h('div', { class: 'list' }, list.map(({ l, other, label, color }) => h('div', { class: 'item link-item' },
      h('span', { class: 'rel-chip', style: { background: `${color}22`, color, borderColor: `${color}66` } }, label),
      h('div', { class: 'grow', style: { minWidth: 0 } },
        h('button', { class: 'linklike', onclick: () => go('perpustakaan', { bookId: other.id }) }, other.title),
        h('div', { class: 'small muted' }, [other.author, other.year].filter(Boolean).join(' · ')),
        l.note ? h('div', { class: 'small bidi' }, l.note) : null),
      h('button', { class: 'btn small ghost', onclick: () => linkModal(b, l) }, '✎'))))
      : h('p', { class: 'small muted', style: { margin: 0 } }, S.books.length < 2 ? 'Tambahkan bacaan lain dulu untuk membuat tautan.' : 'Belum ada tautan.'));
}
// Peta bacaan: tata letak gaya-pegas sederhana, bisa digeser, klik untuk membuka
function bookMapView() {
  const wrap = h('div', { class: 'card stack' });
  const linked = new Set(S.book_links.flatMap((l) => [l.from_id, l.to_id]));
  const showAll = S.mapAll;
  const nodes = S.books.filter((b) => showAll || linked.has(b.id)).map((b) => ({ id: b.id, b, x: 0, y: 0, vx: 0, vy: 0 }));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const edges = S.book_links.filter((l) => byId.has(l.from_id) && byId.has(l.to_id));
  const W = 1000; const H = 620;
  nodes.forEach((n, i) => { const a = (i / Math.max(1, nodes.length)) * Math.PI * 2; n.x = W / 2 + Math.cos(a) * 220 + Math.random() * 10; n.y = H / 2 + Math.sin(a) * 180 + Math.random() * 10; });
  for (let it = 0; it < 400; it++) {
    for (const a of nodes) for (const b of nodes) {
      if (a === b) continue;
      const dx = a.x - b.x; const dy = a.y - b.y; const d2 = Math.max(80, dx * dx + dy * dy); const f = 9000 / d2;
      a.vx += (dx / Math.sqrt(d2)) * f; a.vy += (dy / Math.sqrt(d2)) * f;
    }
    for (const e of edges) {
      const a = byId.get(e.from_id); const b = byId.get(e.to_id);
      const dx = b.x - a.x; const dy = b.y - a.y; const d = Math.sqrt(dx * dx + dy * dy) || 1; const f = (d - 190) * 0.02;
      a.vx += (dx / d) * f; a.vy += (dy / d) * f; b.vx -= (dx / d) * f; b.vy -= (dy / d) * f;
    }
    for (const n of nodes) { n.vx += (W / 2 - n.x) * 0.004; n.vy += (H / 2 - n.y) * 0.004; n.x += n.vx * 0.5; n.y += n.vy * 0.5; n.vx *= 0.6; n.vy *= 0.6; n.x = Math.max(90, Math.min(W - 90, n.x)); n.y = Math.max(40, Math.min(H - 40, n.y)); }
  }
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'book-map');
  const color = (b) => safeColor(theme((b.theme_ids || [])[0])?.color) || '#3f68a6';
  const draw = () => {
    let s = `<defs>${Object.entries(RELATIONS).map(([k, r]) => `<marker id="arr-${k}" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${r[2]}"/></marker>`).join('')}</defs>`;
    for (const e of edges) {
      const a = byId.get(e.from_id); const b = byId.get(e.to_id); const r = RELATIONS[e.relation] || RELATIONS.berkaitan;
      const dx = b.x - a.x; const dy = b.y - a.y; const d = Math.sqrt(dx * dx + dy * dy) || 1; const pad = 34;
      const x2 = b.x - (dx / d) * pad; const y2 = b.y - (dy / d) * pad;
      s += `<line x1="${a.x}" y1="${a.y}" x2="${x2}" y2="${y2}" stroke="${r[2]}" stroke-width="2" marker-end="url(#arr-${e.relation in RELATIONS ? e.relation : 'berkaitan'})" opacity=".85"/>`;
      s += `<text x="${(a.x + b.x) / 2}" y="${(a.y + b.y) / 2 - 5}" text-anchor="middle" class="bm-rel" fill="${r[2]}">${escHtml(r[0])}</text>`;
    }
    for (const n of nodes) {
      const t = n.b.title.length > 28 ? `${n.b.title.slice(0, 27)}…` : n.b.title;
      const foc = S.mapFocus === n.id;
      s += `<g class="bm-node" data-id="${n.id}" transform="translate(${n.x},${n.y})"><circle r="${foc ? 22 : 18}" fill="${color(n.b)}" stroke="${foc ? '#e8a83a' : '#fff'}" stroke-width="${foc ? 4 : 2.5}"/><text y="36" text-anchor="middle" class="bm-title">${escHtml(t)}</text>${n.b.year ? `<text y="50" text-anchor="middle" class="bm-sub">${escHtml([n.b.author?.split(';')[0], n.b.year].filter(Boolean).join(', '))}</text>` : ''}</g>`;
    }
    svg.innerHTML = s;
  };
  draw();
  let drag = null; let moved = false;
  const pt = (e) => { const r = svg.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }; };
  svg.addEventListener('pointerdown', (e) => { const g = e.target.closest('.bm-node'); if (!g) return; drag = byId.get(g.dataset.id); moved = false; svg.setPointerCapture(e.pointerId); });
  svg.addEventListener('pointermove', (e) => { if (!drag) return; const p = pt(e); drag.x = Math.max(20, Math.min(W - 20, p.x)); drag.y = Math.max(20, Math.min(H - 20, p.y)); moved = true; draw(); });
  svg.addEventListener('pointerup', () => { if (drag && !moved) go('perpustakaan', { bookId: drag.id }); drag = null; });
  const legend = h('div', { class: 'bm-legend' }, Object.values(RELATIONS).map(([a, , c]) => h('span', null, h('i', { style: { background: c } }), a)));
  setKids(wrap,
    h('div', { class: 'row between' },
      h('p', { class: 'small muted', style: { margin: 0 } }, `${nodes.length} bacaan · ${edges.length} tautan. Seret lingkaran untuk merapikan; klik untuk membuka bacaannya. Warna lingkaran = isu pertama.`),
      h('label', { class: 'row small', style: { gap: '.35rem' } }, h('input', { type: 'checkbox', checked: showAll, onchange: (e) => { S.mapAll = e.target.checked; renderMain(); } }), 'Tampilkan juga bacaan tanpa tautan')),
    nodes.length ? svg : h('div', { class: 'empty' }, 'Belum ada tautan antarbacaan. Buka sebuah bacaan → bagian "Berdialog dengan" → "+ Tautan".'),
    legend);
  return wrap;
}
function researchNotice() {
  return h('div', { class: 'notice' }, 'Fitur ini belum aktif di database. Jalankan file pembaruan-kutipan-kosakata.sql di Supabase (SQL Editor → tab baru → Run), lalu muat ulang halaman.');
}
// Pilihan teks di pembaca e-book → simpan kutipan / kosakata
function readerSelectionTools(b, bodyEl, getSection) {
  const pop = h('div', { class: 'sel-pop hidden' },
    h('button', { type: 'button', onmousedown: (e) => e.preventDefault(), onclick: () => { const t = String(window.getSelection()); pop.classList.add('hidden'); quoteModal(null, { book_id: b.id, text: t.trim(), page: '' , comment: `Bagian e-book ${getSection() + 1}` }); } }, '❝ Simpan kutipan'),
    h('button', { type: 'button', onmousedown: (e) => e.preventDefault(), onclick: () => { const t = String(window.getSelection()).trim(); pop.classList.add('hidden'); vocabModal(null, { term: t.slice(0, 120), book_id: b.id, example: sentenceAround(t) }); } }, 'Aa Simpan kosakata'));
  const sentenceAround = (t) => {
    const txt = bodyEl.textContent || ''; const i = txt.indexOf(t);
    if (i < 0) return '';
    const s = txt.lastIndexOf('.', i) + 1; let e = txt.indexOf('.', i + t.length); if (e < 0) e = Math.min(txt.length, i + 200);
    return txt.slice(s, e + 1).trim().slice(0, 300);
  };
  const place = () => {
    if (!pop.isConnected) return;
    const sel = window.getSelection();
    if (!hasSchema('research') || !sel || sel.isCollapsed || !bodyEl.contains(sel.anchorNode)) { pop.classList.add('hidden'); return; }
    const r = sel.getRangeAt(0).getBoundingClientRect();
    pop.style.left = `${Math.max(8, Math.min(window.innerWidth - 300, r.left + r.width / 2 - 140))}px`;
    pop.style.top = `${Math.max(8, r.top - 46)}px`;
    pop.classList.remove('hidden');
  };
  document.addEventListener('selectionchange', debounce(place, 120));
  return pop;
}

// ---------------------------------------------------------------------
//  STATISTIK BACAAN
// ---------------------------------------------------------------------
function readingFields(b, status) {
  const f = { reading_status: status };
  if (status === 'selesai') { if (!b || !b.finished_at) f.finished_at = todayKey(); } else f.finished_at = null;
  return f;
}
function readingStats() {
  const year = new Date().getFullYear();
  const done = S.books.filter((b) => b.reading_status === 'selesai');
  const doneYear = done.filter((b) => String(b.finished_at || '').startsWith(String(year)));
  const months = Array(12).fill(0);
  doneYear.forEach((b) => { months[Number(b.finished_at.slice(5, 7)) - 1] += 1; });
  return {
    year, months, done: done.length, doneYear: doneYear.length, noDate: done.filter((b) => !b.finished_at).length,
    reading: S.books.filter((b) => b.reading_status === 'sedang').length,
    unread: S.books.filter((b) => b.reading_status === 'belum').length,
    chYear: S.chapters.filter((c) => c.status === 'selesai' && String(c.finished_at || '').startsWith(String(year))).length,
  };
}
function statsRow() {
  const st = readingStats();
  const max = Math.max(1, ...st.months);
  const nowM = new Date().getMonth();
  const tile = (n, label, status, cls = '') => h('div', {
    class: `stat-tile ${cls}`, title: 'Lihat di perpustakaan',
    onclick: () => { S.libStatus = status; S.libTheme = 'all'; S.libSearch = ''; go('perpustakaan', { bookId: null }); },
  }, h('div', { class: 'n' }, n), h('div', { class: 'l' }, label));
  return h('div', { class: 'stats' },
    tile(st.done, 'Sudah dibaca', 'selesai', 'accent'),
    tile(st.doneYear, `Selesai ${st.year}`, 'selesai'),
    tile(st.reading, 'Sedang dibaca', 'sedang'),
    tile(st.unread, 'Belum dibaca', 'belum'),
    h('div', { class: 'months' },
      h('div', { class: 'row between' },
        h('span', { class: 'item-title', style: { fontSize: '.8rem' } }, `Selesai per bulan · ${st.year}`, st.chYear ? h('span', { class: 'muted', style: { fontWeight: 400 } }, ` · ${st.chYear} bab selesai`) : null),
        st.noDate ? h('span', { class: 'small muted', title: 'Isi tanggal selesai di halaman bacaannya' }, `${st.noDate} tanpa tanggal`) : null),
      h('div', { class: 'bars' }, st.months.map((n, i) => h('div', {
        class: `bar ${n ? '' : 'zero'}`, title: `${MONTHS[i]}: ${n} bacaan`,
        style: { height: `${n ? Math.max(12, (n / max) * 100) : 6}%`, opacity: i > nowM ? 0.45 : 1 },
      }))),
      h('div', { class: 'lbl' }, MONTHS.map((m) => h('span', null, m[0])))));
}

// ---------------------------------------------------------------------
//  EKSPOR CATATAN BACAAN
// ---------------------------------------------------------------------
const NOTE_FIELDS = [['argument', 'Argumen utama penulis'], ['findings', 'Temuan'], ['critique', 'Kritik saya'], ['quotes', 'Kutipan penting'], ['notes', 'Catatan lain']];
function hasAnyNote(b) { return NOTE_FIELDS.some(([k]) => b[k] && String(b[k]).trim()); }
function identityLine(b) {
  const m = b.meta || {};
  const parts = [
    [b.author, b.year ? `(${b.year})` : null].filter(Boolean).join(' ') || null, b.title,
    m.editor ? `Ed. ${m.editor}` : null, m.translator ? `Terj. ${m.translator}` : null,
    m.container ? [m.container, m.volume, m.pages ? `hlm. ${m.pages}` : null].filter(Boolean).join(', ') : (m.pages ? `hlm. ${m.pages}` : null),
    m.edition, [m.place, m.publisher].filter(Boolean).join(': ') || null, m.identifier, m.url,
  ].filter((x) => x && String(x).trim());
  return parts.join('. ').replace(/\.\./g, '.');
}
function downloadBlob(blob, name) {
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
function escHtml(t) {
  return String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
// Nama file = judul (huruf, angka, spasi, titik, garis bawah, tanda hubung saja)
function fileTitle(t) {
  const s = String(t || '').normalize('NFC').replace(/[–—:;/\\|]+/g, ' - ').replace(/[^\p{L}\p{N} ._-]+/gu, '').replace(/\s+/g, ' ').replace(/^[\s.-]+|[\s.]+$/g, '').trim();
  return (s || 'bacaan').slice(0, 110).trim();
}
function exportModal({ bookId = null, themeId = null } = {}) {
  const scope = h('select', { value: bookId ? `book:${bookId}` : themeId ? `theme:${themeId}` : 'all' },
    bookId ? h('option', { value: `book:${bookId}` }, `Bacaan ini: ${book(bookId)?.title || ''}`) : null,
    h('option', { value: 'pick' }, 'Pilih judul tertentu…'),
    h('option', { value: 'all' }, 'Semua bacaan'),
    S.themes.map((t) => h('option', { value: `theme:${t.id}` }, `Isu: ${t.name}`)),
    h('option', { value: 'status:selesai' }, 'Hanya yang sudah selesai dibaca'),
    h('option', { value: 'status:sedang' }, 'Hanya yang sedang dibaca'));
  const picker = bookPicker(bookId ? [bookId] : [], { height: '200px' });
  const pickWrap = h('div', { class: 'field hidden' }, h('span', null, 'Centang judul yang diekspor'), picker.el);
  scope.addEventListener('change', () => pickWrap.classList.toggle('hidden', scope.value !== 'pick'));
  const fmt = (v, label, hint, checked) => h('label', { class: 'opt' },
    h('input', { type: 'radio', name: 'exp-fmt', value: v, checked }), h('span', null, label, h('small', null, hint)));
  const formats = h('div', { class: 'export-opts' },
    fmt('md', 'Markdown (.md)', 'Teks rapi untuk Obsidian, Notion, Typora, atau dibuka di Word.', true),
    fmt('doc', 'Dokumen Word (.doc)', 'Langsung terbuka di Microsoft Word / Google Docs. Word mungkin bertanya soal format; pilih Ya.', false),
    fmt('print', 'Cetak / simpan PDF', 'Membuka halaman siap cetak; pilih "Save as PDF" di jendela cetak. Selalu satu dokumen gabungan.', false));
  const pack = h('div', { class: 'export-opts' },
    fmt.call(null, 'one', 'Satu file gabungan', 'Semua judul terpilih dalam satu dokumen.', true),
    fmt.call(null, 'each', 'Satu file per judul', 'Diunduh sebagai satu .zip berisi file per bacaan; nama file = judul bacaan.', false));
  pack.querySelectorAll('input').forEach((x) => { x.name = 'exp-pack'; });
  const withCh = h('input', { type: 'checkbox', checked: true, disabled: !hasSchema('chapters') });
  const skipEmpty = h('input', { type: 'checkbox', checked: !bookId });
  const withFw = h('input', { type: 'checkbox' });
  openModal('Ekspor catatan bacaan', h('div', { class: 'stack' },
    field('Bacaan yang diekspor', scope), pickWrap,
    h('div', { class: 'field' }, h('span', null, 'Format'), formats),
    h('div', { class: 'field' }, h('span', null, 'Susunan file'), pack),
    h('label', { class: 'row small' }, withCh, 'Sertakan daftar bab beserta isi & catatan per bab'),
    h('label', { class: 'row small' }, skipEmpty, 'Lewati bacaan yang belum punya catatan'),
    h('label', { class: 'row small' }, withFw, 'Sertakan kerangka berpikir yang terkait (hanya pada file gabungan)')), [
    { label: 'Batal' },
    {
      label: 'Ekspor', kind: 'primary', onClick: async () => {
        const [kind, val] = scope.value.split(':');
        const chOn = withCh.checked && hasSchema('chapters');
        let list = S.books;
        if (kind === 'pick') { const ids = new Set(picker.get()); list = list.filter((b) => ids.has(b.id)); }
        if (kind === 'book') list = list.filter((b) => b.id === val);
        if (kind === 'theme') list = list.filter((b) => (b.theme_ids || []).includes(val));
        if (kind === 'status') list = list.filter((b) => b.reading_status === val);
        if (skipEmpty.checked) list = list.filter((b) => hasAnyNote(b) || (chOn && chaptersOf(b.id).some(chapterHasNotes)));
        list = [...list].sort((a, b) => a.title.localeCompare(b.title, 'id'));
        if (kind === 'pick' && !list.length) { toast('Centang minimal satu judul.', 'bad'); return true; }
        const ids = new Set(list.map((b) => b.id));
        const format = formats.querySelector('input:checked').value;
        const each = pack.querySelector('input:checked').value === 'each' && format !== 'print';
        const fws = withFw.checked && !each ? S.frameworks.filter((f) => kind === 'all'
          || (f.book_ids || []).some((id) => ids.has(id)) || (kind === 'theme' && (f.theme_ids || []).includes(val))) : [];
        if (!list.length && !fws.length) { toast('Tidak ada catatan untuk diekspor dengan pilihan ini.', 'bad'); return true; }
        const label = list.length === 1 && !fws.length ? list[0].title : kind === 'book' ? (book(val)?.title || 'bacaan') : kind === 'theme' ? (theme(val)?.name || 'isu')
          : kind === 'status' ? READING[val] : kind === 'pick' ? `${list.length} judul pilihan` : 'semua';
        const opts = { chapters: chOn };
        const render = (items, lbl, f) => (format === 'md'
          ? new Blob([notesMarkdown(items, f, lbl, opts)], { type: 'text/markdown;charset=utf-8' })
          : new Blob(['﻿', notesHtml(items, f, lbl, true, opts)], { type: 'application/msword' }));
        const ext = format === 'md' ? 'md' : 'doc';
        if (format === 'print') {
          const w = window.open('', '_blank');
          if (!w) { toast('Jendela cetak diblokir browser. Izinkan pop-up untuk situs ini.', 'bad'); return true; }
          w.document.open();
          w.document.write(notesHtml(list, fws, label, false, opts));
          w.document.close();
          setTimeout(() => { try { w.focus(); w.print(); } catch { /* abaikan */ } }, 500);
        } else if (each && list.length > 1) {
          const used = new Map();
          const files = [];
          for (const b of list) {
            let name = fileTitle(b.title);
            const n = (used.get(name.toLowerCase()) || 0) + 1;
            used.set(name.toLowerCase(), n);
            if (n > 1) name = `${name} (${n})`;
            files.push({ name: `${name}.${ext}`, data: new Uint8Array(await render([b], b.title, []).arrayBuffer()) });
          }
          downloadBlob(zipFiles(files), `Catatan bacaan - ${fileTitle(label)}.zip`);
        } else {
          const name = list.length === 1 && !fws.length ? fileTitle(list[0].title) : `Catatan bacaan - ${fileTitle(label)} - ${todayKey()}`;
          downloadBlob(render(list, label, fws), `${name}.${ext}`);
        }
        toast(`${list.length} bacaan diekspor.`, 'ok');
        return false;
      },
    },
  ], { noFocus: true });
}
function bookStatusLine(b) {
  const th = (b.theme_ids || []).map(theme).filter(Boolean).map((t) => t.name).join(', ');
  const { n, done } = isBook(b) ? chapterProgress(b.id) : { n: 0, done: 0 };
  return [READING[b.reading_status] + (b.reading_status === 'selesai' && b.finished_at ? ` (${fmtDate(b.finished_at)})` : ''), n ? `${done}/${n} bab selesai` : null, th ? `Isu: ${th}` : null].filter(Boolean).join(' · ');
}
function chapterMetaLine(b, c) {
  return [c.author, c.pages ? `hlm. ${c.pages}` : null, CH_STATUS[c.status || 'belum'] + (c.status === 'selesai' && c.finished_at ? ` (${fmtDate(c.finished_at)})` : '')].filter(Boolean).join(' · ');
}
function chapterNoteMarkdown(b, c) {
  const out = [`# ${c.title}`, '', `_Bab dari: ${identityLine(b) || b.title}_`, '', `*${chapterMetaLine(b, c)}*`, ''];
  for (const [k, l] of CH_NOTE_FIELDS) if (c[k] && String(c[k]).trim()) out.push(`## ${l}`, '', String(c[k]).trim(), '');
  if (!chapterHasNotes(c)) out.push('_(belum ada catatan)_', '');
  return out.join('\n');
}
function notesMarkdown(list, fws, label, { chapters = false } = {}) {
  const single = list.length === 1 && !fws.length;
  const out = single ? [`# ${list[0].title}`, '', `_Catatan bacaan · DÉ(V)AULT · diekspor ${fmtDate(todayKey())}_`, '']
    : [`# Catatan Bacaan — DÉ(V)AULT`, '', `_${label} · ${list.length} bacaan · diekspor ${fmtDate(todayKey())}_`, ''];
  const H = single ? '#' : '##';
  for (const b of list) {
    if (!single) out.push('---', '', `## ${b.title}`, '');
    const idl = identityLine(b);
    if (idl) out.push(`**Identitas:** ${idl}`, '');
    out.push(`*${bookStatusLine(b)}*`, '');
    for (const [k, l] of NOTE_FIELDS) {
      if (b[k] && String(b[k]).trim()) out.push(`${H}# ${l}`, '', String(b[k]).trim(), '');
    }
    const chs = chapters && isBook(b) ? chaptersOf(b.id) : [];
    if (!hasAnyNote(b) && !chs.length) out.push('_(belum ada catatan)_', '');
    if (chs.length) {
      out.push(`${H}# Bab / bagian`, '');
      chs.forEach((c, i) => {
        out.push(`${H}## ${i + 1}. ${c.title}`, '', `*${chapterMetaLine(b, c)}*`, '');
        for (const [k, l] of CH_NOTE_FIELDS) if (c[k] && String(c[k]).trim()) out.push(`**${l}:**`, '', String(c[k]).trim(), '');
      });
    }
  }
  if (fws.length) {
    out.push('---', '', '# Kerangka Berpikir', '');
    for (const f of fws) out.push(`## ${f.title}`, '', String(f.content || '').trim() || '_(kosong)_', '');
  }
  return out.join('\n');
}
function notesHtml(list, fws, label, forWord, { chapters = false } = {}) {
  const para = (t) => escHtml(String(t).trim()).replace(/\n{2,}/g, '</p><p>').replace(/\n/g, '<br>');
  const single = list.length === 1 && !fws.length;
  const body = list.map((b) => {
    const idl = identityLine(b);
    const notes = NOTE_FIELDS.filter(([k]) => b[k] && String(b[k]).trim()).map(([k, l]) => `<h3>${escHtml(l)}</h3><p>${para(b[k])}</p>`).join('');
    const chs = chapters && isBook(b) ? chaptersOf(b.id) : [];
    const chHtml = chs.length ? `<h3>Bab / bagian</h3>${chs.map((c, i) => `<h4>${i + 1}. ${escHtml(c.title)}</h4><p class="st">${escHtml(chapterMetaLine(b, c))}</p>${
      CH_NOTE_FIELDS.filter(([k]) => c[k] && String(c[k]).trim()).map(([k, l]) => `<p><b>${escHtml(l)}:</b><br>${para(c[k])}</p>`).join('')}`).join('')}` : '';
    return `<section>${single ? '' : `<h2>${escHtml(b.title)}</h2>`}${idl ? `<p class="id"><b>Identitas:</b> ${escHtml(idl)}</p>` : ''}<p class="st">${escHtml(bookStatusLine(b))}</p>${notes || (chHtml ? '' : '<p class="st">(belum ada catatan)</p>')}${chHtml}</section>`;
  }).join('');
  const fwHtml = fws.length ? `<section><h1>Kerangka Berpikir</h1>${fws.map((f) => `<h2>${escHtml(f.title)}</h2><p>${para(f.content || '(kosong)')}</p>`).join('')}</section>` : '';
  const css = `body{font-family:Georgia,'Times New Roman',serif;font-size:12pt;line-height:1.55;color:#1a2440;max-width:760px;margin:2rem auto;padding:0 1.2rem}
h1{font-size:20pt;color:#10234a;margin:0 0 .2em}h2{font-size:15pt;color:#10234a;margin:1.6em 0 .3em;border-bottom:1px solid #cddcef;padding-bottom:.2em}
h3{font-size:11pt;color:#3f68a6;text-transform:uppercase;letter-spacing:.06em;margin:1em 0 .2em;font-family:Arial,sans-serif}
h4{font-size:12pt;color:#10234a;margin:1em 0 .1em}
p{margin:0 0 .6em}.id{font-size:10.5pt}.st{font-size:10pt;color:#5f6c87;font-style:italic}.meta{color:#5f6c87;font-style:italic;margin-bottom:1.5em}
section{page-break-inside:auto}@media print{body{margin:0}h2,h3,h4{page-break-after:avoid}}`;
  const title = single ? list[0].title : `Catatan Bacaan — ${label}`;
  const head = `<meta charset="utf-8"><title>${escHtml(title)}</title><style>${css}</style>`;
  const content = single
    ? `<h1>${escHtml(list[0].title)}</h1><p class="meta">Catatan bacaan · DÉ(V)AULT · diekspor ${escHtml(fmtDate(todayKey()))}</p>${body}`
    : `<h1>Catatan Bacaan — DÉ(V)AULT</h1><p class="meta">${escHtml(label)} · ${list.length} bacaan · diekspor ${escHtml(fmtDate(todayKey()))}</p>${body}${fwHtml}`;
  return forWord
    ? `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head>${head}</head><body>${content}</body></html>`
    : `<!DOCTYPE html><html lang="id"><head>${head}</head><body>${content}</body></html>`;
}

// ---------------------------------------------------------------------
//  EKSPOR REFERENSI (RIS) — untuk Zotero, Mendeley, EndNote
// ---------------------------------------------------------------------
function notePlain(b) {
  return NOTE_FIELDS.filter(([k]) => b[k] && String(b[k]).trim()).map(([k, l]) => `${l}: ${String(b[k]).trim()}`).join(' | ');
}
function risForBook(b, { notes, keywords }) {
  const m = b.meta || {};
  return risRecord({
    type: risType(b.kind), author: b.author, title: b.title, container: m.container, editor: m.editor, translator: m.translator,
    year: b.year, publisher: m.publisher, place: m.place, edition: m.edition, volume: m.volume, pages: m.pages,
    identifier: m.identifier, language: m.language, url: m.url,
    keywords: keywords ? (b.theme_ids || []).map(theme).filter(Boolean).map((t) => t.name) : [],
    note: notes ? notePlain(b) : null,
  });
}
// Penulis bab dianggap "penulis tamu" (antologi) bila tidak termasuk penulis buku.
const normName = (x) => String(x || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function chapterHasGuestAuthor(b, c) {
  if (!c.author || !c.author.trim()) return false;
  const bookAuthors = String(b.author || '').split(/;|\s+(?:dan|and|&)\s+/i).map(normName).filter(Boolean);
  return !String(c.author).split(/;|\s+(?:dan|and|&)\s+/i).map(normName).filter(Boolean).every((a) => bookAuthors.includes(a));
}
function risForChapter(b, c, { notes, keywords }) {
  const m = b.meta || {};
  const own = Boolean(c.author && c.author.trim());
  const guest = chapterHasGuestAuthor(b, c);
  const id = String(m.identifier || '').trim();
  return risRecord({
    type: 'CHAP', author: own ? c.author : b.author, title: c.title, container: b.title,
    // Untuk antologi: penulis buku dianggap editor bila kolom Editor kosong.
    editor: m.editor || (guest ? b.author : ''), translator: m.translator,
    year: b.year, publisher: m.publisher, place: m.place, edition: m.edition, volume: m.volume, pages: c.pages,
    identifier: /^10\.\d{4,9}\//.test(id) || /doi\.org/i.test(id) ? '' : id, language: m.language, url: m.url,
    keywords: keywords ? (b.theme_ids || []).map(theme).filter(Boolean).map((t) => t.name) : [],
    note: notes ? CH_NOTE_FIELDS.filter(([k]) => c[k] && String(c[k]).trim()).map(([k, l]) => `${l}: ${String(c[k]).trim()}`).join(' | ') : null,
  });
}
function risModal({ bookIds = null } = {}) {
  const picker = bookPicker(bookIds || S.books.map((b) => b.id), { height: '220px' });
  const chMode = selectEl({ authored: 'Hanya bab yang punya penulis sendiri (antologi/kumpulan artikel)', all: 'Semua bab', none: 'Tidak, hanya bukunya' }, 'authored', { disabled: !hasSchema('chapters') });
  const withKw = h('input', { type: 'checkbox', checked: true });
  const withNotes = h('input', { type: 'checkbox' });
  openModal('Ekspor referensi (RIS)', h('div', { class: 'stack' },
    h('p', { class: 'small muted', style: { margin: 0 } }, 'File .ris bisa diimpor ke Zotero (File → Import…), Mendeley (File → Import → RIS), atau EndNote. Kelengkapan hasilnya bergantung pada identitas yang Anda isi (penerbit, kota, ISBN/DOI, dll.).'),
    h('div', { class: 'field' }, h('span', null, 'Judul yang diekspor'), picker.el),
    field('Sertakan bab sebagai entri "Book Section"', chMode, 'Untuk antologi, isi kolom Editor pada identitas buku agar editor tercatat tepat. Bila kolom Editor kosong dan penulis bab bukan salah satu penulis buku, penulis buku dicatat sebagai editor bab itu.'),
    h('label', { class: 'row small' }, withKw, 'Sertakan nama isu sebagai kata kunci (tag)'),
    h('label', { class: 'row small' }, withNotes, 'Sertakan catatan bacaan sebagai "Notes" (bisa panjang)')), [
    { label: 'Batal' },
    {
      label: 'Unduh .ris', kind: 'primary', onClick: () => {
        const ids = new Set(picker.get());
        const list = S.books.filter((b) => ids.has(b.id)).sort((a, b) => a.title.localeCompare(b.title, 'id'));
        if (!list.length) { toast('Centang minimal satu judul.', 'bad'); return true; }
        const o = { notes: withNotes.checked, keywords: withKw.checked };
        const recs = [];
        let nCh = 0;
        for (const b of list) {
          recs.push(risForBook(b, o));
          if (chMode.value !== 'none' && hasSchema('chapters') && isBook(b)) {
            for (const c of chaptersOf(b.id)) {
              if (chMode.value === 'authored' && !(c.author && c.author.trim())) continue;
              recs.push(risForChapter(b, c, o)); nCh += 1;
            }
          }
        }
        const name = list.length === 1 ? fileTitle(list[0].title) : `Referensi DEVAULT - ${todayKey()}`;
        downloadBlob(new Blob([`${recs.join('\r\n')}\r\n`], { type: 'application/x-research-info-systems' }), `${name}.ris`);
        toast(`${list.length} bacaan${nCh ? ` + ${nCh} bab` : ''} diekspor ke RIS.`, 'ok');
        return false;
      },
    },
  ], { noFocus: true });
}

// ---------------------------------------------------------------------
//  PENGATURAN
// ---------------------------------------------------------------------
async function exportData() {
  const out = { exported_at: new Date().toISOString(), app: 'ruang-belajar', version: 1 };
  for (const [key, table] of Object.entries({ ...TABLES, messages: 'messages', ...(hasSchema('study') ? { study_prefs: 'study_prefs' } : {}) })) {
    if (key === 'chapters' && !hasSchema('chapters')) continue;
    if (key.startsWith('study_') && !hasSchema('study')) continue;
    if (['quotes', 'vocab', 'book_links'].includes(key) && !hasSchema('research')) continue;
    const { data, error } = await sb.from(table).select('*');
    if (error) throw error;
    out[key] = data;
  }
  const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `ruang-belajar-cadangan-${todayKey()}.json` });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

function viewPengaturan() {
  return [
    h('div', { class: 'page-head' }, h('h1', null, 'Pengaturan')),
    h('div', { class: 'grid two' },
      h('div', { class: 'card stack' },
        h('h3', null, 'Akun'),
        h('p', null, 'Masuk sebagai ', h('strong', null, S.user?.email || '')),
        h('div', null, h('button', { class: 'btn', onclick: () => run(() => sb.auth.signOut()) }, 'Keluar'))),
      installCard(),
      h('div', { class: 'card stack' },
        h('h3', null, 'Sampul otomatis'),
        h('p', { class: 'small muted', style: { margin: 0 } }, 'Buat sampul dari halaman pertama untuk semua PDF tersimpan yang belum punya sampul (mis. artikel jurnal yang diunggah sebelumnya).'),
        h('div', null, h('button', { class: 'btn', onclick: () => run(backfillCovers) }, 'Buat sampul yang kosong'))),
      h('div', { class: 'card stack' },
        h('h3', null, 'Tampilan'),
        h('p', { class: 'small muted', style: { margin: 0 } }, 'Geser untuk mengatur kecerahan: 0% terang penuh, 100% gelap penuh. Di bawah 50% memakai mode terang yang makin redup; mulai 50% memakai mode gelap yang makin pekat. Berlaku di semua halaman dan diingat di perangkat ini.'),
        toneControl('wide'),
        bookShadowToggle()),
      h('div', { class: 'card stack' },
        h('h3', null, 'Ekspor catatan bacaan'),
        h('p', { class: 'small muted' }, 'Unduh catatan bacaan (argumen, temuan, kritik, kutipan, dan catatan per bab) sebagai Markdown, dokumen Word, atau cetak/simpan PDF — bisa dipilih per judul, satu file per judul.'),
        h('div', null, h('button', { class: 'btn primary', onclick: () => exportModal({}) }, 'Ekspor catatan…'))),
      h('div', { class: 'card stack' },
        h('h3', null, 'Ekspor referensi (RIS)'),
        h('p', { class: 'small muted' }, 'Identitas bacaan (penulis, judul, tahun, penerbit, ISBN/DOI, dll.) dalam format .ris untuk diimpor ke Zotero, Mendeley, atau EndNote.'),
        h('div', null, h('button', { class: 'btn primary', onclick: () => risModal({}) }, 'Ekspor RIS…'))),
      h('div', { class: 'card stack' },
        h('h3', null, 'Cadangan data'),
        h('p', { class: 'small muted' }, 'Unduh semua catatan, bab, isu, jadwal, tugas, target, kerangka (termasuk peta pikiran), dan diskusi sebagai file JSON. File PDF/e-book tidak ikut (tersimpan di Supabase Storage). Disarankan rutin, mis. sebulan sekali.'),
        h('div', null, h('button', { class: 'btn primary', onclick: () => run(exportData, 'Cadangan diunduh.') }, 'Unduh cadangan (JSON)'))),
      AI() ? h('div', { class: 'card stack' },
        h('h3', null, 'Diskusi dengan Claude'),
        h('p', { class: 'small' }, 'Model diskusi: ', h('code', null, CFG.model || '-'), h('span', { class: 'badge ok', style: { marginLeft: '.4rem' } }, 'aktif')),
        h('p', { class: 'small muted' }, 'Model bisa diganti lewat Environment Variable CLAUDE_MODEL di Vercel. Pantau pemakaian dan batas biaya di Claude Console. Untuk mematikan fitur ini, hapus ANTHROPIC_API_KEY di Vercel lalu Redeploy.'))
        : h('div', { class: 'card stack' },
          h('h3', null, 'Diskusi dengan Claude'),
          h('p', null, h('span', { class: 'badge' }, 'nonaktif')),
          h('p', { class: 'small muted' }, 'Fitur ini disembunyikan. Jika suatu saat ingin dipakai, isi ANTHROPIC_API_KEY di Vercel lalu Redeploy (lihat PANDUAN, bagian "Menyalakan fitur Diskusi"). Tidak perlu mengubah kode.')),
      h('div', { class: 'card stack' },
        h('h3', null, 'Hal yang perlu diingat'),
        h('ul', { class: 'small muted', style: { margin: 0, paddingLeft: '1.2em' } },
          h('li', null, 'Proyek Supabase gratis akan di-pause bila tidak dipakai sekitar seminggu. Data tidak hilang; buka dashboard Supabase lalu klik "Resume project".'),
          h('li', null, 'Penyimpanan file gratis Supabase: 1 GB total; database: 500 MB. Bacaan yang filenya "tidak disimpan" tidak memakai kuota file, tetapi teksnya tetap disimpan di database agar bisa dicari (kira-kira seukuran teks bukunya, mis. 0,5–2 MB per buku).'),
          h('li', null, 'Nomor halaman yang dirujuk Claude = urutan halaman file PDF, bukan selalu halaman cetak.')))),
  ];
}

// ---------------------------------------------------------------------
//  LOGIN & MULAI
// ---------------------------------------------------------------------
function renderSetupError(cfg, extra) {
  $('#app').replaceChildren(h('div', { class: 'login' }, h('div', { class: 'card stack' },
    h('h2', null, 'DÉ(V)AULT'),
    h('div', { class: 'notice bad' }, extra || (cfg ? 'Server belum diatur: SUPABASE_URL dan SUPABASE_ANON_KEY belum diisi di Environment Variables Vercel. Setelah mengisi, lakukan Redeploy.' : 'Tidak bisa memuat pengaturan dari /api/config. Pastikan folder "api" ikut ter-upload dan situs dibuka dari alamat Vercel (bukan dibuka langsung sebagai file).')),
    h('p', { class: 'small muted' }, 'Lihat PANDUAN.md bagian "Jika ada masalah".'))));
}
function loginCard() {
  const email = h('input', { type: 'email', autocomplete: 'username', placeholder: 'email@contoh.com' });
  const pass = h('input', { type: 'password', autocomplete: 'current-password' });
  const note = h('div', { class: 'hidden' });
  const btn = h('button', { class: 'btn primary', type: 'submit', style: { justifyContent: 'center', padding: '.65rem' } }, 'Masuk');
  const form = h('form', {
    class: 'stack', onsubmit: async (e) => {
      e.preventDefault();
      btn.disabled = true;
      note.className = 'hidden';
      const { data, error } = await sb.auth.signInWithPassword({ email: email.value.trim(), password: pass.value });
      btn.disabled = false;
      if (error) {
        note.textContent = /invalid/i.test(error.message) ? 'Email atau kata sandi salah.' : errMsg(error);
        note.className = 'notice bad';
        return;
      }
      enter(data.session);
    },
  }, field('Email', email), field('Kata sandi', pass), note, btn);
  return h('div', { class: 'card stack' },
    h('h2', { style: { margin: 0 } }, 'Masuk'),
    h('p', { class: 'small muted', style: { margin: 0 } }, 'Cukup sekali di perangkat ini; berikutnya Anda langsung masuk.'),
    form);
}
// Tampilan depan: selalu muncul pertama kali situs dibuka.
function renderLanding(session) {
  document.querySelector('.mini-timer')?.remove();
  const loginWrap = h('div', { class: 'landing-login hidden' });
  const enterBtn = h('button', {
    class: 'btn landing-btn', onclick: async () => {
      const { data } = await sb.auth.getSession();
      if (data.session) { enter(data.session); return; }
      if (loginWrap.classList.contains('hidden')) {
        loginWrap.classList.remove('hidden');
        setKids(loginWrap, loginCard());
        loginWrap.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => loginWrap.querySelector('input')?.focus(), 250);
      }
    },
  }, session ? 'Masuk ke vault →' : 'Buka vault →');
  $('#app').replaceChildren(h('div', { class: 'landing' },
    toneControl('floating'),
    // Ilustrasi (tampil di layar tegak/HP): jendela langit berbintang + kucing, dan pohon cemara
    h('div', { class: 'landing-stage' },
    h('div', { class: 'landing-art-top', 'aria-hidden': 'true' },
      h('div', { class: 'la-arch' }, h('span', { class: 'la-star s1' }, '✦'), h('span', { class: 'la-star s2' }, '✧'), h('span', { class: 'la-star s3' }, '✦')),
      h('div', { class: 'la-cat' })),
    h('div', { class: 'frame-box' },
      h('h1', { class: 'vault-word' }, 'DÉ(V)AULT'),
      h('p', { class: 'vault-welcome', style: { maxWidth: 'none' } },
        h('span', { style: { display: 'block' } }, 'Welcome here! Devi Aulia Utami’s quiet vault of words neatly laid,'), ' ',
        h('span', { style: { display: 'block' } }, 'thoughts gently made, and reflections kept from fade.')),
      enterBtn)),
    h('div', { class: 'landing-art-bottom', 'aria-hidden': 'true' },
      h('span', { class: 'lb-line' }), h('span', { class: 'lb-text' }, 'neatly laid · gently made'), h('span', { class: 'lb-line' })),
    loginWrap));
}
async function showLanding() {
  await flushSave();
  const { data } = await sb.auth.getSession();
  renderLanding(data.session);
  window.scrollTo(0, 0);
}
async function enter(session) {
  S.user = session.user;
  $('#app').replaceChildren(h('div', { class: 'boot' }, 'Memuat data…'));
  try {
    await loadAll();
    await ensureStudyDefaults();
    await loadStudyPrefs();
  } catch (e) {
    console.error(e);
    renderSetupError({}, `Gagal memuat data: ${errMsg(e)}`);
    return;
  }
  applyHash();
  renderShell();
  startStudyTicker();
}

// ---------------------------------------------------------------------
//  PASANG DI HP (aplikasi web / PWA)
// ---------------------------------------------------------------------
let installPrompt = null;
const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; document.querySelectorAll('.install-btn').forEach((b) => b.classList.remove('hidden')); });
window.addEventListener('appinstalled', () => { installPrompt = null; toast('DÉ(V)AULT terpasang. Buka dari ikon di layar utama.', 'ok'); renderMain(); });
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('Service worker gagal', e)); });
}
async function doInstall() {
  if (!installPrompt) { installHelpModal(); return; }
  installPrompt.prompt();
  const { outcome } = await installPrompt.userChoice;
  installPrompt = null;
  if (outcome !== 'accepted') toast('Pemasangan dibatalkan.', 'bad');
}
function installHelpModal() {
  openModal('Pasang DÉ(V)AULT di HP', h('div', { class: 'stack' },
    h('p', { style: { margin: 0 } }, 'Website ini bisa dipasang seperti aplikasi: punya ikon di layar utama dan terbuka tanpa bilah browser.'),
    h('div', { class: 'install-steps' },
      h('div', null, h('strong', null, 'Android (Chrome)'), h('ol', null, h('li', null, 'Buka website ini di Chrome.'), h('li', null, 'Ketuk menu ⋮ di kanan atas.'), h('li', null, 'Pilih "Instal aplikasi" atau "Tambahkan ke layar utama".'))),
      h('div', null, h('strong', null, 'iPhone / iPad (Safari)'), h('ol', null, h('li', null, 'Buka website ini di Safari (bukan Chrome).'), h('li', null, 'Ketuk tombol Bagikan (kotak dengan panah ke atas).'), h('li', null, 'Pilih "Tambahkan ke Layar Utama", lalu "Tambah".'))),
      h('div', null, h('strong', null, 'Laptop (Chrome/Edge)'), h('ol', null, h('li', null, 'Klik ikon pasang (⊕ / layar dengan panah) di ujung kanan kolom alamat.'), h('li', null, 'Pilih "Instal".')))),
    h('p', { class: 'small muted', style: { margin: 0 } }, 'Data tetap tersimpan di Supabase seperti biasa, jadi tetap butuh internet. Login cukup sekali di aplikasi yang terpasang.')),
  [{ label: 'Tutup', kind: 'primary' }], { noFocus: true });
}
function installCard() {
  if (isStandalone()) return h('div', { class: 'card stack' }, h('h3', null, 'Aplikasi di HP'), h('p', { class: 'small muted', style: { margin: 0 } }, 'Anda sedang membuka DÉ(V)AULT sebagai aplikasi terpasang.'));
  return h('div', { class: 'card stack' },
    h('h3', null, 'Pasang di HP seperti aplikasi'),
    h('p', { class: 'small muted', style: { margin: 0 } }, 'Tambahkan ikon DÉ(V)AULT ke layar utama HP atau laptop, lalu buka tanpa bilah browser.'),
    h('div', { class: 'row' },
      h('button', { class: `btn primary install-btn ${installPrompt || isIOS() ? '' : 'hidden'}`, onclick: () => run(doInstall) }, isIOS() ? 'Cara memasang di iPhone' : 'Pasang sekarang'),
      h('button', { class: 'btn', onclick: installHelpModal }, 'Lihat caranya')));
}
function installBanner() {
  let hidden = false;
  try { hidden = localStorage.getItem('devault-install-hide') === '1'; } catch { /* abaikan */ }
  if (hidden || isStandalone() || window.innerWidth > 860) return null;
  const el = h('div', { class: 'install-banner' },
    h('img', { src: '/icons/icon-192.png', alt: '' }),
    h('div', { class: 'grow' }, h('strong', null, 'Pasang di HP'), h('div', { class: 'small muted' }, 'Buka DÉ(V)AULT dari ikon di layar utama.')),
    h('button', { class: 'btn small primary', onclick: () => run(doInstall) }, 'Pasang'),
    h('button', { class: 'btn small ghost', title: 'Sembunyikan', onclick: () => { try { localStorage.setItem('devault-install-hide', '1'); } catch { /* abaikan */ } el.remove(); } }, '✕'));
  return el;
}

async function init() {
  try {
    const r = await fetch('/api/config', { cache: 'no-store' });
    CFG = await r.json();
  } catch {
    renderSetupError(null);
    return;
  }
  if (!CFG.configured) { renderSetupError(CFG); return; }
  let createClient;
  try {
    ({ createClient } = await import(SUPABASE_CDN));
  } catch {
    renderSetupError(CFG, 'Gagal memuat pustaka Supabase dari internet. Periksa koneksi lalu muat ulang.');
    return;
  }
  sb = createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
  sb.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') { S.user = null; renderLanding(null); }
  });
  const { data } = await sb.auth.getSession();
  renderLanding(data.session);
}

init();
