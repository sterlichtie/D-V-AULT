// =====================================================================
//  DÉ(V)AULT — aplikasi utama (berjalan di browser)
//  Anda tidak perlu mengubah file ini untuk pemasangan biasa.
// =====================================================================

const SUPABASE_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
const PDFJS_CDN = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';
const PDFJS_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
const BUCKET = 'books';

const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const THEME_COLORS = ['#1b2b4b', '#5b7fb3', '#2f5d7c', '#7a9cc6', '#3b4f8a', '#4f86a8', '#26466e', '#8aa7cf'];
const KINDS = ['buku', 'artikel', 'bab buku', 'tesis/disertasi', 'sumber primer', 'lainnya'];
const READING = { belum: 'Belum dibaca', sedang: 'Sedang dibaca', selesai: 'Selesai' };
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
  ['perpustakaan', 'Perpustakaan', '❏'],
  ['cari', 'Cari Isi', '⌕'],
  ['kerangka', 'Kerangka Berpikir', '✎'],
  ['diskusi', 'Diskusi', '❝'],
  ['pengaturan', 'Pengaturan', '⚙'],
];

const TABLES = {
  themes: 'themes', books: 'books', tasks: 'tasks', slots: 'schedule_slots',
  sessions: 'study_sessions', targets: 'targets', frameworks: 'frameworks', conversations: 'conversations',
};

let sb = null;
let CFG = {};
// Fitur diskusi hanya muncul bila ANTHROPIC_API_KEY diisi di Vercel.
const AI = () => Boolean(CFG.aiConfigured);
const S = {
  user: null,
  themes: [], books: [], tasks: [], slots: [], sessions: [], targets: [], frameworks: [], conversations: [],
  msgs: {},
  view: 'beranda', bookId: null, frameworkId: null, convId: null,
  libTheme: 'all', libSearch: '', libStatus: 'all',
  taskFilter: 'aktif', searchQuery: '', searchScope: 'all', jadwalTab: 'mingguan', calMonth: firstOfMonth(new Date()),
  sending: false,
};

// ---------------------------------------------------------------------
//  Utilitas tampilan
// ---------------------------------------------------------------------
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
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
    const m = openModal('Konfirmasi', h('p', null, message), [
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
// ---------- Mode terang / gelap ----------
function currentTheme() { return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'; }
function updateToggle(b) {
  const dark = currentTheme() === 'dark';
  b.title = dark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap';
  setKids(b, art(iconSvg(dark ? 'sun' : 'moon'), null, 'span'), h('span', { class: 'tt-label' }, dark ? 'Mode terang' : 'Mode gelap'));
}
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('devault-theme', t); } catch { /* abaikan */ }
  document.querySelectorAll('.theme-toggle').forEach(updateToggle);
}
function themeToggle(cls = '') {
  const b = h('button', { class: `theme-toggle ${cls}`, type: 'button', onclick: () => setTheme(currentTheme() === 'dark' ? 'light' : 'dark') });
  updateToggle(b);
  return b;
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
    h('div', null, h('div', { class: 'orn' }), h('div', { class: 'ca' }, b.author || b.kind || '')));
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
async function loadAll() {
  await Promise.all(Object.entries(TABLES).map(async ([key, table]) => {
    const { data, error } = await sb.from(table).select('*').order('created_at', { ascending: true });
    if (error) throw error;
    S[key] = data || [];
  }));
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

// Simpan otomatis: satu penyimpanan tertunda pada satu waktu, dipaksa selesai saat pindah halaman.
let pending = null;
function scheduleSave(fn, indicator) {
  if (indicator) indicator.textContent = 'Belum tersimpan…';
  if (pending) pending.timer && clearTimeout(pending.timer);
  const job = {
    fn, indicator,
    run: async () => {
      if (pending === job) pending = null;
      if (indicator) indicator.textContent = 'Menyimpan…';
      try { await fn(); if (indicator) indicator.textContent = `Tersimpan ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`; } catch (e) { if (indicator) indicator.textContent = 'Gagal menyimpan!'; toast(errMsg(e), 'bad'); }
    },
  };
  job.timer = setTimeout(job.run, 1200);
  pending = job;
}
async function flushSave() {
  if (!pending) return;
  const job = pending;
  clearTimeout(job.timer);
  await job.run();
}
window.addEventListener('beforeunload', (e) => { if (pending) { pending.run(); e.preventDefault(); e.returnValue = ''; } });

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

function renderShell() {
  const app = $('#app');
  app.replaceChildren(
    h('div', { class: 'shell' },
      h('nav', { class: 'nav', id: 'nav' }),
      h('main', { class: 'main', id: 'main' })),
  );
  renderNav();
  renderMain();
}
function renderNav() {
  const nav = $('#nav');
  if (!nav) return;
  setKids(nav,
    h('button', { class: 'brand', title: 'Kembali ke tampilan depan', onclick: showLanding }, 'DÉ(V)AULT', h('small', null, 'a quiet vault of words')),
    h('div', { class: 'brand-rule' }),
    NAV.filter(([id]) => id !== 'diskusi' || AI()).map(([id, label]) => h('button', {
      class: `nav-item ${S.view === id ? 'active' : ''}`,
      onclick: () => go(id, id === 'perpustakaan' ? { bookId: null } : {}),
    }, art(iconSvg(id), 'ico', 'span'), label)),
    h('div', { class: 'spacer' }),
    themeToggle('mobile-toggle'),
    h('div', { class: 'vault-card' },
      art(ART.stack, 'vc-art'),
      h('div', { class: 'vc-cap' }, 'neatly laid · gently made'),
      themeToggle(),
      h('button', { class: 'vc-link', onclick: showLanding }, 'Tampilan depan')),
    h('div', { class: 'who' }, S.user?.email || ''),
  );
}
function renderMain() {
  renderNav();
  const main = $('#main');
  if (!main) return;
  const views = {
    beranda: viewBeranda, jadwal: viewJadwal, tugas: viewTugas, perpustakaan: viewPerpustakaan,
    cari: viewCari, kerangka: viewKerangka, diskusi: AI() ? viewDiskusi : viewBeranda, pengaturan: viewPengaturan,
  };
  let content;
  try { content = (views[S.view] || viewBeranda)(); } catch (e) { console.error(e); content = h('div', { class: 'notice bad' }, `Terjadi kesalahan tampilan: ${e.message}`); }
  setKids(main, content);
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
      h('div', { class: 'ba' }, [b.author, b.year].filter(Boolean).join(' · ') || b.kind)));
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
            th ? themeChip(th) : null)),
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
  if (!b.file_path) return h('span', { class: 'badge' }, 'tanpa file');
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
  const active = S.libTheme;
  const activeTheme = theme(active);

  const grid = h('div', { class: 'books' });
  const fillGrid = () => {
    const q = S.libSearch.trim().toLowerCase();
    let list = S.books;
    if (active === 'none') list = list.filter((b) => !(b.theme_ids || []).some((id) => theme(id)));
    else if (active !== 'all') list = list.filter((b) => (b.theme_ids || []).includes(active));
    if (S.libStatus !== 'all') list = list.filter((b) => b.reading_status === S.libStatus);
    if (q) list = list.filter((b) => `${b.title} ${b.author} ${b.year}`.toLowerCase().includes(q));
    list = [...list].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
    setKids(grid, list.length ? list.map((b) => {
      const tile = bookTile(b);
      const extra = [
        b.file_path && b.text_status !== 'ok' ? textBadge(b) : null,
        !b.file_path ? h('span', { class: 'badge' }, 'tanpa file') : null,
        hasNotes(b) ? h('span', { class: 'badge ok' }, 'ada catatan') : null,
      ].filter(Boolean);
      if (extra.length) tile.querySelector('.book-meta').append(h('div', { class: 'row' }, extra));
      return tile;
    }) : h('div', { class: 'empty', style: { gridColumn: '1 / -1' } }, S.books.length ? 'Tidak ada bacaan yang cocok.' : 'Perpustakaan masih kosong. Klik "+ Tambah bacaan".'));
  };
  fillGrid();

  return [
    h('div', { class: 'page-head' },
      h('div', null, h('div', { class: 'eyebrow' }, 'Koleksi'), h('h1', null, 'Perpustakaan'),
        h('p', { class: 'muted' }, `${S.books.length} bacaan · ${S.books.filter((x) => x.reading_status === 'selesai').length} sudah dibaca · ${S.books.filter((x) => x.reading_status === 'sedang').length} sedang dibaca`)),
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: () => exportModal({ themeId: theme(S.libTheme) ? S.libTheme : null }) }, 'Ekspor catatan'),
        h('button', { class: 'btn primary', onclick: () => bookModal(null) }, '+ Tambah bacaan'))),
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
      h('input', { type: 'search', placeholder: 'Cari judul atau penulis…', value: S.libSearch, oninput: (e) => { S.libSearch = e.target.value; fillGrid(); } }),
      selectEl({ all: 'Semua status', ...READING }, S.libStatus, { onchange: (e) => { S.libStatus = e.target.value; fillGrid(); } }),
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

function bookModal(b) {
  const isNew = !b;
  const file = h('input', { type: 'file', accept: '.pdf,.txt,.md,application/pdf,text/plain' });
  const cover = h('input', { type: 'file', accept: 'image/*' });
  const title = h('input', { type: 'text', value: b?.title || '' });
  const author = h('input', { type: 'text', value: b?.author || '' });
  const year = h('input', { type: 'text', value: b?.year || '', placeholder: 'mis. 2010' });
  const kind = selectEl(Object.fromEntries(KINDS.map((k) => [k, k])), b?.kind || 'buku');
  const status = selectEl(READING, b?.reading_status || 'belum');
  const themes = themeCheckboxes(b?.theme_ids || (S.libTheme !== 'all' && S.libTheme !== 'none' ? [S.libTheme] : []));
  const meta = b?.meta || {};
  const metaInputs = {};
  const metaBox = h('details', { class: 'meta-box', open: Object.values(meta).some((v) => v && String(v).trim()) },
    h('summary', null, 'Identitas lengkap (penerbit, edisi, ISBN/DOI, jurnal, dll.)'),
    h('div', { class: 'meta-grid' }, META_FIELDS.map(([k, l]) => {
      const inp = h('input', { type: 'text', value: meta[k] || '', placeholder: k === 'url' ? 'https://…' : '' });
      metaInputs[k] = inp;
      return field(l, inp);
    })));
  file.addEventListener('change', () => {
    const f = file.files[0];
    if (f && !title.value.trim()) title.value = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
  });
  openModal(isNew ? 'Tambah bacaan' : 'Ubah identitas bacaan', h('div', { class: 'stack' },
    field(isNew ? 'File (PDF, TXT, atau MD) — opsional' : 'Ganti file (opsional)', file,
      'Maks. 50 MB. Halaman pertama PDF otomatis dijadikan sampul. PDF hasil scan tidak bisa dicari isinya kecuali sudah di-OCR.'),
    field('Gambar sampul sendiri (opsional)', cover, 'Isi bila halaman pertama PDF bukan sampul, mis. untuk artikel. JPG/PNG.'),
    field('Judul', title), field('Penulis', author),
    h('div', { class: 'row' }, field('Tahun', year), field('Jenis', kind), field('Status baca', status)),
    metaBox,
    h('div', { class: 'field' }, h('span', null, 'Isu'), themes.el)), [
    { label: 'Batal' },
    {
      label: 'Simpan', kind: 'primary', onClick: async () => {
        if (!title.value.trim()) { toast('Isi judul bacaan.', 'bad'); return true; }
        const f = file.files[0];
        const cf = cover.files[0];
        if (f && f.size > 50 * 1024 * 1024) { toast('File lebih dari 50 MB. Kompres dulu atau pecah per bab.', 'bad'); return true; }
        const saved = await upsert('books', {
          id: b?.id, title: title.value.trim(), author: author.value.trim(), year: year.value.trim(),
          kind: kind.value, ...readingFields(b, status.value), theme_ids: themes.get(), updated_at: new Date().toISOString(),
          meta: Object.fromEntries(Object.entries(metaInputs).map(([k, el]) => [k, el.value.trim()]).filter(([, v]) => v)),
        });
        if (cf) await run(async () => saveCover(saved, await downscaleImage(cf)));
        if (f) setTimeout(() => run(() => attachFile(book(saved.id), f, { makeCover: !cf })), 0);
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
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  page.cleanup();
  return new Promise((res, rej) => canvas.toBlob((bl) => (bl ? res(bl) : rej(new Error('Gagal membuat gambar sampul.'))), 'image/jpeg', 0.85));
}
async function coverFromPdf(b, n) {
  const prog = progressModal('Membuat sampul dari PDF');
  try {
    prog.set('Mengambil file…', 0.2);
    const { data, error } = await sb.storage.from(BUCKET).download(b.file_path);
    if (error) throw error;
    prog.set(`Menggambar halaman ${n}…`, 0.6);
    const doc = await openPdf(data);
    try { await saveCover(b, await renderPdfPage(doc, n)); } finally { await doc.destroy(); }
    prog.close();
    toast('Sampul diperbarui.', 'ok');
  } catch (e) { prog.close(); throw e; }
}

function safeName(n) { return n.normalize('NFKD').replace(/[^\w.-]+/g, '_').replace(/_+/g, '_').slice(-120); }

async function attachFile(b, f, { makeCover = true } = {}) {
  const prog = progressModal('Mengunggah & membaca file');
  try {
    prog.set('Mengunggah file…', 0.05);
    const path = `${S.user.id}/${b.id}/${Date.now()}_${safeName(f.name)}`;
    const { error } = await sb.storage.from(BUCKET).upload(path, f, { upsert: true, contentType: f.type || undefined });
    if (error) throw error;
    if (b.file_path && b.file_path !== path) await sb.storage.from(BUCKET).remove([b.file_path]);
    const updated = await patch('books', b.id, { file_path: path, file_name: f.name, file_size: f.size, text_status: 'none' });
    const result = await indexBook(updated, f, prog, { makeCover });
    prog.close();
    if (result === 'no_text') toast('File tersimpan, tetapi teksnya tidak terbaca (kemungkinan hasil scan).', 'bad');
    else toast('File tersimpan; isinya kini bisa dicari di menu Cari Isi.', 'ok');
  } catch (e) {
    prog.close();
    await sb.from('books').update({ text_status: 'error' }).eq('id', b.id);
    const x = book(b.id); if (x) x.text_status = 'error';
    throw e;
  } finally {
    renderMain();
  }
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
async function indexBook(b, f, prog, { makeCover = false } = {}) {
  await patch('books', b.id, { text_status: 'processing' });
  const isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name || b.file_name || '');
  let pages;
  if (isPdf) {
    prog?.set('Menyiapkan pembaca PDF…', 0.1);
    const doc = await openPdf(f);
    try {
      if (makeCover) {
        prog?.set('Membuat gambar sampul dari halaman 1…', 0.12);
        try { await saveCover(b, await renderPdfPage(doc, 1)); } catch (e) { console.warn('Sampul gagal dibuat', e); }
      }
      pages = await pdfPages(doc, prog);
    } finally { await doc.destroy(); }
  } else {
    const text = await f.text();
    pages = [];
    for (let i = 0; i < text.length; i += 3000) pages.push({ page: null, text: text.slice(i, i + 3000) });
  }
  const totalChars = pages.reduce((n, p) => n + p.text.length, 0);
  const { error: delErr } = await sb.from('book_chunks').delete().eq('book_id', b.id);
  if (delErr) throw delErr;
  if (totalChars < Math.max(300, pages.length * 80)) {
    await patch('books', b.id, { text_status: 'no_text', page_count: isPdf ? pages.length : null });
    return 'no_text';
  }
  const chunks = makeChunks(pages);
  const BATCH = 150;
  for (let i = 0; i < chunks.length; i += BATCH) {
    const rows = chunks.slice(i, i + BATCH).map((c, j) => ({ book_id: b.id, chunk_index: i + j, ...c }));
    const { error } = await sb.from('book_chunks').insert(rows);
    if (error) throw error;
    prog?.set(`Menyimpan potongan teks ${Math.min(i + BATCH, chunks.length)} dari ${chunks.length}…`, 0.7 + 0.3 * ((i + BATCH) / chunks.length));
  }
  await patch('books', b.id, { text_status: 'ok', page_count: isPdf ? pages.length : null });
  return 'ok';
}
async function reprocessBook(b) {
  const prog = progressModal('Memproses ulang teks');
  try {
    prog.set('Mengambil file…', 0.05);
    const { data, error } = await sb.storage.from(BUCKET).download(b.file_path);
    if (error) throw error;
    const f = new File([data], b.file_name || 'file', { type: data.type });
    const r = await indexBook(b, f, prog, { makeCover: !book(b.id)?.cover_path });
    prog.close();
    toast(r === 'no_text' ? 'Teks tetap tidak terbaca (kemungkinan hasil scan).' : 'Teks siap; isinya kini bisa dicari.', r === 'no_text' ? 'bad' : 'ok');
  } catch (e) {
    prog.close();
    await sb.from('books').update({ text_status: 'error' }).eq('id', b.id);
    const x = book(b.id); if (x) x.text_status = 'error';
    throw e;
  } finally { renderMain(); }
}

function textNotice(b) {
  if (!b.file_path) {
    return h('div', { class: 'notice' }, AI() ? 'Belum ada file. Anda tetap bisa menulis catatan; diskusi akan memakai catatan ini saja. ' : 'Belum ada file. Anda tetap bisa menulis catatan di bawah. ',
      h('button', { class: 'btn small', onclick: () => bookModal(b) }, 'Unggah file'));
  }
  const pagesNote = b.page_count ? ` (${b.page_count} halaman)` : '';
  switch (b.text_status) {
    case 'ok':
      return h('div', { class: 'notice ok' }, b.page_count
        ? `Teks terbaca${pagesNote}: isi bacaan ini bisa dicari lewat menu "Cari Isi". Nomor halaman hasil pencarian adalah urutan halaman file PDF, belum tentu sama dengan nomor halaman cetak.`
        : 'Teks terbaca: isi bacaan ini bisa dicari lewat menu "Cari Isi". File teks tidak punya nomor halaman, jadi hasilnya ditandai per "bagian".');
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
  const rows = [['Judul', b.title], ['Penulis', b.author], ['Tahun', b.year], ['Jenis', b.kind],
    ...META_FIELDS.map(([k, l]) => [l, meta[k], k])].filter(([, v]) => v && String(v).trim());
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
        h('button', { class: 'btn small', style: { justifyContent: 'center', marginTop: '.6rem' }, onclick: () => coverModal(b) }, 'Ganti sampul')),
      h('div', { class: 'stack', style: { gap: '.8rem' } },
        h('div', null,
          h('div', { class: 'eyebrow' }, b.kind || 'bacaan'),
          titleLine(b),
          h('p', { class: 'muted', style: { margin: 0 } }, [b.author, b.year].filter(Boolean).join(' · ') || '—'),
          h('div', { class: 'row', style: { gap: '.3rem', marginTop: '.5rem' } }, (b.theme_ids || []).map(theme).filter(Boolean).map(themeChip))),
        h('div', { class: 'row' },
          h('button', { class: 'btn', onclick: () => bookModal(b) }, 'Ubah identitas'),
          b.file_path ? h('button', { class: 'btn primary', onclick: () => run(() => openFileAtPage(b, null)) }, 'Buka file') : null,
          b.file_path ? h('button', { class: 'btn', onclick: () => run(() => reprocessBook(b)) }, 'Proses ulang teks') : null,
          h('button', { class: 'btn', onclick: () => exportModal({ bookId: b.id }) }, 'Ekspor catatan'),
          AI() ? h('button', { class: 'btn', onclick: () => newConversation({ book_ids: [b.id], title: `Diskusi: ${b.title}` }) }, 'Diskusikan') : null,
          h('button', {
            class: 'btn danger', onclick: () => run(async () => {
              if (!(await confirmDialog(`Hapus "${b.title}" beserta file, sampul, dan semua catatannya? Ini tidak bisa dibatalkan.`))) return;
              if (pending) { pending.timer && clearTimeout(pending.timer); pending = null; }
              const files = [b.file_path, b.cover_path].filter(Boolean);
              if (files.length) await sb.storage.from(BUCKET).remove(files);
              await removeRow('books', b.id);
              go('perpustakaan', { bookId: null });
            }, ''),
          }, 'Hapus')),
        h('div', { class: 'row' }, h('span', { class: 'small muted' }, 'Status baca:'), status,
          b.reading_status === 'selesai' ? [h('span', { class: 'small muted' }, 'selesai pada'),
            h('input', { type: 'date', value: b.finished_at || '', style: { maxWidth: '170px' }, title: 'Tanggal selesai dibaca (dipakai untuk hitungan per tahun/bulan)',
              onchange: (e) => run(async () => { await patch('books', b.id, { finished_at: emptyToNull(e.target.value) }); }, 'Tanggal disimpan') })] : null,
          b.file_name ? h('span', { class: 'small muted' }, `File: ${b.file_name}`) : null),
        textNotice(b))),
    identityCard(b),
    h('div', { class: 'card' },
      h('div', { class: 'row between', style: { marginBottom: '.8rem' } }, h('h2', { style: { margin: 0 } }, 'Catatan bacaan'), saveState),
      h('div', { class: 'notes-grid' }, fields.map(([key, label, ph, cls]) => {
        const ta = h('textarea', { placeholder: ph, oninput: onEdit });
        ta.value = b[key] || '';
        inputs[key] = ta;
        return h('label', { class: `field ${cls}` }, h('span', null, label), ta);
      })),
      h('p', { class: 'small muted', style: { marginTop: '.7rem', marginBottom: 0 } }, AI() ? 'Catatan tersimpan otomatis. Saat berdiskusi, Claude membaca catatan ini bersama potongan teks bukunya.' : 'Catatan tersimpan otomatis.')),
  ];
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
function viewCari() {
  const input = h('input', { type: 'search', value: S.searchQuery, placeholder: 'mis. delinking   atau   "late antiquity"   atau   gender -barat', style: { flex: '1', minWidth: '220px' } });
  const scope = h('select', { value: S.searchScope, style: { maxWidth: '240px' } },
    h('option', { value: 'all' }, 'Semua bacaan'),
    S.themes.map((t) => h('option', { value: t.id }, `Isu: ${t.name}`)));
  const results = h('div', { class: 'stack' });
  const btn = h('button', { class: 'btn primary', type: 'submit' }, 'Cari');
  const withText = S.books.filter((b) => b.text_status === 'ok');
  const withoutText = S.books.filter((b) => b.file_path && b.text_status !== 'ok');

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
              h('span', { class: 'badge', style: { minWidth: '62px', textAlign: 'center' } }, x.page_from == null ? `bag. ${x.chunk_index + 1}` : x.page_to && x.page_to !== x.page_from ? `hlm. ${x.page_from}–${x.page_to}` : `hlm. ${x.page_from}`),
              h('div', { class: 'grow small', style: { lineHeight: 1.6 } }, highlight(x.snippet)),
              x.page_from != null ? h('button', { class: 'btn small', title: 'Buka PDF di halaman ini', onclick: () => run(() => openFileAtPage(b, x.page_from)) }, 'Buka') : null))));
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
      h('p', { class: 'muted' }, `Mencari kata atau frasa di dalam teks ${withText.length} bacaan yang sudah terbaca.`))),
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
      h('p', { class: 'muted' }, 'Tulis posisi, pertanyaan, dan konsep kunci Anda; tautkan ke isu dan bacaan; lalu uji bersama Claude.'))),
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
    placeholder: 'Contoh struktur:\n\n1. Pertanyaan pokok\n2. Posisi/argumen sementara saya\n3. Konsep kunci & definisi kerja\n4. Dengan siapa saya berdialog (setuju/menolak) dan mengapa\n5. Asumsi yang perlu diuji\n6. Celah penelitian',
  });
  content.value = f.content || '';
  const themes = themeCheckboxes(f.theme_ids);
  const picker = bookPicker(f.book_ids, { height: '220px' });
  const collect = () => ({ title: title.value.trim() || 'Kerangka tanpa judul', content: content.value, theme_ids: themes.get(), book_ids: picker.get(), updated_at: new Date().toISOString() });
  const doSave = () => patch('frameworks', f.id, collect());
  const onEdit = () => scheduleSave(doSave, saveState);
  title.addEventListener('input', onEdit);
  content.addEventListener('input', onEdit);
  themes.el.addEventListener('change', onEdit);
  picker.el.addEventListener('change', onEdit);
  picker.el.addEventListener('click', (e) => { if (e.target.tagName === 'BUTTON') onEdit(); });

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
            if (pending) { clearTimeout(pending.timer); pending = null; }
            await removeRow('frameworks', f.id);
            S.frameworkId = null;
            renderMain();
          }),
        }, 'Hapus'))),
    title, content,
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
        h('span', { class: 'item-title', style: { fontSize: '.8rem' } }, `Selesai per bulan · ${st.year}`),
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
function exportModal({ bookId = null, themeId = null } = {}) {
  const scope = h('select', { value: bookId ? `book:${bookId}` : themeId ? `theme:${themeId}` : 'all' },
    bookId ? h('option', { value: `book:${bookId}` }, `Bacaan ini: ${book(bookId)?.title || ''}`) : null,
    h('option', { value: 'all' }, 'Semua bacaan'),
    S.themes.map((t) => h('option', { value: `theme:${t.id}` }, `Isu: ${t.name}`)),
    h('option', { value: 'status:selesai' }, 'Hanya yang sudah selesai dibaca'),
    h('option', { value: 'status:sedang' }, 'Hanya yang sedang dibaca'));
  const fmt = (v, label, hint, checked) => h('label', { class: 'opt' },
    h('input', { type: 'radio', name: 'exp-fmt', value: v, checked }), h('span', null, label, h('small', null, hint)));
  const formats = h('div', { class: 'export-opts' },
    fmt('md', 'Markdown (.md)', 'Teks rapi untuk Obsidian, Notion, Typora, atau dibuka di Word.', true),
    fmt('doc', 'Dokumen Word (.doc)', 'Langsung terbuka di Microsoft Word / Google Docs. Word mungkin bertanya soal format; pilih Ya.', false),
    fmt('print', 'Cetak / simpan PDF', 'Membuka halaman siap cetak; pilih "Save as PDF" di jendela cetak.', false));
  const skipEmpty = h('input', { type: 'checkbox', checked: !bookId });
  const withFw = h('input', { type: 'checkbox' });
  openModal('Ekspor catatan bacaan', h('div', { class: 'stack' },
    field('Bacaan yang diekspor', scope), h('div', { class: 'field' }, h('span', null, 'Format'), formats),
    h('label', { class: 'row small' }, skipEmpty, 'Lewati bacaan yang belum punya catatan'),
    h('label', { class: 'row small' }, withFw, 'Sertakan kerangka berpikir yang terkait')), [
    { label: 'Batal' },
    {
      label: 'Ekspor', kind: 'primary', onClick: () => {
        const [kind, val] = scope.value.split(':');
        let list = S.books;
        if (kind === 'book') list = list.filter((b) => b.id === val);
        if (kind === 'theme') list = list.filter((b) => (b.theme_ids || []).includes(val));
        if (kind === 'status') list = list.filter((b) => b.reading_status === val);
        if (skipEmpty.checked) list = list.filter(hasAnyNote);
        list = [...list].sort((a, b) => a.title.localeCompare(b.title, 'id'));
        const ids = new Set(list.map((b) => b.id));
        const fws = withFw.checked ? S.frameworks.filter((f) => kind === 'all'
          || (f.book_ids || []).some((id) => ids.has(id)) || (kind === 'theme' && (f.theme_ids || []).includes(val))) : [];
        if (!list.length && !fws.length) { toast('Tidak ada catatan untuk diekspor dengan pilihan ini.', 'bad'); return true; }
        const label = kind === 'book' ? (book(val)?.title || 'bacaan') : kind === 'theme' ? (theme(val)?.name || 'isu') : kind === 'status' ? READING[val] : 'semua';
        const format = formats.querySelector('input:checked').value;
        const base = `catatan-${safeName(label).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bacaan'}-${todayKey()}`;
        if (format === 'md') {
          downloadBlob(new Blob([notesMarkdown(list, fws, label)], { type: 'text/markdown;charset=utf-8' }), `${base}.md`);
        } else if (format === 'doc') {
          downloadBlob(new Blob(['﻿', notesHtml(list, fws, label, true)], { type: 'application/msword' }), `${base}.doc`);
        } else {
          const w = window.open('', '_blank');
          if (!w) { toast('Jendela cetak diblokir browser. Izinkan pop-up untuk situs ini.', 'bad'); return true; }
          w.document.open();
          w.document.write(notesHtml(list, fws, label, false));
          w.document.close();
          setTimeout(() => { try { w.focus(); w.print(); } catch { /* abaikan */ } }, 500);
        }
        toast(`${list.length} bacaan diekspor.`, 'ok');
        return false;
      },
    },
  ], { noFocus: true });
}
function bookStatusLine(b) {
  const th = (b.theme_ids || []).map(theme).filter(Boolean).map((t) => t.name).join(', ');
  return [READING[b.reading_status] + (b.reading_status === 'selesai' && b.finished_at ? ` (${fmtDate(b.finished_at)})` : ''), th ? `Isu: ${th}` : null].filter(Boolean).join(' · ');
}
function notesMarkdown(list, fws, label) {
  const out = [`# Catatan Bacaan — DÉ(V)AULT`, '', `_${label} · ${list.length} bacaan · diekspor ${fmtDate(todayKey())}_`, ''];
  for (const b of list) {
    out.push('---', '', `## ${b.title}`, '');
    const idl = identityLine(b);
    if (idl) out.push(`**Identitas:** ${idl}`, '');
    out.push(`*${bookStatusLine(b)}*`, '');
    for (const [k, l] of NOTE_FIELDS) {
      if (b[k] && String(b[k]).trim()) out.push(`### ${l}`, '', String(b[k]).trim(), '');
    }
    if (!hasAnyNote(b)) out.push('_(belum ada catatan)_', '');
  }
  if (fws.length) {
    out.push('---', '', '# Kerangka Berpikir', '');
    for (const f of fws) out.push(`## ${f.title}`, '', String(f.content || '').trim() || '_(kosong)_', '');
  }
  return out.join('\n');
}
function notesHtml(list, fws, label, forWord) {
  const para = (t) => escHtml(String(t).trim()).replace(/\n{2,}/g, '</p><p>').replace(/\n/g, '<br>');
  const body = list.map((b) => {
    const idl = identityLine(b);
    const notes = NOTE_FIELDS.filter(([k]) => b[k] && String(b[k]).trim()).map(([k, l]) => `<h3>${escHtml(l)}</h3><p>${para(b[k])}</p>`).join('');
    return `<section><h2>${escHtml(b.title)}</h2>${idl ? `<p class="id"><b>Identitas:</b> ${escHtml(idl)}</p>` : ''}<p class="st">${escHtml(bookStatusLine(b))}</p>${notes || '<p class="st">(belum ada catatan)</p>'}</section>`;
  }).join('');
  const fwHtml = fws.length ? `<section><h1>Kerangka Berpikir</h1>${fws.map((f) => `<h2>${escHtml(f.title)}</h2><p>${para(f.content || '(kosong)')}</p>`).join('')}</section>` : '';
  const css = `body{font-family:Georgia,'Times New Roman',serif;font-size:12pt;line-height:1.55;color:#1a2440;max-width:760px;margin:2rem auto;padding:0 1.2rem}
h1{font-size:20pt;color:#10234a;margin:0 0 .2em}h2{font-size:15pt;color:#10234a;margin:1.6em 0 .3em;border-bottom:1px solid #cddcef;padding-bottom:.2em}
h3{font-size:11pt;color:#3f68a6;text-transform:uppercase;letter-spacing:.06em;margin:1em 0 .2em;font-family:Arial,sans-serif}
p{margin:0 0 .6em}.id{font-size:10.5pt}.st{font-size:10pt;color:#5f6c87;font-style:italic}.meta{color:#5f6c87;font-style:italic;margin-bottom:1.5em}
section{page-break-inside:auto}@media print{body{margin:0}h2{page-break-after:avoid}h3{page-break-after:avoid}}`;
  const head = `<meta charset="utf-8"><title>Catatan Bacaan — ${escHtml(label)}</title><style>${css}</style>`;
  const content = `<h1>Catatan Bacaan — DÉ(V)AULT</h1><p class="meta">${escHtml(label)} · ${list.length} bacaan · diekspor ${escHtml(fmtDate(todayKey()))}</p>${body}${fwHtml}`;
  return forWord
    ? `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head>${head}</head><body>${content}</body></html>`
    : `<!DOCTYPE html><html lang="id"><head>${head}</head><body>${content}</body></html>`;
}

// ---------------------------------------------------------------------
//  PENGATURAN
// ---------------------------------------------------------------------
async function exportData() {
  const out = { exported_at: new Date().toISOString(), app: 'ruang-belajar', version: 1 };
  for (const [key, table] of Object.entries({ ...TABLES, messages: 'messages' })) {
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
      h('div', { class: 'card stack' },
        h('h3', null, 'Ekspor catatan bacaan'),
        h('p', { class: 'small muted' }, 'Unduh catatan bacaan (argumen, temuan, kritik, kutipan) sebagai Markdown, dokumen Word, atau cetak/simpan PDF.'),
        h('div', null, h('button', { class: 'btn primary', onclick: () => exportModal({}) }, 'Ekspor catatan…'))),
      h('div', { class: 'card stack' },
        h('h3', null, 'Cadangan data'),
        h('p', { class: 'small muted' }, 'Unduh semua catatan, isu, jadwal, tugas, target, kerangka, dan diskusi sebagai file JSON. File PDF tidak ikut (tersimpan di Supabase Storage). Disarankan rutin, mis. sebulan sekali.'),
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
          h('li', null, 'Penyimpanan file gratis Supabase: 1 GB total; database: 500 MB.'),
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
    themeToggle('floating'),
    h('div', { class: 'frame-box' },
      h('h1', { class: 'vault-word' }, 'DÉ(V)AULT'),
      h('p', { class: 'vault-welcome' }, 'Welcome here! Devi Aulia Utami’s quiet vault of words neatly laid, thoughts gently made, and reflections kept from fade.'),
      enterBtn),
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
  } catch (e) {
    console.error(e);
    renderSetupError({}, `Gagal memuat data: ${errMsg(e)}`);
    return;
  }
  applyHash();
  renderShell();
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
