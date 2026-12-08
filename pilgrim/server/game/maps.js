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
const PROP_R = { tree: 0.9, pine: 0.8, rock: 1.0, bush: 0, flower: 0, stump: 0.5, pillar: 0.8, ruin: 1.5, grave: 0.45, deadtree: 0.6, crystal: 0.9, stalag: 0.8, lava: 0, fence: 0, snowpine: 0.85, icerock: 1.0, startree: 0.9, house: 3.2, fountain: 2.0, lamp: 0.25, barrel: 0.5, cart: 1.2, well: 1.2, market: 1.9, rack: 0.6, crates: 0.6, tent: 1.5, flag: 0.2, bench: 0.5, flowerbed: 0.9, stall: 1.4, swing: 1.3, slide: 1.2, statue2: 0.9, townhouse: 1.9, wall: 0, tower: 1.6, gate: 0, clocktower: 2.4, bone: 0.7 };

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
  const cx = 22; // 옛 마을 한가운데 (동쪽으로 새 구역이 넓어졌어요)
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
  // 성벽: 테두리를 돌벽이 두르고, 모서리 · 군데군데 망루, 출구엔 성문
  const WI = 1.0; // 벽 안쪽 거리
  const gates = [[cx, WI, 0], ...(second ? [[cx, h - WI, Math.PI]] : [])];
  const nearGate = (x, y) => gates.some(([gx, gy]) => Math.hypot(gx - x, gy - y) < 4.2);
  for (const [ax, ay, bx, by] of [[WI, WI, w - WI, WI], [WI, h - WI, w - WI, h - WI], [WI, WI, WI, h - WI], [w - WI, WI, w - WI, h - WI]]) {
    const horiz = ay === by, len = horiz ? bx - ax : by - ay, n = Math.round(len / 4);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) * (len / n), x = horiz ? ax + t : ax, y = horiz ? ay : ay + t;
      if (nearGate(x, y)) continue;
      props.push({ k: 'wall', x, y, r: 0, s: 1, rot: horiz ? 0 : Math.PI / 2, L: len / n });
    }
    for (let t = 0; t <= len + 0.1; t += len / Math.max(1, Math.round(len / 26))) {
      const x = horiz ? ax + t : ax, y = horiz ? ay : ay + t;
      if (!nearGate(x, y)) props.push({ k: 'tower', x, y, r: 0, s: 1, rot: 0 });
    }
  }
  for (const [x, y, rot] of gates) props.push({ k: 'gate', x, y, r: 0, s: 1, rot });
  // ── 동쪽 새 구역: 장터 거리 · 놀이터 · 연못 공원 · 꽃 정원 · 주택가 ──
  const play = { x: 60, y: 30, r: 6.5 }; // 놀이터 (별똥별 받기 무대)
  const pond = { x: 71, y: 10, r: 3.6 };
  const stallCols = ['#ff8a8a', '#ffd060', '#80c8ff', '#a0e080', '#e0a0ff', '#ffb070'];
  [[45, 15.5, 0], [50, 15.5, 0], [45, 23, Math.PI], [50, 23, Math.PI], [66, 15.5, 0], [74, 23, Math.PI]].forEach(([x, y, rot], i) => props.push({ k: 'stall', x, y, r: PROP_R.stall, s: 1, rot, c: stallCols[(i + z.id) % stallCols.length] }));
  for (const [x, y, rot, col] of [[48, 7, 0.15, roofs[1]], [48, 37, -0.1, roofs[0]], [74, 36, 0.2, roofs[3]], [76, 27, -Math.PI / 2, roofs[2]]]) props.push({ k: 'house', x, y, r: PROP_R.house, s: 1, rot, c: col });
  // 놀이터 둘레: 깃발 · 그네 · 미끄럼틀 · 벤치 (북쪽은 입구라 비워 둠)
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; if (Math.sin(a) < -0.8) continue; props.push({ k: 'flag', x: play.x + Math.cos(a) * (play.r + 1.2), y: play.y + Math.sin(a) * (play.r + 1.2), r: PROP_R.flag, s: 1, rot: a, c: stallCols[i % stallCols.length] }); }
  props.push({ k: 'swing', x: 70, y: 31, r: PROP_R.swing, s: 1, rot: Math.PI / 2 }, { k: 'slide', x: 50.5, y: 30.5, r: PROP_R.slide, s: 1, rot: 0 });
  for (const [x, y, rot] of [[56, 39.5, 0], [64, 39.5, 0], [66.2, 8, Math.PI / 2], [75.8, 8, -Math.PI / 2], [71, 15.2, Math.PI]]) props.push({ k: 'bench', x, y, r: PROP_R.bench, s: 1, rot });
  // 꽃 정원 · 연못가 나무 · 가로등
  for (const [x, y] of [[54, 8], [54, 12.5], [64.5, 7], [52, 26], [68, 26]]) props.push({ k: 'flowerbed', x, y, r: PROP_R.flowerbed, s: 1, rot: 0, c: stallCols[(x + y) % stallCols.length] });
  props.push({ k: 'statue2', x: 56, y: 10.2, r: PROP_R.statue2, s: 1, rot: 0 });
  for (const [x, y] of [[66, 4.5], [76.5, 13], [76, 4.5], [41, 40], [52, 41]]) props.push({ k: 'tree', x, y, r: PROP_R.tree, s: 1 + r() * 0.3, rot: r() * 6 });
  for (const [x, y] of [[44, 16.8], [52, 21.2], [58, 16.8], [68, 21.2], [76, 16.8], [57.8, 6], [62.2, 21.5], [57.8, 40.5]]) props.push({ k: 'lamp', x, y, r: PROP_R.lamp, s: 1, rot: 0 });
  for (const [k, x, y, rot] of [['barrel', 53, 16.5, 0], ['crates', 41.5, 24.5, 0.3], ['cart', 72, 26.5, 1.2], ['well', 50.5, 36, 0], ['barrel', 78, 21, 0], ['crates', 42, 32, 0.8], ['tent', 69, 39.5, -0.4]]) props.push({ k, x, y, r: PROP_R[k], s: 1, rot });
  for (let i = 0; i < 70; i++) {
    const x = 3 + r() * (w - 6), y = 3 + r() * (h - 6);
    if (Math.hypot(x - play.x, y - play.y) < play.r + 1 || Math.hypot(x - pond.x, y - pond.y) < pond.r + 0.8) continue;
    props.push({ k: 'flower', x, y, r: 0, s: 0.8 + r() * 0.5, rot: r() * 6 });
  }
  // ── 도시처럼: 남쪽 · 동쪽으로 넓어진 큰길과 구역들 ──
  // 큰길: 동서 y=19 · 50 · 68, 남북 x=22(본길) · 44 · 60 · 88 · 106
  const streets = [[13, 19, w - 2, 19], [3, 50, w - 3, 50], [44, 68, w - 3, 68], [44, 19, 44, h - 3], [60, 4, 60, 23], [60, 37, 60, h - 3], [88, 4, 88, h - 3], [106, 4, 106, 50], [60, 10, 66, 10]];
  // 주택가: 순례자마다 집 한 채 (벽만 있고 지붕은 없는 아늑한 방 · 가구를 놓아 꾸며요) — 문은 큰길 쪽
  const plots = [
    [5, 53.5, 18.5, 64.5, 'E'], [5, 66.5, 18.5, 77.5, 'E'], [25.5, 53.5, 39, 64.5, 'W'], [25.5, 66.5, 39, 77.5, 'W'],
    [91.5, 53.5, 104, 64.5, 'W'], [91.5, 66.5, 104, 77.5, 'W'], [108.5, 53.5, 117.5, 64.5, 'W'], [108.5, 66.5, 117.5, 77.5, 'W'],
  ].map(([x0, y0, x1, y1, door], i) => ({ i, x0, y0, x1, y1, door, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }));
  const HOUSE_COL = ['#f4e4c8', '#e0ecf4', '#ffe0d0', '#e8f4e0', '#f0e0f8', '#fff4d0', '#e0f0f0', '#f8e8e0'];
  for (const pl of plots) {
    props.push({ k: 'cottage', x: pl.cx, y: pl.cy, r: 0, s: 1, rot: 0, W: pl.x1 - pl.x0, H: pl.y1 - pl.y0, door: pl.door, c: HOUSE_COL[pl.i % HOUSE_COL.length], i: pl.i });
    // 벽 충돌 (보이지 않는 기둥) — 문 자리 3칸은 비움
    const doorAt = { E: [pl.x1, pl.cy], W: [pl.x0, pl.cy], N: [pl.cx, pl.y0], S: [pl.cx, pl.y1] }[pl.door];
    const edge = (ax, ay, bx, by) => { const L = Math.hypot(bx - ax, by - ay), n = Math.ceil(L / 0.8); for (let k = 0; k <= n; k++) { const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n; if (Math.hypot(x - doorAt[0], y - doorAt[1]) < 1.6) continue; props.push({ k: 'hpost', x, y, r: 0.42, s: 1, rot: 0 }); } };
    edge(pl.x0, pl.y0, pl.x1, pl.y0); edge(pl.x0, pl.y1, pl.x1, pl.y1); edge(pl.x0, pl.y0, pl.x0, pl.y1); edge(pl.x1, pl.y0, pl.x1, pl.y1);
  }
  const inPlot = (x, y, pad) => plots.some((pl) => x > pl.x0 - pad && x < pl.x1 + pad && y > pl.y0 - pad && y < pl.y1 + pad);
  const plaza = { x: 60, y: 59, r: 7.5 }; // 중앙 광장
  const pond2 = { x: 97, y: 31, r: 4.2 }; // 동쪽 공원 호수
  const park = { x: 97, y: 34, r: 11 };
  const onStreet = (x, y, pad) => Math.abs(x - cx) < pad || streets.some(([ax, ay, bx, by]) => (ay === by ? Math.abs(y - ay) < pad && x > Math.min(ax, bx) - pad && x < Math.max(ax, bx) + pad : Math.abs(x - ax) < pad && y > Math.min(ay, by) - pad && y < Math.max(ay, by) + pad));
  const npcNear = (x, y, d) => D.NPCS.some((n) => n.z === z.id && Math.hypot(n.x - x, n.y - y) < d);
  const free = (x, y, rad) => x > rad + 2 && y > rad + 2 && x < w - rad - 2 && y < h - rad - 2 && !onStreet(x, y, rad + 1.6) && !npcNear(x, y, rad + 2.5)
    && !props.some((q) => q.r > 0 && Math.hypot(q.x - x, q.y - y) < q.r + rad + 0.8)
    && Math.hypot(x - play.x, y - play.y) > play.r + rad + 2 && Math.hypot(x - pond.x, y - pond.y) > pond.r + rad + 1.5
    && Math.hypot(x - plaza.x, y - plaza.y) > plaza.r + rad + 1.5 && Math.hypot(x - park.x, y - park.y) > park.r + rad
    && !(x < 44 && y < 44 && !(y > 40)) && Math.hypot(x - cx, y - 3) > 6 // 옛 마을 안쪽은 그대로
    && !inPlot(x, y, rad + 1.6);
  // 중앙 광장: 큰 분수 · 둘레 노점 · 가로등 · 벤치
  props.push({ k: 'fountain', x: plaza.x, y: plaza.y, r: PROP_R.fountain * 1.4, s: 1.4, rot: 0 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8, x = plaza.x + Math.cos(a) * (plaza.r + 1.6), y = plaza.y + Math.sin(a) * (plaza.r + 1.6);
    if (i % 2) props.push({ k: 'stall', x, y, r: PROP_R.stall, s: 1, rot: -a - Math.PI / 2 + Math.PI, c: stallCols[(i + 2) % stallCols.length] });
    else props.push({ k: 'lamp', x, y, r: PROP_R.lamp, s: 1, rot: 0 });
  }
  for (const [dx, dy, rot] of [[-4, -4.6, 0], [4, -4.6, 0], [-4, 4.6, Math.PI], [4, 4.6, Math.PI]]) props.push({ k: 'bench', x: plaza.x + dx, y: plaza.y + dy, r: PROP_R.bench, s: 1, rot });
  // 동쪽 공원: 호수 · 숲 · 벤치 · 꽃밭
  for (let i = 0; i < 16; i++) { const a = r() * Math.PI * 2, d = pond2.r + 2.5 + r() * 4.5, x = park.x + Math.cos(a) * d, y = pond2.y + Math.sin(a) * d; if (Math.abs(x - 88) < 2.5 || Math.abs(x - 106) < 2.5 || Math.abs(y - 19) < 2.5) continue; props.push({ k: r() < 0.75 ? 'tree' : 'bush', x, y, r: PROP_R.tree * 0.8, s: 1 + r() * 0.4, rot: r() * 6 }); }
  for (const [x, y, rot] of [[pond2.x - 5.2, pond2.y, Math.PI / 2], [pond2.x + 5.2, pond2.y, -Math.PI / 2], [pond2.x, pond2.y + 5.4, Math.PI]]) props.push({ k: 'bench', x, y, r: PROP_R.bench, s: 1, rot });
  for (const [x, y] of [[92, 42], [102, 42], [97, 44]]) props.push({ k: 'flowerbed', x, y, r: PROP_R.flowerbed, s: 1, rot: 0, c: stallCols[(x + y) % stallCols.length] });
  // 동쪽 장터 거리 (y=19 큰길 양옆으로 노점이 늘어섬)
  for (let x = 84; x < w - 4; x += 5.5) { if (Math.abs(x - 88) < 3 || Math.abs(x - 106) < 3) continue; for (const [dy, rot] of [[-3.6, 0], [3.6, Math.PI]]) if (free(x, 19 + dy, 1.4)) props.push({ k: 'stall', x, y: 19 + dy, r: PROP_R.stall, s: 1, rot, c: stallCols[Math.floor(r() * stallCols.length)] }); }
  // 큰길 가로등 · 가로수
  for (const [ax, ay, bx, by] of streets) {
    const horiz = ay === by, len = Math.abs(horiz ? bx - ax : by - ay);
    for (let t = 4; t < len - 2; t += 8) {
      const x = horiz ? Math.min(ax, bx) + t : ax, y = horiz ? ay : Math.min(ay, by) + t;
      const [lx, ly] = horiz ? [x, y - 2.2] : [x + 2.2, y];
      if (free(lx, ly, 0.3)) props.push({ k: 'lamp', x: lx, y: ly, r: PROP_R.lamp, s: 1, rot: 0 });
      const [tx, ty] = horiz ? [x + 4, y + 2.6] : [x - 2.6, y + 4];
      if (free(tx, ty, 0.8)) props.push({ k: 'tree', x: tx, y: ty, r: 0.6, s: 0.8 + r() * 0.3, rot: r() * 6 });
    }
  }
  // 시계탑 (광장 동쪽)
  props.push({ k: 'clocktower', x: plaza.x + 13, y: plaza.y, r: PROP_R.clocktower, s: 1, rot: -Math.PI / 2 });
  // 도시 거리: 큰길 양옆으로 2~3층 집 · 가게가 벽을 맞대고 줄지어 (정면은 길 쪽)
  const PAL = {
    0: { wall: ['#f4e4c8', '#f0d0b0', '#e8dcc8', '#f8ecd8', '#e8c8a8'], roof: ['#c85840', '#b86040', '#d87050', '#a85848'] },
    8: { wall: ['#f4f4f0', '#e0ecf4', '#f0ece0', '#d8e4f0'], roof: ['#4870b0', '#3a5a98', '#5888c8', '#406090'] },
    14: { wall: ['#fff0e0', '#ffe0d0', '#e0f4f0', '#fff8e8'], roof: ['#e07060', '#40a8a0', '#f09070', '#3890a0'] },
    20: { wall: ['#ffffff', '#f4f0ff', '#fff8e8', '#eef4ff'], roof: ['#d8b048', '#8878d0', '#c0a040', '#7088d0'] },
  }[z.id] || { wall: ['#f0e8d8'], roof: ['#c06048'] };
  const signs = ['🍞', '🧀', '🍷', '📚', '🧵', '🕯', '🍎', '🎩', '💐', '🔨', '🧪', '🍰'];
  for (const [ax, ay, bx, by] of [...streets, [cx, 44, cx, h - 2]]) {
    const horiz = ay === by, len = Math.abs(horiz ? bx - ax : by - ay);
    for (let t = 2.5; t < len - 2; t += 3.7) {
      for (const sd of [-1, 1]) {
        const x = horiz ? Math.min(ax, bx) + t : ax + sd * 5.3, y = horiz ? ay + sd * 5.3 : Math.min(ay, by) + t;
        if (!free(x, y, 1.9)) continue;
        const rot = horiz ? (sd < 0 ? 0 : Math.PI) : (sd < 0 ? Math.PI / 2 : -Math.PI / 2);
        const shop = r() < 0.28;
        props.push({ k: 'townhouse', x, y, r: PROP_R.townhouse, s: 1, rot, c: PAL.wall[Math.floor(r() * PAL.wall.length)], rc: PAL.roof[Math.floor(r() * PAL.roof.length)], f: 2 + (r() < 0.4 ? 1 : 0), shop: shop ? 1 : 0, sc: stallCols[Math.floor(r() * stallCols.length)], sg: shop ? signs[Math.floor(r() * signs.length)] : 0 });
      }
    }
  }
  // 초록 쉼터: 공원 · 놀이터 둘레 · 연못가 · 꽃 정원 · 옛 마을 (풀밭과 꽃은 여기에만)
  const greens = [{ x: park.x, y: park.y, r: park.r + 2 }, { x: play.x, y: play.y, r: play.r + 4 }, { x: pond.x, y: pond.y, r: pond.r + 4 }, { x: 57, y: 10, r: 5 }, { x: 22, y: 19, r: 16 }, { x: 22, y: 34, r: 9 }];
  for (let i = 0; i < 140; i++) { const g = greens[i % greens.length], a = r() * 6.28, d = Math.sqrt(r()) * g.r, x = g.x + Math.cos(a) * d, y = g.y + Math.sin(a) * d; if (!free(x, y, 0.9)) continue; props.push({ k: r() < 0.45 ? 'tree' : r() < 0.6 ? 'bush' : 'flower', x, y, r: 0, s: 0.8 + r() * 0.5, rot: r() * 6 }); }
  // 마을 채집: 호숫가 낚시 · 공원 약초 (숙련도 1부터, 그 장의 기본 재료)
  const gathers = [];
  const gfree = (x, y) => !props.some((q) => q.r > 0 && Math.hypot(q.x - x, q.y - y) < q.r + 0.9);
  for (const [P, n] of [[pond2, 6], [pond, 3]]) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.3, x = P.x + Math.cos(a) * (P.r + 0.9), y = P.y + Math.sin(a) * (P.r + 0.9); if (gfree(x, y)) gathers.push({ id: 'tg' + gathers.length, k: 'fish', x, y, rare: 0, need: 1 }); }
  for (let i = 0, t = 0; i < 6 && t < 80; t++) { const a = r() * 6.28, d = pond2.r + 3 + r() * 6, x = park.x + Math.cos(a) * d, y = pond2.y + Math.sin(a) * d; if (!gfree(x, y) || onStreet(x, y, 1.5)) continue; gathers.push({ id: 'tg' + gathers.length, k: i % 3 === 2 ? 'wood' : 'herb', x, y, rare: 0, need: 1 }); i++; }
  const path = [[cx, h - 1], [cx, 19], [cx, 1]];
  // 집 안 · 문 앞에 떨어진 꽃 · 나무 따위는 치움
  for (let i = props.length - 1; i >= 0; i--) { const q = props[i]; if (q.k !== 'cottage' && q.k !== 'hpost' && inPlot(q.x, q.y, (q.r || 0.3) + 0.6)) props.splice(i, 1); }
  return {
    id: z.id, name: z.name, town: true, plots, gathers, theme: z.theme, w, h, path, props,
    side: streets, // 큰길 (그림 · 주민 걷는 길)
    play, plazas: [plaza], greens, paved: true, water: { k: 'lake', circles: [pond, pond2], river: null, seaX: 0 },
    spawns: [], arena: null,
    portals: [{ id: 'next', x: cx, y: 2.5, to: z.id + 1, label: D.ZONES[z.id + 1].name },
      ...(second ? [{ id: 'back', x: cx, y: h - 2.2, to: z.id - 1, label: D.ZONES[z.id - 1].name }] : [])],
    arrive: { start: second ? [cx, h - 6] : [cx, 30], fromNext: [cx, 6] },
    warp: null,
  };
}

// 사냥터 모양: 지역마다 길과 지형이 달라요
//  winding 구불길 · zigzag 지그재그 오르막 · fork 갈림길(가운데 절벽) · ring 고리길(가운데 언덕) · ridges 바위 능선 사이 굽이길 · plaza 가운데 너른 광장
const LAYOUTS = ['winding', 'zigzag', 'fork', 'ring', 'ridges', 'plaza'];
const LAYOUT_SIZE = { winding: [1, 2.1, 1.15], zigzag: [1.1, 1.8, 1.3], fork: [1.15, 1.9, 1.1], ring: [1.2, 1.8, 1.05], ridges: [1.05, 2.0, 1.25], plaza: [0.95, 2.3, 1.05] };
// 사냥터 순서대로 돌아가며 (이웃한 지역은 언제나 모양이 다름) — 첫 사냥터는 쉬운 구불길
const layoutOf = (z) => z.layout || LAYOUTS[(D.ZONES.filter((x) => !x.town && x.id < z.id).length * 1) % LAYOUTS.length];
function buildField(z) {
  // 가운데는 사냥터(길 · 몬스터), 양옆은 몬스터가 없는 한적한 들판(채집 · 낚시 · 광물)
  const layout = layoutOf(z), [cwm, wm, hm] = LAYOUT_SIZE[layout];
  // 사냥터는 예전보다 가로 · 세로 2배 (넓이 4배) — 펼쳐 보는 맛이 있게
  const FS = 2;
  const cw = Math.round(z.size[0] * cwm * FS), w = Math.round(cw * wm), h = Math.round(z.size[1] * hm * FS);
  const r = rng(1000 + z.id * 97);
  const cx = w / 2;
  // 위쪽은 벽으로 막힌 보스 방(던전), 아래쪽은 사냥터. 보스 방은 문(차원문)으로 들어가요
  // 보스 방: 예전보다 훨씬 넓고 (반지름 17), 보스마다 모양이 달라요
  const AR = D.ARENAS[z.boss] || {};
  const arena = { x: cx, y: 21, r: 17, n: AR.n || '', hz: [] };
  const wallY = arena.y + arena.r + 2.5;
  const gate = { x: cx, y: wallY + 4.5 };
  // 길: 입구(아래) → 보스 던전 문(위). 모양은 지역마다 달라요
  const props = [];
  const routes = []; // 그림용 갈래길 (path 말고 더)
  const theme0 = D.THEMES[z.theme];
  const big = theme0.prop.filter((k) => PROP_R[k] >= 0.8);
  const block = (x, y, s = 1) => { const k = big[Math.floor(r() * big.length)] || 'rock'; props.push({ k, x, y, r: (PROP_R[k] || 0.9) * s, s, rot: r() * 6 }); };
  const yTop = gate.y + 3, yBot = h - 4;
  let path;
  if (layout === 'zigzag') {
    // 좌우로 크게 꺾어 오르는 길 (꺾을 때마다 바위 턱이 길을 나눔)
    path = [[cx, h - 1], [cx, yBot]];
    const n = Math.max(4, Math.round((yBot - yTop) / 16));
    for (let i = 1; i <= n; i++) {
      const y = yBot - (i / (n + 1)) * (yBot - yTop), side = i % 2 ? -1 : 1;
      path.push([cx + side * cw * 0.36, y]);
      // 다음 굽이와 사이를 바위 턱으로 (반대쪽은 열어 둠)
      if (i < n) { const ry = y - (yBot - yTop) / (n + 1) / 2; for (let x = cx - cw * 0.5; x < cx + cw * 0.5; x += 1.6) if ((side < 0 && x > cx - cw * 0.18) || (side > 0 && x < cx + cw * 0.18)) if (Math.abs(x - (cx - side * cw * 0.36)) > 5) block(x, ry + (r() - 0.5) * 0.6, 0.9 + r() * 0.3); }
    }
    path.push([cx, yTop], [cx, gate.y]);
  } else if (layout === 'fork') {
    // 가운데 높은 절벽 덩어리를 두고 두 갈래로 갈라졌다가 다시 만남
    const yS = yBot - (yBot - yTop) * 0.22, yM = yTop + (yBot - yTop) * 0.2, rx = cw * 0.17;
    const midY2 = (yS + yM) / 2, ry = (yS - yM) / 2 - 3;
    for (let a = 0; a < Math.PI * 2; a += 0.12) for (let k = 0.15; k <= 1; k += 0.28) block(cx + Math.cos(a) * rx * k, midY2 + Math.sin(a) * ry * k, 1 + r() * 0.4);
    const L = [[cx, yS], [cx - rx - 6, yS - 6], [cx - rx - 7, midY2], [cx - rx - 6, yM + 6], [cx, yM]];
    const R = L.map(([x, y]) => [cx + (cx - x), y]);
    path = [[cx, h - 1], [cx + (r() - 0.5) * 6, yBot - 4], ...L, [cx + (r() - 0.5) * 6, yTop + 4], [cx, yTop], [cx, gate.y]];
    routes.push(R);
  } else if (layout === 'ring') {
    // 가운데 언덕(못 지나감)을 빙 도는 고리길
    const ccy = (yBot + yTop) / 2, R0 = Math.min(cw * 0.33, (yBot - yTop) * 0.36);
    for (let a = 0; a < Math.PI * 2; a += 0.1) for (let k = 0; k <= 0.62; k += 0.2) block(cx + Math.cos(a) * R0 * k, ccy + Math.sin(a) * R0 * k, 1.1 + r() * 0.4);
    const ringPt = (a) => [cx + Math.cos(a) * (R0 + 4.5), ccy + Math.sin(a) * (R0 + 4.5)];
    const left = [], right = [];
    for (let a = Math.PI / 2; a <= Math.PI * 1.5 + 0.01; a += Math.PI / 10) left.push(ringPt(a));
    for (let a = Math.PI / 2; a >= -Math.PI / 2 - 0.01; a -= Math.PI / 10) right.push(ringPt(a));
    path = [[cx, h - 1], [cx, yBot], ...left, [cx, yTop], [cx, gate.y]];
    routes.push(right);
  } else if (layout === 'ridges') {
    // 가로로 길게 뻗은 바위 능선 사이를 굽이굽이 (틈은 왼쪽 · 오른쪽 번갈아)
    const n = 3 + (z.id % 2), gapW = 6;
    path = [[cx, h - 1], [cx, yBot]];
    for (let i = 1; i <= n; i++) {
      const y = yBot - (i / (n + 1)) * (yBot - yTop), side = i % 2 ? -1 : 1, gx = cx + side * cw * 0.32;
      for (let x = 1.5; x < w - 1.5; x += 1.25) if (Math.abs(x - gx) > gapW / 2) block(x, y + Math.sin(x * 0.4) * 0.6, 0.95 + r() * 0.25);
      path.push([gx, y + 5], [gx, y - 5]);
    }
    path.push([cx, yTop], [cx, gate.y]);
  } else if (layout === 'plaza') {
    // 가운데 너른 돌 광장 (둘레에 기둥) — 몬스터가 사방에서
    const ccy = (yBot + yTop) / 2, R0 = Math.min(cw * 0.3, 18);
    path = [[cx, h - 1], [cx + (r() - 0.5) * 8, ccy + R0 + 6], [cx, ccy + R0], [cx, ccy - R0], [cx + (r() - 0.5) * 8, ccy - R0 - 6], [cx, yTop], [cx, gate.y]];
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) if (Math.abs(Math.sin(a)) < 0.92) props.push({ k: 'pillar', x: cx + Math.cos(a) * R0, y: ccy + Math.sin(a) * R0, r: PROP_R.pillar, s: 1.1, rot: a });
    routes.push([[cx - R0 * 0.7, ccy], [cx + R0 * 0.7, ccy]]);
  } else {
    path = [[cx, h - 1]];
    const steps = Math.max(6, Math.round(h / 14));
    for (let i = 1; i < steps; i++) {
      const y = h - 4 - (i / steps) * (h - 4 - (gate.y + 3));
      path.push([cx + (r() - 0.5) * cw * 0.55, y]);
    }
    path.push([cx, gate.y + 2], [cx, gate.y]);
  }
  // 길 위에 놓인 바위는 치움 (길은 언제나 지나갈 수 있게)
  const dRoute = (x, y) => Math.min(distToPath(path, x, y), ...routes.map((q) => distToPath(q, x, y)));
  for (let i = props.length - 1; i >= 0; i--) if (dRoute(props[i].x, props[i].y) < props[i].r + 1.6) props.splice(i, 1);
  const blockedHere = (x, y, pad) => props.some((q) => q.r && Math.hypot(q.x - x, q.y - y) < q.r + pad);
  const spawns = [];
  // 몬스터 무리 자리: 길 옆
  let tries = 0;
  const want = Math.min(72, Math.round((cw * h) / 300)); // 넓은 지역일수록 무리가 많음
  while (spawns.length < want && tries++ < 5000) {
    const x = cx - cw / 2 + 6 + r() * (cw - 12), y = gate.y + 4 + r() * (h - gate.y - 12);
    const d = dRoute(x, y);
    if (d < 3 || d > 24) continue; // 길에서 꽤 떨어진 곳까지 (넓은 들판 구석구석)
    if (blockedHere(x, y, 3)) continue;
    if (spawns.some((s) => Math.hypot(s.x - x, s.y - y) < 10)) continue;
    if (Math.hypot(x - cx, y - (h - 6)) < 15) continue; // 도착 자리는 안전하게
    spawns.push({ x, y });
  }
  const theme = D.THEMES[z.theme];
  const warp = { x: cx + 4, y: h - 8 };
  const edge = theme.prop.filter((k) => PROP_R[k] >= 0.8);
  const edgeQ = [];
  // 테두리: 빽빽한 큰 소품 (그림일 뿐, 맵 끝은 원래 막혀 있음)
  for (let i = 0; i < (w + h) * 1.3; i++) {
    const side = i % 4, t = r();
    const x = side < 2 ? t * w : (side === 2 ? r() * 1.8 : w - r() * 1.8);
    const y = side >= 2 ? t * h : (side === 0 ? r() * 1.8 : h - r() * 1.8);
    if (Math.abs(x - cx) < 3.5 && (y < 4 || y > h - 4)) continue;
    edgeQ.push({ k: edge[Math.floor(r() * edge.length)], x, y, s: 1 + r() * 0.7, rot: r() * 6 });
  }
  // 보스 방 벽: 끊김 없이 막힘 (문은 차원문으로)
  const wallK = { cave: 'crystal', snow: 'icerock', dream: 'crystal', volcano: 'stalag', sky: 'crystal', swamp: 'pillar', deep: 'crystal', abyss: 'crystal', aurora: 'icerock', nebula: 'crystal', bone: 'stalag', beach: 'rock' }[z.theme] || 'pillar';
  // 던전 안쪽 테두리는 그 지역의 바위벽으로 (나무 대신)
  for (const q of edgeQ) props.push({ k: q.y < wallY - 0.5 ? wallK : q.k, x: q.x, y: q.y, r: 0, s: q.y < wallY - 0.5 ? 1.2 + q.s * 0.3 : q.s, rot: q.rot });
  for (let x = 0.6; x < w; x += 1.25) props.push({ k: wallK, x, y: wallY + (r() - 0.5) * 0.3, r: 0.85, s: 1.05 + r() * 0.2, rot: r() * 6 });
  // 사냥터 안쪽: 길을 막지 않는 장식만 (풀·꽃·덤불 등)
  const deco = theme.prop.filter((k) => !PROP_R[k]);
  const area = w * (h - wallY);
  for (let i = 0; i < area / 22 && deco.length; i++) {
    const k = deco[Math.floor(r() * deco.length)];
    const x = 3 + r() * (w - 6), y = wallY + 2 + r() * (h - wallY - 5);
    if (k === 'lava' && r() < 0.8) continue; // 용암·늪 웅덩이는 드문드문
    if (dRoute(x, y) < 1.2) continue;
    props.push({ k, x, y, r: 0, s: 0.8 + r() * 0.6, rot: r() * 6 });
  }
  // 양옆 가장자리에만 큰 소품 몇 개 (지나다니는 데 방해되지 않게)
  for (let i = 0; i < h / 4; i++) {
    const k = edge[Math.floor(r() * edge.length)];
    const left = r() < 0.5, x = left ? 2.5 + r() * 2.5 : w - 2.5 - r() * 2.5, y = wallY + 3 + r() * (h - wallY - 6);
    if (Math.hypot(x - warp.x, y - warp.y) < 4 || spawns.some((s) => Math.hypot(s.x - x, s.y - y) < 4) || dRoute(x, y) < 3.5) continue;
    const s = 0.8 + r() * 0.5;
    props.push({ k, x, y, r: (PROP_R[k] || 0) * s, s, rot: r() * 6 });
  }
  // ───── 보스 던전: 왼쪽 입구 → 몬스터 방 · 퍼즐 방을 차례로 지나 → 가운데 보스 방 ─────
  // 방 사이 벽에는 문이 있고, 방을 정리하거나 퍼즐을 풀면 열려요
  const midY = Math.round(wallY / 2);
  const dEnd = arena.x - arena.r - 3; // 마지막 문 (보스 방 앞)
  const nRooms = Math.max(3, Math.min(5, Math.floor((dEnd - 6) / 17)));
  const roomW = (dEnd - 3) / nRooms;
  const PZ = ['plates', 'order', 'torch', 'rune'];
  const rooms = [], doors = [];
  const wallLine = (x, gap) => { for (let y = 0.8; y < wallY; y += 1.2) if (!gap || Math.abs(y - midY) > 2.6) props.push({ k: wallK, x: x + (r() - 0.5) * 0.2, y, r: 0.8, s: 1.0 + r() * 0.2, rot: r() * 6 }); };
  for (let i = 0; i < nRooms; i++) {
    const x0 = 3 + i * roomW, x1 = x0 + roomW, last = i === nRooms - 1;
    const kind = last ? 'guard' : i % 2 === 0 ? 'mob' : 'puzzle';
    const room = { id: 'r' + i, x0, x1, kind };
    const rx = (x0 + x1) / 2;
    if (kind === 'puzzle') {
      const pz = PZ[(z.id + i) % PZ.length];
      room.pz = pz;
      if (pz === 'plates') room.parts = [[rx - roomW * 0.3, midY - 7], [rx + roomW * 0.3, midY - 7], [rx, midY + 7.5]].map(([x, y], j) => ({ id: `dg_${room.id}_${j}`, x, y }));
      else if (pz === 'order') room.parts = [0, 1, 2, 3].map((j) => { const a = (j / 4) * Math.PI * 2 + Math.PI / 4; return { id: `dg_${room.id}_${j}`, x: rx + Math.cos(a) * roomW * 0.3, y: midY + Math.sin(a) * 7.5 }; });
      else if (pz === 'torch') room.parts = [0, 1, 2, 3, 4].map((j) => { const a = (j / 5) * Math.PI * 2 - Math.PI / 2; return { id: `dg_${room.id}_${j}`, x: rx + Math.cos(a) * roomW * 0.34, y: midY + Math.sin(a) * 8.5 }; });
      else room.parts = [0, 1, 2, 3].flatMap((j) => [{ id: `dg_${room.id}_${j}`, x: x0 + roomW * (0.2 + j * 0.2), y: midY - 6, rune: 1 }, { id: `dg_${room.id}_L${j}`, x: x0 + roomW * (0.2 + j * 0.2), y: midY + 6, lever: j }]);
    } else {
      // 몬스터 무리 (한 번 잡으면 다시 안 나와요)
      const n = kind === 'guard' ? 4 : 6 + Math.min(4, Math.floor(z.id / 6));
      room.mobs = Array.from({ length: n }, (_, j) => ({ x: x0 + 3 + r() * (roomW - 6), y: 4 + r() * (wallY - 8), k: z.mobs[j % z.mobs.length] }));
      if (kind === 'guard') room.guard = { x: rx, y: midY, k: z.mobs[z.mobs.length - 1] };
    }
    rooms.push(room);
    // 방 오른쪽 벽 + 문
    wallLine(x1, true);
    doors.push({ id: 'd' + i, x: x1, y: midY });
  }
  // 보스 방 오른쪽은 막힘 (보스 방이 끝)
  wallLine(arena.x + arena.r + 3, false);
  // 던전 장식: 방마다 횃불 기둥
  for (const rm of rooms) for (const [x, y] of [[rm.x0 + 1.6, 2], [rm.x1 - 1.6, 2], [rm.x0 + 1.6, wallY - 2], [rm.x1 - 1.6, wallY - 2]]) props.push({ k: 'lamp', x, y, r: 0, s: 1, rot: 0 });
  const dungeon = { midY, rooms, doors, entry: [3.8, midY] };
  // 보스 방 안 장식: 둘레 기둥 (그림만)
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    props.push({ k: wallK, x: arena.x + Math.cos(a) * (arena.r + 0.6), y: arena.y + Math.sin(a) * (arena.r + 0.6), r: 0, s: 1.1, rot: a });
  }
  // 보스 방 장애물 · 바닥 위험지대 (보스마다 다름)
  const R = arena.r, entryX = arena.x - R, entryY = midY;
  const place = (pat, n, frac, i) => {
    const d = R * frac;
    switch (pat) {
      case 'ring': { const a = (i / n) * Math.PI * 2 + 0.3; return [arena.x + Math.cos(a) * d, arena.y + Math.sin(a) * d]; }
      case 'arc': { const a = -Math.PI * 0.9 + (i / Math.max(1, n - 1)) * Math.PI * 0.8; return [arena.x + Math.cos(a) * d, arena.y + Math.sin(a) * d]; } // 뒤쪽(위) 반원
      case 'corners': { const a = Math.PI / 4 + (i % 4) * (Math.PI / 2); return [arena.x + Math.cos(a) * d, arena.y + Math.sin(a) * d]; }
      case 'cross': { const arm = i % 4, k = Math.floor(i / 4) + 1, m = Math.ceil(n / 4), a = arm * (Math.PI / 2) + Math.PI / 4 * 0; return [arena.x + Math.cos(a) * d * (k / m), arena.y + Math.sin(a) * d * (k / m)]; }
      case 'rows': { const half = Math.ceil(n / 2), j = i % half, side = i < half ? -1 : 1; return [arena.x - R * 0.7 + (j / Math.max(1, half - 1)) * R * 1.4, arena.y + side * d * 0.75]; }
      case 'pairs': { const half = Math.ceil(n / 2), j = i % half, side = i < half ? -1 : 1; return [arena.x - R * 0.65 + (j / Math.max(1, half - 1)) * R * 1.3, arena.y + side * d * 0.55]; }
      case 'center': return [arena.x, arena.y];
      default: { // scatter
        for (let t = 0; t < 40; t++) { const a = r() * Math.PI * 2, dd = (0.3 + r() * 0.7) * d + 2; const x = arena.x + Math.cos(a) * dd, y = arena.y + Math.sin(a) * dd; if (Math.hypot(x - arena.x, y - arena.y) > 5 && Math.hypot(x - arena.x, y - arena.y) < R - 1.5) return [x, y]; }
        return [arena.x + d, arena.y];
      }
    }
  };
  for (const [k, pat, n, frac, sz] of AR.obs || []) for (let i = 0; i < n; i++) {
    const [x, y] = place(pat, n, frac, i);
    if (Math.hypot(x - entryX, y - entryY) < 5) continue; // 들어오는 길은 비워 둠
    if (Math.hypot(x - arena.x, y - (arena.y + arena.r - 3)) < 4.5) continue; // 나가는 석상 자리도
    if (pat !== 'center' && Math.hypot(x - arena.x, y - arena.y) < 3.5) continue; // 보스 자리도
    const rot = pat === 'pairs' ? (y < arena.y ? 0 : Math.PI) : r() * 6;
    props.push({ k, x, y, r: (PROP_R[k] || 0.8) * sz, s: sz, rot, arena: 1 });
  }
  for (const [k, pat, n, rr] of AR.hz || []) for (let i = 0; i < n; i++) {
    const [x, y] = place(pat, n, pat === 'center' ? 0 : pat === 'ring' ? 0.55 : 0.62, i);
    if (Math.hypot(x - entryX, y - entryY) < 4 + rr) continue;
    if (Math.hypot(x - arena.x, y - (arena.y + arena.r - 1.5)) < 3 + rr) continue;
    arena.hz.push({ k, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, r: rr });
  }
  // 즐길거리: 보물상자 · 축복의 제단 · 별조각 광맥 (길에서 조금 떨어진 곳)
  const spots = (n, dmin, dmax, gap) => {
    const out = []; let t = 0;
    while (out.length < n && t++ < 4000) {
      const x = 5 + r() * (w - 10), y = wallY + 5 + r() * (h - wallY - 12);
      const d = dRoute(x, y);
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
  // 물: 강(한쪽 들판을 구불구불 흐름) · 호수(들판의 둥근 물) · 바다(바깥 가장자리)
  const mx0 = cx - cw / 2 - 1, mx1 = cx + cw / 2 + 1;
  const water = { k: z.water || null, circles: [], river: null, seaX: 0 };
  if (z.water === 'river') {
    const left = r() < 0.5, base = left ? mx0 * 0.45 : mx1 + (w - mx1) * 0.55, pts = [];
    for (let y = wallY + 2; y <= h + 2; y += 6) pts.push([base + Math.sin(y * 0.09 + r() * 0.6) * (w - mx1) * 0.18, y]);
    water.river = pts; water.rw = 2.2;
    // 다리: 강을 따라 몇 군데 (강 건너편 들판에도 갈 수 있게)
    water.bridges = [];
    for (let i = 1; i < pts.length - 1; i += 2) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i + 1]; water.bridges.push({ x: Math.round(pts[i][0] * 10) / 10, y: pts[i][1], a: Math.round(Math.atan2(by - ay, bx - ax) * 100) / 100 }); }
  } else if (z.water === 'lake') {
    for (let i = 0; i < 3; i++) {
      const left = i % 2 === 0, rr = 4 + r() * 3.5;
      water.circles.push({ x: left ? 4 + rr + r() * Math.max(1, mx0 - 8 - rr * 2) : mx1 + 4 + rr + r() * Math.max(1, w - mx1 - 8 - rr * 2), y: wallY + 10 + r() * (h - wallY - 22), r: rr });
    }
  } else if (z.water === 'sea') { water.seaX = Math.round(mx0 * 0.42); water.sy = wallY + 1; }
  const inWater = (x, y, pad = 0) => !onBridge(water, x, y) && !!((water.seaX && x < water.seaX + pad && y > (water.sy || 0) - pad) || water.circles.some((c) => Math.hypot(c.x - x, c.y - y) < c.r + pad) || (water.river && distToPath(water.river, x, y) < water.rw + pad));
  // 물 위의 소품은 치움
  const nearBridge = (x, y, pad) => (water.bridges || []).some((b) => { const dx = x - b.x, dy = y - b.y; return Math.abs(dx * Math.cos(b.a) + dy * Math.sin(b.a)) < 1.3 + pad && Math.abs(-dx * Math.sin(b.a) + dy * Math.cos(b.a)) < water.rw + 3 + pad; });
  for (let i = props.length - 1; i >= 0; i--) if ((props[i].r || props[i].k === 'fence') && nearBridge(props[i].x, props[i].y, props[i].r || 1.5)) props.splice(i, 1);
  for (let i = props.length - 1; i >= 0; i--) if (props[i].y > wallY + 1 && inWater(props[i].x, props[i].y, props[i].r ? props[i].r + 0.6 : props[i].k === 'fence' ? 1.8 : 0.2)) props.splice(i, 1);
  // 채집터: 양옆 들판, 몬스터 무리에서 멀리 (낚시는 물가에서만)
  const gathers = []; let gt = 0;
  const kinds = Object.keys(z.gather || {});
  const land = kinds.filter((k) => k !== 'fish');
  const ok = (x, y) => !spawns.some((q) => Math.hypot(q.x - x, q.y - y) < 12) && !gathers.some((q) => Math.hypot(q.x - x, q.y - y) < 3.6) && !props.some((q) => q.r && Math.hypot(q.x - x, q.y - y) < q.r + 1.5) && x > 2 && x < w - 2 && y > wallY + 4 && y < h - 3;
  const add = (k, x, y, f) => { const rare = r() < 0.22; const mat = z.gather[k][rare ? 1 : 0]; gathers.push({ id: 'g' + gathers.length, k, x, y, rare: rare ? 1 : 0, mat, need: D.MATS[mat].need, ...(f != null ? { f: Math.round(f * 100) / 100 } : {}) }); };
  const gWant = Math.round(((w - cw) * (h - wallY)) / 130);
  while (land.length && gathers.length < gWant && gt++ < 8000) {
    const left = r() < 0.5, x = left ? 4 + r() * (mx0 - 7) : mx1 + 3 + r() * (w - mx1 - 7), y = wallY + 6 + r() * (h - wallY - 12);
    if (inWater(x, y, 1.2) || nearBridge(x, y, 1) || !ok(x, y)) continue;
    add(land[Math.floor(r() * land.length)], x, y);
  }
  // 낚시터: 물가
  if (kinds.includes('fish') && water.k) {
    let ft = 0, nf = 0;
    while (nf < 20 && ft++ < 4000) {
      let x, y, f = 0;
      if (water.seaX) { x = water.seaX + 0.9; y = wallY + 6 + r() * (h - wallY - 12); f = Math.PI; }
      else if (water.circles.length) { const c = water.circles[Math.floor(r() * water.circles.length)], a = r() * Math.PI * 2; x = c.x + Math.cos(a) * (c.r + 0.9); y = c.y + Math.sin(a) * (c.r + 0.9); f = Math.atan2(c.y - y, c.x - x); }
      else { const seg = Math.floor(r() * (water.river.length - 1)), [ax, ay] = water.river[seg], [bx, by] = water.river[seg + 1], t = r(); const px = ax + (bx - ax) * t, py = ay + (by - ay) * t, L = Math.hypot(bx - ax, by - ay) || 1, side = r() < 0.5 ? 1 : -1; x = px + (-(by - ay) / L) * side * (water.rw + 0.9); y = py + ((bx - ax) / L) * side * (water.rw + 0.9); f = Math.atan2(py - y, px - x); }
      if (inWater(x, y, 0.3) || nearBridge(x, y, 1) || !ok(x, y)) continue;
      add('fish', x, y, f); nf++;
    }
  }
  const bossName = D.MOBS[z.boss].name;
  return {
    id: z.id, name: z.name, theme: z.theme, layout, routes, w, h, path, props, spawns, arena, wallY, dungeon, chests, shrines, nodes, gathers, meadow: [mx0, mx1], water,
    portals: [
      { id: 'back', x: cx, y: h - 2.2, to: z.id - 1, label: D.ZONES[z.id - 1].name },
      { id: 'boss', x: gate.x, y: gate.y, to: z.id, label: `보스 던전 · ${bossName}`, dungeon: true },
      { id: 'leave', x: 2.6, y: midY - 4, to: z.id, label: '던전에서 나가기' },
      { id: 'leave2', x: arena.x, y: arena.y + arena.r - 1.5, to: z.id, label: '던전에서 나가기' },
      ...(z.id < D.ZONES.length - 1 ? [{ id: 'next', x: cx, y: 2.6, to: z.id + 1, label: D.ZONES[z.id + 1].name }] : []),
    ],
    arrive: { start: [cx, h - 6], fromNext: [cx + 3, 5.5], boss: [5.5, midY], gate: [cx, gate.y + 3] },
    warp,
  };
}

const MAPS = D.ZONES.map((z) => (z.town ? buildTown(z) : buildField(z)));

/** 물 위인가 (강 · 호수 · 바다) — 걸어서는 못 들어가요 */
/** 다리 위인가 (강을 가로지르는 폭 2.4 · 길이 강폭+2 의 판) */
function onBridge(wt, x, y) {
  return !!(wt.bridges && wt.bridges.some((b) => { const dx = x - b.x, dy = y - b.y, along = Math.abs(dx * Math.cos(b.a) + dy * Math.sin(b.a)), across = Math.abs(-dx * Math.sin(b.a) + dy * Math.cos(b.a)); return along < 1.25 && across < wt.rw + 1.6; }));
}
function inWater(wt, x, y, pad = 0) {
  if (!wt || !wt.k) return false;
  if (onBridge(wt, x, y)) return false;
  return (wt.seaX && x < wt.seaX + pad && y > (wt.sy || 0) - pad) || wt.circles.some((c) => Math.hypot(c.x - x, c.y - y) < c.r + pad) || (wt.river && distToPath(wt.river, x, y) < wt.rw + pad);
}
/** 단단한 소품을 4칸 격자로 나눠 둠 (넓은 맵에서도 부딪힘 검사가 빠르게) */
function propGrid(m) {
  if (m._grid) return m._grid;
  const C = 4, cols = Math.ceil(m.w / C) + 1, cells = new Map();
  for (const p of m.props) {
    if (!p.r) continue;
    const x0 = Math.floor((p.x - p.r - 2.5) / C), x1 = Math.floor((p.x + p.r + 2.5) / C), y0 = Math.floor((p.y - p.r - 2.5) / C), y1 = Math.floor((p.y + p.r + 2.5) / C);
    for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) { const k = gy * cols + gx; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p); }
  }
  Object.defineProperty(m, '_grid', { value: { C, cols, cells }, enumerable: false });
  return m._grid;
}
/** (x, y)에 반지름 r 짜리가 단단한 소품에 닿는가 */
function propHit(m, x, y, r) {
  const G = propGrid(m), list = G.cells.get(Math.floor(y / G.C) * G.cols + Math.floor(x / G.C));
  if (!list) return false;
  for (const p of list) if (Math.hypot(p.x - x, p.y - y) < p.r + r) return true;
  return false;
}
module.exports = { MAPS, rng, distToPath, PROP_R, inWater, LAYOUTS, propHit };
