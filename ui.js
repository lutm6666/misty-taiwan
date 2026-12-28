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

/* ---------- 聲音（sound.js；錄音在 foley.js 和 rain.js，封面出現後才載入） ---------- */
const LOUD = [['聲音大', 1], ['聲音小', .4], ['聲音關', 0]];
let audio, master, near, hall, rainBus, rain, loud = store.get('mute') === true ? 2 : store.get('loud') ?? 0;
function sound() {
  if (!audio) {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    master = audio.createGain(); master.gain.value = LOUD[loud][1];
    master.connect(MistySound.soft(audio, audio.destination));
    buses(); foley();
    rainBus = audio.createGain(); rainBus.gain.value = 0; rainBus.connect(master);
  }
  audio.resume();
  return audio;
}
// 桌上的聲音直接出來；只有殘響從空屋子傳來
function buses() { near = audio.createGain(); near.connect(master); hall = MistySound.room(audio, near, .35); }
// 錄音還沒就緒就要敲門時先記著，好了再敲，才不會漏掉。載入失敗也放行，畫面照樣會震
let ready = false, waiting = null;
function settle() { ready = true; const go = waiting; waiting = null; go?.(); }
function foley() { if (audio && globalThis.MISTY_FOLEY) MistySound.load(audio).then(settle); }
function play(name, delay = 0) {
  if (!LOUD[loud][1]) return;
  try { const a = sound(); MistySound.hit(a, name === 'breath' ? hall : near, name, a.currentTime + .03 + delay); } catch { /* 沒有聲音也能玩 */ }
}
// 排好但還沒發生的震動與聲音；離開或重來時要一起取消
let timers = [];
const later = (fn, ms) => timers.push(setTimeout(fn, ms));
function quiet() {
  timers.forEach(clearTimeout); timers = []; waiting = null;
  $('#game').classList.remove('thud');
  if (near) { near.disconnect(); buses(); }
}
const RAIN = .55;
function raining(on) {
  try {
    if (!on) { raining.wanted = false; rain?.stop(); rain = null; return; }
    raining.wanted = true;
    if (rain || !LOUD[loud][1] || !globalThis.MISTY_RAIN) return;   // 錄音還沒載完，載完會再叫一次
    const a = sound(), t = a.currentTime;
    const mine = rain = MistySound.rain(a, rainBus);
    mine.ready.catch(() => { mine.stop(); if (rain === mine) rain = null; });   // 只收掉自己這一次，別動到新開的案子
    rainBus.gain.cancelScheduledValues(t); rainBus.gain.setValueAtTime(0, t); rainBus.gain.linearRampToValueAtTime(RAIN, t + 2);
  } catch { rain = null; }
}
// 重要的聲音出來時，雨先退開
function hush(sec) {
  if (!rain) return;
  const g = rainBus.gain, t = audio.currentTime;
  g.cancelScheduledValues(t); g.setTargetAtTime(RAIN * .22, t, .08); g.setTargetAtTime(RAIN, t + sec, .7);
}
function knock(times) {
  if (!ready && LOUD[loud][1]) {
    waiting = () => knock(times);
    try { sound(); } catch { settle(); }
    return;
  }
  const box = $('#game');
  for (const t of times) later(() => { box.classList.remove('thud'); void box.offsetWidth; box.classList.add('thud'); }, 200 + t * 1000);
  later(() => box.classList.remove('thud'), 850 + times.at(-1) * 1000);
  hush(times.at(-1) + 1.2);
  for (const t of times) play('knock', .17 + t);
}
document.addEventListener('visibilitychange', () => { if (audio) document.hidden ? audio.suspend() : audio.resume(); });

/* ---------- 封面 ---------- */
function cover() {
  MistyPhoto.close(); $('#people').close(); quiet(); raining(false);
  $('#game').hidden = true; $('#cover').hidden = false;
  $('#cases').replaceChildren(...Object.values(MISTY).map(s => {
    const saved = store.get(s.id), b = el('button', saved?.end ? 'shut' : '');
    b.append(el('b', '', s.title), el('small', '', saved && !saved.end ? '查到一半，繼續' : s.place));
    b.onclick = () => open(s);
    return b;
  }));
}
function open(story) {
  quiet();
  game = MistyEngine.create(story, store.get(story.id));
  form = null; seen = new Set(store.get(story.id + ':seen') || game.state.docs); page = game.state.docs[0] ?? null;
  $('#cover').hidden = true; $('#game').hidden = false;
  $('#title').replaceChildren(story.title, el('small', '', story.place));
  $('#notes').value = store.get(story.id + ':notes') || '';
  speaker = null; $('#log').replaceChildren(); tab('talk'); setMode('visit'); draw(game.state.log, false); save();
  raining(true);
}
const save = () => { store.set(game.story.id, game.state); store.set(game.story.id + ':seen', [...seen]); };

/* ---------- 手記 ---------- */
let speaker = null;   // 同一個人連著說話，只放一次頭像
function row(e) {
  const again = e.who && e.who === speaker;
  speaker = e.who || null;
  if (e.doc) {
    const name = game.story.docs[e.doc]?.title ?? '', b = el('button', 'got', name);
    b.append(el('small', '', '攤開 ›')); b.setAttribute('aria-label', `收進${name}，攤開看`);
    b.onclick = () => { page = e.doc; tab('desk'); top0(); };
    return b;
  }
  if (e.guide) {   // 練習案的查訪教學；點例子會填進輸入框，要不要送出由玩家決定
    const g = el('div', 'guide'), list = el('div');
    for (const [kind, name] of e.guide) {
      const b = el('button', '', name); b.prepend(el('small', '', kind));
      b.onclick = () => { setMode('visit'); $('#text').value = name; $('#text').focus(); };
      list.append(b);
    }
    g.append(el('b', '', '查訪可以查什麼'), list, el('p', '', e.text));
    return g;
  }
  if (e.knock) {   // 擬聲字一定看得到；聲音只是輔助，點一下可以重聽
    const b = el('button', 'knock', e.text);
    b.title = '再聽一次'; b.onclick = () => knock(e.knock);
    return b;
  }
  const p = el('p', e.me ? 'me' : e.hint ? 'hint' : e.echo ? 'echo' : e.who ? 'say' : '');
  if (e.me) { const m = el('small', '', e.mode[0]); m.setAttribute('aria-label', e.mode); p.append(m); }
  if (e.hint) p.append(el('small', '', `提示 ${e.hint}／${e.of}`));
  if (e.who && !again) {
    const face = game.story.cast[e.who], pic = MistyArt.portrait(face);
    pic.title = '看人物介紹'; pic.onclick = () => album(true, face);
    p.classList.add('first'); p.append(pic, el('b', '', e.who));
  }
  p.append(e.who ? `「${e.text}」` : e.text);
  return p;
}
function draw(list, animate = true) {
  const log = $('#log'), rows = list.map(row), at = i => Math.min(i * .4, 2.4);
  rows.forEach((n, i) => { if (animate) n.style.animationDelay = at(i) + 's'; else n.style.animation = 'none'; });
  log.append(...rows);
  if (animate) list.forEach((e, i) => {
    if (e.knock) later(() => knock(e.knock), at(i) * 1000);
    if (e.doc) play('paper', at(i));
    if (e.echo) { hush(at(i) + 3); play('breath', at(i)); }
  });
  if (game.state.end && !log.querySelector('.end')) {
    const n = game.hintsUsed(), end = el('div', 'end');
    end.append(el('b', '', '結案'), n ? `這一案用了 ${n} 次提示。` : '這一案沒有用提示。');
    log.append(end);
    if (animate) play('stamp', 1.95);
  }
  desk(); ask(); who();
  // 停在這次新內容的開頭，長一點的回應才不會被捲過頭
  if (animate && rows.length) log.scrollTop = rows[0].offsetTop - log.offsetTop - 12; else log.scrollTop = log.querySelector('.me') ? log.scrollHeight : 0;   // 剛開案就從頭讀
}

/* ---------- 證物：一次一件，點頁籤或按箭頭切換 ---------- */
const isReport = () => game.current()?.type === 'report';
const pages = () => [...(isReport() ? [REPORT] : []), ...game.state.docs];
const top0 = () => { $('#desk').scrollTop = $('#bench').scrollTop = 0; };
function show(id) { if (id !== page) play('paper'); page = id; desk(); top0(); }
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
  if (!page) { const f = el('div', 'folder'); f.append(el('b', '', game.story.title), el('p', '', '還沒有證物。先去查訪。')); sheet.replaceChildren(f); }
  else if (page === REPORT) { if (sheet.firstChild !== form) sheet.replaceChildren(form); }
  else if (sheet.firstChild?.dataset.doc !== game.story.id + '/' + page) sheet.replaceChildren(paper(page));
  const i = list.indexOf(page), [prev, next] = $$('#pager button');
  $('#pager').hidden = list.length < 2; $('#pager span').textContent = `${i + 1}／${list.length}`;
  prev.disabled = i <= 0; next.disabled = i >= list.length - 1;
  const fresh = game.state.docs.filter(id => !seen.has(id)).length;
  $('#deskTab').textContent = `證物 ${game.state.docs.length}${fresh ? `・新 ${fresh}` : ''}`;
  $('#deskTab').className = fresh ? 'new' : '';
}

const SKIN = { 帳冊: 'ledger', 表格: 'ledger', 抄本: 'ledger', 單據: 'slip', 字條: 'note', 紙片: 'scrap' };
function paper(id) {
  const d = game.story.docs[id], pic = MistyPhoto.has(d), n = el('article', `paper ${pic ? 'black' : d.art ? 'object' : SKIN[d.kind] || 'note'}${d.cut ? ' cut' : ''}`), h = el('h3', '', d.title);
  n.dataset.doc = game.story.id + '/' + id;
  h.append(el('small', '', d.kind)); n.append(h);
  if (d.art) n.append(MistyArt.object(d.art));
  if (d.kind === '紙片') { const t = el('div', 'tri'), i = el('div'); i.append(MistyArt.plum()); t.append(i); n.append(t); }
  if (d.cut) n.append(MistyArt.plum());
  if (pic) n.append(MistyPhoto.sheet(d, () => game.state.docs.map(i => game.story.docs[i]).filter(MistyPhoto.has)));
  else for (const b of d.body) {
    if (typeof b === 'string') n.append(el('p', '', b));
    else if (b.seal) n.append(MistyArt.crackedSeal());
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

/* ---------- 人物冊：只列見過的人，查到哪裡寫到哪裡 ---------- */
const known = (story, g) => g.people(MISTY_PEOPLE[story.id]);
const amount = list => list.reduce((n, p) => n + 1 + p.facts.length, 0);
function card(p) {
  const n = el('article', 'person'), say = el('div'), h = el('h3', '', p.name);
  n.dataset.face = p.face || '';
  h.append(el('small', '', p.role));
  say.append(h, ...p.facts.map(f => el('p', '', f)));
  n.append(p.face ? MistyArt.portrait(p.face) : el('span', 'face', '沒有相片'), say);
  return n;
}
function album(only, face) {
  const list = only ? [game.story] : Object.values(MISTY).filter(s => store.get(s.id)), out = [card(MISTY_PEOPLE.me)];
  for (const s of list) {
    if (!only) out.push(el('h4', '', s.title));
    out.push(...known(s, only ? game : MistyEngine.create(s, store.get(s.id))).map(card));
  }
  $('#cast').replaceChildren(...out);
  play('paper'); $('#people').showModal(); $('#cast').scrollTop = 0;
  if (only) { store.set(game.story.id + ':met', amount(known(game.story, game))); who(); }
  if (face) $(`#cast [data-face="${face}"]`)?.scrollIntoView({ block: 'center' });
}
function who() {   // 有新的人或新的介紹，按鈕會亮
  const fresh = amount(known(game.story, game)) > (store.get(game.story.id + ':met') || 0);
  for (const b of [$('#who'), $('#whoTab')]) { b.textContent = fresh ? '人物・新' : '人物'; b.classList.toggle('new', fresh); }
}

/* ---------- 提問與輸入 ---------- */
function ask() {
  const q = game.current(), closed = !q || Boolean(q.by) || isReport(), answer = $('[data-mode=answer]');
  $('#question').hidden = !q; $('#ask').hidden = game.state.end;
  if (q) $('#question span').textContent = q.ask;
  $('#hint').textContent = isReport() ? '攤開謄清本' : '提示';
  answer.disabled = closed;
  setMode(closed ? 'visit' : mode);
}
function setMode(m) {
  mode = m; $('#ask').dataset.ask = m;
  $('#entry button').textContent = m === 'visit' ? '去查' : '寫下';
  $$('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m));
  $('#text').placeholder = m === 'visit' ? '人物、地方或物品' : game?.current()?.type === 'date' ? '寫下日期' : '寫下你的答案';
}
function tab(t) {
  $('#game').dataset.tab = t;
  $$('#tabs [data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === t));
  desk();
}
$('#entry').onsubmit = e => {
  e.preventDefault();
  const v = $('#text').value; if (!v.trim()) return;
  const before = game.state.docs.length, out = game[mode](v);
  $('#text').value = ''; save(); play('pen');
  if (game.state.docs.length > before) page = game.state.docs[before];   // 自動攤開剛拿到的第一件
  if (isReport() && !form) page = REPORT;
  tab('talk'); draw(out);
};
// 注音選字時按 Enter 不算送出（Safari 會漏報 isComposing，所以多看 keyCode）
$('#text').onkeydown = e => { if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) e.preventDefault(); };
$('#hint').onclick = () => {
  if (isReport()) { page = REPORT; tab('desk'); top0(); return; }
  const out = game.hint(); save(); tab('talk'); draw(out);
};
$('#notes').oninput = e => store.set(game.story.id + ':notes', e.target.value);
const soundLabel = () => { $('#sound').textContent = LOUD[loud][0]; };
$('#sound').onclick = () => {
  loud = (loud + 1) % LOUD.length; store.set('loud', loud); store.del('mute'); soundLabel();
  if (master) master.gain.setTargetAtTime(LOUD[loud][1], audio.currentTime, .05);
  raining(true);
};
soundLabel();
$('#leave').onclick = cover;
$('#restart').onclick = () => { if (confirm('要從頭開始這一案嗎？進度會清掉，便條會留著。')) { store.del(game.story.id); store.del(game.story.id + ':seen'); store.del(game.story.id + ':met'); open(game.story); } };
$$('[data-mode]').forEach(b => b.onclick = () => { setMode(b.dataset.mode); $('#text').focus(); });
$('#who').onclick = $('#whoTab').onclick = () => album(true);
$('#album').onclick = () => album(false);
$('#peopleClose').onclick = () => $('#people').close();
$('#people').onclick = e => { if (e.target === $('#people')) $('#people').close(); };   // 點旁邊也能闔上
$$('#tabs [data-tab]').forEach(b => b.onclick = () => tab(b.dataset.tab));
$$('#pager button').forEach((b, i) => b.onclick = () => turn(i ? 1 : -1));
narrow.addEventListener('change', () => { if (!$('#game').hidden) desk(); });
// iPhone 鍵盤彈出時，把畫面縮到鍵盤上方
const fit = () => { document.documentElement.style.setProperty('--h', visualViewport.height + 'px'); scrollTo(0, 0); };
if (window.visualViewport) { visualViewport.addEventListener('resize', fit); fit(); }
cover();
for (const [src, then] of [['foley.js', foley], ['rain.js', () => { if (raining.wanted) raining(true); }]]) { const s = el('script'); s.src = asset(src); s.onload = then; if (then === foley) s.onerror = settle; document.body.append(s); }
