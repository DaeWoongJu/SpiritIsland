/* 별빛 순례자 — 꾸미기 장식 (코드로 만든 귀여운 소품)
 * 모두 이 게임을 위해 새로 만든 모양이에요. 캐릭터 뼈(머리·가슴·엉덩이)에 붙여요.
 * 좌표는 뼈 기준: +y 위, +z 앞(얼굴 쪽). 머리 뼈 기준 머리 꼭대기 ≈ 1.05, 얼굴 앞 ≈ 0.5 */
import * as THREE from 'three';
import { GRAD } from './assets.js';

const matCache = new Map();
function M(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshToonMaterial({ color, gradientMap: GRAD, ...o }));
  return matCache.get(key);
}
const glowM = (c, k = 0.6) => M(c, { emissive: c, emissiveIntensity: k });
const seeM = (c, op = 0.55) => M(c, { emissive: c, emissiveIntensity: 0.5, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false });
function mesh(geo, mat, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...p); m.rotation.set(...r); m.scale.set(...s);
  m.castShadow = true;
  return m;
}
const sph = (r, w = 16, h = 12, ...rest) => new THREE.SphereGeometry(r, w, h, ...rest);
const cyl = (a, b, h, n = 20, ...rest) => new THREE.CylinderGeometry(a, b, h, n, ...rest);
const cone = (r, h, n = 16, ...rest) => new THREE.ConeGeometry(r, h, n, ...rest);
const tor = (r, t, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 10, 32, arc);
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 12);
function starGeo(R = 0.12, r = 0.055, d = 0.04) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r : R; i ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(Math.cos(a) * q, Math.sin(a) * q); }
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }).center();
}
function heartGeo(k = 0.1, d = 0.04) {
  const s = new THREE.Shape();
  s.moveTo(0, -k); s.bezierCurveTo(k * 1.6, k * 0.3, k * 0.8, k * 1.4, 0, k * 0.6); s.bezierCurveTo(-k * 0.8, k * 1.4, -k * 1.6, k * 0.3, 0, -k);
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 }).center();
}
function wingGeo(pts, d = 0.03) {
  const s = new THREE.Shape(); s.moveTo(0, 0);
  for (const [x, y] of pts) s.lineTo(x, y);
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
}
const tube = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 24, r, 8, false);
const G = (...kids) => { const g = new THREE.Group(); for (const k of kids) if (k) g.add(k); return g; };
const mirror = (fn) => G(fn(1), fn(-1));

// 얼굴 높이 (머리 뼈 기준)
const EY = 0.47, FZ = 0.5;

// ───────── 모자 (기존 모자 대신 씀) ─────────
const HATS = {
  straw: (c) => G(mesh(cyl(0.74, 0.76, 0.05, 32), M('#e8c870'), [0, 1.0, 0]), mesh(cyl(0.44, 0.5, 0.32), M('#e8c870'), [0, 1.17, 0]), mesh(cyl(0.505, 0.505, 0.09), M(c || '#e05050'), [0, 1.08, 0])),
  beret: (c) => G(mesh(sph(0.6, 24, 12), M(c || '#c03848'), [0.05, 1.0, -0.02], [0, 0, 0.18], [1, 0.32, 1]), mesh(cyl(0.03, 0.04, 0.1, 8), M(c || '#c03848'), [0.08, 1.2, 0])),
  party: (c) => G(mesh(cone(0.3, 0.72), M(c || '#ff70b0'), [0, 1.38, 0], [0, 0, 0.12]), mesh(sph(0.1), M('#ffe060'), [-0.08, 1.75, 0]), mesh(tor(0.29, 0.04), M('#ffffff'), [0, 1.04, 0], [Math.PI / 2, 0, 0])),
  santa: (c) => G(mesh(cone(0.46, 0.85), M(c || '#d83838'), [0, 1.34, -0.12], [-0.45, 0, 0]), mesh(tor(0.48, 0.1), M('#ffffff'), [0, 1.0, 0], [Math.PI / 2, 0, 0]), mesh(sph(0.13), M('#ffffff'), [0, 1.62, -0.48])),
  pirate: (c) => G(mesh(cyl(0.72, 0.72, 0.06, 32), M(c || '#2a2430'), [0, 1.02, 0], [0, 0, 0], [1, 1, 0.72]), mesh(sph(0.5, 24, 12), M(c || '#2a2430'), [0, 1.04, 0], [0, 0, 0], [1, 0.62, 0.95]),
    mesh(cyl(0.72, 0.72, 0.08, 32, 1), M('#e8c060'), [0, 1.03, 0], [0, 0, 0], [1.01, 0.4, 0.73]), mesh(sph(0.09), M('#ffffff'), [0, 1.25, 0.46])),
  frog: (c) => G(mesh(sph(0.6, 24, 16), M(c || '#70c850'), [0, 0.88, -0.02], [0, 0, 0], [1, 0.72, 1]),
    mirror((s) => G(mesh(sph(0.16), M('#ffffff'), [s * 0.24, 1.3, 0.2]), mesh(sph(0.08), M('#202020'), [s * 0.24, 1.33, 0.33])))),
  shroom: (c) => { const g = G(mesh(sph(0.78, 28, 16), M(c || '#e04848'), [0, 1.04, 0], [0, 0, 0], [1, 0.55, 1])); for (const [x, z, r] of [[0.3, 0.3, 0.12], [-0.35, 0.15, 0.1], [0.05, -0.4, 0.13], [-0.2, -0.25, 0.08], [0.45, -0.15, 0.09], [0, 0.05, 0.1]]) g.add(mesh(sph(r, 10, 8), M('#fff6e8'), [x, 1.04 + Math.sqrt(Math.max(0, 0.78 * 0.78 - x * x - z * z)) * 0.55, z], [0, 0, 0], [1, 0.5, 1])); return g; },
  chef: () => G(mesh(cyl(0.4, 0.38, 0.36), M('#ffffff'), [0, 1.15, 0]), mesh(sph(0.5, 20, 12), M('#ffffff'), [0, 1.42, 0], [0, 0, 0], [1, 0.62, 1])),
  tophat: (c) => G(mesh(cyl(0.62, 0.62, 0.05, 32), M('#24202a'), [0, 1.02, 0]), mesh(cyl(0.38, 0.4, 0.62), M('#24202a'), [0, 1.35, 0]), mesh(cyl(0.41, 0.41, 0.1), M(c || '#c03848'), [0, 1.12, 0])),
  bunnyhood: (c) => G(mesh(hoodGeo(), M(c || '#fff4f8'), [0, 0.58, -0.04]),
    mirror((s) => G(mesh(cap(0.1, 0.5), M(c || '#fff4f8'), [s * 0.22, 1.42, -0.1], [0, 0, -s * 0.2]), mesh(cap(0.05, 0.38), M('#ffb0c8'), [s * 0.22, 1.42, -0.02], [0, 0, -s * 0.2])))),
  catcap: (c) => G(mesh(hoodGeo(), M(c || '#ffb860'), [0, 0.58, -0.04]),
    mirror((s) => G(mesh(cone(0.2, 0.36, 12), M(c || '#ffb860'), [s * 0.34, 1.16, 0], [0, 0, -s * 0.4]), mesh(cone(0.11, 0.22, 12), M('#ffc8d8'), [s * 0.33, 1.14, 0.08], [0, 0, -s * 0.4])))),
  cloud: () => { const g = G(); for (const [x, y, z, r] of [[0, 1.22, 0, 0.36], [0.32, 1.15, 0.05, 0.26], [-0.32, 1.15, -0.02, 0.27], [0.1, 1.4, -0.1, 0.25], [-0.15, 1.18, 0.28, 0.22]]) g.add(mesh(sph(r, 14, 10), glowM('#ffffff', 0.25), [x, y, z])); g.userData.bob = 1; return g; },
  starhat: (c) => G(mesh(cyl(0.78, 0.8, 0.05, 32), M(c || '#2a3070'), [0, 1.0, 0]), mesh(cone(0.42, 0.95, 24), M(c || '#2a3070'), [0, 1.5, -0.08], [-0.2, 0, 0]),
    mesh(starGeo(0.16, 0.07), glowM('#ffe060', 0.9), [0, 2.0, -0.28]), mesh(starGeo(0.07, 0.03, 0.02), glowM('#ffe060', 0.9), [0.25, 1.3, 0.3]), mesh(starGeo(0.05, 0.02, 0.02), glowM('#a0e0ff', 0.9), [-0.2, 1.55, 0.15])),
};

// ───────── 머리 장식 ─────────
const HEAD = {
  evribbon: () => G(...RAINBOW.slice(0, 3).map((c, i) => mesh(cone(0.15, 0.28, 12), M(c), [0.3 + (i - 1) * 0.15, 1.02 + (i % 2) * 0.04, 0.05], [0, 0, (i - 1) * 1.2 + Math.PI / 2])), mesh(starGeo(0.07, 0.03, 0.03), glowM('#ffffff', 0.8), [0.3, 1.04, 0.1])),
  cat: (c) => mirror((s) => G(mesh(cone(0.18, 0.34, 12), M(c || '#4a3a38'), [s * 0.34, 1.04, 0], [0, 0, -s * 0.35]), mesh(cone(0.1, 0.22, 12), M('#ffb0c8'), [s * 0.33, 1.02, 0.07], [0, 0, -s * 0.35]))),
  bunny: (c) => mirror((s) => G(mesh(cap(0.1, 0.55), M(c || '#ffffff'), [s * 0.2, 1.42, -0.05], [0, 0, -s * 0.15]), mesh(cap(0.05, 0.42), M('#ffb0c8'), [s * 0.2, 1.42, 0.03], [0, 0, -s * 0.15]))),
  fox: (c) => mirror((s) => G(mesh(cone(0.22, 0.42, 12), M(c || '#f08838'), [s * 0.33, 1.07, 0], [0, 0, -s * 0.3]), mesh(cone(0.08, 0.14, 12), M('#3a2020'), [s * 0.39, 1.24, 0], [0, 0, -s * 0.3]), mesh(cone(0.12, 0.24, 12), M('#fff4e8'), [s * 0.32, 1.03, 0.08], [0, 0, -s * 0.3]))),
  bear: (c) => mirror((s) => G(mesh(sph(0.17), M(c || '#8a5a38'), [s * 0.4, 0.98, 0], [0, 0, 0], [1, 1, 0.6]), mesh(sph(0.09), M('#e8b890'), [s * 0.4, 0.98, 0.07], [0, 0, 0], [1, 1, 0.4]))),
  ribbon: (c) => G(mirror((s) => mesh(cone(0.17, 0.3, 12), M(c || '#ff6aa0'), [0.3 + s * 0.17, 1.02, 0.05], [0, 0, (s * Math.PI) / 2])), mesh(sph(0.08), M(c || '#ff6aa0'), [0.3, 1.02, 0.05])),
  flower: () => { const g = G(mesh(tor(0.5, 0.035), M('#5aa040'), [0, 0.98, 0], [Math.PI / 2, 0, 0])); const cols = ['#ff8ab0', '#ffffff', '#ffd040', '#b088ff']; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, f = G(); for (let k = 0; k < 5; k++) { const b = (k / 5) * Math.PI * 2; f.add(mesh(sph(0.055, 8, 6), M(cols[i % 4]), [Math.cos(b) * 0.06, 0, Math.sin(b) * 0.06])); } f.add(mesh(sph(0.04, 8, 6), M('#ffcc30'), [0, 0.02, 0])); f.position.set(Math.cos(a) * 0.5, 0.99, Math.sin(a) * 0.5); g.add(f); } return g; },
  sprout: () => G(mesh(cyl(0.025, 0.03, 0.28, 8), M('#5aa040'), [0, 1.18, 0]), mirror((s) => mesh(sph(0.15, 12, 8), M('#78d050'), [s * 0.13, 1.33, 0], [0, 0, s * 0.5], [1, 0.3, 0.6]))),
  antenna: (c) => mirror((s) => G(mesh(cyl(0.02, 0.02, 0.42, 6), M('#303040'), [s * 0.17, 1.2, 0], [0, 0, -s * 0.3]), mesh(sph(0.08), glowM(c || '#ffd040', 0.4), [s * 0.235, 1.4, 0]))),
  horns: (c) => mirror((s) => mesh(cone(0.08, 0.3, 10), M(c || '#8a2030'), [s * 0.27, 1.05, 0.18], [0.3, 0, -s * 0.35])),
  headphone: (c) => G(mesh(tor(0.6, 0.05, Math.PI), M(c || '#5870e8'), [0, 0.52, 0]), mirror((s) => mesh(cyl(0.17, 0.17, 0.12), M(c || '#5870e8'), [s * 0.6, 0.5, 0], [0, 0, Math.PI / 2])), mirror((s) => mesh(cyl(0.12, 0.12, 0.13), M('#303040'), [s * 0.6, 0.5, 0], [0, 0, Math.PI / 2]))),
  pin: (c) => mesh(starGeo(0.12, 0.055), glowM(c || '#ffd040', 0.35), [0.42, 0.85, 0.28], [0, 0.6, 0.2]),
  halo: () => { const g = G(mesh(tor(0.36, 0.045), glowM('#ffe680', 1.0), [0, 1.42, 0], [Math.PI / 2, 0, 0])); g.userData.bob = 1; return g; },
  crown: () => { const g = G(mesh(cyl(0.3, 0.32, 0.16, 20, 1), M('#ffc830', { side: THREE.DoubleSide, emissive: '#ffc830', emissiveIntensity: 0.25 }), [0, 1.1, 0])); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.add(mesh(cone(0.06, 0.14, 8), M('#ffc830'), [Math.cos(a) * 0.3, 1.24, Math.sin(a) * 0.3])); g.add(mesh(sph(0.04, 8, 6), glowM(['#ff4060', '#40a0ff', '#40e080'][i % 3], 0.6), [Math.cos(a) * 0.31, 1.11, Math.sin(a) * 0.31])); } return g; },
  flamecrown: () => { const g = G(mesh(tor(0.32, 0.04), glowM('#ff8030', 0.6), [0, 1.08, 0], [Math.PI / 2, 0, 0])); const fl = []; for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, f = mesh(cone(0.07, 0.28, 8), glowM(i % 2 ? '#ffd040' : '#ff6020', 1.0), [Math.cos(a) * 0.32, 1.22, Math.sin(a) * 0.32]); fl.push(f); g.add(f); } g.userData.flick = fl; return g; },
};

// ───────── 얼굴 장식 ─────────
const FACE = {
  glasses: (c) => G(mirror((s) => mesh(tor(0.13, 0.025), M(c || '#3a3040'), [s * 0.2, EY, FZ + 0.04])), mesh(cyl(0.015, 0.015, 0.14, 6), M(c || '#3a3040'), [0, EY + 0.02, FZ + 0.04], [0, 0, Math.PI / 2])),
  shades: (c) => G(mirror((s) => mesh(new THREE.BoxGeometry(0.28, 0.16, 0.04), M(c || '#202028', { emissive: '#303050', emissiveIntensity: 0.3 }), [s * 0.19, EY, FZ + 0.05])), mesh(new THREE.BoxGeometry(0.14, 0.03, 0.03), M('#202028'), [0, EY + 0.04, FZ + 0.05])),
  blush: () => mirror((s) => mesh(new THREE.CircleGeometry(0.09, 16), M('#ff8aa8', { transparent: true, opacity: 0.75, depthWrite: false }), [s * 0.33, EY - 0.16, FZ - 0.02], [0, s * 0.55, 0], [1.3, 0.8, 1])),
  patch: () => G(mesh(new THREE.CircleGeometry(0.13, 16), M('#1a1a20', { side: THREE.DoubleSide }), [-0.2, EY, FZ + 0.05]), mesh(tor(0.57, 0.018), M('#1a1a20'), [0, EY + 0.1, 0], [Math.PI / 2 - 0.25, 0, 0])),
  mustache: (c) => mirror((s) => mesh(cap(0.04, 0.14), M(c || '#4a3028'), [s * 0.09, EY - 0.24, FZ + 0.04], [0, 0, (s * Math.PI) / 2.6])),
  heart: (c) => G(mirror((s) => mesh(heartGeo(0.11), M(c || '#ff4070', { emissive: c || '#ff4070', emissiveIntensity: 0.2 }), [s * 0.2, EY, FZ + 0.05])), mesh(cyl(0.012, 0.012, 0.12, 6), M('#303040'), [0, EY + 0.03, FZ + 0.05], [0, 0, Math.PI / 2])),
  star: (c) => mesh(starGeo(0.07, 0.03, 0.015), glowM(c || '#ffd040', 0.3), [0.3, EY - 0.17, FZ], [0, 0.5, 0]),
  mask: () => G(mesh(sph(0.26, 16, 12), M('#fff8f0'), [0, 0, 0], [0, 0, 0], [1.1, 0.75, 0.35]), mirror((s) => mesh(cone(0.08, 0.16, 8), M('#fff8f0'), [s * 0.17, 0.2, 0], [0, 0, -s * 0.3])),
    mirror((s) => mesh(new THREE.BoxGeometry(0.12, 0.025, 0.02), M('#e03030'), [s * 0.11, 0.04, 0.09], [0, 0, s * 0.3])), mesh(sph(0.03, 6, 6), M('#202020'), [0, -0.08, 0.09])),
  mono: () => G(mesh(tor(0.12, 0.022), M('#ffc830', { emissive: '#ffc830', emissiveIntensity: 0.3 }), [-0.2, EY, FZ + 0.05]), mesh(tube([[-0.32, EY - 0.05, FZ + 0.04], [-0.38, EY - 0.3, FZ - 0.05], [-0.3, EY - 0.55, FZ - 0.1]], 0.01), M('#ffc830'))),
};
const RAINBOW = ['#ff6070', '#ffa040', '#ffe060', '#70e080', '#60b8ff', '#a070f0'];
// 이벤트 모자
HATS.evcrown = () => { const g = G(mesh(tor(0.34, 0.05), glowM('#ffe080', 0.6), [0, 1.08, 0], [Math.PI / 2, 0, 0])); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.add(mesh(starGeo(0.1, 0.045, 0.03), glowM(RAINBOW[i], 0.7), [Math.cos(a) * 0.34, 1.22, Math.sin(a) * 0.34], [0, -a + Math.PI / 2, 0])); } g.userData.bob = 1; return g; };
HATS.evbunny = () => G(mesh(hoodGeo(), M('#ffd040', { emissive: '#806000', emissiveIntensity: 0.25 }), [0, 0.58, -0.04]),
  mirror((s) => G(mesh(cap(0.1, 0.5), M('#ffd040', { emissive: '#806000', emissiveIntensity: 0.25 }), [s * 0.22, 1.42, -0.1], [0, 0, -s * 0.2]), mesh(cap(0.05, 0.38), M('#fff4c0'), [s * 0.22, 1.42, -0.02], [0, 0, -s * 0.2]))), mesh(starGeo(0.1, 0.045, 0.03), glowM('#ffffff', 0.8), [0.3, 1.0, 0.45]));
/** 탈(인형 머리): 머리 전체를 감싸는 둥근 머리 (얼굴까지 덮고, 목 쪽만 열림) */
function hoodGeo() {
  const g = new THREE.SphereGeometry(0.66, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.86);
  g.scale(1, 0.94, 0.96);
  return g;
}
const HC = [0, 0.58, -0.04], HR = [0.66, 0.62, 0.63];
/** 탈 겉면 위의 점 (앞쪽): x, y 를 주면 표면 z 를 구해 줌 */
const onHood = (x, y, out = 0) => { const dx = x / HR[0], dy = (y - HC[1]) / HR[1], q = Math.max(0, 1 - dx * dx - dy * dy); return [x, y, HC[2] + HR[2] * Math.sqrt(q) + out]; };
/** 탈 얼굴: 반짝이는 큰 눈 · 발그레한 볼 · 코 · 입 (cat 이면 수염) */
function mascotFace(kind) {
  const g = G();
  for (const s of [-1, 1]) {
    g.add(mesh(sph(0.1, 14, 10), M('#2a2030'), onHood(s * 0.21, 0.64, -0.03), [0, 0, 0], [1, 1.15, 0.6]));
    g.add(mesh(sph(0.036, 8, 6), M('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.4 }), onHood(s * 0.21 + 0.035, 0.69, 0.025)));
    g.add(mesh(sph(0.018, 6, 4), M('#ffffff'), onHood(s * 0.21 - 0.03, 0.6, 0.02)));
    g.add(mesh(sph(0.08, 12, 8), M('#ffa0b8', { transparent: true, opacity: 0.85 }), onHood(s * 0.36, 0.5, -0.025), [0, s * 0.5, 0], [1, 0.6, 0.35]));
    if (kind === 'cat') for (const dy of [0.025, -0.03]) g.add(mesh(cyl(0.007, 0.007, 0.26, 4), M('#5a4030'), onHood(s * 0.33, 0.5 + dy, 0.01), [0, 0, Math.PI / 2 + s * dy * 4]));
  }
  if (kind === 'chick') g.add(mesh(cone(0.07, 0.14, 8), M('#ff9030'), onHood(0, 0.5, 0.05), [Math.PI / 2, 0, 0]));
  else if (kind === 'bear' || kind === 'panda' || kind === 'dino') g.add(mesh(sph(0.055, 10, 8), M('#3a2a28'), onHood(0, 0.53, 0.0), [0, 0, 0], [1.3, 0.85, 0.8]));
  else if (kind !== 'pig') g.add(mesh(sph(0.045, 10, 8), M(kind === 'cat' ? '#e87890' : '#ff8aa8'), onHood(0, 0.53, 0.0), [0, 0, 0], [1.2, 0.8, 0.8]));
  for (const s of [-1, 1]) g.add(mesh(tor(0.04, 0.011, Math.PI), M('#5a3040'), onHood(s * 0.04, 0.47, -0.005), [0, 0, Math.PI]));
  return g;
}
for (const k of ['bunnyhood', 'catcap', 'evbunny']) {
  const f = HATS[k];
  HATS[k] = (c) => { const g = f(c); g.add(mascotFace(k === 'catcap' ? 'cat' : 'bunny')); return g; };
}

/** 인형 탈 하나: 둥근 머리 + 얼굴 + 귀나 장식(parts) */
function mascot(col, parts = [], face = 'bunny', mo = {}) { return G(mesh(hoodGeo(), M(col, mo), HC), ...parts, mascotFace(face)); }
const onH = (x, y, out) => onHood(x, y, out);
Object.assign(HATS, {
  bearhood: (c) => mascot(c || '#b07848', [mirror((s) => G(mesh(sph(0.2, 14, 10), M(c || '#b07848'), [s * 0.42, 1.08, -0.06], [0, 0, 0], [1, 1, 0.65]), mesh(sph(0.11, 12, 8), M('#f0c8a0'), [s * 0.42, 1.08, 0.04], [0, 0, 0], [1, 1, 0.4]))), mesh(sph(0.17, 16, 10), M('#f4dcc0'), onH(0, 0.5, -0.1), [0, 0, 0], [1.25, 0.85, 0.6])], 'bear'),
  pandahood: () => mascot('#ffffff', [mirror((s) => G(mesh(sph(0.18, 14, 10), M('#2a2a32'), [s * 0.42, 1.08, -0.06], [0, 0, 0], [1, 1, 0.65]), mesh(sph(0.14, 14, 10), M('#2a2a32'), onH(s * 0.22, 0.62, -0.025), [0, s * 0.35, s * 0.5], [1, 1.3, 0.3])))], 'panda'),
  foxhood: (c) => mascot(c || '#ff9040', [mirror((s) => G(mesh(cone(0.22, 0.42, 12), M(c || '#ff9040'), [s * 0.36, 1.16, -0.06], [0, 0, -s * 0.3]), mesh(cone(0.12, 0.24, 12), M('#fff0e0'), [s * 0.35, 1.13, 0.02], [0, 0, -s * 0.3]), mesh(sph(0.14, 12, 8), M('#fff6ec'), onH(s * 0.26, 0.44, -0.07), [0, 0, 0], [1.2, 0.8, 0.5])))], 'cat'),
  chickhood: () => mascot('#ffe060', [...[-0.1, 0, 0.1].map((x, i) => mesh(sph(0.09 - Math.abs(x) * 0.25, 10, 8), M('#ff7050'), [x, 1.17 + (i === 1 ? 0.05 : 0), 0.05])), mirror((s) => mesh(sph(0.12, 10, 8), M('#ffd040'), [s * 0.6, 0.5, -0.08], [0, 0, s * 0.6], [0.5, 1, 0.9]))], 'chick'),
  dinohood: (c) => mascot(c || '#78c860', [...[0, 1, 2, 3, 4].map((i) => mesh(cone(0.11 - i * 0.008, 0.24, 6), M('#ffd860'), [0, 1.17 - i * i * 0.035, -0.08 - i * 0.17], [-i * 0.35, 0, 0])), mesh(sph(0.15, 14, 10), M('#b8f0a0'), onH(0, 0.48, -0.1), [0, 0, 0], [1.4, 0.75, 0.6])], 'dino'),
  sheephood: () => { const wool = []; for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; wool.push(mesh(sph(0.17, 10, 8), M('#ffffff'), [Math.cos(a) * 0.38, 1.05 + Math.sin(i * 1.7) * 0.05, -0.1 + Math.sin(a) * 0.32])); } wool.push(mesh(sph(0.2, 10, 8), M('#ffffff'), [0, 1.2, -0.05])); return mascot('#fff4e0', [...wool, mirror((s) => mesh(tor(0.13, 0.05), M('#d8b888'), [s * 0.62, 0.72, -0.05], [0, s * Math.PI / 2, 0]))], 'bunny'); },
  pighood: () => mascot('#ffb8cc', [mirror((s) => mesh(cone(0.14, 0.24, 4), M('#ff98b0'), [s * 0.36, 1.1, -0.02], [0, 0, -s * 0.35])), mesh(cyl(0.11, 0.11, 0.08, 16), M('#ff98b0'), onH(0, 0.5, 0.0), [Math.PI / 2, 0, 0], [1.25, 1, 1]), mirror((s) => mesh(sph(0.025, 6, 4), M('#c05070'), onH(s * 0.04, 0.5, 0.045)))], 'pig'),
  unicornhood: () => mascot('#fffaff', [mesh(cone(0.08, 0.42, 12), M('#ffd860', { emissive: '#ffb020', emissiveIntensity: 0.35 }), [0, 1.3, 0.18], [0.35, 0, 0]), mirror((s) => mesh(cone(0.11, 0.24, 10), M('#fffaff'), [s * 0.3, 1.15, -0.08], [0, 0, -s * 0.3])), ...['#ff8ab0', '#ffd060', '#90e070', '#60b8ff', '#c080ff'].map((c, i) => mesh(sph(0.13, 10, 8), M(c), [0, 1.13 - i * 0.12, -0.25 - i * 0.1]))], 'bunny'),
  pumpkin: () => { const g = G(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.add(mesh(sph(0.42, 16, 12), M('#ff9030'), [Math.cos(a) * 0.26, 0.58, -0.04 + Math.sin(a) * 0.26], [0, -a, 0], [0.6, 1.15, 1])); } g.add(mesh(cyl(0.05, 0.07, 0.2, 8), M('#5a8a30'), [0, 1.18, -0.04], [0.2, 0, 0.2])); const f = mascotFace('bunny'); f.position.z = 0.08; g.add(f); return g; },
  beanie: (c) => G(mesh(sph(0.62, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), M(c || '#ff7a7a'), [0, 0.92, 0], [0, 0, 0], [1, 0.75, 1]), mesh(cyl(0.63, 0.63, 0.18, 28), M('#fff4e8'), [0, 0.95, 0]), mesh(sph(0.14, 12, 10), M('#fff4e8'), [0, 1.42, 0])),
  cowboy: (c) => G(mesh(cyl(0.95, 0.95, 0.05, 32), M(c || '#b07848'), [0, 1.0, 0], [0, 0, 0], [1, 1, 0.85]), mesh(cyl(0.42, 0.48, 0.5, 20), M(c || '#b07848'), [0, 1.25, 0]), mesh(cyl(0.49, 0.49, 0.09, 20), M('#5a3a28'), [0, 1.06, 0]), mirror((s) => mesh(new THREE.BoxGeometry(0.3, 0.05, 1.4), M(c || '#b07848'), [s * 0.8, 1.06, 0], [0, 0, -s * 0.5]))),
  gradcap: () => G(mesh(cyl(0.48, 0.5, 0.3, 20), M('#24242c'), [0, 1.08, 0]), mesh(new THREE.BoxGeometry(1.05, 0.05, 1.05), M('#24242c'), [0, 1.25, 0], [0, Math.PI / 4, 0]), mesh(sph(0.05, 8, 6), M('#ffd040'), [0, 1.29, 0]), mesh(cyl(0.012, 0.012, 0.42, 4), M('#ffd040'), [0.34, 1.08, 0.34]), mesh(cone(0.05, 0.12, 8), M('#ffd040'), [0.34, 0.85, 0.34], [Math.PI, 0, 0])),
  viking: () => G(mesh(sph(0.6, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), M('#a8acb8'), [0, 0.9, 0], [0, 0, 0], [1, 0.8, 1]), mesh(cyl(0.61, 0.61, 0.12, 28), M('#c89040'), [0, 0.93, 0]), mesh(new THREE.BoxGeometry(0.1, 0.5, 0.08), M('#c89040'), [0, 1.13, 0.52], [-0.45, 0, 0]), mirror((s) => mesh(cone(0.1, 0.5, 10), M('#fff4e0'), [s * 0.62, 1.2, 0], [0, 0, -s * 0.9]))),
  propeller: () => { const pr = G(mirror((s) => mesh(new THREE.BoxGeometry(0.5, 0.02, 0.12), M(s > 0 ? '#ff6060' : '#60b8ff'), [s * 0.25, 0, 0], [s * 0.25, 0, 0]))); pr.position.y = 1.42; const g = G(mesh(sph(0.6, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), M('#ffd040'), [0, 0.92, 0], [0, 0, 0], [1, 0.72, 1]), ...[0, 1, 2, 3].map((i) => mesh(sph(0.605, 6, 14, (i * Math.PI) / 2, Math.PI / 4, 0, Math.PI / 2), M(i % 2 ? '#ff6060' : '#60b8ff'), [0, 0.92, 0], [0, 0, 0], [1, 0.72, 1])), mesh(new THREE.BoxGeometry(0.7, 0.04, 0.4), M('#ffd040'), [0, 0.94, 0.55]), mesh(cyl(0.025, 0.025, 0.12, 6), M('#808088'), [0, 1.36, 0]), pr); g.userData.spin = pr; return g; },
  sailor: () => G(mesh(cyl(0.5, 0.46, 0.3, 24), M('#ffffff'), [0, 1.08, 0]), mesh(cyl(0.47, 0.47, 0.1, 24), M('#2a3a78'), [0, 0.98, 0]), mesh(cyl(0.53, 0.53, 0.04, 24), M('#ffffff'), [0, 1.24, 0]), mirror((s) => mesh(new THREE.BoxGeometry(0.08, 0.3, 0.02), M('#2a3a78'), [s * 0.08, 0.86, -0.48], [0, 0, s * 0.2]))),
  nightcap: (c) => { const tip = G(mesh(cone(0.3, 0.75, 16), M(c || '#8ab0ff'), [0, 0.35, 0]), mesh(sph(0.12, 10, 8), M('#ffffff'), [0, 0.75, 0])); tip.position.set(0, 1.2, -0.1); tip.rotation.set(-0.3, 0, 0.9); return G(mesh(sph(0.6, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), M(c || '#8ab0ff'), [0, 0.92, 0], [0, 0, 0], [1, 0.6, 1]), mesh(tor(0.6, 0.07), M('#ffffff'), [0, 0.94, 0], [Math.PI / 2, 0, 0]), tip, ...[[0.2, 1.05, 0.45], [-0.3, 1.1, 0.35], [0.35, 1.15, -0.2]].map((p) => mesh(starGeo(0.05, 0.022, 0.02), M('#ffe060'), p))); },
  strawberry: () => { const g = G(mesh(sph(0.62, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.6), M('#ff4a5a'), [0, 0.95, 0], [0, 0, 0], [1, 0.85, 1])); for (let i = 0; i < 18; i++) { const a = i * 2.4, h = 0.15 + (i % 5) * 0.08; g.add(mesh(sph(0.025, 5, 4), M('#ffe8a0'), [Math.cos(a) * 0.55 * Math.cos(h), 0.95 + Math.sin(h) * 0.5, Math.sin(a) * 0.55 * Math.cos(h)])); } for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.add(mesh(cone(0.1, 0.35, 4), M('#58b040'), [Math.cos(a) * 0.14, 1.4, Math.sin(a) * 0.14], [Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2])); } g.add(mesh(cyl(0.03, 0.04, 0.2, 6), M('#58b040'), [0, 1.5, 0])); return g; },
  cake: () => G(mesh(cyl(0.5, 0.5, 0.26, 24), M('#ffe0b8'), [0, 1.08, 0]), mesh(cyl(0.52, 0.52, 0.07, 24), M('#ff9ab8'), [0, 1.22, 0]), mesh(cyl(0.34, 0.34, 0.2, 24), M('#fff4e8'), [0, 1.35, 0]), mesh(cyl(0.36, 0.36, 0.05, 24), M('#ff9ab8'), [0, 1.45, 0]), ...[0, 1, 2, 3, 4, 5].map((i) => mesh(sph(0.05, 6, 5), M('#ff3048'), [Math.cos(i) * 0.42, 1.27, Math.sin(i) * 0.42])), mesh(cyl(0.025, 0.025, 0.2, 6), M('#80c8ff'), [0, 1.57, 0]), mesh(sph(0.045, 8, 6), glowM('#ffb030', 1), [0, 1.7, 0])),
  bucket: (c) => G(mesh(cyl(0.45, 0.6, 0.42, 24), M(c || '#e8d8b0'), [0, 1.12, 0]), mesh(cyl(0.85, 0.85, 0.04, 28), M(c || '#e8d8b0'), [0, 0.92, 0], [0.12, 0, 0]), mesh(cyl(0.61, 0.61, 0.08, 24), M('#c07850'), [0, 0.95, 0])),
});
// 모자를 머리에 맞게: 머리는 폭 1.08 · 높이 1.0 쯤의 둥근 상자라 모서리까지 덮이게 키우고 조금 내려 씀
//  [가로 배율, 세로 배율, 기준 높이(띠·챙), 내리는 양]
const HAT_FIT = {
  straw: [1.32, 1.15, 1.0, -0.14], beret: [1.25, 1.1, 1.0, -0.1], party: [2.0, 1.35, 1.02, -0.17], santa: [1.4, 1.15, 1.0, -0.14],
  pirate: [1.28, 1.12, 1.02, -0.12], frog: [1.32, 1.2, 0.88, -0.04], shroom: [1.12, 1.05, 1.04, -0.06], chef: [1.6, 1.15, 0.97, -0.12],
  tophat: [1.6, 1.12, 1.0, -0.13], bunnyhood: [1.24, 1.2, 0.58, 0.0], catcap: [1.24, 1.2, 0.58, 0.0], evbunny: [1.24, 1.2, 0.58, 0.0],
  starhat: [1.38, 1.12, 1.0, -0.12], evcrown: [1.7, 1.2, 1.08, -0.12],
  bearhood: [1.24, 1.2, 0.58, 0.0], pandahood: [1.24, 1.2, 0.58, 0.0], foxhood: [1.24, 1.2, 0.58, 0.0], chickhood: [1.24, 1.2, 0.58, 0.0], dinohood: [1.24, 1.2, 0.58, 0.0], sheephood: [1.24, 1.2, 0.58, 0.0], pighood: [1.24, 1.2, 0.58, 0.0], unicornhood: [1.24, 1.2, 0.58, 0.0], pumpkin: [1.24, 1.2, 0.58, 0.0],
  beanie: [1.28, 1.15, 1.0, -0.12], cowboy: [1.3, 1.1, 1.0, -0.12], gradcap: [1.3, 1.1, 1.0, -0.1], viking: [1.28, 1.15, 1.0, -0.12], propeller: [1.28, 1.15, 1.0, -0.12],
  sailor: [1.3, 1.1, 1.0, -0.1], nightcap: [1.28, 1.15, 1.0, -0.12], strawberry: [1.28, 1.12, 1.0, -0.12], cake: [1.3, 1.1, 1.0, -0.1], bucket: [1.3, 1.1, 1.0, -0.12],
};
// 여우 가면은 얼굴 옆에 비스듬히 씀
const FACE_POS = { mask: { p: [0.44, 0.75, 0.22], r: [0, 1.0, 0.25] } };

// ───────── 등 장식 (가슴 뼈 기준) ─────────
const BACK_Z = -0.32;
function wings(make, spread = 0.5) {
  const L = new THREE.Group(), R = new THREE.Group();
  const l = make(1), r = make(-1);
  L.add(l); R.add(r);
  // 등 한가운데(어깨뼈 높이)에서 뒤로 뻗게: 위에서 내려다봐도 귀처럼 안 보이게 낮추고 뒤로 기울임
  L.position.set(0.08, 0.02, BACK_Z - 0.1); R.position.set(-0.08, 0.02, BACK_Z - 0.1);
  L.scale.setScalar(1.6); R.scale.setScalar(1.6);
  L.rotation.set(-0.35, -spread, 0); R.rotation.set(-0.35, spread, 0);
  const g = G(L, R); g.userData.flap = { L, R, base: spread };
  return g;
}
const BACK = {
  evrainbow: () => wings((s) => { const g = G(); RAINBOW.forEach((c, i) => g.add(mesh(sph(0.11, 10, 8), glowM(c, 0.45), [s * (0.16 + i * 0.1), 0.15 + Math.sin(i * 0.6) * 0.18, -0.02], [0, 0, s * (0.4 + i * 0.18)], [0.9, 2.5 - i * 0.22, 0.35]))); return g; }, 0.55),
  bag: (c) => G(mesh(new THREE.BoxGeometry(0.5, 0.52, 0.26), M(c || '#a06838'), [0, 0.05, BACK_Z - 0.12]), mesh(new THREE.BoxGeometry(0.52, 0.2, 0.28), M('#7a4a28'), [0, 0.26, BACK_Z - 0.12]),
    mesh(sph(0.05, 8, 6), M('#ffd040'), [0, 0.18, BACK_Z - 0.27]), mirror((s) => mesh(new THREE.BoxGeometry(0.07, 0.6, 0.04), M('#7a4a28'), [s * 0.17, 0.05, BACK_Z + 0.02]))),
  angel: () => wings((s) => { const g = G(); for (let i = 0; i < 5; i++) g.add(mesh(sph(0.12, 10, 8), glowM('#ffffff', 0.25), [s * (0.18 + i * 0.12), 0.18 - i * 0.07 + (i === 0 ? 0.1 : 0), -0.02], [0, 0, s * (0.5 + i * 0.2)], [0.9, 2.6 - i * 0.3, 0.35])); return g; }),
  bat: (c) => wings((s) => mesh(wingGeo([[0.25, 0.35], [0.7, 0.45], [0.62, 0.15], [0.5, 0.05], [0.38, -0.12], [0.22, -0.02], [0.1, -0.15]]), M(c || '#4a2860', { side: THREE.DoubleSide }), [0, -0.05, 0], [0, s < 0 ? Math.PI : 0, 0])),
  fairy: (c) => wings((s) => G(mesh(new THREE.CircleGeometry(0.3, 20), seeM(c || '#90e8ff'), [s * 0.28, 0.2, 0], [0, 0, s * 0.6], [1, 0.55, 1]), mesh(new THREE.CircleGeometry(0.2, 20), seeM(c || '#90e8ff'), [s * 0.2, -0.12, 0], [0, 0, -s * 0.5], [1, 0.55, 1]))),
  butterfly: (c) => wings((s) => G(mesh(new THREE.CircleGeometry(0.3, 20), M(c || '#ff9a40', { side: THREE.DoubleSide }), [s * 0.28, 0.22, 0], [0, 0, s * 0.3], [1, 0.8, 1]), mesh(new THREE.CircleGeometry(0.22, 20), M(c || '#ff9a40', { side: THREE.DoubleSide }), [s * 0.2, -0.14, 0], [0, 0, -s * 0.3], [1, 0.8, 1]),
    mesh(new THREE.CircleGeometry(0.07, 12), M('#ffffff', { side: THREE.DoubleSide }), [s * 0.34, 0.28, 0.005]), mesh(new THREE.CircleGeometry(0.05, 12), M('#303040', { side: THREE.DoubleSide }), [s * 0.22, -0.16, 0.005]))),
  dragon: (c) => wings((s) => G(mesh(wingGeo([[0.3, 0.5], [0.95, 0.6], [0.8, 0.25], [0.65, 0.12], [0.5, -0.1], [0.3, 0.0], [0.15, -0.2]]), M(c || '#3a9a58', { side: THREE.DoubleSide }), [0, -0.05, 0], [0, s < 0 ? Math.PI : 0, 0]),
    mesh(cyl(0.025, 0.035, 0.85, 6), M('#2a5a38'), [s * 0.45, 0.48, 0.02], [0, 0, -s * 1.42])), 0.6),
  starwing: () => wings((s) => { const g = G(); for (let i = 0; i < 4; i++) g.add(mesh(starGeo(0.16 - i * 0.025, 0.07 - i * 0.01, 0.03), glowM(i % 2 ? '#ffe680' : '#fff4c0', 0.9), [s * (0.2 + i * 0.17), 0.22 + i * 0.05, 0], [0, 0, i * 0.4])); return g; }),
  crystal: () => wings((s) => { const g = G(); for (let i = 0; i < 4; i++) g.add(mesh(new THREE.OctahedronGeometry(0.12), M('#80e8ff', { emissive: '#40c0ff', emissiveIntensity: 0.6, transparent: true, opacity: 0.85 }), [s * (0.18 + i * 0.13), 0.2 + i * 0.05, 0], [0, 0, s * (0.6 + i * 0.15)], [0.6, 2.4 - i * 0.35, 0.6])); return g; }),
  balloon: (c) => { const b = mesh(heartGeo(0.22, 0.14), M(c || '#ff4070', { emissive: c || '#ff4070', emissiveIntensity: 0.2 }), [0.55, 1.75, BACK_Z - 0.2]); const g = G(b, mesh(tube([[0.12, 0.2, BACK_Z - 0.05], [0.4, 0.9, BACK_Z - 0.15], [0.55, 1.5, BACK_Z - 0.2]], 0.008), M('#ffffff'))); g.userData.bob = 1; return g; },
  shell: (c) => G(mesh(sph(0.42, 20, 14), M(c || '#5a9a48'), [0, 0.0, BACK_Z - 0.05], [0, 0, 0], [1.05, 1.1, 0.55]), mesh(tor(0.42, 0.04), M('#e8d090'), [0, 0, BACK_Z + 0.02], [0, 0, 0], [1.05, 1.1, 1])),
};

// ───────── 꼬리 (엉덩이 뼈 기준) ─────────
const TZ = -0.28;
function swayG(...kids) { const g = G(...kids); g.scale.setScalar(1.3); const p = new THREE.Group(); p.position.set(0, 0.12, TZ); p.add(g); const w = G(p); w.userData.sway = p; return w; }
const TAIL = {
  evcomet: () => { const kids = [mesh(sph(0.14, 12, 10), glowM('#ffffff', 1), [0, 0.1, -0.1])]; for (let i = 1; i < 7; i++) kids.push(mesh(sph(0.13 - i * 0.015, 10, 8), glowM(RAINBOW[i - 1], 0.8), [0, 0.1 + i * 0.05, -0.1 - i * 0.12])); return swayG(...kids); },
  cat: (c) => swayG(mesh(tube([[0, 0, 0], [0, 0.05, -0.3], [0, 0.35, -0.5], [0.08, 0.65, -0.45]], 0.06), M(c || '#4a3a38'))),
  fox: (c) => swayG(mesh(sph(0.22, 16, 12), M(c || '#f08838'), [0, 0.22, -0.32], [0.7, 0, 0], [0.9, 2.0, 0.9]), mesh(sph(0.15, 12, 10), M('#fff4e8'), [0, 0.55, -0.55], [0.7, 0, 0], [0.9, 1.3, 0.9])),
  bunny: (c) => swayG(mesh(sph(0.15, 14, 10), M(c || '#ffffff'), [0, 0.02, -0.05])),
  devil: (c) => swayG(mesh(tube([[0, 0, 0], [0, -0.1, -0.3], [0, 0.15, -0.55], [0, 0.4, -0.6]], 0.03), M(c || '#a02838')), mesh(cone(0.08, 0.16, 4), M(c || '#a02838'), [0, 0.48, -0.6])),
  dragon: (c) => swayG(mesh(cone(0.16, 0.9, 12), M(c || '#3a9a58'), [0, 0.0, -0.45], [-Math.PI / 2 - 0.25, 0, 0]), ...[0, 1, 2].map((i) => mesh(cone(0.05, 0.12, 6), M('#f0d060'), [0, 0.1 - i * 0.02, -0.25 - i * 0.22]))),
  nine: () => { const kids = []; for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.28; const t = G(mesh(sph(0.13, 12, 8), M('#fff8f0', { emissive: '#ffe0a0', emissiveIntensity: 0.25 }), [0, 0.3, -0.3], [0.6, 0, 0], [0.8, 2.4, 0.8]), mesh(sph(0.08, 10, 8), glowM('#ffd060', 0.6), [0, 0.66, -0.52])); t.rotation.z = a; kids.push(t); } return swayG(...kids); },
};

const FY = EY - 0.1; // 그려진 눈 높이
// ───────── 얼굴 꾸미기: 눈·눈썹·입 (머리 뼈 기준, 얼굴 앞에 얇게 붙임) ─────────
const flat = (geo, mat, x, y, rz = 0, sx = 1, sy = 1, dz = 0) => { const m = mesh(geo, mat, [x, y, FZ + 0.025 + dz], [0, x * 0.9, rz], [sx, sy, 1]); m.userData.face = { dz, rz }; return m; };
const disc = (r, n = 20) => new THREE.CircleGeometry(r, n);
const arcG = (r, t, a0, a1) => new THREE.RingGeometry(r - t, r, 20, 1, a0, a1 - a0);
const flatM = (c, o = {}) => M(c, { side: THREE.DoubleSide, ...o });
const EX = 0.2;
// 그려진 원래 눈은 살색 패치로 가림 (눈을 바꿀 때만)
const skin = () => mirror((s) => flat(disc(0.1, 18), flatM('#f2c8a2'), s * EX, FY - 0.005, 0, 1.05, 1.2, -0.004));
// 큰 눈 한 쌍: 흰자 없이 동그란 눈동자 + 반짝이
function eyePair(ec, { big = 1, hi = 2 } = {}) {
  return mirror((s) => G(
    flat(disc(0.085 * big), flatM('#1e1a28'), s * EX, FY, 0, 0.92, 1.18),
    flat(disc(0.068 * big), flatM(ec, { emissive: ec, emissiveIntensity: 0.3 }), s * EX, FY - 0.012 * big, 0, 0.92, 1.12, 0.003),
    flat(disc(0.03 * big, 12), flatM('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.6 }), s * EX + 0.025, FY + 0.035 * big, 0, 1, 1, 0.006),
    hi > 1 ? flat(disc(0.014 * big, 10), flatM('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.6 }), s * EX - 0.03, FY - 0.04 * big, 0, 1, 1, 0.006) : null));
}
const EYES0 = {
  round: (ec) => eyePair(ec),
  big: (ec) => eyePair(ec, { big: 1.25 }),
  sparkle: (ec) => G(eyePair(ec, { big: 1.15 }), mirror((s) => flat(starGeo(0.03, 0.012, 0.004), glowM('#ffffff', 1), s * EX - 0.02, FY + 0.01, 0, 1, 1, 0.01))),
  sleepy: () => mirror((s) => flat(arcG(0.08, 0.022, Math.PI * 1.1, Math.PI * 1.9), flatM('#1e1a28'), s * EX, FY + 0.04)),
  smile: () => mirror((s) => flat(arcG(0.08, 0.024, Math.PI * 0.1, Math.PI * 0.9), flatM('#1e1a28'), s * EX, FY - 0.03)),
  wink: (ec) => G(flat(arcG(0.08, 0.024, Math.PI * 0.1, Math.PI * 0.9), flatM('#1e1a28'), -EX, FY - 0.03), eyePair(ec).children[0]),
  star: (ec) => mirror((s) => flat(starGeo(0.1, 0.045, 0.01), glowM(ec, 0.5), s * EX, FY)),
  heart: (ec) => mirror((s) => flat(heartGeo(0.09, 0.01), M(ec, { emissive: ec, emissiveIntensity: 0.4 }), s * EX, FY)),
  cat: (ec) => mirror((s) => G(flat(disc(0.085), flatM(ec, { emissive: ec, emissiveIntensity: 0.2 }), s * EX, FY, 0, 1, 1.1), flat(disc(0.07), flatM('#14101a'), s * EX, FY, 0, 0.22, 1.25, 0.003),
    flat(disc(0.018, 10), flatM('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.6 }), s * EX + 0.035, FY + 0.04, 0, 1, 1, 0.006))),
  dot: () => mirror((s) => flat(disc(0.04, 14), flatM('#1e1a28'), s * EX, FY)),
  spiral: () => mirror((s) => mesh(tube(Array.from({ length: 14 }, (_, i) => { const a = i * 0.9, r = 0.012 + i * 0.0055; return [s * EX + Math.cos(a) * r, FY + Math.sin(a) * r, FZ + 0.03]; }), 0.008), flatM('#1e1a28'))),
  angry: (ec) => G(eyePair(ec, { big: 0.9, hi: 1 }), mirror((s) => flat(new THREE.PlaneGeometry(0.2, 0.06), flatM('#1e1a28'), s * EX, FY + 0.09, s * 0.35, 1, 1, 0.008))),
};
const EYES = {};
for (const [k, fn] of Object.entries(EYES0)) EYES[k] = (c) => G(skin(), fn(c));
const BROW = {
  soft: (c) => mirror((s) => flat(arcG(0.11, 0.022, Math.PI * 0.25, Math.PI * 0.75), flatM(c), s * EX, FY + 0.06)),
  thick: (c) => mirror((s) => flat(cap(0.028, 0.12), flatM(c), s * EX, FY + 0.16, Math.PI / 2 - s * 0.08, 1, 1)),
  angry: (c) => mirror((s) => flat(cap(0.022, 0.13), flatM(c), s * EX, FY + 0.15, Math.PI / 2 + s * 0.35)),
  sad: (c) => mirror((s) => flat(cap(0.02, 0.12), flatM(c), s * EX, FY + 0.15, Math.PI / 2 - s * 0.35)),
  dot: (c) => mirror((s) => flat(disc(0.035, 12), flatM(c), s * (EX - 0.03), FY + 0.15, 0, 1.3, 0.8)),
  sharp: (c) => mirror((s) => flat(new THREE.CircleGeometry(0.09, 3), flatM(c), s * EX, FY + 0.15, s * 0.3, 1.4, 0.35)),
};
const MOUTH_Y = FY - 0.2;
const MOUTH = {
  smile: () => flat(arcG(0.06, 0.016, Math.PI * 1.15, Math.PI * 1.85), flatM('#5a2028'), 0, MOUTH_Y + 0.05),
  grin: () => G(flat(new THREE.CircleGeometry(0.07, 20, Math.PI, Math.PI), flatM('#7a2030'), 0, MOUTH_Y + 0.02), flat(new THREE.CircleGeometry(0.04, 16, Math.PI, Math.PI), flatM('#ff7a90'), 0, MOUTH_Y - 0.015, 0, 1, 0.8, 0.003)),
  cat: () => mirror((s) => flat(arcG(0.035, 0.012, Math.PI * 1.0, Math.PI * 2.0), flatM('#5a2028'), s * 0.033, MOUTH_Y + 0.02)),
  o: () => flat(disc(0.035, 16), flatM('#6a2030'), 0, MOUTH_Y, 0, 0.8, 1.1),
  tongue: () => G(flat(arcG(0.06, 0.016, Math.PI * 1.15, Math.PI * 1.85), flatM('#5a2028'), 0, MOUTH_Y + 0.05), flat(new THREE.CircleGeometry(0.032, 14, Math.PI, Math.PI), flatM('#ff6a88'), 0.02, MOUTH_Y - 0.005, 0, 1, 1.3, 0.003)),
  fang: () => G(flat(arcG(0.06, 0.016, Math.PI * 1.15, Math.PI * 1.85), flatM('#5a2028'), 0, MOUTH_Y + 0.05), flat(new THREE.CircleGeometry(0.016, 3), flatM('#ffffff'), 0.03, MOUTH_Y - 0.005, -Math.PI / 2, 1, 1.4, 0.004)),
  pout: () => flat(arcG(0.05, 0.016, Math.PI * 0.2, Math.PI * 0.8), flatM('#5a2028'), 0, MOUTH_Y - 0.03),
  wavy: () => mesh(tube(Array.from({ length: 9 }, (_, i) => [-0.07 + i * 0.0175, MOUTH_Y + Math.sin(i * 1.6) * 0.012, FZ + 0.03]), 0.008), flatM('#5a2028')),
};
// ───────── 머리 모양 (머리 뼈 기준, 머리색 적용) ─────────
const HAIR = {
  twin: (c) => { const g = mirror((s) => G(mesh(sph(0.1, 12, 10), M(c), [s * 0.5, 0.82, -0.12]), mesh(cap(0.13, 0.55), M(c), [s * 0.62, 0.38, -0.15], [0, 0, s * 0.18]), mesh(sph(0.11, 12, 10), M(c), [s * 0.68, 0.02, -0.16]))); g.userData.hairSway = 1; return g; },
  pony: (c) => G(mesh(sph(0.12, 12, 10), M(c), [0, 0.9, -0.5]), mesh(cap(0.15, 0.6), M(c), [0, 0.45, -0.66], [0.35, 0, 0]), mesh(sph(0.12, 12, 10), M(c), [0, 0.05, -0.78])),
  buns: (c) => mirror((s) => G(mesh(sph(0.2, 16, 12), M(c), [s * 0.4, 1.0, -0.1]), mesh(tor(0.14, 0.03), M('#ff8ab0'), [s * 0.38, 0.92, -0.1], [Math.PI / 2, 0, 0]))),
  long: (c) => G(mesh(new THREE.CylinderGeometry(0.58, 0.68, 1.1, 24, 1, true, Math.PI * 0.55, Math.PI * 0.9), M(c, { side: THREE.DoubleSide }), [0, 0.35, -0.05]), mesh(sph(0.6, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), M(c), [0, 0.62, -0.08], [0, 0, 0], [1, 0.3, 1])),
  side: (c) => G(mesh(sph(0.12, 12, 10), M(c), [0.52, 0.85, -0.18]), mesh(cap(0.14, 0.5), M(c), [0.66, 0.42, -0.2], [0, 0, 0.25]), mesh(sph(0.11, 12, 10), M(c), [0.74, 0.08, -0.2]), mesh(starGeo(0.08, 0.035, 0.02), glowM('#ffe060', 0.4), [0.55, 0.9, -0.1])),
  ahoge: (c) => mesh(tube([[0, 1.0, 0.05], [0.02, 1.25, 0.08], [0.15, 1.4, 0.05], [0.2, 1.3, 0.0]], 0.035), M(c)),
  spiky: (c) => { const g = G(); for (let i = 0; i < 7; i++) { const a = -Math.PI * 0.9 + (i / 6) * Math.PI * 0.8; g.add(mesh(cone(0.13, 0.42, 8), M(c), [Math.cos(a) * 0.42, 0.98, Math.sin(a) * 0.42], [Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7])); } return g; },
  bob: (c) => G(mirror((s) => mesh(sph(0.26, 14, 12), M(c), [s * 0.5, 0.42, -0.02], [0, 0, 0], [0.55, 1.1, 1.05])), mesh(sph(0.36, 16, 12), M(c), [0, 0.5, -0.4], [0, 0, 0], [1.4, 1, 0.6])),
  braid: (c) => { const g = G(); for (let i = 0; i < 6; i++) g.add(mesh(sph(0.1 - i * 0.008, 12, 10), M(c), [(i % 2 ? 0.03 : -0.03), 0.7 - i * 0.14, -0.6 - i * 0.03], [0, 0, 0], [1, 1.2, 1])); g.add(mesh(tor(0.06, 0.025), M('#ff6aa0'), [0, -0.1, -0.77], [Math.PI / 2 - 0.2, 0, 0])); return g; },
};
export const HAIR_COLOR = '#5a3a28';
/** 머리 모양을 고르면 원래 머리카락은 머리 속으로 들어가고, 이 두피 머리(고른 색)가 덮음 + 앞머리 */
function hairCap(c, key) {
  const g = G();
  const dome = mesh(sph(0.6, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.56), M(c), [0, 0.5, -0.04], [-0.42, 0, 0], [0.97, 0.98, 0.95]);
  g.add(dome);
  // 앞머리 (스타일마다 조금씩)
  const bang = { bob: 7, long: 7, braid: 6, twin: 6, buns: 5, pony: 5, side: 5, spiky: 0, ahoge: 6 }[key] ?? 5;
  for (let i = 0; i < bang; i++) {
    const t = bang > 1 ? i / (bang - 1) : 0.5, a = (t - 0.5) * 1.9, r = 0.53;
    const b = mesh(sph(0.12, 12, 10), M(c), [Math.sin(a) * r, 0.66 - Math.abs(t - 0.5) * 0.16, Math.cos(a) * r * 0.9 - 0.05], [0.5, 0, -a * 0.3], [1, 1.25, 0.65]);
    g.add(b);
  }
  if (key === 'spiky') for (let i = 0; i < 5; i++) { const a = (i / 4 - 0.5) * 1.6; g.add(mesh(cone(0.09, 0.26, 8), M(c), [Math.sin(a) * 0.46, 0.74, Math.cos(a) * 0.42], [1.1, a * 0.4, 0])); }
  return g;
}

// ───────── 코스튬 (가슴 뼈 기준: 목 ≈ y 0.32, 배 앞 ≈ z 0.38, 허리 ≈ y -0.55) ─────────
const NECK = 0.3, FRONT = 0.38, WAIST = -0.52;
const collar = (r, t, col, y = NECK) => mesh(tor(r, t), M(col), [0, y, 0], [Math.PI / 2, 0, 0], [1, 1.05, 1]);
const SUIT = {
  scarf: (c) => G(collar(0.33, 0.1, c || '#ff6a6a'), mesh(new THREE.BoxGeometry(0.2, 0.5, 0.07), M(c || '#ff6a6a'), [0.18, 0.05, FRONT + 0.04], [0.1, 0, 0.15]), ...[0, 1, 2].map((i) => mesh(new THREE.BoxGeometry(0.05, 0.1, 0.04), M('#ffffff'), [0.1 + i * 0.07, -0.24, FRONT + 0.05]))),
  bowtie: (c) => G(mirror((s) => mesh(cone(0.12, 0.2, 4), M(c || '#e84858'), [s * 0.11, NECK - 0.02, FRONT - 0.02], [0, 0, s * Math.PI / 2])), mesh(sph(0.055, 10, 8), M(c || '#e84858'), [0, NECK - 0.02, FRONT])),
  apron: (c) => G(mesh(new THREE.BoxGeometry(0.62, 0.8, 0.04), M(c || '#fff8f0'), [0, -0.22, FRONT + 0.02]), mesh(new THREE.BoxGeometry(0.66, 0.06, 0.05), M('#ff9ab8'), [0, 0.19, FRONT + 0.03]), mesh(new THREE.BoxGeometry(0.3, 0.2, 0.05), M('#ffd8e4'), [0, -0.3, FRONT + 0.05]), mesh(heartGeo(0.06, 0.02), M('#ff6a90'), [0, -0.3, FRONT + 0.08])),
  tutu: (c) => { const g = G(); for (let i = 0; i < 3; i++) g.add(mesh(cone(0.62 - i * 0.06, 0.24, 24, 1, true), M(c || '#ffb8d8', { side: THREE.DoubleSide, transparent: true, opacity: 0.92 }), [0, WAIST + 0.05 - i * 0.05, 0], [0, i, 0])); g.add(collar(0.42, 0.05, '#ff8ab0', WAIST + 0.14)); return g; },
  sailor: () => G(mesh(new THREE.BoxGeometry(0.72, 0.42, 0.04), M('#2a3a78'), [0, 0.12, -0.4], [0.15, 0, 0]), mesh(new THREE.BoxGeometry(0.72, 0.04, 0.05), M('#ffffff'), [0, 0.0, -0.42]), mirror((s) => mesh(new THREE.BoxGeometry(0.1, 0.42, 0.04), M('#2a3a78'), [s * 0.2, 0.15, FRONT - 0.02], [0, 0, s * 0.55])), mesh(cone(0.09, 0.22, 4), M('#e84848'), [0, NECK - 0.18, FRONT + 0.02], [Math.PI, 0, 0])),
  lei: () => { const g = G(), cols = ['#ff7aa8', '#ffd040', '#ffffff', '#ff9040', '#c080ff']; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; g.add(mesh(sph(0.075, 8, 6), M(cols[i % cols.length]), [Math.cos(a) * 0.36, NECK - 0.04 + (Math.sin(a) > 0 ? -Math.sin(a) * 0.12 : 0), Math.sin(a) * 0.36])); } return g; },
  poncho: (c) => { const g = G(mesh(cone(0.68, 0.6, 24, 1, true), M(c || '#e8a040', { side: THREE.DoubleSide }), [0, 0.0, 0])); ['#e84848', '#40a8a0', '#ffffff'].forEach((col, i) => g.add(mesh(cyl(0.52 + i * 0.05, 0.52 + i * 0.05, 0.05, 24, 1, true), M(col, { side: THREE.DoubleSide }), [0, -0.08 - i * 0.07, 0]))); for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; g.add(mesh(cyl(0.015, 0.015, 0.12, 4), M('#e84848'), [Math.cos(a) * 0.68, -0.36, Math.sin(a) * 0.68])); } return g; },
  bell: (c) => G(collar(0.33, 0.05, c || '#e84858'), mesh(sph(0.09, 12, 10), M('#ffd040', { emissive: '#a07000', emissiveIntensity: 0.25 }), [0, NECK - 0.1, FRONT + 0.02]), mesh(new THREE.BoxGeometry(0.12, 0.015, 0.02), M('#a07000'), [0, NECK - 0.1, FRONT + 0.1])),
  medal: () => G(mirror((s) => mesh(new THREE.BoxGeometry(0.08, 0.36, 0.02), M(s > 0 ? '#e84848' : '#4870e8'), [s * 0.08, NECK - 0.12, FRONT], [0, 0, s * 0.35])), mesh(cyl(0.11, 0.11, 0.035, 20), M('#ffd040', { emissive: '#c08000', emissiveIntensity: 0.35 }), [0, NECK - 0.36, FRONT + 0.03], [Math.PI / 2, 0, 0]), mesh(starGeo(0.06, 0.028, 0.02), M('#fff4c0'), [0, NECK - 0.36, FRONT + 0.06])),
  floatie: (c) => { const g = G(); for (let i = 0; i < 8; i++) g.add(mesh(tor(0.52, 0.13, Math.PI / 4 + 0.01), M(i % 2 ? '#ffffff' : c || '#ff5a6a'), [0, WAIST + 0.12, 0], [Math.PI / 2, 0, (i * Math.PI) / 4])); return g; },
  bearsuit: (c) => G(mesh(sph(0.3, 16, 12), M('#f4dcc0'), [0, -0.2, FRONT - 0.12], [0, 0, 0], [1, 1.25, 0.4]), collar(0.35, 0.07, c || '#b07848')),
  dinosuit: (c) => G(...[0, 1, 2, 3].map((i) => mesh(cone(0.1, 0.22, 6), M('#ffd860'), [0, 0.2 - i * 0.2, -0.4 - (i === 0 ? 0 : 0.02)], [-1.2, 0, 0])), mesh(sph(0.26, 14, 10), M('#e8f8c0'), [0, -0.2, FRONT - 0.1], [0, 0, 0], [1, 1.3, 0.35]), collar(0.34, 0.06, c || '#78c860')),
  royal: () => { const g = G(collar(0.36, 0.12, '#ffffff'), mesh(cyl(0.38, 0.66, 0.85, 24, 1, true, Math.PI * 0.3, Math.PI * 1.4), M('#c03050', { side: THREE.DoubleSide }), [0, -0.2, 0])); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; g.add(mesh(sph(0.025, 5, 4), M('#202028'), [Math.cos(a) * 0.42, NECK + 0.04, Math.sin(a) * 0.42])); } return g; },
  hanbok: (c) => G(mesh(new THREE.BoxGeometry(0.2, 0.5, 0.03), M('#ffffff'), [-0.12, 0.1, FRONT], [0, 0, -0.5]), mirror((s) => mesh(cap(0.05, 0.12), M(c || '#e84858'), [s * 0.08, -0.02, FRONT + 0.02], [0, 0, s * 0.8])), mesh(new THREE.BoxGeometry(0.07, 0.45, 0.02), M(c || '#e84858'), [0.04, -0.28, FRONT + 0.02], [0, 0, 0.1]), mesh(new THREE.BoxGeometry(0.07, 0.38, 0.02), M(c || '#e84858'), [-0.04, -0.25, FRONT + 0.02], [0, 0, -0.1])),
  flowerskirt: () => { const g = G(); const cols = ['#ffb0c8', '#ffe080', '#c8f0a8', '#b0e0ff', '#e0c8ff']; for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; g.add(mesh(sph(0.16, 10, 8), M(cols[i % 5]), [Math.cos(a) * 0.48, WAIST - 0.02, Math.sin(a) * 0.48], [0, -a, 0], [1, 0.6, 0.6])); g.add(mesh(sph(0.05, 6, 5), M('#ffd040'), [Math.cos(a) * 0.6, WAIST, Math.sin(a) * 0.6])); } return g; },
  armor: () => G(mesh(sph(0.42, 18, 12, 0, Math.PI, 0, Math.PI * 0.7), M('#c8ccd8', { emissive: '#303848', emissiveIntensity: 0.2 }), [0, 0.0, 0.02], [0, 0, 0], [1.05, 1.1, 1.1]), mesh(starGeo(0.1, 0.045, 0.03), M('#ffd040'), [0, 0.05, FRONT + 0.1]), mirror((s) => mesh(sph(0.2, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2), M('#c8ccd8'), [s * 0.42, NECK - 0.02, 0], [0, 0, -s * 0.4]))),
  starcape: () => { const g = G(mesh(cyl(0.38, 0.7, 0.95, 24, 1, true, Math.PI * 0.3, Math.PI * 1.4), M('#2a2a68', { side: THREE.DoubleSide, emissive: '#2a2a68', emissiveIntensity: 0.3 }), [0, -0.25, 0]), collar(0.34, 0.05, '#ffd040')); for (let i = 0; i < 10; i++) { const a = Math.PI * 0.4 + (i / 10) * Math.PI * 1.2, y = -0.6 + (i % 3) * 0.25, r = 0.5 + (0.12 - y * 0.25); g.add(mesh(starGeo(0.05, 0.022, 0.02), glowM('#ffe680', 0.9), [Math.sin(a) * r, y, Math.cos(a) * r], [0, a, 0])); } return g; },
};
const SLOT = { suit: ['chest', SUIT], hat: ['head', HATS], head: ['head', HEAD], facc: ['head', FACE], back: ['chest', BACK], tail: ['hips', TAIL], hair: ['head', HAIR], brow: ['head', BROW], eyes: ['head', EYES], mouth: ['head', MOUTH] };
export const PROC_HATS = new Set(Object.keys(HATS));

/** 머리 표면 (머리 뼈 기준): 얼굴 장식을 얼굴에 딱 붙이려고 실제 머리 모양을 재요 */
const surfCache = new Map();
function headSurface(model) {
  let head = null;
  model.traverse((o) => { if (!head && o.isSkinnedMesh && /_Head$/.test(o.name)) head = o; });
  if (!head) return null;
  const key = head.geometry.uuid;
  if (surfCache.has(key)) return surfCache.get(key);
  const sk = head.skeleton, bi = sk.bones.findIndex((b) => b.name === 'head');
  if (bi < 0) { surfCache.set(key, null); return null; }
  const mtx = new THREE.Matrix4().multiplyMatrices(sk.boneInverses[bi], head.bindMatrix);
  const geo = head.geometry.clone(); geo.applyMatrix4(mtx);
  // 머리카락(안으로 밀어 넣은 원래 머리)은 빼고 피부 삼각형에만 붙임
  const ht = head.geometry.userData.hairTri;
  if (ht) {
    const src = geo.index ? Array.from(geo.index.array) : [...Array(geo.attributes.position.count).keys()], idx = [];
    for (let i = 0; i < src.length; i += 3) if (!ht[i / 3]) idx.push(src[i], src[i + 1], src[i + 2]);
    geo.setIndex(idx);
  }
  const tmp = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const rc = new THREE.Raycaster(), o = new THREE.Vector3(), d = new THREE.Vector3(0, 0, -1);
  const memo = new Map();
  const fn = (x, y) => {
    const k = Math.round(x * 200) + ':' + Math.round(y * 200);
    if (memo.has(k)) return memo.get(k);
    o.set(x, y, 3); rc.set(o, d);
    const h = rc.intersectObject(tmp, false)[0];
    const r = h ? { z: h.point.z, n: h.face.normal.clone() } : null;
    memo.set(k, r); return r;
  };
  // 격자(0.01)마다 잰 높이를 부드럽게 이어 씀: 같은 자리는 늘 같은 높이 → 겹친 장식끼리 깜빡이지 않음
  const ST = 0.01, grid = new Map();
  const at = (i, j) => { const k = i + ':' + j; if (!grid.has(k)) grid.set(k, fn(i * ST, j * ST)); return grid.get(k); };
  const smooth = (x, y) => {
    const i = Math.floor(x / ST), j = Math.floor(y / ST), fx = x / ST - i, fy = y / ST - j;
    const c = [[at(i, j), (1 - fx) * (1 - fy)], [at(i + 1, j), fx * (1 - fy)], [at(i, j + 1), (1 - fx) * fy], [at(i + 1, j + 1), fx * fy]];
    let z = 0, w = 0; for (const [h, k] of c) if (h && h.z > FZ - 0.3) { z += h.z * k; w += k; }
    if (w > 0.2) return { z: z / w };
    // 피부 가장자리 밖: 가장 가까운 피부 높이를 이어 씀 (조금씩 뒤로)
    for (let r = 1; r <= 8; r++) {
      let best = null, bd = 1e9;
      for (let a = -r; a <= r; a++) for (const [ii, jj] of [[i + a, j - r], [i + a, j + r], [i - r, j + a], [i + r, j + a]]) { const h = at(ii, jj); if (h && h.z > FZ - 0.3) { const dd = (ii - x / ST) ** 2 + (jj - y / ST) ** 2; if (dd < bd) { bd = dd; best = h; } } }
      if (best) return { z: best.z - Math.sqrt(bd) * ST * 0.4 };
    }
    return null;
  };
  surfCache.set(key, smooth);
  return smooth;
}
/** 큰 삼각형을 잘게 쪼갬 (휘어서 붙일 때 가운데가 얼굴 속으로 파묻히지 않게) */
function subdivide(geo, maxLen = 0.018, iters = 4) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  let P = Array.from(g.attributes.position.array);
  for (let it = 0; it < iters; it++) {
    const out = []; let split = false;
    for (let i = 0; i < P.length; i += 9) {
      const a = P.slice(i, i + 3), b = P.slice(i + 3, i + 6), c = P.slice(i + 6, i + 9);
      const L = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]);
      if (Math.max(L(a, b), L(b, c), L(c, a)) <= maxLen) { out.push(...a, ...b, ...c); continue; }
      split = true;
      const m = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2, (u[2] + v[2]) / 2], ab = m(a, b), bc = m(b, c), ca = m(c, a);
      out.push(...a, ...ab, ...ca, ...ab, ...b, ...bc, ...ca, ...bc, ...c, ...ab, ...bc, ...ca);
    }
    P = out; if (!split) break;
  }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  return r;
}
/** 얼굴 장식(눈·눈썹·입)을 실제 얼굴 표면에 붙임: 장식의 점 하나하나를 얼굴 곡면 위로 옮겨서 휘어지게 (모서리가 뜨지 않게) */
function hugFace(obj, surf) {
  const bone = obj.parent;
  bone.updateMatrixWorld(true); obj.updateMatrixWorld(true);
  const toBone = new THREE.Matrix4().copy(bone.matrixWorld).invert();
  const v = new THREE.Vector3();
  const list = []; obj.traverse((m) => { if (m.isMesh) list.push([m, new THREE.Matrix4().multiplyMatrices(toBone, m.matrixWorld)]); }); // 장식 → 머리 뼈 기준 (바꾸기 전에 모두 재 둠)
  for (const [m, L] of list) {
    const g = subdivide(m.geometry.clone().applyMatrix4(L));
    const pos = g.attributes.position;
    g.computeBoundingBox(); const cz = (g.boundingBox.min.z + g.boundingBox.max.z) / 2;
    const layer = m.userData.face ? m.userData.face.dz * 1.6 : 0.008, lyr = Math.round(layer * 1000);
    let hit = 0;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const h = surf(v.x, v.y);
      if (!h || h.z < FZ - 0.3) continue;
      hit++;
      pos.setZ(i, h.z + 0.012 + layer + (v.z - cz) * 0.6);
    }
    if (!hit) { g.dispose(); continue; }
    pos.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
    m.geometry = g;
    // 장식 자리는 머리 뼈와 같게 (점이 이미 머리 뼈 기준으로 옮겨져 있음)
    const P = new THREE.Matrix4().copy(m.parent.matrixWorld).invert().multiply(bone.matrixWorld);
    P.decompose(m.position, m.quaternion, m.scale);
    m.updateMatrixWorld(true);
    if (m.material) { m.material.polygonOffset = true; m.material.polygonOffsetFactor = -2 - lyr; m.material.polygonOffsetUnits = -2 - lyr * 2; }
    m.renderOrder = 2 + lyr;
  }
}
/** 꾸미기를 모델 뼈에 붙임. 돌려주는 것: 움직이는 장식 목록 (날개·꼬리·둥실) */
// ───────── 테마 판 (열쇠 '원래~번호'): 색을 물들이고 작은 장식을 붙임 ─────────
export let THEMES = [];
export function setThemes(t) { if (Array.isArray(t)) THEMES = t; }
/** 열쇠 → [원래 열쇠, 테마 또는 모양 바꿈] */
export function splitKey(key) { if (!key || !String(key).includes('~')) return [key, null]; const [k, v] = String(key).split('~'); return [k, /^\d+$/.test(v) ? THEMES[+v] || null : v]; }
function decoMesh(d, c) {
  switch (d) {
    case 'flower': { const g = G(mesh(sph(0.3, 8, 6), M('#ffe060'), [0, 0, 0.05])); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.add(mesh(sph(0.32, 8, 6), M(c), [Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0], [0, 0, 0], [1, 1, 0.5])); } return g; }
    case 'leaf': return mesh(sph(0.5, 8, 6), M(c), [0, 0, 0], [0, 0, 0.6], [0.5, 1, 0.25]);
    case 'star': return mesh(starGeo(0.7, 0.3, 0.2), glowM(c === '#4a4aa8' ? '#ffe680' : c, 0.8));
    case 'gem': return mesh(new THREE.OctahedronGeometry(0.5), M(c, { emissive: c, emissiveIntensity: 0.6 }), [0, 0, 0], [0, 0, 0], [0.8, 1.2, 0.8]);
    case 'bubble': return mesh(sph(0.5, 12, 8), M('#c0f0ff', { transparent: true, opacity: 0.55, emissive: '#80d0ff', emissiveIntensity: 0.4 }));
    case 'heart': return mesh(heartGeo(0.55, 0.2), M(c === '#8a5a3a' ? '#ff7aa0' : c, { emissive: c, emissiveIntensity: 0.2 }));
    case 'snow': return G(...[0, 1, 2].map((i) => mesh(new THREE.BoxGeometry(1.1, 0.14, 0.1), glowM('#ffffff', 0.6), [0, 0, 0], [0, 0, (i * Math.PI) / 3])));
    default: return null;
  }
}
/** 테마 입히기: 재질 색을 테마 쪽으로 물들이고(검정 · 흰색 눈 같은 건 그대로), 위쪽에 장식 3개 */
export function applyTheme(obj, T, { recolor = true, deco = true, size = 1, tint = false } = {}) {
  if (!obj || !T) return obj;
  const tc = new THREE.Color(T.c), hsl = { h: 0, s: 0, l: 0 };
  let i = 0;
  obj.traverse((o) => {
    if (!o.isMesh) return;
    o.material = o.material.clone();
    if (!recolor || !o.material.color) return;
    o.material.color.getHSL(hsl);
    if (!tint && (hsl.l < 0.16 || (hsl.l > 0.93 && hsl.s < 0.2))) return;
    if (T.rb) o.material.color.setHSL((i++ * 0.14) % 1, 0.75, Math.max(0.55, hsl.l));
    else o.material.color.lerp(tc, tint ? 0.5 : 0.62);
    if (T.g && o.material.emissive) { o.material.emissive.copy(T.rb ? o.material.color : tc); o.material.emissiveIntensity = Math.max(o.material.emissiveIntensity || 0, 0.22); }
  });
  if (deco && T.d) {
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    if (!box.isEmpty()) {
      const sz = box.getSize(new THREE.Vector3()), k = Math.min(0.14, Math.max(0.06, Math.max(sz.x, sz.y) * 0.12)) * size;
      const pts = [[box.min.x + sz.x * 0.2, box.max.y - sz.y * 0.15, box.max.z], [box.max.x - sz.x * 0.2, box.max.y - sz.y * 0.3, box.max.z], [(box.min.x + box.max.x) / 2, box.max.y + k * 0.3, (box.min.z + box.max.z) / 2]];
      pts.forEach((p, j) => { const d = decoMesh(T.d, T.rb ? ['#ff7a9a', '#ffd060', '#70d0ff'][j] : T.c); if (!d) return; d.scale.setScalar(k); d.position.set(...p); d.rotation.z = (j - 1) * 0.4; d.traverse((o) => { if (o.isMesh) o.castShadow = true; }); obj.add(d); });
    }
  }
  return obj;
}
/** 눈 · 눈썹 · 입 모양 바꿈 */
function faceMod(slot, obj, mod) {
  if (slot === 'eyes') {
    if (mod === 'lash') obj.add(mirror((s) => G(...[-1, 0, 1].map((j) => flat(new THREE.PlaneGeometry(0.014, 0.06), flatM('#1e1a28'), s * EX + j * 0.035 + s * 0.04, FY + 0.09 - Math.abs(j) * 0.01, -s * (0.3 + j * 0.25), 1, 1, 0.01)))));
    if (mod === 'glint') obj.add(mirror((s) => G(flat(starGeo(0.028, 0.011, 0.004), glowM('#ffffff', 1), s * EX + 0.03, FY + 0.03, 0, 1, 1, 0.012), flat(starGeo(0.018, 0.007, 0.004), glowM('#fff4b0', 1), s * EX - 0.035, FY - 0.03, 0, 1, 1, 0.012))));
    if (mod === 'blush') obj.add(mirror((s) => flat(disc(0.06, 16), flatM('#ff9ab0', { transparent: true, opacity: 0.8 }), s * (EX + 0.09), FY - 0.12, 0, 1.3, 0.7, 0.004)));
  } else if (slot === 'brow') {
    for (const c of obj.children) { if (mod === 'thin') c.scale.y *= 0.55; if (mod === 'long') c.scale.x *= 1.35; }
    if (mod === 'up') obj.position.y += 0.04;
  } else if (slot === 'mouth') {
    if (mod === 'small' || mod === 'big') { const k = mod === 'small' ? 0.7 : 1.35; obj.scale.set(k, k, 1); obj.position.set(0, MOUTH_Y * (1 - k), 0); }
    if (mod === 'blush') obj.add(mirror((s) => flat(disc(0.06, 16), flatM('#ff9ab0', { transparent: true, opacity: 0.8 }), s * 0.3, MOUTH_Y + 0.1, 0, 1.3, 0.7, 0.004)));
  }
  return obj;
}
const MASCOTS = new Set(['bunnyhood', 'catcap', 'evbunny', 'bearhood', 'pandahood', 'foxhood', 'chickhood', 'dinohood', 'sheephood', 'pighood', 'unicornhood', 'pumpkin']);
/* ---------- 망토: 종류마다 모양이 다름 (가슴 뼈 기준, 등 뒤 = -z) ---------- */
/** 천 한 장: u 가로(0~1), v 세로(0 어깨 → 1 끝). hem(u) 끝자락 길이 더함, fold 주름 */
function sheet({ wT = 0.7, wB = 0.9, len = 1, flare = 0.2, wrap = 0.12, hem = () => 0, fold = 0.02, nf = 6, v0 = 0, v1 = 1, push = 0, su = 24, sv = 14 }) {
  const g = new THREE.PlaneGeometry(1, 1, su, sv), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, vv = 0.5 - p.getY(i), v = v0 + (v1 - v0) * vv;
    const w = wT + (wB - wT) * v, L = len + hem(u);
    const x = (u - 0.5) * w, y = -L * v;
    const side = (2 * u - 1) ** 2;
    const z = -flare * v ** 1.3 + wrap * side * (1 - v * 0.6) - Math.sin(u * Math.PI * nf) * fold * v - push;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}
const clothM = (c) => M(c, { side: THREE.DoubleSide });
const jag = (n, k, seed = 1) => (u) => { const f = (u * n) % 1, r = Math.abs(Math.sin(Math.floor(u * n) * 12.9898 * seed)) ; return (f < 0.5 ? f : 1 - f) * 2 * k * (0.6 + r * 0.8); };
const CAPE_DEF = {
  knight: (c = '#b02a34') => { const g = G();
    g.add(mesh(sheet({ wT: 0.74, wB: 1.0, len: 1.0, flare: 0.22, fold: 0.025 }), clothM(c)));
    g.add(mesh(sheet({ wT: 0.74, wB: 1.0, len: 1.0, flare: 0.22, fold: 0.025, v0: 0.9, v1: 1.005, push: 0.008, sv: 2 }), clothM('#e8c050')));
    for (const x of [-0.32, 0.32]) g.add(mesh(cyl(0.075, 0.075, 0.04, 16), M('#f0c850', { emissive: '#604010', emissiveIntensity: 0.3 }), [x, 0, 0.1], [Math.PI / 2, 0, 0]));
    g.add(mesh(starGeo(0.1, 0.045, 0.02), M('#f0c850'), [0, -0.45, -0.21], [0, Math.PI, 0]));
    return g; },
  barb: (c = '#7a4e2c') => { const g = G();
    g.add(mesh(sheet({ wT: 0.95, wB: 1.05, len: 0.6, flare: 0.26, fold: 0.03, nf: 4, hem: jag(7, 0.09, 1), su: 42 }), clothM(c)));
    for (let i = 0; i < 11; i++) { const a = (i / 10 - 0.5) * 2.4; g.add(mesh(sph(0.11, 10, 8), M('#ece0c4'), [Math.sin(a) * 0.4, 0.04 + Math.random() * 0.02, Math.cos(a) * 0.18 - 0.12], [0, 0, 0], [1, 0.85, 1])); }
    for (let i = 0; i < 5; i++) g.add(mesh(cone(0.035, 0.12, 6), M('#f4efe0'), [(i - 2) * 0.16, -0.06, 0.12 - Math.abs(i - 2) * 0.05], [Math.PI, 0, 0]));
    return g; },
  mage: (c = '#5a3aa8') => { const g = G();
    g.add(mesh(sheet({ wT: 0.6, wB: 1.25, len: 1.12, flare: 0.34, fold: 0.035, nf: 7 }), clothM(c)));
    g.add(mesh(sheet({ wT: 0.6, wB: 1.25, len: 1.12, flare: 0.34, fold: 0.035, nf: 7, v0: 0.93, v1: 1.005, push: 0.008, sv: 2 }), clothM('#ffd860')));
    // 높고 뾰족한 깃
    for (const sx of [-1, 1]) { const k = mesh(wingGeo([[0.22 * sx, 0.06], [0.16 * sx, 0.42], [0.02 * sx, 0.2]], 0.02), clothM('#3a2478'), [0.04 * sx, 0.02, -0.1], [-0.15, 0, 0], [1.2, 1.3, 1]); g.add(k); }
    for (const [x, y, r] of [[-0.2, -0.3, 0.07], [0.18, -0.48, 0.09], [-0.1, -0.72, 0.06], [0.25, -0.85, 0.05], [0.02, -0.98, 0.07], [-0.32, -0.62, 0.05]]) {
      const z = -0.34 * ((-y) / 1.12) ** 1.3 - 0.02;
      g.add(mesh(starGeo(r, r * 0.45, 0.012), glowM('#ffe070', 0.5), [x, y, z], [0, Math.PI, 0]));
    }
    return g; },
  rogue: (c = '#3c6a3c') => { const g = G();
    g.add(mesh(sheet({ wT: 0.7, wB: 0.88, len: 0.8, flare: 0.24, fold: 0.02, hem: (u) => -Math.abs(u - 0.5) * 0.25 }), clothM(c)));
    // 등에 늘어진 두건
    const hood = mesh(sph(0.26, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), clothM(c), [0, -0.02, -0.1], [-1.9, 0, 0], [1, 1.15, 0.75]); g.add(hood);
    g.add(mesh(cone(0.08, 0.28, 10), clothM(c), [0, -0.33, -0.25], [Math.PI + 0.25, 0, 0]));
    g.add(mesh(tor(0.06, 0.018), M('#c09040'), [0.2, -0.02, 0.14], [0, 0, 0]));
    return g; },
  dark: (c = '#2a2236') => { const g = G();
    g.add(mesh(sheet({ wT: 0.78, wB: 1.05, len: 0.92, flare: 0.24, fold: 0.03, hem: jag(9, 0.24, 3), su: 54 }), clothM(c)));
    for (const sx of [-1, 1]) { g.add(mesh(cone(0.07, 0.24, 6), M('#4a4058'), [0.36 * sx, 0.08, -0.02], [0, 0, -0.5 * sx])); g.add(mesh(cone(0.05, 0.17, 6), M('#4a4058'), [0.3 * sx, 0.12, -0.12], [-0.4, 0, -0.3 * sx])); }
    g.add(mesh(sph(0.06, 12, 10), glowM('#ff3048', 0.9), [0, 0.02, 0.15]));
    return g; },
  feather: (c = '#2fa59a') => { const g = G();
    const fg = new THREE.SphereGeometry(0.1, 10, 8); fg.scale(1, 2.2, 0.25);
    for (let r = 0; r < 5; r++) { const n = 5 + r, v = (r + 0.6) / 5.4, y = -0.95 * v, w = 0.6 + 0.4 * v;
      for (let i = 0; i < n; i++) { const u = n > 1 ? i / (n - 1) : 0.5, x = (u - 0.5) * w; const z = -0.22 * v ** 1.3 + 0.1 * (2 * u - 1) ** 2 * (1 - v * 0.6) - 0.01 * r;
        const col = new THREE.Color(c).offsetHSL((r % 2) * 0.05, 0, (i % 2) * 0.06 - r * 0.03);
        g.add(mesh(fg, clothM('#' + col.getHexString()), [x, y, z - 0.02], [0.2, 0, (u - 0.5) * 0.4])); } }
    g.add(mesh(sheet({ wT: 0.6, wB: 0.95, len: 0.95, flare: 0.22, wrap: 0.1, fold: 0 }), clothM(new THREE.Color(c).multiplyScalar(0.6).getStyle())));
    return g; },
  snow: (c = '#9cc8f0') => { const g = G();
    g.add(mesh(sheet({ wT: 0.9, wB: 1.1, len: 0.5, flare: 0.24, wrap: 0.2, fold: 0.015, hem: (u) => Math.cos((u - 0.5) * Math.PI) * 0.12 }), clothM(c)));
    for (let i = 0; i < 16; i++) { const u = i / 15, L = 0.5 + Math.cos((u - 0.5) * Math.PI) * 0.12; g.add(mesh(sph(0.055, 8, 6), M('#ffffff'), [(u - 0.5) * 1.1, -L, -0.24 + 0.2 * (2 * u - 1) ** 2 * 0.4 - 0.02])); }
    for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.4; g.add(mesh(sph(0.085, 10, 8), M('#ffffff'), [Math.sin(a) * 0.42, 0.03, Math.cos(a) * 0.17 - 0.1])); }
    const fl = G(); for (let k = 0; k < 3; k++) fl.add(mesh(new THREE.BoxGeometry(0.2, 0.025, 0.01), glowM('#ffffff', 0.4), [0, 0, 0], [0, 0, (k * Math.PI) / 3]));
    fl.position.set(0, -0.26, -0.15); g.add(fl);
    return g; },
};
export const PROC_CAPES = new Set(Object.keys(CAPE_DEF));
/** 망토 만들기: 가슴 뼈에 붙일 묶음 (위쪽 가운데가 회전축 → 걸을 때 펄럭) */
export function makeCape(key) {
  const fn = CAPE_DEF[key]; if (!fn) return null;
  const root = new THREE.Group(); root.name = 'ProcCape'; root.userData.procCape = true;
  const g = fn(); g.traverse((o) => { if (o.isMesh) { o.name = 'Cape_' + key; o.frustumCulled = false; o.material = o.material.clone(); o.userData.suitMat = o.material; } });
  root.add(g); root.position.set(0, 0.24, -0.29);
  root.userData.cape = { cur: 0 };
  return root;
}

export function attachCosmetics(model, look, mats) {
  const live = [];
  for (const slot of ['hair', 'brow', 'eyes', 'mouth', 'hat', 'head', 'facc', 'suit', 'back', 'tail']) {
    let key = look && look[slot], theme = null;
    [key, theme] = splitKey(key);
    // 눈동자 · 눈썹 색을 골랐는데 '기본'이면 색이 보이는 모양을 대신 씀
    if (slot === 'eyes' && look.ec && (!key || key === 'none')) key = 'round';
    if (slot === 'brow' && look.hc && (!key || key === 'none')) key = 'soft';
    const [bone, table] = SLOT[slot];
    const fn = key && table[key];
    if (!fn) continue;
    // 모자를 쓰면 정수리로 솟는 머리(똥머리 · 삐죽 · 바보털)는 모자 속으로
    if (slot === 'hair' && ['buns', 'spiky', 'ahoge'].includes(key) && look.hat && !['none', 'auto'].includes(look.hat)) continue;
    if (slot === 'hair' && MASCOTS.has(splitKey(look.hat)[0])) continue; // 탈을 쓰면 머리카락은 안에 쏙
    if (['brow', 'eyes', 'mouth', 'facc'].includes(slot) && MASCOTS.has(splitKey(look.hat)[0])) continue; // 얼굴 장식도 탈 속으로
    const b = model.getObjectByName(bone);
    if (!b) continue;
    const hc = look.hc || HAIR_COLOR, ec = look.ec || '#4a78d8';
    let obj = slot === 'hair' || slot === 'brow' ? fn(hc) : slot === 'eyes' ? fn(ec) : fn(look.acc);
    if (slot === 'hair') obj = G(hairCap(hc, key), obj);
    if (theme && typeof theme === 'string') faceMod(slot, obj, theme);
    else if (theme) applyTheme(obj, theme, { recolor: slot !== 'hair', size: slot === 'hair' ? 1.2 : 1 });
    if (slot === 'facc' && FACE_POS[key]) { obj.position.set(...FACE_POS[key].p); obj.rotation.set(...FACE_POS[key].r); }
    if (slot === 'hat' && HAT_FIT[key]) {
      const [kx, ky, py, dy] = HAT_FIT[key], wrap = new THREE.Group();
      obj.position.y -= py; wrap.add(obj); wrap.position.y = py + dy; wrap.scale.set(kx, ky, kx);
      b.add(wrap);
    } else b.add(obj);
    obj.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); mats.push(o.material); o.frustumCulled = false; } });
    if (slot === 'eyes' || slot === 'brow' || slot === 'mouth') { const surf = headSurface(model); if (surf) try { hugFace(obj, surf); } catch { /* 그대로 둠 */ } }
    if (obj.userData.flap || obj.userData.sway || obj.userData.bob || obj.userData.flick || obj.userData.spin) live.push(obj);
  }
  return live;
}

/** 매 프레임: 날개 퍼덕, 꼬리 살랑, 둥실 */
export function animCosmetics(live, t, moving) {
  if (!live) return;
  for (const o of live) {
    const u = o.userData;
    if (u.flap) { const k = Math.sin(t * (moving ? 11 : 4)) * (moving ? 0.35 : 0.15); u.flap.L.rotation.y = -u.flap.base - k; u.flap.R.rotation.y = u.flap.base + k; }
    if (u.sway) { u.sway.rotation.y = Math.sin(t * (moving ? 8 : 3)) * 0.35; u.sway.rotation.x = Math.sin(t * 2.3) * 0.08; }
    if (u.bob) o.position.y = Math.sin(t * 2.4) * 0.05;
    if (u.cape) { const want = moving ? 0.42 + Math.sin(t * 9) * 0.07 : 0.04 + Math.sin(t * 1.6) * 0.03; u.cape.cur += (want - u.cape.cur) * 0.12; o.rotation.x = u.cape.cur; }
    if (u.spin) u.spin.rotation.y = t * (moving ? 18 : 7);
    if (u.flick) u.flick.forEach((f, i) => { f.scale.y = 0.8 + Math.sin(t * 12 + i * 1.7) * 0.25; });
  }
}
