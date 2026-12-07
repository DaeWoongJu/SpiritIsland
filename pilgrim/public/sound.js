'use strict';
/* 별빛 순례자 — 소리 (WebAudio로 즉석에서 만듦, 파일 없음)
 * - 효과음: 타격 · 치명타 · 몬스터 종류별 비명 · 원소별 스킬 · 캐스팅 · 물약 · 문 열림 …
 * - 배경음악: 장소마다 분위기가 다른 곡을 즉석에서 연주 (마을 · 사냥터 · 어두운 곳 · 던전 · 보스 · 미니게임)
 */
const Sound = (() => {
  let ctx = null, master = null, sfxBus = null, musBus = null, comp = null, verb = null;
  const pref = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 저장 안 돼도 괜찮음 */ } };
  let sfxOn = pref('pilgrim-sound', 'on') !== 'off';
  let musOn = pref('pilgrim-music', 'on') !== 'off';
  let sfxVol = Number(pref('pilgrim-sfxvol', '0.8'));
  let musVol = Number(pref('pilgrim-musvol', '0.5'));
  const last = {};
  let curBus = null; // 이번 소리만 따로 크기를 줄일 때 (멀리서 난 소리)

  function ac() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
      comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
      master = ctx.createGain(); master.gain.value = 0.9;
      sfxBus = ctx.createGain(); sfxBus.gain.value = sfxOn ? sfxVol : 0;
      musBus = ctx.createGain(); musBus.gain.value = musOn ? musVol * 0.55 : 0;
      // 아주 짧은 잔향 (소리가 공간에 퍼지게)
      verb = ctx.createConvolver();
      const len = Math.floor(ctx.sampleRate * 1.6), ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
      verb.buffer = ir;
      const wet = ctx.createGain(); wet.gain.value = 0.22;
      sfxBus.connect(comp); musBus.connect(comp); musBus.connect(verb); verb.connect(wet).connect(comp);
      comp.connect(master).connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  // 첫 클릭 · 키 입력 때 소리를 깨움 (브라우저 자동 재생 규칙)
  const wake = () => { ac(); if (want && !cur) startMusic(want); };
  window.addEventListener('pointerdown', wake); window.addEventListener('keydown', wake);

  // ───── 소리 재료 ─────
  function tone(freq, dur, type = 'sine', v = 1, slide = 0, delay = 0, bus = null, opt = {}) {
    const c = ac(); if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (opt.detune) o.detune.value = opt.detune;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    const atk = opt.atk || 0.008;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25 * v, t + atk); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out = g;
    if (opt.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = opt.lp; g.connect(f); out = f; }
    o.connect(g); out.connect(bus || curBus || sfxBus); o.start(t); o.stop(t + dur + 0.05);
  }
  const noiseBuf = {};
  function noise(dur, v = 1, hp = 800, lp = 0, delay = 0, bus = null, opt = {}) {
    const c = ac(); if (!c) return;
    const key = Math.round(dur * 100);
    if (!noiseBuf[key]) { const b = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * dur)), c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; noiseBuf[key] = b; }
    const t = c.currentTime + delay;
    const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
    f.type = opt.band ? 'bandpass' : lp ? 'lowpass' : 'highpass'; f.frequency.value = opt.band || lp || hp; if (opt.q) f.Q.value = opt.q;
    if (opt.sweep) f.frequency.exponentialRampToValueAtTime(opt.sweep, t + dur);
    s.buffer = noiseBuf[key];
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3 * v, t + (opt.atk || 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(bus || curBus || sfxBus); s.start(t); s.stop(t + dur + 0.02);
  }
  const chord = (fs, dur, type, v, gap = 0.06) => fs.forEach((f, i) => tone(f, dur, type, v, 0, i * gap));
  const rnd = (a, b) => a + Math.random() * (b - a);

  // ───── 효과음 ─────
  const SFX = {
    click: () => tone(880, 0.05, 'triangle', 0.5),
    swing: () => noise(0.16, 0.7, 0, 0, 0, null, { band: 1400, q: 1.2, sweep: 3800 }),
    hit: () => { noise(0.09, 1.1, 0, 2200); tone(rnd(150, 190), 0.1, 'square', 0.6, -80, 0, null, { lp: 900 }); tone(rnd(70, 90), 0.12, 'sine', 1.0, -30); },
    crit: () => { noise(0.14, 1.3, 0, 3000); tone(90, 0.2, 'sine', 1.3, -40); tone(1200, 0.16, 'triangle', 0.6, 600, 0.02); tone(1800, 0.2, 'sine', 0.4, 0, 0.06); },
    hurt: () => { tone(220, 0.14, 'sawtooth', 0.6, -90, 0, null, { lp: 1200 }); noise(0.08, 0.6, 0, 900); },
    cast: () => { tone(400, 0.35, 'sine', 0.5, 700); tone(600, 0.35, 'triangle', 0.3, 900, 0.05); noise(0.3, 0.3, 0, 0, 0, null, { band: 3000, q: 3, sweep: 6000 }); },
    charge: () => { tone(220, 0.7, 'sawtooth', 0.25, 440, 0, null, { lp: 1500, atk: 0.2 }); tone(330, 0.7, 'sine', 0.3, 660, 0, null, { atk: 0.2 }); },
    release: () => { noise(0.4, 1.0, 0, 0, 0, null, { band: 900, q: 0.8, sweep: 200 }); tone(880, 0.3, 'triangle', 0.6, -400); tone(110, 0.35, 'sine', 1.0, -50); },
    boom: () => { noise(0.45, 1.1, 0, 700); tone(80, 0.4, 'sine', 1.2, -45); },
    bigboom: () => { noise(0.9, 1.4, 0, 500); tone(60, 0.8, 'sine', 1.6, -25); tone(120, 0.5, 'sawtooth', 0.4, -60, 0, null, { lp: 400 }); },
    fire: () => { noise(0.5, 1.0, 0, 0, 0, null, { band: 700, q: 0.7, sweep: 2500 }); tone(140, 0.35, 'sawtooth', 0.35, -60, 0, null, { lp: 600 }); },
    ice: () => { [2093, 2637, 3136].forEach((f, i) => tone(f, 0.35, 'sine', 0.35, 0, i * 0.04)); noise(0.25, 0.4, 5000); },
    thunder: () => { noise(0.12, 1.4, 1500); noise(0.6, 1.0, 0, 400, 0.05); tone(70, 0.5, 'square', 0.5, -30, 0.03, null, { lp: 300 }); },
    holy: () => { chord([784, 988, 1175, 1568], 0.8, 'sine', 0.35, 0.05); noise(0.6, 0.15, 6000); },
    dark: () => { tone(110, 0.6, 'sawtooth', 0.4, -40, 0, null, { lp: 500 }); tone(116, 0.6, 'sawtooth', 0.4, -40, 0, null, { lp: 500 }); noise(0.5, 0.3, 0, 0, 0, null, { band: 400, q: 2 }); },
    wind: () => noise(0.6, 0.7, 0, 0, 0, null, { band: 600, q: 1.5, sweep: 2400, atk: 0.1 }),
    dash: () => noise(0.2, 0.6, 0, 0, 0, null, { band: 2000, q: 1, sweep: 600 }),
    zap: () => { tone(1400, 0.1, 'square', 0.35, -800); noise(0.12, 0.7, 3000); },
    buff: () => chord([660, 880, 1100, 1320], 0.25, 'triangle', 0.4, 0.05),
    potion: () => { tone(500, 0.08, 'sine', 0.6, 300); tone(800, 0.12, 'sine', 0.5, 300, 0.07); tone(1100, 0.15, 'triangle', 0.3, 200, 0.13); noise(0.15, 0.2, 4000, 0, 0.05); },
    // 몬스터 쓰러짐: 종류별로 다른 소리
    die: () => { tone(rnd(380, 460), 0.18, 'triangle', 0.6, -260); noise(0.12, 0.5, 0, 1800, 0.03); },
    die_slime: () => { tone(300, 0.25, 'sine', 0.8, -220); tone(520, 0.12, 'sine', 0.4, 400, 0.05); noise(0.15, 0.4, 0, 700); },
    die_beast: () => { tone(rnd(500, 600), 0.22, 'sawtooth', 0.45, -350, 0, null, { lp: 1800 }); tone(180, 0.2, 'square', 0.3, -100, 0.05, null, { lp: 600 }); },
    die_bone: () => { for (let i = 0; i < 5; i++) noise(0.05, 0.8, 0, 0, i * 0.05, null, { band: rnd(1500, 3500), q: 6 }); },
    die_spirit: () => { tone(900, 0.5, 'sine', 0.4, -600); tone(1350, 0.4, 'triangle', 0.25, -800, 0.05); noise(0.4, 0.2, 4000); },
    die_plant: () => { noise(0.25, 0.8, 0, 0, 0, null, { band: 900, q: 2, sweep: 300 }); tone(240, 0.2, 'triangle', 0.4, -120); },
    bossdie: () => { tone(55, 1.4, 'sine', 1.5, -20); noise(1.2, 1.2, 0, 600); chord([523, 659, 784, 1047, 1319], 0.6, 'triangle', 0.5, 0.12); },
    levelup: () => { chord([523, 659, 784, 1047], 0.4, 'triangle', 0.6, 0.09); chord([1047, 1319, 1568], 0.6, 'sine', 0.4, 0.06); },
    quest: () => chord([784, 988, 1175, 1568], 0.35, 'sine', 0.6, 0.08),
    pickup: () => { tone(1050, 0.08, 'triangle', 0.5, 300); tone(1570, 0.08, 'sine', 0.3, 0, 0.05); },
    rare: () => chord([880, 1320, 1760, 2349], 0.3, 'triangle', 0.5, 0.06),
    down: () => { tone(330, 0.8, 'sawtooth', 0.4, -250, 0, null, { lp: 1200 }); tone(220, 0.8, 'sine', 0.5, -150, 0.1); },
    revive: () => chord([440, 554, 659, 880, 1109], 0.4, 'sine', 0.6, 0.1),
    warn: () => { tone(220, 0.25, 'square', 0.4, 0, 0, null, { lp: 1200 }); tone(220, 0.25, 'square', 0.4, 0, 0.3, null, { lp: 1200 }); },
    portal: () => { tone(300, 0.6, 'sine', 0.6, 600); noise(0.6, 0.3, 0, 0, 0, null, { band: 1500, q: 2, sweep: 5000 }); },
    error: () => tone(160, 0.15, 'square', 0.4, 0, 0, null, { lp: 1000 }),
    coin: () => { tone(1320, 0.07, 'square', 0.25, 0, 0, null, { lp: 4000 }); tone(1760, 0.1, 'square', 0.22, 0, 0.06, null, { lp: 4000 }); },
    chime: () => { tone(990, 0.15, 'triangle', 0.5, 200); tone(1480, 0.25, 'sine', 0.35, 0, 0.06); },
    gate: () => { noise(0.7, 0.8, 0, 400); tone(110, 0.6, 'sawtooth', 0.35, -40, 0, null, { lp: 500 }); chord([523, 659, 784], 0.3, 'triangle', 0.4, 0.08); },
    roar: () => { noise(1.1, 1.3, 0, 300); tone(60, 1.0, 'sawtooth', 0.8, -20, 0, null, { lp: 400 }); tone(90, 0.8, 'square', 0.4, -30, 0.1, null, { lp: 300 }); },
    good: () => chord([660, 990], 0.18, 'triangle', 0.5, 0.06),
    bad: () => { tone(300, 0.2, 'square', 0.35, -120, 0, null, { lp: 900 }); },
    tick: () => tone(1500, 0.03, 'square', 0.15, 0, 0, null, { lp: 3000 }),
    whistle: () => { tone(1200, 0.12, 'sine', 0.5); tone(1600, 0.25, 'sine', 0.5, 0, 0.12); },
  };

  // ───── 배경음악 ─────
  // 장소마다: 빠르기 · 음계 · 화음 진행 · 악기 구성
  const N = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI → Hz
  const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10], DOR = [0, 2, 3, 5, 7, 9, 10];
  const MOODS = {
    town: { bpm: 88, root: 60, scale: MAJ, prog: [0, 5, 3, 4], lead: 'triangle', arp: true, drums: 'soft', pad: 0.5, bass: 'sine', mel: 0.55 },
    field: { bpm: 104, root: 62, scale: MAJ, prog: [0, 4, 5, 3], lead: 'square', arp: true, drums: 'light', pad: 0.4, bass: 'triangle', mel: 0.5 },
    field2: { bpm: 100, root: 57, scale: DOR, prog: [0, 3, 6, 4], lead: 'triangle', arp: true, drums: 'light', pad: 0.45, bass: 'triangle', mel: 0.5 },
    dark: { bpm: 84, root: 57, scale: MIN, prog: [0, 5, 2, 6], lead: 'sine', arp: true, drums: 'soft', pad: 0.6, bass: 'sine', mel: 0.4 },
    dungeon: { bpm: 70, root: 50, scale: MIN, prog: [0, 0, 5, 4], lead: 'sine', arp: false, drums: 'slow', pad: 0.75, bass: 'sawtooth', mel: 0.3, bell: true },
    boss: { bpm: 144, root: 52, scale: MIN, prog: [0, 5, 3, 4], lead: 'sawtooth', arp: false, drums: 'heavy', pad: 0.35, bass: 'sawtooth', mel: 0.5, eighths: true },
    game: { bpm: 132, root: 64, scale: MAJ, prog: [0, 3, 4, 0], lead: 'square', arp: true, drums: 'light', pad: 0.3, bass: 'square', mel: 0.6 },
    // 사냥터마다 분위기에 맞춘 곡 (지역 테마 이름 그대로)
    forest: { bpm: 100, root: 62, scale: MAJ, prog: [0, 4, 5, 3], lead: 'triangle', arp: true, drums: 'light', pad: 0.4, bass: 'triangle', mel: 0.55 },
    hill: { bpm: 112, root: 67, scale: MAJ, prog: [0, 3, 0, 4], lead: 'square', arp: true, drums: 'light', pad: 0.35, bass: 'triangle', mel: 0.5 },
    abbey: { bpm: 76, root: 55, scale: DOR, prog: [0, 6, 3, 4], lead: 'sine', arp: false, drums: 'slow', pad: 0.7, bass: 'sine', mel: 0.45, bell: true },
    cave: { bpm: 80, root: 53, scale: MIN, prog: [0, 5, 6, 4], lead: 'sine', arp: true, drums: 'soft', pad: 0.6, bass: 'sine', mel: 0.35, bell: true },
    canyon: { bpm: 116, root: 52, scale: [0, 1, 4, 5, 7, 8, 10], prog: [0, 1, 0, 6], lead: 'sawtooth', arp: false, drums: 'light', pad: 0.4, bass: 'triangle', mel: 0.45 },
    snow: { bpm: 84, root: 64, scale: MAJ, prog: [0, 5, 3, 4], lead: 'sine', arp: true, drums: 'soft', pad: 0.55, bass: 'sine', mel: 0.5, bell: true },
    harbor: { bpm: 96, root: 65, scale: MAJ, prog: [0, 3, 4, 0], lead: 'triangle', arp: true, drums: 'soft', pad: 0.45, bass: 'triangle', mel: 0.55 },
    swamp: { bpm: 78, root: 50, scale: [0, 3, 5, 6, 7, 10], prog: [0, 3, 0, 4], lead: 'sine', arp: false, drums: 'slow', pad: 0.6, bass: 'sawtooth', mel: 0.35 },
    desert: { bpm: 104, root: 57, scale: [0, 1, 4, 5, 7, 8, 11], prog: [0, 1, 0, 4], lead: 'triangle', arp: false, drums: 'light', pad: 0.4, bass: 'sine', mel: 0.5 },
    sky: { bpm: 108, root: 69, scale: [0, 2, 4, 6, 7, 9, 11], prog: [0, 1, 4, 3], lead: 'sine', arp: true, drums: 'light', pad: 0.45, bass: 'triangle', mel: 0.5 },
    volcano: { bpm: 126, root: 48, scale: MIN, prog: [0, 5, 6, 4], lead: 'sawtooth', arp: false, drums: 'heavy', pad: 0.35, bass: 'sawtooth', mel: 0.4, eighths: true },
    dream: { bpm: 72, root: 66, scale: [0, 2, 4, 6, 7, 9, 11], prog: [0, 3, 1, 4], lead: 'sine', arp: true, drums: 'soft', pad: 0.7, bass: 'sine', mel: 0.45, bell: true },
    beach: { bpm: 112, root: 64, scale: MAJ, prog: [0, 3, 4, 3], lead: 'square', arp: true, drums: 'light', pad: 0.35, bass: 'triangle', mel: 0.6 },
    sunken: { bpm: 80, root: 58, scale: DOR, prog: [0, 3, 5, 4], lead: 'sine', arp: true, drums: 'soft', pad: 0.6, bass: 'sine', mel: 0.4, bell: true },
    deep: { bpm: 66, root: 46, scale: MIN, prog: [0, 5, 0, 6], lead: 'sine', arp: false, drums: 'slow', pad: 0.8, bass: 'sine', mel: 0.3, bell: true },
    bone: { bpm: 92, root: 53, scale: [0, 1, 3, 5, 6, 8, 10], prog: [0, 1, 5, 4], lead: 'triangle', arp: true, drums: 'light', pad: 0.45, bass: 'sawtooth', mel: 0.4 },
    abyss: { bpm: 74, root: 49, scale: MIN, prog: [0, 6, 5, 4], lead: 'sine', arp: false, drums: 'slow', pad: 0.75, bass: 'sawtooth', mel: 0.35, bell: true },
    wind: { bpm: 118, root: 67, scale: MAJ, prog: [0, 4, 3, 4], lead: 'triangle', arp: true, drums: 'light', pad: 0.4, bass: 'triangle', mel: 0.55 },
    clock: { bpm: 120, root: 57, scale: MIN, prog: [0, 3, 4, 4], lead: 'square', arp: true, drums: 'light', pad: 0.35, bass: 'square', mel: 0.45, eighths: true },
    aurora: { bpm: 70, root: 62, scale: [0, 2, 4, 7, 9], prog: [0, 3, 4, 2], lead: 'sine', arp: true, drums: 'soft', pad: 0.75, bass: 'sine', mel: 0.45, bell: true },
    nebula: { bpm: 86, root: 56, scale: [0, 2, 4, 6, 7, 9, 10], prog: [0, 1, 6, 4], lead: 'triangle', arp: true, drums: 'soft', pad: 0.65, bass: 'sine', mel: 0.45, bell: true },
    genesis: { bpm: 90, root: 60, scale: MAJ, prog: [0, 5, 3, 4], lead: 'triangle', arp: true, drums: 'soft', pad: 0.7, bass: 'sine', mel: 0.55, bell: true },
    star: { bpm: 94, root: 61, scale: [0, 2, 4, 6, 7, 9, 11], prog: [0, 4, 5, 1], lead: 'sine', arp: true, drums: 'light', pad: 0.6, bass: 'triangle', mel: 0.5, bell: true },
    beachtown: { bpm: 98, root: 65, scale: MAJ, prog: [0, 3, 4, 0], lead: 'triangle', arp: true, drums: 'soft', pad: 0.45, bass: 'triangle', mel: 0.55 },
    skytown: { bpm: 90, root: 67, scale: [0, 2, 4, 6, 7, 9, 11], prog: [0, 3, 4, 0], lead: 'sine', arp: true, drums: 'soft', pad: 0.55, bass: 'sine', mel: 0.5, bell: true },
  };
  let cur = null, want = null, timer = null, nextT = 0, step = 0, M = null, seedRng = null, phrase = null;
  const mulberry = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  function deg(d, oct = 0) { const s = M.scale, n = s.length; const o = Math.floor(d / n); return M.root + s[((d % n) + n) % n] + 12 * (o + oct); }
  // 4마디짜리 가락을 하나 만들어 되풀이 (조금씩 바꿔 가며)
  function makePhrase() {
    const r = seedRng, notes = [];
    let d = 4 + Math.floor(r() * 3);
    for (let i = 0; i < 32; i++) {
      const chordRoot = M.prog[Math.floor(i / 8) % M.prog.length];
      if (i % 2 === 1 && r() < 0.45) { notes.push(null); continue; }
      if (i % 8 === 0) d = chordRoot + [0, 2, 4][Math.floor(r() * 3)] + 7; // 마디 첫 음은 화음 안
      else d += [-2, -1, -1, 0, 1, 1, 2, 3][Math.floor(r() * 8)];
      d = Math.max(5, Math.min(14, d));
      notes.push({ d, len: r() < 0.25 ? 2 : 1 });
    }
    return notes;
  }
  function voice(freq, t, dur, type, v, opt = {}) {
    const c = ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (opt.detune) o.detune.value = opt.detune;
    const a = opt.atk || 0.01, rel = opt.rel || dur * 0.9;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(Math.max(0.0001, v * (opt.sus || 0.6)), t + a + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + rel);
    let out = g;
    if (opt.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = opt.lp; g.connect(f); out = f; }
    o.connect(g); out.connect(musBus); o.start(t); o.stop(t + rel + 0.05);
  }
  function drum(kind, t, v) {
    const c = ctx;
    if (kind === 'kick') { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.15); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25); o.connect(g).connect(musBus); o.start(t); o.stop(t + 0.3); return; }
    const dur = kind === 'snare' ? 0.18 : kind === 'shaker' ? 0.05 : 0.04;
    const key = 'm' + dur; if (!noiseBuf[key]) { const b = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; noiseBuf[key] = b; }
    const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
    f.type = kind === 'snare' ? 'bandpass' : 'highpass'; f.frequency.value = kind === 'snare' ? 1800 : kind === 'shaker' ? 6000 : 8000;
    s.buffer = noiseBuf[key]; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(musBus); s.start(t);
    if (kind === 'snare') { const o = c.createOscillator(), g2 = c.createGain(); o.frequency.value = 190; g2.gain.setValueAtTime(v * 0.5, t); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.1); o.connect(g2).connect(musBus); o.start(t); o.stop(t + 0.12); }
  }
  function schedStep(t) {
    const sixteenth = 60 / M.bpm / 4;
    const bar = Math.floor(step / 16), inBar = step % 16;
    const ci = M.prog[bar % M.prog.length];
    // 패드: 마디 처음에 화음 (부드럽게 길게)
    if (inBar === 0) {
      if (bar % 16 === 0) { phrase = makePhrase(); } // 16마디마다 새 가락
      for (const k of [0, 2, 4]) for (const dt of [-6, 6]) voice(N(deg(ci + k, 0)), t, sixteenth * 16, 'triangle', 0.035 * M.pad, { atk: 0.4, sus: 0.8, rel: sixteenth * 16, lp: 1400, detune: dt });
    }
    // 베이스
    const bassHit = M.eighths ? inBar % 2 === 0 : inBar === 0 || inBar === 8 || (inBar === 14 && Math.random() < 0.5);
    if (bassHit) voice(N(deg(ci, -2) + (M.eighths && inBar % 8 === 6 ? 12 : 0)), t, sixteenth * (M.eighths ? 2 : 6), M.bass, 0.11, { lp: M.bass === 'sawtooth' ? 600 : 900, sus: 0.5 });
    // 아르페지오 (오르골처럼)
    if (M.arp && inBar % 2 === 0) { const k = [0, 2, 4, 7][(inBar / 2) % 4]; voice(N(deg(ci + k, 1)), t, sixteenth * 2, 'sine', 0.03, { rel: sixteenth * 3 }); }
    // 종소리 (던전)
    if (M.bell && inBar === 0 && bar % 2 === 0) { voice(N(deg(ci + 4, 1)), t, 2, 'sine', 0.05, { rel: 2.5, sus: 0.3 }); voice(N(deg(ci + 4, 1)) * 2.76, t, 1.2, 'sine', 0.015, { rel: 1.2 }); }
    // 가락: 8분음표 단위, 4마디 중 앞 2마디는 가락, 뒤 2마디는 대답 (조금 쉬어 가기)
    if (inBar % 2 === 0 && phrase) {
      const i = ((bar % 4) * 8) + inBar / 2;
      const nt = phrase[i];
      const rest = (bar % 8 >= 6 && Math.random() < 0.5);
      if (nt && !rest) voice(N(deg(nt.d, 0)), t, sixteenth * 2 * nt.len, M.lead, 0.05 * M.mel, { lp: M.lead === 'square' || M.lead === 'sawtooth' ? 2200 : 5000, sus: 0.5, rel: sixteenth * 2.2 * nt.len });
    }
    // 북
    const D = M.drums;
    if (D === 'heavy') { if (inBar % 4 === 0) drum('kick', t, 0.5); if (inBar === 4 || inBar === 12) drum('snare', t, 0.25); if (inBar % 2 === 1) drum('hat', t, 0.06); }
    else if (D === 'light') { if (inBar === 0 || inBar === 10) drum('kick', t, 0.3); if (inBar === 4 || inBar === 12) drum('snare', t, 0.1); if (inBar % 2 === 0) drum('hat', t, 0.04); }
    else if (D === 'soft') { if (inBar % 4 === 2) drum('shaker', t, 0.05); if (inBar === 0) drum('kick', t, 0.12); }
    else if (D === 'slow') { if (inBar === 0) drum('kick', t, 0.35); if (inBar === 8 && bar % 2) drum('kick', t, 0.2); }
    step++;
  }
  function startMusic(mood) {
    const c = ac(); if (!c || !MOODS[mood]) return;
    stopMusic();
    cur = mood; M = MOODS[mood]; step = 0; seedRng = mulberry(mood.length * 977 + (Date.now() % 100000)); phrase = null;
    nextT = c.currentTime + 0.15;
    musBus.gain.cancelScheduledValues(c.currentTime);
    musBus.gain.setValueAtTime(0.0001, c.currentTime); musBus.gain.exponentialRampToValueAtTime(musOn ? Math.max(0.0001, musVol * 0.55) : 0.0001, c.currentTime + 1.5);
    timer = setInterval(() => { const sx = 60 / M.bpm / 4; while (nextT < ctx.currentTime + 0.2) { schedStep(nextT); nextT += sx; } }, 50);
  }
  function stopMusic() { if (timer) clearInterval(timer); timer = null; cur = null; }

  return {
    play(name, v = 1) {
      if (!sfxOn || !SFX[name] || v < 0.05) return;
      const now = performance.now();
      if (last[name] && now - last[name] < 45) return; // 너무 겹치지 않게
      last[name] = now;
      try { const c = ac(); if (!c) return; if (v < 0.98) { curBus = c.createGain(); curBus.gain.value = v; curBus.connect(sfxBus); } SFX[name](); } catch { /* 무시 */ } finally { curBus = null; }
    },
    /** 장소 분위기에 맞는 배경음악 (같은 곡이면 그대로) */
    music(mood) {
      want = mood;
      if (!ctx || ctx.state !== 'running') return; // 첫 입력 때 시작
      if (cur === mood) return;
      if (!cur) { startMusic(mood); return; }
      // 지금 곡을 살짝 줄이고 바꿈
      const c = ctx; musBus.gain.cancelScheduledValues(c.currentTime); musBus.gain.setValueAtTime(Math.max(0.0001, musBus.gain.value), c.currentTime); musBus.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.6);
      const m = mood; stopMusic(); cur = m; setTimeout(() => { if (want === m) startMusic(m); }, 650);
    },
    toggle() { sfxOn = !sfxOn; save('pilgrim-sound', sfxOn ? 'on' : 'off'); if (sfxBus) sfxBus.gain.value = sfxOn ? sfxVol : 0; return sfxOn; },
    toggleMusic() { musOn = !musOn; save('pilgrim-music', musOn ? 'on' : 'off'); if (musBus && ctx) { musBus.gain.cancelScheduledValues(ctx.currentTime); musBus.gain.setValueAtTime(musOn ? musVol * 0.55 : 0, ctx.currentTime); } if (musOn && want && !timer) startMusic(want); return musOn; },
    setVol(kind, v) { v = Math.max(0, Math.min(1, v)); if (kind === 'music') { musVol = v; save('pilgrim-musvol', v); if (musBus && musOn && ctx) { musBus.gain.cancelScheduledValues(ctx.currentTime); musBus.gain.setValueAtTime(Math.max(0.0001, v * 0.55), ctx.currentTime); } } else { sfxVol = v; save('pilgrim-sfxvol', v); if (sfxBus && sfxOn) sfxBus.gain.value = v; } },
    get on() { return sfxOn; }, get musicOn() { return musOn; }, get sfxVol() { return sfxVol; }, get musVol() { return musVol; }, get mood() { return cur; },
  };
})();
window.Sound = Sound;
