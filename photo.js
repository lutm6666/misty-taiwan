'use strict';
// 相片：桌上放一張黑卡紙相簿頁；點開後可以放大、拖著看、翻背面、和另一張對照。
// 對照時兩張一起放大、一起移動，才好比同一個地方。
const MistyPhoto = (() => {
  const make = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const button = (text, fn) => { const b = make('button', '', text); b.type = 'button'; b.onclick = fn; return b; };
  const shots = d => (d.images || [d.image]).map(x => x.image ? x : { image: x });   // images：同一個位置切換的好幾張
  const words = s => { const w = s.doc.body.map(b => b.photo).filter(Boolean); return s.doc.images && w.length === s.doc.images.length ? w[s.at] : w.join(''); };
  const has = d => Boolean(d.image || d.images);

  // 一張相片的正面或背面。s = { doc, at, back }
  function face(s) {
    if (s.back) return make('span', 'verso', s.doc.back);
    const i = new Image(); i.src = asset(`img/${shots(s.doc)[s.at].image}.webp`); i.alt = words(s); i.draggable = false;
    return i;
  }
  // 翻面與切換的按鈕，桌上和放大時共用
  function controls(s, redraw) {
    const list = shots(s.doc), out = [];
    if (list.length > 1) list.forEach((x, i) => { const b = button(x.label || `第${'一二三四五六'[i]}張`, () => { s.at = i; redraw(); }); b.setAttribute('aria-pressed', i === s.at); out.push(b); });
    if (s.doc.back) out.push(button(s.back ? '翻回正面' : '翻到背面', () => { s.back = !s.back; redraw(); }));
    return out;
  }

  /* ---------- 桌上 ---------- */
  function sheet(doc, others) {
    const s = { doc, at: 0, back: false }, box = make('div', 'album'), print = make('button', 'print'), bar = make('div', 'tools'), text = make('details');
    print.type = 'button';
    const draw = () => {
      const f = face(s); f.onload = () => print.classList.toggle('tall', f.naturalHeight > f.naturalWidth); print.replaceChildren(f); print.setAttribute('aria-label', s.back ? `背面寫著：${doc.back}` : `放大看：${doc.title}`);
      bar.replaceChildren(button('拿近看', () => open(s, others(), draw)), ...controls(s, draw));
    };
    print.onclick = () => open(s, others(), draw);
    text.append(make('summary', '', '看不清楚，讀文字'));
    for (const b of doc.body) if (typeof b === 'string' || b.photo) text.append(make('p', '', b.photo || b));
    const notes = doc.body.filter(b => b.hand && !(doc.back && b.hand.includes(doc.back))).map(b => make('p', 'hand', b.hand));
    draw(); box.append(print, bar, ...notes, text);
    return box;
  }

  /* ---------- 拿近看 ---------- */
  const MAX = 5;
  let box, stage, bar, main, other, list, done, z, x, y;
  function build() {
    box = make('dialog'); box.id = 'viewer'; box.setAttribute('aria-label', '拿近看相片');
    stage = make('div', 'stage'); bar = make('div', 'tools'); box.append(stage, bar); document.body.append(box);
    box.addEventListener('close', () => done?.());
    // 手指或滑鼠：一指拖、兩指開合、點一下放大或還原
    const at = new Map(); let gap = 0, moved = 0;
    const spot = (px, py) => { const f = [...stage.children].find(p => { const r = p.getBoundingClientRect(); return px >= r.left && px <= r.right && py >= r.top && py <= r.bottom; }) || stage.firstChild, r = f.getBoundingClientRect(), i = f.firstChild; return [(px - r.left - r.width / 2) / i.offsetWidth, (py - r.top - r.height / 2) / i.offsetHeight]; };
    const zoom = (to, px, py) => { const [u, v] = spot(px, py), n = Math.min(MAX, Math.max(1, to)); x = u - (u - x) / z * n; y = v - (v - y) / z * n; z = n; place(); };
    stage.onpointerdown = e => { if (!at.size) moved = 0; at.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; try { stage.setPointerCapture(e.pointerId); } catch { /* 舊瀏覽器沒有也能拖 */ } };
    stage.onpointermove = e => {
      const p = at.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p[0], dy = e.clientY - p[1], i = stage.firstChild.firstChild; at.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
      if (at.size === 1) { x += dx / i.offsetWidth; y += dy / i.offsetHeight; place(); return; }
      const [a, b] = [...at.values()], now = Math.hypot(a[0] - b[0], a[1] - b[1]); moved += 20;
      if (gap) zoom(z * now / gap, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      gap = now;
    };
    stage.onpointerup = e => { const tap = at.size === 1 && moved < 8; at.delete(e.pointerId); gap = 0; if (tap) zoom(z > 1 ? 1 : 2.6, e.clientX, e.clientY); };
    stage.onpointercancel = e => { at.delete(e.pointerId); gap = 0; };
    stage.addEventListener('wheel', e => { e.preventDefault(); zoom(z * (e.deltaY < 0 ? 1.25 : .8), e.clientX, e.clientY); }, { passive: false });
    box.addEventListener('keydown', e => {
      const step = { ArrowLeft: [.1, 0], ArrowRight: [-.1, 0], ArrowUp: [0, .1], ArrowDown: [0, -.1] }[e.key];
      if (step) { x += step[0]; y += step[1]; place(); e.preventDefault(); } else if (e.key === '+' || e.key === '=') by(1.6); else if (e.key === '-') by(.625);
    });
  }
  const by = k => { const n = Math.min(MAX, Math.max(1, z * k)); x *= n / z; y *= n / z; z = n; place(); };
  function place() {
    const edge = (z - 1) / 2; x = Math.min(edge, Math.max(-edge, x)); y = Math.min(edge, Math.max(-edge, y));
    for (const p of stage.children) p.firstChild.style.transform = `translate(${x * 100}%,${y * 100}%) scale(${z})`;
    stage.classList.toggle('near', z > 1);
  }
  function draw() {
    stage.replaceChildren(...[main, other].filter(Boolean).map(s => { const p = make('div', 'pane'); p.append(face(s)); if (other) p.append(make('span', 'which', s.doc.title)); return p; }));
    stage.classList.toggle('two', Boolean(other));
    const pick = other ? [button('收起另一張', () => { other = null; z = 1; x = y = 0; draw(); })] : list.map(d => button(list.length > 1 ? `對照：${d.title}` : '拿另一張對照', () => { other = { doc: d, at: 0, back: false }; z = 1; x = y = 0; draw(); }));
    bar.replaceChildren(button('放大', () => by(1.6)), button('縮小', () => by(.625)), ...controls(main, draw), ...pick, button('放回桌上', () => box.close()));
    place();
  }
  function open(s, others, then) {
    if (!box) build();
    main = s; other = null; list = others.filter(d => d !== s.doc); done = then; z = 1; x = y = 0;
    draw(); box.showModal();
  }
  return { has, sheet, close: () => box?.open && box.close() };
})();
