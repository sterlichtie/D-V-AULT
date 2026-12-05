// =====================================================================
//  DÉ(V)AULT — pembaca format file (berjalan di browser, tanpa pustaka luar)
//  ZIP, EPUB, MOBI/AZW3, penulis ZIP, dan RIS (Zotero/Mendeley).
// =====================================================================

const utf8 = new TextDecoder('utf-8');

// ---------------------------------------------------------------------
//  ZIP (untuk EPUB)
// ---------------------------------------------------------------------
export async function inflateRaw(u8) {
  if (typeof DecompressionStream === 'undefined') throw new Error('Browser ini terlalu lama untuk membuka EPUB. Perbarui browser Anda.');
  const stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export function readZip(buf) {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('File ini bukan EPUB yang valid (struktur ZIP tidak ditemukan).');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const entries = new Map();
  const lower = new Map();
  for (let n = 0; n < count && p + 46 <= u8.length; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true);
    const elen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    const name = utf8.decode(u8.subarray(p + 46, p + 46 + nlen));
    entries.set(name, { method, csize, off });
    lower.set(name.toLowerCase(), name);
    p += 46 + nlen + elen + clen;
  }
  const find = (name) => {
    if (!name) return null;
    if (entries.has(name)) return entries.get(name);
    let alt = name;
    try { alt = decodeURIComponent(name); } catch { /* biarkan */ }
    if (entries.has(alt)) return entries.get(alt);
    const k = lower.get(alt.toLowerCase());
    return k ? entries.get(k) : null;
  };
  const bytes = async (name) => {
    const e = find(name);
    if (!e) return null;
    const lnl = dv.getUint16(e.off + 26, true);
    const lel = dv.getUint16(e.off + 28, true);
    const start = e.off + 30 + lnl + lel;
    const data = u8.subarray(start, start + e.csize);
    if (e.method === 0) return data.slice();
    if (e.method === 8) return inflateRaw(data);
    throw new Error('Metode kompresi di dalam EPUB ini tidak didukung.');
  };
  return { entries, has: (n) => Boolean(find(n)), bytes, text: async (n) => { const b = await bytes(n); return b ? utf8.decode(b) : null; } };
}

// ---------------------------------------------------------------------
//  Utilitas HTML/teks
// ---------------------------------------------------------------------
const BLOCK = new Set(['p', 'div', 'section', 'article', 'header', 'footer', 'aside', 'nav', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'li', 'ul', 'ol', 'dl', 'dt', 'dd', 'blockquote', 'pre', 'table', 'tr', 'br', 'hr', 'figure', 'figcaption', 'caption']);

export function textOf(root) {
  if (!root) return '';
  let out = '';
  const walk = (n) => {
    if (n.nodeType === 3) { out += n.nodeValue; return; }
    if (n.nodeType !== 1) return;
    const tag = n.localName ? n.localName.toLowerCase() : '';
    if (tag === 'script' || tag === 'style' || tag === 'head') return;
    const block = BLOCK.has(tag);
    if (block) out += '\n';
    for (const c of n.childNodes) walk(c);
    if (block) out += '\n';
  };
  walk(root);
  return out.replace(/[ \t \r]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function parseXml(text) {
  const d = new DOMParser().parseFromString(text || '', 'application/xml');
  return d.getElementsByTagName('parsererror').length ? null : d;
}
function parseHtml(text, isXhtml) {
  if (isXhtml) {
    const d = parseXml(text);
    if (d) return d;
  }
  return new DOMParser().parseFromString(text || '', 'text/html');
}
const els = (node, local) => Array.from(node.getElementsByTagNameNS('*', local));
const first = (node, local) => node.getElementsByTagNameNS('*', local)[0] || null;

function dirname(path) { const i = path.lastIndexOf('/'); return i < 0 ? '' : path.slice(0, i + 1); }
function resolvePath(base, rel) {
  if (!rel) return '';
  const clean = rel.split('#')[0].split('?')[0];
  let decoded = clean;
  try { decoded = decodeURIComponent(clean); } catch { /* biarkan */ }
  const parts = (decoded.startsWith('/') ? decoded.slice(1) : base + decoded).split('/');
  const out = [];
  for (const s of parts) { if (s === '..') out.pop(); else if (s !== '.' && s !== '') out.push(s); }
  return out.join('/');
}
function sniffImageType(u8) {
  if (u8[0] === 0xFF && u8[1] === 0xD8) return 'image/jpeg';
  if (u8[0] === 0x89 && u8[1] === 0x50) return 'image/png';
  if (u8[0] === 0x47 && u8[1] === 0x49) return 'image/gif';
  if (u8[0] === 0x42 && u8[1] === 0x4D) return 'image/bmp';
  if (u8[0] === 0x52 && u8[1] === 0x49 && u8[8] === 0x57) return 'image/webp';
  return null;
}

// Menyalin HTML buku ke elemen baru yang aman (tanpa skrip, gaya, atau atribut berbahaya).
const ALLOWED = new Set(['p', 'div', 'span', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'em', 'i', 'strong', 'b', 'u', 's', 'sub', 'sup', 'small',
  'br', 'hr', 'blockquote', 'q', 'cite', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'caption',
  'figure', 'figcaption', 'img', 'a', 'pre', 'code', 'section', 'article', 'aside', 'header', 'footer', 'abbr', 'ruby', 'rt', 'rp', 'bdi', 'bdo', 'center']);
const DROP = new Set(['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'select', 'textarea', 'link', 'meta', 'head', 'title', 'noscript', 'template', 'audio', 'video', 'canvas']);

export async function sanitizeInto(srcRoot, { resolveImage, resolveLink }) {
  const out = document.createElement('div');
  const imgJobs = [];
  const copy = (src, dst) => {
    for (const n of Array.from(src.childNodes)) {
      if (n.nodeType === 3) { dst.append(document.createTextNode(n.nodeValue)); continue; }
      if (n.nodeType !== 1) continue;
      const tag = (n.localName || '').toLowerCase();
      if (DROP.has(tag)) continue;
      if (tag === 'svg') {
        const im = first(n, 'image');
        const href = im && (im.getAttribute('href') || im.getAttributeNS('http://www.w3.org/1999/xlink', 'href'));
        if (href) { const img = document.createElement('img'); imgJobs.push([img, href]); dst.append(img); }
        continue;
      }
      if (!ALLOWED.has(tag)) { copy(n, dst); continue; }
      const el = document.createElement(tag === 'center' ? 'div' : tag);
      for (const a of ['colspan', 'rowspan', 'dir', 'lang']) { const v = n.getAttribute(a); if (v) el.setAttribute(a, v); }
      if (tag === 'img') {
        const href = n.getAttribute('src') || n.getAttribute('recindex') || n.getAttribute('hirefindex');
        el.alt = n.getAttribute('alt') || '';
        if (href || n.getAttribute('recindex')) imgJobs.push([el, n.getAttribute('recindex') ? `recindex:${n.getAttribute('recindex')}` : href]);
      }
      if (tag === 'a') {
        const href = n.getAttribute('href') || '';
        const r = resolveLink ? resolveLink(href) : null;
        if (r && r.external) { el.href = r.external; el.target = '_blank'; el.rel = 'noopener noreferrer'; }
        else if (r && r.section != null) { el.href = '#'; el.dataset.section = String(r.section); }
      }
      copy(n, el);
      dst.append(el);
    }
  };
  copy(srcRoot, out);
  await Promise.all(imgJobs.map(async ([img, href]) => {
    try { const url = await resolveImage(href); if (url) img.src = url; else img.remove(); } catch { img.remove(); }
  }));
  return out;
}

// ---------------------------------------------------------------------
//  EPUB
// ---------------------------------------------------------------------
export async function parseEpub(file) {
  const zip = readZip(await file.arrayBuffer());
  const container = parseXml(await zip.text('META-INF/container.xml'));
  const opfPath = container && first(container, 'rootfile')?.getAttribute('full-path');
  if (!opfPath) throw new Error('EPUB tidak valid: berkas META-INF/container.xml tidak ditemukan.');
  const opf = parseXml(await zip.text(opfPath));
  if (!opf) throw new Error('EPUB tidak valid: berkas OPF rusak.');
  const base = dirname(opfPath);

  const manifest = {};
  for (const it of els(opf, 'item')) {
    manifest[it.getAttribute('id')] = { href: resolvePath(base, it.getAttribute('href')), type: it.getAttribute('media-type') || '', props: it.getAttribute('properties') || '' };
  }
  const md = first(opf, 'metadata') || opf;
  const dc = (name) => els(md, name).map((e) => e.textContent.trim()).filter(Boolean);
  const ids = dc('identifier');
  const meta = {
    title: dc('title')[0] || '',
    author: dc('creator').join('; '),
    year: (dc('date')[0] || '').match(/\d{4}/)?.[0] || '',
    publisher: dc('publisher')[0] || '',
    language: dc('language')[0] || '',
    identifier: ids.find((v) => /97[89][\d-]{10,}/.test(v.replace(/\s/g, '')))?.replace(/^urn:isbn:/i, '') || '',
  };

  // Urutan bab (spine)
  const spineEl = first(opf, 'spine');
  const spine = els(opf, 'itemref').map((r) => manifest[r.getAttribute('idref')]).filter((x) => x && /html|xml/.test(x.type));
  const spineIndex = new Map(spine.map((s, i) => [s.href, i]));

  // Daftar isi (EPUB3 nav atau EPUB2 NCX)
  let toc = [];
  const navItem = Object.values(manifest).find((m) => /\bnav\b/.test(m.props));
  if (navItem) {
    const nd = parseHtml(await zip.text(navItem.href), true);
    const navs = els(nd, 'nav');
    const nav = navs.find((n) => /toc/.test(n.getAttribute('epub:type') || n.getAttributeNS('http://www.idpf.org/2007/ops', 'type') || '')) || navs[0];
    const walk = (ol, level) => {
      for (const li of Array.from(ol.children).filter((c) => (c.localName || '').toLowerCase() === 'li')) {
        const a = Array.from(li.children).find((c) => ['a', 'span'].includes((c.localName || '').toLowerCase()));
        if (a) {
          const href = resolvePath(dirname(navItem.href), a.getAttribute('href') || '');
          toc.push({ title: a.textContent.replace(/\s+/g, ' ').trim(), section: spineIndex.has(href) ? spineIndex.get(href) : null, level });
        }
        const sub = Array.from(li.children).find((c) => (c.localName || '').toLowerCase() === 'ol');
        if (sub && level < 2) walk(sub, level + 1);
      }
    };
    const ol = nav && Array.from(nav.children).find((c) => (c.localName || '').toLowerCase() === 'ol');
    if (ol) walk(ol, 1);
  }
  if (!toc.length) {
    const ncxItem = manifest[spineEl?.getAttribute('toc')] || Object.values(manifest).find((m) => /ncx/.test(m.type));
    const ncx = ncxItem ? parseXml(await zip.text(ncxItem.href)) : null;
    const navMap = ncx && first(ncx, 'navMap');
    const walk = (node, level) => {
      for (const np of Array.from(node.children).filter((c) => c.localName === 'navPoint')) {
        const label = first(np, 'text')?.textContent.replace(/\s+/g, ' ').trim() || '';
        const href = resolvePath(dirname(ncxItem.href), first(np, 'content')?.getAttribute('src') || '');
        toc.push({ title: label, section: spineIndex.has(href) ? spineIndex.get(href) : null, level });
        if (level < 2) walk(np, level + 1);
      }
    };
    if (navMap) walk(navMap, 1);
  }
  toc = toc.filter((t) => t.title && t.section != null);

  // Teks tiap bagian
  const sections = [];
  for (let i = 0; i < spine.length; i++) {
    const raw = await zip.text(spine[i].href);
    const doc = parseHtml(raw, /xhtml|xml/.test(spine[i].type));
    const body = first(doc, 'body') || doc.documentElement;
    const text = textOf(body);
    const tocTitle = toc.find((t) => t.section === i && t.level === 1)?.title || toc.find((t) => t.section === i)?.title;
    const heading = els(body, 'h1')[0] || els(body, 'h2')[0];
    sections.push({ title: tocTitle || heading?.textContent.trim().slice(0, 120) || `Bagian ${i + 1}`, text });
  }

  // Sampul
  let coverId = Object.keys(manifest).find((k) => /cover-image/.test(manifest[k].props));
  if (!coverId) {
    const m = els(md, 'meta').find((e) => e.getAttribute('name') === 'cover');
    if (m && manifest[m.getAttribute('content')]) coverId = m.getAttribute('content');
  }
  if (!coverId) coverId = Object.keys(manifest).find((k) => /cover/i.test(k + manifest[k].href) && /^image\//.test(manifest[k].type));
  let cover = null;
  if (coverId) {
    const b = await zip.bytes(manifest[coverId].href);
    if (b) cover = new Blob([b], { type: manifest[coverId].type || sniffImageType(b) || 'image/jpeg' });
  }

  const urls = new Map();
  const render = async (i) => {
    const item = spine[i];
    if (!item) return document.createElement('div');
    const doc = parseHtml(await zip.text(item.href), /xhtml|xml/.test(item.type));
    const body = first(doc, 'body') || doc.documentElement;
    const dir = dirname(item.href);
    return sanitizeInto(body, {
      resolveImage: async (href) => {
        const path = resolvePath(dir, href);
        if (urls.has(path)) return urls.get(path);
        const b = await zip.bytes(path);
        if (!b) return null;
        const url = URL.createObjectURL(new Blob([b], { type: sniffImageType(b) || 'image/*' }));
        urls.set(path, url);
        return url;
      },
      resolveLink: (href) => {
        if (/^https?:\/\//i.test(href)) return { external: href };
        const path = resolvePath(dir, href);
        return spineIndex.has(path) ? { section: spineIndex.get(path) } : null;
      },
    });
  };
  return { kind: 'epub', meta, cover, sections, toc, render };
}

// ---------------------------------------------------------------------
//  MOBI / AZW3 (tanpa DRM, kompresi PalmDOC)
// ---------------------------------------------------------------------
export function palmDocDecompress(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i++];
    if (c === 0 || (c >= 0x09 && c <= 0x7F)) out.push(c);
    else if (c >= 0x01 && c <= 0x08) { for (let k = 0; k < c && i < src.length; k++) out.push(src[i++]); }
    else if (c >= 0x80 && c <= 0xBF) {
      const pair = (c << 8) | src[i++];
      const dist = (pair >> 3) & 0x07FF;
      const len = (pair & 7) + 3;
      const startPos = out.length - dist;
      for (let k = 0; k < len; k++) out.push(out[startPos + k]);
    } else { out.push(0x20, c ^ 0x80); }
  }
  return Uint8Array.from(out);
}
function sizeofTrailingEntry(data, size) {
  let bitpos = 0;
  let result = 0;
  for (;;) {
    const v = data[size - 1];
    result |= (v & 0x7F) << bitpos;
    bitpos += 7;
    size -= 1;
    if ((v & 0x80) !== 0 || bitpos >= 28 || size === 0) return result;
  }
}
function trailingSize(data, flags) {
  let num = 0;
  const size = data.length;
  let f = flags >> 1;
  while (f) { if (f & 1) num += sizeofTrailingEntry(data, size - num); f >>= 1; }
  if (flags & 1) num += (data[size - num - 1] & 3) + 1;
  return num;
}
const ascii = (u8, a, b) => String.fromCharCode(...u8.subarray(a, b));

export async function parseMobi(file) {
  const buf = await file.arrayBuffer();
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  const type = ascii(u8, 60, 68);
  if (!/^(BOOKMOBI|TEXtREAd)$/.test(type)) throw new Error('File ini bukan MOBI/AZW3 yang dikenali.');
  const n = dv.getUint16(76);
  const offs = [];
  for (let i = 0; i < n; i++) offs.push(dv.getUint32(78 + i * 8));
  const rec = (i) => u8.subarray(offs[i], i + 1 < n ? offs[i + 1] : u8.length);
  const r0 = rec(0);
  const d0 = new DataView(r0.buffer, r0.byteOffset, r0.byteLength);
  const compression = d0.getUint16(0);
  const textRecs = d0.getUint16(8);
  const encryption = d0.getUint16(12);
  if (encryption) throw new Error('File ini dilindungi DRM, jadi tidak bisa dibaca. Gunakan versi tanpa DRM.');
  if (compression === 17480) throw new Error('MOBI ini memakai kompresi HUFF/CDIC yang belum didukung. Ubah dulu ke EPUB (misalnya dengan aplikasi Calibre), lalu unggah EPUB-nya.');
  if (compression !== 1 && compression !== 2) throw new Error('Kompresi MOBI ini tidak dikenali.');

  let encoding = 1252;
  let firstImage = -1;
  let extra = 0;
  let fullName = '';
  const exth = {};
  if (r0.length > 20 && ascii(r0, 16, 20) === 'MOBI') {
    const hlen = d0.getUint32(20);
    encoding = d0.getUint32(28);
    if (r0.length >= 112) firstImage = d0.getUint32(108);
    const fnOff = d0.getUint32(84);
    const fnLen = d0.getUint32(88);
    if (fnOff + fnLen <= r0.length) fullName = utf8.decode(r0.subarray(fnOff, fnOff + fnLen));
    if (hlen >= 0xE4 && r0.length >= 0xF4) extra = d0.getUint16(0xF2);
    const exthFlags = d0.getUint32(128);
    const ep = 16 + hlen;
    if ((exthFlags & 0x40) && ascii(r0, ep, ep + 4) === 'EXTH') {
      const count = d0.getUint32(ep + 8);
      let p = ep + 12;
      for (let k = 0; k < count && p + 8 <= r0.length; k++) {
        const t = d0.getUint32(p);
        const l = d0.getUint32(p + 4);
        const data = r0.subarray(p + 8, p + l);
        (exth[t] ||= []).push(data);
        p += l;
      }
    }
  }
  const decoder = new TextDecoder(encoding === 65001 ? 'utf-8' : 'windows-1252');
  const exStr = (t) => (exth[t] || []).map((d) => decoder.decode(d).trim()).filter(Boolean);
  const exNum = (t) => { const d = exth[t]?.[0]; return d && d.length >= 4 ? new DataView(d.buffer, d.byteOffset, 4).getUint32(0) : null; };

  const parts = [];
  for (let i = 1; i <= textRecs && i < n; i++) {
    let data = rec(i);
    if (extra) data = data.subarray(0, data.length - trailingSize(data, extra));
    parts.push(compression === 2 ? palmDocDecompress(data) : data);
  }
  const total = parts.reduce((s, p) => s + p.length, 0);
  const all = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { all.set(p, o); o += p.length; }
  const html = decoder.decode(all);

  const meta = {
    title: exStr(503)[0] || fullName || '',
    author: exStr(100).join('; '),
    year: (exStr(106)[0] || '').match(/\d{4}/)?.[0] || '',
    publisher: exStr(101)[0] || '',
    language: exStr(524)[0] || '',
    identifier: exStr(104)[0] || '',
  };

  const image = (idx) => {
    if (firstImage < 0 || firstImage + idx >= n) return null;
    const b = rec(firstImage + idx);
    const t = sniffImageType(b);
    return t ? new Blob([b], { type: t }) : null;
  };
  let cover = null;
  const coverOff = exNum(201);
  if (coverOff != null) cover = image(coverOff);

  const rawSections = html.split(/<mbp:pagebreak[^>]*>/i);
  const sections = [];
  const docs = [];
  for (const part of rawSections) {
    const doc = new DOMParser().parseFromString(`<body>${part}</body>`, 'text/html');
    const text = textOf(doc.body);
    if (!text) continue;
    const head = doc.body.querySelector('h1,h2,h3');
    const firstLine = text.split('\n').find((l) => l.trim().length > 2) || '';
    sections.push({ title: (head?.textContent.trim() || firstLine).slice(0, 120), text });
    docs.push(doc);
  }
  const toc = sections.length > 1
    ? sections.map((s, i) => ({ title: s.title, section: i, level: 1 })).filter((t, i) => sections[i].text.length > 400)
    : Array.from(docs[0]?.body.querySelectorAll('h1,h2') || []).map((hd) => ({ title: hd.textContent.trim().slice(0, 120), section: 0, level: hd.localName === 'h1' ? 1 : 2 })).filter((t) => t.title);

  const urls = new Map();
  const render = async (i) => sanitizeInto(docs[i]?.body || document.createElement('div'), {
    resolveImage: async (href) => {
      const m = /^recindex:(\d+)/.exec(href);
      if (!m) return null;
      const idx = parseInt(m[1], 10) - 1;
      if (urls.has(idx)) return urls.get(idx);
      const b = image(idx);
      if (!b) return null;
      const url = URL.createObjectURL(b);
      urls.set(idx, url);
      return url;
    },
    resolveLink: (href) => (/^https?:\/\//i.test(href) ? { external: href } : null),
  });
  return { kind: 'mobi', meta, cover, sections, toc, render };
}

// ---------------------------------------------------------------------
//  Penulis ZIP (tanpa kompresi) untuk "satu file per judul"
// ---------------------------------------------------------------------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

export function zipFiles(files) {
  const enc = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  const now = new Date();
  const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xFFFF;
  const dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    chunks.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true);
    ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((s, c) => s + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
}

// ---------------------------------------------------------------------
//  RIS untuk Zotero / Mendeley / EndNote
// ---------------------------------------------------------------------
const RIS_TYPE = { buku: 'BOOK', artikel: 'JOUR', 'bab buku': 'CHAP', 'tesis/disertasi': 'THES', 'sumber primer': 'GEN', lainnya: 'GEN' };

export function splitAuthors(s) {
  return String(s || '').split(/\s*;\s*|\s+&\s+|\s+and\s+|\s+dan\s+/i).map((a) => a.trim()).filter(Boolean)
    .map((a) => (a.includes(',') || !a.includes(' ') ? a : `${a.split(/\s+/).slice(-1)[0]}, ${a.split(/\s+/).slice(0, -1).join(' ')}`));
}
function pageRange(p) {
  const m = String(p || '').match(/(\d+)\s*[-–—]\s*(\d+)/);
  if (m) return [m[1], m[2]];
  const one = String(p || '').match(/\d+/);
  return one ? [one[0], null] : [null, null];
}
export function risRecord(item) {
  const L = [];
  const add = (tag, v) => { if (v != null && String(v).trim()) L.push(`${tag}  - ${String(v).replace(/\s*\n\s*/g, ' ').trim()}`); };
  add('TY', item.type || 'GEN');
  splitAuthors(item.author).forEach((a) => add('AU', a));
  add('TI', item.title);
  add('T2', item.container);
  splitAuthors(item.editor).forEach((a) => add('ED', a));
  splitAuthors(item.translator).forEach((a) => add('A4', a));
  add('PY', item.year);
  add('PB', item.publisher);
  add('CY', item.place);
  add('ET', item.edition);
  add('VL', item.volume);
  const [sp, ep] = pageRange(item.pages);
  add('SP', sp);
  add('EP', ep);
  const id = String(item.identifier || '').trim();
  if (/^10\.\d{4,9}\//.test(id) || /doi\.org\//i.test(id)) add('DO', id.replace(/^https?:\/\/(dx\.)?doi\.org\//i, ''));
  else add('SN', id);
  add('LA', item.language);
  add('UR', item.url);
  (item.keywords || []).forEach((k) => add('KW', k));
  add('N1', item.note);
  L.push('ER  - ');
  return L.join('\r\n');
}
export function risType(kind) { return RIS_TYPE[kind] || 'GEN'; }
