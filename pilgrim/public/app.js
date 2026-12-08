/* 별빛 순례자 — 클라이언트 (첫 화면 · 대기실 · 게임 화면 UI · 입력) */
import './world3d.js';
import { loadAll, BODIES, BODY_NAMES } from './assets.js';
import { openMinigame } from './minigames.js';
import { setThemes } from './cosmetics.js';

// 3D 모델은 첫 화면에서부터 미리 불러 둠 (캐릭터 미리보기 · 게임 화면에서 씀)
loadAll().then(() => { if (!document.querySelector('#creator').classList.contains('hidden')) renderCreator(); });

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const W3 = window.World3D;
const Sound = window.Sound;

const app = {
  ws: null, token: null, cat: null, chars: [], pick: null, room: null, you: null,
  started: false, v: null, sheet: null, wins: {}, local: null, keys: new Set(), mouse: { x: 0, y: 0, down: false }, aim: { x: 0, y: 0 },
  lastIn: '', lastInAt: 0, pickSlot: null, zone: -1, lastChat: 0, logN: 0, hudAt: 0, inited: false,
};
window.app = app;

// ───────────── 연결 ─────────────
async function boot() {
  app.cat = await (await fetch('/catalog.json')).json();
  setThemes(app.cat.style && app.cat.style.themes);
  { const v = document.createElement('div'); v.className = 'build-tag'; v.textContent = '버전 ' + (app.cat.build || '?'); document.body.appendChild(v); }
  app.cat.skills = {};
  for (const c of Object.values(app.cat.classes)) for (const s of c.skills) app.cat.skills[s.id] = s;
  connect();
}
function connect() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}`);
  app.ws = ws;
  ws.onopen = () => { let auth = null; try { auth = localStorage.getItem('pilgrim-auth'); } catch { /* 무시 */ } send({ t: 'hello', token: localStorage.getItem('pilgrim-token'), auth }); };
  ws.onmessage = (e) => onMessage(JSON.parse(e.data));
  ws.onclose = () => { toast('서버와 연결이 끊겼어요. 다시 연결하는 중…'); setTimeout(connect, 1500); };
}
function send(msg) { if (app.ws && app.ws.readyState === 1) app.ws.send(JSON.stringify(msg)); }
function cmd(c) { send({ t: 'cmd', c }); }

function onMessage(msg) {
  switch (msg.t) {
    case 'welcome':
      app.token = msg.token;
      try { localStorage.setItem('pilgrim-token', msg.token); } catch { /* 무시 */ }
      app.chars = msg.chars; app.orphans = msg.orphans || []; app.acc = msg.acc;
      $('#lan').innerHTML = msg.lan.length ? `같은 와이파이 친구 접속 주소: ${msg.lan.map((u) => `<b>${u}</b>`).join(' 또는 ')}` : '';
      if (!app.room) { show('home'); renderChars(); }
      break;
    case 'authed':
      app.acc = msg.acc;
      try { if (msg.auth) localStorage.setItem('pilgrim-auth', msg.auth); else localStorage.removeItem('pilgrim-auth'); } catch { /* 무시 */ }
      if (!msg.acc) { app.chars = []; app.orphans = []; }
      renderChars();
      break;
    case 'chars':
      app.chars = msg.chars; app.orphans = msg.orphans || [];
      if (msg.made) app.pick = msg.made;
      renderChars();
      break;
    case 'room':
      app.room = msg.room; app.you = msg.you;
      if (!msg.room.started || !msg.room.players.find((p) => p.id === app.you)?.inWorld) { if (!app.started) { show('room'); renderRoom(); } }
      renderChat();
      break;
    case 'start': startGame(); break;
    case 'tick': onTick(msg.v); break;
    case 'sheet': app.sheet = msg.s; onSheet(); break;
    case 'left':
      app.room = null; app.started = false; app.v = null; app.sheet = null; app.zone = -1; app.chars = msg.chars || app.chars; app.orphans = msg.orphans || app.orphans;
      closeAllWins(); show('home'); renderChars();
      break;
    case 'saved': toast('💾 저장했어요.'); break;
    case 'error': toast(msg.msg); Sound.play('error'); break;
    default:
  }
}

function show(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('hidden', s.id !== id); }
function toast(text) {
  const t = $('#toast'); t.textContent = text; t.classList.remove('hidden');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.add('hidden'), 2600);
}
const clsOf = (id) => app.cat.classes[id];
const baseIcon = (b) => app.cat.base[b]?.icon || '❔';

// ───────────── 첫 화면 ─────────────
function renderChars() {
  // 로그인 전에는 계정 창만
  $('#login').classList.toggle('hidden', !!app.acc);
  $('#home-grid').classList.toggle('hidden', !app.acc);
  if (!app.acc) return;
  $('#acc-name').textContent = `· ${app.acc}`;
  const list = $('#char-list');
  if (!app.chars.length) list.innerHTML = '<div class="empty">아직 캐릭터가 없어요.<br>「＋ 새 캐릭터」로 첫 순례자를 만들어 보세요!</div>';
  else list.innerHTML = app.chars.map((c) => `
    <div class="char ${c.id === app.pick ? 'on' : ''}" data-id="${c.id}">
      <div class="face" style="border-color:${c.look.cloth};background:${c.look.hc || (/^#/.test(c.look.hair || '') ? c.look.hair : '#5a3a28')}44">${baseIcon(c.base)}</div>
      <div><div class="nm">${esc(c.name)} ${c.cleared ? '🌟' : ''}</div>
      <div class="sub2">Lv.${c.lv} · ${c.classes.map((x) => clsOf(x).name).join(' → ')}</div>
      <div class="sub2">📍 ${esc(app.cat.zones[c.zone]?.name || '')}</div></div>
      <button class="del small" data-del="${c.id}" title="지우기">🗑</button>
    </div>`).join('');
  // 계정이 생기기 전에 만든 캐릭터: 주인이 가져갈 수 있어요
  if (app.orphans?.length) list.innerHTML += `<div class="orphan-head hint">📦 계정이 생기기 전에 만든 캐릭터 — 내 캐릭터라면 가져오세요 (가져가면 다른 계정에선 안 보여요)</div>` + app.orphans.map((c) => `
    <div class="char orphan"><div class="face" style="border-color:${c.look.cloth}">${baseIcon(c.base)}</div>
      <div><div class="nm">${esc(c.name)}</div><div class="sub2">Lv.${c.lv} · ${c.classes.map((x) => clsOf(x).name).join(' → ')}</div></div>
      <button class="small primary" data-claim="${c.id}">내 것으로</button></div>`).join('');
  for (const b of list.querySelectorAll('[data-claim]')) b.onclick = (e) => { e.stopPropagation(); const c = app.orphans.find((x) => x.id === b.dataset.claim); if (confirm(`「${c.name}」을(를) 내 계정(${app.acc})으로 가져올까요?`)) send({ t: 'claim', id: c.id }); };
  for (const el of list.querySelectorAll('.char:not(.orphan)')) el.onclick = (e) => {
    if (e.target.closest('[data-del]')) {
      const c = app.chars.find((x) => x.id === el.dataset.id);
      if (confirm(`「${c.name}」 캐릭터를 정말 지울까요? 되돌릴 수 없어요.`)) send({ t: 'delChar', id: c.id });
      return;
    }
    app.pick = el.dataset.id; Sound.play('click'); renderChars();
  };
  if (!app.chars.some((c) => c.id === app.pick)) app.pick = app.chars[0]?.id || null;
  const c = app.chars.find((x) => x.id === app.pick);
  $('#pick-info').innerHTML = c ? `<b>${esc(c.name)}</b> (Lv.${c.lv} ${clsOf(c.classes[c.classes.length - 1]).name})(으)로 떠납니다.` : '왼쪽에서 캐릭터를 고르거나 새로 만드세요.';
  for (const b of document.querySelectorAll('#btn-create, #btn-join, .solo')) b.disabled = !c;
  if (c && list.querySelector('.char.on') === null) renderChars();
}
const doAuth = (t) => { const id = $('#lg-id').value.trim(), pw = $('#lg-pw').value; if (!id || !pw) { toast('아이디와 비밀번호를 넣어 주세요.'); return; } send({ t, id, pw }); };
$('#lg-login').onclick = () => doAuth('login');
$('#lg-reg').onclick = () => doAuth('register');
$('#lg-pw').addEventListener('keydown', (e) => { if (e.key === 'Enter') doAuth('login'); });
$('#btn-logout').onclick = () => { let auth = null; try { auth = localStorage.getItem('pilgrim-auth'); } catch { /* 무시 */ } send({ t: 'logout', auth }); };
$('#btn-create').onclick = () => send({ t: 'create', char: app.pick });
$('#btn-join').onclick = () => send({ t: 'join', code: $('#in-code').value, char: app.pick });
$('#in-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#btn-join').click(); });
for (const b of document.querySelectorAll('.solo')) b.onclick = () => send({ t: 'solo', char: app.pick, bot: b.dataset.bot === '1' });
for (const b of document.querySelectorAll('.btn-guide')) b.onclick = openGuide;
for (const b of document.querySelectorAll('.btn-sound')) b.onclick = () => toast(Sound.toggle() ? '🔊 소리 켬' : '🔇 소리 끔');
const urlCode = new URLSearchParams(location.search).get('room');
if (urlCode) $('#in-code').value = urlCode.toUpperCase();

// 캐릭터 만들기
const HAIRS = ['#3a2a20', '#7a4a28', '#c88848', '#f0d898', '#e8e8f0', '#d85858', '#5878c8', '#68a868', '#a878d8', '#f0a0c0'];
const CLOTHS = ['#c86848', '#5878c8', '#58a058', '#e8c048', '#a868c8', '#e8e0d0', '#3a3a48', '#d88898', '#48a8a8', '#8a5a38'];
const cr = { base: 'sw', hair: HAIRS[1], cloth: null, face: 0, sex: 'm', hs: 'none', hc: '#5a3a28', ec: '#4a78d8' };
const START_HAIR = { f: ['long', 'twin', 'pony', 'bob', 'buns'], m: ['none', 'spiky', 'ahoge', 'bob'] };
const crLook = () => ({ cloth: cr.cloth || app.cat.base[cr.base].color, face: cr.face, sex: cr.sex, hair: cr.hs, hs: cr.hs, hc: cr.hc, ec: cr.ec, eyes: cr.sex === 'f' ? 'big' : 'round', brow: 'soft', mouth: 'smile' });
$('#btn-new').onclick = () => { $('#creator').classList.remove('hidden'); renderCreator(); $('#cr-name').focus(); };
$('#cr-cancel').onclick = () => $('#creator').classList.add('hidden');
$('#cr-ok').onclick = () => {
  const name = $('#cr-name').value.trim();
  if (!name) return toast('이름을 적어 주세요.');
  send({ t: 'newChar', name, base: cr.base, look: crLook() });
  $('#creator').classList.add('hidden'); $('#cr-name').value = '';
};
function renderCreator() {
  $('#cr-classes').innerHTML = Object.entries(app.cat.base).map(([id, b]) => `
    <div class="crc ${cr.base === id ? 'on' : ''}" data-b="${id}"><div class="ic">${b.icon}</div><div class="nm">${b.name}</div><div class="ds">${esc(b.desc)}</div>
    <div class="adv">전직: ${app.cat.advance[id].map((a) => clsOf(a).name).join(' · ')}</div></div>`).join('');
  for (const el of document.querySelectorAll('.crc')) el.onclick = () => { cr.base = el.dataset.b; cr.cloth = null; renderCreator(); };
  const sw = (arr, key) => arr.map((c) => `<div class="sw ${(cr[key] || app.cat.base[cr.base].color) === c ? 'on' : ''}" data-k="${key}" data-v="${c}" style="background:${c}"></div>`).join('');
  $('#cr-cloth').innerHTML = sw([app.cat.base[cr.base].color, ...CLOTHS], 'cloth');
  $('#cr-face').innerHTML = BODIES[cr.base].map((n, i) => `<div class="sw body ${cr.face === i ? 'on' : ''}" data-k="face" data-v="${i}">${BODY_NAMES[n]}</div>`).join('');
  const ST = app.cat.style;
  $('#cr-sex').innerHTML = [['m', '🙋‍♂️ 남자'], ['f', '🙋‍♀️ 여자']].map(([v, n]) => `<div class="sw body ${cr.sex === v ? 'on' : ''}" data-k="sex" data-v="${v}">${n}</div>`).join('');
  $('#cr-hs').innerHTML = START_HAIR[cr.sex].map((v) => `<div class="sw body ${cr.hs === v ? 'on' : ''}" data-k="hs" data-v="${v}">${ST.items.hair[v].n}</div>`).join('');
  const csw = (arr, key) => arr.map((c) => `<div class="sw ${cr[key] === c ? 'on' : ''}" data-k="${key}" data-v="${c}" style="background:${c}"></div>`).join('');
  $('#cr-hc').innerHTML = csw(ST.hairColors, 'hc');
  $('#cr-ec').innerHTML = csw(ST.eyeColors, 'ec');
  for (const el of document.querySelectorAll('.cr-looks .sw')) el.onclick = () => {
    const k = el.dataset.k;
    cr[k] = k === 'face' ? Number(el.dataset.v) : el.dataset.v;
    if (k === 'sex') cr.hs = START_HAIR[cr.sex][0];
    renderCreator();
  };
  const ok = W3.preview($('#cr-preview'), cr.base, cr.base, crLook());
  $('#cr-preview-wrap').classList.toggle('loading', !ok);
}

// ───────────── 대기실 ─────────────
$('#btn-leave').onclick = () => send({ t: 'leave' });
$('#btn-start').onclick = () => send({ t: 'start' });
$('#btn-bot').onclick = () => send({ t: app.room.players.some((p) => p.bot) ? 'removeBot' : 'addBot' });
$('#btn-copy').onclick = () => {
  const lan = $('#lan').textContent.match(/http:\/\/[\d.]+:\d+/);
  const base = location.hostname === 'localhost' && lan ? lan[0] : location.origin;
  const text = `🌟 별빛 순례자 같이 해요!\n주소: ${base}/?room=${app.room.code}\n방 코드: ${app.room.code}`;
  navigator.clipboard?.writeText(text).then(() => toast('초대 문구를 복사했어요!'), () => toast(text));
};
function renderRoom() {
  const r = app.room;
  if (!r) return;
  const host = r.hostId === app.you;
  $('#room-code').textContent = r.code;
  $('#invite-hint').textContent = location.hostname === 'localhost'
    ? '같은 와이파이 친구는 첫 화면 아래 주소로, 멀리 있는 친구는 "npm run share:pilgrim"으로 만든 주소로 들어와 방 코드를 입력하면 돼요. 게임 중에도 들어올 수 있어요.'
    : '친구에게 이 주소와 방 코드를 알려 주세요. 게임 중에도 들어올 수 있어요.';
  const slots = [];
  for (let i = 0; i < 2; i++) {
    const p = r.players[i];
    if (!p) { slots.push(`<div class="rp emptyslot">빈자리 — 친구를 기다리는 중… ${host ? '(또는 🤖 AI 동료 넣기)' : ''}</div>`); continue; }
    const c = p.char;
    slots.push(`<div class="rp" style="--c:${p.color}"><span class="dot ${p.connected ? '' : 'off'}"></span><span class="nm">${esc(p.name)}</span>${p.id === r.hostId ? ' 👑' : ''}${p.id === app.you ? ' <span class="hint">(나)</span>' : ''}${p.bot ? ' 🤖' : ''}
      <span class="cl">${c ? `${baseIcon(c.base)} Lv.${c.lv} ${c.classes.map((x) => clsOf(x).name).join(' → ')}` : p.bot ? '방장을 따라다니며 도와줘요' : ''}</span></div>`);
  }
  $('#room-players').innerHTML = slots.join('');
  $('#btn-start').disabled = !host;
  $('#btn-start').textContent = host ? '출발! ▶' : '방장이 출발하기를 기다리는 중…';
  $('#btn-bot').style.display = host ? '' : 'none';
  $('#btn-bot').textContent = r.players.some((p) => p.bot) ? '🤖 AI 동료 빼기' : '🤖 AI 동료 넣기';
}
function renderChat() {
  const r = app.room;
  if (!r) return;
  const html = r.chat.map((c) => `<div class="${c.name === '안내' ? 'sys' : ''}"><b>${esc(c.name)}</b>: ${esc(c.text)}</div>`).join('');
  const el = $('#room-chat'); el.innerHTML = html; el.scrollTop = el.scrollHeight;
  // 게임 중이면 새 채팅만 로그로
  const last = r.chat[r.chat.length - 1];
  if (app.started && last && last.at > app.lastChat) {
    for (const c of r.chat.filter((x) => x.at > app.lastChat)) if (c.name !== '안내') log(`💬 ${c.name}: ${c.text}`, 'chat');
  }
  if (last) app.lastChat = Math.max(app.lastChat, last.at);
}
for (const f of document.querySelectorAll('[data-chat]')) f.onsubmit = (e) => {
  e.preventDefault();
  const inp = f.querySelector('input');
  const text = inp.value.trim();
  if (text) send({ t: 'chat', text });
  inp.value = '';
  if (f.closest('#chatline')) { $('#chatline').classList.add('hidden'); inp.blur(); }
};

// ───────────── 게임 시작 ─────────────
function startGame() {
  app.started = true;
  app.lastChat = Date.now();
  show('game');
  if (!app.inited) {
    app.inited = true;
    W3.init($('#view'), $('#overlay'), app.cat, {
      onFrame, colorOf: (id) => (id === app.you ? '#ffe890' : '#a8e0ff'),
      portalLocked: (pt) => pt.id === 'next' && !unlocked(pt.to),
      gatherLv: (k) => app.sheet?.glv?.[k] || 1,
    });
  }
  renderHotbar();
}
function unlocked(zid) {
  if (!app.sheet) return false;
  if (zid === 0 || zid <= app.sheet.maxZone) return true;
  const party = app.v ? app.v.party : [];
  return party.some((p) => !p.bot && p.mz >= zid) || (party.length > 0 && party.every((p) => p.mz >= zid));
}

/** 지금 있는 곳에 맞는 배경음악: 마을 · 지역 테마 · 보스 던전 · 보스전 · 미니게임 */
function musicMood(v) {
  const map = app.cat.maps[v.z], me = app.local;
  if (!map) return 'town';
  if ((v.mg && v.mg.in) || app.mgUI) return 'game';
  if (v.boss && v.boss.eng !== 0 && me && map.wallY && me.y < map.wallY) return 'boss';
  if (map.dungeon && me && me.y < map.wallY) return 'dungeon';
  if (v.wb && v.wb.hp && v.wb.z === v.z) return 'boss';
  return map.theme || 'field';
}
function onTick(v) {
  const first = !app.v;
  app.v = v;
  if (!app.started) startGame();
  const me = v.ps.find((p) => p.id === app.you);
  // 지역이 바뀜
  if (v.z !== app.zone) {
    app.zone = v.z;
    app.local = { x: v.me.x, y: v.me.y, f: me ? me.f : 0 };
    zoneTitle(v.z);
    app.miniBg = null;
    if (!first) Sound.play('portal');
  }
  // 내 위치 보정 (예측과 서버 위치를 맞춤)
  if (app.local) {
    const dx = v.me.x - app.local.x, dy = v.me.y - app.local.y, d = Math.hypot(dx, dy);
    if (d > 2.2 || v.me.dead) { app.local.x = v.me.x; app.local.y = v.me.y; }
    else { const k = app.moving ? 0.06 : 0.25; app.local.x += dx * k; app.local.y += dy * k; }
  }
  app.meSpd = v.me.spd;
  W3.update(v, app.you);
  W3.setLocal(app.local);
  Sound.music(musicMood(v));
  for (const n of v.notes || []) { log(n.text, n.kind); if (n.kind && n.kind.startsWith('loot')) Sound.play(Number(n.kind.slice(4)) >= 2 ? 'rare' : 'pickup'); }
  for (const m of v.msgs || []) { if (m.kind === 'bad' && m.text.startsWith('⚠')) { banner(m.text, 2200); Sound.play('warn'); } else log(m.text, m.kind); }
  const now = performance.now();
  if (now - app.hudAt > 90) { app.hudAt = now; renderHud(); }
}

// ───────────── 입력 ─────────────
const MOVE_KEYS = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT'); };
window.addEventListener('keydown', (e) => {
  if (!app.started || $('#game').classList.contains('hidden')) return;
  if (typing()) { if (e.key === 'Escape') { document.activeElement.blur(); $('#chatline').classList.add('hidden'); } return; }
  const code = e.code;
  if (MOVE_KEYS[code] || code === 'Space') { app.keys.add(code); e.preventDefault(); return; }
  if (e.repeat) return;
  const num = /^Digit([0-9])$/.exec(code);
  if (num) { useSlot((Number(num[1]) + 9) % 10); e.preventDefault(); return; }
  if (code === 'Minus' || code === 'Equal') { useSlot(code === 'Minus' ? 10 : 11); e.preventDefault(); return; }
  switch (code) {
    case 'ShiftLeft': case 'ShiftRight': dodge(); break;
    case 'Tab': cycleTarget(); e.preventDefault(); break;
    case 'KeyQ': cmd({ t: 'potion', k: 'hp' }); break;
    case 'KeyE': cmd({ t: 'potion', k: 'sp' }); break;
    case 'KeyF': interact(); break;
    case 'KeyC': toggleWin('char'); break;
    case 'KeyI': case 'KeyB': toggleWin('inv'); break;
    case 'KeyK': toggleWin('skill'); break;
    case 'KeyJ': case 'KeyL': toggleWin('quest'); break;
    case 'KeyM': toggleWin('map'); break;
    case 'KeyU': toggleWin('style'); break;
    case 'KeyO': toggleWin('craft'); break;
    case 'KeyH': toggleWin('house'); break;
    case 'KeyG': cmd({ t: 'recall' }); break;
    case 'KeyT': toggleWin('emote'); break;
    case 'KeyR': if (app.v && app.v.me.dead) cmd({ t: 'respawn' }); else if (app.sheet?.mounts?.length) { if (app.sheet.mount) { app.lastMount = app.sheet.mount; cmd({ t: 'mount', id: null }); } else cmd({ t: 'mount', id: app.lastMount && app.sheet.mounts.includes(app.lastMount) ? app.lastMount : app.sheet.mounts[app.sheet.mounts.length - 1] }); } break;
    case 'Escape': if (Object.keys(app.wins).length) closeAllWins(); else toggleWin('menu'); break;
    case 'Enter': $('#chatline').classList.remove('hidden'); $('#chatline input').focus(); e.preventDefault(); break;
    default:
  }
});
window.addEventListener('keyup', (e) => app.keys.delete(e.code));
window.addEventListener('blur', () => { app.keys.clear(); app.mouse.down = false; });
$('#party').addEventListener('mousedown', (e) => { const b = e.target.closest('[data-trade]'); if (b) { e.preventDefault(); cmd({ t: 'trade', act: 'open', to: b.dataset.trade }); } });
const view = $('#view');
view.addEventListener('mousemove', (e) => { app.mouse.x = e.clientX; app.mouse.y = e.clientY; });
view.addEventListener('mousedown', (e) => { if (e.button === 0) { app.mouse.down = true; pickTargetAt(); } if (e.button === 2) dodge(); if (document.activeElement) document.activeElement.blur(); });
window.addEventListener('mouseup', (e) => { if (e.button === 0) app.mouse.down = false; });
view.addEventListener('contextmenu', (e) => e.preventDefault());
// 휴대폰: 화면을 누르고 있으면 그쪽으로 이동 + 공격
view.addEventListener('touchstart', (e) => { const t = e.touches[0]; app.mouse.x = t.clientX; app.mouse.y = t.clientY; app.touch = true; e.preventDefault(); }, { passive: false });
view.addEventListener('touchmove', (e) => { const t = e.touches[0]; app.mouse.x = t.clientX; app.mouse.y = t.clientY; e.preventDefault(); }, { passive: false });
view.addEventListener('touchend', () => { app.touch = false; });

const HB = 12, HB_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];
function useSlot(i) {
  const s = app.sheet;
  if (!s) return;
  const id = s.hotbar[i];
  if (!id) { toast('빈 칸이에요. [K] 스킬 창에서 스킬을 배워 넣으세요.'); return; }
  // 적을 노리는 스킬은 잡아 둔 대상(없으면 가까운 적)에게
  const sk = app.cat.skills[id];
  const t = sk && FOE_KINDS.has(sk.kind) ? (lockedTarget() || autoTarget(SKILL_LOCK)) : null;
  const a = t || app.aim;
  cmd({ t: 'skill', id, x: Math.round(a.x * 10) / 10, y: Math.round(a.y * 10) / 10, ...(t && t.id ? { tg: t.id } : {}) });
}

function onFrame(dt) {
  if (!app.started || !app.v) return;
  // 조준점
  const gp = W3.groundPoint(app.mouse.x, app.mouse.y);
  if (gp) app.aim = gp;
  // 이동 방향
  let ix = 0, iy = 0;
  if (!typing()) for (const k of app.keys) { const m = MOVE_KEYS[k]; if (m) { ix += m[0]; iy += m[1]; } }
  let mx = 0, my = 0;
  if (ix || iy) { const l = Math.hypot(ix, iy); [mx, my] = W3.moveDir(ix / l, iy / l); }
  else if (app.touch && app.local) { const dx = app.aim.x - app.local.x, dy = app.aim.y - app.local.y, d = Math.hypot(dx, dy); if (d > 1.2) { mx = dx / d; my = dy / d; } }
  const atk = (app.mouse.down || app.keys.has('Space') || (app.touch && app.v && nearFoe())) && !app.v.me.dead;
  app.moving = !!(mx || my);
  app.lastMove = mx || my ? { mx, my } : null;
  // 구르기 중이면 그쪽으로 빠르게 (서버와 같은 거리·시간)
  const dg = app.dodging;
  if (dg && app.local) {
    const left = dg.until - performance.now();
    if (left > 0) { const st = Math.min(dt, left / 1000); stepLocal(dg.vx * st, dg.vy * st); app.local.f = dg.a; }
    else app.dodging = null;
  }
  // 내 캐릭터 미리 움직이기
  if (app.local && app.meSpd > 0 && (mx || my) && !app.dodging) {
    const s = app.meSpd * dt;
    const nx = app.local.x + mx * s, ny = app.local.y + my * s;
    if (!blocked(nx, ny)) { app.local.x = nx; app.local.y = ny; }
    else if (!blocked(nx, app.local.y)) app.local.x = nx;
    else if (!blocked(app.local.x, ny)) app.local.y = ny;
    if (!atk) app.local.f = Math.atan2(my, mx);
  }
  autoPotion();
  if (atk && app.local && !app.dodging) { const t = autoTarget() || app.aim; app.local.f = Math.atan2(t.y - app.local.y, t.x - app.local.x); }
  // 서버로 보내기 (바뀌었거나 0.1초마다)
  const key = `${mx.toFixed(2)},${my.toFixed(2)},${atk ? 1 : 0},${app.target || 0}`;
  W3.setTarget(app.target || null);
  const now = performance.now();
  if (key !== app.lastIn || now - app.lastInAt > 100) {
    app.lastIn = key; app.lastInAt = now;
    send({ t: 'in', mx, my, ax: Math.round(app.aim.x * 10) / 10, ay: Math.round(app.aim.y * 10) / 10, atk, tg: app.target || 0 });
  }
}
/** 구르기: 움직이는 방향(없으면 바라보는 방향)으로 */
const DODGE = { dist: 4.2, dur: 0.28, cd: 2.2 };
function dodge() {
  if (!app.v || !app.local || app.v.me.dead || app.v.me.dg > 0 || app.dodgeAt > performance.now() - DODGE.cd * 1000) return;
  const mv = app.lastMove;
  const a = mv ? Math.atan2(mv.my, mv.mx) : (app.local.f ?? 0);
  app.dodgeAt = performance.now();
  app.dodging = { until: performance.now() + DODGE.dur * 1000, vx: Math.cos(a) * DODGE.dist / DODGE.dur, vy: Math.sin(a) * DODGE.dist / DODGE.dur, a };
  cmd({ t: 'dodge', a: Math.round(a * 1000) / 1000 });
}
/** Tab: 가까운 순서로 다음 대상 */
function cycleTarget() {
  const me = app.local || app.v?.me;
  if (!me || !app.v) return;
  const list = app.v.ms.filter((m) => !m[10] && Math.hypot(m[2] - me.x, m[3] - me.y) < LOCK_KEEP).sort((a, b) => Math.hypot(a[2] - me.x, a[3] - me.y) - Math.hypot(b[2] - me.x, b[3] - me.y));
  if (!list.length) return;
  const i = list.findIndex((m) => m[0] === app.target);
  app.target = list[(i + 1) % list.length][0];
}
/** 마우스로 몬스터를 누르면 그 몬스터를 대상으로 */
function pickTargetAt() {
  if (!app.v) return;
  const gp = W3.groundPoint(app.mouse.x, app.mouse.y);
  if (!gp) return;
  let best = null, bd = 1.6;
  for (const m of app.v.ms) { if (m[10]) continue; const d = Math.hypot(m[2] - gp.x, m[3] - gp.y); if (d < bd) { bd = d; best = m; } }
  if (best) app.target = best[0];
}
function stepLocal(dx, dy) {
  const L = app.local, nx = L.x + dx, ny = L.y + dy;
  if (!blocked(nx, ny)) { L.x = nx; L.y = ny; } else if (!blocked(nx, L.y)) L.x = nx; else if (!blocked(L.x, ny)) L.y = ny;
}
/** 자동 물약: 설정한 % 아래로 내려가면 (HP 먼저) */
const AUTO_KEY = 'pilgrim.autopot';
app.autoPot = (() => { try { return { hp: 40, sp: 25, ...JSON.parse(localStorage.getItem(AUTO_KEY) || '{}') }; } catch { return { hp: 40, sp: 25 }; } })();
function setAutoPot(k, v) { app.autoPot[k] = v; try { localStorage.setItem(AUTO_KEY, JSON.stringify(app.autoPot)); } catch { /* 괜찮음 */ } }
/** 물약 개수 (등급 합계)와 가장 좋은 물약 */
function potCount(kind) { const s = app.sheet; return Object.values(app.cat.potions).filter((p) => p.kind === kind).reduce((a, p) => a + (s.pots[p.id] || 0), 0); }
function bestPot(kind) { const s = app.sheet; return Object.values(app.cat.potions).filter((p) => p.kind === kind && s.pots[p.id] > 0).sort((a, b) => b.rk - a.rk)[0] || app.cat.potions[kind]; }
function autoPotion() {
  const me = app.v?.me, s = app.sheet;
  if (!me || !s || me.dead || me.pot > 0 || app.cat.maps[app.zone]?.town) return;
  const now = performance.now();
  if (now - (app.autoPotAt || 0) < 700) return;
  for (const k of ['hp', 'sp']) {
    const th = app.autoPot[k];
    if (!th || !(potCount(k) > 0)) continue;
    const cur = k === 'hp' ? me.hp / me.mhp : me.sp / me.msp;
    if (cur * 100 < th) { app.autoPotAt = now; cmd({ t: 'potion', k }); return; }
  }
}
function nearFoe() { const me = app.local, t = autoTarget(); return (t && me && Math.hypot(t.x - me.x, t.y - me.y) <= basicRange() + 0.6) || app.v.ms.some((m) => !m[10] && Math.hypot(m[2] - app.aim.x, m[3] - app.aim.y) < 2); }
/** 대상 잡기: 한 번 노린 몬스터는 죽거나 멀어질 때까지 계속 노림 (기본 공격 · 스킬 모두) */
const FOE_KINDS = new Set(['proj', 'line', 'circle', 'chain', 'arc', 'nova', 'blink', 'dash', 'mark', 'zone', 'trap', 'traps', 'barrage']);
const LOCK_KEEP = 16, SKILL_LOCK = 12;
function basicRange() { const B = app.cat.base[app.sheet?.base]?.basic; return B ? (B.kind === 'arc' ? B.range + 1.2 : B.range) : 3; }
function mobById(id) { return id ? app.v?.ms.find((m) => m[0] === id && !m[10]) : null; }
function lockedTarget() {
  const me = app.local || app.v?.me, m = mobById(app.target);
  if (!m || !me || Math.hypot(m[2] - me.x, m[3] - me.y) > LOCK_KEEP) { app.target = null; return null; }
  return { x: m[2], y: m[3], id: m[0] };
}
/** 공격할 대상: 잡아 둔 대상이 사거리 안이면 그것, 아니면 사거리 안 가장 가까운 적을 새로 잡음 */
function autoTarget(range) {
  const me = app.local || app.v?.me;
  if (!me || !app.v) return null;
  const rng = range || basicRange();
  const lk = lockedTarget();
  if (lk && Math.hypot(lk.x - me.x, lk.y - me.y) <= rng + 0.6) return lk;
  let best = null, bd = rng;
  for (const m of app.v.ms) { if (m[10]) continue; const d = Math.hypot(m[2] - me.x, m[3] - me.y); if (d < bd) { bd = d; best = m; } }
  if (best) { app.target = best[0]; return { x: best[2], y: best[3], id: best[0] }; }
  return lk; // 사거리 밖이어도 잡아 둔 대상 쪽을 바라봄
}
function distToPath(path, x, y) {
  let best = 1e9;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, ay] = path[i], [bx, by] = path[i + 1], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L));
    best = Math.min(best, Math.hypot(ax + dx * t - x, ay + dy * t - y));
  }
  return best;
}
function inWater(wt, x, y, pad = 0) {
  if (!wt || !wt.k) return false;
  return (wt.seaX && x < wt.seaX + pad && y > (wt.sy || 0) - pad) || wt.circles.some((c) => Math.hypot(c.x - x, c.y - y) < c.r + pad) || (wt.river && distToPath(wt.river, x, y) < wt.rw + pad);
}
/** 단단한 소품을 4칸 격자로 (넓은 맵에서도 부딪힘 검사가 빠르게) */
function propGrid(m) {
  if (m._grid) return m._grid;
  const C = 4, cols = Math.ceil(m.w / C) + 1, cells = new Map();
  for (const p of m.props) {
    if (!p.r) continue;
    for (let gx = Math.floor((p.x - p.r - 2.5) / C); gx <= Math.floor((p.x + p.r + 2.5) / C); gx++) for (let gy = Math.floor((p.y - p.r - 2.5) / C); gy <= Math.floor((p.y + p.r + 2.5) / C); gy++) { const k = gy * cols + gx; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p); }
  }
  m._grid = { C, cols, cells };
  return m._grid;
}
function blocked(x, y) {
  const map = app.cat.maps[app.zone];
  if (!map) return false;
  if (x < 1.2 || y < 1.2 || x > map.w - 1.2 || y > map.h - 1.2) return true;
  { const G = propGrid(map), list = G.cells.get(Math.floor(y / G.C) * G.cols + Math.floor(x / G.C)) || []; for (const p of list) if (Math.hypot(p.x - x, p.y - y) < p.r + 0.45) return true; }
  if (map.water && inWater(map.water, x, y, 0.225)) return true;
  if (map.dungeon && y < map.wallY && Math.abs(y - map.dungeon.midY) < 2.8) { const o = app.v?.dg?.o || []; for (const d of map.dungeon.doors) if (Math.abs(x - d.x) < 1.35 && !o.includes(d.id)) return true; }
  if (map.town) for (const n of npcsHere()) if (Math.hypot(n.x - x, n.y - y) < 1.15) return true;
  return false;
}

// ───────────── 보스 던전: 방마다 할 일 · 보스 등장 연출 ─────────────
const PZ_GOAL = { plates: '🟡 세 발판을 동시에 빛내기 (밟으면 10초)', order: '💎 수정이 빛난 순서대로 만지기', torch: '🔥 화로 다섯 개를 모두 켜기 (20초)', rune: '🔷 레버로 룬 넷을 모두 밝히기' };
function dungeonGoal(map, dg, me) {
  const D = map.dungeon, rooms = D.rooms;
  const total = rooms.length, done = rooms.filter((r) => dg.c.includes(r.id)).length;
  const boss = app.cat.mobs[app.cat.zones[map.id].boss];
  let line;
  if (dg.d) line = '🏆 던전을 정복했어요! 나갔다가 다시 들어오면 처음부터 다시 도전해요.';
  else {
    const rm = rooms.find((r) => me.x >= r.x0 && me.x < r.x1);
    if (!rm) line = done >= total ? `👑 ${esc(boss.name)}을(를) 쓰러뜨리세요!` : '➡ 오른쪽 방으로 나아가세요';
    else if (dg.c.includes(rm.id)) line = '✔ 이 방은 끝났어요 — 열린 문으로 오른쪽으로!';
    else if (rm.kind === 'puzzle') { const n = rm.parts.filter((q) => !q.lever).length, on = rm.parts.filter((q) => !q.lever && dg.l[q.id]).length; line = `🧩 ${PZ_GOAL[rm.pz]} <span class="prog">${on}/${n}</span>`; }
    else line = `${rm.kind === 'guard' ? '🛡 문지기와 그 무리' : '⚔ 몬스터 무리'} 물리치기 ${dg.n[rm.id] != null ? `<span class="prog">남은 ${dg.n[rm.id]}</span>` : ''}`;
  }
  const pips = rooms.map((r) => `<i class="dgpip ${dg.c.includes(r.id) ? 'on' : ''}">${r.kind === 'puzzle' ? '🧩' : r.kind === 'guard' ? '🛡' : '⚔'}</i>`).join('') + `<i class="dgpip boss ${dg.d ? 'on' : ''}">👑</i>`;
  return `<div class="dg-box"><b>🏰 보스 던전</b> <span class="hint">${done}/${total} 방</span><div class="dgpips">${pips}</div><div>${line}</div></div>`;
}
function bossIntroCheck(v, map, me) {
  if (!map || !me || !map.wallY || me.y >= map.wallY) return;
  app.bossSeen = app.bossSeen || new Set();
  for (const a of v.ms) {
    const [id, k, x, y, , , , , , lv, ally] = a; const M = app.cat.mobs[k];
    if (!M || !M.boss || ally || app.bossSeen.has(id) || Math.hypot(x - me.x, y - me.y) > 15) continue;
    app.bossSeen.add(id);
    W3.bossIntro && W3.bossIntro(id);
    let el = $('#bosscard'); if (!el) { el = document.createElement('div'); el.id = 'bosscard'; document.body.appendChild(el); }
    el.innerHTML = `<div class="bc-sub">${esc(app.cat.zones[map.id].name)}의 주인</div><div class="bc-name">${esc(M.name)}</div><div class="bc-lv">Lv.${lv}${M.traits?.length ? ' · ' + M.traits.map((t) => app.cat.bossTraits[t]?.icon || '').join(' ') : ''}</div>`;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }
}

// ───────────── 상호작용 (F) ─────────────
function interactable() {
  if (!app.v || !app.local) return null;
  const me = app.local, map = app.cat.maps[app.zone];
  const cands = [];
  for (const p of app.v.ps) if (p.id !== app.you && p.dead) cands.push({ d: Math.hypot(p.x - me.x, p.y - me.y), max: 2.4, label: `${p.n} 일으켜 세우기 (3초)`, act: () => cmd({ t: 'revive', target: p.id }) });
  for (const pt of map.portals) cands.push({ d: Math.hypot(pt.x - me.x, pt.y - me.y), max: 3, label: pt.id === 'boss' ? `⚔ ${pt.label} 입장` : pt.id === 'leave' || pt.id === 'leave2' ? '보스 던전에서 나가기' : `${pt.label}(으)로 이동`, act: () => cmd({ t: 'portal', id: pt.id }) });
  if (map.dungeon && app.v.dg && me.y < map.wallY) {
    const dg = app.v.dg;
    for (const rm of map.dungeon.rooms) if (rm.parts && !dg.c.includes(rm.id)) for (const q of rm.parts) {
      const lit = dg.l[q.id], d = Math.hypot(q.x - me.x, q.y - me.y);
      const label = rm.pz === 'torch' ? (lit ? `🔥 타오르는 중 (${lit}초)` : '🔥 화로에 불 붙이기') : rm.pz === 'order' ? (lit ? '💎 맞췄어요' : '💎 수정 만지기') : rm.pz === 'rune' ? (q.lever != null ? '🔧 레버 당기기' : null) : '🟡 발판을 밟아 빛내세요';
      if (label) cands.push({ d, max: 2.4, label, act: () => { if (rm.pz !== 'plates') cmd({ t: 'act', id: q.id }); } });
    }
  }
  if (map.warp) cands.push({ d: Math.hypot(map.warp.x - me.x, map.warp.y - me.y), max: 3, label: '별의 석상 — 순간이동', act: () => openWin('warp') });
  const ac = new Set(app.v.ac || []);
  if (!map.town) {
    for (const q of map.chests || []) if (!ac.has(q.id)) cands.push({ d: Math.hypot(q.x - me.x, q.y - me.y), max: 2.6, label: '🎁 보물상자 열기', act: () => cmd({ t: 'act', id: q.id }) });
    for (const q of map.shrines || []) cands.push({ d: Math.hypot(q.x - me.x, q.y - me.y), max: 2.6, label: ac.has(q.id) ? `${app.cat.shrines[q.k].name} (다시 차오르는 중)` : `${app.cat.shrines[q.k].icon} ${app.cat.shrines[q.k].name} — ${app.cat.shrines[q.k].desc}`, act: () => cmd({ t: 'act', id: q.id }) });
    for (const q of map.nodes || []) if (!ac.has(q.id)) cands.push({ d: Math.hypot(q.x - me.x, q.y - me.y), max: 2.6, label: '💠 별조각 캐기', act: () => cmd({ t: 'act', id: q.id }) });
    const gc = new Set(app.v.gc || []);
    for (const q of map.gathers || []) { const G = app.cat.gather[q.k], M = app.cat.mats[q.mat] || {}, mylv = app.sheet?.glv?.[q.k] || 1; cands.push({ d: Math.hypot(q.x - me.x, q.y - me.y), max: 2.4, label: gc.has(q.id) ? `${G.icon} ${M.name || ''} 다시 자라는 중…` : app.v.me.ga ? `${G.icon} ${G.verb}… (움직이면 멈춰요)` : q.need > mylv ? `🔒 ${M.name} — ${G.name} 숙련도 ${q.need} 필요 (지금 ${mylv})` : `${M.icon || G.icon} ${M.name || G.name} ${q.k === 'fish' ? '낚기' : G.name.split(' ')[1] || ''} ${mylv - (q.need || 1) >= 3 ? ` ⚡${Math.round(Math.min(70, (mylv - (q.need || 1)) * 4.5))}% 빨리` : ""} (가만히 서 있어야 해요)`, act: () => { if (!gc.has(q.id) && !app.v.me.ga) cmd({ t: 'gather', id: q.id }); } }); }
  }
  if (map.town) for (const n of npcsHere()) cands.push({ d: Math.hypot(n.x - me.x, n.y - me.y), max: 3.4, label: `${n.name}와(과) 이야기하기`, act: () => talk(n) });
  const best = cands.filter((c) => c.d < c.max).sort((a, b) => a.d - b.d)[0];
  return best || null;
}
function interact() { const it = interactable(); if (it) { it.act(); Sound.play('click'); } }
function talk(n) {
  if (n.role === 'shop') openWin('shop');
  else if (n.role === 'master') openWin('master');
  else if (n.role === 'warp') openWin('warp');
  else if (n.role === 'style') { app.style = null; openWin('style'); }
  else if (n.role === 'craft') { app.craftTab = Object.keys(app.sheet.profs || {})[0] || 'prof'; openWin('craft'); }
  else if (n.role === 'bank') { openWin('bank'); if (!app.wins.inv) openWin('inv'); }
  else if (n.role === 'quest') { app.taskNpc = n.id; openWin('task'); }
  else if (n.role === 'medal') { openWin('medal'); }
  else if (n.role === 'play') { openWin('play'); }
  else openWin('story');
}

// ───────────── HUD ─────────────
function zoneTitle(z) {
  const el = $('#zone-title');
  const zd = app.cat.zones[z];
  el.innerHTML = `${esc(zd.name)}<small>${zd.town ? '안전한 마을' : `권장 레벨 ${zd.lv[0]}~${zd.lv[1]}`}${(app.cat.maps[z] || {}).arena?.n ? ` · 보스 방 「${esc(app.cat.maps[z].arena.n)}」` : ''}</small>`;
  el.classList.add('show');
  clearTimeout(zoneTitle.t); zoneTitle.t = setTimeout(() => el.classList.remove('show'), 2600);
  $('#mini-name').textContent = zd.name;
}
function banner(text, ms = 2000) {
  const b = $('#banner'); b.textContent = text; b.classList.remove('hidden');
  clearTimeout(banner.t); banner.t = setTimeout(() => b.classList.add('hidden'), ms);
}
function log(text, kind = 'sys') {
  const el = $('#log');
  const d = document.createElement('div'); d.className = kind; d.textContent = text;
  el.appendChild(d);
  while (el.children.length > 12) el.firstChild.remove();
}
const gbar = (cls, v, m, label = true) => `<div class="gbar ${cls}"><i style="width:${Math.max(0, Math.min(100, (v / m) * 100))}%"></i>${label ? `<span>${Math.round(v)} / ${m}</span>` : ''}</div>`;

function renderHud() {
  const v = app.v, s = app.sheet;
  if (!v || !s) return;
  const me = v.me;
  const top = s.classes[s.classes.length - 1];
  $('#me-frame').innerHTML = `<div class="portrait" style="border-color:${s.look.cloth}">${clsOf(top.id).icon}<span class="lvb">${s.lv}</span></div>
    <div class="nm">${esc(s.name)} <small>${clsOf(top.id).name} ${top.lv}/${app.cat.consts.classMax}</small></div>
    ${gbar('hp', me.hp, me.mhp)}${gbar('sp', me.sp, me.msp)}`;
  $('#party').innerHTML = v.party.filter((p) => p.id !== app.you).map((p) => `<div class="pm ${p.dead ? 'dead' : ''}"><b>${p.bot ? '🤖' : '👤'} ${esc(p.n)}</b> Lv.${p.lv}${p.bot ? '' : ` <button class="small trade-btn" data-trade="${p.id}" title="장비 교환">🤝</button>`} <span class="hint">${clsOf(p.cls).name}${p.zone !== v.z ? ' · ' + esc(app.cat.zones[p.zone].name) : ''}</span>${gbar('hp', p.hp, p.mhp, false)}${gbar('sp', p.sp, p.msp, false)}</div>`).join('');
  $('#buffs').innerHTML = me.buffs.map((b) => `<div class="buff" title="${esc(b.n)}${b.sh ? ` (보호막 ${b.sh})` : ''}">${b.i}<small>${b.l}</small></div>`).join('');
  // 놀이터: 별똥별 받기 점수판
  let mh = $('#mg-hud');
  if (v.mg) {
    if (!mh) { mh = document.createElement('div'); mh.id = 'mg-hud'; mh.className = 'mg-hud panel'; $('#hud').appendChild(mh); }
    mh.innerHTML = `<b>🌠 별똥별 받기</b> ${v.mg.ph ? `<span class="mg-time">${v.mg.l}초</span>` : `<span class="mg-time">${v.mg.l}초 뒤 시작!</span>`}<div>${v.mg.sc.map(([n, sc, me2]) => `<span class="${me2 ? 'me' : ''}">${esc(n)} <b>${sc}</b></span>`).join(' · ')}</div>${v.mg.in ? (v.mg.ph ? '<small>별이 떨어지는 자리에 서 있으면 주워요 · 먹구름은 피해요!</small>' : '<small>놀이터 안으로 들어가세요</small>') : '<small>놀이터지기에게 말을 걸면 같이 할 수 있어요</small>'}`;
  } else if (mh) mh.remove();
  // 보스
  const bb = $('#bossbar');
  if (v.boss) { bb.classList.remove('hidden'); bb.innerHTML = `<div class="bn">👑 Lv.${v.boss.lv} ${esc(v.boss.n)}${window.World3D?.bossTitle?.(v.boss.k) ? ` <span class="btitle">— ${esc(window.World3D.bossTitle(v.boss.k))} —</span>` : ''}${v.boss.g === 'd' ? ' <span class="bguard">🥁 북이 지켜 주는 중 · 북을 부수세요!</span>' : v.boss.g === 'f' ? ' <span class="bguard">💎 수정 갑옷 · 등 뒤를 노리세요!</span>' : ''}</div>${gbar('', v.boss.hp, v.boss.mhp)}${v.boss.sh ? `<div class="bshield">🔮 보호막 ${v.boss.sh.toLocaleString()} (마법 ×2)</div>` : ''}<div class="btraits">${(app.cat.mobs[v.boss.k]?.traits || []).map((k) => { const T = app.cat.bossTraits[k]; const st = k === 'frenzy' && v.boss.fr ? ` +${v.boss.fr * 10}%` : k === 'ward' && v.boss.wd ? (v.boss.wd === 'p' ? ' · 지금 물리 보호' : ' · 지금 마법 보호') : ''; return `<span class="btrait ${(k === 'frenzy' && v.boss.fr) || (k === 'ward' && v.boss.wd) || (k === 'shieldcycle' && v.boss.sh) ? 'on' : ''}" title="${esc(T.desc)}">${T.icon} ${T.name}${st}</span>`; }).join('')}</div>`; }
  else bb.classList.add('hidden');
  // 핫바 쿨타임
  const slots = document.querySelectorAll('#hotbar .slot');
  slots.forEach((el) => {
    const i = Number(el.dataset.i);
    let cd = 0, nosp = false;
    if (i < HB) { const id = s.hotbar[i]; if (id) { cd = me.cds[id] || 0; const sk = app.cat.skills[id]; const lv = s.skills[id] || 1; nosp = me.sp < Math.round(sk.sp * (1 + 0.12 * (lv - 1))); } }
    else if (i === 102) cd = me.dg || 0;
    else { cd = me.pot; el.querySelector('.cnt').textContent = potCount(i === 100 ? 'hp' : 'sp'); }
    const c = el.querySelector('.cd');
    const cbOn = i < HB && me.cb && me.cb.id === s.hotbar[i];
    if (cbOn) { c.classList.remove('hidden'); c.classList.add('cbn'); c.textContent = `▶${me.cb.st}단`; }
    else { c.classList.remove('cbn'); if (cd > 0) { c.classList.remove('hidden'); c.textContent = cd >= 1 ? Math.ceil(cd) : cd.toFixed(1); } else c.classList.add('hidden'); }
    el.classList.toggle('combo', !!cbOn);
    el.classList.toggle('nosp', nosp && !cbOn);
  });
  // 연속 타격 수
  const hc = $('#hitcombo');
  if (me.hc >= 5) { hc.classList.remove('hidden'); if (hc.dataset.n !== String(me.hc)) { hc.dataset.n = me.hc; hc.innerHTML = `<b>${me.hc}</b> COMBO<span>피해 +${Math.min(30, me.hc)}%</span>`; hc.classList.remove('pop'); void hc.offsetWidth; hc.classList.add('pop'); } }
  else hc.classList.add('hidden');
  // 경험치
  $('#expbar i').style.width = (s.lv >= app.cat.consts.maxLv ? 100 : (s.exp / s.need) * 100) + '%';
  $('#expbar span').textContent = `Lv.${s.lv}  EXP ${((s.exp / s.need) * 100).toFixed(1)}%`;
  // 퀘스트 추적
  const q = app.cat.quests[s.quest];
  $('#tracker').innerHTML = q
    ? `<b>📜 ${esc(q.title)}</b><div class="hint">${esc(app.cat.zones[q.zone].name)}</div><div>${q.type === 'kill' ? '몬스터 처치' : '보스 처치'} <span class="prog">${s.qprog} / ${q.n}</span></div>${v.bossIn && q.type === 'boss' && q.zone === v.z ? `<div class="hint">보스가 ${v.bossIn}초 뒤 다시 나타나요</div>` : ''}`
    : `<b>👑 모든 장을 끝냈어요!</b><div class="hint">이벤트·강화·보물 꾸미기를 모아 보세요.</div>`;
  { const map = app.cat.maps[v.z], me2 = app.local;
    if (map?.dungeon && v.dg && me2 && me2.y < map.wallY) $('#tracker').innerHTML += dungeonGoal(map, v.dg, me2);
    bossIntroCheck(v, map, me2); }
  if (v.tev) $('#tracker').innerHTML += `<div class="ev-box"><b>${esc(v.tev.n)}</b> <span class="hint">${v.tev.l}초</span><div class="hint">${esc(v.tev.d)}</div>${v.tev.h ? `<div class="prog">${esc(v.tev.h)}</div>` : ''}</div>`;
  if (v.ev) $('#tracker').innerHTML += `<div class="ev-box"><b>🎪 ${esc(v.ev.n)}</b> <span class="hint">${v.ev.l}초</span><div class="hint">${esc(v.ev.d)}</div>${gbar('', v.ev.p, v.ev.need, false)}<div class="prog">${v.ev.p} / ${v.ev.need}</div></div>`;
  if (v.fb) $('#tracker').innerHTML += `<div style="margin-top:6px;color:#ffd040">👑 필드 보스 「${esc(v.fb.n)}」 출현! <span class="hint">(지도에 ⭐)</span>${gbar('', v.fb.hp, v.fb.mhp, false)}</div>`;
  else if (v.fbIn) $('#tracker').innerHTML += `<div class="hint" style="margin-top:6px">👑 필드 보스까지 ${Math.floor(v.fbIn / 60)}:${String(v.fbIn % 60).padStart(2, '0')}</div>`;
  if (v.wb) { const W = v.wb, here = W.z === v.z; $('#tracker').innerHTML += W.mob === undefined && W.hp ? `<div style="margin-top:6px;color:#ff9ad0">🐉 이벤트 보스 「${esc(W.n)}」 · ${esc(app.cat.zones[W.z].name)} <span class="hint">${Math.floor(W.l / 60)}:${String(W.l % 60).padStart(2, '0')} 남음${here ? '' : ' · 별의 석상으로!'}</span>${gbar('', W.hp, W.mhp, false)}${W.sh ? `<div class="hint">🔮 보호막 ${W.sh.toLocaleString()}</div>` : ''}</div>` : W.in != null ? `<div class="hint" style="margin-top:6px${W.in <= 300 ? ';color:#ffb0e0' : ''}">🐉 이벤트 보스까지 ${Math.floor(W.in / 60)}:${String(W.in % 60).padStart(2, '0')} · ${esc(app.cat.zones[W.z].name)}</div>` : ''; }
  $('#tracker').innerHTML += missionHtml(s, true);
  for (const [nid, t] of Object.entries(s.tasks || {})) $('#tracker').innerHTML += `<div class="hint" style="margin-top:4px">📋 ${t.k === 'hunt' ? `${esc(app.cat.mobs[t.mob].name)} 잡기` : `${app.cat.gather[t.g].icon} ${t.ch}장 ${app.cat.gather[t.g].name}`} <span class="prog">${t.have}/${t.n}</span>${t.have >= t.n ? ' ✔ 보고하러 가요' : ''}</div>`;
  if (s.statPts > 0 || s.skillPts.all > 0 || s.canAdvance) {
    $('#tracker').innerHTML += `<div style="margin-top:6px">${s.statPts > 0 ? `<div>⭐ 스탯 포인트 ${s.statPts} <span class="hint">[C]</span></div>` : ''}${s.skillPts.all > 0 ? '<div>📘 스킬 포인트가 있어요 <span class="hint">[K]</span></div>' : ''}${s.canAdvance ? '<div style="color:#ffe080">🎓 전직할 수 있어요! 마을의 교관 이든에게</div>' : ''}</div>`;
  }
  // 상호작용 안내
  const it = interactable();
  const pr = $('#prompt');
  if (it && !me.dead) { pr.innerHTML = `<kbd>F</kbd>${esc(it.label)}`; pr.classList.remove('hidden'); } else pr.classList.add('hidden');
  // 쓰러짐
  const db = $('#deadbox');
  if (me.dead) {
    db.classList.remove('hidden');
    db.innerHTML = `<h2>💫 쓰러졌어요</h2><p>동료가 곁에서 [F]를 누르면 일으켜 세울 수 있어요.</p><button id="btn-respawn" class="primary" ${me.dl > 0 ? 'disabled' : ''}>${me.dl > 0 ? `${Math.ceil(me.dl)}초 뒤` : '[R] 별의 석상에서 일어나기'}</button>`;
    $('#btn-respawn').onclick = () => cmd({ t: 'respawn' });
  } else db.classList.add('hidden');
  drawMinimap();
}

function renderHotbar() {
  const s = app.sheet;
  if (!s) return;
  let html = '';
  for (let i = 0; i < HB; i++) {
    const id = s.hotbar[i];
    const sk = id && app.cat.skills[id];
    html += `<div class="slot ${sk ? '' : 'empty'} ${app.pickSlot ? 'pick' : ''}" data-i="${i}" ${sk ? `data-tip="skill:${id}"` : ''}><span class="key">${HB_KEYS[i]}</span>${sk ? sk.icon : ''}${sk ? `<span class="slv">${s.skills[id]}</span>` : ''}<div class="cd hidden"></div></div>`;
  }
  html += `<div class="slot sep" data-i="100" data-tip="pot:hp"><span class="key">Q</span>${bestPot('hp').icon}<span class="cnt">${potCount('hp')}</span><div class="cd hidden"></div></div>`;
  html += `<div class="slot" data-i="101" data-tip="pot:sp"><span class="key">E</span>${bestPot('sp').icon}<span class="cnt">${potCount('sp')}</span><div class="cd hidden"></div></div>`;
  html += `<div class="slot sep" data-i="102" title="구르기 (Shift / 마우스 오른쪽): 움직이는 방향으로 빠르게 굴러 잠깐 무적"><span class="key">⇧</span>💨<div class="cd hidden"></div></div>`;
  $('#hotbar').innerHTML = html;
  for (const el of document.querySelectorAll('#hotbar .slot')) {
    const i = Number(el.dataset.i);
    el.onclick = () => {
      if (app.pickSlot && i < HB) { cmd({ t: 'hotbar', slot: i, id: app.pickSlot }); app.pickSlot = null; return; }
      if (i < HB) useSlot(i); else if (i === 102) dodge(); else cmd({ t: 'potion', k: i === 100 ? 'hp' : 'sp' });
    };
    el.oncontextmenu = (e) => { e.preventDefault(); if (i < HB) cmd({ t: 'hotbar', slot: i, id: null }); };
    el.ondragover = (e) => e.preventDefault();
    el.ondrop = (e) => { e.preventDefault(); const id = e.dataTransfer.getData('text/skill'); if (id && i < HB) cmd({ t: 'hotbar', slot: i, id }); };
  }
}

function onSheet() {
  const s = app.sheet;
  // 교환: 시작되면 창을 열고(가방도 같이), 끝나면 닫음
  if (s && s.trade && !app.wins.trade) { openWin('trade'); if (!app.wins.inv) openWin('inv'); }
  if (s && !s.trade && app.wins.trade) { app.tradeClosing = true; closeWin('trade'); app.tradeClosing = false; }
  // 혼자 하는 미니게임: 서버가 판을 열어 주면 화면에 띄움
  if (s && s.mgRun && s.mgRun.id !== app.mgRunId) {
    app.mgRunId = s.mgRun.id; const g = s.mgRun.g;
    if (app.wins.play) closeWin('play');
    app.mgUI = openMinigame(g, (score) => cmd({ t: 'mgEnd', g, score }));
    const iv = setInterval(() => { if (!app.mgUI || !app.mgUI.isOpen()) { app.mgUI = null; clearInterval(iv); } }, 500);
  }
  renderHotbar();
  for (const k of Object.keys(app.wins)) renderWin(k);
  if (s && app.v) renderHud();
}

// ───────────── 미니맵 ─────────────
/** 지역 바탕 그림 (한 번만 그려 둠): Z 픽셀 = 1칸 */
function zoneBg(map) {
  if (app.miniBg && app.miniBg.zid === map.id) return app.miniBg;
  const Z = Math.min(4, 1400 / Math.max(map.w, map.h)), sc = Z, ox = 0, oy = 0;
  const c = document.createElement('canvas'); c.width = Math.ceil(map.w * Z); c.height = Math.ceil(map.h * Z);
  const b = c.getContext('2d');
    const th = app.cat.themes[map.theme];
    b.fillStyle = map.paved ? '#d6cab4' : th.ground; b.fillRect(ox, oy, map.w * sc, map.h * sc);
    if (map.paved) { b.fillStyle = th.ground; for (const gr of map.greens || []) { b.beginPath(); b.arc(ox + gr.x * sc, oy + gr.y * sc, gr.r * sc, 0, 7); b.fill(); } b.strokeStyle = '#b8a888'; b.lineWidth = 3.4 * sc; for (const q of map.side || []) { b.beginPath(); b.moveTo(ox + q[0] * sc, oy + q[1] * sc); b.lineTo(ox + q[2] * sc, oy + q[3] * sc); b.stroke(); } }
    if (map.water && map.water.k) { b.fillStyle = '#66c0e8'; for (const c of map.water.circles || []) { b.beginPath(); b.arc(ox + c.x * sc, oy + c.y * sc, c.r * sc, 0, 7); b.fill(); } if (map.water.seaX) b.fillRect(ox, oy + (map.water.sy || 0) * sc, map.water.seaX * sc, (map.h - (map.water.sy || 0)) * sc); if (map.water.river) { b.strokeStyle = '#66c0e8'; b.lineWidth = map.water.rw * 2 * sc; b.lineCap = 'round'; b.beginPath(); map.water.river.forEach(([x, y], i) => (i ? b.lineTo(ox + x * sc, oy + y * sc) : b.moveTo(ox + x * sc, oy + y * sc))); b.stroke(); b.strokeStyle = '#b07c48'; b.lineWidth = 2.4 * sc; for (const br of map.water.bridges || []) { const L = map.water.rw + 1.6, dx = -Math.sin(br.a) * L, dy = Math.cos(br.a) * L; b.beginPath(); b.moveTo(ox + (br.x - dx) * sc, oy + (br.y - dy) * sc); b.lineTo(ox + (br.x + dx) * sc, oy + (br.y + dy) * sc); b.stroke(); } } }
    b.strokeStyle = th.path; b.lineWidth = 3.2 * sc; b.lineCap = 'round'; b.lineJoin = 'round';
    for (const pth of [map.path, ...(map.routes || [])]) { b.beginPath(); pth.forEach(([x, y], i) => (i ? b.lineTo(ox + x * sc, oy + y * sc) : b.moveTo(ox + x * sc, oy + y * sc))); b.stroke(); }
    if (map.arena) { b.fillStyle = th.path; b.beginPath(); b.arc(ox + map.arena.x * sc, oy + map.arena.y * sc, map.arena.r * sc, 0, 7); b.fill(); }
    if (map.arena && map.arena.hz) for (const h of map.arena.hz) { b.fillStyle = ((app.cat.hazards || {})[h.k] || {}).c || '#f60'; b.globalAlpha = 0.7; b.beginPath(); b.arc(ox + h.x * sc, oy + h.y * sc, h.r * sc, 0, 7); b.fill(); b.globalAlpha = 1; }
    b.fillStyle = '#00000055';
    for (const p of map.props) if (p.r > 0.5) { b.beginPath(); b.arc(ox + p.x * sc, oy + p.y * sc, Math.max(1, p.r * sc), 0, 7); b.fill(); }
  c.zid = map.id; c.Z = Z;
  app.miniBg = c;
  return c;
}
/** 지역 지도 그리기: 캔버스 cv에 (cx, cy) 둘레 span칸을 (span 없으면 지역 전체) */
function drawZoneMap(cv, span) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height;
  const map = app.cat.maps[app.zone];
  if (!map || !app.v) return;
  const bgc = zoneBg(map), me = app.local || app.v.me || { x: map.w / 2, y: map.h / 2 };
  let sc, ox, oy;
  if (span && Math.max(map.w, map.h) > span * 1.15) { // 넓은 지역: 나를 따라 움직이는 확대 지도
    sc = Math.min(W, H) / span;
    const vx = Math.max(0, Math.min(map.w - W / sc, me.x - W / sc / 2)), vy = Math.max(0, Math.min(map.h - H / sc, me.y - H / sc / 2));
    ox = -vx * sc; oy = -vy * sc;
  } else { sc = Math.min(W / map.w, H / map.h); ox = (W - map.w * sc) / 2; oy = (H - map.h * sc) / 2; }
  g.fillStyle = '#0a0810'; g.fillRect(0, 0, W, H);
  g.drawImage(bgc, ox, oy, map.w * sc, map.h * sc);
  const big = W > 300;
  const P = (x, y) => [ox + x * sc, oy + y * sc];
  g.font = big ? '16px sans-serif' : '12px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const pt of map.portals) { const [x, y] = P(pt.x, pt.y); g.fillText('🌀', x, y); }
  if (map.warp) { const [x, y] = P(map.warp.x, map.warp.y); g.fillText('✨', x, y); }
  if (!map.town) {
    const ac = new Set(app.v.ac || []); g.font = big ? '14px sans-serif' : '10px sans-serif';
    for (const q of map.chests || []) if (!ac.has(q.id)) { const [x, y] = P(q.x, q.y); g.fillText('🎁', x, y); }
    if (map.dungeon && app.v.dg) for (const d of map.dungeon.doors) { const [x, y] = P(d.x, d.y); g.fillStyle = app.v.dg.o.includes(d.id) ? '#70ff90' : '#ff5060'; g.fillRect(x - 2, y - 6, 4, 12); }
    for (const q of map.shrines || []) { const [x, y] = P(q.x, q.y); g.globalAlpha = ac.has(q.id) ? 0.35 : 1; g.fillText(app.cat.shrines[q.k].icon, x, y); g.globalAlpha = 1; }
    const gc = new Set(app.v.gc || []);
    for (const q of map.gathers || []) if (!gc.has(q.id)) { const [x, y] = P(q.x, q.y); g.fillStyle = { herb: '#90e070', ore: '#ffb860', fish: '#70c8ff', wood: '#c89060' }[q.k]; g.beginPath(); g.arc(x, y, big ? 2.6 : 1.6, 0, 7); g.fill(); }
    for (const q of map.nodes || []) if (!ac.has(q.id)) { const [x, y] = P(q.x, q.y); g.fillStyle = '#80e8ff'; g.beginPath(); g.moveTo(x, y - 3); g.lineTo(x + 2.5, y); g.lineTo(x, y + 3); g.lineTo(x - 2.5, y); g.fill(); }
    g.font = '12px sans-serif';
  }
  if (map.town) for (const n of npcsHere()) { const [x, y] = P(n.x, n.y); g.fillText(({ shop: '💰', master: '🎓', warp: '✨', story: '💬', style: '👗', craft: '⚒', bank: '📦', quest: '📋', medal: '🎖', play: '🎲' }[n.role] || '•'), x, y); }
  if (app.v.tev) for (const [, k, tx, ty, c] of app.v.tev.pts) if (k === 'balloon') { const [x, y] = P(tx, ty); g.fillStyle = c; g.beginPath(); g.arc(x, y, 2.5, 0, 7); g.fill(); }
  if (map.plots) for (const pl of map.plots) { const [x0, y0] = P(pl.x0, pl.y0), [x1, y1] = P(pl.x1, pl.y1), own = houseOwned(pl.i); g.strokeStyle = own ? '#ffe070' : 'rgba(176,168,152,0.8)'; g.lineWidth = own ? 1.5 : 1; g.strokeRect(x0, y0, x1 - x0, y1 - y0); if (own) { g.font = '10px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#ffe070'; g.fillText('🏠', (x0 + x1) / 2, (y0 + y1) / 2 + 4); } }
  for (const d of app.v.dr) { const [x, y] = P(d[1], d[2]); g.fillStyle = d[3] >= 0 ? app.cat.rarity[d[3]].color : '#f88'; g.fillRect(x - 1.5, y - 1.5, 3, 3); }
  for (const m of app.v.ms) {
    const [x, y] = P(m[2], m[3]);
    const def = app.cat.mobs[m[1]];
    if ((def && def.boss) || m[13]) { g.font = '14px sans-serif'; g.fillText(m[13] ? '⭐' : '👑', x, y); continue; }
    g.fillStyle = m[10] ? '#80c8ff' : '#ff5050'; g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill();
  }
  for (const p of app.v.ps) {
    const me = p.id === app.you;
    const [x, y] = me && app.local ? P(app.local.x, app.local.y) : P(p.x, p.y);
    g.fillStyle = me ? '#ffe060' : '#60e0ff'; g.strokeStyle = '#000'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(x, y, me ? 4 : 3.5, 0, 7); g.fill(); g.stroke();
  }
  if (big) { // 큰 지도: 이름표
    g.font = 'bold 13px sans-serif'; g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 3;
    for (const pt of map.portals) { if (/^leave/.test(pt.id)) continue; const [x, y] = P(pt.x, pt.y); g.strokeText(pt.label, x, y + 15); g.fillText(pt.label, x, y + 15); }
  }
}
function drawMinimap() {
  drawZoneMap($('#minimap'), 110);
  const zc = app.wins.map && app.wins.map.querySelector('#zonemap');
  if (zc && !(app.zmAt > performance.now() - 250)) { app.zmAt = performance.now(); drawZoneMap(zc); }
  if (app.wins.house) { const h = atHomeNow() + '|' + (plotHere(4)?.i ?? -1); if (h !== app.wasHome) { app.wasHome = h; renderWin('house'); } }
}

// ───────────── 창 ─────────────
const WIN_TITLES = { house: '🏠 내 집', emote: '😊 감정 표현', char: '👤 캐릭터', inv: '🎒 가방', skill: '📘 스킬', quest: '📜 퀘스트', map: '🗺 세계 지도', menu: '⚙ 메뉴', shop: '💰 잡화상 마르타', master: '🎓 교관 이든', warp: '✨ 별의 석상', story: '💬 장로 한나', style: '👗 옷장 · 의상실', trade: '🤝 교환', craft: '⚒ 채집 · 제작', bank: '📦 창고', task: '📋 의뢰', medal: '🎖 훈장 상점 · 탈것', play: '🎲 마을 놀이터 · 별 토큰 상점' };
const WIN_POS = { house: [400, 90], emote: [420, 380], char: [20, 120], inv: [-1, 120], skill: [420, 90], quest: [420, 120], map: [420, 100], menu: [420, 140], shop: [20, 120], master: [380, 90], warp: [420, 120], story: [420, 150], style: [380, 80], trade: [380, 120], craft: [400, 70], bank: [20, 120], task: [420, 130], medal: [380, 80], play: [380, 80] };
document.querySelectorAll('.mini-btns button').forEach((b) => { b.onclick = () => toggleWin(b.dataset.w); });
document.getElementById('recall-btn').onclick = (e) => { e.currentTarget.blur(); cmd({ t: 'recall' }); };
function toggleWin(k) { if (app.wins[k]) closeWin(k); else { if (k === 'style') app.style = null; openWin(k); } Sound.play('click'); }
function closeWin(k) { if (k === 'trade' && !app.tradeClosing && app.sheet?.trade) cmd({ t: 'trade', act: 'cancel' }); const w = app.wins[k]; if (w) { w.remove(); delete app.wins[k]; } hideTip(); }
function closeAllWins() { for (const k of Object.keys(app.wins)) closeWin(k); }
function openWin(k) {
  if (!app.sheet) return;
  if (app.wins[k]) { renderWin(k); return; }
  if (k === 'shop' && !app.wins.inv) openWin('inv');
  const w = document.createElement('div');
  w.className = 'win panel' + (['skill', 'master', 'map', 'style', 'craft', 'medal', 'play', 'trade'].includes(k) ? ' wide' : '');
  w.innerHTML = `<div class="wh">${WIN_TITLES[k]}<button class="x small">✕</button></div><div class="wb"></div>`;
  const [x, y] = WIN_POS[k];
  w.style.left = (x < 0 ? window.innerWidth - 420 : Math.min(x, window.innerWidth - 400)) + 'px';
  w.style.top = y + 'px';
  w.querySelector('.x').onclick = () => closeWin(k);
  // 끌어서 옮기기
  const head = w.querySelector('.wh');
  head.onmousedown = (e) => {
    if (e.target.closest('button')) return;
    const sx = e.clientX - w.offsetLeft, sy = e.clientY - w.offsetTop;
    const mv = (ev) => { w.style.left = ev.clientX - sx + 'px'; w.style.top = Math.max(0, ev.clientY - sy) + 'px'; };
    const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); };
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up);
  };
  $('#windows').appendChild(w);
  app.wins[k] = w;
  renderWin(k);
}
function renderWin(k) {
  const w = app.wins[k];
  if (!w) return;
  const body = w.querySelector('.wb');
  if (k === 'house' && document.activeElement && document.activeElement.id === 'hnick') return; // 집 이름 쓰는 중에는 그대로
  const fn = { char: winChar, inv: winInv, skill: winSkill, quest: winQuest, map: winMap, menu: winMenu, shop: winShop, master: winMaster, warp: winWarp, story: winStory, style: winStyle, trade: winTrade, emote: winEmote, craft: winCraft, house: winHouse, bank: winBank, task: winTask, medal: winMedal, play: winPlay }[k];
  const sc = body.scrollTop;
  // 안쪽 목록(옷장 카드 목록 등)도 스크롤 위치를 기억했다가 되돌림
  const inner = [...body.querySelectorAll('*')].filter((e) => e.scrollTop > 0).map((e) => [e.id ? '#' + e.id : e.className ? '.' + String(e.className).trim().split(/\s+/).join('.') : '', e.scrollTop]).filter(([q]) => q);
  body.innerHTML = fn();
  body.scrollTop = sc;
  const tabSig = [app.styleTab, app.craftTab, app.skillTab, app.tokTab].join('|'), sameTab = w.dataset.tabSig === tabSig; w.dataset.tabSig = tabSig;
  if (sameTab) for (const [q, t] of inner) { try { const e = body.querySelector(q); if (e) e.scrollTop = t; } catch { /* 무시 */ } }
  bindWin(k, body);
}

const statLabel = (k) => app.cat.bonusNames[k] || k;
function itemTip(it, compare = true) {
  const R = app.cat.rarity[it.rarity];
  const cur = compare && app.sheet.equip[it.slot];
  let lines = Object.entries(it.s).map(([k, v]) => {
    let diff = '';
    if (cur && cur.uid !== it.uid) { const d = v - (cur.s[k] || 0); if (d) diff = ` <span class="${d > 0 ? 'better' : 'worse'}">(${d > 0 ? '+' : ''}${d})</span>`; }
    return `<div>${statLabel(k)} +${v}${diff}</div>`;
  }).join('');
  if (cur && cur.uid !== it.uid) for (const [k, v] of Object.entries(cur.s)) if (!(k in it.s)) lines += `<div class="worse">${statLabel(k)} -${v}</div>`;
  const slot = app.cat.slots[it.slot] || '장신구';
  let set = '';
  if (it.set) {
    const S = app.cat.sets[it.set], have = app.sheet.S.sets?.[it.set] || 0;
    const where = Object.entries(S.bosses).map(([zid, sl]) => `${app.cat.slots[sl]}: ${app.cat.mobs[app.cat.zones[zid]?.boss]?.name || zid}`).join(' · ');
    set = `<div class="setbox"><b style="color:${S.color}">🌟 ${esc(S.name)} 세트 (${have}/5)</b>${Object.entries(S.desc).map(([n, d]) => `<div class="${have >= +n ? 'on' : 'off'}">${n}세트: ${esc(d)}</div>`).join('')}<div class="hint">${esc(where)}</div></div>`;
  }
  return `<div class="tn" style="color:${R.color}">${it.icon} ${esc(it.name)}</div><div class="ts">${R.name} ${slot} · 착용 레벨 ${it.lv}</div>${lines}${set}<div class="ts">판매 가격 🪙${it.price}</div>`;
}
function skillTip(id) {
  const sk = app.cat.skills[id];
  const lv = app.sheet.skills[id] || 0;
  const mult = sk.mult ? `<div>위력 ${Math.round(sk.mult * (1 + 0.25 * (Math.max(1, lv) - 1)) * 100)}% ${sk.dmg === 'm' ? '(마법)' : '(물리)'}${lv < app.cat.consts.skillMax ? ` → 다음 ${Math.round(sk.mult * (1 + 0.25 * lv) * 100)}%` : ''}</div>` : '';
  return `<div class="tn">${sk.icon} ${esc(sk.name)} <span class="hint">Lv.${lv}/${app.cat.consts.skillMax}</span></div><div class="ts">${esc(clsOf(sk.cls).name)} · SP ${Math.round(sk.sp * (1 + 0.12 * (Math.max(1, lv) - 1)))} · 재사용 ${sk.cd}초</div><div>${esc(sk.desc)}</div>${mult}`;
}
function bindTips(root) {
  for (const el of root.querySelectorAll('[data-tip]')) {
    el.onmouseenter = (e) => {
      const [kind, id] = el.dataset.tip.split(':');
      let html = '';
      if (kind === 'skill') html = skillTip(id);
      else if (kind === 'item') { const tr = app.sheet.trade; const it = app.sheet.inv.find((x) => x.uid === id) || Object.values(app.sheet.equip).find((x) => x && x.uid === id) || tr?.theirs.find((x) => x.uid === id) || (app.sheet.shop || []).find((x) => x.uid === id) || (app.sheet.bank || []).find((x) => x && x.uid === id) || (app.sheet.hcur?.bank || []).find((x) => x && x.uid === id); const inBank = 'bank' in el.dataset || 'hbank' in el.dataset, inShop = (app.sheet.shop || []).includes(it);
        if (it) html = itemTip(it, !Object.values(app.sheet.equip).includes(it)) + (inBank ? '<div class="hint">클릭: 가방으로 꺼내기</div>' : inShop ? '' : (app.wins.bank || (app.wins.house && app.sheet.hcur)) && app.sheet.inv.includes(it) ? `<div class="hint">클릭: ${app.wins.bank ? '' : '집 '}창고에 넣기</div>` : tr ? '<div class="hint">클릭: 교환에 올리기 / 내리기</div>' : app.wins.shop ? '<div class="hint">클릭: 착용 · 우클릭: 팔기</div>' : '<div class="hint">클릭: 착용 / 벗기 · 우클릭: 버리기</div>'); }
      else if (kind === 'pot') { const list = Object.values(app.cat.potions).filter((p) => p.kind === id && app.sheet.pots[p.id] > 0).sort((a, b) => b.rk - a.rk); html = list.length ? list.map((p) => `<div class="tn">${p.icon} ${p.name} × ${app.sheet.pots[p.id]}</div><div class="hint">${p.desc}</div>`).join('') + '<div class="hint">좋은 물약부터 먼저 써요</div>' : '<div>물약이 없어요. 마을 상인에게서 사세요.</div>'; }
      else if (kind === 'stat') html = `<div class="tn">${app.cat.statNames[id]}</div><div>${app.cat.statDesc[id]}</div>`;
      showTip(html, e);
    };
    el.onmousemove = (e) => moveTip(e);
    el.onmouseleave = hideTip;
  }
}
function showTip(html, e) { const t = $('#tip'); t.innerHTML = html; t.classList.remove('hidden'); moveTip(e); }
function moveTip(e) { const t = $('#tip'); t.style.left = Math.min(window.innerWidth - t.offsetWidth - 8, e.clientX + 16) + 'px'; t.style.top = Math.min(window.innerHeight - t.offsetHeight - 8, e.clientY + 12) + 'px'; }
function hideTip() { $('#tip').classList.add('hidden'); }
bindTips(document.querySelector('#hotbar'));
new MutationObserver(() => bindTips($('#hotbar'))).observe($('#hotbar'), { childList: true });

function winChar() {
  const s = app.sheet, S = s.S;
  const stats = ['str', 'con', 'int', 'spr', 'dex'].map((k) => `<div class="sn" data-tip="stat:${k}">${app.cat.statNames[k]}</div><div class="hint">${s.alloc[k] ? `(+${s.alloc[k]})` : ''}</div><div class="sv">${S[k]}</div><div>${s.statPts > 0 ? `<button class="small" data-st="${k}">＋</button>` : ''}</div>`).join('');
  const eq = Object.keys(app.cat.slots).map((sl) => { const it = s.equip[sl]; return `<div class="eqs ${it ? 'r' + it.rarity : ''}" data-uneq="${sl}" ${it ? `data-tip="item:${it.uid}"` : ''}><div class="ic">${it ? it.icon : '　'}</div>${it ? `<span class="tc${it.rarity}">${esc(it.name)}</span>` : `<span class="hint">${app.cat.slots[sl]} 없음</span>`}</div>`; }).join('');
  const setLine = Object.entries(S.sets || {}).map(([id, n]) => { const St = app.cat.sets[id]; return `<div class="setbox"><b style="color:${St.color}">🌟 ${esc(St.name)} ${n}/5</b> ${Object.entries(St.desc).map(([k, d]) => `<span class="${n >= +k ? 'on' : 'off'}">· ${k}세트: ${esc(d)}</span>`).join(' ')}</div>`; }).join('');
  return `<div class="classrow">${s.classes.map((c, i) => `<span class="clsbadge" style="border-color:${clsOf(c.id).color};color:${clsOf(c.id).color}">${i + 1}랭크 ${clsOf(c.id).icon} ${clsOf(c.id).name} Lv.${c.lv}</span>`).join('')}</div>
    <div class="equip">${eq}</div>${setLine}
    <h3>능력치 ${s.statPts > 0 ? `<span style="color:#ffe080;font-size:.8em">— 남은 포인트 ${s.statPts}</span>` : ''}</h3>
    <div class="stats">${stats}</div>
    <div class="derived">
      <div><span>최대 HP</span><b>${S.mhp}</b></div><div><span>최대 SP</span><b>${S.msp}</b></div>
      <div><span>물리 공격</span><b>${S.patk}</b></div><div><span>마법 공격</span><b>${S.matk}</b></div>
      <div><span>방어</span><b>${S.def}</b></div><div><span>마법 방어</span><b>${S.mdef}</b></div>
      <div><span>치명타</span><b>${S.crit}%</b></div><div><span>공격 속도</span><b>${Math.round(S.aspd * 100)}%</b></div>
      <div><span>SP 회복</span><b>${S.spRegen.toFixed(1)}/초</b></div><div><span>회복력</span><b>${S.heal}</b></div>
    </div>
    <div class="money"><span>🪙 ${s.silver.toLocaleString()} 실버</span><span class="hint">처치 ${s.kills} · 플레이 ${Math.floor(s.playTime / 60)}분</span></div>`;
}
function winInv() {
  const s = app.sheet;
  const cells = [];
  const sorted = s.inv.slice();
  for (let i = 0; i < (s.bag || app.cat.consts.invMax); i++) {
    const it = sorted[i];
    cells.push(it ? `<div class="cell r${it.rarity}" data-item="${it.uid}" data-tip="item:${it.uid}">${it.icon}${it.lv > s.lv ? `<span class="lvreq">${it.lv}</span>` : ''}</div>` : '<div class="cell"></div>');
  }
  return `<div class="money"><span>🪙 ${s.silver.toLocaleString()} 실버</span><span data-tip="pot:hp">${bestPot('hp').icon} ${potCount('hp')}</span><span data-tip="pot:sp">${bestPot('sp').icon} ${potCount('sp')}</span><span title="별조각: 장비 강화 재료">💠 ${s.shards}</span><span title="이벤트 코인">🎟 ${s.evc}</span><span title="훈장: 의뢰 · 이벤트 보스 보상, 훈장 상인에게서 써요">🎖 ${s.medals || 0}</span><span class="hint">${s.inv.length}/${s.bag || app.cat.consts.invMax}</span></div><div class="potrow">${Object.values(app.cat.potions).filter((p) => s.pots[p.id] > 0).sort((a, b) => a.kind.localeCompare(b.kind) || a.rk - b.rk).map((p) => `<button class="potb" data-usepot="${p.id}" title="${esc(p.name)} — ${esc(p.desc)} (눌러서 마시기)">${p.icon}<i>${p.size === 'l' ? '大' : p.size === 'm' ? '中' : p.size === 'x' ? '✦' : '小'}</i><b>${s.pots[p.id]}</b></button>`).join('') || '<span class="hint">물약이 없어요</span>'}</div>
    <div class="inv" style="margin-top:8px">${cells.join('')}</div>
    <p class="hint">${app.wins.house && app.sheet.hcur ? '집 창고가 열려 있어요: 아이템을 누르면 집 창고에 넣어요.' : app.wins.bank ? '창고가 열려 있어요: 아이템을 누르면 창고에 맡겨요.' : `아이템을 누르면 착용해요. ${app.wins.shop ? '상점이 열려 있으면 우클릭으로 팔 수 있어요.' : '우클릭하면 버려요.'}`}</p>`;
}
function winSkill() {
  const s = app.sheet;
  app.skillTab = app.skillTab === 'mastery' || (app.skillTab && s.classes.some((c) => c.id === app.skillTab)) ? app.skillTab : s.classes[s.classes.length - 1].id;
  // 배울 수 있는 스킬이 모두 최고인데 포인트가 남으면 숙련 탭을 알려 줌
  const allMax = s.classes.every((c) => clsOf(c.id).skills.every((sk) => (s.skills[sk.id] || 0) >= app.cat.consts.skillMax));
  const tabs = s.classes.map((c) => `<button class="${c.id === app.skillTab ? 'on' : ''}" data-tab="${c.id}">${clsOf(c.id).icon} ${clsOf(c.id).name}</button>`).join('')
    + `<button class="${app.skillTab === 'mastery' ? 'on' : ''} ${allMax && s.skillPts.all > 0 ? 'glow' : ''}" data-tab="mastery">📗 숙련</button>`;
  if (app.skillTab === 'mastery') return `<div class="ctabs">${tabs}</div>${masteryHtml(s)}`;
  const C2 = clsOf(app.skillTab);
  const cl = s.classes.find((c) => c.id === app.skillTab);
  const myRank = s.classes.length, tabRank = s.classes.findIndex((c) => c.id === app.skillTab) + 1, awk = Math.min(2, myRank - tabRank);
  const list = C2.skills.map((sk) => {
    const lv = s.skills[sk.id] || 0;
    return `<div class="sk"><div class="ic ${lv ? '' : 'locked'}" draggable="${lv ? 'true' : 'false'}" data-drag="${sk.id}" data-tip="skill:${sk.id}">${sk.icon}</div>
      <div class="info"><b>${esc(sk.name)}</b> <span class="lv">Lv.${lv}/${app.cat.consts.skillMax}</span>${awk > 0 && sk.mult ? ` <span class="awk">✨각성 연속기 +${awk}</span>` : ''}<div class="hint">${esc(sk.desc)}</div><div class="hint">SP ${sk.sp} · 재사용 ${sk.cd}초</div></div>
      <div style="display:flex;flex-direction:column;gap:4px">${s.skillPts.all > 0 && lv < app.cat.consts.skillMax ? `<button class="small primary" data-up="${sk.id}">＋ 배우기</button>` : ''}${lv ? `<button class="small" data-pick="${sk.id}">단축키에</button>` : ''}</div></div>`;
  }).join('');
  return `<div class="ctabs">${tabs}</div>
    <div class="sp-pool">📘 스킬 포인트 <b>${s.skillPts.all || 0}</b> <span class="hint">— 어느 클래스 스킬에나 쓸 수 있어요. 레벨 3마다 · 클래스 레벨마다 · 전직할 때(+2) 받아요. 전직을 미뤄도 클래스 경험치는 모아 뒀다가 넘겨 줘요${s.carry ? ` (모아 둔 경험치 ${s.carry.toLocaleString()})` : ''}.</span>${s.reset && s.reset.pts ? ` <button class="small" data-sreset="1" title="배운 스킬을 모두 1레벨로 되돌리고 포인트를 돌려받아요">↺ 스킬 초기화 (${s.reset.cost ? `🪙${s.reset.cost.toLocaleString()}` : '처음 한 번 무료'})</button>` : ''}</div>
    ${allMax && s.skillPts.all > 0 ? '<div class="hint" style="color:#a0ffb0">📗 배울 수 있는 스킬을 모두 최고로 올렸어요! 남은 포인트는 <b>📗 숙련</b> 탭에서 능력치로 바꿔요.</div>' : ''}
    ${tabRank === myRank ? '<div class="hint" style="color:#ffe080">⭐ 지금 랭크 스킬이 가장 강해요. 이 6개로 단축키를 채우면 제일 효율이 좋아요.</div>' : `<div class="hint">이전 랭크 스킬이에요. 위력은 지금 랭크보다 약하지만, 다시 누르면 각성 연속기가 이어져요.</div>`}
    <div class="hint" style="margin-bottom:6px">${esc(C2.desc)} · 클래스 레벨 ${cl.lv}/${app.cat.consts.classMax}${cl.need ? ` (경험치 ${cl.exp}/${cl.need})` : ''}</div>
    ${list}
    <p class="hint">스킬 아이콘을 아래 단축키 칸으로 끌어다 놓거나 「단축키에」를 누른 뒤 칸을 누르세요. 칸을 우클릭하면 비워요.</p>`;
}
/** 📗 숙련: 스킬을 다 올리고 남은 포인트로 올리는 능력치 */
function masteryHtml(s) {
  const C = app.cat, MX = C.masteryMax, my = s.mastery || {}, pts = s.skillPts.all || 0;
  const used = Object.values(my).reduce((a, v) => a + v, 0), all = Object.keys(C.mastery).length * MX;
  const rows = Object.entries(C.mastery).map(([id, m]) => {
    const lv = my[id] || 0, full = lv >= MX;
    return `<div class="sk mast"><div class="ic">${m.icon}</div><div class="info"><b>${esc(m.n)}</b> <span class="lv">${lv}/${MX}</span><div class="hint">${esc(m.st)} ${m.fmt[lv]}${full ? ' (최고)' : ` → 다음 ${m.fmt[lv + 1]}`} · 1칸에 ${m.one}</div><div class="mbar"><i style="width:${(lv / MX) * 100}%"></i></div></div>
      <div style="display:flex;flex-direction:column;gap:4px">${!full && pts > 0 ? `<button class="small primary" data-mast="${id}">＋1</button>${pts >= 5 && MX - lv >= 5 ? `<button class="small" data-mast="${id}" data-n="5">＋5</button>` : ''}` : ''}</div></div>`;
  }).join('');
  return `<div class="sp-pool">📘 남은 스킬 포인트 <b>${pts}</b> <span class="hint">— 스킬을 모두 올리고 남은 포인트를 여기 쓰면 능력치가 영원히 조금씩 올라요. 칸마다 ${MX}번까지 (모두 ${used}/${all}). 스킬 초기화하면 숙련 포인트도 돌려받아요.</span></div>${rows}`;
}
function missionHtml(s, compact) {
  const M = s.missions; if (!M) return '';
  const MS = app.cat.missions, done = M.list.filter((m) => m.done).length;
  if (compact) return `<div class="mis-box"><b>🎯 오늘의 임무</b> <span class="prog">${done}/${M.list.length}</span>${M.list.filter((m) => !m.done).map((m) => `<div class="hint">${MS[m.k].icon} ${esc(MS[m.k].name)} <span class="prog">${m.have}/${m.n}</span></div>`).join('')}</div>`;
  return `<div class="mis-win"><h4>🎯 오늘의 임무 <span class="hint">(매일 새로 · 하나 끝낼 때마다 경험치 ${Math.round(app.cat.mission.exp * 100)}% · ⭐ 별 토큰 ${app.cat.mission.tokens}개, 모두 끝내면 경험치 ${Math.round(app.cat.mission.allExp * 100)}% 더)</span></h4>
    ${M.list.map((m) => `<div class="qitem ${m.done ? 'done' : ''}"><b>${m.done ? '✅' : MS[m.k].icon} ${esc(MS[m.k].name)}</b> <span class="hint">— ${esc(MS[m.k].desc)}</span>${gbar('', m.have, m.n, false)}<span class="prog">${m.have} / ${m.n}</span></div>`).join('')}
    <div class="hint">⭐ 별 토큰 ${s.tokens || 0}개 · 놀이터 상점에서 무기 외형 등과 바꿀 수 있어요</div></div><h4>📜 이야기 퀘스트</h4>`;
}
function winQuest() {
  const s = app.sheet;
  return missionHtml(s) + app.cat.quests.map((q, i) => {
    if (i > s.quest + 1) return '';
    const done = i < s.quest, cur = i === s.quest;
    return `<div class="qitem ${done ? 'done' : ''}"><b>${done ? '✅' : cur ? '▶' : '🔒'} ${esc(q.title)}</b> <span class="hint">— ${esc(app.cat.zones[q.zone].name)}</span>
      ${cur || done ? `<div class="hint">${esc(q.text)}</div>` : ''}${cur ? `<div>${q.type === 'kill' ? '몬스터' : '보스'} 처치 <b>${s.qprog} / ${q.n}</b> · 보상: 경험치 ${q.exp}, 🪙${q.silver}${q.item ? ', 장비' : ''}${q.unlock && q.unlock < app.cat.zones.length ? `, 「${esc(app.cat.zones[q.unlock].name)}」 열림` : ''}</div>` : ''}</div>`;
  }).join('') + [1, 2, 3].filter((n) => s.chapters >= n).map((n) => `<div class="qitem"><b>🌟 ${esc(app.cat.chapters[n])} 끝!</b></div>`).join('') + (s.cleared2 ? '<div class="qitem"><b>👑 최종 엔딩을 보았어요!</b> 세상이 지켜졌어요.</div>' : '');
}
function winMap(warp = false) {
  const s = app.sheet, zm = app.cat.maps[app.zone];
  const zH = zm ? Math.round(Math.min(360, 520 * zm.h / zm.w)) : 0;
  const here = warp || !zm ? '' : `<h3>📍 ${esc(zm.name)} <span class="hint">🎁 상자 · 🌀 문 · 점: 채집(초록 약초 · 주황 광석 · 파랑 낚시 · 갈색 나무) · 💠 별조각</span></h3><canvas id="zonemap" class="zonemap" width="520" height="${zH}"></canvas><h3>🌍 세계</h3>`;
  return here + `<div class="worldmap">${app.cat.zones.map((z) => {
    const head = z.id === 0 || z.town ? `<div class="wm-ch">${esc(app.cat.chapters[z.chapter])} <span class="hint">(Lv.${z.id ? z.lv[0] : 1}~)</span></div>` : '';
    const open = z.id === 0 || z.id <= s.maxZone || unlocked(z.id);
    return `${head}<div class="wz ${z.id === app.zone ? 'here' : ''} ${open ? '' : 'locked'}"><span style="font-size:22px">${z.town ? '🏘' : open ? '🌲' : '🔒'}</span><div><b>${esc(z.name)}</b>${z.id === app.zone ? ' <span class="hint">(지금 여기)</span>' : ''}<div class="hint">${z.town ? esc(z.desc) : `${app.cat.mobs[z.boss].name}`}</div></div><span class="lv">${z.town ? '' : `Lv.${z.lv[0]}~${z.lv[1]}`}</span>${warp && open && z.id !== app.zone ? `<button class="small primary" data-warp="${z.id}">이동</button>` : ''}</div>`;
  }).join('')}</div>${warp ? '' : '<p class="hint">별의 석상에서 가 본 곳으로 순간이동할 수 있어요.</p>'}`;
}
function winWarp() { return '<p class="hint">별의 석상이 은은하게 빛납니다. 어디로 갈까요?</p>' + winMap(true); }
function winMenu() {
  return `<div style="display:flex;flex-direction:column;gap:8px">
    <button data-menu="save">💾 지금 저장하기 <span class="hint">(30초마다 자동 저장)</span></button>
    <button data-menu="guide">📖 게임 방법</button>
    <div class="gfx-row">🎵 배경음악 <button class="small ${Sound.musicOn ? 'primary' : ''}" data-menu="music">${Sound.musicOn ? '켜짐' : '꺼짐'}</button> <input type="range" min="0" max="100" value="${Math.round(Sound.musVol * 100)}" data-vol="music" class="vol"></div>
    <div class="gfx-row">🔊 효과음 <button class="small ${Sound.on ? 'primary' : ''}" data-menu="sound">${Sound.on ? '켜짐' : '꺼짐'}</button> <input type="range" min="0" max="100" value="${Math.round(Sound.sfxVol * 100)}" data-vol="sfx" class="vol"></div>
    ${['hp', 'sp'].map((k) => `<div class="gfx-row">${k === 'hp' ? '❤️ 자동 HP 물약 (이하)' : '💙 자동 SP 물약 (이하)'} ${[0, 25, 40, 60].map((n) => `<button class="small ${app.autoPot[k] === n ? 'primary' : ''}" data-autopot="${k}" data-n="${n}">${n ? n + '%' : '끔'}</button>`).join('')}</div>`).join('')}
    <div class="gfx-row">🎨 그래픽 ${Object.entries(W3.GFX_MODES).map(([k, n]) => `<button class="small ${W3.gfx === k ? 'primary' : ''}" data-gfx="${k}">${n}</button>`).join('')}</div>
    <button data-menu="invite">👥 방 코드 보기 (${esc(app.room?.code || '')})</button>
    <button data-menu="leave" class="danger">🚪 저장하고 나가기</button></div>`;
}
/** 교환 창: 왼쪽은 내가 올린 것, 오른쪽은 친구가 올린 것 */
function winTrade() {
  const tr = app.sheet.trade;
  if (!tr) return '<p class="hint">교환이 끝났어요.</p>';
  const cells = (list, mine) => (list.length ? list.map((it) => `<div class="cell r${it.rarity}" ${mine ? `data-tr-rm="${it.uid}"` : ''} data-tip="item:${it.uid}">${it.icon}</div>`).join('') : '<span class="hint">비어 있어요</span>');
  const C = app.cat.cons, have = app.sheet.cons || {};
  const MT = app.cat.mats || {}, info = (id) => (id.startsWith('m:') ? MT[id.slice(2)] : C[id]) || {};
  const consList = (o) => Object.entries(o || {}).map(([id, n]) => { const I = info(id); return `<span class="tr-cons" title="${esc(I.desc || '')}">${I.icon || '📦'} ${esc(I.name || id)} ×${n}</span>`; }).join('');
  const myMats = Object.entries(app.sheet.mats || {}).filter(([id, n]) => n > 0 && MT[id]).map(([id, n]) => { const key = 'm:' + id, up = (tr.mc || {})[key] || 0, b = (v, t, on) => `<button class="small" data-trc="${key}" data-n="${v}" ${on ? '' : 'disabled'}>${t}</button>`;
    return `<div class="tr-crow"><span>${MT[id].icon} ${esc(MT[id].name)} <span class="hint">(${n})</span></span>${b(Math.max(0, up - 10), '－10', up)}${b(up - 1, '－', up)}<b>${up}</b>${b(up + 1, '＋', up < n)}${b(Math.min(n, up + 10), '＋10', up < n)}${b(n, '전부', up < n)}</div>`; }).join('');
  const myCons = Object.entries(have).filter(([id, n]) => n > 0 && C[id]).map(([id, n]) => { const up = (tr.mc || {})[id] || 0; return `<div class="tr-crow"><span title="${esc(C[id].desc)}">${C[id].icon} ${esc(C[id].name)} <span class="hint">(${n})</span></span><button class="small" data-trc="${id}" data-n="${up - 1}" ${up ? '' : 'disabled'}>－</button><b>${up}</b><button class="small" data-trc="${id}" data-n="${up + 1}" ${up < n ? '' : 'disabled'}>＋</button></div>`; }).join('');
  return `<p class="hint">가방(I)에서 아이템을 누르면 교환에 올라가요. 만든 요리 · 주문서 · 영약과 광석 · 물고기 같은 재료는 아래 「올리기」에서 개수를 정해요. 둘 다 <b>확인</b>을 누르면 맞바꿔요. 무엇이든 바뀌면 확인이 풀려요.</p>
    <div class="tr-cols">
      <div class="tr-col ${tr.myOk ? 'ok' : ''}"><b>나 ${tr.myOk ? '✅' : ''}</b><div class="grid tr-grid">${cells(tr.mine, true)}</div>
        <div class="tr-cl">${consList(tr.mc)}</div>
        <div class="tr-silver">🪙 <input type="number" min="0" max="${app.sheet.silver}" value="${tr.ms}" id="tr-silver"> <button class="small" data-tr-silver>올리기</button></div>
        ${myCons ? `<details class="tr-cbox" ${app.trConsOpen ? 'open' : ''}><summary>🍱 요리 · 📃 주문서 · 🧪 영약 올리기</summary>${myCons}</details>` : ''}
        ${myMats ? `<details class="tr-cbox tr-mbox" ${app.trMatsOpen ? 'open' : ''}><summary>⛏ 재료 올리기 (광석 · 물고기 · 약초 · 나무…)</summary>${myMats}</details>` : ''}</div>
      <div class="tr-col ${tr.theirOk ? 'ok' : ''}"><b>${esc(tr.with)} ${tr.theirOk ? '✅' : ''}</b><div class="grid tr-grid">${cells(tr.theirs, false)}</div>
        <div class="tr-cl">${consList(tr.tc)}</div>
        <div class="tr-silver">🪙 ${tr.ts.toLocaleString()} 실버</div></div>
    </div>
    <div class="st-foot"><span></span><button class="small" data-tr-cancel>취소</button><button class="primary" data-tr-ok ${tr.myOk ? 'disabled' : ''}>${tr.myOk ? '상대를 기다리는 중…' : '확인'}</button></div>`;
}
/** 의상실: 고른 모습을 미리 보고, 바뀐 것만 값을 냄 */
function styleCur() {
  const L = app.sheet.look, ST = app.cat.style, o = { face: L.face | 0, cloth: L.cloth, acc: L.acc || '', hc: L.hc || '', ec: L.ec || '' };
  for (const k of ST.slots) o[k] = L[k] || (['hat', 'cape', 'top', 'bottom'].includes(k) ? 'auto' : 'none');
  return o;
}
/** 지금 있는 마을의 NPC들 (마을마다 다른 사람들) */
function npcsHere() { const z = app.v ? app.v.z : app.zone; return app.cat.npcs.filter((n) => (n.z || 0) === z); }
function npcLine(role) { const n = npcsHere().find((x) => x.role === role) || app.cat.npcs.find((x) => x.role === role); return n ? n.line : ''; }
function nearStyleNpc() {
  const n = npcsHere().find((x) => x.role === 'style'), me = app.local || app.v?.me;
  return !!(n && me && app.v && Math.hypot(n.x - me.x, n.y - me.y) < 4);
}
function styleCost(sel, cur, own) {
  const ST = app.cat.style, P = ST.price;
  let cost = (sel.face !== cur.face ? P.face : 0) + (sel.cloth !== cur.cloth ? P.cloth : 0) + (sel.acc !== cur.acc ? P.acc : 0) + (sel.hc !== cur.hc && sel.hc ? P.hc : 0) + (sel.ec !== cur.ec && sel.ec ? P.ec : 0);
  for (const k of ST.slots) if (sel[k] !== cur[k]) { const it = ST.items[k][sel[k]]; if (it && it.p > 0 && !own.has(`${k}:${sel[k]}`)) cost += it.p; }
  return cost;
}
function styleEv(sel, cur, own) {
  const ST = app.cat.style; let ev = 0;
  for (const k of ST.slots) if (sel[k] !== cur[k]) { const it = ST.items[k][sel[k]]; if (it && it.ev && !own.has(`${k}:${sel[k]}`)) ev += it.ev; }
  return ev;
}
function styleTok(sel, cur, own) {
  const ST = app.cat.style; let t = 0;
  for (const k of ST.slots) if (sel[k] !== cur[k]) { const it = ST.items[k][sel[k]]; if (it && it.tok && !own.has(`${k}:${sel[k]}`)) t += it.tok; }
  return t;
}
/** 펫이 올려 주는 능력치 한 줄 (사기 전에도 보이게) */
function petStatHtml(k, big = false) {
  const C = app.cat, P = C.petInfo && C.petInfo[k];
  if (!P) return '';
  return big ? `<div class="pet-eff">🐾 <b>${esc(C.style.items.pet[k]?.n || k)}</b>: <b>${esc(P[0])}</b> 올려 줘요<br>처음 ${P[1]} → 친밀도 최고 ${P[2]} · 배부를 때 최고 ${P[3]}</div>`
    : `<small class="pst">🐾 <b>${esc(P[0])}</b><br>${P[1]} → 최고 ${P[2]}</small>`;
}
function winStyle() {
  const s = app.sheet, C = app.cat, ST = app.cat.style, cur = styleCur();
  const sel = (app.style = app.style || { ...cur });
  const own = new Set(s.owned || []);
  const cost = styleCost(sel, cur, own), evc = styleEv(sel, cur, own), tokc = styleTok(sel, cur, own), near = nearStyleNpc();
  const tab = (app.styleTab = app.styleTab || 'look');
  const tabs = [['look', '🙂 겉모습'], ...ST.slots.map((k) => [k, `${ST.icons[k]} ${ST.names[k]}`])].map(([k, n]) => `<button class="small ${tab === k ? 'primary' : ''}" data-sty-tab="${k}">${n}</button>`).join('');
  let body;
  if (tab === 'look') {
    const btn = (key, v, label) => `<button class="small ${sel[key] === v ? 'primary' : ''}" data-sty="${key}" data-v="${v}">${label}</button>`;
    const faces = BODIES[s.base].map((n, i) => btn('face', i, BODY_NAMES[n])).join('');
    const sw = (key, c, title = '') => `<span class="sw ${sel[key] === c ? 'on' : ''}" data-sty="${key}" data-v="${c}" title="${title}" style="background:${c || 'conic-gradient(#ff8ab0,#ffd040,#90e070,#60b8ff,#a070f0,#ff8ab0)'}"></span>`;
    const cloths = [app.cat.base[s.base].color, ...CLOTHS].map((c) => sw('cloth', c)).join('');
    const accs = ['', ...ST.accColors].map((c) => sw('acc', c, c ? '' : '장식마다 기본 색')).join('');
    body = `<div class="st-row"><b>얼굴</b> <span class="hint">🪙${ST.price.face} · 옷은 👕 상의 · 👖 하의 탭에서 따로 갈아입어요</span><div class="st-opts">${faces}</div></div>
      <div class="st-row"><b>옷 색</b> <span class="hint">🪙${ST.price.cloth}</span><div class="st-opts">${cloths}</div></div>
      <div class="st-row"><b>장식 색</b> <span class="hint">🪙${ST.price.acc} · 리본·가방·꼬리·날개 등 색이 바뀌어요</span><div class="st-opts">${accs}</div></div>
      <div class="st-row"><b>머리·눈썹 색</b> <span class="hint">🪙${ST.price.hc} · 💇 머리 모양·〰 눈썹에 적용</span><div class="st-opts">${['', ...ST.hairColors].map((c) => sw('hc', c, c ? '' : '기본 갈색')).join('')}</div></div>
      <div class="st-row"><b>눈동자 색</b> <span class="hint">🪙${ST.price.ec} · 👀 눈에 적용</span><div class="st-opts">${['', ...ST.eyeColors].map((c) => sw('ec', c, c ? '' : '기본 파랑')).join('')}</div></div>
      <p class="hint">위 탭의 💇 머리 모양 · 👀 눈 · 〰 눈썹 · 👄 입에서 얼굴을 꾸밀 수 있어요.</p>`;
  } else {
    const items = Object.entries(ST.items[tab]);
    const have = items.filter(([k, it]) => (it.p === 0 && !it.ev && !it.tok) || own.has(`${tab}:${k}`)).length;
    const cards = items.map(([k, it]) => {
      const mine = (it.p === 0 && !it.ev && !it.tok) || own.has(`${tab}:${k}`), locked = !mine && (it.r || it.p < 0), on = sel[tab] === k;
      const tag = on && cur[tab] === k ? '<i class="worn">입는 중</i>' : mine ? '<i class="own">보유</i>' : it.p < 0 ? `<i class="lock">🔒 ${esc(it.how)}</i>` : it.r ? '<i class="rare">✨ 보스 보물</i>' : it.ev ? `<i class="evt">🎟${it.ev} 이벤트</i>` : it.tok ? `<i class="tokt">⭐${it.tok} 놀이터</i>` : `<i>🪙${it.p.toLocaleString()}</i>`;
      return `<button class="st-card ${on ? 'on' : ''} ${locked ? 'locked' : ''} ${it.r ? 'r' : ''} ${it.ev ? 'ev' : ''} ${it.tok ? 'tk' : ''}" ${locked ? 'disabled' : ''} data-sty="${tab}" data-v="${k}"><b>${esc(it.n)}</b>${tab === 'pet' && C.petInfo?.[k] ? `<small class="pst" title="친밀도 1 → ${C.petMax} · 밥을 먹으면 30분 동안 1.5배 (최고 ${C.petInfo[k][3]})">🐾 <b>${esc(C.petInfo[k][0])}</b><br>${C.petInfo[k][1]} → 최고 ${C.petInfo[k][2]}</small>` : ''}${tag}</button>`;
    }).join('');
    body = `${tab === 'pet' ? '<p class="hint">🐾 펫마다 능력치를 하나씩 올려 줘요 (데리고 다니기만 하면 돼요). 우리 집에서 간식을 먹이면 <b>친밀도</b>가 올라 능력치가 커지고, 배부른 30분 동안은 <b>1.5배</b>가 돼요. 카드의 숫자: 처음(친밀도 1) → 친밀도 최고(10) · 마우스를 올리면 배부를 때 최고치도 보여요.</p>' : ''}<div class="hint">모은 것 ${have} / ${items.length}${tab === 'title' ? ' · 칭호는 업적을 이루면 저절로 생겨요' : ' · ✨ 보물은 보스·필드 보스를 잡으면 가끔 얻어요'}</div><div class="st-grid">${cards}</div>`;
  }
  const total = Object.entries(ST.items).reduce((a, [k, o]) => a + Object.keys(o).length, 0);
  return `<p class="hint">${near ? esc(npcLine('style')) : '👗 옷장: 가진 꾸미기는 어디서나 바꿔 입을 수 있어요. 새로 사려면 마을의 의상실 루루에게 가세요.'}</p>
    <div class="st-tabs">${tabs}</div>
    <div class="st-wrap"><div class="st-side"><div class="st-prev" id="st-prev"><button class="small st-spin" data-sty-spin title="뒤로 돌려 보기">↻</button></div>${sel.pet && sel.pet !== 'none' ? petStatHtml(sel.pet, true) : ''}</div><div class="st-list">${body}</div></div>
    <div class="st-foot"><span>🪙 ${s.silver.toLocaleString()} · 🎟 ${s.evc} · ⭐ ${s.tokens || 0} · 꾸미기 ${own.size} / ${total}</span><button class="small" data-sty-rand title="가진 것 중에서 무작위로">🎲 랜덤 코디</button><button class="small" data-sty-reset>되돌리기</button><button class="primary" data-sty-buy ${JSON.stringify(sel) === JSON.stringify(cur) ? 'disabled' : ''}>${cost || evc || tokc ? `${cost ? `🪙${cost.toLocaleString()} ` : ''}${evc ? `🎟${evc} ` : ''}${tokc ? `⭐${tokc} ` : ''}내고 바꾸기` : JSON.stringify(sel) === JSON.stringify(cur) ? '바뀐 곳이 없어요' : '바꿔 입기'}</button></div>`;
}
function winEmote() {
  return `<div class="emo-grid">${app.cat.style.emotes.map((e, i) => `<button class="emo" data-emo="${i}">${e}</button>`).join('')}</div><p class="hint">T 키로 열고 닫아요. 머리 위에 말풍선처럼 떠요.</p>`;
}
function myEq() { return app.v?.ps.find((p) => p.id === app.you)?.eq; }
/** 가진 강화 주문서 중 이 장비에 쓸 수 있는 가장 약한 것 */
function scrollBtn(it) {
  const s = app.sheet, en = it.en || 0;
  const sc = Object.values(app.cat.cons).filter((c) => c.enh && (s.cons?.[c.id] || 0) > 0 && en < 2 + c.enh * 2).sort((a, b) => a.enh - b.enh)[0];
  return sc ? `<button class="small" data-enh="${it.uid}" data-scr="${sc.id}" title="${esc(sc.desc)}">📃 주문서 (${s.cons[sc.id]})</button>` : '';
}
// ───────── 🏠 내 집 (가구 꾸미기 · 펫 돌보기) ─────────
/** 지금 서 있는 집터 (산 집이면 owned) */
function plotHere(pad = 0) {
  const map = app.cat.maps[app.v?.z], me = app.local || app.v?.me;
  if (!map || !map.plots || !me) return null;
  return map.plots.find((pl) => me.x > pl.x0 - pad && me.x < pl.x1 + pad && me.y > pl.y0 - pad && me.y < pl.y1 + pad) || null;
}
const houseOwned = (i) => (app.v?.hs || []).some((h) => h[0] === i);
/** 집 안에 있으면 그 집 번호 (화면 위치로 바로 판단) */
function atHomeNow() { const pl = plotHere(); return pl && houseOwned(pl.i) ? pl.i : -1; }
function winHouse() {
  const s = app.sheet, C = app.cat, z = app.v.z, map = C.maps[z], town = map?.town;
  const F = C.furn, furn = s.furn || {}, tr = s.treats || {}, houses = s.houses || [];
  const cur = atHomeNow() >= 0 ? s.hcur : null, home = !!cur, items = cur ? cur.items : [];
  const hasBowl = items.some(([f]) => F[f]?.m === 'bowl');
  let h = `<p class="hint">마을마다 남쪽 주택가에 집터가 8곳 있어요. 마음에 드는 곳을 사면 <b>우리 모두의 집</b>이 돼요 — 누구나 꾸미고, 펫 밥을 주고, <b>집 창고</b>를 같이 써요.</p>`;
  // 지금 선 곳: 빈 집터면 사기
  const near = town ? plotHere(4) : null;
  if (near && !houseOwned(near.i)) {
    const price = C.housePrice[z] || 5000;
    h += `<div class="shop-item"><span class="ic">🪧</span><span class="nm"><b>${esc(C.zones[z].name)} ${near.i + 1}번 집터</b> <span class="hint">빈 집 · 사면 다 함께 써요</span></span><button class="small primary" data-hbuy="${near.i}" ${s.silver < price ? 'disabled' : ''}>🪙 ${price.toLocaleString()} 사기</button></div>`;
  } else if (town && !home) {
    const free = (map.plots || []).filter((pl) => !houseOwned(pl.i));
    h += `<div class="house-how"><b>🪧 집 사는 법</b><br>① 아래에서 빈 집터의 <b>가 보기</b>를 누르거나, 미니맵의 <b style="color:#b0a898">회색 네모</b>(남쪽 주택가)로 걸어가요<br>② 집터에 서서 이 창(<b>H</b>)을 다시 보면 <b>사기</b> 버튼이 나와요 · 값 🪙${(C.housePrice[z] || 5000).toLocaleString()}</div>`;
    h += free.length ? `<div class="plot-list">${free.map((pl) => `<button class="small" data-goplot="${pl.i}">🪧 ${pl.i + 1}번 집터 가 보기</button>`).join('')}</div>` : '<p class="hint">이 마을 집터는 모두 팔렸어요. 다른 마을에서 사 보세요.</p>';
  } else if (!town) h += `<div class="house-how"><b>🪧 집 사는 법</b><br>마을(새벽빛 마을 같은 곳)에 가서 <b>H</b>를 누르면 빈 집터 목록이 나와요. 가 보기 → 사기!</div>`;
  // 우리 집 목록
  h += `<h3>🏡 우리 집 ${houses.length}채</h3>`;
  h += houses.length ? houses.map((H) => `<div class="shop-item"><span class="ic">🏠</span><span class="nm"><b>${esc(H.nick || `${H.byName}네 집`)}</b> <span class="hint">${esc(C.zones[H.z].name)} ${H.i + 1}번 · 가구 ${H.n} · 창고 ${H.b}/${C.hbankMax}</span></span>${s.hin === H.k ? '<b class="hint" style="color:#ffe070">지금 여기</b>' : `<button class="small" data-gohome="${H.k}" ${H.z > s.maxZone ? 'disabled title="아직 못 가 본 마을"' : ''}>가기</button>`}</div>`).join('') : '<p class="hint">아직 산 집이 없어요.</p>';
  if (cur) {
    h += `<h3>🏠 ${esc(cur.nick || `${cur.byName}네 집`)} <span class="hint">(지금 이 집 안)</span></h3>`;
    h += `<div style="display:flex;gap:6px;align-items:center"><input id="hnick" maxlength="12" placeholder="집 이름 (12자)" value="${esc(cur.nick)}" style="flex:1;min-width:0;padding:4px 8px"><button class="small" data-hname style="flex:none;white-space:nowrap">✏️ 이름 짓기</button></div>`;
    // 집 창고
    const bank = cur.bank || [], cells = [];
    for (let i = 0; i < C.hbankMax; i++) { const it = bank[i]; cells.push(it ? `<div class="cell r${it.rarity}" data-hbank="${it.uid}" data-tip="item:${it.uid}">${it.icon}</div>` : '<div class="cell"></div>'); }
    h += `<h3>📦 집 창고 ${bank.length}/${C.hbankMax} <span class="hint">(같이 써요: 칸을 누르면 꺼내고, 가방(I)에서 누르면 넣어요)</span></h3><div class="inv">${cells.join('')}</div>`;
  }
  // 펫
  const P = s.pet;
  h += '<h3>🐾 내 펫</h3>';
  if (!P) h += '<p class="hint">데리고 다니는 펫이 없어요. 옷장(👗 U)의 펫 탭에서 골라 주세요. 펫마다 작은 능력치를 줘요!</p>';
  else {
    const pn = C.style.items.pet[P.k]?.n || P.k, stn = C.petStats[P.st] || P.st;
    const fmt = (v) => (P.st === 'crit' ? `+${v}` : P.st === 'cdr' || P.st === 'dmgRed' ? `-${(v * 100).toFixed(1)}%` : P.st === 'regen' ? `+${(v * 100).toFixed(2)}%/초` : `+${(v * 100).toFixed(1)}%`);
    h += `<div class="shop-item"><span class="ic">🐾</span><span class="nm"><b>${esc(pn)}</b> 친밀도 Lv.${P.lv}/${C.petMax}${P.need ? ` <span class="hint">(${P.xp}/${P.need})</span>` : ' <span class="hint">(최고!)</span>'}<br><span class="hint">능력: <b>${esc(stn)} ${fmt(P.v)}</b>${P.fed ? ` · 🍽 배불러요! 30분 동안 ${fmt(P.st === 'crit' ? Math.round(P.v * 5) / 10 : P.v * 0.5)} 더` : ' · 밥을 주면 30분 동안 1.5배'}</span></span></div>`;
    const ts = Object.keys(tr).filter((k) => tr[k] > 0 && C.treats[k]);
    h += `<p class="hint">${!home ? '펫 밥은 <b>우리 집 안</b>에서 줄 수 있어요.' : !hasBowl ? '<b>이 집에 🥣 펫 밥그릇을 먼저 놓아 주세요.</b>' : '간식을 골라 먹여 주세요. 친밀도가 오르면 능력치도 커져요!'} 간식은 지역 재료로 만들거나(작업대 🧺 지역 특산) 상인·제작 장인에게서 기본 사료를 사요.</p>`;
    h += ts.length ? `<div class="mats">${ts.map((k) => `<button class="small" data-feed="${k}" ${home && hasBowl ? '' : 'disabled'} title="친밀도 +${C.treats[k].xp}">${C.treats[k].icon} ${esc(C.treats[k].name)} ×${tr[k]}</button>`).join('')}</div>` : '<p class="hint">간식이 없어요.</p>';
  }
  // 가구
  const own = Object.keys(furn).filter((k) => furn[k] > 0 && F[k]);
  h += `<h3>🪑 가진 가구 <span class="hint">(놓기: 내가 선 자리에 놓여요)</span></h3>`;
  h += own.length ? `<div class="mats">${own.map((k) => `<span class="mat">${esc(F[k].name)} ×${furn[k]} <button class="small" data-fplace="${k}" ${home ? '' : 'disabled'}>놓기</button></span>`).join('')}</div>` : '<p class="hint">가구가 없어요.</p>';
  if (cur) {
    h += `<h3>🏠 이 집에 놓은 가구 ${items.length}/60 <span class="hint">(📍 여기로: 내가 선 자리로 옮겨요 · 치우면 내 가방으로)</span></h3>`;
    h += items.length ? items.map(([k, , , r], i) => `<div class="shop-item"><span class="nm">${esc(F[k]?.name || k)}</span><button class="small" data-frot="${i}" data-r="${((r || 0) + 1) & 7}">↻ 돌리기</button><button class="small" data-fhere="${i}">📍 여기로</button><button class="small" data-ftake="${i}">치우기</button></div>`).join('') : '<p class="hint">아직 놓은 가구가 없어요.</p>';
  } else h += '<p class="hint">가구는 우리 집 안에 들어가서 놓을 수 있어요.</p>';
  return h;
}
function bindHouse(body) {
  const me = () => app.local || app.v.me;
  for (const b of body.querySelectorAll('[data-goplot]')) b.onclick = () => cmd({ t: 'goPlot', i: +b.dataset.goplot });
  for (const b of body.querySelectorAll('[data-hbuy]')) b.onclick = () => { if (confirm('이 집을 살까요? 우리 모두 함께 쓰는 집이 돼요.')) { cmd({ t: 'houseBuy', i: +b.dataset.hbuy }); Sound.play('buff'); } };
  for (const b of body.querySelectorAll('[data-gohome]')) b.onclick = () => cmd({ t: 'goHome', h: b.dataset.gohome });
  for (const b of body.querySelectorAll('[data-hname]')) b.onclick = () => cmd({ t: 'hname', n: body.querySelector('#hnick').value });
  for (const b of body.querySelectorAll('[data-hbank]')) b.onclick = () => { cmd({ t: 'hbank', act: 'take', uid: b.dataset.hbank }); hideTip(); };
  for (const b of body.querySelectorAll('[data-feed]')) b.onclick = () => { cmd({ t: 'feedPet', id: b.dataset.feed }); Sound.play('buff'); };
  for (const b of body.querySelectorAll('[data-fplace]')) b.onclick = () => { cmd({ t: 'furnPlace', f: b.dataset.fplace, x: me().x, y: me().y, r: 0 }); Sound.play('click'); };
  for (const b of body.querySelectorAll('[data-frot]')) b.onclick = () => cmd({ t: 'furnMove', i: +b.dataset.frot, r: +b.dataset.r });
  for (const b of body.querySelectorAll('[data-fhere]')) b.onclick = () => cmd({ t: 'furnMove', i: +b.dataset.fhere, x: me().x, y: me().y });
  for (const b of body.querySelectorAll('[data-ftake]')) b.onclick = () => cmd({ t: 'furnTake', i: +b.dataset.ftake });
}
/** 작업대: 🧺 지역 특산 (기술 없이 누구나) — 지역마다 만들 수 있는 게 달라요 */
function craftRegion(bench) {
  const s = app.sheet, C = app.cat, mats = s.mats || {};
  const zsel = app.craftZone ?? (Object.values(C.recipes).find((r) => r.prof === 'region' && r.zone === app.v.z) ? app.v.z : 1);
  const zones = [...new Set(Object.values(C.recipes).filter((r) => r.prof === 'region').map((r) => r.zone))];
  let h = `<p class="hint">지역마다 나는 재료로 그 지역만의 가구 · 특산 요리 · 펫 간식을 만들어요. 기술을 배우지 않아도 누구나! ${bench ? '' : '<b>마을의 작업대(⚒ 제작 장인) 곁에서 만들 수 있어요.</b>'}</p>`;
  h += `<div class="tabs">${zones.map((zid) => `<button class="small ${zsel === zid ? 'primary' : ''}" data-czone="${zid}" ${zid > (s.maxZone || 1) ? 'title="아직 못 가 본 곳"' : ''}>${zid > (s.maxZone || 1) ? '🔒' : ''}${esc(C.zones[zid].name)}</button>`).join('')}</div>`;
  const cell = (k, v) => { const M = C.mats[k], have = mats[k] || 0; return `<span class="mat ${have >= v ? '' : 'lack'}">${M.icon} ${esc(M.name)} ${have}/${v}</span>`; };
  h += Object.values(C.recipes).filter((r) => r.prof === 'region' && r.zone === zsel).map((r) => {
    const o = r.out, it = o.furn ? C.furn[o.furn] : o.cons ? C.cons[o.cons] : C.treats[o.treat];
    const kind = o.furn ? `🪑 가구 · ${C.fmodel[it.m] || ''}` : o.cons ? `🍽 ${esc(it.desc)}` : `🐾 펫 간식 · 친밀도 +${it.xp}`;
    const ok = Object.entries(r.mats).every(([k, v]) => (mats[k] || 0) >= v);
    return `<div class="shop-item recipe"><span class="ic">${o.furn ? '🪑' : it.icon}</span><span class="nm">${esc(it.name)}${o.n > 1 ? ` ×${o.n}` : ''} <span class="hint">${kind}</span><br>${Object.entries(r.mats).map(([k, v]) => cell(k, v)).join(' ')}</span>
      <button class="small primary" data-craft="${r.id}" data-n="1" ${ok && bench ? '' : 'disabled'}>만들기</button>${o.furn ? '' : `<button class="small" data-craft="${r.id}" data-n="5" ${ok && bench ? '' : 'disabled'}>×5</button>`}</div>`;
  }).join('');
  // 기본 가구 · 사료 가게
  h += `<h3>🛒 기본 가구 · 펫 사료 <span class="hint">(제작 장인에게서 은화로)</span></h3>`;
  h += Object.values(C.furn).filter((f) => f.price).map((f) => `<div class="shop-item"><span class="ic">🪑</span><span class="nm">${esc(f.name)} <span class="hint">🪙${f.price.toLocaleString()} · 가진 것 ${(s.furn || {})[f.id] || 0}</span></span><button class="small" data-fbuy="${f.id}" ${bench ? '' : 'disabled'}>사기</button></div>`).join('');
  h += Object.values(C.treats).filter((t) => t.price).map((t) => `<div class="shop-item"><span class="ic">${t.icon}</span><span class="nm">${esc(t.name)} <span class="hint">🪙${t.price} · 친밀도 +${t.xp}</span></span><button class="small" data-tbuy="${t.id}" data-n="1" ${bench ? '' : 'disabled'}>1개</button><button class="small" data-tbuy="${t.id}" data-n="10" ${bench ? '' : 'disabled'}>10개</button></div>`).join('');
  return h;
}
function winCraft() {
  const s = app.sheet, C = app.cat, town = app.cat.maps[app.v.z]?.town;
  const me = app.local || app.v.me, bench = town && npcsHere().some((n) => n.role === 'craft' && Math.hypot(n.x - me.x, n.y - me.y) < 3.6);
  const tab = app.craftTab || 'mats';
  const mats = s.mats || {}, cons = s.cons || {};
  const POOLN = { herb: '약초', ore: '광석', fish: '물고기', wood: '나무' };
  const matCell = (k, need) => { const pm = need != null && /^(herb|ore|fish|wood)(\d)$/.exec(k); const M = pm ? { icon: C.mats[k].icon, name: `${pm[2]}장 ${POOLN[pm[1]]} 아무거나` } : C.mats[k], have = pm ? s.pools?.[k] ?? mats[k] ?? 0 : mats[k] || 0; return `<span class="mat ${need != null && have < need ? 'lack' : ''}" title="${esc(M.name)}">${M.icon}<small>${esc(M.name)}</small> ${need != null ? `${have}/${need}` : have}</span>`; };
  const tabs = `<div class="tabs">${[['mats', '🧺 재료'], ['prof', '📚 제작 기술'], ['region', '🧺 지역 특산'], ['cons', '🍱 먹을 것 · 주문서'], ...Object.keys(s.profs || {}).map((k) => [k, `${C.profs[k].icon} ${C.profs[k].name}`])].map(([k, n]) => `<button class="small ${tab === k ? 'primary' : ''}" data-ctab="${k}">${n}</button>`).join('')}</div>`;
  let body = '';
  if (tab === 'mats') {
    const have = Object.keys(mats).filter((k) => mats[k] > 0 && C.mats[k]);
    body = `<p class="hint">사냥터 양옆의 꽃 들판(몬스터가 오지 않는 곳)에서 약초 🌿 · 광석 ⛏️ · 나무 🪓 를, 물가에서 낚시 🎣 를 [F]로 해요. 🔮 정수는 몬스터가 가끔 떨어뜨려요. 맞거나 움직이면 멈춰요.</p>
      <h3>채집 숙련도 · 어디로 갈까?</h3><div class="gguide">${Object.entries(C.gather).map(([k, G]) => gatherGuide(k, G, s)).join('')}</div>
      <p class="hint">숙련도가 오를수록 더 깊은 지역의 채집물 · 희귀 채집물(✨)을 캘 수 있고, 내 숙련도보다 낮은 채집터일수록 훨씬 빨리 캐요(최대 70% 단축). 지역마다 나는 약초 · 광석 · 물고기 · 나무가 달라요. 🎣 낚시는 강 · 호수 · 바다가 있는 지역의 물가에서만 돼요. 제작 재료는 "그 장의 같은 종류 아무거나"로 쓸 수 있고, 희귀 채집물은 2개 몫이에요.</p>
      <h3>가진 재료</h3><div class="mats">${have.length ? have.map((k) => matCell(k)).join('') : '<span class="hint">아직 없어요.</span>'}</div>`;
  } else if (tab === 'prof') {
    const mine = Object.keys(s.profs || {});
    body = `<p class="hint">다섯 가지 중 <b>두 가지</b>를 배울 수 있어요. 만들 때마다 기술 레벨이 오르고, 5레벨마다 다음 장의 재료로 더 좋은 걸 만들 수 있어요. ${town ? '' : '<b>배우기 · 만들기는 마을에서만 돼요.</b>'}</p>
      ${Object.entries(C.profs).map(([k, P]) => { const pr = s.profs?.[k]; return `<div class="shop-item"><span class="ic">${P.icon}</span><span class="nm">${P.name} ${pr ? `<b>Lv.${pr.lv}</b> <span class="hint">(${pr.exp}/${C.profNeed[pr.lv]})</span>` : ''}<br><span class="hint">${esc(P.desc)}</span></span>${pr ? `<button class="small" data-forget="${k}">잊기</button>` : `<button class="small primary" data-learn="${k}" ${!town || mine.length >= 2 ? 'disabled' : ''}>배우기</button>`}</div>`; }).join('')}`;
  } else if (tab === 'region') {
    body = craftRegion(bench);
  } else if (tab === 'cons') {
    const have = Object.keys(cons).filter((k) => cons[k] > 0 && C.cons[k]);
    body = have.length ? have.map((k) => { const c = C.cons[k]; return `<div class="shop-item"><span class="ic">${c.icon}</span><span class="nm">${esc(c.name)} ×${cons[k]}<br><span class="hint">${esc(c.desc)}</span></span>${c.buff ? `<button class="small primary" data-use="${k}">사용</button>` : '<span class="hint">상점 강화에서 써요</span>'}</div>`; }).join('') : '<p class="hint">요리 · 연금술 · 주문서 기술로 만들 수 있어요.</p>';
  } else if (C.profs[tab]) {
    const pr = s.profs[tab];
    const list = Object.values(C.recipes).filter((r) => r.prof === tab);
    const gearProf = list.some((r) => r.out.gear), od = C.craftOdds?.[pr.lv], pc = (v) => `${Math.round(v * 100)}%`;
    const oddsBox = gearProf && od ? `<div class="craft-odds"><b>⚒ 지금 Lv.${pr.lv}로 만들면</b> — <span class="tc2">희귀 ${pc(od.rare)}</span> · <span class="tc3">영웅 ${pc(od.hero)}</span> · <span class="tc4">전설 ${pc(od.leg)}</span> · 능력치 ×${od.q.toFixed(2)}
      <div class="hint">레벨이 오를수록 높은 등급이 잘 나와요: <b>Lv.10</b> 전설 등장 · <b>Lv.15</b> 영웅 이상만 · <b>Lv.20</b> 전설 ${pc(C.craftOdds[20].leg)}. 장비 하나 만들 때마다 기술 경험치를 많이 받아요.</div></div>` : '';
    body = `<p class="hint">${C.profs[tab].icon} ${C.profs[tab].name} Lv.${pr.lv} — ${bench ? '작업대 앞이에요. 만들 수 있어요!' : '<b>마을의 작업대(⚒ 제작 장인) 곁에서 만들 수 있어요.</b>'}</p>${oddsBox}` + list.map((r) => {
      const o = r.out, nm = o.cons ? C.cons[o.cons].name : o.pot ? C.potions[o.pot].name : o.mat ? C.mats[o.mat].name : `✦ ${r.g}장 ${{ weapon: '무기', armor: '갑옷', ring: '반지', amulet: '목걸이', helm: '투구', gloves: '장갑', boots: '신발' }[o.gear]} (${od && od.leg > 0 ? (od.min >= 3 ? '영웅~전설' : '희귀~전설') : '희귀~영웅'})`;
      const ic = o.cons ? C.cons[o.cons].icon : o.pot ? C.potions[o.pot].icon : o.mat ? C.mats[o.mat].icon : { weapon: '🗡', armor: '🥋', ring: '💍', amulet: '📿', helm: '⛑️', gloves: '🧤', boots: '👢' }[o.gear];
      const desc = o.cons ? C.cons[o.cons].desc : o.pot ? C.potions[o.pot].desc : '';
      const ok = pr.lv >= r.lv && Object.entries(r.mats).every(([k, v]) => (s.pools?.[k] ?? mats[k] ?? 0) >= v) && s.silver >= (r.silver || 0);
      return `<div class="shop-item recipe ${pr.lv < r.lv ? 'locked' : ''}"><span class="ic">${ic}</span><span class="nm">${esc(nm)}${o.n > 1 ? ` ×${o.n}` : ''} <span class="hint">${r.g}장 · 필요 Lv.${r.lv}${desc ? ' · ' + esc(desc) : ''}</span><br>${Object.entries(r.mats).map(([k, v]) => matCell(k, v)).join('')}${r.silver ? ` <span class="mat">🪙${r.silver.toLocaleString()}</span>` : ''}</span>
        <button class="small primary" data-craft="${r.id}" data-n="1" ${ok && bench ? '' : 'disabled'}>만들기</button>${o.gear ? '' : `<button class="small" data-craft="${r.id}" data-n="5" ${ok && bench ? '' : 'disabled'}>×5</button>`}</div>`;
    }).join('');
  }
  return tabs + body;
}
/** 채집 숙련도별 추천 장소: 지금 캘 수 있는 가장 깊은 곳 · 다음에 열리는 곳 */
function gatherGuide(k, G, s) {
  const C = app.cat, lv = s.glv?.[k] || 1, mx = s.maxZone || 1;
  const spots = C.zones.filter((z) => !z.town && z.gather?.[k]).map((z) => ({ z, need: C.mats[z.gather[k][0]].need, rare: C.mats[z.gather[k][1]].need, seen: z.id <= mx }));
  const can = spots.filter((p) => p.need <= lv), best = can.filter((p) => p.seen).pop() || can[can.length - 1];
  const next = spots.find((p) => p.need > lv);
  const zn = (p) => `<b>${esc(p.z.name)}</b>${p.seen ? '' : ' <span class="hint">(아직 못 가 봄)</span>'}`;
  const xp = s.gxp?.[k]?.[1] ? ` <small>${s.gxp[k][0]}/${s.gxp[k][1]}</small>` : '';
  const goRare = best && lv >= best.rare ? ' · ✨희귀도 캐요' : best ? ` · ✨희귀는 Lv.${best.rare}` : '';
  return `<div class="gg"><span class="gg-h">${G.icon} ${G.name} <b>Lv.${lv}</b>${xp}</span>
    <span class="gg-b">👉 추천: ${best ? `${zn(best)} <span class="hint">(필요 Lv.${best.need}${goRare})</span>` : '마을 연못 · 공원'}${next ? `<br>🔒 다음: ${zn(next)} <span class="hint">Lv.${next.need}부터</span>` : '<br>🏆 모든 곳을 캘 수 있어요!'}</span></div>`;
}
function winShop() {
  const s = app.sheet;
  if (!s.shop) return '<p>상인 곁으로 가세요.</p>';
  const here = Object.values(app.cat.potions).filter((p) => p.town === app.v.z).sort((a, b) => a.kind.localeCompare(b.kind) || a.rk - b.rk);
  const pots = here.map((p) => `<div class="shop-item"><span class="ic">${p.icon}</span><span class="nm">${p.name} <span class="hint">🪙${p.price.toLocaleString()} · ${esc(p.desc)}</span></span><button class="small" data-buypot="${p.id}" data-n="1">1개</button><button class="small" data-buypot="${p.id}" data-n="10">10개</button></div>`).join('');
  const sum = (it) => Object.entries(it.s).map(([k, v]) => `${app.cat.bonusNames[k] || k} +${v}`).slice(0, 4).join(' · ');
  const gear = s.shop.map((g) => `<div class="shop-item" data-tip="item:${g.uid}"><span class="ic">${g.icon}</span><span class="nm tc${g.rarity}">${esc(g.name)} <span class="hint">Lv.${g.lv} · ${esc(sum(g))}</span></span><b class="hint">🪙${g.cost.toLocaleString()}</b><button class="small" data-buy="${g.uid}">사기</button></div>`).join('');
  const enh = Object.values(s.equip).filter(Boolean).map((it) => { const en = it.en || 0, c = app.cat.enhance; const cost = { silver: Math.round((it.price || 100) * (1 + en) * 1.5), shards: 1 + en * 2 };
    return `<div class="shop-item" data-tip="item:${it.uid}"><span class="ic">${it.icon}</span><span class="nm tc${it.rarity}">${esc(it.name)}</span>${en >= c.max ? '<b class="hint">최대 강화</b>' : `<span class="hint">+${en + 1} · 성공 ${Math.round(c.chance[en] * 100)}% · 🪙${cost.silver.toLocaleString()} 💠${cost.shards}</span><button class="small primary" data-enh="${it.uid}">강화</button>${scrollBtn(it)}`}</div>`; }).join('');
  return `<p class="hint">${esc(npcLine('shop'))}</p><div class="money"><span>🪙 ${s.silver.toLocaleString()}</span><span>💠 별조각 ${s.shards}</span></div>
    <h3>물약 <span class="hint">(마을마다 파는 물약이 달라요)</span></h3>${pots}
    <h3>장비 <span class="hint">(희귀·영웅 등급 · 5분마다 새 물건이 들어와요)</span></h3>${gear || '<p class="hint">다 팔렸어요. 곧 새 물건이 들어와요.</p>'}
    <h3>장비 강화 <span class="hint">(입은 장비 · 실패해도 장비는 그대로)</span></h3>${enh || '<p class="hint">입은 장비가 없어요.</p>'}
    <h3>한꺼번에 팔기</h3><div style="display:flex;gap:6px"><button class="small" data-sellall="0">일반 모두</button><button class="small" data-sellall="1">고급 이하 모두</button></div>`;
}
function winMaster() {
  const s = app.sheet;
  const top = s.classes[s.classes.length - 1];
  if (s.classes.length >= app.cat.consts.maxRank) return '<p>자네는 이미 모든 랭크를 마쳤군. 더 바랄 게 없네!</p>';
  const opts = s.advOpts.map((id) => { const c = clsOf(id); return `<div class="adv" style="border-color:${c.color}" data-adv="${id}"><div class="nm" style="color:${c.color}">${c.icon} ${c.name}</div><div class="hint">${esc(c.desc)}</div><ul>${c.skills.map((sk) => `<li>${sk.icon} ${esc(sk.name)} — ${esc(sk.desc)}</li>`).join('')}</ul></div>`; }).join('');
  return `<p>${esc(npcLine('master'))}</p>
    <p>지금: <b>${s.classes.length}랭크 ${clsOf(top.id).name}</b> 클래스 레벨 ${top.lv}/${app.cat.consts.classMax}</p>
    <p class="hint">랭크는 6랭크까지 있어요. 전직에 필요한 레벨: ${app.cat.consts.rankLv.slice(2).map((l, i) => `${i + 2}랭크 Lv.${l}`).join(' · ')}${s.lv < app.cat.consts.rankLv[s.classes.length + 1] ? ` — <b>다음 전직은 레벨 ${app.cat.consts.rankLv[s.classes.length + 1]}부터</b>` : ''}. 높은 랭크 스킬은 앞 랭크보다 훨씬 강해요.</p>
    ${s.classes.length === 1
    ? (s.canAdvance ? `<h3>2랭크: 나아갈 길을 고르세요</h3><p class="hint">고른 길로 3랭크·4랭크까지 쭉 올라가요 (예: 화염술사 → 업화술사 → 화염의 군주). 한 번 고르면 되돌릴 수 없어요.</p>` : `<p class="hint">클래스 레벨을 ${app.cat.consts.classMax}까지 올리면 2랭크로 전직할 수 있어요. 고를 수 있는 길:</p>`)
    : (s.canAdvance ? `<h3>${s.classes.length + 1}랭크로 올라가세요</h3><p class="hint">지금까지 배운 스킬은 모두 그대로 쓸 수 있어요.</p>` : `<p class="hint">클래스 레벨을 ${app.cat.consts.classMax}까지 올리면 다음 단계로 올라가요:</p>`)}
    <div class="adv-grid">${opts}</div>`;
}
function winStory() {
  const s = app.sheet;
  const q = app.cat.quests[s.quest];
  return `<p>${esc(npcLine('story'))}</p>${q ? `<p>지금 할 일: <b>${esc(q.title)}</b> — ${esc(q.text)}</p><p class="hint">${esc(app.cat.zones[q.zone].name)}에 있어요. 마을 북쪽 차원문이나 별의 석상으로 갈 수 있어요.</p>` : '<p>고마워요, 순례자님. 하늘의 별이 모두 돌아왔어요!</p>'}`;
}

function winBank() {
  const s = app.sheet, bank = s.bank || [];
  const cells = []; for (let i = 0; i < 60; i++) { const it = bank[i]; cells.push(it ? `<div class="cell r${it.rarity}" data-bank="${it.uid}" data-tip="item:${it.uid}">${it.icon}</div>` : '<div class="cell"></div>'); }
  return `<p class="hint">${esc(npcLine('bank'))}</p><div class="money"><span>📦 창고 ${bank.length}/60</span><span>👜 가방 ${s.bag}칸</span></div>
    <div class="inv" style="margin-top:8px">${cells.join('')}</div>
    <p class="hint">창고 칸을 누르면 가방으로 꺼내요. 가방에서 누르면 창고에 맡겨요. 재료(🧺)는 따로 무제한으로 들고 다녀요.</p>
    <div class="shop-item"><span class="ic">👜</span><span class="nm">가방 넓히기 +5칸 <span class="hint">(최대 80칸)</span></span><button class="small primary" data-bag="1" ${s.bag >= 80 || s.silver < s.bagCost ? 'disabled' : ''}>🪙 ${s.bagCost.toLocaleString()}</button></div>`;
}
function winTask() {
  const s = app.sheet, n = app.cat.npcs.find((x) => x.id === app.taskNpc);
  if (!n) return '<p class="hint">의뢰인과 이야기해 보세요.</p>';
  const t = s.tasks?.[n.id];
  const desc = (t) => t.k === 'hunt' ? `「${esc(app.cat.zones[t.zone].name)}」에서 ${esc(app.cat.mobs[t.mob].name)} ${t.n}마리 잡기` : `${t.ch}장 사냥터에서 ${app.cat.gather[t.g].icon} ${app.cat.gather[t.g].name} ${t.n}번 하기 <span class="hint">(${esc(app.cat.zones[t.zone].name)} 등)</span>`;
  return `<p><b>${esc(n.name)}</b>: ${esc(n.line)}</p>${t ? `<div class="shop-item"><span class="ic">${t.k === 'hunt' ? '⚔' : '🧺'}</span><span class="nm">${desc(t)}<br><span class="prog">${t.have} / ${t.n}</span></span>${t.have >= t.n ? '<button class="small primary" data-task="done">보상 받기</button>' : '<button class="small" data-task="drop">포기</button>'}</div>` : `<p class="hint">${n.qk === 'hunt' ? '사냥' : '채집'} 의뢰를 받을까요? 끝내면 🎖 훈장 ${app.cat.consts.taskMedals}개 · 실버 · 경험치를 드려요. 몇 번이든 받을 수 있어요.</p><button class="primary" data-task="take">의뢰 받기</button>`}
    <p class="hint">훈장은 마을의 훈장 상인에게서 탈것 · 보물 꾸미기 · 전설 장비 · 세트 조각으로 바꿀 수 있어요. 🐉 이벤트 보스를 잡아도 훈장을 받아요.</p>`;
}
function winMedal() {
  const s = app.sheet, C = app.cat;
  const mounts = Object.values(C.mounts).map((m) => { const own = s.mounts.includes(m.id), on = s.mount === m.id; const price = m.medals ? `🎖${m.medals}` : `🪙${m.silver.toLocaleString()}`; const can = m.medals ? s.medals >= m.medals : s.silver >= m.silver;
    return `<div class="shop-item"><span class="ic">${m.icon}</span><span class="nm">${esc(m.name)} <span class="hint">이동 속도 +${Math.round(m.spd * 100)}% (싸우지 않을 때)</span></span>${own ? `<button class="small ${on ? '' : 'primary'}" data-mount="${on ? '' : m.id}">${on ? '내리기' : '타기'}</button>` : `<button class="small primary" data-mbuy="${m.id}" ${can ? '' : 'disabled'}>${price}</button>`}</div>`; }).join('');
  const goods = Object.entries(C.medalShop).map(([k, g]) => `<div class="shop-item"><span class="ic">${g.icon}</span><span class="nm">${esc(g.name)}<br><span class="hint">${esc(g.desc)}</span></span>${k === 'setbox' ? '' : `<button class="small primary" data-mbuy="${k}" ${s.medals >= g.medals ? '' : 'disabled'}>🎖${g.medals}</button>`}</div>${k === 'setbox' ? setPicker(g) : ''}`).join('');
  return `<p class="hint">${esc(npcLine('medal'))}</p><div class="money"><span>🎖 훈장 ${s.medals}</span><span>🪙 ${s.silver.toLocaleString()}</span></div><h3>🐾 탈것 <span class="hint">[R]로 타고 내려요 · 맞거나 때리면 잠깐 내려요</span></h3>${mounts}<h3>🎁 물건</h3>${goods}`;
}
function winPlay() {
  const s = app.sheet, C = app.cat, left = s.mg || {}, own = new Set(s.wskins || []), cur = s.look.wskin || 'none';
  const n = npcsHere().find((x) => x.role === 'play'), ownS = new Set(s.owned || []);
  const tokAll = Object.entries(C.style.items).flatMap(([sl, items]) => Object.entries(items).filter(([, it]) => it.tok).map(([k, it]) => ({ sl, k, it })));
  const tokSlots = [...new Set(tokAll.map((x) => x.sl))], tab = tokSlots.includes(app.tokTab) ? app.tokTab : '';
  const tokTabs = [['', '전체'], ...tokSlots.map((sl) => [sl, C.style.icons[sl] + ' ' + C.style.names[sl]])].map(([sl, nm]) => `<button class="small ${tab === sl ? 'primary' : ''}" data-toktab="${sl}">${nm}</button>`).join('');
  const tokItems = tokAll.filter((x) => !tab || x.sl === tab).sort((a, b) => a.it.tok - b.it.tok).map(({ sl, k, it }) => {
    const has = ownS.has(`${sl}:${k}`), on = s.look[sl] === k;
    return `<button class="st-card tk ${on ? 'on' : ''} ${app.tokPrev === `${sl}:${k}` ? 'sel' : ''}" data-tokst="${sl}:${k}"><b>${C.style.icons[sl]} ${esc(it.n)}</b>${sl === 'pet' ? petStatHtml(k) : ''}${on ? '<i class="worn">입는 중</i>' : has ? '<i class="own">보유 · 입기</i>' : `<i class="tokt">⭐${it.tok}</i>`}</button>`;
  }).join('');
  const games = Object.entries(C.minigames).map(([k, G]) => `<div class="shop-item"><span class="ic">${G.icon}</span><span class="nm">${esc(G.name)} ${G.together ? '<span class="tag">혼자 · 둘이</span>' : '<span class="tag">혼자</span>'}<br><span class="hint">${esc(G.desc)}</span></span><span class="hint">오늘 ${left[k] ?? G.daily}/${G.daily}</span><button class="small primary" data-mg="${k}" ${(left[k] ?? 1) > 0 ? '' : 'disabled'}>${(left[k] ?? 1) > 0 ? '시작' : '내일 또'}</button></div>`).join('');
  const skins = Object.entries(C.wskins).map(([k, W]) => {
    const has = k === 'none' || own.has(k), on = cur === k;
    const sw = W.rainbow ? 'linear-gradient(90deg,#ff7a7a,#ffd060,#80e080,#60b8ff,#c080ff)' : W.c || '#c8c8c8';
    return `<div class="wsk ${on ? 'on' : ''}"><i style="background:${sw};${W.glow ? `box-shadow:0 0 ${Math.round(W.glow * 14)}px ${W.c || '#fff'}` : ''}"></i><b>${esc(W.name)}</b>${on ? '<span class="hint">쓰는 중</span>' : has ? `<button class="small" data-wsk="${k}">바꾸기</button>` : `<button class="small primary" data-tok="${k}" ${s.tokens >= W.tok ? '' : 'disabled'}>⭐${W.tok}</button>`}</div>`;
  }).join('');
  return `<p class="hint">${esc(n ? n.line : '')}</p><div class="money"><span>⭐ 별 토큰 ${s.tokens || 0}</span><span class="hint">토큰은 미니게임 · 오늘의 임무로 모아요</span></div>
    <h3>🎲 놀이 (하루에 게임마다 ${Object.values(C.minigames)[0].daily}판)</h3>${games}
    <h3>⚔ 무기 외형 <span class="hint">무기 색과 빛이 바뀌어요 (능력치는 그대로)</span></h3><div class="wsk-grid">${skins}</div>
    <h3>🎀 토큰 꾸미기 <span class="hint">사면 바로 입어요 · 옷장(👗)에서 언제든 바꿔 입기</span></h3><div class="mats tk-tabs">${tokTabs}</div><div class="tk-wrap"><div class="tk-side"><div class="st-prev" id="tk-prev"></div>${tokSel()}</div><div class="st-grid">${tokItems}</div></div>`;
}
/** 토큰 꾸미기: 고른 것을 미리 입혀 보고 사기/입기 */
function tokSel() {
  const s = app.sheet, C = app.cat;
  if (!app.tokPrev) return '<p class="hint">아이템을 누르면 미리 입어 봐요</p>';
  const [sl, k] = app.tokPrev.split(':'), it = C.style.items[sl] && C.style.items[sl][k];
  if (!it) return '';
  const has = (s.owned || []).includes(app.tokPrev), on = s.look[sl] === k;
  const btn = on ? '<button class="small" disabled>입는 중</button>' : has ? '<button class="small primary" data-tokbuy>입기</button>'
    : `<button class="small primary" data-tokbuy ${(s.tokens || 0) >= it.tok ? '' : 'disabled'}>⭐${it.tok} 사서 입기</button>`;
  return `<div class="tk-sel"><b>${C.style.icons[sl]} ${esc(it.n)}</b>${sl === 'pet' ? petStatHtml(k, true) : ''}<div>${btn} <button class="small" data-tokclr>그만 보기</button></div></div>`;
}
function setPicker(g) {
  const s = app.sheet, C = app.cat, chap = C.zones[s.maxZone].chapter || 1;
  const have = new Set([...s.inv, ...(s.bank || []), ...Object.values(s.equip)].filter((x) => x && x.set).map((x) => x.set + ':' + x.slot));
  const opts = Object.values(C.sets).filter((St) => St.ch <= chap).flatMap((St) => Object.values(St.bosses).map((sl) => ({ St, sl })));
  return `<div class="mats" style="margin:0 0 8px 46px">${opts.map(({ St, sl }) => { const got = have.has(St.id + ':' + sl); return `<button class="small ${got ? '' : 'primary'}" data-setpick="${St.id}:${sl}" ${got || s.medals < g.medals ? 'disabled' : ''} title="${esc(St.name)} ${C.slots[sl]}">${got ? '✔' : '🌟'} ${esc(St.name)} ${C.slots[sl]}</button>`; }).join('')}</div>`;
}
function bindWin(k, body) {
  bindTips(body);
  if (k === 'map') { const zc = body.querySelector('#zonemap'); if (zc) drawZoneMap(zc); }
  for (const b of body.querySelectorAll('[data-bank]')) b.onclick = () => { cmd({ t: 'bank', act: 'take', uid: b.dataset.bank }); hideTip(); };
  for (const b of body.querySelectorAll('[data-bag]')) b.onclick = () => cmd({ t: 'bank', act: 'bag' });
  for (const b of body.querySelectorAll('[data-task]')) b.onclick = () => cmd({ t: 'task', npc: app.taskNpc, act: b.dataset.task });
  for (const b of body.querySelectorAll('[data-mbuy]')) b.onclick = () => cmd({ t: 'medal', id: b.dataset.mbuy });
  for (const b of body.querySelectorAll('[data-mg]')) b.onclick = () => cmd({ t: 'mgStart', g: b.dataset.mg });
  for (const b of body.querySelectorAll('[data-tok]')) b.onclick = () => cmd({ t: 'tokBuy', k: b.dataset.tok });
  for (const b of body.querySelectorAll('[data-tokst]')) b.onclick = () => { app.tokPrev = app.tokPrev === b.dataset.tokst ? null : b.dataset.tokst; renderWin('play'); };
  const tb = body.querySelector('[data-tokbuy]'); if (tb) tb.onclick = () => { const [sl, k] = app.tokPrev.split(':'); const it = app.cat.style.items[sl][k]; if (!(app.sheet.owned || []).includes(app.tokPrev) && !confirm(`⭐${it.tok} 토큰으로 「${it.n}」을(를) 살까요?`)) return; cmd({ t: 'restyle', look: { [sl]: k } }); app.style = null; };
  for (const b of body.querySelectorAll('[data-toktab]')) b.onclick = () => { app.tokTab = b.dataset.toktab; renderWin('play'); };
  const tc = body.querySelector('[data-tokclr]'); if (tc) tc.onclick = () => { app.tokPrev = null; renderWin('play'); };
  const tkh = body.querySelector('#tk-prev');
  if (tkh) {
    if (!app.styleCanvas) { app.styleCanvas = document.createElement('canvas'); app.styleCanvas.className = 'cr-preview'; }
    tkh.appendChild(app.styleCanvas);
    const [sl, kk] = (app.tokPrev || ':').split(':');
    W3.preview(app.styleCanvas, app.sheet.base, app.sheet.classes[app.sheet.classes.length - 1].id, { ...app.sheet.look, ...(sl ? { [sl]: kk } : {}) }, myEq());
  }
  for (const b of body.querySelectorAll('[data-wsk]')) b.onclick = () => cmd({ t: 'wskin', k: b.dataset.wsk });
  for (const b of body.querySelectorAll('[data-setpick]')) b.onclick = () => { const [set, slot] = b.dataset.setpick.split(':'); cmd({ t: 'medal', id: 'setbox', set, slot }); };
  for (const b of body.querySelectorAll('[data-mount]')) b.onclick = () => cmd({ t: 'mount', id: b.dataset.mount || null });
  for (const b of body.querySelectorAll('[data-st]')) b.onclick = (e) => cmd({ t: 'stat', s: b.dataset.st, n: e.shiftKey ? 5 : 1 });
  for (const b of body.querySelectorAll('[data-uneq]')) b.onclick = () => cmd({ t: 'unequip', slot: b.dataset.uneq });
  for (const b of body.querySelectorAll('[data-item]')) {
    b.onclick = () => { const tr = app.sheet.trade; if (tr) cmd({ t: 'trade', act: tr.mine.some((x) => x.uid === b.dataset.item) ? 'remove' : 'add', uid: b.dataset.item }); else if (app.wins.bank && k === 'inv') cmd({ t: 'bank', act: 'put', uid: b.dataset.item }); else if (app.wins.house && k === 'inv' && app.sheet.hcur && atHomeNow() >= 0) cmd({ t: 'hbank', act: 'put', uid: b.dataset.item }); else cmd({ t: 'equip', uid: b.dataset.item }); hideTip(); };
    b.oncontextmenu = (e) => { e.preventDefault(); hideTip(); if (app.wins.shop) cmd({ t: 'sell', uid: b.dataset.item }); else if (confirm('이 아이템을 버릴까요?')) cmd({ t: 'drop', uid: b.dataset.item }); };
  }
  for (const b of body.querySelectorAll('[data-tab]')) b.onclick = () => { app.skillTab = b.dataset.tab; renderWin('skill'); };
  for (const b of body.querySelectorAll('[data-mast]')) b.onclick = () => { cmd({ t: 'mastery', id: b.dataset.mast, n: +(b.dataset.n || 1) }); Sound.play('click'); };
  for (const b of body.querySelectorAll('[data-sreset]')) b.onclick = () => { if (confirm(`스킬을 초기화할까요? 스킬 포인트 ${app.sheet.reset.pts}개를 돌려받아요.`)) cmd({ t: 'skillReset' }); };
  for (const b of body.querySelectorAll('[data-up]')) b.onclick = () => { cmd({ t: 'skillUp', id: b.dataset.up }); Sound.play('buff'); };
  for (const b of body.querySelectorAll('[data-pick]')) b.onclick = () => { app.pickSlot = b.dataset.pick; renderHotbar(); toast('단축키 칸을 눌러 넣으세요.'); };
  for (const el of body.querySelectorAll('[data-drag]')) el.ondragstart = (e) => { e.dataTransfer.setData('text/skill', el.dataset.drag); hideTip(); };
  for (const b of body.querySelectorAll('[data-warp]')) b.onclick = () => { cmd({ t: 'warp', zone: Number(b.dataset.warp) }); closeWin('warp'); };
  for (const b of body.querySelectorAll('[data-buypot]')) b.onclick = () => { cmd({ t: 'buy', pot: b.dataset.buypot, n: Number(b.dataset.n) }); Sound.play('coin'); };
  for (const b of body.querySelectorAll('[data-buy]')) b.onclick = () => { cmd({ t: 'buy', uid: b.dataset.buy }); Sound.play('coin'); hideTip(); };
  for (const b of body.querySelectorAll('[data-enh]')) b.onclick = () => { cmd({ t: 'enhance', uid: b.dataset.enh, scroll: b.dataset.scr || undefined }); Sound.play('buff'); };
  for (const b of body.querySelectorAll('[data-learn]')) b.onclick = () => { cmd({ t: 'learnProf', k: b.dataset.learn }); Sound.play('buff'); };
  for (const b of body.querySelectorAll('[data-forget]')) b.onclick = () => { if (confirm('이 기술을 잊을까요? 레벨도 사라져요.')) cmd({ t: 'forgetProf', k: b.dataset.forget }); };
  for (const b of body.querySelectorAll('[data-craft]')) b.onclick = () => { cmd({ t: 'craft', id: b.dataset.craft, n: Number(b.dataset.n) || 1 }); Sound.play('buff'); };
  for (const b of body.querySelectorAll('[data-usepot]')) b.onclick = () => { const P = app.cat.potions[b.dataset.usepot]; cmd({ t: 'potion', k: P.kind === 'sp' ? 'sp' : 'hp', id: P.id }); Sound.play('potion'); };
  for (const b of body.querySelectorAll('[data-use]')) b.onclick = () => { cmd({ t: 'useCons', id: b.dataset.use }); Sound.play('potion'); };
  for (const b of body.querySelectorAll('[data-ctab]')) b.onclick = () => { app.craftTab = b.dataset.ctab; renderWin('craft'); };
  for (const b of body.querySelectorAll('[data-czone]')) b.onclick = () => { app.craftZone = +b.dataset.czone; renderWin('craft'); };
  for (const b of body.querySelectorAll('[data-fbuy]')) b.onclick = () => { cmd({ t: 'furnBuy', f: b.dataset.fbuy, n: 1 }); Sound.play('click'); };
  for (const b of body.querySelectorAll('[data-tbuy]')) b.onclick = () => { cmd({ t: 'treatBuy', id: b.dataset.tbuy, n: +b.dataset.n }); Sound.play('click'); };
  if (k === 'house') bindHouse(body);
  for (const b of body.querySelectorAll('[data-sellall]')) b.onclick = () => { if (confirm('정말 한꺼번에 팔까요?')) { cmd({ t: 'sellAll', rarity: Number(b.dataset.sellall) }); Sound.play('coin'); } };
  for (const b of body.querySelectorAll('[data-adv]')) b.onclick = () => { const c = clsOf(b.dataset.adv); if (app.sheet.canAdvance && confirm(`「${c.name}」(으)로 전직할까요? 되돌릴 수 없어요.`)) { cmd({ t: 'advance', cls: b.dataset.adv }); closeWin('master'); } };
  if (k === 'trade') {
    for (const b of body.querySelectorAll('[data-tr-rm]')) b.onclick = () => { cmd({ t: 'trade', act: 'remove', uid: b.dataset.trRm }); hideTip(); };
    for (const b of body.querySelectorAll('[data-trc]')) b.onclick = () => { if (b.dataset.trc.startsWith('m:')) app.trMatsOpen = true; else app.trConsOpen = true; cmd({ t: 'trade', act: 'cons', id: b.dataset.trc, n: Number(b.dataset.n) }); };
    const tcb = body.querySelector('.tr-cbox:not(.tr-mbox)'); if (tcb) tcb.ontoggle = () => { app.trConsOpen = tcb.open; };
    const tmb = body.querySelector('.tr-mbox'); if (tmb) tmb.ontoggle = () => { app.trMatsOpen = tmb.open; };
    const sv = body.querySelector('[data-tr-silver]'); if (sv) sv.onclick = () => cmd({ t: 'trade', act: 'silver', n: Number($('#tr-silver').value) || 0 });
    const ok = body.querySelector('[data-tr-ok]'); if (ok) ok.onclick = () => cmd({ t: 'trade', act: 'ok' });
    const cc = body.querySelector('[data-tr-cancel]'); if (cc) cc.onclick = () => closeWin('trade');
  }
  if (k === 'style') {
    // 미리보기 캔버스는 하나를 계속 씀 (창을 다시 그려도 WebGL을 새로 만들지 않게)
    if (!app.styleCanvas) { app.styleCanvas = document.createElement('canvas'); app.styleCanvas.className = 'cr-preview'; }
    const holder = body.querySelector('#st-prev');
    if (holder) { holder.appendChild(app.styleCanvas); W3.preview(app.styleCanvas, app.sheet.base, app.sheet.classes[app.sheet.classes.length - 1].id, { ...app.sheet.look, ...app.style }, myEq()); }
    for (const b of body.querySelectorAll('[data-sty]')) b.onclick = () => { const key = b.dataset.sty; app.style[key] = key === 'face' ? Number(b.dataset.v) : b.dataset.v; renderWin('style'); };
    for (const b of body.querySelectorAll('[data-sty-tab]')) b.onclick = () => { app.styleTab = b.dataset.styTab; renderWin('style'); };
    const sp = body.querySelector('[data-sty-spin]'); if (sp) sp.onclick = (ev) => { ev.stopPropagation(); app.styleSpin = app.styleSpin ? 0 : Math.PI; W3.previewSpin(app.styleSpin); };
    const rd = body.querySelector('[data-sty-rand]'); if (rd) rd.onclick = () => {
      const ST = app.cat.style, own = new Set(app.sheet.owned || []);
      for (const k of ST.slots) { if (k === 'title') continue; const opts = Object.entries(ST.items[k]).filter(([v, it]) => (it.p === 0 && !it.ev && !it.tok) || own.has(`${k}:${v}`)).map(([v]) => v); app.style[k] = opts[Math.floor(Math.random() * opts.length)]; }
      renderWin('style');
    };
    const rs = body.querySelector('[data-sty-reset]'); if (rs) rs.onclick = () => { app.style = null; renderWin('style'); };
    const by = body.querySelector('[data-sty-buy]'); if (by) by.onclick = () => { cmd({ t: 'restyle', look: app.style }); };
  }
  if (k === 'emote') {
    for (const b of body.querySelectorAll('[data-emo]')) b.onclick = () => { cmd({ t: 'emote', e: Number(b.dataset.emo) }); closeWin('emote'); };
  }
  for (const b of body.querySelectorAll('[data-autopot]')) b.onclick = () => { setAutoPot(b.dataset.autopot, Number(b.dataset.n)); renderWin('menu'); };
  for (const r of body.querySelectorAll('[data-vol]')) { r.oninput = () => Sound.setVol(r.dataset.vol, Number(r.value) / 100); r.onchange = () => { if (r.dataset.vol === 'sfx') Sound.play('hit'); }; }
  for (const b of body.querySelectorAll('[data-gfx]')) b.onclick = () => { W3.setGfx(b.dataset.gfx); renderWin('menu'); };
  for (const b of body.querySelectorAll('[data-menu]')) b.onclick = () => {
    const a = b.dataset.menu;
    if (a === 'save') send({ t: 'save' });
    if (a === 'guide') openGuide();
    if (a === 'sound') { Sound.toggle(); renderWin('menu'); }
    if (a === 'music') { Sound.toggleMusic(); renderWin('menu'); }
    if (a === 'invite') { closeWin('menu'); $('#btn-copy').click(); toast(`방 코드: ${app.room.code}`); }
    if (a === 'leave') { closeAllWins(); send({ t: 'leave' }); }
  };
}

// ───────────── 도움말 ─────────────
function openGuide() {
  const m = $('#modal');
  m.querySelector('.modal-inner').innerHTML = `<div class="guide"><h2>📖 별빛 순례자 — 게임 방법</h2>
    <p>하늘의 별이 하나씩 꺼져 가고 있어요. 두 순례자가 함께 일곱 지역을 지나며 보스를 물리치고 별을 되찾는 <b>쿼터뷰 액션 RPG</b>입니다.</p>
    <h3>조작</h3>
    <table>
      <tr><td><kbd>W A S D</kbd> / 방향키</td><td>이동</td></tr>
      <tr><td>마우스 왼쪽 누르고 있기 / <kbd>Space</kbd></td><td>마우스 쪽으로 기본 공격</td></tr>
      <tr><td><kbd>1</kbd>~<kbd>8</kbd></td><td>스킬 (마우스가 가리키는 곳으로)</td></tr>
      <tr><td><kbd>Q</kbd> / <kbd>E</kbd></td><td>HP 물약 / SP 물약</td></tr>
      <tr><td><kbd>F</kbd></td><td>말 걸기 · 차원문 · 석상 · 쓰러진 동료 일으키기</td></tr>
      <tr><td><kbd>C</kbd> <kbd>I</kbd> <kbd>K</kbd> <kbd>J</kbd> <kbd>M</kbd></td><td>캐릭터 · 가방 · 스킬 · 퀘스트 · 지도</td></tr>
      <tr><td><kbd>Enter</kbd> / <kbd>Esc</kbd></td><td>채팅 / 창 닫기·메뉴</td></tr>
      <tr><td>마우스 휠</td><td>화면 확대·축소</td></tr>
    </table>
    <h3>성장</h3>
    <ul>
      <li><b>기본 레벨</b>이 오르면 HP·SP가 다 차고 <b>스탯 포인트</b>를 받아요 (힘·체력·지능·정신·민첩).</li>
      <li><b>클래스 레벨</b>은 지금 클래스의 숙련도예요. 오를 때마다 그 클래스의 <b>스킬 포인트</b>를 받아요. 스킬은 최대 5레벨.</li>
      <li>클래스 레벨이 10이 되면 마을의 <b>교관 이든</b>에게서 다음 랭크 클래스로 <b>전직</b>해요. 이전 클래스 스킬도 계속 쓸 수 있어서, 고른 조합에 따라 전혀 다른 캐릭터가 돼요. (최대 4랭크)</li>
      <li>몬스터는 장비를 떨어뜨려요. 빛기둥 색이 등급이에요: <span class="tc0">일반</span> · <span class="tc1">고급</span> · <span class="tc2">희귀</span> · <span class="tc3">영웅</span> · <span class="tc4">전설</span>.</li>
    </ul>
    <h3>둘이서</h3>
    <ul>
      <li>같은 지역에 있으면 경험치·실버·퀘스트 처치 수를 <b>둘 다</b> 받아요.</li>
      <li>HP가 0이 되면 쓰러져요. 동료가 곁에서 <kbd>F</kbd>를 3초 누르면 일어나요. 사제의 「부활」은 바로 살려요.</li>
      <li>보스는 <b style="color:#ff6050">빨간 장판</b>으로 공격을 미리 알려요. 빨갛게 차오르기 전에 피하세요!</li>
      <li>둘 중 한 명이 연 지역은 함께 갈 수 있어요. 캐릭터는 이 컴퓨터(방장)에 저장돼요.</li>
    </ul>
    <div class="row-end"><button class="primary" id="guide-close">닫기</button></div></div>`;
  m.classList.remove('hidden');
  $('#guide-close').onclick = () => m.classList.add('hidden');
  m.onclick = (e) => { if (e.target === m) m.classList.add('hidden'); };
}

boot();
