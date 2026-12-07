/* 별빛 순례자 — 혼자 하는 놀이터 미니게임 (화면 위 작은 판)
 * memory: 카드 짝 맞추기 · mole: 말랑이 톡톡
 * 끝나면 onEnd(score) — 서버가 판 수 · 시간을 확인하고 별 토큰을 줘요. */

const SND = (n, v) => window.Sound && window.Sound.play(n, v);

export function openMinigame(g, onEnd) {
  const wrap = document.createElement('div');
  wrap.className = 'mg-overlay';
  wrap.innerHTML = '<div class="mg-box panel"><div class="mg-head"><b class="mg-title"></b><span class="mg-info"></span><button class="small mg-x" title="그만하기">✕</button></div><div class="mg-body"></div><div class="mg-foot hint"></div></div>';
  document.body.appendChild(wrap);
  const $ = (s) => wrap.querySelector(s);
  let done = false, timers = [];
  const close = () => { timers.forEach(clearInterval); timers.forEach(clearTimeout); wrap.remove(); };
  const finish = (score, msg) => {
    if (done) return; done = true;
    timers.forEach(clearInterval); timers.forEach(clearTimeout); timers = [];
    onEnd(score);
    $('.mg-foot').innerHTML = `${msg} <button class="small primary mg-ok">닫기</button>`;
    $('.mg-ok').onclick = close;
    SND('quest', 0.9);
  };
  $('.mg-x').onclick = () => { if (!done && !confirm('그만하면 이번 판은 끝나요. 그만할까요?')) return; done = true; close(); };
  const ctl = { close, isOpen: () => wrap.isConnected };
  if (g === 'memory') memory($, finish, timers);
  else if (g === 'mole') mole($, finish, timers);
  else close();
  return ctl;
}

function memory($, finish, timers) {
  $('.mg-title').textContent = '🃏 짝 맞추기';
  const faces = ['🐰', '🐥', '🍄', '🌸', '⭐', '🐼', '🍓', '🐸'];
  const deck = [...faces, ...faces];
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const body = $('.mg-body');
  body.innerHTML = `<div class="mg-cards">${deck.map((f, i) => `<button class="mg-card" data-i="${i}"><span>${f}</span></button>`).join('')}</div>`;
  let flips = 0, open = [], matched = 0, lock = false;
  const t0 = performance.now();
  const info = () => { $('.mg-info').textContent = `뒤집기 ${flips}번 · ${Math.floor((performance.now() - t0) / 1000)}초`; };
  info(); timers.push(setInterval(info, 500));
  $('.mg-foot').textContent = '적게 뒤집을수록 별 토큰이 많아요 (14번 이하 ⭐6).';
  for (const b of body.querySelectorAll('.mg-card')) b.onclick = () => {
    if (lock || b.classList.contains('up')) return;
    b.classList.add('up'); flips++; open.push(b); SND('click', 0.6); info();
    if (open.length < 2) return;
    const [a, c] = open; open = [];
    if (deck[a.dataset.i] === deck[c.dataset.i]) {
      a.classList.add('ok'); c.classList.add('ok'); matched++; SND('coin', 0.7);
      if (matched === faces.length) finish(flips, `🎉 ${flips}번 만에 다 맞혔어요!`);
    } else {
      lock = true; SND('tick', 0.5);
      timers.push(setTimeout(() => { a.classList.remove('up'); c.classList.remove('up'); lock = false; }, 650));
    }
  };
}

function mole($, finish, timers) {
  $('.mg-title').textContent = '🐹 말랑이 톡톡';
  const body = $('.mg-body');
  body.innerHTML = `<div class="mg-holes">${Array.from({ length: 9 }, (_, i) => `<button class="mg-hole" data-i="${i}"><span></span></button>`).join('')}</div>`;
  const holes = [...body.querySelectorAll('.mg-hole')];
  let hits = 0, left = 30, alive = new Map();
  const info = () => { $('.mg-info').textContent = `톡톡 ${hits} · 남은 시간 ${left}초`; };
  info();
  $('.mg-foot').textContent = '말랑이를 눌러요! 💣 폭탄 말랑이는 누르면 -3.';
  const pop = () => {
    const free = holes.filter((h) => !alive.has(h));
    if (!free.length) return;
    const h = free[Math.floor(Math.random() * free.length)];
    const bomb = Math.random() < 0.18, gold = !bomb && Math.random() < 0.12;
    h.querySelector('span').textContent = bomb ? '💣' : gold ? '🌟' : ['🐹', '🐰', '🐥', '🐸'][Math.floor(Math.random() * 4)];
    h.classList.add('up'); h.classList.toggle('bomb', bomb);
    const life = Math.max(520, 1100 - (30 - left) * 18);
    alive.set(h, { bomb, gold, t: setTimeout(() => { h.classList.remove('up'); alive.delete(h); }, life) });
  };
  for (const h of holes) h.onclick = () => {
    const a = alive.get(h); if (!a) return;
    clearTimeout(a.t); alive.delete(h); h.classList.remove('up');
    if (a.bomb) { hits = Math.max(0, hits - 3); SND('bad', 0.7); h.classList.add('boom'); setTimeout(() => h.classList.remove('boom'), 300); }
    else { hits += a.gold ? 3 : 1; SND(a.gold ? 'rare' : 'hit', 0.6); h.classList.add('hit'); setTimeout(() => h.classList.remove('hit'), 200); }
    info();
  };
  timers.push(setInterval(() => { pop(); if (left < 20) pop(); }, 650));
  timers.push(setInterval(() => { left--; info(); if (left <= 0) { for (const a of alive.values()) clearTimeout(a.t); holes.forEach((h) => h.classList.remove('up')); finish(hits, `🎉 말랑이 ${hits}마리 톡톡!`); } }, 1000));
}
