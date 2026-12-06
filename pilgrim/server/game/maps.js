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
  const r = rng(777);
  const props = [];
  const cx = w / 2;
  // 집 네 채 + 분수 + 가로등 + 나무 울타리
  for (const [x, y, rot, col] of [[8, 9, 0.2, '#d86848'], [36, 9, -0.2, '#5878b8'], [8, 31, 0.1, '#68a058'], [36, 31, -0.1, '#c89838']]) props.push({ k: 'house', x, y, r: PROP_R.house, s: 1, rot, c: col });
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
    if (Math.abs(x - cx) < 4 && y < 5) continue; // 북쪽 출구
    props.push({ k: r() < 0.7 ? 'tree' : 'bush', x, y, r: 0, s: 0.9 + r() * 0.6, rot: r() * 6 });
  }
  for (let i = 0; i < 40; i++) props.push({ k: 'flower', x: 3 + r() * (w - 6), y: 3 + r() * (h - 6), r: 0, s: 0.8 + r() * 0.5, rot: r() * 6 });
  const path = [[cx, h - 1], [cx, 19], [cx, 1]];
  return {
    id: z.id, name: z.name, town: true, theme: z.theme, w, h, path, props,
    side: [[13, 19, 31, 19]], // 동서로 난 작은 길 (그림용)
    spawns: [], arena: null,
    portals: [{ id: 'next', x: cx, y: 2.5, to: 1, label: D.ZONES[1].name }],
    arrive: { start: [cx, 30], fromNext: [cx, 6] },
    warp: null,
  };
}

function buildField(z) {
  const [w, h] = z.size;
  const r = rng(1000 + z.id * 97);
  const cx = w / 2;
  const arena = { x: cx, y: 15, r: 10 };
  // 구불구불한 길: 입구(아래) → 보스 제단(위)
  const path = [[cx, h - 1]];
  const steps = 6;
  for (let i = 1; i < steps; i++) {
    const y = h - 4 - (i / steps) * (h - 4 - (arena.y + arena.r));
    path.push([cx + (r() - 0.5) * w * 0.55, y]);
  }
  path.push([cx, arena.y + arena.r - 1], [cx, arena.y], [cx, 1]);

  const props = [];
  const spawns = [];
  // 몬스터 무리 자리: 길 옆
  let tries = 0;
  while (spawns.length < 11 && tries++ < 2000) {
    const x = 6 + r() * (w - 12), y = arena.y + arena.r + 5 + r() * (h - arena.y - arena.r - 14);
    const d = distToPath(path, x, y);
    if (d < 3 || d > 13) continue;
    if (spawns.some((s) => Math.hypot(s.x - x, s.y - y) < 9)) continue;
    spawns.push({ x, y });
  }
  const theme = D.THEMES[z.theme];
  const warp = { x: cx + 4, y: h - 8 };
  const blocked = (x, y, rad) => x < 2
    || Math.hypot(x - warp.x, y - warp.y) < 2.5 + rad || y < 2 || x > w - 2 || y > h - 2
    || distToPath(path, x, y) < 2.6 + rad
    || Math.hypot(x - arena.x, y - arena.y) < arena.r + 1 + rad
    || spawns.some((s) => Math.hypot(s.x - x, s.y - y) < 3.6 + rad)
    || props.some((p) => p.r && Math.hypot(p.x - x, p.y - y) < p.r + rad + 0.8);
  // 테두리: 빽빽한 큰 소품 (지나갈 수 없는 벽 느낌)
  const edge = theme.prop.filter((k) => PROP_R[k] >= 0.8);
  for (let i = 0; i < (w + h) * 1.3; i++) {
    const side = i % 4, t = r();
    const x = side < 2 ? t * w : (side === 2 ? r() * 1.8 : w - r() * 1.8);
    const y = side >= 2 ? t * h : (side === 0 ? r() * 1.8 : h - r() * 1.8);
    if (Math.abs(x - cx) < 3.5 && (y < 4 || y > h - 4)) continue;
    props.push({ k: edge[Math.floor(r() * edge.length)], x, y, r: 0, s: 1 + r() * 0.7, rot: r() * 6 });
  }
  // 안쪽 소품
  const area = w * h;
  for (let i = 0; i < area / 9; i++) {
    const k = theme.prop[Math.floor(r() * theme.prop.length)];
    const rad = PROP_R[k] || 0;
    const x = 3 + r() * (w - 6), y = 3 + r() * (h - 6);
    if (rad && blocked(x, y, rad)) continue;
    if (!rad && distToPath(path, x, y) < 1.2) continue;
    const s = 0.8 + r() * 0.6;
    props.push({ k, x, y, r: rad * s, s, rot: r() * 6 });
  }
  // 제단 기둥
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    if (Math.abs(Math.sin(a)) > 0.92) continue; // 위·아래 출입구
    props.push({ k: z.theme === 'cave' ? 'crystal' : z.theme === 'snow' ? 'icerock' : 'pillar', x: arena.x + Math.cos(a) * (arena.r + 0.8), y: arena.y + Math.sin(a) * (arena.r + 0.8), r: 0.8, s: 1.1, rot: a });
  }
  return {
    id: z.id, name: z.name, theme: z.theme, w, h, path, props, spawns, arena,
    portals: [
      { id: 'back', x: cx, y: h - 2.2, to: z.id - 1, label: D.ZONES[z.id - 1].name },
      ...(z.id < D.ZONES.length - 1 ? [{ id: 'next', x: cx, y: 2.6, to: z.id + 1, label: D.ZONES[z.id + 1].name }] : []),
    ],
    arrive: { start: [cx, h - 6], fromNext: [cx + 3, 5.5] },
    warp,
  };
}

const MAPS = D.ZONES.map((z) => (z.town ? buildTown(z) : buildField(z)));

module.exports = { MAPS, rng, distToPath, PROP_R };
