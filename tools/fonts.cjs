// 只打包遊戲用得到的字，手機才不會退回預設字體。改了劇本或介面文字後重跑：node tools/fonts.cjs
// 字型來自 Google Fonts，皆為 SIL Open Font License 1.1。
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const FONTS = [['Cactus Classical Serif', 'cactus'], ['Iansui', 'iansui']];
function characters() {
  const files = ['index.html', 'ui.js', 'art.js', 'photo.js', 'engine.js', ...fs.readdirSync(path.join(root, 'story')).filter(f => f.endsWith('.js')).map(f => 'story/' + f)];
  const all = new Set(files.map(f => fs.readFileSync(path.join(root, f), 'utf8')).join(''));
  for (let c = 33; c < 127; c++) all.add(String.fromCharCode(c));
  // 玩家常會自己打的字
  for (const c of '零〇一二兩三四五六七八九十百千年月日號室房樓東西南北上下左右前後大小男女老少人先生太太小姐是不有沒在的了我你他她它們這那哪誰什麼為何怎樣街路巷弄店家門窗信紙字名章印錢租') all.add(c);
  return [...all].filter(c => c.codePointAt(0) > 32).sort();
}
module.exports = { characters };
if (require.main === module) (async () => {
  const chars = characters(), out = path.join(root, 'fonts');
  let css = '/* 由 tools/fonts.cjs 產生，請勿手改 */\n';
  fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(out)) if (f.endsWith('.woff2')) fs.unlinkSync(path.join(out, f));
  for (const [family, file] of FONTS) {
    for (let i = 0, n = 0; i < chars.length; i += 260, n++) {
      const part = chars.slice(i, i + 260);
      const sheet = await (await fetch(`https://fonts.googleapis.com/css2?family=${family.replace(/ /g, '+')}&text=${encodeURIComponent(part.join(''))}`, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36' } })).text();
      const url = /url\((https:[^)]+)\) format\('woff2'\)/.exec(sheet)?.[1];
      if (!url) throw Error('拿不到字型：' + family + sheet.slice(0, 200));
      const data = Buffer.from(await (await fetch(url)).arrayBuffer());
      fs.writeFileSync(path.join(out, `${file}-${n}.woff2`), data);
      css += `@font-face{font-family:"${family}";src:url(${file}-${n}.woff2) format("woff2");font-display:swap;unicode-range:${part.map(c => 'U+' + c.codePointAt(0).toString(16)).join(',')}}\n`;
      console.log(file, n, part.length + ' 字', (data.length / 1024).toFixed(0) + ' KB');
    }
  }
  fs.writeFileSync(path.join(out, 'fonts.css'), css);
})();
