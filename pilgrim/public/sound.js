'use strict';
/* 별빛 순례자 — 효과음 (WebAudio로 즉석에서 만듦, 파일 없음) */
const Sound = (() => {
  let ctx = null;
  let on = true;
  try { on = localStorage.getItem('pilgrim-sound') !== 'off'; } catch { /* 무시 */ }
  const vol = 0.2;
  const last = {};
  function ac() { if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } } if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  function tone(freq, dur, type = 'sine', v = 1, slide = 0, delay = 0) {
    const c = ac(); if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, v = 1, hp = 800, lp = 0) {
    const c = ac(); if (!c) return;
    const b = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
    f.type = lp ? 'lowpass' : 'highpass'; f.frequency.value = lp || hp; s.buffer = b; g.gain.value = vol * v;
    s.connect(f).connect(g).connect(c.destination); s.start();
  }
  const SFX = {
    click: () => tone(660, 0.05, 'triangle', 0.4),
    chime: () => { tone(990, 0.12, 'triangle', 0.35, 200); tone(1480, 0.18, 'sine', 0.25, 0, 0.06); },
    gate: () => { noise(0.6, 0.5, 0, 400); tone(110, 0.5, 'sawtooth', 0.25, -40); [523, 659, 784].forEach((f, i) => tone(f, 0.2, 'triangle', 0.3, 0, 0.3 + i * 0.08)); },
    roar: () => { noise(1.0, 0.9, 0, 300); tone(60, 1.0, 'sawtooth', 0.6, -20); tone(90, 0.8, 'square', 0.3, -30, 0.1); },
    swing: () => noise(0.12, 0.5, 1800),
    hit: () => { noise(0.07, 0.6, 600); tone(180, 0.06, 'square', 0.25, -60); },
    crit: () => { noise(0.1, 0.8, 500); tone(880, 0.12, 'triangle', 0.4, 400); },
    hurt: () => tone(140, 0.12, 'sawtooth', 0.35, -50),
    cast: () => tone(520, 0.18, 'sine', 0.35, 500),
    boom: () => noise(0.3, 0.6, 0, 900),
    bigboom: () => { noise(0.7, 1, 0, 500); tone(70, 0.6, 'sine', 0.8, -30); },
    dash: () => noise(0.18, 0.4, 2500),
    zap: () => { tone(1200, 0.08, 'square', 0.2, -600); noise(0.08, 0.4, 3000); },
    buff: () => { [660, 880, 1100].forEach((f, i) => tone(f, 0.15, 'triangle', 0.35, 0, i * 0.05)); },
    potion: () => { tone(500, 0.08, 'sine', 0.4, 300); tone(800, 0.1, 'sine', 0.3, 300, 0.07); },
    die: () => tone(300, 0.15, 'triangle', 0.3, -200),
    bossdie: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.4, 'triangle', 0.5, 0, i * 0.1)); },
    levelup: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.55, 0, i * 0.09)); },
    quest: () => { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.25, 'sine', 0.5, 0, i * 0.08)); },
    pickup: () => tone(1050, 0.08, 'triangle', 0.35, 300),
    rare: () => { [880, 1320, 1760].forEach((f, i) => tone(f, 0.2, 'triangle', 0.4, 0, i * 0.06)); },
    down: () => tone(300, 0.6, 'sawtooth', 0.35, -220),
    revive: () => { [440, 554, 659, 880].forEach((f, i) => tone(f, 0.3, 'sine', 0.5, 0, i * 0.1)); },
    warn: () => { tone(220, 0.25, 'square', 0.3); tone(220, 0.25, 'square', 0.3, 0, 0.3); },
    portal: () => tone(300, 0.5, 'sine', 0.5, 600),
    error: () => tone(160, 0.15, 'square', 0.3),
    coin: () => { tone(1320, 0.06, 'square', 0.15); tone(1760, 0.08, 'square', 0.12, 0, 0.05); },
  };
  return {
    play(name) {
      if (!on || !SFX[name]) return;
      const now = performance.now();
      if (last[name] && now - last[name] < 45) return; // 너무 겹치지 않게
      last[name] = now;
      try { SFX[name](); } catch { /* 무시 */ }
    },
    toggle() { on = !on; try { localStorage.setItem('pilgrim-sound', on ? 'on' : 'off'); } catch { /* 무시 */ } return on; },
    get on() { return on; },
  };
})();
window.Sound = Sound;
