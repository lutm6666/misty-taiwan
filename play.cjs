// 文字版，盲測用，不會寫入任何檔案，也不會印出答案。
// 每次把到目前為止的動作全部列出來，只顯示最後一步的結果：
//   node play.cjs chapter1
//   node play.cjs chapter1 "查訪 布包" "回答 二〇一"
// 動作：查訪 某某／回答 某某／看 證物名／聽 證物名／翻 人物冊／翻 見聞冊／翻 某人或某則／提示／封緘 內容（留白就只寫「封緘」）
const fs = require('fs'), path = require('path'), E = require('./engine.js');
const dir = path.join(__dirname, 'story');
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js'))) require(path.join(dir, f));
for (const f of ['people.js', 'lore.js']) require(path.join(__dirname, f));
const [id = 'practice', ...moves] = process.argv.slice(2), story = globalThis.MISTY[id];
if (!story) { console.log('有這些案子：' + Object.keys(globalThis.MISTY).join('、')); process.exit(1); }
const g = E.create(story), find = name => g.state.docs.find(d => story.docs[d].title.includes(name));
const cell = c => (typeof c === 'string' ? c : `${c.late}（不同墨色）`);
const pictures = d => (d.images || [d.image]).filter(Boolean).map(x => `（圖檔）img/${x.image || x}.webp`);
const show = d => [`【${story.docs[d].title}】`, ...pictures(story.docs[d]), ...story.docs[d].body.map(b => typeof b === 'string' ? b : b.table ? b.table.map(r => r.map(cell).join(' ｜ ')).join('\n') : b.fold ? `（一張紙，正中央一道直摺，可以沿著它把左半摺到右半上）\n左半，由左到右，字都左右相反：${b.fold.marks.join(' ｜ ')}\n右半，由左到右是欄頭，底下的日期都塗掉了：${b.fold.heads.join(' ｜ ')}`: b.hand ? `（手寫）${b.hand}` : b.stamp || b.seal ? `（印）${b.stamp || b.seal}` : `（照片）${b.photo}`), ...(story.docs[d].echo === undefined ? [] : ['（可以「聽」）'])].join('\n');
const line = e => e.guide ? `【查訪可以查什麼】${e.guide.map(x => x.join('：')).join('、')}。${e.text}` : e.doc ? `＋取得證物：${story.docs[e.doc].title}` : e.me ? `> ${e.mode} ${e.text}` : e.hint ? `提示 ${e.hint}/${e.of}：${e.text}` : e.who ? `${e.who}「${e.text}」` : e.text;
// 兩本冊子：只有查到的才翻得到，和網頁一樣
const books = () => ({ 人物冊: g.people([globalThis.MISTY_PEOPLE.me, ...globalThis.MISTY_PEOPLE[id]].map(p => (p.name === '沈硯生' ? { ...p, bio: p.bio.filter(f => f[1] !== 'echo') } : p))), 見聞冊: g.people(globalThis.MISTY_LORE[id]) });
const leaf = p => [`【${p.name}】`, ...p.info.map(i => `${i.label}：${i.text}`), ...(p.bio || p.page).map(f => f.h ? `〔${f.h}〕` : f.text || '＊')].join('\n');
const turn = name => { const b = books(); return b[name] ? `${name}：${b[name].map(p => p.name).join('、')}` : Object.values(b).flat().filter(p => p.name === name).map(leaf).join('\n\n') || '冊子裡沒有這一頁。'; };
let out = g.state.log.map(line);
for (const m of moves) {
  const [verb, ...rest] = m.trim().split(/\s+/), arg = rest.join(' ');
  if (verb === '查訪') out = g.visit(arg).map(line);
  else if (verb === '回答') out = g.answer(arg).map(line);
  else if (verb === '翻') out = [turn(arg)];
  else if (verb === '提示') out = g.hint().map(line);
  else if (verb === '封緘') { const q = g.current(); out = q?.type === 'report' ? g.seal(Object.fromEntries(q.fields.filter(f => f.blank).map(f => [f.label, arg]))).map(line) : ['現在沒有要封緘的東西。']; }
  else if (verb === '看' || verb === '聽') { const d = find(arg); out = !d ? ['手上沒有這件證物。'] : verb === '看' ? [show(d)] : g.listen(d).map(line); if (!out.length) out = ['這件東西沒什麼好聽的。']; }
  else out = [`看不懂「${verb}」。`];
}
console.log(out.join('\n'));
const q = g.current();
console.log('\n手上的證物：' + g.state.docs.map(d => story.docs[d].title).join('、'));
if (q) console.log('眼前的問題：' + q.ask);
if (q?.type === 'report') console.log(q.fields.map(f => `  ${f.label}：${f.blank ? '（可填，可留白）' : f.value}`).join('\n') + `\n  ${q.small}`);
if (g.state.end) console.log(['—— 結案 ——', '【弄清楚的事】', ...story.recap.known.map(([a, b]) => `${a}\n  ${b}`), '【還沒弄懂】', ...story.recap.open].join('\n'));
