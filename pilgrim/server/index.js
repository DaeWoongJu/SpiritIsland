'use strict';
// 별빛 순례자 서버: 정적 파일 + WebSocket 방 + 실시간 월드 + 캐릭터 저장
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { exec } = require('child_process');
const { WebSocketServer } = require('ws');
const { World, DT, newChar, makeItem } = require('./game/game');
const D = require('./game/data');
const { MAPS } = require('./game/maps');

const PORT = Number(process.env.PORT) || 3700;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const THREE_DIR = path.dirname(path.dirname(require.resolve('three')));
const SAVE_DIR = path.join(process.env.SAVE_DIR || path.join(__dirname, '..', '..', 'saves'), 'pilgrim');
const MAX_PLAYERS = 2;
const COLORS = ['#58b8f8', '#f8a058'];
const BOT_NAME = 'AI 동료 루미';
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

// ───────────── 캐릭터 저장 ─────────────
const Chars = {
  file: (id) => path.join(SAVE_DIR, id + '.json'),
  load(id) { if (!ID_RE.test(String(id))) return null; try { return JSON.parse(fs.readFileSync(this.file(id), 'utf8')); } catch { return null; } },
  save(c) {
    if (!c || !ID_RE.test(c.id)) return;
    try {
      fs.mkdirSync(SAVE_DIR, { recursive: true });
      const tmp = this.file(c.id) + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify({ ...c, savedAt: Date.now() }));
      fs.renameSync(tmp, this.file(c.id));
    } catch (e) { console.error('[저장 실패]', e.message); }
  },
  remove(id) { if (ID_RE.test(String(id))) try { fs.unlinkSync(this.file(id)); } catch { /* 없음 */ } },
  list() {
    let names = [];
    try { names = fs.readdirSync(SAVE_DIR).filter((f) => f.endsWith('.json')); } catch { return []; }
    const out = [];
    for (const f of names) {
      try {
        const c = JSON.parse(fs.readFileSync(path.join(SAVE_DIR, f), 'utf8'));
        if (c.isBot) continue;
        out.push({ id: c.id, name: c.name, base: c.base, lv: c.lv, look: c.look, classes: c.classes.map((x) => x.id), zone: c.zone, savedAt: c.savedAt || 0, cleared: !!c.cleared });
      } catch { /* 깨진 파일 무시 */ }
    }
    return out.sort((a, b) => b.savedAt - a.savedAt);
  },
};

// ───────────── 카탈로그 (처음 접속할 때 한 번) ─────────────
const round1 = (v) => Math.round(v * 10) / 10;
const CATALOG = {
  base: D.BASE, classes: D.CLASSES, advance: D.ADVANCE, pets: D.PETS, zones: D.ZONES, themes: D.THEMES, npcs: D.NPCS, quests: D.QUESTS,
  potions: D.POTIONS, enhance: D.ENHANCE, gather: D.GATHER, mats: D.MATS, profs: D.PROFS, cons: D.CONS, recipes: D.RECIPES, profNeed: Array.from({ length: D.PROF_MAX + 1 }, (_, i) => D.profNeed(i)), profMax: D.PROF_MAX, shrines: D.SHRINES, chapters: D.CHAPTERS, rarity: D.RARITY, slots: D.SLOTS, sets: D.SETS, bossTraits: D.BOSS_TRAITS, mounts: D.MOUNTS, medalShop: D.MEDAL_SHOP, style: D.STYLE, statNames: D.STAT_NAMES, statDesc: D.STAT_DESC, bonusNames: D.BONUS_NAMES, colors: COLORS,
  mobs: Object.fromEntries(Object.entries(D.MOBS).map(([k, m]) => [k, { id: k, name: m.name, shape: m.shape, color: m.color, c2: m.c2, size: m.size, boss: !!m.boss, fly: !!m.fly, ai: m.ai, passive: !!m.passive, traits: m.traits, tip: m.tip }])),
  consts: { maxLv: D.MAX_LV, classMax: D.CLASS_MAX, maxRank: D.MAX_RANK, rankLv: D.RANK_LV, skillMax: D.SKILL_MAX, invMax: 40, taskMedals: D.TASK.medals },
  maps: MAPS.map((m) => ({ ...m, props: m.props.map((p) => ({ ...p, x: round1(p.x), y: round1(p.y), r: round1(p.r), s: round1(p.s), rot: round1(p.rot) })) })),
};
const CATALOG_JSON = JSON.stringify(CATALOG);

// ───────────── HTTP ─────────────
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.glb': 'model/gltf-binary', '.md': 'text/plain; charset=utf-8' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/health') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok'); return; }
  if (url.pathname === '/catalog.json') { res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-cache' }); res.end(CATALOG_JSON); return; }
  let p = decodeURIComponent(url.pathname);
  if (p.startsWith('/vendor/three/')) {
    const file = path.normalize(path.join(THREE_DIR, p.slice('/vendor/three/'.length)));
    if (!file.startsWith(THREE_DIR) || !/^(build|examples[\\/]jsm)[\\/]/.test(path.relative(THREE_DIR, file))) { res.writeHead(403); res.end(); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); res.end('Not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'public, max-age=86400' });
      res.end(data);
    });
    return;
  }
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, p));
  if (!file.startsWith(PUBLIC_DIR)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': file.endsWith('.glb') ? 'public, max-age=604800' : 'no-cache' });
    res.end(data);
  });
});

// ───────────── 방 ─────────────
const rooms = new Map();
const sessions = new Map(); // token → { roomCode, playerId }

function makeCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do { code = Array.from({ length: 4 }, () => chars[crypto.randomInt(chars.length)]).join(''); } while (rooms.has(code));
  return code;
}
function send(ws, msg) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); }
const humans = (room) => room.players.filter((p) => !p.bot);
const online = (p) => p.bot || !!(p.ws && p.ws.readyState === 1);
const charInUse = (id) => { for (const r of rooms.values()) for (const p of r.players) if (p.charId === id) return true; return false; };

function roomInfo(room) {
  return {
    code: room.code, hostId: room.hostId, started: !!room.world, maxPlayers: MAX_PLAYERS,
    players: room.players.map((p, i) => {
      const c = p.charId && (room.world?.player(p.id)?.char || Chars.load(p.charId));
      return { id: p.id, name: p.name, bot: !!p.bot, color: COLORS[i], connected: online(p), inWorld: !!room.world?.player(p.id),
        char: c ? { id: c.id, name: c.name, base: c.base, lv: c.lv, classes: c.classes.map((x) => x.id), look: c.look } : null };
    }),
    chat: room.chat.slice(-60),
  };
}
function broadcastRoom(room) {
  const info = roomInfo(room);
  for (const p of humans(room)) send(p.ws, { t: 'room', room: info, you: p.id });
}
function say(room, text) { room.chat.push({ name: '안내', text, at: Date.now() }); if (room.chat.length > 120) room.chat.shift(); }

/** AI 동료 캐릭터: 방장 캐릭터에 딸린 저장 파일 */
function botChar(room) {
  const host = room.players.find((p) => p.id === room.hostId);
  const hc = host && Chars.load(host.charId);
  const id = 'bot-' + (hc ? hc.id : 'x');
  let c = Chars.load(id);
  if (!c) {
    const base = hc && hc.base === 'cl' ? 'sw' : 'cl';
    c = newChar({ id, name: BOT_NAME, base, look: { hair: '#f8d8a0', cloth: D.BASE[base].color } });
    c.isBot = true;
  }
  return c;
}

function enterWorld(room, p) {
  const w = room.world;
  if (!w || w.player(p.id)) return;
  if (p.bot) {
    const host = room.players.find((x) => x.id === room.hostId);
    const c = botChar(room);
    p.charId = c.id;
    const hp = w.player(host.id);
    // 방장보다 너무 뒤처지지 않게
    if (hp && c.lv < hp.char.lv - 2) { const add = hp.char.lv - 1 - c.lv; c.lv += add; c.statPts += add; c.exp = 0; }
    w.addPlayer(p.id, c, { bot: true, leader: room.hostId });
    if (hp) w.place(w.player(p.id), hp.zone, hp.x + 1, hp.y + 1);
    return;
  }
  const c = Chars.load(p.charId);
  if (!c) return;
  const wp = w.addPlayer(p.id, c);
  // 동료가 있는 곳 근처에서 시작 (같은 지역에 갈 수 있으면)
  const mate = w.players.find((x) => x !== wp && !x.bot);
  if (mate && w.unlocked(mate.zone) && mate.zone !== 0) w.place(wp, mate.zone, mate.x + 1, mate.y + 1);
  say(room, `${c.name}님이 세계에 들어왔어요.`);
}

function startGame(room) {
  if (!room.players.filter((p) => !p.bot).every((p) => p.charId)) return '모두 캐릭터를 골라야 시작할 수 있어요.';
  room.world = new World();
  room.tickN = 0;
  for (const p of room.players.filter((x) => !x.bot)) enterWorld(room, p);
  for (const p of room.players.filter((x) => x.bot)) enterWorld(room, p);
  clearInterval(room.loop);
  room.loop = setInterval(() => stepRoom(room), DT * 1000);
  for (const p of humans(room)) sendStart(room, p);
  broadcastRoom(room);
  return null;
}
function sendStart(room, p) {
  if (!room.world || !room.world.player(p.id)) return;
  const wp = room.world.player(p.id);
  send(p.ws, { t: 'start', you: p.id });
  send(p.ws, { t: 'sheet', s: room.world.sheet(wp) });
}

function saveRoom(room) {
  if (!room.world) return;
  for (const wp of room.world.players) Chars.save(room.world.saveChar(wp));
}

function stepRoom(room) {
  const w = room.world;
  if (!w) { clearInterval(room.loop); return; }
  if (!humans(room).some((p) => online(p) && w.player(p.id))) return; // 아무도 없으면 멈춤
  w.tick();
  room.tickN++;
  for (const p of humans(room)) {
    if (!online(p)) continue;
    const wp = w.player(p.id);
    if (!wp) continue;
    const v = w.view(p.id);
    p.ws.send(JSON.stringify({ t: 'tick', v }));
    if (wp.dirty && room.tickN % 3 === 0) { wp.dirty = false; send(p.ws, { t: 'sheet', s: w.sheet(wp) }); }
  }
  if (w.msgs.length) for (const m of w.msgs) say(room, m.text);
  if (w.msgs.length) broadcastRoom(room);
  w.flush();
  if (room.tickN % (30 / DT) === 0) saveRoom(room); // 30초마다 자동 저장
}

function stopGame(room) {
  saveRoom(room);
  clearInterval(room.loop);
  room.world = null;
}

function cleanupRooms() {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (humans(room).some(online)) room.lastActive = now;
    else if (now - room.lastActive > 30 * 60 * 1000) {
      for (const p of room.players) if (p.token) sessions.delete(p.token);
      stopGame(room);
      rooms.delete(code);
    }
  }
}
setInterval(cleanupRooms, 60 * 1000).unref();

function newRoom() {
  const code = makeCode();
  const r = { code, hostId: null, players: [], world: null, chat: [], lastActive: Date.now() };
  rooms.set(code, r);
  return r;
}

// ───────────── WebSocket ─────────────
const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  let token = null;
  let room = null;
  let player = null;
  const fail = (msg) => send(ws, { t: 'error', msg });
  const isHost = () => room && player && room.hostId === player.id;

  const attach = (r, p) => {
    room = r; player = p;
    if (p.ws && p.ws !== ws) { try { p.ws.close(); } catch { /* 무시 */ } }
    p.ws = ws;
    sessions.set(token, { roomCode: r.code, playerId: p.id });
    r.lastActive = Date.now();
    broadcastRoom(r);
    sendStart(r, p);
  };

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg.t !== 'string') return;
    switch (msg.t) {
      case 'hello': {
        token = typeof msg.token === 'string' && msg.token.length >= 16 ? msg.token.slice(0, 64) : crypto.randomBytes(16).toString('hex');
        send(ws, { t: 'welcome', token, chars: Chars.list(), lan: lanAddresses().map((ip) => `http://${ip}:${PORT}`) });
        const sess = sessions.get(token);
        if (sess && rooms.has(sess.roomCode)) {
          const r = rooms.get(sess.roomCode);
          const p = r.players.find((x) => x.id === sess.playerId);
          if (p) attach(r, p);
        }
        break;
      }
      case 'chars': send(ws, { t: 'chars', chars: Chars.list() }); break;
      case 'newChar': {
        const name = cleanName(msg.name);
        if (!D.BASE[msg.base]) return fail('클래스를 고르세요.');
        if (Chars.list().some((c) => c.name === name)) return fail('같은 이름의 캐릭터가 이미 있어요.');
        const hex = (v, d) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d);
        const c = newChar({ id: 'c' + crypto.randomBytes(6).toString('hex'), name, base: msg.base, look: { cloth: hex(msg.look?.cloth, D.BASE[msg.base].color), face: Math.abs(Number(msg.look?.face) | 0) % 5, sex: msg.look?.sex, hs: msg.look?.hs, hc: hex(msg.look?.hc, undefined), ec: hex(msg.look?.ec, undefined) } });
        Chars.save(c);
        send(ws, { t: 'chars', chars: Chars.list(), made: c.id });
        break;
      }
      case 'delChar': {
        if (charInUse(msg.id)) return fail('지금 사용 중인 캐릭터는 지울 수 없어요.');
        Chars.remove(msg.id);
        Chars.remove('bot-' + msg.id);
        send(ws, { t: 'chars', chars: Chars.list() });
        break;
      }
      case 'create': case 'solo': {
        if (!token) return fail('먼저 연결하세요.');
        if (room) return fail('이미 방에 있습니다.');
        const c = Chars.load(msg.char);
        if (!c) return fail('캐릭터를 먼저 고르세요.');
        if (charInUse(c.id)) return fail('그 캐릭터는 다른 방에서 쓰고 있어요.');
        const r = newRoom();
        const p = { id: crypto.randomBytes(6).toString('hex'), name: c.name, token, ws: null, charId: c.id };
        r.players.push(p);
        r.hostId = p.id;
        if (msg.t === 'solo' && msg.bot) r.players.push({ id: 'bot-' + crypto.randomBytes(4).toString('hex'), name: BOT_NAME, bot: true });
        attach(r, p);
        if (msg.t === 'solo') { const err = startGame(r); if (err) fail(err); }
        break;
      }
      case 'join': {
        if (!token) return fail('먼저 연결하세요.');
        if (room) return fail('이미 방에 있습니다.');
        const code = String(msg.code || '').trim().toUpperCase();
        const r = rooms.get(code);
        if (!r) return fail('방을 찾을 수 없습니다: ' + code);
        const c = Chars.load(msg.char);
        if (!c) return fail('캐릭터를 먼저 고르세요.');
        if (charInUse(c.id)) return fail('그 캐릭터는 이미 사용 중이에요.');
        const bi = r.players.findIndex((p) => p.bot);
        if (bi < 0 && r.players.length >= MAX_PLAYERS) return fail(`방이 가득 찼습니다 (최대 ${MAX_PLAYERS}명).`);
        const p = { id: crypto.randomBytes(6).toString('hex'), name: c.name, token, ws: null, charId: c.id };
        if (bi >= 0) { if (r.world) { r.world.removePlayer(r.players[bi].id); saveBot(r, r.players[bi]); } r.players.splice(bi, 1, p); } else r.players.push(p);
        if (r.world) enterWorld(r, p); // 진행 중인 세계에 바로 합류
        attach(r, p);
        break;
      }
      case 'leave': {
        if (!room || !player) return;
        sessions.delete(token);
        if (room.world) {
          const wp = room.world.player(player.id);
          if (wp) { Chars.save(room.world.saveChar(wp)); room.world.removePlayer(player.id); }
        }
        room.players = room.players.filter((p) => p !== player);
        if (!humans(room).length) { stopGame(room); rooms.delete(room.code); } else {
          if (room.hostId === player.id) room.hostId = humans(room)[0].id;
          say(room, `${player.name}님이 나갔어요.`);
          broadcastRoom(room);
        }
        room = null; player = null;
        send(ws, { t: 'left', chars: Chars.list() });
        break;
      }
      case 'addBot': case 'removeBot': {
        if (!room || !isHost()) return;
        if (msg.t === 'addBot') {
          if (room.players.length >= MAX_PLAYERS) return fail('이미 2명이에요.');
          const b = { id: 'bot-' + crypto.randomBytes(4).toString('hex'), name: BOT_NAME, bot: true };
          room.players.push(b);
          if (room.world) enterWorld(room, b);
        } else {
          for (const b of room.players.filter((p) => p.bot)) { saveBot(room, b); room.world?.removePlayer(b.id); }
          room.players = room.players.filter((p) => !p.bot);
        }
        broadcastRoom(room);
        break;
      }
      case 'start': {
        if (!room || room.world) return;
        if (!isHost()) return fail('방장만 시작할 수 있습니다.');
        const err = startGame(room);
        if (err) fail(err);
        break;
      }
      case 'in': { if (room && room.world && player) room.world.input(player.id, msg); break; }
      case 'cmd': {
        if (!room || !room.world || !player) return;
        const r = room.world.command(player.id, msg.c);
        if (typeof r === 'string') fail(r);
        const wp = room.world.player(player.id);
        if (wp && wp.dirty) { wp.dirty = false; send(ws, { t: 'sheet', s: room.world.sheet(wp) }); }
        break;
      }
      case 'save': { if (room) { saveRoom(room); send(ws, { t: 'saved' }); } break; }
      case 'debug': {
        if (process.env.TEST_HOOKS !== '1' || !room || !room.world) return;
        const wp = room.world.player(player.id);
        if (msg.exp) room.world.gainExp(wp, msg.exp, room.world.zone(wp.zone));
        if (msg.zone !== undefined) { wp.char.maxZone = Math.max(wp.char.maxZone, msg.zone); room.world.travel(wp, msg.zone, 'start'); }
        if (msg.silver) wp.char.silver += msg.silver;
        if (msg.pos) { wp.x = msg.pos[0]; wp.y = msg.pos[1]; }
        if (msg.god) { wp.S.mhp *= 20; wp.hp = wp.S.mhp; }
        if (msg.give) { const it = makeItem(msg.give[0], msg.give[1], msg.give[2]); it.lv = 1; wp.char.inv.push(it); room.world.command(player.id, { t: 'equip', uid: it.uid }); }
        if (msg.fb) room.world.zone(wp.zone).fbAt = 0;
        if (msg.ev) room.world.evAt = 0;
        if (msg.cls) room.world.debugClass(wp, msg.cls);
        if (msg.sig) { const z = room.world.zone(wp.zone); if (z.boss) { z.boss.engaged = true; room.world.bossSig(z, z.boss, wp, msg.sig); } }
        if (msg.ownAll) { for (const [slot, items] of Object.entries(D.STYLE.items)) for (const k of Object.keys(items)) wp.char.owned = [...new Set([...(wp.char.owned || []), slot + ':' + k])]; }
        if (msg.medals) wp.char.medals = (wp.char.medals || 0) + msg.medals;
        if (msg.mount) { wp.char.mounts = [...new Set([...(wp.char.mounts || []), msg.mount])]; wp.char.mount = msg.mount; }
        if (msg.wb) { const W = room.world.wb; if (W) { W.next = room.world.time + msg.wb; W.warned = {}; } }
        if (msg.dgopen) { const z = room.world.zone(wp.zone); if (z.map.dungeon) { const g = room.world.dg(z); for (const d of z.map.dungeon.doors) g.open[d.id] = 1; } }
        if (msg.bossz) { const z = room.world.zone(wp.zone); z.bossAt = room.world.time; }
        wp.dirty = true;
        break;
      }
      case 'chat': {
        if (!room || !player) return;
        const text = String(msg.text || '').slice(0, 200).trim();
        if (!text) return;
        room.chat.push({ name: player.name, text, at: Date.now() });
        if (room.chat.length > 120) room.chat.shift();
        broadcastRoom(room);
        break;
      }
      default:
    }
  });

  ws.on('close', () => {
    if (room && player && player.ws === ws) {
      player.ws = null;
      saveRoom(room);
      broadcastRoom(room);
    }
  });
});

function saveBot(room, b) {
  const wp = room.world && room.world.player(b.id);
  if (wp) { const c = room.world.saveChar(wp); c.isBot = true; Chars.save(c); }
}

function cleanName(name) {
  const s = String(name || '').replace(/[\s]+/g, ' ').replace(/[<>]/g, '').trim().slice(0, 12);
  return s || '순례자' + crypto.randomInt(100, 999);
}
function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  return out;
}
function openBrowser(url) {
  const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd, () => {});
}

// 끌 때 저장
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { for (const r of rooms.values()) saveRoom(r); process.exit(0); });

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n[오류] ${PORT}번 포트가 이미 사용 중입니다. 별빛 순례자 서버가 이미 켜져 있는지 확인하세요.`);
    if (process.argv.includes('--open')) openBrowser(`http://localhost:${PORT}`);
  } else console.error(err);
  process.exitCode = 1;
});

server.listen(PORT, () => {
  const line = '─'.repeat(52);
  console.log(`\n${line}\n  🌟 별빛 순례자 서버가 실행되었습니다\n${line}`);
  console.log(`  내 컴퓨터에서 접속   : http://localhost:${PORT}`);
  const lan = lanAddresses();
  if (lan.length) console.log('  같은 와이파이 친구   : ' + lan.map((ip) => `http://${ip}:${PORT}`).join('  또는  '));
  console.log('  멀리 있는 친구       : 새 창에서 "npm run share:pilgrim" 실행 → 나오는 https 주소 공유');
  console.log(`  캐릭터 저장 위치     : ${SAVE_DIR}`);
  console.log(`  종료하려면 이 창을 닫거나 Ctrl+C 를 누르세요.\n${line}\n`);
  if (process.argv.includes('--open')) openBrowser(`http://localhost:${PORT}`);
});

module.exports = { server };
