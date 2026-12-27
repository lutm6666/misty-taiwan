'use strict';
const $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
// 存檔放不進去（例如無痕模式）時照樣能玩，只是不會記住
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('misty2:' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('misty2:' + k, JSON.stringify(v)); } catch { /* 不影響遊玩 */ } },
  del(k) { try { localStorage.removeItem('misty2:' + k); } catch { /* 同上 */ } },
};
const REPORT = '#report';
let game, mode = 'visit', page = null, form = null, seen = new Set();
const narrow = matchMedia('(max-width:860px)');

/* ---------- 聲音：全部現場合成，沒有音檔 ---------- */
let audio, rain, isMuted = Boolean(store.get('mute'));
function sound() { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); return audio; }
function raining(on) {
  try {
    if (!on || isMuted) { rain?.stop(); rain = null; return; }
    if (rain) return;
    const a = sound(), len = a.sampleRate * 4, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    rain = a.createBufferSource(); rain.buffer = buf; rain.loop = true;
    const low = a.createBiquadFilter(), high = a.createBiquadFilter(), g = a.createGain();
    low.type = 'lowpass'; low.frequency.value = 1500; high.type = 'highpass'; high.frequency.value = 260;
    g.gain.setValueAtTime(0, a.currentTime); g.gain.linearRampToValueAtTime(.05, a.currentTime + 2.5);
    rain.connect(low).connect(high).connect(g).connect(a.destination); rain.start();
  } catch { rain = null; }
}
function knock(times) {
  const box = $('#game');
  for (const t of times) setTimeout(() => { box.classList.remove('thud'); void box.offsetWidth; box.classList.add('thud'); }, 60 + t * 1000);
  setTimeout(() => box.classList.remove('thud'), 700 + times.at(-1) * 1000);
  if (isMuted) return;
  try {
    const a = sound();
    for (const t of times) for (const [hz, vol, len] of [[118, .9, .16], [243, .35, .07], [610, .12, .03]]) {
      const o = a.createOscillator(), g = a.createGain(), at = a.currentTime + .06 + t;
      o.frequency.setValueAtTime(hz * 1.25, at); o.frequency.exponentialRampToValueAtTime(hz, at + .03);
      g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.001, at + len);
      o.connect(g).connect(a.destination); o.start(at); o.stop(at + len);
    }
  } catch { /* 沒有聲音也能玩 */ }
}
document.addEventListener('visibilitychange', () => { if (audio) document.hidden ? audio.suspend() : audio.resume(); });

/* ---------- 封面 ---------- */
function cover() {
  raining(false);
  $('#game').hidden = true; $('#cover').hidden = false;
  $('#cases').replaceChildren(...Object.values(MISTY).map(s => {
    const saved = store.get(s.id), b = el('button', saved?.end ? 'shut' : '');
    b.append(el('b', '', s.title), el('small', '', saved && !saved.end ? '查到一半，繼續' : s.place));
    b.onclick = () => open(s);
    return b;
  }));
}
function open(story) {
  game = MistyEngine.create(story, store.get(story.id));
  form = null; seen = new Set(store.get(story.id + ':seen') || game.state.docs); page = game.state.docs[0] ?? null;
  $('#cover').hidden = true; $('#game').hidden = false;
  $('#title').replaceChildren(story.title, el('small', '', story.place));
  $('#notes').value = store.get(story.id + ':notes') || '';
  $('#log').replaceChildren(); tab('talk'); setMode('visit'); draw(game.state.log, false); save();
  raining(true);
}
const save = () => { store.set(game.story.id, game.state); store.set(game.story.id + ':seen', [...seen]); };

/* ---------- 手記 ---------- */
function row(e) {
  if (e.doc) {
    const b = el('button', 'got', `收進：${game.story.docs[e.doc]?.title ?? ''}`);
    b.onclick = () => { page = e.doc; tab('desk'); $('#desk').scrollTop = 0; };
    return b;
  }
  if (e.knock) {   // 擬聲字一定看得到；聲音只是輔助，點一下可以重聽
    const b = el('button', 'knock', e.text);
    b.title = '再聽一次'; b.onclick = () => knock(e.knock);
    return b;
  }
  const p = el('p', e.me ? 'me' : e.hint ? 'hint' : e.echo ? 'echo' : '');
  if (e.me) { const m = el('small', '', e.mode[0]); m.setAttribute('aria-label', e.mode); p.append(m); }
  if (e.hint) p.append(el('small', '', `提示 ${e.hint}／${e.of}`));
  if (e.who) p.append(el('b', '', e.who));
  p.append(e.who ? `「${e.text}」` : e.text);
  return p;
}
function draw(list, animate = true) {
  const log = $('#log'), rows = list.map(row), at = i => Math.min(i * .4, 2.4);
  rows.forEach((n, i) => { if (animate) n.style.animationDelay = at(i) + 's'; else n.style.animation = 'none'; });
  log.append(...rows);
  if (animate) list.forEach((e, i) => { if (e.knock) setTimeout(() => knock(e.knock), at(i) * 1000); });
  if (game.state.end && !log.querySelector('.end')) {
    const n = game.hintsUsed(), end = el('div', 'end');
    end.append(el('b', '', '結案'), n ? `這一案用了 ${n} 次提示。` : '這一案沒有用提示。');
    log.append(end);
  }
  desk(); ask();
  // 停在這次新內容的開頭，長一點的回應才不會被捲過頭
  if (animate && rows.length) log.scrollTop = rows[0].offsetTop - log.offsetTop - 12; else log.scrollTop = log.scrollHeight;
}

/* ---------- 證物：一次一件，點頁籤、按箭頭或左右滑切換 ---------- */
const isReport = () => game.current()?.type === 'report';
const pages = () => [...(isReport() ? [REPORT] : []), ...game.state.docs];
function show(id) { page = id; desk(); $('#desk').scrollTop = 0; }
function turn(step) { const p = pages(), next = p[p.indexOf(page) + step]; if (next) show(next); }
function desk() {
  const list = pages(), sheet = $('#sheet'), bar = $('#index');
  if (!isReport()) form = null; else form ||= report(game.current());   // 換頁時留住已經填的字
  if (!list.includes(page)) page = list[0] ?? null;
  if (page && (!narrow.matches || $('#game').dataset.tab === 'desk')) { seen.add(page); save(); }
  bar.replaceChildren(...list.map(id => {
    const b = el('button', seen.has(id) || id === REPORT ? '' : 'new', id === REPORT ? game.current().title : game.story.docs[id].title);
    b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', id === page);
    b.onclick = () => show(id);
    return b;
  }));
  const now = bar.querySelector('[aria-selected=true]');
  if (now) bar.scrollLeft = now.offsetLeft - (bar.clientWidth - now.offsetWidth) / 2;
  if (!page) sheet.replaceChildren();
  else if (page === REPORT) { if (sheet.firstChild !== form) sheet.replaceChildren(form); }
  else if (sheet.firstChild?.dataset.doc !== game.story.id + '/' + page) sheet.replaceChildren(paper(page));
  const i = list.indexOf(page), [prev, next] = $$('#pager button');
  $('#pager').hidden = list.length < 2; $('#pager span').textContent = `${i + 1}／${list.length}`;
  prev.disabled = i <= 0; next.disabled = i >= list.length - 1;
  const fresh = game.state.docs.filter(id => !seen.has(id)).length;
  $('#deskTab').textContent = `證物 ${game.state.docs.length}${fresh ? `・新 ${fresh}` : ''}`;
  $('#deskTab').className = fresh ? 'new' : '';
}

/* 畫出來的證物。重要細節一律另外寫成文字，看不到圖也能解。 */
const svg = (w, h, body, label) => { const t = el('template'); t.innerHTML = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${body}</svg>`; return t.content.firstChild; };
function plum() {
  const petals = [0, 72, 144, 216, 288].map(a => `<circle cx="51" cy="27" r="15.5" transform="rotate(${a} 51 51)"/><path d="M51 45V25" transform="rotate(${a} 51 51)"/>`).join('');
  const s = svg(102, 102, `<g fill="rgba(98,52,128,.3)" stroke="#62347f" stroke-width="2.6">${petals}<circle cx="51" cy="51" r="6" fill="#62347f"/></g>`, '紫色梅花印');
  s.classList.add('plum');
  return s;
}
function crackedSeal() {   // 外框缺左上角，裂紋穿過「琴」
  const t = (x, y, c) => `<text x="${x}" y="${y}" font-size="37" text-anchor="middle" fill="#a3301c" font-family="Cactus Classical Serif,Songti TC,PMingLiU,serif">${c}</text>`;
  const s = svg(104, 104, `<g transform="rotate(-3 52 52)" opacity=".88"><path d="M27 7H97V97H7V28" fill="rgba(163,48,28,.09)" stroke="#a3301c" stroke-width="4.5"/>${t(73, 46, '許')}${t(73, 87, '月')}${t(30, 52, '琴')}${t(30, 89, '印')}<path d="M5 22L19 33L24 41L37 45L41 56L50 61" fill="none" stroke="#e2cf9c" stroke-width="3.4"/></g>`, '許月琴的印，缺左上角，有裂紋');
  s.classList.add('seal');
  return s;
}
const ART = {
  key: () => svg(230, 100, '<defs><linearGradient id="k" x2="0" y2="1"><stop stop-color="#f0cf86"/><stop offset=".5" stop-color="#a8762f"/><stop offset="1" stop-color="#5d3c12"/></linearGradient></defs><g fill="url(#k)" stroke="#3c260b" stroke-width="1.5"><path fill-rule="evenodd" d="M50 50C44 22 8 20 8 50S44 78 50 50ZM36 50C33 37 20 38 20 50S33 63 36 50Z"/><path fill-rule="evenodd" d="M54 50C60 22 96 20 96 50S60 78 54 50ZM68 50C71 37 84 38 84 50S71 63 68 50Z"/><rect x="46" y="40" width="13" height="20" rx="3"/><path d="M59 45H176V40H205V60H176V55H59Z"/><rect x="196" y="45" width="9" height="10" fill="#2b1a08"/></g>', '銅製上鍊鑰匙'),
  thimble: () => svg(120, 130, `<defs><linearGradient id="t"><stop stop-color="#5f6468"/><stop offset=".3" stop-color="#f1f1ea"/><stop offset=".6" stop-color="#9a9c9b"/><stop offset="1" stop-color="#3b3d40"/></linearGradient></defs><g stroke="#2a2b2d" stroke-width="1.5"><path d="M36 30C38 10 82 10 84 30L97 106H23Z" fill="url(#t)"/><path d="M20 104H100V115C82 124 38 124 20 115Z" fill="url(#t)"/></g><g fill="rgba(20,22,24,.5)">${Array.from({ length: 6 }, (_, r) => Array.from({ length: 6 }, (_, c) => `<circle cx="${60 + (c - 2.5) * (8 + r * 1.3) + (r % 2 ? 2 : -2)}" cy="${28 + r * 11}" r="1.9"/>`).join('')).join('')}</g>`, '銀頂針'),
};
const SKIN = { 帳冊: 'ledger', 表格: 'ledger', 抄本: 'ledger', 單據: 'slip', 字條: 'note', 紙片: 'scrap' };
function paper(id) {
  const d = game.story.docs[id], n = el('article', `paper ${d.art ? 'object' : SKIN[d.kind] || 'note'}${d.cut ? ' cut' : ''}`), h = el('h3', '', d.title);
  n.dataset.doc = game.story.id + '/' + id;
  h.append(el('small', '', d.kind)); n.append(h);
  if (d.art) n.append(ART[d.art]());
  if (d.kind === '紙片') { const t = el('div', 'tri'), i = el('div'); i.append(plum()); t.append(i); n.append(t); }
  if (d.cut) n.append(plum());
  for (const b of d.body) {
    if (typeof b === 'string') n.append(el('p', '', b));
    else if (b.seal) n.append(crackedSeal());
    else if (b.table) {
      const t = el('table');
      for (const r of b.table) { const tr = t.insertRow(); for (const c of r) { const td = tr.insertCell(); if (typeof c === 'string') td.textContent = c; else { td.className = 'late'; td.textContent = c.late; } } }
      n.append(t);
    } else { const k = ['hand', 'stamp', 'photo'].find(k => b[k]); if (k) n.append(el('p', k, b[k])); }
  }
  if (d.echo !== undefined) {
    const b = el('button', '', '閉上眼，聽');
    b.onclick = () => { const out = game.listen(id); save(); tab('talk'); draw(out); };
    n.append(b);
  }
  return n;
}
function report(q) {
  const f = el('form', 'paper'), dl = el('dl');
  f.id = 'report'; f.autocomplete = 'off';
  for (const x of q.fields) {
    const dd = el('dd');
    if (x.blank) { const i = el('input'); i.name = x.label; i.maxLength = 30; i.setAttribute('aria-label', x.label); dd.append(i); } else dd.textContent = x.value;
    dl.append(el('dt', '', x.label), dd);
  }
  f.append(el('h3', '', q.title), dl, el('small', '', q.small), el('button', '', '封緘'));
  f.onsubmit = e => { e.preventDefault(); const out = game.seal(Object.fromEntries(new FormData(f))); save(); tab('talk'); draw(out); };
  return f;
}

/* ---------- 提問與輸入 ---------- */
function ask() {
  const q = game.current(), closed = !q || Boolean(q.by) || isReport(), answer = $('[data-mode=answer]');
  $('#question').hidden = !q; $('#mode').hidden = $('#entry').hidden = game.state.end;
  if (q) $('#question span').textContent = q.ask;
  $('#hint').textContent = isReport() ? '攤開謄清本' : '提示';
  answer.disabled = closed;
  setMode(closed ? 'visit' : mode);
}
function setMode(m) {
  mode = m;
  $$('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m));
  $('#text').placeholder = m === 'visit' ? '想查誰、去哪裡？' : game?.current()?.type === 'date' ? '寫下日期' : '寫下你的答案';
}
function tab(t) {
  $('#game').dataset.tab = t;
  $$('#tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === t));
  desk();
}
$('#entry').onsubmit = e => {
  e.preventDefault();
  const v = $('#text').value; if (!v.trim()) return;
  const before = game.state.docs.length, out = game[mode](v);
  $('#text').value = ''; save();
  if (game.state.docs.length > before) page = game.state.docs[before];   // 自動攤開剛拿到的第一件
  if (isReport() && !form) page = REPORT;
  tab('talk'); draw(out);
};
// 注音選字時按 Enter 不算送出（Safari 會漏報 isComposing，所以多看 keyCode）
$('#text').onkeydown = e => { if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) e.preventDefault(); };
$('#hint').onclick = () => {
  if (isReport()) { page = REPORT; tab('desk'); $('#desk').scrollTop = 0; return; }
  const out = game.hint(); save(); tab('talk'); draw(out);
};
$('#notes').oninput = e => store.set(game.story.id + ':notes', e.target.value);
const soundLabel = () => { $('#sound').textContent = isMuted ? '聲音關' : '聲音開'; };
$('#sound').onclick = () => { isMuted = !isMuted; store.set('mute', isMuted); soundLabel(); raining(true); };
soundLabel();
$('#leave').onclick = cover;
$('#restart').onclick = () => { if (confirm('要從頭開始這一案嗎？進度會清掉，便條會留著。')) { store.del(game.story.id); store.del(game.story.id + ':seen'); open(game.story); } };
$$('[data-mode]').forEach(b => b.onclick = () => { setMode(b.dataset.mode); $('#text').focus(); });
$$('#tabs button').forEach(b => b.onclick = () => tab(b.dataset.tab));
$$('#pager button').forEach((b, i) => b.onclick = () => turn(i ? 1 : -1));
let from = null;
$('#sheet').addEventListener('touchstart', e => { from = e.touches.length === 1 && !e.target.closest('input') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
$('#sheet').addEventListener('touchend', e => {
  if (!from) return;
  const x = e.changedTouches[0].clientX - from[0], y = e.changedTouches[0].clientY - from[1];
  from = null;
  if (Math.abs(x) > 55 && Math.abs(x) > 2 * Math.abs(y)) turn(x < 0 ? 1 : -1);
}, { passive: true });
narrow.addEventListener('change', () => { if (!$('#game').hidden) desk(); });
// iPhone 鍵盤彈出時，把畫面縮到鍵盤上方
const fit = () => { document.documentElement.style.setProperty('--h', visualViewport.height + 'px'); scrollTo(0, 0); };
if (window.visualViewport) { visualViewport.addEventListener('resize', fit); fit(); }
cover();
