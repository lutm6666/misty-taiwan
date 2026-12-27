'use strict';
// 所有聲音都是現場合成，沒有音檔。每個聲音都吃 (音訊環境, 輸出, 開始時間)，方便離線算音量。
const MistySound = (() => {
  const noise = (a, sec, shape) => {
    const n = Math.ceil(a.sampleRate * sec), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (shape ? shape(i / n) : 1);
    return b;
  };
  const filter = (a, type, hz, q = .7) => { const f = a.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; return f; };
  const burst = (a, out, at, sec, type, hz, q, vol, shape = x => (1 - x) ** 3) => {
    const s = a.createBufferSource(), g = a.createGain(), f = filter(a, type, hz, q);
    s.buffer = noise(a, sec, shape); g.gain.value = vol; s.connect(f).connect(g).connect(out); s.start(at);
    return f;
  };
  const tone = (a, out, at, hz, vol, sec) => {
    const o = a.createOscillator(), g = a.createGain();
    o.frequency.setValueAtTime(hz * 1.12, at); o.frequency.exponentialRampToValueAtTime(hz, at + .025);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + .002); g.gain.exponentialRampToValueAtTime(.0008, at + sec);
    o.connect(g).connect(out); o.start(at); o.stop(at + sec);
  };
  // 空屋子的回聲
  const room = (a, out, wet) => {
    const c = a.createConvolver(), g = a.createGain(), bus = a.createGain();
    c.buffer = noise(a, .9, x => (1 - x) ** 5); g.gain.value = wet;
    bus.connect(out); bus.connect(c).connect(g).connect(out);
    return bus;
  };
  return {
    // 敲木門：先有指節碰木頭的脆響，再有門板的共鳴。手機喇叭放不出低音，所以主力放在 300～1000 Hz
    knock(a, out, at) {
      burst(a, out, at, .03, 'bandpass', 2300, .8, 2.6);
      for (const [hz, vol, sec] of [[132, .7, .22], [325, 1.05, .2], [515, .8, .15], [850, .5, .09], [1260, .24, .055]]) tone(a, out, at, hz, vol, sec);
    },
    paper(a, out, at) {
      const f = burst(a, out, at, .24, 'bandpass', 2400, .6, .34, x => Math.sin(Math.PI * x) ** 2 * (.5 + .5 * Math.sin(x * 34)));
      f.frequency.linearRampToValueAtTime(5200, at + .22);
    },
    pen(a, out, at) { [0, .1, .17, .29].forEach((t, i) => burst(a, out, at + t, .06 + i % 2 * .04, 'bandpass', 3600 + i * 500, 1.6, .3, x => Math.sin(Math.PI * x))); },
    stamp(a, out, at) { burst(a, out, at, .06, 'lowpass', 900, .7, 1.2); tone(a, out, at, 92, .8, .2); tone(a, out, at, 240, .4, .1); },
    // 殘響：像有人在隔壁吐氣
    breath(a, out, at) {
      const f = burst(a, out, at, 3, 'bandpass', 420, 5, 1.1, x => Math.sin(Math.PI * x) ** 2);
      f.frequency.linearRampToValueAtTime(980, at + 1.3); f.frequency.linearRampToValueAtTime(330, at + 3);
    },
    // 雨：底下一層沙沙聲，上面是一顆顆打在鐵皮上的雨滴
    rain(a, out) {
      const sec = 7, rate = a.sampleRate, b = a.createBuffer(2, rate * sec, rate), n = rate * sec;
      for (let ch = 0; ch < 2; ch++) {
        const d = b.getChannelData(ch); let low = 0;
        for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; low += (w - low) * .32; d[i] = (w - low) * .035 + low * .05; }
        for (let k = 0; k < sec * 34; k++) {
          const at = Math.floor(Math.random() * n), hz = 900 + Math.random() ** 2 * 3600, len = rate * (.008 + Math.random() * .022), v = .05 + Math.random() ** 4 * .34;
          for (let i = 0; i < len; i++) d[(at + i) % n] += Math.sin(6.283 * hz * i / rate) * v * (1 - i / len) ** 3;
        }
      }
      const s = a.createBufferSource(); s.buffer = b; s.loop = true;
      s.connect(filter(a, 'highpass', 180)).connect(out); s.start();
      return s;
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
