/* 별빛 순례자 — 3D 월드 (three.js)
 * 쿼터뷰 카메라, 손으로 칠한 듯한 바닥, 툰 셰이딩, 도트(픽셀) 후처리, 스킬 효과.
 * 캐릭터 · 몬스터 · 소품은 CC0 모델(assets/CREDITS.md)을 쓰고,
 * 모델을 불러오기 전이나 실패했을 때는 도형으로 만든 모습으로 그립니다. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPixelatedPass } from 'three/addons/postprocessing/RenderPixelatedPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { A, loadAll, makeHero, heroSpec, makeMob, propModel, propPieces, toon, GRAD, RARITY_COLORS } from './assets.js';
import { animCosmetics, splitKey, applyTheme } from './cosmetics.js';
/** 테마 펫 ('판다~3'): 물들이고 장식 */
function themedPet(k) { const [bk, th] = splitKey(k); const C = buildCutePet(bk); if (C && th && typeof th === 'object') applyTheme(C.inner, th, { size: 1.4 }); return C; }
import { buildCutePet } from './pets.js';

const S = {
  cat: null, renderer: null, scene: null, camera: null, canvas: null, overlay: null, octx: null, dpr: 1,
  zoneId: -1, zoneGroup: null, dyn: null, ground: null, sun: null, hemi: null,
  players: new Map(), mobs: new Map(), projs: new Map(), gzs: new Map(), warns: new Map(), drops: new Map(), npcs: [], portals: [],
  parts: [], rings: [], texts: [], flashes: [], beams: [], fxo: [], hitStop: 0, shake: 0, clock: new THREE.Clock(),
  camTarget: new THREE.Vector3(), zoom: 1, meId: null, local: null, hooks: {}, glows: [],
};
const YAW = 0.62; // 카메라가 바라보는 방향 (쿼터뷰 대각선)
const PITCH = 0.8;
const CAM_DIST = 21;

// ───────── 재료 ─────────
const matCache = new Map();
const lam = (color, o = {}) => {
  const key = color + JSON.stringify(o);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshLambertMaterial({ color, ...o }));
  return matCache.get(key);
};
const VCOL = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,0.65)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const beamTex = (() => {
  const c = document.createElement('canvas'); c.width = 8; c.height = 64;
  const g = c.getContext('2d'); const r = g.createLinearGradient(0, 64, 0, 0);
  r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(0.4, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 8, 64);
  return new THREE.CanvasTexture(c);
})();
const ringTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 30, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,0.18)'); r.addColorStop(0.85, 'rgba(255,255,255,0.45)'); r.addColorStop(0.95, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.beginPath(); g.arc(64, 64, 64, 0, 7); g.fill();
  return new THREE.CanvasTexture(c);
})();
const portalTex = (() => { // 소용돌이 차원문
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,0.95)'); r.addColorStop(0.35, 'rgba(176,160,255,0.85)'); r.addColorStop(0.8, 'rgba(110,80,220,0.75)'); r.addColorStop(1, 'rgba(90,60,200,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 4;
  for (let k = 0; k < 3; k++) { g.beginPath(); for (let i = 0; i < 60; i++) { const a = i * 0.16 + k * 2.09, rr = 6 + i * 0.85; g.lineTo(64 + Math.cos(a) * rr, 64 + Math.sin(a) * rr); } g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const C = (h) => new THREE.Color(h);
const shade = (hex, k) => { const c = C(hex); c.multiplyScalar(k); return '#' + c.getHexString(); };
const mix = (a, b, t) => '#' + C(a).lerp(C(b), t).getHexString();

// ───────── 도형 조합 (정적 소품은 하나로 합침) ─────────
const Cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
const Sph = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
const Ico = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);
const Dod = (r) => new THREE.DodecahedronGeometry(r, 0);
const Oct = (r) => new THREE.OctahedronGeometry(r, 0);
const Box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const Cone = (r, h, n = 8) => new THREE.ConeGeometry(r, h, n);
const Tor = (r, t, a = 6, b = 14, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, a, b, arc);

function colored(geo, color, m) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  if (m) g.applyMatrix4(m);
  const col = C(color), n = g.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}
const M4 = (p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...(typeof s === 'number' ? [s, s, s] : s)));

/** 소품 모양: [지오메트리, 색, 위치, 회전, 크기] 목록 + 빛 (glow) */
function propParts(k, theme, rnd, extra = {}) {
  const P = [], G = [];
  const add = (geo, color, p, r, s) => P.push([geo, color, p, r, s]);
  const leaf = theme === 'canyon' ? '#a8883a' : theme === 'abbey' ? '#6a8858' : theme === 'hill' ? '#88b048' : '#58a040';
  switch (k) {
    case 'tree': {
      const h = 1.6 + rnd() * 0.6;
      add(Cyl(0.18, 0.28, h, 6), '#7a5232', [0, h / 2, 0]);
      const lc = [leaf, shade(leaf, 1.18), shade(leaf, 0.85)];
      add(Ico(1.15, 1), lc[0], [0, h + 0.7, 0], [0, 0, 0], [1, 0.85, 1]);
      add(Ico(0.85, 1), lc[1], [0.45, h + 1.25, 0.25]);
      add(Ico(0.75, 1), lc[2], [-0.5, h + 1.0, -0.3]);
      break;
    }
    case 'pine': case 'snowpine': {
      const snow = k === 'snowpine';
      add(Cyl(0.15, 0.22, 1, 6), '#6a4a2a', [0, 0.5, 0]);
      const c1 = snow ? '#4a7868' : '#3a7850';
      for (let i = 0; i < 3; i++) {
        add(Cone(1.2 - i * 0.3, 1.4, 7), shade(c1, 1 + i * 0.08), [0, 1.3 + i * 0.85, 0]);
        if (snow) add(Cone(0.85 - i * 0.25, 0.6, 7), '#f4f8ff', [0, 1.75 + i * 0.85, 0]);
      }
      break;
    }
    case 'rock': case 'icerock': {
      const c = k === 'icerock' ? '#a8d0e8' : theme === 'canyon' ? '#a86848' : theme === 'cave' ? '#58607a' : theme === 'star' ? '#5a5088' : '#9a9a90';
      add(Dod(0.95), c, [0, 0.45, 0], [rnd(), rnd(), 0], [1.1, 0.75, 1]);
      add(Dod(0.5), shade(c, 1.12), [0.7, 0.25, 0.3], [rnd(), 0, rnd()]);
      if (k === 'icerock') add(Oct(0.4), '#e0f8ff', [-0.3, 0.9, 0.1], [0, 0, 0.3], [0.6, 1.4, 0.6]);
      break;
    }
    case 'bush': add(Ico(0.6, 1), shade(leaf, 1.1), [0, 0.35, 0], 0, [1, 0.7, 1]); add(Ico(0.45, 1), shade(leaf, 0.9), [0.5, 0.25, 0.2], 0, [1, 0.7, 1]); break;
    case 'flower': {
      const cols = ['#f8a0b8', '#fff0a0', '#ffffff', '#c8a0f8', '#f8c070'];
      for (let i = 0; i < 4; i++) { const a = rnd() * 6, d = rnd() * 0.6; add(Sph(0.09, 6, 4), cols[Math.floor(rnd() * cols.length)], [Math.cos(a) * d, 0.15, Math.sin(a) * d]); }
      add(Ico(0.25, 0), shade(leaf, 1.2), [0, 0.06, 0], 0, [1.6, 0.3, 1.6]);
      break;
    }
    case 'stump': add(Cyl(0.45, 0.55, 0.5, 8), '#8a6040', [0, 0.25, 0]); add(Cyl(0.42, 0.42, 0.04, 8), '#d8b080', [0, 0.51, 0]); break;
    case 'bone': { // 커다란 갈비뼈
      for (let i = -1; i <= 1; i++) { add(new THREE.TorusGeometry(1.1 - Math.abs(i) * 0.2, 0.13, 6, 14, Math.PI), i ? '#e8e0cc' : '#f4eedc', [i * 0.55, 0, 0], [0, Math.PI / 2, 0]); }
      add(Cyl(0.16, 0.16, 1.9, 6), '#ddd4bc', [0, 0.12, 0], [0, 0, Math.PI / 2]);
      break;
    }
    case 'hpost': break; // 집 벽 충돌용 (보이지 않음)
    case 'cottage': { // 내 집: 지붕 없는 아늑한 방 (나무 바닥 · 낮은 벽 · 큰길 쪽 문)
      const W = extra.W || 12, H = extra.H || 10, c = extra.c || '#f4e4c8', WH = 1.25, T = 0.28, door = extra.door || 'E', gap = 3.2;
      add(Box(W, 0.1, H), '#d8b888', [0, 0.05, 0]);
      for (let i = 0; i < Math.floor(H / 0.9); i++) add(Box(W - 0.1, 0.012, 0.03), '#b89060', [0, 0.106, -H / 2 + 0.45 + i * 0.9]);
      const wall = (cx, cz, len, alongX) => {
        add(Box(alongX ? len : T, WH, alongX ? T : len), c, [cx, WH / 2 + 0.1, cz]);
        add(Box(alongX ? len + 0.08 : T + 0.12, 0.12, alongX ? T + 0.12 : len + 0.08), shade(c, 0.72), [cx, WH + 0.16, cz]);
        add(Box(alongX ? len + 0.02 : T + 0.04, 0.22, alongX ? T + 0.04 : len + 0.02), shade(c, 0.8), [cx, 0.21, cz]);
      };
      const side = (s, alongX) => { // 한 변: 문이 있으면 둘로 나눔
        const L = alongX ? W : H, pos = alongX ? [0, s * H / 2] : [s * W / 2, 0];
        const isDoor = (door === 'E' && !alongX && s > 0) || (door === 'W' && !alongX && s < 0) || (door === 'N' && alongX && s < 0) || (door === 'S' && alongX && s > 0);
        if (!isDoor) { wall(pos[0], pos[1], L + (alongX ? T : 0), alongX); return; }
        const seg = (L - gap) / 2;
        for (const d of [-1, 1]) { const off = d * (gap / 2 + seg / 2); wall(alongX ? off : pos[0], alongX ? pos[1] : off, seg + (alongX ? T / 2 : 0), alongX); }
        // 문틀 아치 + 매트
        for (const d of [-1, 1]) add(Box(0.32, 2.3, 0.32), shade(c, 0.6), [alongX ? d * gap / 2 : pos[0], 1.15, alongX ? pos[1] : d * gap / 2]);
        add(Box(alongX ? gap + 0.5 : 0.36, 0.26, alongX ? 0.36 : gap + 0.5), '#a86848', [pos[0], 2.35, pos[1]]);
        add(Box(alongX ? 1.6 : 0.9, 0.03, alongX ? 0.9 : 1.6), '#c86858', [pos[0] - (alongX ? 0 : s * 0.8), 0.12, pos[1] - (alongX ? s * 0.8 : 0)]);
      };
      side(-1, true); side(1, true); side(-1, false); side(1, false);
      for (const [x, z] of [[-W / 2, -H / 2], [W / 2, -H / 2], [-W / 2, H / 2], [W / 2, H / 2]]) { add(Box(0.42, WH + 0.5, 0.42), shade(c, 0.66), [x, (WH + 0.5) / 2 + 0.1, z]); add(Sph(0.2, 8, 6), '#f0c870', [x, WH + 0.75, z]); }
      break;
    }
    case 'pillar': {
      const c = theme === 'star' ? '#9888c8' : '#c8c0b0';
      add(Box(0.9, 0.3, 0.9), shade(c, 0.85), [0, 0.15, 0]);
      add(Cyl(0.32, 0.36, 2.6, 8), c, [0, 1.6, 0]);
      add(Box(0.9, 0.3, 0.9), shade(c, 0.9), [0, 3.0, 0]);
      if (theme === 'star') G.push([0, 3.4, 0, '#c8a8ff', 1.4]);
      break;
    }
    case 'ruin': {
      const c = '#b0a898';
      add(Box(2.6, 1.6, 0.6), c, [0, 0.8, 0]); add(Box(1.0, 1.0, 0.6), shade(c, 0.92), [-0.8, 2.0, 0]);
      add(Box(0.6, 0.4, 0.6), shade(c, 0.8), [1.6, 0.2, 0.6], [0, 0.5, 0]);
      break;
    }
    case 'grave': add(Box(0.6, 0.9, 0.18), '#a0a0a8', [0, 0.45, 0]); add(Cyl(0.3, 0.3, 0.18, 10), '#a0a0a8', [0, 0.9, 0], [Math.PI / 2, 0, 0]); add(Box(0.7, 0.08, 1.1), '#6a6050', [0, 0.04, 0.6]); break;
    case 'deadtree': {
      const c = theme === 'canyon' ? '#5a3a28' : '#5a5048';
      add(Cyl(0.12, 0.22, 2.2, 5), c, [0, 1.1, 0]);
      add(Cyl(0.06, 0.1, 1.2, 4), c, [0.35, 1.9, 0], [0, 0, -0.8]);
      add(Cyl(0.05, 0.09, 1.0, 4), c, [-0.3, 1.6, 0.1], [0.3, 0, 0.9]);
      break;
    }
    case 'crystal': {
      const c = theme === 'star' ? '#c8a8ff' : '#78e0ff';
      add(Oct(0.5), c, [0, 0.8, 0], [0, 0, 0.1], [0.7, 2, 0.7]);
      add(Oct(0.3), shade(c, 1.1), [0.45, 0.45, 0.1], [0, 0, -0.5], [0.7, 1.8, 0.7]);
      add(Oct(0.28), shade(c, 0.9), [-0.35, 0.4, 0.2], [0.3, 0, 0.5], [0.7, 1.8, 0.7]);
      G.push([0, 1, 0, c, 2.2]);
      break;
    }
    case 'stalag': { const c = theme === 'canyon' ? '#8a5038' : '#5a5a70'; add(Cone(0.6, 2.4, 6), c, [0, 1.2, 0]); add(Cone(0.35, 1.3, 6), shade(c, 1.1), [0.5, 0.65, 0.2]); break; }
    case 'lava': { // 용암 · 늪 · 물웅덩이 (지역마다 색이 달라요)
      const bog = theme === 'swamp', water = ['beach', 'sunken', 'deep', 'abyss'].includes(theme), gold = theme === 'clock';
      const c = bog ? '#68b050' : water ? '#50c0f0' : gold ? '#ffc060' : '#ff7020', rim = bog ? '#2a3a20' : water ? '#e8dcb0' : gold ? '#6a4828' : '#5a2818';
      add(Cyl(1.1, 1.1, 0.04, 12), c, [0, 0.03, 0], 0, [1, 1, 0.7]); add(Cyl(1.3, 1.3, 0.03, 12), rim, [0, 0.02, 0], 0, [1, 1, 0.75]); G.push([0, 0.3, 0, c, bog || water ? 1.6 : 2.6]); break;
    }
    case 'fence': for (let i = 0; i < 3; i++) add(Box(0.12, 0.8, 0.12), '#a07848', [i * 0.8 - 0.8, 0.4, 0]); add(Box(1.9, 0.1, 0.08), '#b08858', [0, 0.6, 0]); add(Box(1.9, 0.1, 0.08), '#b08858', [0, 0.3, 0]); break;
    case 'startree': {
      add(Cyl(0.15, 0.25, 2, 6), '#3a3058', [0, 1, 0]);
      add(Ico(1.0, 1), '#8868d8', [0, 2.5, 0]); add(Ico(0.7, 1), '#a888f8', [0.4, 3.0, 0.2]);
      G.push([0, 2.7, 0, '#d8c0ff', 3]);
      break;
    }
    case 'house': {
      const wall = '#f0e0c0', roof = extra.c || '#c85840';
      add(Box(4.2, 2.6, 3.6), wall, [0, 1.3, 0]);
      add(Box(4.4, 0.3, 3.8), '#8a6a48', [0, 0.15, 0]);
      const rg = new THREE.CylinderGeometry(0.01, 2.9, 1.8, 4); // 사각뿔 지붕
      add(rg, roof, [0, 3.5, 0], [0, Math.PI / 4, 0], [1.05, 1, 0.92]);
      add(Box(0.9, 1.5, 0.1), '#7a5030', [0, 0.75, 1.82]);
      add(Box(0.7, 0.6, 0.1), '#88c8f0', [1.3, 1.6, 1.82]); add(Box(0.7, 0.6, 0.1), '#88c8f0', [-1.3, 1.6, 1.82]);
      add(Box(0.5, 1.2, 0.5), '#a09080', [1.3, 4.1, -0.6]);
      break;
    }
    case 'fountain': {
      add(Cyl(2.0, 2.2, 0.6, 16), '#c8c0b8', [0, 0.3, 0]);
      add(Cyl(1.75, 1.75, 0.1, 16), '#68b8f0', [0, 0.55, 0]);
      add(Cyl(0.3, 0.4, 1.4, 8), '#d8d0c8', [0, 1.1, 0]);
      add(Cyl(0.8, 0.5, 0.3, 12), '#c8c0b8', [0, 1.8, 0]);
      add(Sph(0.3, 8, 6), '#a8e0ff', [0, 2.1, 0]);
      G.push([0, 2.2, 0, '#a8e8ff', 1.6]);
      break;
    }
    case 'lamp': add(Cyl(0.07, 0.09, 2.4, 6), '#4a4a50', [0, 1.2, 0]); add(Box(0.35, 0.4, 0.35), '#ffe8a0', [0, 2.5, 0]); add(Cone(0.3, 0.25, 4), '#3a3a40', [0, 2.82, 0], [0, Math.PI / 4, 0]); G.push([0, 2.5, 0, '#ffd890', 2]); break;
    case 'barrel': add(Cyl(0.38, 0.38, 0.9, 10), '#a07040', [0, 0.45, 0]); add(Tor(0.39, 0.03, 4, 12), '#5a5050', [0, 0.25, 0], [Math.PI / 2, 0, 0]); add(Tor(0.39, 0.03, 4, 12), '#5a5050', [0, 0.65, 0], [Math.PI / 2, 0, 0]); break;
    case 'cart': add(Box(2.0, 0.5, 1.1), '#a87848', [0, 0.7, 0]); add(Tor(0.35, 0.07, 4, 10), '#5a4030', [0.6, 0.35, 0.6]); add(Tor(0.35, 0.07, 4, 10), '#5a4030', [-0.6, 0.35, 0.6]); add(Box(0.5, 0.4, 0.4), '#e0b048', [0.3, 1.1, 0]); add(Box(0.4, 0.35, 0.4), '#88a848', [-0.4, 1.1, 0.1]); break;
    // ── 넓어진 마을의 새 소품 ──
    case 'stall': { // 알록달록 차양 노점
      const c = extra.c || '#ff8a8a';
      add(Box(2.4, 0.9, 1.1), '#b08058', [0, 0.45, 0]); add(Box(2.5, 0.08, 1.2), '#d8b080', [0, 0.92, 0]);
      for (const x of [-1.1, 1.1]) for (const z of [-0.5, 0.5]) add(Cyl(0.05, 0.05, 2.2, 5), '#7a5232', [x, 1.1, z]);
      for (let i = 0; i < 5; i++) add(Box(0.5, 0.08, 1.5), i % 2 ? '#fff8f0' : c, [-1.0 + i * 0.5, 2.25, 0.1], [0.25, 0, 0]);
      for (let i = 0; i < 5; i++) add(Sph(0.14, 6, 5), ['#ff6060', '#ffd040', '#80d060', '#ffa040', '#c080ff'][(i + 1) % 5], [-0.9 + i * 0.45, 1.05, 0.15]);
      break;
    }
    case 'townhouse': { // 도시 집: 앞면(+z)이 길을 봐요 · 2~3층 · 가게는 차양과 간판
      const W = 3.4, D = 3.2, FH = 2.3, f = extra.f || 2, H = f * FH, c = extra.c || '#f0e8d8', rc = extra.rc || '#c06048', fz = D / 2;
      add(Box(W + 0.12, 0.4, D + 0.12), '#a8a094', [0, 0.2, 0]);
      add(Box(W, H, D), c, [0, 0.4 + H / 2, 0]);
      for (let i = 1; i < f; i++) add(Box(W + 0.06, 0.14, D + 0.06), shade(c, 0.78), [0, 0.4 + i * FH, 0]);
      for (const x of [-W / 2, W / 2]) add(Box(0.16, H, 0.16), shade(c, 0.78), [x, 0.4 + H / 2, fz]);
      const shut = shade(rc, 1.05);
      const win = (x, y, big) => {
        const ww = big ? 1.5 : 0.62, wh = big ? 1.1 : 0.8;
        add(Box(ww + 0.14, wh + 0.14, 0.05), '#fffaf0', [x, y, fz + 0.02]);
        add(Box(ww, wh, 0.06), '#58789a', [x, y, fz + 0.04]);
        add(Box(0.05, wh, 0.07), '#fffaf0', [x, y, fz + 0.05]);
        if (!big) { for (const sd of [-1, 1]) add(Box(0.24, wh + 0.04, 0.05), shut, [x + sd * (ww / 2 + 0.17), y, fz + 0.04]); add(Box(ww + 0.2, 0.16, 0.26), '#8a5a3a', [x, y - wh / 2 - 0.1, fz + 0.13]); for (let k = 0; k < 3; k++) add(Sph(0.1, 5, 4), ['#ff8aa8', '#ffd060', '#ff7060'][k], [x - 0.22 + k * 0.22, y - wh / 2 + 0.03, fz + 0.16]); }
      };
      // 1층: 문 + 창 (가게는 큰 진열창)
      add(Box(0.82, 1.5, 0.08), '#7a4a2a', [extra.shop ? -1.0 : 0, 0.4 + 0.75, fz + 0.04]);
      add(Sph(0.05, 5, 4), '#ffd040', [(extra.shop ? -1.0 : 0) + 0.26, 1.15, fz + 0.1]);
      if (extra.shop) {
        win(0.55, 1.3, true);
        const sc = extra.sc || '#ff8a8a';
        for (let i = 0; i < 6; i++) add(Box(W / 6 + 0.01, 0.07, 1.1), i % 2 ? '#fffaf0' : sc, [-W / 2 + (i + 0.5) * (W / 6), 2.35, fz + 0.5], [0.38, 0, 0]);
        add(Box(0.06, 0.06, 0.7), '#5a3a22', [1.55, 2.0, fz + 0.35]); add(Box(0.62, 0.46, 0.06), sc, [1.55, 1.68, fz + 0.66]); add(Box(0.5, 0.34, 0.07), '#fffaf0', [1.55, 1.68, fz + 0.66]);
      } else { win(-1.1, 1.45); win(1.1, 1.45); }
      for (let i = 1; i < f; i++) { const y = 0.4 + i * FH + FH * 0.5; win(-0.85, y); win(0.85, y); }
      // 박공 지붕 + 굴뚝
      add(Cyl(2.05, 2.05, W + 0.5, 3), rc, [0, 0.4 + H + 0.62, 0], [-Math.PI / 2, 0, Math.PI / 2], [1, 1, 0.62]);
      add(Box(0.45, 1.2, 0.45), '#a87060', [0.95, 0.4 + H + 1.1, -0.55]); add(Box(0.55, 0.12, 0.55), '#7a5040', [0.95, 0.4 + H + 1.72, -0.55]);
      break;
    }
    case 'wall': { // 성벽 한 칸 (길이 L, x 방향)
      const L = extra.L || 4, sc = '#b8b0a0';
      add(Box(L + 0.04, 2.3, 0.9), sc, [0, 1.15, 0]);
      add(Box(L + 0.04, 0.12, 0.94), shade(sc, 0.85), [0, 0.7, 0]);
      add(Box(L + 0.04, 0.16, 1.1), shade(sc, 1.08), [0, 2.36, 0]);
      const n = Math.max(2, Math.round(L / 0.95));
      for (let i = 0; i < n; i += 2) add(Box(L / n, 0.5, 1.0), shade(sc, 1.04), [-L / 2 + (i + 0.5) * (L / n), 2.68, 0]);
      for (let i = 0; i < 3; i++) add(Box(0.5 + rnd() * 0.4, 0.28, 0.04), shade(sc, 0.9), [(rnd() - 0.5) * (L - 1), 0.4 + rnd() * 1.4, 0.46]);
      break;
    }
    case 'tower': case 'gate': {
      const tw = (x, sc = 1) => {
        add(Cyl(1.25 * sc, 1.4 * sc, 4.4, 10), '#b0a898', [x, 2.2, 0]);
        add(Cyl(1.45 * sc, 1.45 * sc, 0.4, 10), '#c4bcac', [x, 4.55, 0]);
        add(Cone(1.6 * sc, 2.2, 10), k === 'gate' ? '#4a68a8' : '#b85040', [x, 5.85, 0]);
        add(Cyl(0.04, 0.04, 1.0, 4), '#e8e0d0', [x, 7.3, 0]); add(Cone(0.25, 0.6, 3), '#ffd040', [x + 0.3, 7.55, 0], [0, 0, -Math.PI / 2], [1, 1, 0.15]);
        for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) add(Box(0.22, 0.5, 0.1), '#3a3a4a', [x + Math.sin(a) * 1.26 * sc, 3.3, Math.cos(a) * 1.26 * sc], [0, a, 0]);
      };
      if (k === 'tower') { tw(0); break; }
      // 성문: 탑 둘 + 아치 (가운데는 지나갈 수 있어요)
      tw(-3.3, 0.9); tw(3.3, 0.9);
      add(Box(4.6, 1.1, 1.2), '#c4bcac', [0, 4.0, 0]);
      add(Tor(2.1, 0.32, 6, 14, Math.PI), '#b0a898', [0, 2.3, 0]);
      for (let i = 0; i < 5; i += 2) add(Box(0.5, 0.45, 1.25), '#c4bcac', [-1.9 + i * 0.95, 4.75, 0]);
      for (const sd of [-1, 1]) add(Box(0.7, 1.5, 0.05), sd < 0 ? '#ff8a8a' : '#8ab0ff', [sd * 1.2, 3.0, 0.65]);
      add(Box(1.4, 0.55, 0.08), '#ffd040', [0, 4.0, 0.62]);
      break;
    }
    case 'clocktower': { // 광장 시계탑 (앞면 +z)
      const c = '#ece0c8';
      add(Box(3.8, 0.6, 3.8), '#a8a094', [0, 0.3, 0]);
      add(Box(3.2, 9, 3.2), c, [0, 4.8, 0]);
      for (const y of [3.3, 6.2]) add(Box(3.3, 0.18, 3.3), shade(c, 0.8), [0, y, 0]);
      for (const [x, z] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) add(Box(0.3, 9, 0.3), shade(c, 0.85), [x, 4.8, z]);
      add(Box(1.1, 1.9, 0.08), '#7a4a2a', [0, 1.55, 1.62]); add(Cyl(0.55, 0.55, 0.08, 10, 1), '#7a4a2a', [0, 2.5, 1.62], [Math.PI / 2, 0, 0]);
      for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const sx = Math.sin(a), sz = Math.cos(a);
        add(Cyl(1.05, 1.05, 0.12, 24), '#fffaf0', [sx * 1.62, 7.4, sz * 1.62], [Math.PI / 2, 0, -a], [1, 1, 1]);
        add(Tor(1.05, 0.09, 5, 20), '#d8b048', [sx * 1.67, 7.4, sz * 1.67], [0, a, 0]);
        add(Box(0.09, 0.75, 0.05), '#303040', [sx * 1.72, 7.7, sz * 1.72], [0, a, 0]);
        add(Box(0.55, 0.08, 0.05), '#303040', [sx * 1.72 + sz * 0.25, 7.4, sz * 1.72 - sx * 0.25], [0, a, 0]);
        add(Box(1.0, 1.1, 0.08), '#3a3a4a', [sx * 1.62, 9.1, sz * 1.62], [0, a, 0]);
      }
      add(Box(3.5, 0.3, 3.5), shade(c, 0.85), [0, 9.4, 0]);
      add(Cone(2.8, 3.4, 4), '#5a6a98', [0, 11.25, 0], [0, Math.PI / 4, 0]);
      add(Sph(0.25, 8, 6), '#ffd040', [0, 13.1, 0]);
      break;
    }
    case 'flag': {
      add(Cyl(0.05, 0.06, 3.0, 5), '#e8e0d0', [0, 1.5, 0]); add(Sph(0.1, 6, 5), '#ffd040', [0, 3.05, 0]);
      add(Cone(0.35, 0.9, 3), extra.c || '#ff8a8a', [0.4, 2.6, 0], [0, 0, -Math.PI / 2], [1, 1, 0.15]);
      break;
    }
    case 'bench': add(Box(1.6, 0.1, 0.5), '#b07848', [0, 0.45, 0]); add(Box(1.6, 0.45, 0.08), '#b07848', [0, 0.75, -0.24]); for (const x of [-0.65, 0.65]) add(Box(0.1, 0.45, 0.45), '#5a4a40', [x, 0.22, 0]); break;
    case 'flowerbed': {
      add(Cyl(0.95, 1.0, 0.35, 10), '#a08068', [0, 0.17, 0]); add(Cyl(0.85, 0.85, 0.06, 10), '#6a4a30', [0, 0.36, 0]);
      const cs = [extra.c || '#ff8aa8', '#fff0a0', '#ffffff', '#c8a0f8'];
      for (let i = 0; i < 12; i++) { const a = i * 2.4, d = 0.2 + (i % 3) * 0.22; add(Sph(0.13, 6, 4), cs[i % cs.length], [Math.cos(a) * d, 0.5 + (i % 2) * 0.08, Math.sin(a) * d]); }
      add(Ico(0.6, 0), shade(leaf, 1.1), [0, 0.42, 0], 0, [1.2, 0.25, 1.2]);
      break;
    }
    case 'swing': {
      for (const z of [-1.3, 1.3]) { add(Cyl(0.07, 0.07, 2.6, 6), '#e07050', [0.5, 1.2, z], [0, 0, 0.2]); add(Cyl(0.07, 0.07, 2.6, 6), '#e07050', [-0.5, 1.2, z], [0, 0, -0.2]); }
      add(Cyl(0.07, 0.07, 2.8, 6), '#f0c040', [0, 2.45, 0], [Math.PI / 2, 0, 0]);
      for (const z of [-0.6, 0.6]) { for (const dz of [-0.22, 0.22]) add(Cyl(0.015, 0.015, 1.7, 4), '#5a5050', [0, 1.6, z + dz]); add(Box(0.35, 0.06, 0.55), z < 0 ? '#60b8ff' : '#ff8ab0', [0, 0.75, z]); }
      break;
    }
    case 'slide': {
      add(Box(0.9, 1.6, 0.9), '#60b8ff', [-0.7, 0.8, 0]); add(Box(1.0, 0.1, 1.0), '#ffd040', [-0.7, 1.65, 0]);
      add(Box(2.2, 0.1, 0.7), '#ff8ab0', [0.55, 0.85, 0], [0, 0, -0.62]);
      for (const z of [-0.36, 0.36]) add(Box(2.2, 0.18, 0.06), '#ff6a98', [0.55, 0.95, z], [0, 0, -0.62]);
      for (let i = 0; i < 4; i++) add(Box(0.5, 0.06, 0.12), '#f0e0d0', [-1.22, 0.3 + i * 0.4, 0], [0, 0, 0]);
      break;
    }
    case 'statue2': { // 꽃 정원 한가운데 작은 별 조각상
      add(Cyl(0.7, 0.8, 0.5, 8), '#d8d0c8', [0, 0.25, 0]); add(Cyl(0.35, 0.45, 1.0, 8), '#e8e0d8', [0, 1.0, 0]);
      add(Oct(0.45), '#ffe890', [0, 1.9, 0], [0, 0.4, 0], [0.8, 1.2, 0.8]); G.push([0, 1.9, 0, '#fff0a0', 2]);
      break;
    }
    default:
  }
  return { P, G };
}

// ───────── 바닥 그림 ─────────
function paintGround(map, theme) {
  const PX = Math.min(14, 3072 / Math.max(map.w, map.h));
  const cw = Math.ceil(map.w * PX), ch = Math.ceil(map.h * PX);
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const g = c.getContext('2d');
  g.fillStyle = theme.ground; g.fillRect(0, 0, cw, ch);
  let seed = map.id * 9301 + 49297;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  // 얼룩 (손으로 칠한 느낌)
  for (let i = 0; i < map.w * map.h / 6; i++) {
    const x = rnd() * cw, y = rnd() * ch, r = (0.8 + rnd() * 3) * PX;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    const col = rnd() < 0.55 ? theme.ground2 : shade(theme.ground, 0.86);
    grd.addColorStop(0, col + 'aa'); grd.addColorStop(1, col + '00');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  // 도시: 바닥 전체에 돌을 깔고, 공원 · 정원만 풀밭
  if (map.paved) {
    g.fillStyle = '#d6cab4'; g.fillRect(0, 0, cw, ch);
    for (let i = 0; i < map.w * map.h * 1.3; i++) {
      g.fillStyle = shade('#d6cab4', 0.86 + rnd() * 0.22); g.beginPath();
      g.ellipse(rnd() * cw, rnd() * ch, (0.22 + rnd() * 0.18) * PX, (0.18 + rnd() * 0.14) * PX, rnd() * 3, 0, 7); g.fill();
    }
    for (const gr of map.greens || []) {
      const grd = g.createRadialGradient(gr.x * PX, gr.y * PX, 0, gr.x * PX, gr.y * PX, gr.r * PX);
      grd.addColorStop(0, theme.ground); grd.addColorStop(0.82, theme.ground); grd.addColorStop(1, theme.ground + '00');
      g.fillStyle = grd; g.beginPath(); g.arc(gr.x * PX, gr.y * PX, gr.r * PX, 0, 7); g.fill();
      for (let i = 0; i < gr.r * gr.r * 1.5; i++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * gr.r * 0.85; g.fillStyle = shade(theme.ground2 || theme.ground, 0.9 + rnd() * 0.2); g.globalAlpha = 0.5; g.beginPath(); g.arc((gr.x + Math.cos(a) * d) * PX, (gr.y + Math.sin(a) * d) * PX, (0.5 + rnd()) * PX, 0, 7); g.fill(); }
      g.globalAlpha = 1;
    }
  }
  // 양옆 채집 들판: 조금 밝은 바탕 + 꽃 점 (몬스터가 오지 않는 곳)
  if (map.meadow) {
    const [m0, m1] = map.meadow, top = (map.wallY || 0) + 3;
    for (const [a, b] of [[0, m0], [m1, map.w]]) {
      const grd = g.createLinearGradient(a * PX, 0, b * PX, 0);
      const lc = shade(theme.ground, 1.12);
      if (a === 0) { grd.addColorStop(0, lc + 'aa'); grd.addColorStop(0.85, lc + '88'); grd.addColorStop(1, lc + '00'); } else { grd.addColorStop(0, lc + '00'); grd.addColorStop(0.15, lc + '88'); grd.addColorStop(1, lc + 'aa'); }
      g.fillStyle = grd; g.fillRect(a * PX, top * PX, (b - a) * PX, (map.h - top) * PX);
      for (let i = 0; i < (b - a) * (map.h - top) / 3; i++) {
        g.fillStyle = ['#fff4d0', '#ffd0e0', '#e0d0ff', '#fff'][Math.floor(rnd() * 4)]; g.globalAlpha = 0.7;
        g.beginPath(); g.arc((a + rnd() * (b - a)) * PX, (top + rnd() * (map.h - top)) * PX, 0.9 + rnd() * 1.3, 0, 7); g.fill();
      }
      g.globalAlpha = 1;
    }
  }
  // 물 (강 · 호수 · 바다): 모래 기슭 + 물빛
  const wt = map.water;
  const waterShape = (pad) => {
    g.beginPath();
    if (wt.seaX) g.rect(0, ((wt.sy || 0) - pad) * PX, (wt.seaX + pad) * PX, ch);
    for (const c of wt.circles) { g.moveTo((c.x + c.r + pad) * PX, c.y * PX); g.arc(c.x * PX, c.y * PX, (c.r + pad) * PX, 0, 7); }
  };
  if (wt && wt.k) {
    for (const [pad, col] of [[1.1, '#e8d8a8'], [0.35, '#9ad0d8']]) {
      g.fillStyle = col; waterShape(pad); g.fill();
      if (wt.river) { g.strokeStyle = col; g.lineWidth = (wt.rw + pad) * 2 * PX; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); wt.river.forEach(([x, y], i) => (i ? g.lineTo(x * PX, y * PX) : g.moveTo(x * PX, y * PX))); g.stroke(); }
    }
  }
  // 길
  const drawPath = (pts, width, col, alpha) => {
    g.strokeStyle = col; g.globalAlpha = alpha; g.lineWidth = width * PX; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    pts.forEach(([x, y], i) => {
      if (i === 0) g.moveTo(x * PX, y * PX);
      else if (i < pts.length - 1) { const [nx, ny] = pts[i + 1]; g.quadraticCurveTo(x * PX, y * PX, ((x + nx) / 2) * PX, ((y + ny) / 2) * PX); } else g.lineTo(x * PX, y * PX);
    });
    g.stroke(); g.globalAlpha = 1;
  };
  drawPath(map.path, 4.6, shade(theme.path, 0.85), 0.5);
  drawPath(map.path, 3.4, theme.path, 0.95);
  for (const q of map.routes || []) { drawPath(q, 4.6, shade(theme.path, 0.85), 0.5); drawPath(q, 3.4, theme.path, 0.95); }
  for (const s of map.side || []) {
    if (map.paved) { drawPath([[s[0], s[1]], [s[2], s[3]]], 4.4, '#9a8c78', 1); drawPath([[s[0], s[1]], [s[2], s[3]]], 3.8, '#c4b498', 1); drawPath([[s[0], s[1]], [s[2], s[3]]], 0.12, '#f4ecd8', 0.8); }
    else drawPath([[s[0], s[1]], [s[2], s[3]]], 3, theme.path, 0.9);
  }
  // 광장 바닥: 돌을 둥글게 깐 무늬
  for (const pz of map.plazas || []) {
    g.globalAlpha = 1;
    g.fillStyle = '#e4d6bc'; g.beginPath(); g.arc(pz.x * PX, pz.y * PX, (pz.r + 1) * PX, 0, 7); g.fill();
    for (let i = 0; i < 4; i++) { g.strokeStyle = i % 2 ? '#d0bea0' : '#f0e6d0'; g.lineWidth = 0.35 * PX; g.beginPath(); g.arc(pz.x * PX, pz.y * PX, (pz.r - i * 1.7) * PX, 0, 7); g.stroke(); }
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; g.strokeStyle = '#d8c8a8'; g.lineWidth = 0.15 * PX; g.beginPath(); g.moveTo((pz.x + Math.cos(a) * 3.2) * PX, (pz.y + Math.sin(a) * 3.2) * PX); g.lineTo((pz.x + Math.cos(a) * (pz.r + 1)) * PX, (pz.y + Math.sin(a) * (pz.r + 1)) * PX); g.stroke(); }
  }
  // 놀이터 바닥: 무지개 고리 + 별 무늬 (별똥별 받기 무대)
  if (map.play) {
    const { x, y, r } = map.play, cols = ['#ffb0c8', '#ffe0a0', '#c8f0a8', '#b0e0ff', '#e0c8ff'];
    g.globalAlpha = 1;
    g.fillStyle = '#f4e8d0'; g.beginPath(); g.arc(x * PX, y * PX, (r + 0.6) * PX, 0, 7); g.fill();
    cols.forEach((c, i) => { g.strokeStyle = c; g.lineWidth = 0.55 * PX; g.beginPath(); g.arc(x * PX, y * PX, (r - i * 1.15) * PX, 0, 7); g.stroke(); });
    const star = (cx, cy, R, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? R * 0.45 : R; g.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } g.fill(); };
    star(x * PX, y * PX, 1.3 * PX, '#ffd860');
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; star((x + Math.cos(a) * (r - 0.6)) * PX, (y + Math.sin(a) * (r - 0.6)) * PX, 0.35 * PX, cols[i % cols.length]); }
  }
  // 길 위 자갈
  for (let i = 0; i < map.h * 6; i++) {
    const t = rnd() * (map.path.length - 1), k = Math.floor(t), f = t - k;
    const [ax, ay] = map.path[k], [bx, by] = map.path[k + 1];
    const x = (ax + (bx - ax) * f + (rnd() - 0.5) * 3) * PX, y = (ay + (by - ay) * f + (rnd() - 0.5) * 3) * PX;
    g.fillStyle = shade(theme.path, 0.75 + rnd() * 0.4); g.beginPath(); g.ellipse(x, y, 2 + rnd() * 3, 1.5 + rnd() * 2, rnd() * 3, 0, 7); g.fill();
  }
  // 풀 포기
  if (!['cave', 'snow', 'star', 'canyon'].includes(map.theme)) {
    for (let i = 0; i < map.w * map.h / 2; i++) {
      const x = rnd() * cw, y = rnd() * ch;
      if (map.paved && !(map.greens || []).some((gr) => Math.hypot(gr.x * PX - x, gr.y * PX - y) < gr.r * PX)) continue;
      g.strokeStyle = shade(theme.ground, 0.7 + rnd() * 0.5); g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - 2, y - 5); g.moveTo(x, y); g.lineTo(x + 2, y - 5); g.stroke();
    }
  }
  // 보스 던전 바닥: 어두운 돌 타일 + 가운데 붉은 융단
  if (map.dungeon) {
    const H = map.wallY * PX, T = 2.2 * PX, base = shade(theme.path, 0.55);
    g.fillStyle = base; g.fillRect(0, 0, cw, H);
    for (let y = 0, row = 0; y < H; y += T, row++) for (let x = (row % 2) * -T / 2; x < cw; x += T) {
      g.fillStyle = shade(theme.path, 0.48 + rnd() * 0.16); g.fillRect(x + 1.5, y + 1.5, T - 3, T - 3);
      if (rnd() < 0.08) { g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x + rnd() * T, y + 2); g.lineTo(x + rnd() * T, y + T - 2); g.stroke(); }
    }
    const my = map.dungeon.midY * PX;
    g.fillStyle = '#5a1420'; g.fillRect(0, my - 2.2 * PX, cw, 4.4 * PX);
    g.fillStyle = '#8a2430'; g.fillRect(0, my - 1.9 * PX, cw, 3.8 * PX);
    g.strokeStyle = '#d8a040'; g.lineWidth = 2; for (const d of [-1.6, 1.6]) { g.beginPath(); g.moveTo(0, my + d * PX); g.lineTo(cw, my + d * PX); g.stroke(); }
    // 퍼즐 방 바닥 문양
    for (const rm of map.dungeon.rooms) if (rm.kind === 'puzzle') {
      const x = ((rm.x0 + rm.x1) / 2) * PX; g.strokeStyle = 'rgba(140,200,255,0.35)'; g.lineWidth = 3;
      for (const rr of [4, 6.5]) { g.beginPath(); g.arc(x, my, rr * PX, 0, 7); g.stroke(); }
    }
    const v = g.createLinearGradient(0, H - 3 * PX, 0, H); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.45)'); g.fillStyle = v; g.fillRect(0, H - 3 * PX, cw, 3 * PX);
  }
  // 보스 제단
  if (map.arena) {
    const { x, y, r } = map.arena;
    g.fillStyle = shade(theme.path, 0.9); g.beginPath(); g.arc(x * PX, y * PX, r * PX, 0, 7); g.fill();
    g.strokeStyle = shade(theme.path, 0.6); g.lineWidth = 4;
    for (let k = 1; k <= 3; k++) { g.beginPath(); g.arc(x * PX, y * PX, (r * k / 3) * PX, 0, 7); g.stroke(); }
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; g.beginPath(); g.moveTo((x + Math.cos(a) * r / 3) * PX, (y + Math.sin(a) * r / 3) * PX); g.lineTo((x + Math.cos(a) * r) * PX, (y + Math.sin(a) * r) * PX); g.stroke(); }
  }
  if (map.town) { // 광장 타일
    g.fillStyle = '#d8c8a8'; g.beginPath(); g.arc(22 * PX, 19 * PX, 6.5 * PX, 0, 7); g.fill();
    g.strokeStyle = '#b8a888'; g.lineWidth = 2;
    for (let k = 1; k < 7; k++) { g.beginPath(); g.arc(22 * PX, 19 * PX, k * PX, 0, 7); g.stroke(); }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const VTOON = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRAD });
const SHADOW_MAT = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.22, depthWrite: false });
function shadowDisc(r) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 16), SHADOW_MAT); m.rotation.x = -Math.PI / 2; m.position.y = 0.02; return m; }

/** 물 위인가 (서버 maps.js 의 inWater 와 같은 계산) */
function wet(wt, x, y, pad = 0) {
  if (!wt || !wt.k) return false;
  if (wt.bridges && wt.bridges.some((b) => { const dx = x - b.x, dy = y - b.y; return Math.abs(dx * Math.cos(b.a) + dy * Math.sin(b.a)) < 1.25 + pad && Math.abs(-dx * Math.sin(b.a) + dy * Math.cos(b.a)) < wt.rw + 1.6; })) return false;
  if (wt.seaX && x < wt.seaX + pad && y > (wt.sy || 0) - pad) return true;
  if (wt.circles.some((c) => Math.hypot(c.x - x, c.y - y) < c.r + pad)) return true;
  const P = wt.river; if (!P) return false;
  for (let i = 1; i < P.length; i++) { const [ax, ay] = P[i - 1], [bx, by] = P[i], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0; if (Math.hypot(x - ax - dx * t, y - ay - dy * t) < wt.rw + pad) return true; }
  return false;
}
/** 바닥에 풀포기 흩뿌리기 (길 · 소품 자리는 피함) */
const GRASS = { beach: ['#a8c870', '#d0e090'], beachtown: ['#a8c870', '#d0e090'], sunken: ['#40a090', '#70c0b0'], bone: ['#a0a088', '#c0c0a0'], wind: ['#80c070', '#b0e090'], clock: ['#8a7048', '#a88a60'], nebula: ['#7060c8', '#a090f0'], genesis: ['#e8d898', '#fff0b0'], skytown: ['#a8d8a8', '#d0f0c8'], harbor: ['#a8b868', '#c8d088'], swamp: ['#4a7040', '#6a8850'], desert: ['#c8a860', '#e0c078'], sky: ['#a8d8a8', '#d0f0c8'], dream: ['#e0a0e8', '#f8c8ff'], volcano: ['#6a3a28', '#a04828'], town: ['#5ea838', '#98d058'], forest: ['#4a9a30', '#8ad050'], hill: ['#7aa840', '#b8d060'], abbey: ['#788860', '#a0a880'], canyon: ['#a87048', '#c89060'], star: ['#8068c8', '#b8a0f0'] };
// 꽃밭: 테마마다 꽃 색 (키 큰 꽃대 + 작은 데이지 무더기), 빽빽하게 무리 지어 피어 있음
const FLOWERS = {
  forest: { spike: ['#6c9cff', '#86b0ff', '#a8c6ff', '#d4e2ff'], daisy: ['#ffffff', '#fff2a0'], n: 1 },
  town: { spike: ['#78a4ff', '#a8c4ff', '#ffa8c8'], daisy: ['#ffffff', '#ffe890', '#ffb8d0'], n: 0.6 },
  hill: { spike: ['#fff0a0', '#ffffff', '#c8d8ff'], daisy: ['#ffe060', '#ffffff'], n: 0.8 },
  harbor: { spike: ['#c0d4ff', '#ffffff'], daisy: ['#ffffff', '#ffd8e8'], n: 0.5 },
  wind: { spike: ['#b0d8ff', '#ffffff', '#d8c8ff'], daisy: ['#ffffff', '#fff0a0'], n: 1 },
  sky: { spike: ['#ffffff', '#d0e4ff'], daisy: ['#ffffff'], n: 0.7 },
  skytown: { spike: ['#ffffff', '#d0e4ff'], daisy: ['#ffffff', '#fff0b0'], n: 0.5 },
  dream: { spike: ['#ffb8e8', '#e0b8ff', '#fff0ff'], daisy: ['#ffffff', '#ffc8f0'], n: 1, glow: 0.3 },
  beachtown: { spike: ['#ffd0e0', '#ffffff'], daisy: ['#ffffff', '#ffe890'], n: 0.4 },
  beach: { spike: ['#ffd0e0'], daisy: ['#ffffff', '#ffe890'], n: 0.25 },
  abbey: { spike: ['#c8b8e8', '#e8e0f0'], daisy: ['#ffffff'], n: 0.35 },
  swamp: { spike: ['#a080c8', '#c0a0e0'], daisy: ['#e0d0ff'], n: 0.3 },
  genesis: { spike: ['#fff0b0', '#ffffff', '#ffe0a0'], daisy: ['#ffffff', '#ffe890'], n: 0.8, glow: 0.25 },
  nebula: { spike: ['#b090ff', '#80c0ff', '#e0c8ff'], daisy: ['#d0c0ff'], n: 0.7, glow: 0.6 },
  star: { spike: ['#b8a0ff', '#90c8ff', '#fff0ff'], daisy: ['#e0d8ff'], n: 0.7, glow: 0.6 },
  aurora: { spike: ['#a0ffe0', '#c0e8ff'], daisy: ['#ffffff'], n: 0.3, glow: 0.5 },
  sunken: { spike: ['#80e0d0', '#c0fff0'], daisy: ['#ffffff'], n: 0.3, glow: 0.4 },
};
/** 단단한 소품 격자 (꽃 · 풀 심을 때 빠르게 피하려고) */
function solidNear(map, x, y, pad) {
  if (!map._fgrid) {
    const C = 4, cols = Math.ceil(map.w / C) + 1, cells = new Map();
    for (const p of map.props) { if (!(p.r > 0.3)) continue; for (let gx = Math.floor((p.x - p.r - 1) / C); gx <= Math.floor((p.x + p.r + 1) / C); gx++) for (let gy = Math.floor((p.y - p.r - 1) / C); gy <= Math.floor((p.y + p.r + 1) / C); gy++) { const k = gy * cols + gx; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p); } }
    Object.defineProperty(map, '_fgrid', { value: { C, cols, cells }, enumerable: false });
  }
  const G = map._fgrid, list = G.cells.get(Math.floor(y / G.C) * G.cols + Math.floor(x / G.C));
  return !!list && list.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + pad);
}
function addFlowers(grp, map, rnd) {
  const F = FLOWERS[map.theme]; if (!F) return;
  // 꽃대: 줄기 + 위로 갈수록 작아지는 꽃송이
  const parts = [];
  { const st = new THREE.CylinderGeometry(0.025, 0.035, 0.7, 4); st.translate(0, 0.35, 0); parts.push(st.toNonIndexed()); }
  for (let i = 0; i < 7; i++) { const r = 0.12 - i * 0.012, gm = new THREE.IcosahedronGeometry(r, 0); gm.translate(Math.sin(i * 2.4) * 0.04, 0.42 + i * 0.1, Math.cos(i * 2.4) * 0.04); parts.push(gm.toNonIndexed()); }
  const spikeGeo = mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); return g; }));
  const daisyGeo = (() => { const ps = []; for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, g = new THREE.SphereGeometry(0.07, 5, 3); g.scale(1, 0.35, 1); g.translate(Math.cos(a) * 0.08, 0.16, Math.sin(a) * 0.08); ps.push(g.toNonIndexed()); } const c = new THREE.SphereGeometry(0.05, 5, 3); c.translate(0, 0.18, 0); ps.push(c.toNonIndexed()); const st = new THREE.CylinderGeometry(0.015, 0.015, 0.16, 3); st.translate(0, 0.08, 0); ps.push(st.toNonIndexed()); return mergeGeometries(ps.map((g) => { g.deleteAttribute('uv'); return g; })); })();
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: F.glow ? '#8070c0' : '#5068a0', emissiveIntensity: F.glow ? 0.35 + F.glow : 0.32 });
  const area = map.w * (map.h - (map.dungeon ? map.wallY : 0));
  const nSpike = Math.round(Math.min(area * 0.9, 26000) * F.n), nDaisy = Math.round(Math.min(area * 0.35, 10000) * F.n);
  const paths = [map.path || [], ...(map.routes || []), ...(map.side || []).map((q) => [[q[0], q[1]], [q[2], q[3]]])];
  const distPath = (x, y) => { let best = 99; for (const path of paths) for (let i = 1; i < path.length; i++) { const [ax, ay] = path[i - 1], [bx, by] = path[i]; const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0; best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t)); } return best; };
  const okAt = (x, y) => x > 1 && y > 1 && x < map.w - 1 && y < map.h - 1 && !(map.dungeon && y < map.wallY + 1.2) && distPath(x, y) > (map.town ? 2.4 : 2.3) && !wet(map.water, x, y, 0.6)
    && !(map.arena && !map.dungeon && Math.hypot(map.arena.x - x, map.arena.y - y) < map.arena.r + 1)
    && !solidNear(map, x, y, 0.3)
    && !(map.warp && Math.hypot(map.warp.x - x, map.warp.y - y) < 2.5)
    && !(map.town && Math.hypot(22 - x, 19 - y) < 7.5)
    && !(map.play && Math.hypot(map.play.x - x, map.play.y - y) < map.play.r + 1.5)
    && !(map.plazas || []).some((pz) => Math.hypot(pz.x - x, pz.y - y) < pz.r + 1.5)
    && !(map.town && S.cat.npcs.some((n) => (n.z || 0) === map.id && Math.hypot(n.x - x, n.y - y) < 2.2))
    && !(map.paved && !(map.greens || []).some((gr) => Math.hypot(gr.x - x, gr.y - y) < gr.r - 0.8));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  const place = (geo, n, cols, sMin, sMax, spread) => {
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    let k = 0, cx = 0, cy = 0, left = 0;
    for (let tries = 0; tries < n * 3 && k < n; tries++) {
      if (left <= 0) { cx = rnd() * map.w; cy = rnd() * map.h; left = 8 + Math.floor(rnd() * 30); }
      left--;
      const a = rnd() * 6.28, d = Math.sqrt(rnd()) * spread, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      if (!okAt(x, y)) continue;
      const s = sMin + rnd() * (sMax - sMin);
      q.setFromAxisAngle(up, rnd() * 6.28);
      const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (rnd() - 0.5) * 0.3);
      m4.compose(new THREE.Vector3(x, 0, y), q.multiply(tilt), new THREE.Vector3(s, s * (0.8 + rnd() * 0.5), s));
      mesh.setMatrixAt(k, m4); mesh.setColorAt(k, c.set(cols[Math.floor(rnd() * cols.length)]).multiplyScalar(0.92 + rnd() * 0.16));
      k++;
    }
    mesh.count = k; mesh.castShadow = false; mesh.receiveShadow = true;
    grp.add(mesh);
    return mesh;
  };
  S.flowerMeshes = [place(spikeGeo, nSpike, F.spike, 0.6, 1.1, 3.2), place(daisyGeo, nDaisy, F.daisy, 0.8, 1.4, 2.4)];
}
function addGrass(grp, map, theme, rnd) {
  const cols = GRASS[map.theme]; if (!cols) return;
  const blade = (a) => { const g = new THREE.ConeGeometry(0.07, 0.55, 3); g.translate(0, 0.27, 0); g.rotateZ(0.25); g.rotateY(a); return g; };
  const tuft = mergeGeometries([0, 2.1, 4.2].map((a) => { const g = blade(a); g.translate(Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08); return g.toNonIndexed(); }));
  const n = Math.round(Math.min(map.w * map.h / 5, 26000));
  const mesh = new THREE.InstancedMesh(tuft, new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: GRAD }), n);
  const m4 = new THREE.Matrix4(), c = new THREE.Color(), c0 = new THREE.Color(cols[0]), c1 = new THREE.Color(cols[1]);
  const paths = [map.path || [], ...(map.routes || []), ...(map.side || []).map((q) => [[q[0], q[1]], [q[2], q[3]]])];
  const distPath = (x, y) => { let best = 99; for (const path of paths) for (let i = 1; i < path.length; i++) { const [ax, ay] = path[i - 1], [bx, by] = path[i]; const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0; best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t)); } return best; };
  let k = 0;
  for (let i = 0; i < n * 2 && k < n; i++) {
    const x = rnd() * map.w, y = rnd() * map.h;
    if (distPath(x, y) < (map.town ? 2.2 : 2.6)) continue;
    if (solidNear(map, x, y, -0.1)) continue;
    if (wet(map.water, x, y, 0.9)) continue;
    if (map.paved && !(map.greens || []).some((gr) => Math.hypot(gr.x - x, gr.y - y) < gr.r - 0.5)) continue;
    if (map.dungeon && y < map.wallY) continue;
    if (map.play && Math.hypot(map.play.x - x, map.play.y - y) < map.play.r + 0.8) continue;
    if ((map.plazas || []).some((pz) => Math.hypot(pz.x - x, pz.y - y) < pz.r + 1)) continue;
    const s = 0.6 + rnd() * 0.8;
    m4.compose(new THREE.Vector3(x, 0, y), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28), new THREE.Vector3(s, s * (0.8 + rnd() * 0.6), s));
    mesh.setMatrixAt(k, m4); mesh.setColorAt(k, c.copy(c0).lerp(c1, rnd()));
    k++;
  }
  mesh.count = k; mesh.receiveShadow = true;
  grp.add(mesh);
}

// ───────── 캐릭터 (2.5등신) ─────────
const SKIN = '#f8dcc0';
function buildHuman({ hair = '#5a3a28', cloth = '#c86848', skin = SKIN, weapon = null, hat = null, hatColor = null, cape = null, scale = 1, face = 0, boss = false, crown = false, helm = null, eyeColor = '#2a2030' }) {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const mesh = (geo, color, p, r, s, o) => { const m = new THREE.Mesh(geo, lam(color, o)); m.position.set(...p); if (r) m.rotation.set(...r); if (s) m.scale.set(...(typeof s === 'number' ? [s, s, s] : s)); m.castShadow = true; return m; };
  // 다리
  const legs = [];
  for (const z of [-0.13, 0.13]) {
    const g = new THREE.Group(); g.position.set(0, 0.42, z);
    g.add(mesh(Cyl(0.08, 0.07, 0.36, 6), shade(cloth, 0.55), [0, -0.18, 0]));
    g.add(mesh(Box(0.2, 0.1, 0.14), '#4a3428', [0.04, -0.37, 0]));
    body.add(g); legs.push(g);
  }
  // 몸통
  body.add(mesh(Cyl(0.22, 0.32, 0.5, 10), cloth, [0, 0.66, 0]));
  body.add(mesh(Cyl(0.33, 0.36, 0.08, 10), shade(cloth, 0.7), [0, 0.45, 0]));
  body.add(mesh(Box(0.05, 0.1, 0.26), '#e8c060', [0.25, 0.5, 0]));
  // 머리
  const head = new THREE.Group(); head.position.set(0, 1.22, 0); body.add(head);
  head.add(mesh(Sph(0.38, 16, 12), skin, [0, 0, 0]));
  if (!helm) {
    head.add(mesh(new THREE.SphereGeometry(0.41, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, [-0.03, 0.03, 0]));
    head.add(mesh(Sph(0.3, 10, 8), hair, [-0.22, -0.12, 0], null, [0.9, 1.1, 1.15]));
    if (face % 2 === 1) { head.add(mesh(Sph(0.14, 8, 6), hair, [-0.16, -0.42, 0.2])); head.add(mesh(Sph(0.14, 8, 6), hair, [-0.16, -0.42, -0.2])); }
    if (face >= 2) head.add(mesh(Cone(0.12, 0.3, 6), hair, [0.1, 0.4, 0.1], [0.3, 0, -0.4]));
  }
  // 눈 · 볼
  for (const z of [-0.13, 0.13]) {
    head.add(mesh(Sph(0.055, 8, 6), eyeColor, [0.34, -0.02, z], null, [0.5, 1.3, 1]));
    head.add(mesh(Sph(0.02, 6, 4), '#ffffff', [0.37, 0.02, z + 0.015]));
    head.add(mesh(Sph(0.05, 6, 4), '#f8a0a0', [0.3, -0.13, z * 1.6], null, [0.4, 0.6, 1], { transparent: true, opacity: 0.6 }));
  }
  // 모자
  const hc = hatColor || cloth;
  if (hat === 'wizard') { head.add(mesh(Cone(0.36, 0.8, 10), hc, [-0.05, 0.55, 0], [0, 0, 0.25])); head.add(mesh(Cyl(0.55, 0.55, 0.05, 14), shade(hc, 0.8), [0, 0.22, 0])); }
  else if (hat === 'hood') head.add(mesh(new THREE.SphereGeometry(0.44, 14, 10, Math.PI * 0.6, Math.PI * 1.8, 0, Math.PI * 0.62), hc, [-0.02, 0.02, 0]));
  else if (hat === 'band') head.add(mesh(Tor(0.39, 0.04, 4, 16), hc, [0, 0.12, 0], [Math.PI / 2, 0, 0]));
  else if (hat === 'feather') { head.add(mesh(new THREE.SphereGeometry(0.42, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.35), hc, [0, 0.08, 0])); head.add(mesh(Cone(0.05, 0.5, 4), '#f0f0e0', [-0.2, 0.45, 0.2], [0.4, 0, 0.7])); }
  else if (hat === 'halo') { const h = mesh(Tor(0.26, 0.03, 4, 18), '#fff0a0', [0, 0.55, 0], [Math.PI / 2, 0, 0], null, { emissive: '#ffd860' }); h.castShadow = false; head.add(h); }
  else if (hat === 'scarf') head.add(mesh(new THREE.SphereGeometry(0.43, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.4), hc, [0, 0.04, 0]));
  if (crown) for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; head.add(mesh(Cone(0.06, 0.25, 4), '#a8e8ff', [Math.cos(a) * 0.3, 0.42, Math.sin(a) * 0.3], null, null, { emissive: '#4080a0' })); }
  if (helm) { head.add(mesh(Sph(0.42, 12, 10), helm, [0, 0.04, 0])); head.add(mesh(Box(0.1, 0.06, 0.5), '#1a1020', [0.4, 0, 0])); head.add(mesh(Cone(0.08, 0.5, 4), helm, [-0.1, 0.5, 0], [0, 0, -0.4])); }
  // 팔
  const arms = [];
  for (const z of [-0.33, 0.33]) {
    const g = new THREE.Group(); g.position.set(0, 0.86, z);
    g.add(mesh(Cyl(0.075, 0.065, 0.36, 6), cloth, [0, -0.17, 0]));
    g.add(mesh(Sph(0.08, 8, 6), skin, [0, -0.37, 0]));
    body.add(g); arms.push(g);
  }
  // 무기 (오른손 = arms[1])
  const wep = new THREE.Group(); wep.position.set(0, -0.37, 0); arms[1].add(wep);
  let glow = null;
  if (weapon === 'sword') { wep.add(mesh(Box(0.16, 0.06, 0.06), '#6a4a2a', [0, 0, 0])); wep.add(mesh(Box(0.06, 0.06, 0.34), '#c8a048', [0.1, 0, 0])); wep.add(mesh(Box(0.9, 0.12, 0.04), '#e8eef8', [0.56, 0, 0])); }
  else if (weapon === 'staff') { wep.add(mesh(Cyl(0.035, 0.035, 1.3, 5), '#8a5a30', [0, 0.25, 0])); wep.add(mesh(Sph(0.12, 10, 8), '#a8b8ff', [0, 0.95, 0], null, null, { emissive: '#4858c8' })); glow = [0, 0.95, 0]; }
  else if (weapon === 'mace') { wep.add(mesh(Cyl(0.035, 0.04, 0.6, 5), '#7a6048', [0.25, 0, 0], [0, 0, Math.PI / 2])); wep.add(mesh(Dod(0.14), '#f0d060', [0.58, 0, 0])); }
  else if (weapon === 'bow') { const b = new THREE.Group(); b.position.set(0, -0.37, 0); b.add(mesh(Tor(0.45, 0.03, 4, 14, Math.PI), '#8a5a30', [0, 0, 0], [0, 0, -Math.PI / 2])); b.add(mesh(Cyl(0.006, 0.006, 0.9, 3), '#f0f0f0', [-0.0, 0, 0])); arms[0].add(b); }
  else if (weapon === 'axe') { wep.add(mesh(Cyl(0.04, 0.04, 0.9, 5), '#7a5030', [0.35, 0, 0], [0, 0, Math.PI / 2])); wep.add(mesh(Box(0.3, 0.4, 0.05), '#c0c8d0', [0.75, 0.1, 0])); }
  else if (weapon === 'spear') { wep.add(mesh(Cyl(0.035, 0.035, 2, 5), '#7a5030', [0.6, 0, 0], [0, 0, Math.PI / 2])); wep.add(mesh(Cone(0.08, 0.35, 5), '#e0e8f0', [1.75, 0, 0], [0, 0, -Math.PI / 2])); }
  // 망토
  let capeM = null;
  if (cape) { capeM = mesh(Box(0.05, 0.7, 0.55), cape, [-0.3, 0.6, 0], [0, 0, -0.12]); body.add(capeM); }
  if (boss) root.scale.setScalar(scale); else root.scale.setScalar(scale);
  // 그림자 원
  const shadowM = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.22, depthWrite: false }));
  shadowM.rotation.x = -Math.PI / 2; shadowM.position.y = 0.02; root.add(shadowM);
  return { root, body, head, legs, arms, wep, cape: capeM, glow };
}

/** 클래스 → 겉모습 */
function classLook(cat, base, cls, look) {
  const C2 = cat.classes[cls] || cat.classes[base];
  const rank2 = cls !== base;
  const hats = { sw: 'band', mg: 'wizard', ar: 'feather', cl: 'hood' };
  const hatOver = { guardian: 'band', berserker: 'band', lancer: 'band', dancer: 'band', priest: 'halo', monk: 'band', exorcist: 'hood', oracle: 'hood', necro: 'hood' };
  const wep = { berserker: 'axe', lancer: 'spear', monk: null };
  return {
    hair: look.hc || (/^#/.test(look.hair || '') ? look.hair : '#5a3a28'), cloth: look.cloth, face: look.face || 0,
    weapon: cls in wep ? wep[cls] : cat.base[base].weapon,
    hat: hatOver[cls] || hats[base], hatColor: rank2 ? C2.color : shade(look.cloth, 0.8),
    cape: rank2 ? C2.color : null,
  };
}

// ───────── 몬스터 ─────────
function buildMob(m, petLook) {
  const c = m.color, c2 = m.c2, sz = m.size;
  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
  const mesh = (geo, color, p, r, s, o) => { const x = new THREE.Mesh(geo, lam(color, o)); x.position.set(...p); if (r) x.rotation.set(...r); if (s) x.scale.set(...(typeof s === 'number' ? [s, s, s] : s)); x.castShadow = true; return x; };
  const eyes = (g, x, y, z, r = 0.06, col = '#201820') => { for (const s of [-1, 1]) g.add(mesh(Sph(r, 8, 6), col, [x, y, z * s], null, [0.6, 1.2, 1])); };
  const A = { root, body, legs: [], wings: [], arms: [], spin: null, float: m.fly };
  switch (m.shape) {
    case 'mushroom': {
      body.add(mesh(Cyl(0.3, 0.36, 0.55, 10), c2, [0, 0.3, 0]));
      const cap = mesh(new THREE.SphereGeometry(0.62, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), c, [0, 0.52, 0], null, [1, 0.8, 1]); body.add(cap);
      for (let i = 0; i < 6; i++) { const a = i * 1.1; body.add(mesh(Sph(0.09, 6, 4), '#fff8f0', [Math.cos(a) * 0.38, 0.85 + (i % 2) * 0.05, Math.sin(a) * 0.38], null, [1, 0.4, 1])); }
      eyes(body, 0.3, 0.34, 0.12, 0.05);
      for (const z of [-0.15, 0.15]) { const l = new THREE.Group(); l.position.set(0, 0.06, z); l.add(mesh(Sph(0.11, 6, 4), shade(c2, 0.8), [0, 0, 0], null, [1.3, 0.6, 1])); body.add(l); A.legs.push(l); }
      break;
    }
    case 'bunny': {
      body.add(mesh(Sph(0.42, 12, 10), c, [0, 0.4, 0], null, [1.1, 0.95, 1]));
      for (const z of [-0.12, 0.12]) body.add(mesh(Sph(0.1, 8, 6), c, [0.05, 0.95, z], [z * 2, 0, 0], [0.7, 2.6, 0.7]));
      body.add(mesh(Ico(0.22, 1), c2, [0, 0.85, 0], null, [1, 0.4, 1.6]));
      eyes(body, 0.36, 0.5, 0.14, 0.05);
      body.add(mesh(Sph(0.12, 8, 6), '#ffffff', [-0.42, 0.35, 0]));
      A.hop = true;
      break;
    }
    case 'plant': {
      body.add(mesh(Cyl(0.08, 0.12, 0.7, 6), shade(c, 0.8), [0, 0.35, 0]));
      body.add(mesh(Sph(0.38, 10, 8), c, [0, 0.85, 0]));
      body.add(mesh(Sph(0.22, 8, 6), c2, [0.25, 0.9, 0], null, [0.8, 0.6, 0.9]));
      for (let i = 0; i < 6; i++) { const a = i * 1.05; body.add(mesh(Cone(0.08, 0.35, 4), shade(c, 1.2), [Math.cos(a) * 0.36, 0.9, Math.sin(a) * 0.36], [Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2])); }
      for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; body.add(mesh(Ico(0.25, 0), shade(c, 0.9), [Math.cos(a) * 0.35, 0.05, Math.sin(a) * 0.35], null, [1.4, 0.2, 0.6])); }
      eyes(body, 0.36, 0.9, 0.1, 0.05, '#401010');
      break;
    }
    case 'beast': {
      body.add(mesh(Sph(0.45, 12, 10), c, [0, 0.62, 0], null, [1.5, 0.85, 0.9]));
      const head = new THREE.Group(); head.position.set(0.62, 0.85, 0); body.add(head);
      head.add(mesh(Sph(0.3, 10, 8), c, [0, 0, 0], null, [1.1, 1, 1]));
      head.add(mesh(Box(0.3, 0.18, 0.22), c2, [0.28, -0.08, 0]));
      head.add(mesh(Sph(0.05, 6, 4), '#201010', [0.44, -0.02, 0]));
      for (const z of [-0.14, 0.14]) head.add(mesh(Cone(0.09, 0.22, 4), c, [-0.05, 0.3, z]));
      eyes(head, 0.22, 0.08, 0.13, 0.045, '#f8e060');
      for (const [x, z] of [[0.35, -0.2], [0.35, 0.2], [-0.35, -0.2], [-0.35, 0.2]]) { const l = new THREE.Group(); l.position.set(x, 0.42, z); l.add(mesh(Cyl(0.08, 0.07, 0.4, 5), shade(c, 0.85), [0, -0.2, 0])); body.add(l); A.legs.push(l); }
      body.add(mesh(Cone(0.12, 0.6, 5), c2, [-0.75, 0.75, 0], [0, 0, 1.0]));
      break;
    }
    case 'turtle': {
      body.add(mesh(new THREE.SphereGeometry(0.62, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), c2, [0, 0.25, 0], null, [1.2, 0.8, 1]));
      for (let i = 0; i < 5; i++) body.add(mesh(Ico(0.14, 0), c, [Math.cos(i * 1.25) * 0.35, 0.65, Math.sin(i * 1.25) * 0.3]));
      body.add(mesh(Sph(0.2, 8, 6), '#a0b880', [0.78, 0.35, 0]));
      eyes(body, 0.95, 0.4, 0.08, 0.04);
      for (const [x, z] of [[0.4, -0.45], [0.4, 0.45], [-0.4, -0.45], [-0.4, 0.45]]) { const l = new THREE.Group(); l.position.set(x, 0.2, z); l.add(mesh(Sph(0.14, 6, 4), '#a0b880', [0, -0.08, 0])); body.add(l); A.legs.push(l); }
      break;
    }
    case 'goblin': case 'skeleton': case 'ogre': case 'knight': case 'queen': {
      const opts = {
        goblin: { hair: shade(c, 0.6), cloth: c2, skin: c, weapon: m.ai === 'ranged' ? 'bow' : 'axe', eyeColor: '#f8e040' },
        skeleton: { hair: c, cloth: c2, skin: c, weapon: m.ai === 'caster' ? 'staff' : 'sword', hat: m.boss ? 'hood' : null, hatColor: c2, eyeColor: '#ff3050' },
        ogre: { hair: shade(c, 0.5), cloth: c2, skin: c, weapon: 'mace', eyeColor: '#201010' },
        knight: { hair: c, cloth: c, skin: '#a898b8', weapon: 'sword', helm: shade(c, 1.3), cape: c2, eyeColor: c2 },
        queen: { hair: '#f0f8ff', cloth: c2, skin: '#e8f0ff', weapon: 'staff', crown: true, cape: c, eyeColor: '#4080e0' },
      }[m.shape];
      const h = buildHuman({ ...opts, scale: 1 });
      if (m.shape === 'goblin') for (const z of [-1, 1]) h.head.add(mesh(Cone(0.1, 0.45, 4), c, [0, 0.05, z * 0.42], [z * -1.4, 0, 0]));
      if (m.shape === 'ogre') { h.head.scale.set(0.8, 0.8, 0.8); h.body.children[2].scale.set(1.5, 1.3, 1.5); }
      if (m.shape === 'queen') { const dress = mesh(Cone(0.6, 1.0, 12), c2, [0, 0.45, 0]); h.body.add(dress); for (const l of h.legs) l.visible = false; }
      body.add(h.root); A.legs = h.legs; A.arms = h.arms; A.human = h;
      break;
    }
    case 'ghost': {
      const o = { transparent: true, opacity: 0.78 };
      body.add(mesh(Sph(0.45, 14, 10), c, [0, 0.9, 0], null, null, { ...o, emissive: shade(c, 0.35) }));
      body.add(mesh(Cone(0.44, 0.8, 12), c, [0, 0.4, 0], [Math.PI, 0, 0], null, o));
      eyes(body, 0.38, 0.95, 0.14, 0.07, c2);
      for (const z of [-0.45, 0.45]) { const a = new THREE.Group(); a.position.set(0.1, 0.8, z); a.add(mesh(Sph(0.12, 6, 4), c, [0, -0.15, 0], null, [0.7, 1.4, 0.7], o)); body.add(a); A.arms.push(a); }
      A.glow = c;
      break;
    }
    case 'golem': {
      body.add(mesh(Box(0.9, 0.8, 0.8), c, [0, 0.95, 0], [0, 0, 0.05]));
      body.add(mesh(Box(0.5, 0.45, 0.5), shade(c, 1.1), [0.2, 1.55, 0]));
      body.add(mesh(Oct(0.18), c2, [0.46, 1.0, 0], null, null, { emissive: c2 }));
      eyes(body, 0.46, 1.6, 0.12, 0.05, c2);
      for (const z of [-0.6, 0.6]) { const a = new THREE.Group(); a.position.set(0, 1.25, z); a.add(mesh(Box(0.35, 0.8, 0.35), shade(c, 0.9), [0.05, -0.4, 0])); a.add(mesh(Dod(0.25), shade(c, 1.05), [0.08, -0.85, 0])); body.add(a); A.arms.push(a); }
      for (const z of [-0.25, 0.25]) { const l = new THREE.Group(); l.position.set(0, 0.55, z); l.add(mesh(Box(0.3, 0.55, 0.3), shade(c, 0.8), [0, -0.27, 0])); body.add(l); A.legs.push(l); }
      A.glow = c2;
      break;
    }
    case 'crab': {
      body.add(mesh(Sph(0.5, 12, 8), c, [0, 0.45, 0], null, [1, 0.55, 1.3]));
      for (let i = 0; i < 4; i++) body.add(mesh(Oct(0.12), c2, [Math.cos(i * 1.6) * 0.25, 0.75, Math.sin(i * 1.6) * 0.3], null, [0.7, 1.6, 0.7], { emissive: shade(c2, 0.4) }));
      for (const z of [-1, 1]) { const a = new THREE.Group(); a.position.set(0.45, 0.45, z * 0.45); a.add(mesh(Sph(0.2, 8, 6), shade(c, 1.15), [0.2, 0, 0], null, [1.5, 0.8, 0.9])); body.add(a); A.arms.push(a); }
      for (let i = 0; i < 6; i++) { const z = (i % 2 ? 1 : -1) * 0.55, x = (Math.floor(i / 2) - 1) * 0.3; const l = new THREE.Group(); l.position.set(x, 0.35, z); l.add(mesh(Cyl(0.04, 0.03, 0.45, 4), shade(c, 0.8), [0, -0.15, z * 0.2], [z * 1.2, 0, 0])); body.add(l); A.legs.push(l); }
      eyes(body, 0.48, 0.7, 0.12, 0.05);
      break;
    }
    case 'bat': case 'bird': {
      body.add(mesh(Sph(0.3, 10, 8), c, [0, 1.3, 0], null, [1.2, 1, 1]));
      if (m.shape === 'bird') { body.add(mesh(Cone(0.07, 0.2, 4), '#f0c040', [0.38, 1.3, 0], [0, 0, -Math.PI / 2])); body.add(mesh(Box(0.4, 0.05, 0.3), c2, [-0.4, 1.3, 0])); }
      else for (const z of [-0.12, 0.12]) body.add(mesh(Cone(0.08, 0.2, 4), c, [0.05, 1.6, z]));
      eyes(body, 0.3, 1.35, 0.1, 0.05, m.shape === 'bat' ? '#ff4060' : '#201010');
      for (const z of [-1, 1]) { const w = new THREE.Group(); w.position.set(0, 1.35, z * 0.2); w.add(mesh(Box(0.45, 0.04, 0.7), m.shape === 'bat' ? c2 : shade(c, 1.2), [0, 0, z * 0.35])); body.add(w); A.wings.push(w); }
      break;
    }
    case 'dragon': {
      body.add(mesh(Sph(0.6, 12, 10), c, [0, 1.1, 0], null, [1.5, 0.9, 0.9]));
      body.add(mesh(Cyl(0.18, 0.28, 0.8, 8), c, [0.75, 1.5, 0], [0, 0, -0.9]));
      const head = new THREE.Group(); head.position.set(1.15, 1.85, 0); body.add(head);
      head.add(mesh(Box(0.6, 0.35, 0.4), c, [0.1, 0, 0])); head.add(mesh(Box(0.35, 0.15, 0.3), c2, [0.45, -0.1, 0]));
      for (const z of [-0.15, 0.15]) head.add(mesh(Cone(0.06, 0.4, 4), '#f0e0c0', [-0.1, 0.3, z], [0, 0, 0.6]));
      eyes(head, 0.3, 0.08, 0.16, 0.05, '#ffe040');
      body.add(mesh(Cone(0.25, 1.4, 6), c, [-1.2, 0.9, 0], [0, 0, 1.3]));
      for (const z of [-1, 1]) { const w = new THREE.Group(); w.position.set(0, 1.4, z * 0.4); w.add(mesh(Box(1.1, 0.05, 1.5), c2, [0, 0, z * 0.75], null, null, { side: THREE.DoubleSide })); body.add(w); A.wings.push(w); }
      for (const [x, z] of [[0.4, -0.35], [0.4, 0.35], [-0.4, -0.35], [-0.4, 0.35]]) { const l = new THREE.Group(); l.position.set(x, 0.65, z); l.add(mesh(Cyl(0.1, 0.08, 0.6, 5), shade(c, 0.8), [0, -0.3, 0])); body.add(l); A.legs.push(l); }
      A.float = false;
      break;
    }
    default: body.add(mesh(Sph(0.5), c, [0, 0.5, 0]));
  }
  root.scale.setScalar(sz);
  const sh = new THREE.Mesh(new THREE.CircleGeometry(0.5, 16), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.22, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02; root.add(sh);
  if (petLook) root.scale.multiplyScalar(0.9);
  return A;
}

// ───────── 도트(픽셀) 후처리 ─────────
// 낮은 해상도로 그린 뒤 크게 늘리고, 깊이·면 방향이 바뀌는 곳에 외곽선을 그어 도트 그림처럼 보이게 함.
// 빛 · 파티클 같은 효과는 외곽선 계산(법선 그리기)에서 빼서 테두리가 생기지 않게 함.
class PixelPass extends RenderPixelatedPass {
  render(renderer, writeBuffer) {
    const u = this.fsQuad.material.uniforms;
    u.normalEdgeStrength.value = this.normalEdgeStrength;
    u.depthEdgeStrength.value = this.depthEdgeStrength;
    renderer.setRenderTarget(this.beautyRenderTarget);
    renderer.render(this.scene, this.camera);
    const hidden = [];
    const hide = (o) => { if (o && o.visible) { o.visible = false; hidden.push(o); } };
    for (const c of S.dyn.children) if (!c.userData.ent) hide(c);
    for (const g of S.glows) hide(g);
    for (const o of S.fxStatic) hide(o);
    for (const e of S.players.values()) if (e.glow) hide(e.glow);
    for (const e of S.mobs.values()) { if (e.glowSp) hide(e.glowSp); if (e.shadowM) hide(e.shadowM); }
    for (const e of S.players.values()) if (e.shadowM) hide(e.shadowM);
    const old = this.scene.overrideMaterial, bg = this.scene.background;
    renderer.setRenderTarget(this.normalRenderTarget);
    this.scene.overrideMaterial = this.normalMaterial;
    this.scene.background = null;
    renderer.render(this.scene, this.camera);
    this.scene.overrideMaterial = old; this.scene.background = bg;
    for (const o of hidden) o.visible = true;
    u.tDiffuse.value = this.beautyRenderTarget.texture;
    u.tDepth.value = this.beautyRenderTarget.depthTexture;
    u.tNormal.value = this.normalRenderTarget.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    if (!this.renderToScreen && this.clear) renderer.clear();
    this.fsQuad.render(renderer);
  }
}
// 동화책 느낌 후처리: 따뜻한 종이 색감 · 갈색 잉크 외곽선 · 부드러운 비네트 · 종이 결
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, res: { value: new THREE.Vector2(1280, 720) }, sat: { value: 1.14 }, ink: { value: 0.3 }, warm: { value: 0.45 }, time: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 res; uniform float sat; uniform float ink; uniform float warm; varying vec2 vUv;
    float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      // 잉크 외곽선: 이웃 색 차이가 큰 곳을 갈색으로 (손으로 그린 테두리처럼)
      vec2 px = 1.0 / res;
      vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb, s2 = texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb;
      vec3 e = texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb, w = texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb;
      float edge = length(n - s2) + length(e - w);
      edge = smoothstep(0.14, 0.45, edge) * ink;
      vec3 col = c.rgb;
      // 채도를 살짝 낮추고 따뜻하게 (초록·파랑의 형광 느낌을 줄임)
      float l = lum(col);
      col = mix(vec3(l), col, sat);
      col *= mix(vec3(1.0), vec3(1.06, 1.0, 0.86), warm);
      // 그늘은 보랏빛 갈색, 밝은 곳은 크림색으로
      col = mix(col, col * vec3(0.92, 0.82, 0.86), (1.0 - smoothstep(0.0, 0.45, l)) * 0.35 * warm);
      col = mix(col, vec3(1.0, 0.96, 0.86), smoothstep(0.75, 1.0, l) * 0.18 * warm);
      col = mix(col, vec3(0.24, 0.14, 0.10), edge);
      // 종이 결 + 비네트
      float g = hash(floor(vUv * res / 2.0)) - 0.5;
      col += g * 0.025 * warm;
      vec2 d = vUv - 0.5; col *= 1.0 - dot(d, d) * 0.5;
      // 밝은 곳은 살짝 번지듯 (햇살 머금은 동화 느낌)
      col += smoothstep(0.7, 1.0, l) * 0.06 * vec3(1.0, 0.97, 0.88);
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), c.a);
    }`,
};
// 붓 터치 필터 (쿠와하라): 비슷한 색끼리 뭉쳐 손으로 칠한 수채 · 유화 느낌
const PaintShader = {
  uniforms: { tDiffuse: { value: null }, res: { value: new THREE.Vector2(1280, 720) } },
  vertexShader: GradeShader.vertexShader,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 res; varying vec2 vUv;
    void quad(vec2 o, inout vec3 best, inout float bestV) {
      vec3 m = vec3(0.0), m2 = vec3(0.0);
      for (int i = 0; i <= 2; i++) for (int j = 0; j <= 2; j++) {
        vec3 c = texture2D(tDiffuse, vUv + (o * vec2(float(i), float(j))) / res).rgb;
        m += c; m2 += c * c;
      }
      m /= 9.0; vec3 v = m2 / 9.0 - m * m; float s = v.r + v.g + v.b;
      if (s < bestV) { bestV = s; best = m; }
    }
    void main() {
      vec3 best = vec3(0.0); float bv = 1e9;
      quad(vec2(-1.0, -1.0), best, bv); quad(vec2(1.0, -1.0), best, bv);
      quad(vec2(-1.0, 1.0), best, bv); quad(vec2(1.0, 1.0), best, bv);
      gl_FragColor = vec4(best, texture2D(tDiffuse, vUv).a);
    }`,
};
const GFX_KEY = 'pilgrim.gfx2'; // 기본값을 '부드럽게'로 바꾸면서 키를 새로 씀
const GFX_MODES = { smooth: '부드럽게', pixel: '도트', chunky: '굵은 도트' };
S.gfx = (() => { try { return GFX_MODES[localStorage.getItem(GFX_KEY)] ? localStorage.getItem(GFX_KEY) : 'smooth'; } catch { return 'smooth'; } })();
S.fxStatic = [];
function setGfx(mode) {
  if (!GFX_MODES[mode]) return;
  S.gfx = mode;
  try { localStorage.setItem(GFX_KEY, mode); } catch { /* 저장 안 돼도 괜찮음 */ }
  resize();
}

// ───────── 초기화 ─────────
function init(canvas, overlay, cat, hooks) {
  S.cat = cat; S.canvas = canvas; S.overlay = overlay; S.octx = overlay.getContext('2d'); S.hooks = hooks || {};
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  S.renderer = renderer;
  S.scene = new THREE.Scene();
  S.camera = new THREE.PerspectiveCamera(30, 1, 1, 400);
  S.hemi = new THREE.HemisphereLight('#fff8e8', '#6a7a50', 1.6);
  S.scene.add(S.hemi);
  S.sun = new THREE.DirectionalLight('#fff0d8', 2.2);
  S.sun.castShadow = true;
  S.sun.shadow.mapSize.set(2048, 2048);
  Object.assign(S.sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 120 });
  S.sun.shadow.bias = -0.0008;
  S.sun.shadow.normalBias = 0.02;
  S.scene.add(S.sun, S.sun.target);
  // 테두리 빛: 뒤에서 비추는 시원한 빛 (밝은 풀밭에서도 캐릭터 · 몬스터가 또렷하게)
  S.rim = new THREE.DirectionalLight('#d8e4ff', 0.9); S.rim.position.set(-14, 10, -18); S.scene.add(S.rim);
  S.dyn = new THREE.Group(); S.scene.add(S.dyn);
  renderer.shadowMap.autoUpdate = false;
  S.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  S.renderPass = new RenderPass(S.scene, S.camera);
  S.pixelPass = new PixelPass(3, S.scene, S.camera, { normalEdgeStrength: 0.45, depthEdgeStrength: 0.6 });
  S.composer.addPass(S.renderPass);
  S.composer.addPass(S.pixelPass);
  S.composer.addPass(new OutputPass());
  S.paintPass = new ShaderPass(PaintShader); S.composer.addPass(S.paintPass);
  S.gradePass = new ShaderPass(GradeShader); S.composer.addPass(S.gradePass);
  S.ready = loadAll((f) => { if (S.hooks.onLoad) S.hooks.onLoad(f); }).then(() => { if (A.ready) S.rebuild = true; if (S.hooks.onLoad) S.hooks.onLoad(1); });
  resize();
  window.addEventListener('resize', resize);
  canvas.addEventListener('wheel', (e) => { S.zoom = Math.max(0.65, Math.min(1.5, S.zoom * (e.deltaY > 0 ? 1.08 : 0.93))); e.preventDefault(); }, { passive: false });
  requestAnimationFrame(frame);
}
function resize() {
  if (!S.renderer) return;
  const w = window.innerWidth, h = window.innerHeight;
  S.dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pixel = S.gfx !== 'smooth';
  S.renderer.setPixelRatio(pixel ? 1 : S.dpr);
  S.renderer.setSize(w, h, false);
  if (S.composer) {
    S.renderPass.enabled = !pixel; S.pixelPass.enabled = pixel;
    S.composer.setPixelRatio(pixel ? 1 : S.dpr);
    S.composer.setSize(w, h);
    S.pixelPass.setPixelSize(Math.max(2, Math.round(h / (S.gfx === 'chunky' ? 250 : 360))));
    if (S.gradePass) { S.gradePass.uniforms.res.value.set(w * (pixel ? 1 : S.dpr), h * (pixel ? 1 : S.dpr)); S.gradePass.uniforms.ink.value = pixel ? 0.2 : 0.32; }
    if (S.paintPass) { S.paintPass.enabled = !pixel; S.paintPass.uniforms.res.value.set(w * S.dpr, h * S.dpr); }
  }
  S.canvas.style.width = w + 'px'; S.canvas.style.height = h + 'px';
  S.overlay.width = w * S.dpr; S.overlay.height = h * S.dpr;
  S.overlay.style.width = w + 'px'; S.overlay.style.height = h + 'px';
  S.camera.aspect = w / h; S.camera.updateProjectionMatrix();
}

// ───────── 지역 만들기 ─────────
// ───────── 보스 던전: 철창 문 · 퍼즐 장치 ─────────
const glowSp = (color, size, op = 0.55) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false })); sp.scale.setScalar(size); return sp; };
function buildDungeon(grp, map) {
  S.dgDoors = new Map(); S.dgParts = new Map(); S.dgState = null;
  const DG = map.dungeon; if (!DG) return;
  DG.doors.forEach((d, i) => {
    const last = i === DG.doors.length - 1;
    const g = new THREE.Group(); g.position.set(d.x, 0, d.y);
    const stone = last ? '#3a2e3e' : '#58525e';
    for (const sd of [-1, 1]) {
      const p = new THREE.Mesh(Box(1.0, 4.4, 1.0), lam(stone)); p.position.set(0, 2.2, sd * 3.0); p.castShadow = true; g.add(p);
      const cap = new THREE.Mesh(Cone(0.75, 0.8, 4), lam(shade(stone, 0.8))); cap.position.set(0, 4.8, sd * 3.0); cap.rotation.y = Math.PI / 4; g.add(cap);
      if (last) { const sk = new THREE.Mesh(Sph(0.32, 8, 6), lam('#e8e0d0')); sk.position.set(0.55, 3.4, sd * 3.0); g.add(sk); for (const ez of [-0.11, 0.11]) { const ey = new THREE.Mesh(Sph(0.07, 6, 4), lam('#ff2020', { emissive: '#ff2020', emissiveIntensity: 1 })); ey.position.set(0.82, 3.42, sd * 3.0 + ez); g.add(ey); } }
    }
    const lin = new THREE.Mesh(Box(1.2, 0.7, 7.0), lam(shade(stone, 0.9))); lin.position.y = 4.5; lin.castShadow = true; g.add(lin);
    const bars = new THREE.Group();
    const iron = lam(last ? '#6a3040' : '#5c5a6a', { emissive: last ? '#400010' : '#000000', emissiveIntensity: 0.4 });
    for (let k = -2; k <= 2; k++) { const b = new THREE.Mesh(Cyl(0.09, 0.09, 4.0, 6), iron); b.position.set(0, 2.0, k * 1.05); bars.add(b); const tip = new THREE.Mesh(Cone(0.14, 0.3, 6), iron); tip.position.set(0, 4.1, k * 1.05); bars.add(tip); }
    for (const y of [0.8, 2.6]) { const cb = new THREE.Mesh(Box(0.12, 0.14, 5.0), iron); cb.position.y = y; bars.add(cb); }
    g.add(bars);
    const rune = new THREE.Mesh(Oct(0.3), lam('#ff5050', { emissive: '#ff3030', emissiveIntensity: 0.9 })); rune.position.y = 5.3; g.add(rune);
    const sp = glowSp('#ff5050', 2.4); sp.position.y = 5.3; g.add(sp);
    grp.add(g); S.dgDoors.set(d.id, { g, bars, rune, sp, open: 0, last });
  });
  for (const rm of DG.rooms) {
    if (rm.kind !== 'puzzle') continue;
    rm.parts.forEach((q) => {
      const g = new THREE.Group(); g.position.set(q.x, 0, q.y);
      let col = '#ffd040', glow = null, top = null, flame = null;
      if (rm.pz === 'plates') {
        const base = new THREE.Mesh(Cyl(1.2, 1.3, 0.16, 20), lam('#6a6470')); base.position.y = 0.08; g.add(base);
        top = new THREE.Mesh(Cyl(0.95, 0.95, 0.06, 20), lam('#a89050', { emissive: '#ffcc40', emissiveIntensity: 0 })); top.position.y = 0.19; g.add(top);
        glow = glowSp(col, 3.2, 0); glow.position.y = 0.4; g.add(glow);
      } else if (rm.pz === 'order') {
        col = ['#ff6070', '#60c0ff', '#70ff90', '#ffd050'][rm.parts.indexOf(q)];
        const ped = new THREE.Mesh(Cyl(0.45, 0.6, 1.0, 8), lam('#5a5462')); ped.position.y = 0.5; ped.castShadow = true; g.add(ped);
        top = new THREE.Mesh(Oct(0.42), lam(col, { emissive: col, emissiveIntensity: 0.15 })); top.position.y = 1.6; top.scale.set(0.8, 1.5, 0.8); top.castShadow = true; g.add(top);
        glow = glowSp(col, 3, 0.1); glow.position.y = 1.6; g.add(glow);
      } else if (rm.pz === 'torch') {
        col = '#ff9030';
        const st = new THREE.Mesh(Cyl(0.16, 0.22, 1.2, 8), lam('#4a4048')); st.position.y = 0.6; st.castShadow = true; g.add(st);
        const bowl = new THREE.Mesh(Cyl(0.5, 0.3, 0.35, 10), lam('#6a5a4a')); bowl.position.y = 1.3; g.add(bowl);
        flame = new THREE.Group(); flame.position.y = 1.55;
        for (const [c, s, y] of [['#ff5020', 0.38, 0.2], ['#ffa030', 0.26, 0.35], ['#fff0a0', 0.14, 0.42]]) { const f = new THREE.Mesh(Cone(s, s * 3, 8), lam(c, { emissive: c, emissiveIntensity: 1 })); f.position.y = y; flame.add(f); }
        g.add(flame);
        glow = glowSp(col, 3.4, 0); glow.position.y = 1.9; g.add(glow);
      } else if (q.rune) {
        col = '#60d0ff';
        const slab = new THREE.Mesh(Box(1.4, 2.2, 0.35), lam('#4e4a5a')); slab.position.y = 1.1; slab.castShadow = true; g.add(slab);
        top = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.08, 6, 6), lam('#406070', { emissive: col, emissiveIntensity: 0 })); top.position.set(0, 1.3, 0.2); g.add(top);
        glow = glowSp(col, 2.4, 0); glow.position.set(0, 1.3, 0.4); g.add(glow);
      } else {
        const base = new THREE.Mesh(Box(0.9, 0.4, 0.6), lam('#5a5462')); base.position.y = 0.2; g.add(base);
        top = new THREE.Group(); top.position.y = 0.4;
        const arm = new THREE.Mesh(Cyl(0.06, 0.06, 1.0, 6), lam('#8a7050')); arm.position.y = 0.5; top.add(arm);
        const knob = new THREE.Mesh(Sph(0.14, 8, 6), lam('#d04040')); knob.position.y = 1.0; top.add(knob);
        top.rotation.x = 0.6; g.add(top);
      }
      grp.add(g); S.dgParts.set(q.id, { g, top, glow, flame, col, pz: rm.pz, lever: q.lever, rune: q.rune, on: -1 });
    });
  }
}
// ───────── 보스: 더 크고 위압감 있게 (어둠 오라 · 회전하는 룬 · 불씨 · 왕관 뿔 · 붉은 눈빛) ─────────
let runeTexC = null;
function runeTex() {
  if (runeTexC) return runeTexC;
  runeTexC = canvasTex(256, 256, (g, w) => {
    const c = w / 2; g.strokeStyle = '#ffffff'; g.lineWidth = 5;
    g.beginPath(); g.arc(c, c, 120, 0, 7); g.stroke(); g.lineWidth = 2.5; g.beginPath(); g.arc(c, c, 100, 0, 7); g.stroke();
    g.beginPath(); for (let i = 0; i < 7; i++) { const a = (i * 3 / 7) * Math.PI * 2 - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](c + Math.cos(a) * 98, c + Math.sin(a) * 98); } g.closePath(); g.stroke();
    g.font = 'bold 18px serif'; g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const glyph = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈ';
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; g.save(); g.translate(c + Math.cos(a) * 110, c + Math.sin(a) * 110); g.rotate(a + Math.PI / 2); g.fillText(glyph[i], 0, 0); g.restore(); }
    g.beginPath(); g.arc(c, c, 40, 0, 7); g.stroke();
  });
  return runeTexC;
}
/** 보스마다 다른 위엄: 왕관 모양 · 날개 · 망토 · 뒤에 떠 있는 후광 · 주위를 도는 것 · 날리는 것 */
const BOSS_LOOK = {
  b_shroom: { c: '#ff6070', c2: '#fff0a0', crown: 'mush', orbit: 'spore', fx: 'spore', aura: '#a0ff60', t: '포자 숲의 왕' },
  b_goblin: { c: '#ff8040', c2: '#e8d8b0', crown: 'horns', orbit: 'axe', fx: 'ember', cape: '#a02818', banner: '#c02020', t: '붉은 깃발의 족장' },
  b_abbot: { c: '#c060ff', c2: '#ffe0a0', crown: 'brokenhalo', orbit: 'candle', fx: 'smoke', cape: '#3a1838', halo: 1, t: '금지된 기도의 주인' },
  b_crystal: { c: '#80f0ff', c2: '#e0ffff', crown: 'crystal', orbit: 'shard', fx: 'spark', t: '광맥의 심장' },
  b_wyvern: { c: '#ff6020', c2: '#ffd060', crown: 'horns', orbit: 'fireball', fx: 'ember', wings: '#ff7030', t: '잿불 하늘의 포식자' },
  b_queen: { c: '#a0e8ff', c2: '#ffffff', crown: 'tiara', orbit: 'flake', fx: 'snow', wings: '#c8f4ff', cape: '#88c0f0', halo: 1, t: '영원한 겨울의 여왕' },
  b_lord: { c: '#9040ff', c2: '#ff3060', crown: 'spikes', orbit: 'blade', fx: 'smoke', wings: '#5020a0', cape: '#1a1024', t: '밤을 다스리는 군주' },
  b_hydra: { c: '#90ff50', c2: '#e0ff80', crown: 'horns', orbit: 'bubble', fx: 'bubble', aura: '#60c040', t: '썩은 늪의 군주' },
  b_pharaoh: { c: '#ffc840', c2: '#3060d0', crown: 'pharaoh', orbit: 'coin', fx: 'gold', cape: '#2848a0', halo: 'sun', t: '태양을 등진 왕' },
  b_storm: { c: '#80b0ff', c2: '#fff060', crown: 'horns', orbit: 'bolt', fx: 'spark', wings: '#90c0ff', t: '천둥을 부르는 용' },
  b_titan: { c: '#ff5020', c2: '#ffd040', crown: 'flame', orbit: 'rock', fx: 'ember', t: '불타는 산의 거신' },
  b_dream: { c: '#f0a0ff', c2: '#fff0c0', crown: 'moon', orbit: 'star', fx: 'petal', wings: '#f8b0ff', cape: '#a060d0', halo: 1, t: '꿈을 삼킨 자' },
  b_crabking: { c: '#ffa030', c2: '#fff0d0', crown: 'king', orbit: 'pearl', fx: 'bubble', t: '모래톱의 대왕' },
  b_siren: { c: '#40e0d0', c2: '#ffd0e0', crown: 'tiara', orbit: 'pearl', fx: 'bubble', wings: '#60f0e0', halo: 1, t: '바다 노래의 여왕' },
  b_abyss: { c: '#4060ff', c2: '#ffe060', crown: 'horns', orbit: 'eye', fx: 'smoke', aura: '#2030a0', t: '빛이 닿지 않는 곳의 군주' },
  b_whale: { c: '#70f0c0', c2: '#e0fff0', crown: 'brokenhalo', orbit: 'wisp', fx: 'wisp', t: '떠도는 망령의 왕' },
  b_nereus: { c: '#30d0e0', c2: '#ffd060', crown: 'king', orbit: 'pearl', fx: 'bubble', cape: '#0e5a6a', halo: 1, t: '일곱 바다의 왕' },
  b_harpyq: { c: '#c080ff', c2: '#ffe060', crown: 'feather', orbit: 'feather', fx: 'feather', wings: '#c890ff', t: '폭풍 둥지의 여왕' },
  b_clock: { c: '#ffc060', c2: '#80f0ff', crown: 'gear', orbit: 'gear', fx: 'spark', halo: 'clock', t: '시간을 감는 기계왕' },
  b_frostd: { c: '#a0f0ff', c2: '#c080ff', crown: 'horns', orbit: 'flake', fx: 'snow', wings: '#a0f8e0', halo: 1, t: '오로라를 두른 용' },
  b_witch: { c: '#a070ff', c2: '#ff80e0', crown: 'star', orbit: 'star', fx: 'star', cape: '#3a2070', halo: 1, t: '성운을 엮는 마녀' },
  b_astra: { c: '#fff0a0', c2: '#ffffff', crown: 'radiant', orbit: 'star', fx: 'gold', wings: '#fff4c0', cape: '#f8ecc8', halo: 'sun', wings3: 1, t: '세상을 지은 신' },
};
const bossLook = (k) => BOSS_LOOK[k] || { c: '#ff4060', c2: '#ffd060', crown: 'horns', orbit: 'shard', fx: 'ember', t: '' };
let featherTexC = null, rayTexC = null, clockTexC = null;
function featherTex() {
  if (featherTexC) return featherTexC;
  return (featherTexC = canvasTex(128, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-out'; g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 2;
    for (let i = 1; i < 9; i++) { g.beginPath(); g.moveTo(0, h); g.lineTo((i / 9) * w * 1.3, 0); g.stroke(); }
  }));
}
function rayTex() {
  if (rayTexC) return rayTexC;
  return (rayTexC = canvasTex(256, 256, (g, w) => {
    const c = w / 2;
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, L = i % 2 ? 90 : 124; const gr = g.createLinearGradient(c, c, c + Math.cos(a) * L, c + Math.sin(a) * L); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.cos(a - 0.06) * L, c + Math.sin(a - 0.06) * L); g.lineTo(c + Math.cos(a + 0.06) * L, c + Math.sin(a + 0.06) * L); g.closePath(); g.fill(); }
  }));
}
function clockTex() {
  if (clockTexC) return clockTexC;
  return (clockTexC = canvasTex(256, 256, (g, w) => {
    const c = w / 2; g.strokeStyle = '#ffffff'; g.fillStyle = '#ffffff'; g.lineWidth = 6;
    g.beginPath(); g.arc(c, c, 118, 0, 7); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(c, c, 104, 0, 7); g.stroke();
    g.font = 'bold 20px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const R = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 - Math.PI / 2; g.fillText(R[i], c + Math.cos(a) * 88, c + Math.sin(a) * 88); g.fillRect(c + Math.cos(a) * 110 - 2, c + Math.sin(a) * 110 - 2, 4, 4); }
    for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2; g.fillRect(c + Math.cos(a) * 112 - 1, c + Math.sin(a) * 112 - 1, 2, 2); }
  }));
}
const addM = (mat) => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, ...mat });
const shiny = (c, em = 0.5) => lam(c, { emissive: c, emissiveIntensity: em });
/** 머리 위 왕관 (모양 여럿) */
function bossCrown(kind, c, c2, s) {
  const g = new THREE.Group(), M = (geo, mat, p, r, sc) => { const m = new THREE.Mesh(geo, mat); if (p) m.position.set(...p); if (r) m.rotation.set(...r); if (sc) m.scale.set(...sc); g.add(m); return m; };
  const gold = lam('#e8b840', { emissive: '#ff9020', emissiveIntensity: 0.35 }), dark = lam('#201018', { emissive: c, emissiveIntensity: 0.3 });
  switch (kind) {
    case 'king': {
      M(new THREE.CylinderGeometry(0.34 * s, 0.3 * s, 0.2 * s, 16, 1, true), gold);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; M(Cone(0.07 * s, 0.26 * s, 4), gold, [Math.cos(a) * 0.32 * s, 0.2 * s, Math.sin(a) * 0.32 * s]); M(Sph(0.045 * s, 6, 4), gold, [Math.cos(a) * 0.32 * s, 0.35 * s, Math.sin(a) * 0.32 * s]); M(Oct(0.05 * s), shiny(i % 2 ? c : c2, 0.9), [Math.cos(a) * 0.35 * s, 0.02 * s, Math.sin(a) * 0.35 * s]); }
      M(Sph(0.16 * s, 12, 8), lam('#a02030'), [0, 0.06 * s, 0], null, [1, 0.6, 1]); M(Oct(0.09 * s), shiny(c, 1), [0, 0.3 * s, 0]);
      break;
    }
    case 'tiara': case 'feather': case 'star': case 'moon': {
      M(new THREE.TorusGeometry(0.3 * s, 0.03 * s, 6, 24), gold, [0, 0, 0], [Math.PI / 2, 0, 0]);
      for (let i = -3; i <= 3; i++) {
        const a = i * 0.32, h = (0.34 - Math.abs(i) * 0.07) * s, x = Math.cos(a) * 0.3 * s, z = Math.sin(a) * 0.3 * s;
        if (kind === 'feather') M(Sph(0.06 * s, 6, 5), shiny(i % 2 ? c : c2, 0.5), [x, h * 0.9, z], [0, 0, -i * 0.15], [0.6, 3.4, 0.25]);
        else M(Cone(0.05 * s, h * 1.6, 4), shiny(i ? c : c2, 0.8), [x, h * 0.75, z], [0, 0, -i * 0.12]);
      }
      if (kind === 'moon') { const cr = M(new THREE.TorusGeometry(0.2 * s, 0.05 * s, 6, 20, Math.PI * 1.3), shiny(c2, 1), [0.3 * s, 0.6 * s, 0], [0, Math.PI / 2, 0.6]); cr.userData.spin = 0; }
      else if (kind === 'star') { const st = M(Oct(0.14 * s), shiny(c2, 1), [0.3 * s, 0.62 * s, 0], null, [1, 1.5, 0.5]); st.userData.spin = 2; }
      else M(Oct(0.1 * s), shiny(c2, 1), [0.32 * s, 0.25 * s, 0]);
      break;
    }
    case 'pharaoh': {
      M(Cone(0.36 * s, 0.75 * s, 4), lam('#2848a0'), [0, 0.3 * s, 0], [0, Math.PI / 4, 0]);
      for (let i = 0; i < 4; i++) M(new THREE.TorusGeometry(0.29 - i * 0.06, 0.025, 4, 4), gold, [0, (0.08 + i * 0.16) * s, 0], [Math.PI / 2, 0, Math.PI / 4], [s, s, s]);
      M(Cone(0.06 * s, 0.22 * s, 6), gold, [0.3 * s, 0.25 * s, 0], [0, 0, -0.5]); M(Sph(0.06 * s, 8, 6), shiny('#40d0ff', 1), [0.32 * s, 0.1 * s, 0]);
      break;
    }
    case 'flame': {
      M(new THREE.TorusGeometry(0.3 * s, 0.06 * s, 6, 20), lam('#401810', { emissive: '#ff4010', emissiveIntensity: 0.6 }), null, [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, f = M(Cone(0.09 * s, (0.4 + (i % 3) * 0.15) * s, 6), addM({ color: i % 2 ? '#ff6020' : '#ffd040', opacity: 0.9 }), [Math.cos(a) * 0.3 * s, 0.22 * s, Math.sin(a) * 0.3 * s]); f.userData.flick = Math.random() * 6; }
      break;
    }
    case 'crystal': {
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, mid = i === 0; M(Oct(0.13 * s), shiny(i % 2 ? c : c2, 0.8), mid ? [0, 0.45 * s, 0] : [Math.cos(a) * 0.3 * s, 0.22 * s, Math.sin(a) * 0.3 * s], [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4], mid ? [0.9, 3.2, 0.9] : [0.7, 2.2, 0.7]); }
      break;
    }
    case 'gear': {
      const gm = lam('#c89048', { emissive: '#ff9020', emissiveIntensity: 0.3 });
      const ring = M(new THREE.TorusGeometry(0.3 * s, 0.07 * s, 6, 24), gm, [0, 0.1 * s, 0], [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const t = new THREE.Mesh(Box(0.09 * s, 0.12 * s, 0.09 * s), gm); t.position.set(Math.cos(a) * 0.38 * s, Math.sin(a) * 0.38 * s, 0); t.rotation.z = a; ring.add(t); }
      ring.userData.spin = 1.2;
      const g2 = M(new THREE.TorusGeometry(0.16 * s, 0.05 * s, 6, 16), gm, [0.15 * s, 0.5 * s, 0], [0, Math.PI / 2, 0]); g2.userData.spinZ = -2.4;
      M(Sph(0.08 * s, 8, 6), shiny(c2, 1), [0, 0.1 * s, 0]);
      break;
    }
    case 'radiant': {
      M(new THREE.TorusGeometry(0.34 * s, 0.035 * s, 6, 30), shiny('#fff0a0', 1), [0, 0.12 * s, 0], [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; M(Cone(0.04 * s, (i % 2 ? 0.35 : 0.6) * s, 4), shiny(i % 2 ? '#ffffff' : '#ffe080', 1), [Math.cos(a) * 0.34 * s, 0.3 * s, Math.sin(a) * 0.34 * s], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]); }
      break;
    }
    case 'mush': {
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, r = 0.3 * s; M(Cyl(0.03 * s, 0.04 * s, 0.18 * s, 6), lam('#fff0d8'), [Math.cos(a) * r, 0.09 * s, Math.sin(a) * r]); const cap = M(Sph(0.12 * s, 10, 8, 0), lam(i % 2 ? c : c2, { emissive: i % 2 ? c : c2, emissiveIntensity: 0.35 }), [Math.cos(a) * r, 0.2 * s, Math.sin(a) * r], null, [1, 0.6, 1]); cap.userData.bob = i; }
      M(new THREE.TorusGeometry(0.3 * s, 0.035 * s, 6, 20), lam('#78b048'), null, [Math.PI / 2, 0, 0]);
      break;
    }
    case 'brokenhalo': {
      for (let i = 0; i < 5; i++) { const seg = M(new THREE.TorusGeometry(0.42 * s, 0.035 * s, 6, 8, 0.9), shiny(c, 1), [0, 0.45 * s, 0], [Math.PI / 2 + 0.25, 0, i * 1.26 + Math.random() * 0.2]); seg.userData.spinZ = 0.5; }
      break;
    }
    case 'spikes': {
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, h = (0.4 + (i % 3) * 0.2) * s; M(Cone(0.06 * s, h, 4), dark, [Math.cos(a) * 0.3 * s, h / 2, Math.sin(a) * 0.3 * s], [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35]); }
      M(new THREE.TorusGeometry(0.3 * s, 0.04 * s, 6, 20), shiny(c2, 0.9), [0, 0.04 * s, 0], [Math.PI / 2, 0, 0]);
      break;
    }
    default: { // horns: 둥글게 휜 커다란 뿔 두 개 + 작은 뿔
      const hm = lam('#2a1820', { emissive: c, emissiveIntensity: 0.25 });
      for (const sd of [-1, 1]) {
        let px = 0, py = 0, rr = 0.11 * s;
        for (let k = 0; k < 7; k++) { const t = k / 6, seg = M(Cone(rr, 0.2 * s, 6), hm, [px * s, py * s, sd * (0.2 + t * 0.25) * s], [sd * (0.5 + t * 0.6), 0, -0.3 + t * 0.8]); seg.userData.horn = 1; px += 0.0 - t * 0.06; py += 0.13 - t * 0.02; rr *= 0.82; }
        M(Sph(0.05 * s, 6, 4), shiny(c, 1), [-0.2 * s, 0.82 * s, sd * 0.48 * s]);
      }
      M(Oct(0.09 * s), shiny(c, 1), [0.18 * s, 0.05 * s, 0]);
    }
  }
  return g;
}
/** 주위를 도는 것 하나 */
function orbitObj(kind, c, c2, s) {
  const g = new THREE.Group(), M = (geo, mat, p, r, sc) => { const m = new THREE.Mesh(geo, mat); if (p) m.position.set(...p); if (r) m.rotation.set(...r); if (sc) m.scale.set(...sc); g.add(m); return m; };
  let glowC = c;
  switch (kind) {
    case 'spore': M(Sph(0.12 * s, 10, 8), shiny('#d0ff80', 0.8)); glowC = '#c0ff70'; break;
    case 'axe': M(Cyl(0.03 * s, 0.03 * s, 0.8 * s, 6), lam('#6a4028'), [0, 0, 0]); M(Box(0.3 * s, 0.24 * s, 0.04 * s), lam('#c8c8d0', { emissive: c, emissiveIntensity: 0.3 }), [0.12 * s, 0.28 * s, 0]); break;
    case 'candle': M(Cyl(0.07 * s, 0.07 * s, 0.3 * s, 8), lam('#f0e8d0'), [0, 0, 0]); M(Cone(0.05 * s, 0.14 * s, 6), addM({ color: '#c060ff' }), [0, 0.22 * s, 0]); glowC = '#d080ff'; break;
    case 'shard': case 'flake': M(Oct(0.16 * s), shiny(c, 0.8), null, null, kind === 'flake' ? [1, 1, 0.25] : [0.7, 1.8, 0.7]); break;
    case 'fireball': M(Sph(0.16 * s, 10, 8), addM({ color: '#ffd040', opacity: 0.95 })); M(Sph(0.24 * s, 10, 8), addM({ color: '#ff5010', opacity: 0.5 })); glowC = '#ff6020'; break;
    case 'blade': M(Box(0.05 * s, 0.75 * s, 0.12 * s), lam('#302838', { emissive: c, emissiveIntensity: 0.6 }), [0, 0, 0]); M(Box(0.06 * s, 0.05 * s, 0.32 * s), lam('#c03050'), [0, -0.3 * s, 0]); break;
    case 'bubble': M(Sph(0.17 * s, 12, 8), addM({ color: c, opacity: 0.45 })); M(Sph(0.05 * s, 6, 4), addM({ color: '#ffffff', opacity: 0.9 }), [-0.06 * s, 0.07 * s, 0.1 * s]); break;
    case 'coin': M(Cyl(0.18 * s, 0.18 * s, 0.04 * s, 16), lam('#f0c040', { emissive: '#ff9010', emissiveIntensity: 0.5 }), null, [Math.PI / 2, 0, 0]); glowC = '#ffd060'; break;
    case 'bolt': M(Oct(0.16 * s), shiny('#fff060', 1), null, null, [0.6, 2.2, 0.6]); glowC = '#fff060'; break;
    case 'rock': M(Ico(0.2 * s, 0), lam('#402018', { emissive: '#ff4010', emissiveIntensity: 0.7 })); glowC = '#ff5010'; break;
    case 'star': M(Oct(0.16 * s), shiny(c2, 1), null, null, [1, 1.5, 0.45]); glowC = c2; break;
    case 'pearl': M(Sph(0.15 * s, 12, 10), lam('#fff4f8', { emissive: '#ffd0e0', emissiveIntensity: 0.4 })); glowC = '#ffe0f0'; break;
    case 'eye': M(Sph(0.18 * s, 12, 10), lam('#101830')); M(Sph(0.09 * s, 10, 8), shiny(c2, 1), [0.12 * s, 0, 0]); glowC = c2; break;
    case 'wisp': M(Sph(0.14 * s, 10, 8), addM({ color: c, opacity: 0.85 })); M(Cone(0.12 * s, 0.4 * s, 8), addM({ color: c, opacity: 0.4 }), [0, 0.22 * s, 0]); break;
    case 'feather': M(Sph(0.08 * s, 8, 6), shiny(c, 0.6), null, [0, 0, 0.5], [0.6, 3.2, 0.2]); break;
    case 'gear': { const gm = lam('#c89048', { emissive: '#ff9020', emissiveIntensity: 0.3 }); const r = M(new THREE.TorusGeometry(0.16 * s, 0.05 * s, 6, 16), gm); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, t = new THREE.Mesh(Box(0.07 * s, 0.08 * s, 0.07 * s), gm); t.position.set(Math.cos(a) * 0.22 * s, Math.sin(a) * 0.22 * s, 0); r.add(t); } break; }
    default: M(Oct(0.15 * s), shiny(c, 0.8));
  }
  const gl = glowSp(glowC, 0.55 * s, 0.45); g.add(gl);
  return g;
}
/** 깃털 날개 한 쪽 (가장자리는 깃털처럼 들쭉날쭉) */
function wingGeo(s) {
  const sh = new THREE.Shape(); sh.moveTo(0, 0);
  sh.bezierCurveTo(0.4 * s, 0.9 * s, 1.3 * s, 1.5 * s, 2.1 * s, 1.6 * s);
  for (let i = 0; i < 6; i++) { const t = i / 6, x = 2.1 * s - t * 2.0 * s, y = 1.6 * s - t * 1.9 * s; sh.lineTo(x - 0.05 * s, y - 0.35 * s); sh.lineTo(x - 0.33 * s, y - 0.32 * s); }
  sh.lineTo(0, 0);
  const g = new THREE.ShapeGeometry(sh, 8);
  const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2.2 * s), p.getY(i) / (1.7 * s) * 0.5 + 0.5);
  return g;
}
function dressBoss(e) {
  const sz = e.def.size || 1, L = e.model ? 1 : 1 / sz, s = sz * L, B = bossLook(e.def.id);
  e.elite = Math.max(e.elite || 1, 1.35);
  e.look = B;
  const fx = new THREE.Group(); S.dyn.add(fx); e.bossFx = fx; fx.position.copy(e.root.position);
  const body = e.tilt || e.root, EL = e.elite;
  // 실제 머리 꼭대기 (뼈대로 움직인 모습까지 정확히)
  if (e.inner) { try { e.root.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(e.inner, true), k = e.root.scale.y || 1; if (Number.isFinite(bb.max.y)) e.topH = Math.min(9, Math.max(1.1, (bb.max.y - e.root.position.y) / k)); } catch { /* 모양만 */ } }
  const topH = e.topH || 1.5;
  { const cc = new THREE.Color(B.c), L = cc.r * 0.3 + cc.g * 0.59 + cc.b * 0.11; e.fxK = L > 0.65 ? 0.45 : L > 0.5 ? 0.7 : 1; }
  // ── 바닥: 세 겹 룬 원 + 빛 원반 + 떠 있는 돌 조각 + 빛기둥 ──
  const mk = (r, c, op, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: runeTex(), color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = y; fx.add(m); return m; };
  e.rune1 = mk(3.0 * sz, B.c, 0.4, 0.06); e.rune2 = mk(2.0 * sz, B.c2, 0.3, 0.08); e.rune3 = mk(4.2 * sz, B.c, 0.15, 0.05);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(3.2 * sz, 40), new THREE.MeshBasicMaterial({ map: glowTex, color: B.aura || B.c, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false })); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.04; fx.add(disc); e.disc = disc;
  const dark = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#200818', transparent: true, opacity: 0.55, depthWrite: false })); dark.scale.setScalar(5.5 * sz); dark.position.y = 1.0 * sz; fx.add(dark); e.darkSp = dark;
  const aura = glowSp(B.aura || B.c, 3.6 * sz, 0.2); aura.position.y = 0.9 * sz; fx.add(aura); e.redSp = aura;
  const ringG = new THREE.Group(); fx.add(ringG); e.shards = ringG;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, r = 3.4 * sz, m = new THREE.Mesh(Oct(0.22 * sz), lam(i % 2 ? '#3a3040' : B.c, { emissive: B.c, emissiveIntensity: i % 2 ? 0.2 : 0.7 }));
    m.scale.set(0.6, 1.6, 0.6); m.position.set(Math.cos(a) * r, 0.5 * sz, Math.sin(a) * r); m.userData.ph = a; ringG.add(m);
  }
  e.pillars = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4, p = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * sz, 0.3 * sz, 7 * sz, 10, 1, true), addM({ color: B.c, opacity: 0.12, map: beamTex }));
    p.position.set(Math.cos(a) * 2.6 * sz, 3.5 * sz, Math.sin(a) * 2.6 * sz); fx.add(p); e.pillars.push(p);
  }
  // ── 등 뒤 후광 (카메라를 보고 떠 있음) ──
  const back = [-Math.sin(YAW) * 0.9 * sz, -Math.cos(YAW) * 0.9 * sz];
  const haloY = topH * EL * 0.62;
  e.halos = [];
  if (B.halo || B.wings3) {
    const tex = B.halo === 'clock' ? clockTex() : runeTex();
    const h1 = new THREE.Mesh(new THREE.PlaneGeometry(3.4 * sz, 3.4 * sz), addM({ map: tex, color: B.c2, opacity: 0.75 })); h1.position.set(back[0], haloY, back[1]); h1.rotation.y = YAW; fx.add(h1); e.halos.push([h1, B.halo === 'clock' ? 0.15 : 0.4]);
    if (B.halo === 'sun' || B.halo === 'clock') { const h2 = new THREE.Mesh(new THREE.PlaneGeometry(5.6 * sz, 5.6 * sz), addM({ map: rayTex(), color: B.c, opacity: 0.55 })); h2.position.set(back[0] * 1.05, haloY, back[1] * 1.05); h2.rotation.y = YAW; fx.add(h2); e.halos.push([h2, -0.12]); }
    if (B.halo === 'clock') { // 시곗바늘
      for (const [len, sp] of [[1.1, 0.5], [0.75, 0.06]]) { const hand = new THREE.Mesh(new THREE.PlaneGeometry(0.08 * sz, len * sz), addM({ color: B.c2, opacity: 0.95 })); hand.geometry.translate(0, len * sz / 2, 0); hand.position.set(back[0] * 0.97, haloY, back[1] * 0.97); hand.rotation.y = YAW; fx.add(hand); e.halos.push([hand, -sp]); }
    }
  }
  // ── 왕관 ──
  const crown = bossCrown(B.crown, B.c, B.c2, s); crown.position.y = topH + 0.15 * s; body.add(crown); e.crown = crown;
  // ── 날개 (뒤쪽 · 천천히 퍼덕) ──
  e.wings = [];
  if (B.wings) {
    const geo = wingGeo(s * 1.2), pairs = B.wings3 ? 3 : 1;
    for (let k = 0; k < pairs; k++) for (const sd of [-1, 1]) {
      const w = new THREE.Mesh(geo, addM({ map: featherTex(), color: B.wings, opacity: 0.7 - k * 0.15 }));
      const piv = new THREE.Group(); piv.position.set(-0.25 * s, topH * (0.62 - k * 0.14), sd * 0.18 * s); piv.add(w);
      piv.userData = { sd, base: sd > 0 ? -Math.PI / 2 - 0.45 : Math.PI / 2 + 0.45, tilt: (k - 1) * 0.35 * (pairs > 1 ? 1 : 0) - 0.1, k };
      w.scale.set(1 - k * 0.2, 1 - k * 0.2, 1); body.add(piv); e.wings.push(piv);
    }
  }
  // ── 망토 ──
  if (B.cape) {
    const h = topH * 0.72, geo = new THREE.PlaneGeometry(0.85 * s, h, 4, 8);
    const pos = geo.attributes.position; for (let i = 0; i < pos.count; i++) { const y = pos.getY(i), t = (h / 2 - y) / h; pos.setX(i, pos.getX(i) * (1 + t * 0.7)); pos.setZ(i, -Math.pow(t, 1.5) * 0.25 * s); }
    geo.translate(0, -h / 2, 0); geo.computeVertexNormals();
    const cape = new THREE.Mesh(geo, lam(B.cape, { side: THREE.DoubleSide, emissive: B.cape, emissiveIntensity: 0.15 }));
    const piv = new THREE.Group(); piv.position.set(-0.22 * s, topH * 0.78, 0); piv.rotation.y = -Math.PI / 2; piv.add(cape);
    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.22 * s, 0.035 * s, 6, 16, Math.PI), lam('#e8b840', { emissive: '#ff9020', emissiveIntensity: 0.3 })); trim.rotation.set(Math.PI / 2, 0, 0); trim.position.y = 0.02; piv.add(trim);
    body.add(piv); e.cape = piv; e.capeGeo = geo; e.capeBase = Float32Array.from(pos.array);
  }
  // ── 깃발 (족장) ──
  if (B.banner) for (const sd of [-1, 1]) {
    const pole = new THREE.Mesh(Cyl(0.03 * s, 0.03 * s, 1.6 * s, 6), lam('#5a3820')); pole.position.set(-0.3 * s, topH * 0.9, sd * 0.3 * s); pole.rotation.x = sd * 0.25; body.add(pole);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.5 * s, 0.7 * s), lam(B.banner, { side: THREE.DoubleSide })); fl.position.set(-0.3 * s, topH * 0.9 + 0.5 * s, sd * (0.3 * s + 0.2 * s)); fl.rotation.set(sd * 0.25, Math.PI / 2, 0); body.add(fl); (e.flags = e.flags || []).push(fl);
  }
  // ── 주위를 도는 것 ──
  const orb = new THREE.Group(); orb.position.y = topH * EL * 0.55; fx.add(orb); e.orb = orb;
  const n = B.orbit === 'gear' || B.orbit === 'eye' ? 4 : 6;
  for (let i = 0; i < n; i++) { const o = orbitObj(B.orbit, B.c, B.c2, sz); const a = (i / n) * Math.PI * 2; o.position.set(Math.cos(a) * 2.2 * sz, 0, Math.sin(a) * 2.2 * sz); o.userData.ph = a; orb.add(o); }
  // ── 눈빛 ──
  if (e.hero) for (const zz of [-0.1, 0.1]) { const ey = glowSp(B.c2 === '#ffffff' ? B.c : B.c2, 0.25 * s, 0.9); ey.position.set(0.3 * s, topH * 0.86, zz * s); body.add(ey); }
  // 몸 테두리를 그 보스 빛깔로
  for (const m of e.mats || []) if (m.emissive) { m.emissive.set(B.c).multiplyScalar(0.35); m.emissiveIntensity = 0.35; m.userData.em0 = { c: m.emissive.getHex(), i: 0.35 }; }
  e.emberT = 0;
}
/** 동료 발밑의 빛나는 마법진 (나는 금빛, 동료는 보랏빛) */
function footCircle(e, me) {
  const col = me ? '#ffb428' : '#b048ff';
  const g = new THREE.Group(); g.position.y = 0.05;
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.0), new THREE.MeshBasicMaterial({ map: runeTex(), color: col, transparent: true, opacity: 0.9, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2; g.add(disc);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.95, 28), new THREE.MeshBasicMaterial({ map: glowTex, color: col, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.01; g.add(glow);
  e.root.add(g); e.foot = { g, disc, glow };
}
const BFX = {
  ember: ['#ff5020', '#ffa040', 1, 'up'], spore: ['#c0ff70', '#fff0a0', 0.6, 'float'], smoke: ['#402858', '#7040a0', 0.5, 'smoke'], spark: ['#a0f0ff', '#ffffff', 1.4, 'up'],
  snow: ['#ffffff', '#c8f0ff', 0.8, 'fall'], bubble: ['#a0f0ff', '#e0ffff', 0.6, 'float'], gold: ['#ffd040', '#fff0a0', 0.9, 'up'], petal: ['#ffb0e0', '#fff0ff', 0.7, 'fall'],
  wisp: ['#70f0c0', '#c0fff0', 0.7, 'float'], feather: ['#d8b0ff', '#ffffff', 0.6, 'fall'], star: ['#c0a0ff', '#ffffff', 1.0, 'float'],
};
function bossAnim(dt, now) {
  for (const e of S.players.values()) if (e.foot) { e.foot.disc.rotation.z += dt * 0.5; e.foot.glow.material.opacity = 0.35 + Math.sin(now * 2.5) * 0.12; e.foot.g.visible = !(e.d && e.d.dead); }
  for (const e of S.mobs.values()) {
    if (!e.bossFx) continue;
    const B = e.look || bossLook(e.def.id), sz = e.def.size || 1;
    e.bossFx.position.copy(e.root.position);
    const hpf = e.hp / Math.max(1, e.mhp), enr = hpf < 0.33, ph2 = hpf < 0.66, sp = enr ? 2.2 : ph2 ? 1.5 : 1;
    // 힘이 빠질수록 붉게 타오름
    const tint = enr ? '#ff2040' : B.c;
    e.rune1.rotation.z += dt * 0.5 * sp; e.rune2.rotation.z -= dt * 0.9 * sp; e.rune3.rotation.z += dt * 0.2 * sp;
    const pulse = 0.5 + Math.sin(now * (enr ? 7 : 2.5)) * 0.25;
    e.rune1.material.color.set(tint); e.rune3.material.color.set(tint);
    const K = enr ? 1 : (e.fxK || 1);
    e.rune1.material.opacity = (0.22 + pulse * 0.25) * K; e.rune3.material.opacity = (ph2 ? 0.14 + pulse * 0.15 : 0.1) * K; e.rune2.material.opacity = 0.3 * K;
    e.redSp.material.opacity = ((enr ? 0.35 : 0.14) + pulse * 0.12) * K; if (enr) e.redSp.material.color.set('#ff3040');
    e.disc.material.opacity = (0.1 + pulse * 0.1) * K;
    e.darkSp.material.rotation += dt * 0.3;
    e.shards.rotation.y += dt * 0.25 * sp;
    for (const m of e.shards.children) { m.position.y = (0.6 + Math.sin(now * 1.8 + m.userData.ph * 3) * 0.25) * sz; m.rotation.y += dt * 1.5; }
    e.pillars.forEach((p, i) => { p.material.opacity = ((ph2 ? 0.22 : 0.12) + Math.sin(now * 2 + i) * 0.05) * K; p.material.color.set(tint); });
    for (const [h, v] of e.halos) h.rotation.z += dt * v * sp;
    if (e.crown) {
      e.crown.position.y = (e.topH || 1.5) + 0.15 * sz + Math.sin(now * 1.6) * 0.03 * sz;
      e.crown.traverse((o) => { if (o.userData.spin) o.rotation.y += dt * o.userData.spin; if (o.userData.spinZ) o.rotation.z += dt * o.userData.spinZ; if (o.userData.flick !== undefined) o.scale.y = 0.8 + Math.sin(now * 12 + o.userData.flick) * 0.25; if (o.userData.bob !== undefined) o.position.y = (0.2 + Math.sin(now * 3 + o.userData.bob) * 0.03) * sz; });
    }
    for (const w of e.wings) { const U = w.userData, f = Math.sin(now * (enr ? 4 : 2.2) + U.k * 0.6) * 0.28; w.rotation.set(U.tilt + f * 0.3, U.base + U.sd * f, 0); }
    if (e.cape) { // 바람에 펄럭이는 망토
      const pos = e.capeGeo.attributes.position, b = e.capeBase;
      for (let i = 0; i < pos.count; i++) { const y = b[i * 3 + 1], x = b[i * 3], t = -y / ((e.topH || 1.5) * 0.72); pos.setZ(i, b[i * 3 + 2] - Math.sin(now * 3 + t * 4 + x * 3) * 0.08 * t * sz - (e.mv ? 0.25 * t * sz : 0)); }
      pos.needsUpdate = true;
    }
    if (e.flags) for (const fl of e.flags) fl.rotation.z = Math.sin(now * 4 + fl.position.z) * 0.15;
    e.orb.rotation.y += dt * 0.7 * sp;
    e.orb.position.y = (e.topH || 1.5) * (e.elite || 1) * 0.55 + Math.sin(now * 1.3) * 0.15;
    for (const o of e.orb.children) { o.position.y = Math.sin(now * 2 + o.userData.ph * 2) * 0.3 * sz; o.rotation.y += dt * 2; o.rotation.x = Math.sin(now + o.userData.ph) * 0.4; }
    // 날리는 것
    e.emberT -= dt;
    if (e.emberT <= 0) {
      const P = BFX[B.fx] || BFX.ember;
      e.emberT = (enr ? 0.025 : 0.06) / P[2];
      const p = e.root.position, a = Math.random() * 6.28, r = Math.random() * 2.4 * sz, col = Math.random() < 0.5 ? P[0] : P[1];
      const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      if (P[3] === 'fall') particle(x, 4 + Math.random() * 2, z, col, { vx: (Math.random() - 0.5) * 0.8, vy: -0.8, grav: 0.2, life: 2.2, size: 0.28 });
      else if (P[3] === 'float') particle(x, 0.3 + Math.random() * 1.5, z, col, { vy: 0.5 + Math.random() * 0.6, grav: -0.1, life: 2.0, size: 0.3 });
      else if (P[3] === 'smoke') particle(x, 0.2, z, col, { vy: 0.8, grav: -0.2, life: 1.8, size: 0.7 });
      else particle(x, 0.2, z, col, { vy: 1.5 + Math.random() * 2, grav: -0.6, life: 1.2, size: 0.25 });
      if (enr && Math.random() < 0.3) particle(p.x + Math.cos(a) * 3.2 * sz, 0.2, p.z + Math.sin(a) * 3.2 * sz, '#ff3020', { vy: 3, grav: -0.5, life: 0.9, size: 0.35 });
    }
  }
}
/** 보스 등장 연출: 땅이 울리고 붉은 기둥 */
function bossIntro(id) {
  const e = S.mobs.get(id); if (!e) return;
  const p = e.root.position;
  S.shake = Math.max(S.shake, 0.9);
  ring(p.x, p.z, 9, '#ff3050', { life: 1.4, width: 0.6 }); ring(p.x, p.z, 5, '#ffa040', { life: 1.0 });
  pillar(p.x, p.z, 1.6, 9, '#ff3050', 1.2);
  burst(p.x, 1.5, p.z, '#ff6030', 60, 7, { life: 1.4 });
  if (window.Sound) window.Sound.play('roar');
}
/** 무기 외형 (별 토큰): 무기 색을 물들이고 빛나게, 무지개는 색이 돌아요, 반짝이는 별가루가 맺혀요 */
function applyWSkin(H, k) {
  const W = k && S.cat && S.cat.wskins && S.cat.wskins[k];
  if (!W || k === 'none') return null;
  const mats = [], sparks = [];
  for (const w of [H.wr, H.wl]) if (w) {
    w.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); if (W.c) { o.material.color.lerp(new THREE.Color(W.c), 0.7); o.material.emissive.set(W.c); } o.material.emissiveIntensity = W.glow || 0.2; mats.push(o.material); } });
    if (W.sparkle) {
      H.inner.updateMatrixWorld(true);
      const sz = new THREE.Box3().setFromObject(w).getSize(new THREE.Vector3()), L = Math.max(sz.x, sz.y, sz.z) / (w.getWorldScale(new THREE.Vector3()).x || 1);
      for (let i = 0; i < 3; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, color: W.c || '#fff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); sp.scale.setScalar(L * 0.3); sp.position.set(0, L * (0.25 + i * 0.25), 0); w.add(sp); sparks.push(sp); }
    }
  }
  return { mats, sparks, rainbow: !!W.rainbow, glow: W.glow || 0.2 };
}
function wskinAnim(K, t) {
  if (!K) return;
  if (K.rainbow) for (const m of K.mats) { m.emissive.setHSL((t * 0.25) % 1, 0.9, 0.55); m.color.setHSL((t * 0.25 + 0.1) % 1, 0.8, 0.7); }
  else for (const m of K.mats) m.emissiveIntensity = K.glow * (0.8 + Math.sin(t * 3) * 0.25);
  K.sparks.forEach((sp, i) => { const f = (t * 1.2 + i / 3) % 1; sp.material.opacity = Math.sin(f * Math.PI); sp.material.rotation = t * 2 + i; });
}
// ───────── 놀이터: 별똥별 받기 ─────────
let MG_GEO = null;
function mgGeo() {
  if (MG_GEO) return MG_GEO;
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? 0.17 : 0.4; i ? sh.lineTo(Math.cos(a) * q, Math.sin(a) * q) : sh.moveTo(Math.cos(a) * q, Math.sin(a) * q); }
  MG_GEO = new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }).center();
  return MG_GEO;
}
function mgUpdate(mg) {
  if (!S.mgStars) S.mgStars = new Map();
  const seen = new Set();
  for (const [id, x, y, d, k] of mg ? mg.st : []) {
    seen.add(id);
    let e = S.mgStars.get(id);
    if (!e) {
      const g = new THREE.Group();
      let body;
      if (k === 2) { // 먹구름
        body = new THREE.Group();
        for (const [px, py, pz, r] of [[0, 0, 0, 0.42], [0.35, -0.05, 0.1, 0.3], [-0.35, -0.05, -0.1, 0.32], [0.1, 0.15, -0.25, 0.28]]) { const m = new THREE.Mesh(Sph(r, 10, 8), lam('#6a6478')); m.position.set(px, py, pz); body.add(m); }
        const bolt = new THREE.Mesh(Cone(0.12, 0.5, 4), lam('#ffe040', { emissive: '#ffd020', emissiveIntensity: 0.8 })); bolt.position.y = -0.5; bolt.rotation.z = Math.PI; body.add(bolt);
      } else {
        const col = k === 1 ? '#ffb020' : '#fff080';
        body = new THREE.Mesh(mgGeo(), lam(col, { emissive: col, emissiveIntensity: k === 1 ? 0.9 : 0.6 }));
        if (k === 1) body.scale.setScalar(1.35);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
        glow.scale.setScalar(k === 1 ? 2.2 : 1.5); g.add(glow);
      }
      g.add(body);
      const mark = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.75, 24), new THREE.MeshBasicMaterial({ color: k === 2 ? '#8060a0' : '#ffe060', transparent: true, opacity: 0.6, depthWrite: false }));
      mark.rotation.x = -Math.PI / 2; mark.position.set(x, 0.05, y);
      S.dyn.add(g); S.dyn.add(mark);
      e = { g, body, mark, x, y, k, land: 0 };
      S.mgStars.set(id, e);
    }
    e.d = d; e.at = performance.now() / 1000;
  }
  for (const [id, e] of S.mgStars) if (!seen.has(id)) { S.dyn.remove(e.g); S.dyn.remove(e.mark); S.mgStars.delete(id); }
}
// ───────── 마을 이벤트 (고양이 · 풍선 · 보물) ─────────
function tevUpdate(tev) {
  if (!S.tevObj) S.tevObj = new Map();
  const seen = new Set();
  for (const [id, k, x, y, c] of tev ? tev.pts : []) {
    seen.add(id);
    if (S.tevObj.has(id)) continue;
    const g = new THREE.Group(); g.position.set(x, 0, y);
    if (k === 'cat') {
      const C = buildCutePet('kitty');
      if (C) { C.inner.scale.setScalar(1.1); g.add(C.inner); }
      g.add(shadowDisc(0.3));
    } else if (k === 'balloon') {
      const b = new THREE.Mesh(Sph(0.42, 14, 10), lam(c, { emissive: c, emissiveIntensity: 0.25 })); b.scale.set(1, 1.18, 1); b.position.y = 2.2; g.add(b);
      const knot = new THREE.Mesh(Cone(0.08, 0.12, 6), lam(c)); knot.position.y = 1.68; knot.rotation.z = Math.PI; g.add(knot);
      const str = new THREE.Mesh(Cyl(0.012, 0.012, 1.6, 4), lam('#ffffff')); str.position.y = 0.85; g.add(str);
      const hl = new THREE.Mesh(Sph(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7 })); hl.position.set(-0.15, 2.4, 0.3); g.add(hl);
      g.add(shadowDisc(0.3));
    } else {
      const gem = new THREE.Mesh(Oct(0.32), lam('#a0f0ff', { emissive: '#60d0ff', emissiveIntensity: 0.7 })); gem.position.y = 0.7; gem.scale.set(1, 1.4, 1); g.add(gem);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#a0f0ff', transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false })); glow.scale.setScalar(2); glow.position.y = 0.7; g.add(glow);
    }
    S.dyn.add(g);
    S.tevObj.set(id, { g, k, x, y, ph: Math.random() * 6 });
  }
  for (const [id, e] of S.tevObj) if (!seen.has(id)) { S.dyn.remove(e.g); S.tevObj.delete(id); }
}
function tevAnim(now) {
  if (!S.tevObj) return;
  for (const e of S.tevObj.values()) {
    if (e.k === 'balloon') { e.g.position.y = Math.sin(now * 1.6 + e.ph) * 0.18; e.g.rotation.z = Math.sin(now * 1.1 + e.ph) * 0.06; }
    else if (e.k === 'gem') { e.g.children[0].rotation.y = now * 2; e.g.children[0].position.y = 0.7 + Math.sin(now * 3 + e.ph) * 0.12; }
    else { e.g.rotation.y = Math.sin(now * 0.7 + e.ph) * 1.2; e.g.position.y = Math.abs(Math.sin(now * 3 + e.ph)) * 0.08; }
  }
}
function mgAnim(now) {
  if (!S.mgStars) return;
  for (const e of S.mgStars.values()) {
    const d = Math.max(0, e.d - (now - e.at)); // 남은 낙하 시간 (부드럽게)
    if (d <= 0 && !e.landed) { e.landed = 1; if (e.k !== 2) ring(e.x, e.y, 1.1, '#fff0a0', { life: 0.35 }); }
    const y = d > 0 ? 0.7 + d * 9 : 0.7 + Math.sin(now * 4 + e.x) * 0.12;
    e.g.position.set(e.x + d * 1.5, y, e.y);
    e.body.rotation.y = now * (e.k === 2 ? 0.8 : 3);
    e.mark.material.opacity = d > 0 ? 0.25 + (1 - Math.min(1, d)) * 0.5 : 0.35 + Math.sin(now * 6) * 0.15;
    e.mark.scale.setScalar(d > 0 ? 0.6 + (1 - Math.min(1, d)) * 0.4 : 1);
  }
}
function dgUpdate(dg) {
  S.dgState = dg;
  if (!dg || !S.dgDoors) return;
  const open = new Set(dg.o);
  for (const [id, e] of S.dgDoors) {
    const o = open.has(id);
    if (o !== !!e.isOpen) { e.isOpen = o; const c = o ? '#60ff90' : '#ff5050'; e.rune.material = lam(c, { emissive: c, emissiveIntensity: 0.9 }); e.sp.material.color.set(c); }
  }
  for (const [id, e] of S.dgParts) {
    const on = dg.l[id] ? 1 : 0;
    if (e.lever != null) continue;
    if (on === e.on) continue;
    e.on = on;
    if (e.flame) e.flame.visible = !!on;
    if (e.top && e.top.material) e.top.material.emissiveIntensity = on ? 1 : (e.pz === 'order' ? 0.15 : 0);
    if (e.glow) e.glow.material.opacity = on ? 0.7 : (e.pz === 'order' ? 0.1 : 0);
  }
}
function dgAnim(dt, now) {
  if (!S.dgDoors) return;
  for (const e of S.dgDoors.values()) {
    const tgt = e.isOpen ? -4.2 : 0; e.bars.position.y += (tgt - e.bars.position.y) * Math.min(1, dt * 3);
    e.rune.rotation.y += dt * 1.5; e.sp.material.opacity = 0.4 + Math.sin(now * 3 + e.g.position.x) * 0.15;
  }
  for (const e of S.dgParts.values()) {
    if (e.flame && e.flame.visible) { e.flame.scale.set(1 + Math.sin(now * 13 + e.g.position.x) * 0.1, 1 + Math.sin(now * 17) * 0.15, 1); }
    if (e.pz === 'order' && e.top) { e.top.rotation.y += dt; e.top.position.y = 1.6 + Math.sin(now * 2 + e.g.position.x) * 0.1; }
    if (e.flash > 0) { e.flash -= dt; const f = Math.max(0, e.flash); if (e.top) e.top.material.emissiveIntensity = Math.max(e.on ? 1 : 0.15, f * 2); if (e.glow) e.glow.material.opacity = Math.max(e.on ? 0.7 : 0.1, f * 1.2); }
  }
}

function setZone(zid) {
  if (zid === S.zoneId) return;
  S.zoneId = zid;
  const cat = S.cat;
  const map = cat.maps[zid], zd = cat.zones[zid], theme = cat.themes[map.theme];
  if (S.zoneGroup) { S.scene.remove(S.zoneGroup); S.zoneGroup.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map) o.material.map.dispose(); }); }
  for (const coll of [S.players, S.mobs, S.projs, S.gzs, S.warns, S.drops]) { for (const e of coll.values()) { S.dyn.remove(e.obj || e.root || e); if (e.pet) S.dyn.remove(e.pet.root); } coll.clear(); }
  for (const o of [...S.dyn.children]) if (o.userData.pet) S.dyn.remove(o); // 혹시 남은 펫도 정리
  if (S.houses) { for (const H of S.houses.values()) S.dyn.remove(H.grp); S.houses.clear(); }
  if (S.tevObj) { for (const e of S.tevObj.values()) S.dyn.remove(e.g); S.tevObj.clear(); }
  S.parts.length = 0;
  for (const arr of [S.rings, S.flashes, S.beams, S.fxo]) { for (const e of arr) S.dyn.remove(e.obj); arr.length = 0; }
  S.texts.length = 0;
  const grp = new THREE.Group(); S.zoneGroup = grp; S.scene.add(grp);
  // 하늘 · 안개를 크림빛으로 살짝 물들여 그림책처럼
  S.scene.background = C(theme.sky).lerp(C('#f4e4c4'), 0.22);
  S.scene.fog = new THREE.Fog(C(theme.fog).lerp(C('#efdcbc'), 0.3), 44, 92);
  S.hemi.color.set(theme.light).lerp(C('#ffffff'), 0.45); S.hemi.groundColor.set(shade(theme.ground, 0.7)).lerp(C('#a08060'), 0.3);
  const dark = ['cave', 'star', 'volcano', 'deep', 'abyss', 'nebula'].includes(map.theme);
  S.hemi.intensity = dark ? 1.05 : 1.15;
  S.sun.color.set(theme.light).lerp(C('#fff4e0'), 0.45); S.sun.intensity = map.theme === 'cave' ? 1.5 : dark ? 1.7 : 2.6;
  // 바깥 땅 + 지역 바닥
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(map.w + 120, map.h + 120), new THREE.MeshLambertMaterial({ color: shade(theme.ground, 0.75) }));
  outer.rotation.x = -Math.PI / 2; outer.position.set(map.w / 2, -0.05, map.h / 2); outer.receiveShadow = true; grp.add(outer);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(map.w, map.h), new THREE.MeshLambertMaterial({ map: paintGround(map, theme) }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(map.w / 2, 0, map.h / 2); ground.receiveShadow = true; grp.add(ground);
  S.ground = ground;
  // 보스 방 위험지대 (용암 · 독 늪 · 얼음판…): 은은하게 일렁여요
  S.hzMesh = [];
  if (map.arena && map.arena.hz) for (const h of map.arena.hz) {
    const H = (cat.hazards || {})[h.k] || { c: '#ff6020' };
    const m = new THREE.Mesh(new THREE.CircleGeometry(h.r, 32), new THREE.MeshBasicMaterial({ color: H.c, transparent: true, opacity: 0.45, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(h.x, 0.035, h.y); grp.add(m);
    const rim = new THREE.Mesh(new THREE.RingGeometry(h.r - 0.12, h.r, 36), new THREE.MeshBasicMaterial({ color: H.c, transparent: true, opacity: 0.8, depthWrite: false }));
    rim.rotation.x = -Math.PI / 2; rim.position.set(h.x, 0.04, h.y); grp.add(rim);
    S.hzMesh.push([m, Math.random() * 6]);
  }
  // 물 (반짝이는 물결이 흘러요)
  S.waterTex = null;
  const wt = map.water;
  if (wt && wt.k) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const wg = c.getContext('2d');
    wg.fillStyle = '#66c0e8'; wg.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 26; i++) { wg.strokeStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.35})`; wg.lineWidth = 1.5 + Math.random() * 1.5; const x = Math.random() * 128, y = Math.random() * 128, L = 8 + Math.random() * 14; wg.beginPath(); wg.moveTo(x, y); wg.quadraticCurveTo(x + L / 2, y - 3, x + L, y); wg.stroke(); }
    const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(0.25, 0.25); if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
    S.waterTex = tex;
    const wm = new THREE.MeshLambertMaterial({ map: tex, transparent: true, opacity: 0.88, emissive: '#2a6080', emissiveIntensity: 0.25, depthWrite: false });
    const put = (geo) => { const m = new THREE.Mesh(geo, wm); m.rotation.x = -Math.PI / 2; m.position.y = 0.04; m.renderOrder = 1; grp.add(m); return m; };
    // 월드 좌표를 UV로 (물결이 이어지게)
    const worldUV = (geo, ox, oy) => { const pa = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < pa.count; i++) uv.setXY(i, pa.getX(i) + ox, -pa.getY(i) + oy); };
    if (wt.seaX) { const W = wt.seaX + 60, y0 = (wt.sy || 0) - 0.2, H = map.h + 60 - y0, geo = new THREE.PlaneGeometry(W, H); worldUV(geo, wt.seaX - W / 2, y0 + H / 2); const m = put(geo); m.position.x = wt.seaX - W / 2; m.position.z = y0 + H / 2; }
    for (const cc of wt.circles) { const geo = new THREE.CircleGeometry(cc.r + 0.2, 40); worldUV(geo, cc.x, cc.y); const m = put(geo); m.position.x = cc.x; m.position.z = cc.y; }
    if (wt.river) {
      const pts = wt.river, pos = [], uvs = [], idx = [], hw = wt.rw + 0.2;
      pts.forEach(([x, y], i) => {
        const [ax, ay] = pts[Math.max(0, i - 1)], [bx, by] = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / L, ny = (bx - ax) / L;
        for (const sd of [-1, 1]) { const px = x + nx * hw * sd, py = y + ny * hw * sd; pos.push(px, 0.04, py); uvs.push(px, py); }
        if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
      });
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, wm); m.renderOrder = 1; grp.add(m);
      // 둥근 끝을 원으로 메움
      for (const [x, y] of pts) { const cg = new THREE.CircleGeometry(hw, 16); worldUV(cg, x, y); const cm = put(cg); cm.position.x = x; cm.position.z = y; cm.position.y = 0.039; }
    }
    // 나무 다리 (건널 수 있어요)
    if (wt.bridges && wt.bridges.length) {
      const wood = new THREE.MeshLambertMaterial({ color: '#b07c48' }), dark = new THREE.MeshLambertMaterial({ color: '#7a5030' });
      const L = (wt.rw + 1.6) * 2;
      for (const br of wt.bridges) {
        const bg = new THREE.Group();
        const n = Math.round(L / 0.42);
        for (let i = 0; i < n; i++) { const u = -L / 2 + (i + 0.5) * (L / n), arch = 0.12 + Math.cos((u / L) * Math.PI) * 0.22; const pl = new THREE.Mesh(new THREE.BoxGeometry(L / n - 0.05, 0.1, 2.4), i % 2 ? wood : new THREE.MeshLambertMaterial({ color: '#c08c58' })); pl.position.set(u, arch, 0); pl.castShadow = pl.receiveShadow = true; bg.add(pl); }
        for (const sd of [-1.15, 1.15]) {
          for (let i = 0; i <= 4; i++) { const u = -L / 2 + 0.2 + (i * (L - 0.4)) / 4, arch = 0.12 + Math.cos((u / L) * Math.PI) * 0.22; const po = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.75, 0.14), dark); po.position.set(u, arch + 0.37, sd); po.castShadow = true; bg.add(po); }
          const rail = new THREE.Mesh(new THREE.BoxGeometry(L - 0.2, 0.1, 0.12), wood); rail.position.set(0, 0.82, sd); bg.add(rail);
        }
        bg.position.set(br.x, 0, br.y); bg.rotation.y = -(br.a + Math.PI / 2); grp.add(bg);
      }
    }
  }
  // 소품 (하나로 합치기)
  let seed = zid * 7919 + 17;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const geos = [];
  const addGlow = (x, y, z, color, size) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })); sp.position.set(x, y, z); sp.scale.setScalar(size); grp.add(sp); S.glows.push(sp); };
  S.glows = []; S.fxStatic = [];
  const modelGeos = new Map(); // 재질 → 지오메트리 목록 (모델 소품을 재질별로 하나로 합침)
  const tmpC = new THREE.Color();
  for (const p of map.props) {
    const pm = A.ready ? propModel(p.k, map.theme, rnd, p) : null;
    if (pm) {
      for (const [pack, name, sc, tint, off = [0, 0, 0], rotOff = 0] of pm) {
        const pieces = propPieces(pack, name); if (!pieces) continue;
        const base = M4([p.x, 0, p.y], [0, (p.rot || 0) + rotOff, 0], 1)
          .multiply(M4(off, [0, 0, 0], sc * (p.s || 1)));
        tmpC.set(tint || '#ffffff');
        for (const { geo, mat } of pieces) {
          const g = geo.clone(); g.applyMatrix4(base);
          const n = g.attributes.position.count, col = new Float32Array(n * 3);
          for (let i = 0; i < n; i++) { col[i * 3] = tmpC.r; col[i * 3 + 1] = tmpC.g; col[i * 3 + 2] = tmpC.b; }
          g.setAttribute('color', new THREE.BufferAttribute(col, 3));
          if (!modelGeos.has(mat)) modelGeos.set(mat, []);
          modelGeos.get(mat).push(g);
        }
      }
      if (p.k === 'lamp') addGlow(p.x, 2.2 * (p.s || 1), p.y, '#ffd890', 1.6);
      if (p.k === 'torch') addGlow(p.x, 1.1, p.y, '#ffa040', 1.4);
      continue;
    }
    const { P, G } = propParts(p.k, map.theme, rnd, p);
    const base = M4([p.x, 0, p.y], [0, p.rot, 0], p.s);
    for (const [geo, color, pos, rot, sc] of P) {
      const m = M4(pos || [0, 0, 0], rot || [0, 0, 0], sc || 1);
      geos.push(colored(geo, color, base.clone().multiply(m)));
    }
    for (const [gx, gy, gz, col, size] of G) { const v = new THREE.Vector3(gx, gy, gz).applyMatrix4(base); addGlow(v.x, v.y, v.z, col, size * p.s); }
  }
  // 마을 사람·석상
  S.npcs = [];
  S.walkers = [];
  if (map.town && A.ready && map.play) {
    // 거리를 오가는 마을 사람 (말은 안 걸어요) — 큰길 교차점을 따라 걸어요
    // 큰길(본길 + 옆길)의 끝점 · 교차점을 이어 걸을 길 그래프를 만듦
    const lines = [[22, 3, 22, map.h - 3], ...(map.side || [])];
    const WP = [], idx = (x, y) => { let k = WP.findIndex(([a, b]) => Math.hypot(a - x, b - y) < 0.6); if (k < 0) { WP.push([x, y]); k = WP.length - 1; } return k; };
    const onL = lines.map(() => []);
    lines.forEach(([ax, ay, bx, by], li) => { onL[li].push(idx(ax, ay), idx(bx, by)); });
    lines.forEach((A, i) => lines.forEach((B, j) => {
      if (j <= i) return;
      const hA = A[1] === A[3], hB = B[1] === B[3]; if (hA === hB) return;
      const [H, V] = hA ? [A, B] : [B, A], x = V[0], y = H[1];
      if (x < Math.min(H[0], H[2]) - 0.5 || x > Math.max(H[0], H[2]) + 0.5 || y < Math.min(V[1], V[3]) - 0.5 || y > Math.max(V[1], V[3]) + 0.5) return;
      const k = idx(x, y); onL[i].push(k); onL[j].push(k);
    }));
    const nb = WP.map(() => new Set());
    lines.forEach(([ax, ay, bx, by], li) => {
      const hz = ay === by, ks = [...new Set(onL[li])].sort((p, q) => (hz ? WP[p][0] - WP[q][0] : WP[p][1] - WP[q][1]));
      for (let t = 1; t < ks.length; t++) { nb[ks[t]].add(ks[t - 1]); nb[ks[t - 1]].add(ks[t]); }
    });
    const nbA = nb.map((x) => [...x]);
    const cols = ['#e88a6a', '#6a9ae8', '#8ac870', '#d8a040', '#b08ae0', '#e07aa0'];
    for (let i = 0; i < 14; i++) {
      const fake = { id: 'walker' + i + zid, name: '주민' + i, role: ['quest', 'shop', 'bank', 'style', 'craft', 'quest', 'medal'][i % 7], look: { cloth: cols[(i + zid) % cols.length] } };
      const L = npcLook(fake);
      const H = makeHero({ ...L.spec, r: null, l: null, st: 'fist', cloth: fake.look.cloth, scale: L.scale * 0.95, cos: L.cos, hat: L.cos.hat, cape: L.cos.cape });
      const root = new THREE.Group(); root.add(H.inner); root.add(shadowDisc(0.4));
      const a = (i * 7) % WP.length; root.position.set(WP[a][0], 0, WP[a][1]); grp.add(root);
      S.walkers.push({ H, root, x: WP[a][0], y: WP[a][1], at: a, to: nbA[a][0] ?? a, wp: WP, nb: nbA, wait: i * 1.3, sp: 1.6 + (i % 3) * 0.3, f: 0 });
    }
    // 놀이터 · 정원 · 연못가를 통통 뛰어다니는 작은 친구들
    const homes = [[56, 10], [64, 10], [66, 34], [54, 26], [72, 14], [30, 30], [14, 12], [56, 64], [97, 40], [100, 26], [76, 60], [30, 58], [112, 40], [12, 74]];
    ['kitty', 'chick', 'puppy', 'hamster', 'goldbun', 'fox', 'duck', 'bird', 'lopbun', 'frog', 'sheep', 'shiba', 'snail', 'hedgehog'].forEach((k, i) => {
      const C = buildCutePet(k); if (!C) return;
      const root = new THREE.Group(), body = new THREE.Group(); body.add(C.inner); root.add(body); root.add(shadowDisc(0.25));
      const [hx, hy] = homes[i]; root.position.set(hx, 0, hy); grp.add(root);
      S.walkers.push({ critter: C, root, body, x: hx, y: hy, hx, hy, tx: hx, ty: hy, wait: Math.random() * 3, sp: 1.8, f: 0 });
    });
  }
  if (map.town) {
    for (const n of cat.npcs) {
      if ((n.z || 0) !== zid) continue;
      if (n.statue) {
        const base = M4([n.x, 0, n.y]);
        for (const [geo, col, pos, rot, sc] of [[Cyl(1.0, 1.2, 0.5, 8), '#b8b0a8', [0, 0.25, 0]], [Cyl(0.6, 0.7, 0.6, 8), '#c8c0b8', [0, 0.8, 0]], [Oct(0.6), '#fff0a0', [0, 2.2, 0], [0, 0.4, 0], [0.8, 1.3, 0.8]]]) geos.push(colored(geo, col, base.clone().multiply(M4(pos, rot || [0, 0, 0], sc || 1))));
        addGlow(n.x, 2.2, n.y, '#ffe890', 3.5);
        S.npcs.push({ n, y: 3.4 });
        continue;
      }
      if (A.ready) {
        const L = npcLook(n);
        const H = makeHero({ ...L.spec, cloth: n.look.cloth, scale: L.scale, cos: L.cos, hat: L.cos.hat, cape: L.cos.cape });
        const root = new THREE.Group(); root.add(H.inner); root.position.set(n.x, 0, n.y); root.rotation.y = -Math.PI / 2;
        root.add(shadowDisc(0.45));
        { const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 32), new THREE.MeshBasicMaterial({ color: '#8cf0c0', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; root.add(ring); }
        grp.add(root);
        S.npcs.push({ n, y: 2.3 * L.scale / 0.8 + (L.cos.hat && !['none', 'auto'].includes(L.cos.hat) ? 0.25 : 0), H, next: 3 + Math.random() * 5 });
        continue;
      }
      const h = buildHuman({ hair: n.look.hair, cloth: n.look.cloth, hat: n.look.hat, hatColor: shade(n.look.cloth, 0.8), weapon: n.role === 'master' ? 'sword' : n.role === 'story' ? 'staff' : null });
      h.root.position.set(n.x, 0, n.y); h.root.rotation.y = -Math.PI / 2; // 남쪽(+y)을 바라봄
      grp.add(h.root);
      S.npcs.push({ n, y: 2.1, h });
    }
  }
  if (geos.length) {
    const merged = mergeGeometries(geos); merged.computeVertexNormals();
    const mesh = new THREE.Mesh(merged, A.ready ? VTOON : VCOL); mesh.castShadow = true; mesh.receiveShadow = true; grp.add(mesh);
  }
  for (const [mat, list] of modelGeos) {
    const merged = mergeGeometries(list); if (!merged) continue;
    const mesh = new THREE.Mesh(merged, toon(mat, { vertexColors: true }));
    mesh.castShadow = true; mesh.receiveShadow = true; grp.add(mesh);
  }
  if (A.ready) { addGrass(grp, map, theme, rnd); addFlowers(grp, map, rnd); }
  // 차원문 · 석상
  S.portals = [];
  for (const pt of map.portals) {
    const g = new THREE.Group(); g.position.set(pt.x, 0, pt.y);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.12, 8, 28), lam('#c8b8ff', { emissive: '#6050c0' })); ring.position.y = 1.5; ring.rotation.y = YAW; g.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.2, 28), new THREE.MeshBasicMaterial({ map: portalTex, color: pt.dungeon ? '#ff6050' : '#ffffff', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })); disc.position.y = 1.5; disc.rotation.y = YAW; g.add(disc);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 0.2, 16), lam('#b8b0c8')); base.position.y = 0.1; base.receiveShadow = true; g.add(base);
    const arch = A.ready && propPieces('spooky', 'arch');
    if (arch) { // 돌 아치 안에 빛나는 원판
      const fr = new THREE.Group(); fr.rotation.y = YAW; fr.scale.setScalar(0.62); fr.position.y = 0.15;
      if (pt.dungeon) fr.scale.setScalar(0.85); // 보스 던전 문은 크고 붉게
      for (const { geo, mat } of arch) { const m = new THREE.Mesh(geo, toon(mat, { color: new THREE.Color(pt.dungeon ? '#d8a8a0' : '#e0d8ff') })); m.castShadow = true; m.receiveShadow = true; fr.add(m); }
      g.add(fr);
      ring.visible = false;
      disc.scale.set(0.85, 1.0, 1); disc.position.y = 1.35;
      base.scale.set(1.15, 1, 0.75); base.rotation.y = YAW;
    }
    grp.add(g);
    S.portals.push({ pt, disc, ring, g });
    S.fxStatic.push(disc);
  }
  if (map.warp) {
    const g = new THREE.Group(); g.position.set(map.warp.x, 0, map.warp.y);
    const b1 = new THREE.Mesh(Cyl(0.8, 1.0, 0.4, 8), lam('#b8b0a8')); b1.position.y = 0.2; g.add(b1);
    const b2 = new THREE.Mesh(Cyl(0.45, 0.55, 0.9, 8), lam('#c8c0b8')); b2.position.y = 0.85; g.add(b2);
    const star = new THREE.Mesh(Oct(0.45), lam('#fff0a0', { emissive: '#a08830' })); star.position.y = 2.0; star.scale.set(0.8, 1.3, 0.8); g.add(star);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffe890', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })); sp.position.y = 2; sp.scale.setScalar(3); g.add(sp); S.fxStatic.push(sp);
    for (const o of g.children) o.castShadow = true;
    grp.add(g);
    S.warpStar = star;
  } else S.warpStar = null;
  // 즐길거리: 보물상자 · 축복의 제단 · 별조각 광맥
  S.acts = new Map();
  for (const q of map.chests || []) {
    const g = new THREE.Group(); g.position.set(q.x, 0, q.y); g.rotation.y = rnd() * 6;
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.6), lam('#a8683a')); box.position.y = 0.28; g.add(box);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 12, 1, false, 0, Math.PI), lam('#c07a40')); lid.rotation.z = Math.PI / 2; lid.position.y = 0.55; g.add(lid);
    for (const dx of [-0.32, 0.32]) { const band = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.64), lam('#ffd050', { emissive: '#604000' })); band.position.set(dx, 0.4, 0); g.add(band); }
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.05), lam('#ffe080', { emissive: '#806000' })); lock.position.set(0, 0.45, 0.31); g.add(lock);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffd860', transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false })); sp.position.y = 0.6; sp.scale.setScalar(2.2); g.add(sp);
    for (const o of g.children) if (o.isMesh) o.castShadow = true;
    grp.add(g); S.acts.set(q.id, { g, kind: 'c', sp });
  }
  for (const q of map.shrines || []) {
    const g = new THREE.Group(); g.position.set(q.x, 0, q.y);
    const col = { atk: '#ff7050', spd: '#70f0a0', exp: '#80b0ff', luck: '#ffe060' }[q.k];
    const b1 = new THREE.Mesh(Cyl(0.9, 1.1, 0.3, 8), lam('#d8d0c0')); b1.position.y = 0.15; g.add(b1);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; const pl = new THREE.Mesh(Cyl(0.1, 0.12, 1.4, 6), lam('#e8e0d0')); pl.position.set(Math.cos(a) * 0.7, 1, Math.sin(a) * 0.7); g.add(pl); }
    const gem = new THREE.Mesh(Oct(0.35), lam(col, { emissive: col, emissiveIntensity: 0.6 })); gem.position.y = 1.4; gem.userData.m = gem.material; g.add(gem);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })); sp.position.y = 1.4; sp.scale.setScalar(2.6); g.add(sp);
    for (const o of g.children) if (o.isMesh) o.castShadow = true;
    grp.add(g); S.acts.set(q.id, { g, kind: 's', gem, sp, label: cat.shrines[q.k].name });
  }
  for (const q of map.nodes || []) {
    const g = new THREE.Group(); g.position.set(q.x, 0, q.y);
    for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(Oct(0.28 - i * 0.04), lam('#90e8ff', { emissive: '#3090c0', emissiveIntensity: 0.7 })); c.position.set((rnd() - 0.5) * 0.7, 0.3 + rnd() * 0.2, (rnd() - 0.5) * 0.7); c.scale.set(0.8, 1.8, 0.8); c.rotation.z = (rnd() - 0.5) * 0.8; g.add(c); }
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.4), lam('#8a8aa0')); rock.position.y = 0.1; rock.scale.set(1.4, 0.5, 1.2); g.add(rock);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#80e0ff', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })); sp.position.y = 0.5; sp.scale.setScalar(1.8); g.add(sp);
    grp.add(g); S.acts.set(q.id, { g, kind: 'n', sp });
  }
  buildDungeon(grp, map);
  // 채집터: 약초 덤불 · 광석 바위 · 낚시터 · 나무 그루터기
  for (const q of map.gathers || []) {
    const g = new THREE.Group(); g.position.set(q.x, 0, q.y); g.rotation.y = q.f != null ? -q.f : rnd() * 6;
    let bob = null;
    if (q.k === 'herb') {
      for (let i = 0; i < 5; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), lam(['#6ab858', '#82c860', '#58a050'][i % 3])); l.position.set((rnd() - 0.5) * 0.7, 0.22 + rnd() * 0.15, (rnd() - 0.5) * 0.7); l.scale.set(1, 0.7, 1); g.add(l); }
      for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), lam(['#ff90b8', '#fff0a0', '#c0a0ff', '#ffffff'][i], { emissive: '#402030', emissiveIntensity: 0.3 })); f.position.set((rnd() - 0.5) * 0.6, 0.48, (rnd() - 0.5) * 0.6); g.add(f); }
    } else if (q.k === 'ore') {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55), lam('#9a9088')); rock.position.y = 0.3; rock.scale.set(1.2, 0.8, 1); g.add(rock);
      for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(Oct(0.13), lam('#ffb860', { emissive: '#804010', emissiveIntensity: 0.5 })); const a = rnd() * 6; c.position.set(Math.cos(a) * 0.45, 0.45 + rnd() * 0.2, Math.sin(a) * 0.45); c.scale.set(0.8, 1.6, 0.8); g.add(c); }
    } else if (q.k === 'fish' && map.water && map.water.k) {
      // 물가의 작은 나무 발판 + 찌
      for (let i = 0; i < 3; i++) { const pl = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.26), lam(['#b88a58', '#a87a48', '#c09060'][i])); pl.position.set(0, 0.12, (i - 1) * 0.3); g.add(pl); }
      const post = new THREE.Mesh(Cyl(0.05, 0.05, 0.5, 6), lam('#8a5a34')); post.position.set(0.4, 0.2, 0.4); g.add(post);
      const rod = new THREE.Mesh(Cyl(0.02, 0.02, 1.2, 5), lam('#c8a070')); rod.position.set(0.35, 0.55, 0); rod.rotation.z = -0.9; g.add(rod);
      bob = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), lam('#ff5050')); bob.position.set(1.1, 0.08, 0); g.add(bob);
    } else if (q.k === 'fish') {
      const pond = new THREE.Mesh(new THREE.CircleGeometry(1.25, 20), new THREE.MeshLambertMaterial({ color: '#5ab0d8', transparent: true, opacity: 0.85 })); pond.rotation.x = -Math.PI / 2; pond.position.y = 0.03; g.add(pond);
      const rim = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.45, 20), lam('#c8b890')); rim.rotation.x = -Math.PI / 2; rim.position.y = 0.025; g.add(rim);
      for (let i = 0; i < 3; i++) { const lp = new THREE.Mesh(new THREE.CircleGeometry(0.22, 8), lam('#70b858')); lp.rotation.x = -Math.PI / 2; const a = rnd() * 6; lp.position.set(Math.cos(a) * 0.8, 0.05, Math.sin(a) * 0.8); g.add(lp); }
      bob = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), lam('#ff5050')); bob.position.set(0.2, 0.08, 0.1); g.add(bob);
    } else {
      const st = new THREE.Mesh(Cyl(0.4, 0.48, 0.5, 10), lam('#9a6a40')); st.position.y = 0.25; g.add(st);
      const top = new THREE.Mesh(new THREE.CircleGeometry(0.4, 10), lam('#e8c890')); top.rotation.x = -Math.PI / 2; top.position.y = 0.51; g.add(top);
      const log = new THREE.Mesh(Cyl(0.18, 0.18, 1.1, 8), lam('#8a5a34')); log.rotation.z = Math.PI / 2; log.position.set(0.3, 0.18, 0.6); g.add(log);
      const sprout = new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 5), lam('#78c060')); sprout.position.set(-0.2, 0.6, 0.1); g.add(sprout);
    }
    for (const o of g.children) if (o.isMesh) o.castShadow = true;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#fff0b0', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); sp.position.y = 0.5; sp.scale.setScalar(1.8); g.add(sp);
    if (q.rare) { const st = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffe060', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })); st.position.y = 1; st.scale.setScalar(1.1); g.add(st); }
    grp.add(g); S.acts.set(q.id, { g, kind: 'g', sp, bob, gk: q.k, q });
  }
  // 공중에 떠다니는 빛 (분위기)
  const motes = new THREE.BufferGeometry();
  const n = 140, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = rnd() * map.w; pos[i * 3 + 1] = 0.5 + rnd() * 5; pos[i * 3 + 2] = rnd() * map.h; }
  motes.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const moteCol = { forest: '#f8ffb0', hill: '#ffffff', abbey: '#c0d0ff', cave: '#80e8ff', canyon: '#ffa060', snow: '#ffffff', star: '#e0c8ff', town: '#fff0c0', harbor: '#e0f0ff', swamp: '#c0ff90', desert: '#fff0a0', sky: '#ffffff', volcano: '#ff8040', dream: '#ffc0f0', beach: '#ffffff', beachtown: '#ffffff', sunken: '#a0fff0', deep: '#60c0ff', bone: '#c0ffe0', abyss: '#80c0ff', skytown: '#ffffff', wind: '#e0ffe0', clock: '#ffd080', aurora: '#a0ffd0', nebula: '#d0b0ff', genesis: '#fff0a0' }[map.theme] || '#ffffff';
  S.motes = new THREE.Points(motes, new THREE.PointsMaterial({ color: moteCol, size: 0.18, map: glowTex, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
  grp.add(S.motes); S.fxStatic.push(S.motes);
  S.map = map;
}

// ───────── 스냅숏 → 장면 ─────────
let lastV = null;
function update(v, meId) {
  S.meId = meId;
  S.meGa = v.me && v.me.ga ? { ...v.me.ga, t: performance.now() / 1000, dur: S.cat.gather?.[v.me.ga.k]?.time || 3 } : null;
  if (S.rebuild) { // 모델을 다 불러왔으면 도형 모습을 모델로 바꿈
    S.rebuild = false;
    for (const e of S.players.values()) { S.dyn.remove(e.root); if (e.pet) S.dyn.remove(e.pet.root); }
    for (const e of S.mobs.values()) { S.dyn.remove(e.root); if (e.bossFx) S.dyn.remove(e.bossFx); }
    S.players.clear(); S.mobs.clear();
    if (S.zoneId >= 0) { const z = S.zoneId; S.zoneId = -1; setZone(z); }
  }
  if (v.z !== S.zoneId) setZone(v.z);
  lastV = v;
  const cat = S.cat;
  // 플레이어
  const seen = new Set();
  for (const p of v.ps) {
    seen.add(p.id);
    let e = S.players.get(p.id);
    const key = [p.cls, JSON.stringify(p.look), ...(p.eq || [])].join('|');
    if (!e || e.key !== key) {
      if (e) { S.dyn.remove(e.root); if (e.pet) S.dyn.remove(e.pet.root); }
      if (A.ready) {
        const H = makeHero(heroSpec(p.base, p.cls, p.look, p.eq));
        const root = new THREE.Group(), tilt = new THREE.Group();
        root.add(tilt); tilt.add(H.inner);
        const shadowM = shadowDisc(0.45); root.add(shadowM);
        root.userData.ent = true;
        root.position.set(p.x, 0, p.y);
        S.dyn.add(root);
        e = { ...H, root, tilt, shadowM, model: true, key, x: p.x, y: p.y, f: p.f, an: p.an, deadT: 0, hitT: 9, emote: e && e.emote };
        S.players.set(p.id, e);
        footCircle(e, p.id === meId);
        e.wsk = applyWSkin(H, p.look.wskin);
        e.pet = makePet(p.look.pet, p.x, p.y);
        // 상위 클래스는 발밑에 클래스 색 빛
        const C2 = cat.classes[p.cls];
        if (C2 && C2.rank >= 2) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: C2.color, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); sp.scale.set(1.6, 1.6, 1); sp.position.y = 0.15; root.add(sp); e.glow = sp; }
        e.d = p; e.tx = p.x; e.ty = p.y; e.tf = p.f;
        continue;
      }
      const L = classLook(cat, p.base, p.cls, p.look);
      const h = buildHuman(L);
      h.root.userData.ent = true;
      S.dyn.add(h.root);
      e = { ...h, key, x: p.x, y: p.y, f: p.f, an: p.an, animT: 9, anim: '', walkT: 0, deadT: 0 };
      S.players.set(p.id, e);
      footCircle(e, p.id === meId);
      if (h.glow) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#a8b8ff', transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false })); sp.scale.setScalar(0.6); sp.position.set(...h.glow); h.wep.add(sp); e.glow = sp; }
    }
    e.d = p;
    e.tx = p.x; e.ty = p.y; e.tf = p.f;
    if (p.an !== e.an) { e.an = p.an; e.anim = p.ak; e.animT = 0; if (e.model) e.ctl.trigger(p.ak); }
  }
  for (const [id, e] of S.players) if (!seen.has(id)) { S.dyn.remove(e.root); if (e.pet) S.dyn.remove(e.pet.root); S.players.delete(id); }
  // 몬스터
  const seenM = new Set();
  for (const a of v.ms) {
    const [id, k, x, y, f, hp, mhp, wind, st, lv, ally, an, mv, elite] = a;
    seenM.add(id);
    let e = S.mobs.get(id);
    if (!e) {
      const def = cat.mobs[k] || { ...cat.pets[k], id: k };
      const M = A.ready ? makeMob(def) : null;
      if (M) {
        const root = new THREE.Group(), tilt = new THREE.Group();
        root.add(tilt); tilt.add(M.inner);
        const shadowM = shadowDisc(0.5 * (def.size || 1)); root.add(shadowM);
        root.userData.ent = true;
        root.position.set(x, 0, y);
        S.dyn.add(root);
        e = { ...M, root, tilt, shadowM, model: true, def, x, y, f, an, animT: 9, born: 0, hitT: 9, float: def.fly && !M.hero };
        { const bb = new THREE.Box3().setFromObject(M.inner); e.topH = Number.isFinite(bb.max.y) ? Math.min(6, Math.max(1.1, bb.max.y)) : null; }
        if (M.glow) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: M.glow, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false })); sp.scale.setScalar(2.2 * (def.size || 1)); sp.position.y = 0.9 * (def.size || 1); tilt.add(sp); e.glowSp = sp; }
      } else {
        const B = buildMob(def, !!ally);
        S.dyn.add(B.root);
        B.root.userData.ent = true;
        e = { ...B, def, x, y, f, an, animT: 9, born: 0, hitT: 9 };
        B.root.position.set(x, 0, y);
      }
      S.mobs.set(id, e);
    }
    Object.assign(e, { tx: x, ty: y, tf: f, hp, mhp, wind, st, lv, ally, mv });
    if (e.def.boss && !ally && !e.bossFx && e.def.id !== 'wb_orca' && !cat.pets[k]) dressBoss(e);
    if (elite && !e.elite) { // 필드 보스: 크고 금빛
      e.elite = 1.7;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffc840', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
      sp.scale.setScalar(3.2 * (e.def.size || 1)); sp.position.y = 0.4; e.root.add(sp); e.eliteGlow = sp;
      for (const m of e.mats || []) { m.emissive?.set('#6a4a10'); if (m.emissive) m.emissiveIntensity = 0.35; m.userData.em0 = { c: m.emissive?.getHex(), i: m.emissiveIntensity }; }
    }
    if (an !== e.an) { e.an = an; e.animT = 0; if (e.model) e.ctl.trigger(e.def.ai === 'caster' || e.def.ai === 'ranged' ? 'cast' : 'attack'); }
  }
  for (const [id, e] of S.mobs) if (!seenM.has(id)) {
    S.mobs.delete(id);
    if (e.bossFx) { S.dyn.remove(e.bossFx); e.bossFx = null; }
    e.dying = 0; e.id = id; S.dyingList = S.dyingList || []; S.dyingList.push(e);
    if (e.model && e.ctl.die) e.ctl.die();
  }
  // 투사체
  const seenP = new Set();
  for (const [id, x, y, a, c, kind, mob, ex] of v.pj) {
    seenP.add(id);
    let e = S.projs.get(id);
    if (!e) {
      const obj = new THREE.Group();
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      sp.scale.setScalar(kind === 'orb' ? (ex ? 1.5 : 1.0) : 0.6); obj.add(sp);
      if (kind === 'arrow' || kind === 'spear') {
        const L = kind === 'spear' ? 1.6 : 0.8;
        const shaft = new THREE.Mesh(Cyl(0.03, 0.03, L, 4), lam(kind === 'spear' ? '#8a5a30' : '#c8a070')); shaft.rotation.z = Math.PI / 2; obj.add(shaft);
        const tip = new THREE.Mesh(Cone(0.07, 0.2, 4), lam('#e0e8f0')); tip.rotation.z = -Math.PI / 2; tip.position.x = L / 2; obj.add(tip);
      } else {
        const core = new THREE.Mesh(Sph(0.18, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' })); obj.add(core);
      }
      obj.position.set(x, 1.0, y);
      S.dyn.add(obj);
      e = { obj, x, y, c, big: kind === 'orb' }; S.projs.set(id, e);
    }
    e.tx = x; e.ty = y; e.obj.rotation.y = -a;
  }
  for (const [id, e] of S.projs) if (!seenP.has(id)) { S.dyn.remove(e.obj); S.projs.delete(id); }
  // 장판
  const seenG = new Set();
  for (const [id, x, y, r, c, k, mob, heal] of v.gz) {
    seenG.add(id);
    if (S.gzs.has(id)) { const g = S.gzs.get(id); g.tx = x; g.ty = y; continue; }
    const obj = new THREE.Group(); obj.position.set(x, 0.05, y);
    if (k === 'trap') {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.15, 8), lam(c)); m.position.y = 0.07; obj.add(m);
      for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(Cone(0.06, 0.3, 4), lam('#d0d0d0')); s.position.set(Math.cos(i) * 0.35, 0.25, Math.sin(i) * 0.35); obj.add(s); }
    } else {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ map: ringTex, color: c, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
      disc.rotation.x = -Math.PI / 2; obj.add(disc);
      const inner = new THREE.Mesh(new THREE.RingGeometry(r * 0.55, r * 0.6, 40), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      inner.rotation.x = -Math.PI / 2; inner.position.y = 0.02; obj.add(inner);
      obj.userData.spin = inner;
    }
    S.dyn.add(obj);
    if (k === 'orbit') { // 몸을 도는 칼날·구슬
      const ring = new THREE.Group();
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); sp.scale.setScalar(0.9); sp.position.set(Math.cos(a) * r * 0.8, 1.0, Math.sin(a) * r * 0.8); ring.add(sp); const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), new THREE.MeshBasicMaterial({ color: '#ffffff' })); core.position.copy(sp.position); ring.add(core); }
      obj.add(ring); obj.userData.orb = ring;
    }
    S.gzs.set(id, { obj, x, y, tx: x, ty: y, r, c, heal, k });
  }
  for (const [id, e] of S.gzs) if (!seenG.has(id)) { S.dyn.remove(e.obj); S.gzs.delete(id); }
  // 경고 표시 (빨간 장판)
  const seenW = new Set();
  for (const [id, k, x, y, r, a, len, w, prog, mob, c] of v.wn) {
    seenW.add(id);
    let e = S.warns.get(id);
    const col = mob ? '#ff3828' : (c || '#ffffff');
    if (!e) {
      const obj = new THREE.Group(); obj.position.set(x, 0.06, y);
      let shape, fill;
      if (k === 'circle') { shape = new THREE.CircleGeometry(r, 40); fill = new THREE.CircleGeometry(r, 40); }
      else if (k === 'ring') { shape = new THREE.RingGeometry(w, r, 56); fill = new THREE.RingGeometry(w, r, 56); }
      else { shape = new THREE.PlaneGeometry(len, w); shape.translate(len / 2, 0, 0); fill = new THREE.PlaneGeometry(len, w); fill.translate(len / 2, 0, 0); obj.rotation.y = -a; }
      const out = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: mob ? 0.22 : 0.15, depthWrite: false }));
      out.rotation.x = -Math.PI / 2; obj.add(out);
      const inn = new THREE.Mesh(fill, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: mob ? 0.35 : 0.22, depthWrite: false }));
      inn.rotation.x = -Math.PI / 2; inn.position.y = 0.01; obj.add(inn);
      if (k === 'ring') { const ie = new THREE.Mesh(new THREE.RingGeometry(w, w + 0.08, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })); ie.rotation.x = -Math.PI / 2; ie.position.y = 0.015; obj.add(ie); }
      const edge = k === 'circle' || k === 'ring' ? new THREE.Mesh(new THREE.RingGeometry(r - 0.08, r, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })) : null;
      if (edge) { edge.rotation.x = -Math.PI / 2; edge.position.y = 0.015; obj.add(edge); }
      S.dyn.add(obj);
      e = { obj, inn, k }; S.warns.set(id, e);
    }
    e.prog = prog;
    e.obj.position.x = x; e.obj.position.z = y; // 사람을 따라다니는 표식
  }
  for (const [id, e] of S.warns) if (!seenW.has(id)) { S.dyn.remove(e.obj); S.warns.delete(id); }
  // 즐길거리 상태 (쓴 것은 흐리게 · 상자·광맥은 숨김)
  houseUpdate(v);
  tevUpdate(v.tev);
  dgUpdate(v.dg);
  mgUpdate(v.mg);
  if (S.acts) { const ac = new Set([...(v.ac || []), ...(v.gc || [])]); for (const [id, e] of S.acts) { const used = ac.has(id); if (e.kind === 'g') { e.sp.visible = !used; e.g.scale.setScalar(used ? 0.6 : 1); continue; } if (e.kind === 's') { e.sp.visible = !used; e.gem.material = used ? lam('#888890') : e.gem.userData.m; } else e.g.visible = !used; } }
  // 떨어진 물건 (등급 빛기둥)
  const seenD = new Set();
  for (const [id, x, y, rar, icon] of v.dr) {
    seenD.add(id);
    if (S.drops.has(id)) continue;
    const col = rar >= 0 ? cat.rarity[rar].color : '#ff8080';
    const obj = new THREE.Group(); obj.position.set(x, 0, y);
    const bag = new THREE.Mesh(rar >= 0 ? Box(0.35, 0.35, 0.35) : Sph(0.18, 8, 6), lam(rar >= 0 ? '#b88850' : '#f06070', { emissive: rar >= 0 ? '#302010' : '#401010' })); bag.position.y = 0.3; bag.castShadow = true; obj.add(bag);
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(0.5, rar >= 2 ? 5 : rar >= 0 ? 2.5 : 1.2), new THREE.MeshBasicMaterial({ map: beamTex, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = rar >= 2 ? 2.5 : rar >= 0 ? 1.25 : 0.6; beam.rotation.y = YAW; obj.add(beam);
    S.dyn.add(obj);
    S.drops.set(id, { obj, bag, y0: Math.random() * 6, x, y, rar, icon, born: performance.now() });
  }
  for (const [id, e] of S.drops) if (!seenD.has(id)) { S.dyn.remove(e.obj); S.drops.delete(id); }
  // 효과 이벤트
  for (const f of v.fx || []) effect(f);
}

// ───────── 효과 ─────────
/* 불티 · 반짝이: 하나하나 따로 그리지 않고 점 묶음 하나로 한꺼번에 그림 (몬스터를 많이 때려도 가볍게) */
const PMAX = 1600;
const PSYS = (() => {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(PMAX * 3), col = new Float32Array(PMAX * 3), al = new Float32Array(PMAX), sz = new Float32Array(PMAX);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aAlpha', new THREE.BufferAttribute(al, 1).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1).setUsage(THREE.DynamicDrawUsage));
  g.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTex: { value: glowTex }, uScale: { value: 400 } },
    vertexShader: 'attribute vec3 aColor; attribute float aAlpha; attribute float aSize; uniform float uScale; varying vec3 vC; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; vC = aColor; vA = aAlpha; }',
    fragmentShader: 'uniform sampler2D uTex; varying vec3 vC; varying float vA; void main(){ vec4 t = texture2D(uTex, gl_PointCoord); gl_FragColor = vec4(vC * t.rgb, t.a * vA); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 5;
  return { g, pos, col, al, sz, pts, mat };
})();
const pcol = new THREE.Color();
function particle(x, y, z, color, { vx = 0, vy = 2, vz = 0, life = 0.8, size = 0.4, grav = 4 } = {}) {
  if (S.parts.length >= PMAX) return; // 너무 많으면 새 불티는 생략
  pcol.set(color);
  S.parts.push({ x, y, z, vx, vy, vz, life, t: 0, size, grav, r: pcol.r, g: pcol.g, b: pcol.b });
}
/** 매 프레임: 불티 움직이고 점 묶음에 써 넣기 */
function partsTick(dt) {
  if (!PSYS.pts.parent && S.dyn) S.dyn.add(PSYS.pts);
  const P = PSYS; let n = 0;
  const keep = [];
  for (const p of S.parts) {
    p.t += dt; if (p.t >= p.life) continue;
    p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= 0.94; p.vz *= 0.94;
    const f = 1 - p.t / p.life;
    P.pos[n * 3] = p.x; P.pos[n * 3 + 1] = p.y; P.pos[n * 3 + 2] = p.z;
    P.col[n * 3] = p.r; P.col[n * 3 + 1] = p.g; P.col[n * 3 + 2] = p.b;
    P.al[n] = f; P.sz[n] = p.size * (0.5 + f * 0.5);
    n++; keep.push(p);
  }
  S.parts = keep;
  P.g.setDrawRange(0, n);
  for (const k of ['position', 'aColor', 'aAlpha', 'aSize']) { const a = P.g.attributes[k]; a.needsUpdate = true; a.clearUpdateRanges?.(); a.addUpdateRange?.(0, n * a.itemSize); }
  // 화면 높이(픽셀)에 맞춰 크기: 스프라이트 크기(세계 단위)와 같게
  if (S.renderer && S.camera) { const h = S.renderer.getDrawingBufferSize(tmpV2).y; P.mat.uniforms.uScale.value = h * S.camera.projectionMatrix.elements[5] / 2; }
  S.hitN = 0; S.dieN = 0; // 이번 프레임에 맞은 · 쓰러진 수 (효과 줄이기용)
}
const tmpV2 = new THREE.Vector2();
function burst(x, y, z, color, n = 10, sp = 3, opt = {}) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = sp * (0.4 + Math.random() * 0.6); particle(x, y, z, color, { vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 1 + Math.random() * 3, ...opt }); }
}
function ring(x, z, r, color, { life = 0.45, y = 0.08, from = 0.2, width = 0.25, opacity = 0.9 } = {}) {
  const m = new THREE.Mesh(new THREE.RingGeometry(1 - width, 1, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.scale.setScalar(r * from);
  S.dyn.add(m);
  S.rings.push({ obj: m, r, from, life, t: 0, opacity });
}
function flash(x, y, z, color, size, life = 0.25) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  sp.position.set(x, y, z); sp.scale.setScalar(size);
  S.dyn.add(sp);
  S.flashes.push({ obj: sp, life, t: 0, size });
}
function slashArc(x, z, a, r, arcDeg, color, n = 0) {
  const arc = (arcDeg * Math.PI) / 180;
  const geo = new THREE.RingGeometry(r * 0.35, r, 24, 1, -arc / 2, arc);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.rotation.z = -a + (n % 2 ? 0.3 : -0.3) * (n ? 1 : 0); m.position.set(x, 0.9, z);
  S.dyn.add(m);
  S.flashes.push({ obj: m, life: 0.2, t: 0, size: 0, arc: true });
}
function beamLine(x1, z1, x2, z2, color, { y = 1, life = 0.25, jag = 0.5, width = 2 } = {}) {
  const pts = [];
  const n = 8;
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push(new THREE.Vector3(x1 + (x2 - x1) * t + (i && i < n ? (Math.random() - 0.5) * jag : 0), y + (i && i < n ? (Math.random() - 0.5) * jag : 0), z1 + (z2 - z1) * t + (i && i < n ? (Math.random() - 0.5) * jag : 0))); }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, linewidth: width }));
  S.dyn.add(l);
  S.beams.push({ obj: l, life, t: 0 });
  for (const p of [pts[0], pts[n]]) flash(p.x, p.y, p.z, color, 1.2, life);
}
function text(x, y, z, str, color, { size = 22, life = 1, vy = 1.6, bold = true, outline = '#2a1810' } = {}) {
  if (S.texts.length > 70) { const i = S.texts.findIndex((t) => t.size < 30); S.texts.splice(i >= 0 ? i : 0, 1); } // 너무 많으면 오래된 작은 숫자부터 지움
  S.texts.push({ x, y, z, str: String(str), color, size, life, t: 0, vy, bold, outline, dx: (Math.random() - 0.5) * 0.6 });
}

// ───────── 화려한 효과 도구 ─────────
const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
/** 4갈래 별 (타격 불꽃) */
const starTex = canvasTex(128, 128, (g, w) => {
  const c = w / 2;
  const rg = g.createRadialGradient(c, c, 0, c, c, c); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.25, 'rgba(255,255,255,0.5)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rg; g.fillRect(0, 0, w, w);
  g.fillStyle = '#fff';
  for (const a of [0, Math.PI / 2]) { g.save(); g.translate(c, c); g.rotate(a); g.beginPath(); g.moveTo(-c, 0); g.quadraticCurveTo(0, -5, c, 0); g.quadraticCurveTo(0, 5, -c, 0); g.fill(); g.restore(); }
});
/** 마법진 */
const magicTex = canvasTex(256, 256, (g, w) => {
  const c = w / 2; g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineCap = 'round';
  const circ = (r, lw) => { g.lineWidth = lw; g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.stroke(); };
  circ(122, 5); circ(108, 2); circ(62, 3); circ(48, 1.5);
  for (const off of [0, Math.PI / 6]) { g.lineWidth = 2.5; g.beginPath(); for (let i = 0; i <= 6; i++) { const a = off + (i * Math.PI * 2) / 6 * 2; const x = c + Math.cos(a) * 106, y = c + Math.sin(a) * 106; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); }
  g.font = 'bold 14px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒ';
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; g.save(); g.translate(c + Math.cos(a) * 115, c + Math.sin(a) * 115); g.rotate(a + Math.PI / 2); g.fillText(runes[i], 0, 0); g.restore(); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.beginPath(); g.arc(c + Math.cos(a) * 85, c + Math.sin(a) * 85, 6, 0, Math.PI * 2); g.stroke(); }
});
/** 세로로 옅어지는 빛 기둥 */
const pillarTex = canvasTex(4, 128, (g, w, h) => { const lg = g.createLinearGradient(0, 0, 0, h); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.6, 'rgba(255,255,255,0.55)'); lg.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = lg; g.fillRect(0, 0, w, h); });
const addMat = (color, map, opacity = 1) => new THREE.MeshBasicMaterial({ color, map, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
/** 수명이 있는 효과 오브젝트: upd(f 0→1, o) 로 모양을 바꾸고, 끝나면 정리 */
// ───────── 꾸미기: 오라 · 펫 ─────────
const emojiTexCache = new Map();
function emojiTex(ch) {
  if (!emojiTexCache.has(ch)) emojiTexCache.set(ch, canvasTex(64, 64, (g) => { g.font = '48px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 32, 36); }));
  return emojiTexCache.get(ch);
}
const AURA = {
  sparkle: { tex: () => starTex, c: '#fff4a0', add: true, rate: 7 }, heart: { e: '💗', rate: 3 }, petal: { e: '🌸', rate: 4, fall: true }, snow: { e: '❄️', rate: 4, fall: true },
  leaf: { e: '🍃', rate: 3.5, fall: true }, note: { e: '🎵', rate: 2.5 }, bubble: { tex: () => glowTex, c: '#a0e8ff', add: true, rate: 5, big: true },
  flame: { tex: () => glowTex, c: '#ff8030', add: true, rate: 16 }, star: { tex: () => starTex, c: '#ffd040', add: true, rate: 12 }, void: { tex: () => glowTex, c: '#a050ff', add: true, rate: 14, spin: true },
  evrainbow: { tex: () => starTex, rainbow: true, add: true, rate: 14, spin: true },
};
const THEME_EMO = { flower: '🌸', leaf: '🍃', star: '⭐', gem: '💎', bubble: '🫧', heart: '💗', snow: '❄️' };
function auraTick(e, kind, dt, moving) {
  const [k0, th] = splitKey(kind);
  const A2 = AURA[k0];
  if (!A2 || Math.random() > dt * A2.rate * (moving ? 1.4 : 1)) return;
  // 테마 오라: 절반은 테마 장식(꽃잎 · 별 · 하트…)이 섞여 나오고, 빛 알갱이는 테마 색
  const useT = th && typeof th === 'object' && Math.random() < 0.5;
  const map = useT ? emojiTex(THEME_EMO[th.d] || '✨') : A2.e ? emojiTex(A2.e) : A2.tex();
  const col = useT ? '#ffffff' : A2.rainbow || (th && th.rb) ? `hsl(${Math.floor(Math.random() * 360)}, 90%, 70%)` : th && !A2.e ? th.c : A2.c || '#ffffff';
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: col, transparent: true, depthWrite: false, blending: A2.add ? THREE.AdditiveBlending : THREE.NormalBlending }));
  const a0 = Math.random() * 6.28, r0 = 0.35 + Math.random() * 0.4, y0 = A2.fall ? 2.2 + Math.random() * 0.4 : 0.2 + Math.random() * 1.2, x0 = e.x, z0 = e.y;
  const sz = A2.e ? 0.32 : A2.big ? 0.45 : 0.4;
  sp.position.set(x0 + Math.cos(a0) * r0, y0, z0 + Math.sin(a0) * r0);
  fxObj(sp, 1.3, (t, o) => {
    const a = A2.spin ? a0 + t * 5 : a0;
    o.position.set(x0 + Math.cos(a) * r0 * (A2.spin ? 1 + t * 0.6 : 1) + (A2.fall ? Math.sin(t * 9 + a0) * 0.15 : 0), A2.fall ? y0 - t * 1.9 : y0 + t * 1.1, z0 + Math.sin(a) * r0 * (A2.spin ? 1 + t * 0.6 : 1));
    o.scale.setScalar(sz * (t < 0.15 ? t / 0.15 : 1) * (A2.add ? 1 - t * 0.5 : 1));
    o.material.opacity = t > 0.6 ? (1 - t) / 0.4 : 1;
  });
}
const blushTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,120,150,0.95)'); gr.addColorStop(1, 'rgba(255,120,150,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
/** 펫을 귀엽게: 파스텔 색 · 볼터치 · 반짝이는 눈빛 · 동글동글 크기 */
function cutifyPet(M) {
  M.inner.traverse((o) => { if (o.isMesh && o.material && o.material.color) { o.material = o.material.clone(); o.material.color.lerp(new THREE.Color('#fff4ec'), 0.22); } });
  M.inner.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(M.inner), sz = bb.getSize(new THREE.Vector3());
  const deco = new THREE.Group();
  // 볼터치 두 개 (앞쪽 = +x)
  for (const side of [-1, 1]) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: blushTex, transparent: true, depthWrite: false, opacity: 0.8 }));
    sp.position.set(bb.max.x + 0.02, bb.min.y + sz.y * 0.5, side * sz.z * 0.28); sp.scale.set(sz.y * 0.26, sz.y * 0.16, 1); deco.add(sp);
  }
  // 머리 위 작은 반짝이
  const st = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, color: '#fff2a0', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  st.position.set(0, bb.max.y + 0.15, 0); st.scale.setScalar(0.3); deco.add(st);
  return { deco, star: st, h: sz.y };
}
/** 마을 사람마다 다른 모습: 이름으로 정해지는 몸·머리·눈·모자·장식 (역할에 어울리게) */
const NPC_ROLE = {
  shop: { bodies: ['Rogue', 'Barbarian'], gear: [{ st: 'fist' }], hats: ['straw', 'beret', 'chef', 'none'], facc: ['none', 'glasses', 'blush'], back: ['bag', 'none'] },
  master: { bodies: ['Knight', 'Barbarian'], gear: [{ r: '1H_Sword', l: 'Round_Shield', st: '1h' }, { r: '2H_Sword', st: '2h' }, { r: '1H_Axe', l: 'Spike_Shield', st: '1h' }], hats: ['knight', 'barb', 'none'], facc: ['none', 'patch', 'mustache'], back: ['none'], cape: ['knight', 'barb'] },
  story: { bodies: ['Mage', 'Rogue_Hooded'], gear: [{ r: '2H_Staff', st: 'staff' }], hats: ['mage', 'hood', 'witch', 'starhat'], facc: ['mono', 'none', 'glasses'], back: ['none'], cape: ['mage', 'dark'] },
  style: { bodies: ['Rogue', 'Mage'], gear: [{ st: 'fist' }], hats: ['beret', 'tophat', 'party', 'catcap', 'bunnyhood'], head: ['ribbon', 'flower', 'pin'], facc: ['heart', 'star', 'blush'], back: ['butterfly', 'fairy', 'balloon'] },
  craft: { bodies: ['Barbarian', 'Knight'], gear: [{ r: '1H_Axe', st: '1h' }], hats: ['barb', 'none', 'straw'], facc: ['glasses', 'mustache', 'none'], back: ['bag'] },
  bank: { bodies: ['Rogue', 'Mage'], gear: [{ st: 'fist' }], hats: ['tophat', 'beret', 'none'], facc: ['mono', 'glasses'], back: ['bag', 'shell'] },
  quest: { bodies: ['Rogue_Hooded', 'Rogue', 'Barbarian'], gear: [{ r: '1H_Sword', st: '1h' }, { st: 'fist' }], hats: ['hood', 'straw', 'pirate', 'frog', 'shroom', 'none'], facc: ['none', 'blush', 'patch'], back: ['bag', 'none'], cape: ['rogue', 'none'] },
  medal: { bodies: ['Knight', 'Rogue'], gear: [{ st: 'fist' }], hats: ['pirate', 'tophat', 'party'], head: ['crown', 'pin', 'none'], facc: ['shades', 'star'], back: ['angel', 'balloon'] },
};
const NPC_HAIR = ['none', 'twin', 'pony', 'buns', 'long', 'side', 'ahoge', 'spiky', 'bob', 'braid'];
const NPC_EYES = ['round', 'big', 'sparkle', 'sleepy', 'smile', 'cat', 'dot', 'wink'];
const NPC_MOUTH = ['smile', 'grin', 'cat', 'o', 'tongue', 'fang', 'pout', 'wavy'];
const NPC_BROW = ['soft', 'thick', 'sad', 'dot', 'sharp'];
const NPC_HC = ['#5a3a28', '#2a2028', '#8a5a30', '#e8c060', '#f4e8d0', '#ff8ab0', '#e84848', '#ffa040', '#90e070', '#60b8ff', '#a070f0', '#c0c8d8'];
const NPC_EC = ['#4a78d8', '#3a2a20', '#40a060', '#a070f0', '#ffb020', '#ff6aa0', '#40c0c0'];
function npcLook(n) {
  let h = 2166136261; for (const ch of n.id + n.name) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const R = (arr) => { h = Math.imul(h ^ (h >>> 13), 1274126177); return arr[(h >>> 0) % arr.length]; };
  const T = NPC_ROLE[n.role] || NPC_ROLE.quest;
  const spec = { body: R(T.bodies), ...R(T.gear) };
  const old = /할머니|노인|장로|할아버지/.test(n.name), kid = /꼬마|포포|루루|미루|펄|루미|유키/.test(n.name);
  const cos = {
    hair: R(NPC_HAIR), eyes: old ? 'sleepy' : R(NPC_EYES), brow: R(NPC_BROW), mouth: R(NPC_MOUTH),
    hat: R(T.hats), head: T.head ? R(T.head) : 'none', facc: old ? 'glasses' : R(T.facc), back: R(T.back), cape: T.cape ? R(T.cape) : 'none',
    hc: old ? '#e8e8ee' : (n.look.hair && n.look.hair !== '#e8d0a0' && n.look.hair !== '#5a3a28' ? n.look.hair : R(NPC_HC)), ec: R(NPC_EC), acc: n.look.cloth,
  };
  if (n.look.hat === 'pirate') cos.hat = 'pirate';
  if (n.look.hat === 'hood' && n.role === 'story') cos.hat = 'hood';
  const scale = old ? 0.72 : kid ? 0.68 : spec.body === 'Barbarian' || spec.body === 'Knight' ? 0.86 : 0.78 + ((h >>> 3) % 5) * 0.015;
  return { spec, cos, scale };
}
/** 새 펫 모델용: 머리 위 반짝이만 */
function petStar(inner) {
  inner.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(inner), deco = new THREE.Group();
  const st = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, color: '#fff2a0', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  st.position.set(0, bb.max.y + 0.12, 0); st.scale.setScalar(0.28); deco.add(st);
  return { deco, star: st, h: bb.max.y };
}
/** 탈것 (동글동글한 장난감 같은 모양) — 등 높이 saddle 위에 사람이 올라타요 */
function buildMount(k, M) {
  const g = new THREE.Group(), legs = [];
  const col = M.color, c2 = M.c2;
  const add = (geo, color, p, sc, o) => { const m = new THREE.Mesh(geo, lam(color, o)); m.position.set(...p); if (sc) m.scale.set(...sc); m.castShadow = true; g.add(m); return m; };
  const S = (r) => new THREE.SphereGeometry(r, 14, 10);
  if (k === 'cloud') {
    for (const [x, y, z, r] of [[0, 0.45, 0, 0.5], [0.4, 0.42, 0.15, 0.38], [-0.4, 0.42, -0.1, 0.4], [0.1, 0.5, -0.35, 0.36], [-0.15, 0.5, 0.35, 0.35], [0.55, 0.5, -0.2, 0.28]]) add(S(r), col, [x, y, z], [1, 0.75, 1], { emissive: '#8090c0', emissiveIntensity: 0.15 });
    for (const sd of [-1, 1]) add(S(0.05), '#2a2a40', [0.55, 0.52, sd * 0.13]);
    add(S(0.07), '#ffb0c0', [0.52, 0.45, 0.22]); add(S(0.07), '#ffb0c0', [0.52, 0.45, -0.22]);
    return { g, legs, saddle: 0.72, float: true };
  }
  const big = k === 'boar' ? 1.1 : k === 'drake' ? 1.05 : 1;
  add(S(0.42 * big), col, [0, 0.62, 0], [1.45, 0.95, 1.0]);
  const head = add(S(0.3 * big), col, [0.62 * big, 0.88, 0], [1.05, 1, 1]);
  for (const sd of [-1, 1]) add(S(0.045), '#1a1420', [0.86 * big, 0.95, sd * 0.13]);
  for (const sd of [-1, 1]) add(S(0.06), '#ffa0b0', [0.84 * big, 0.83, sd * 0.2], null, { emissive: '#a04060', emissiveIntensity: 0.2 });
  // 다리 넷
  for (const [x, z] of [[0.35, 0.2], [0.35, -0.2], [-0.35, 0.2], [-0.35, -0.2]]) { const l = add(Cyl(0.09 * big, 0.1 * big, 0.42, 8), k === 'pony' ? c2 : col, [x * big, 0.22, z * big]); legs.push(l); }
  if (k === 'pony' || k === 'sheep') {
    if (k === 'pony') { add(new THREE.BoxGeometry(0.1, 0.3, 0.08), c2, [0.48, 1.08, 0]); add(S(0.14), c2, [-0.62, 0.7, 0], [1.4, 0.7, 0.7]); for (const sd of [-1, 1]) add(new THREE.ConeGeometry(0.07, 0.18, 6), col, [0.6, 1.17, sd * 0.13]); }
    else { for (let i = 0; i < 9; i++) add(S(0.18), '#ffffff', [(Math.random() - 0.5) * 0.9, 0.85 + Math.random() * 0.12, (Math.random() - 0.5) * 0.55]); for (const sd of [-1, 1]) add(S(0.08), c2, [0.6, 1.0, sd * 0.24], [1, 0.5, 1.6]); }
  } else if (k === 'bunny') {
    for (const sd of [-1, 1]) add(S(0.1), col, [0.55, 1.3, sd * 0.12], [0.8, 2.6, 0.6]);
    for (const sd of [-1, 1]) add(S(0.05), c2, [0.57, 1.3, sd * 0.12], [0.6, 2.0, 0.4]);
    add(S(0.15), '#ffffff', [-0.65, 0.75, 0]);
  } else if (k === 'boar') {
    add(S(0.12), c2, [0.92, 0.82, 0], [0.8, 0.7, 1.1]);
    for (const sd of [-1, 1]) add(new THREE.ConeGeometry(0.04, 0.18, 6), '#fff8e8', [0.95, 0.88, sd * 0.13]).rotation.z = -0.6;
    for (const sd of [-1, 1]) add(new THREE.ConeGeometry(0.08, 0.16, 6), c2, [0.55, 1.16, sd * 0.16]);
  } else if (k === 'drake') {
    for (const sd of [-1, 1]) { const w = add(S(0.32), c2, [-0.05, 0.95, sd * 0.42], [1.1, 0.12, 0.9], { emissive: '#806010', emissiveIntensity: 0.2 }); w.rotation.x = sd * 0.5; legs.push(w); w.userData.wing = sd; }
    for (const sd of [-1, 1]) add(new THREE.ConeGeometry(0.06, 0.22, 6), c2, [0.55, 1.18, sd * 0.12]);
    add(new THREE.ConeGeometry(0.12, 0.55, 8), col, [-0.75, 0.65, 0]).rotation.z = Math.PI / 2 + 0.3;
  }
  // 안장
  add(Cyl(0.3, 0.3, 0.08, 14), '#c04848', [0, 1.0 * (k === 'sheep' ? 1.02 : 1), 0], [1.1, 1, 0.9]);
  return { g, legs, saddle: k === 'sheep' ? 0.98 : 0.95, float: k === 'drake' };
}
function makePet(k, x, y) {
  if (!k || k === 'none' || !A.ready) return null;
  const C = themedPet(k), k0 = splitKey(k)[0];
  const M = C ? { inner: C.inner, anim: C.anim } : makeMob({ id: k0, size: k0 === 'hawk' ? 0.55 : 0.46 });
  if (!M) return null;
  const root = new THREE.Group(), body = new THREE.Group();
  body.add(M.inner); root.add(body); root.position.set(x - 1, 0, y); root.userData.pet = true;
  const cu = C ? petStar(C.inner) : cutifyPet(M); body.add(cu.deco);
  if (C) root.scale.setScalar(1.25); // 귀여운 펫은 조금 더 크게
  const sh = shadowDisc(0.25); root.add(sh);
  S.dyn.add(root);
  return { ...M, root, body, cu, x: x - 1, y, f: 0, hopK: C ? C.hopK : 1, fly: C ? C.fly : ['hawk', 'bat', 'wraith', 'starsp', 'voidb'].includes(k0), sp: 0, emo: 4 + Math.random() * 6 };
}
function petTick(P, e, dt, now) {
  // 주인 뒤쪽 옆에서 졸졸 따라옴
  const tx = e.x - Math.cos(e.fr || 0) * 1.0 + Math.sin(e.fr || 0) * 0.7, ty = e.y - Math.sin(e.fr || 0) * 1.0 - Math.cos(e.fr || 0) * 0.7;
  const dx = tx - P.x, dy = ty - P.y, d = Math.hypot(dx, dy);
  const moving = d > 0.25;
  if (d > 12) { P.x = tx; P.y = ty; }
  else if (moving) { const v = Math.min(d, dt * Math.max(3, d * 4.5)); P.x += (dx / d) * v; P.y += (dy / d) * v; P.f = Math.atan2(dy, dx); }
  else P.f += (Math.atan2(e.y - P.y, e.x - P.x) - P.f) * Math.min(1, dt * 3);
  // 통통 튀는 걸음 + 착지할 때 찌그러짐, 가만히 있을 땐 숨쉬듯 말랑말랑
  const hop = Math.abs(Math.sin(now * 9));
  P.root.position.set(P.x, P.fly ? 0.9 + Math.sin(now * 3) * 0.15 : hop * (moving ? 0.22 * (P.hopK ?? 1) : 0), P.y);
  P.root.rotation.y = -P.f;
  if (P.body) {
    const sq = moving && !P.fly ? 1 + (hop < 0.25 ? (0.25 - hop) * 0.9 : -hop * 0.06) : 1 + Math.sin(now * 2.6) * 0.045;
    P.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    if (!moving) P.body.rotation.z = Math.sin(now * 1.7) * 0.08; else P.body.rotation.z = 0;
  }
  if (P.cu) { const t = (now * 0.8) % 3; P.cu.star.material.opacity = t < 0.6 ? Math.sin(t / 0.6 * Math.PI) : 0; P.cu.star.material.rotation = now * 2; }
  // 가끔 하트 · 음표를 띄움
  P.emo -= dt;
  if (P.emo <= 0) { P.emo = 6 + Math.random() * 8; text(P.x, 1.3 + (P.fly ? 0.9 : 0), P.y, ['💗', '🎵', '✨', '💤'][Math.floor(Math.random() * (moving ? 3 : 4))], '#fff', { size: 18, life: 1.4, vy: 0.8, outline: 'rgba(0,0,0,0)' }); }
  if (P.ctl) P.ctl.update(dt, moving);
  if (P.anim) P.anim(now, moving);
}
/** 계열별 스킬 이펙트: 전직하면 같은 종류의 스킬도 계열마다 완전히 다른 모습 (3·4랭크는 더 크고 화려하게) */
const EL_STYLE = {
  guardian: 'shield', berserker: 'blood', lancer: 'wind', dancer: 'petal',
  pyro: 'fire', cryo: 'ice', storm: 'thunder', necro: 'shadow',
  sniper: 'focus', trapper: 'earth', falconer: 'feather', rainer: 'rain',
  priest: 'holy', monk: 'chi', exorcist: 'talisman', oracle: 'star',
};
function spike(x, z, h, color, life, tilt = 0.25) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(0.22 + h * 0.08, h, 5), new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.35, transparent: true }));
  m.position.set(x, -h / 2, z); m.rotation.set((Math.random() - 0.5) * tilt * 2, Math.random() * 6, (Math.random() - 0.5) * tilt * 2);
  return fxObj(m, life, (f, o) => { const up = Math.min(1, f * 6); o.position.y = -h / 2 + up * h * 0.95; o.material.opacity = f > 0.75 ? (1 - f) / 0.25 : 1; });
}
function chunk(x, z, color, life) {
  const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 + Math.random() * 0.15), new THREE.MeshLambertMaterial({ color }));
  const vx = (Math.random() - 0.5) * 5, vz = (Math.random() - 0.5) * 5, vy = 4 + Math.random() * 3;
  m.position.set(x, 0.2, z);
  return fxObj(m, life, (f, o) => { const t = f * life; o.position.set(x + vx * t, Math.max(0.1, 0.2 + vy * t - 9 * t * t), z + vz * t); o.rotation.x = t * 8; o.rotation.y = t * 6; });
}
function elementFx(f) {
  const st = EL_STYLE[f.el]; if (!st) return;
  const k = f.k, big = (f.rk || 2) >= 3, huge = (f.rk || 2) >= 4;
  const sc = huge ? 1.5 : big ? 1.25 : 1;
  let x = f.x, z = f.y, r = (f.r || 1.6) * (k === 'cast' ? 1 : 1);
  if (k === 'cast') { const e = S.players.get(f.id); if (e) { x = e.x; z = e.y; } r = 1.4; }
  if (k === 'line') { x = f.x + Math.cos(f.a) * f.len / 2; z = f.y + Math.sin(f.a) * f.len / 2; r = f.len / 2; }
  if (k === 'slash') { x = f.x + Math.cos(f.a) * f.r * 0.6; z = f.y + Math.sin(f.a) * f.r * 0.6; r = f.r * 0.7; }
  if (k === 'dash' || k === 'blink') { x = f.x2; z = f.y2; r = 1.4; }
  if (k === 'beam') { x = f.x2; z = f.y2; r = 1.2; }
  const R = () => { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r; return [x + Math.cos(a) * d, z + Math.sin(a) * d]; };
  const n = Math.round((k === 'cast' ? 6 : 12) * sc);
  const emo = (ch, cnt, opt = {}) => { for (let i = 0; i < cnt; i++) { const [px, pz] = R(); text(px, 0.5 + Math.random() * 1.2, pz, ch, '#fff', { size: (opt.size || 20) * (0.8 + Math.random() * 0.5), life: opt.life || 1, vy: opt.vy ?? 1.2, outline: 'rgba(0,0,0,0)' }); } };
  // 3랭크 이상: 계열 문양이 바닥에 새겨짐
  if (big && k !== 'cast' && k !== 'dash') magicCircle(x, z, r * 1.1, { fire: '#ff7030', ice: '#a0e8ff', thunder: '#fff080', shadow: '#b070ff', holy: '#ffe890', blood: '#ff3030', star: '#d0c0ff', talisman: '#ff80a0' }[st] || f.c || '#ffffff', 0.9, 0.05);
  switch (st) {
    case 'fire':
      for (let i = 0; i < n * 2; i++) { const [px, pz] = R(); particle(px, 0.2, pz, i % 3 ? '#ff8030' : '#ffe060', { vx: (Math.random() - 0.5), vz: (Math.random() - 0.5), vy: 3 + Math.random() * 4, grav: -1.5, life: 0.7 + Math.random() * 0.5, size: 0.5 + Math.random() * 0.4 }); }
      if (k !== 'cast') { flash(x, 0.6, z, '#ff6020', r * 2.4 * sc, 0.4); for (let i = 0; i < 4 * sc; i++) { const [px, pz] = R(); pillar(px, pz, 0.3, 1.6 + Math.random() * 1.5, '#ff7a30', 0.45); } }
      if (huge) emo('🔥', 2, { size: 24, vy: 1.8 });
      break;
    case 'ice':
      if (k !== 'cast') for (let i = 0; i < 5 * sc; i++) { const [px, pz] = R(); spike(px, pz, 0.8 + Math.random() * 1.2 * sc, '#b8ecff', 1.1); }
      for (let i = 0; i < n; i++) { const [px, pz] = R(); particle(px, 2 + Math.random(), pz, '#e8f8ff', { vx: (Math.random() - 0.5) * 0.6, vz: (Math.random() - 0.5) * 0.6, vy: -0.8, grav: 0.3, life: 1.2, size: 0.25 }); }
      emo('❄️', big ? 4 : 2, { vy: -0.6, life: 1.3, size: 18 });
      ring(x, z, r * 1.1, '#c8f4ff', { life: 0.7, width: 0.12 });
      break;
    case 'thunder':
      if (k !== 'cast') for (let i = 0; i < 2 + 2 * sc; i++) { const [px, pz] = R(); const pts = []; let yy = 9, xx = px, zz = pz; while (yy > 0) { pts.push(new THREE.Vector3(xx, yy, zz)); yy -= 1.2; xx += (Math.random() - 0.5) * 0.9; zz += (Math.random() - 0.5) * 0.9; } pts.push(new THREE.Vector3(px, 0, pz)); const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#fff8a0', transparent: true, blending: THREE.AdditiveBlending })); S.dyn.add(l); S.beams.push({ obj: l, life: 0.25 + Math.random() * 0.15, t: 0 }); flash(px, 0.4, pz, '#fff4a0', 2.2, 0.25); }
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; particle(x, 0.6, z, '#fffbd0', { vx: Math.cos(a) * 7, vz: Math.sin(a) * 7, vy: 1, grav: 6, life: 0.25, size: 0.25 }); }
      S.shake = Math.max(S.shake, big ? 0.25 : 0.12);
      break;
    case 'shadow':
      emo(huge ? '💀' : '👻', big ? 3 : 1, { vy: 1.4, life: 1.2 });
      for (let i = 0; i < n * 1.5; i++) { const [px, pz] = R(); particle(px, 0.2, pz, i % 2 ? '#8040c0' : '#c080ff', { vx: 0, vz: 0, vy: 1 + Math.random() * 2, grav: -0.5, life: 1 + Math.random() * 0.6, size: 0.7 }); }
      ring(x, z, r, '#9050e0', { life: 0.8, width: 0.5, opacity: 0.6 });
      break;
    case 'holy':
      if (k !== 'cast') for (let i = 0; i < 3 * sc; i++) { const [px, pz] = R(); pillar(px, pz, 0.35, 10, '#fff0b0', 0.6); }
      for (let i = 0; i < n; i++) { const [px, pz] = R(); particle(px, 3 + Math.random() * 2, pz, '#fff4c0', { vy: -1.5, grav: 0, life: 1, size: 0.35 }); }
      emo('🪶', big ? 3 : 1, { vy: -0.5, life: 1.4, size: 18 });
      ring(x, z, r * 1.2, '#ffe890', { life: 0.8, width: 0.08 });
      break;
    case 'blood':
      for (let i = 0; i < 3 * sc; i++) streak(x, z, (f.a || 0) + (Math.random() - 0.5) * 2, r * 1.4, 0.25, '#ff2020', 0.35);
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; particle(x, 0.9, z, '#d01010', { vx: Math.cos(a) * 4, vz: Math.sin(a) * 4, vy: 2, grav: 10, life: 0.5, size: 0.3 }); }
      if (big) flash(x, 1, z, '#ff2020', r * 2.2, 0.25);
      break;
    case 'wind':
      for (let j = 0; j < 2 + sc; j++) ring(x, z, r * (0.6 + j * 0.35), '#d8fff0', { life: 0.45 + j * 0.1, width: 0.06, y: 0.3 + j * 0.4 });
      for (let i = 0; i < n * 1.5; i++) { const a = Math.random() * 6.28, d = r * (0.3 + Math.random() * 0.7); particle(x + Math.cos(a) * d, 0.3, z + Math.sin(a) * d, '#e0fff8', { vx: -Math.sin(a) * 6, vz: Math.cos(a) * 6, vy: 2, grav: 0, life: 0.4, size: 0.22 }); }
      break;
    case 'petal':
      emo('🌸', big ? 6 : 3, { vy: -0.3, life: 1.3, size: 16 });
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; particle(x, 1, z, '#ffb0d8', { vx: Math.cos(a) * 3, vz: Math.sin(a) * 3, vy: 1, grav: 0.5, life: 0.8, size: 0.3 }); }
      break;
    case 'focus':
      ring(x, z, 1.3 * sc, '#ffffff', { life: 0.5, width: 0.06, from: 2.5 }); ring(x, z, 0.6 * sc, '#ff6060', { life: 0.5, width: 0.2, from: 3 });
      flash(x, 1, z, '#ffffff', 1.6 * sc, 0.15);
      break;
    case 'earth':
      if (k !== 'cast') for (let i = 0; i < 6 * sc; i++) { const [px, pz] = R(); chunk(px, pz, i % 2 ? '#8a6a48' : '#6a8a48', 0.9); }
      emo('🌿', big ? 3 : 1, { vy: 0.8, size: 16 });
      ring(x, z, r, '#a08050', { life: 0.5, width: 0.4, opacity: 0.6 });
      break;
    case 'feather':
      emo('🪶', big ? 5 : 2, { vy: -0.4, life: 1.4, size: 18 });
      if (huge) emo('🦅', 1, { vy: 2, size: 30 });
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; particle(x, 1.2, z, '#fff0d0', { vx: Math.cos(a) * 3, vz: Math.sin(a) * 3, vy: 1.5, grav: 1, life: 0.6, size: 0.25 }); }
      break;
    case 'rain':
      for (let i = 0; i < n * 2; i++) { const [px, pz] = R(); particle(px, 6 + Math.random() * 3, pz, '#a0e0ff', { vy: -16, grav: 0, life: 0.45, size: 0.18 }); }
      ring(x, z, r, '#90d8f0', { life: 0.6, width: 0.1 });
      break;
    case 'chi':
      for (let j = 0; j < 2 + (big ? 2 : 0); j++) ring(x, z, r * (0.5 + j * 0.4), '#ffb050', { life: 0.3 + j * 0.08, width: 0.18, y: 0.6 });
      flash(x, 1, z, '#ffc060', r * 2, 0.2);
      if (big) emo('👊', 1, { vy: 1.5, size: 26 });
      S.shake = Math.max(S.shake, 0.15);
      break;
    case 'talisman':
      emo('📜', big ? 4 : 2, { vy: 1, life: 1.1, size: 18 });
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.28; particle(x + Math.cos(a) * r, 0.5, z + Math.sin(a) * r, '#ff90b0', { vx: -Math.sin(a) * 3, vz: Math.cos(a) * 3, vy: 0.5, grav: 0, life: 0.6, size: 0.35 }); }
      break;
    case 'star':
      emo('⭐', big ? 4 : 2, { vy: 0.8, size: 18 });
      for (let i = 0; i < 3 + sc * 2; i++) { const [ax, az] = R(), [bx, bz] = R(); beamLine(ax, az, bx, bz, '#d8c8ff', { y: 0.3, life: 0.5, jag: 0 }); }
      break;
    case 'shield':
      for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28; flash(x + Math.cos(a) * r * 0.8, 0.8, z + Math.sin(a) * r * 0.8, '#ffe8a0', 0.9, 0.4); }
      ring(x, z, r * 0.9, '#ffe080', { life: 0.6, width: 0.12, y: 0.8 });
      if (big) emo('🛡️', 1, { vy: 1.2, size: 24 });
      break;
  }
}
function fxObj(obj, life, upd) { S.dyn.add(obj); S.fxo.push({ obj, life, t: 0, upd }); upd(0, obj); return obj; }
/** 타격 불꽃: 별 + 튀는 불티 */
function hitSpark(x, y, z, color, big, lite) {
  // 한 프레임에 많이 맞으면: 별은 16개까지만, 불티는 적게
  if (lite && S.hitN > 16) { for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28; particle(x, y, z, color, { vx: Math.cos(a) * 5, vz: Math.sin(a) * 5, vy: 2, life: 0.25, size: 0.3, grav: 14 }); } return; }
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, rotation: Math.random() * 3 }));
  sp.position.set(x, y, z);
  const sz = big ? 3.4 : 2.1;
  fxObj(sp, big ? 0.22 : 0.15, (f, o) => { o.scale.setScalar(sz * (f < 0.3 ? 0.5 + f / 0.3 * 0.5 : 1 - (f - 0.3) * 1.2)); o.material.opacity = 1 - f * f; });
  for (let i = 0; i < (lite ? 4 : big ? 14 : 7); i++) { const a = Math.random() * 6.28, v = (big ? 9 : 6) * (0.5 + Math.random() * 0.5); particle(x, y, z, i % 2 ? '#ffffff' : color, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 1 + Math.random() * 4, life: 0.25 + Math.random() * 0.15, size: big ? 0.35 : 0.25, grav: 14 }); }
  if (big && !lite) ring(x, z, 1.8, color, { life: 0.25, y: y - 0.4, width: 0.18 });
}
/** 휘두르기 궤적: 바깥 가장자리가 밝은 초승달이 빠르게 쓸고 지나감 */
const SWOOSH_VS = 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';
const SWOOSH_FS = `uniform vec3 uC; uniform float uP, uArc, uR, uA; varying vec2 vP;
void main(){ float r = length(vP) / uR; float a = atan(vP.y, vP.x); float u = a / uArc + 0.5;
 float head = uP * 1.3; float d = head - u; if (d < 0.0) discard;
 float trail = exp(-d * 3.2); float edge = smoothstep(0.35, 0.92, r) * (1.0 - smoothstep(0.97, 1.0, r));
 float core = smoothstep(0.82, 0.96, r) * (1.0 - smoothstep(0.96, 1.0, r));
 vec3 col = mix(uC, vec3(1.0), core * 0.9); float al = edge * trail * uA; gl_FragColor = vec4(col * al, al); }`;
function swoosh(x, z, a, r, arcDeg, color, { y = 0.9, life = 0.26, flip = false, tilt = 0 } = {}) {
  const arc = (arcDeg * Math.PI) / 180;
  const geo = new THREE.RingGeometry(r * 0.3, r * 1.08, 40, 1, -arc / 2, arc);
  const mat = new THREE.ShaderMaterial({ vertexShader: SWOOSH_VS, fragmentShader: SWOOSH_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uC: { value: C(color) }, uP: { value: 0 }, uArc: { value: arc }, uR: { value: r * 1.08 }, uA: { value: 1 } } });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.order = 'YXZ'; m.rotation.x = -Math.PI / 2 + tilt; m.rotation.y = 0; m.rotation.z = -a; if (flip) m.scale.y = -1;
  m.position.set(x, y, z);
  fxObj(m, life, (f, o) => { o.material.uniforms.uP.value = Math.min(1, f * 2.2); o.material.uniforms.uA.value = f < 0.45 ? 1 : 1 - (f - 0.45) / 0.55; });
  return m;
}
/** 바닥 마법진 */
function magicCircle(x, z, r, color, life = 0.8, y = 0.06) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), addMat(color, magicTex));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z);
  return fxObj(m, life, (f, o) => { const k = f < 0.18 ? f / 0.18 : 1; o.scale.setScalar(r * 2 * (0.4 + 0.6 * (1 - Math.pow(1 - k, 3)))); o.rotation.z = f * 2.2; o.material.opacity = f < 0.7 ? 1 : 1 - (f - 0.7) / 0.3; });
}
/** 빛 기둥 */
function pillar(x, z, r, h, color, life = 0.6) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24, 1, true), addMat(color, pillarTex));
  m.position.set(x, h / 2, z);
  return fxObj(m, life, (f, o) => { o.scale.set(0.3 + f * 0.9, f < 0.2 ? f / 0.2 : 1, 0.3 + f * 0.9); o.material.opacity = 1 - f; });
}
/** 바닥을 길게 긋는 빛 줄기 */
function streak(x, z, a, len, w, color, life = 0.45) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), addMat(color, glowTex));
  m.rotation.order = 'YXZ'; m.rotation.y = -a; m.rotation.x = -Math.PI / 2;
  m.position.set(x + Math.cos(a) * len / 2, 0.15, z + Math.sin(a) * len / 2);
  return fxObj(m, life, (f, o) => { o.scale.set(len * (f < 0.15 ? f / 0.15 : 1), w * 1.6 * (1 - f * 0.6), 1); o.material.opacity = 1 - f; });
}
/** 보호막 거품 (가장자리가 빛나는 공) */
const BUBBLE_FS = `uniform vec3 uC; uniform float uT, uA; varying vec3 vN; varying vec3 vV; varying float vY;
void main(){ float fr = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2); float hex = 0.5 + 0.5 * sin(vY * 22.0 - uT * 4.0);
 float al = (fr * 0.85 + 0.08 + hex * 0.06 * fr) * uA; gl_FragColor = vec4(mix(uC, vec3(1.0), fr * 0.5) * al, al); }`;
const BUBBLE_VS = 'varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalMatrix * normal; vV = -mv.xyz; vY = position.y; gl_Position = projectionMatrix * mv; }';
function makeBubble() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), new THREE.ShaderMaterial({ vertexShader: BUBBLE_VS, fragmentShader: BUBBLE_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uC: { value: C('#80d8ff') }, uT: { value: 0 }, uA: { value: 0 } } }));
  m.scale.set(1.05, 1.25, 1.05); m.position.y = 1.0; m.visible = false; m.renderOrder = 5;
  return m;
}
const Snd3 = () => window.Sound;
function entPos(id) { const e = S.players.get(id); return e ? e.root.position : null; }

const EL_SND = { shield: 'buff', blood: 'hit', wind: 'wind', petal: 'wind', fire: 'fire', ice: 'ice', thunder: 'thunder', shadow: 'dark', focus: 'zap', earth: 'boom', feather: 'wind', rain: 'ice', holy: 'holy', chi: 'buff', talisman: 'holy', star: 'holy' };
const DIE_SND = { mushroom: 'die_plant', plant: 'die_plant', bunny: 'die_beast', beast: 'die_beast', bird: 'die_beast', bat: 'die_beast', crab: 'die_bone', turtle: 'die_bone', skeleton: 'die_bone', golem: 'die_bone', knight: 'die_bone', ghost: 'die_spirit', queen: 'die_spirit', dragon: 'die_beast', goblin: 'die_beast', ogre: 'die_beast', humanoid: 'die_beast' };
function effect(f) {
  // 멀리서 난 소리는 작게
  const S0 = window.Sound, meE = S.players.get(S.meId);
  const vd = meE && f.x != null ? Math.max(0.1, Math.min(1, 1.3 - Math.hypot(meE.x - f.x, meE.y - f.y) / 22)) : 1;
  const Snd = S0 && { play: (n, v = 1) => S0.play(n, v * vd) };
  if (f.el && f.k !== 'dmg' && f.k !== 'combo') {
    try { elementFx(f); } catch { /* 효과만 빠짐 */ }
    const es = EL_SND[EL_STYLE[f.el]]; if (Snd && es && f.k !== 'cast') Snd.play(es, 0.8);
  }
  switch (f.k) {
    case 'dmg': {
      const mine = f.p === 0; // 몬스터가 맞음
      const byMe = f.s && f.s === S.meId;
      const size = f.c ? 34 : mine ? (byMe ? 24 : 20) : 22;
      text(f.x, 1.8, f.y, f.c ? f.v + '!' : f.v, f.c ? '#ffd030' : mine ? (byMe ? '#ffffff' : '#e0e0f0') : '#ff5858', { size, life: f.c ? 1.1 : 0.85 });
      const m = S.mobs.get(f.t) || [...S.mobs.values()].find((e) => Math.abs(e.x - f.x) < 0.3 && Math.abs(e.y - f.y) < 0.3);
      const hy = m ? (m.topH ? Math.min(2.2, m.topH * 0.55) : 0.9) : 1.0;
      S.hitN = (S.hitN || 0) + 1;
      if (mine) hitSpark(f.x, hy, f.y, f.c ? '#ffd040' : f.sk ? '#ffe8b0' : '#fff0d0', !!f.c, S.hitN > 8);
      else burst(f.x, 0.9, f.y, '#ff8080', 6, 2.5, { life: 0.35, size: 0.3 });
      if (m) {
        m.hitT = 0; if (m.model && (f.c || Math.random() < 0.6)) m.ctl.trigger('hit');
        // 맞은 쪽 반대로 살짝 밀림 (보기만)
        if (f.sx !== undefined) { const dx = f.x - f.sx, dz = f.y - f.sy, d = Math.hypot(dx, dz) || 1, k = (f.c ? 0.55 : 0.32) * (m.def.boss ? 0.3 : 1); m.kbx = (m.kbx || 0) + dx / d * k; m.kbz = (m.kbz || 0) + dz / d * k; }
      }
      if (byMe) { S.hitStop = Math.max(S.hitStop, f.c ? 0.085 : 0.045); S.shake = Math.max(S.shake, f.c ? 0.3 : 0.17); }
      if (!mine) { const pe = S.players.get(f.t) ? [f.t, S.players.get(f.t)] : [...S.players.entries()].find(([, e]) => Math.abs(e.x - f.x) < 0.4 && Math.abs(e.y - f.y) < 0.4); if (pe) { pe[1].hitT = 0; if (pe[1].model && f.v >= 1) pe[1].ctl.trigger('hit'); if (pe[0] === S.meId) { S.shake = Math.max(S.shake, 0.3); S.hurtT = 0; } } }
      if (Snd) Snd.play(mine ? (f.c ? 'crit' : 'hit') : 'hurt', mine && !byMe ? 0.6 : 1);
      break;
    }
    case 'miss': text(f.x, 2.0, f.y, '회피!', '#a0e8ff', { size: 22, life: 0.8, outline: '#10283a' }); break;
    case 'roll': {
      const e = S.players.get(f.id);
      if (e && e.model) e.ctl.trigger('dash');
      for (let i = 0; i < 8; i++) { const a = Math.random() * 6.28; particle(f.x + Math.cos(a) * 0.3, 0.2, f.y + Math.sin(a) * 0.3, '#e8dcc8', { vx: Math.cos(a) * 1.5, vz: Math.sin(a) * 1.5, vy: 0.8, grav: 1, life: 0.5, size: 0.7 }); }
      if (e) e.rollT = 0;
      if (Snd) Snd.play('dash');
      break;
    }
    case 'charge': { // 캐스팅 시작: 발밑에 마법진이 차오름
      const e = S.players.get(f.id); const x = e ? e.x : f.x, z = e ? e.y : f.y;
      magicCircle(x, z, 1.8, f.c, f.t + 0.2, 0.08);
      fxObj(new THREE.Mesh(new THREE.RingGeometry(0.2, 0.32, 40), new THREE.MeshBasicMaterial({ color: f.c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })), f.t, (t, o) => { o.rotation.x = -Math.PI / 2; const p = e ? e.root.position : { x, z }; o.position.set(p.x, 0.12, p.z); o.scale.setScalar(1 + t * 5); o.material.opacity = 0.4 + t * 0.6; });
      for (let i = 0; i < 16; i++) { const a = i * 0.39; particle(x + Math.cos(a) * 2, 0.2, z + Math.sin(a) * 2, f.c, { vx: -Math.cos(a) * 2.2, vz: -Math.sin(a) * 2.2, vy: 1.5, grav: -0.5, life: Math.min(1.2, f.t), size: 0.32 }); }
      if (Snd) Snd.play('charge');
      break;
    }
    case 'mgPick': { const mine = f.id === S.meId; burst(f.x, 1, f.y, f.v > 1 ? '#ffb020' : '#fff080', f.v > 1 ? 18 : 10, 3); text(f.x, 2.2, f.y, '+' + f.v, f.v > 1 ? '#ffb020' : '#fff4a0', { size: mine ? 26 : 18, life: 0.8 }); if (Snd) Snd.play(f.v > 1 ? 'rare' : 'coin', mine ? 0.9 : 0.4); break; }
    case 'mgBomb': { burst(f.x, 0.8, f.y, '#8070a0', 14, 3); ring(f.x, f.y, 1.6, '#a080ff', { life: 0.4 }); if (f.id) text(f.x, 2.2, f.y, '-2', '#c0a0ff', { size: 22, life: 0.8 }); if (Snd) Snd.play('thunder', 0.5); break; }
    case 'mgGo': { if (Snd) Snd.play('whistle', 1); break; }
    case 'mgEnd': { if (Snd) Snd.play('quest', 0.9); break; }
    case 'castcut': { burst(f.x, 1, f.y, '#c0c0c0', 10, 2, { life: 0.4 }); text(f.x, 2.4, f.y, '끊김!', '#d0d0e0', { size: 18, life: 0.7 }); if (Snd) Snd.play('bad', 0.6); break; }
    case 'cast': {
      if (Snd) Snd.play(EL_SND[EL_STYLE[f.el]] === 'fire' ? 'fire' : 'cast', 0.7);
      const e = S.players.get(f.id);
      const x = e ? e.x : f.x, z = e ? e.y : f.y;
      if (f.r) { magicCircle(x, z, 1.5, f.c, 0.75); pillar(x, z, 0.7, 2.6, f.c, 0.45); }
      for (let i = 0; i < 10; i++) { const a = i * 0.628; particle(x + Math.cos(a) * 0.9, 0.15, z + Math.sin(a) * 0.9, f.c, { vx: -Math.cos(a) * 1.2, vz: -Math.sin(a) * 1.2, vy: 2.5, grav: -1, life: 0.6, size: 0.35 }); }
      break;
    }
    case 'heal': text(f.x, 2.0, f.y, '+' + f.v, '#70f890', { size: 22 }); flash(f.x, 1, f.y, '#90ffb0', 2.2, 0.35); burst(f.x, 0.5, f.y, '#90ffb0', 8, 1, { vy: 3, grav: -1, life: 0.9 }); break;
    case 'sp': { const p = entPos(f.id); if (p) burst(p.x, 0.5, p.z, '#80b0ff', 10, 1, { vy: 3, grav: -1 }); if (Snd) Snd.play('potion'); break; }
    case 'slash': {
      const big = f.r > 2.5 || f.arc > 140;
      swoosh(f.x, f.y, f.a, f.r, f.arc + 20, f.c, { flip: !!(f.n % 2), y: 0.85 + (f.n || 0) * 0.12, life: big ? 0.32 : 0.24, tilt: f.n % 2 ? 0.25 : -0.15 });
      if (big) { swoosh(f.x, f.y, f.a, f.r * 0.8, f.arc, '#ffffff', { y: 0.6, life: 0.22 }); for (let i = 0; i < 8; i++) { const a = f.a + (Math.random() - 0.5) * f.arc * Math.PI / 180; particle(f.x + Math.cos(a) * f.r, 0.8, f.y + Math.sin(a) * f.r, f.c, { vx: Math.cos(a) * 3, vz: Math.sin(a) * 3, vy: 1.5, life: 0.4, size: 0.4 }); } }
      if (Snd && !f.n) Snd.play('swing');
      break;
    }
    case 'claw': swoosh(f.x, f.y, f.a, f.r, 100, '#ff8070', { life: 0.22 }); break;
    case 'boom': {
      ring(f.x, f.y, f.r, f.c, { life: 0.5, width: 0.35 });
      ring(f.x, f.y, f.r * 1.25, '#ffffff', { life: 0.3, width: 0.08 });
      flash(f.x, 0.8, f.y, f.c, f.r * 2.6, 0.4);
      pillar(f.x, f.y, Math.max(0.6, f.r * 0.45), f.big ? 9 : 5, f.c, 0.5);
      magicCircle(f.x, f.y, f.r * 0.9, f.c, 0.6, 0.07);
      S.shake = Math.max(S.shake, 0.18);
      burst(f.x, 0.5, f.y, f.c, f.big ? 30 : 12, f.r * 2, { life: 0.7 });
      if (f.big) { S.shake = Math.max(S.shake, 0.35); flash(f.x, 4, f.y, '#ffffff', f.r * 1.5, 0.2); }
      if (Snd) Snd.play(f.big ? 'bigboom' : 'boom');
      break;
    }
    case 'nova': ring(f.x, f.y, f.r, f.c, { life: 0.45, width: 0.35 }); ring(f.x, f.y, f.r * 0.7, '#ffffff', { life: 0.3, width: 0.12 }); flash(f.x, 0.6, f.y, f.c, f.r * 1.8, 0.3); burst(f.x, 0.5, f.y, f.c, 22, f.r * 2.4, { life: 0.55, vy: 1 }); S.shake = Math.max(S.shake, 0.15); if (Snd) Snd.play('cast'); break;
    case 'line': {
      const dx = Math.cos(f.a), dz = Math.sin(f.a);
      for (let i = 0; i < 10; i++) { const t = (i / 9) * f.len; flash(f.x + dx * t, 0.6, f.y + dz * t, f.c, f.w * 1.6, 0.3 + i * 0.02); }
      streak(f.x, f.y, f.a, f.len, f.w, f.c, 0.5); streak(f.x, f.y, f.a, f.len, f.w * 0.35, '#ffffff', 0.3);
      S.shake = Math.max(S.shake, 0.15);
      if (Snd) Snd.play('boom');
      break;
    }
    case 'dash': case 'blink': {
      const n = 10;
      for (let i = 0; i < n; i++) { const t = i / n; particle(f.x + (f.x2 - f.x) * t, 0.8, f.y + (f.y2 - f.y) * t, f.c, { vy: 0.5, life: 0.4, size: 0.9, grav: 0 }); }
      if (f.k === 'blink') flash(f.x, 1, f.y, f.c, 2.5, 0.3);
      if (Snd) Snd.play('dash');
      break;
    }
    case 'beam': beamLine(f.x, f.y, f.x2, f.y2, f.c, { y: 1.1, jag: 0.6 }); if (Snd) Snd.play('zap'); break;
    case 'buff': { const p = entPos(f.id); if (p) { ring(p.x, p.z, 1.3, f.c, { life: 0.7, y: 0.1 }); pillar(p.x, p.z, 0.9, 3.5, f.c, 0.7); magicCircle(p.x, p.z, 1.2, f.c, 0.9); for (let i = 0; i < 10; i++) { const a = i * 0.63; particle(p.x + Math.cos(a) * 0.8, 0.2, p.z + Math.sin(a) * 0.8, f.c, { vy: 2.5, grav: -0.5, life: 0.9, size: 0.35 }); } } if (Snd) Snd.play('buff'); break; }
    case 'combo': { const p = entPos(f.id); if (p) { if (f.fin) { ring(p.x, p.z, 1.6, '#ffd040', { life: 0.35, y: 0.3 }); } else { S.comboTxt = { id: f.id, n: f.n, name: f.name, t: performance.now() / 1000 }; ring(p.x, p.z, 2.0, '#ffd040', { life: 0.45, y: 0.2 }); for (let i = 0; i < 12; i++) { const a = i * 0.52; particle(p.x + Math.cos(a) * 0.5, 0.8, p.z + Math.sin(a) * 0.5, '#ffe080', { vx: Math.cos(a) * 3, vz: Math.sin(a) * 3, vy: 1.5, life: 0.4, size: 0.35 }); } S.hitStop = Math.max(S.hitStop, 0.05); } } break; }
    case 'emote': { const pe = S.players.get(f.id); if (pe) pe.emote = { ch: f.e, t: performance.now() / 1000 }; break; }
    case 'lvup': {
      const p = entPos(f.id);
      if (p) {
        for (let i = 0; i < 30; i++) { const a = i * 0.42; particle(p.x + Math.cos(a) * 0.7, 0.2 + i * 0.12, p.z + Math.sin(a) * 0.7, f.c, { vy: 3, grav: -1, life: 1.4, size: 0.4 }); }
        ring(p.x, p.z, 2.2, f.c, { life: 0.9 });
        text(p.x, 3, p.z, f.cls ? 'CLASS UP!' : 'LEVEL UP!', f.c, { size: 30, life: 1.8, vy: 0.8 });
      }
      if (Snd) Snd.play('levelup');
      break;
    }
    case 'quest': { const p = entPos(f.id); if (p) text(p.x, 3.4, p.z, '퀘스트 완료!', '#ffe070', { size: 28, life: 2, vy: 0.6 }); if (Snd) Snd.play('quest'); break; }
    case 'dgdoor': { burst(f.x, 2, f.y, '#a0ffb0', 30, 4, { life: 1 }); ring(f.x, f.y, 4, '#80ffa0', { life: 0.8 }); S.shake = Math.max(S.shake, 0.3); if (Snd) Snd.play('gate'); break; }
    case 'dglit': { const e = S.dgParts?.get(f.id); burst(f.x, 1.2, f.y, e ? e.col : '#ffd040', 14, 3, { life: 0.6 }); if (e) e.flash = 0.5; if (Snd) Snd.play('chime'); break; }
    case 'dgflash': { const e = S.dgParts?.get(f.id); if (e) e.flash = 0.75; pillar(f.x, f.y, 0.6, 5, e ? e.col : '#ffffff', 0.7); text(f.x, 3.2, f.y, String(f.n), e ? e.col : '#ffffff', { size: 30, life: 0.9 }); if (Snd) Snd.play('chime'); break; }
    case 'dgfail': { burst(f.x, 1, f.y, '#ff4040', 30, 5, { life: 0.7 }); ring(f.x, f.y, 3, '#ff3030', { life: 0.6 }); S.shake = Math.max(S.shake, 0.35); break; }
    case 'dglever': { const e = S.dgParts?.get(f.id); if (e && e.top) e.top.rotation.x = -e.top.rotation.x; burst(f.x, 1, f.y, '#60d0ff', 10, 2.5, { life: 0.5 }); break; }
    case 'bblink': { burst(f.x, 1.2, f.y, '#b080ff', 16, 4, { life: 0.5 }); ring(f.x, f.y, 2.2, '#c090ff', { life: 0.5 }); if (Snd) Snd.play('dash'); break; }
    case 'bpull': { for (let i = 0; i < 3; i++) ring(f.x, f.y, f.r * (1 - i * 0.25), '#6040a0', { life: 0.6 + i * 0.15, from: 1, width: 0.4 }); for (let i = 0; i < 24; i++) { const a = i * 0.26, d = f.r * 0.9; particle(f.x + Math.cos(a) * d, 0.5, f.y + Math.sin(a) * d, '#8060c0', { vx: -Math.cos(a) * d * 1.6, vz: -Math.sin(a) * d * 1.6, vy: 0, grav: 0, life: 0.6, size: 0.4 }); } if (Snd) Snd.play('boom'); break; }
    case 'gath': {
      const ic = { herb: '🌿', ore: '🪨', fish: '🐟', wood: '🪵' }[f.g] || '✨';
      for (let i = 0; i < 3; i++) text(f.x + (i - 1) * 0.4, 1.6 + i * 0.25, f.y, ic, '#fff', { size: 20, life: 1.1, vy: 1.4, outline: 'rgba(0,0,0,0)' });
      burst(f.x, 0.6, f.y, f.g === 'fish' ? '#a0e0ff' : f.g === 'ore' ? '#ffd090' : '#c0ff90', 10, 2.2, { life: 0.5 });
      if (Snd) Snd.play('pickup');
      break;
    }
    case 'die': { if (!f.boss && Snd) { const dm = S.mobs.get(f.id) || (S.dyingList || []).find((x) => x.id === f.id); const ds = dm && (/jelly|slime|blob/.test(dm.def.id || '') ? 'die_slime' : DIE_SND[dm.def.shape]); if (ds) { Snd.play(ds); f.silent = 1; } } S.dieN = (S.dieN || 0) + 1; burst(f.x, 0.7, f.y, f.boss ? '#ffd060' : '#fff8e0', f.boss ? 50 : S.dieN > 6 ? 4 : 12, f.boss ? 7 : 2.5, { life: f.boss ? 1.4 : 0.6 }); if (f.boss) { S.shake = 0.6; ring(f.x, f.y, 8, '#ffe080', { life: 1.2 }); } if (Snd && !f.silent) Snd.play(f.boss ? 'bossdie' : 'die'); break; }
    case 'silver': { if (S.meId) burst(f.x, 0.6, f.y, '#f0f0f0', 4, 1.2, { life: 0.5, size: 0.25 }); break; }
    case 'down': { const p = entPos(f.id); if (p) burst(p.x, 0.5, p.z, '#a0a0c0', 15, 2); if (Snd) Snd.play('down'); break; }
    case 'revive': { const p = entPos(f.id); if (p) { ring(p.x, p.z, 2, '#ffffff', { life: 0.9 }); for (let i = 0; i < 20; i++) particle(p.x + (Math.random() - 0.5), 0.2, p.z + (Math.random() - 0.5), '#fff8d0', { vy: 4, grav: -1, life: 1.2 }); } if (Snd) Snd.play('revive'); break; }
    default:
  }
}

// ───────── 채집 동작: 도끼질 · 곡괭이질 · 낚시 · 약초 캐기 ─────────
const GATHER_MOTION = { wood: { clip: '1H_Melee_Attack_Chop', speed: 0.75, every: 1.0 }, ore: { clip: '2H_Melee_Attack_Chop', speed: 0.7, every: 1.25 }, fish: { clip: 'Idle', speed: 1 }, herb: { clip: 'Interact', speed: 0.8, every: 1.2 } };
function gatherTool(k) {
  const g = new THREE.Group();
  const mat = (c) => new THREE.MeshToonMaterial({ color: c, gradientMap: GRAD });
  const part = (geo, c, p, r) => { const m = new THREE.Mesh(geo, mat(c)); m.position.set(...p); if (r) m.rotation.set(...r); m.castShadow = true; g.add(m); return m; };
  if (k === 'wood') {
    const tpl = A.gear && A.gear['1H_Axe'];
    if (tpl) { g.add(tpl.clone(true)); return g; }
    part(Cyl(0.04, 0.05, 0.9, 6), '#8a5a32', [0, 0.35, 0]); part(Box(0.08, 0.28, 0.32), '#c8ccd4', [0, 0.72, 0.12]);
  } else if (k === 'ore') {
    part(Cyl(0.04, 0.05, 1.0, 6), '#8a5a32', [0, 0.4, 0]);
    part(Cone(0.06, 0.55, 5), '#b8bcc8', [0, 0.86, 0.26], [Math.PI / 2 + 0.3, 0, 0]); part(Cone(0.06, 0.55, 5), '#b8bcc8', [0, 0.86, -0.26], [-Math.PI / 2 - 0.3, 0, 0]);
  } else if (k === 'fish') {
    part(Cyl(0.05, 0.06, 0.4, 6), '#6a3a22', [0, 0.1, 0]);
    part(Cyl(0.018, 0.035, 2.2, 5), '#d8b878', [0, 1.4, 0]);
    part(Tor(0.06, 0.02, 4, 8), '#c0c0c8', [0.06, 0.45, 0], [0, Math.PI / 2, 0]);
    const tip = new THREE.Object3D(); tip.position.set(0, 2.5, 0); g.add(tip); g.userData.tip = tip;
  } else {
    part(Cyl(0.03, 0.035, 0.32, 5), '#8a5a32', [0, 0.1, 0]); part(Box(0.12, 0.22, 0.03), '#c8ccd4', [0, 0.34, 0]);
  }
  return g;
}
function gatherTick(e, d, id, dt, now) {
  const k = d.ga && !d.dead ? d.ga : null;
  if ((e.gaK || null) !== k) {
    // 끝: 도구 치우고 무기 다시
    if (e.gaTool) { e.gaTool.parent && e.gaTool.parent.remove(e.gaTool); e.gaTool = null; }
    gatherCleanup(e);
    for (const w of [e.wr, e.wl]) if (w) w.visible = true;
    e.ctl.work = null;
    e.gaK = k;
    if (k) {
      const M = GATHER_MOTION[k] || GATHER_MOTION.herb;
      // 채집터 쪽을 바라봄 (낚시는 물 쪽)
      const map = S.map, node = map && (map.gathers || []).filter((q) => q.k === k).sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y))[0];
      if (node && Math.hypot(node.x - e.x, node.y - e.y) < 3.5) {
        e.gaDir = k === 'fish' && node.f != null ? node.f : Math.atan2(node.y - e.y, node.x - e.x);
        e.tf = e.gaDir; if (id === S.meId && S.local) S.local.f = e.gaDir;
      } else e.gaDir = e.fr || 0;
      for (const w of [e.wr, e.wl]) if (w) w.visible = false;
      const hs = e.inner && e.inner.getObjectByName('handslotr');
      if (hs) { e.gaTool = gatherTool(k); hs.add(e.gaTool); }
      e.ctl.work = { name: M.clip, speed: M.speed };
      e.gaT = 0; e.gaHit = 0;
      if (k === 'fish') {
        e.ctl.trigger('shoot'); // 휙 던지기
        const bob = new THREE.Group();
        const fl = new THREE.Mesh(Sph(0.13, 10, 8), new THREE.MeshToonMaterial({ color: '#ff4848', gradientMap: GRAD })); bob.add(fl);
        const tp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: GRAD })); tp.position.y = 0.02; bob.add(tp);
        const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 12), 3));
        const line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: '#ffffff', linewidth: 2 })); line.frustumCulled = false;
        bob.userData = { line, fl }; e.gaBob = bob;
        if (S.zoneGroup) { S.zoneGroup.add(bob); S.zoneGroup.add(line); bob.userData.lineParent = S.zoneGroup; }
      }
    }
  }
  if (!k) return;
  e.tf = e.gaDir; if (id === S.meId && S.local) S.local.f = e.gaDir;
  e.gaT += dt;
  const M = GATHER_MOTION[k] || GATHER_MOTION.herb;
  const fx = Math.cos(e.gaDir), fy = Math.sin(e.gaDir);
  if (M.every && e.gaT > 0.45 && Math.floor((e.gaT - 0.45) / M.every) >= e.gaHit) {
    e.gaHit++;
    const px = e.x + fx * 0.9, py = e.y + fy * 0.9;
    const col = k === 'wood' ? ['#c89858', '#a87040', '#e0c090'] : k === 'ore' ? ['#ffe080', '#fff8d0', '#a8a8b8'] : ['#80d060', '#a8e878', '#ffd0e0'];
    for (let i = 0; i < (k === 'herb' ? 5 : 8); i++) particle(px, k === 'herb' ? 0.3 : 0.7, py, col[i % col.length], { vx: (Math.random() - 0.5) * 3, vz: (Math.random() - 0.5) * 3, vy: 1.5 + Math.random() * 2, grav: k === 'herb' ? 2 : 9, life: 0.5 + Math.random() * 0.3, size: k === 'ore' ? 0.22 : 0.3 });
    const Sd = Snd3(); if (Sd && id === S.meId) Sd.play(k === 'herb' ? 'pickup' : 'hit', 0.6);
  }
  if (k === 'fish' && e.gaBob) {
    const B = e.gaBob, tx = e.x + fx * 3.0, ty = e.y + fy * 3.0, cast = Math.min(1, e.gaT / 0.5);
    // 던지는 동안 포물선으로 날아가 물에 떨어지고, 그다음엔 둥실 · 가끔 쏙
    const dip = Math.sin(now * 1.7 + e.x) > 0.93 ? -0.12 : 0;
    const bx = e.x + fx * 3.0 * cast, by = e.y + fy * 3.0 * cast, h = cast < 1 ? Math.sin(cast * Math.PI) * 1.6 + 0.05 : 0.08 + Math.sin(now * 3) * 0.03 + dip;
    B.position.set(bx, h, by);
    if (cast >= 1 && (e.gaRip = (e.gaRip || 0) + dt) > (dip ? 0.25 : 1.1)) { e.gaRip = 0; particle(tx, 0.06, ty, '#e8f8ff', { vy: 0, grav: 0, life: 0.7, size: dip ? 0.9 : 0.6 }); }
    // 낚싯줄: 낚싯대 끝 → 찌 (살짝 처짐)
    const tip = e.gaTool && e.gaTool.userData.tip, pa = B.userData.line.geometry.attributes.position;
    if (tip) tip.getWorldPosition(tmpV); else tmpV.set(e.x, 2, e.y);
    for (let i = 0; i < 12; i++) { const t = i / 11; pa.setXYZ(i, tmpV.x + (bx - tmpV.x) * t, tmpV.y + (h - tmpV.y) * t - Math.sin(t * Math.PI) * 0.35 * cast, tmpV.z + (by - tmpV.z) * t); }
    pa.needsUpdate = true;
  }
}
function gatherCleanup(e) { if (e.gaBob) { const L = e.gaBob.userData.line; if (L && L.parent) L.parent.remove(L); if (e.gaBob.parent) e.gaBob.parent.remove(e.gaBob); e.gaBob = null; } }

// ───────── 매 프레임 ─────────
const tmpV = new THREE.Vector3();
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, S.clock.getDelta());
  const now = performance.now() / 1000;
  if (S.hzMesh) for (const [m, ph] of S.hzMesh) m.material.opacity = 0.42 + Math.sin(now * 2 + ph) * 0.12;
  if (S.waterTex) { S.waterTex.offset.x = now * 0.012; S.waterTex.offset.y = Math.sin(now * 0.4) * 0.02; }
  if (S.hooks.onFrame) S.hooks.onFrame(dt);
  if (S.zoneId < 0) { S.renderer.shadowMap.needsUpdate = true; S.renderer.render(S.scene, S.camera); return; }
  const k = 1 - Math.exp(-dt * 14);
  // 타격 정지: 내가 때린 순간 아주 잠깐 동작을 멈춰 손맛을 줌
  const adt = S.hitStop > 0 ? dt * 0.06 : dt;
  S.hitStop = Math.max(0, S.hitStop - dt);
  S.hurtT = (S.hurtT ?? 9) + dt;
  // 플레이어
  for (const [id, e] of S.players) {
    const d = e.d;
    if (id === S.meId && S.local) { e.x = S.local.x; e.y = S.local.y; if (S.local.f !== undefined) e.tf = S.local.f; }
    else { e.x += (e.tx - e.x) * k; e.y += (e.ty - e.y) * k; }
    e.root.position.set(e.x, 0, e.y);
    let df = e.tf - (e.fr ?? e.tf); while (df > Math.PI) df -= Math.PI * 2; while (df < -Math.PI) df += Math.PI * 2;
    e.fr = (e.fr ?? e.tf) + df * Math.min(1, dt * 18);
    e.root.rotation.y = -e.fr;
    // 보호막 거품 · 버프 오라
    if (d.sh || e.bubble) {
      if (!e.bubble) { e.bubble = makeBubble(); e.root.add(e.bubble); }
      const u = e.bubble.material.uniforms, want = d.sh && !d.dead ? 1 : 0;
      u.uA.value += (want - u.uA.value) * Math.min(1, dt * 8); u.uT.value = now;
      e.bubble.visible = u.uA.value > 0.02;
      const pul = 1 + Math.sin(now * 4) * 0.03; e.bubble.scale.set(1.05 * pul, 1.25 * pul, 1.05 * pul);
      if (want && !e.shOn && Snd3()) Snd3().play('buff');
      e.shOn = !!want;
    }
    if (d.bf && !d.dead && Math.random() < dt * 7) { const a = Math.random() * 6.28; particle(e.x + Math.cos(a) * 0.6, 0.1, e.y + Math.sin(a) * 0.6, '#ffe8a0', { vy: 1.8, grav: -0.3, life: 1.0, size: 0.28 }); }
    if (e.rollT !== undefined && e.rollT < 0.3) { e.rollT += dt; if (Math.random() < 0.7) particle(e.x, 0.25, e.y, '#efe4d0', { vy: 0.4, grav: 0, life: 0.4, size: 0.6 }); }
    if (e.model && e.wr && e.wRar >= 3 && !d.dead && Math.random() < dt * (e.wRar === 4 ? 14 : 6)) {
      e.wr.getWorldPosition(tmpV);
      particle(tmpV.x + (Math.random() - 0.5) * 0.5, tmpV.y + Math.random() * 0.6, tmpV.z + (Math.random() - 0.5) * 0.5, RARITY_COLORS[e.wRar], { vy: 0.8, grav: -0.2, life: 0.6, size: 0.25 });
    }
    // 탈것
    const rd = !d.dead && d.rd && S.cat.mounts?.[d.rd] ? d.rd : null;
    if ((e.mountK || null) !== rd) {
      if (e.mount) { e.root.remove(e.mount.g); e.mount = null; }
      e.mountK = rd;
      if (rd) { e.mount = buildMount(rd, S.cat.mounts[rd]); e.root.add(e.mount.g); for (let i = 0; i < 10; i++) particle(e.x, 0.5, e.y, '#fff8e0', { vx: (Math.random() - 0.5) * 3, vz: (Math.random() - 0.5) * 3, vy: 1.5, life: 0.5, size: 0.5 }); }
      if (e.tilt) e.tilt.position.y = 0;
    }
    if (e.mount && e.tilt) {
      const mv = !!d.mv, t = now * (mv ? 11 : 2);
      const fl = e.mount.float ? 0.25 + Math.sin(now * 2.2) * 0.08 : 0;
      const bob = mv ? Math.abs(Math.sin(t)) * 0.1 : Math.sin(t) * 0.015;
      e.mount.g.position.y = fl + bob;
      e.tilt.position.y = e.mount.saddle + fl + bob - 0.05;
      e.mount.legs.forEach((l, i) => { if (l.userData.wing) l.rotation.x = l.userData.wing * (0.5 + Math.sin(now * (mv ? 14 : 4)) * 0.4); else l.rotation.z = mv ? Math.sin(t + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI / 2 : 0)) * 0.6 : 0; });
      if (mv && !e.mount.float && Math.random() < dt * 10) particle(e.x, 0.1, e.y, '#e8dcc0', { vy: 0.5, grav: 0, life: 0.4, size: 0.45 });
    }
    if (e.model) {
      gatherTick(e, d, id, dt, now);
      e.ctl.update(adt, !!d.mv && !d.dead && !e.mount, !!d.dead, 1.15);
      animCosmetics(e.live, now, !!d.mv && !d.dead); wskinAnim(e.wsk, now);
      if (!d.dead) auraTick(e, d.look && d.look.aura, dt, !!d.mv);
      if (e.pet) petTick(e.pet, e, dt, now);
      if (e.glow) { e.glow.visible = !d.dead; e.glow.material.opacity = 0.28 + Math.sin(now * 3) * 0.08; }
      e.hitT = (e.hitT ?? 9) + dt;
      continue;
    }
    animHuman(e, dt, d.mv && !d.dead, now);
    // 쓰러짐
    e.deadT = d.dead ? Math.min(1, e.deadT + dt * 3) : Math.max(0, e.deadT - dt * 3);
    e.body.rotation.z = e.deadT * Math.PI / 2 * 0.95;
    e.body.position.y = e.deadT * 0.25;
    if (e.glow) e.glow.visible = !d.dead;
    // 맞으면 번쩍
    e.hitT = (e.hitT ?? 9) + dt;
  }
  // 몬스터
  for (const e of S.mobs.values()) {
    e.x += (e.tx - e.x) * k; e.y += (e.ty - e.y) * k;
    if (e.kbx || e.kbz) { const dk = Math.exp(-dt * 9); e.kbx *= dk; e.kbz *= dk; if (Math.abs(e.kbx) + Math.abs(e.kbz) < 0.005) e.kbx = e.kbz = 0; }
    e.root.position.set(e.x + (e.kbx || 0), 0, e.y + (e.kbz || 0));
    let df = e.tf - (e.fr ?? e.tf); while (df > Math.PI) df -= Math.PI * 2; while (df < -Math.PI) df += Math.PI * 2;
    e.fr = (e.fr ?? e.tf) + df * Math.min(1, dt * 10);
    e.root.rotation.y = -e.fr;
    e.born = Math.min(1, e.born + dt * 3);
    e.animT += adt; e.hitT += dt;
    if (e.elite && Math.random() < dt * 10) { const a = Math.random() * 6.28; particle(e.x + Math.cos(a) * 1.2, 0.2, e.y + Math.sin(a) * 1.2, '#ffd860', { vy: 2.2, grav: -0.3, life: 1.0, size: 0.4 }); }
    if ((e.st & 128) || e.bubble) { // 보스 방어 (수정 갑옷 · 전쟁 북)
      if (!e.bubble) { e.bubble = makeBubble(); e.bubble.material.uniforms.uC.value = C('#ffd070'); e.root.add(e.bubble); }
      const u = e.bubble.material.uniforms, want = e.st & 128 ? 1 : 0, sz = (e.def.size || 1) * 0.72;
      u.uA.value += (want - u.uA.value) * Math.min(1, dt * 6); u.uT.value = now;
      e.bubble.visible = u.uA.value > 0.02;
      const pul = 1 + Math.sin(now * 3) * 0.04; e.bubble.scale.set(sz * pul, sz * 1.2 * pul, sz * pul); e.bubble.position.y = sz * 0.9;
    }
    if (e.model) animMobModel(e, adt, now); else animMob(e, adt, now);
  }
  // 죽는 몬스터
  if (S.dyingList) {
    for (const e of S.dyingList) {
      if (e.model) { // 쓰러지는 동작을 보여 준 뒤 작아지며 사라짐
        e.dying += dt / 1.4;
        if (e.hero) e.ctl.update(dt, false, true); else e.ctl.update(dt, false);
        const k = e.dying < 0.6 ? 1 : Math.max(0.01, 1 - (e.dying - 0.6) / 0.4);
        e.root.scale.setScalar(k * (e.elite || 1));
        if (e.float) e.tilt.position.y = Math.max(0, e.tilt.position.y - dt * 2);
        continue;
      }
      e.dying += dt * 2.5; e.root.scale.setScalar(e.def.size * Math.max(0.01, 1 - e.dying)); e.root.position.y = e.dying * 0.5; e.root.rotation.z = e.dying * 1.2;
    }
    for (const e of S.dyingList.filter((x) => x.dying >= 1)) S.dyn.remove(e.root);
    S.dyingList = S.dyingList.filter((x) => x.dying < 1);
  }
  // 투사체
  for (const e of S.projs.values()) { e.x += (e.tx - e.x) * Math.min(1, k * 1.6); e.y += (e.ty - e.y) * Math.min(1, k * 1.6); e.obj.position.set(e.x, 1.0, e.y); if (Math.random() < dt * 45) particle(e.x, 1.0, e.y, e.c || '#ffffff', { vy: 0.2, grav: 0, life: 0.28, size: e.big ? 0.9 : 0.5 }); }
  for (const e of S.gzs.values()) { if (e.tx !== undefined && (e.tx !== e.x || e.ty !== e.y)) { e.x += (e.tx - e.x) * Math.min(1, dt * 16); e.y += (e.ty - e.y) * Math.min(1, dt * 16); e.obj.position.x = e.x; e.obj.position.z = e.y; } if (e.obj.userData.orb) e.obj.userData.orb.rotation.y += dt * 6; if (e.obj.userData.spin) e.obj.userData.spin.rotation.z += dt * 1.5; if (Math.random() < dt * 14 * e.r / 3) { const a = Math.random() * 6.28, r = Math.random() * e.r; particle(e.x + Math.cos(a) * r, 0.1, e.y + Math.sin(a) * r, e.c, { vy: e.heal ? 1.5 : 2.5, grav: -0.5, life: 0.9, size: 0.3 }); } }
  for (const e of S.warns.values()) { const p = Math.max(0.02, Math.min(1, e.prog + dt)); e.prog = p; if (e.k === 'circle') e.inn.scale.setScalar(p); else if (e.k === 'ring') e.inn.material.opacity = 0.1 + p * 0.35; else e.inn.scale.set(p, 1, 1); }
  for (const e of S.drops.values()) { const t = Math.min(1, (performance.now() - e.born) / 400); e.bag.position.y = 0.3 + Math.sin(t * Math.PI) * 0.9 + Math.sin(now * 3 + e.y0) * 0.05; e.bag.rotation.y += dt; }
  for (const p of S.portals) { p.disc.material.opacity = 0.8 + Math.sin(now * 3) * 0.12; p.disc.rotation.z = -now * 1.5; p.ring.rotation.z = now * 0.6; if (Math.random() < dt * 6) particle(p.pt.x + (Math.random() - 0.5) * 2, 0.3, p.pt.y + (Math.random() - 0.5) * 2, '#c0b0ff', { vy: 2, grav: -0.5, life: 1.2, size: 0.3 }); }
  if (S.warpStar) S.warpStar.rotation.y += dt * 1.2;
  dgAnim(dt, now);
  mgAnim(now);
  tevAnim(now);
  bossAnim(dt, now);
  if (S.acts) for (const e of S.acts.values()) { if (e.gem) { e.gem.rotation.y += dt * 1.5; e.gem.position.y = 1.4 + Math.sin(now * 2) * 0.12; } if (e.sp) e.sp.material.opacity = 0.35 + Math.sin(now * 3 + e.g.position.x) * 0.15; if (e.bob) e.bob.position.y = 0.08 + Math.sin(now * 4 + e.g.position.x) * 0.04; }
  for (const g of S.glows) g.material.opacity = 0.45 + Math.sin(now * 2 + g.position.x) * 0.12;
  if (S.motes) { const pa = S.motes.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { pa.array[i * 3 + 1] += Math.sin(now + i) * dt * 0.2; pa.array[i * 3] += Math.cos(now * 0.5 + i) * dt * 0.15; } pa.needsUpdate = true; }
  for (const w of S.walkers || []) {
    const dx = (w.critter ? w.tx : w.wp[w.to][0]) - w.x, dy = (w.critter ? w.ty : w.wp[w.to][1]) - w.y, d = Math.hypot(dx, dy);
    let moving = false;
    if (w.wait > 0) w.wait -= dt;
    else if (d < 0.15) {
      if (w.critter) { const a = Math.random() * 6.28, r = 1 + Math.random() * 3; w.tx = w.hx + Math.cos(a) * r; w.ty = w.hy + Math.sin(a) * r; w.wait = 0.5 + Math.random() * 3; }
      else { const opts = w.nb[w.to].filter((j) => j !== w.at); w.at = w.to; w.to = (opts.length ? opts : w.nb[w.to])[Math.floor(Math.random() * (opts.length || w.nb[w.to].length))]; w.wait = Math.random() < 0.4 ? 1 + Math.random() * 4 : 0; }
    } else { const v = Math.min(d, dt * w.sp); w.x += (dx / d) * v; w.y += (dy / d) * v; w.f = Math.atan2(dy, dx); moving = true; }
    w.root.position.x = w.x; w.root.position.z = w.y;
    w.root.rotation.y += (-w.f - w.root.rotation.y) * Math.min(1, dt * 8);
    if (w.critter) { const hop = Math.abs(Math.sin(now * 9 + w.hx)); w.body.position.y = moving ? hop * 0.2 : 0; w.critter.anim(now + w.hx, moving); }
    else { w.H.ctl.update(dt, moving, false, 0.55); if (w.H.live && w.H.live.length) animCosmetics(w.H.live, now, moving); }
  }
  for (const n of S.npcs) {
    if (n.h) n.h.body.position.y = Math.abs(Math.sin(now * 2 + n.n.x)) * 0.03;
    if (n.H) {
      n.next -= dt;
      if (n.next <= 0) { n.next = 5 + Math.random() * 6; n.H.ctl.trigger(n.n.role === 'master' ? 'swing' : n.n.role === 'story' ? 'raise' : 'cheer'); }
      n.H.ctl.update(dt, false, false);
      if (n.H.live && n.H.live.length) animCosmetics(n.H.live, now, false);
    }
  }
  updateTargetMarker(now);
  // 효과 수명
  partsTick(dt);
  S.rings = S.rings.filter((r) => { r.t += dt; if (r.t >= r.life) { S.dyn.remove(r.obj); r.obj.geometry.dispose(); r.obj.material.dispose(); return false; } const f = r.t / r.life; r.obj.scale.setScalar(r.r * (r.from + (1 - r.from) * (1 - Math.pow(1 - f, 3)))); r.obj.material.opacity = r.opacity * (1 - f); return true; });
  S.flashes = S.flashes.filter((r) => { r.t += dt; if (r.t >= r.life) { S.dyn.remove(r.obj); r.obj.material.dispose(); if (r.arc) r.obj.geometry.dispose(); return false; } const f = r.t / r.life; r.obj.material.opacity = (r.arc ? 0.55 : 1) * (1 - f); if (!r.arc) r.obj.scale.setScalar(r.size * (0.6 + f * 0.6)); else r.obj.scale.setScalar(1 + f * 0.25); return true; });
  S.fxo = S.fxo.filter((r) => { r.t += dt; if (r.t >= r.life) { S.dyn.remove(r.obj); r.obj.geometry?.dispose(); r.obj.material.dispose(); return false; } r.upd(r.t / r.life, r.obj); return true; });
  S.beams = S.beams.filter((b) => { b.t += dt; if (b.t >= b.life) { S.dyn.remove(b.obj); b.obj.geometry.dispose(); b.obj.material.dispose(); return false; } b.obj.material.opacity = 1 - b.t / b.life; return true; });
  // 카메라
  const me = S.players.get(S.meId);
  if (window.__camAt) S.camTarget.set(window.__camAt[0], 0, window.__camAt[1]); else if (me) S.camTarget.lerp(tmpV.set(me.x, 0, me.y), Math.min(1, dt * 8));
  const dist = CAM_DIST * S.zoom;
  const off = new THREE.Vector3(Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH)).multiplyScalar(dist);
  S.shake = Math.max(0, S.shake - dt * 1.6);
  const sh = S.shake * S.shake * 2;
  S.camera.position.copy(S.camTarget).add(off).add(new THREE.Vector3((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh));
  S.camera.lookAt(S.camTarget.x, S.camTarget.y + 0.8, S.camTarget.z);
  S.sun.position.set(S.camTarget.x - 16, 30, S.camTarget.z - 2); // 왼쪽 위에서 빛 → 그림자는 오른쪽으로
  S.sun.target.position.copy(S.camTarget);
  S.renderer.shadowMap.needsUpdate = true;
  S.composer.render(dt);
  drawOverlay(dt);
}

function animHuman(e, dt, moving, now) {
  e.walkT = moving ? e.walkT + dt * 11 : e.walkT * 0.8;
  const s = Math.sin(e.walkT);
  const amp = moving ? 0.7 : 0;
  e.legs[0].rotation.z = s * amp; e.legs[1].rotation.z = -s * amp;
  e.body.position.y = moving ? Math.abs(Math.cos(e.walkT)) * 0.06 : Math.sin(now * 2.2) * 0.012;
  e.animT += dt;
  const t = e.animT;
  let rA = moving ? -s * 0.6 : 0, lA = moving ? s * 0.6 : 0, rX = 0, lX = 0, lean = 0;
  if (e.anim === 'swing' && t < 0.32) { const p = t / 0.32; rA = p < 0.3 ? 2.4 * (p / 0.3) : 2.4 - 3.6 * Math.min(1, (p - 0.3) / 0.35); lean = Math.sin(p * Math.PI) * 0.15; }
  else if (e.anim === 'cast' && t < 0.45) { const p = Math.sin((t / 0.45) * Math.PI); rA = 2.2 * p; lA = 1.6 * p; rX = -0.4 * p; lX = 0.4 * p; }
  else if (e.anim === 'shoot' && t < 0.3) { const p = Math.sin((t / 0.3) * Math.PI); lA = 1.55 * Math.min(1, p * 2); rA = 1.4 * p; lean = -0.05; }
  else if (e.anim === 'dash' && t < 0.3) { lean = 0.35 * Math.sin((t / 0.3) * Math.PI); rA = -0.8; lA = -0.8; }
  e.arms[1].rotation.z = rA; e.arms[0].rotation.z = lA;
  e.arms[1].rotation.x = rX; e.arms[0].rotation.x = lX;
  e.body.rotation.x = 0;
  if (!e.deadT) e.body.rotation.z = -lean;
  if (e.cape) e.cape.rotation.z = -0.12 - (moving ? 0.25 + Math.sin(now * 9) * 0.06 : Math.sin(now * 2) * 0.03);
}

/** 모델 몬스터: 동작 재생 + 떠다니기 · 공격 준비 젖히기 · 맞으면 번쩍 */
function animMobModel(e, dt, now) {
  const moving = !!e.mv;
  if (e.hero) e.ctl.update(dt, moving, false, 1.0); else e.ctl.update(dt, moving);
  let y = 0, sq = 1;
  if (e.float) y = 0.55 + Math.sin(now * 2.5 + e.x) * 0.15;
  if (!e.hero && e.ctl.procWalk && moving) { const t = now * 9 + e.x; y += Math.abs(Math.sin(t)) * 0.35; sq = 1 + Math.sin(t * 2) * 0.06; }
  e.tilt.position.y = y;
  let lean = 0;
  if (e.wind) lean = 0.22 + Math.sin(now * 30) * 0.03;
  e.tilt.rotation.z += (lean - e.tilt.rotation.z) * Math.min(1, dt * 12);
  const hit = e.hitT < (e.def.boss ? 0.07 : 0.12);
  const pop = e.animT < 0.2 && !e.hero && e.ctl.procWalk ? 1 + Math.sin((e.animT / 0.2) * Math.PI) * 0.18 : 1;
  const sc = (hit ? 1.1 : 1) * (0.3 + 0.7 * e.born) * (e.ally ? 0.9 : 1) * (e.elite || 1);
  e.root.scale.set(sc * pop, sc * sq * pop, sc * pop);
  if (e.glowSp) e.glowSp.material.opacity = 0.35 + Math.sin(now * 3 + e.x) * 0.1;
  const st = e.st || 0;
  const tint = hit ? 'h' : st & 2 ? 'f' : st & 1 ? 's' : '';
  if (e.lastTint !== tint) {
    e.lastTint = tint;
    for (const m of e.mats) {
      if (!m.userData.em0) m.userData.em0 = { c: m.emissive.getHex(), i: m.emissiveIntensity };
      if (tint === 'h') { m.emissive.set('#ffffff'); m.emissiveIntensity = 0.95; }
      else if (tint === 'f') { m.emissive.set('#2a90e0'); m.emissiveIntensity = 0.6; }
      else { m.emissive.setHex(m.userData.em0.c); m.emissiveIntensity = m.userData.em0.i; }
    }
  }
  if (e.ctl.mixer) e.ctl.mixer.timeScale = st & 2 ? 0.15 : st & 1 ? 0.3 : 1;
}

function animMob(e, dt, now) {
  const moving = e.mv;
  const t = now * (moving ? 10 : 3) + e.x;
  for (let i = 0; i < e.legs.length; i++) e.legs[i].rotation.z = moving ? Math.sin(t + i * Math.PI) * 0.6 : 0;
  for (let i = 0; i < e.wings.length; i++) e.wings[i].rotation.x = Math.sin(now * 14 + e.x) * 0.7 * (i ? 1 : -1);
  let y = 0;
  if (e.float) y = 0.35 + Math.sin(now * 2.5 + e.x) * 0.15;
  if (e.hop && moving) y = Math.abs(Math.sin(t * 0.8)) * 0.35;
  e.body.position.y = y + (moving ? 0 : Math.sin(now * 2 + e.y) * 0.02);
  // 공격 준비: 뒤로 젖힘, 공격: 앞으로 튀어나감
  let lean = 0, push = 0;
  if (e.wind) lean = -0.28 + Math.sin(now * 30) * 0.03;
  if (e.animT < 0.25) { const p = Math.sin((e.animT / 0.25) * Math.PI); lean = 0.35 * p; push = 0.35 * p; }
  e.body.rotation.z = -lean;
  e.body.position.x = push;
  if (e.arms.length) { const a = e.wind ? 2 : e.animT < 0.25 ? 2 - 3 * (e.animT / 0.25) : Math.sin(now * 2) * 0.1; e.arms[e.arms.length - 1].rotation.z = a; }
  // 맞으면 하얗게 번쩍 + 살짝 커짐
  const hit = e.hitT < (e.def.boss ? 0.05 : 0.09);
  const st = e.st || 0;
  const sc = e.def.size * (hit ? 1.08 : 1) * (0.3 + 0.7 * e.born) * (e.ally ? 0.9 : 1);
  e.root.scale.setScalar(sc * (e.elite || 1));
  if (e.lastTint !== (hit ? 'h' : st & 2 ? 'f' : st & 1 ? 's' : '')) {
    e.lastTint = hit ? 'h' : st & 2 ? 'f' : st & 1 ? 's' : '';
    const em = hit ? '#ffffff' : st & 2 ? '#2080c0' : '';
    e.root.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshLambertMaterial) { if (!o.userData.mat0) o.userData.mat0 = o.material; o.material = em ? lam(o.userData.mat0.color.getStyle(), { emissive: em, emissiveIntensity: hit ? 0.35 : 0.6, transparent: o.userData.mat0.transparent, opacity: o.userData.mat0.opacity }) : o.userData.mat0; } });
  }
}

// ───────── 오버레이 (이름 · HP · 숫자) ─────────
function project(x, y, z) {
  tmpV.set(x, y, z).project(S.camera);
  return [(tmpV.x * 0.5 + 0.5) * S.overlay.width / S.dpr, (-tmpV.y * 0.5 + 0.5) * S.overlay.height / S.dpr, tmpV.z];
}
function bar(g, x, y, w, h, f, col, back = 'rgba(20,10,10,0.75)') {
  g.fillStyle = back; g.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2);
  g.fillStyle = col; g.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, f)), h);
}
function drawOverlay(dt) {
  const g = S.octx;
  g.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
  g.clearRect(0, 0, S.overlay.width, S.overlay.height);
  g.textAlign = 'center';
  g.lineJoin = 'round';
  const cat = S.cat;
  // 차원문 이름
  for (const p of S.portals) {
    const [sx, sy, sz] = project(p.pt.x, 3.3, p.pt.y); if (sz > 1) continue;
    const locked = S.hooks.portalLocked && S.hooks.portalLocked(p.pt);
    g.font = '15px Jua, sans-serif'; g.lineWidth = 4; g.strokeStyle = '#1a1030'; g.strokeText((locked ? '🔒 ' : '➜ ') + p.pt.label, sx, sy); g.fillStyle = locked ? '#c0b0c0' : '#e0d8ff'; g.fillText((locked ? '🔒 ' : '➜ ') + p.pt.label, sx, sy);
  }
  if (S.map && S.map.warp) { const [sx, sy] = project(S.map.warp.x, 3.2, S.map.warp.y); g.font = '14px Jua, sans-serif'; g.lineWidth = 4; g.strokeStyle = '#2a2010'; g.strokeText('별의 석상', sx, sy); g.fillStyle = '#ffe8a0'; g.fillText('별의 석상', sx, sy); }
  // 주택가 집 이름
  if (S.map && S.map.plots) for (const pl of S.map.plots) {
    const H = S.houses && S.houses.get(pl.i);
    const [dx, dz] = { E: [pl.x1, pl.cy], W: [pl.x0, pl.cy], N: [pl.cx, pl.y0], S: [pl.cx, pl.y1] }[pl.door];
    const [sx, sy, sz] = project(dx, 3.0, dz); if (sz > 1) continue;
    const pr = S.cat.housePrice && S.cat.housePrice[S.zoneId], txt = H ? `🏠 ${H.name}` : `🪧 빈 집 · 🪙${(pr || 0).toLocaleString()} · H로 사기`;
    g.font = H ? '14px Jua, sans-serif' : '12px Jua, sans-serif'; g.lineWidth = 4; g.strokeStyle = '#2a1a10'; g.strokeText(txt, sx, sy); g.fillStyle = H ? (H.me ? '#ffe070' : '#ffe8d0') : '#b0a898'; g.fillText(txt, sx, sy);
  }
  // 채집물 이름 (가까운 것만, 숙련도가 모자라면 회색 + 자물쇠)
  if (S.acts) for (const e of S.acts.values()) {
    if (e.kind !== 'g' || !e.g.visible) continue;
    const q = e.q; if (Math.hypot(q.x - S.camTarget.x, q.y - S.camTarget.z) > 16) continue;
    const [sx, sy, sz] = project(q.x, q.k === 'fish' ? 1.1 : 1.5, q.y); if (sz > 1) continue;
    const M = cat.mats[q.mat]; if (!M) continue;
    const lv = S.hooks.gatherLv ? S.hooks.gatherLv(q.k) : 1, lock = q.need > lv, grown = e.g.scale.x > 0.9;
    const txt = `${lock ? '🔒' : M.icon} ${M.name}${q.rare ? ' ✨' : ''}`, sub = lock ? `숙련도 ${q.need}` : grown ? `Lv.${q.need}` : '다시 자라는 중';
    g.font = '12px Jua, sans-serif'; g.lineWidth = 3; g.strokeStyle = '#1a1408';
    g.strokeText(txt, sx, sy); g.fillStyle = lock ? '#a8a0a0' : !grown ? '#c8c0a8' : q.rare ? '#ffe070' : '#f0ffe0'; g.fillText(txt, sx, sy);
    g.font = '10px Jua, sans-serif'; g.strokeText(sub, sx, sy + 12); g.fillStyle = lock ? '#ff9090' : '#c8e0c0'; g.fillText(sub, sx, sy + 12);
  }
  for (const n of S.npcs) {
    const [sx, sy, sz] = project(n.n.x, n.y + 0.5, n.n.y); if (sz > 1) continue;
    g.font = '15px Jua, sans-serif'; g.lineWidth = 4; g.strokeStyle = '#2a1810';
    g.strokeText(n.n.name, sx, sy); g.fillStyle = '#ffe8b0'; g.fillText(n.n.name, sx, sy);
    const icon = { shop: '💰', master: '🎓', warp: '✨', story: '💬', style: '👗', craft: '⚒', bank: '📦', quest: '📋', medal: '🎖', play: '🎲' }[n.n.role];
    g.font = '20px sans-serif'; g.fillText(icon, sx, sy - 20 + Math.sin(performance.now() / 300) * 3);
  }
  // 몬스터 이름 · 레벨 · HP (항상 표시)
  const myLv = S.players.get(S.meId)?.d?.lv || 1;
  for (const e of S.mobs.values()) {
    if (e.def.boss) continue;
    const top = (e.topH != null ? e.topH + (e.float ? 0.6 : 0) + 0.25 : (e.float ? 2.2 : 1.6) * e.def.size + 0.3) * (e.elite || 1);
    const [sx, sy, sz] = project(e.x, top, e.y); if (sz > 1) continue;
    if (e.ally) { g.font = '12px Jua, sans-serif'; g.lineWidth = 3; g.strokeStyle = '#000'; g.strokeText(e.def.name, sx, sy - 4); g.fillStyle = '#b0e0ff'; g.fillText(e.def.name, sx, sy - 4); bar(g, sx, sy, 34, 3, e.hp / e.mhp, '#70c0ff'); continue; }
    // 레벨 차이에 따라 색: 높으면 빨강, 비슷하면 흰색, 낮으면 회색
    const dl = e.lv - myLv;
    const lvCol = dl >= 5 ? '#ff6a5a' : dl >= 2 ? '#ffb060' : dl <= -6 ? '#a8a8a8' : '#ffffff';
    g.font = '12px Jua, sans-serif'; g.lineWidth = 3; g.strokeStyle = '#120a10';
    const lvT = `Lv.${e.lv}`, nmT = e.elite ? ` 👑 거대한 ${e.def.name}` : ` ${e.def.name}`;
    if (e.elite) g.font = '15px Jua, sans-serif';
    const wl = g.measureText(lvT).width, wn = g.measureText(nmT).width, x0 = sx - (wl + wn) / 2;
    g.textAlign = 'left';
    g.strokeText(lvT, x0, sy - 5); g.fillStyle = lvCol; g.fillText(lvT, x0, sy - 5);
    g.strokeText(nmT, x0 + wl, sy - 5); g.fillStyle = e.elite ? '#ffd040' : e.def.passive ? '#b8f0a0' : '#ffc8b8'; g.fillText(nmT, x0 + wl, sy - 5);
    g.textAlign = 'center';
    const f = e.hp / e.mhp;
    bar(g, sx, sy, e.elite ? 96 : 52, e.elite ? 8 : 6, f, f > 0.5 ? '#e84848' : f > 0.25 ? '#f08030' : '#ffcc30');
    if (e.hp < e.mhp) { g.font = '10px Jua, sans-serif'; g.lineWidth = 3; g.strokeStyle = '#000'; const ht = `${Math.max(0, Math.ceil(e.hp))} / ${e.mhp}`; g.strokeText(ht, sx, sy + 17); g.fillStyle = '#fff'; g.fillText(ht, sx, sy + 17); }
    const st = e.st || 0;
    if (st & 1) { g.font = '16px sans-serif'; g.fillText('💫', sx, sy - 24); }
    else if (st & 2) { g.font = '16px sans-serif'; g.fillText('🧊', sx, sy - 24); }
    else if (st & 32) { g.font = '16px sans-serif'; g.fillText('🕸', sx, sy - 24); }
    if (st & 64) { g.font = '14px sans-serif'; g.fillText('❌', sx + 28, sy + 4); }
    if (st & 128) { g.font = '16px sans-serif'; g.fillText('🛡', sx - 34, sy + 4); }
  }
  // 플레이어 이름 · HP
  for (const [id, e] of S.players) {
    const d = e.d;
    const [sx, sy, sz] = project(e.x, 2.35, e.y); if (sz > 1) continue;
    const col = S.hooks.colorOf ? S.hooks.colorOf(id) : '#fff';
    g.font = '14px Jua, sans-serif'; g.lineWidth = 4; g.strokeStyle = '#1a1020';
    const nm = `Lv.${d.lv} ${d.n}`;
    g.strokeText(nm, sx, sy - 8); g.fillStyle = col; g.fillText(nm, sx, sy - 8);
    const tt = d.look && d.look.title && S.cat.style?.items.title[d.look.title];
    if (tt && d.look.title !== 'none') { g.font = '12px Jua, sans-serif'; g.lineWidth = 3; const tx = `「${tt.n}」`; g.strokeText(tx, sx, sy - 24); g.fillStyle = tt.p < 0 ? '#ffd860' : '#c8e8ff'; g.fillText(tx, sx, sy - 24); }
    if (S.comboTxt && S.comboTxt.id === id && performance.now() / 1000 - S.comboTxt.t < 0.9) { const a = performance.now() / 1000 - S.comboTxt.t; g.save(); g.globalAlpha = a > 0.6 ? (0.9 - a) / 0.3 : 1; g.font = `${Math.round(22 - a * 6)}px Jua, sans-serif`; g.lineWidth = 4; g.strokeStyle = '#6a2000'; const tx = `${S.comboTxt.n}단! ${S.comboTxt.name || ''}`; g.strokeText(tx, sx, sy - 60 - a * 20); g.fillStyle = '#ffd040'; g.fillText(tx, sx, sy - 60 - a * 20); g.restore(); }
    if (e.emote && performance.now() / 1000 - e.emote.t < 2.6) { const a = performance.now() / 1000 - e.emote.t, up = Math.min(1, a * 6); g.save(); g.globalAlpha = a > 2.2 ? (2.6 - a) / 0.4 : 1; g.font = `${Math.round(18 + up * 14)}px sans-serif`; g.fillText(e.emote.ch, sx, sy - 44 - up * 8 + Math.sin(a * 6) * 2); g.restore(); }
    if (id !== S.meId) bar(g, sx, sy - 2, 46, 5, d.hp / d.mhp, '#58d868');
    if (d.sh) { g.font = '14px sans-serif'; g.fillText('🛡', sx + 34, sy - 4); }
    if (d.dead) { g.font = '16px Jua, sans-serif'; g.fillStyle = '#ffd0d0'; g.strokeText('쓰러짐 — [F] 일으키기', sx, sy - 28); g.fillText('쓰러짐 — [F] 일으키기', sx, sy - 28); }
    if (d.rv) { bar(g, sx, sy - 40, 60, 6, d.rv, '#fff080'); }
    if (d.cs) { // 캐스팅 막대: 기를 모으는 중
      const big = id === S.meId, w = big ? 110 : 64, y0 = sy - (big ? 48 : 42);
      bar(g, sx, y0, w, big ? 9 : 6, Math.min(1, d.cs[0]), d.cs[0] > 0.85 ? '#ffffff' : '#ffd060');
      if (big) { g.font = '13px Jua, sans-serif'; g.lineWidth = 3; g.strokeStyle = '#2a1408'; const tx = String(d.cs[1]).startsWith("🧭") ? `${d.cs[1]} 중…` : `✦ ${d.cs[1]} 모으는 중…`; g.strokeText(tx, sx, y0 - 8); g.fillStyle = '#fff0b0'; g.fillText(tx, sx, y0 - 8); }
    }
    if (d.ga) {
      const icn = S.cat.gather?.[d.ga]?.icon || '✋', tt = performance.now() / 1000;
      g.font = '22px sans-serif'; g.save(); g.translate(sx + 22, sy - 34); g.rotate(Math.sin(tt * 8) * 0.5); g.fillText(icn, 0, 0); g.restore();
      if (id === S.meId && S.meGa) { const f = Math.min(1, S.meGa.f + (tt - S.meGa.t) / (S.meGa.dur || 3)); bar(g, sx, sy - 52, 70, 7, f, '#a0e070'); }
    }
    if (d.st & 1) { g.font = '16px sans-serif'; g.fillText('💫', sx, sy - 26); }
  }
  // 떨어진 물건 이름
  for (const e of S.drops.values()) {
    const [sx, sy, sz] = project(e.x, 1.1, e.y); if (sz > 1) continue;
    g.font = '16px sans-serif'; g.fillText(e.icon, sx, sy);
  }
  // 내가 맞으면 화면 가장자리가 붉게
  if (S.hurtT < 0.4) {
    const W = S.overlay.width / S.dpr, H = S.overlay.height / S.dpr, a = 0.45 * (1 - S.hurtT / 0.4);
    const rg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7);
    rg.addColorStop(0, 'rgba(255,0,0,0)'); rg.addColorStop(1, `rgba(200,0,0,${a})`);
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
  }
  // 떠오르는 숫자
  S.texts = S.texts.filter((t) => {
    t.t += dt; if (t.t >= t.life) return false;
    const f = t.t / t.life;
    const [sx, sy, sz] = project(t.x + t.dx * f, t.y + t.vy * f, t.z); if (sz > 1) return true;
    const pop = f < 0.12 ? 1 + (0.12 - f) * 4 : 1;
    g.font = `${Math.round(t.size * pop)}px Jua, sans-serif`;
    g.globalAlpha = f > 0.7 ? (1 - f) / 0.3 : 1;
    g.lineWidth = 5; g.strokeStyle = t.outline; g.strokeText(t.str, sx, sy); g.fillStyle = t.color; g.fillText(t.str, sx, sy);
    g.globalAlpha = 1;
    return true;
  });
  if (S.hooks.onOverlay) S.hooks.onOverlay(g);
}

// ───────── 입력 도우미 ─────────
const ray = new THREE.Raycaster();
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function groundPoint(cx, cy) {
  const r = S.canvas.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), S.camera);
  const p = new THREE.Vector3();
  if (!ray.ray.intersectPlane(plane, p)) return null;
  return { x: p.x, y: p.z };
}
/** 화면 기준 입력 (오른쪽 ix, 위쪽 iy) → 월드 방향 */
function moveDir(ix, iy) {
  const fwd = [-Math.sin(YAW), -Math.cos(YAW)]; // 화면 위쪽
  const right = [Math.cos(YAW), -Math.sin(YAW)];
  return [right[0] * ix + fwd[0] * iy, right[1] * ix + fwd[1] * iy];
}
function setLocal(l) { S.local = l; }
/** 잡아 둔 대상 표시: 발밑에 빨간 고리 + 머리 위 화살표 */
function setTarget(id) { S.targetId = id; }
const targetTex = canvasTex(128, 128, (g, w) => {
  const c = w / 2; g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.arc(c, c, 52, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { g.save(); g.translate(c, c); g.rotate(i * Math.PI / 2); g.beginPath(); g.moveTo(0, -40); g.lineTo(-10, -62); g.lineTo(10, -62); g.closePath(); g.fill(); g.restore(); }
});
function updateTargetMarker(now) {
  const e = S.targetId != null ? S.mobs.get(S.targetId) : null;
  if (!S.tMark) { S.tMark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: targetTex, color: '#ff4a3a', transparent: true, depthWrite: false })); S.tMark.rotation.x = -Math.PI / 2; S.tMark.renderOrder = 3; }
  if (!e || e.dying !== undefined) { if (S.tMark.parent) S.tMark.parent.remove(S.tMark); return; }
  if (S.tMark.parent !== S.dyn) S.dyn.add(S.tMark);
  const r = 1.4 * (e.def.size || 1) + 0.4;
  S.tMark.scale.setScalar(r * (1 + Math.sin(now * 6) * 0.05));
  S.tMark.position.set(e.root.position.x, 0.06, e.root.position.z);
  S.tMark.rotation.z = now * 1.5;
}
function screenOf(x, y, h = 0) { return project(x, h, y); }

// ───────── 캐릭터 만들기 화면의 미리보기 ─────────
const PV = { r: null, scene: null, cam: null, hero: null, key: '', clock: new THREE.Clock(), running: false };
function preview(canvas, base, cls, look, eq) {
  if (!A.ready || !canvas) return false;
  if (!PV.r || PV.canvas !== canvas) {
    if (PV.r) { PV.r.dispose(); PV.r.forceContextLoss?.(); PV.key = ''; PV.running = false; }
    PV.canvas = canvas;
    PV.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    PV.r.outputColorSpace = THREE.SRGBColorSpace; PV.r.toneMapping = THREE.ACESFilmicToneMapping;
    PV.scene = new THREE.Scene();
    PV.scene.add(new THREE.HemisphereLight('#fff8e8', '#8a7a60', 1.8));
    const sun = new THREE.DirectionalLight('#fff0d8', 2.4); sun.position.set(3, 5, 4); PV.scene.add(sun);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.9, 32), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.18 }));
    disc.rotation.x = -Math.PI / 2; PV.scene.add(disc);
    PV.cam = new THREE.PerspectiveCamera(28, 1, 0.1, 50); PV.cam.position.set(0, 1.7, 6.2); PV.cam.lookAt(0, 0.8, 0);
  }
  const key = base + cls + JSON.stringify(look) + (eq || []).join();
  if (PV.key !== key) {
    PV.key = key;
    if (PV.hero) PV.scene.remove(PV.hero.root);
    if (PV.pet) { PV.scene.remove(PV.pet.root); PV.pet = null; }
    const H = makeHero(heroSpec(base, cls, look, eq));
    const root = new THREE.Group(); root.add(H.inner); root.rotation.y = -Math.PI / 2 + 0.5;
    PV.scene.add(root); PV.hero = { ...H, root, t: 0 };
    PV.hero.wsk = applyWSkin(H, look.wskin);
    PV.petK = look.pet;
    const PC = look.pet && look.pet !== 'none' ? themedPet(look.pet) : null, pk0 = splitKey(look.pet)[0];
    const PM = PC ? { inner: PC.inner, anim: PC.anim, fly: PC.fly } : look.pet && look.pet !== 'none' ? makeMob({ id: pk0, size: pk0 === 'hawk' ? 0.55 : 0.46 }) : null;
    if (PM) { const pr = new THREE.Group(); pr.add(PM.inner); pr.add(PC ? petStar(PM.inner).deco : cutifyPet(PM).deco); pr.position.set(0.95, 0, 0.35); pr.rotation.y = -Math.PI / 2 - 0.4; PV.scene.add(pr); PV.pet = { ...PM, root: pr }; }
    H.ctl.trigger('cheer');
  }
  const w = canvas.clientWidth || 220, h = canvas.clientHeight || 260;
  PV.r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); PV.r.setSize(w, h, false);
  PV.cam.aspect = w / h; PV.cam.updateProjectionMatrix();
  if (!PV.running) {
    PV.running = true; PV.clock.getDelta();
    const gen = PV.gen = (PV.gen || 0) + 1;
    const loop = () => {
      if (gen !== PV.gen) return;
      if (!PV.canvas.isConnected || PV.canvas.offsetParent === null) { PV.running = false; return; }
      requestAnimationFrame(loop);
      const dt = Math.min(0.05, PV.clock.getDelta());
      if (PV.hero) { PV.hero.ctl.update(dt, false, false); PV.hero.root.rotation.y = -Math.PI / 2 + Math.sin(performance.now() / 1600) * 0.6 + (PV.spin || 0); animCosmetics(PV.hero.live, performance.now() / 1000, false); wskinAnim(PV.hero.wsk, performance.now() / 1000); }
      if (PV.pet) { if (PV.pet.ctl) PV.pet.ctl.update(dt, false); if (PV.pet.anim) PV.pet.anim(performance.now() / 1000, false); PV.pet.root.position.y = (PV.pet.fly ?? ['hawk', 'bat', 'wraith', 'starsp', 'voidb'].includes(PV.petK)) ? 0.6 : 0; }
      PV.r.render(PV.scene, PV.cam);
    };
    loop();
  }
  return true;
}

// ───────── 내 집 가구 ─────────
const FURN_GEO = new Map();
/** 가구 모양: [도형, 색, 자리, 회전, 크기] 목록 (1칸 ≈ 1) */
function furnParts(m, c, c2) {
  const P = [], add = (geo, color, p, r, s) => P.push([geo, color, p, r, s]);
  const legs = (w, d, h, col) => { for (const [x, z] of [[-w, -d], [w, -d], [-w, d], [w, d]]) add(Box(0.08, h, 0.08), col, [x, h / 2, z]); };
  const glow = [];
  switch (m) {
    case 'chair': legs(0.24, 0.24, 0.45, c2); add(Box(0.62, 0.08, 0.62), c, [0, 0.47, 0]); add(Box(0.62, 0.6, 0.08), c, [0, 0.8, -0.28]); break;
    case 'stool': add(Cyl(0.3, 0.3, 0.1, 12), c, [0, 0.5, 0]); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; add(Box(0.07, 0.5, 0.07), c2, [Math.cos(a) * 0.2, 0.25, Math.sin(a) * 0.2]); } break;
    case 'table': legs(0.6, 0.38, 0.72, c2); add(Box(1.4, 0.09, 0.95), c, [0, 0.76, 0]); add(Cyl(0.08, 0.06, 0.18, 8), '#f4f0f0', [0.3, 0.88, 0.1]); break;
    case 'bed': add(Box(1.2, 0.35, 2.0), c2, [0, 0.18, 0]); add(Box(1.1, 0.16, 1.9), '#fffaf0', [0, 0.42, 0]); add(Box(1.14, 0.12, 1.25), c, [0, 0.5, 0.3]); add(Box(0.7, 0.14, 0.38), '#ffffff', [0, 0.55, -0.7]); add(Box(1.2, 0.8, 0.1), c2, [0, 0.4, -1.0]); break;
    case 'sofa': add(Box(1.7, 0.4, 0.8), c, [0, 0.25, 0]); add(Box(1.7, 0.6, 0.2), c, [0, 0.6, -0.32]); for (const x of [-0.8, 0.8]) add(Box(0.2, 0.55, 0.8), shade(c, 0.88), [x, 0.35, 0]); add(Box(0.42, 0.32, 0.12), c2, [-0.4, 0.6, -0.15], [0.2, 0, 0]); break;
    case 'bench': legs(0.7, 0.18, 0.42, c2); add(Box(1.6, 0.09, 0.5), c, [0, 0.45, 0]); add(Box(1.6, 0.35, 0.07), c, [0, 0.72, -0.22]); break;
    case 'shelf': for (const y of [0.4, 0.9, 1.4]) add(Box(1.2, 0.07, 0.36), c, [0, y, 0]); for (const x of [-0.6, 0.6]) add(Box(0.07, 1.5, 0.36), c2, [x, 0.75, 0]); for (let i = 0; i < 5; i++) add(Box(0.12, 0.3, 0.26), ['#e06060', '#60a0e0', '#f0c050', '#70c070', '#c080e0'][i], [-0.4 + i * 0.18, 1.08, 0]); add(Sph(0.13, 8, 6), '#78b858', [0.35, 0.55, 0]); break;
    case 'bookcase': add(Box(1.3, 1.9, 0.42), c2, [0, 0.95, 0]); for (const y of [0.35, 0.85, 1.35]) { add(Box(1.18, 0.05, 0.38), c, [0, y, 0.03]); for (let i = 0; i < 7; i++) add(Box(0.12, 0.34, 0.28), ['#e06060', '#60a0e0', '#f0c050', '#70c070', '#c080e0', '#f09050', '#80d0d0'][(i + y * 10) % 7 | 0], [-0.48 + i * 0.15, y + 0.2, 0.06]); } break;
    case 'cabinet': add(Box(1.1, 1.15, 0.5), c, [0, 0.62, 0]); for (const x of [-0.27, 0.27]) { add(Box(0.48, 0.9, 0.04), shade(c, 1.12), [x, 0.66, 0.26]); add(Sph(0.04, 6, 4), '#f0c040', [x * 0.3, 0.66, 0.3]); } add(Box(1.18, 0.07, 0.56), c2, [0, 1.22, 0]); add(Cyl(0.1, 0.12, 0.3, 8), c2, [0.3, 1.4, 0]); break;
    case 'wardrobe': add(Box(1.2, 2.0, 0.6), c, [0, 1.0, 0]); add(Box(0.02, 1.8, 0.02), c2, [0, 1.0, 0.31]); for (const x of [-0.1, 0.1]) add(Sph(0.045, 6, 4), '#f0c040', [x, 1.05, 0.33]); add(Box(1.3, 0.1, 0.66), c2, [0, 2.03, 0]); break;
    case 'lamp': add(Cyl(0.2, 0.25, 0.08, 10), c2 || '#806040', [0, 0.04, 0]); add(Cyl(0.04, 0.04, 1.3, 6), '#504030', [0, 0.7, 0]); add(Cyl(0.18, 0.32, 0.36, 10), c, [0, 1.42, 0]); glow.push([0, 1.3, 0, '#ffe8a0']); break;
    case 'lantern': add(Cyl(0.05, 0.05, 1.4, 6), c2, [0, 0.7, 0]); add(Box(0.5, 0.06, 0.06), c2, [0.2, 1.4, 0]); add(Box(0.26, 0.34, 0.26), c, [0.38, 1.18, 0]); add(Box(0.18, 0.24, 0.27), '#fff4c0', [0.38, 1.18, 0]); glow.push([0.38, 1.18, 0, '#ffd880']); break;
    case 'statue': add(Box(0.8, 0.4, 0.8), '#d8d0c8', [0, 0.2, 0]); add(Cyl(0.22, 0.32, 0.8, 8), c, [0, 0.8, 0]); add(Sph(0.24, 10, 8), c, [0, 1.38, 0]); add(Cone(0.12, 0.3, 6), shade(c, 1.15), [0, 1.66, 0]); break;
    case 'clock': add(Box(0.6, 1.9, 0.42), c2 || c, [0, 0.95, 0]); add(Cyl(0.22, 0.22, 0.05, 16), '#fffaf0', [0, 1.5, 0.22], [Math.PI / 2, 0, 0]); add(Box(0.03, 0.16, 0.02), '#303030', [0, 1.55, 0.25]); add(Box(0.12, 0.03, 0.02), '#303030', [0.05, 1.5, 0.25]); add(Box(0.3, 0.6, 0.04), shade(c, 1.2), [0, 0.7, 0.21]); add(Sph(0.08, 8, 6), '#f0c040', [0, 0.55, 0.24]); add(Cone(0.36, 0.25, 4), c, [0, 2.02, 0], [0, Math.PI / 4, 0]); break;
    case 'chest': add(Box(0.9, 0.5, 0.6), c, [0, 0.25, 0]); add(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 10, 1, false, 0, Math.PI), shade(c, 1.1), [0, 0.5, 0], [0, 0, Math.PI / 2]); for (const x of [-0.3, 0.3]) add(Box(0.08, 0.82, 0.64), c2 || '#f0c040', [x, 0.42, 0]); add(Box(0.14, 0.16, 0.05), '#f0c040', [0, 0.48, 0.31]); break;
    case 'hearth': add(Box(1.5, 1.2, 0.6), '#a8a098', [0, 0.6, 0]); add(Box(0.9, 0.7, 0.62), '#302820', [0, 0.38, 0.02]); add(Box(1.7, 0.12, 0.72), c2 || '#806050', [0, 1.24, 0]); add(Cone(0.2, 0.42, 6), c, [0, 0.25, 0.1]); add(Cone(0.12, 0.3, 6), '#ffe060', [0.12, 0.2, 0.15]); add(Box(0.5, 0.9, 0.4), '#a8a098', [0, 1.75, -0.08]); glow.push([0, 0.4, 0.3, '#ff9040']); break;
    case 'crystal': add(Cyl(0.35, 0.42, 0.18, 8), '#808898', [0, 0.09, 0]); add(Oct(0.3), c, [0, 0.6, 0], [0, 0, 0], [0.8, 1.6, 0.8]); add(Oct(0.18), shade(c, 1.2), [0.22, 0.38, 0.1], [0, 0, 0.4], [0.8, 1.5, 0.8]); add(Oct(0.15), shade(c, 0.9), [-0.2, 0.34, -0.06], [0, 0, -0.4], [0.8, 1.5, 0.8]); glow.push([0, 0.7, 0, c]); break;
    case 'banner': add(Cyl(0.04, 0.04, 2.0, 6), c2 || '#806040', [0, 1.0, 0]); add(Sph(0.07, 6, 4), '#f0c040', [0, 2.04, 0]); add(Box(0.7, 1.0, 0.03), c, [0.38, 1.45, 0]); add(Cone(0.35, 0.3, 3), c, [0.38, 0.8, 0], [Math.PI, 0, 0], [1, 1, 0.1]); add(Sph(0.12, 8, 6), '#fffaf0', [0.38, 1.5, 0.03], [0, 0, 0], [1, 1, 0.2]); break;
    case 'plant': add(Cyl(0.26, 0.2, 0.4, 10), c2 || '#c87850', [0, 0.2, 0]); add(Ico(0.34, 1), '#68b050', [0, 0.65, 0]); add(Ico(0.22, 1), '#80c860', [0.18, 0.85, 0.1]); for (let i = 0; i < 5; i++) { const a = i * 1.26; add(Sph(0.08, 6, 4), c, [Math.cos(a) * 0.28, 0.82 + (i % 2) * 0.12, Math.sin(a) * 0.28]); } break;
    case 'vase': add(Sph(0.24, 10, 8), c2 || '#80a8d0', [0, 0.28, 0], [0, 0, 0], [1, 1.25, 1]); add(Cyl(0.1, 0.14, 0.2, 8), c2 || '#80a8d0', [0, 0.6, 0]); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; add(Cyl(0.015, 0.015, 0.4, 4), '#58a040', [Math.cos(a) * 0.06, 0.8, Math.sin(a) * 0.06], [Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3]); add(Sph(0.09, 6, 4), c, [Math.cos(a) * 0.14, 1.0, Math.sin(a) * 0.14]); } break;
    case 'aquarium': add(Box(1.2, 0.55, 0.55), c2 || '#806040', [0, 0.28, 0]); add(Box(1.1, 0.7, 0.5), '#88d0f0', [0, 0.92, 0]); add(Box(1.1, 0.1, 0.5), '#e0d0a0', [0, 0.6, 0]); add(Sph(0.09, 8, 6), c, [-0.2, 0.95, 0.1], [0, 0, 0], [1.6, 1, 0.7]); add(Sph(0.07, 8, 6), c, [0.25, 1.1, -0.05], [0, 0, 0], [1.6, 1, 0.7]); add(Cone(0.04, 0.3, 4), '#50a050', [0.4, 0.8, 0.05]); add(Box(1.14, 0.05, 0.54), '#404850', [0, 1.28, 0]); break;
    case 'rug': add(Cyl(1.1, 1.1, 0.03, 24), c, [0, 0.015, 0]); add(Cyl(0.8, 0.8, 0.035, 24), c2 || shade(c, 0.85), [0, 0.02, 0]); add(Cyl(0.45, 0.45, 0.04, 20), c, [0, 0.025, 0]); break;
    case 'bowl': add(Cyl(0.28, 0.2, 0.16, 14), c, [0, 0.08, 0]); add(Cyl(0.22, 0.22, 0.02, 14), '#c89058', [0, 0.15, 0]); for (let i = 0; i < 5; i++) add(Sph(0.05, 5, 4), '#a06838', [Math.cos(i * 1.3) * 0.1, 0.17, Math.sin(i * 1.3) * 0.1]); break;
    case 'petbed': add(Tor(0.42, 0.16, 8, 18), c, [0, 0.14, 0], [Math.PI / 2, 0, 0]); add(Cyl(0.44, 0.44, 0.1, 18), shade(c, 1.12), [0, 0.07, 0]); add(Sph(0.12, 8, 6), '#ffffff', [0.15, 0.17, -0.1], [0, 0, 0], [1, 0.6, 1]); break;
    default: add(Box(0.8, 0.8, 0.8), c, [0, 0.4, 0]);
  }
  return { P, glow };
}
/** 가구 한 점 (도형을 색별로 합쳐 가볍게) */
function makeFurn(fid) {
  const F = S.cat.furn && S.cat.furn[fid];
  if (!F) return null;
  if (!FURN_GEO.has(fid)) {
    const { P, glow } = furnParts(F.m, F.c, F.c2);
    const geos = P.map(([geo, color, pos, rot, sc]) => colored(geo, color, M4(pos || [0, 0, 0], rot || [0, 0, 0], sc || 1)));
    FURN_GEO.set(fid, { geo: mergeGeometries(geos), glow });
  }
  const { geo, glow } = FURN_GEO.get(fid);
  const g = new THREE.Group();
  const m = new THREE.Mesh(geo, VCOL); m.castShadow = true; m.receiveShadow = true; g.add(m);
  for (const [x, y, z, col] of glow) { const sp = new THREE.Mesh(new THREE.CircleGeometry(0.6, 16), new THREE.MeshBasicMaterial({ map: glowTex, color: col, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false })); sp.position.set(x, y, z); sp.rotation.y = YAW; g.add(sp); }
  g.userData.fid = fid;
  return g;
}
/** 마을 주택가 집들: 가구 (v.hs 주인 · v.hsd 가구 목록) */
function houseUpdate(v) {
  const map = S.map;
  if (!map || !map.plots) return;
  S.houses = S.houses || new Map();
  const live = new Set();
  for (const [i, name, me, pet] of v.hs || []) {
    live.add(i);
    let H = S.houses.get(i);
    if (!H) { H = { grp: new THREE.Group(), items: null, name, me }; S.dyn.add(H.grp); S.houses.set(i, H); }
    H.name = name; H.me = me; H.pet = pet;
    const data = v.hsd && v.hsd[i];
    if (data) {
      const pl = map.plots[i];
      const key = JSON.stringify(data);
      if (key !== H.key) {
        H.key = key;
        for (const o of [...H.grp.children]) H.grp.remove(o);
        data.forEach(([fid, dx, dy, r], idx) => { const o = makeFurn(fid); if (!o) return; o.position.set(pl.cx + dx, 0.05, pl.cy + dy); o.rotation.y = -(r || 0) * Math.PI / 4; o.userData.idx = idx; H.grp.add(o); });
        H.items = data;
      }
    }
  }
  for (const [i, H] of S.houses) if (!live.has(i)) { S.dyn.remove(H.grp); S.houses.delete(i); }
}
window.World3D = { bossTitle: (k) => (BOSS_LOOK[k] || {}).t || '', get _S() { return S; }, previewSpin: (v) => { PV.spin = v; }, init, update, setZone, preview, groundPoint, moveDir, setLocal, setTarget, screenOf, effect, bossIntro, setGfx, GFX_MODES, get gfx() { return S.gfx; }, get ready() { return S.ready; }, get zoneId() { return S.zoneId; }, _S: S };
