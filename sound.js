'use strict';
// 全部是真實錄音：短音效在 foley.js，雨聲在 rain.js。這裡只管播放、混音和雨聲的循環。
const MistySound = (() => {
  const noise = (a, sec, shape) => {
    const n = Math.ceil(a.sampleRate * sec), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (shape ? shape(i / n) : 1);
    return b;
  };
  // 空屋子的回聲，只給靈異的聲音用
  const room = (a, out, wet) => {
    const c = a.createConvolver(), g = a.createGain(), bus = a.createGain();
    c.buffer = noise(a, .9, x => (1 - x) ** 5); g.gain.value = wet;
    bus.connect(out); bus.connect(c).connect(g).connect(out);
    return bus;
  };
  const LEVEL = { knock: 1, paper: .9, pen: .28, stamp: .85, breath: .5 };
  const clips = {}, turn = {};
  return {
    // 錄音載完後解碼一次，之後直接播
    load(a) {
      return Promise.allSettled(Object.entries(globalThis.MISTY_FOLEY || {}).map(async ([name, list]) => {
        clips[name] = await Promise.all(list.map(code => a.decodeAudioData(Uint8Array.from(atob(code), c => c.charCodeAt(0)).buffer)));
      }));
    },
    // 同一種聲音輪流用不同錄音，快慢也差一點點，連著聽才不像複製的
    hit(a, out, name, at) {
      const list = clips[name]; if (!list?.length) return;
      const s = a.createBufferSource(), g = a.createGain(), i = turn[name] = ((turn[name] ?? -1) + 1) % list.length;
      s.buffer = list[i]; s.playbackRate.value = .98 + Math.random() * .04; g.gain.value = LEVEL[name];
      s.connect(g).connect(out); s.start(at);
    },
    // 雨：兩段真實錄音疊在一起，長短不同，才聽不出重複。layers 是「窗邊、屋簷」各多大聲
    rain(a, out, layers = [.075, .04]) {
      const playing = []; let stopped = false;
      const start = async (code, loudness, i) => {
        const x = await a.decodeAudioData(Uint8Array.from(atob(code), c => c.charCodeAt(0)).buffer);
        if (stopped || !loudness) return;
        // 頭尾交疊淡入淡出，接成聽不出接縫的循環
        const rate = x.sampleRate, skip = Math.round(rate * .1), fade = Math.round(rate * .9), n = x.length - skip * 2 - fade;
        const b = a.createBuffer(x.numberOfChannels, n, rate); let power = 0;
        for (let ch = 0; ch < x.numberOfChannels; ch++) {
          const from = x.getChannelData(ch), to = b.getChannelData(ch);
          for (let k = 0; k < n; k++) {
            const w = k < fade ? k / fade * Math.PI / 2 : Math.PI / 2;
            to[k] = from[skip + k] * Math.sin(w) + (k < fade ? from[skip + n + k] * Math.cos(w) : 0);
            power += to[k] ** 2;
          }
        }
        const s = a.createBufferSource(), g = a.createGain();
        s.buffer = b; s.loop = true; g.gain.value = loudness / Math.sqrt(power / n / x.numberOfChannels);
        s.connect(g).connect(out); s.start(0, i * 3.7); playing.push(s);
      };
      const ready = Promise.all((globalThis.MISTY_RAIN || []).map((code, i) => start(code, layers[i], i)));
      return { ready, stop() { stopped = true; for (const s of playing) s.stop(); } };
    },
    room,
    // 大聲時柔和收住、不破音。不用壓縮器，因為它會把敲門的脆響壓掉
    soft(a, out) {
      const pre = a.createGain(), w = a.createWaveShaper();
      pre.gain.value = 1 / 4; w.curve = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh((i / 1024 - 1) * 4));
      pre.connect(w).connect(out);
      return pre;
    },
  };
})();
if (typeof module === 'object') module.exports = MistySound;
