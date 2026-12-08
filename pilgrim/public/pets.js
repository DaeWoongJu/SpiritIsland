/* 별빛 순례자 — 귀여운 펫 (코드로 만든 동글동글 마스코트)
 * 큰 머리 · 큰 눈(반짝이 둘) · 볼터치 · 작은 몸. 앞쪽 = +x, 바닥 = y 0.
 * 몸 모양(동글 · 네발 · 식빵 · 말랑 · 달걀 · 물고기)과 귀 · 코 · 꼬리 · 무늬 · 소품을 섞어 펫마다 다르게 생겼어요.
 * 모두 이 게임을 위해 새로 만든 모양이에요. */
import * as THREE from 'three';
import { GRAD } from './assets.js';

const cache = new Map();
function M(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!cache.has(key)) cache.set(key, new THREE.MeshToonMaterial({ color, gradientMap: GRAD, ...o }));
  return cache.get(key);
}
const sph = (r) => new THREE.SphereGeometry(r, 22, 16);
const cone = (r, h) => new THREE.ConeGeometry(r, h, 14);
const cyl = (r1, r2, h) => new THREE.CylinderGeometry(r1, r2, h, 10);
const tor = (r, t, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 8, 20, arc);
const EYE = '#2a2036', BLUSH = '#ff9fb4', WHITE = '#ffffff', NOSE = '#4a3038';
const GLASS = { transparent: true, opacity: 0.55 };

/** 펫 모양표: c 몸 색, h 머리 색, b 배 색, body 몸 모양, 그 외 장식 */
const PETS = {
  // ── 처음부터 있던 친구들 ──
  shroom: { c: '#fff2e0', h: '#fff2e0', cap: ['#ff6a6a', '#ffffff'] },
  bunny: { c: '#ffffff', h: '#ffffff', panda: '#3a3442' },
  sprout: { c: '#8ad870', h: '#9ae080', b: '#d8f8b8', leaf: '#5cc050', flower: '#ffa0c8' },
  wolf: { c: '#e0a870', h: '#e8b47c', b: '#fff0dc', ears: 'point', spots: '#fff4e4', antler: '#c89060' },
  turtle: { c: '#90c870', h: '#a0d080', b: '#f0f8d0', crown: '#68b048' },
  hawk: { c: '#ffd860', h: '#ffd860', b: '#fff0b0', beak: '#ff9a40', tuft: true, wings: '#ffc840' },
  bat: { c: '#8a70b8', h: '#9a80c8', b: '#e8d8ff', ears: 'bat', wings: '#6a5098', fly: true },
  crab: { c: '#ff8060', h: '#ff9070', b: '#ffe0d0', claws: true, stalk: true },
  goblin: { c: '#7ad080', h: '#88dc8c', b: '#e0ffd0', ears: 'elf', horn1: '#fff0c0' },
  wraith: { c: '#eef4ff', h: '#eef4ff', ghost: true, fly: true, glow: '#b0c8ff' },
  lizard: { c: '#78d090', h: '#88dca0', b: '#fff0a8', horns: '#fff4d0', wings: '#58b070', tail: true },
  yeti: { c: '#ffffff', h: '#ffffff', face: '#b8dcff', fluff: true },
  starsp: { c: '#fff2a8', h: '#fff2a8', b: '#ffffff', star: '#ffd040', fly: true, glow: '#ffe080' },
  voidb: { c: '#c890ff', h: '#d0a0ff', b: '#f0e0ff', octo: true },
  imp: { c: '#ff7a7a', h: '#ff8a8a', b: '#ffe0d8', horns: '#fff0d0', tail: 'devil', wings: '#c04858' },
  goldbun: { c: '#ffe070', h: '#ffe680', b: '#fff8d8', ears: 'bunny', glow: '#fff0a0', shine: true },
  // ── 새 친구들 ──
  kitty: { body: 'loaf', c: '#ffe8d0', h: '#ffe8d0', b: '#ffffff', ears: 'cat', tail: 'cat', whisk: true, bow: '#ff6a9a' },
  blackcat: { body: 'quad', c: '#3a3446', h: '#40384e', ears: 'cat', earIn: '#ff9ab8', tail: 'cat', whisk: true, bell: '#ffd040', eyeC: '#ffd040' },
  tabby: { body: 'loaf', c: '#ffb060', h: '#ffb868', b: '#fff0dc', ears: 'cat', tail: 'cat', stripes: '#e08030', whisk: true },
  puppy: { body: 'quad', c: '#f4e0c0', h: '#f8e8cc', ears: 'floppy', earC: '#c08850', snout: '#ffffff', tail: 'puff', bell: '#ffd040', collar: '#ff5a6a' },
  shiba: { body: 'quad', c: '#f0a050', h: '#f4a858', b: '#fff4e4', ears: 'cat', earIn: '#fff4e4', snout: '#fff4e4', tail: 'curl', brows: '#fff4e4' },
  fox: { body: 'quad', c: '#ff8a40', h: '#ff9450', b: '#ffffff', ears: 'fox', earIn: '#3a2a2a', snout: '#ffffff', tail: 'fluff', tip: '#ffffff' },
  hamster: { body: 'loaf', c: '#ffc888', h: '#ffd098', b: '#ffffff', ears: 'round', earIn: '#ffb0c0', cheeks: '#fff4e8', seed: '#8a6040' },
  lopbun: { c: '#f4e4d4', h: '#f8ecdc', b: '#ffffff', ears: 'lop', earC: '#d8b8a0', tail: 'puff', carrot: true },
  bear: { c: '#b07850', h: '#b88058', b: '#f0d0a8', ears: 'round', earIn: '#f0d0a8', snout: '#f0d0a8', honey: true },
  pig: { body: 'quad', c: '#ffb8c8', h: '#ffc0d0', ears: 'pig', pig: '#ff98b0', tail: 'curl' },
  cow: { body: 'quad', c: '#ffffff', h: '#ffffff', ears: 'floppy', earC: '#ffffff', snout: '#ffc0c8', cowspot: '#3a3440', horns: '#fff0c0', bell: '#ffd040', collar: '#4a80d8' },
  chick: { body: 'egg', c: '#fff060', h: '#fff060', beak: '#ff9a30', tuft: true, wings: '#ffe040', shell: '#ffffff' },
  penguin: { body: 'egg', c: '#3a4060', h: '#3a4060', b: '#ffffff', face: '#ffffff', beak: '#ffa030', flip: '#3a4060', scarf: '#ff5a5a' },
  duck: { body: 'egg', c: '#ffffff', h: '#ffffff', bill: '#ffa030', wings: '#f0f0f0', tuft: true, hat: '#60b8ff' },
  owl: { body: 'egg', c: '#a08060', h: '#b08c68', b: '#f0dcc0', eye: 'owl', beak: '#ffb040', tufts: '#a08060', wings: '#8a6a50', fly: true },
  frog: { body: 'blob', c: '#7ad860', h: '#80e068', b: '#e8ffd0', eye: 'top', mouth: 'wide', crownFrog: '#ffd040' },
  slime: { body: 'blob', c: '#70c8ff', h: '#70c8ff', jelly: true, glow: '#a0e0ff', drip: true },
  mochi: { body: 'blob', c: '#fff8f4', h: '#fff8f4', mochi: '#ffb0c8', eye: 'happy' },
  axolotl: { body: 'quad', c: '#ffb8d0', h: '#ffc0d8', b: '#fff0f4', gills: '#ff70a0', tail: 'fin', mouth: 'wide' },
  seal: { body: 'loaf', c: '#e8eef8', h: '#f0f4fc', b: '#ffffff', snout: '#ffffff', whisk: true, flip: '#d8e0f0', ball: true },
  whale: { body: 'fish', c: '#60a8ff', h: '#68b0ff', b: '#e0f0ff', tail: 'whale', spout: '#a0e0ff', fly: true },
  goldfish: { body: 'fish', c: '#ff8040', h: '#ff8a48', b: '#fff0c0', tail: 'fin', finC: '#ffc080', bubbles: true, fly: true },
  jelly: { body: 'jelly', c: '#d8a0ff', h: '#e0b0ff', jelly: true, glow: '#e0c0ff', fly: true },
  bee: { body: 'egg', c: '#ffd040', h: '#ffd848', stripes: '#3a3040', antenna: '#3a3040', bwings: true, fly: true },
  ladybug: { body: 'loaf', c: '#3a3040', h: '#3a3440', face: '#ffe8d8', shellBug: '#ff4848', antenna: '#3a3040' },
  snail: { body: 'loaf', c: '#f0e0b0', h: '#f4e8c0', snailShell: '#d890d0', stalkEye: true },
  hedgehog: { body: 'loaf', c: '#a08068', h: '#f0dcc0', b: '#f8e8d0', spikes: '#8a6a50', apple: true, snout: '#f0dcc0' },
  raccoon: { body: 'quad', c: '#9a98a8', h: '#a8a6b4', b: '#ffffff', ears: 'round', earIn: '#ffffff', mask: '#3a3844', tail: 'ring', ringC: '#4a4858', snout: '#ffffff' },
  tiger: { c: '#ffb040', h: '#ffb848', b: '#ffffff', ears: 'round', earIn: '#ffffff', stripes: '#4a3030', snout: '#ffffff', tail: 'cat' },
  lion: { body: 'quad', c: '#ffd070', h: '#ffd878', snout: '#fff4d8', mane: '#ff9a40', tail: 'cat', tip: '#ff9a40', ears: 'round' },
  unicorn: { body: 'quad', c: '#ffffff', h: '#ffffff', uniHorn: '#ffd860', maneRb: true, tail: 'rbtail', ears: 'cat', earIn: '#ffc0d8', glow: '#fff0ff' },
  dino: { body: 'quad', c: '#90d870', h: '#98e078', b: '#fff0b0', backSpikes: '#ff9a50', tail: 'dino' },
  dragonp: { c: '#ffb0d8', h: '#ffb8dc', b: '#fff0f8', horns: '#fff4d0', wings: '#ff90c8', tail: true, fly: true, glow: '#ffd0e8' },
  sheep: { body: 'quad', c: '#ffffff', h: '#ffe8dc', wool: '#ffffff', ears: 'floppy', earC: '#ffe0d0', bell: '#ffd040', collar: '#60c0ff' },
  koala: { c: '#a8a8b8', h: '#b0b0c0', b: '#e8e8f0', ears: 'koala', earIn: '#ffffff', bigNose: '#3a3444', leafHold: true },
  capy: { body: 'loaf', c: '#b8885c', h: '#c09064', ears: 'tiny', snout: '#a87850', yuzu: '#ffb020' },
  otter: { body: 'loaf', c: '#9a7050', h: '#a07858', b: '#f0dcc0', ears: 'tiny', snout: '#f0dcc0', whisk: true, shellHold: true },
  cloud: { body: 'cloud', c: '#ffffff', h: '#ffffff', eye: 'happy', fly: true, rainbow: true },
  angel: { c: '#fff8f0', h: '#fff8f0', b: '#ffffff', ears: 'round', earIn: '#ffd8e0', halo: '#ffe060', awings: '#ffffff', fly: true, glow: '#fff8d0' },
  pumpkinp: { body: 'blob', c: '#ff9a30', h: '#ffa038', pumpkin: '#4a9a40', eye: 'happy' },
  moonbun: { c: '#e8e0ff', h: '#eee8ff', b: '#ffffff', ears: 'bunny', moon: '#ffe060', fly: true, glow: '#e0d8ff' },
  panda2: { body: 'loaf', c: '#ffffff', h: '#ffffff', panda: '#3a3442', bamboo: true },
  bird: { body: 'egg', c: '#80c8ff', h: '#88d0ff', b: '#ffffff', beak: '#ffb040', tuft: true, wings: '#60b0f0', fly: true },
};
/** 펫마다 다른 얼굴 · 몸집 · 걸음걸이 (eye 눈 모양 · iris 눈동자 색 · mouth 입 · nose 코 · sz 몸집 · hsc 머리 비율 · gait 걸음) */
const LOOK = {
  shroom: { eye: 'happy', mouth: 'open', sz: 0.95, hsc: [1, 0.95, 1.05], freckle: '#ffc8a0' },
  bunny: { eye: 'dot', mouth: 'teeth', nose: '#ff9ab0', gait: 'hop', hsc: [1, 1, 1.08] },
  sprout: { eye: 'sparkle', iris: '#40b040', mouth: 'smile', pot: '#d8865a', prick: '#f8ffe8', gait: 'hop', sz: 0.95 },
  wolf: { body: 'quad', eye: 'sparkle', iris: '#8a5a30', lash: 1, mouth: 'w', nose: NOSE, socks: '#8a5a38', sz: 1.05, hsc: [1.05, 1, 0.95] },
  turtle: { bsc: [1.15, 0.9, 1.15], eye: 'sleepy', mouth: 'smile', gait: 'slow', blush: '#ffb0a0', sz: 1.05 },
  hawk: { body: 'egg', eye: 'dot', gait: 'hop', sz: 0.85 },
  bat: { eye: 'gem', iris: '#ff6080', mouth: 'fang', sz: 0.9, hsc: [1, 0.9, 1.12] },
  crab: { eye: 'dot', mouth: 'open', gait: 'waddle', hsc: [0.95, 0.85, 1.15] },
  goblin: { bsc: [0.85, 1.2, 0.85], eye: 'gem', iris: '#ffb020', mouth: 'fang', freckle: '#5aa860', hsc: [1, 0.95, 1.1] },
  wraith: { eye: 'sleepy', mouth: 'o', blush: '#c8d8ff' },
  lizard: { eye: 'happy', mouth: 'fang', iris: '#40a060' },
  yeti: { bsc: [1.25, 1.15, 1.25], eye: 'happy', mouth: 'open', sz: 1.1 },
  starsp: { eye: 'star', mouth: 'smile', blush: '#ffe080' },
  voidb: { eye: 'sparkle', iris: '#a060ff', mouth: 'w', lash: 1 },
  imp: { bsc: [0.85, 1.15, 0.85], eye: 'wink', iris: '#ff4060', mouth: 'fang' },
  goldbun: { body: 'bean', eye: 'star', mouth: 'teeth', nose: '#ff9ab0', gait: 'hop' },
  kitty: { calico: ['#ffa040', '#6a4a3a'], eye: 'sparkle', iris: '#60b8ff', lash: 1, mouth: 'w', nose: 'heart', pads: '#ffb0c8', hsc: [0.98, 0.9, 1.12] },
  blackcat: { mouth: 'w', nose: 'heart', socks: '#ffffff', b: '#ffffff', pads: '#ff9ab8', hsc: [0.98, 0.9, 1.12] },
  tabby: { eye: 'happy', mouth: 'w', nose: 'heart', pads: '#ffb0c8', sz: 1.05, hsc: [1, 0.88, 1.15] },
  puppy: { eye: 'sparkle', iris: '#6a4020', mouth: 'tongue', patch: '#c08850', pads: '#4a3038', wag: 1 },
  shiba: { eye: 'happy', mouth: 'smile', nose: NOSE, wag: 1, hsc: [1, 0.95, 1.05] },
  fox: { eye: 'gem', iris: '#ffa020', mouth: 'fang', socks: '#3a2a2a', longSnout: 1, hsc: [1.08, 0.92, 0.95] },
  hamster: { bsc: [1.1, 0.9, 1.2], eye: 'dot', mouth: 'teeth', nose: '#ff9ab0', sz: 0.78, hsc: [1, 0.92, 1.12] },
  lopbun: { body: 'bean', eye: 'sleepy', mouth: 'teeth', nose: '#ff9ab0', gait: 'hop', sz: 0.95 },
  bear: { body: 'bean', bsc: [1.15, 1.15, 1.15], eye: 'button', mouth: 'smile', sz: 1.1, hsc: [1, 0.95, 1.06] },
  pig: { eye: 'happy', mouth: 'tongue', heartBelly: '#ff98b0', sz: 1.05, gait: 'hop' },
  cow: { bsc: [1.2, 1.05, 1.1], eye: 'sparkle', iris: '#6a4020', lash: 1, mouth: 'smile', noseRing: '#ffd040', sz: 1.12 },
  chick: { eye: 'dot', gait: 'hop', sz: 0.78, feet: '#ff9a30' },
  penguin: { bsc: [1, 1.15, 1], eye: 'sparkle', iris: '#3a80ff', gait: 'waddle', feet: '#ffa030', sz: 0.95 },
  duck: { bsc: [1.05, 1.05, 1], eye: 'dot', gait: 'waddle', feet: '#ffa030' },
  owl: { bsc: [1.1, 1.1, 1.1], eye: 'owl', iris: '#ffb020', sz: 0.95 },
  frog: { eye: 'top', mouth: 'wide', tongueOut: 1, gait: 'hop', blush: '#ff90a0' },
  slime: { eye: 'sparkle', iris: '#2080e0', mouth: 'open', blush: '#ff90c0' },
  mochi: { eye: 'happy', mouth: 'w', blush: '#ff8aa8', sz: 0.92 },
  axolotl: { eye: 'dot', mouth: 'smile', blush: '#ff6a9a', gait: 'waddle' },
  seal: { eye: 'dot', mouth: 'w', nose: NOSE, gait: 'waddle', sz: 1.05 },
  whale: { bsc: [1.3, 1, 1.1], eye: 'happy', mouth: 'smile', sz: 1.18 },
  goldfish: { eye: 'sparkle', iris: '#202020', mouth: 'o', sz: 0.9 },
  jelly: { eye: 'sleepy', mouth: 'o', blush: '#ff9ad8' },
  bee: { eye: 'sparkle', iris: '#4a3020', mouth: 'smile', stinger: '#3a3040', sz: 0.82 },
  ladybug: { eye: 'dot', mouth: 'smile', sz: 0.85, gait: 'waddle' },
  snail: { eye: 'sleepy', mouth: 'smile', gait: 'slow' },
  hedgehog: { eye: 'dot', mouth: 'smile', nose: NOSE, sz: 0.9 },
  raccoon: { eye: 'sparkle', iris: '#6a4020', mouth: 'fang', socks: '#3a3844' },
  tiger: { body: 'quad', bsc: [1.05, 1, 1.05], eye: 'gem', iris: '#60c060', mouth: 'w', nose: 'heart', pads: '#ffb0c8', sz: 1.08 },
  lion: { bsc: [1.15, 1.05, 1.1], eye: 'sparkle', iris: '#c08020', mouth: 'w', nose: '#a05a40', sz: 1.15, hsc: [1, 0.95, 1.05] },
  unicorn: { eye: 'sparkle', iris: '#a070f0', lash: 1, mouth: 'smile', socks: '#ffd8e8', gait: 'hop', sz: 1.1 },
  dino: { bsc: [1.2, 1.05, 1.05], eye: 'happy', mouth: 'open', sz: 1.08 },
  dragonp: { eye: 'sparkle', iris: '#ff50a0', lash: 1, mouth: 'fang' },
  sheep: { bsc: [1.15, 1, 1.15], eye: 'sleepy', mouth: 'w', sz: 1.05 },
  koala: { body: 'bean', eye: 'dot', mouth: 'smile', hsc: [0.95, 0.95, 1.1] },
  capy: { bsc: [1.3, 1.05, 1.15], hsc: [0.95, 0.85, 0.9], eye: 'sleepy', mouth: 'smile', gait: 'slow', sz: 1.12, blush: false },
  otter: { eye: 'sparkle', iris: '#4a3020', mouth: 'w', gait: 'waddle' },
  cloud: { eye: 'happy', mouth: 'open', blush: '#ffb0d0', sz: 1.05 },
  angel: { body: 'bean', eye: 'sparkle', iris: '#ffb020', lash: 1, mouth: 'smile' },
  pumpkinp: { eye: 'tri', mouth: 'jack', gait: 'hop', blush: false },
  moonbun: { body: 'bean', eye: 'sleepy', mouth: 'teeth', nose: '#ff9ab0' },
  panda2: { eye: 'dot', mouth: 'w', sz: 1.08, hsc: [1, 0.95, 1.08] },
  bird: { eye: 'sparkle', iris: '#2060c0', sz: 0.82, gait: 'hop', feet: '#ffb040' },
};
export const CUTE_PETS = Object.keys(PETS);

/** 별 · 하트 모양 (눈 · 장식) */
const shapeCache = new Map();
function shapeGeo(kind, r) {
  const key = kind + r; if (shapeCache.has(key)) return shapeCache.get(key);
  const s = new THREE.Shape();
  if (kind === 'star') for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; i ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(Math.cos(a) * q, Math.sin(a) * q); }
  else { s.moveTo(0, -r); s.bezierCurveTo(r * 0.2, -r * 0.5, r * 1.1, -r * 0.1, r * 0.9, r * 0.45); s.bezierCurveTo(r * 0.7, r * 1.0, r * 0.1, r * 0.9, 0, r * 0.45); s.bezierCurveTo(-r * 0.1, r * 0.9, -r * 0.7, r * 1.0, -r * 0.9, r * 0.45); s.bezierCurveTo(-r * 1.1, -r * 0.1, -r * 0.2, -r * 0.5, 0, -r); }
  const g = new THREE.ExtrudeGeometry(s, { depth: r * 0.3, bevelEnabled: true, bevelSize: r * 0.12, bevelThickness: r * 0.12, bevelSegments: 2 }).center();
  shapeCache.set(key, g); return g;
}

export function buildCutePet(k) {
  if (!PETS[k]) return null;
  const P = { ...PETS[k], ...(LOOK[k] || {}) };
  const inner = new THREE.Group(), wig = [];
  const add = (geo, color, p, s, parent = inner, o) => {
    const m = new THREE.Mesh(geo, M(color, o)); m.position.set(...p); if (s) m.scale.set(...s);
    m.castShadow = true; parent.add(m); if (markEye) eyes.push(m); return m;
  };
  let markEye = false; const eyes = [];
  const em = P.glow ? { emissive: P.glow, emissiveIntensity: 0.25 } : P.shine ? { emissive: '#ffd040', emissiveIntensity: 0.3 } : undefined;
  const jem = P.jelly ? { ...GLASS, opacity: 0.78, ...(em || {}) } : em;
  const B = P.body || 'round';
  // 몸 모양마다 머리 자리
  let HY = P.ghost ? 0.5 : 0.56, HX = 0.02, HS = 1, HR = 0.3;
  let hideHead = false;
  if (P.ghost) {
    add(sph(0.22), P.c, [0, 0.3, 0], [1, 1.1, 1], inner, em);
    const tail = add(cone(0.16, 0.3), P.c, [-0.08, 0.12, 0], null, inner, em); tail.rotation.z = Math.PI - 0.5; wig.push({ o: tail, ax: 'x', a: 0.25, f: 4 });
  } else if (P.octo) {
    add(sph(0.2), P.c, [0, 0.22, 0], [1, 0.8, 1]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, t = add(sph(0.065), P.c, [Math.cos(a) * 0.17, 0.07, Math.sin(a) * 0.17], [1, 1.6, 1]);
      wig.push({ o: t, ax: 'z', a: 0.35, f: 5, ph: i });
    }
  } else if (B === 'quad') { // 네발: 옆으로 긴 몸 + 짧은 다리 넷
    add(sph(0.2), P.c, [-0.08, 0.24, 0], [1.45, 0.88, 0.95], inner, em);
    if (P.b) add(sph(0.15), P.b, [-0.04, 0.19, 0], [1.4, 0.7, 0.85]);
    for (const lx of [0.08, -0.24]) for (const sd of [-1, 1]) { const l = add(sph(0.065), P.socks || P.c, [lx, 0.07, sd * 0.11], [1, 1.25, 1], inner, em); wig.push({ o: l, ax: 'z', a: 0.35 * (lx > 0 ? 1 : -1), f: 6, ph: sd }); }
    HY = 0.5; HX = 0.17; HS = 0.92;
  } else if (B === 'loaf') { // 식빵: 납작하게 엎드린 몸
    add(sph(0.24), P.c, [-0.06, 0.16, 0], [1.25, 0.68, 1.08], inner, em);
    if (P.b) add(sph(0.16), P.b, [0.06, 0.13, 0], [1, 0.6, 1]);
    for (const sd of [-1, 1]) add(sph(0.06), P.socks || P.b || P.c, [0.2, 0.05, sd * 0.12], [1.3, 0.6, 1]);
    HY = 0.42; HX = 0.12;
  } else if (B === 'egg') { // 달걀: 몸과 머리가 이어진 통통한 모양
    add(sph(0.25), P.c, [0, 0.28, 0], [1, 1.12, 1], inner, em);
    if (P.b) add(sph(0.2), P.b, [0.09, 0.24, 0], [0.75, 0.9, 0.9]);
    for (const sd of [-1, 1]) add(sph(0.06), P.beak || '#ffa040', [0.08, 0.03, sd * 0.1], [1.5, 0.5, 1]);
    HY = 0.6; HS = 0.9;
  } else if (B === 'blob' || B === 'cloud') { // 말랑: 머리가 곧 몸
    HY = 0.3; HS = 1.12; hideHead = B === 'cloud';
    if (B === 'cloud') for (const [x, y, z, r] of [[0, 0.32, 0, 0.3], [-0.12, 0.3, 0.2, 0.2], [-0.12, 0.3, -0.2, 0.2], [-0.25, 0.32, 0, 0.2], [0.05, 0.5, 0.1, 0.18], [-0.08, 0.5, -0.1, 0.18]]) add(sph(r), P.c, [x, y, z], null, inner, { emissive: '#ffffff', emissiveIntensity: 0.2 });
  } else if (B === 'fish') { // 물고기: 동동 떠다니는 머리 + 꼬리지느러미
    HY = 0.32; HS = 1.05;
  } else if (B === 'jelly') { // 해파리: 둥근 갓 + 하늘하늘 다리
    HY = 0.42;
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, t = add(cyl(0.02, 0.008, 0.3), P.c, [Math.cos(a) * 0.15, 0.18, Math.sin(a) * 0.15], null, inner, jem); wig.push({ o: t, ax: 'x', a: 0.3, f: 4, ph: i }); }
  } else { // 동글 (기본)
    add(sph(0.2), P.c, [0, 0.22, 0], [1, 0.95, 1], inner, em);
    if (P.b) add(sph(0.14), P.b, [0.1, 0.2, 0], [0.8, 0.85, 1]);
    const fk = B === 'bean' ? 1.3 : 1;
    if (!P.pot) for (const sd of [-1, 1]) add(sph(0.075 * fk), P.socks || P.panda || P.c, [0.08, 0.05, sd * 0.11 * fk], [1.3, 0.7, 1]);
    if (P.pot) { add(cyl(0.2, 0.15, 0.2), P.pot, [0, 0.1, 0]); const rim = add(tor(0.2, 0.035), P.pot, [0, 0.2, 0]); rim.rotation.x = Math.PI / 2; add(cyl(0.19, 0.19, 0.02), '#7a5030', [0, 0.195, 0]); }
    for (const sd of [-1, 1]) { const arm = add(sph(0.06), P.panda || P.c, [0.08, 0.26, sd * 0.19], [1, 1.3, 1]); wig.push({ o: arm, ax: 'x', a: 0.25 * sd, f: 3 }); }
  }
  // 큰 머리
  const head = new THREE.Group(); head.position.set(HX, HY, 0); const HSC = P.hsc || [1, 1, 1]; head.scale.set(HS * HSC[0], HS * HSC[1], HS * HSC[2]); inner.add(head);
  if (!hideHead) {
    const hs = B === 'blob' ? [1.05, 0.82, 1.1] : B === 'fish' ? [1.15, 0.9, 0.85] : B === 'jelly' ? [1, 0.75, 1] : [1, 0.92, 1.04];
    add(sph(HR), P.h, [0, 0, 0], hs, head, B === 'jelly' ? jem : P.jelly ? jem : em);
    if (B === 'blob' && P.b) add(sph(0.24), P.b, [0.1, -0.06, 0], [0.75, 0.6, 1], head);
  }
  // 얼굴 바탕 (판다 · 설인 · 펭귄 · 무당벌레)
  const ex = 0.25, ey = P.eye === 'top' ? 0.2 : 0.01, ez = 0.115;
  if (P.face) add(sph(0.2), P.face, [0.12, -0.01, 0], [0.8, 0.75, 1.1], head);
  if (P.mask) for (const sd of [-1, 1]) add(sph(0.1), P.mask, [0.2, 0.02, sd * 0.11], [0.6, 0.65, 1.2], head).rotation.x = sd * 0.3;
  const eyeK = P.eye || 'gem', mx = P.longSnout ? 0.36 : P.snout ? 0.315 : 0.292, my = P.snout ? -0.105 : -0.065;
  const lineC = '#5a3040';
  for (const sd of [-1, 1]) {
    if (P.panda) add(sph(0.085), P.panda, [ex - 0.03, ey + 0.005, sd * (ez + 0.01)], [0.5, 1.15, 0.95], head).rotation.x = sd * 0.35;
    if (P.patch && sd > 0) add(sph(0.09), P.patch, [ex - 0.035, ey + 0.02, sd * (ez + 0.01)], [0.45, 1, 1.05], head);
    if (eyeK === 'top') add(sph(0.09), P.h, [0.13, 0.22, sd * 0.13], null, head);
    if (eyeK === 'owl') add(sph(0.1), '#fff8e8', [ex - 0.03, ey + 0.01, sd * (ez + 0.01)], [0.45, 1, 1], head);
    const kind = eyeK === 'wink' ? (sd > 0 ? 'happy' : 'gem') : eyeK;
    markEye = !(eyeK === 'wink' && sd > 0);
    const exx = eyeK === 'top' ? 0.2 : ex, eyy = eyeK === 'top' ? 0.24 : ey, ezz = eyeK === 'top' ? sd * 0.13 : sd * ez;
    if (kind === 'happy') { const e = add(tor(0.045, 0.014, Math.PI), EYE, [ex + 0.03, ey - 0.01, sd * ez], null, head); e.rotation.y = Math.PI / 2; }
    else if (kind === 'sleepy') { const e = add(tor(0.042, 0.013, Math.PI), EYE, [ex + 0.03, ey + 0.01, sd * ez], null, head); e.rotation.set(0, Math.PI / 2, Math.PI); for (const dz of [-0.025, 0.025]) { const l = add(cyl(0.005, 0.005, 0.03), EYE, [ex + 0.032, ey - 0.03, sd * ez + dz], null, head); l.rotation.x = dz * 14; } }
    else if (kind === 'star' || kind === 'heart') { const e = add(shapeGeo(kind, 0.055), kind === 'star' ? '#ffd040' : '#ff5a8a', [ex + 0.025, ey, sd * ez], null, head, { emissive: kind === 'star' ? '#ffb000' : '#ff3070', emissiveIntensity: 0.45 }); e.rotation.y = Math.PI / 2; }
    else if (kind === 'tri') { const e = add(new THREE.ConeGeometry(0.06, 0.09, 3), '#3a2010', [ex + 0.06, ey + 0.02, sd * ez], [1, 1, 0.35], head, { emissive: '#ffb020', emissiveIntensity: 0.25 }); e.rotation.set(0, Math.PI / 2, 0); }
    else if (kind === 'dot') { add(sph(0.04), EYE, [ex + 0.012, ey, sd * ez], [0.6, 1.15, 1], head); add(sph(0.014), WHITE, [ex + 0.035, ey + 0.016, sd * ez - sd * 0.01], null, head, { emissive: WHITE, emissiveIntensity: 0.7 }); }
    else if (kind === 'button') { const e = add(cyl(0.05, 0.05, 0.02), EYE, [ex + 0.02, ey, sd * ez], null, head); e.rotation.z = Math.PI / 2; add(sph(0.016), WHITE, [ex + 0.035, ey + 0.02, sd * ez - sd * 0.015], null, head, { emissive: WHITE, emissiveIntensity: 0.7 }); }
    else { // gem · sparkle · owl · top
      const big = eyeK === 'owl' ? 1.25 : kind === 'sparkle' ? 1.22 : 1;
      add(sph(0.068 * big), P.eyeC || EYE, [exx, eyy, ezz], [0.55, 1.18, 1], head);
      if (P.eyeC) add(sph(0.04 * big), EYE, [exx + 0.02, eyy, ezz], [0.4, 1.3, 0.5], head);
      else if (P.iris) add(sph(0.05 * big), P.iris, [exx + 0.014, eyy - 0.022 * big, ezz], [0.45, 0.7, 0.85], head, { emissive: P.iris, emissiveIntensity: 0.2 });
      add(sph(0.026 * big), WHITE, [exx + 0.035, eyy + 0.032 * big, ezz - sd * 0.022], null, head, { emissive: WHITE, emissiveIntensity: 0.6 });
      add(sph(0.012 * big), WHITE, [exx + 0.04, eyy - 0.03 * big, ezz + sd * 0.02], null, head, { emissive: WHITE, emissiveIntensity: 0.6 });
      if (kind === 'sparkle') { const st = add(shapeGeo('star', 0.016), WHITE, [exx + 0.045, eyy + 0.005, ezz + sd * 0.025], null, head, { emissive: WHITE, emissiveIntensity: 0.8 }); st.rotation.y = Math.PI / 2; }
      if (P.lash) for (const [dy, dz, r] of [[0.07, 0.04, 0.7], [0.045, 0.06, 1.2]]) { const l = add(cone(0.012, 0.045), EYE, [exx, eyy + dy * big, ezz + sd * dz], null, head); l.rotation.x = sd * r; }
    }
    markEye = false;
    // 볼터치
    if (P.blush !== false) add(sph(0.05), P.blush || BLUSH, [0.225, -0.085, sd * 0.19], [0.35, 0.6, 1], head, { emissive: P.blush || '#ff7090', emissiveIntensity: 0.25 });
    if (P.freckle) for (const [dy, dz] of [[-0.06, 0.16], [-0.08, 0.2], [-0.05, 0.21]]) add(sph(0.012), P.freckle, [0.245, dy, sd * dz], [0.5, 1, 1], head);
    if (P.brows) add(sph(0.03), P.brows, [0.24, 0.12, sd * 0.1], [0.5, 0.6, 1], head);
  }
  const blink = ['happy', 'sleepy', 'star', 'heart', 'tri'].includes(eyeK) ? [] : eyes.filter((m) => m.material.color.getHexString() !== 'ffffff' || m.position.x > 0.2);
  for (const b of blink) b.userData.sy = b.scale.y;
  const bph = Math.random() * 4;
  // 코 · 주둥이 · 입
  const mouthAt = (x, y) => { for (const sd of [-1, 1]) add(sph(0.018), lineC, [x, y, sd * 0.018], [0.6, 0.8, 1], head); };
  const arc = (r, t, p, up) => { const m = add(tor(r, t, Math.PI), lineC, p, null, head); if (up) m.rotation.y = Math.PI / 2; else m.rotation.set(0, Math.PI / 2, Math.PI); return m; };
  const drawMouth = () => {
    const mk = P.mouth;
    if (mk === 'w' || mk === 'teeth') { for (const sd of [-1, 1]) arc(0.022, 0.008, [mx, my, sd * 0.022]); if (mk === 'teeth') for (const sd of [-1, 1]) add(new THREE.BoxGeometry(0.01, 0.03, 0.018), WHITE, [mx - 0.004, my - 0.03, sd * 0.011], null, head); }
    else if (mk === 'smile' || mk === 'tongue' || mk === 'fang') {
      arc(0.04, 0.009, [mx, my + 0.02, 0]);
      if (mk === 'tongue') add(sph(0.03), '#ff7a8a', [mx + 0.004, my - 0.028, 0.012], [0.4, 0.9, 0.8], head);
      if (mk === 'fang') { const f = add(cone(0.011, 0.028), WHITE, [mx + 0.002, my - 0.03, 0.022], null, head); f.rotation.x = Math.PI; }
    } else if (mk === 'open') { add(sph(0.04), '#a03050', [mx - 0.012, my - 0.005, 0], [0.3, 0.7, 1], head); add(sph(0.025), '#ff8090', [mx - 0.005, my - 0.02, 0], [0.3, 0.5, 1], head); }
    else if (mk === 'o') add(sph(0.022), lineC, [mx - 0.004, my - 0.005, 0], [0.4, 1.2, 1], head);
    else if (mk === 'jack') { const m = add(sph(0.07), '#3a2010', [mx + 0.025, my - 0.01, 0], [0.25, 0.4, 1], head, { emissive: '#ff9020', emissiveIntensity: 0.3 }); void m; for (const sd of [-1, 1]) add(new THREE.BoxGeometry(0.01, 0.025, 0.02), '#ffa040', [mx + 0.04, my + 0.005, sd * 0.03], null, head); }
    else if (mk === 'wide') { const m = add(tor(0.07, 0.012, Math.PI), lineC, [0.285, -0.06, 0], null, head); m.rotation.set(0, Math.PI / 2, Math.PI); if (P.tongueOut) { const t = add(sph(0.035), '#ff7a90', [0.3, -0.11, 0.02], [0.5, 1.4, 0.8], head); wig.push({ o: t, ax: 'z', a: 0.2, f: 3 }); } }
    else mouthAt(mx, my);
  };
  if (P.beak) { const bk = add(cone(0.05, 0.1), P.beak, [0.31, -0.05, 0], null, head); bk.rotation.z = -Math.PI / 2; }
  else if (P.bill) add(sph(0.08), P.bill, [0.31, -0.06, 0], [0.9, 0.32, 1.1], head);
  else if (P.pig) { const n = add(cyl(0.07, 0.07, 0.05), P.pig, [0.3, -0.05, 0], null, head); n.rotation.z = Math.PI / 2; for (const sd of [-1, 1]) add(sph(0.016), '#c05070', [0.326, -0.05, sd * 0.025], null, head); if (P.mouth) { const sv = my; void sv; arc(0.035, 0.008, [0.3, -0.12, 0]); if (P.mouth === 'tongue') add(sph(0.025), '#ff7a8a', [0.302, -0.15, 0.01], [0.4, 0.9, 0.8], head); } }
  else if (P.snout) {
    if (P.longSnout) { add(sph(0.1), P.snout, [0.28, -0.07, 0], [1.25, 0.55, 0.8], head); add(sph(0.03), NOSE, [0.4, -0.05, 0], [0.8, 0.7, 1.1], head); }
    else { add(sph(0.1), P.snout, [0.24, -0.07, 0], [0.75, 0.6, 1], head); add(sph(0.028), P.nose && P.nose !== 'heart' ? P.nose : NOSE, [0.315, -0.035, 0], [0.8, 0.7, 1.2], head); }
    drawMouth();
  }
  else if (P.bigNose) { add(sph(0.06), P.bigNose, [0.3, -0.04, 0], [0.7, 1.2, 0.9], head); if (P.mouth) { const keep = my; void keep; arc(0.03, 0.008, [0.272, -0.13, 0]); } else mouthAt(0.27, -0.12); }
  else {
    if (P.nose === 'heart') { const n = add(shapeGeo('heart', 0.022), '#ff8aa8', [0.3, -0.03, 0], null, head); n.rotation.set(Math.PI, Math.PI / 2, 0); }
    else if (P.nose) add(sph(0.022), P.nose, [0.3, -0.03, 0], [0.6, 0.7, 1.1], head);
    drawMouth();
  }
  if (P.noseRing) { const r = add(tor(0.03, 0.007), P.noseRing, [0.325, -0.1, 0], null, head, { emissive: P.noseRing, emissiveIntensity: 0.3 }); r.rotation.y = Math.PI / 2; }
  if (P.whisk) for (const sd of [-1, 1]) for (const dy of [-0.02, 0.02]) { const w = add(cyl(0.004, 0.004, 0.14), '#8a7a80', [0.27, -0.06 + dy, sd * 0.17], null, head); w.rotation.x = Math.PI / 2; w.rotation.z = dy * 6; }
  // 귀
  const ear = (geo, col, p, s, rot) => { const e = add(geo, col, p, s, head); if (rot) e.rotation.set(...rot); wig.push({ o: e, ax: 'x', a: 0.12 * Math.sign(p[2] || 1), f: 2.2, ph: p[2] }); return e; };
  if (P.panda) for (const sd of [-1, 1]) ear(sph(0.085), P.panda, [-0.02, 0.24, sd * 0.2], [0.6, 1, 1]);
  if (P.ears === 'point') for (const sd of [-1, 1]) ear(cone(0.07, 0.18), P.c, [-0.02, 0.27, sd * 0.2], [0.6, 1, 1], [sd * 0.5, 0, 0]);
  if (P.ears === 'bat') for (const sd of [-1, 1]) ear(cone(0.1, 0.26), P.c, [-0.02, 0.3, sd * 0.19], [0.4, 1, 1], [sd * 0.45, 0, 0]);
  if (P.ears === 'elf') for (const sd of [-1, 1]) ear(cone(0.06, 0.2), P.c, [0, 0.02, sd * 0.32], [0.6, 1, 1], [sd * 1.35, 0, 0]);
  if (P.ears === 'bunny') for (const sd of [-1, 1]) { ear(sph(0.075), P.c, [-0.04, 0.36, sd * 0.11], [0.6, 2.4, 0.9], [sd * 0.18, 0, 0]); add(sph(0.045), '#ffc0d0', [-0.005, 0.36, sd * 0.11], [0.4, 1.9, 0.6], head).rotation.x = sd * 0.18; }
  if (P.ears === 'cat' || P.ears === 'fox') {
    const big = P.ears === 'fox' ? 1.3 : 1;
    for (const sd of [-1, 1]) {
      ear(cone(0.09 * big, 0.17 * big), P.h, [-0.02, 0.25 + 0.02 * big, sd * 0.16], [0.55, 1, 1], [sd * 0.35, 0, 0]);
      add(cone(0.055 * big, 0.11 * big), P.earIn || '#ffb0c8', [0.01, 0.24 + 0.02 * big, sd * 0.155], [0.3, 1, 1], head).rotation.x = sd * 0.35;
    }
  }
  if (P.ears === 'round' || P.ears === 'koala') {
    const big = P.ears === 'koala' ? 1.6 : 1;
    for (const sd of [-1, 1]) { ear(sph(0.075 * big), P.h, [-0.04, 0.22 + 0.02 * big, sd * (0.18 + 0.04 * big)], [0.55, 1, 1]); add(sph(0.045 * big), P.earIn || '#ffd0d8', [-0.005, 0.22 + 0.02 * big, sd * (0.18 + 0.04 * big)], [0.3, 0.9, 0.9], head); }
  }
  if (P.ears === 'tiny') for (const sd of [-1, 1]) ear(sph(0.04), P.h, [-0.06, 0.24, sd * 0.16], [0.7, 0.8, 1]);
  if (P.ears === 'floppy') for (const sd of [-1, 1]) { const e = ear(sph(0.08), P.earC || P.c, [-0.03, 0.08, sd * 0.29], [0.55, 1.5, 0.6], [sd * 0.25, 0, 0]); e.rotation.z = 0.2; }
  if (P.ears === 'lop') for (const sd of [-1, 1]) ear(sph(0.08), P.earC || P.c, [-0.02, -0.04, sd * 0.3], [0.65, 2.1, 0.55], [sd * 0.12, 0, 0]);
  if (P.ears === 'pig') for (const sd of [-1, 1]) { const e = ear(cone(0.08, 0.13), P.h, [0.02, 0.26, sd * 0.17], [0.4, 1, 1], [sd * 0.5, 0, 0]); e.rotation.z = -0.5; }
  // 종류별 장식
  if (P.cap) {
    add(sph(0.36), P.cap[0], [-0.02, 0.13, 0], [1, 0.62, 1.05], head);
    for (const [x, y, z, r] of [[0.12, 0.3, 0.12, 0.06], [-0.1, 0.33, -0.1, 0.07], [0.05, 0.35, -0.16, 0.045], [-0.12, 0.27, 0.2, 0.05], [0.24, 0.22, -0.08, 0.05]]) add(sph(r), P.cap[1], [x, y, z], [1, 0.5, 1], head);
  }
  if (P.leaf) {
    add(cyl(0.015, 0.02, 0.12), P.leaf, [0, 0.31, 0], null, head);
    for (const sd of [-1, 1]) { const l = add(sph(0.07), P.leaf, [0, 0.38, sd * 0.07], [0.5, 0.25, 1], head); l.rotation.x = sd * 0.5; wig.push({ o: l, ax: 'x', a: 0.18 * sd, f: 3 }); }
    add(sph(0.04), P.flower, [0.06, 0.24, -0.15], null, head);
  }
  if (P.calico) { add(sph(0.11), P.calico[0], [-0.04, 0.2, -0.14], [1, 0.55, 1], head); add(sph(0.09), P.calico[1], [-0.1, 0.16, 0.16], [1, 0.55, 1], head); add(sph(0.12), P.calico[0], [-0.2, 0.3, 0.05], [1, 0.4, 1]); add(sph(0.08), P.calico[1], [-0.05, 0.3, -0.12], [1, 0.4, 1]); }
  if (P.spots) for (const [x, y, z] of [[-0.12, 0.17, 0.15], [-0.18, 0.06, -0.15], [-0.05, 0.24, -0.08]]) add(sph(0.035), P.spots, [x, y, z], [1, 0.5, 1], head);
  if (P.antler) for (const sd of [-1, 1]) add(sph(0.035), P.antler, [0.02, 0.29, sd * 0.09], [1, 1.5, 1], head);
  if (P.crown) for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, l = add(sph(0.07), P.crown, [Math.cos(a) * 0.14 - 0.03, 0.25, Math.sin(a) * 0.14], [0.6, 0.3, 1], head); l.rotation.y = -a; l.rotation.z = 0.5; }
  if (P.tuft) for (const sd of [-1, 0, 1]) { const t = add(cone(0.025, 0.12), P.c, [0, 0.31, sd * 0.03], null, head); t.rotation.x = sd * 0.4; }
  if (P.tufts) for (const sd of [-1, 1]) { const t = add(cone(0.05, 0.14), P.tufts, [-0.02, 0.26, sd * 0.18], null, head); t.rotation.x = sd * 0.5; }
  if (P.claws) for (const sd of [-1, 1]) { const c = add(sph(0.09), P.c, [0.12, 0.25, sd * 0.29], [1.2, 0.9, 0.7]); add(sph(0.05), P.b, [0.22, 0.3, sd * 0.29], [1, 0.6, 0.6]); wig.push({ o: c, ax: 'z', a: 0.3, f: 4, ph: sd }); }
  if (P.stalk) for (const sd of [-1, 1]) add(cyl(0.02, 0.02, 0.1), P.c, [0.1, 0.27, sd * 0.1], null, head);
  if (P.horn1) add(cone(0.045, 0.13), P.horn1, [0.02, 0.31, 0], null, head);
  if (P.horns) for (const sd of [-1, 1]) { const h = add(cone(0.04, 0.13), P.horns, [-0.01, 0.28, sd * 0.13], null, head); h.rotation.x = sd * 0.35; }
  if (P.fluff) for (const [x, y, z] of [[0, 0.27, 0], [-0.08, 0.25, 0.13], [-0.08, 0.25, -0.13], [-0.18, 0.1, 0.18], [-0.18, 0.1, -0.18]]) add(sph(0.1), P.c, [x, y, z], null, head);
  if (P.star) {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? 0.05 : 0.11; i ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(Math.cos(a) * q, Math.sin(a) * q); }
    const sg = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 }).center();
    const st = add(sg, P.star, [0, 0.38, 0], null, head, { emissive: P.star, emissiveIntensity: 0.5 }); st.rotation.y = Math.PI / 2;
    wig.push({ o: st, ax: 'z', a: 0.3, f: 2 });
  }
  if (P.moon) { const m = add(tor(0.08, 0.03, Math.PI * 1.3), P.moon, [-0.02, 0.4, 0], null, head, { emissive: P.moon, emissiveIntensity: 0.5 }); m.rotation.set(0, Math.PI / 2, 0.6); wig.push({ o: m, ax: 'z', a: 0.2, f: 1.5, base: 0.6 }); }
  // 무늬
  if (P.stripes) {
    for (const z of [-0.07, 0, 0.07]) add(sph(0.05), P.stripes, [-0.02, 0.27, z], [1.2, 0.25, 0.4], head);
    const bx = B === 'quad' ? -0.08 : B === 'loaf' ? -0.06 : 0, by = B === 'loaf' ? 0.16 : B === 'egg' ? 0.28 : 0.24, br = B === 'egg' ? 0.252 : B === 'loaf' ? 0.2 : 0.202;
    for (const dx of B === 'egg' ? [-0.1, 0.02, 0.14] : [-0.12, 0, 0.1]) { const st = add(tor(br, 0.022), P.stripes, [bx + (B === 'egg' ? 0 : dx), by + (B === 'egg' ? dx : 0), 0], B === 'egg' ? [1, 1, 1] : [0.88, 0.92, 1]); if (B === 'egg') st.rotation.x = Math.PI / 2; else st.rotation.y = Math.PI / 2; }
  }
  if (P.cowspot) { for (const [x, y, z, r] of [[-0.18, 0.3, 0.1, 0.07], [0.0, 0.28, -0.14, 0.06], [-0.28, 0.22, -0.08, 0.05]]) add(sph(r), P.cowspot, [x, y, z], [1, 0.4, 1]); add(sph(0.06), P.cowspot, [-0.05, 0.22, 0.15], [1, 0.6, 0.4], head); }
  if (P.mane) for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; add(sph(0.1), P.mane, [-0.06, Math.sin(a) * 0.29, Math.cos(a) * 0.3], [0.8, 1, 1], head); }
  if (P.maneRb) ['#ff9ab8', '#ffd060', '#90e0a0', '#80c8ff', '#c0a0ff'].forEach((c, i) => add(sph(0.065), c, [-0.12 - i * 0.03, 0.28 - i * 0.07, 0], [1, 0.8, 0.8], head));
  if (P.uniHorn) { const h = add(cone(0.04, 0.2), P.uniHorn, [0.12, 0.3, 0], null, head, { emissive: P.uniHorn, emissiveIntensity: 0.4 }); h.rotation.z = -0.35; }
  if (P.wool) {
    for (const [x, y, z] of [[0, 0.26, 0], [-0.1, 0.24, 0.12], [-0.1, 0.24, -0.12], [0.06, 0.22, 0.12], [0.06, 0.22, -0.12]]) add(sph(0.09), P.wool, [x, y, z], null, head);
    for (const [x, z] of [[-0.25, 0], [-0.12, 0.12], [-0.12, -0.12], [0, 0.1], [0, -0.1], [-0.3, 0.1], [-0.3, -0.1]]) add(sph(0.12), P.wool, [x - 0.02, 0.3, z]);
  }
  if (P.gills) for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) { const g = add(sph(0.045), P.gills, [-0.06, 0.05 + i * 0.08, sd * 0.3], [0.6, 0.6, 1.8], head); g.rotation.x = sd * (0.5 - i * 0.4); wig.push({ o: g, ax: 'y', a: 0.25, f: 3, ph: i }); }
  if (P.backSpikes) for (let i = 0; i < 4; i++) add(cone(0.045, 0.1), P.backSpikes, [0.02 - i * 0.12, 0.42 - Math.abs(i - 1.2) * 0.04, 0]);
  if (P.spikes) {
    add(sph(0.25), P.spikes, [-0.2, 0.22, 0], [1.1, 0.78, 1.05]); // 가시 덮인 등
    const up = new THREE.Vector3(0, 1, 0), R = [0.275, 0.195, 0.26];
    for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) { // 등 겉면에서 밖으로 뻗은 가시
      const th = 0.35 + r * 0.38, ph = (i / 5 - 0.5) * 2.4 + (r % 2) * 0.2;
      const d = new THREE.Vector3(-Math.sin(th) * Math.cos(ph) - 0.1, Math.cos(th) * 0.9 + 0.25, Math.sin(th) * Math.sin(ph)).normalize();
      const sp = add(cone(0.05, 0.16), P.spikes, [-0.2 + d.x * R[0], 0.22 + d.y * R[1], d.z * R[2]]);
      sp.quaternion.setFromUnitVectors(up, d);
    }
    for (const z of [-0.12, 0, 0.12]) { const s = add(cone(0.045, 0.14), P.spikes, [-0.14, 0.2, z], null, head); s.rotation.z = 0.9; s.rotation.x = z * 3; }
  }
  if (P.snailShell) { add(tor(0.13, 0.085), P.snailShell, [-0.3, 0.36, 0], null); add(tor(0.06, 0.05), '#f0b0e8', [-0.3, 0.36, 0], [1, 1, 1.4]); add(sph(0.04), '#ffe0f0', [-0.3, 0.36, 0], [1, 1, 2.6]); }
  if (P.stalkEye) for (const sd of [-1, 1]) { add(cyl(0.015, 0.015, 0.1), P.h, [0.08, 0.3, sd * 0.08], null, head); add(sph(0.025), P.h, [0.08, 0.36, sd * 0.08], null, head); }
  if (P.shellBug) {
    add(sph(0.27), P.shellBug, [-0.16, 0.22, 0], [1.15, 0.8, 1.02]);
    add(cyl(0.008, 0.008, 0.02), '#2a2030', [-0.16, 0.44, 0], [1, 1, 1]);
    const ln = add(sph(0.27), '#2a2030', [-0.16, 0.222, 0], [1.16, 0.81, 0.04]); void ln;
    for (const [x, y, z] of [[-0.05, 0.36, 0.13], [-0.05, 0.36, -0.13], [-0.25, 0.38, 0.12], [-0.25, 0.38, -0.12], [-0.38, 0.26, 0.14], [-0.38, 0.26, -0.14], [-0.15, 0.24, 0.27], [-0.15, 0.24, -0.27]]) add(sph(0.045), '#2a2030', [x, y, z], [1, 1, 1]);
  }
  if (P.antenna) for (const sd of [-1, 1]) { const a = add(cyl(0.01, 0.01, 0.16), P.antenna, [0.02, 0.33, sd * 0.07], null, head); a.rotation.x = sd * 0.35; add(sph(0.03), P.antenna, [0.02, 0.41, sd * 0.1], null, head); }
  if (P.cheeks) for (const sd of [-1, 1]) add(sph(0.09), P.cheeks, [0.14, -0.1, sd * 0.18], [0.9, 0.8, 1], head);
  if (P.mochi) { add(sph(0.05), '#ffffff', [-0.02, 0.27, 0], [1, 0.5, 1], head); add(sph(0.06), P.mochi, [-0.02, 0.3, 0], [1, 0.5, 1], head); add(sph(0.07), '#90d070', [-0.02, 0.33, 0], [1, 0.4, 1], head); }
  if (P.crownFrog) for (let i = 0; i < 3; i++) add(cone(0.03, 0.08), P.crownFrog, [0, 0.27, (i - 1) * 0.06], null, head, { emissive: P.crownFrog, emissiveIntensity: 0.3 });
  if (P.drip) for (const [x, z] of [[0.1, 0.25], [-0.15, -0.22]]) add(sph(0.04), P.c, [x, -0.17, z], [1, 1.5, 1], head, jem);
  if (P.pumpkin) { for (const a of [1.75, 2.4, -1.75, -2.4, Math.PI]) add(sph(0.3), '#e88420', [0, 0, 0], [1.02, 0.94, 0.14], head).rotation.y = a; add(cyl(0.025, 0.03, 0.1), P.pumpkin, [0, 0.29, 0], null, head); add(sph(0.06), P.pumpkin, [0.03, 0.3, 0.05], [1, 0.3, 0.6], head); }
  if (P.halo) { const h = add(tor(0.13, 0.02), P.halo, [0, 0.42, 0], null, head, { emissive: P.halo, emissiveIntensity: 0.8 }); h.rotation.x = Math.PI / 2; wig.push({ o: h, ax: 'z', a: 0.12, f: 1.5, base: 0 }); }
  if (P.rainbow) ['#ff8a9a', '#ffd060', '#90e080', '#80c0ff'].forEach((c, i) => { const r = add(tor(0.2 - i * 0.03, 0.016, Math.PI), c, [-0.3, 0.3, 0], null); r.rotation.y = Math.PI / 2; });
  if (P.spout) for (const [y, z, r] of [[0.38, 0, 0.04], [0.45, 0.04, 0.03], [0.45, -0.04, 0.03]]) { const d = add(sph(r), P.spout, [-0.05, y, z], null, head, GLASS); wig.push({ o: d, ax: 'y', a: 0.5, f: 4 }); }
  if (P.bubbles) for (const [x, y, z] of [[0.3, 0.2, 0.1], [0.38, 0.32, 0.05]]) add(sph(0.03), '#e0f8ff', [x, y, z], null, head, GLASS);
  // 소품
  if (P.bow) { const bw = new THREE.Group(); bw.position.set(-0.02, 0.26, -0.14); bw.rotation.x = -0.5; head.add(bw); for (const sd of [-1, 1]) add(cone(0.05, 0.1), P.bow, [0, 0, sd * 0.05], null, bw).rotation.x = -sd * Math.PI / 2; add(sph(0.025), P.bow, [0, 0, 0], null, bw); }
  if (P.collar) { const c = add(tor(0.13, 0.02), P.collar, B === 'quad' ? [0.12, 0.33, 0] : [0.04, 0.36, 0], null); c.rotation.y = Math.PI / 2; c.rotation.z = B === 'quad' ? 0.6 : 0; }
  if (P.bell) add(sph(0.035), P.bell, B === 'quad' ? [0.22, 0.27, 0] : [0.18, 0.3, 0], null, inner, { emissive: P.bell, emissiveIntensity: 0.3 });
  if (P.scarf) { add(tor(0.17, 0.035), P.scarf, [0, 0.47, 0], null).rotation.x = Math.PI / 2; const tl = add(sph(0.05), P.scarf, [0.05, 0.38, 0.15], [0.6, 1.6, 0.6]); wig.push({ o: tl, ax: 'x', a: 0.2, f: 3 }); }
  if (P.hat) { add(cyl(0.12, 0.13, 0.04), P.hat, [0, 0.27, 0], null, head); add(sph(0.1), P.hat, [-0.01, 0.3, 0], [1, 0.6, 1], head); add(sph(0.04), '#ffffff', [-0.01, 0.36, 0], null, head); }
  if (P.yuzu) { add(sph(0.09), P.yuzu, [-0.01, 0.31, 0], [1, 0.85, 1], head); add(sph(0.03), '#60b040', [-0.01, 0.39, 0.02], [1, 0.4, 1.4], head); }
  if (P.seed) add(sph(0.05), P.seed, [0.2, 0.12, 0], [0.6, 1, 0.8]);
  if (P.carrot) { const c = add(cone(0.04, 0.14), '#ff8a30', [0.2, 0.27, 0.12]); c.rotation.z = 0.8; add(sph(0.03), '#60c050', [0.14, 0.31, 0.12], [1, 1.4, 1]); }
  if (P.honey) { add(cyl(0.07, 0.06, 0.1), '#ffc040', [0.2, 0.26, 0.12], null, inner, { emissive: '#ffa020', emissiveIntensity: 0.2 }); add(cyl(0.075, 0.075, 0.025), '#ff6a6a', [0.2, 0.32, 0.12]); }
  if (P.apple) { add(sph(0.06), '#ff4a4a', [-0.2, 0.42, 0.05]); add(sph(0.02), '#60b040', [-0.2, 0.48, 0.05], [1, 0.5, 1.6]); }
  if (P.ball) { add(sph(0.08), '#ff6a6a', [0.04, 0.4, 0], null, head).position.set(0, 0.34, 0); add(sph(0.081), '#ffffff', [0, 0.34, 0], [1, 0.3, 1], head); }
  if (P.leafHold) { const l = add(sph(0.08), '#70c060', [0.2, 0.3, 0.1], [0.4, 1.2, 0.8]); l.rotation.x = 0.4; }
  if (P.shellHold) add(sph(0.06), '#ffd0e0', [0.22, 0.24, 0], [0.6, 1, 1]);
  if (P.bamboo) { add(cyl(0.025, 0.025, 0.36), '#70c060', [0.2, 0.25, 0.14]).rotation.x = 0.3; add(sph(0.05), '#90e070', [0.2, 0.43, 0.2], [0.4, 0.4, 1.4]); }
  if (P.shell) add(sph(0.26), P.shell, [0, 0.1, 0], [1.02, 0.5, 1.02]).position.y = 0.1;
  if (P.flip) for (const sd of [-1, 1]) { const f = add(sph(0.08), P.flip, [0, B === 'egg' ? 0.3 : 0.12, sd * 0.24], [0.5, 1.3, 0.4]); f.rotation.x = sd * 0.5; wig.push({ o: f, ax: 'x', a: 0.3 * sd, f: 5, base: sd * 0.5 }); }
  if (P.wings) for (const sd of [-1, 1]) {
    const w = add(sph(0.12), P.wings, [-0.1, B === 'egg' ? 0.3 : 0.32, sd * (B === 'egg' ? 0.25 : 0.2)], [0.8, 0.35, 1.3]); w.rotation.x = sd * 0.5;
    wig.push({ o: w, ax: 'x', a: 0.5 * sd, f: P.fly ? 12 : 6, base: sd * 0.5 });
  }
  if (P.bwings) for (const sd of [-1, 1]) { const w = add(sph(0.12), '#e8f8ff', [-0.12, 0.52, sd * 0.13], [0.6, 0.2, 1.2], inner, GLASS); w.rotation.x = sd * 0.7; wig.push({ o: w, ax: 'x', a: 0.5 * sd, f: 16, base: sd * 0.7 }); }
  if (P.awings) for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) { const w = add(sph(0.08 - i * 0.012), P.awings, [-0.16, 0.32 + i * 0.05, sd * (0.18 + i * 0.07)], [0.4, 0.5, 1.2], inner, { emissive: '#ffffff', emissiveIntensity: 0.3 }); wig.push({ o: w, ax: 'x', a: 0.3 * sd, f: 6, ph: i }); }
  // 발바닥 젤리 · 배 무늬 · 침 · 발 · 가시 점
  if (P.pads) {
    const pts = B === 'loaf' ? [0.275, 0.05, 0.12] : B === 'quad' ? [0.14, 0.045, 0.11] : [0.17, 0.05, 0.11];
    for (const sd of [-1, 1]) { add(sph(0.026), P.pads, [pts[0], pts[1], sd * pts[2]], [0.3, 0.7, 0.9]); for (const dz of [-0.022, 0, 0.022]) add(sph(0.01), P.pads, [pts[0] - 0.004, pts[1] + 0.03, sd * pts[2] + dz], [0.4, 0.8, 0.8]); }
  }
  if (P.heartBelly) { const hb = add(shapeGeo('heart', 0.06), P.heartBelly, B === 'quad' ? [0.1, 0.2, 0] : [0.2, 0.2, 0]); hb.rotation.y = Math.PI / 2; }
  if (P.stinger) { const st = add(cone(0.035, 0.09), P.stinger, [-0.27, 0.22, 0]); st.rotation.z = Math.PI / 2; }
  if (P.feet) for (const sd of [-1, 1]) { const f = add(sph(0.055), P.feet, [0.1, 0.02, sd * 0.1], [1.5, 0.35, 1.1]); void f; }
  if (P.prick) { for (const [x, y, z] of [[0.15, 0.15, 0.2], [0.05, 0.27, -0.12], [-0.1, 0.24, 0.18], [0.22, 0.05, -0.18], [-0.05, 0.1, -0.27], [0.1, 0.2, -0.24]]) add(sph(0.013), P.prick, [x, y, z], null, head); for (const [x, y, z] of [[0.15, 0.28, 0.12], [0.18, 0.22, -0.1], [-0.05, 0.3, 0.14], [0.05, 0.36, -0.12]]) add(sph(0.012), P.prick, [x, y, z]); }
  // 꼬리
  const T = P.tail, tailBase = B === 'quad' ? [-0.36, 0.3, 0] : B === 'loaf' ? [-0.34, 0.18, 0] : B === 'fish' ? [-0.34, 0.32, 0] : [-0.22, 0.18, 0];
  if (T === true || T === 'devil') {
    const t = add(cone(0.07, 0.24), P.c, [-0.22, 0.15, 0]); t.rotation.z = Math.PI / 2 + 0.6;
    if (T === 'devil') add(cone(0.05, 0.08), P.c, [-0.34, 0.27, 0]).rotation.z = 0.6;
    wig.push({ o: t, ax: 'y', a: 0.4, f: 3 });
  } else if (T === 'cat') {
    const tg = new THREE.Group(); tg.position.set(...tailBase); inner.add(tg);
    for (let i = 0; i < 8; i++) { const t = i / 7; add(sph(0.045 - t * 0.012), (i >= 6 && P.tip) || (P.stripes && i % 2) ? (P.tip || P.stripes) : P.c, [-0.2 * t - 0.03 * Math.sin(t * Math.PI), 0.26 * Math.sin(t * Math.PI * 0.55) - 0.02 * t, 0.04 * Math.sin(t * Math.PI)], null, tg); }
    wig.push({ o: tg, ax: 'x', a: 0.4, f: 2.5 });
  } else if (T === 'fluff') {
    const tg = new THREE.Group(); tg.position.set(...tailBase); tg.rotation.z = 0.7; inner.add(tg);
    add(sph(0.12), P.c, [-0.1, 0, 0], [1.4, 0.8, 0.8], tg); add(sph(0.07), P.tip || '#ffffff', [-0.24, 0, 0], [1, 0.9, 0.9], tg);
    wig.push({ o: tg, ax: 'x', a: 0.45, f: 2.5 });
  } else if (T === 'curl') { const c = add(tor(0.05, 0.02), P.c, [tailBase[0] + 0.02, tailBase[1] + 0.04, 0]); wig.push({ o: c, ax: 'z', a: P.wag ? 0.9 : 0.6, f: P.wag ? 10 : 4 }); }
  else if (T === 'puff') { const pf = add(sph(0.07), P.b || '#ffffff', tailBase); if (P.wag) wig.push({ o: pf, ax: 'y', a: 0.8, f: 10 }); }
  else if (T === 'ring') {
    const tg = new THREE.Group(); tg.position.set(...tailBase); tg.rotation.z = 0.9; inner.add(tg);
    for (let i = 0; i < 4; i++) add(sph(0.07 - i * 0.004), i % 2 ? P.ringC : P.c, [-i * 0.07, 0, 0], [1, 1, 1], tg);
    wig.push({ o: tg, ax: 'x', a: 0.4, f: 2.5 });
  } else if (T === 'fin' || T === 'whale') {
    const tg = new THREE.Group(); tg.position.set(...tailBase); inner.add(tg);
    if (T === 'whale') for (const sd of [-1, 1]) { const f = add(sph(0.08), P.c, [-0.06, 0.04, sd * 0.07], [0.5, 0.25, 1.2], tg); f.rotation.x = sd * 0.4; }
    else add(sph(0.12), P.finC || P.c, [-0.06, 0, 0], [0.9, 1.1, 0.25], tg, { transparent: true, opacity: 0.9 });
    wig.push({ o: tg, ax: 'y', a: 0.5, f: 5 });
  } else if (T === 'rbtail') {
    const tg = new THREE.Group(); tg.position.set(...tailBase); tg.rotation.z = 0.5; inner.add(tg);
    ['#ff9ab8', '#ffd060', '#90e0a0', '#80c8ff'].forEach((c, i) => add(sph(0.05), c, [-i * 0.05, -i * 0.04, (i % 2 - 0.5) * 0.04], null, tg));
    wig.push({ o: tg, ax: 'x', a: 0.4, f: 2.5 });
  } else if (T === 'dino') { const t = add(cone(0.09, 0.3), P.c, [-0.44, 0.2, 0]); t.rotation.z = Math.PI / 2 + 0.3; add(cone(0.035, 0.07), P.backSpikes || P.c, [-0.46, 0.26, 0]); wig.push({ o: t, ax: 'y', a: 0.35, f: 3 }); }
  else if (!P.ghost && !P.octo && !P.claws && B === 'round') add(sph(0.06), P.b || P.c, [-0.2, 0.18, 0]);
  if (P.fly && B === 'fish') for (const sd of [-1, 1]) { const f = add(sph(0.07), P.finC || P.c, [0.05, 0.24, sd * 0.28], [0.8, 0.3, 0.8], inner); wig.push({ o: f, ax: 'x', a: 0.4 * sd, f: 6 }); }
  // 몸 비율 (통통 · 길쭉 · 넓적): 머리 말고 몸과 몸에 붙은 것들을 함께 늘림
  if (P.bsc) { const bg = new THREE.Group(); for (const o of [...inner.children]) if (o !== head) bg.add(o); bg.scale.set(...P.bsc); inner.add(bg); head.position.y += (P.bsc[1] - 1) * HY * 0.7; head.position.x *= P.bsc[0]; }
  const BS = 1.05 * (P.sz || 1); inner.scale.setScalar(BS);
  for (const w of wig) { w.r0 = w.o.rotation[w.ax]; }
  const squish = B === 'blob' || B === 'jelly' || B === 'cloud';
  const anim = (t, moving) => {
    for (const w of wig) w.o.rotation[w.ax] = w.r0 + Math.sin(t * w.f * (moving ? 1.8 : 1) + (w.ph || 0)) * w.a;
    head.rotation.z = Math.sin(t * 1.3) * 0.05; head.rotation.x = Math.sin(t * 0.9) * 0.06;
    if (squish) { const q = Math.sin(t * (moving ? 9 : 3)) * 0.05; inner.scale.set(BS * (1 + q), BS * (1 - q), BS * (1 + q)); }
    // 걸음걸이: 뒤뚱뒤뚱 · 깡총깡총 · 느릿느릿
    if (P.gait === 'waddle') inner.rotation.x = moving ? Math.sin(t * 11) * 0.2 : Math.sin(t * 1.5) * 0.04;
    else if (P.gait === 'hop') inner.rotation.z = moving ? -0.12 - Math.sin(t * 9) * 0.1 : 0;
    else if (P.gait === 'slow') inner.rotation.x = Math.sin(t * 0.8) * 0.03;
    // 가끔 눈 깜빡임
    if (blink.length) { const ph = (t + bph) % 4.2, k = ph < 0.12 ? 0.15 : 1; for (const b of blink) b.scale.y = b.userData.sy * k; }
  };
  return { inner, anim, head, fly: !!P.fly, hopK: P.gait === 'hop' ? 1.9 : P.gait === 'slow' ? 0.12 : P.gait === 'waddle' ? 0.35 : 1 };
}
