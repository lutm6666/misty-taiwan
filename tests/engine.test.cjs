const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const E = require('../engine.js');
const dir = path.join(__dirname, '../story');
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js'))) require(path.join(dir, f));
const story = globalThis.MISTY.practice;
const text = list => list.map(e => e.text || '').join('｜');

const parse = f => typeof f === 'string' ? { text: f } : Array.isArray(f) ? { text: f[0], needs: f[1] } : f;   // 人物檔案、見聞冊的一段
test('每份劇本都走得到結局，文字也沒有超量', () => {
  for (const s of Object.values(globalThis.MISTY)) assert.deepEqual(E.validate(s), [], s.id);
});
test('會開口的人都有頭像，用到的圖檔都在', () => {
  const root = path.join(__dirname, '..'), need = new Set();
  const people = o => { if (o && typeof o === 'object') { if (typeof o.who === 'string') need.add(o.who); Object.values(o).forEach(people); } };
  for (const s of Object.values(globalThis.MISTY)) {
    need.clear(); people(s);
    for (const who of need) assert.ok(s.cast[who], `${s.id} 的 ${who} 沒有頭像`);
    for (const f of [...Object.values(s.cast), ...Object.values(s.docs).flatMap(d => [d.art, d.image, ...(d.images || []).map(x => x.image || x)]).filter(Boolean)]) assert.ok(fs.existsSync(path.join(root, 'img', f + '.webp')), f);
  }
  for (const f of ['index.html', 'style.css']) for (const [m] of fs.readFileSync(path.join(root, f), 'utf8').matchAll(/img\/[\w-]+\.webp/g)) assert.ok(fs.existsSync(path.join(root, m)), m);
});
test('日期的各種寫法都算對', () => {
  const q = { ...story.questions[0], accept: ['民國47年10月11日'] };
  for (const t of ['10月11日', '十月十一日', '10/11', '1011', '10.11', '10-11', '１０／１１', '民國47年10月11日', '四十七年十月十一日', '47/10/11', '1958/10/11', '1958-10-11', '19581011', '一九五八年十月十一日', '是10月11號吧', '10月11', '10 月 11 日']) assert.equal(E.judge(q, t), 'right', t);
  for (const t of ['10月', '11日', '1957年10月11日']) assert.equal(E.judge(q, t), 'partial', t);
  for (const t of ['10月12日', '11/10', '9月']) assert.equal(E.judge(q, t), 'wrong', t);
  for (const t of ['5月11日', '五月十一日', '5/11', '05/11', '0511', '511', '47/5/11', '四十七年五月十一日']) assert.equal(E.judge(story.questions[0], t), 'right', t);
  for (const t of ['10/11', '512', '5/12']) assert.equal(E.judge(story.questions[0], t), 'wrong', t);
  for (const t of ['不知道', '', '99/99', '阿土']) assert.equal(E.judge(q, t), 'format', t);
});
test('人名與房號：容許贅字，但不會把別人當成同一個人', () => {
  const name = { type: 'text', accept: ['許月琴', '月琴'] }, room = { type: 'text', accept: ['204', '204號房'] };
  for (const t of ['許月琴', ' 許 月琴 ', '我覺得是許月琴吧', '應該是月琴', '許月琴。']) assert.equal(E.judge(name, t), 'right', t);
  assert.equal(E.judge(name, '許月琴的妹妹'), 'partial');
  assert.equal(E.judge(name, '不是許月琴'), 'partial');
  assert.equal(E.judge(name, '許秋蘭'), 'wrong');
  for (const t of ['204', '２０４', '二〇四', '二零四', '二百零四', '204號房', '二〇四號房']) assert.equal(E.judge(room, t), 'right', t);
  for (const t of ['1204', '2040', '205', '201 202 203 204']) assert.notEqual(E.judge(room, t), 'right', t);
});
test('序能從頭玩到結局', () => {
  const g = E.create(story);
  assert.deepEqual(g.state.docs, ['ticket', 'parts']);
  g.answer('5/11'); assert.ok(g.state.docs.includes('roster'));
  assert.match(text(g.answer('春生')), /實際守店的人/);
  assert.doesNotMatch([1, 2, 3].map(() => text(g.hint())).join(), /字條/, '還沒問過春生，不會先提到字條');
  g.visit('去找春生'); assert.ok(g.state.docs.includes('slip'));
  assert.doesNotMatch(text(g.answer('春生')), /還沒/, '問過以後，不會再說沒問過');
  g.answer('阿土'); assert.equal(g.current().id, 'home');
  g.visit('豆漿店'); assert.equal(g.state.end, true); assert.equal(g.current(), null);
});
test('最後一題用「回答」輸入地點也能過', () => {
  const g = E.create(story);
  g.answer('5/11'); g.visit('春生'); g.answer('土仔'); g.answer('豆漿店樓上');
  assert.equal(g.state.end, true);
});
test('還沒有線索就猜，不會推進，也不會洩漏猜對了', () => {
  const g = E.create(story);
  const a = g.visit('豆漿店').at(-1).text, before = structuredClone(g.state.docs);
  assert.match(a, /手上沒有東西能帶|劃掉|沒有人接話/); assert.deepEqual(g.state.docs, before); assert.equal(g.state.end, false);
});
test('查不到時，依寫的內容給對應的回話', () => {
  const say = t => E.create(story).visit(t).at(-1).text;
  for (const [t, want] of [
    ['王先生', /打聽.*「王先生」/], ['我想去找陳大明', /打聽.*「陳大明」/], ['阿珠', /打聽/], ['警察', /不敢驚動/], ['派出所', /不敢驚動/], ['鬼', /憑據/], ['道士', /憑據/],
    ['火車站', /去「火車站」問了一圈/], ['中山路', /去「中山路」/], ['雨傘', /「雨傘」我找過/], ['石頭', /「石頭」我找過/], ['是誰敲的', /也想弄明白/], ['鑰匙在哪裡', /也想弄明白/], ['敲鐘槌', /又想了一遍/], ['敲鐘錘', /又想了一遍/], ['鐵錘', /我找過/], ['委託人', /我知道的就這些/], ['半夜', /日子和時辰/], ['半夜三點', /日子和時辰|又想了一遍/],
    ['偷偷跟蹤', /怎麼做/], ['我', /我自己的事/], ['204', /只寫數字/], ['修鐘', /怎麼做/], ['開門', /怎麼做/], ['河邊', /去「河邊」/], ['屋主', /打聽/], ['西裝男子', /打聽/], ['牆壁', /「牆壁」我找過/], ['郵差', /打聽/], ['老李', /打聽/], ['警總', /不敢驚動/], ['戶政事務所', /去「戶政事務所」/], ['樓梯間', /去「樓梯間」/], ['屋頂', /去「屋頂」/], ['腳印', /我找過/], ['血跡', /我找過/], ['信封', /我找過/], ['鑰匙孔', /我找過/], ['死因', /正是我要查的/], ['敲門聲', /我找過/], ['幫我開門', /怎麼做/], ['1958', /只寫數字/], ['嗚啦啦', /「嗚啦啦」？/], ['送修單', /已經在手上/], ['零件簿', /已經在手上/], ['座鐘', /又想了一遍/], ['玻璃面', /又想了一遍/],
  ]) assert.match(say(t), want, t);
  for (const t of ['客人', '送修人']) assert.match(text(E.create(story).visit(t)), /水門巷九號/, t);
  const g = E.create(story); g.visit('雨傘'); g.visit('王先生');
  assert.match(g.visit('火車站').at(-1).text, /可以查人物、地方或物品/);
  g.visit('掛鐘'); assert.doesNotMatch(g.visit('雨傘').at(-1).text, /可以查人物/);
  assert.doesNotMatch(E.create(story).visit('王先生') && text(E.create(story).visit('王先生')), /記著/);   // 自己寫過的字不算線索
});
test('猜中還沒開放的查訪，回話和無關的詞同一個樣子', () => {
  for (const s of Object.values(globalThis.MISTY)) {
    const shape = t => { const g = E.create(s); return g.visit(t).at(-1).text; };
    for (const [real, fake] of { practice: [['豆漿店', '水果店'], ['春生', '冬生'], ['阿土', '阿珠']], chapter1: [['阿順', '阿珠'], ['孩子', '老師'], ['失物簿', '相命簿']], chapter2: [['飯鋪', '雜貨鋪'], ['水生', '嗚啦'], ['永昌號', '永發號'], ['裁相刀', '水果刀']], chapter3: [['玉枝姨', '玉蘭姨'], ['取送簿', '相命簿'], ['契紙', '符紙']], chapter4: [['渡口', '山口'], ['請款單', '募款單'], ['木匠', '鐵匠']] }[s.id]) assert.equal(shape(real).replace(real, ''), shape(fake).replace(fake, ''), real);
  }
});
test('人物檔案跟著進度增補，查到新住處會留下舊的', () => {
  require('../people.js');
  const P = globalThis.MISTY_PEOPLE, g = E.create(story), who = n => g.people(P.practice).find(p => p.name === n), home = () => who('阿土').info.find(i => i.label === '住處');
  assert.equal(who('阿土'), undefined);
  g.answer('5/11'); assert.equal(home().text, '未詳'); assert.ok(who('阿土').left > 0); assert.ok(!JSON.stringify(who('阿土')).includes('豆漿店'));
  g.visit('阿土'); assert.match(home().text, /沒人說得上來/);
  g.visit('春生'); assert.match(who('春生').bio.at(-1).text, /字條/); g.answer('阿土'); g.visit('豆漿店');
  assert.equal(home().text, '豆漿店樓上'); assert.equal(home().old.length, 1); assert.equal(who('阿土').left, 0);
});
test('只有回應的查訪不推進進度，時候沒到也不先透露', () => {
  const hit = (g, t) => { const n = g.state.docs.length, id = g.current().id, out = g.visit(t); assert.equal(g.state.docs.length, n, t); assert.equal(g.current().id, id, t); return !out.some(e => e.miss); };
  const a = E.create(globalThis.MISTY.chapter1);
  for (const t of ['周伯', '複寫紙']) assert.ok(hit(a, t), t);
  for (const t of ['曬衣架', '抽屜', '衣櫃']) assert.ok(!hit(a, t), t);
  for (const t of ['租冊', '布包', '洗衣店']) a.visit(t);
  a.answer('204'); a.answer('缺角'); assert.ok(!hit(a, '曬衣架')); assert.match(text(a.visit('衣櫃')), /木珠/);
  a.visit('窗外'); assert.ok(hit(a, '曬衣架')); a.answer('打結'); a.answer('兩快一慢'); assert.ok(!hit(a, '抽屜'));
  a.visit('店主'); assert.ok(hit(a, '抽屜'));
  const b = E.create(globalThis.MISTY.chapter2);
  for (const t of ['門縫', '門底', '西裝', '穿西裝的男人']) assert.ok(hit(b, t), t);
  for (const t of ['白痕', '後門', '灶間']) assert.ok(!hit(b, t), t);
});
test('序一開頭就教查訪，三個例子都查得到', () => {
  const [first] = E.create(story).state.log;
  assert.deepEqual(first.guide.map(x => x[0]), ['人物', '地方', '物品']);
  for (const [, name] of first.guide) assert.ok(E.create(story).visit(name).every(e => !e.miss), name);
  assert.ok(!E.create(globalThis.MISTY.chapter1).state.log.some(e => e.guide));
});
test('查訪時寫了日期，會提醒切換，對錯都回同一句', () => {
  const say = t => E.create(story).visit(t).at(-1).text;
  assert.match(say('5/11'), /「待解」便條/); assert.equal(say('5/11'), say('5/12'));
});
test('把所有名字一次貼上去沒有用', () => {
  const g = E.create(story); g.answer('5/11');
  assert.match(g.visit('春生阿成阿土').at(-1).text, /一次查一件事/);
  assert.ok(!g.state.docs.includes('slip'));
});
test('提示一段一段給，最多三段', () => {
  const g = E.create(story);
  assert.deepEqual([1, 2, 3, 4].map(() => g.hint()[0].hint), [1, 2, 3, 3]);
  assert.equal(g.hintsUsed(), 3);
});
test('殘響只出現在該有的證物，也不會推進進度', () => {
  const g = E.create(story);
  assert.deepEqual(g.listen('key'), []); assert.deepEqual(g.listen('ticket'), []);
  g.visit('水門巷9號'); const done = [...g.state.done];
  assert.equal(g.listen('key')[0].echo, true); assert.deepEqual(g.state.done, done);
  const mute = structuredClone(story); mute.docs.key.echo = '';
  const m = E.create(mute); m.visit('魏太太'); assert.equal(m.listen('key')[0].silent, true);
});
test('存檔可以接著玩，壞掉或別案的存檔會重新開始', () => {
  const g = E.create(story); g.answer('5/11');
  const again = E.create(story, JSON.parse(JSON.stringify(g.state)));
  assert.equal(again.current().id, 'night'); assert.equal(again.state.log.length, g.state.log.length);
  for (const bad of [null, {}, { v: 99, story: 'practice' }, { ...g.state, story: 'other' }]) assert.equal(E.create(story, bad).current().id, 'spring');
});
test('劇本檢查抓得到常見錯誤', () => {
  const s = structuredClone(story);
  s.questions[1].ask = '阿土是誰？'; s.questions[0].hints.pop(); s.topics[1].give = ['沒有這個']; s.start.say.push('長'.repeat(61));
  const out = E.validate(s).join('\n');
  for (const r of [/直接寫出答案/, /三段提示/, /沒有證物/, /超過 60 字/, /走不到/]) assert.match(out, r);
});

const ch1 = globalThis.MISTY.chapter1;
test('第一章能從頭玩到結局，報告要留白才封得起來', () => {
  const g = E.create(ch1), q = () => g.current().id;
  g.visit('租冊'); g.visit('布包'); g.answer('二〇四'); assert.equal(q(), 'match');
  assert.match(text(g.answer('撕口對得上')), /另一半紙/); assert.equal(q(), 'match');
  g.visit('春雨洗衣店'); g.answer('撕口對得上'); assert.equal(q(), 'rope');
  g.visit('門後'); g.visit('窗外'); g.visit('春雨洗衣店'); assert.ok(g.state.done.includes('clerk'));
  g.answer('打了三個結的那條'); assert.equal(q(), 'rhythm');
  g.answer('兩快一慢'); assert.equal(q(), 'seal');
  g.visit('阿順'); g.visit('布包'); g.visit('領薪簿'); g.answer('6/11'); assert.equal(q(), 'copy');
  const address = '許月琴現住址';
  assert.match(text(g.seal({ [address]: '永安寓204室' })), /今晚/); assert.equal(q(), 'copy');
  assert.match(text(g.seal({ [address]: '基隆' })), /留空/); assert.equal(q(), 'copy');
  g.seal({ [address]: '' }); assert.equal(g.state.end, true); assert.equal(g.state.report[address], '');
});
test('答對但少證據：講出該查哪裡，補齊就自動過關', () => {
  const g = E.create(ch1), q = () => g.current().id;
  for (const t of ['租冊', '布包', '洗衣店']) g.visit(t);
  g.answer('204'); g.answer('缺角'); assert.equal(q(), 'rope');
  g.visit('窗外'); assert.match(text(g.answer('打結')), /門後/); assert.equal(q(), 'rope');
  assert.match(text(g.hint()), /門後/); assert.equal(g.hintsUsed(), 0);
  const out = text(g.visit('2樓')); assert.match(out, /木珠/); assert.match(out, /站得住/); assert.equal(q(), 'rhythm');
  g.answer('兩快一慢'); assert.match(text(g.answer('6/11')), /阿順/); g.visit('阿順');
  assert.match(text(g.hint()), /店主/); g.visit('店主'); assert.match(text(g.hint()), /領薪簿/); g.visit('領薪簿'); assert.equal(q(), 'copy');
  const h = E.create(ch1); h.visit('租冊'); h.answer('204'); assert.match(text(h.answer('缺角')), /布包/); h.visit('布包');
  assert.match(text(h.hint()), /洗衣店/); h.visit('洗衣店'); assert.equal(h.current().id, 'rope');
});
test('人物冊：會開口的人都在，編號正確，沒查到的不會先露出來', () => {
  require('../people.js');
  const P = globalThis.MISTY_PEOPLE;
  assert.ok(fs.existsSync(path.join(__dirname, '../img', P.me.face + '.webp')));
  for (const s of Object.values(globalThis.MISTY)) {
    const ids = new Set([...Object.keys(s.docs), ...s.topics.map(t => t.id), ...s.questions.map(q => q.id)]), faces = new Set(Object.values(s.cast));
    for (const face of faces) assert.ok(P[s.id].some(p => p.face === face), `${s.id} 少了 ${face}`);
    for (const p of P[s.id]) {
      if (p.face) assert.ok(faces.has(p.face), p.name);
      for (const w of p.who || []) assert.ok(s.cast[w], w);
      const items = Object.values(p.info || {}).flatMap(x => x === undefined ? [] : typeof x === 'string' ? [{ text: x }] : x.map(parse)), bio = (p.bio || []).filter(f => f !== '＊').map(parse);
      for (const n of [...(p.needs || []), ...[...items, ...bio].flatMap(f => [f.needs, f.until]).filter(Boolean)]) assert.ok(ids.has(n), `${p.name}：${n}`);
      for (const f of items) assert.ok(f.text && f.text.length <= 40, `${p.name}：${f.text}`);
      for (const f of bio) assert.ok((f.text || f.h) && (f.text || f.h).length <= 90, `${p.name}：${f.text}`);
      if (p.info) assert.deepEqual(Object.keys(p.info), ['年齡', '職業', '住處'], `${p.name} 的基本資料欄位和別人不一樣`);
      assert.ok(bio.length >= 3, `${p.name} 的小傳太短`); for (const k of ['life', 'likes', 'dislikes', 'facts']) assert.equal(p[k], undefined, `${p.name} 還有舊寫法`);
      if (p.from) assert.ok(P[p.from].some(o => o.name === p.name), `${p.name} 在 ${p.from} 找不到`);
    }
  }
  const g = E.create(ch1), names = () => g.people(P.chapter1).map(p => p.name);
  assert.ok(!names().includes('阿順') && !names().includes('穿皮鞋的人'));
  const moon = () => g.people(P.chapter1).find(p => p.name === '許月琴').bio.filter(f => f.text).map(f => f.text);
  assert.equal(moon().length, 3); assert.doesNotMatch(moon().join(''), /阿順|別下樓|荷包/);
  for (const t of ['租冊', '布包', '洗衣店']) g.visit(t);
  g.answer('204'); g.answer('缺角'); g.visit('門後'); g.visit('窗外'); g.answer('打結'); g.answer('兩快一慢');
  assert.ok(names().includes('阿順') && names().includes('穿皮鞋的人'));
  assert.equal(moon().length, 4); assert.match(moon().at(-1), /別下樓/); g.visit('阿順'); assert.equal(moon().length, 5); assert.match(moon().join(''), /荷包/);
});
test('見聞冊：編號正確，查到才出現，名稱不重複', () => {
  require('../lore.js'); const L = globalThis.MISTY_LORE, seen = new Set();
  for (const s of Object.values(globalThis.MISTY)) {
    const ids = new Set([...Object.keys(s.docs), ...s.topics.map(t => t.id), ...s.questions.map(q => q.id)]);
    for (const e of L[s.id]) {
      assert.ok(e.name && ['地方', '怪談', '行業', '案情'].includes(e.tab) && e.text.length, e.name);
      assert.ok(e.tab === '案情' || !seen.has(e.name), `${e.name} 重複`); seen.add(e.name);
      if (e.img) assert.ok(fs.existsSync(path.join(__dirname, '../img', e.img + '.webp')), e.img);
      const items = e.text.filter(f => f !== '＊').map(parse);
      for (const n of [...(e.needs || []), ...items.flatMap(f => [f.needs, f.until]).filter(Boolean)]) assert.ok(ids.has(n), `${e.name}：${n}`);
      for (const f of items) assert.ok((f.text || f.h) && (f.text || f.h).length <= 70, `${e.name}：${f.text}`);
    }
  }
  const g = E.create(story), names = () => g.people(L.practice).map(e => e.name);
  assert.deepEqual(names(), ['案情筆記', '代書']);
  g.visit('掛鐘'); g.answer('5/11'); g.visit('春生'); assert.deepEqual(names(), ['案情筆記', '代書', '值夜', '掛鐘']);
  g.visit('鐘錶行'); g.visit('魏太太'); assert.ok(['鐘錶行', '水門巷', '回魂'].every(n => names().includes(n)));
  g.answer('阿土'); assert.ok(!names().includes('豆漿店'), '第三題還沒解開，見聞冊不能先說出店名'); g.visit('豆漿店'); assert.ok(names().includes('豆漿店'));
});
test('每一案都有案情筆記、地方和怪談，開局就有確定的事與疑問', () => {
  for (const s of Object.values(globalThis.MISTY)) {
    const L = globalThis.MISTY_LORE[s.id], note = L[0].text.map(parse);
    assert.equal(L[0].tab, '案情'); assert.ok(L.some(e => e.tab === '怪談') && L.some(e => e.tab === '地方'), s.id);
    const open = E.create(s).people(L)[0].page; assert.ok(open.filter(f => f.h).length === 2, `${s.id} 開局兩個小標底下都要有字`);
    for (const f of note) if (f.until) assert.notEqual(f.needs, f.until, f.text);
  }
});
test('主角的感應沒聽過就不寫；配角的小傳開頭不提案子', () => {
  const P = globalThis.MISTY_PEOPLE, heard = P.me.bio.filter(f => f[1] === 'echo');
  assert.equal(heard.length, 2); assert.ok(P.me.bio.filter(f => typeof f === 'string').every(t => !/聽見|感應|死者/.test(t)));
  for (const p of P.practice) for (const f of p.bio.filter(f => typeof f === 'string')) assert.doesNotMatch(f, /值夜表|送修單|發條|零件簿|十一日|敲了三下/, p.name);
});
test('案情筆記：弄懂的疑問會劃掉，還沒查到的不會先寫出來', () => {
  const g = E.create(story), note = () => g.people(globalThis.MISTY_LORE.practice).find(p => p.name === '案情筆記').page, has = t => note().some(f => f.text?.includes(t));
  assert.deepEqual(note().filter(f => f.h).map(f => f.h), ['已經確定', '還沒弄懂']); assert.ok(has('半夜敲三下') && !has('阿土') && !has('春生'));
  g.answer('5/11'); assert.ok(!has('半夜敲三下') && has('是誰動了那座鐘')); g.visit('春生'); assert.ok(!has('阿土'));
  g.answer('阿土'); assert.ok(has('守店的是阿土') && has('他住哪裡')); g.visit('豆漿店');
  assert.ok(!has('他住哪裡') && !has('是誰動了') && has('那三下，是從哪裡來的'));
  assert.ok(note().every((f, i, a) => !f.h || a[i + 1]?.text), '小標題底下不能是空的');
});
test('第一章：敲門節奏的各種說法', () => {
  const q = ch1.questions.find(q => q.id === 'rhythm');
  for (const t of ['兩快一慢', '二快一慢', '2快1慢', '兩短一長', '快快慢', '2+1', '兩下，停一下，再一下', '先拉兩下，隔一會，再拉一下', '叩叩…叩', '叩、叩。叩', '叩叩 叩', '叩叩停叩', '先敲了兩下，停了一下，又敲了一下', '兩下，等三秒，一下', '連拉兩下停一口氣再拉一下', '兩下一下', '21', '2 1', '二、一']) assert.equal(E.judge(q, t), 'right', t);
  for (const t of ['三下', '叩叩叩', '一快兩慢', '兩慢一快', '一下停兩下', '不是兩快一慢', '叩', '兩下停十下再敲一下', '兩下停一下', '十二下再一下', '兩下一下再兩下', '叩叩叩…叩', '叩叩…叩叩', '12+1']) assert.equal(E.judge(q, t), 'wrong', t);
});
test('第一章：憑據和繩子的各種說法', () => {
  const [m, r] = ['match', 'rope'].map(id => ch1.questions.find(q => q.id === id));
  for (const t of ['缺角', '右下角', '撕口', '梅花印', '半枚印章', '印花合得起來', '裁下來的角', '三角紙', '角對得上']) assert.equal(E.judge(m, t), 'right', t);
  for (const t of ['日期', '忌四', '不是梅花印', '名字', '主角', '角色', '街角']) assert.equal(E.judge(m, t), 'wrong', t);
  for (const t of ['三個結', '打結的那條', '有結的', '繩結', '結', '打了三個結的繩子', '沒拴曬衣架的', '沒有綁在曬衣架上的那條']) assert.equal(E.judge(r, t), 'right', t);
  for (const t of ['木珠', '曬衣架那條', '沒有打結的', '左邊', '結束', '結果', '結帳']) assert.equal(E.judge(r, t), 'wrong', t);
});

const ch2 = globalThis.MISTY.chapter2;
test('第二章能從頭玩到結局，報告要留白才封得起來', () => {
  const g = E.create(ch2), q = () => g.current().id;
  g.answer('318'); assert.equal(q(), 'bag');
  g.visit('照相館'); g.answer('318那袋'); g.answer('臉盆'); assert.equal(q(), 'scar');
  g.answer('月牙，左邊分岔'); assert.equal(q(), 'scar');
  g.visit('吳家'); g.answer('月牙，左邊分岔'); assert.equal(q(), 'how');
  g.visit('裁相刀'); g.answer('不是鬼，是貼上去的'); assert.equal(q(), 'client');
  g.visit('取相簿'); g.visit('月底結帳單'); g.answer('和泰行付的'); assert.equal(q(), 'returnBox');
  g.visit('飯鋪'); g.answer('井巷的十二號'); assert.equal(q(), 'copy');
  g.seal({ 親手剪貼者: '阿芬' }); assert.equal(q(), 'copy');
  g.seal({ 親手剪貼者: '' }); assert.equal(g.state.end, true); assert.equal(g.state.docs.length, 11);
});
test('第二章：各題的各種說法', () => {
  const say = {
    bag: [['318', '三一八', '底片袋318', '袋號318', '不是317，是318', '不是 317 是 318', '不是第 317 袋，是 318 袋'], ['316', '3180', '不是318', '不是 318', '不是第 318 袋', '不是底片 318']],
    basin: [['臉盆', '洗臉盆', '不是凳子，是臉盆'], ['盆栽', '竹凳', '不是臉盆']],
    scar: [['月牙，左邊分岔', '左端分岔，像月牙', '月牙，左邊分岔，不在右邊', '月牙，左邊分岔，右邊沒有分岔', '像鉤子，左邊'], ['月牙', '左邊', '月牙 右邊分岔', '月牙，左右都分岔', '月牙，左邊沒有分岔', '月牙，分岔在右邊不在左邊']],
    how: [['貼上去的', '不是鬼，是貼上去的', '不是 鬼 是貼上去的', '不是鬼 貼上去的', '不是本人，是合成的', '從別張照片剪過來', '用剪刀剪人像放進去'], ['鬼', '剪刀', '不是貼的', '沒有剪貼', '走進去的']],
    client: [['和泰行', '向和泰行收', '不是永昌號，是和泰行'], ['永昌號', '水生', '不是和泰行', '不是 和泰行', '不是向 和泰行收', '不是 向 和泰行 收']],
    returnBox: [['井巷12號', '井巷的十二號', '井巷 12'], ['井巷2號', '12號', '井巷120號', '不是 井巷12號', '不是井巷 12 號']],
  };
  for (const [id, [right, wrong]] of Object.entries(say)) {
    const q = ch2.questions.find(q => q.id === id);
    for (const t of right) assert.equal(E.judge(q, t), 'right', `${id}：${t}`);
    for (const t of wrong) assert.notEqual(E.judge(q, t), 'right', `${id}：${t}`);
  }
});

test('版本碼是最新的（沒過就跑 node tools/version.cjs）', () => {
  for (const [f, text] of Object.entries(require('../tools/version.cjs').stamp())) assert.ok(fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n') === text, f);
});
test('字型包含遊戲裡的每一個字（缺字就跑 node tools/fonts.cjs）', () => {
  const css = fs.readFileSync(path.join(__dirname, '../fonts/fonts.css'), 'utf8');
  for (const family of ['Cactus Classical Serif', 'Iansui']) {
    const have = new Set([...css.matchAll(new RegExp(`font-family:"${family}".*?unicode-range:([^}]+)`, 'g'))].flatMap(m => m[1].split(',')));
    assert.deepEqual(require('../tools/fonts.cjs').characters().filter(c => !have.has('U+' + c.codePointAt(0).toString(16))), [], family);
  }
});

test('序：沒問過春生就答對，會指回春生，補查後自動過關；舊存檔也走得完', () => {
  const g = E.create(story); g.answer('5/11');
  assert.match(g.answer('阿土').at(-1).text, /春生/); assert.equal(g.current().id, 'night');
  g.visit('春生'); assert.equal(g.current().id, 'home'); g.visit('豆漿店'); assert.equal(g.state.end, true);
  // 舊版沒拿到字條也能過第二題，存檔會停在第三題
  const old = E.create(story); old.answer('5/11'); old.state.done.push('night');
  const o = E.create(story, JSON.parse(JSON.stringify(old.state))); assert.equal(o.current().id, 'home');
  for (let i = 0; i < 2; i++) assert.match(o.visit('豆漿店').at(-1).text, /春生/);
  o.visit('春生'); o.visit('豆漿店'); assert.equal(o.state.end, true);
});
test('提示會跳過玩家已經查過的步驟，次數不多算', () => {
  const s = JSON.parse(JSON.stringify(story)), q = s.questions[0], id = s.topics[0].id;
  q.hints = [{ text: '先查這裡', until: id }, '再想想', '最後一段'];
  const a = E.create(s); assert.equal(a.hint()[0].text, '先查這裡'); assert.equal(a.hint()[0].text, '再想想'); assert.equal(a.hintsUsed(), 2);
  const b = E.create(s); b.state.done.push(id);
  assert.equal(b.hint()[0].text, '再想想'); assert.equal(b.hintsUsed(), 1);
  assert.equal(b.hint()[0].text, '最後一段'); assert.equal(b.hintsUsed(), 2);
  q.hints[0].until = '沒有這個編號'; assert.ok(E.validate(s).some(x => /沒有這個編號/.test(x)));
});

test('畫面程式沒有同名函式（後面的會默默蓋掉前面的，翻證物的箭頭就這樣壞過）', () => {
  const root = path.join(__dirname, '..');
  for (const f of fs.readdirSync(root).filter(f => f.endsWith('.js'))) {
    const names = [...fs.readFileSync(path.join(root, f), 'utf8').matchAll(/^(?:async )?(?:function|const|let) (\w+)/gm)].map(m => m[1]);
    assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), [], f);
  }
});
test('底部只有輸入欄；待解和思考釘在右側，作答在待解便條，文字裡不再提舊按鈕', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), html = read('index.html');
  const bar = /<section id="ask">([\s\S]*?)<\/section>/.exec(html)[1];
  assert.deepEqual([...bar.matchAll(/<(?:input|button)[^>]*?(?:id="(\w+)"|aria-label="([^"]+)")/g)].map(m => m[1] || m[2]), ['text', '去查']);
  assert.match(html, /<div id="tags"><button id="todo"[^>]*>待解<\/button><button id="hint">思考<\/button><\/div>/);
  assert.match(bar, /placeholder="想查什麼？"/); assert.match(html, /id="todo"/); assert.match(html, /<dialog id="note"/);
  for (const f of ['engine.js', ...fs.readdirSync(dir).map(f => 'story/' + f)]) assert.doesNotMatch(read(f), /切到「/, f);
});
test('相片只跟劇本指定的那幾張對照，而且兩邊互相找得到', () => {
  for (const s of Object.values(globalThis.MISTY)) for (const [id, d] of Object.entries(s.docs)) for (const o of d.with || []) {
    assert.ok(s.docs[o]?.image, `${s.id} 的 ${id}：${o}`); assert.ok(s.docs[o].with?.includes(id), `${o} 要能對照回 ${id}`);
  }
  assert.equal(globalThis.MISTY.chapter2.docs.doors.with, undefined);   // 試相三張自己換著看就好
});
test('後續叫人去看的東西，照著字面寫也查得到', () => {
  const at = (id, steps, words, got) => { for (const w of words) { const g = E.create(globalThis.MISTY[id]); for (const s of steps) s[0] === '=' ? g.answer(s.slice(1)) : g.visit(s); g.visit(w); assert.ok(g.state.done.includes(got), `${id}：${w}`); } };
  const one = ['布包', '=204', '洗衣店', '=撕口對得上'];
  at('chapter1', one, ['蓑衣底下', '蓑衣'], 'door'); at('chapter1', one, ['窗外'], 'window');
  at('chapter1', [...one, '窗外', '門後', '=打了三個結的那條', '=叩叩、停一下、叩'], ['店主', '她的章', '布包裡的針線袋'], 'owner');
  at('chapter2', ['照相館', '=318那袋', '=臉盆', '吳家', '=月牙，左邊分岔', '裁相刀', '=不是鬼，是貼上去的'], ['背後的號碼', '相片背後的號碼', '票號', '取相簿'], 'book');
});
test('街圖和描圖紙：對得到彼此，座標在圖內，也有文字可以讀', () => {
  const inside = (size, pts, where) => pts.forEach(p => assert.ok(p.length === 2 && p.every(v => v >= 0 && v <= size), `${where}：${p}`));
  for (const s of Object.values(globalThis.MISTY)) for (const [id, d] of Object.entries(s.docs)) {
    if (!d.map && !d.trace) continue;
    const m = d.map || s.docs[d.trace.on]?.map, where = `${s.id} 的 ${id}`; assert.ok(m, `${where}：找不到街圖`);
    assert.ok(d.body.some(b => b.photo), `${where}：要有文字說明`);
    if (d.map) { for (const l of m.lanes) inside(m.size || 600, l.pts, where); inside(m.size || 600, [...(m.doors || []), ...(m.marks || [])].map(x => x.at), where); }
    else inside(m.size || 600, [...d.trace.pts, ...(d.trace.stops || []).map(x => x.at)], where);
  }
});

test('可以摺的紙：兩半欄數一樣，字數放得下，也算進證物字數', () => {
  for (const s of Object.values(globalThis.MISTY)) for (const [id, d] of Object.entries(s.docs)) for (const { fold } of d.body.filter(b => b.fold)) {
    const where = `${s.id} 的 ${id}`; assert.equal(fold.marks.length, fold.heads.length, where); assert.ok(fold.marks.length >= 3 && fold.marks.length <= 5, where);
    assert.ok(fold.heads.every(t => t.length <= 5) && fold.marks.every(t => t.length <= 3), where); assert.equal(new Set(fold.marks).size, fold.marks.length, where);
  }
  const story = structuredClone(globalThis.MISTY.practice), id = Object.keys(story.docs)[0]; story.docs[id].body = [{ fold: { marks: ['字'.repeat(150)], heads: ['字'.repeat(60)] } }];
  assert.ok(E.validate(story).some(x => x.includes('200')));
});
test('日期寫成「初六」也看得懂', () => {
  const q = { type: 'date', accept: ['7月6日'] };
  for (const t of ['七月初六', '7月初六', '七月 初六', '七月初六日', '民國四十七年七月初六']) assert.equal(E.judge(q, t), 'right', t);
  assert.equal(E.judge(q, '初六'), 'partial'); assert.equal(E.judge(q, '七月初七'), 'wrong'); assert.equal(E.judge(q, '初七'), 'wrong');
  assert.equal(E.judge(q, '七月初'), 'partial'); assert.equal(E.judge(q, '初六十'), 'format');
  assert.equal(E.judge({ type: 'date', accept: ['7月10日'] }, '七月初十'), 'right');
});

const ch3 = globalThis.MISTY.chapter3;
test('第三章能從頭玩到結局：猜對還要看過證物，報告要留白', () => {
  const g = E.create(ch3), q = () => g.current().id;
  g.answer('幫老闆撿帽子'); g.answer('第三站'); assert.equal(q(), 'stop'); g.visit('提盒'); assert.equal(q(), 'address');
  g.answer('榕巷的六號'); g.visit('街圖'); assert.equal(q(), 'address'); g.visit('描圖紙'); assert.equal(q(), 'tree');
  g.answer('後面相通'); g.visit('木匠'); assert.equal(q(), 'tree'); g.visit('小窗'); assert.equal(q(), 'broker'); assert.ok(g.state.docs.includes('dual'));
  g.visit('月曆'); g.visit('契紙'); g.answer('經手的賴德發'); g.visit('取送簿'); g.answer('七月初六'); assert.equal(q(), 'copy');
  g.seal({ 明晚住處: '榕巷' }); assert.equal(q(), 'copy'); g.seal({ 明晚住處: '' }); assert.equal(g.state.end, true); assert.equal(g.state.docs.length, 9);
});
test('第三章：各題的各種說法', () => {
  const say = {
    trick: [['帽子', '掉下來的帽子', '老闆頭上那頂帽子'], ['手帕', '不是帽子', '帽子或手帕']],
    stop: [['三', '第三站', '第三順位', '不是第二站，是第三站'], ['二', '第四站', '第三或第四站', '不是第三站', '第十三站', '三層', '3號', '井巷三號']],
    address: [['榕巷六號', '榕巷的六號', '六號榕巷', '榕巷六號那扇門', '第三站，榕巷六號'], ['六號', '榕巷十六號', '榕巷六十號', '榕巷五號或六號', '榕巷六號對面', '井巷三號', '不是榕巷六號']],
    tree: [['後面相通', '同一個院子', '兩扇門共用一座天井', '他沒走街上，走天井', '不用走外面，從裡面穿過去', '從榕巷六號的天井走到井巷十二號', '從屋裡直接遞過去', '穿過楊桃天井到井巷', '穿過楊桃樹的天井到井巷', '從楊桃樹天井走過去', '從灶間後面的天井走到井巷', '兩間屋子後面打通', '後門通井巷十二號', '同一間房子前後門', '六號通到十二號', '兩門相通，穿過種楊桃的天井直接從後門放出來', '直接從屋後天井送過去', '前門榕巷六號後門井巷十二號', '前門在榕巷六號，後門在井巷十二號', '井巷十二號是後門，榕巷六號是前門', '兩棟屋子背後相連', '拆了木籬從天井走過去', '兩戶合用同一個院子', '沒經過新街，從天井穿過去'], ['同一棟房子', '沒有打通', '六號不通十二號', '天井種了楊桃樹', '從小窗看見有楊桃的天井', '楊桃', '後門', '不相通', '後面沒有通', '盒子洗過了', '用傘遮', '從天井看到楊桃樹', '從屋後天井看見楊桃', '前門榕巷六號', '後門井巷十二號', '前門榕巷六號後門井巷十號', '屋子後面有磚牆擋住', '把提盒從窗戶遞出去', '只是隔壁鄰居', '兩家各自有天井']],
    broker: [['賴德發', '賴德發這個人', '不是黃添，是賴德發'], ['黃添', '何春', '賴德發或黃添']],
  };
  for (const [id, [right, wrong]] of Object.entries(say)) {
    const q = ch3.questions.find(q => q.id === id);
    for (const t of right) assert.equal(E.judge(q, t), 'right', `${id}：${t}`);
    for (const t of wrong) assert.notEqual(E.judge(q, t), 'right', `${id}：${t}`);
  }
});
test('第三章：交給周伯的底聯不能寫出住戶姓氏、藏身處和取送簿', () => {
  const r = ch3.questions.at(-1); assert.doesNotMatch(r.fields.map(f => f.label + (f.value || '')).join(), /榕巷|天井|郭|蔡|陳|送衣|玉枝|阿泉/);
});
test('每一案結案都有整理：動機講明白，月琴的下落每章都交代', () => {
  for (const s of Object.values(globalThis.MISTY)) {
    assert.ok(s.recap.known.length >= 2 && s.recap.open.length >= 1, s.id);
    if (s.id !== 'practice') assert.match(JSON.stringify(s.recap), /月琴/, s.id);
  }
  // 第二章：買房子的、送飯的、找月琴的，都要在必經的台詞裡叫得出是誰
  const said = ch2.questions.find(q => q.id === 'client').then.say.map(l => l.text || l).join('');
  for (const w of [/水生.*買林家的房子/, /先害人被抓.*低價買走房子/, /打聽替爹送飯的人/, /許月琴/]) assert.match(said, w);
});
test('第三章：住戶為什麼躲、誰逼的、跟月琴的關係，都在必經台詞裡講到', () => {
  const s = globalThis.MISTY.chapter3, said = id => s.questions.find(q => q.id === id).then.say.map(l => l.text || l).join('');
  assert.match(s.start.say[0], /井巷十二號.*底片/);
  assert.match(said('trick'), /外甥.*林太太.*先別賣/); assert.match(said('tree'), /不肯賣屋.*砸窗.*把屋子買下來/);
  assert.match(said('missingDay'), /照著取送簿.*月琴/);
});
test('吳家為什麼也收到假相片：第二章先留疑問，第三章的必經台詞解開', () => {
  const s = globalThis.MISTY.chapter3, wu = ch2.topics.find(t => t.id === 'other').say.join('');
  assert.match(wu, /屋主.*搬走.*租的/); assert.ok(ch2.recap.open.some(t => /吳家.*租/.test(t)));
  assert.match(s.questions.find(q => q.id === 'tree').then.say.map(l => l.text || l).join(''), /沒有屋子可賣.*嚇屋主趕人/);
  assert.ok(s.recap.known.some(([q, a]) => /吳家.*租/.test(q) && /空屋/.test(a)));
});

const ch4 = globalThis.MISTY.chapter4;
test('第四章能從頭玩到結局：線索沒看過就不過關，代筆人要留白', () => {
  const g = E.create(ch4), q = () => g.current()?.id;
  g.visit('家書'); g.answer('七月十八日'); assert.equal(q(), 'day'); g.visit('兒子的來信'); assert.equal(q(), 'stall');
  g.visit('舊家書'); g.visit('渡口'); g.answer('茶攤前'); assert.equal(q(), 'stall'); g.answer('修傘攤旁邊'); assert.equal(q(), 'returnDay');
  g.answer('8/2'); assert.equal(q(), 'returnDay'); g.visit('底稿'); assert.equal(q(), 'agent');
  for (const t of ['字條', '月曆', '契紙']) g.visit(t);
  g.answer('賴德發'); assert.equal(q(), 'agent'); g.answer('黃添'); assert.equal(q(), 'purpose');
  for (const t of ['請款單', '散頁', '板壁', '木匠']) g.visit(t);
  g.answer('看屋收訂金'); assert.equal(q(), 'tonight');
  g.visit('阿泉'); g.visit('回條'); g.answer('針收到了，線呢'); assert.equal(q(), 'copy');
  assert.match(text(g.seal({ 寫信的人: '何春' })), /躲得了/); assert.equal(q(), 'copy');
  g.seal({ 寫信的人: '' }); assert.equal(g.state.end, true); assert.equal(g.state.docs.length, Object.keys(ch4.docs).length);
});
test('第四章：各題的各種說法', () => {
  const say = {
    day: [['7/18', '七月十八', '七月十八日晚上'], ['七月九日', '7/16', '七月廿一日', '八月二日']],
    stall: [['修傘攤', '修傘的旁邊', '何春', '修傘攤旁邊那攤', '不是茶攤，是修傘攤', '補傘攤旁', '修理雨傘的隔壁'], ['茶攤前', '樹下', '不在修傘攤旁', '不是修傘攤']],
    returnDay: [['八月二日', '8/2', '八月初二'], ['8/5', '8/8', '7/21', '7/31']],
    agent: [['黃添', '是黃添'], ['何春', '賴德發', '葉進']],
    purpose: [['看屋收訂', '客人來看屋，黃添收訂金', '帶客人看兩間店面，收訂金', '收訂金，帶買主看房子', '客人看店，付一成', '趁兒子沒回來，帶客人看屋收訂金', '看房付頭款', '客人來看房子，黃添要收客人的訂錢', '看屋，收訂金不是尾款'],
      ['看屋', '收訂金', '拆牆', '過戶', '看房子談價錢', '看屋確定', '不是看屋收訂金', '賣房子', '看屋收全款', '看屋收尾款', '看屋收錢', '看屋收十一成']],
    tonight: [['針收到了，線呢？', '線呢', '針', '借針那句', '不是補衫，是針收到了', '後面問線的那句', '那根針', '借針', '最後一句', '第二句', '針的那句', '有針的那一句', '提到針的句子', '收到針卻沒收到線', '收到針，但是沒有線', '針收到了，沒收到線', '針到了線沒到'], ['線索', '針不見了', '沒有收到針', '沒收到那根針', '針還沒收到', '針沒有收到', '沒有針', '針線', '有針線活的那句', '縫衣針很貴', '補衫', '補天', '飯錢清', '△七', '針沒收到']],
  };
  for (const [id, [right, wrong]] of Object.entries(say)) {
    const q = ch4.questions.find(q => q.id === id);
    for (const t of right) assert.equal(E.judge(q, t), 'right', `${id}：${t}`);
    for (const t of wrong) assert.notEqual(E.judge(q, t), 'right', `${id}：${t}`);
  }
});
test('第四章：底稿摺回去，每個日期對到的欄頭和答案一致', () => {
  const { marks, heads } = ch4.docs.draft.body.find(b => b.fold).fold, under = h => marks[marks.length - 1 - heads.indexOf(h)];
  assert.equal(under('八月返家'), '二日'); assert.equal(under('七月交信'), '廿一日');   // 廿一日和信末日期相同，玩家能自己驗證摺法
  assert.match(ch4.docs.home.body[0].hand, /七月廿一日$/); assert.equal(E.judge(ch4.questions.find(q => q.id === 'returnDay'), '八月' + under('八月返家')), 'right');
});
test('第四章：何春為何相信、黃添要什麼、月琴的下落，都在必經台詞裡講到', () => {
  const said = id => { const q = ch4.questions.find(q => q.id === id); return [...q.then.say, ...q.proof.flatMap(p => ch4.topics.find(t => t.give?.includes(p)).say)].map(l => l.text || l).join(''); };
  assert.match(said('stall'), /回鄉.*陳伯過身.*認得他兒子的字.*買屋沒談成/); assert.match(said('returnDay'), /哄兒子把鑰匙交出去/);
  assert.match(said('purpose'), /訂錢一收.*只能認賠.*郭家.*陳家/); assert.match(said('tonight'), /月琴今晚還活著/);
});
test('第四章：交給周伯的底聯不提代筆人、月琴、買方、證人，也看不出假信已識破', () => {
  const r = ch4.questions.at(-1); assert.doesNotMatch(JSON.stringify(r.fields.map(f => [f.label, f.value || ''])), /何春|月琴|黃添|和泰|阿泉|玉枝|木匠|渡口|陳|過世|七月/);
});
test('跨章的人物：後一章只寫新增的段落，不重抄前章', () => {
  const P = globalThis.MISTY_PEOPLE, texts = p => (p.bio || []).filter(f => f !== '＊').map(f => parse(f).text);
  for (const s of Object.values(globalThis.MISTY)) for (const p of P[s.id].filter(p => p.from)) {
    const old = texts(P[p.from].find(o => o.name === p.name));
    for (const t of texts(p).filter(t => !old.includes(t))) for (const o of old) for (let i = 0; i + 14 <= t.length; i++) assert.ok(!o.includes(t.slice(i, i + 14)), `${s.id} ${p.name}：${t.slice(i, i + 14)}`);
  }
});
test('第四章：店主一提到木匠就查得到，再查一次問出約條；先看舊家書再去渡口，話也接得上', () => {
  const g = E.create(ch4);
  for (const t of ['家書', '兒子的來信']) g.visit(t);
  g.answer('7/18'); g.visit('舊家書'); assert.doesNotMatch(text(g.visit('渡口')), /還差舊家書/);
  g.answer('修傘攤'); g.visit('底稿'); g.answer('8/2'); for (const t of ['字條', '月曆', '契紙']) g.visit(t);
  g.answer('黃添'); g.visit('請款單'); assert.match(text(g.visit('春雨')), /木匠/);
  g.visit('木匠'); assert.ok(g.state.docs.includes('work')); g.visit('木匠'); assert.ok(g.state.docs.includes('deal'));
});
test('圖的下面不放「看不清楚，讀文字」', () => {
  const root = path.join(__dirname, '..');
  for (const f of fs.readdirSync(root).filter(f => /\.(js|html|css)$/.test(f))) assert.doesNotMatch(fs.readFileSync(path.join(root, f), 'utf8'), /讀文字|看不清楚，|'details'|<details/, f);
});
