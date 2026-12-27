'use strict';
// 畫出來的東西都放這裡。證物的重要細節一律另外寫成文字，看不到圖也能解。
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
  const object = {
    key: () => svg(230, 100, '<defs><linearGradient id="k" x2="0" y2="1"><stop stop-color="#f0cf86"/><stop offset=".5" stop-color="#a8762f"/><stop offset="1" stop-color="#5d3c12"/></linearGradient></defs><g fill="url(#k)" stroke="#3c260b" stroke-width="1.5"><path fill-rule="evenodd" d="M50 50C44 22 8 20 8 50S44 78 50 50ZM36 50C33 37 20 38 20 50S33 63 36 50Z"/><path fill-rule="evenodd" d="M54 50C60 22 96 20 96 50S60 78 54 50ZM68 50C71 37 84 38 84 50S71 63 68 50Z"/><rect x="46" y="40" width="13" height="20" rx="3"/><path d="M59 45H176V40H205V60H176V55H59Z"/><rect x="196" y="45" width="9" height="10" fill="#2b1a08"/></g>', '銅製上鍊鑰匙'),
    thimble: () => svg(120, 130, `<defs><linearGradient id="t"><stop stop-color="#5f6468"/><stop offset=".3" stop-color="#f1f1ea"/><stop offset=".6" stop-color="#9a9c9b"/><stop offset="1" stop-color="#3b3d40"/></linearGradient></defs><g stroke="#2a2b2d" stroke-width="1.5"><path d="M36 30C38 10 82 10 84 30L97 106H23Z" fill="url(#t)"/><path d="M20 104H100V115C82 124 38 124 20 115Z" fill="url(#t)"/></g><g fill="rgba(20,22,24,.5)">${Array.from({ length: 6 }, (_, r) => Array.from({ length: 6 }, (_, c) => `<circle cx="${60 + (c - 2.5) * (8 + r * 1.3) + (r % 2 ? 2 : -2)}" cy="${28 + r * 11}" r="1.9"/>`).join('')).join('')}</g>`, '銀頂針'),
  };

  // 老照片頭像。look 是空白隔開的特徵：女 老 童／帽 髻 短髮 禿／眼鏡 鬍
  function portrait(look = '') {
    const is = k => look.split(' ').includes(k), old = is('老'), hair = old ? '#8d8371' : '#2a2119', cloth = is('女') ? '#6d5a4c' : is('童') ? '#7d7159' : is('帽') ? '#33302b' : '#4b453b';
    const face = 'M19.5 27C19 15 41 15 40.5 27L39.8 37C38.6 45 33.5 50 30 50S21.4 45 20.2 37Z';
    const top = is('禿') ? `<path d="M18.8 33C17 26 19 22 20.5 21L21.4 31ZM41.2 33C43 26 41 22 39.5 21L38.6 31Z" fill="${hair}"/>`
      : is('短髮') ? `<path d="M15.5 42C13 14 22 9.5 30 9.5S47 14 44.5 42L39.5 41C41.5 31 39 23 34.5 19.5C29 24.5 23.5 25 20.8 26L20.5 41Z" fill="${hair}"/>`
      : is('髻') ? `<circle cx="36.5" cy="9.5" r="6" fill="${hair}"/><path d="M18 32C15.5 15 23 10.5 30 10.5S44.5 15 42 32L39.6 25C35 23 32 20.5 30 17.5C28 20.5 25 23 20.4 25Z" fill="${hair}"/>`
      : `<path d="M18.4 30C15.5 14 25 9.5 33 10C43.5 11 44 21 41.6 30L39.8 24C34 24 27 22.5 24 19.5L20.2 24Z" fill="${hair}"/>`;
    const hat = !is('帽') ? '' : is('童') ? '<path d="M17.5 21C16 8 44 8 42.5 21Z" fill="#3b3529"/><path d="M15 21.5C24 17.5 38 17.5 45 21.5C40 24.5 20 24.5 15 21.5Z" fill="#241f17"/>'
      : '<path d="M19 20C18.5 4 26 6 30 7.5C34 6 41.5 4 41 20Z" fill="#35302a"/><path d="M19 16H41V20H19Z" fill="#1b1815"/><ellipse cx="30" cy="20.5" rx="20" ry="3.8" fill="#2a2621"/>';
    const y = is('童') ? 5 : 0;
    const s = svg(60, 72, `<defs><radialGradient id="ph" cx=".42" cy=".35" r=".85"><stop stop-color="#cdb98f"/><stop offset=".65" stop-color="#94805a"/><stop offset="1" stop-color="#52442d"/></radialGradient></defs><rect width="60" height="72" fill="url(#ph)"/>
<g transform="translate(0 ${y})"><path d="M3 74C4 58 15 55 24 52H36C45 55 56 58 57 74Z" fill="${cloth}"/><path d="M24.5 44H35.5V53L30 59L24.5 53Z" fill="#a98f67"/><path d="M24 51.5L30 59.5L36 51.5L39 54L31.5 66H28.5L21 54Z" fill="${is('女') ? '#8b7764' : '#d8c9a4'}"/>
<path d="${face}" fill="#d2b88a"/><path d="M31.5 18C41 18 40.8 24 40.5 27L39.8 37C38.6 45 33.5 50 30 50C35 44 36 38 34.5 33Z" fill="rgba(60,38,14,.4)"/>${top}
<g fill="none" stroke="#33230f" stroke-linecap="round"><path d="M22.6 28.6Q25 27.4 27.4 28.5M32.8 28.5Q35.2 27.4 37.4 28.6" stroke-width="1.2" opacity=".75"/><path d="M23.4 31.8Q25.2 31 27 31.9M33.2 31.9Q35 31 36.8 31.8" stroke-width="1.7"/><path d="M30.4 32L29.3 38.4L31 38.8M27.4 43Q30 44 32.8 42.9" stroke-width="1"/>${old ? '<path d="M24.4 38.6L23.2 42M35.8 38.6L37 42M25 24.8H35" stroke-width=".8" opacity=".7"/>' : ''}${is('眼鏡') ? '<circle cx="25" cy="32" r="4.2"/><circle cx="35" cy="32" r="4.2"/><path d="M29.2 31.5H30.8M20.8 31L19.6 30.4M39.2 31L40.4 30.4"/>' : ''}</g>${is('鬍') ? `<path d="M25 41.6C27 39.4 29.5 40 30 40.6C30.5 40 33 39.4 35 41.6C33 42.4 31 42 30 41.8C29 42 27 42.4 25 41.6Z" fill="${hair}"/>` : ''}${hat}</g>`);
    s.classList.add('face');
    return s;
  }
  return { svg, plum, crackedSeal, object, portrait };
})();
