const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../ui.js'), 'utf8');

for (const mobile of [true, false]) {
  test('證物箭頭切換紙張、不翻人物冊、重設捲動及鎖定首尾 ' + (mobile ? '手機' : '電腦'), () => {
    const nodes = new Map();
    const node = () => ({
      dataset: {}, classList: {remove() {}}, close() {}, append() {}, querySelector() {},
      replaceChildren(...items) { this.firstChild = items[0]; }, setAttribute() {}
    });
    const get = key => {
      if (!nodes.has(key)) nodes.set(key, node());
      return nodes.get(key);
    };
    const arrows = [node(), node()];
    const ctx = vm.createContext({
      clearTimeout, window: {}, MistyPhoto: {close() {}}, MISTY: {}, asset: x => x,
      matchMedia: () => ({matches: mobile, addEventListener() {}}),
      document: {body: node(), querySelector: get, createElement: node, addEventListener() {},
        querySelectorAll: k => k === '#pager button' ? arrows : []}
    });
    // 保留完整的全域作用域和實際 onclick，避免抽出個別函式後漏掉同名覆蓋。
    vm.runInContext(src, ctx, {filename:'ui.js'});
    vm.runInContext(`
      play = () => {};
      file = () => { throw Error('證物箭頭誤觸人物冊'); };
      paper = id => ({dataset:{doc:'s/' + id}});
      game = {story:{id:'s', docs:{a:{title:'A'}, b:{title:'B'}}},
              state:{docs:['a','b']}, current:() => null};
      tab('desk');
    `, ctx);
    function check(n) {
      assert.equal(get('#pager span').textContent, n + '／2');
      assert.equal(get('#sheet').firstChild.dataset.doc, n === 1 ? 's/a' : 's/b');
      assert.deepEqual(arrows.map(b => b.disabled), [n === 1, n === 2]);
    }
    check(1);
    for (const i of [1,0,1,0]) {
      const scroller = get(mobile ? '#bench' : '#desk');
      scroller.scrollTop = 190;
      arrows[i].onclick();
      check(i + 1);
      assert.equal(scroller.scrollTop, 0);
    }
    vm.runInContext('game.state.docs.pop(); desk()', ctx);
    assert.equal(get('#pager').hidden, true);
  });
}
