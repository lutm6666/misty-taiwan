const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../ui.js'), 'utf8');

// 夠用的假節點：記得住子節點和文字
class Node {
  constructor(cls = '') { Object.assign(this, { className: cls, kids: [], own: '', dataset: {}, style: {}, attrs: {}, open: false }); }
  get classList() { const n = this; return { toggle(c, on) { n[c] = on; }, add() {}, remove() {} }; }
  set textContent(t) { this.own = t; this.kids = []; } get textContent() { return this.own + this.kids.map(k => k.textContent ?? k).join(''); }
  append(...k) { for (const n of k) { if (n instanceof Node) n.up = this; this.kids.push(n); } } prepend(...k) { this.kids.unshift(...k); }
  replaceChildren(...k) { this.kids = []; this.append(...k); }
  remove() { this.up.kids = this.up.kids.filter(k => k !== this); }
  get lastElementChild() { return this.kids.at(-1); }
  setAttribute(k, v) { this.attrs[k] = v; }
  querySelector() { return null; } focus() {} scrollTo() {} scrollIntoView() {} show() { this.open = true; } showModal() { this.open = true; } close() { this.open = false; }
}

function table(type) {
  const nodes = new Map(), log = Object.assign(new Node(), { clientHeight: 100, scrollTop: 0, getBoundingClientRect: () => ({ bottom: 100 }) }), saved = {}, jobs = [], clock = { now: 1000 };
  const get = k => {
    if (k === 'dialog[open]') return clock.dialog ?? null;
    if (k === '#log') return log;
    if (!nodes.has(k)) nodes.set(k, new Node());
    return nodes.get(k);
  };
  log.append(Object.assign(new Node(), { getBoundingClientRect: () => ({ bottom: 900 - log.scrollTop }) }));   // 手記最後一段，捲到 800 才整段露出來
  const ctx = vm.createContext({
    setTimeout: (fn, ms) => jobs.push({ fn, at: clock.now + ms }), clearTimeout: id => { if (jobs[id - 1]) jobs[id - 1].fn = null; }, Date: { now: () => clock.now },
    window: {}, MistyPhoto: { close() {} }, MISTY: {}, asset: x => x,
    localStorage: { getItem: k => saved[k] ?? null, setItem(k, v) { saved[k] = v; }, removeItem(k) { delete saved[k]; } },
    matchMedia: () => ({ matches: true, addEventListener() {} }),
    document: { body: new Node(), querySelector: get, querySelectorAll: () => [], createElement: () => new Node(), addEventListener() {} }
  });
  vm.runInContext(src, ctx, { filename: 'ui.js' });
  vm.runInContext(`play = desk = tab = () => {};
    game = { story: { id: 's', questions: [{ id: 'a', ask: '第一題' }, { id: 'b', ask: '下一題的題目', type: '${type}', proof: ['紙條'] }] },
             state: { docs: [], done: ['a'], end: false }, current() { return this.story.questions[1]; }, hint: () => [] };
    draw = list => { ask(); expect(list, 0); };
    given = 'a';`, ctx);
  const pass = ms => { for (const end = clock.now + ms; clock.now < end; clock.now += 100) for (const j of jobs) if (j.fn && j.at <= clock.now) { const f = j.fn; j.fn = null; f(); } };
  return { log, get, saved, clock, pass, run: x => vm.runInContext(x, ctx), shown: () => [log, get('#list'), get('#todo'), get('#hint')].map(n => n.textContent + JSON.stringify(n.attrs)).join() };
}
for (const type of ['text', 'report']) test('線索查齊、手記讀到底，題目才自己出來：' + type, () => {
  const t = table(type), hidden = why => { assert.doesNotMatch(t.shown(), /下一題的題目/, why); assert.equal(t.get('#todo').new, false, why); };
  t.run("draw([{ text: '後續' }])"); t.log.scrollTop = 800; t.pass(20000); hidden('線索還沒查齊');
  t.get('#todo').onclick(); assert.match(t.get('#list').textContent, /還沒有要回答的題/); hidden('點待解也不先露'); t.run('fold()');
  t.get('#hint').onclick(); hidden('思考只給方向');
  t.log.scrollTop = 0; t.run("game.state.docs.push('紙條'); draw([{ text: '長'.repeat(50) }])"); t.pass(20000); hidden('手記還沒捲到底'); t.log.scrollTop = 760; t.pass(5000); hidden('最後一段還露不完');
  t.clock.dialog = {}; t.log.scrollTop = 800; t.pass(5000); hidden('正在翻別的頁面');
  t.clock.dialog = null; t.pass(700);
  assert.match(t.log.textContent, /下一題的題目/); assert.equal(t.get('#todo').new, true); assert.equal(t.saved['misty2:s:asked'], '"b"');
  assert.equal(t.get('#hint').textContent, type === 'report' ? '謄清本' : '思考');
});
test('一眼就看得完的後續也留時間讀，長的留久一點', () => {
  const wait = n => { const t = table('text'); t.log.scrollTop = 800; t.run(`game.state.docs.push('紙條'); draw([{ text: '字'.repeat(${n}) }])`); let ms = 0; while (!/下一題/.test(t.log.textContent) && ms < 30000) { t.pass(100); ms += 100; } return ms; };
  assert.ok(wait(5) >= 1200); assert.ok(wait(60) >= 4800); assert.ok(wait(500) <= 9500);
});
test('線索齊了，玩家自己點「待解」就不必等', () => {
  const t = table('text'); t.run("game.state.docs.push('紙條'); draw([{ text: '字'.repeat(90) }])"); t.get('#todo').onclick();
  assert.match(t.get('#list').textContent, /下一題的題目/);
});
test('答對後便條劃掉舊題，自己闔上，才把後續寫進手記', () => {
  const t = table('text');
  t.run(`given = 'b'; game.state.docs.push('紙條'); let drawn = 0; draw = () => { drawn++; };
    game.answer = () => { game.state.done.push('b'); game.current = () => null; return [{ me: true, text: '對' }, { text: '後續' }]; }; unfold(true);`);
  const find = (n, tag) => n.onsubmit ? n : n.kids?.map(k => k instanceof Node ? find(k, tag) : null).find(Boolean), form = find(t.get('#list'));
  form.kids[0].value = '對'; form.onsubmit({ preventDefault() {} });
  assert.equal(t.get('#note').open, true); assert.equal(t.run('drawn'), 0); t.pass(1000); assert.equal(t.get('#note').open, true);
  t.pass(1200); assert.equal(t.get('#note').open, false); assert.equal(t.run('drawn'), 1); t.pass(5000); assert.equal(t.run('drawn'), 1);
});
for (const how of ['#hint', 'unfold']) test('便條正要收的時候點別處，也是先看後續：' + how, () => {
  const t = table('text');
  t.run(`more = true; held = [{ text: '後續' }]; game.state.docs.push('紙條'); let drawn = []; draw = l => drawn.push(...l); game.hint = () => { throw Error('先給了提示'); };`);
  if (how === '#hint') t.get('#hint').onclick(); else t.run('unfold(true)');
  assert.equal(t.run('drawn.length'), 1); assert.doesNotMatch(t.shown(), /下一題的題目/); assert.equal(t.run('given'), 'a');
});
