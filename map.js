'use strict';
// 街圖與描圖紙。街圖照資料畫成墨線（位置要準，所以不用生圖）；描圖紙可以攤在街圖上拖、轉，對齊巷子。
// 對不對得上由玩家自己看，遊戲只在很接近時讓紙「貼」住，不說對錯，也不影響過關。
// 資料：map: { size, lanes: [{ pts, w, name, at, turn }], doors: [{ at, side, no }], marks: [{ at, text }] }
//       trace: { on: '街圖的編號', pts, stops: [{ at, text }], start: { x, y, turn } }。座標和街圖同一套，turn 是轉了幾個直角。
globalThis.MistyMap = (() => {
  const NS = 'http://www.w3.org/2000/svg', INK = '#3a2a1c', NEAR = 16;
  const svg = (tag, at = {}, ...kids) => { const n = document.createElementNS(NS, tag); for (const k in at) n.setAttribute(k, at[k]); n.append(...kids); return n; };
  const make = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const button = (text, fn) => { const b = make('button', '', text); b.type = 'button'; b.onclick = fn; return b; };
  const line = pts => 'M' + pts.map(p => p.join(' ')).join('L');
  let serial = 0;   // 同一頁會有好幾張圖，遮罩和濾鏡的名字不能重複
  // 手畫的線不會筆直：讓線條微微晃動
  const wobble = (id, scale) => svg('filter', { id, x: '-5%', y: '-5%', width: '110%', height: '110%' }, svg('feTurbulence', { type: 'fractalNoise', baseFrequency: '.018', numOctaves: 2, seed: 7 }), svg('feDisplacementMap', { in: 'SourceGraphic', scale }));
  // 直排的巷名一個字一個字往下寫
  function label(text, [x, y], { size = 25, fill = INK, down } = {}) {
    const t = svg('text', { x, y, fill, 'font-size': size, 'text-anchor': 'middle', 'dominant-baseline': 'central' }), step = size * 1.12;
    if (!down) t.append(text); else [...text].forEach((c, i) => t.append(svg('tspan', { x, y: y + (i - (text.length - 1) / 2) * step }, c)));
    return t;
  }
  function streets(m) {
    const id = 'm' + ++serial, s = m.size || 600, out = svg('svg', { viewBox: `0 0 ${s} ${s}`, 'aria-hidden': true });
    const path = (l, w, color) => svg('path', { d: line(l.pts), fill: 'none', stroke: color, 'stroke-width': w, 'stroke-linejoin': 'round' });
    const hollow = (name, extra) => svg('mask', { id: id + name, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: s, height: s }, svg('rect', { width: s, height: s, fill: '#fff' }), ...m.lanes.map(l => path(l, l.w + extra, '#000')));
    out.append(svg('defs', {}, hollow('a', 0), hollow('b', 12), wobble(id + 'w', 5),
      svg('pattern', { id: id + 'h', width: 11, height: 11, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(38)' }, svg('path', { d: 'M0 0V11', stroke: INK, 'stroke-width': 1.1, opacity: .3 }))));
    const g = svg('g', { filter: `url(#${id}w)` });
    g.append(svg('rect', { width: s, height: s, fill: `url(#${id}h)`, mask: `url(#${id}b)` }));   // 房屋
    g.append(svg('g', { mask: `url(#${id}a)` }, ...m.lanes.map(l => path(l, l.w + 6, INK))));   // 巷子兩邊的牆
    const DOOR = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };   // side 是門開在巷子的哪一邊
    for (const d of m.doors || []) {
      const [dx, dy] = DOOR[d.side], [x, y] = d.at;
      g.append(svg('path', { d: `M${x - dy * 13} ${y - dx * 13}L${x + dy * 13} ${y + dx * 13}`, stroke: '#ead9b2', 'stroke-width': 7 }), svg('path', { d: `M${x - dy * 13 - dx * 5} ${y - dx * 13 - dy * 5}v${dx ? 0 : 10}h${dx ? 10 : 0}M${x + dy * 13 - dx * 5} ${y + dx * 13 - dy * 5}v${dx ? 0 : 10}h${dx ? 10 : 0}`, stroke: INK, 'stroke-width': 3 }));
    }
    out.append(g);
    const plate = (n, w, h, [x, y]) => out.append(svg('rect', { x: x - w / 2, y: y - h / 2, width: w, height: h, rx: 3, fill: '#ead9b2', opacity: .9 }), n);   // 門牌墊一塊素底，字才不會和斜線打架
    for (const l of m.lanes) if (l.name) { const [a, b] = l.pts; out.append(label(l.name, l.at || [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], { down: l.turn ?? Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]) })); }
    for (const d of m.doors || []) if (d.no) { const [dx, dy] = DOOR[d.side], at = [d.at[0] + dx * 40, d.at[1] + dy * 36]; plate(label(d.no, at, { size: 24, fill: '#7d2716' }), 14 + 24 * d.no.length, 28, at); }
    for (const k of m.marks || []) plate(label(k.text, k.at, { size: 24 }), 12 + 24 * k.text.length, 32, k.at);
    return out;
  }
  function route(t, s) {
    const id = 't' + ++serial, out = svg('svg', { viewBox: `0 0 ${s} ${s}`, 'aria-hidden': true }), PEN = '#20407c';
    out.append(svg('defs', {}, wobble(id, 6)), svg('path', { d: line(t.pts), fill: 'none', stroke: PEN, 'stroke-width': 5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': '15 10', filter: `url(#${id})` }));
    for (const p of t.stops || []) out.append(svg('circle', { cx: p.at[0], cy: p.at[1], r: 15, fill: '#f3ecd6', stroke: PEN, 'stroke-width': 3.5 }), label(p.text, p.at, { size: 21, fill: PEN }));
    return out;
  }
  const sheetOf = d => { const f = make('div', d.trace ? 'chart film' : 'chart'); f.append(d.trace ? route(d.trace, d.trace.size || 600) : streets(d.map)); return f; };
  const has = d => Boolean(d.map || d.trace);

  /* ---------- 桌上 ---------- */
  // held 是手上所有證物 { 編號: 證物 }，街圖和描圖紙都在手上才能疊
  function sheet(id, held) {
    const doc = held()[id], n = make('div', 'album maps'), print = make('button', 'print flat'), bar = make('div', 'tools'), text = make('details'), pair = () => {
      const h = held(), t = doc.trace ? id : Object.keys(h).find(k => h[k].trace?.on === id), m = doc.trace ? doc.trace.on : id;
      return h[m] && t ? [h[m], h[t], t] : null;
    };
    const go = () => { const p = pair(); show(p ? p[0] : doc, p?.[1], p?.[2]); };
    print.type = 'button'; print.append(sheetOf(doc)); print.setAttribute('aria-label', `攤開看：${doc.title}`); print.onclick = go;
    bar.append(button(pair() ? (doc.trace ? '疊到街圖上' : '疊上描圖紙') : '攤開看', go));
    text.append(make('summary', '', '看不清楚，讀文字'));
    for (const b of doc.body) if (typeof b === 'string' || b.photo) text.append(make('p', '', b.photo || b));
    n.append(print, bar, ...doc.body.filter(b => b.hand).map(b => make('p', 'hand', b.hand)), text);
    return n;
  }

  /* ---------- 攤開、疊圖 ---------- */
  const laid = new Map();   // 每張描圖紙上次擺在哪裡；關掉再開還在原位
  let box, stage, bar;
  function show(doc, over, key) {
    if (!box) { box = make('dialog'); box.id = 'table'; box.setAttribute('aria-label', '攤開街圖'); stage = make('div', 'stage'); bar = make('div', 'tools'); box.append(stage, bar); document.body.append(box); }
    const base = sheetOf(doc), size = doc.map?.size || 600; stage.replaceChildren(base); bar.replaceChildren();
    if (over) {
      const film = sheetOf(over), at = laid.get(key) || { x: 0, y: 0, turn: 0, ...over.trace.start }; laid.set(key, at);
      const place = () => { film.style.transform = `translate(${at.x / size * 100}%,${at.y / size * 100}%) rotate(${at.turn * 90}deg)`; };
      const settle = () => { if (((at.turn % 4) + 4) % 4 === 0 && Math.hypot(at.x, at.y) < NEAR) at.x = at.y = 0; place(); };
      let hold = null;   // 正在拖的那根手指；第二根手指碰到不算
      const far = size * .8, keep = v => Math.min(far, Math.max(-far, v));   // 再怎麼拖、怎麼按方向鍵，都留一角在畫面裡
      const drag = e => { if (!base.offsetWidth) return; const k = size / base.offsetWidth; at.x = keep(hold.x + (e.clientX - hold.px) * k); at.y = keep(hold.y + (e.clientY - hold.py) * k); place(); };
      const drop = e => { if (hold?.id !== e.pointerId) return; if (e.type === 'pointerup') drag(e); hold = null; film.classList.remove('held'); settle(); };
      film.onpointerdown = e => { if (hold) return; hold = { id: e.pointerId, px: e.clientX, py: e.clientY, x: at.x, y: at.y }; film.classList.add('held'); try { film.setPointerCapture(e.pointerId); } catch { /* 舊瀏覽器沒有也能拖 */ } };
      film.onpointermove = e => { if (hold?.id === e.pointerId) drag(e); };
      film.onpointerup = film.onpointercancel = film.onlostpointercapture = drop;
      film.tabIndex = 0; film.setAttribute('role', 'group'); film.setAttribute('aria-label', '描圖紙，用方向鍵移動');
      film.onkeydown = e => { const d = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key]; if (!d) return; e.preventDefault(); at.x = keep(at.x + d[0]); at.y = keep(at.y + d[1]); settle(); };
      const lift = button('拿開描圖紙', () => { film.hidden = !film.hidden; lift.textContent = film.hidden ? '放回描圖紙' : '拿開描圖紙'; });
      place(); base.append(film);
      bar.append(button('轉個方向', () => { at.turn += 1; settle(); }), lift);
    }
    bar.append(button('放回桌上', () => box.close()));
    box.showModal();
  }
  return { has, sheet, close: () => { laid.clear(); if (box?.open) box.close(); } };
})();
