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
  querySelector() { return null; } focus() {} scrollIntoView() {} show() { this.open = true; } showModal() { this.open = true; } close() { this.open = false; }
}

for (const type of ['text', 'report']) test('後續看完、按了「看完了」才出下一題：' + type, () => {
  const nodes = new Map(), log = new Node(), saved = {};
  const get = k => {
    if (k === '#log .onward') return log.kids.find(n => n.className === 'onward') ?? null;
    if (k === '#log .me') return new Node();
    if (k === '#log') return log;
    if (!nodes.has(k)) nodes.set(k, new Node());
    return nodes.get(k);
  };
  const ctx = vm.createContext({
    clearTimeout, setTimeout, window: {}, MistyPhoto: { close() {} }, MISTY: {}, asset: x => x,
    localStorage: { getItem: k => saved[k] ?? null, setItem(k, v) { saved[k] = v; }, removeItem(k) { delete saved[k]; } },
    matchMedia: () => ({ matches: true, addEventListener() {} }),
    document: { body: new Node(), querySelector: get, querySelectorAll: () => [], createElement: () => new Node(), addEventListener() {} }
  });
  vm.runInContext(src, ctx, { filename: 'ui.js' });
  vm.runInContext(`play = desk = () => {};
    game = { story: { id: 's', questions: [{ id: 'a', ask: '第一題' }, { id: 'b', ask: '下一題的題目', type: '${type}' }] },
             state: { docs: [], done: ['a'], end: false }, current() { return this.story.questions[1]; },
             hint() { throw Error('還沒出題就給了提示'); } };
    given = 'a'; ask(0);`, ctx);
  const shown = () => [log, get('#list'), get('#todo'), get('#hint')].map(n => n.textContent + JSON.stringify(n.attrs)).join();
  assert.ok(get('#log .onward')); assert.equal(get('#todo').new, false);
  get('#hint').onclick();                     // 思考：不給提示，請玩家先看完
  assert.match(get('#list').textContent, /手記還沒看完/); assert.doesNotMatch(shown(), /下一題的題目/); assert.equal(get('#hint').textContent, '思考');
  vm.runInContext('fold()', ctx);
  vm.runInContext("draw = () => ask(); game.visit = () => []; $('#text').value = '隨便問問'; $('#entry').onsubmit({ preventDefault() {} });", ctx);   // 沒按就先去查訪：題目照樣不露
  assert.doesNotMatch(shown(), /下一題的題目/); assert.ok(get('#log .onward'));
  get('#log .onward').onclick();              // 看完了
  assert.equal(get('#log .onward'), null); assert.match(log.textContent, /下一題的題目/); assert.equal(get('#todo').new, true);
  assert.equal(get('#hint').textContent, type === 'report' ? '謄清本' : '思考'); assert.equal(saved['misty2:s:asked'], '"b"');
});
