// =====================================================================
//  DÉ(V)AULT — pembuat sitasi: Chicago 17 (catatan kaki), Turabian 9,
//  APA 7, MLA 9. Label bahasa Inggris atau Indonesia.
//  Teks miring ditandai \u0001…\u0002, lalu diubah ke HTML atau teks biasa.
// =====================================================================

const I = (s) => (s ? `\u0001${s}\u0002` : '');
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const stripEnd = (s) => clean(s).replace(/[.,;:\s]+$/, '');
const endDot = (s) => (/[.?!]["”’\u0002]*$/.test(s) ? s : `${s}.`);

export const STYLES = {
  chicago: 'Chicago 17 (catatan kaki)',
  turabian: 'Turabian 9',
  apa: 'APA 7',
  mla: 'MLA 9',
};

const L = {
  en: { and: 'and', etal: 'et al.', ed: 'ed.', eds: 'eds.', edBy: 'edited by', trans: 'trans.', transBy: 'translated by', TransBy: 'Translated by', EdBy: 'Edited by',
    in: 'in', In: 'In', nd: 'n.d.', p: 'p.', pp: 'pp.', thesis: 'Thesis', no: 'no.', vol: 'vol.', apaEd: 'Ed.', apaEds: 'Eds.', apaTrans: 'Trans.', edition: (n) => `${ordinal(n)} ed.` },
  id: { and: 'dan', etal: 'dkk.', ed: 'ed.', eds: 'ed.', edBy: 'disunting oleh', trans: 'terj.', transBy: 'diterjemahkan oleh', TransBy: 'Diterjemahkan oleh', EdBy: 'Disunting oleh',
    in: 'dalam', In: 'Dalam', nd: 't.t.', p: 'hlm.', pp: 'hlm.', thesis: 'Tesis', no: 'no.', vol: 'vol.', apaEd: 'Ed.', apaEds: 'Ed.', apaTrans: 'Terj.', edition: (n) => `cet. ${n}` },
};
function ordinal(n) {
  const v = Number(n); const s = ['th', 'st', 'nd', 'rd']; const m = v % 100;
  return `${v}${s[(m - 20) % 10] || s[m] || s[0]}`;
}

// ----------------------------- nama -----------------------------------
// "Siti Rahma; Ahmad Fauzi" atau "Shihab, M. Quraish". Tanpa koma: kata terakhir = nama keluarga.
export function parseNames(str) {
  return String(str || '').split(/\s*;\s*|\s+&\s+|\s+(?:and|dan)\s+(?=[A-Z؀-ۿ])/).map(clean).filter(Boolean).map((raw) => {
    if (raw.includes(',')) {
      const [family, ...rest] = raw.split(',');
      return { family: clean(family), given: clean(rest.join(',')) };
    }
    const parts = raw.split(' ');
    if (parts.length === 1) return { family: raw, given: '' };
    return { family: parts.pop(), given: parts.join(' ') };
  });
}
const fullName = (p) => clean(`${p.given} ${p.family}`);
const invName = (p) => (p.given ? `${p.family}, ${p.given}` : p.family);
const initials = (given) => clean(given).split(/\s+/).filter(Boolean).map((w) => w.split('-').map((x) => (/\.$/.test(x) && x.length <= 3 ? x : `${x[0].toUpperCase()}.`)).join('-')).join(' ');
const apaName = (p) => (p.given ? `${p.family}, ${initials(p.given)}` : p.family);
const apaNameFwd = (p) => (p.given ? `${initials(p.given)} ${p.family}` : p.family);
function listJoin(arr, and, { oxford = true } = {}) {
  if (arr.length <= 1) return arr[0] || '';
  if (arr.length === 2) return `${arr[0]} ${and} ${arr[1]}`;
  return `${arr.slice(0, -1).join(', ')}${oxford ? ',' : ''} ${and} ${arr[arr.length - 1]}`;
}

// --------------------------- data bacaan --------------------------------
// Bacaan DÉ(V)AULT -> bentuk umum untuk sitasi. chapter (opsional) = bab dari tabel bab.
export function normalize(book, chapter = null) {
  const m = book.meta || {};
  const volRaw = clean(m.volume);
  const vm = volRaw.match(/^(?:vol\.?\s*)?([^\s(,]+)\s*(?:\(|,?\s*no\.?\s*)([^)\s]+)\)?/i);
  const id = clean(m.identifier);
  const doiM = id.match(/10\.\d{4,9}\/\S+/);
  const kind = chapter ? 'bab buku' : (book.kind || 'buku');
  const base = {
    kind,
    authors: parseNames(chapter ? (chapter.author || book.author) : book.author),
    title: stripEnd(chapter ? chapter.title : book.title),
    year: clean(book.year).match(/\d{4}/)?.[0] || '',
    publisher: clean(m.publisher), place: clean(m.place), edition: clean(m.edition),
    editors: parseNames(m.editor), translators: parseNames(m.translator),
    volume: vm ? vm[1] : volRaw, issue: vm ? vm[2] : '',
    pages: clean(chapter ? chapter.pages : m.pages).replace(/\s*[-–—]\s*/g, '–'),
    doi: doiM ? `https://doi.org/${doiM[0].replace(/[.,;]+$/, '')}` : '',
    url: clean(m.url),
    container: stripEnd(chapter ? book.title : m.container),
  };
  // Antologi: penulis buku dianggap editor bila bab punya penulis sendiri & kolom Editor kosong.
  if (chapter && chapter.author && !base.editors.length) base.editors = parseNames(book.author);
  if (!base.authors.length && base.editors.length && kind !== 'bab buku') { base.editorsAsAuthors = true; base.authors = base.editors; }
  return base;
}

// Judul singkat Chicago: ≤ 4 kata sebelum titik dua, tanpa kata sambung di ujung.
const STOP = new Set(['of', 'the', 'a', 'an', 'and', 'in', 'on', 'for', 'to', 'dan', 'di', 'ke', 'dari', 'yang', 'dalam', 'untuk', 'atas', 'pada']);
function shortenTitle(title) {
  const words = title.split(/[:?!]/)[0].split(/\s+/).slice(0, 4);
  while (words.length > 1 && STOP.has(words[words.length - 1].replace(/[,.;]+$/, '').toLowerCase())) words.pop();
  return words.join(' ').replace(/[,.;]+$/, '');
}
// ------------------------------ Chicago --------------------------------
function chicago(d, { page = '', lang = 'id' } = {}) {
  const t = L[lang];
  const pg = clean(page).replace(/\s*[-–—]\s*/g, '–');
  const n = d.authors.length;
  const noteAuth = n > 3 ? `${fullName(d.authors[0])} ${t.etal}` : listJoin(d.authors.map(fullName), t.and);
  const noteAuthEd = d.editorsAsAuthors ? `${noteAuth}, ${n > 1 ? t.eds : t.ed}` : noteAuth;
  const bibAuthList = d.authors.length > 10 ? [...d.authors.slice(0, 7)] : d.authors;
  const bibNames = bibAuthList.map((p, i) => (i === 0 ? invName(p) : fullName(p)));
  // Chicago: "Rahma, Siti, and Ahmad Fauzi" (koma setelah nama pertama yang dibalik)
  let bibAuth = bibNames.length === 2 ? `${bibNames[0]}, ${t.and} ${bibNames[1]}` : listJoin(bibNames, t.and);
  if (d.authors.length > 10) bibAuth += `, ${t.etal}`;
  if (d.editorsAsAuthors) bibAuth += `, ${n > 1 ? t.eds : t.ed}`;
  const shortAuth = n > 3 ? `${d.authors[0].family} ${t.etal}` : listJoin(d.authors.map((p) => p.family), t.and);
  const shortTitle = shortenTitle(d.title);
  const yr = d.year || t.nd;
  const pub = [d.place && d.publisher ? `${d.place}: ${d.publisher}` : d.publisher || d.place, yr].filter(Boolean).join(', ');
  const edn = d.edition && d.edition !== '1' ? (/^\d+$/.test(d.edition) ? t.edition(d.edition) : d.edition) : '';
  const eds = listJoin(d.editors.map(fullName), t.and);
  const trs = listJoin(d.translators.map(fullName), t.and);
  const link = d.doi || (d.kind === 'artikel' ? d.url : '');
  let note; let biblio; let short;
  if (d.kind === 'artikel') {
    const vi = [d.volume, d.issue ? `${t.no} ${d.issue}` : ''].filter(Boolean).join(', ');
    note = `${noteAuth}, “${d.title},” ${I(d.container)}${vi ? ` ${vi}` : ''} (${yr})${pg ? `: ${pg}` : ''}${link ? `, ${link}` : ''}.`;
    biblio = `${endDot(bibAuth)} “${d.title}.” ${I(d.container)}${vi ? ` ${vi}` : ''} (${yr})${d.pages ? `: ${d.pages}` : ''}.${link ? ` ${link}.` : ''}`;
    short = `${shortAuth}, “${shortTitle},”${pg ? ` ${pg}` : ''}.`;
  } else if (d.kind === 'bab buku') {
    note = `${noteAuth}, “${d.title},” ${t.in} ${I(d.container)}${eds ? `, ${t.ed} ${eds}` : ''}${trs ? `, ${t.trans} ${trs}` : ''} (${pub})${pg ? `, ${pg}` : ''}.`;
    biblio = `${endDot(bibAuth)} “${d.title}.” ${t.In} ${I(d.container)}${eds ? `, ${t.edBy} ${eds}` : ''}${trs ? `, ${t.transBy} ${trs}` : ''}${d.pages ? `, ${d.pages}` : ''}. ${pub}.`;
    short = `${shortAuth}, “${shortTitle},”${pg ? ` ${pg}` : ''}.`;
  } else if (d.kind === 'tesis/disertasi') {
    note = `${noteAuth}, “${d.title}” (${[t.thesis, d.publisher, yr].filter(Boolean).join(', ')})${pg ? `, ${pg}` : ''}.`;
    biblio = `${endDot(bibAuth)} “${d.title}.” ${[t.thesis, d.publisher, yr].filter(Boolean).join(', ')}.${d.url ? ` ${d.url}.` : ''}`;
    short = `${shortAuth}, “${shortTitle},”${pg ? ` ${pg}` : ''}.`;
  } else {
    const after = [!d.editorsAsAuthors && eds ? `${t.ed} ${eds}` : '', trs ? `${t.trans} ${trs}` : '', edn].filter(Boolean).join(', ');
    note = `${noteAuthEd}, ${I(d.title)}${after ? `, ${after}` : ''} (${pub})${pg ? `, ${pg}` : ''}.`;
    const bibAfter = [!d.editorsAsAuthors && eds ? `${t.EdBy} ${eds}.` : '', trs ? `${t.TransBy} ${trs}.` : '', edn ? `${edn.charAt(0).toUpperCase()}${edn.slice(1)}${edn.endsWith('.') ? '' : '.'}` : ''].filter(Boolean).join(' ');
    biblio = `${endDot(bibAuth)} ${I(d.title)}.${bibAfter ? ` ${bibAfter}` : ''} ${pub}.${d.doi ? ` ${d.doi}.` : ''}`;
    short = `${shortAuth}, ${I(shortTitle)}${pg ? `, ${pg}` : ''}.`;
  }
  if (!n) { // tanpa penulis: mulai dari judul
    note = note.replace(/^, /, ''); biblio = biblio.replace(/^\.\s*/, ''); short = short.replace(/^, /, '');
  }
  return { note, short, biblio };
}

// -------------------------------- APA ----------------------------------
function apa(d, { page = '', lang = 'id' } = {}) {
  const t = L[lang];
  const n = d.authors.length;
  const names = d.authors.map(apaName);
  let auth = n <= 1 ? (names[0] || '') : n <= 20 ? `${names.slice(0, -1).join(', ')}, & ${names[n - 1]}` : `${names.slice(0, 19).join(', ')}, … ${names[n - 1]}`;
  if (d.editorsAsAuthors) auth += ` (${n > 1 ? t.apaEds : t.apaEd})`;
  const yr = d.year || t.nd;
  const head = auth ? `${endDot(auth)} (${yr}).` : '';
  const link = d.doi || (d.kind === 'artikel' ? d.url : '');
  const edn = d.edition && d.edition !== '1' ? (/^\d+$/.test(d.edition) ? (lang === 'en' ? `${ordinal(d.edition)} ed.` : `Cet. ${d.edition}`) : d.edition) : '';
  const trs = d.translators.map(apaNameFwd);
  const trNote = trs.length ? `${listJoin(trs, '&', { oxford: false })}, ${t.apaTrans}` : '';
  let biblio;
  if (d.kind === 'artikel') {
    const vi = d.volume ? `, ${I(d.volume)}${d.issue ? `(${d.issue})` : ''}` : '';
    biblio = `${head} ${endDot(d.title)} ${I(d.container)}${vi}${d.pages ? `, ${d.pages}` : ''}.${link ? ` ${link}` : ''}`;
  } else if (d.kind === 'bab buku') {
    const eds = d.editors.map(apaNameFwd);
    const edStr = eds.length ? `${listJoin(eds, '&', { oxford: false })} (${eds.length > 1 ? t.apaEds : t.apaEd}), ` : '';
    biblio = `${head} ${endDot(d.title)} ${t.In} ${edStr}${I(d.container)}${d.pages ? ` (${t.pp} ${d.pages})` : ''}. ${d.publisher ? `${endDot(d.publisher)}` : ''}${link ? ` ${link}` : ''}`;
  } else if (d.kind === 'tesis/disertasi') {
    biblio = `${head} ${I(d.title)} [${[t.thesis, d.publisher].filter(Boolean).join(', ')}].${d.url ? ` ${d.url}` : ''}`;
  } else {
    const paren = [edn, trNote].filter(Boolean).join('; ');
    biblio = `${head} ${I(d.title)}${paren ? ` (${paren})` : ''}. ${d.publisher ? endDot(d.publisher) : ''}${link ? ` ${link}` : ''}`;
  }
  if (!head) biblio = biblio.trim().replace(/^(.*?)\.\s/, `$1 (${yr}). `);
  const fam = d.authors.map((p) => p.family);
  const inAuth = n === 0 ? `“${d.title.split(' ').slice(0, 4).join(' ')}”` : n === 1 ? fam[0] : n === 2 ? `${fam[0]} & ${fam[1]}` : `${fam[0]} ${t.etal}`;
  const pg = clean(page).replace(/\s*[-–—]\s*/g, '–');
  const intext = `(${inAuth}, ${yr}${pg ? `, ${/[-–]/.test(pg) ? t.pp : t.p} ${pg}` : ''})`;
  return { intext, biblio: biblio.replace(/\s+/g, ' ').trim() };
}

// -------------------------------- MLA ----------------------------------
function mla(d, { page = '', lang = 'id' } = {}) {
  const t = L[lang];
  const n = d.authors.length;
  let auth = n === 0 ? '' : n === 1 ? invName(d.authors[0]) : n === 2 ? `${invName(d.authors[0])}, ${t.and} ${fullName(d.authors[1])}` : `${invName(d.authors[0])}, ${t.etal}`;
  if (d.editorsAsAuthors && auth) auth += `, ${lang === 'en' ? (n > 1 ? 'editors' : 'editor') : 'penyunting'}`;
  const yr = d.year || '';
  const link = d.doi ? d.doi.replace(/^https:\/\//, '') : (d.kind === 'artikel' ? d.url.replace(/^https?:\/\//, '') : '');
  const eds = listJoin(d.editors.map(fullName), t.and);
  const trs = listJoin(d.translators.map(fullName), t.and);
  const edn = d.edition && d.edition !== '1' ? (/^\d+$/.test(d.edition) ? (lang === 'en' ? `${ordinal(d.edition)} ed.` : `cet. ${d.edition}`) : d.edition) : '';
  const head = auth ? `${endDot(auth)} ` : '';
  let biblio;
  if (d.kind === 'artikel') {
    biblio = `${head}“${endDot(d.title)}” ${I(d.container)}${[d.volume ? `${t.vol} ${d.volume}` : '', d.issue ? `${t.no} ${d.issue}` : '', yr, d.pages ? `${t.pp} ${d.pages}` : ''].filter(Boolean).map((x) => `, ${x}`).join('')}.${link ? ` ${link}.` : ''}`;
  } else if (d.kind === 'bab buku') {
    biblio = `${head}“${endDot(d.title)}” ${I(d.container)}${[eds ? `${t.edBy} ${eds}` : '', trs ? `${t.transBy} ${trs}` : '', d.publisher, yr, d.pages ? `${t.pp} ${d.pages}` : ''].filter(Boolean).map((x) => `, ${x}`).join('')}.`;
  } else if (d.kind === 'tesis/disertasi') {
    biblio = `${head}${I(d.title)}. ${[yr, [d.publisher, t.thesis].filter(Boolean).join(', ')].filter(Boolean).join('. ')}.`;
  } else {
    const mid = [trs ? `${t.TransBy} ${trs}` : '', !d.editorsAsAuthors && eds ? `${t.EdBy} ${eds}` : '', edn].filter(Boolean);
    biblio = `${head}${I(d.title)}.${mid.length ? ` ${mid.join(', ')},` : ''} ${[d.publisher, yr].filter(Boolean).join(', ')}.${link ? ` ${link}.` : ''}`;
  }
  const fam = d.authors.map((p) => p.family);
  const inAuth = n === 0 ? `“${d.title.split(' ').slice(0, 3).join(' ')}”` : n === 1 ? fam[0] : n === 2 ? `${fam[0]} ${t.and} ${fam[1]}` : `${fam[0]} ${t.etal}`;
  const intext = `(${inAuth}${clean(page) ? ` ${clean(page).replace(/\s*[-–—]\s*/g, '–')}` : ''})`;
  return { intext, biblio: biblio.replace(/\s+/g, ' ').replace(/\s+([.,])/g, '$1').trim() };
}

// ------------------------------ antarmuka ------------------------------
export function cite(book, style = 'chicago', opts = {}) {
  const d = normalize(book, opts.chapter || null);
  if (style === 'apa') return apa(d, opts);
  if (style === 'mla') return mla(d, opts);
  return chicago(d, opts); // chicago & turabian (catatan kaki Turabian 9 = Chicago 17)
}
const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function toHtml(s) { return escHtml(s || '').replace(/\u0001/g, '<i>').replace(/\u0002/g, '</i>'); }
export function toPlain(s) { return String(s || '').replace(/[\u0001\u0002]/g, ''); }
// Urutan daftar pustaka: menurut teks tanpa tanda miring
export function sortBiblio(list) { return [...list].sort((a, b) => toPlain(a).localeCompare(toPlain(b), 'id', { sensitivity: 'base' })); }
