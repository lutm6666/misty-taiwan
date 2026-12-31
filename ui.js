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
let game, page = null, form = null, seen = new Set();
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
  MistyPhoto.close(); globalThis.MistyMap?.close(); $('#people').close(); drop(); quiet(); raining(false);
  $('#game').hidden = true; $('#cover').hidden = false;
  $('#cases').replaceChildren(...Object.values(MISTY).map(s => {
    const saved = store.get(s.id), b = el('button', saved?.end ? 'shut' : '');
    b.append(el('b', '', s.title), el('small', '', saved && !saved.end ? '查到一半，繼續' : s.place));
    b.onclick = () => open(s);
    return b;
  }));
}
function open(story) {
  drop(); quiet();
  const old = store.get(story.id);
  game = MistyEngine.create(story, old);
  given = old ? store.get(story.id + ':asked') ?? game.current()?.id ?? '' : '';   // 舊存檔沒記過這一筆，就照舊把題目擺出來
  form = null; seen = new Set(store.get(story.id + ':seen') || game.state.docs); page = game.state.docs[0] ?? null;
  $('#cover').hidden = true; $('#game').hidden = false;
  $('#title').replaceChildren(story.title, el('small', '', story.place));
  speaker = null; $('#log').replaceChildren(); $('#text').value = ''; asked = null; struck = new Set(solved()); tab('talk'); draw(game.state.log, false); save();
  raining(true);
}
const save = () => { store.set(game.story.id, game.state); store.set(game.story.id + ':seen', [...seen]); store.set(game.story.id + ':asked', given); };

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
  if (e.guide) {   // 序的查訪教學；點例子會填進輸入框，要不要送出由玩家決定
    const g = el('div', 'guide'), list = el('div');
    for (const [kind, name] of e.guide) {
      const b = el('button', '', name); b.prepend(el('small', '', kind));
      b.onclick = () => { $('#text').value = name; $('#text').focus(); };
      list.append(b);
    }
    g.append(el('b', '', '查訪可以查什麼'), list, el('p', '', game.story.guide?.text ?? e.text));   // 舊存檔裡的說明還在講舊按鈕，一律用現在的
    return g;
  }
  if (e.knock) {   // 擬聲字一定看得到；聲音只是輔助，點一下可以重聽
    const b = el('button', 'knock', e.text);
    b.title = '再聽一次'; b.onclick = () => knock(e.knock);
    return b;
  }
  const p = el('p', e.me ? 'me' : e.hint ? 'hint' : e.echo ? 'echo' : e.who ? 'say' : '');
  if (e.me) { const m = el('small', '', e.mode[0]); m.setAttribute('aria-label', e.mode); p.append(m); }
  if (e.hint) p.append(el('small', '', '我想了想'));
  if (e.who && !again) {
    const face = game.story.cast[e.who], pic = MistyArt.portrait(face);
    pic.title = '看人物介紹'; pic.onclick = () => { alone = true; book = 'who'; gather(); album(true, folk.find(p => p.face === face)?.name); };
    p.classList.add('first'); p.append(pic, el('b', '', e.who));
  }
  p.append(e.who ? `「${e.text}」` : e.text.replace(/先切到「回答問題」(再寫)?/, '翻開「待解」便條寫上去'));
  return p;
}
// 結案整理：這一案弄清楚的事一問一答，還沒弄懂的另外列
function recap({ known, open }) {
  const n = el('section', 'recap'), list = el('dl'), left = el('ul');
  for (const [q, a] of known) list.append(el('dt', '', q), el('dd', '', a));
  left.append(...open.map(t => el('li', '', t)));
  n.append(el('h3', '', '這一案，弄清楚的事'), list, el('h3', '', '還沒弄懂'), left);
  return n;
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
  if (animate) noted(); else before = tally();
  if (game.state.end && !log.querySelector('.end')) {
    const n = game.hintsUsed(), end = el('div', 'end');
    end.append(el('b', '', '結案'), n ? `這一案，我停下來想了 ${n} 次。` : '這一案，一路想到底。');
    log.append(end, recap(game.story.recap));
    if (animate) play('stamp', 1.95);
  }
  desk(); ask(); who();
  // 停在這次新內容的開頭，長一點的回應才不會被捲過頭
  if (animate && rows.length) log.scrollTop = rows[0].offsetTop - log.offsetTop - 12; else {   // 剛開案從頭讀；題目還沒出來，回到最後那一段的開頭；不然停在最底
    const mine = [...log.querySelectorAll('.me')].at(-1);
    log.scrollTop = !mine ? 0 : reading() ? mine.offsetTop - log.offsetTop - 12 : log.scrollHeight;
  }
  expect(animate ? list : list.slice(list.findLastIndex(e => e.me) + 1), animate ? at(rows.length) * 1000 : 0);
}

/* ---------- 證物：一次一件，點頁籤或按箭頭切換 ---------- */
const isReport = () => !reading() && game.current()?.type === 'report';
const pages = () => [...(isReport() ? [REPORT] : []), ...game.state.docs];
const top0 = () => { $('#desk').scrollTop = $('#bench').scrollTop = 0; };
function show(id) { if (id !== page) play('paper'); page = id; desk(); top0(); }
function flip(step) { const p = pages(), next = p[p.indexOf(page) + step]; if (next) show(next); }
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
  else if (sheet.firstChild?.dataset.doc !== tagOf(page)) sheet.replaceChildren(paper(page));
  const i = list.indexOf(page), [prev, next] = $$('#pager button');
  $('#pager').hidden = list.length < 2; $('#pager span').textContent = `${i + 1}／${list.length}`;
  prev.disabled = i <= 0; next.disabled = i >= list.length - 1;
  const fresh = game.state.docs.filter(id => !seen.has(id)).length;
  $('#deskTab').textContent = `證物 ${game.state.docs.length}${fresh ? `・新 ${fresh}` : ''}`;
  $('#deskTab').className = fresh ? 'new' : '';
}

const SKIN = { 帳冊: 'ledger', 表格: 'ledger', 抄本: 'ledger', 單據: 'slip', 字條: 'note', 紙片: 'scrap' };
const isMap = d => Boolean(globalThis.MistyMap?.has(d));
const tagOf = id => game.story.id + '/' + id + (isMap(game.story.docs[id]) ? ':' + game.state.docs.length : '');   // 拿到描圖紙後，街圖那頁要重畫才會多出「疊上」
function paper(id) {
  const d = game.story.docs[id], pic = MistyPhoto.has(d), n = el('article', `paper ${pic ? 'black' : d.art ? 'object' : SKIN[d.kind] || 'note'}${d.cut ? ' cut' : ''}`), h = el('h3', '', d.title);
  n.dataset.doc = tagOf(id);
  h.append(el('small', '', d.kind)); n.append(h);
  if (d.art) n.append(MistyArt.object(d.art));
  if (d.kind === '紙片') { const t = el('div', 'tri'), i = el('div'); i.append(MistyArt.plum()); t.append(i); n.append(t); }
  if (d.cut) n.append(MistyArt.plum());
  if (isMap(d)) n.append(MistyMap.sheet(id, () => Object.fromEntries(game.state.docs.map(i => [i, game.story.docs[i]]))));
  else if (pic) n.append(MistyPhoto.sheet(d, () => (d.with || []).filter(i => game.state.docs.includes(i)).map(i => game.story.docs[i])));
  else for (const b of d.body) {
    if (typeof b === 'string') n.append(el('p', '', b));
    else if (b.seal) n.append(MistyArt.crackedSeal());
    else if (b.fold) n.append(MistyFold.sheet(b.fold));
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

/* ---------- 人物冊、見聞冊：名單（電腦在左、手機在上）和一頁內容；只有查到的才列出來 ---------- */
let folk = [], links = new Map(), alone = true, book = 'who', kind = 'all', latest = new Set();   // folk 眼前列出的條目；alone：人物只看這一案；book：who 人物、lore 見聞；kind：見聞的分類
const KINDS = [['new', '最新'], ['all', '全部'], ['地方', '地方'], ['怪談', '怪談'], ['行業', '行業'], ['案情', '案情']];
// 前面章節查到的，接在同一個人的檔案前面
function known(story, g) {
  return g.people(MISTY_PEOPLE[story.id]).map(p => {
    const past = p.from && MISTY[p.from], saved = past && store.get(p.from), old = past && known(past, MistyEngine.create(past, saved)).find(o => o.name === p.name);
    if (!old) return p;
    if (!saved) { const cut = old.bio.findIndex(f => f.cut); if (cut > 0) old.bio.length = cut; }   // 前一章沒玩過，就只帶基本資料，不帶那時查到的事
    const more = p.bio.filter(f => f.text && !old.bio.some(o => o.text === f.text));
    return { ...p, info: p.info.length ? p.info : old.info, bio: more.length ? [...old.bio, { cut: true }, ...more] : old.bio };
  });
}
const body = p => p.bio || p.page;
const lines = p => [p.name, ...p.info.map(i => i.label + i.text), ...body(p).filter(f => f.text).map(f => f.text)].map(t => p.name + '｜' + t);
const readOf = id => new Set(store.get(id + ':read') || []);
const fresh = (p, read) => lines(p).some(t => !read.has(t));
// 主角自己那一頁。標了 echo 的段落，要在任何一案真的聽見過殘響才寫得上
function self() {
  const heard = [game?.state, ...Object.values(MISTY).map(s => store.get(s.id))].some(s => s?.log.some(e => e.echo && !e.silent)), me = MISTY_PEOPLE.me;
  const bio = me.bio.filter(f => heard || f[1] !== 'echo').map(f => Array.isArray(f) ? f[0] : f);
  return { ...MistyEngine.create(MISTY.practice).people([{ ...me, bio }])[0], case: 'me' };
}
const lore = (story, g) => g.people(MISTY_LORE[story.id]);
const inKind = p => kind === 'all' || (kind === 'new' ? latest.has(p.case + p.name) : p.tab === kind);
function gather() {
  const now = $('#game').hidden ? null : game.story, at = s => s === now ? game : MistyEngine.create(s, store.get(s.id)), played = Object.values(MISTY).filter(s => s === now || store.get(s.id));
  const cast = [self(), ...(alone && game ? [game.story] : played).flatMap(s => known(s, at(s)).map(p => ({ ...p, case: s.id })))];
  // 見聞是越積越多的：眼前這一案排前面，查過的案子也都在
  const notes = played.sort((a, b) => (b === now) - (a === now)).flatMap(s => lore(s, at(s)).map(p => ({ ...p, case: s.id })));
  links = new Map([...notes.filter(p => p.tab !== '案情').map(p => [p.name, 'lore']), ...cast.map(p => [p.name, 'who'])]);
  folk = book === 'lore' ? notes : cast;
}
// 名稱太長要折行時，折在詞和詞中間
const cut = window.Intl && Intl.Segmenter && new Intl.Segmenter('zh-Hant', { granularity: 'word' });
const phrase = t => cut ? [...cut.segment(t)].flatMap((w, i) => i ? [el('wbr'), w.segment] : [w.segment]) : [t];
const newest = () => { latest = new Set(folk.filter(p => fresh(p, readOf(p.case))).map(p => p.case + p.name)); };
function album(only, name, which = 'who') {
  alone = only; book = which; gather();
  if (which === 'lore') { newest(); kind = !name && latest.size ? 'new' : 'all'; }
  play('paper'); if (!$('#people').open) { $('#people').showModal(); $('#people').focus(); }
  turn(name);
}
// 翻到指定的人或條目；沒指定就挑有新內容的
function turn(name) {
  const list = shown();
  file(list.find(p => p.name === name) || list.find(p => fresh(p, readOf(p.case))) || list[0]);
}
// 三案的筆記都叫「案情筆記」，擺在一起時改用案名分
const shown = () => book === 'lore' ? folk.filter(inKind) : folk;
const label = p => p.tab === '案情' && kind === '案情' ? MISTY[p.case].title.split('｜')[0] : p.name;
// 名單
function roll(now) {
  const out = [], list = shown(), groups = kind !== '案情' && new Set(list.filter(p => p.case !== 'me').map(p => p.case)).size > 1; let last = 'me';
  for (const p of list) {
    if (groups && p.case !== last) out.push(el('h4', '', MISTY[p.case].title.split('｜')[0]));
    last = p.case;
    const b = el('button', fresh(p, readOf(p.case)) ? 'new' : ''); if (book === 'who') b.append(p.face ? MistyArt.portrait(p.face) : el('i', 'face'));
    const t = el('span'); t.append(...phrase(label(p))); b.append(t);
    b.setAttribute('aria-current', p === now); b.onclick = () => { play('paper'); file(p); };
    out.push(b);
  }
  for (const b of $('#books').children) b.setAttribute('aria-pressed', b.dataset.book === book);
  $('#people').dataset.book = book; $('#kinds').hidden = book !== 'lore';
  $('#kinds').replaceChildren(...KINDS.map(([k, t]) => { const b = el('button', '', t); b.setAttribute('aria-pressed', k === kind); b.onclick = () => { kind = k; if (k === 'new') newest(); play('paper'); turn(); }; return b; }));
  const cast = $('#cast'), at = [cast.scrollLeft, cast.scrollTop]; cast.replaceChildren(...out); [cast.scrollLeft, cast.scrollTop] = at;
  $('#cast [aria-current=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}
// 內文：別的人名、條目名可以點過去；marks 是要標出來的詞。同一頁每個詞只標第一次
function prose(text, p, used) {
  const n = document.createDocumentFragment(), words = [...links.keys(), ...(p.marks || [])].filter(w => w !== p.name && !used.has(w)).sort((a, b) => b.length - a.length);
  for (let i = 0, from = 0; i <= text.length; i++) {
    const w = words.find(w => !used.has(w) && text.startsWith(w, i));
    if (!w && i < text.length) continue;
    n.append(text.slice(from, i)); if (!w) break;
    used.add(w);
    if (links.has(w)) { const b = el('button', 'link', w); b.onclick = () => album(alone, w, links.get(w)); n.append(b); } else n.append(el('mark', '', w));
    i += w.length - 1; from = i + 1;
  }
  return n;
}
// 攤開的一頁。翻過以後才補上的段落標「新」，看過就不再標
function file(p) {
  if (!p) { $('#file').replaceChildren(el('p', 'none', kind === 'new' ? '沒有新的見聞。' : '還沒有記下什麼。')); roll(); return; }
  const read = readOf(p.case), n = el('article', `person ${book}${p.tab === '案情' ? ' memo' : ''}`), h = el('h3', '', label(p) === p.name ? p.name : MISTY[p.case].title), text = el('div', 'text'), met = read.has(p.name + '｜' + p.name), isNew = t => met && !read.has(p.name + '｜' + t), used = new Set();   // 頭一次翻開整頁都沒看過，就不必每行都標
  if (book === 'lore') {
    n.append(h);
    if (p.img) { n.classList.add('pic'); const f = el('figure'); f.append(MistyArt.picture(p.img, p.cap || p.name)); if (p.cap) f.append(el('figcaption', '', p.cap)); n.append(f); }
  } else {
    const top = el('div', 'top'), id = el('div'), dl = el('dl');
    for (const i of p.info) { const dd = el('dd', i.text === '未詳' ? 'blank' : isNew(i.label + i.text) ? 'fresh' : ''); dd.append(...i.old.map(t => el('s', '', t)), i.text); dl.append(el('dt', '', i.label), dd); }
    id.append(h, dl); top.append(p.face ? MistyArt.portrait(p.face) : el('span', 'face', '沒有相片'), id); n.append(top);
  }
  for (const f of body(p)) {
    if (f.cut) { text.append(el('p', 'cut', '＊　＊　＊')); continue; }
    if (f.h) { text.append(el('h4', '', f.h)); continue; }
    const t = el('p', isNew(f.text) ? 'fresh' : ''); t.append(prose(f.text, p, used)); text.append(t);
  }
  n.append(text);
  // 頁尾：前一個、後一個
  const list = shown(), at = list.indexOf(p), foot = el('nav', 'foot');
  for (const [q, side] of [[list[at - 1], '前'], [list[at + 1], '後']]) { const b = el('button', side === '前' ? 'back' : 'next', q ? label(q) : ''); b.hidden = !q; if (q) { b.setAttribute('aria-label', `${side}一頁：${label(q)}`); b.onclick = () => { play('paper'); file(q); }; } foot.append(b); }
  if (list.length > 1) n.append(foot);
  $('#file').replaceChildren(n); $('#file').scrollTop = 0;
  store.set(p.case + ':read', [...new Set([...read, ...lines(p)])]);
  roll(p); if (game && !$('#game').hidden) who();
}
function who() {   // 有新的人或新的條文，按鈕會亮
  const read = readOf(game.story.id), some = list => list.some(p => fresh(p, read)), mine = readOf('me'), folks = some(known(game.story, game)) || (mine.size > 0 && fresh(self(), mine)), things = some(lore(game.story, game));
  for (const b of [$('#who'), $('#whoTab')]) { b.textContent = folks ? '人物・新' : things ? '見聞・新' : '人物見聞'; b.classList.toggle('new', folks || things); b.dataset.book = !folks && things ? 'lore' : 'who'; }
}
// 這一步讓誰的檔案多了條文，就在手記裡提一句，點了直接翻到那一頁
let before = null;
const tally = () => ({ who: new Set([self(), ...known(game.story, game)].flatMap(lines)), lore: new Set(lore(game.story, game).flatMap(lines)) });
function noted() {
  const now = tally(), was = before; before = now;
  if (was) for (const [which, say] of [['who', '人物冊補上一筆：'], ['lore', '見聞冊記下：']]) {
    const names = [...new Set([...now[which]].filter(t => !was[which].has(t)).map(t => t.split('｜')[0]))];
    if (!names.length) continue;
    const b = el('button', 'filed', say + names.join('、'));
    b.append(el('small', '', '翻開 ›')); b.onclick = () => album(true, names[0], which);
    $('#log').append(b);
  }
}

/* ---------- 待解便條：解過的劃掉，眼前這一題排在最下面，點了就能寫答案 ---------- */
let given = '', due = 0, beat = null, shut = null, asked = null, writing = null, looked = null, reply = null, struck = new Set(), held = [], more = false;   // given 已經出給玩家的題；due 最快什麼時候出題，beat 在等的計時；shut 答對後自己闔上便條的計時；asked 手記提過的題；writing 正在寫的題；looked 翻開看過的題；struck 已經劃掉的；held 闔上便條才寫進手記的內容；more 剛答對，便條正要闔上
// 照解開的順序排；靠查訪解開的題認 by（一查到就結案時，引擎不會另記題號）
const solved = () => { const at = q => { const i = game.state.done.indexOf(q.id); return i < 0 && q.by ? game.state.done.indexOf(q.by) : i; }; return game.story.questions.filter(q => at(q) >= 0).sort((a, b) => at(a) - at(b)).map(q => q.id); };
const reading = () => { const q = game.current(); return Boolean(q) && given !== q.id; };   // 有下一題，但還沒出給玩家
const ripe = () => { const q = game.current(); return Boolean(q) && (q.when || q.proof || []).every(id => game.state.docs.includes(id) || game.state.done.includes(id)); };   // 要用的線索都查到了
function ask() {
  const wait = reading(), q = wait ? null : game.current(), b = $('#todo');
  $('#ask').hidden = $('#hint').hidden = game.state.end;
  $('#hint').textContent = isReport() ? '謄清本' : '思考';
  b.textContent = q || wait ? '待解' : '已解'; b.classList.toggle('new', Boolean(q) && looked !== q.id);
  b.setAttribute('aria-label', q ? `待解便條：${q.ask}` : '待解便條');
  if (!q || asked === q.id) return;
  asked = q.id;   // 新的一題也在手記裡提一句，不會漏看
  const n = el('button', 'filed asked', q.ask);
  n.prepend(el('b', '', '待解')); n.append(el('small', '', isReport() ? '攤開 ›' : '作答 ›')); n.onclick = () => unfold(true);
  $('#log').append(n);
}
function give() {   // 出題
  clearTimeout(beat); given = game.current().id; save();
  if (isReport()) page = REPORT;
  desk(); ask();
}
// 題目自己浮出來：要用的線索查齊、後續讀到最底、也過了讀完那幾行的時間。正在翻別的頁面就等回來再說
function expect(list, wait) {
  clearTimeout(beat);
  if (!reading() || !ripe()) return;
  due = Math.max(due, Date.now() + wait + Math.min(9000, Math.max(1200, 80 * list.reduce((n, e) => n + (e.me ? 0 : (e.text || '').length), 0))));
  beat = setTimeout(watch, 300);
}
function watch() {
  const log = $('#log'), end = log.lastElementChild;   // 最後一段要整段露出來，才算讀到底
  if (Date.now() < due || !log.clientHeight || end?.getBoundingClientRect().bottom > log.getBoundingClientRect().bottom + 2 || $('dialog[open]')) { beat = setTimeout(watch, 300); return; }
  play('paper'); give(); log.scrollTo({ top: log.scrollHeight, behavior: 'smooth' });
}
function unfold(write) {
  if (more) return fold();   // 剛答對、便條正要收：先看後續
  if (reading() && ripe()) give();   // 玩家自己來看題，就不必再等
  const note = $('#note'), q = reading() ? null : game.current();
  if (write && isReport()) return toReport();
  play('paper'); reply = null; writing = write && q ? q.id : null; if (q) looked = q.id;
  // 電腦上便條擺在旁邊，左邊的證物還能翻；手機就蓋在最上面
  if (!note.open) { if (narrow.matches) note.showModal(); else note.show(); }
  jot(); if (writing) $('#answer').focus(); else note.focus();
  ask();
}
function toReport() { fold(); page = REPORT; tab('desk'); top0(); }
function jot() {
  const q = reading() ? null : game.current(), list = $('#list'), rows = [];
  for (const id of solved()) {
    const li = el('li', struck.has(id) ? 'done' : 'done just'); li.append(el('i', '', '已解'), el('s', '', game.story.questions.find(q => q.id === id).ask));
    struck.add(id); rows.push(li);
  }
  if (q) {
    const li = el('li', 'now'), b = el('button', 'q'), on = writing === q.id;
    b.append(el('i', '', '待解'), el('span', '', q.ask)); li.append(b);
    b.setAttribute('aria-expanded', on); if (isReport()) b.append(el('small', '', '攤開謄清本 ›'));
    b.onclick = () => { if (isReport()) return toReport(); writing = on ? null : q.id; jot(); $('#answer')?.focus(); };
    if (on) li.append(sheet(q));
    if (reply && !reply.right) { const r = el('p', 'reply'); r.setAttribute('role', 'status'); r.append(el('b', '', reply.said), reply.text); li.append(r); }
    rows.push(li);
  } else if (!game.state.end && !more) rows.push(el('li', 'none', '還沒有新的問題'));
  list.replaceChildren(...rows);
  list.scrollTop = list.scrollHeight;
}
function sheet(q) {
  const f = el('form', 'write'), i = el('input'), b = el('button', '', '寫下');
  i.id = 'answer'; i.maxLength = 40; i.enterKeyHint = 'send'; i.autocapitalize = 'off'; i.spellcheck = false; i.onkeydown = typing;
  i.placeholder = q.type === 'date' ? '寫下日期' : '寫下你的答案'; i.setAttribute('aria-label', i.placeholder);
  f.autocomplete = 'off'; f.append(i, b);
  f.onsubmit = e => {
    e.preventDefault();
    const v = i.value.trim(); if (!v) return;
    const docs = game.state.docs.length, done = game.state.done.length, out = game.answer(v), right = solved().includes(q.id);
    held.push(...out); save(); play('pen');
    if (game.state.docs.length > docs) page = game.state.docs[docs];
    if (!right && game.state.done.length > done) return fold();   // 寫的是別的去處，查到了新東西：直接回手記看
    reply = { right, said: v, text: out.filter(e => e.text && !e.me).map(e => e.who ? `「${e.text}」` : e.text).join('') };
    if (right) { more = true; writing = null; play('stamp', .35); shut = setTimeout(fold, 1700); }   // 看得到劃掉，再自己闔上
    jot(); (right ? $('#note') : $('#answer'))?.focus();
  };
  return f;
}
// 闔上便條，再把剛才的作答和後續寫進手記；這樣敲門聲和新段落才不會在便條底下悄悄過去
function fold() {
  clearTimeout(shut);
  const out = held; held = []; more = false; reply = null; writing = null;
  if ($('#note').open) $('#note').close();
  if (out.length) { tab('talk'); draw(out); }
}
function drop() { clearTimeout(shut); clearTimeout(beat); due = 0; held = []; more = false; if ($('#note').open) $('#note').close(); looked = null; }   // 離開這一案：手記存檔裡都有，不必再寫

/* ---------- 查訪 ---------- */
function tab(t) {
  $('#game').dataset.tab = t;
  $$('#tabs [data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === t));
  desk();
}
$('#entry').onsubmit = e => {
  e.preventDefault();
  const v = $('#text').value; if (!v.trim()) return;
  fold();
  const before = game.state.docs.length, out = game.visit(v);
  $('#text').value = ''; save(); play('pen');
  if (game.state.docs.length > before) page = game.state.docs[before];   // 自動攤開剛拿到的第一件
  tab('talk'); draw(out);
};
// 注音選字時按 Enter 不算送出（Safari 會漏報 isComposing，所以多看 keyCode）
function typing(e) { if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) e.preventDefault(); }
$('#text').onkeydown = typing;
$('#hint').onclick = () => {
  if (more) return fold();
  if (reading() && ripe()) give();
  if (isReport()) return toReport();
  fold();
  const out = game.hint(); save(); tab('talk'); draw(out);
};
$('#todo').onclick = () => $('#note').open ? fold() : unfold();
$('#noteClose').onclick = fold;
$('#note').onclose = fold;
$('#note').onclick = e => { if (e.target === $('#note') && narrow.matches) { const r = e.target.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) fold(); } };
$('#note').onkeydown = e => { if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); fold(); $('#todo').focus(); } };
const soundLabel = () => { $('#sound').textContent = LOUD[loud][0]; };
$('#sound').onclick = () => {
  loud = (loud + 1) % LOUD.length; store.set('loud', loud); store.del('mute'); soundLabel();
  if (master) master.gain.setTargetAtTime(LOUD[loud][1], audio.currentTime, .05);
  raining(true);
};
soundLabel();
$('#leave').onclick = cover;
$('#restart').onclick = () => { if (confirm('要從頭開始這一案嗎？這一案的進度會清掉。')) { store.del(game.story.id); store.del(game.story.id + ':seen'); store.del(game.story.id + ':read'); store.del(game.story.id + ':asked'); open(game.story); } };
$('#who').onclick = $('#whoTab').onclick = e => album(true, null, e.currentTarget.dataset.book);
$('#books').onclick = e => { const b = e.target.closest('button'); if (b) album(alone, null, b.dataset.book); };
$('#album').onclick = () => album(false);
$('#peopleClose').onclick = () => $('#people').close();
$('#people').onclick = e => { if (e.target === $('#people')) $('#people').close(); };   // 點旁邊也能闔上
$$('#tabs [data-tab]').forEach(b => b.onclick = () => tab(b.dataset.tab));
$$('#pager button').forEach((b, i) => b.onclick = () => flip(i ? 1 : -1));
narrow.addEventListener('change', () => { if (!$('#game').hidden) { fold(); desk(); } });
// iPhone 鍵盤彈出時，把畫面縮到鍵盤上方
const fit = () => { document.documentElement.style.setProperty('--h', visualViewport.height + 'px'); scrollTo(0, 0); };
if (window.visualViewport) { visualViewport.addEventListener('resize', fit); fit(); }
cover();
for (const [src, then] of [['foley.js', foley], ['rain.js', () => { if (raining.wanted) raining(true); }]]) { const s = el('script'); s.src = asset(src); s.onload = then; if (then === foley) s.onerror = settle; document.body.append(s); }
