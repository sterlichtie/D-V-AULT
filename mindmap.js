// =====================================================================
//  DÉ(V)AULT — editor peta pikiran (mind map) untuk kerangka berpikir
//  Data: { id, text, children: [], collapsed }
// =====================================================================

const BRANCH = ['#3f68a6', '#2f7a8a', '#6b62b0', '#b07d2b', '#2f6b57', '#a3466a', '#4f86a8', '#7a5a3a'];
const FONT = '"Poppins", "Segoe UI", Arial, sans-serif';
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rid = () => Math.random().toString(36).slice(2, 10);

export function newMap(title) { return { id: 'root', text: title || 'Gagasan utama', children: [], collapsed: false }; }

// --------------------------- teks -> peta ---------------------------
export function mapFromText(text, title) {
  const root = newMap(title);
  const stack = [{ level: 0, node: root }];
  let base = 0; // tingkat judul/nomor terakhir; poin "-" tanpa nomor menjadi anaknya
  for (const raw of String(text || '').replace(/\r/g, '').split('\n')) {
    if (!raw.trim()) continue;
    const indent = (raw.match(/^[\t ]*/)[0] || '').replace(/\t/g, '    ').length;
    let line = raw.trim();
    let level;
    const num = line.match(/^(\d+(?:\.\d+)*)[.)]?\s+/);
    if (/^#{1,6}\s/.test(line)) { level = line.match(/^#+/)[0].length; line = line.replace(/^#+\s*/, ''); base = level; }
    else if (num) { level = num[1].split('.').length + Math.floor(indent / 2); line = line.slice(num[0].length); base = level; }
    else if (/^[-*•–]\s+/.test(line)) { level = base + 1 + Math.floor(indent / 2); line = line.replace(/^[-*•–]\s+/, ''); }
    else if (/^[a-z][.)]\s+/i.test(line)) { level = base + 1 + Math.floor(indent / 2); line = line.replace(/^[a-z][.)]\s+/i, ''); }
    else { level = base + 1 + Math.floor(indent / 2); }
    if (!line) continue;
    while (stack.length > 1 && stack[stack.length - 1].level >= level) stack.pop();
    const node = { id: rid(), text: line.slice(0, 200), children: [], collapsed: false };
    stack[stack.length - 1].node.children.push(node);
    stack.push({ level, node });
  }
  return root;
}

// --------------------------- ekspor teks ----------------------------
export function mapToMarkdown(root) {
  const out = [`# ${root.text}`, ''];
  const walk = (n, d) => n.children.forEach((c) => { out.push(`${'  '.repeat(d)}- ${c.text}`); walk(c, d + 1); });
  walk(root, 0);
  return `${out.join('\n')}\n`;
}
export function mapToOpml(root) {
  const walk = (n, d) => `${'  '.repeat(d)}<outline text="${esc(n.text)}"${n.children.length ? `>\n${n.children.map((c) => walk(c, d + 1)).join('')}${'  '.repeat(d)}</outline>\n` : '/>\n'}`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n<head><title>${esc(root.text)}</title></head>\n<body>\n${walk(root, 1)}</body>\n</opml>\n`;
}

// ------------------------------ tata letak --------------------------
let measureCtx = null;
function wrap(text, maxW, size, weight) {
  measureCtx ||= document.createElement('canvas').getContext('2d');
  measureCtx.font = `${weight} ${size}px ${FONT}`;
  const words = String(text || ' ').split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (measureCtx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  lines.push(cur);
  const width = Math.max(...lines.map((l) => measureCtx.measureText(l).width));
  return { lines: lines.slice(0, 6), width };
}
function layout(tree) {
  const nodes = [];
  const edges = [];
  const prep = (n, depth, branch) => {
    const size = depth === 0 ? 17 : depth === 1 ? 14 : 13;
    const weight = depth <= 1 ? 600 : 400;
    const { lines, width } = wrap(n.text, depth === 0 ? 240 : 210, size, weight);
    const lh = size * 1.35;
    const item = { n, depth, branch, size, weight, lines, lh, w: Math.ceil(width) + (depth === 0 ? 40 : 26), h: Math.ceil(lines.length * lh) + (depth === 0 ? 26 : 16), kids: [] };
    if (!n.collapsed) item.kids = n.children.map((c, i) => prep(c, depth + 1, depth === 0 ? i : branch));
    return item;
  };
  const GAP_Y = 14;
  const GAP_X = 58;
  const sh = (it) => { it.sh = it.kids.length ? Math.max(it.h, it.kids.reduce((s, k) => s + sh(k), 0) + GAP_Y * (it.kids.length - 1)) : it.h; return it.sh; };
  const place = (it, x, top) => {
    it.x = x; it.y = top + it.sh / 2;
    nodes.push(it);
    const total = it.kids.reduce((s, k) => s + k.sh, 0) + GAP_Y * Math.max(0, it.kids.length - 1);
    let t = it.y - total / 2;
    for (const k of it.kids) { place(k, x + it.w + GAP_X, t); edges.push([it, k]); t += k.sh + GAP_Y; }
  };
  const top = prep(tree, 0, 0);
  sh(top);
  place(top, 0, 0);
  const minY = Math.min(...nodes.map((i) => i.y - i.h / 2));
  const maxY = Math.max(...nodes.map((i) => i.y + i.h / 2));
  const maxX = Math.max(...nodes.map((i) => i.x + i.w));
  return { nodes, edges, box: { x: -20, y: minY - 20, w: maxX + 40, h: maxY - minY + 40 } };
}

// ----------------------------- gambar SVG ---------------------------
function svgBody(L, colors, selectedId) {
  let s = '';
  for (const [a, b] of L.edges) {
    const c = BRANCH[b.branch % BRANCH.length];
    const x1 = a.x + a.w; const y1 = a.y; const x2 = b.x; const y2 = b.y; const mx = (x1 + x2) / 2;
    s += `<path d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}" fill="none" stroke="${c}" stroke-width="${b.depth === 1 ? 2.4 : 1.6}" stroke-opacity=".85"/>`;
  }
  for (const it of L.nodes) {
    const c = BRANCH[it.branch % BRANCH.length];
    const isRoot = it.depth === 0;
    const fill = isRoot ? colors.rootFill : it.depth === 1 ? colors.branchFill(c) : colors.paper;
    const stroke = isRoot ? colors.rootFill : c;
    const textCol = isRoot ? '#ffffff' : colors.ink;
    const sel = it.n.id === selectedId;
    const top = it.y - it.h / 2;
    s += `<g data-id="${esc(it.n.id)}" class="mm-node" style="cursor:pointer">`;
    if (sel) s += `<rect x="${it.x - 4}" y="${top - 4}" width="${it.w + 8}" height="${it.h + 8}" rx="${isRoot ? 18 : 13}" fill="none" stroke="${colors.select}" stroke-width="2.5" stroke-dasharray="5 3"/>`;
    s += `<rect x="${it.x}" y="${top}" width="${it.w}" height="${it.h}" rx="${isRoot ? 15 : 10}" fill="${fill}" stroke="${stroke}" stroke-width="${isRoot ? 0 : it.depth === 1 ? 1.8 : 1.3}"/>`;
    const ty = top + (it.h - it.lines.length * it.lh) / 2 + it.size;
    s += `<text x="${it.x + it.w / 2}" y="${ty}" text-anchor="middle" font-family='${FONT}' font-size="${it.size}" font-weight="${it.weight}" fill="${textCol}">`;
    it.lines.forEach((ln, i) => { s += `<tspan x="${it.x + it.w / 2}" dy="${i ? it.lh : 0}">${esc(ln)}</tspan>`; });
    s += '</text>';
    if (it.n.children.length) {
      const cx = it.x + it.w + 9;
      s += `<g class="mm-toggle" data-toggle="${esc(it.n.id)}"><circle cx="${cx}" cy="${it.y}" r="8" fill="${colors.paper}" stroke="${c}" stroke-width="1.4"/>`
        + `<text x="${cx}" y="${it.y + 4}" text-anchor="middle" font-family='${FONT}' font-size="11" font-weight="700" fill="${c}">${it.n.collapsed ? it.n.children.length : '−'}</text></g>`;
    }
    s += '</g>';
  }
  return s;
}
const LIGHT = { paper: '#ffffff', ink: '#15223f', rootFill: '#10234a', select: '#e8a83a', bg: '#ffffff', branchFill: (c) => `${c}22` };

export function mapToSvg(root, { background = true } = {}) {
  const L = layout(root);
  const { x, y, w, h } = L.box;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${Math.ceil(w)}" height="${Math.ceil(h)}">${background ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${LIGHT.bg}"/>` : ''}${svgBody(L, LIGHT, null)}</svg>`;
}
export async function mapToPng(root, scale = 2) {
  const svg = mapToSvg(root);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('Gagal menggambar peta.')); img.src = url; });
    const c = document.createElement('canvas');
    c.width = Math.ceil(img.width * scale);
    c.height = Math.ceil(img.height * scale);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob(res, 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}

// ------------------------------- editor -----------------------------
export function mindMapEditor({ value, title, onChange }) {
  let data = value && value.id ? value : newMap(title);
  let selected = data.id;
  let k = 1; let tx = 40; let ty = 0;
  let lastLayout = null;

  const stage = document.createElement('div');
  stage.className = 'mm-stage';
  stage.tabIndex = 0;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const vp = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  svg.append(vp);
  stage.append(svg);
  const editor = document.createElement('textarea');
  editor.className = 'mm-edit';
  editor.rows = 1;
  editor.hidden = true;
  stage.append(editor);
  const hint = document.createElement('div');
  hint.className = 'mm-hint';
  hint.textContent = 'Klik dua kali untuk mengubah teks · Tab: tambah anak · Enter: tambah saudara · Del: hapus · seret latar untuk menggeser · gulir untuk zoom';
  stage.append(hint);

  const find = (id, n = data, parent = null) => {
    if (n.id === id) return { node: n, parent };
    for (const c of n.children) { const r = find(id, c, n); if (r) return r; }
    return null;
  };
  const colors = () => {
    const cs = getComputedStyle(document.documentElement);
    const v = (name, fb) => cs.getPropertyValue(name).trim() || fb;
    const dark = document.documentElement.dataset.theme === 'dark';
    return { paper: v('--paper', '#fff'), ink: v('--ink', '#15223f'), rootFill: dark ? '#2c4c82' : '#10234a', select: '#e8a83a', branchFill: (c) => `${c}${dark ? '44' : '22'}` };
  };
  const applyView = () => vp.setAttribute('transform', `translate(${tx},${ty}) scale(${k})`);
  const changed = () => { onChange?.(data); };
  const render = () => {
    lastLayout = layout(data);
    vp.innerHTML = svgBody(lastLayout, colors(), selected);
    applyView();
  };
  const fit = () => {
    const r = stage.getBoundingClientRect();
    if (!lastLayout || !r.width) return;
    const { x, y, w, h } = lastLayout.box;
    k = Math.max(0.35, Math.min(1.3, Math.min(r.width / w, r.height / h) * 0.92));
    tx = (r.width - w * k) / 2 - x * k;
    ty = (r.height - h * k) / 2 - y * k;
    applyView();
  };
  const item = (id) => lastLayout?.nodes.find((i) => i.n.id === id);

  const startEdit = (id, initial) => {
    const it = item(id);
    if (!it) return;
    const sr = stage.getBoundingClientRect();
    const g = vp.querySelector(`[data-id="${CSS.escape(id)}"] rect:last-of-type`);
    const rr = g ? g.getBoundingClientRect() : null;
    editor.hidden = false;
    editor.value = initial != null ? initial : it.n.text;
    Object.assign(editor.style, {
      left: `${(rr ? rr.left - sr.left : it.x * k + tx) - 6}px`, top: `${(rr ? rr.top - sr.top : (it.y - it.h / 2) * k + ty) - 4}px`,
      width: `${Math.max(160, (rr ? rr.width : it.w * k) + 40)}px`, minHeight: `${(rr ? rr.height : it.h * k) + 8}px`, fontSize: `${Math.max(12, it.size * k)}px`,
    });
    editor.dataset.id = id;
    editor.focus();
    if (initial == null) editor.select(); else editor.setSelectionRange(editor.value.length, editor.value.length);
  };
  const commitEdit = (save = true) => {
    if (editor.hidden) return;
    const id = editor.dataset.id;
    editor.hidden = true;
    if (save) {
      const r = find(id);
      const v = editor.value.replace(/\s+/g, ' ').trim();
      if (r && v && v !== r.node.text) { r.node.text = v.slice(0, 200); changed(); }
    }
    render();
    stage.focus();
  };
  editor.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commitEdit(true); }
    else if (e.key === 'Escape') { e.preventDefault(); commitEdit(false); }
    else if (e.key === 'Tab') { e.preventDefault(); commitEdit(true); api.addChild(); }
    e.stopPropagation();
  });
  editor.addEventListener('blur', () => commitEdit(true));

  const api = {
    el: stage,
    get data() { return data; },
    set(v) { data = v; selected = data.id; render(); fit(); },
    render, fit,
    zoom(f) { const r = stage.getBoundingClientRect(); const cx = r.width / 2; const cy = r.height / 2; tx = cx - (cx - tx) * f; ty = cy - (cy - ty) * f; k *= f; applyView(); },
    addChild() {
      const r = find(selected); if (!r) return;
      const n = { id: rid(), text: 'Ide baru', children: [], collapsed: false };
      r.node.children.push(n); r.node.collapsed = false; selected = n.id; changed(); render(); startEdit(n.id);
    },
    addSibling() {
      const r = find(selected); if (!r) return;
      if (!r.parent) { api.addChild(); return; }
      const n = { id: rid(), text: 'Ide baru', children: [], collapsed: false };
      r.parent.children.splice(r.parent.children.indexOf(r.node) + 1, 0, n); selected = n.id; changed(); render(); startEdit(n.id);
    },
    remove() {
      const r = find(selected); if (!r || !r.parent) return;
      if (r.node.children.length && !window.confirm(`Hapus "${r.node.text}" beserta ${r.node.children.length} cabangnya?`)) return;
      const i = r.parent.children.indexOf(r.node); r.parent.children.splice(i, 1);
      selected = (r.parent.children[i] || r.parent.children[i - 1] || r.parent).id; changed(); render();
    },
    move(d) {
      const r = find(selected); if (!r || !r.parent) return;
      const arr = r.parent.children; const i = arr.indexOf(r.node); const j = i + d;
      if (j < 0 || j >= arr.length) return;
      [arr[i], arr[j]] = [arr[j], arr[i]]; changed(); render();
    },
    outdent() {
      const r = find(selected); if (!r || !r.parent) return;
      const g = find(r.parent.id); if (!g || !g.parent) return;
      r.parent.children.splice(r.parent.children.indexOf(r.node), 1);
      g.parent.children.splice(g.parent.children.indexOf(r.parent) + 1, 0, r.node); changed(); render();
    },
    indent() {
      const r = find(selected); if (!r || !r.parent) return;
      const arr = r.parent.children; const i = arr.indexOf(r.node); if (i < 1) return;
      arr.splice(i, 1); arr[i - 1].children.push(r.node); arr[i - 1].collapsed = false; changed(); render();
    },
    toggle(id = selected) { const r = find(id); if (r && r.node.children.length) { r.node.collapsed = !r.node.collapsed; changed(); render(); } },
    edit() { startEdit(selected); },
  };

  // ---- interaksi ----
  let drag = null;
  stage.addEventListener('pointerdown', (e) => {
    if (e.target === editor) return;
    const tog = e.target.closest('[data-toggle]');
    if (tog) { api.toggle(tog.dataset.toggle); e.preventDefault(); return; }
    const g = e.target.closest('[data-id]');
    if (g) { commitEdit(true); selected = g.dataset.id; render(); stage.focus(); return; }
    commitEdit(true);
    drag = { x: e.clientX, y: e.clientY, tx, ty };
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('grabbing');
  });
  stage.addEventListener('pointermove', (e) => { if (!drag) return; tx = drag.tx + (e.clientX - drag.x); ty = drag.ty + (e.clientY - drag.y); applyView(); });
  const endDrag = () => { drag = null; stage.classList.remove('grabbing'); };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('dblclick', (e) => { const g = e.target.closest('[data-id]'); if (g) { selected = g.dataset.id; render(); startEdit(selected); } });
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = stage.getBoundingClientRect();
    const f = e.deltaY < 0 ? 1.1 : 1 / 1.1;
    const cx = e.clientX - r.left; const cy = e.clientY - r.top;
    tx = cx - (cx - tx) * f; ty = cy - (cy - ty) * f; k = Math.max(0.2, Math.min(3, k * f)); applyView();
  }, { passive: false });
  stage.addEventListener('keydown', (e) => {
    if (!editor.hidden) return;
    const r = find(selected);
    if (e.key === 'Tab' && e.shiftKey) { e.preventDefault(); api.outdent(); }
    else if (e.key === 'Tab') { e.preventDefault(); api.addChild(); }
    else if (e.key === 'Enter') { e.preventDefault(); api.addSibling(); }
    else if (e.key === 'F2') { e.preventDefault(); api.edit(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); api.remove(); }
    else if (e.key === ' ') { e.preventDefault(); api.toggle(); }
    else if (e.altKey && e.key === 'ArrowUp') { e.preventDefault(); api.move(-1); }
    else if (e.altKey && e.key === 'ArrowDown') { e.preventDefault(); api.move(1); }
    else if (e.key === 'ArrowLeft' && r?.parent) { e.preventDefault(); selected = r.parent.id; render(); }
    else if (e.key === 'ArrowRight' && r?.node.children.length && !r.node.collapsed) { e.preventDefault(); selected = r.node.children[0].id; render(); }
    else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && r?.parent) {
      e.preventDefault();
      const arr = r.parent.children; const i = arr.indexOf(r.node) + (e.key === 'ArrowUp' ? -1 : 1);
      if (arr[i]) { selected = arr[i].id; render(); }
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); startEdit(selected, e.key); }
  });
  window.addEventListener('devault-tone', () => { if (stage.isConnected) render(); });

  render();
  requestAnimationFrame(() => { render(); fit(); });
  return api;
}
