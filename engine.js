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
    const s = base(text).replace(new RegExp(NUM, 'g'), chineseNumber).replace(/\s+/g, '').replace(/初(10|[1-9])(?!\d)日?/g, '$1日');   // 「初六」就是六日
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
    if (question.type === 'date') {   // 511 只有在這裡才當成 5/11，免得和房號混在一起
      const got = parseDate(String(text).normalize('NFKC').trim().replace(/^(\d)(\d{2})$/, '$1/$2')), want = parseDate(question.accept[0]);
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

  /* ---------- 查不到時的回話 ----------
     只看玩家寫的字屬於哪一類、有沒有在手記或證物裡出現過，完全不看劇本的查訪清單，
     所以「猜對但時候未到」和「真的無關」聽起來一樣，不會洩漏。 */
  const KIND = [
    ['ask', /誰|什麼|甚麼|怎麼|怎樣|如何|為何|哪|幾|多少|是不是|有沒有|[嗎呢?？]$/],
    ['number', /^\d+$/],
    ['time', /^\d+[年月日號點時分天].*$|^(昨|今|明|前|後|當)(天|晚|夜|日|早)|^(半夜|早上|晚上|中午|下午|凌晨|時間|日期)$/],
    ['law', /警察|警員|警局|警官|派出所|分局|憲兵|警總|警備|特務|管區|報警|報案|法院|官府|政府/],
    ['ghost', /鬼|幽靈|冤魂|亡魂|鬼魂|道士|法師|乩童|師公|符咒|神明|妖怪/],
    ['truth', /死因|原因|真相|動機|祕密|秘密|兇手|凶手|犯人|嫌犯|幕後/],
    ['self', /^(我|自己|我自己|沈硯生|硯生|偵探)$/],
    ['deed', /^(開|關|修|敲|拉|推|撬|踢|拆|偷|打開?|看)[門窗鐘鎖繩線牆櫃箱](?![聲槌錘])/],
    ['person', /先生|太太|小姐|女士|老闆|闆娘|頭家|夥計|學徒|房東|房客|鄰居|客人|家屬|委託人|孩子|小孩|兒子|女兒|妻子|丈夫|師傅|師母|醫生|老師|學生|司機|車夫|工人|店員|記者|和尚|[伯叔嬸姨姑婆公爺奶爸媽爹娘兄弟姊姐妹]$|^阿.{1,2}$|[人主差兵販匠婦]$|男子|女子|父親|母親|朋友|同事/],
    ['place', /[街路巷弄店行館所局廟寺站橋河溪港市場院校園樓房室家鋪舖廠庫鄉鎮縣村廊井邊間頂]$|碼頭|門口|附近|隔壁|對面|樓上|樓下|後門|巷口|街口|臺北|基隆/],
    ['thing', /[信紙筆刀鎖鑰匙鞋衣褲帽傘燈鐘錶章印票單簿冊本書報袋包盒箱櫃桌椅床碗筷杯瓶線繩針釘門窗牆鏡畫布錢米水茶藥菸煙火車頭子帳照片相機槌錘珠輪聲影雨飯菜魚壁條漿跡痕封孔洞]$|東西|證物|線索/],
    ['person', /^(?:[老小](?=.$)|(?=.{2,3}$))[陳林黃張李王吳劉蔡楊許鄭謝郭洪邱曾廖賴徐周葉蘇莊呂江何蕭羅高潘簡朱鍾彭游詹胡施沈余趙盧梁顏柯翁魏孫戴范方宋鄧杜傅侯曹薛丁卓馬阮董溫唐藍蔣石古紀姚連馮程湯田康姜汪白尤黎嚴韓袁金童陸夏錢].{0,2}$/],
    ['deed', /^(拉|敲|打開|打破|開門|偷|跟蹤|等|躲|逃|抓|叫|喊|走|跑|翻|拆|推|撬|聽|摸|燒|丟|撿|騙|跟著|埋伏|回家|睡)/],
  ];
  const MISS = {
    ask: ['這件事我也想弄明白。先從哪個人、哪個地方或哪樣東西查起？'],
    number: ['只寫數字，我不知道該往哪裡查。如果這是答案，翻開「待解」便條寫上去。'],
    time: ['日子和時辰沒辦法登門去問。要查的是人物、地方或物品。'],
    law: ['委託人就是不敢驚動他們，才來找我。這條路先不走。'],
    truth: ['這正是我要查的。先找知道的人、去過的地方，或留下來的東西。'],
    ghost: ['問神問鬼，都問不出憑據。先從人物、地方和物品查起。'],
    self: ['我自己的事，等這一案辦完再說。'],
    deed: ['怎麼做先不急。寫下要查的人物、地方或物品就好。'],
    person: ['我打聽了「%」，眼下沒有人說得上來。', '我提起「%」，對方只是搖頭。'],
    place: ['我去「%」問了一圈，沒有人接話。', '「%」我繞過去看了，眼下看不出和這一案有什麼關係。'],
    thing: ['「%」我找過了，眼下沒有頭緒。', '我問起「%」，沒有人說得出什麼。'],
    other: ['「%」？我想不出該往哪裡查。寫一個人物、一個地方，或一樣物品。'],
    held: ['「%」已經在手上了，翻開證物就能看。'],
    seenPerson: ['「%」的名字我記著。眼下問不出新的，線索多一點再來。'],
    seenPlace: ['「%」我去看了看。眼下沒有新的發現，線索多一點再來。'],
    seenThing: ['「%」我又想了一遍。眼下查不出新的，線索多一點再來。'],
    remind: '可以查人物、地方或物品，一次寫一樣。手記和證物裡出現過的，都能試。',
  };
  // 「我想去找春生」→「春生」，回話時才好照著說
  const subject = text => clean(text).replace(/^(?:請|麻煩)?(?:你|您)?(?:幫|替)我(?=.)/, '').replace(/^(?:我?(?:想|要))?(?:再?去|去?找|去?問(?!題)|去?查訪?|調查|拜訪|打聽)+(?:一下)?(?=.)/, '').replace(/(?:看看|一下|吧|了)$/, '') || clean(text);

  /* ---------- 進度 ---------- */
  const SAY = {
    many: '一次查一件事。先寫一個人、一個地方，或一樣東西。',
    long: '寫短一點。一個名字、一個地方，或一個日期就夠了。',
    wrong: ['對不上。我把證物又看了一遍。', '說不通，手上還有東西和這個答案打架。', '我寫下來，看了很久，還是擦掉了。'],
    partial: '接近了，但還不夠準。',
    partialDate: '日期只對了一部分。把年、月、日再核對一次。',
    format: '這裡要寫的是日期，例如「3月5日」。',
    again: '這裡已經問過了。',
    toAnswer: '這像是答案，不是要去的地方。翻開「待解」便條寫上去。',
    unproven: '說得通，可是手上的證據還不夠。',
    unsure: '我能確定嗎？沒有把握的欄位，可以留空。',
    held: '證據齊了。我先前寫下的答案，站得住。',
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
      while ((q = current())) {
        const kept = s.held === q.id && has(q.proof);   // 早就答對，只差證據：補齊就過關，不必再寫一次
        if (kept) line(SAY.held); else if (!q.by || !s.done.includes(q.by)) return;
        s.done.push(q.id); if (q.then) apply(q.then);
      }
    }
    // 答對了但少證據時，明講該去查哪裡。missing 沒寫就用 unproven
    const lacking = q => {
      const id = (q.proof || []).find(id => !has([id]));
      return !id ? null : q.missing?.[id] ? [q.missing[id]] : q.unproven || [SAY.unproven];
    };
    const act = fn => (...args) => { fresh = []; fn(...args); return fresh; };

    // 查不到：依玩家寫的內容回話；連續三次都查不到，再提醒可以查什麼
    function missed(text) {
      const x = subject(text), key = t => digits(t).replace(/照片/g, '相片').replace(/錘/g, '槌'), docs = s.docs.map(id => story.docs[id]);
      let kind = KIND.find(([, r]) => r.test(x) || (/^\d/.test(digits(x)) && r.test(digits(x))))?.[0] || 'other';
      const files = people([...(root.MISTY_PEOPLE?.[story.id] || []), ...(root.MISTY_LORE?.[story.id] || [])]).map(p => [p.name, ...p.info.map(i => i.text), ...(p.bio || p.page).map(f => f.text || f.h || '')].join('｜'));   // 檔案裡看得到的也算出現過
      const seen = (x.length > 1 || kind === 'thing') && key([...files, ...docs.map(d => d.title + docText(d) + (d.back || '')), ...s.log.filter(e => !e.me && !e.hint && !e.miss).map(e => (e.who || '') + (e.text || ''))].join('｜')).includes(key(x));
      if (seen && Object.keys(story.cast || {}).includes(x)) kind = 'person';   // 登場過才認得，不然等於先說出有這個人
      if (x.length > 1 && docs.some(d => key(d.title).includes(key(x)) && kind !== 'person' && kind !== 'place')) kind = 'held';
      else if (seen && ['person', 'place', 'thing', 'other'].includes(kind)) kind = { person: 'seenPerson', place: 'seenPlace' }[kind] || 'seenThing';
      push({ miss: true, text: pick(MISS[kind]).replace('%', x) });
      if ((s.lost = (s.lost || 0) + 1) % 3 === 0) push({ miss: true, text: MISS.remind });
    }

    const visit = text => {
      if (!clean(text)) return;
      push({ me: true, mode: '查訪', text: String(text).trim() });
      const t = findTopic(topics(), text, s.done);
      if (!t && current()?.type === 'date' && parseDate(text)) return line(SAY.toAnswer);   // 不管對錯都這樣回，不洩漏答案
      if (!t) return clean(text).length > 14 ? line(SAY.long) : missed(text);
      if (t === 'many') return line(SAY.many);
      s.lost = 0;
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
      if (verdict === 'right' && !has(q.proof)) { s.held = q.id; return lacking(q).forEach(line); }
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
      if (s.held === q.id && !has(q.proof)) return lacking(q).forEach(line);   // 差的是證據，給原本的提示幫不上忙
      const used = s.hints[q.id] || 0, last = q.hints.length;
      let n = Math.min(used + 1, last);
      while (n < last && q.hints[n - 1].until && has([q.hints[n - 1].until])) n++;   // 這一步玩家已經做過，不必再提
      const skip = ((s.skipped ||= {})[q.id] = (s.skipped[q.id] || 0) + Math.max(0, n - used - 1));
      s.hints[q.id] = n;
      push({ hint: n - skip, of: last - skip, text: q.hints[n - 1].text || q.hints[n - 1] });
    };
    const listen = id => {
      const doc = story.docs[id];
      if (!s.docs.includes(id) || doc.echo === undefined) return;
      push({ echo: true, silent: !doc.echo, text: doc.echo || doc.silence || SAY.silence });
    };

    // 人物檔案：只列出已經登場的人，和已經知道的事。left 是還空著幾條
    const people = list => (list || []).filter(p => has(p.needs) && (!p.who || s.log.some(e => p.who.includes(e.who)))).map(p => {
      let left = 0;
      const open = x => (x === undefined ? [] : typeof x === 'string' ? [x] : x)
        .map(f => f === '＊' ? { cut: true } : typeof f === 'string' ? { text: f } : Array.isArray(f) ? { text: f[0], needs: f[1] } : f)
        .filter(f => !f.needs || has([f.needs]) || (left++, false)).filter(f => !f.until || !has([f.until]))   // until：弄懂了就劃掉的疑問
        .map(f => f.cut ? { cut: true } : f.h ? { h: f.h } : { text: f.text, key: Boolean(f.key) });
      // 底下還沒有內容的小標題、頭尾和重複的分隔都不顯示
      const tidy = list => list.filter((f, i) => f.text || (f.h ? list[i + 1]?.text : list.slice(0, i).some(x => x.text) && list.slice(i + 1).some(x => x.text) && !list[i - 1]?.cut));
      const info = Object.entries(p.info || {}).map(([label, x]) => { const t = open(x).map(f => f.text); return { label, text: t.at(-1) || '未詳', old: t.slice(0, -1) }; });
      return { name: p.name, face: p.face, from: p.from, info, bio: p.bio && tidy(open(p.bio)), page: p.tab && tidy(open(p.text)), tab: p.tab, img: p.img, cap: p.cap, marks: p.marks || [], left };
    });

    if (!s.log.length) { if (story.guide) push({ ...story.guide }); apply(story.start); }
    fresh = [];
    return { state: s, story, current, visit: act(visit), answer: act(answer), hint: act(hint), seal: act(seal), listen: act(listen), people, hintsUsed: () => Object.values(s.hints).reduce((a, b) => a + b, 0) - Object.values(s.skipped || {}).reduce((a, b) => a + b, 0) };
  }

  /* ---------- 劇本檢查：給寫劇本的人用 ---------- */
  const LIMIT = { line: 60, say: 8, doc: 200 };
  function docText(doc) {
    return (doc.body || []).map(b => typeof b === 'string' ? b : b.hand || b.stamp || b.seal || b.photo || (b.fold && [...b.fold.marks, ...b.fold.heads].join('')) || (b.table || []).flat().map(c => (typeof c === 'string' ? c : c.late)).join('')).join('');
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
    for (const [q, a] of story.recap?.known || []) if (!q || !a || q.length + a.length > LIMIT.line + 15) bad.push(`結案整理：太長或沒寫完「${q}」`);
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
    for (const x of [...story.topics, ...story.questions]) for (const n of [...(x.needs || []), ...(x.proof || []), ...(x.when || []), ...Object.keys(x.missing || {}), ...(x.hints || []).map(h => h.until).filter(Boolean)]) if (!ids.has(n)) bad.push(`${x.id}：需要的 ${n} 不存在`);
    // 從開場一路走到底，確認每一步都走得到
    const got = new Set(story.start.give || []); let end = false, moved = true;
    const take = (id, r) => { got.add(id); (r?.give || []).forEach(g => got.add(g)); if (r?.end) end = true; moved = true; };
    while (moved) {
      moved = false;
      for (const x of [...story.topics, ...story.questions]) {
        if (got.has(x.id) || ![...(x.needs || []), ...(x.proof || []), ...(x.when || [])].every(n => got.has(n)) || (x.by && !got.has(x.by))) continue;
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
