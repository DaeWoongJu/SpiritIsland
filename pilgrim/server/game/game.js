'use strict';
// 별빛 순례자 — 실시간 월드 시뮬레이션 (서버가 모든 계산, 화면은 결과만 그림)
const D = require('./data');
const { MAPS, inWater, propHit } = require('./maps');

const DT = 0.05; // 1틱 = 0.05초
/** 구르기(회피): 거리, 걸리는 시간, 무적 시간, 재사용 대기 */
const DODGE = { dist: 4.2, dur: 0.28, inv: 0.42, cd: 2.2 };
const INV_MAX = 40, BAG_MAX = 80, BANK_MAX = 60;
const invMax = (c) => Math.min(BAG_MAX, c.bag || INV_MAX);
/** 가방 넓히기 값 (실버, 넓힐수록 비싸요) */
const bagCost = (c) => Math.round(2000 * Math.pow(1.6, ((c.bag || INV_MAX) - INV_MAX) / 5));
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const r1 = (v) => Math.round(v * 10) / 10;
const xy = ([x, y]) => ({ x, y });
const dirName = (a) => ['동쪽', '남동쪽', '남쪽', '남서쪽', '서쪽', '북서쪽', '북쪽', '북동쪽'][((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];

// ───────────── 캐릭터 (저장되는 부분) ─────────────
/** 클래스를 얻으면 그 클래스 스킬 3개를 모두 1레벨로 배우고 단축키 빈칸에 넣음 */
/** 클래스마다 처음부터 1레벨로 주는 스킬 */
function baseSkills(c) { return new Set(c.classes.flatMap((x) => (D.CLASSES[x.id] ? D.CLASSES[x.id].skills.map((sk) => sk.id) : []))); }
/** 초기화하면 돌려받을 포인트 */
function skillRefund(c) { const base = baseSkills(c); return Object.entries(c.skills).reduce((a, [id, lv]) => a + Math.max(0, (lv | 0) - (base.has(id) ? 1 : 0)), 0) + Object.values(c.mastery || {}).reduce((a, v) => a + (v | 0), 0); }
/** 초기화 값: 처음 한 번은 무료, 그다음은 레벨 × 100 은화 */
function resetCost(c) { return c.resets ? c.lv * 100 : 0; }
function learnClass(c, cls) {
  for (const sk of D.CLASSES[cls].skills) {
    if (!c.skills[sk.id]) c.skills[sk.id] = 1;
    if (!c.hotbar.includes(sk.id)) { const i = c.hotbar.indexOf(null); if (i >= 0) c.hotbar[i] = sk.id; }
  }
}
/** 전직하면 새 랭크 스킬을 단축키 앞쪽(1~6)에, 예전 스킬은 뒤로 */
function frontHotbar(c, cls) {
  const nw = D.CLASSES[cls].skills.map((x) => x.id);
  const rest = c.hotbar.filter((h) => h && !nw.includes(h));
  c.hotbar = [...nw, ...rest].slice(0, 12);
  while (c.hotbar.length < 12) c.hotbar.push(null);
}
/** 캐릭터 만들 때 고를 수 있는 것: 성별 · 머리 모양 · 머리색 · 눈 색 */
const START_HAIR = { f: ['long', 'twin', 'pony', 'bob', 'buns'], m: ['none', 'spiky', 'ahoge', 'bob'] };
function pickLook(look) {
  const o = {};
  o.sex = look?.sex === 'f' ? 'f' : 'm';
  const hex = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : null);
  if (hex(look?.hc)) o.hc = look.hc;
  if (hex(look?.ec)) o.ec = look.ec;
  const hs = START_HAIR[o.sex];
  o.hair = hs.includes(look?.hs) ? look.hs : hs[0];
  o.eyes = o.sex === 'f' ? 'big' : 'round';
  o.brow = 'soft';
  o.mouth = 'smile';
  return o;
}
function newChar({ id, name, base, look }) {
  const b = D.BASE[base] ? base : 'sw';
  const c = {
    id, name, base: b, look: { cloth: look?.cloth || D.BASE[b].color, face: look?.face | 0, ...pickLook(look) },
    mats: {}, profs: {}, cons: {}, glv: {},
    lv: 1, exp: 0, statPts: 0, alloc: { str: 0, con: 0, int: 0, spr: 0, dex: 0 },
    classes: [{ id: b, lv: 1, exp: 0 }], skills: {}, skillPts: { all: 1 }, spv: 2,
    inv: [], equip: Object.fromEntries(Object.keys(D.SLOTS).map((k) => [k, null])), silver: 100, pots: { hp: 5, sp: 3 },
    quest: 0, qprog: 0, medals: 0, bag: INV_MAX, bank: [], mounts: [], mount: null, tasks: {}, maxZone: 1, zone: 0, hotbar: Array(12).fill(null), created: Date.now(), playTime: 0, kills: 0,
  };
  // 고른 머리 모양 · 눈은 처음부터 가진 것으로
  c.owned = [`hair:${c.look.hair}`, `eyes:${c.look.eyes}`];
  // 첫 스킬은 처음부터 배운 채로 시작
  learnClass(c, b);
  c.equip.weapon = makeItem(1, 0, D.BASE[b].weapon, 0.6);
  c.equip.armor = makeItem(1, 0, b === 'mg' || b === 'cl' ? 'robe' : 'armor', 0.6);
  return c;
}

/** 선분 (ax,ay)-(bx,by) 이 원 (cx,cy,r) 을 지나는지 (기둥 뒤 숨기 판정) */
function segCircle(ax, ay, bx, by, cx, cy, r) {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((cx - ax) * dx + (cy - ay) * dy) / L)) : 0;
  return Math.hypot(ax + t * dx - cx, ay + t * dy - cy) < r && t > 0.05 && t < 0.98;
}
/** 채집 숙련도 (캔 횟수로 오름) */
/** 채집 숙련도: 쓸수록 오름 (깊은 지역 · 희귀 채집일수록 숙련 경험이 많아요) */
const GLV_MAX = 50;
/** 교환에 올릴 수 있는 것: 만든 것(cons) 또는 재료('m:재료id') → [담긴 곳, 키] */
function tradeBag(ch, id) {
  id = String(id || '');
  if (id.startsWith('m:')) { const k = id.slice(2); if (!D.MATS[k]) return [null]; ch.mats = ch.mats || {}; return [ch.mats, k]; }
  if (!D.CONS[id]) return [null];
  ch.cons = ch.cons || {}; return [ch.cons, id];
}
function gatherLv(ch, k) { return Math.min(GLV_MAX, 1 + Math.floor(Math.sqrt((ch.glv?.[k] || 0) / 2))); }
function glvNext(lv) { return 2 * lv * lv; }
/** 제작 재료 묶음: 'herb2' = 2장 약초 아무거나 (지역 약초 · 옛 약초, 희귀는 2개 몫) */
function poolOf(key) {
  const m = /^(herb|ore|fish|wood)(\d)$/.exec(key);
  if (!m) return null;
  const out = [[key, 1]];
  for (const [id, M] of Object.entries(D.MATS)) if (M.zone && M.kind === m[1] && M.g === +m[2]) out.push([id, M.rare ? 2 : 1]);
  return out.sort((a, b) => a[1] - b[1]);
}
const POOLS = {};
function matHave(ch, key) {
  const P = POOLS[key] !== undefined ? POOLS[key] : (POOLS[key] = poolOf(key));
  if (!P) return ch.mats[key] || 0;
  return P.reduce((s, [id, w]) => s + (ch.mats[id] || 0) * w, 0);
}
function matTake(ch, key, v) {
  const P = POOLS[key] !== undefined ? POOLS[key] : (POOLS[key] = poolOf(key));
  if (!P) { ch.mats[key] -= v; return; }
  for (const [id, w] of P) {
    while (v > 0 && (ch.mats[id] || 0) > 0) { ch.mats[id]--; v -= w; }
    if (v <= 0) break;
  }
}
/** 강화 비용 */
function enhanceCost(it) { const en = it.en || 0; return { silver: Math.round((it.price || 100) * (1 + en) * 1.5), shards: 1 + en * 2 }; }
let itemSeq = Date.now() % 100000;
/** 장비 만들기. tier = 지역 번호(1~7) */
function makeItem(tier, rarity, baseKey, scale = 1) {
  const t = clamp(tier | 0, 1, D.ZONES.length - 1);
  const keys = Object.keys(D.ITEM_BASES);
  const base = D.ITEM_BASES[baseKey] ? baseKey : keys[Math.floor(Math.random() * keys.length)];
  const B = D.ITEM_BASES[base];
  const R = D.RARITY[clamp(rarity | 0, 0, D.RARITY.length - 1)];
  const L = D.ZONES[t].lv[0] + 2;
  const it = { uid: 'i' + (itemSeq++).toString(36) + Math.floor(Math.random() * 1296).toString(36), base, slot: B.slot, tier: t, rarity: R.id, lv: D.ZONES[t].lv[0], name: `${D.TIER_NAMES[t]} ${B.name}`, icon: B.icon, s: {} };
  if (B.slot === 'weapon') {
    const w = (10 + L * 5.5) * R.mult * scale;
    if (B.patk) it.s.patk = Math.round(w * B.patk);
    if (B.matk) it.s.matk = Math.round(w * B.matk);
    if (B.crit) it.s.crit = B.crit;
  } else if (B.slot === 'armor') {
    const a = (4 + L * 1.6) * R.mult * scale;
    it.s.def = Math.round(a * B.def);
    it.s.mdef = Math.round(a * B.mdef);
    it.s.hp = Math.round(L * 4 * R.mult * scale);
  } else if (B.slot === 'head') {
    const a = (4 + L * 1.6) * R.mult * scale;
    it.s.def = Math.round(a * B.def); it.s.mdef = Math.round(a * B.mdef); it.s.hp = Math.round(L * 4 * B.hp * R.mult * scale);
  } else if (B.slot === 'hands') {
    const w = (10 + L * 5.5) * R.mult * scale * B.atk;
    it.s.patk = Math.round(w); it.s.matk = Math.round(w); it.s.crit = B.crit;
  } else if (B.slot === 'feet') {
    const a = (4 + L * 1.6) * R.mult * scale;
    it.s.def = Math.round(a * B.def); it.s.mdef = Math.round(a * B.mdef); it.s.dex = Math.max(1, Math.round(B.dex + L * 0.05));
  }
  const nb = R.bonus + (B.slot === 'acc' ? 2 : 0);
  for (let i = 0; i < nb; i++) {
    const k = D.BONUS_KEYS[Math.floor(Math.random() * D.BONUS_KEYS.length)];
    const v = k === 'hp' ? Math.round(10 + L * rnd(3, 6)) : k === 'crit' ? Math.max(1, Math.round(L * rnd(0.04, 0.08))) : Math.max(1, Math.round(1 + L * rnd(0.06, 0.16)));
    it.s[k] = (it.s[k] || 0) + v;
  }
  it.price = Math.round((10 + L * 8) * (1 + R.id * 1.2) * (B.slot === 'acc' || B.slot === 'neck' ? 1.2 : 1));
  return it;
}
/** 세트 장비 한 부위 (그 보스가 정해진 부위를 떨어뜨림) */
function makeSetItem(setId, slot, tier, weaponBase) {
  const S = D.SETS[setId];
  const base = slot === 'weapon' ? weaponBase : slot === 'armor' ? (weaponBase === 'staff' || weaponBase === 'mace' ? 'robe' : 'armor') : { head: 'helm', hands: 'gloves', feet: 'boots' }[slot];
  const it = makeItem(tier, 5, base, 1.08);
  it.set = setId; it.name = `${S.name}의 ${D.ITEM_BASES[base].name}`;
  return it;
}
/** 입은 세트 장비 개수와 효과 */
function setBonus(c) {
  const cnt = {};
  for (const it of Object.values(c.equip)) if (it && it.set) cnt[it.set] = (cnt[it.set] || 0) + 1;
  const b = {};
  for (const [id, n] of Object.entries(cnt)) for (const [need, v] of Object.entries(D.SETS[id].bonus)) if (n >= +need) for (const [k, x] of Object.entries(v)) b[k] = (b[k] || 0) + x;
  return { cnt, b };
}
function rollRarity(boost = 0) {
  const x = Math.random();
  const r = x < 0.6 ? 0 : x < 0.86 ? 1 : x < 0.965 ? 2 : x < 0.996 ? 3 : 4;
  return Math.min(4, r + boost);
}

/** 상위 클래스 = 지금 가장 높은 랭크 클래스 */
const topClass = (c) => c.classes[c.classes.length - 1];
const rankOf = (c) => c.classes.length;

const petKey = (c) => { const k = String(c.look?.pet || '').split('~')[0]; return k && k !== 'none' ? k : null; };
/** 능력치 계산 */
function calcStats(c) {
  const B = D.BASE[c.base];
  const st = {};
  for (const k of D.STATS) st[k] = B.start[k] + Math.floor(B.growth[k] * (c.lv - 1)) + (c.alloc[k] || 0);
  const eq = { patk: 0, matk: 0, def: 0, mdef: 0, hp: 0, crit: 0 };
  for (const it of Object.values(c.equip)) if (it) for (const [k, v] of Object.entries(it.s)) { if (k in st) st[k] += v; else eq[k] = (eq[k] || 0) + v; }
  const sb = setBonus(c);
  // 데리고 다니는 펫의 작은 능력치 (친밀도가 오를수록 커져요)
  const pk = petKey(c);
  if (pk) { const pb = D.petBonus(pk, c.pets?.[pk]?.lv || 1); sb.b[pb.k] = (sb.b[pb.k] || 0) + pb.v; }
  // 📗 숙련 (남은 스킬 포인트로 올리는 작은 능력치)
  for (const [id, lv] of Object.entries(c.mastery || {})) { const m = D.MASTERY[id]; if (m && lv > 0) sb.b[m.k] = (sb.b[m.k] || 0) + m.v * Math.min(lv, D.MASTERY_MAX); }
  return {
    ...st,
    sets: sb.cnt, setB: sb.b,
    mhp: Math.round(100 + st.con * 17 + c.lv * 15 + eq.hp),
    msp: Math.round(50 + st.spr * 6 + st.int * 2 + c.lv * 3),
    patk: Math.round(10 + st.str * 2 + c.lv * 2 + eq.patk),
    matk: Math.round(10 + st.int * 2 + c.lv * 2 + eq.matk),
    def: Math.round(st.con * 0.5 + c.lv + eq.def),
    mdef: Math.round(st.spr * 0.6 + c.lv * 0.6 + eq.mdef),
    crit: Math.min(60, Math.round((5 + st.dex * 0.35 + eq.crit) * 10) / 10),
    aspd: 1 + st.dex * 0.004,
    spRegen: 1 + st.spr * 0.12,
    heal: st.spr * 3 + c.lv * 4,
  };
}

// ───────────── 월드 ─────────────
/** 겉으로 보이는 장비: [무기 등급(1~7), 무기 희귀도, 갑옷 등급, 갑옷 희귀도] */
const eqView = (c) => { const w = c.equip.weapon, a = c.equip.armor; return [w ? w.tier : 0, w ? w.rarity : 0, a ? a.tier : 0, a ? a.rarity : 0]; };
/** 보스 던전 난이도 (기본 몬스터 능력치에 곱함) */
const BOSS_HP = 1.5, BOSS_ATK = 1.25;
/** 이벤트 보스: 처음엔 서버가 켜지고 10분 뒤, 그다음엔 30분마다 */
const WB_FIRST = 600, WB_EVERY = 1800, WB_KIND = 'wb_orca';
/** 필드 보스: 처음 나오기까지(초), 쓰러진 뒤 다시 나오기까지(초), 능력치 배수 */
const FIELD_BOSS = { first: 90, every: 240, hp: 16, atk: 1.8 };
/** 기본 공격 자동 조준 거리: 근접은 사거리보다 조금 넓게, 원거리는 사거리만큼 */
const autoAimRange = (B) => (B.kind === 'arc' ? B.range + 1.2 : B.range);

class World {
  constructor() {
    this.time = 0;
    this.players = [];
    this.trades = []; // 친구끼리 장비 교환
    this.houses = {}; // 함께 쓰는 집: "마을:번호" → { by, byName, nick, items, bank, ver } (서버가 파일로 저장)
    this.zs = new Map(); // 지역 상태 (사람이 있을 때만 움직임)
    this.nextId = 1;
    this.msgs = [];
  }

  uid() { return this.nextId++; }
  player(id) { return this.players.find((p) => p.id === id); }
  zone(id) {
    let z = this.zs.get(id);
    if (!z) {
      const map = MAPS[id];
      z = { id, map, def: D.ZONES[id], mobs: [], projs: [], gz: [], warns: [], drops: [], timers: [], fx: [], groups: [], boss: null, bossAt: 0 };
      if (!map.town) {
        const zd = D.ZONES[id];
        map.spawns.forEach((s, gi) => {
          const n = 3 + (gi % 2);
          const g = { x: s.x, y: s.y, slots: [] };
          for (let i = 0; i < n; i++) g.slots.push({ mob: null, at: 0, k: zd.mobs[(gi + i) % zd.mobs.length] });
          z.groups.push(g);
        });
        z.bossAt = this.time + 3;
      }
      this.zs.set(id, z);
    }
    return z;
  }
  fx(z, e) { if (this._el && !e.el && e.k !== 'dmg') { e.el = this._el.el; e.rk = this._el.rk; } z.fx.push(e); }
  /** (테스트용) 계보를 따라 그 클래스까지 바로 올림 */
  debugClass(p, id) {
    const C = D.CLASSES[id]; if (!C) return;
    const line = C.line || id, chain = [p.char.base, ...(D.LINES[line] || [line])].slice(0, (C.rank || 2));
    p.char.classes = chain.map((c) => ({ id: c, lv: D.CLASS_MAX, exp: 0 }));
    for (const c of chain) learnClass(p.char, c);
    p.char.hotbar = Array(12).fill(null); let i = 0;
    for (const c of chain.slice(1)) for (const sk of D.CLASSES[c].skills) if (i < 12) p.char.hotbar[i++] = sk.id;
    this.recalc(p);
  }
  /** 연속기: 원래 연속기 + 전직할 때마다 이전 랭크 스킬에 「각성」 단계가 하나씩 붙음 (최대 2) */
  comboOf(ch, s) {
    const base = s.combo || [];
    if (!s.mult || ['buff', 'heal', 'summon', 'revive', 'mark'].includes(s.kind)) return base.length ? base : null;
    const up = Math.min(2, rankOf(ch) - (D.CLASSES[s.cls]?.rank || 1));
    if (up <= 0) return base.length ? base : null;
    const key = s.id + ':' + up;
    if (!this._awk) this._awk = new Map();
    if (!this._awk.has(key)) {
      const extra = [];
      for (let i = 1; i <= up; i++) extra.push(i === 1
        ? { name: `각성: ${s.name.replace(/\s*\(.*\)/, '')} 폭발`, kind: 'nova', mult: Math.round(s.mult * 0.45 * 10) / 10, radius: 3.2, hits: 1, color: '#fff0c0', status: s.status }
        : { name: `각성: ${s.name.replace(/\s*\(.*\)/, '')} 낙성`, kind: 'circle', mult: Math.round(s.mult * 0.6 * 10) / 10, range: 10, radius: 3.4, delay: 0.3, color: '#ffe080', status: { stun: 0.8 } });
      this._awk.set(key, [...base, ...extra]);
    }
    return this._awk.get(key);
  }
  /** 스킬 계열 (2랭크 이상): 이펙트 모양을 계열마다 다르게 */
  elOf(s) { const C = D.CLASSES[s.cls]; return C && C.line ? { el: C.line, rk: C.rank } : null; }
  note(p, text, kind = 'info') { if (p) (p.notes || (p.notes = [])).push({ text, kind }); }

  // ───────── 교환 ─────────
  // 둘이 각자 아이템(최대 8개)과 실버를 올리고, 둘 다 「확인」을 누르면 맞바꿈. 무엇이든 바뀌면 확인이 풀림
  tradeOf(id) { return this.trades.find((t) => t.a === id || t.b === id) || null; }
  tradeCancel(tr, msg) {
    this.trades = this.trades.filter((t) => t !== tr);
    for (const id of [tr.a, tr.b]) { const q = this.player(id); if (q) { q.dirty = true; if (msg) this.note(q, msg, 'bad'); } }
  }
  tradeCmd(p, c) {
    let tr = this.tradeOf(p.id);
    if (c.act === 'open') {
      if (tr) return '이미 교환 중이에요.';
      const o = this.player(c.to);
      if (!o || o.bot || o.id === p.id) return '교환할 수 없는 상대예요.';
      if (this.tradeOf(o.id)) return '상대가 다른 교환을 하고 있어요.';
      tr = { a: p.id, b: o.id, items: { [p.id]: [], [o.id]: [] }, silver: { [p.id]: 0, [o.id]: 0 }, cons: { [p.id]: {}, [o.id]: {} }, ok: {} };
      this.trades.push(tr);
      this.note(o, `🤝 ${p.name}님이 교환을 신청했어요.`);
      p.dirty = o.dirty = true;
      return null;
    }
    if (!tr) return null;
    const o = this.player(tr.a === p.id ? tr.b : tr.a);
    const mine = tr.items[p.id];
    switch (c.act) {
      case 'add': {
        if (mine.includes(c.uid)) return null;
        if (!p.char.inv.some((x) => x.uid === c.uid)) return '가방에 있는 아이템만 올릴 수 있어요.';
        if (mine.length >= 8) return '한 번에 8개까지 올릴 수 있어요.';
        mine.push(c.uid);
        break;
      }
      case 'remove': tr.items[p.id] = mine.filter((u) => u !== c.uid); break;
      case 'silver': tr.silver[p.id] = clamp(Math.floor(Number(c.n) || 0), 0, p.char.silver); break;
      case 'cons': { // 먹을 것 · 주문서 · 영약 (만든 것) · 재료('m:id') 올리기: n 개로 맞춤, 0 이면 내림
        const [bag, key] = tradeBag(p.char, c.id);
        if (!bag) return null;
        const have = bag[key] || 0, n = clamp(Math.floor(Number(c.n) || 0), 0, have);
        if (!have) return '가진 것만 올릴 수 있어요.';
        const mc = tr.cons[p.id];
        if (n) { if (!mc[c.id] && Object.keys(mc).length >= 12) return '한 번에 12가지까지 올릴 수 있어요.'; mc[c.id] = n; } else delete mc[c.id];
        break;
      }
      case 'ok': {
        tr.ok[p.id] = true;
        if (tr.ok[tr.a] && tr.ok[tr.b]) return this.tradeFinish(tr);
        p.dirty = true; if (o) o.dirty = true;
        return null;
      }
      case 'cancel': this.tradeCancel(tr, null); if (o) this.note(o, `${p.name}님이 교환을 취소했어요.`, 'bad'); return null;
      default: return null;
    }
    tr.ok = {}; // 바뀌면 다시 확인
    p.dirty = true; if (o) o.dirty = true;
    return null;
  }
  tradeFinish(tr) {
    const A = this.player(tr.a), B = this.player(tr.b);
    if (!A || !B) { this.tradeCancel(tr, '교환 상대가 없어요.'); return null; }
    const pick = (q) => tr.items[q.id].map((u) => q.char.inv.find((x) => x.uid === u)).filter(Boolean);
    const ga = pick(A), gb = pick(B);
    // 올려 둔 아이템을 그 사이 팔거나 꼈다면, 빼고 다시 확인받음
    if (ga.length !== tr.items[A.id].length || gb.length !== tr.items[B.id].length) {
      tr.items[A.id] = ga.map((x) => x.uid); tr.items[B.id] = gb.map((x) => x.uid); tr.ok = {}; A.dirty = B.dirty = true;
      for (const q of [A, B]) this.note(q, '올린 아이템이 바뀌었어요. 다시 확인해 주세요.', 'bad');
      return null;
    }
    const bad = (q, give, get) => q.char.inv.length - give.length + get.length > invMax(q.char) ? `${q.name}님의 가방이 가득 차요.` : q.char.silver < tr.silver[q.id] ? `${q.name}님의 실버가 부족해요.` : null;
    const consBad = (q) => Object.entries(tr.cons[q.id] || {}).some(([id, n]) => { const [bg, k] = tradeBag(q.char, id); return !bg || (bg[k] || 0) < n; }) ? `${q.name}님이 올린 물건이 모자라요.` : null;
    const err = bad(A, ga, gb) || bad(B, gb, ga) || consBad(A) || consBad(B);
    if (err) { tr.ok = {}; A.dirty = B.dirty = true; this.note(A, err, 'bad'); this.note(B, err, 'bad'); return null; }
    A.char.inv = A.char.inv.filter((x) => !ga.includes(x)).concat(gb);
    B.char.inv = B.char.inv.filter((x) => !gb.includes(x)).concat(ga);
    const sa = tr.silver[A.id], sb = tr.silver[B.id];
    A.char.silver += sb - sa; B.char.silver += sa - sb;
    const moveCons = (from, to) => { for (const [id, n] of Object.entries(tr.cons[from.id] || {})) { const [fb, k] = tradeBag(from.char, id), [tb] = tradeBag(to.char, id); fb[k] -= n; if (fb[k] <= 0) delete fb[k]; tb[k] = (tb[k] || 0) + n; } };
    moveCons(A, B); moveCons(B, A);
    this.trades = this.trades.filter((t) => t !== tr);
    for (const q of [A, B]) { q.dirty = true; this.note(q, '🤝 교환을 마쳤어요!', 'loot2'); }
    return null;
  }
  tradeView(p) {
    const tr = this.tradeOf(p.id);
    if (!tr) return null;
    const o = this.player(tr.a === p.id ? tr.b : tr.a);
    const items = (q) => (q ? tr.items[q.id].map((u) => q.char.inv.find((x) => x.uid === u)).filter(Boolean) : []);
    return { with: o ? o.name : '?', mine: items(p), theirs: items(o), ms: tr.silver[p.id], ts: o ? tr.silver[o.id] : 0, myOk: !!tr.ok[p.id], theirOk: !!(o && tr.ok[o.id]), mc: tr.cons[p.id] || {}, tc: o ? tr.cons[o.id] || {} : {} };
  }

  // ───────── 플레이어 ─────────
  addPlayer(id, char, opts = {}) {
    const old = this.player(id);
    if (old) return old;
    const p = { id, name: char.name, bot: !!opts.bot, leader: opts.leader || null, char, zone: 0, x: 0, y: 0, f: Math.PI / 2,
      hp: 1, sp: 1, dead: false, deadAt: 0, cds: {}, buffs: [], st: {}, atkCd: 0, lock: 0, slowMove: 0, potCd: 0,
      inp: { mx: 0, my: 0, ax: 0, ay: 0, atk: false }, an: 0, ak: '', lastHurt: -99, reviving: null, dirty: true, notes: [], combatUntil: 0 };
    // 예전 캐릭터: 없어진 스킬은 빼고(포인트 돌려줌), 클래스 스킬은 모두 배운 상태로
    char.skillPts = char.skillPts || {}; if (char.spv === 2 && char.skillPts.all == null) char.skillPts.all = 0;
    for (const [sid, lv] of Object.entries(char.skills)) if (!D.SKILLS[sid]) { delete char.skills[sid]; const cl = char.classes.find((x) => sid.startsWith(x.id.replace(/\d$/, '')) && /\d$/.test(x.id)); if (cl) char.skillPts.all = (char.skillPts.all || 0) + Math.max(0, lv - 1); }
    // 스킬 포인트는 이제 한 주머니: 예전 클래스별 포인트 + 레벨 보너스를 합쳐 줌
    if (char.spv !== 2) { const old = Object.values(char.skillPts || {}).reduce((a, b) => a + (b | 0), 0); char.skillPts = { all: old + Math.floor(char.lv / 3) + Math.max(0, char.classes.length - 1) }; char.spv = 2; }
    char.hotbar = char.hotbar.map((h) => (h && D.SKILLS[h] ? h : null));
    while (char.hotbar.length < 12) char.hotbar.push(null);
    for (const cl of char.classes) if (D.CLASSES[cl.id]) learnClass(char, cl.id);
    // 1장을 끝낸 캐릭터: 2장(달빛 항구 · 안개 늪)을 열어 줌
    // 새 장이 생기면 이전 장을 끝낸 캐릭터에게 다음 지역을 열어 줌
    // 장비 부위가 늘었어요: 빈 칸 만들고, 목걸이는 목걸이 칸으로
    for (const k of Object.keys(D.SLOTS)) if (!(k in char.equip)) char.equip[k] = null;
    for (const it of [...char.inv, ...Object.values(char.equip)]) if (it && it.base === 'amulet') it.slot = 'neck';
    if (char.equip.acc && char.equip.acc.slot === 'neck') { if (!char.equip.neck) char.equip.neck = char.equip.acc; else char.inv.push(char.equip.acc); char.equip.acc = null; }
    char.medals = char.medals || 0; char.bag = char.bag || INV_MAX; char.bank = char.bank || []; char.mounts = char.mounts || []; char.tasks = char.tasks || {};
    char.mats = char.mats || {}; char.profs = char.profs || {}; char.cons = char.cons || {}; char.glv = char.glv || {};
    char.furn = char.furn || {}; char.treats = char.treats || {}; char.pets = char.pets || {};
    // 예전 '혼자 쓰는 집'에 놓았던 가구는 가방으로 돌려줌 (이제 집은 사서 함께 써요)
    if (Array.isArray(char.house)) { for (const it of char.house) if (D.FURN[it[0]]) char.furn[it[0]] = (char.furn[it[0]] || 0) + 1; delete char.house; }
    const cq = D.QUESTS[char.quest];
    if (cq && char.maxZone < cq.zone) char.maxZone = cq.zone;
    p.S = calcStats(char);
    p.hp = p.S.mhp; p.sp = p.S.msp;
    this.players.push(p);
    const zid = clamp(char.zone | 0, 0, Math.min(char.maxZone, D.ZONES.length - 1));
    const m = MAPS[zid];
    this.place(p, zid, m.warp ? m.warp.x : m.arrive.start[0], m.warp ? m.warp.y + 2 : m.arrive.start[1]);
    return p;
  }
  removePlayer(id) {
    const p = this.player(id);
    if (!p) return;
    const tr = this.tradeOf(id);
    if (tr) this.tradeCancel(tr, `${p.name}님이 나가서 교환이 취소됐어요.`);
    this.players = this.players.filter((x) => x !== p);
    for (const z of this.zs.values()) z.mobs = z.mobs.filter((m) => m.owner !== id);
  }
  place(p, zid, x, y) {
    p.zone = zid; p.x = x; p.y = y; p.char.zone = zid;
    p.reviving = null;
    this.zone(zid);
    p.dirty = true;
  }
  recalc(p) {
    const ratioH = p.hp / (p.S.mhp || 1), ratioS = p.sp / (p.S.msp || 1);
    p.S = calcStats(p.char);
    p.hp = Math.min(p.S.mhp, Math.round(p.S.mhp * ratioH));
    p.sp = Math.min(p.S.msp, Math.round(p.S.msp * ratioS));
    p.dirty = true;
  }
  /** 탈것: 싸우지 않을 때만 (맞거나 때리면 5초 동안 내려요) */
  mountSpd(p) { const m = p.char && p.char.mount && D.MOUNTS[p.char.mount]; return m && !(p.combatUntil > this.time) && !p.dead && !p.gather ? m.spd : 0; }
  riding(p) { return this.mountSpd(p) > 0 ? p.char.mount : 0; }
  buffSum(e, k) { let s = (e.S && e.S.setB && e.S.setB[k]) || 0; for (const b of e.buffs || []) if (b.v[k]) s += b.v[k]; return s; }
  /** 최종 능력치 (강화 효과 반영) */
  stat(e, k) {
    if (e.isMob) return e[k] || 0;
    const base = e.S[k];
    if (k === 'crit') return base + this.buffSum(e, 'crit');
    return base * (1 + this.buffSum(e, k));
  }
  moveSpeed(e) {
    let s = e.isMob ? e.spd : 5.4 * (1 + this.buffSum(e, 'spd') + this.mountSpd(e));
    const st = e.status;
    if (st && st.slowUntil > this.time) s *= 1 - st.slowK;
    return s;
  }
  stunned(e) { const st = e.status; return !!st && (st.stunUntil > this.time || st.freezeUntil > this.time); }
  rooted(e) { const st = e.status; return !!st && st.rootUntil > this.time; }

  // ───────── 충돌 ─────────
  blockedAt(z, x, y, r) {
    const m = z.map;
    if (x < 1.2 || y < 1.2 || x > m.w - 1.2 || y > m.h - 1.2) return true;
    if (propHit(m, x, y, r)) return true;
    if (r >= 0.3 && m.water && inWater(m.water, x, y, r * 0.5)) return true;
    if (m.dungeon && y < m.wallY && Math.abs(y - m.dungeon.midY) < 2.8) { const o = z.dg ? z.dg.open : null; for (const d of m.dungeon.doors) if (Math.abs(x - d.x) < 0.9 + r && !(o && o[d.id])) return true; }
    if (m.town) for (const n of D.NPCS) if (n.z === m.id && Math.hypot(n.x - x, n.y - y) < 0.7 + r) return true;
    return false;
  }
  /** 미끄러지듯 이동 (막히면 축별로) */
  moveBy(z, e, dx, dy, r = 0.45) {
    if (!this.blockedAt(z, e.x + dx, e.y + dy, r)) { e.x += dx; e.y += dy; return true; }
    if (!this.blockedAt(z, e.x + dx, e.y, r)) { e.x += dx; return true; }
    if (!this.blockedAt(z, e.x, e.y + dy, r)) { e.y += dy; return true; }
    return false;
  }
  /** 장애물에 걸리기 직전까지 직선으로 이동 */
  sweep(z, e, ang, d, r = 0.45) {
    const step = 0.25;
    let moved = 0;
    while (moved < d) {
      const s = Math.min(step, d - moved);
      const nx = e.x + Math.cos(ang) * s, ny = e.y + Math.sin(ang) * s;
      if (this.blockedAt(z, nx, ny, r)) break;
      e.x = nx; e.y = ny; moved += s;
    }
    return moved;
  }

  // ───────── 명령 ─────────
  input(pid, inp) {
    const p = this.player(pid);
    if (!p || !inp) return;
    const mx = Number(inp.mx) || 0, my = Number(inp.my) || 0;
    const len = Math.hypot(mx, my);
    p.inp.mx = len > 1 ? mx / len : mx; p.inp.my = len > 1 ? my / len : my;
    if (Number.isFinite(inp.ax) && Number.isFinite(inp.ay)) { p.inp.ax = inp.ax; p.inp.ay = inp.ay; }
    p.inp.atk = !!inp.atk;
    p.inp.tg = Number(inp.tg) || 0;
  }

  command(pid, c) {
    const p = this.player(pid);
    if (!p || !c || typeof c.t !== 'string') return null;
    const ch = p.char;
    const z = this.zone(p.zone);
    switch (c.t) {
      case 'skill': return this.useSkill(p, c.id, Number(c.x), Number(c.y), c.tg);
      case 'trade': return this.tradeCmd(p, c);
      case 'dodge': {
        // 구르기: 짧게 빠르게 이동 + 잠깐 무적
        if (p.dead || this.stunned(p) || this.rooted(p) || p.dodgeCd > this.time) return null;
        const a = Number.isFinite(c.a) ? c.a : p.f;
        p.dodgeCd = this.time + DODGE.cd;
        p.dodge = { until: this.time + DODGE.dur, vx: Math.cos(a) * DODGE.dist / DODGE.dur, vy: Math.sin(a) * DODGE.dist / DODGE.dur };
        p.lock = Math.max(p.lock, this.time + DODGE.dur);
        p.invuln = Math.max(p.invuln || 0, this.time + DODGE.inv);
        p.evadeUntil = this.time + DODGE.inv;
        p.f = a; p.an++; p.ak = 'dodge'; p.reviving = null;
        this.fx(z, { k: 'roll', x: r1(p.x), y: r1(p.y), a: Math.round(a * 100) / 100, id: p.id });
        return null;
      }
      case 'potion': {
        if (p.dead) return null;
        const kind = c.k === 'sp' ? 'sp' : 'hp';
        if (p.potCd > this.time) return '물약 재사용 대기 중이에요.';
        // 가진 것 중 가장 좋은 물약부터
        // 고른 물약이 있으면 그것, 없으면 가진 것 중 가장 좋은 것부터 (엘릭서는 직접 골라야)
        const pick = c.id && D.POTIONS[c.id] && ch.pots[c.id] > 0 ? D.POTIONS[c.id] : null;
        const P = pick || Object.values(D.POTIONS).filter((x) => x.kind === kind && ch.pots[x.id] > 0).sort((a, b) => b.rk - a.rk)[0];
        if (!P) return `${kind === 'hp' ? 'HP' : 'SP'} 물약이 없어요. 마을 상점에서 살 수 있어요.`;
        ch.pots[P.id]--;
        p.potCd = this.time + 2;
        if (P.kind === 'both') { this.healP(p, p.S.mhp * P.heal + p.char.lv * P.add, z); p.sp = Math.min(p.S.msp, p.sp + p.S.msp * P.heal); this.fx(z, { k: 'sp', id: p.id }); }
        else if (P.kind === 'hp') this.healP(p, p.S.mhp * P.heal + p.char.lv * P.add, z);
        else { p.sp = Math.min(p.S.msp, p.sp + p.S.msp * P.heal + p.char.lv * P.add); this.fx(z, { k: 'sp', id: p.id }); }
        p.dirty = true;
        return null;
      }
      case 'stat': {
        const n = clamp(c.n | 0 || 1, 1, 50);
        if (!D.STATS.includes(c.s)) return null;
        if (ch.statPts < n) return '스탯 포인트가 부족해요.';
        ch.statPts -= n; ch.alloc[c.s] += n;
        this.recalc(p);
        return null;
      }
      case 'skillUp': {
        const s = D.SKILLS[c.id];
        if (!s || !ch.classes.some((x) => x.id === s.cls)) return null;
        if (!(ch.skillPts.all > 0)) return '스킬 포인트가 없어요. 레벨(3마다)과 클래스 레벨이 오르면 받아요.';
        const cur = ch.skills[s.id] || 0;
        if (cur >= D.SKILL_MAX) return '이미 최고 레벨이에요.';
        ch.skills[s.id] = cur + 1;
        ch.skillPts.all--;
        if (!cur && !ch.hotbar.includes(s.id)) { const i = ch.hotbar.indexOf(null); if (i >= 0) ch.hotbar[i] = s.id; }
        p.dirty = true;
        return null;
      }
      case 'mastery': {
        const m = D.MASTERY[c.id]; if (!m) return null;
        ch.mastery = ch.mastery || {};
        const n = Math.max(1, Math.min(c.n | 0 || 1, 20));
        if (!(ch.skillPts.all > 0)) return '스킬 포인트가 없어요.';
        const cur = ch.mastery[c.id] || 0;
        if (cur >= D.MASTERY_MAX) return '이미 최고 숙련이에요.';
        const k = Math.min(n, ch.skillPts.all, D.MASTERY_MAX - cur);
        ch.mastery[c.id] = cur + k; ch.skillPts.all -= k;
        this.recalc(p);
        return null;
      }
      case 'skillReset': { // 스킬 초기화: 쓴 포인트를 모두 돌려받음 (처음 한 번은 무료)
        if (p.casting) return '기를 모으는 중에는 할 수 없어요.';
        const r = skillRefund(ch);
        if (!r) return '돌려받을 스킬 포인트가 없어요.';
        const cost = resetCost(ch);
        if (ch.silver < cost) return `은화 ${cost.toLocaleString()}이 필요해요.`;
        ch.silver -= cost; ch.resets = (ch.resets || 0) + 1;
        const base = baseSkills(ch);
        for (const id of Object.keys(ch.skills)) { if (base.has(id)) ch.skills[id] = 1; else delete ch.skills[id]; }
        ch.mastery = {}; this.recalc(p);
        ch.hotbar = ch.hotbar.map((id) => (id && ch.skills[id] ? id : null));
        ch.skillPts.all = (ch.skillPts.all || 0) + r;
        this.note(p, `📘 스킬을 초기화했어요. 스킬 포인트 ${r}개를 돌려받았어요.`, 'good');
        p.dirty = true;
        return null;
      }
      case 'hotbar': {
        const i = c.slot | 0;
        if (i < 0 || i > 11) return null;
        const id = c.id && ch.skills[c.id] ? c.id : null;
        const from = id ? ch.hotbar.indexOf(id) : -1;
        if (from >= 0) ch.hotbar[from] = ch.hotbar[i];
        ch.hotbar[i] = id;
        p.dirty = true;
        return null;
      }
      case 'equip': {
        const idx = ch.inv.findIndex((x) => x.uid === c.uid);
        if (idx < 0) return null;
        const it = ch.inv[idx];
        if (it.lv > ch.lv) return `레벨 ${it.lv}부터 착용할 수 있어요.`;
        const old = ch.equip[it.slot];
        ch.inv.splice(idx, 1);
        if (old) ch.inv.push(old);
        ch.equip[it.slot] = it;
        this.recalc(p);
        return null;
      }
      case 'unequip': {
        if (!D.SLOTS[c.slot]) return null;
        const it = ch.equip[c.slot];
        if (!it) return null;
        if (ch.inv.length >= invMax(ch)) return '가방이 가득 찼어요.';
        ch.equip[c.slot] = null; ch.inv.push(it);
        this.recalc(p);
        return null;
      }
      case 'drop': case 'sell': {
        const idx = ch.inv.findIndex((x) => x.uid === c.uid);
        if (idx < 0) return null;
        if (c.t === 'sell') {
          if (!this.nearNpc(p, 'shop')) return '상인 곁에서만 팔 수 있어요.';
          ch.silver += ch.inv[idx].price;
        }
        ch.inv.splice(idx, 1);
        p.dirty = true;
        return null;
      }
      case 'sellAll': {
        if (!this.nearNpc(p, 'shop')) return '상인 곁에서만 팔 수 있어요.';
        const maxR = c.rarity | 0;
        let got = 0;
        ch.inv = ch.inv.filter((it) => { if (it.rarity <= maxR) { got += it.price; return false; } return true; });
        ch.silver += got;
        p.dirty = true;
        this.note(p, `🪙 ${got} 실버를 받았어요.`);
        return null;
      }
      case 'restyle': {
        // 의상실 / 옷장: 가진 꾸미기는 어디서나 공짜로 바꿔 입고, 새로 사는 건 의상실 루루 곁에서만
        const want = c.look || {}, look = ch.look, ST = D.STYLE, P = ST.price;
        const owned = this.owned(ch);
        const next = { ...look };
        let cost = 0, evCost = 0, tokCost = 0; const buy = [];
        if (want.face !== undefined) { const f = Math.abs(Number(want.face) | 0) % ST.faces; if (f !== (look.face | 0)) { next.face = f; cost += P.face; } }
        for (const k of ['cloth', 'acc', 'hc', 'ec']) if (typeof want[k] === 'string' && (want[k] === '' || /^#[0-9a-fA-F]{6}$/.test(want[k])) && want[k] !== (look[k] || '')) { next[k] = want[k]; if (want[k]) cost += P[k]; }
        for (const slot of ST.slots) {
          const v = want[slot];
          if (v === undefined || v === (look[slot] || this.defSlot(slot))) continue;
          const item = ST.items[slot][v];
          if (!item) return '없는 꾸미기예요.';
          if (!owned.has(`${slot}:${v}`) && item.ev) {
            evCost += item.ev; buy.push(`${slot}:${v}`);
          } else if (!owned.has(`${slot}:${v}`) && item.tok) {
            tokCost += item.tok; buy.push(`${slot}:${v}`);
          } else if (!owned.has(`${slot}:${v}`) && item.p !== 0) {
            if (slot === 'title') return `아직 얻지 못한 칭호예요. (${item.how})`;
            if (item.r) return `「${item.n}」은(는) 보스나 필드 보스에게서만 얻을 수 있어요.`;
            cost += item.p; buy.push(`${slot}:${v}`);
          }
          next[slot] = v;
        }
        if (JSON.stringify(next) === JSON.stringify(look)) return '바뀐 곳이 없어요.';
        if (evCost && (ch.evc || 0) < evCost) return `이벤트 코인이 부족해요. (🎟${evCost} 필요 · 가진 것 ${ch.evc || 0}) 이벤트에 성공하면 받을 수 있어요.`;
        if (tokCost && (ch.tokens || 0) < tokCost) return `별 토큰이 부족해요. (⭐${tokCost} 필요 · 가진 것 ${ch.tokens || 0}) 놀이터 미니게임으로 모아요.`;
        if ((cost || evCost) && !this.nearNpc(p, 'style')) return '새 꾸미기는 의상실 루루에게서 살 수 있어요. 가진 것만 바꿔 입을 수 있어요.';
        if (tokCost && !this.nearNpc(p, 'style') && !this.nearNpc(p, 'play')) return '⭐ 토큰 꾸미기는 의상실이나 놀이터지기에게서 살 수 있어요.';
        if (ch.silver < cost) return `실버가 부족해요. (${cost.toLocaleString()} 필요)`;
        ch.silver -= cost; ch.evc = (ch.evc || 0) - evCost; ch.tokens = (ch.tokens || 0) - tokCost;
        ch.owned = [...new Set([...(ch.owned || []), ...buy])];
        ch.look = next;
        p.S = calcStats(ch);
        this.checkTitles(p);
        this.fx(z, { k: 'buff', id: p.id, c: '#ffb0d8' });
        p.dirty = true;
        return null;
      }
      case 'emote': {
        const e = Number(c.e) | 0;
        if (!(e >= 0 && e < D.STYLE.emotes.length) || p.emoteAt > this.time - 0.8) return null;
        p.emoteAt = this.time;
        this.fx(z, { k: 'emote', id: p.id, e: D.STYLE.emotes[e] });
        return null;
      }
      case 'buy': {
        if (!this.nearNpc(p, 'shop')) return '상인 곁에서만 살 수 있어요.';
        if (c.pot) {
          const P = D.POTIONS[c.pot];
          if (!P || P.town !== p.zone) return '이 마을에서는 팔지 않는 물약이에요.';
          const n = clamp(c.n | 0 || 1, 1, 99);
          const cost = P.price * n;
          if (ch.silver < cost) return '실버가 부족해요.';
          ch.silver -= cost; ch.pots[c.pot] = (ch.pots[c.pot] || 0) + n;
        } else {
          const list = this.shopStockCached(p);
          const i = list.findIndex((x) => x.uid === c.uid);
          if (i < 0) return '이미 팔린 물건이에요.';
          const it = list[i];
          if (ch.silver < it.cost) return '실버가 부족해요.';
          if (ch.inv.length >= invMax(ch)) return '가방이 가득 찼어요.';
          ch.silver -= it.cost;
          const { cost: _c, ...item } = it;
          ch.inv.push(item); list.splice(i, 1);
          this.note(p, `🛒 ${it.name} 구입!`, 'loot' + it.rarity);
        }
        p.dirty = true;
        return null;
      }
      case 'enhance': { // 별조각 + 실버로 장비 강화
        if (!this.nearNpc(p, 'shop')) return '상인 곁에서 강화할 수 있어요.';
        const it = Object.values(ch.equip).find((x) => x && x.uid === c.uid) || ch.inv.find((x) => x.uid === c.uid);
        if (!it) return null;
        const en = it.en || 0, E = D.ENHANCE;
        if (en >= E.max) return '이미 최대로 강화했어요.';
        const need = enhanceCost(it);
        // 강화 주문서: 그 단계까지는 반드시 성공, 별조각 필요 없음
        const scr = c.scroll && D.CONS[c.scroll]?.enh && ch.cons[c.scroll] > 0 ? D.CONS[c.scroll] : null;
        if (scr && en >= 2 + scr.enh * 2) return `이 주문서로는 +${2 + scr.enh * 2}강까지만 강화할 수 있어요.`;
        if (ch.silver < need.silver) return `실버가 부족해요. (🪙${need.silver.toLocaleString()})`;
        if (!scr && (ch.shards || 0) < need.shards) return `별조각이 부족해요. (💠${need.shards} 필요 · 맵의 별조각 광맥에서 캘 수 있어요)`;
        ch.silver -= need.silver;
        if (scr) ch.cons[scr.id]--; else ch.shards -= need.shards;
        if (scr || Math.random() < E.chance[en]) {
          if (!it.s0) it.s0 = { ...it.s };
          it.en = en + 1;
          for (const k of ['patk', 'matk', 'def', 'mdef', 'hp']) if (it.s0[k]) it.s[k] = Math.round(it.s0[k] * (1 + E.step * it.en)) + (it.s[k] - Math.round(it.s0[k] * (1 + E.step * en)));
          it.name = it.name.replace(/^\+\d+ /, '');
          it.name = `+${it.en} ${it.name}`;
          this.note(p, `✨ 강화 성공! ${it.name}`, 'loot3');
          this.fx(z, { k: 'lvup', id: p.id, c: '#80e0ff' });
        } else {
          this.note(p, `💨 강화 실패… (재료만 사라졌어요. 장비는 그대로예요)`, 'bad');
        }
        p.S = calcStats(ch);
        p.dirty = true;
        return null;
      }
      case 'act': return this.activity(p, z, String(c.id || ''));
      case 'gather': return this.startGather(p, z, String(c.id || ''));
      // ───── 의뢰 · 창고 · 훈장 상점 · 탈것 ─────
      case 'task': {
        const n = this.nearNpcId(p, String(c.npc || ''));
        if (!n || n.role !== 'quest') return '의뢰인 곁에서 할 수 있어요.';
        const cur = ch.tasks[n.id];
        if (c.act === 'take') { if (cur) return '이미 받은 의뢰가 있어요.'; ch.tasks[n.id] = this.newTask(ch, n.qk, n.z || 0); p.dirty = true; return null; }
        if (c.act === 'drop') { delete ch.tasks[n.id]; p.dirty = true; return null; }
        if (c.act === 'done') {
          if (!cur || cur.have < cur.n) return '아직 의뢰를 다 하지 못했어요.';
          delete ch.tasks[n.id];
          const T = D.TASK, sil = Math.round(80 + ch.lv * 25), ex = Math.round(D.expNeed(ch.lv) * D.TASK.exp);
          ch.medals += T.medals; ch.silver += sil; this.gainExp(p, ex, z);
          ch.stats = ch.stats || {}; ch.stats.tasks = (ch.stats.tasks || 0) + 1;
          this.missionProgress(p, 'task');
          this.note(p, `📋 의뢰 보상: 🎖 훈장 +${T.medals} · 🪙 ${sil.toLocaleString()} · 경험치 +${ex.toLocaleString()}`, 'loot4');
          p.dirty = true; return null;
        }
        return null;
      }
      case 'bank': {
        if (!this.nearNpc(p, 'bank')) return '창고지기 곁에서 쓸 수 있어요.';
        if (c.act === 'put') {
          const i = ch.inv.findIndex((x) => x.uid === c.uid); if (i < 0) return null;
          if (ch.bank.length >= BANK_MAX) return `창고가 가득 찼어요. (${BANK_MAX}칸)`;
          ch.bank.push(ch.inv.splice(i, 1)[0]);
        } else if (c.act === 'take') {
          const i = ch.bank.findIndex((x) => x.uid === c.uid); if (i < 0) return null;
          if (ch.inv.length >= invMax(ch)) return '가방이 가득 찼어요.';
          ch.inv.push(ch.bank.splice(i, 1)[0]);
        } else if (c.act === 'bag') {
          if (ch.bag >= BAG_MAX) return `가방은 ${BAG_MAX}칸까지 넓힐 수 있어요.`;
          const cost = bagCost(ch);
          if (ch.silver < cost) return `실버가 부족해요. (🪙${cost.toLocaleString()})`;
          ch.silver -= cost; ch.bag = Math.min(BAG_MAX, ch.bag + 5);
          this.note(p, `👜 가방이 ${ch.bag}칸이 됐어요!`, 'good');
        }
        p.dirty = true; return null;
      }
      case 'mgStart': return this.mgStart(p, c.g);
      case 'mgEnd': return this.mgEnd(p, c.g, Number(c.score) || 0);
      case 'tokBuy': {
        const W = D.WSKINS[c.k];
        if (!W || !W.tok) return null;
        if (!this.nearNpc(p, 'play')) return '놀이터지기 곁에서 살 수 있어요.';
        ch.wskins = ch.wskins || [];
        if (ch.wskins.includes(c.k)) return '이미 가진 외형이에요.';
        if ((ch.tokens || 0) < W.tok) return '⭐ 별 토큰이 모자라요.';
        ch.tokens -= W.tok; ch.wskins.push(c.k); ch.look = { ...ch.look, wskin: c.k };
        this.note(p, `✨ 무기 외형 「${W.name}」을(를) 얻고 바로 바꿨어요!`, 'loot4'); p.dirty = true;
        return null;
      }
      case 'wskin': {
        if (!D.WSKINS[c.k]) return null;
        if (c.k !== 'none' && !(ch.wskins || []).includes(c.k)) return '아직 없는 외형이에요.';
        ch.look = { ...ch.look, wskin: c.k }; p.dirty = true;
        return null;
      }
      case 'medal': {
        if (!this.nearNpc(p, 'medal')) return '훈장 상인 곁에서 살 수 있어요.';
        const M = D.MOUNTS[c.id];
        if (M) {
          if (ch.mounts.includes(c.id)) return '이미 가진 탈것이에요.';
          if (M.medals ? ch.medals < M.medals : ch.silver < M.silver) return M.medals ? `훈장이 부족해요. (🎖${M.medals})` : `실버가 부족해요. (🪙${M.silver.toLocaleString()})`;
          if (M.medals) ch.medals -= M.medals; else ch.silver -= M.silver;
          ch.mounts.push(c.id); ch.mount = c.id;
          this.note(p, `${M.icon} 「${M.name}」을(를) 얻었어요! [R]로 타고 내려요.`, 'loot5');
          this.msgs.push({ text: `${M.icon} ${p.name}님이 탈것 「${M.name}」을(를) 얻었어요!`, kind: 'good' });
          p.dirty = true; return null;
        }
        const S = D.MEDAL_SHOP[c.id];
        if (!S) return null;
        if (ch.medals < S.medals) return `훈장이 부족해요. (🎖${S.medals})`;
        if (c.id === 'bag' && ch.bag >= BAG_MAX) return `가방은 ${BAG_MAX}칸까지예요.`;
        if ((c.id === 'legend' || c.id === 'setbox') && ch.inv.length >= invMax(ch)) return '가방이 가득 찼어요.';
        if (c.id === 'cosbox') { const own = this.owned(ch); const left = Object.entries(D.STYLE.items).some(([sl, items]) => Object.entries(items).some(([k, v]) => v.r && !own.has(`${sl}:${k}`))); if (!left) return '보물 꾸미기를 이미 다 모았어요!'; }
        let setPick = null;
        if (c.id === 'setbox') {
          const chap = D.ZONES[ch.maxZone].chapter || 1, have = new Set([...ch.inv, ...ch.bank, ...Object.values(ch.equip)].filter((x) => x && x.set).map((x) => x.set + ':' + x.slot));
          const opts = Object.values(D.SETS).filter((St) => St.ch <= chap).flatMap((St) => Object.entries(St.bosses).map(([zid, sl]) => ({ St, zid: +zid, sl }))).filter((o) => !have.has(o.St.id + ':' + o.sl));
          setPick = opts.find((o) => o.St.id === c.set && o.sl === c.slot) || null;
          if (!setPick) return opts.length ? '받을 세트 부위를 골라 주세요.' : '받을 수 있는 세트 부위를 다 모았어요!';
        }
        ch.medals -= S.medals;
        if (c.id === 'cosbox') this.cosmeticDrop(p, 1);
        else if (c.id === 'bag') { ch.bag = Math.min(BAG_MAX, ch.bag + 5); this.note(p, `👜 가방이 ${ch.bag}칸이 됐어요!`, 'good'); }
        else if (c.id === 'legend') { const tz = D.ZONES.filter((q) => !q.town && q.id <= ch.maxZone).pop() || D.ZONES[1]; const it = makeItem(tz.id, 4); ch.inv.push(it); this.note(p, `🟧 ${it.icon} ${it.name}!`, 'loot4'); }
        else if (setPick) { const it = makeSetItem(setPick.St.id, setPick.sl, setPick.zid, D.BASE[ch.base].weapon); ch.inv.push(it); this.note(p, `🌟 ${it.icon} ${it.name}!`, 'loot5'); }
        p.dirty = true; return null;
      }
      case 'mount': {
        if (c.id && !ch.mounts.includes(c.id)) return null;
        ch.mount = c.id || null;
        if (ch.mount && p.combatUntil > this.time) this.note(p, '싸우는 중엔 못 타요. 잠시 뒤 저절로 타요.', 'info');
        p.dirty = true; return null;
      }
      case 'learnProf': {
        const P = D.PROFS[c.k];
        if (!P) return null;
        if (!z.map.town) return '마을에서 배울 수 있어요.';
        if (ch.profs[c.k]) return '이미 배운 기술이에요.';
        if (Object.keys(ch.profs).length >= 2) return '제작 기술은 둘까지만 배울 수 있어요. 하나를 잊으면 다른 걸 배울 수 있어요.';
        ch.profs[c.k] = { lv: 1, exp: 0 };
        this.note(p, `${P.icon} ${P.name} 기술을 배웠어요! 마을에서 만들 수 있어요.`, 'good');
        p.dirty = true; return null;
      }
      case 'forgetProf': {
        if (!ch.profs[c.k]) return null;
        if (!z.map.town) return '마을에서만 할 수 있어요.';
        delete ch.profs[c.k];
        this.note(p, `${D.PROFS[c.k].name} 기술을 잊었어요.`, 'info');
        p.dirty = true; return null;
      }
      case 'craft': return this.craft(p, z, String(c.id || ''), clamp(Number(c.n) | 0, 1, 20));
      case 'furnPlace': case 'furnMove': case 'furnTake': case 'furnBuy': case 'treatBuy': case 'feedPet': case 'goHome': case 'goPlot': case 'houseBuy': case 'hbank': case 'hname': return this.houseCmd(p, z, c);
      case 'useCons': {
        const C = D.CONS[c.id];
        if (!C || !C.buff || !(ch.cons[c.id] > 0) || p.dead) return null;
        ch.cons[c.id]--;
        const B = C.buff;
        p.buffs = p.buffs.filter((b) => b.id !== B.id);
        p.buffs.push({ id: B.id, name: C.name, icon: C.icon, v: B.v, until: this.time + B.dur, dur: B.dur });
        this.fx(z, { k: 'buff', id: p.id, c: '#ffd080' });
        this.note(p, `${C.icon} ${C.name}: ${C.desc}`, 'good');
        p.S = calcStats(ch); p.dirty = true; return null;
      }
      case 'advance': {
        if (!this.nearNpc(p, 'master')) return '교관 이든 곁에서만 전직할 수 있어요.';
        const top = topClass(ch);
        if (rankOf(ch) >= D.MAX_RANK) return '이미 최고 랭크예요.';
        if (top.lv < D.CLASS_MAX) return `클래스 레벨 ${D.CLASS_MAX}을 채워야 해요.`;
        const needLv = D.RANK_LV[rankOf(ch) + 1] || 0;
        if (ch.lv < needLv) return `${rankOf(ch) + 1}랭크 전직은 레벨 ${needLv}부터 할 수 있어요.`;
        const opts = D.advOptions(ch);
        if (!opts.includes(c.cls)) return null;
        ch.classes.push({ id: c.cls, lv: 1, exp: 0 });
        ch.skillPts.all = (ch.skillPts.all || 0) + 2;
        learnClass(ch, c.cls); frontHotbar(ch, c.cls);
        // 전직을 미루는 동안 모은 클래스 경험치는 새 클래스로 넘어감 (포인트가 날아가지 않게)
        if (ch.carry > 0) { const cr = ch.carry; ch.carry = 0; this.gainClassExp(p, cr, z); }
        this.note(p, `📘 ${D.CLASSES[c.cls].name} 스킬 ${D.CLASSES[c.cls].skills.length}개를 모두 배웠어요! 단축키 1~${D.CLASSES[c.cls].skills.length}번에 넣었어요. 이전 스킬엔 각성 연속기가 붙어요.`, 'good');
        this.fx(z, { k: 'lvup', id: p.id, c: D.CLASSES[c.cls].color });
        this.msgs.push({ text: `🎉 ${p.name}님이 ${rankOf(ch)}랭크 「${D.CLASSES[c.cls].name}」(으)로 전직했어요!`, kind: 'good' });
        p.dirty = true;
        return null;
      }
      case 'portal': {
        if (p.dead) return null;
        const pt = z.map.portals.find((x) => x.id === c.id);
        if (!pt || Math.hypot(pt.x - p.x, pt.y - p.y) > 3.2) return null;
        if (pt.id === 'next' && !this.unlocked(pt.to)) return `🔒 ${D.ZONES[pt.to - 1].name}의 보스를 쓰러뜨려야 열려요.`;
        if (pt.id === 'boss' || pt.id === 'leave' || pt.id === 'leave2') { // 같은 지역 안: 보스 던전 들어가기 / 나오기
          const inside = pt.id === 'boss';
          // 보스를 잡은 뒤 다시 들어오면 던전이 처음부터 (몬스터 · 퍼즐 · 보스가 다시)
          if (inside && z.dg && z.dg.done && !this.players.some((q) => q.zone === z.id && q !== p && !q.bot && q.y < z.map.wallY)) this.dgReset(z);
          const [x, y] = z.map.arrive[inside ? 'boss' : 'gate'];
          p.x = x + rnd(-0.6, 0.6); p.y = y + rnd(-0.8, 0.8); p.f = inside ? 0 : Math.PI / 2; p.reviving = null;
          this.fx(z, { k: 'revive', id: p.id });
          if (inside) this.note(p, `⚔ 보스 던전에 들어왔어요! 방마다 몬스터를 물리치고 퍼즐을 풀어 문을 열고, 끝의 ${D.MOBS[z.def.boss].name}에게 가세요.`);
          // AI 동료도 같이
          for (const b of this.players) if (b.bot && b.leader === p.id && b.zone === p.zone && !b.dead) { b.x = p.x + 1; b.y = p.y + 0.5; }
          return null;
        }
        this.travel(p, pt.to, pt.id === 'next' ? 'start' : 'fromNext');
        return null;
      }
      case 'warp': {
        if (p.dead) return null;
        const zid = c.zone | 0;
        const atStatue = (z.map.town && this.nearNpc(p, 'warp')) || (z.map.warp && Math.hypot(z.map.warp.x - p.x, z.map.warp.y - p.y) < 3.2);
        if (!atStatue) return '별의 석상 곁에서만 순간이동할 수 있어요.';
        if (zid < 0 || zid >= D.ZONES.length || !this.unlocked(zid)) return '아직 가 보지 못한 곳이에요.';
        this.travel(p, zid, 'warp');
        return null;
      }
      case 'revive': {
        const t = this.player(c.target);
        if (!t || !t.dead || t.zone !== p.zone || p.dead) return null;
        if (dist(p, t) > 2.6) return '쓰러진 동료 곁으로 가세요.';
        p.reviving = { target: t.id, until: this.time + 3, x: p.x, y: p.y };
        return null;
      }
      case 'recall': {
        // 🧭 귀환: 벽 · 물건 사이에 끼었을 때 3초 가만히 있으면 이 지역의 안전한 곳(별의 석상 · 입구)으로
        if (p.dead) return null;
        if (p.recall) { p.recall = null; p.dirty = true; return '귀환을 멈췄어요.'; }
        if ((p.recallCd || 0) > this.time) return `귀환은 ${Math.ceil(p.recallCd - this.time)}초 뒤에 다시 쓸 수 있어요.`;
        p.recall = { until: this.time + 3, x: p.x, y: p.y }; p.dirty = true;
        this.note(p, '🧭 귀환 중… 3초 동안 움직이지 마세요.', 'info');
        return null;
      }
      case 'respawn': {
        if (!p.dead) return null;
        if (this.time - p.deadAt < 3) return '잠시 뒤에 일어날 수 있어요.';
        p.dead = false;
        p.hp = Math.round(p.S.mhp * 0.5); p.sp = Math.round(p.S.msp * 0.5);
        p.status = null; p.buffs = [];
        const m = z.map;
        if (m.warp) this.place(p, p.zone, m.warp.x, m.warp.y + 2); else this.place(p, p.zone, m.arrive.start[0], m.arrive.start[1]);
        p.invuln = this.time + 2;
        return null;
      }
      default: return null;
    }
  }

  unlocked(zid) { return zid === 0 || this.players.some((x) => !x.bot && x.char.maxZone >= zid) || this.players.every((x) => x.char.maxZone >= zid); }
  nearNpc(p, role) {
    return D.NPCS.some((n) => n.role === role && n.z === p.zone && Math.hypot(n.x - p.x, n.y - p.y) < 3.6);
  }
  nearNpcId(p, id) { const n = D.NPCS.find((x) => x.id === id); return n && n.z === p.zone && Math.hypot(n.x - p.x, n.y - p.y) < 3.6 ? n : null; }
  // ───────── 의뢰 (마을 의뢰인) ─────────
  /** 지금 내 레벨에 맞는 사냥터 (가 본 곳 중) */
  taskZone(c, town) {
    const ok = D.ZONES.filter((z) => !z.town && z.id <= c.maxZone);
    // 의뢰를 받은 마을의 장(챕터) 사냥터에서 고름 (2장 마을이면 2장 사냥터)
    const T = town != null && D.ZONES[town];
    if (T && T.chapter) {
      const here = ok.filter((z) => (z.chapter || 1) === T.chapter);
      const fit = here.filter((z) => z.lv[0] <= c.lv + 2);
      if (fit.length) return fit[fit.length - 1];
      if (here.length) return here[0];
      const all = D.ZONES.filter((z) => !z.town && (z.chapter || 1) === T.chapter);
      if (all.length) return all[0];
    }
    return ok.filter((z) => z.lv[0] <= c.lv + 2).pop() || ok[0] || D.ZONES[1];
  }
  newTask(c, kind, town) {
    const z = this.taskZone(c, town), T = D.TASK;
    if (kind === 'hunt') { const mob = z.mobs[Math.floor(Math.random() * z.mobs.length)]; return { k: 'hunt', zone: z.id, mob, n: T.huntN, have: 0 }; }
    const kinds = Object.keys(z.gather || { herb: 1 }), g = kinds[Math.floor(Math.random() * kinds.length)];
    return { k: 'gather', zone: z.id, g, ch: z.chapter || 1, n: T.gatherN, have: 0 };
  }
  taskProgress(p, kind, test) {
    const c = p.char;
    for (const [id, t] of Object.entries(c.tasks || {})) {
      if (t.k !== kind || t.have >= t.n || !test(t)) continue;
      t.have++;
      if (t.have >= t.n) this.note(p, `📋 의뢰 완료! ${D.NPCS.find((n) => n.id === id)?.name || ''}에게 가서 보상을 받으세요.`, 'good');
      p.dirty = true;
    }
  }
  /** 이벤트 보스 (정해진 시간마다 한곳에 나타남 — 모두 모여서 잡아요) */
  worldBossTick() {
    const t = this.time, W = this.wb || (this.wb = { next: WB_FIRST, zone: null, mob: null, warned: {} });
    const humans = this.players.filter((p) => !p.bot);
    if (W.mob) {
      const z = this.zone(W.zone);
      if (W.mob.hp <= 0 || !z.mobs.includes(W.mob)) { W.mob = null; W.next = t + WB_EVERY; W.warned = {}; return; }
      if (t > W.until) { z.mobs = z.mobs.filter((m) => m !== W.mob); W.mob = null; W.next = t + WB_EVERY; W.warned = {}; this.msgs.push({ text: '🌙 이벤트 보스가 떠나갔어요… 다음에 다시 모여요!', kind: 'bad' }); }
      return;
    }
    if (!humans.length) return;
    if (!W.zone || W.next - t > WB_EVERY - 1) {
      // 모두가 갈 수 있는 곳 중 가장 깊은 사냥터
      const reach = Math.min(...humans.map((p) => p.char.maxZone));
      const ok = D.ZONES.filter((z) => !z.town && z.id <= Math.max(1, reach));
      W.zone = ok[ok.length - 1].id;
    }
    const left = W.next - t;
    for (const s of [300, 60, 10]) if (left <= s && !W.warned[s]) { W.warned[s] = 1; this.msgs.push({ text: `🐉 이벤트 보스 「${D.MOBS[WB_KIND].name}」이(가) ${s >= 60 ? s / 60 + '분' : s + '초'} 뒤 「${D.ZONES[W.zone].name}」에 나타나요! 별의 석상으로 모여요!`, kind: 'info' }); }
    if (left > 0) return;
    const z = this.zone(W.zone), m = z.map;
    const lv = Math.max(...humans.map((p) => p.char.lv)) + 3;
    const x = m.arrive.start[0], y = Math.max(m.wallY + 8, m.arrive.start[1] - 14);
    const b = this.spawnMob(z, WB_KIND, lv, x, y);
    b.elite = true; b.wb = true; b.engaged = true; b.engagedAt = t; b.mhp = b.hp = Math.round(b.mhp * (8 + humans.length * 5)); b.atk = Math.round(b.atk * 1.6); b.def = Math.round(b.def * 1.5); b.exp *= 30; b.silver *= 20;
    W.mob = b; W.until = t + 300;
    this.msgs.push({ text: `🐉 이벤트 보스 「${D.MOBS[WB_KIND].name}」이(가) 「${D.ZONES[W.zone].name}」에 나타났어요! 5분 안에 다 함께 잡아요!`, kind: 'bad' });
  }
  worldBossReward(z, m) {
    const here = this.players.filter((p) => p.zone === z.id && !p.bot);
    for (const p of here) {
      const c = p.char, med = 8 + Math.floor(c.lv / 25);
      c.medals += med;
      this.note(p, `🎖 이벤트 보스 보상: 훈장 +${med}`, 'loot5');
      this.cosmeticDrop(p, 0.5);
      if (Math.random() < 0.35) { const sets = Object.values(D.SETS).filter((S) => S.ch <= (D.ZONES[c.maxZone].chapter || 1)); const S = sets[sets.length - 1]; const zid = +Object.keys(S.bosses)[Math.floor(Math.random() * 5)]; c.setPity = c.setPity || {}; c.setPity[zid] = 99; this.setDrop(p, zid); }
      p.dirty = true;
    }
    for (let i = 0; i < 3 + here.length * 2; i++) this.dropItem(z, m.x + rnd(-3, 3), m.y + rnd(-3, 3), makeItem(z.id, rollRarity(3)));
    this.msgs.push({ text: `🏆 이벤트 보스를 쓰러뜨렸어요! 모두에게 훈장을 드려요.`, kind: 'good' });
    this.wb.mob = null; this.wb.next = this.time + WB_EVERY; this.wb.warned = {};
  }
  /** 상점 물건: 지금까지 간 곳 기준 희귀·영웅 장비 (5분마다 새로 들어와요) */
  shopStock(p) {
    let tier = clamp(p.char.maxZone, 1, D.ZONES.length - 1);
    if (D.ZONES[tier].town) tier = Math.max(1, tier - 1);
    const out = [];
    for (const base of Object.keys(D.ITEM_BASES)) {
      const a = makeItem(tier, 2, base, 1.02); a.cost = a.price * 3;
      out.push(a);
      if (Math.random() < 0.5) { const b = makeItem(tier, 3, base, 1.04); b.cost = b.price * 4; out.push(b); }
    }
    return out;
  }
  travel(p, zid, how) {
    const m = MAPS[zid];
    const [x, y] = how === 'warp' ? (m.warp ? [m.warp.x, m.warp.y + 2] : m.arrive.start) : m.arrive[how];
    this.place(p, zid, x, y);
    if (zid > 0 && zid > (p.char.visited || 0)) p.char.visited = zid;
    // AI 동료는 함께 이동
    for (const b of this.players) if (b.bot && b.leader === p.id && b.zone !== zid) this.place(b, zid, x + 1.2, y + 0.6);
    // 소환수도 함께
    for (const z of this.zs.values()) {
      for (const m2 of z.mobs) if (m2.owner === p.id) { m2.moveTo = zid; }
      const moving = z.mobs.filter((m2) => m2.moveTo === zid && z.id !== zid);
      if (moving.length) { z.mobs = z.mobs.filter((m2) => !moving.includes(m2)); const nz = this.zone(zid); for (const m2 of moving) { m2.x = x + rnd(-1, 1); m2.y = y + rnd(-1, 1); m2.target = null; nz.mobs.push(m2); } }
    }
  }

  // ───────── 스킬 ─────────
  skillLv(p, id) { return p.char.skills[id] || 0; }
  useSkill(p, id, ax, ay, tg) {
    let s = D.SKILLS[id];
    if (!s || p.dead) return null;
    const lv = this.skillLv(p, id);
    if (!lv) return '아직 배우지 않은 스킬이에요.';
    if (this.stunned(p)) return null;
    if (this.zone(p.zone).map.town) return '마을에서는 스킬을 쓸 수 없어요.';
    // 연속기: 창이 열려 있는 동안 같은 스킬을 다시 누르면 다음 단계가 나감
    const cb = p.combo;
    const combo = this.comboOf(p.char, s);
    if (cb && cb.id === id && cb.until > this.time && combo && combo[cb.stage - 1]) {
      if (p.lock > this.time) return null;
      const st = { ...s, ...combo[cb.stage - 1], id: s.id, cls: s.cls, combo: null };
      const z = this.zone(p.zone);
      if (!Number.isFinite(ax) || !Number.isFinite(ay)) { ax = p.x + Math.cos(p.f) * 4; ay = p.y + Math.sin(p.f) * 4; }
      cb.stage++;
      if (cb.stage > combo.length) p.combo = null; else cb.until = this.time + 1.8;
      p.f = Math.atan2(ay - p.y, ax - p.x);
      p.an++; p.ak = st.kind === 'dash' || st.kind === 'blink' ? 'dash' : st.kind === 'arc' || st.kind === 'nova' ? 'swing' : 'cast';
      p.lock = this.time + (st.kind === 'dash' || st.kind === 'blink' ? 0.15 : 0.28);
      p.combatUntil = this.time + 5;
      this._el = this.elOf(st);
      this.fx(z, { k: 'cast', id: p.id, x: r1(p.x), y: r1(p.y), c: st.color || '#ffe0a0', r: 1 });
      this.fx(z, { k: 'combo', id: p.id, n: cb.stage - 1 + (p.combo ? 0 : 1), name: st.name });
      try { this.cast(z, p, st, lv, ax, ay); } finally { this._el = null; }
      p.dirty = true;
      return null;
    }
    if ((p.cds[id] || 0) > this.time) return null;
    if (p.lock > this.time || p.casting) return null;
    const cost = Math.round(s.sp * (1 + 0.12 * (lv - 1)));
    if (p.sp < cost) return 'SP가 부족해요.';
    if (!Number.isFinite(ax) || !Number.isFinite(ay)) { ax = p.x + Math.cos(p.f) * 4; ay = p.y + Math.sin(p.f) * 4; }
    const z = this.zone(p.zone);
    // 캐스팅 스킬: 제자리에서 기를 모았다가 나감 (움직이면 끊김, SP는 나갈 때 씀)
    if (s.castT && !p.castDone) {
      const T = s.castT * (1 - Math.min(0.4, this.buffSum(p, 'aspd') * 0.5));
      p.casting = { id, ax, ay, tg, t0: this.time, until: this.time + T, name: s.name };
      p.f = Math.atan2(ay - p.y, ax - p.x);
      p.an++; p.ak = 'raise'; p.combatUntil = this.time + 5;
      this.fx(z, { k: 'charge', id: p.id, x: r1(p.x), y: r1(p.y), c: s.color || '#ffe0a0', t: r1(T), el: this.elOf(s) || undefined });
      p.dirty = true;
      return null;
    }
    if (s.kind === 'revive' && !s.heal && !this.players.some((t) => t.dead && t.zone === p.zone && dist(t, p) <= s.radius)) return '주변에 쓰러진 동료가 없어요.';
    p.sp -= cost;
    p.cds[id] = this.time + s.cd * (1 - Math.min(0.5, this.buffSum(p, 'cdr')));
    p.f = Math.atan2(ay - p.y, ax - p.x);
    p.an++; p.ak = s.kind === 'dash' ? 'dash' : s.kind === 'arc' || s.kind === 'nova' ? 'swing' : ['buff', 'heal', 'summon', 'revive', 'mark', 'zone'].includes(s.kind) ? 'raise' : 'cast';
    p.lock = this.time + (s.kind === 'dash' || s.kind === 'blink' ? 0.15 : 0.3);
    p.combatUntil = this.time + 5;
    this._el = this.elOf(s);
    this.fx(z, { k: 'cast', id: p.id, x: r1(p.x), y: r1(p.y), c: s.color || D.CLASSES[s.cls]?.color || '#ffe0a0', r: s.kind === 'dash' || s.kind === 'blink' ? 0 : 1 });
    this._tg = tg;
    try { this.cast(z, p, s, lv, ax, ay); } finally { this._el = null; this._tg = null; }
    p.combo = combo ? { id, stage: 1, until: this.time + 1.8 } : null;
    p.dirty = true;
    return null;
  }

  /** 스킬·기본 공격 실행 (src = 시전자) */
  cast(z, src, s, lv, ax, ay) {
    const mult = (s.mult || 0) * (1 + 0.25 * (lv - 1));
    const team = src.isMob && src.team !== 'ally' ? 'mob' : 'ally';
    const atk = s.dmg ? this.stat(src, s.dmg === 'm' ? 'matk' : 'patk') : 0;
    const hit = { atk, type: s.dmg, mult, status: s.status, critBonus: s.critBonus || 0, knock: s.knock || 0, src: src.id, team, drain: s.drain, skill: s.id !== 'basic', execute: s.execute };
    const ang = Math.atan2(ay - src.y, ax - src.x);
    const clampAim = (range) => { const d = Math.min(range, Math.hypot(ax - src.x, ay - src.y)); return [src.x + Math.cos(ang) * d, src.y + Math.sin(ang) * d]; };
    const hits = s.hits || 1;
    const bmul = 1 + 0.15 * (lv - 1);
    switch (s.kind) {
      case 'arc':
        for (let i = 0; i < hits; i++) this.later(z, i * (s.interval || 0), () => {
          if (src.dead) return;
          const a = src.f;
          this.fx(z, { k: 'slash', x: r1(src.x), y: r1(src.y), a: r1(a), r: s.range, arc: s.angle, c: s.color, n: i });
          for (const t of this.foes(z, team)) {
            if (Math.hypot(t.x - src.x, t.y - src.y) > s.range + (t.size || 0.5) * 0.6) continue;
            if (Math.abs(angDiff(Math.atan2(t.y - src.y, t.x - src.x), a)) > (s.angle * Math.PI) / 360 + 0.15) continue;
            this.damage(z, t, hit);
          }
        });
        break;
      case 'proj': {
        const n = s.count || 1;
        for (let i = 0; i < n; i++) {
          const spread = s.spread ? ((i - (n - 1) / 2) / Math.max(1, n - 1)) * (s.spread * Math.PI / 180) : 0;
          this.later(z, (s.burst || 0) * i, () => {
            if (src.dead) return;
            const a = (s.burst ? Math.atan2(ay - src.y, ax - src.x) : ang) + spread;
            z.projs.push({ id: this.uid(), team, x: src.x + Math.cos(a) * 0.6, y: src.y + Math.sin(a) * 0.6, a, spd: s.speed, left: s.range, r: s.radius || 0.5, hit, pierce: !!s.pierce, hitSet: new Set(), explode: s.explode || 0, c: s.color, kind: s.arrow ? 'arrow' : s.spear ? 'spear' : 'orb', el: this._el });
          });
        }
        break;
      }
      case 'circle': {
        const [tx, ty] = clampAim(s.range);
        const delay = s.delay || 0;
        this.warn(z, { k: 'circle', x: tx, y: ty, r: s.radius, team, c: s.color }, delay);
        for (let i = 0; i < hits; i++) this.later(z, delay + i * (s.interval || 0), () => {
          this.fx(z, { k: 'boom', x: r1(tx), y: r1(ty), r: s.radius, c: s.color, big: s.mult >= 4 });
          if (s.pull) this.pullFoes(z, team, tx, ty, s.radius + 1.5, s.pull);
          for (const t of this.foes(z, team)) if (Math.hypot(t.x - tx, t.y - ty) < s.radius + (t.size || 0.5) * 0.5) this.damage(z, t, hit);
          if (s.leave && i === hits - 1) this.leaveZone(z, src, s, hit, tx, ty);
        });
        break;
      }
      case 'barrage': { // 조준한 곳 주변에 여러 번 떨어짐 (유성우·벼락비)
        const [cx, cy] = clampAim(s.range);
        // 잡아 둔 대상이 있으면 떨어지는 자리가 그 대상을 따라가요 (반은 정통으로, 반은 주변에)
        const tgt = this._tg != null ? z.mobs.find((m) => m.id === this._tg && m.hp > 0 && Math.hypot(m.x - src.x, m.y - src.y) <= s.range + 4) : null;
        for (let i = 0; i < s.count; i++) {
          const delay = (s.delay || 0.5) + i * (s.interval || 0.12), lead = Math.min(delay, 0.45);
          const drop = () => {
            const ox = tgt && tgt.hp > 0 ? tgt.x : cx, oy = tgt && tgt.hp > 0 ? tgt.y : cy, a = Math.random() * 6.28, d = tgt && i % 2 === 0 ? Math.random() * 0.6 : Math.sqrt(Math.random()) * s.spreadR * (tgt ? 0.7 : 1);
            const tx = ox + Math.cos(a) * d, ty = oy + Math.sin(a) * d;
            this.warn(z, { k: 'circle', x: tx, y: ty, r: s.radius, team, c: s.color }, lead);
            this.later(z, lead, () => {
            this.fx(z, { k: 'boom', x: r1(tx), y: r1(ty), r: s.radius, c: s.color, big: i === s.count - 1 });
            for (const t of this.foes(z, team)) if (Math.hypot(t.x - tx, t.y - ty) < s.radius + (t.size || 0.5) * 0.5) this.damage(z, t, hit);
            });
          };
          this.later(z, delay - lead, drop);
        }
        break;
      }
      case 'traps': { // 덫 여러 개를 흩뿌림
        const [cx, cy] = clampAim(s.range);
        for (let i = 0; i < s.count; i++) {
          const a = (i / s.count) * 6.28, d = i ? s.spreadR : 0;
          z.gz.push({ id: this.uid(), team, k: 'trap', x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, r: s.radius, until: this.time + s.dur, armed: this.time + 0.4, hit, c: s.color, src: src.id, skill: s.id + i });
        }
        this.fx(z, { k: 'nova', x: r1(cx), y: r1(cy), r: s.spreadR + 1, c: s.color });
        break;
      }
      case 'orbit': { // 내 몸을 따라다니며 주변을 계속 침 (회전 칼날·폭풍의 눈)
        z.gz = z.gz.filter((g) => !(g.src === src.id && g.skill === s.id));
        z.gz.push({ id: this.uid(), team, k: 'orbit', x: src.x, y: src.y, r: s.radius, until: this.time + s.dur, tick: s.tick || 0.4, next: this.time + 0.05, hit, c: s.color, src: src.id, follow: src.id, skill: s.id, pull: s.pull });
        if (s.buff) this.addBuff(src, s, bmul);
        break;
      }
      case 'nova':
        if (s.taunt) for (const t of this.foes(z, team)) if (Math.hypot(t.x - src.x, t.y - src.y) < s.radius + 2) { t.target = src.id; t.tauntUntil = this.time + 6; }
        if (s.buff) this.addBuff(src, s, bmul);
        for (let i = 0; i < hits; i++) this.later(z, i * (s.interval || 0), () => {
          if (src.dead) return;
          this.fx(z, { k: 'nova', x: r1(src.x), y: r1(src.y), r: s.radius, c: s.color });
          if (s.pull) this.pullFoes(z, team, src.x, src.y, s.radius + 2, s.pull);
          if (mult) for (const t of this.foes(z, team)) if (Math.hypot(t.x - src.x, t.y - src.y) < s.radius + (t.size || 0.5) * 0.5) this.damage(z, t, hit);
        });
        break;
      case 'line': {
        const sx = src.x, sy = src.y;
        this.warn(z, { k: 'line', x: sx, y: sy, a: ang, len: s.len, w: s.width, team, c: s.color }, s.delay || 0);
        for (let i = 0; i < hits; i++) this.later(z, (s.delay || 0) + i * (s.interval || 0), () => {
          const bx = s.hits > 1 ? src.x : sx, by = s.hits > 1 ? src.y : sy; // 여러 번 치는 광선은 시전자를 따라감
          this.fx(z, { k: 'line', x: r1(bx), y: r1(by), a: r1(ang), len: s.len, w: s.width, c: s.color });
          for (const t of this.foes(z, team)) if (this.inLine(t, bx, by, ang, s.len, s.width)) this.damage(z, t, hit);
          if (s.leave && i === hits - 1) for (let k = 1; k <= 3; k++) this.leaveZone(z, src, s, hit, bx + Math.cos(ang) * s.len * k / 4, by + Math.sin(ang) * s.len * k / 4);
        });
        break;
      }
      case 'dash': {
        const sx = src.x, sy = src.y;
        const moved = this.sweep(z, src, ang, s.dist);
        src.f = ang;
        this.fx(z, { k: 'dash', x: r1(sx), y: r1(sy), x2: r1(src.x), y2: r1(src.y), c: s.color });
        if (mult) for (const t of this.foes(z, team)) if (this.inLine(t, sx, sy, ang, moved + 1, s.width || 1.4)) this.damage(z, t, hit);
        if (s.slam) { this.fx(z, { k: 'boom', x: r1(src.x), y: r1(src.y), r: s.slam, c: s.color, big: true }); for (const t of this.foes(z, team)) if (Math.hypot(t.x - src.x, t.y - src.y) < s.slam + 0.4) this.damage(z, t, { ...hit, mult: hit.mult * 0.8 }); }
        if (s.buff) this.addBuff(src, s, bmul);
        break;
      }
      case 'blink': {
        const [tx, ty] = clampAim(s.range);
        const sx = src.x, sy = src.y;
        this.sweep(z, src, ang, Math.hypot(tx - sx, ty - sy));
        this.fx(z, { k: 'blink', x: r1(sx), y: r1(sy), x2: r1(src.x), y2: r1(src.y), c: s.color });
        this.fx(z, { k: 'nova', x: r1(src.x), y: r1(src.y), r: s.radius, c: s.color });
        for (const t of this.foes(z, team)) if (Math.hypot(t.x - src.x, t.y - src.y) < s.radius + 0.4) this.damage(z, t, hit);
        break;
      }
      case 'buff': {
        const targets = s.party ? this.players.filter((t) => !t.dead && t.zone === src.zone && dist(t, src) < 14) : [src];
        for (const t of targets) { this.addBuff(t, s, bmul); this.fx(z, { k: 'buff', id: t.id, c: s.color }); }
        if (s.taunt) for (const t of this.foes(z, team)) if (Math.hypot(t.x - src.x, t.y - src.y) < s.taunt) { t.target = src.id; t.tauntUntil = this.time + s.buffDur; }
        break;
      }
      case 'heal':
        this.fx(z, { k: 'nova', x: r1(src.x), y: r1(src.y), r: s.radius, c: s.color });
        for (const t of this.players) if (!t.dead && t.zone === src.zone && dist(t, src) <= s.radius) { this.healP(t, (src.S.heal + this.stat(src, 'matk') * 0.4) * s.heal * bmul, z); if (s.buff) { this.addBuff(t, s, bmul); this.fx(z, { k: 'buff', id: t.id, c: s.color }); } }
        if (s.mult) for (const t of this.foes(z, team)) if (Math.hypot(t.x - src.x, t.y - src.y) < s.radius) this.damage(z, t, hit);
        break;
      case 'revive':
        this.fx(z, { k: 'nova', x: r1(src.x), y: r1(src.y), r: s.radius, c: s.color });
        for (const t of this.players) if (t.dead && t.zone === src.zone && dist(t, src) <= s.radius) this.revive(t, (s.reviveHp || 0.5) + 0.08 * (lv - 1));
        if (s.heal) for (const t of this.players) if (!t.dead && t.zone === src.zone && dist(t, src) <= s.radius) this.healP(t, (src.S.heal + this.stat(src, 'matk') * 0.4) * s.heal * bmul, z);
        break;
      case 'zone': case 'trap': {
        const [tx, ty] = clampAim(s.range);
        const g = { id: this.uid(), team, k: s.kind, x: tx, y: ty, r: s.radius, until: this.time + s.dur, tick: s.tick || 0, next: this.time + 0.05, hit, c: s.color, src: src.id, pull: s.pull };
        if (s.leave && s.kind === 'trap') g.leave = s;
        if (s.heal) g.heal = (src.S.heal + this.stat(src, 'matk') * 0.4) * s.heal * bmul;
        if (s.allyBuff) g.allyBuff = s.allyBuff;
        if (s.kind === 'trap') {
          g.armed = this.time + 0.5; g.skill = s.id;
          const mine = z.gz.filter((x) => x.src === src.id && x.skill === s.id);
          if (mine.length >= 3) z.gz = z.gz.filter((x) => x !== mine[0]); // 덫은 스킬마다 3개까지
        }
        z.gz.push(g);
        break;
      }
      case 'summon': {
        const P = D.PETS[s.summon];
        z.mobs = z.mobs.filter((m) => !(m.owner === src.id && m.pet === s.summon));
        for (let i = 0; i < s.count; i++) {
          const lvl = src.char.lv;
          const m = this.spawnMob(z, s.summon, lvl, src.x + rnd(-1.5, 1.5), src.y + rnd(-1.5, 1.5), { pet: s.summon, owner: src.id, team: 'ally' });
          m.mhp = m.hp = Math.round(src.S.mhp * P.hp * bmul * (s.power || 1));
          m.atk = Math.round(this.stat(src, src.char.base === 'mg' ? 'matk' : 'patk') * P.atk * bmul * (s.power || 1));
          m.until = this.time + s.dur;
          this.fx(z, { k: 'nova', x: r1(m.x), y: r1(m.y), r: 1.2, c: s.color });
        }
        break;
      }
      case 'chain': {
        let from = { x: src.x, y: src.y };
        let target = this.nearestFoe(z, team, ax, ay, 4) || this.nearestFoe(z, team, src.x, src.y, s.range);
        const done = new Set();
        for (let i = 0; i < s.jumps && target; i++) {
          done.add(target);
          const tt = target, ff = from;
          this.later(z, i * 0.08, () => { this.fx(z, { k: 'beam', x: r1(ff.x), y: r1(ff.y), x2: r1(tt.x), y2: r1(tt.y), c: s.color }); this.damage(z, tt, hit); });
          from = { x: target.x, y: target.y };
          target = this.foes(z, team).filter((t) => !done.has(t) && Math.hypot(t.x - from.x, t.y - from.y) < s.jumpRange).sort((a, b) => dist(a, from) - dist(b, from))[0];
        }
        break;
      }
      case 'mark': {
        const t = this.nearestFoe(z, team, ax, ay, 4) || this.nearestFoe(z, team, src.x, src.y, s.range);
        if (t) { this.fx(z, { k: 'beam', x: r1(src.x), y: r1(src.y), x2: r1(t.x), y2: r1(t.y), c: s.color }); this.applyStatus(t, s.status, src); this.fx(z, { k: 'nova', x: r1(t.x), y: r1(t.y), r: 1.2, c: s.color }); if (mult) this.damage(z, t, hit); }
        break;
      }
      default:
    }
  }
  /** 적을 한 점으로 끌어당김 (소용돌이) */
  pullFoes(z, team, x, y, R, k) {
    for (const t of this.foes(z, team)) {
      if (t.boss || t.isMob === undefined) continue;
      const d = Math.hypot(t.x - x, t.y - y);
      if (d > R || d < 0.6) continue;
      const a = Math.atan2(y - t.y, x - t.x), step = Math.min(d - 0.5, k);
      this.moveBy(z, t, Math.cos(a) * step, Math.sin(a) * step, (t.size || 0.5) * 0.4);
    }
  }
  /** 남는 장판 (불바다·독안개 등) */
  leaveZone(z, src, s, hit, x, y) {
    const L = s.leave;
    z.gz.push({ id: this.uid(), team: hit.team, k: 'zone', x, y, r: L.radius, until: this.time + L.dur, tick: L.tick || 0.5, next: this.time + 0.2, hit: { ...hit, mult: hit.mult * (L.mult || 0.25), status: L.status || hit.status }, c: L.color || s.color, src: src.id });
  }
  inLine(t, sx, sy, a, len, w) {
    const dx = t.x - sx, dy = t.y - sy;
    const along = dx * Math.cos(a) + dy * Math.sin(a);
    const side = -dx * Math.sin(a) + dy * Math.cos(a);
    return along > -0.5 && along < len + 0.3 && Math.abs(side) < w / 2 + (t.size || 0.5) * 0.5;
  }
  addBuff(t, s, mul) {
    const v = {};
    for (const [k, x] of Object.entries(s.buff)) v[k] = k === 'shield' ? 0 : x > 0 ? x * mul : x;
    t.buffs = (t.buffs || []).filter((b) => b.id !== s.id);
    const b = { id: s.id, name: s.name, icon: s.icon, v, until: this.time + (s.buffDur || 10), dur: s.buffDur || 10 };
    if (s.buff.shield) b.shield = Math.round((this.stat(t, 'matk') * 1.5 + t.S.mhp * 0.12) * s.buff.shield * mul);
    t.buffs.push(b);
    if (t.S) { t.dirty = true; }
  }
  later(z, delay, fn) {
    if (delay <= 0) return fn();
    const el = this._el;
    z.timers.push({ at: this.time + delay, fn: el ? () => { const o = this._el; this._el = el; try { fn(); } finally { this._el = o; } } : fn });
  }
  warn(z, w, delay) { if (delay > 0.05) z.warns.push({ id: this.uid(), ...w, t0: this.time, t1: this.time + delay }); }

  /** 적 목록 (team 입장에서) */
  foes(z, team) {
    if (team === 'ally') return z.mobs.filter((m) => m.team !== 'ally' && m.hp > 0);
    return [...this.players.filter((p) => p.zone === z.id && !p.dead), ...z.mobs.filter((m) => m.team === 'ally' && m.hp > 0)];
  }
  nearestFoe(z, team, x, y, range, skipGather) {
    let best = null, bd = range;
    for (const t of this.foes(z, team)) { if (skipGather && t.gather) continue; const d = Math.hypot(t.x - x, t.y - y); if (d < bd) { bd = d; best = t; } }
    return best;
  }

  // ───────── 피해 · 회복 ─────────
  damage(z, t, hit) {
    if (t.dead || t.hp <= 0 || t.pillarOf) return;
    if (!t.isMob && t.invuln > this.time) {
      if (t.evadeUntil > this.time && !(t.missFxAt > this.time - 0.3)) { t.missFxAt = this.time; this.fx(z, { k: 'miss', x: r1(t.x), y: r1(t.y) }); }
      return;
    }
    const src = this.player(hit.src) || z.mobs.find((m) => m.id === hit.src);
    let dmg;
    if (hit.flat) dmg = hit.flat;
    else {
      const def = t.isMob ? t.def * (hit.type === 'm' ? 0.8 : 1) : this.stat(t, hit.type === 'm' ? 'mdef' : 'def');
      dmg = hit.atk * hit.mult * rnd(0.9, 1.1) * (100 / (100 + Math.max(0, def)));
    }
    let crit = false;
    if (src && !src.isMob && !hit.flat) { if (Math.random() * 100 < this.stat(src, 'crit') + hit.critBonus) { crit = true; dmg *= this.hasTrait(t, 'weak') ? 2.2 : 1.6; } }
    // 보스 특성 (맞는 쪽)
    if (t.isMob && (t.boss || t.wb) && src && !src.isMob && !hit.flat) {
      if (this.hasTrait(t, 'dodge') && !crit && Math.random() < 0.25) { this.fx(z, { k: 'miss', x: r1(t.x), y: r1(t.y) }); return; }
      if (this.hasTrait(t, 'weak') && !crit) dmg *= 0.8;
      if (this.hasTrait(t, 'shell')) dmg *= Math.abs(angDiff(Math.atan2(src.y - t.y, src.x - t.x), t.f)) < 1.6 ? 0.5 : 1.3;
      if (t.ward && (hit.type === 'm' ? 'm' : 'p') === t.ward) dmg *= 0.25;
    }
    // 보스 특성 (때리는 쪽): 광폭
    if (src && src.isMob && src.frenzy) dmg *= 1 + src.frenzy * 0.1;
    if (hit.execute && t.isMob && t.hp < t.mhp * hit.execute) dmg *= 2; // 처형: 체력이 적은 적에게 두 배
    if (src && !src.isMob && t.isMob && !hit.flat) { // 연속 타격(콤보): 끊기지 않고 때릴수록 강해짐
      if (!(src.hcUntil > this.time)) src.hc = 0;
      src.hc = (src.hc || 0) + 1; src.hcUntil = this.time + 2.5;
      dmg *= 1 + Math.min(0.3, src.hc * 0.01);
    }
    if (t.status && t.status.markUntil > this.time) dmg *= 1 + t.status.markK;
    if (t.isMob && t.guard && src && !src.isMob) {
      if (t.guard === 'drums') dmg *= 0.2;
      else if (t.guard === 'front' && t.guardUntil > this.time) dmg *= Math.abs(angDiff(Math.atan2(src.y - t.y, src.x - t.x), t.f)) < 1.75 ? 0.15 : 1.5;
    }
    if (!t.isMob) {
      const red = Math.min(0.8, this.buffSum(t, 'dmgRed') + this.zoneBuff(z, t, 'dmgRed'));
      dmg *= 1 - red;
    }
    dmg = Math.max(1, Math.round(dmg));
    // 보스 마력 보호막: 마법은 두 배로 깎음
    if (t.isMob && t.shield > 0) {
      const mul = hit.type === 'm' ? 2 : 1, a = Math.min(t.shield, dmg * mul);
      t.shield -= a; dmg -= Math.round(a / mul);
      if (t.shield <= 0) { t.shield = 0; this.msgs.push({ text: '💥 마력 보호막이 깨졌어요!', kind: 'good' }); }
      if (dmg <= 0) { this.fx(z, { k: 'dmg', x: r1(t.x), y: r1(t.y), v: 0, c: 0, p: 0, t: t.id }); t.hurtAt = this.time; return; }
    }
    // 보호막
    if (!t.isMob) for (const b of t.buffs) if (b.shield > 0 && dmg > 0) { const a = Math.min(b.shield, dmg); b.shield -= a; dmg -= a; if (b.shield <= 0) b.until = 0; }
    t.hp -= dmg;
    this.fx(z, { k: 'dmg', x: r1(t.x), y: r1(t.y), v: dmg, c: crit ? 1 : 0, p: t.isMob && t.team !== 'ally' ? 0 : 1, t: t.id, s: src && !src.isMob ? src.id : undefined, sx: src ? r1(src.x) : undefined, sy: src ? r1(src.y) : undefined, sk: hit.skill ? 1 : undefined });
    if (hit.status) this.applyStatus(t, hit.status, src);
    if (hit.knock && t.isMob && !t.boss && src) { const a = Math.atan2(t.y - src.y, t.x - src.x); this.moveBy(z, t, Math.cos(a) * hit.knock, Math.sin(a) * hit.knock, t.size * 0.4); }
    if (hit.drain && src && !src.isMob) this.healP(src, dmg * hit.drain, z);
    if (src && src.isMob && !t.isMob && this.hasTrait(src, 'lifesteal')) src.hp = Math.min(src.mhp, src.hp + dmg * 0.4);
    if (t.isMob && t.boss && src && !src.isMob && !hit.flat && this.hasTrait(t, 'thorns') && dist(src, t) < 3.5 + (t.size || 1) * 0.4) {
      const back = Math.min(Math.round(dmg * 0.12), Math.round(src.S.mhp * 0.04));
      if (back > 0) { src.hp = Math.max(1, src.hp - back); src.dirty = true; this.fx(z, { k: 'dmg', x: r1(src.x), y: r1(src.y), v: back, c: 0, p: 1, t: src.id }); }
    }
    if (src && !src.isMob && src.buffs) { const st = this.buffSum(src, 'steal'); if (st > 0) this.healP(src, dmg * st, z); }
    if (t.isMob) {
      t.hurtAt = this.time;
      if (src && !(t.tauntUntil > this.time)) { if (!t.target || Math.random() < 0.25) t.target = src.id; }
      if (src && !src.isMob) { src.combatUntil = this.time + 5; t.lastHitBy = src.id; }
      if (src && src.isMob && src.owner) t.lastHitBy = src.owner;
      if (t.hp <= 0) this.kill(z, t);
    } else {
      t.lastHurt = this.time; t.combatUntil = this.time + 5;
      t.reviving = null;
      if (t.hp <= 0) this.down(z, t);
      t.dirty = true;
    }
  }
  zoneBuff(z, t, k) { let s = 0; for (const g of z.gz) if (g.allyBuff && g.allyBuff[k] && g.team === 'ally' && Math.hypot(t.x - g.x, t.y - g.y) < g.r) s = Math.max(s, g.allyBuff[k]); return s; }
  applyStatus(t, st, src) {
    if (!st) return;
    const s = t.status || (t.status = {});
    const bossK = t.boss ? 0.35 : 1; // 보스는 상태 이상이 짧게
    const dur = st.dur || 0;
    if (st.slow) { s.slowUntil = this.time + dur; s.slowK = Math.min(0.8, st.slow * (t.boss ? 0.5 : 1)); }
    if (st.stun) s.stunUntil = Math.max(s.stunUntil || 0, this.time + st.stun * bossK);
    if (st.freeze) s.freezeUntil = Math.max(s.freezeUntil || 0, this.time + st.freeze * bossK);
    if (st.root) s.rootUntil = Math.max(s.rootUntil || 0, this.time + st.root * bossK);
    if (st.mark) { s.markUntil = this.time + dur; s.markK = st.mark; }
    const atk = src ? (src.isMob ? src.atk : this.stat(src, 'matk') * 0.5 + this.stat(src, 'patk') * 0.5) : 10;
    if (st.burn) s.burn = { dps: atk * st.burn, until: this.time + dur, src: src && src.id, next: this.time + 0.5 };
    if (st.bleed) s.bleed = { dps: atk * st.bleed, until: this.time + dur, src: src && src.id, next: this.time + 0.5 };
  }
  healP(t, amount, z) {
    if (t.dead) return;
    if (z && z.boss && z.boss.engaged && this.hasTrait(z.boss, 'healcut') && dist(t, z.boss) < 12) amount *= 0.5;
    const a = Math.round(amount);
    const real = Math.min(a, t.S.mhp - t.hp);
    t.hp += real;
    if (z) this.fx(z, { k: 'heal', x: r1(t.x), y: r1(t.y), v: a });
    t.dirty = true;
  }
  down(z, p) {
    p.hp = 0; p.dead = true; p.deadAt = this.time; p.buffs = []; p.reviving = null;
    this.fx(z, { k: 'down', id: p.id });
    this.msgs.push({ text: `💫 ${p.name}님이 쓰러졌어요! 곁에서 [F]를 눌러 일으켜 세울 수 있어요.`, kind: 'bad' });
    for (const m of z.mobs) if (m.target === p.id) m.target = null;
  }
  revive(t, ratio) {
    if (!t.dead) return;
    t.dead = false; t.hp = Math.round(t.S.mhp * ratio); t.sp = Math.max(t.sp, Math.round(t.S.msp * 0.3));
    t.invuln = this.time + 2;
    this.fx(this.zone(t.zone), { k: 'revive', id: t.id });
    t.dirty = true;
  }

  // ───────── 몬스터 ─────────
  spawnMob(z, k, lv, x, y, extra = {}) {
    const M = D.MOBS[k] || D.PETS[k];
    const s = D.MOBS[k] ? D.mobStats(M, lv) : { hp: 100, atk: 10, def: 0, exp: 0, silver: 0 };
    const m = { id: this.uid(), isMob: true, k, lv, x, y, sx: x, sy: y, f: rnd(0, 6.28), hp: s.hp, mhp: s.hp, atk: s.atk, def: s.def, exp: s.exp, silver: s.silver,
      spd: M.spd || 0, size: M.size || 1, ai: M.ai || 'melee', boss: !!M.boss, fly: !!M.fly, team: 'mob', target: null, atkCd: rnd(0.5, 1.5), wind: null, status: {}, an: 0, pcd: {}, nextPat: this.time + 3, ...extra };
    if (m.team === 'ally') { m.spd = M.spd; m.range = M.range; m.aspd = M.aspd; }
    z.mobs.push(m);
    return m;
  }
  mobRange(m) { return m.ai === 'ranged' ? 7.5 : m.ai === 'caster' ? 8 : 1.1 + m.size * 0.6; }

  kill(z, m) {
    m.hp = 0;
    z.mobs = z.mobs.filter((x) => x !== m);
    this.fx(z, { k: 'die', id: m.id, x: r1(m.x), y: r1(m.y), boss: m.boss ? 1 : 0 });
    if (m.team === 'ally') return;
    if (m.slot) { m.slot.mob = null; m.slot.at = this.time + rnd(12, 18); }
    if (m.prisonOf) { this.releaseProp(z, m); const q = this.player(m.prisonOf); this.msgs.push({ text: `✨ ${q ? q.name : '동료'}을(를) 얼음 감옥에서 구했어요!`, kind: 'good' }); }
    if (m.drumOf) {
      const b = z.mobs.find((x) => x.id === m.drumOf);
      const left = z.mobs.filter((x) => x.drumOf === m.drumOf).length;
      if (b && !left) { b.guard = null; b.status.stunUntil = this.time + 3; this.msgs.push({ text: `✨ 북을 모두 부쉈어요! ${D.MOBS[b.k].name}이(가) 휘청거려요!`, kind: 'good' }); }
      else if (b) this.msgs.push({ text: `🥁 북 하나 남았어요!`, kind: 'info' });
    }
    if (m.minionOf) return; // 보스가 부른 졸개는 보상 없음
    if (m.evMob && z.ev) z.ev.prog++;
    if (m.treasure) { const q = this.players.find((x) => x.zone === z.id && !x.bot) ; if (q) this.giveChest(q, z, m.x, m.y); }
    const here = this.players.filter((p) => p.zone === z.id);
    // 경험치·실버: 같은 지역의 모두에게
    for (const p of here) {
      const lvDiff = m.lv - p.char.lv;
      const mul = lvDiff < -12 ? 0.05 : lvDiff < -8 ? 0.15 : lvDiff < -5 ? 0.4 : 1;
      if (!m.boss && Math.abs(lvDiff) <= 6) this.missionProgress(p, 'hunt');
      if (m.boss || m.elite) this.missionProgress(p, 'boss');
      this.gainExp(p, Math.round(m.exp * mul * (p.dead ? 0.5 : 1)), z);
      p.char.silver += m.silver; p.char.kills++;
      p.dirty = true;
      // 퀘스트
      if (!m.boss) this.taskProgress(p, 'hunt', (t) => t.zone === z.id && t.mob === m.k);
      const q = D.QUESTS[p.char.quest];
      if (q && q.zone === z.id && ((q.type === 'kill' && !m.boss) || (q.type === 'boss' && m.boss))) {
        p.char.qprog++;
        if (p.char.qprog >= q.n) this.completeQuest(p, z);
      }
    }
    if (m.boss || m.elite || Math.random() < 0.05) for (const p of here) this.checkTitles(p);
    // 몬스터 정수 (제작 재료)
    const eg = clamp(z.def.chapter || 1, 1, 4);
    for (const p of here) if (!p.bot && (m.boss || m.elite || Math.random() < 0.12)) {
      const n = m.boss ? 3 : m.elite ? 2 : 1;
      p.char.mats['ess' + eg] = (p.char.mats['ess' + eg] || 0) + n;
      this.note(p, `🔮 ${D.MATS['ess' + eg].name} +${n}`, 'loot1');
    }
    this.fx(z, { k: 'silver', x: r1(m.x), y: r1(m.y), v: m.silver });
    // 떨어뜨리는 물건
    const tier = z.id;
    if (m.boss) {
      for (let i = 0; i < 2 + here.filter((p) => !p.bot).length; i++) this.dropItem(z, m.x + rnd(-2, 2), m.y + rnd(-2, 2), makeItem(tier, rollRarity(2)));
      this.dropPot(z, m.x, m.y, D.potKey('hp', z.def.chapter), 3); this.dropPot(z, m.x + 1, m.y, D.potKey('sp', z.def.chapter), 3);
      this.bossReset(z, m);
      const humans = here.filter((p) => !p.bot);
      for (const p of humans) {
        const st = (p.char.stats = p.char.stats || {}); st.boss = st.boss || {}; st.boss[m.k] = (st.boss[m.k] || 0) + 1;
        if (humans.length >= 2) st.duo = (st.duo || 0) + 1;
        this.cosmeticDrop(p, 0.35); this.checkTitles(p);
        this.setDrop(p, z.id);
      }
      z.boss = null; z.bossAt = this.time + 90;
      if (z.map.dungeon) { const g = this.dg(z); g.done = true; for (const d of z.map.dungeon.doors) g.open[d.id] = 1; }
      this.msgs.push({ text: `🏆 ${D.MOBS[m.k].name}을(를) 쓰러뜨렸어요!`, kind: 'good' });
    } else if (m.wb) {
      this.worldBossReward(z, m);
    } else if (m.elite) {
      const humans = here.filter((p) => !p.bot).length;
      for (const p of here.filter((q) => !q.bot)) { const st = (p.char.stats = p.char.stats || {}); st.fb = (st.fb || 0) + 1; this.cosmeticDrop(p, 0.25); this.checkTitles(p); }
      for (let i = 0; i < 2 + humans; i++) this.dropItem(z, m.x + rnd(-2, 2), m.y + rnd(-2, 2), makeItem(Math.min(D.ZONES.length - 1, tier + (Math.random() < 0.3 && !D.ZONES[tier + 1]?.town ? 1 : 0)), rollRarity(2)));
      this.dropPot(z, m.x, m.y, D.potKey('hp', z.def.chapter), 2); this.dropPot(z, m.x + 1, m.y, D.potKey('sp', z.def.chapter), 2);
      this.msgs.push({ text: `🏆 필드 보스 「거대한 ${D.MOBS[m.k].name}」을(를) 쓰러뜨렸어요!`, kind: 'good' });
    } else {
      const luck = here.some((q) => this.buffSum(q, 'luck') > 0);
      if (Math.random() < (luck ? 0.14 : 0.07) || m.elite) this.dropItem(z, m.x, m.y, makeItem(tier, rollRarity(luck || m.elite ? 1 : 0)));
      if (Math.random() < 0.06) this.dropPot(z, m.x, m.y, D.potKey(Math.random() < 0.6 ? 'hp' : 'sp', z.def.chapter), 1);
    }
  }
  /** 세트 장비: 보스마다 정해진 부위, 사람마다 따로 (8번 잡으면 반드시) */
  setDrop(p, zid) {
    const set = Object.values(D.SETS).find((S) => S.bosses[zid]);
    if (!set) return;
    const c = p.char, pity = (c.setPity = c.setPity || {});
    pity[zid] = (pity[zid] || 0) + 1;
    if (Math.random() >= 0.16 && pity[zid] < 8) return;
    pity[zid] = 0;
    const it = makeSetItem(set.id, set.bosses[zid], zid, D.BASE[c.base].weapon);
    if (c.inv.length >= invMax(c)) { const z = this.zone(p.zone); this.dropItem(z, p.x, p.y, it); } else c.inv.push(it);
    this.note(p, `🌟 세트 장비! ${it.icon} ${it.name}`, 'loot5');
    this.msgs.push({ text: `🌟 ${p.name}이(가) 세트 장비 「${it.name}」을(를) 얻었어요!`, kind: 'good' });
    p.dirty = true;
  }
  dropItem(z, x, y, item) { z.drops.push({ id: this.uid(), x, y, item, at: this.time, until: this.time + 120 }); }
  dropPot(z, x, y, pot, n) { z.drops.push({ id: this.uid(), x, y, pot, n, at: this.time, until: this.time + 120 }); }
  gainExp(p, amount, z) {
    const c = p.char;
    if (amount <= 0) return;
    amount = Math.round(amount * (1 + this.buffSum(p, 'exp')));
    if (c.lv < D.MAX_LV) {
      c.exp += amount;
      while (c.lv < D.MAX_LV && c.exp >= D.expNeed(c.lv)) {
        c.exp -= D.expNeed(c.lv); c.lv++; c.statPts++;
        if (c.lv % 3 === 0) { c.skillPts.all = (c.skillPts.all || 0) + 1; this.note(p, '📘 레벨 보너스: 스킬 포인트 +1 [K]', 'good'); }
        p.S = calcStats(c); p.hp = p.S.mhp; p.sp = p.S.msp;
        this.fx(z, { k: 'lvup', id: p.id, c: '#ffe070' });
        this.note(p, `⭐ 레벨 ${c.lv}! 스탯 포인트를 받았어요 [C]`, 'good');
      }
      if (c.lv >= D.MAX_LV) c.exp = 0;
    }
    this.gainClassExp(p, amount, z);
    p.dirty = true;
  }
  gainClassExp(p, amount, z) {
    const c = p.char;
    const top = topClass(c);
    if (top.lv >= D.CLASS_MAX && rankOf(c) < D.MAX_RANK) { c.carry = Math.min((c.carry || 0) + amount, D.classNeed(rankOf(c) + 1, 1) * 6); return; }
    if (top.lv < D.CLASS_MAX) {
      top.exp += amount;
      const r = rankOf(c);
      while (top.lv < D.CLASS_MAX && top.exp >= D.classNeed(r, top.lv)) {
        top.exp -= D.classNeed(r, top.lv); top.lv++;
        c.skillPts.all = (c.skillPts.all || 0) + 1;
        this.fx(z, { k: 'lvup', id: p.id, c: D.CLASSES[top.id].color, cls: 1 });
        this.note(p, `📘 ${D.CLASSES[top.id].name} 클래스 레벨 ${top.lv}! 스킬 포인트 +1 [K]`, 'good');
        if (top.lv >= D.CLASS_MAX) {
          if (r < D.MAX_RANK) c.carry = (c.carry || 0) + top.exp;
          top.exp = 0;
          if (r < D.MAX_RANK) this.note(p, `🎓 클래스 레벨을 모두 채웠어요! 마을의 교관 이든에게 가면 ${r + 1}랭크로 전직할 수 있어요.`, 'good');
        }
      }
    }
    p.dirty = true;
  }
  completeQuest(p, z) {
    const c = p.char;
    const q = D.QUESTS[c.quest];
    if (!q) return;
    c.silver += q.silver;
    this.note(p, `📜 퀘스트 완료: ${q.title} (+${q.exp} 경험치, +${q.silver} 실버)`, 'good');
    if (q.item) { const it = makeItem(q.zone, 2 + (Math.random() < 0.3 ? 1 : 0), p.bot ? D.BASE[c.base].weapon : undefined); if (c.inv.length < invMax(c)) { c.inv.push(it); this.note(p, `🎁 보상: ${it.name}`, 'good'); } }
    if (q.unlock && q.unlock < D.ZONES.length && c.maxZone < q.unlock) { c.maxZone = q.unlock; this.note(p, `🗺 새 지역이 열렸어요: ${D.ZONES[q.unlock].name}`, 'good'); }
    if (q.chapterEnd) {
      c.chapters = Math.max(c.chapters || 0, q.chapterEnd); if (q.chapterEnd === 1) c.cleared = true;
      const town = D.ZONES[q.zone + 1];
      this.msgs.push({ text: `🌟 ${p.name}님이 ${D.CHAPTERS[q.chapterEnd]}을(를) 끝냈어요! — 다음 장 「${D.CHAPTERS[q.chapterEnd + 1]}」이 열렸어요. ${D.ZONES[q.zone].name} 북쪽 차원문 너머 ${town.name}(으)로 가세요.`, kind: 'good' });
    }
    if (q.unlock >= D.ZONES.length) { c.chapters = 4; c.cleared2 = true; this.msgs.push({ text: `👑 ${p.name}님이 창세신 아스트라를 쓰러뜨렸어요! 세상이 지켜졌습니다. (최종 엔딩)`, kind: 'good' }); }
    c.quest++; c.qprog = 0;
    this.fx(z, { k: 'quest', id: p.id });
    this.gainExp(p, q.exp, z);
  }

  // ───────── 한 틱 ─────────
  tick() {
    this.time += DT;
    this.worldBossTick();
    const active = new Set(this.players.map((p) => p.zone));
    for (const p of this.players) if (p.bot) this.botThink(p);
    for (const p of this.players) this.tickPlayer(p);
    for (const [id, z] of this.zs) {
      if (!active.has(id)) continue;
      this.tickZone(z);
      this.eventZoneTick(z);
      if (z.map.town) this.townEvTick(z);
    }
    this.eventTick();
  }

  tickPlayer(p) {
    const z = this.zone(p.zone);
    const c = p.char;
    c.playTime = (c.playTime || 0) + DT;
    p.buffs = p.buffs.filter((b) => b.until > this.time);
    if (p.dead) return;
    // 지속 피해
    this.dot(z, p);
    if (p.dead) return;
    // 회복
    const town = z.map.town;
    const resting = this.time - p.lastHurt > 5;
    p.hp = Math.min(p.S.mhp, p.hp + p.S.mhp * ((town ? 0.06 : resting ? 0.012 : 0.002) + this.buffSum(p, 'regen')) * DT);
    p.sp = Math.min(p.S.msp, p.sp + (p.S.spRegen + p.S.msp * (town ? 0.05 : 0.008)) * DT);
    // 채집 중: 움직이거나 맞거나 공격하면 멈춤
    if (p.gather) {
      const g = p.gather;
      if (Math.hypot(p.x - g.x0, p.y - g.y0) > 0.7 || p.lastHurt > g.start || p.inp.atk) { p.gather = null; p.dirty = true; this.note(p, '채집을 멈췄어요.', 'info'); }
      else if (this.time >= g.until) { p.gather = null; this.finishGather(p, z, g); }
    }
    // 귀환
    if (p.recall) {
      if (p.dead || Math.hypot(p.x - p.recall.x, p.y - p.recall.y) > 0.6 || p.inp.atk) { p.recall = null; p.dirty = true; if (!p.dead) this.note(p, '움직여서 귀환을 멈췄어요.', 'info'); }
      else if (this.time >= p.recall.until) {
        p.recall = null; p.recallCd = this.time + 10;
        const m = z.map;
        if (m.warp) this.place(p, p.zone, m.warp.x, m.warp.y + 2); else this.place(p, p.zone, m.arrive.start[0], m.arrive.start[1]);
        p.hsIn = null; p.gather = null; p.reviving = null;
        this.fx(z, { k: 'revive', id: p.id });
        for (const b of this.players) if (b.bot && b.leader === p.id && b.zone === p.zone && !b.dead) { b.x = p.x + 1; b.y = p.y + 0.5; }
      }
    }
    // 일으켜 세우기
    if (p.reviving) {
      const t = this.player(p.reviving.target);
      if (!t || !t.dead || dist(p, t) > 2.8 || Math.hypot(p.x - p.reviving.x, p.y - p.reviving.y) > 0.6 || p.inp.atk) p.reviving = null;
      else if (this.time >= p.reviving.until) { this.revive(t, 0.3); p.reviving = null; }
    }
    if (this.stunned(p)) return;
    // 구르기 중
    if (p.dodge) {
      if (p.dodge.until > this.time) this.moveBy(z, p, p.dodge.vx * DT, p.dodge.vy * DT);
      else p.dodge = null;
    }
    // 캐스팅: 움직이거나 기본 공격을 누르면 끊기고, 다 모이면 나감
    if (p.casting) {
      const cs = p.casting;
      if (p.inp.mx || p.inp.my || p.dodge) { p.casting = null; p.dirty = true; this.fx(z, { k: 'castcut', id: p.id, x: r1(p.x), y: r1(p.y) }); }
      else if (this.time >= cs.until) {
        p.casting = null; p.castDone = true;
        // 잡아 둔 대상이 있으면 다 모인 순간의 위치로 (그새 움직였어도 따라감)
        const tm = cs.tg != null && z.mobs.find((m) => m.id === cs.tg && m.hp > 0);
        try { this.useSkill(p, cs.id, tm ? tm.x : cs.ax, tm ? tm.y : cs.ay, cs.tg); } finally { p.castDone = false; }
      }
      if (p.casting) return;
    }
    // 이동
    const { mx, my } = p.inp;
    if ((mx || my) && p.lock <= this.time && !this.rooted(p)) {
      const sp = this.moveSpeed(p) * (p.slowMove > this.time ? 0.45 : 1) * DT;
      this.moveBy(z, p, mx * sp, my * sp);
      if (p.slowMove <= this.time) p.f = Math.atan2(my, mx);
    }
    // 기본 공격
    if (p.inp.atk && p.atkCd <= this.time && p.lock <= this.time && !town) {
      const B = D.BASE[c.base].basic;
      const aspd = p.S.aspd * (1 + this.buffSum(p, 'aspd'));
      p.atkCd = this.time + 0.62 / aspd;
      p.slowMove = this.time + 0.3;
      // 가까운 적 자동 조준 (없으면 마우스 방향)
      // 잡아 둔 대상이 사거리 안이면 그걸, 아니면 가장 가까운 적
      const lk = p.inp.tg && z.mobs.find((m) => m.id === p.inp.tg && m.team !== 'ally' && m.hp > 0);
      const tg = lk && dist(lk, p) <= autoAimRange(B) + (lk.size || 0.5) ? lk : this.nearestFoe(z, 'ally', p.x, p.y, autoAimRange(B));
      const ax = tg ? tg.x : p.inp.ax, ay = tg ? tg.y : p.inp.ay;
      p.f = Math.atan2(ay - p.y, ax - p.x);
      p.an++; p.ak = B.kind === 'arc' ? 'swing' : D.BASE[c.base].weapon === 'bow' ? 'shoot' : 'cast';
      // 기본 공격 3연타: 세 번째는 더 세고 넓게
      p.bchain = p.lastBasic > this.time - 1.2 ? (p.bchain || 0) % 3 + 1 : 1; p.lastBasic = this.time;
      const fin = p.bchain === 3;
      const BB = fin ? { ...B, id: 'basic', mult: B.mult * 1.8, range: (B.range || 0) + 0.5, angle: (B.angle || 0) + 40, radius: (B.radius || 0.5) * 1.6, explode: B.kind === 'proj' ? 1.6 : 0, knock: 0.8 } : { ...B, id: 'basic' };
      if (fin) this.fx(z, { k: 'combo', id: p.id, n: 3, fin: 1 });
      this.cast(z, p, BB, 1, ax, ay);
      p.combatUntil = this.time + 5;
    }
    // 물건 줍기
    {
      for (const d of z.drops) {
        if (Math.hypot(d.x - p.x, d.y - p.y) > 1.4 || this.time - d.at < 0.6) continue;
        if (d.item) {
          if (p.bot) continue;
          if (c.inv.length >= invMax(c)) { if (!d.full) { this.note(p, '가방이 가득 찼어요!', 'bad'); d.full = true; } continue; }
          c.inv.push(d.item);
          this.note(p, `📦 ${d.item.name} 획득`, 'loot' + d.item.rarity);
        } else if (d.ev) {
          if (z.ev) z.ev.prog++;
          this.fx(z, { k: 'buff', id: p.id, c: '#ffe060' });
        } else {
          c.pots[d.pot] = (c.pots[d.pot] || 0) + d.n;
          this.note(p, `${D.POTIONS[d.pot].icon} ${D.POTIONS[d.pot].name} +${d.n}`, 'loot0');
        }
        d.taken = true;
        p.dirty = true;
      }
      z.drops = z.drops.filter((d) => !d.taken && d.until > this.time);
    }
  }

  dot(z, e) {
    const s = e.status;
    if (!s) return;
    for (const k of ['burn', 'bleed']) {
      const d = s[k];
      if (!d) continue;
      if (d.until < this.time) { s[k] = null; continue; }
      if (this.time >= d.next) {
        d.next += 0.5;
        this.damage(z, e, { flat: Math.max(1, Math.round(d.dps * 0.5)), src: d.src, team: e.isMob ? 'ally' : 'mob' });
      }
    }
  }

  tickZone(z) {
    if (z.map.dungeon) this.dgTick(z);
    if (z.mg) this.mgTick(z);
    // 예약된 효과
    if (z.timers.length) {
      const due = z.timers.filter((t) => t.at <= this.time);
      z.timers = z.timers.filter((t) => t.at > this.time);
      for (const t of due) t.fn();
    }
    z.warns = z.warns.filter((w) => w.t1 > this.time);
    for (const w of z.warns) if (w.fol) { const q = this.player(w.fol); if (q && q.zone === z.id) { w.x = q.x; w.y = q.y; } }
    // 몬스터 다시 나오기
    if (!z.map.town) {
      const zd = z.def;
      for (const g of z.groups) for (const sl of g.slots) {
        if (sl.mob || sl.at > this.time) continue;
        if (this.players.some((p) => p.zone === z.id && Math.hypot(p.x - g.x, p.y - g.y) < 9)) { sl.at = this.time + 3; continue; }
        const lv = Math.round(zd.lv[0] + (zd.lv[1] - zd.lv[0]) * clamp(1 - (g.y - z.map.arena.y) / (z.map.h - z.map.arena.y), 0, 1) + rnd(-1, 1));
        let x = g.x + rnd(-2.5, 2.5), y = g.y + rnd(-2.5, 2.5);
        if (this.blockedAt(z, x, y, 0.5)) { x = g.x; y = g.y; }
        const m = this.spawnMob(z, sl.k, clamp(lv, zd.lv[0], zd.lv[1]), x, y);
        m.slot = sl; sl.mob = m;
      }
      if (!z.boss && z.bossAt && this.time >= z.bossAt && !this.players.some((p) => p.zone === z.id && Math.hypot(p.x - z.map.arena.x, p.y - z.map.arena.y) < z.map.arena.r)) {
        const b = this.spawnMob(z, zd.boss, zd.bossLv, z.map.arena.x, z.map.arena.y - 2);
        const humans = Math.max(1, this.players.length);
        b.mhp = b.hp = Math.round(b.hp * (0.6 + 0.4 * humans) * BOSS_HP);
        b.atk = Math.round(b.atk * BOSS_ATK);
        b.f = Math.PI / 2;
        z.boss = b;
      }
      // 필드 보스: 몇 분마다 사냥터 어딘가에 거대한 몬스터가 나타남 (좋은 장비를 떨어뜨림)
      if (z.fbAt === undefined) z.fbAt = this.time + FIELD_BOSS.first;
      if (!z.fb && this.time >= z.fbAt) {
        const sp = z.map.spawns[Math.floor(Math.random() * z.map.spawns.length)];
        const k = zd.mobs[Math.floor(Math.random() * zd.mobs.length)];
        const fb = this.spawnMob(z, k, zd.lv[1] + 2, sp.x, sp.y, { elite: true });
        fb.mhp = fb.hp = Math.round(fb.hp * FIELD_BOSS.hp * (0.7 + 0.3 * Math.max(1, this.players.filter((q) => !q.bot).length)));
        fb.atk = Math.round(fb.atk * FIELD_BOSS.atk); fb.def = Math.round(fb.def * 1.5);
        fb.size *= 1.7; fb.exp *= 15; fb.silver *= 12;
        z.fb = fb;
        this.msgs.push({ text: `👑 필드 보스 「거대한 ${D.MOBS[k].name}」이(가) ${z.def.name}에 나타났어요!`, kind: 'bad' });
      }
      if (z.fb && !z.mobs.includes(z.fb)) { z.fb = null; z.fbAt = this.time + FIELD_BOSS.every; }
    }
    this.arenaHazards(z);
    // 장판
    for (const g of z.gz) {
      if (g.follow) { const o = this.player(g.follow); if (!o || o.dead || o.zone !== z.id) g.until = 0; else { g.x = o.x; g.y = o.y; } }
      if (g.pull && g.tick && this.time >= g.next) this.pullFoes(z, g.team, g.x, g.y, g.r + 1.5, g.pull * g.tick);
      if (g.k === 'trap') {
        if (this.time < g.armed) continue;
        const foes = this.foes(z, g.team).filter((t) => Math.hypot(t.x - g.x, t.y - g.y) < 1.2 + (t.size || 0.5) * 0.4);
        if (foes.length) {
          this.fx(z, { k: 'boom', x: r1(g.x), y: r1(g.y), r: g.r, c: g.c });
          for (const t of this.foes(z, g.team)) if (Math.hypot(t.x - g.x, t.y - g.y) < g.r) this.damage(z, t, g.hit);
          if (g.leave) { const o = this.player(g.src); if (o) this.leaveZone(z, o, g.leave, g.hit, g.x, g.y); }
          g.until = 0;
        }
        continue;
      }
      if (g.k === 'orbit' && g.tick && this.time >= g.next) this.fx(z, { k: 'nova', x: r1(g.x), y: r1(g.y), r: g.r, c: g.c });
      if (g.tick && this.time >= g.next) {
        g.next += g.tick;
        if (g.hit && g.hit.mult) for (const t of this.foes(z, g.team)) if (Math.hypot(t.x - g.x, t.y - g.y) < g.r + (t.size || 0.5) * 0.4) this.damage(z, t, g.hit);
        if (g.heal) for (const p of this.players) if (p.zone === z.id && !p.dead && Math.hypot(p.x - g.x, p.y - g.y) < g.r) this.healP(p, g.heal * g.tick, z);
      }
    }
    z.gz = z.gz.filter((g) => g.until > this.time);
    // 투사체
    for (const pr of z.projs) {
      const step = pr.spd * DT;
      pr.x += Math.cos(pr.a) * step; pr.y += Math.sin(pr.a) * step; pr.left -= step;
      let boom = false;
      for (const t of this.foes(z, pr.team)) {
        if (pr.hitSet.has(t.id)) continue;
        if (Math.hypot(t.x - pr.x, t.y - pr.y) < pr.r + (t.size || 0.5) * 0.5) {
          if (pr.explode) { boom = true; break; }
          pr.hitSet.add(t.id);
          this.damage(z, t, pr.hit);
          if (!pr.pierce) { pr.left = 0; break; }
        }
      }
      if (!boom && !pr.fly && this.blockedAt(z, pr.x, pr.y, 0.05) && pr.left > 0) {
        // 낮은 장식은 통과, 큰 소품·벽에 막힘
        if (pr.explode) boom = true; else pr.left = 0;
      }
      if (boom || (pr.explode && pr.left <= 0)) {
        this.fx(z, { k: 'boom', x: r1(pr.x), y: r1(pr.y), r: pr.explode, c: pr.c, ...(pr.el ? { el: pr.el.el, rk: pr.el.rk } : {}) });
        for (const t of this.foes(z, pr.team)) if (Math.hypot(t.x - pr.x, t.y - pr.y) < pr.explode + (t.size || 0.5) * 0.4) this.damage(z, t, pr.hit);
        pr.left = 0;
      }
    }
    z.projs = z.projs.filter((pr) => pr.left > 0);
    // 몬스터
    for (const m of z.mobs.slice()) {
      if (m.hp <= 0) continue;
      if (m.until && m.until < this.time) { this.kill(z, m); continue; }
      this.dot(z, m);
      if (m.hp <= 0) continue;
      if (m.team === 'ally') this.tickPet(z, m); else this.tickMob(z, m);
    }
    // 몬스터끼리 살짝 밀어내기
    // 가까운 칸끼리만 비교 (넓은 맵에 몬스터가 많아도 빠르게)
    const ms = z.mobs, cell = new Map(), CS = 4;
    for (const m of ms) { const k = Math.floor(m.x / CS) * 4096 + Math.floor(m.y / CS); let c = cell.get(k); if (!c) cell.set(k, (c = [])); c.push(m); }
    const pairs = [];
    for (const [k, c] of cell) {
      const cx = Math.floor(k / 4096), cy = k - cx * 4096;
      for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) pairs.push(c[i], c[j]);
      for (const [dx, dy] of [[1, -1], [1, 0], [1, 1], [0, 1]]) { const o = cell.get((cx + dx) * 4096 + cy + dy); if (o) for (const a of c) for (const b of o) pairs.push(a, b); }
    }
    for (let i = 0; i < pairs.length; i += 2) {
      const a = pairs[i], b = pairs[i + 1];
      const d = Math.hypot(a.x - b.x, a.y - b.y), need = (a.size + b.size) * 0.4;
      if (d < need && d > 0.001) {
        const push = (need - d) * 0.25, ux = (a.x - b.x) / d, uy = (a.y - b.y) / d;
        if (!a.boss) this.moveBy(z, a, ux * push, uy * push, a.size * 0.35);
        if (!b.boss) this.moveBy(z, b, -ux * push, -uy * push, b.size * 0.35);
      }
    }
  }

  tickPet(z, m) {
    const owner = this.player(m.owner);
    if (!owner || owner.zone !== z.id) { this.kill(z, m); return; }
    m.atkCd -= DT;
    let t = m.target && z.mobs.find((x) => x.id === m.target && x.hp > 0 && x.team !== 'ally');
    if (!t || dist(t, owner) > 14) t = this.nearestFoe(z, 'ally', owner.x, owner.y, 10);
    m.target = t ? t.id : null;
    if (t) {
      const d = dist(m, t);
      m.f = Math.atan2(t.y - m.y, t.x - m.x);
      if (d > m.range + t.size * 0.4) this.stepToward(z, m, t.x, t.y, m.spd);
      else if (m.atkCd <= 0) {
        m.atkCd = m.aspd; m.an++;
        this.damage(z, t, { atk: m.atk, type: 'p', mult: 1, src: m.id, team: 'ally' });
      }
    } else if (dist(m, owner) > 3) this.stepToward(z, m, owner.x + Math.cos(m.id) * 1.5, owner.y + Math.sin(m.id) * 1.5, m.spd);
  }

  stepToward(z, m, tx, ty, spd) {
    const a = Math.atan2(ty - m.y, tx - m.x);
    const s = spd * DT * (m.status && m.status.slowUntil > this.time ? 1 - m.status.slowK : 1);
    m.f = a;
    if (!this.moveBy(z, m, Math.cos(a) * s, Math.sin(a) * s, m.fly ? 0.1 : m.size * 0.35)) {
      // 막히면 옆으로 비켜 가기
      const side = (m.id % 2 ? 1 : -1) * Math.PI / 2;
      this.moveBy(z, m, Math.cos(a + side) * s, Math.sin(a + side) * s, m.fly ? 0.1 : m.size * 0.35);
    }
    m.moving = this.time;
  }

  tickMob(z, m) {
    const M = D.MOBS[m.k];
    if (M.ai === 'none') return;
    if (M.ai === 'flee') { // 가장 가까운 사람에게서 도망 (가끔 멈칫)
      if (this.stunned(m)) return;
      const near = this.foes(z, 'mob').sort((a, b) => dist(a, m) - dist(b, m))[0];
      if (near && dist(near, m) < 9 && Math.sin(this.time * 1.7 + m.id) > -0.6) {
        let a = Math.atan2(m.y - near.y, m.x - near.x) + Math.sin(this.time * 2 + m.id) * 0.6;
        const s = m.spd * DT * (m.status.slowUntil > this.time ? 1 - m.status.slowK : 1);
        if (!this.moveBy(z, m, Math.cos(a) * s, Math.sin(a) * s, 0.4)) { a += Math.PI / 2; this.moveBy(z, m, Math.cos(a) * s, Math.sin(a) * s, 0.4); }
        m.f = a; m.moving = this.time;
      }
      return;
    }
    if (this.stunned(m)) { if (m.wind && !m.boss) m.wind = null; return; }
    m.atkCd -= DT;
    // 공격 준비 중
    if (m.wind) {
      if (this.time >= m.wind.at) { const w = m.wind; m.wind = null; m.an++; w.fn(); }
      return;
    }
    // 대상 찾기
    let t = m.target ? (this.player(m.target) || z.mobs.find((x) => x.id === m.target)) : null;
    if (t && (t.dead || t.hp <= 0 || (t.zone !== undefined && t.zone !== z.id))) t = null;
    const home = { x: m.sx, y: m.sy };
    const leash = m.boss ? z.map.arena.r + 5 : 20;
    if (t && Math.hypot(t.x - (m.boss ? z.map.arena.x : home.x), t.y - (m.boss ? z.map.arena.y : home.y)) > leash) t = null;
    if (!t) {
      const hurt = m.hurtAt > this.time - 4;
      // 순한 몬스터는 먼저 맞기 전엔 덤비지 않아요. 채집 중인 사람도 먼저 노리지 않아요
      const aggro = m.boss ? z.map.arena.r : hurt ? 14 : (M.passive && !m.elite) ? 0 : 6.5;
      const cx = m.boss ? z.map.arena.x : m.x, cy = m.boss ? z.map.arena.y : m.y;
      t = aggro ? this.nearestFoe(z, 'mob', cx, cy, aggro, !m.boss && !hurt) : null;
      if (t && m.boss && !m.engaged) { m.engaged = true; m.engagedAt = this.time; this.msgs.push({ text: `⚠ ${M.name}이(가) 깨어났어요!`, kind: 'bad' }); if (M.tip) this.msgs.push({ text: `💡 공략: ${M.tip}`, kind: 'info' }); if (M.traits) this.msgs.push({ text: `⚠ 특성: ${M.traits.map((k) => D.BOSS_TRAITS[k].icon + ' ' + D.BOSS_TRAITS[k].name).join(' · ')}`, kind: 'bad' }); }
    }
    m.target = t ? t.id : null;
    if (!t) {
      // 집으로 돌아가며 회복
      const d = Math.hypot(m.x - home.x, m.y - home.y);
      if (d > 1.5) { this.stepToward(z, m, home.x, home.y, m.spd * 1.3); m.hp = Math.min(m.mhp, m.hp + m.mhp * 0.05 * DT * 4); }
      else if (m.boss) { m.hp = Math.min(m.mhp, m.hp + m.mhp * 0.1 * DT); if (m.engaged) this.bossReset(z, m); m.engaged = false; }
      else if (Math.random() < 0.01 && m.spd) { m.sx = clamp(m.sx + rnd(-1, 1), 3, z.map.w - 3); }
      return;
    }
    const d = dist(m, t);
    m.f = Math.atan2(t.y - m.y, t.x - m.x);
    if (m.boss || m.wb) this.bossTraits(z, m);
    // 보스 패턴
    // 단계 바뀜 (체력 66% · 33%)
    if (m.boss && z.map.arena && !z.noPhase) { const ph = m.hp < m.mhp * 0.33 ? 2 : m.hp < m.mhp * 0.66 ? 1 : 0; if (ph > (m.phase || 0)) { m.phase = ph; this.bossPhase(z, m, ph); return; } }
    if (m.boss && this.time >= m.nextPat && d < (z.map.arena ? z.map.arena.r * 1.6 : 18)) { this.bossPattern(z, m, t); return; }
    const range = this.mobRange(m);
    if (m.ai === 'charge' && m.atkCd <= 0 && d > 3 && d < 9 && !this.rooted(m)) {
      const a = m.f;
      m.atkCd = 4;
      this.warn(z, { k: 'line', x: m.x, y: m.y, a, len: 8, w: m.size * 1.4, team: 'mob', c: '#ff4030' }, 0.75);
      m.wind = { at: this.time + 0.75, fn: () => {
        const sx = m.x, sy = m.y;
        const moved = this.sweep(z, m, a, 8, m.size * 0.35);
        this.fx(z, { k: 'dash', x: r1(sx), y: r1(sy), x2: r1(m.x), y2: r1(m.y), c: '#c0a080' });
        for (const f of this.foes(z, 'mob')) if (this.inLine(f, sx, sy, a, moved + 0.5, m.size * 1.4)) this.damage(z, f, { atk: m.atk, type: 'p', mult: 1.4, src: m.id, team: 'mob', knock: 1.5 });
      } };
      return;
    }
    if (d > range + (t.size || 0.5) * 0.3) {
      if (!this.rooted(m) && m.spd) this.stepToward(z, m, t.x, t.y, m.spd);
      return;
    }
    if (m.ai === 'ranged' && d < 3.5 && m.spd && !this.rooted(m)) { this.stepToward(z, m, m.x * 2 - t.x, m.y * 2 - t.y, m.spd * 0.7); }
    if (m.atkCd > 0) return;
    m.atkCd = m.boss ? 1.6 : rnd(1.6, 2.2);
    if (m.ai === 'ranged') {
      m.wind = { at: this.time + 0.4, fn: () => {
        const a = Math.atan2(t.y - m.y, t.x - m.x);
        z.projs.push({ id: this.uid(), team: 'mob', x: m.x, y: m.y, a, spd: 10, left: 11, r: 0.45, hit: { atk: m.atk, type: 'p', mult: 1, src: m.id, team: 'mob' }, pierce: false, hitSet: new Set(), explode: 0, c: M.proj || '#ff8060', kind: 'orb' });
      } };
    } else if (m.ai === 'caster') {
      const tx = t.x, ty = t.y;
      this.warn(z, { k: 'circle', x: tx, y: ty, r: 1.9, team: 'mob', c: M.c2 }, 0.9);
      m.wind = { at: this.time + 0.9, fn: () => {
        this.fx(z, { k: 'boom', x: r1(tx), y: r1(ty), r: 1.9, c: M.c2 });
        for (const f of this.foes(z, 'mob')) if (Math.hypot(f.x - tx, f.y - ty) < 1.9) this.damage(z, f, { atk: m.atk, type: 'm', mult: 1.2, src: m.id, team: 'mob' });
      } };
    } else {
      m.wind = { at: this.time + (m.boss ? 0.55 : 0.45), fn: () => {
        const a = m.f, R = range + 0.7;
        this.fx(z, { k: 'claw', x: r1(m.x), y: r1(m.y), a: r1(a), r: R, c: '#ffffff' });
        for (const f of this.foes(z, 'mob')) {
          if (Math.hypot(f.x - m.x, f.y - m.y) > R + (f.size || 0.5) * 0.3) continue;
          if (Math.abs(angDiff(Math.atan2(f.y - m.y, f.x - m.x), a)) > 1.1) continue;
          this.damage(z, f, { atk: m.atk, type: 'p', mult: 1, src: m.id, team: 'mob' });
        }
      } };
    }
  }

  bossPattern(z, m, t) {
    const M = D.MOBS[m.k];
    const enraged = m.hp < m.mhp * 0.35;
    const pats = M.patterns.filter((k) => !(m.pcd[k] > this.time) && !(k === 'summon' && z.mobs.filter((x) => x.minionOf === m.id).length >= 6));
    // 보스마다 고유한 협동 공략 패턴 (일정 간격으로 반드시 나옴)
    const sigs = (M.sig || []).filter((x) => !(m.pcd[x] > this.time) && !(x === 'drums' && m.guard === 'drums'));
    if (sigs.length && this.time - (m.engagedAt || 0) > 5 && !(m.sigNext > this.time)) {
      const sk = sigs[Math.floor(Math.random() * sigs.length)];
      m.sigNext = this.time + (enraged ? 13 : 17);
      m.pcd[sk] = this.time + (enraged ? 22 : 28);
      m.nextPat = this.time + 3.5;
      this.bossSig(z, m, t, sk);
      return;
    }
    if (!pats.length) { m.nextPat = this.time + 1; return; }
    const k = pats[Math.floor(Math.random() * pats.length)];
    m.pcd[k] = this.time + (k === 'summon' ? 20 : 8) * (enraged ? 0.7 : 1);
    m.nextPat = this.time + rnd(2.2, 3.1) * (enraged ? 0.65 : 1);
    const hit = (mult, type = 'p', extra = {}) => ({ atk: m.atk * (m.empower > this.time ? 1.3 : 1), type, mult, src: m.id, team: 'mob', ...extra });
    const foes = this.foes(z, 'mob');
    const c = M.c2;
    switch (k) {
      case 'slam': {
        const R = 4 + m.size;
        this.warn(z, { k: 'circle', x: m.x, y: m.y, r: R, team: 'mob', c: '#ff3020' }, 1.1);
        m.wind = { at: this.time + 1.1, fn: () => {
          this.fx(z, { k: 'boom', x: r1(m.x), y: r1(m.y), r: R, c, big: true });
          for (const f of this.foes(z, 'mob')) if (Math.hypot(f.x - m.x, f.y - m.y) < R) { this.damage(z, f, hit(1.5)); const a = Math.atan2(f.y - m.y, f.x - m.x); if (!f.isMob) this.sweep(z, f, a, 2.5); }
        } };
        break;
      }
      case 'nova': {
        const R = 9;
        this.warn(z, { k: 'circle', x: m.x, y: m.y, r: R, team: 'mob', c: '#ff3020' }, 2.0);
        this.msgs.push({ text: `⚠ ${M.name}이(가) 힘을 모읍니다! 멀리 피하세요!`, kind: 'bad' });
        m.wind = { at: this.time + 2.0, fn: () => {
          this.fx(z, { k: 'boom', x: r1(m.x), y: r1(m.y), r: R, c, big: true });
          for (const f of this.foes(z, 'mob')) if (Math.hypot(f.x - m.x, f.y - m.y) < R) this.damage(z, f, hit(2.4, 'm'));
        } };
        break;
      }
      case 'rain': {
        const spots = [];
        for (const f of foes) { spots.push([f.x, f.y]); for (let i = 0; i < 2; i++) spots.push([f.x + rnd(-4, 4), f.y + rnd(-4, 4)]); }
        for (let i = 0; i < 3; i++) spots.push([m.x + rnd(-8, 8), m.y + rnd(-8, 8)]);
        spots.forEach(([x, y], i) => {
          const delay = 1.1 + i * 0.08;
          this.warn(z, { k: 'circle', x, y, r: 2.2, team: 'mob', c: '#ff3020' }, delay);
          this.later(z, delay, () => {
            this.fx(z, { k: 'boom', x: r1(x), y: r1(y), r: 2.2, c });
            for (const f of this.foes(z, 'mob')) if (Math.hypot(f.x - x, f.y - y) < 2.2) this.damage(z, f, hit(1.1, 'm'));
          });
        });
        m.wind = { at: this.time + 0.6, fn: () => {} };
        break;
      }
      case 'charge': {
        const a = Math.atan2(t.y - m.y, t.x - m.x);
        this.warn(z, { k: 'line', x: m.x, y: m.y, a, len: 15, w: m.size * 1.3, team: 'mob', c: '#ff3020' }, 1.0);
        m.wind = { at: this.time + 1.0, fn: () => {
          const sx = m.x, sy = m.y;
          const moved = this.sweep(z, m, a, 15, 0.6);
          this.fx(z, { k: 'dash', x: r1(sx), y: r1(sy), x2: r1(m.x), y2: r1(m.y), c });
          for (const f of this.foes(z, 'mob')) if (this.inLine(f, sx, sy, a, moved + 1, m.size * 1.3)) this.damage(z, f, hit(1.5, 'p', { knock: 2 }));
        } };
        break;
      }
      case 'line': {
        const a0 = Math.atan2(t.y - m.y, t.x - m.x);
        const n = enraged ? 5 : 3;
        for (let i = 0; i < n; i++) {
          const a = a0 + (i - (n - 1) / 2) * 0.5;
          this.warn(z, { k: 'line', x: m.x, y: m.y, a, len: 14, w: 2.2, team: 'mob', c: '#ff3020' }, 1.0);
        }
        m.wind = { at: this.time + 1.0, fn: () => {
          for (let i = 0; i < n; i++) {
            const a = a0 + (i - (n - 1) / 2) * 0.5;
            this.fx(z, { k: 'line', x: r1(m.x), y: r1(m.y), a: r1(a), len: 14, w: 2.2, c });
            for (const f of this.foes(z, 'mob')) if (this.inLine(f, m.x, m.y, a, 14, 2.2)) this.damage(z, f, hit(1.3, 'm'));
          }
        } };
        break;
      }
      case 'barrage': {
        const waves = enraged ? 3 : 2;
        for (let w = 0; w < waves; w++) this.later(z, 0.4 + w * 0.6, () => {
          const n = 14;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + w * 0.22;
            z.projs.push({ id: this.uid(), team: 'mob', x: m.x, y: m.y, a, spd: 7.5, left: 16, r: 0.6, hit: hit(0.8, 'm'), pierce: false, hitSet: new Set(), explode: 0, c, kind: 'orb', fly: true });
          }
        });
        m.wind = { at: this.time + 0.4, fn: () => {} };
        break;
      }
      case 'cross': { // 십자 → 엑스자로 두 번 (사이 칸으로 피하기)
        for (let w = 0; w < 2; w++) {
          const off = w ? Math.PI / 4 : 0, at = 1.0 + w * 1.1;
          this.later(z, w * 1.1, () => { for (let i = 0; i < 4; i++) this.warn(z, { k: 'line', x: m.x, y: m.y, a: off + (i * Math.PI) / 2, len: 16, w: 2.4, team: 'mob', c: '#ff3020' }, 1.0); });
          this.later(z, at, () => {
            for (let i = 0; i < 4; i++) {
              const a = off + (i * Math.PI) / 2;
              this.fx(z, { k: 'line', x: r1(m.x), y: r1(m.y), a: r1(a), len: 16, w: 2.4, c });
              for (const f of this.foes(z, 'mob')) if (this.inLine(f, m.x, m.y, a, 16, 2.4)) this.damage(z, f, hit(1.3, 'm'));
            }
          });
        }
        m.wind = { at: this.time + 2.2, fn: () => {} };
        break;
      }
      case 'spiral': { // 회전하며 쏟아지는 구슬 (틈으로 들어가기)
        const turns = enraged ? 16 : 12;
        for (let i = 0; i < turns; i++) this.later(z, 0.3 + i * 0.16, () => {
          for (let j = 0; j < 3; j++) {
            const a = i * 0.38 + (j * Math.PI * 2) / 3;
            z.projs.push({ id: this.uid(), team: 'mob', x: m.x, y: m.y, a, spd: 8, left: 15, r: 0.55, hit: hit(0.7, 'm'), pierce: false, hitSet: new Set(), explode: 0, c, kind: 'orb', fly: true });
          }
        });
        m.wind = { at: this.time + 0.3, fn: () => {} };
        break;
      }
      // ───── 넓은 보스 방용 새 패턴 ─────
      case 'quake': { // 바둑판 땅울림: 한 칸씩 번갈아 터짐 (안 터진 칸으로 옮겨 다니기)
        const A = z.map.arena, T = 5, tiles = [];
        for (let gx = -4; gx < 4; gx++) for (let gy = -4; gy < 4; gy++) { const x = A.x + gx * T, y = A.y + gy * T; if (Math.hypot(x + T / 2 - A.x, y + T / 2 - A.y) < A.r + 1) tiles.push([x, y, (gx + gy + 8) % 2]); }
        this.msgs.push({ text: `⚠ ${M.name}이(가) 땅을 울려요! 빛나지 않는 칸으로!`, kind: 'bad' });
        for (let w = 0; w < 2; w++) {
          const set = tiles.filter((q) => q[2] === w), at = 1.4 + w * 1.5;
          this.later(z, w * 1.5, () => { for (const [x, y] of set) this.warn(z, { k: 'line', x, y: y + T / 2, a: 0, len: T, w: T, team: 'mob', c: '#ff3020' }, 1.4); });
          this.later(z, at, () => {
            for (const [x, y] of set) this.fx(z, { k: 'boom', x: r1(x + T / 2), y: r1(y + T / 2), r: 2.4, c });
            for (const f of this.foes(z, 'mob')) if (set.some(([x, y]) => f.x >= x && f.x < x + T && f.y >= y && f.y < y + T)) this.damage(z, f, hit(1.4, 'm'));
          });
        }
        m.wind = { at: this.time + 3, fn: () => {} };
        break;
      }
      case 'sweep': { // 회전 광선: 보스가 멈춰 서서 광선을 한 바퀴 휘두름 (광선이 도는 쪽으로 같이 돌기)
        const A = z.map.arena, dir = Math.random() < 0.5 ? 1 : -1, a0 = Math.atan2(t.y - m.y, t.x - m.x) + dir * 0.9, L = A.r * 2, steps = enraged ? 22 : 16;
        m.status.rootUntil = this.time + 1.2 + steps * 0.18;
        this.msgs.push({ text: `⚠ ${M.name}이(가) 광선을 휘둘러요! ${dir > 0 ? '시계' : '반시계'} 방향으로 함께 도세요!`, kind: 'bad' });
        const hitAt = new Map();
        for (let i = 0; i < steps; i++) {
          const a = a0 + dir * i * 0.34;
          this.later(z, 0.5 + i * 0.18, () => this.warn(z, { k: 'line', x: m.x, y: m.y, a, len: L, w: 2.2, team: 'mob', c: '#ff3020' }, 0.7));
          this.later(z, 1.2 + i * 0.18, () => {
            this.fx(z, { k: 'line', x: r1(m.x), y: r1(m.y), a: r1(a), len: L, w: 2.2, c });
            for (const f of this.foes(z, 'mob')) if (this.inLine(f, m.x, m.y, a, L, 2.2) && !(hitAt.get(f.id) > this.time - 0.8)) { hitAt.set(f.id, this.time); this.damage(z, f, hit(1.1, 'm')); }
          });
        }
        m.wind = { at: this.time + 1.2, fn: () => {} };
        break;
      }
      case 'pull': { // 빨아들이기 → 폭발 (끌려가지 않게 밖으로 뛰기)
        const R = 6;
        this.msgs.push({ text: `⚠ ${M.name}이(가) 모든 걸 빨아들여요! 밖으로 버티세요!`, kind: 'bad' });
        this.warn(z, { k: 'circle', x: m.x, y: m.y, r: R, team: 'mob', c: '#ff3020' }, 2.4);
        m.status.rootUntil = this.time + 2.5;
        for (let i = 0; i < 12; i++) this.later(z, 0.2 + i * 0.17, () => this.pullFoes(z, 'mob', m.x, m.y, z.map.arena.r * 2, 0.32));
        m.wind = { at: this.time + 2.4, fn: () => {
          this.fx(z, { k: 'boom', x: r1(m.x), y: r1(m.y), r: R, c, big: true });
          for (const f of this.foes(z, 'mob')) if (Math.hypot(f.x - m.x, f.y - m.y) < R) this.damage(z, f, hit(2.2, 'm'));
        } };
        break;
      }
      case 'donut': { // 고리 폭발: 보스 품만 안전 (nova의 반대)
        const A = z.map.arena, inner = 4.5, R = A.r * 1.6;
        this.msgs.push({ text: `⚠ ${M.name} 둘레가 빛나요! 보스 곁으로 파고드세요!`, kind: 'bad' });
        this.warn(z, { k: 'ring', x: m.x, y: m.y, r: R, w: inner, team: 'mob', c: '#ff3020' }, 2.0);
        m.status.rootUntil = this.time + 2.1;
        m.wind = { at: this.time + 2.0, fn: () => {
          this.fx(z, { k: 'nova', x: r1(m.x), y: r1(m.y), r: A.r, c });
          for (const f of this.foes(z, 'mob')) { const d = Math.hypot(f.x - m.x, f.y - m.y); if (d > inner && d < R) this.damage(z, f, hit(2.0, 'm')); }
        } };
        break;
      }
      case 'waves': { // 퍼져 나가는 고리 파도: 지나간 자리로 들어가기
        const n = enraged ? 5 : 4, Wd = 3.4;
        this.msgs.push({ text: `⚠ ${M.name}에게서 파도가 퍼져요! 지나간 자리로!`, kind: 'bad' });
        m.status.rootUntil = this.time + 1 + n * 0.75;
        for (let i = 0; i < n; i++) {
          const inner = 1.5 + i * Wd, R = inner + Wd, at = 1.1 + i * 0.75;
          this.later(z, i * 0.75, () => this.warn(z, { k: 'ring', x: m.x, y: m.y, r: R, w: inner, team: 'mob', c: '#ff3020' }, 1.1));
          this.later(z, at, () => {
            this.fx(z, { k: 'nova', x: r1(m.x), y: r1(m.y), r: R, c });
            for (const f of this.foes(z, 'mob')) { const d = Math.hypot(f.x - m.x, f.y - m.y); if (d > inner && d < R) this.damage(z, f, hit(1.2, 'm')); }
          });
        }
        m.wind = { at: this.time + 1.1, fn: () => {} };
        break;
      }
      case 'mines': { // 방 곳곳에 지뢰 (터지기 전 빈 곳 찾기)
        const A = z.map.arena, n = enraged ? 16 : 11;
        this.msgs.push({ text: `⚠ ${M.name}이(가) 방 곳곳에 폭탄을 뿌려요!`, kind: 'bad' });
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * (A.r - 1), x = A.x + Math.cos(a) * d, y = A.y + Math.sin(a) * d, delay = 2.2 + (i % 3) * 0.5;
          this.warn(z, { k: 'circle', x, y, r: 2.6, team: 'mob', c: '#ff3020' }, delay);
          this.later(z, delay, () => { this.fx(z, { k: 'boom', x: r1(x), y: r1(y), r: 2.6, c }); for (const f of this.foes(z, 'mob')) if (Math.hypot(f.x - x, f.y - y) < 2.6) this.damage(z, f, hit(1.5, 'm')); });
        }
        m.wind = { at: this.time + 0.6, fn: () => {} };
        break;
      }
      case 'leap': { // 도약: 누군가에게 뛰어내려 쾅 (표식에서 벗어나기)
        const tx = t.x, ty = t.y, R = 4;
        this.warn(z, { k: 'circle', x: tx, y: ty, r: R, team: 'mob', c: '#ff3020' }, 1.4);
        this.msgs.push({ text: `⚠ ${M.name}이(가) ${t.name || '누군가'}에게 뛰어올라요!`, kind: 'bad' });
        m.wind = { at: this.time + 1.4, fn: () => {
          const sx = m.x, sy = m.y; m.x = tx; m.y = ty;
          this.fx(z, { k: 'dash', x: r1(sx), y: r1(sy), x2: r1(tx), y2: r1(ty), c });
          this.fx(z, { k: 'boom', x: r1(tx), y: r1(ty), r: R, c, big: true });
          for (const f of this.foes(z, 'mob')) { const d = Math.hypot(f.x - tx, f.y - ty); if (d < R) { this.damage(z, f, hit(1.8)); if (!f.isMob) this.sweep(z, f, Math.atan2(f.y - ty, f.x - tx), 3); } }
        } };
        break;
      }
      case 'firewall': { // 불벽이 방을 가로질러 밀려옴 (틈으로 빠져나가기)
        const A = z.map.arena, dirs = [0, Math.PI / 2, Math.PI, -Math.PI / 2], a = dirs[Math.floor(Math.random() * 4)], ca = Math.cos(a), sa = Math.sin(a);
        const span = A.r * 2.2, gap = (Math.random() - 0.5) * A.r * 1.2, gw = 5, steps = 9, depth = (A.r * 2) / steps;
        this.msgs.push({ text: `⚠ 불벽이 밀려와요! 틈을 찾아 빠져나가세요!`, kind: 'bad' });
        for (let i = 0; i < steps; i++) {
          const along = -A.r + i * depth, cx0 = A.x + ca * along, cy0 = A.y + sa * along;
          // 벽은 진행 방향에 수직, 틈(gap)은 비워 둠 → 두 조각
          const px = -sa, py = ca;
          const segs = [[-span / 2, gap - gw / 2], [gap + gw / 2, span / 2]];
          this.later(z, i * 0.42, () => { for (const [u0, u1] of segs) this.warn(z, { k: 'line', x: cx0 + px * u0, y: cy0 + py * u0, a: Math.atan2(py, px), len: u1 - u0, w: depth + 0.2, team: 'mob', c: '#ff3020' }, 0.9); });
          this.later(z, 0.9 + i * 0.42, () => {
            for (const [u0, u1] of segs) this.fx(z, { k: 'line', x: r1(cx0 + px * u0), y: r1(cy0 + py * u0), a: r1(Math.atan2(py, px)), len: u1 - u0, w: depth, c: '#ff8040' });
            for (const f of this.foes(z, 'mob')) for (const [u0, u1] of segs) if (this.inLine(f, cx0 + px * u0, cy0 + py * u0, Math.atan2(py, px), u1 - u0, depth + 0.2)) { this.damage(z, f, hit(1.0, 'm')); break; }
          });
        }
        m.wind = { at: this.time + 0.8, fn: () => {} };
        break;
      }
      case 'puddle': { // 발밑에 남는 웅덩이 (흩어져서 자리를 아끼기)
        const A = z.map.arena, H = D.HAZARDS[(D.ARENAS[m.k]?.hz?.[0]?.[0]) || 'poison'] || D.HAZARDS.poison;
        this.msgs.push({ text: `⚠ ${M.name}이(가) 발밑에 ${H.n}을(를) 남겨요! 흩어지세요!`, kind: 'bad' });
        for (const f of this.arenaPlayers(z)) {
          const x = f.x, y = f.y;
          this.warn(z, { k: 'circle', x, y, r: 2.6, team: 'mob', c: '#ff3020' }, 1.2);
          this.later(z, 1.2, () => z.gz.push({ id: this.uid(), team: 'mob', k: 'zone', x, y, r: 2.6, until: this.time + 12, tick: 0.5, next: this.time + 0.1, hit: hit(0.35, 'm'), c: H.c, src: m.id, bossOf: m.id }));
        }
        m.wind = { at: this.time + 0.6, fn: () => {} };
        void A;
        break;
      }
      case 'summon': {
        this.msgs.push({ text: `⚠ ${M.name}이(가) 부하를 불러냅니다!`, kind: 'bad' });
        const mk = M.minion || z.def.mobs[0];
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * 6.28;
          const x = m.x + Math.cos(a) * 3, y = m.y + Math.sin(a) * 3;
          if (this.blockedAt(z, x, y, 0.5)) continue;
          const s = this.spawnMob(z, mk, Math.max(1, m.lv - 4), x, y, { minionOf: m.id });
          s.sx = z.map.arena.x; s.sy = z.map.arena.y;
          s.target = t.id;
          this.fx(z, { k: 'nova', x: r1(x), y: r1(y), r: 1.2, c });
        }
        m.wind = { at: this.time + 0.8, fn: () => {} };
        break;
      }
      default:
    }
  }

  /** 보스 단계 바뀜: 가운데로 뛰어올라 모두를 밀어내고, 방에 위험지대가 늘어남 */
  bossPhase(z, m, ph) {
    const M = D.MOBS[m.k], A = z.map.arena, AR = D.ARENAS[m.k] || {};
    const hk = (AR.hz && AR.hz[0] && AR.hz[0][0]) || 'void', H = D.HAZARDS[hk];
    this.msgs.push({ text: `🔥 ${M.name}이(가) ${ph === 1 ? '분노해요! (2단계)' : '마지막 힘을 끌어내요! (3단계)'} 방에 ${H.n}이(가) 번져요!`, kind: 'bad' });
    const sx = m.x, sy = m.y; m.x = A.x; m.y = A.y;
    this.fx(z, { k: 'dash', x: r1(sx), y: r1(sy), x2: r1(A.x), y2: r1(A.y), c: M.c2 });
    this.fx(z, { k: 'boom', x: r1(A.x), y: r1(A.y), r: 6, c: M.c2, big: true });
    for (const f of this.arenaPlayers(z)) { const a = Math.atan2(f.y - A.y, f.x - A.x); this.sweep(z, f, a, 4); }
    const n = 2 + ph * 2;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, d = 5 + Math.random() * (A.r - 7), x = A.x + Math.cos(a) * d, y = A.y + Math.sin(a) * d;
      z.gz.push({ id: this.uid(), team: 'mob', k: 'zone', x, y, r: 2.4, until: this.time + 900, tick: 0.5, next: this.time + 1, hit: { atk: m.atk, type: 'm', mult: 0.3, src: m.id, team: 'mob' }, c: H.c, src: m.id, bossOf: m.id });
    }
    m.pcd = {}; m.sigNext = this.time + 6; m.nextPat = this.time + 2.2;
  }
  /** 보스 방 바닥 위험지대 (보스가 있을 때만) */
  arenaHazards(z) {
    const A = z.map.arena;
    if (z.hzOff || !A || !A.hz || !A.hz.length || !z.boss || z.boss.hp <= 0) return;
    if (z.hzAt > this.time) return;
    z.hzAt = this.time + 0.5;
    for (const p of this.arenaPlayers(z)) for (const h of A.hz) {
      if (Math.hypot(p.x - h.x, p.y - h.y) > h.r) continue;
      const H = D.HAZARDS[h.k]; if (!H) continue;
      if (H.dmg) this.damage(z, p, { flat: Math.round(p.S.mhp * H.dmg), team: 'mob', src: z.boss.id });
      if (H.slow) { const st = p.status || (p.status = {}), prev = st.slowUntil > this.time ? st.slowK || 0 : 0; st.slowUntil = Math.max(st.slowUntil || 0, this.time + 0.7); st.slowK = Math.max(prev, H.slow); }
    }
  }
  /** 보스 방 안의 살아 있는 사람들 */
  arenaPlayers(z) { const a = z.map.arena; return this.players.filter((p) => p.zone === z.id && !p.dead && Math.hypot(p.x - a.x, p.y - a.y) < a.r + 3); }
  /** 보스 고유 협동 패턴 */
  bossSig(z, m, t, k) {
    const M = D.MOBS[m.k], A = z.map.arena;
    const ps = this.arenaPlayers(z);
    if (!ps.length) return;
    const pick = () => ps[Math.floor(Math.random() * ps.length)];
    const hit = (mult, type = 'm', extra = {}) => ({ atk: m.atk, type, mult, src: m.id, team: 'mob', ...extra });
    const say = (text) => this.msgs.push({ text, kind: 'bad' });
    const alive = () => z.mobs.includes(m) && m.hp > 0;
    switch (k) {
      case 'spore': { // 나눠 맞기: 표식 주변에 모일수록 덜 아픔
        const tg = pick(), dur = 4.2, R = 3.2;
        this.warn(z, { k: 'circle', x: tg.x, y: tg.y, r: R, team: 'ally', c: '#ffc030', fol: tg.id }, dur);
        say(`🍄 ${tg.name}에게 포자 폭탄! 모두 모여서 함께 맞으세요!`);
        z.mech = { k, tid: tg.id, until: this.time + dur };
        this.later(z, dur, () => {
          if (!alive()) return;
          const q = this.player(tg.id); if (!q || q.zone !== z.id) return;
          const inside = this.arenaPlayers(z).filter((f) => Math.hypot(f.x - q.x, f.y - q.y) < R);
          const total = ps.length >= 2 ? 4.2 : 2.4;
          this.fx(z, { k: 'boom', x: r1(q.x), y: r1(q.y), r: R, c: '#d0f060', big: true });
          for (const f of inside) this.damage(z, f, hit(total / inside.length));
          if (inside.length >= 2) this.msgs.push({ text: `✨ 함께 버텨서 피해를 나눴어요! (${inside.length}명)`, kind: 'good' });
        });
        m.wind = { at: this.time + 0.8, fn: () => {} };
        break;
      }
      case 'brand': { // 흩어지기: 각자 표식, 겹치면 두 번 맞음
        const dur = 3.6, R = 3.4;
        for (const p of ps) this.warn(z, { k: 'circle', x: p.x, y: p.y, r: R, team: 'mob', c: '#ff3020', fol: p.id }, dur);
        say('☠ 저주 낙인! 서로 멀리 흩어지세요!');
        z.mech = { k, until: this.time + dur };
        this.later(z, dur, () => {
          if (!alive()) return;
          for (const p of ps) {
            const q = this.player(p.id); if (!q || q.zone !== z.id || q.dead) continue;
            const x = q.x, y = q.y;
            this.fx(z, { k: 'boom', x: r1(x), y: r1(y), r: R, c: M.c2 });
            for (const f of this.arenaPlayers(z)) if (Math.hypot(f.x - x, f.y - y) < R) this.damage(z, f, hit(1.5));
          }
        });
        m.wind = { at: this.time + 0.8, fn: () => {} };
        break;
      }
      case 'drums': { // 양쪽 북을 나눠서 부수기
        m.guard = 'drums';
        for (const side of [-1, 1]) {
          const d = this.spawnMob(z, 'wdrum', m.lv, A.x + side * (A.r - 2.5), A.y + rnd(-1.5, 1.5), { minionOf: m.id, drumOf: m.id });
          d.mhp = d.hp = Math.round(m.mhp * 0.03); d.def = 0; d.f = Math.PI / 2;
          this.fx(z, { k: 'nova', x: r1(d.x), y: r1(d.y), r: 1.6, c: '#e04030' });
        }
        say(`🥁 ${M.name}이(가) 전쟁 북을 세웠어요! 북이 있는 동안 거의 피해를 받지 않아요. 양쪽 북을 부수세요!`);
        const beat = () => {
          if (!alive() || m.guard !== 'drums') return;
          for (const d of z.mobs.filter((x) => x.drumOf === m.id)) { m.hp = Math.min(m.mhp, m.hp + m.mhp * 0.01); this.fx(z, { k: 'nova', x: r1(d.x), y: r1(d.y), r: 2.4, c: '#e04030' }); }
          this.later(z, 3, beat);
        };
        this.later(z, 3, beat);
        m.wind = { at: this.time + 1.0, fn: () => {} };
        break;
      }
      case 'guard': { // 앞은 막고 등은 약함
        m.guard = 'front'; m.guardUntil = this.time + 9;
        this.fx(z, { k: 'buff', id: m.id, x: r1(m.x), y: r1(m.y), c: '#a0e8ff' });
        say(`💎 ${M.name}이(가) 수정 갑옷을 둘렀어요! 앞쪽 공격은 막혀요. 등 뒤를 노리세요!`);
        z.mech = { k, until: m.guardUntil };
        m.wind = { at: this.time + 0.8, fn: () => {} };
        break;
      }
      case 'haven': { // 안전지대는 한 사람만 지켜 줌
        const dur = 4.2, n = Math.max(1, ps.length), spots = [];
        for (let tries = 0; spots.length < n && tries < 60; tries++) {
          const a = Math.random() * 6.28, d = rnd(3, A.r - 2.5);
          const x = A.x + Math.cos(a) * d, y = A.y + Math.sin(a) * d;
          if (spots.every(([sx, sy]) => Math.hypot(sx - x, sy - y) > 7)) spots.push([x, y]);
        }
        this.warn(z, { k: 'circle', x: A.x, y: A.y, r: A.r + 1.5, team: 'mob', c: '#ff3020' }, dur);
        for (const [x, y] of spots) this.warn(z, { k: 'circle', x, y, r: 1.7, team: 'ally', c: '#40f080' }, dur);
        say('🔥 불바다가 몰려와요! 초록 안전지대는 한 사람만 지켜 줘요. 각자 다른 곳으로!');
        z.mech = { k, spots, until: this.time + dur };
        this.later(z, dur, () => {
          if (!alive()) return;
          const safe = new Set();
          for (const [x, y] of spots) {
            const q = this.arenaPlayers(z).filter((f) => !safe.has(f.id) && Math.hypot(f.x - x, f.y - y) < 1.9).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
            if (q) safe.add(q.id);
            this.fx(z, { k: 'heal', x: r1(x), y: r1(y), r: 1.7, c: '#40f080' });
          }
          this.fx(z, { k: 'boom', x: r1(A.x), y: r1(A.y), r: A.r + 1.5, c: '#ff8030', big: true });
          for (const f of this.arenaPlayers(z)) if (!safe.has(f.id)) this.damage(z, f, hit(2.6));
        });
        m.wind = { at: this.time + 1.0, fn: () => {} };
        break;
      }
      case 'prison': { // 갇힌 동료를 구해 주기
        const tg = ps.length > 1 ? ps.filter((p) => p.id !== m.target)[0] || pick() : pick();
        const dur = 6;
        tg.status = tg.status || {}; tg.status.freezeUntil = this.time + dur; tg.inp.mx = tg.inp.my = 0;
        const pr = this.spawnMob(z, 'iceprison', m.lv, tg.x, tg.y + 0.05, { minionOf: m.id, prisonOf: tg.id });
        pr.mhp = pr.hp = Math.round(m.mhp * 0.022); pr.def = 0;
        this.fx(z, { k: 'nova', x: r1(tg.x), y: r1(tg.y), r: 1.8, c: '#bfe8ff' });
        say(`🧊 ${tg.name}이(가) 얼음 감옥에 갇혔어요! 동료가 감옥을 부숴 주세요!`);
        z.mech = { k, tid: tg.id, until: this.time + dur };
        this.later(z, dur, () => {
          if (!z.mobs.includes(pr)) return;
          z.mobs = z.mobs.filter((x) => x !== pr);
          this.fx(z, { k: 'die', id: pr.id, x: r1(pr.x), y: r1(pr.y), boss: 0 });
          const q = this.player(tg.id);
          if (q && q.zone === z.id && !q.dead) { this.fx(z, { k: 'boom', x: r1(q.x), y: r1(q.y), r: 2, c: '#bfe8ff' }); this.damage(z, q, { flat: Math.round(q.S.mhp * 0.5), src: m.id, team: 'mob' }); }
        });
        m.wind = { at: this.time + 0.8, fn: () => {} };
        break;
      }
      case 'seals': { // 두 봉인을 동시에 밟기
        const dur = 6, a0 = Math.random() * Math.PI;
        const spots = [0, Math.PI].map((o) => [A.x + Math.cos(a0 + o) * (A.r - 3), A.y + Math.sin(a0 + o) * (A.r - 3)]);
        for (const [x, y] of spots) this.warn(z, { k: 'circle', x, y, r: 1.6, team: 'ally', c: '#c058ff' }, dur);
        say('🌑 쌍둥이 봉인! 두 봉인을 동시에 밟고 있어야 해요!');
        z.mech = { k, spots, until: this.time + dur };
        this.later(z, dur, () => {
          if (!alive()) return;
          let open = 0;
          for (const [x, y] of spots) {
            const held = this.arenaPlayers(z).some((f) => Math.hypot(f.x - x, f.y - y) < 1.9);
            this.fx(z, { k: held ? 'heal' : 'boom', x: r1(x), y: r1(y), r: 1.6, c: held ? '#e0c0ff' : '#c058ff' });
            if (!held) open++;
          }
          if (!open) { this.msgs.push({ text: '✨ 봉인을 지켜 냈어요! 군주가 잠시 비틀거려요.', kind: 'good' }); m.status.stunUntil = this.time + 2.5; return; }
          this.fx(z, { k: 'boom', x: r1(m.x), y: r1(m.y), r: A.r + 1, c: '#c058ff', big: true });
          for (let i = 0; i < open; i++) for (const f of this.arenaPlayers(z)) this.damage(z, f, hit(1.9));
        });
        m.wind = { at: this.time + 1.0, fn: () => {} };
        break;
      }
      case 'beam': { // 기둥 뒤에 숨기: 보스와 나 사이에 기둥이 있어야 안전
        const dur = 5, pils = [];
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + Math.random(), d = rnd(4.5, A.r - 3);
          const pl = this.spawnMob(z, 'rpillar', m.lv, A.x + Math.cos(a) * d, A.y + Math.sin(a) * d, { minionOf: m.id, pillarOf: m.id });
          pl.mhp = pl.hp = 1; pils.push(pl);
          this.fx(z, { k: 'nova', x: r1(pl.x), y: r1(pl.y), r: 1.5, c: '#c8c0b0' });
        }
        // 보스는 가운데로 돌아가 힘을 모음
        m.x = A.x; m.y = A.y; m.status.rootUntil = this.time + dur;
        this.warn(z, { k: 'circle', x: A.x, y: A.y, r: A.r + 1.5, team: 'mob', c: M.c2 }, dur);
        say(`👁 ${M.name}이(가) 아레나 전체를 쓸어버릴 광선을 모아요! 바위 기둥 뒤에 숨으세요! (보스—기둥—나 일직선)`);
        z.mech = { k, until: this.time + dur, pils: pils.map((q) => q.id) };
        this.later(z, dur, () => {
          const alive2 = alive();
          for (const f of this.arenaPlayers(z)) {
            if (!alive2) break;
            const hid = pils.some((pl) => z.mobs.includes(pl) && segCircle(m.x, m.y, f.x, f.y, pl.x, pl.y, 1.25));
            this.fx(z, { k: 'line', x: r1(m.x), y: r1(m.y), a: r1(Math.atan2(f.y - m.y, f.x - m.x)), len: r1(Math.hypot(f.x - m.x, f.y - m.y)), w: 1.2, c: hid ? '#ffffff' : M.c2 });
            if (hid) this.fx(z, { k: 'heal', x: r1(f.x), y: r1(f.y), r: 1, c: '#a0ffa0' });
            else this.damage(z, f, hit(3.2));
          }
          if (alive2) this.fx(z, { k: 'boom', x: r1(m.x), y: r1(m.y), r: A.r, c: M.c2, big: true });
          this.later(z, 1.5, () => { z.mobs = z.mobs.filter((x) => !pils.includes(x)); for (const pl of pils) this.fx(z, { k: 'die', id: pl.id, x: r1(pl.x), y: r1(pl.y), boss: 0 }); });
        });
        m.wind = { at: this.time + 1.0, fn: () => {} };
        break;
      }
      case 'orbs': { // 보스에게 굴러가는 구슬 막기: 닿으면 보스가 회복하고 강해짐
        const n = ps.length >= 2 ? 4 : 3;
        const orbs = [];
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
          const o = this.spawnMob(z, 'sorb', m.lv, A.x + Math.cos(a) * (A.r - 1), A.y + Math.sin(a) * (A.r - 1), { minionOf: m.id, orbOf: m.id });
          o.mhp = o.hp = Math.round(m.mhp * 0.012); o.def = 0; orbs.push(o);
        }
        say(`🔮 ${M.name}에게 힘의 구슬이 모여들어요! 닿기 전에 부수세요! (둘이 나눠서)`);
        z.mech = { k, until: this.time + 14 };
        const roll = () => {
          if (!alive()) { z.mobs = z.mobs.filter((x) => !orbs.includes(x)); return; }
          let left = 0;
          for (const o of orbs) {
            if (!z.mobs.includes(o)) continue;
            left++;
            const d = Math.hypot(m.x - o.x, m.y - o.y);
            if (d < m.size * 0.6 + 0.8) {
              z.mobs = z.mobs.filter((x) => x !== o);
              m.hp = Math.min(m.mhp, m.hp + m.mhp * 0.05); m.empower = this.time + 15;
              this.fx(z, { k: 'nova', x: r1(m.x), y: r1(m.y), r: 3, c: '#ff60ff' });
              this.msgs.push({ text: `⚠ 구슬이 ${M.name}에게 닿았어요! 체력을 되찾고 더 강해졌어요!`, kind: 'bad' });
              continue;
            }
            const sp = 1.15 * 0.5; o.x += ((m.x - o.x) / d) * sp; o.y += ((m.y - o.y) / d) * sp;
          }
          if (left) this.later(z, 0.5, roll); else z.mech = null;
        };
        this.later(z, 1.5, roll);
        m.wind = { at: this.time + 0.8, fn: () => {} };
        break;
      }
      case 'meteor': { // 다 함께 맞기: 가운데 별똥에 모두 모여야 버틸 수 있음
        const dur = 5, R = 3.2;
        const x = A.x + rnd(-4, 4), y = A.y + rnd(-4, 4);
        this.warn(z, { k: 'circle', x, y, r: R, team: 'ally', c: '#ffd040' }, dur);
        say(`☄ 거대한 운석이 떨어져요! 모두 노란 원 안에 모여서 함께 막으세요! (사람이 적으면 모두 크게 다쳐요)`);
        z.mech = { k, spots: [[x, y]], until: this.time + dur };
        this.later(z, dur, () => {
          if (!alive()) return;
          const all = this.arenaPlayers(z), inside = all.filter((f) => Math.hypot(f.x - x, f.y - y) < R + 0.3);
          const need = Math.min(2, all.length);
          this.fx(z, { k: 'boom', x: r1(x), y: r1(y), r: R + 6, c: '#ffb030', big: true });
          if (inside.length >= need) { for (const f of inside) this.damage(z, f, hit(1.2)); this.msgs.push({ text: '✨ 함께 운석을 막아 냈어요!', kind: 'good' }); m.status.stunUntil = this.time + 2; }
          else for (const f of all) this.damage(z, f, hit(inside.includes(f) ? 2.6 : 3.6));
        });
        m.wind = { at: this.time + 1.0, fn: () => {} };
        break;
      }
      case 'tether': { // 연결선: 둘이 너무 멀어지면 둘 다 아픔 (혼자면 표식 주변에 머물기)
        const dur = 7, L = 6.5;
        const a = ps[0], b2 = ps[1];
        const anchor = b2 ? null : { x: a.x, y: a.y };
        if (b2) { this.warn(z, { k: 'circle', x: b2.x, y: b2.y, r: L, team: 'ally', c: '#80c0ff', fol: b2.id }, dur); this.warn(z, { k: 'circle', x: a.x, y: a.y, r: L, team: 'ally', c: '#80c0ff', fol: a.id }, dur); }
        else this.warn(z, { k: 'circle', x: a.x, y: a.y, r: L, team: 'ally', c: '#80c0ff' }, dur);
        say(b2 ? `🔗 ${M.name}이(가) ${a.name}와(과) ${b2.name}를 영혼의 사슬로 묶었어요! 파란 원 안에서 서로 가까이 붙어 있으세요!` : `🔗 영혼의 사슬! 파란 원 밖으로 나가지 마세요!`);
        z.mech = { k, tid: a.id, tid2: b2 ? b2.id : null, until: this.time + dur };
        for (let i = 1; i <= dur; i++) this.later(z, i, () => {
          if (!alive()) return;
          const q1 = this.player(a.id); if (!q1 || q1.dead || q1.zone !== z.id) return;
          const q2 = b2 ? this.player(b2.id) : null;
          const far = q2 && !q2.dead && q2.zone === z.id ? Math.hypot(q1.x - q2.x, q1.y - q2.y) > L : anchor ? Math.hypot(q1.x - anchor.x, q1.y - anchor.y) > L : false;
          if (far) { for (const q of [q1, q2]) if (q && !q.dead) { this.damage(z, q, hit(0.7)); this.fx(z, { k: 'boom', x: r1(q.x), y: r1(q.y), r: 1, c: '#80c0ff' }); } }
        });
        m.wind = { at: this.time + 0.8, fn: () => {} };
        break;
      }
      default:
    }
  }
  /** 보스가 싸움을 놓치면 공략 장치 정리 */
  /** 보스 특성이 있나 */
  hasTrait(m, k) { return !!(m && (m.boss || m.wb) && D.MOBS[m.k].traits && D.MOBS[m.k].traits.includes(k)); }
  /** 보스 특성: 매 틱 (싸우는 중일 때만) */
  bossTraits(z, m) {
    const T = D.MOBS[m.k].traits; if (!T || !m.engaged) return;
    const t = this.time, foes = this.players.filter((p) => p.zone === z.id && !p.dead);
    const near = (r) => foes.filter((p) => Math.hypot(p.x - m.x, p.y - m.y) < r);
    for (const k of T) {
      if (k === 'regen' && m.hurtAt < t - 3) m.hp = Math.min(m.mhp, m.hp + m.mhp * 0.012 * DT);
      else if (k === 'frenzy') m.frenzy = Math.min(6, Math.floor((t - (m.engagedAt || t)) / 20));
      else if (k === 'burn' && (m.burnAt || 0) <= t) { m.burnAt = t + 1; for (const p of near(5)) this.damage(z, p, { flat: Math.max(1, Math.round(p.S.mhp * 0.015)), src: m.id, team: 'mob' }); }
      else if (k === 'chill') for (const p of near(6)) { const s = p.status || (p.status = {}); if (!(s.slowUntil > t + 0.3) || s.slowK <= 0.3) { s.slowUntil = t + 0.5; s.slowK = Math.max(s.slowUntil > t && s.slowK || 0, 0.3); } }
      else if (k === 'blink' && (m.blinkAt || (m.blinkAt = t + 12)) <= t) {
        m.blinkAt = t + 12;
        const far = foes.filter((p) => !z.map.arena || Math.hypot(p.x - z.map.arena.x, p.y - z.map.arena.y) < z.map.arena.r + 4).sort((a, b) => dist(b, m) - dist(a, m))[0];
        if (far) { this.fx(z, { k: 'bblink', x: r1(m.x), y: r1(m.y) }); const a = Math.random() * 6.28; const nx = far.x + Math.cos(a) * 2, ny = far.y + Math.sin(a) * 2; if (!this.blockedAt(z, nx, ny, 0.5)) { m.x = nx; m.y = ny; } this.fx(z, { k: 'bblink', x: r1(m.x), y: r1(m.y) }); }
      } else if (k === 'ward') m.ward = Math.floor((t - (m.engagedAt || t)) / 15) % 2 ? 'm' : 'p';
      else if (k === 'shieldcycle' && (m.shAt || (m.shAt = t + 8)) <= t) { m.shAt = t + 22; m.shield = Math.round(m.mhp * 0.08); this.msgs.push({ text: `🔮 ${D.MOBS[m.k].name}이(가) 마력 보호막을 둘렀어요! (마법 피해 두 배)`, kind: 'bad' }); }
      else if (k === 'pull' && (m.pullAt || (m.pullAt = t + 10)) <= t) {
        m.pullAt = t + 10;
        this.fx(z, { k: 'bpull', x: r1(m.x), y: r1(m.y), r: 14 });
        for (const p of near(14)) { const a = Math.atan2(m.y - p.y, m.x - p.x), d = Math.min(3.5, dist(p, m) - 1.5); if (d > 0) this.moveBy(z, p, Math.cos(a) * d, Math.sin(a) * d); p.dirty = true; }
      }
    }
  }
  bossReset(z, m) {
    m.phase = 0; z.gz = z.gz.filter((g) => g.bossOf !== m.id);
    m.guard = null; z.mech = null; m.shield = 0; m.frenzy = 0; m.ward = null; m.blinkAt = m.pullAt = m.shAt = 0;
    for (const x of z.mobs.filter((q) => q.minionOf === m.id && (q.drumOf || q.prisonOf))) this.releaseProp(z, x);
    z.mobs = z.mobs.filter((q) => !(q.minionOf === m.id && (q.drumOf || q.prisonOf || q.pillarOf || q.orbOf)));
  }
  releaseProp(z, x) {
    if (x.prisonOf) { const q = this.player(x.prisonOf); if (q && q.status) q.status.freezeUntil = 0; }
  }
  /** AI 동료가 보스 공략 패턴에 맞춰 움직일 곳 */
  mechGoal(z, b, leader) {
    const me = z.mech, A = z.map.arena;
    const boss = z.boss && z.mobs.includes(z.boss) ? z.boss : null;
    if (!boss || Math.hypot(b.x - A.x, b.y - A.y) > A.r + 3) return null;
    const props = z.mobs.filter((x) => x.minionOf === boss.id && (x.drumOf || x.prisonOf || x.orbOf) && x.prisonOf !== b.id);
    if (props.length) { // 북·감옥은 리더에게서 먼 것부터
      const f = props.sort((x, y) => dist(y, leader) - dist(x, leader))[0];
      return { foe: f };
    }
    if (!me || me.until < this.time) {
      if (boss.guard === 'front' && boss.guardUntil > this.time) return { x: boss.x - Math.cos(boss.f) * 2.2, y: boss.y - Math.sin(boss.f) * 2.2, foe: boss };
      return null;
    }
    if (me.k === 'beam') { // 보스에서 가장 가까운 기둥의 뒤쪽
      const pl = z.mobs.filter((x) => me.pils.includes(x.id)).sort((p, q) => dist(p, b) - dist(q, b))[0];
      if (pl) { const a = Math.atan2(pl.y - boss.y, pl.x - boss.x); return { x: pl.x + Math.cos(a) * 1.6, y: pl.y + Math.sin(a) * 1.6, hold: true }; }
    }
    if (me.k === 'meteor') return { x: me.spots[0][0], y: me.spots[0][1], foe: boss, hold: true };
    if (me.k === 'tether') return { x: leader.x, y: leader.y, foe: boss };
    if (me.k === 'spore' && me.tid !== b.id) { const q = this.player(me.tid); if (q) return { x: q.x, y: q.y, foe: boss }; }
    if (me.k === 'spore' && me.tid === b.id) return { x: leader.x, y: leader.y, foe: boss };
    if (me.k === 'brand') { const a = Math.atan2(b.y - leader.y, b.x - leader.x); const x = leader.x + Math.cos(a) * 8, y = leader.y + Math.sin(a) * 8; const d = Math.hypot(x - A.x, y - A.y); return d > A.r - 1 ? { x: leader.x - Math.cos(a) * 8, y: leader.y - Math.sin(a) * 8, foe: boss, far: true } : { x, y, foe: boss }; }
    if (me.k === 'haven' || me.k === 'seals') {
      const s = me.spots.slice().sort((p, q) => Math.hypot(q[0] - leader.x, q[1] - leader.y) - Math.hypot(p[0] - leader.x, p[1] - leader.y));
      const [x, y] = me.spots.length > 1 ? s[0] : s[0];
      return { x, y, foe: boss, hold: true };
    }
    return null;
  }

  // ───────── 꾸미기 ─────────
  defSlot(slot) { return ['hat', 'cape', 'top', 'bottom'].includes(slot) ? 'auto' : 'none'; }
  owned(ch) { return new Set(ch.owned || []); }
  /** 칭호 얻기: 조건을 채운 칭호를 옷장에 넣음 */
  checkTitles(p) {
    if (p.bot) return;
    const ch = p.char, own = this.owned(ch), st = ch.stats || {};
    const T = D.STYLE.items.title, got = [];
    const ok = {
      hunter: (st.fb || 0) >= 3, duo: (st.duo || 0) >= 5, lv30: ch.lv >= 30, lv60: ch.lv >= 60, rich: ch.silver >= 50000,
      fashion: [...own].filter((x) => !x.startsWith('title:')).length >= 25, slayer: (ch.kills || 0) >= 1000,
      ev_star: (st.ev || 0) >= 5, ev_hero: (st.ev || 0) >= 20, ch2: (ch.chapters || 0) >= 2, ch3: (ch.chapters || 0) >= 3, ch4: (ch.chapters || 0) >= 4,
    };
    for (const k of Object.keys(T)) if (T[k].p < 0 && !own.has(`title:${k}`) && (ok[k] || (st.boss && st.boss[k]))) got.push(k);
    if (!got.length) return;
    ch.owned = [...own, ...got.map((k) => `title:${k}`)];
    for (const k of got) this.note(p, `🏷 칭호 「${T[k].n}」을(를) 얻었어요! 옷장(U)에서 달 수 있어요.`, 'good');
    p.dirty = true;
  }
  /** 보스 보물: 보스·필드 보스에게서만 나오는 꾸미기 */
  cosmeticDrop(p, chance) {
    if (p.bot || Math.random() >= chance) return;
    const own = this.owned(p.char), pool = [];
    for (const [slot, items] of Object.entries(D.STYLE.items)) for (const [k, v] of Object.entries(items)) if (v.r && !own.has(`${slot}:${k}`)) pool.push([slot, k]);
    if (!pool.length) return;
    const [slot, k] = pool[Math.floor(Math.random() * pool.length)];
    p.char.owned = [...own, `${slot}:${k}`];
    this.note(p, `🎁 보물 꾸미기 「${D.STYLE.items[slot][k].n}」(${D.STYLE.names[slot]})을(를) 얻었어요! 옷장(U)에서 입어 보세요.`, 'good');
    this.msgs.push({ text: `🎁 ${p.name}님이 보물 꾸미기 「${D.STYLE.items[slot][k].n}」을(를) 얻었어요!`, kind: 'good' });
    p.dirty = true;
  }

  // ───────── AI 동료 ─────────
  botThink(b) {
    const c = b.char;
    const leader = this.player(b.leader) || this.players.find((x) => !x.bot);
    // 성장: 포인트 자동 분배
    if (c.statPts > 0) {
      const g = D.BASE[c.base].growth;
      const order = Object.keys(g).sort((x, y) => g[y] - g[x]);
      const k = c.lv % 3 === 0 ? 'con' : order[0];
      c.statPts--; c.alloc[k]++; this.recalc(b);
    }
    while (c.skillPts.all > 0) {
      const sk = c.classes.flatMap((cl) => D.CLASSES[cl.id].skills).filter((s) => (c.skills[s.id] || 0) < D.SKILL_MAX).sort((x, y) => (c.skills[x.id] || 0) - (c.skills[y.id] || 0))[0];
      if (!sk) { // 스킬을 다 올렸으면 남은 포인트는 숙련으로
        const mk = Object.keys(D.MASTERY).filter((k) => ((c.mastery || {})[k] || 0) < D.MASTERY_MAX).sort((x, y) => ((c.mastery || {})[x] || 0) - ((c.mastery || {})[y] || 0))[0];
        if (!mk || this.command(b.id, { t: 'mastery', id: mk })) break;
        continue;
      }
      this.command(b.id, { t: 'skillUp', id: sk.id });
    }
    const top = topClass(c);
    if (top.lv >= D.CLASS_MAX && rankOf(c) < D.MAX_RANK && c.lv >= (D.RANK_LV[rankOf(c) + 1] || 0)) {
      const opts = D.advOptions(c);
      const pick = opts[Math.floor(Math.random() * opts.length)];
      if (pick) {
        c.classes.push({ id: pick, lv: 1, exp: 0 });
        c.skillPts.all = (c.skillPts.all || 0) + 2; learnClass(c, pick); frontHotbar(c, pick);
        this.msgs.push({ text: `🤖 ${b.name}이(가) 「${D.CLASSES[pick].name}」(으)로 전직했어요!`, kind: 'good' });
        b.dirty = true;
      }
    }
    // 장비: 가방에 더 좋은 것이 있으면 착용
    for (const it of c.inv.slice()) {
      const cur = c.equip[it.slot];
      const score = (x) => (x ? Object.values(x.s).reduce((a, v) => a + v, 0) : -1);
      if (it.lv <= c.lv && score(it) > score(cur)) this.command(b.id, { t: 'equip', uid: it.uid });
    }
    if (c.inv.length > 30) c.inv.splice(0, 10);
    if (b.dead) { if (this.time - b.deadAt > 12 && !(leader && !leader.dead && leader.zone === b.zone && dist(leader, b) < 8)) this.command(b.id, { t: 'respawn' }); return; }
    if (c.pots.hp < 5) c.pots.hp = 5;
    if (b.hp < b.S.mhp * 0.35) this.command(b.id, { t: 'potion', k: 'hp' });
    if (b.sp < b.S.msp * 0.2) this.command(b.id, { t: 'potion', k: 'sp' });
    if (!leader) { b.inp.mx = b.inp.my = 0; b.inp.atk = false; return; }
    if (leader.zone !== b.zone) this.place(b, leader.zone, leader.x + 1, leader.y + 1);
    else { const wy = this.zone(b.zone).map.wallY; if (wy && ((b.y < wy) !== (leader.y < wy) || (leader.y < wy && dist(b, leader) > 11))) { b.x = leader.x + 1; b.y = leader.y + 0.5; } } // 보스 던전 벽 · 문 너머면 따라 들어감
    const z = this.zone(b.zone);
    // 쓰러진 동료 일으키기
    if (leader.dead) {
      const rs = Object.keys(c.skills).find((id) => D.SKILLS[id].kind === 'revive' && !(b.cds[id] > this.time));
      if (rs && dist(b, leader) < 5) { this.useSkill(b, rs, leader.x, leader.y); return; }
      if (dist(b, leader) > 1.8) { this.botMove(b, leader.x, leader.y); return; }
      b.inp.mx = b.inp.my = 0; b.inp.atk = false;
      if (!b.reviving) this.command(b.id, { t: 'revive', target: leader.id });
      return;
    }
    if (b.reviving) return;
    // 치유
    const healS = Object.keys(c.skills).filter((id) => ['heal', 'zone'].includes(D.SKILLS[id].kind) && D.SKILLS[id].heal && !(b.cds[id] > this.time));
    const hurt = [leader, b].filter((x) => x.zone === b.zone && !x.dead && x.hp < x.S.mhp * 0.6).sort((x, y) => x.hp / x.S.mhp - y.hp / y.S.mhp)[0];
    if (hurt && healS.length && !z.map.town) { this.useSkill(b, healS[0], hurt.x, hurt.y); }
    const ranged = c.base === 'mg' || c.base === 'ar';
    const goal = !z.map.town ? this.mechGoal(z, b, leader) : null;
    if (goal) {
      const f = goal.foe;
      if (goal.x !== undefined) {
        if (Math.hypot(goal.x - b.x, goal.y - b.y) > (goal.hold ? 0.6 : 1.0)) this.botMove(b, goal.x, goal.y); else { b.inp.mx = b.inp.my = 0; }
      } else if (f) {
        const want = ranged ? 6 : 1.4;
        if (dist(b, f) > want + 0.5) this.botMove(b, f.x, f.y); else { b.inp.mx = b.inp.my = 0; }
      }
      if (f) { b.inp.ax = f.x; b.inp.ay = f.y; b.inp.tg = f.id; b.inp.atk = dist(b, f) < (ranged ? 9 : 2.6); }
      return;
    }
    b.inp.tg = null;
    const foe = !z.map.town ? this.nearestFoe(z, 'ally', leader.x, leader.y, 11) : null;
    if (foe && dist(b, leader) < 16) {
      const d = dist(b, foe);
      const want = ranged ? 6.5 : 1.6;
      b.inp.ax = foe.x; b.inp.ay = foe.y;
      if (d > want + 0.6) this.botMove(b, foe.x, foe.y);
      else if (ranged && d < 3.5) this.botMove(b, b.x * 2 - foe.x, b.y * 2 - foe.y);
      else { b.inp.mx = b.inp.my = 0; }
      b.inp.atk = d < want + 2.5;
      // 스킬
      if (Math.random() < 0.08) {
        const ready = c.hotbar.filter((id) => id && !(b.cds[id] > this.time) && D.SKILLS[id].kind !== 'revive' && !D.SKILLS[id].heal && !D.SKILLS[id].castT);
        if (ready.length) this.useSkill(b, ready[Math.floor(Math.random() * ready.length)], foe.x, foe.y);
      }
    } else {
      b.inp.atk = false;
      const d = dist(b, leader);
      if (d > 3) this.botMove(b, leader.x - Math.cos(leader.f) * 1.8, leader.y - Math.sin(leader.f) * 1.8);
      else { b.inp.mx = b.inp.my = 0; }
      if (d > 20) { b.x = leader.x + 1; b.y = leader.y + 1; }
    }
  }
  botMove(b, tx, ty) {
    const a = Math.atan2(ty - b.y, tx - b.x);
    b.inp.mx = Math.cos(a); b.inp.my = Math.sin(a);
    const z = this.zone(b.zone);
    if (this.blockedAt(z, b.x + Math.cos(a) * 0.6, b.y + Math.sin(a) * 0.6, 0.45)) { b.inp.mx = Math.cos(a + 1.2); b.inp.my = Math.sin(a + 1.2); }
  }

  // ───────── 화면에 보낼 것 ─────────
  pview(p) {
    const c = p.char;
    return { id: p.id, n: p.name, x: r1(p.x), y: r1(p.y), f: Math.round(p.f * 100) / 100, hp: Math.round(p.hp), mhp: p.S.mhp, sp: Math.round(p.sp), msp: p.S.msp, lv: c.lv,
      base: c.base, cls: topClass(c).id, look: c.look, w: D.BASE[c.base].weapon, an: p.an, ak: p.ak, dead: p.dead ? 1 : 0, bot: p.bot ? 1 : 0,
      mv: (p.inp.mx || p.inp.my) && p.lock <= this.time && !this.stunned(p) ? 1 : 0, st: this.stFlags(p), rv: p.reviving ? r1(1 - (p.reviving.until - this.time) / 3) : 0, cs: p.casting ? [r1((this.time - p.casting.t0) / (p.casting.until - p.casting.t0)), p.casting.name] : p.recall ? [r1(1 - (p.recall.until - this.time) / 3), '🧭 귀환'] : 0,
      eq: eqView(c),
      sh: p.buffs.some((b) => b.shield > 0) ? 1 : 0, bf: p.buffs.some((b) => !(b.shield > 0) && b.until - this.time > 0.3) ? 1 : 0, zone: p.zone, ga: p.gather ? p.gather.k : 0, rd: this.riding(p) };
  }
  stFlags(e) {
    const s = e.status;
    if (!s) return 0;
    let f = 0;
    if (s.stunUntil > this.time) f |= 1;
    if (s.freezeUntil > this.time) f |= 2;
    if (s.slowUntil > this.time) f |= 4;
    if (s.burn) f |= 8;
    if (s.bleed) f |= 16;
    if (s.rootUntil > this.time) f |= 32;
    if (s.markUntil > this.time) f |= 64;
    if (e.guard && (e.guard !== 'front' || e.guardUntil > this.time)) f |= 128;
    return f;
  }
  /** 매 틱 한 사람에게 보낼 화면 정보 */
  view(pid) {
    const p = this.player(pid);
    if (!p) return null;
    const z = this.zone(p.zone);
    const c = p.char;
    const t = this.time;
    const v = {
      t: r1(t), z: z.id,
      me: { hp: Math.round(p.hp), mhp: p.S.mhp, sp: Math.round(p.sp), msp: p.S.msp, dead: p.dead ? 1 : 0, dl: p.dead ? Math.max(0, r1(3 - (t - p.deadAt))) : 0,
        cds: Object.fromEntries(Object.entries(p.cds).filter(([, v2]) => v2 > t).map(([k, v2]) => [k, r1(v2 - t)])), pot: Math.max(0, r1(p.potCd - t)), dg: p.dodgeCd > t ? r1(p.dodgeCd - t) : 0,
        buffs: p.buffs.map((b) => ({ n: b.name, i: b.icon, l: Math.ceil(b.until - t), d: b.dur, sh: b.shield ? Math.round(b.shield) : 0 })), st: this.stFlags(p),
        spd: p.dead || this.stunned(p) || this.rooted(p) || p.lock > t ? 0 : r1(this.moveSpeed(p) * (p.slowMove > t ? 0.45 : 1)), x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 },
      ps: this.players.filter((x) => x.zone === z.id).map((x) => this.pview(x)),
      party: this.players.map((x) => ({ id: x.id, n: x.name, zone: x.zone, hp: Math.round(x.hp), mhp: x.S.mhp, sp: Math.round(x.sp), msp: x.S.msp, lv: x.char.lv, dead: x.dead ? 1 : 0, cls: topClass(x.char).id, bot: x.bot ? 1 : 0, mz: x.char.maxZone })),
      ms: z.mobs.map((m) => [m.id, m.k, r1(m.x), r1(m.y), Math.round(m.f * 100) / 100, Math.round(m.hp), m.mhp, m.wind ? 1 : 0, this.stFlags(m), m.lv, m.team === 'ally' ? 1 : 0, m.an, m.moving > t - 0.15 ? 1 : 0, m.elite ? 1 : 0]),
      pj: z.projs.map((pr) => [pr.id, r1(pr.x), r1(pr.y), Math.round(pr.a * 100) / 100, pr.c, pr.kind, pr.team === 'mob' ? 1 : 0, pr.explode ? 1 : 0]),
      gz: z.gz.map((g) => [g.id, r1(g.x), r1(g.y), g.r, g.c, g.k, g.team === 'mob' ? 1 : 0, g.heal ? 1 : 0]),
      wn: z.warns.map((w) => [w.id, w.k, r1(w.x), r1(w.y), w.r || 0, r1(w.a || 0), w.len || 0, w.w || 0, Math.round(((t - w.t0) / (w.t1 - w.t0)) * 100) / 100, w.team === 'mob' ? 1 : 0, w.c]),
      dr: z.drops.map((d) => [d.id, r1(d.x), r1(d.y), d.item ? d.item.rarity : d.ev ? 4 : -1, d.item ? d.item.icon : d.ev ? '🌟' : D.POTIONS[d.pot].icon]),
      fx: z.fx,
    };
    const boss = z.boss && z.boss.hp > 0 && z.boss.engaged ? z.boss : null;
    v.me.cb = p.combo && p.combo.until > t ? { id: p.combo.id, st: p.combo.stage + 1, n: (this.comboOf(p.char, D.SKILLS[p.combo.id]) || []).length + 1, left: r1(p.combo.until - t) } : null;
    v.me.hc = p.hcUntil > t ? p.hc : 0;
    if (z.act) v.ac = Object.keys(z.act).filter((k) => z.act[k] > t);
    if (z.gat) { const pre = p.id + ':'; v.gc = Object.keys(z.gat).filter((k) => k.startsWith(pre) && z.gat[k] > t).map((k) => k.slice(pre.length)); }
    if (p.gather) v.me.ga = { k: p.gather.k, f: Math.round(((t - p.gather.start) / p.gather.dur) * 100) / 100 };
    if (z.ev) { const E = D.EVENTS[z.ev.k]; v.ev = { n: E.name, d: E.desc, l: Math.ceil(z.ev.until - t), p: z.ev.prog, need: z.ev.need }; }
    if (boss) v.boss = { n: D.MOBS[boss.k].name, k: boss.k, hp: Math.round(boss.hp), mhp: boss.mhp, lv: boss.lv, g: boss.guard === 'drums' ? 'd' : boss.guard === 'front' && boss.guardUntil > t ? 'f' : 0, sh: boss.shield ? Math.round(boss.shield) : 0, fr: boss.frenzy || 0, wd: boss.ward || 0 };
    else if (z.boss === null && z.bossAt > t && !z.map.town) v.bossIn = Math.ceil(z.bossAt - t);
    // 필드 보스: 살아 있으면 위치, 아니면 다시 나오기까지 남은 시간
    if (!z.map.town) { if (z.fb) v.fb = { n: '거대한 ' + D.MOBS[z.fb.k].name, x: r1(z.fb.x), y: r1(z.fb.y), hp: Math.round(z.fb.hp), mhp: z.fb.mhp }; else if (z.fbAt > t) v.fbIn = Math.ceil(z.fbAt - t); }
    if (this.wb && (this.wb.mob || this.wb.zone)) { const W = this.wb; v.wb = W.mob ? { n: D.MOBS[WB_KIND].name, z: W.zone, hp: Math.round(W.mob.hp), mhp: W.mob.mhp, l: Math.ceil(W.until - t), sh: W.mob.shield ? Math.round(W.mob.shield) : 0, fr: W.mob.frenzy || 0 } : { n: D.MOBS[WB_KIND].name, z: W.zone, in: Math.max(0, Math.ceil(W.next - t)) }; }
    if (z.map.dungeon) v.dg = this.dgView(z);
    this.houseView(p, z, v);
    if (z.map.town) this.townEvView(p, z, v);
    if (z.mg) { const M = z.mg; v.mg = { ph: M.phase === 'ready' ? 0 : 1, l: Math.max(0, Math.ceil(M.t1 - t)), st: M.stars.map((s) => [s.id, r1(s.x), r1(s.y), s.land > t ? r1(s.land - t) : 0, s.k]), sc: M.ids.map((id) => [this.player(id).name, M.sc[id], id === p.id ? 1 : 0]), in: M.ids.includes(p.id) ? 1 : 0 }; }
    if (p.notes.length) { v.notes = p.notes; p.notes = []; }
    if (this.msgs.length) v.msgs = this.msgs;
    return v;
  }
  // ───────── 마을 놀이터: 미니게임 ─────────
  mgDay(c) {
    const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    if (!c.mg || c.mg.day !== day) c.mg = { day, n: {} };
    return c.mg;
  }
  mgLeft(c, g) { return D.MINIGAMES[g].daily - (this.mgDay(c).n[g] || 0); }
  mgUse(p, g) { const M = this.mgDay(p.char); M.n[g] = (M.n[g] || 0) + 1; p.dirty = true; this.missionProgress(p, 'game'); }
  mgPay(p, g, tok, text) {
    const G = D.MINIGAMES[g];
    p.char.tokens = (p.char.tokens || 0) + tok; p.dirty = true;
    this.note(p, `${G.icon} ${G.name} 끝! ${text} — ⭐ 별 토큰 +${tok}`, 'loot4');
  }
  mgStart(p, g) {
    const G = D.MINIGAMES[g];
    if (!G || p.bot) return null;
    const z = this.zone(p.zone);
    if (!z.map.play) return '마을 놀이터에서만 할 수 있어요.';
    if (!this.nearNpc(p, 'play') && !(g === 'stars' && z.mg && z.mg.phase === 'ready')) return '놀이터지기 곁에서 시작할 수 있어요.';
    if (this.mgLeft(p.char, g) <= 0) return `오늘은 「${G.name}」을(를) 다 했어요. 내일 또 놀아요!`;
    if (g === 'stars') {
      const M = z.mg;
      if (M && M.phase === 'play') return '지금 다른 판이 벌어지고 있어요. 끝나면 같이 해요!';
      if (M && M.ids.includes(p.id)) return null;
      if (M) { M.ids.push(p.id); M.sc[p.id] = 0; }
      else {
        z.mg = { g, phase: 'ready', t1: this.time + G.ready, ids: [p.id], sc: { [p.id]: 0 }, stars: [], next: 0 };
        for (const q of this.players) if (q.zone === z.id && q.id !== p.id && !q.bot) this.note(q, `🌠 ${p.name} 님이 놀이터에서 「별똥별 받기」를 열었어요! ${G.ready}초 안에 놀이터지기에게 가면 같이 할 수 있어요.`);
      }
      this.mgUse(p, g);
      this.note(p, `🌠 곧 시작해요! 놀이터 안으로 들어가세요. (오늘 ${this.mgLeft(p.char, g)}판 남음)`);
      return null;
    }
    this.mgUse(p, g);
    p.mgRun = { g, at: this.time, atW: Date.now(), id: (this.mgSeq = (this.mgSeq || 0) + 1) };
    p.dirty = true;
    return null;
  }
  mgEnd(p, g, score) {
    const R = p.mgRun;
    if (!R || R.g !== g) return null;
    // 게임 시계는 서버가 바쁘면 조금 늦게 가요 → 실제 시간과 둘 중 긴 쪽으로
    const el = Math.max(this.time - R.at, (Date.now() - (R.atW || Date.now())) / 1000); p.mgRun = null; p.dirty = true;
    if (g === 'memory') {
      if (el < 6 || score < 16) { this.note(p, '이번 판은 기록이 이상해서 토큰을 줄 수 없어요.', 'bad'); return null; } // 너무 빨리 끝남 = 무효
      const tok = score <= 14 ? 6 : score <= 18 ? 5 : score <= 22 ? 4 : score <= 28 ? 3 : 2;
      this.mgPay(p, g, tok, `${score}번 뒤집어 모두 맞혔어요`);
    } else if (g === 'mole') {
      if (el < D.MINIGAMES.mole.dur - 6) { this.note(p, '판이 너무 일찍 끝나서 토큰을 줄 수 없어요.', 'bad'); return null; }
      const n = clamp(Math.floor(score), 0, 60), tok = clamp(1 + Math.floor(n / 7), 1, 6);
      this.mgPay(p, g, tok, `말랑이 ${n}마리 톡톡`);
    }
    return null;
  }
  /** 별똥별 받기: 놀이터 안에 별이 떨어지고, 착지한 별 위에 서면 주워요 */
  mgTick(z) {
    const M = z.mg, t = this.time, A = z.map.play, G = D.MINIGAMES.stars;
    M.ids = M.ids.filter((id) => { const q = this.player(id); return q && q.zone === z.id; });
    if (!M.ids.length) { z.mg = null; return; }
    if (M.phase === 'ready') {
      if (t < M.t1) return;
      M.phase = 'play'; M.t1 = t + G.dur;
      this.fx(z, { k: 'mgGo' });
      return;
    }
    if (t >= M.next) {
      const rate = 1.6 + M.ids.length * 0.9;
      M.next = t + (0.5 + Math.random()) / rate;
      const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * (A.r - 0.6), roll = Math.random();
      M.stars.push({ id: (this.mgSeq = (this.mgSeq || 0) + 1), x: A.x + Math.cos(a) * rr, y: A.y + Math.sin(a) * rr, land: t + 1.1, die: t + 4.4, k: roll < 0.12 ? 1 : roll < 0.24 ? 2 : 0 });
    }
    for (const s of M.stars) {
      if (s.land > t || s.gone) continue;
      if (s.k === 2) { // 먹구름: 떨어지는 순간 근처 사람 -2
        if (!s.hit) { s.hit = 1; s.gone = 1; for (const id of M.ids) { const q = this.player(id); if (Math.hypot(q.x - s.x, q.y - s.y) < 1.5) { M.sc[id] = Math.max(0, M.sc[id] - 2); this.fx(z, { k: 'mgBomb', x: r1(s.x), y: r1(s.y), id }); } } if (!M.ids.some((id) => { const q = this.player(id); return Math.hypot(q.x - s.x, q.y - s.y) < 1.5; })) this.fx(z, { k: 'mgBomb', x: r1(s.x), y: r1(s.y) }); }
        continue;
      }
      for (const id of M.ids) {
        const q = this.player(id);
        if (q.dead || Math.hypot(q.x - s.x, q.y - s.y) > 1.15) continue;
        const v = s.k === 1 ? 3 : 1; M.sc[id] += v; s.gone = 1;
        this.fx(z, { k: 'mgPick', x: r1(s.x), y: r1(s.y), id, v });
        break;
      }
    }
    M.stars = M.stars.filter((s) => !s.gone && s.die > t);
    if (t >= M.t1) this.mgFinish(z);
  }
  mgFinish(z) {
    const M = z.mg; z.mg = null;
    const total = M.ids.reduce((a, id) => a + M.sc[id], 0), duo = M.ids.length >= 2;
    for (const id of M.ids) {
      const q = this.player(id); if (!q) continue;
      const sc = M.sc[id];
      let tok = clamp(1 + Math.floor(sc / 7), 1, 6);
      if (duo && total >= 30) tok += 2;
      this.mgPay(q, 'stars', tok, `별 ${sc}점${duo ? ` (함께 ${total}점${total >= 30 ? ' · 함께 보너스!' : ''})` : ''}`);
    }
    this.fx(z, { k: 'mgEnd' });
  }
  /** 틱마다 view 를 다 보낸 뒤 호출 */
  flush() { for (const z of this.zs.values()) z.fx = []; this.msgs = []; }

  /** 캐릭터 정보창 (바뀌었을 때만 보냄) */
  // ───────── 일일 임무 ─────────
  /** 오늘의 임무 (날이 바뀌면 새로) */
  missions(c) {
    const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // 한국 시간 기준 하루
    if (!c.missions || c.missions.day !== day) {
      const pool = Object.keys(D.MISSIONS).filter((k) => k !== 'hunt');
      for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      const ks = ['hunt', ...pool.slice(0, D.MISSION.perDay - 1)];
      c.missions = { day, list: ks.map((k) => ({ k, n: D.MISSIONS[k].n, have: 0, done: false })), all: false };
    }
    return c.missions;
  }
  missionProgress(p, k, n = 1) {
    if (!p || p.bot) return;
    const c = p.char, M = this.missions(c);
    const m = M.list.find((x) => x.k === k && !x.done);
    if (!m) return;
    m.have = Math.min(m.n, m.have + n);
    p.dirty = true;
    if (m.have < m.n) return;
    m.done = true;
    const z = this.zone(p.zone), ex = Math.round(D.expNeed(c.lv) * D.MISSION.exp);
    c.tokens = (c.tokens || 0) + D.MISSION.tokens;
    this.gainExp(p, ex, z);
    this.note(p, `🎯 임무 완료! ${D.MISSIONS[k].icon} ${D.MISSIONS[k].name} — 경험치 +${ex.toLocaleString()} · ⭐ 별 토큰 +${D.MISSION.tokens}`, 'loot4');
    this.fx(z, { k: 'quest', id: p.id });
    if (!M.all && M.list.every((x) => x.done)) {
      M.all = true;
      const ex2 = Math.round(D.expNeed(c.lv) * D.MISSION.allExp);
      c.tokens += D.MISSION.allTokens;
      this.gainExp(p, ex2, z);
      this.note(p, `🌟 오늘의 임무를 모두 끝냈어요! 경험치 +${ex2.toLocaleString()} · ⭐ 별 토큰 +${D.MISSION.allTokens}`, 'loot5');
    }
  }
  sheet(p) {
    const c = p.char;
    const top = topClass(c);
    return {
      id: c.id, name: c.name, base: c.base, look: c.look, owned: c.owned || [], lv: c.lv, exp: c.exp, need: D.expNeed(c.lv), statPts: c.statPts, alloc: c.alloc,
      classes: c.classes.map((x) => ({ ...x, need: x.lv < D.CLASS_MAX ? D.classNeed(c.classes.indexOf(x) + 1, x.lv) : 0 })),
      skills: c.skills, mastery: c.mastery || {}, skillPts: c.skillPts, reset: { pts: skillRefund(c), cost: resetCost(c) }, carry: c.carry || 0, inv: c.inv, equip: c.equip, silver: c.silver, shards: c.shards || 0, evc: c.evc || 0, mats: c.mats, profs: c.profs, cons: c.cons, glv: Object.fromEntries(Object.keys(D.GATHER).map((k) => [k, gatherLv(c, k)])), gxp: Object.fromEntries(Object.keys(D.GATHER).map((k) => { const l = gatherLv(c, k); return [k, [(c.glv[k] || 0) - glvNext(l - 1), l >= GLV_MAX ? 0 : glvNext(l) - glvNext(l - 1)]]; })), pools: Object.fromEntries(Object.values(D.RECIPES).flatMap((r) => Object.keys(r.mats)).filter((k, i, a) => a.indexOf(k) === i).map((k) => [k, matHave(c, k)])), pots: c.pots, quest: c.quest, qprog: c.qprog, maxZone: c.maxZone, medals: c.medals || 0, bag: invMax(c), bagCost: bagCost(c), bank: c.bank || [], mounts: c.mounts || [], mount: c.mount || null, tasks: c.tasks || {}, missions: this.missions(c), tokens: c.tokens || 0, mg: Object.fromEntries(Object.keys(D.MINIGAMES).map((g) => [g, this.mgLeft(c, g)])), mgRun: p.mgRun || null, wskins: c.wskins || [], furn: c.furn || {}, treats: c.treats || {}, houses: this.houseList(), hin: p.hsIn || null, hcur: p.hsIn && this.houses[p.hsIn] ? { items: this.houses[p.hsIn].items, bank: this.houses[p.hsIn].bank, nick: this.houses[p.hsIn].nick || '', byName: this.houses[p.hsIn].byName } : null, pet: (() => { const pk = petKey(c); if (!pk) return null; const pc = (c.pets || {})[pk] || { lv: 1, xp: 0 }, pb = D.petBonus(pk, pc.lv); return { k: pk, lv: pc.lv, xp: pc.xp, need: pc.lv >= D.PET_MAX ? 0 : D.petNeed(pc.lv), st: pb.k, v: pb.v, fed: p.buffs.some((b) => b.id === 'petfed') }; })(),
      trade: this.tradeView(p), hotbar: c.hotbar, S: p.S, canAdvance: top.lv >= D.CLASS_MAX && c.classes.length < D.MAX_RANK && c.lv >= (D.RANK_LV[c.classes.length + 1] || 0),
      advOpts: D.advOptions(c), cleared: !!c.cleared, cleared2: !!c.cleared2, chapters: c.chapters || (c.cleared ? 1 : 0), kills: c.kills, playTime: Math.round(c.playTime || 0),
      shop: this.zone(p.zone).map.town ? this.shopStockCached(p) : null,
    };
  }
  shopStockCached(p) {
    const key = p.char.maxZone;
    if (!p.shop || p.shop.key !== key || p.shop.at < this.time) p.shop = { key, at: this.time + 300, list: this.shopStock(p) };
    return p.shop.list;
  }
  /** 맵 즐길거리: 보물상자 · 축복의 제단 · 별조각 광맥 */
  // ───────── 보스 던전: 방 · 문 · 퍼즐 ─────────
  dg(z) {
    if (!z.dg) {
      const g = z.dg = { open: {}, cleared: {}, started: {}, pz: {}, done: false };
      for (const rm of z.map.dungeon.rooms) if (rm.kind === 'puzzle') {
        const n = rm.parts.filter((q) => !q.lever).length;
        if (rm.pz === 'order') { const seq = [0, 1, 2, 3]; for (let i = 3; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [seq[i], seq[j]] = [seq[j], seq[i]]; } g.pz[rm.id] = { seq, idx: 0 }; }
        else if (rm.pz === 'rune') { let on; do { on = [0, 1, 2, 3].map(() => Math.random() < 0.5); } while (on.every(Boolean)); g.pz[rm.id] = { on }; }
        else g.pz[rm.id] = { lit: Array(n).fill(0) };
      }
    }
    return z.dg;
  }
  dgReset(z) {
    z.mobs = z.mobs.filter((m) => !m.dgRoom);
    z.dg = null; this.dg(z);
    z.bossAt = Math.min(z.bossAt || 0, this.time);
  }
  roomAt(z, x, y) { const D2 = z.map.dungeon; if (!D2 || y >= z.map.wallY) return null; return D2.rooms.find((r) => x >= r.x0 && x < r.x1) || null; }
  dgOpen(z, i, why) {
    const g = this.dg(z), d = z.map.dungeon.doors[i];
    if (!d || g.open[d.id]) return;
    g.open[d.id] = 1;
    for (const q of this.players.filter((x) => x.zone === z.id && x.y < z.map.wallY)) this.missionProgress(q, 'dungeon');
    this.fx(z, { k: 'dgdoor', x: r1(d.x), y: r1(d.y) });
    const last = i === z.map.dungeon.doors.length - 1;
    this.msgs.push({ text: last ? `🚪 ${why} 보스 방 문이 열렸어요! ${D.MOBS[z.def.boss].name}이(가) 기다리고 있어요…` : `🚪 ${why} 다음 문이 열렸어요!`, kind: 'good' });
  }
  /** 던전 진행 (사람이 던전 안에 있을 때만) */
  dgTick(z) {
    const D2 = z.map.dungeon; if (!D2) return;
    const inside = this.players.filter((p) => p.zone === z.id && !p.dead && p.y < z.map.wallY);
    if (!inside.length) return;
    const g = this.dg(z), t = this.time, zd = z.def;
    D2.rooms.forEach((rm, i) => {
      const here = inside.filter((p) => p.x >= rm.x0 && p.x < rm.x1);
      if (rm.kind !== 'puzzle') {
        if (!g.started[rm.id] && here.length && !g.done) {
          g.started[rm.id] = 1;
          const lv = Math.max(zd.lv[0], zd.bossLv - 3);
          for (const q of rm.mobs) { const m = this.spawnMob(z, q.k, lv, q.x, q.y); m.dgRoom = rm.id; m.sx = q.x; m.sy = q.y; }
          if (rm.guard) {
            const m = this.spawnMob(z, rm.guard.k, zd.bossLv, rm.guard.x, rm.guard.y, { elite: true });
            m.dgRoom = rm.id; m.mhp = m.hp = Math.round(m.hp * 6); m.atk = Math.round(m.atk * 1.4); m.size *= 1.6; m.exp *= 8; m.silver *= 6;
            this.msgs.push({ text: `🛡 던전의 문지기 「${D.MOBS[rm.guard.k].name}」이(가) 앞을 막아요!`, kind: 'bad' });
          } else this.msgs.push({ text: '⚔ 몬스터가 몰려와요! 모두 물리치면 문이 열려요.', kind: 'bad' });
        }
        if (g.started[rm.id] && !g.cleared[rm.id] && !z.mobs.some((m) => m.dgRoom === rm.id && m.hp > 0)) { g.cleared[rm.id] = 1; this.dgOpen(z, i, '방을 정리했어요!'); }
        return;
      }
      if (g.cleared[rm.id]) return;
      const st = g.pz[rm.id];
      if (here.length && !g.started[rm.id]) {
        g.started[rm.id] = 1;
        const hint = { plates: '🟡 세 발판을 모두 밟아 빛나게 하세요 (밟은 발판은 10초 동안 빛나요)', order: '💎 수정이 빛나는 순서를 잘 보고, 같은 순서로 [F]를 누르세요', torch: '🔥 화로 다섯 개를 모두 켜세요 (켠 불은 20초 뒤 꺼져요)', rune: '🔷 레버를 당기면 위의 룬과 그 양옆 룬이 뒤집혀요. 룬 넷을 모두 밝히세요' }[rm.pz];
        for (const p of here) this.note(p, `🧩 퍼즐 방! ${hint}`, 'info');
        if (rm.pz === 'order') this.dgShow(z, rm);
      }
      if (rm.pz === 'plates') {
        rm.parts.forEach((q, j) => { if (inside.some((p) => Math.hypot(p.x - q.x, p.y - q.y) < 1.4)) { if (st.lit[j] < t) this.fx(z, { k: 'dglit', id: q.id, x: r1(q.x), y: r1(q.y) }); st.lit[j] = t + 10; } });
        if (st.lit.every((u) => u > t)) this.dgSolve(z, rm, i);
      } else if (rm.pz === 'torch' && st.lit.every((u) => u > t)) this.dgSolve(z, rm, i);
    });
  }
  /** 순서 퍼즐: 빛나는 순서 보여 주기 */
  dgShow(z, rm) {
    const st = this.dg(z).pz[rm.id];
    st.idx = 0; st.showUntil = this.time + 1 + st.seq.length * 0.9;
    st.seq.forEach((j, k) => z.timers.push({ at: this.time + 1 + k * 0.9, fn: () => this.fx(z, { k: 'dgflash', id: rm.parts[j].id, x: r1(rm.parts[j].x), y: r1(rm.parts[j].y), n: k + 1 }) }));
  }
  dgSolve(z, rm, i) {
    const g = this.dg(z); if (g.cleared[rm.id]) return;
    g.cleared[rm.id] = 1;
    // 퍼즐 보상: 실버 · 물약
    const cx = (rm.x0 + rm.x1) / 2, ch = z.def.chapter || 1;
    this.dropPot(z, cx, z.map.dungeon.midY, D.potKey('hp', ch), 2); this.dropPot(z, cx + 1, z.map.dungeon.midY, D.potKey('sp', ch), 2);
    for (const p of this.players.filter((q) => q.zone === z.id && !q.bot && q.y < z.map.wallY)) { const sv = 40 + z.id * 25; p.char.silver += sv; this.note(p, `🧩 퍼즐을 풀었어요! 🪙 +${sv}`, 'loot2'); p.dirty = true; }
    this.dgOpen(z, i, '퍼즐을 풀었어요!');
  }
  dgAct(p, z, id) {
    const D2 = z.map.dungeon; if (!D2) return null;
    const rm = D2.rooms.find((r) => r.parts && r.parts.some((q) => q.id === id)); if (!rm) return null;
    const g = this.dg(z), st = g.pz[rm.id], part = rm.parts.find((q) => q.id === id);
    if (Math.hypot(part.x - p.x, part.y - p.y) > 2.6 || g.cleared[rm.id]) return null;
    const i = D2.rooms.indexOf(rm), j = rm.parts.indexOf(part);
    if (rm.pz === 'torch') { st.lit[j] = this.time + 20; this.fx(z, { k: 'dglit', id, x: r1(part.x), y: r1(part.y) }); }
    else if (rm.pz === 'order') {
      if (st.showUntil > this.time) return '수정이 빛나는 순서를 끝까지 보세요!';
      if (st.seq[st.idx] === j) { st.idx++; this.fx(z, { k: 'dglit', id, x: r1(part.x), y: r1(part.y) }); if (st.idx >= st.seq.length) this.dgSolve(z, rm, i); }
      else {
        this.fx(z, { k: 'dgfail', x: r1(part.x), y: r1(part.y) });
        this.msgs.push({ text: '💥 순서가 틀렸어요! 수정을 지키는 몬스터가 나타나요. 순서를 다시 보여 줄게요.', kind: 'bad' });
        const lv = Math.max(z.def.lv[0], z.def.bossLv - 4);
        for (let k = 0; k < 2; k++) { const m = this.spawnMob(z, z.def.mobs[k % z.def.mobs.length], lv, part.x + rnd(-2, 2), part.y + rnd(-2, 2)); m.dgRoom = 'x'; }
        this.dgShow(z, rm);
      }
    } else if (rm.pz === 'rune' && part.lever != null) {
      for (const k of [part.lever - 1, part.lever, part.lever + 1]) if (k >= 0 && k < 4) st.on[k] = !st.on[k];
      this.fx(z, { k: 'dglever', id, x: r1(part.x), y: r1(part.y) });
      if (st.on.every(Boolean)) this.dgSolve(z, rm, i);
    }
    return null;
  }
  dgView(z) {
    const D2 = z.map.dungeon; if (!D2) return null;
    const g = this.dg(z), t = this.time, lit = {};
    for (const rm of D2.rooms) {
      if (rm.kind !== 'puzzle') continue;
      const st = g.pz[rm.id], done = g.cleared[rm.id];
      rm.parts.forEach((q, j) => {
        let on = 0;
        if (done) on = 1;
        else if (rm.pz === 'plates' || rm.pz === 'torch') on = st.lit[j] > t ? Math.ceil(st.lit[j] - t) : 0;
        else if (rm.pz === 'order') on = st.seq.indexOf(j) < st.idx ? 1 : 0;
        else if (q.rune) on = st.on[j] ? 1 : 0;
        if (on) lit[q.id] = on;
      });
    }
    const left = {};
    for (const rm of D2.rooms) if (rm.kind !== 'puzzle' && g.started[rm.id] && !g.cleared[rm.id]) left[rm.id] = z.mobs.filter((m) => m.dgRoom === rm.id).length;
    return { o: Object.keys(g.open), c: Object.keys(g.cleared), l: lit, n: left, d: g.done ? 1 : 0 };
  }
  activity(p, z, id) {
    const m = z.map;
    if (m.town || p.dead) return null;
    if (id.startsWith('dg_')) return this.dgAct(p, z, id);
    const spot = (m.chests || []).find((q) => q.id === id) || (m.shrines || []).find((q) => q.id === id) || (m.nodes || []).find((q) => q.id === id);
    if (!spot || Math.hypot(spot.x - p.x, spot.y - p.y) > 2.8) return null;
    z.act = z.act || {};
    if (z.act[id] > this.time) return `아직이에요. ${Math.ceil(z.act[id] - this.time)}초 뒤에 다시 쓸 수 있어요.`;
    const ch = p.char, g = z.def.chapter || 1, lv = z.def.lv[0];
    if (id[0] === 'c') {
      z.act[id] = this.time + 240;
      this.fx(z, { k: 'boom', x: r1(spot.x), y: r1(spot.y), r: 1.4, c: '#ffd040' });
      if (Math.random() < 0.12) { // 미믹!
        const mk = z.def.mobs[Math.floor(Math.random() * z.def.mobs.length)];
        const mm = this.spawnMob(z, mk, lv + 3, spot.x, spot.y, { elite: true });
        mm.mhp = mm.hp = mm.hp * 4; mm.exp *= 5; mm.silver *= 5; mm.target = p.id;
        this.note(p, '😱 상자가 미믹이었어요! 쓰러뜨리면 보물을 줘요.', 'bad');
        mm.treasure = true;
        return null;
      }
      this.giveChest(p, z, spot.x, spot.y);
    } else if (id[0] === 's') {
      z.act[id] = this.time + 150;
      const S = D.SHRINES[spot.k];
      p.buffs = p.buffs.filter((b) => b.id !== 'shrine');
      p.buffs.push({ id: 'shrine', name: S.name, icon: S.icon, v: S.v, until: this.time + 120, dur: 120 });
      this.fx(z, { k: 'buff', id: p.id, c: '#a0ffb0' });
      this.note(p, `${S.icon} ${S.name}의 축복: ${S.desc}`, 'good');
      p.S = calcStats(ch);
    } else {
      z.act[id] = this.time + 90;
      const n = 1 + Math.floor(Math.random() * (2 + g));
      ch.shards = (ch.shards || 0) + n;
      this.fx(z, { k: 'nova', x: r1(spot.x), y: r1(spot.y), r: 1.2, c: '#80e0ff' });
      this.note(p, `💠 별조각 +${n} (가진 것 ${ch.shards}) — 상인에게서 장비 강화에 써요`, 'loot2');
    }
    p.dirty = true;
    return null;
  }
  // ───────── 채집 · 제작 ─────────
  startGather(p, z, id) {
    const spot = (z.map.gathers || []).find((q) => q.id === id);
    if (!spot || p.dead || Math.hypot(spot.x - p.x, spot.y - p.y) > 2.6) return null;
    z.gat = z.gat || {};
    const key = p.id + ':' + id;
    if (z.gat[key] > this.time) return `아직 다시 자라는 중이에요. ${Math.ceil(z.gat[key] - this.time)}초 뒤에 다시 캘 수 있어요.`;
    const G = D.GATHER[spot.k];
    const lv = gatherLv(p.char, spot.k);
    if (spot.need && lv < spot.need) return `${G.name} 숙련도 ${spot.need}이(가) 필요해요. (지금 ${lv}) 더 쉬운 곳에서 숙련도를 올려 보세요.`;
    // 숙련도가 높을수록 조금 빨라지고, 내 숙련도보다 한참 낮은 곳은 훨씬 빨리 캠 (차이 1마다 4.5%, 최대 70% 단축)
    const gap = Math.max(0, lv - (spot.need || 1));
    const T = G.time * Math.max(0.7, 1 - (lv - 1) * 0.01) * Math.max(0.3, 1 - gap * 0.045) / (1 + this.buffSum(p, 'gath'));
    p.gather = { id, k: spot.k, x0: p.x, y0: p.y, start: this.time, until: this.time + T, dur: T };
    p.f = Math.atan2(spot.y - p.y, spot.x - p.x);
    p.dirty = true;
    return null;
  }
  finishGather(p, z, g) {
    const ch = p.char, G = D.GATHER[g.k], gr = clamp(z.def.chapter || 1, 1, 4);
    z.gat[p.id + ':' + g.id] = this.time + 50;
    const lv = gatherLv(ch, g.k);
    const spot = (z.map.gathers || []).find((q) => q.id === g.id) || {};
    const n = 1 + (Math.random() < 0.5 ? 1 : 0) + (Math.random() < Math.min(0.5, (lv - (spot.need || 1)) * 0.03) ? 1 : 0);
    const mk = spot.mat && D.MATS[spot.mat] ? spot.mat : g.k + gr;
    ch.mats[mk] = (ch.mats[mk] || 0) + n;
    this.missionProgress(p, 'gather', n);
    let msg = `${G.icon} ${D.MATS[mk].name} +${n}`;
    if (G.rare[1] && Math.random() < G.rare[1] * (1 + lv * 0.03)) { ch.mats[G.rare[0]] = (ch.mats[G.rare[0]] || 0) + 1; msg += ` · ${D.MATS[G.rare[0]].icon} ${D.MATS[G.rare[0]].name}!`; }
    // 숙련 경험: 내 숙련도에 가까운 곳일수록 많이 (너무 쉬운 곳은 조금만)
    const need = spot.need || 1, gap = lv - need;
    const xp = Math.max(1, Math.round((4 + need * 0.8) * (spot.rare ? 1.6 : 1) * (gap > 12 ? 0.25 : gap > 6 ? 0.6 : 1)));
    ch.glv[g.k] = (ch.glv[g.k] || 0) + xp;
    this.taskProgress(p, 'gather', (t) => t.g === g.k && (D.ZONES[z.id].chapter || 1) === t.ch);
    const nl = gatherLv(ch, g.k);
    if (nl > lv) msg += ` · ${G.name} 숙련도 ${nl}!`;
    this.fx(z, { k: 'gath', id: p.id, g: g.k, x: r1(p.x), y: r1(p.y) });
    this.note(p, msg, 'loot1');
    p.dirty = true;
  }
  // ───────── 함께 쓰는 집 · 가구 · 집 창고 · 펫 돌보기 ─────────
  /** 마을 집터 (마을마다 8곳). 마음에 드는 곳을 사면 모두의 집이 돼요 */
  houseKey(zid, i) { return zid + ':' + i; }
  /** 지금 서 있는 '산 집' (안쪽에 있을 때만) */
  atHome(p, z) {
    if (!z.map.plots) return null;
    for (const pl of z.map.plots) {
      if (p.x > pl.x0 && p.x < pl.x1 && p.y > pl.y0 && p.y < pl.y1) { const k = this.houseKey(z.id, pl.i), H = this.houses[k]; return H ? { pl, k, H } : null; }
    }
    return null;
  }
  /** 가까운 빈 집터 (문 앞 팻말 근처) */
  plotNear(p, z, i) {
    if (!z.map.plots) return null;
    const list = i != null ? [z.map.plots[i | 0]].filter(Boolean) : z.map.plots;
    let best = null, bd = 9;
    for (const pl of list) {
      const dx = Math.max(pl.x0 - p.x, 0, p.x - pl.x1), dy = Math.max(pl.y0 - p.y, 0, p.y - pl.y1), d = Math.hypot(dx, dy);
      if (d < bd) { bd = d; best = pl; }
    }
    return best;
  }
  houseList() {
    return Object.entries(this.houses).map(([k, H]) => { const [zid, i] = k.split(':').map(Number); return { k, z: zid, i, nick: H.nick || '', byName: H.byName, n: H.items.length, b: H.bank.length }; }).sort((a, b) => a.z - b.z || a.i - b.i);
  }
  /** 집이 바뀌면: 그 집 안에 있는 사람들의 화면을 다시 보냄 */
  houseBump(k) { const H = this.houses[k]; if (!H) return; H.ver = (H.ver || 0) + 1; this.housesDirty = true; for (const q of this.players) if (q.hsIn === k) q.dirty = true; }
  houseCmd(p, z, c) {
    const ch = p.char; ch.furn = ch.furn || {}; ch.treats = ch.treats || {}; ch.pets = ch.pets || {};
    const spot = (pl, x, y) => [r1(clamp(Number(x) - pl.cx, -(pl.x1 - pl.x0) / 2 + 0.5, (pl.x1 - pl.x0) / 2 - 0.5)), r1(clamp(Number(y) - pl.cy, -(pl.y1 - pl.y0) / 2 + 0.5, (pl.y1 - pl.y0) / 2 - 0.5))];
    const inHome = (what) => { const h = this.atHome(p, z); if (!h) throw new Error(`우리 집 안에서만 ${what} 수 있어요.`); return h; };
    try {
      switch (c.t) {
        case 'houseBuy': {
          if (!z.map.town || !z.map.plots) return '마을 주택가에서 집을 살 수 있어요.';
          const pl = this.plotNear(p, z, c.i); if (!pl) return '사고 싶은 집터 가까이 가 주세요. (마을 남쪽 주택가)';
          const k = this.houseKey(z.id, pl.i);
          if (this.houses[k]) return '이미 우리 집이에요!';
          const price = D.HOUSE_PRICE[z.id] || 5000;
          if (ch.silver < price) return `실버가 부족해요. (🪙${price.toLocaleString()} 필요)`;
          ch.silver -= price; p.dirty = true;
          this.houses[k] = { by: ch.id, byName: p.name, nick: '', items: [], bank: [], ver: 1, at: Date.now() };
          this.housesDirty = true;
          this.fx(z, { k: 'buff', id: p.id, c: '#ffe070' });
          this.msgs.push({ text: `🏠 ${p.name}님이 「${D.ZONES[z.id].name}」 ${pl.i + 1}번 집을 샀어요! 모두 함께 쓰는 집이에요.`, kind: 'good' });
          return null;
        }
        case 'goPlot': {
          // 같은 마을 안에서 빈 집터 앞으로 바로 가기 (구경하고 사려고)
          if (!z.map.town || !z.map.plots) return '마을에서만 집터로 갈 수 있어요.';
          const pl = z.map.plots[c.i | 0]; if (!pl) return null;
          if (p.dead || p.reviving) return null;
          this.place(p, z.id, pl.cx, pl.cy); p.dirty = true;
          this.fx(z, { k: 'buff', id: p.id, c: '#ffe0a0' });
          return null;
        }
        case 'hname': {
          const h = inHome('이름을 바꿀');
          h.H.nick = String(c.n || '').replace(/[<>]/g, '').trim().slice(0, 12);
          this.houseBump(h.k); return null;
        }
        case 'goHome': {
          const keys = Object.keys(this.houses);
          if (!keys.length) return '아직 산 집이 없어요. 마을 남쪽 주택가의 빈 집터에서 살 수 있어요.';
          const k = c.h && this.houses[c.h] ? c.h : keys.find((x) => +x.split(':')[0] === z.id) || keys[0];
          const [zid, i] = k.split(':').map(Number), pl = MAPS[zid] && MAPS[zid].plots && MAPS[zid].plots[i];
          if (!pl) return null;
          if (p.dead || p.reviving) return null;
          if (zid !== z.id && zid > (ch.maxZone | 0)) return '아직 가 본 적 없는 마을이에요.';
          if (!z.map.town && z.mobs.some((m) => !m.dead && m.hp > 0 && Math.hypot(m.x - p.x, m.y - p.y) < 8)) return '싸우는 중에는 집에 갈 수 없어요.';
          this.place(p, zid, pl.cx, pl.cy); p.dirty = true;
          this.fx(this.zone(zid), { k: 'buff', id: p.id, c: '#ffe0a0' });
          return null;
        }
        case 'furnPlace': {
          const { pl, k, H } = inHome('가구를 놓을');
          const F = D.FURN[c.f]; if (!F || !(ch.furn[c.f] > 0)) return '그 가구가 없어요.';
          if (H.items.length >= 60) return '집이 가구로 가득 찼어요. (60개까지)';
          if (!Number.isFinite(Number(c.x)) || !Number.isFinite(Number(c.y))) return null;
          ch.furn[c.f]--; H.items.push([c.f, ...spot(pl, c.x, c.y), (c.r | 0) & 7]); p.dirty = true; this.houseBump(k);
          this.fx(z, { k: 'buff', id: p.id, c: '#ffe0a0' });
          return null;
        }
        case 'furnMove': {
          const { pl, k, H } = inHome('가구를 옮길');
          const it = H.items[c.i | 0]; if (!it) return null;
          if (c.x != null && Number.isFinite(Number(c.x)) && Number.isFinite(Number(c.y))) [it[1], it[2]] = spot(pl, c.x, c.y);
          if (c.r != null) it[3] = (c.r | 0) & 7;
          this.houseBump(k); return null;
        }
        case 'furnTake': {
          const { k, H } = inHome('가구를 치울');
          const i = c.i | 0, it = H.items[i]; if (!it) return null;
          H.items.splice(i, 1); ch.furn[it[0]] = (ch.furn[it[0]] || 0) + 1; p.dirty = true; this.houseBump(k); return null;
        }
        case 'hbank': { // 집 창고: 집에 오는 누구나 같이 써요
          const { k, H } = inHome('집 창고를 쓸');
          if (c.act === 'put') {
            const i = ch.inv.findIndex((x) => x.uid === c.uid); if (i < 0) return null;
            if (H.bank.length >= D.HBANK_MAX) return `집 창고가 가득 찼어요. (${D.HBANK_MAX}칸)`;
            H.bank.push(ch.inv.splice(i, 1)[0]);
          } else if (c.act === 'take') {
            const i = H.bank.findIndex((x) => x.uid === c.uid); if (i < 0) return null;
            if (ch.inv.length >= invMax(ch)) return '가방이 가득 찼어요.';
            ch.inv.push(H.bank.splice(i, 1)[0]);
          } else return null;
          p.dirty = true; this.houseBump(k); return null;
        }
        case 'furnBuy': {
          const F = D.FURN[c.f]; if (!F || !F.price) return null;
          if (!this.nearNpc(p, 'craft')) return '기본 가구는 제작 장인에게서 살 수 있어요.';
          const n = clamp(c.n | 0 || 1, 1, 10);
          if (ch.silver < F.price * n) return `실버가 부족해요. (${(F.price * n).toLocaleString()} 필요)`;
          ch.silver -= F.price * n; ch.furn[c.f] = (ch.furn[c.f] || 0) + n; p.dirty = true;
          this.note(p, `🪑 ${F.name} ×${n} 샀어요! 우리 집에 놓아 보세요.`, 'good'); return null;
        }
        case 'treatBuy': {
          const T = D.TREATS[c.id]; if (!T || !T.price) return null;
          if (!this.nearNpc(p, 'craft') && !this.nearNpc(p, 'shop')) return '펫 사료는 상인이나 제작 장인에게서 살 수 있어요.';
          const n = clamp(c.n | 0 || 1, 1, 50);
          if (ch.silver < T.price * n) return `실버가 부족해요. (${(T.price * n).toLocaleString()} 필요)`;
          ch.silver -= T.price * n; ch.treats[c.id] = (ch.treats[c.id] || 0) + n; p.dirty = true;
          this.note(p, `${T.icon} ${T.name} ×${n} 샀어요!`, 'good'); return null;
        }
        case 'feedPet': {
          const pk = petKey(ch); if (!pk) return '데리고 다니는 펫이 없어요. 의상실(펫 탭)에서 펫을 골라 주세요.';
          const { H } = inHome('펫 밥을 줄');
          if (!H.items.some((it) => D.FURN[it[0]] && D.FURN[it[0]].m === 'bowl')) return '집에 펫 밥그릇을 먼저 놓아 주세요. (제작 장인에게서 살 수 있어요)';
          const T = D.TREATS[c.id]; if (!T || !(ch.treats[c.id] > 0)) return '그 간식이 없어요.';
          const pc = ch.pets[pk] = ch.pets[pk] || { lv: 1, xp: 0 };
          ch.treats[c.id]--;
          const petName = D.STYLE.items.pet[pk] ? D.STYLE.items.pet[pk].n : '펫';
          let msg = `🐾 ${petName}: 냠냠! ${T.name} — 친밀도 +${T.xp}`;
          if (pc.lv < D.PET_MAX) {
            pc.xp += T.xp;
            while (pc.lv < D.PET_MAX && pc.xp >= D.petNeed(pc.lv)) { pc.xp -= D.petNeed(pc.lv); pc.lv++; msg += ` · 친밀도 ${pc.lv}레벨! 💕`; }
            if (pc.lv >= D.PET_MAX) pc.xp = 0;
          }
          // 배불러서 30분 동안 펫 능력치가 1.5배
          const pb = D.petBonus(pk, pc.lv);
          p.buffs = p.buffs.filter((b) => b.id !== 'petfed');
          p.buffs.push({ id: 'petfed', name: `${petName} 배불러요`, icon: '🐾', v: { [pb.k]: pb.k === 'crit' ? Math.round(pb.v * 5) / 10 : pb.v * 0.5 }, until: this.time + 1800, dur: 1800 });
          p.S = calcStats(ch); p.dirty = true;
          this.fx(z, { k: 'buff', id: p.id, c: '#ffb0d0' });
          this.note(p, msg, 'good');
          return null;
        }
      }
    } catch (e) { if (e instanceof Error && /수 있어요/.test(e.message)) return e.message; throw e; }
    return null;
  }
  /** 마을 주택가: 산 집 · 가구 (바뀌었을 때와 3초마다만 보냄) */
  houseView(p, z, v) {
    const h = z.map.plots ? this.atHome(p, z) : null, hk = h ? h.k : null;
    if (p.hsIn !== hk) { p.hsIn = hk; p.dirty = true; }
    if (!z.map.plots) return;
    const full = !(p.hsAt > this.time) || p.hsZone !== z.id;
    if (full) { p.hsAt = this.time + 3; p.hsZone = z.id; p.hsSeen = {}; }
    v.hs = [];
    for (const pl of z.map.plots) {
      const k = this.houseKey(z.id, pl.i), H = this.houses[k]; if (!H) continue;
      v.hs.push([pl.i, H.nick || `${H.byName}네 집`, 1, '']);
      const key = H.ver || 0;
      if (p.hsSeen[pl.i] !== key) { (v.hsd = v.hsd || {})[pl.i] = H.items; p.hsSeen[pl.i] = key; }
    }
  }
  craft(p, z, id, n) {
    const ch = p.char, R = D.RECIPES[id];
    if (!R) return null;
    if (!this.nearNpc(p, 'craft')) return '마을의 작업대(제작 장인) 곁에서 만들 수 있어요.';
    const region = R.prof === 'region', PR = D.PROFS[R.prof] || { name: '지역 특산', icon: '🧺' };
    const pr = region ? { lv: 0, exp: 0 } : ch.profs[R.prof];
    if (!pr) return `${PR.name} 기술을 먼저 배워야 해요.`;
    if (pr.lv < R.lv) return `${PR.name} ${R.lv}레벨이 필요해요.`;
    if (R.out.gear) n = 1;
    let made = 0;
    for (let i = 0; i < n; i++) {
      if (Object.entries(R.mats).some(([k, v]) => matHave(ch, k) < v) || ch.silver < (R.silver || 0)) break;
      if (R.out.gear && ch.inv.length >= 40) return '가방이 가득 찼어요.';
      for (const [k, v] of Object.entries(R.mats)) matTake(ch, k, v);
      ch.silver -= R.silver || 0;
      const o = R.out;
      if (o.cons) ch.cons[o.cons] = (ch.cons[o.cons] || 0) + o.n;
      else if (o.furn) { ch.furn = ch.furn || {}; ch.furn[o.furn] = (ch.furn[o.furn] || 0) + o.n; }
      else if (o.treat) { ch.treats = ch.treats || {}; ch.treats[o.treat] = (ch.treats[o.treat] || 0) + o.n; }
      else if (o.pot) ch.pots[o.pot] = (ch.pots[o.pot] || 0) + o.n;
      else if (o.mat) ch.mats[o.mat] = (ch.mats[o.mat] || 0) + o.n;
      else if (o.gear) {
        // 그 장에서 가 본 가장 깊은 사냥터 등급으로, 희귀 이상
        const zs = D.ZONES.filter((q) => (q.chapter || 1) === R.g && !q.town && q.id <= ch.maxZone);
        const tier = zs.length ? zs[zs.length - 1].id : D.ZONES.find((q) => (q.chapter || 1) === R.g && !q.town).id;
        const base = o.gear === 'weapon' ? D.BASE[ch.base].weapon : o.gear === 'armor' ? (ch.base === 'mg' || ch.base === 'cl' ? 'robe' : 'armor') : o.gear;
        const od = D.craftOdds(pr.lv), r0 = Math.random();
        const rar = r0 < od.leg ? 4 : r0 < od.leg + od.hero ? 3 : 2;
        const it = makeItem(tier, rar, base, od.q);
        it.name = '✦ ' + it.name; it.crafted = 1;
        ch.inv.push(it);
        this.note(p, `${D.PROFS[R.prof].icon} ${it.name} 완성!${rar >= 4 ? ' (전설!!)' : rar >= 3 ? ' (영웅!)' : ''}`, rar >= 4 ? 'loot4' : rar >= 3 ? 'loot3' : 'loot2');
      }
      made++;
      if (region) continue;
      pr.exp += 6 + R.g * 4 + (R.out.gear ? 10 : 0);
      while (pr.lv < D.PROF_MAX && pr.exp >= D.profNeed(pr.lv)) { pr.exp -= D.profNeed(pr.lv); pr.lv++; this.note(p, `${D.PROFS[R.prof].icon} ${D.PROFS[R.prof].name} 레벨 ${pr.lv}!`, 'good'); }
    }
    if (!made) return '재료가 부족해요.';
    if (!R.out.gear) { const o = R.out, nm = o.cons ? D.CONS[o.cons].name : o.pot ? D.POTIONS[o.pot].name : o.furn ? D.FURN[o.furn].name : o.treat ? D.TREATS[o.treat].name : D.MATS[o.mat].name; this.note(p, `${PR.icon} ${nm} ×${o.n * made} 만들었어요!${o.furn ? ' (내 집에서 놓을 수 있어요)' : ''}`, 'loot2'); }
    this.fx(z, { k: 'buff', id: p.id, c: '#ffe0a0' });
    p.dirty = true;
    return null;
  }
  giveChest(p, z, x, y) {
    this.missionProgress(p, 'chest');
    const ch = p.char, g = z.def.chapter || 1, lv = z.def.lv[0];
    const sv = Math.round((20 + lv * 8) * rnd(1, 2));
    ch.silver += sv;
    this.note(p, `🎁 보물상자! 🪙${sv.toLocaleString()}`, 'loot1');
    this.dropPot(z, x + 0.6, y, D.potKey('hp', g), 2); this.dropPot(z, x - 0.6, y, D.potKey('sp', g), 1);
    if (Math.random() < 0.45) this.dropItem(z, x, y + 0.6, makeItem(z.id, rollRarity(1 + (this.buffSum(p, 'luck') > 0 ? 1 : 0))));
    if (Math.random() < 0.06) { ch.evc = (ch.evc || 0) + 1; this.note(p, '🎟 이벤트 코인 +1', 'good'); }
    ch.shards = (ch.shards || 0) + 1;
  }
  // ───────── 시간 이벤트 ─────────
  // ───────── 마을 이벤트 (넓은 마을 곳곳을 누벼요) ─────────
  /** 마을 거리 · 공원에서 걸어갈 수 있는 아무 자리 */
  townSpot(z, far) {
    const m = z.map, P = (m.plazas || [])[0] || { x: 60, y: 59 };
    for (let t = 0; t < 80; t++) {
      const x = 4 + Math.random() * (m.w - 8), y = 4 + Math.random() * (m.h - 8);
      if (far && Math.hypot(x - P.x, y - P.y) < far) continue;
      if ((m.plots || []).some((pl) => x > pl.x0 - 1 && x < pl.x1 + 1 && y > pl.y0 - 1 && y < pl.y1 + 1)) continue;
      if (!this.blockedAt(z, x, y, 0.7)) return [r1(x), r1(y)];
    }
    return [r1(P.x + 3), r1(P.y + 3)];
  }
  townEvTick(z) {
    const t = this.time, E = z.tev && D.TOWN_EVENTS[z.tev.k];
    const here = this.players.filter((q) => q.zone === z.id && !q.bot && !q.dead);
    if (!z.tev) {
      if (z.tevAt === undefined) z.tevAt = t + 100;
      if (t < z.tevAt) return;
      if (!here.length) { z.tevAt = t + 20; return; }
      const keys = Object.keys(D.TOWN_EVENTS), k = D.TOWN_EVENTS[z.tevForce] ? z.tevForce : keys[Math.floor(Math.random() * keys.length)], TE = D.TOWN_EVENTS[k]; z.tevForce = null;
      const ev = z.tev = { k, until: t + TE.dur, pts: [], got: {}, sc: {} };
      if (k === 'cat') ev.pts.push({ id: this.uid(), k: 'cat', ...xy(this.townSpot(z, 25)) });
      else if (k === 'balloon') for (let i = 0; i < 26; i++) ev.pts.push({ id: this.uid(), k: 'balloon', c: ['#ff7a8a', '#ffd060', '#80c8ff', '#a0e080', '#e0a0ff', '#ffb070'][i % 6], ...xy(this.townSpot(z)) });
      else if (k === 'hunt') for (let i = 0; i < 6; i++) ev.pts.push({ id: this.uid(), k: 'gem', ...xy(this.townSpot(z, 12)) });
      this.msgs.push({ text: `🏘 ${z.def.name} 이벤트! ${TE.name} — ${TE.desc}`, kind: 'good' });
      return;
    }
    const end = (why) => { this.msgs.push({ text: `🏘 ${E.name} 끝! ${why || ''}`, kind: 'good' }); z.tev = null; z.tevAt = t + 240 + Math.random() * 120; };
    const ev = z.tev, rw = (q, sv, tok = 0, evc = 0) => { const ch = q.char; const s2 = Math.round(sv * (1 + ch.lv * 0.05)); ch.silver += s2; if (tok) ch.tokens = (ch.tokens || 0) + tok; if (evc) ch.evc = (ch.evc || 0) + evc; q.dirty = true; return `🪙${s2}${tok ? ` · ⭐${tok}` : ''}${evc ? ` · 🎟${evc}` : ''}`; };
    if (ev.k === 'dance') {
      const P = z.map.plazas[0];
      if (!(ev.tickAt > t)) {
        ev.tickAt = t + 5;
        for (const q of here) if (Math.hypot(q.x - P.x, q.y - P.y) < P.r + 1.5 && q.emoteAt > t - 5) { ev.sc[q.id] = (ev.sc[q.id] || 0) + 1; this.fx(z, { k: 'buff', id: q.id, c: '#ff90d0' }); }
      }
      if (t >= ev.until) {
        const ids = Object.keys(ev.sc).sort((a, b) => ev.sc[b] - ev.sc[a]);
        ids.forEach((id, i) => { const q = this.player(id); if (q) this.note(q, `💃 춤 파티 보상 (${ev.sc[id]}번 춤): ${rw(q, 10 * ev.sc[id], i === 0 ? 3 : 1, 1)}${i === 0 ? ' · 🏆 오늘의 춤꾼!' : ''}`, 'loot2'); });
        end(ids.length ? `🏆 최고 춤꾼: ${this.player(ids[0])?.name || '?'} (${ev.sc[ids[0]]}번)` : '아무도 춤추지 않았어요…');
      }
      return;
    }
    for (const q of here) for (let i = ev.pts.length - 1; i >= 0; i--) {
      const pt = ev.pts[i];
      if (Math.hypot(q.x - pt.x, q.y - pt.y) > (pt.k === 'balloon' ? 1.2 : 1.4)) continue;
      if (pt.k === 'cat') {
        q.char.treats = q.char.treats || {}; q.char.treats.t_basic = (q.char.treats.t_basic || 0) + 5;
        this.note(q, `🐱 아기 고양이를 찾았어요! ${rw(q, 120, 3)} · 🥣 펫 사료 ×5`, 'loot3');
        this.fx(z, { k: 'boom', x: pt.x, y: pt.y, r: 1.5, c: '#ffd0e0' });
        return end(`${q.name}님이 아기 고양이를 찾아 주었어요! 🐱💕`);
      }
      if (pt.k === 'balloon') {
        ev.pts.splice(i, 1);
        this.fx(z, { k: 'boom', x: pt.x, y: pt.y, r: 1, c: pt.c });
        this.note(q, `🎈 펑! ${rw(q, 12, 0, Math.random() < 0.12 ? 1 : 0)}`, 'loot1');
        ev.sc[q.id] = (ev.sc[q.id] || 0) + 1;
        if (!ev.pts.length) { const best = Object.keys(ev.sc).sort((a, b) => ev.sc[b] - ev.sc[a])[0], bq = this.player(best); if (bq) this.note(bq, `🎈 풍선 왕! ${rw(bq, 30, 2)}`, 'loot2'); return end(`풍선을 모두 터뜨렸어요! 🎈 풍선 왕: ${bq ? bq.name : '?'}`); }
      }
      if (pt.k === 'gem') {
        const got = ev.got[q.id] = ev.got[q.id] || [];
        if (got.includes(pt.id)) continue;
        got.push(pt.id);
        const g = clamp(z.def.chapter || 1, 1, 4), mk = ['herb', 'ore', 'fish', 'wood'][Math.floor(Math.random() * 4)] + g;
        q.char.mats[mk] = (q.char.mats[mk] || 0) + 2;
        this.fx(z, { k: 'boom', x: pt.x, y: pt.y, r: 1, c: '#a0f0ff' });
        this.note(q, `💎 보물 ${got.length}/6! ${rw(q, 25)} · ${D.MATS[mk].icon} ${D.MATS[mk].name} ×2${got.length === ev.pts.length ? ` · 🎉 다 찾았어요! ${rw(q, 60, 2)}` : ''}`, 'loot2');
      }
    }
    if (t >= ev.until) end(ev.k === 'cat' ? '아기 고양이는 스스로 집에 돌아갔대요.' : '');
  }
  townEvView(p, z, v) {
    const ev = z.tev; if (!ev) return;
    const E = D.TOWN_EVENTS[ev.k], got = ev.got[p.id] || [];
    v.tev = { k: ev.k, n: E.name, d: E.desc, l: Math.max(0, Math.ceil(ev.until - this.time)), pts: ev.pts.filter((pt) => !got.includes(pt.id)).map((pt) => [pt.id, pt.k, pt.x, pt.y, pt.c || '']), me: ev.sc[p.id] || got.length || 0 };
    if (ev.k === 'cat') { // 고양이는 지도에 안 나와요: 대략 방향 · 가까우면 "야옹" 힌트
      const pt = ev.pts[0], d = Math.hypot(pt.x - p.x, pt.y - p.y), a = Math.atan2(pt.y - p.y, pt.x - p.x);
      v.tev.h = d < 8 ? '야옹~ 바로 근처예요!' : d < 20 ? `야옹 소리가 ${dirName(a)}에서 가까이 들려요` : `저 멀리 ${dirName(a)}에서 야옹 소리가…`;
    }
    if (ev.k === 'hunt') { const left = ev.pts.filter((pt) => !got.includes(pt.id)).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]; v.tev.h = `찾은 보물 ${got.length}/6${left ? ` — 가장 가까운 반짝임: ${dirName(Math.atan2(left.y - p.y, left.x - p.x))} ${Math.round(Math.hypot(left.x - p.x, left.y - p.y))}걸음` : ''}`; }
    if (ev.k === 'dance') v.tev.h = `춤 ${ev.sc[p.id] || 0}번 — 광장 분수 둘레에서 T로 감정 표현!`;
    if (ev.k === 'balloon') v.tev.h = `남은 풍선 ${ev.pts.length}개 · 내가 터뜨린 풍선 ${ev.sc[p.id] || 0}개`;
  }
  eventTick() {
    if (this.evAt === undefined) this.evAt = this.time + 240;
    if (this.time < this.evAt) return;
    const humans = this.players.filter((q) => !q.bot && !q.dead && !this.zone(q.zone).map.town);
    if (!humans.length) { this.evAt = this.time + 20; return; }
    const lead = humans[Math.floor(Math.random() * humans.length)], z = this.zone(lead.zone);
    if (z.ev || (z.map.arena && Math.hypot(lead.x - z.map.arena.x, lead.y - z.map.arena.y) < z.map.arena.r + 2)) { this.evAt = this.time + 15; return; }
    this.evAt = this.time + 420;
    const keys = Object.keys(D.EVENTS), k = keys[Math.floor(Math.random() * keys.length)], E = D.EVENTS[k];
    z.ev = { k, until: this.time + E.dur, prog: 0, need: E.need, x: lead.x, y: lead.y, ids: [] };
    this.msgs.push({ text: `🎪 이벤트 시작! ${E.name} — ${E.desc} (${z.def.name})`, kind: 'good' });
    const lv = Math.max(1, Math.min(...humans.filter((q) => q.zone === z.id).map((q) => q.char.lv)) - 1);
    if (k === 'stars') {
      for (let i = 0; i < 18; i++) {
        let x, y, t = 0;
        do { const a = Math.random() * 6.28, d = rnd(3, 15); x = lead.x + Math.cos(a) * d; y = lead.y + Math.sin(a) * d; } while (this.blockedAt(z, x, y, 0.5) && t++ < 20);
        const d = { id: this.uid(), x, y, ev: 1, at: this.time, until: this.time + E.dur };
        z.drops.push(d);
        this.fx(z, { k: 'boom', x: r1(x), y: r1(y), r: 1, c: '#ffe060' });
      }
    } else if (k === 'raid') {
      for (let w = 0; w < 3; w++) this.later(z, w * 20, () => {
        if (!z.ev || z.ev.k !== 'raid') return;
        for (let i = 0; i < 7; i++) {
          const a = Math.random() * 6.28, x = z.ev.x + Math.cos(a) * 9, y = z.ev.y + Math.sin(a) * 9;
          if (this.blockedAt(z, x, y, 0.5)) continue;
          const mm = this.spawnMob(z, z.def.mobs[i % z.def.mobs.length], lv, x, y, { evMob: true });
          mm.target = lead.id; mm.sx = z.ev.x; mm.sy = z.ev.y;
          this.fx(z, { k: 'nova', x: r1(x), y: r1(y), r: 1.2, c: '#ff6040' });
        }
      });
    } else {
      const a = Math.random() * 6.28;
      const gb = this.spawnMob(z, 'goldbun', lv, lead.x + Math.cos(a) * 6, lead.y + Math.sin(a) * 6, { evMob: true, golden: true });
      z.ev.ids.push(gb.id);
    }
  }
  eventZoneTick(z) {
    const ev = z.ev; if (!ev) return;
    if (ev.prog >= ev.need) {
      z.ev = null;
      const ps = this.players.filter((q) => q.zone === z.id && !q.bot);
      const n = 4 + ps.length * 2;
      for (const q of ps) {
        const st = (q.char.stats = q.char.stats || {}); st.ev = (st.ev || 0) + 1;
        q.char.evc = (q.char.evc || 0) + n; q.char.silver += q.char.lv * 40;
        this.note(q, `🎉 이벤트 성공! 🎟 이벤트 코인 +${n} (가진 것 ${q.char.evc}) · 의상실에서 이벤트 꾸미기와 바꿀 수 있어요`, 'good');
        this.checkTitles(q); q.dirty = true;
      }
      this.msgs.push({ text: `🎉 이벤트 「${D.EVENTS[ev.k].name}」 성공!`, kind: 'good' });
      z.drops = z.drops.filter((d) => !d.ev);
      return;
    }
    if (this.time > ev.until) {
      z.ev = null;
      z.drops = z.drops.filter((d) => !d.ev);
      z.mobs = z.mobs.filter((m) => !m.golden);
      this.msgs.push({ text: `⌛ 이벤트 「${D.EVENTS[ev.k].name}」 시간 초과… 다음 기회에!`, kind: 'bad' });
    }
  }
  /** 저장용 캐릭터 */
  saveChar(p) {
    const c = p.char;
    if (p.zone !== undefined) c.zone = p.zone;
    return JSON.parse(JSON.stringify(c));
  }
}

module.exports = { World, DT, newChar, makeItem, calcStats, topClass, rankOf };
