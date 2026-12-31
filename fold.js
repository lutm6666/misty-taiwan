'use strict';
// 可以沿中線摺回的紙。左半是墨沒乾時印過去的字，左右相反；右半是欄頭，底下的字塗掉了。
// 摺回去，左半蓋到右半上，墨跡透過薄紙轉正，落在原來的欄頭下。只負責摺，不判對錯，也不幫忙配對。
// 證物內文寫 { fold: { marks: ['左半由左到右的墨印', ...], heads: ['右半由左到右的欄頭', ...] } }，兩邊一樣多。
globalThis.MistyFold = (() => {
  const make = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  // 塗掉的地方：一筆來回劃到底，每格歪得不一樣
  function scrawl(n) {
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'), off = i => ((n * 7 + i * 5) % 9) / 2 - 2;
    s.setAttribute('viewBox', '0 0 30 70'); s.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', 'M' + Array.from({ length: 17 }, (_, i) => `${((i + n) % 2 ? 25 : 5) + off(i)} ${5 + i * 3.7 + off(i + 3) / 2}`).join('L'));
    s.append(p); return s;
  }
  function sheet({ marks, heads }) {
    const n = make('div', 'fold'), page = make('div', 'leaf'), left = make('div', 'half back'), right = make('div', 'half front'), bar = make('div', 'tools'), turn = make('button', '', '沿中線摺回');
    left.append(...marks.map(t => { const c = make('div'); c.append(make('span', '', t)); return c; }));
    right.append(...heads.map((t, i) => { const c = make('div'); c.append(make('b', '', t), scrawl(i)); return c; }));
    page.append(right, left); page.setAttribute('role', 'img');
    const open = `紙的左半，由左到右是左右相反的墨印：${marks.join('、')}。中間一道直摺。右半，由左到右是欄頭：${heads.join('、')}，底下的日期都塗掉了。`;
    const shut = `左半摺到右半上。墨印轉正，由左到右落在欄頭底下：${heads.map((h, i) => `${h}，${marks[marks.length - 1 - i]}`).join('；')}。`;
    const draw = on => { n.classList.toggle('shut', on); turn.textContent = on ? '攤開' : '沿中線摺回'; page.setAttribute('aria-label', on ? shut : open); };
    turn.type = 'button'; turn.onclick = () => draw(!n.classList.contains('shut')); draw(false);
    bar.append(turn); n.append(page, bar);
    return n;
  }
  return { sheet };
})();
