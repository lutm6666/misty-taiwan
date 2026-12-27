// 替每個檔案加上版本碼（內容算出來的），更新後手機才不會拿舊檔。改完任何檔案後、上傳前重跑：node tools/version.cjs
const fs = require('fs'), path = require('path'), { createHash } = require('crypto'), root = path.join(__dirname, '..');
const TEXT = /\.(js|css|html)$/;
function stamp() {
  const done = {};   // 已經改好、還沒寫回去的檔案
  const read = f => done[f] ?? (TEXT.test(f) ? fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n') : fs.readFileSync(path.join(root, f)));
  const code = f => createHash('sha256').update(read(f)).digest('hex').slice(0, 8);
  const add = (text, dir) => text.replace(/((?:src|href)="|url\()([\w/-]+\.(?:js|css|webp|woff2))(?:\?v=\w+)?/g, (_, a, f) => `${a}${f}?v=${code(dir + f)}`);
  // 順序要緊：先算被引用的，最後才是首頁
  done['fonts/fonts.css'] = add(read('fonts/fonts.css'), 'fonts/');
  done['style.css'] = add(read('style.css'), '');
  const late = ['foley.js', 'rain.js', ...fs.readdirSync(path.join(root, 'img')).filter(f => f.endsWith('.webp')).sort().map(f => 'img/' + f)];   // 程式執行中才載入的
  const map = JSON.stringify(Object.fromEntries(late.map(f => [f, code(f)])));
  done['index.html'] = add(read('index.html'), '').replace(/(const V = )\{.*?\}/, (_, a) => a + map);
  return done;
}
module.exports = { stamp };
if (require.main === module) for (const [f, text] of Object.entries(stamp())) { fs.writeFileSync(path.join(root, f), text); console.log('已更新', f); }
