// 《霧中的臺灣》核心：輸入判定與進度。不碰畫面，瀏覽器和 Node 都能用。
(function (root) {
  'use strict';

  /* ---------- 文字整理 ---------- */
  const DIGIT = { 零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 壹: 1, 貳: 2, 參: 3, 肆: 4, 伍: 5, 陸: 6, 柒: 7, 捌: 8, 玖: 9 };
  const UNIT = { 十: 10, 拾: 10, 百: 100, 佰: 100, 千: 1000, 仟: 1000 };
  const NUM = '[零〇一二兩三四五六七八九壹貳參肆伍陸柒捌玖十拾百佰千仟廿卅]+';

  function chineseNumber(text) {
    const s = text.replace(/廿/g, '二十').replace(/卅/g, '三十');
    if (![...s].some(c => UNIT[c])) return [...s].map(c => DIGIT[c]).join('');
    let total = 0, n = 0;
    for (const c of s) {
      if (UNIT[c]) { total += (n || 1) * UNIT[c]; n = 0; } else n = DIGIT[c];
    }
    return String(total + n);
  }

  const base = text => String(text ?? '').normalize('NFKC').toLowerCase().replace(/台/g, '臺').replace(/号/g, '號').trim();
  const clean = text => base(text).replace(/[^\p{L}\p{N}]/gu, '');
  const digits = text => clean(text).replace(new RegExp(NUM, 'g'), chineseNumber);

  // 去掉口語贅字：「我覺得是阿土吧」→「阿土」
  function trim(text) {
    return clean(text)
      .replace(/^(我(想|覺得|認為|猜|要)?)?(應該|可能|大概)?(就)?(是|去|找|問|查|調查|拜訪|看)?(一下)?/, '')
      .replace(/(吧|嗎|呢|啊|了)+$/, '');
  }
  const forms = text => [...new Set([clean(text), trim(text), digits(text), digits(trim(text))])].filter(Boolean);
  const same = (text, key) => forms(text).some(f => f === clean(key) || f === digits(key));

  // 日期：1958/10/11、民國47年10月11日、47.10.11、十月十一日、1011 都看得懂。
  function parseDate(text) {
    const s = base(text).replace(new RegExp(NUM, 'g'), chineseNumber).replace(/\s+/g, '');
    let m, y, mo, d;
    if ((m = /(?:(民國|西元)?(\d{2,4})年)?(\d{1,2})月(?:(\d{1,2})[日號]?)?/.exec(s))) [, , y, mo, d] = m;
    else if ((m = /(?:民國)?(\d{2,4})[/.\-](\d{1,2})[/.\-](\d{1,2})/.exec(s))) [, y, mo, d] = m;
    else if ((m = /^\D*(\d{1,2})[/.\-](\d{1,2})\D*$/.exec(s))) [, mo, d] = m;
    else if ((m = /^(\d{4})(\d{2})(\d{2})$/.exec(s))) [, y, mo, d] = m;
    else if ((m = /^(\d{2})(\d{2})$/.exec(s))) [, mo, d] = m;
    else if ((m = /^\D*(\d{1,2})[日號]\D*$/.exec(s))) [, d] = m;
    else return null;
    const n = v => (v === undefined ? null : Number(v));
    y = n(y); mo = n(mo); d = n(d);
    if (y !== null && y < 1000) y += 1911;
    if ((mo !== null && (mo < 1 || mo > 12)) || (d !== null && (d < 1 || d > 31))) return null;
    return { y, m: mo, d };
  }

  // 回傳 right / partial / wrong / format
  function judge(question, text) {
    if (question.type === 'date') {
      const got = parseDate(text), want = parseDate(question.accept[0]);
      if (!got) return 'format';
      if ((got.m !== null && got.m !== want.m) || (got.d !== null && got.d !== want.d)) return 'wrong';
      if (got.y !== null && want.y !== null && got.y !== want.y) return 'partial';
      return got.m === null || got.d === null ? 'partial' : 'right';
    }
    // pattern：開放式回答（例如「怎麼敲」），比對保留標點的原句，因為停頓可能只寫成「叩叩…叩」
    if (question.pattern) {
      // 「不是鬼，是貼上去的」：先拿掉否定的那半句，只看玩家真正主張的部分
      // 空格通常等於逗號，但「不是第 318 袋」「不是向 和泰行收」的空格還在同一句裡
      const raw = base(text).replace(new RegExp(NUM, 'g'), chineseNumber).replace(/(?:不是|並非|不對)\s*(?:[第向跟找去在給由被那這個]\s*)*(?:[^,.。;；、\s]|\s+(?=\d))*?(?=而?是|[,.。;；、]|\s+(?!\d)|$)/g, '');
      const no = question.reject && new RegExp(question.reject).test(raw);
      return !no && new RegExp(question.pattern).test(raw) ? 'right' : 'wrong';
    }
    if (question.accept.some(key => same(text, key))) return 'right';
    // 「許月琴的妹妹」含有「許月琴」，但不是同一個人，所以只算接近。
    return question.accept.some(key => clean(key).length > 1 && clean(text).includes(clean(key))) ? 'partial' : 'wrong';
  }

  /* ---------- 查訪 ---------- */
  function mentions(text, key) {
    const t = digits(text), k = digits(key);
    if (/^\d+$/.test(k)) return new RegExp(`(^|\\D)${k}(\\D|$)`).test(t);
    return k.length > 1 && t.includes(k);
  }
  // 同一個詞在不同段落可以有不同結果：還沒問過的優先，其次取劇本裡較後面的。
  function findTopic(topics, text, done) {
    const best = list => list.filter(t => !done.includes(t.id)).at(-1) || list.at(-1);
    const exact = topics.filter(t => t.keys.some(k => same(text, k)));
    if (exact.length) return best(exact);
    let keys = [...new Set(topics.flatMap(t => t.keys).filter(k => mentions(text, k)))];
    keys = keys.filter(k => !keys.some(o => o !== k && digits(o).includes(digits(k))));
    if (!keys.length) return null;
    const common = topics.filter(t => keys.every(k => t.keys.includes(k)));
    return common.length ? best(common) : 'many';
  }

  /* ---------- 進度 ---------- */
  const SAY = {
    unknown: ['我想了想，手上沒有東西能帶我到那裡。', '我在筆記本上寫下這幾個字，又劃掉了。', '問了一圈，沒有人接話。'],
    many: '一次查一件事。先寫一個人、一個地方，或一樣東西。',
    long: '寫短一點。一個名字、一個地方，或一個日期就夠了。',
    wrong: ['對不上。我把證物又看了一遍。', '說不通，手上還有東西和這個答案打架。', '我寫下來，看了很久，還是擦掉了。'],
    partial: '接近了，但還不夠準。',
    partialDate: '日期只對了一部分。把年、月、日再核對一次。',
    format: '這裡要寫的是日期，例如「3月5日」。',
    again: '這裡已經問過了。',
    toAnswer: '這像是答案，不是要去的地方。先切到「回答問題」再寫。',
    unproven: '說得通，可是手上的證據還不夠。',
    unsure: '我能確定嗎？沒有把握的欄位，可以留空。',
    noQuestion: '眼前沒有要回答的問題，先去查訪吧。',
    silence: '……什麼都沒有。',
  };
  const VERSION = 1;

  function create(story, saved) {
    const ok = saved && saved.v === VERSION && saved.story === story.id;
    const s = ok ? saved : { v: VERSION, story: story.id, docs: [], done: [], log: [], hints: {}, misses: 0, end: false, report: null };
    s.docs = s.docs.filter(id => story.docs[id]);
    let fresh = [];
    const push = e => { s.log.push(e); fresh.push(e); };
    const line = l => push(typeof l === 'string' ? { text: l } : { ...l });
    const has = needs => (needs || []).every(id => s.done.includes(id) || s.docs.includes(id));
    const topics = () => story.topics.filter(t => has(t.needs));
    const current = () => (s.end ? null : story.questions.find(q => !s.done.includes(q.id) && has(q.needs)) || null);
    const pick = list => list[s.misses++ % list.length];

    function apply(result) {
      (result.say || []).forEach(line);
      for (const id of result.give || []) if (!s.docs.includes(id)) { s.docs.push(id); push({ doc: id }); }
      if (result.end) s.end = true;
    }
    function settle() {   // 「找到某處」這類問題，查訪到了就算解開
      let q;
      while ((q = current()) && q.by && s.done.includes(q.by)) { s.done.push(q.id); if (q.then) apply(q.then); }
    }
    const act = fn => (...args) => { fresh = []; fn(...args); return fresh; };

    const visit = text => {
      if (!clean(text)) return;
      push({ me: true, mode: '查訪', text: String(text).trim() });
      const t = findTopic(topics(), text, s.done);
      if (!t && current()?.type === 'date' && parseDate(text)) return line(SAY.toAnswer);   // 不管對錯都這樣回，不洩漏答案
      if (!t) return line(clean(text).length > 14 ? SAY.long : pick(SAY.unknown));
      if (t === 'many') return line(SAY.many);
      if (s.done.includes(t.id)) return (t.again || [SAY.again]).forEach(line);
      s.done.push(t.id);
      apply(t);
      settle();
    };
    const answer = text => {
      const q = current();
      if (q && q.by) return visit(text);
      if (!clean(text)) return;
      push({ me: true, mode: '回答', text: String(text).trim() });
      if (!q || q.type === 'report') return line(SAY.noQuestion);
      const verdict = judge(q, text);
      if (verdict === 'right' && !has(q.proof)) return (q.unproven || [SAY.unproven]).forEach(line);
      if (verdict === 'right') { s.done.push(q.id); apply(q.then); return settle(); }
      const near = (q.near || []).find(n => n.match.some(k => same(text, k) || (q.type === 'date' && sameDate(text, k))));
      if (near) return near.say.forEach(line);
      if (verdict === 'format') return line(SAY.format);
      if (verdict === 'partial') return line(q.type === 'date' ? SAY.partialDate : SAY.partial);
      line(pick(q.wrong || SAY.wrong));
    };
    const sameDate = (a, b) => { const x = parseDate(a), y = parseDate(b); return Boolean(x && y && x.m === y.m && x.d === y.d); };
    // 交報告：沒有把握的欄位要能留白。blank 欄位填了內容，只會被退回來再想一次。
    const seal = values => {
      const q = current();
      if (!q || q.type !== 'report') return;
      for (const f of q.fields.filter(f => f.blank)) {
        const v = clean(values[f.label]);
        if (v && !/^(不詳|未知|不明|不知道|無|空白|待查|不確定)$/.test(v)) {
          const known = (f.known || []).find(k => k.match.some(m => same(v, m) || mentions(v, m)));
          return line(known ? known.say : SAY.unsure);
        }
      }
      s.report = Object.fromEntries(q.fields.map(f => [f.label, f.blank ? clean(values[f.label]) : f.value]));
      s.done.push(q.id); apply(q.then); settle();
    };
    const hint = () => {
      const q = current();
      if (!q || !q.hints) return;
      const n = Math.min((s.hints[q.id] || 0) + 1, q.hints.length);
      s.hints[q.id] = n;
      push({ hint: n, of: q.hints.length, text: q.hints[n - 1] });
    };
    const listen = id => {
      const doc = story.docs[id];
      if (!s.docs.includes(id) || doc.echo === undefined) return;
      push({ echo: true, silent: !doc.echo, text: doc.echo || doc.silence || SAY.silence });
    };

    if (!s.log.length) apply(story.start);
    fresh = [];
    return { state: s, story, current, visit: act(visit), answer: act(answer), hint: act(hint), seal: act(seal), listen: act(listen), hintsUsed: () => Object.values(s.hints).reduce((a, b) => a + b, 0) };
  }

  /* ---------- 劇本檢查：給寫劇本的人用 ---------- */
  const LIMIT = { line: 60, say: 8, doc: 200 };
  function docText(doc) {
    return (doc.body || []).map(b => typeof b === 'string' ? b : b.hand || b.stamp || b.seal || b.photo || (b.table || []).flat().map(c => (typeof c === 'string' ? c : c.late)).join('')).join('');
  }
  function validate(story) {
    const bad = [], ids = new Set();
    const say = (where, lines) => {
      if ((lines || []).length > LIMIT.say) bad.push(`${where}：一次最多 ${LIMIT.say} 句，現在 ${lines.length} 句`);
      for (const l of lines || []) { const t = typeof l === 'string' ? l : l.text; if (t.length > LIMIT.line) bad.push(`${where}：這句超過 ${LIMIT.line} 字「${t.slice(0, 12)}…」`); }
    };
    const give = (where, r) => (r.give || []).forEach(id => story.docs[id] || bad.push(`${where}：沒有證物 ${id}`));
    for (const id of [...Object.keys(story.docs), ...story.topics.map(t => t.id), ...story.questions.map(q => q.id)]) {
      if (ids.has(id)) bad.push(`編號重複：${id}`);
      ids.add(id);
    }
    for (const [id, d] of Object.entries(story.docs)) if (docText(d).length > LIMIT.doc) bad.push(`證物 ${id}：超過 ${LIMIT.doc} 字`);
    say('開場', story.start.say); give('開場', story.start);
    for (const t of story.topics) { say(`查訪 ${t.id}`, t.say); say(`查訪 ${t.id} 重問`, t.again); give(`查訪 ${t.id}`, t); }
    for (const q of story.questions) {
      const w = `問題 ${q.id}`;
      if (q.type === 'report') {
        if (!q.fields?.some(f => f.blank) || !q.then) bad.push(`${w}：報告要有可留白的欄位和 then`);
      } else if (!q.hints || q.hints.length !== 3) bad.push(`${w}：要有三段提示`);
      if (q.by) { if (!story.topics.some(t => t.id === q.by)) bad.push(`${w}：沒有查訪 ${q.by}`); }
      else if (q.type !== 'report') {
        if (!(q.pattern || q.accept?.length) || !q.then) { bad.push(`${w}：要有 accept 和 then`); continue; }
        if (q.type === 'date' && !parseDate(q.accept[0])) bad.push(`${w}：看不懂日期 ${q.accept[0]}`);
        if (q.accept?.some(a => clean(a).length > 1 && clean(q.ask).includes(clean(a)))) bad.push(`${w}：題目裡直接寫出答案`);
      }
      if (q.then) { say(w, q.then.say); give(w, q.then); }
      for (const n of q.near || []) { say(`${w} 接近答案`, n.say); if (!q.by && n.match.some(k => judge(q, k) === 'right')) bad.push(`${w}：near 裡放了正確答案`); }
    }
    for (const x of [...story.topics, ...story.questions]) for (const n of [...(x.needs || []), ...(x.proof || [])]) if (!ids.has(n)) bad.push(`${x.id}：需要的 ${n} 不存在`);
    // 從開場一路走到底，確認每一步都走得到
    const got = new Set(story.start.give || []); let end = false, moved = true;
    const take = (id, r) => { got.add(id); (r?.give || []).forEach(g => got.add(g)); if (r?.end) end = true; moved = true; };
    while (moved) {
      moved = false;
      for (const x of [...story.topics, ...story.questions]) {
        if (got.has(x.id) || ![...(x.needs || []), ...(x.proof || [])].every(n => got.has(n)) || (x.by && !got.has(x.by))) continue;
        take(x.id, x.keys ? x : x.then);
      }
    }
    for (const id of ids) if (!got.has(id)) bad.push(`走不到：${id}`);
    if (!end) bad.push('沒有結局（end: true）');
    return bad;
  }

  const api = { create, judge, parseDate, validate, clean, VERSION };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MistyEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
