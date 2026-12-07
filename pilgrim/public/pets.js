/* 별빛 순례자 — 귀여운 펫 (코드로 만든 동글동글 마스코트)
 * 큰 머리 · 큰 눈(반짝이 둘) · 볼터치 · 작은 몸. 앞쪽 = +x, 바닥 = y 0.
 * 모두 이 게임을 위해 새로 만든 모양이에요. */
import * as THREE from 'three';
import { GRAD } from './assets.js';

const cache = new Map();
function M(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!cache.has(key)) cache.set(key, new THREE.MeshToonMaterial({ color, gradientMap: GRAD, ...o }));
  return cache.get(key);
}
const sph = (r) => new THREE.SphereGeometry(r, 20, 14);
const cone = (r, h) => new THREE.ConeGeometry(r, h, 14);
const EYE = '#2a2036', BLUSH = '#ff9fb4', WHITE = '#ffffff';

/** 펫 모양표: c 몸 색, h 머리 색, b 배 색, 그 외 장식 */
const PETS = {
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
};
export const CUTE_PETS = Object.keys(PETS);

export function buildCutePet(k) {
  const P = PETS[k];
  if (!P) return null;
  const inner = new THREE.Group(), wig = [];
  const add = (geo, color, p, s, parent = inner, o) => {
    const m = new THREE.Mesh(geo, M(color, o)); m.position.set(...p); if (s) m.scale.set(...s);
    m.castShadow = true; parent.add(m); return m;
  };
  const em = P.glow ? { emissive: P.glow, emissiveIntensity: 0.25 } : P.shine ? { emissive: '#ffd040', emissiveIntensity: 0.3 } : undefined;
  // 몸 (작고 통통) + 짧은 발
  const HY = P.ghost ? 0.5 : 0.56, HR = 0.3;
  if (P.ghost) {
    add(sph(0.22), P.c, [0, 0.3, 0], [1, 1.1, 1], inner, em);
    const tail = add(cone(0.16, 0.3), P.c, [-0.08, 0.12, 0], null, inner, em); tail.rotation.z = Math.PI - 0.5; wig.push({ o: tail, ax: 'x', a: 0.25, f: 4 });
  } else if (P.octo) {
    add(sph(0.2), P.c, [0, 0.22, 0], [1, 0.8, 1]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, t = add(sph(0.065), P.c, [Math.cos(a) * 0.17, 0.07, Math.sin(a) * 0.17], [1, 1.6, 1]);
      wig.push({ o: t, ax: 'z', a: 0.35, f: 5, ph: i });
    }
  } else {
    add(sph(0.2), P.c, [0, 0.22, 0], [1, 0.95, 1], inner, em);
    if (P.b) add(sph(0.14), P.b, [0.1, 0.2, 0], [0.8, 0.85, 1]);
    for (const sd of [-1, 1]) add(sph(0.075), P.panda || P.c, [0.08, 0.05, sd * 0.11], [1.3, 0.7, 1]);
    for (const sd of [-1, 1]) { const arm = add(sph(0.06), P.panda || P.c, [0.08, 0.26, sd * 0.19], [1, 1.3, 1]); wig.push({ o: arm, ax: 'x', a: 0.25 * sd, f: 3 }); }
  }
  // 큰 머리
  const head = new THREE.Group(); head.position.set(0.02, HY, 0); inner.add(head);
  add(sph(HR), P.h, [0, 0, 0], [1, 0.92, 1.04], head, em);
  // 눈: 큰 검은 눈 + 반짝이 둘 (위 큰 것, 아래 작은 것)
  const ex = 0.25, ey = 0.01, ez = 0.115;
  for (const sd of [-1, 1]) {
    if (P.panda) add(sph(0.085), P.panda, [ex - 0.03, ey + 0.005, sd * (ez + 0.01)], [0.5, 1.15, 0.95], head).rotation.x = sd * 0.35;
    if (P.face) add(sph(0.2), P.face, [0.12, -0.01, 0], [0.8, 0.75, 1.1], head);
    add(sph(0.068), EYE, [ex, ey, sd * ez], [0.55, 1.18, 1], head);
    add(sph(0.026), WHITE, [ex + 0.035, ey + 0.032, sd * ez - 0.022], null, head, { emissive: WHITE, emissiveIntensity: 0.6 });
    add(sph(0.012), WHITE, [ex + 0.04, ey - 0.03, sd * ez + 0.02], null, head, { emissive: WHITE, emissiveIntensity: 0.6 });
    // 볼터치
    add(sph(0.05), BLUSH, [0.225, -0.085, sd * 0.19], [0.35, 0.6, 1], head, { emissive: '#ff7090', emissiveIntensity: 0.25 });
  }
  // 작은 입 (ω 느낌: 콩알 둘)
  if (P.beak) { const bk = add(cone(0.05, 0.1), P.beak, [0.31, -0.05, 0], null, head); bk.rotation.z = -Math.PI / 2; }
  else for (const sd of [-1, 1]) add(sph(0.018), '#5a3040', [0.292, -0.06, sd * 0.018], [0.6, 0.8, 1], head);
  // 귀
  const ear = (geo, col, p, s, rot) => { const e = add(geo, col, p, s, head); if (rot) e.rotation.set(...rot); wig.push({ o: e, ax: 'x', a: 0.12 * Math.sign(p[2] || 1), f: 2.2, ph: p[2] }); return e; };
  if (P.panda) for (const sd of [-1, 1]) ear(sph(0.085), P.panda, [-0.02, 0.24, sd * 0.2], [0.6, 1, 1]);
  if (P.ears === 'point') for (const sd of [-1, 1]) ear(cone(0.07, 0.18), P.c, [-0.02, 0.27, sd * 0.2], [0.6, 1, 1], [sd * 0.5, 0, 0]);
  if (P.ears === 'bat') for (const sd of [-1, 1]) ear(cone(0.1, 0.26), P.c, [-0.02, 0.3, sd * 0.19], [0.4, 1, 1], [sd * 0.45, 0, 0]);
  if (P.ears === 'elf') for (const sd of [-1, 1]) ear(cone(0.06, 0.2), P.c, [0, 0.02, sd * 0.32], [0.6, 1, 1], [sd * 1.35, 0, 0]);
  if (P.ears === 'bunny') for (const sd of [-1, 1]) { ear(sph(0.075), P.c, [-0.04, 0.36, sd * 0.11], [0.6, 2.4, 0.9], [sd * 0.18, 0, 0]); add(sph(0.045), '#ffc0d0', [-0.005, 0.36, sd * 0.11], [0.4, 1.9, 0.6], head).rotation.x = sd * 0.18; }
  // 종류별 장식
  if (P.cap) {
    add(sph(0.36), P.cap[0], [-0.02, 0.13, 0], [1, 0.62, 1.05], head);
    for (const [x, y, z, r] of [[0.12, 0.3, 0.12, 0.06], [-0.1, 0.33, -0.1, 0.07], [0.05, 0.35, -0.16, 0.045], [-0.12, 0.27, 0.2, 0.05], [0.24, 0.22, -0.08, 0.05]]) add(sph(r), P.cap[1], [x, y, z], [1, 0.5, 1], head);
  }
  if (P.leaf) {
    const st = add(new THREE.CylinderGeometry(0.015, 0.02, 0.12, 6), P.leaf, [0, 0.31, 0], null, head);
    for (const sd of [-1, 1]) { const l = add(sph(0.07), P.leaf, [0, 0.38, sd * 0.07], [0.5, 0.25, 1], head); l.rotation.x = sd * 0.5; wig.push({ o: l, ax: 'x', a: 0.18 * sd, f: 3 }); }
    add(sph(0.04), P.flower, [0.06, 0.24, -0.15], null, head); void st;
  }
  if (P.spots) for (const [x, y, z] of [[-0.12, 0.17, 0.15], [-0.18, 0.06, -0.15], [-0.05, 0.24, -0.08]]) add(sph(0.035), P.spots, [x, y, z], [1, 0.5, 1], head);
  if (P.antler) for (const sd of [-1, 1]) add(sph(0.035), P.antler, [0.02, 0.29, sd * 0.09], [1, 1.5, 1], head);
  if (P.crown) for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, l = add(sph(0.07), P.crown, [Math.cos(a) * 0.14 - 0.03, 0.25, Math.sin(a) * 0.14], [0.6, 0.3, 1], head); l.rotation.y = -a; l.rotation.z = 0.5; }
  if (P.tuft) for (const sd of [-1, 0, 1]) { const t = add(cone(0.025, 0.12), P.c, [0, 0.31, sd * 0.03], null, head); t.rotation.x = sd * 0.4; }
  if (P.claws) for (const sd of [-1, 1]) { const c = add(sph(0.09), P.c, [0.12, 0.25, sd * 0.29], [1.2, 0.9, 0.7]); add(sph(0.05), P.b, [0.22, 0.3, sd * 0.29], [1, 0.6, 0.6]); wig.push({ o: c, ax: 'z', a: 0.3, f: 4, ph: sd }); }
  if (P.stalk) for (const sd of [-1, 1]) add(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 6), P.c, [0.1, 0.27, sd * 0.1], null, head);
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
  if (P.wings) for (const sd of [-1, 1]) {
    const w = add(sph(0.12), P.wings, [-0.1, 0.32, sd * 0.2], [0.8, 0.35, 1.3]); w.rotation.x = sd * 0.5;
    wig.push({ o: w, ax: 'x', a: 0.5 * sd, f: P.fly ? 12 : 6, base: sd * 0.5 });
  }
  if (P.tail) {
    const t = add(cone(0.07, 0.24), P.c, [-0.22, 0.15, 0]); t.rotation.z = Math.PI / 2 + 0.6;
    if (P.tail === 'devil') add(cone(0.05, 0.08), P.c, [-0.34, 0.27, 0]).rotation.z = 0.6;
    wig.push({ o: t, ax: 'y', a: 0.4, f: 3 });
  } else if (!P.ghost && !P.octo && !P.claws) add(sph(0.06), P.b || P.c, [-0.2, 0.18, 0]);
  inner.scale.setScalar(1.05);
  for (const w of wig) { w.r0 = w.o.rotation[w.ax]; }
  const anim = (t, moving) => {
    for (const w of wig) w.o.rotation[w.ax] = w.r0 + Math.sin(t * w.f * (moving ? 1.8 : 1) + (w.ph || 0)) * w.a;
    head.rotation.z = Math.sin(t * 1.3) * 0.05; head.rotation.x = Math.sin(t * 0.9) * 0.06;
  };
  return { inner, anim, head, fly: !!P.fly };
}
