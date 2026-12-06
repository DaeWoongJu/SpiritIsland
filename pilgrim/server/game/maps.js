'use strict';
// 별빛 순례자 — 지역 지도 만들기 (같은 지역은 언제나 같은 모양: 시드 고정)
const D = require('./data');

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 소품 충돌 반지름 (0 = 그냥 장식)
const PROP_R = { tree: 0.9, pine: 0.8, rock: 1.0, bush: 0, flower: 0, stump: 0.5, pillar: 0.8, ruin: 1.5, grave: 0.45, deadtree: 0.6, crystal: 0.9, stalag: 0.8, lava: 0, fence: 0, snowpine: 0.85, icerock: 1.0, startree: 0.9, house: 3.2, fountain: 2.0, lamp: 0.25, barrel: 0.5, cart: 1.2, well: 1.2, market: 1.9, rack: 0.6, crates: 0.6, tent: 1.5 };

/** 점 p 에서 꺾은선 path 까지의 거리 */
function distToPath(path, x, y) {
  let best = Infinity;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], [bx, by] = path[i];
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0;
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return best;
}

function buildTown(z) {
  const [w, h] = z.size;
  const r = rng(777 + z.id * 31);
  const props = [];
  const cx = w / 2;
  const second = z.id > 0; // 2장 항구 마을: 남쪽은 별의 정원으로 돌아가는 길, 북쪽은 안개 늪
  const roofs = { 0: ['#d86848', '#5878b8', '#68a058', '#c89838'], 8: ['#5878b8', '#c89838', '#5878b8', '#68a058'], 14: ['#68a058', '#5878b8', '#c89838', '#5878b8'], 20: ['#c89838', '#d86848', '#5878b8', '#c89838'] }[z.id] || ['#5878b8', '#5878b8', '#5878b8', '#5878b8'];
  // 집 네 채 + 분수 + 가로등 + 나무 울타리
  for (const [x, y, rot, col] of [[8, 9, 0.2, roofs[0]], [36, 9, -0.2, roofs[1]], [8, 31, 0.1, roofs[2]], [36, 31, -0.1, roofs[3]]]) props.push({ k: 'house', x, y, r: PROP_R.house, s: 1, rot, c: col });
  props.push({ k: 'fountain', x: cx, y: 19, r: PROP_R.fountain, s: 1, rot: 0 });
  for (const [x, y] of [[17, 14], [27, 14], [17, 24], [27, 24], [cx - 3, 6], [cx + 3, 6]]) props.push({ k: 'lamp', x, y, r: PROP_R.lamp, s: 1, rot: 0 });
  for (const [x, y] of [[11, 20], [33, 21], [15, 33], [29, 34]]) props.push({ k: 'barrel', x, y, r: PROP_R.barrel, s: 1, rot: r() * 6 });
  props.push({ k: 'cart', x: 33, y: 25, r: PROP_R.cart, s: 1, rot: 0.6 });
  // 장터 · 무기 거치대 · 우물 · 상자 · 천막
  for (const [k, x, y, rot] of [['market', 8.5, 17, Math.PI / 2], ['rack', 34.5, 15.5, -Math.PI / 2], ['well', 29, 29, 0.3], ['crates', 11, 23, 0.4], ['crates', 33.5, 13, 1.1], ['tent', 14, 28.5, 0.5]]) props.push({ k, x, y, r: PROP_R[k], s: 1, rot });
  // 테두리 나무
  for (let i = 0; i < 90; i++) {
    const side = i % 4; const t = r();
    let x = side < 2 ? t * w : (side === 2 ? r() * 2.5 : w - r() * 2.5);
    let y = side >= 2 ? t * h : (side === 0 ? r() * 2.5 : h - r() * 2.5);
    if (Math.abs(x - cx) < 4 && (y < 5 || (second && y > h - 5))) continue; // 출구
    props.push({ k: r() < 0.7 ? (second && r() < 0.5 ? 'pine' : 'tree') : 'bush', x, y, r: 0, s: 0.9 + r() * 0.6, rot: r() * 6 });
  }
  for (let i = 0; i < 40; i++) props.push({ k: 'flower', x: 3 + r() * (w - 6), y: 3 + r() * (h - 6), r: 0, s: 0.8 + r() * 0.5, rot: r() * 6 });
  const path = [[cx, h - 1], [cx, 19], [cx, 1]];
  return {
    id: z.id, name: z.name, town: true, theme: z.theme, w, h, path, props,
    side: [[13, 19, 31, 19]], // 동서로 난 작은 길 (그림용)
    spawns: [], arena: null,
    portals: [{ id: 'next', x: cx, y: 2.5, to: z.id + 1, label: D.ZONES[z.id + 1].name },
      ...(second ? [{ id: 'back', x: cx, y: h - 2.2, to: z.id - 1, label: D.ZONES[z.id - 1].name }] : [])],
    arrive: { start: second ? [cx, h - 6] : [cx, 30], fromNext: [cx, 6] },
    warp: null,
  };
}

function buildField(z) {
  // 가운데는 사냥터(길 · 몬스터), 양옆은 몬스터가 없는 한적한 들판(채집 · 낚시 · 광물)
  const cw = z.size[0], w = Math.round(cw * 1.6), h = z.size[1];
  const r = rng(1000 + z.id * 97);
  const cx = w / 2;
  // 위쪽은 벽으로 막힌 보스 방(던전), 아래쪽은 사냥터. 보스 방은 문(차원문)으로 들어가요
  const arena = { x: cx, y: 15, r: 10 };
  const wallY = arena.y + arena.r + 2.5;
  const gate = { x: cx, y: wallY + 4.5 };
  // 구불구불한 길: 입구(아래) → 보스 방 문(위)
  const path = [[cx, h - 1]];
  const steps = Math.max(6, Math.round(h / 14));
  for (let i = 1; i < steps; i++) {
    const y = h - 4 - (i / steps) * (h - 4 - (gate.y + 3));
    path.push([cx + (r() - 0.5) * cw * 0.55, y]);
  }
  path.push([cx, gate.y + 2], [cx, gate.y]);

  const props = [];
  const spawns = [];
  // 몬스터 무리 자리: 길 옆
  let tries = 0;
  const want = Math.min(24, Math.round((w * h) / 520)); // 넓은 지역일수록 무리가 많음
  while (spawns.length < want && tries++ < 5000) {
    const x = cx - cw / 2 + 6 + r() * (cw - 12), y = gate.y + 4 + r() * (h - gate.y - 12);
    const d = distToPath(path, x, y);
    if (d < 3 || d > 13) continue;
    if (spawns.some((s) => Math.hypot(s.x - x, s.y - y) < 9)) continue;
    spawns.push({ x, y });
  }
  const theme = D.THEMES[z.theme];
  const warp = { x: cx + 4, y: h - 8 };
  const edge = theme.prop.filter((k) => PROP_R[k] >= 0.8);
  // 테두리: 빽빽한 큰 소품 (그림일 뿐, 맵 끝은 원래 막혀 있음)
  for (let i = 0; i < (w + h) * 1.3; i++) {
    const side = i % 4, t = r();
    const x = side < 2 ? t * w : (side === 2 ? r() * 1.8 : w - r() * 1.8);
    const y = side >= 2 ? t * h : (side === 0 ? r() * 1.8 : h - r() * 1.8);
    if (Math.abs(x - cx) < 3.5 && (y < 4 || y > h - 4)) continue;
    props.push({ k: edge[Math.floor(r() * edge.length)], x, y, r: 0, s: 1 + r() * 0.7, rot: r() * 6 });
  }
  // 보스 방 벽: 끊김 없이 막힘 (문은 차원문으로)
  const wallK = { cave: 'crystal', snow: 'icerock', dream: 'crystal', volcano: 'stalag', sky: 'crystal', swamp: 'pillar', deep: 'crystal', abyss: 'crystal', aurora: 'icerock', nebula: 'crystal', bone: 'stalag', beach: 'rock' }[z.theme] || 'pillar';
  for (let x = 0.6; x < w; x += 1.25) props.push({ k: wallK, x, y: wallY + (r() - 0.5) * 0.3, r: 0.85, s: 1.05 + r() * 0.2, rot: r() * 6 });
  // 사냥터 안쪽: 길을 막지 않는 장식만 (풀·꽃·덤불 등)
  const deco = theme.prop.filter((k) => !PROP_R[k]);
  const area = w * (h - wallY);
  for (let i = 0; i < area / 12 && deco.length; i++) {
    const k = deco[Math.floor(r() * deco.length)];
    const x = 3 + r() * (w - 6), y = wallY + 2 + r() * (h - wallY - 5);
    if (k === 'lava' && r() < 0.8) continue; // 용암·늪 웅덩이는 드문드문
    if (distToPath(path, x, y) < 1.2) continue;
    props.push({ k, x, y, r: 0, s: 0.8 + r() * 0.6, rot: r() * 6 });
  }
  // 양옆 가장자리에만 큰 소품 몇 개 (지나다니는 데 방해되지 않게)
  for (let i = 0; i < h / 3; i++) {
    const k = edge[Math.floor(r() * edge.length)];
    const left = r() < 0.5, x = left ? 2.5 + r() * 2.5 : w - 2.5 - r() * 2.5, y = wallY + 3 + r() * (h - wallY - 6);
    if (Math.hypot(x - warp.x, y - warp.y) < 4 || spawns.some((s) => Math.hypot(s.x - x, s.y - y) < 4) || distToPath(path, x, y) < 3.5) continue;
    const s = 0.8 + r() * 0.5;
    props.push({ k, x, y, r: (PROP_R[k] || 0) * s, s, rot: r() * 6 });
  }
  // 보스 방 안 장식: 둘레 기둥 (그림만)
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    props.push({ k: wallK, x: arena.x + Math.cos(a) * (arena.r + 0.6), y: arena.y + Math.sin(a) * (arena.r + 0.6), r: 0, s: 1.1, rot: a });
  }
  // 즐길거리: 보물상자 · 축복의 제단 · 별조각 광맥 (길에서 조금 떨어진 곳)
  const spots = (n, dmin, dmax, gap) => {
    const out = []; let t = 0;
    while (out.length < n && t++ < 4000) {
      const x = 5 + r() * (w - 10), y = wallY + 5 + r() * (h - wallY - 12);
      const d = distToPath(path, x, y);
      if (d < dmin || d > dmax) continue;
      if ([...out, ...spawns, warp].some((q) => Math.hypot(q.x - x, q.y - y) < gap)) continue;
      if (props.some((q) => q.r && Math.hypot(q.x - x, q.y - y) < q.r + 1.6)) continue;
      out.push({ x, y });
    }
    return out;
  };
  const area2 = (w * h) / 7000;
  const chests = spots(Math.round(3 + area2 * 2), 4, 16, 7).map((q, i) => ({ id: 'c' + i, ...q }));
  const SHR = ['atk', 'spd', 'exp', 'luck'];
  const shrines = spots(2, 2.5, 7, 12).map((q, i) => ({ id: 's' + i, k: SHR[(z.id + i) % SHR.length], ...q }));
  const nodes = spots(Math.round(4 + area2 * 2), 3, 18, 6).map((q, i) => ({ id: 'n' + i, ...q }));
  // 채집터: 양옆 들판, 몬스터 무리에서 멀리
  const mx0 = cx - cw / 2 - 1, mx1 = cx + cw / 2 + 1;
  const gathers = []; let gt = 0;
  const GK = ['herb', 'ore', 'fish', 'wood'];
  const gWant = Math.round(((w - cw) * (h - wallY)) / 85);
  while (gathers.length < gWant && gt++ < 6000) {
    const left = r() < 0.5, x = left ? 4 + r() * (mx0 - 7) : mx1 + 3 + r() * (w - mx1 - 7), y = wallY + 6 + r() * (h - wallY - 12);
    if (spawns.some((q) => Math.hypot(q.x - x, q.y - y) < 12) || gathers.some((q) => Math.hypot(q.x - x, q.y - y) < 4)) continue;
    if (props.some((q) => q.r && Math.hypot(q.x - x, q.y - y) < q.r + 1.5)) continue;
    gathers.push({ id: 'g' + gathers.length, k: GK[Math.floor(r() * 4)], x, y });
  }
  const bossName = D.MOBS[z.boss].name;
  return {
    id: z.id, name: z.name, theme: z.theme, w, h, path, props, spawns, arena, wallY, chests, shrines, nodes, gathers, meadow: [mx0, mx1],
    portals: [
      { id: 'back', x: cx, y: h - 2.2, to: z.id - 1, label: D.ZONES[z.id - 1].name },
      { id: 'boss', x: gate.x, y: gate.y, to: z.id, label: `보스 던전 · ${bossName}`, dungeon: true },
      { id: 'leave', x: cx, y: wallY - 2.4, to: z.id, label: '사냥터로 나가기' },
      ...(z.id < D.ZONES.length - 1 ? [{ id: 'next', x: cx, y: 2.6, to: z.id + 1, label: D.ZONES[z.id + 1].name }] : []),
    ],
    arrive: { start: [cx, h - 6], fromNext: [cx + 3, 5.5], boss: [cx, wallY - 5], gate: [cx, gate.y + 3] },
    warp,
  };
}

const MAPS = D.ZONES.map((z) => (z.town ? buildTown(z) : buildField(z)));

module.exports = { MAPS, rng, distToPath, PROP_R };
