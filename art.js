'use strict';
// 線索印章用畫的，人物和物件是 img/ 裡的圖。證物的重要細節一律另外寫成文字，看不到圖也能解。
const MistyArt = (() => {
  const svg = (w, h, body, label) => {
    const t = document.createElement('template');
    t.innerHTML = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${body}</svg>`;
    return t.content.firstChild;
  };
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
  const image = (file, alt, cls) => Object.assign(new Image(), { src: asset(`img/${file}.webp`), alt, className: cls });
  const LABEL = { key: '銅製上鍊鑰匙', thimble: '銀頂針', glass: '木柄磨出指窩的放大鏡' };
  const object = name => image(name, LABEL[name], 'thing');
  const portrait = file => image(file, '', 'face');   // 名字就寫在旁邊，不必重複唸
  const picture = (file, alt) => image(file, alt, 'plate');
  return { plum, crackedSeal, object, portrait, picture };
})();
