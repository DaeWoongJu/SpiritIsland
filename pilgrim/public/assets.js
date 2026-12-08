/* 별빛 순례자 — 3D 모델 창고
 * CC0 모델(KayKit · Quaternius, 출처는 assets/CREDITS.md)을 불러와
 * 캐릭터·몬스터·소품으로 복제하고, 동작(애니메이션)을 섞어 재생합니다. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { attachCosmetics, splitKey, applyTheme, makeCape, PROC_CAPES } from './cosmetics.js';

export const A = { ready: false, failed: false, chars: {}, mobs: {}, packs: {}, clips: {}, gear: {} };

// 만화 같은 3단 명암
export const GRAD = (() => {
  // 부드러운 4단 명암 (그늘이 너무 진하지 않게 — 손그림처럼)
  const t = new THREE.DataTexture(new Uint8Array([125, 175, 220, 255]), 4, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
})();
const toonCache = new Map();
export function toon(m, extra = {}) {
  const key = m.uuid + JSON.stringify(extra);
  if (toonCache.has(key)) return toonCache.get(key);
  if (m.map) m.map.anisotropy = 8; // 비스듬한 시점에서도 텍스처가 뭉개지지 않게
  const t = new THREE.MeshToonMaterial({
    map: m.map || null, color: m.color ? m.color.clone() : new THREE.Color('#fff'), gradientMap: GRAD,
    transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest || 0, side: m.side, ...extra,
  });
  t.name = m.name;
  toonCache.set(key, t);
  return t;
}

const CHARS = ['Knight', 'Barbarian', 'Mage', 'Rogue', 'Rogue_Hooded', 'Skeleton_Minion', 'Skeleton_Warrior', 'Skeleton_Mage', 'Skeleton_Rogue'];
const MOBS = ['mushroom', 'panda', 'cactus', 'deer', 'tree', 'greendemon', 'ghost', 'demon', 'crab', 'bat', 'alientall', 'dragon', 'yeti', 'skull', 'cthulhu', 'cyclops', 'bird'];
const PACKS = ['nature', 'town', 'spooky', 'dungeon', 'weapons'];

// 하체(다리) 뼈 — 달리면서 공격할 때 다리는 달리기, 상체는 공격
const LOWER = /^(root|hips|upperleg|lowerleg|foot|toes|kneeIK|control-|heelIK|IK-)/;

let loading = null;
export function loadAll(onProgress) {
  if (loading) return loading;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const jobs = [
    ['anims', 'assets/anims.glb'],
    ...CHARS.map((n) => ['c:' + n, `assets/chars/${n}.glb`]),
    ...MOBS.map((n) => ['m:' + n, `assets/mobs/${n}.glb`]),
    ...PACKS.map((n) => ['p:' + n, `assets/props/${n}.glb`]),
  ];
  let done = 0;
  loading = Promise.all(jobs.map(([k, url]) => loader.loadAsync(url).then((g) => {
    done++; if (onProgress) onProgress(done / jobs.length);
    if (k === 'anims') for (const c of g.animations) addClip(c);
    else if (k.startsWith('c:')) A.chars[k.slice(2)] = g;
    else if (k.startsWith('m:')) { A.mobs[k.slice(2)] = g; for (const c of g.animations) c.name = c.name.replace(/^.*\|/, ''); }
    else A.packs[k.slice(2)] = g;
  }))).then(() => {
    // 손에 드는 물건 모음 (캐릭터에 붙어 있던 무기 + 무기 묶음)
    for (const n of CHARS) {
      const sc = A.chars[n].scene;
      for (const slot of ['handslotl', 'handslotr']) {
        const hs = sc.getObjectByName(slot); if (!hs) continue;
        for (const c of hs.children) if (!A.gear[c.name]) A.gear[c.name] = c;
      }
    }
    for (const c of A.packs.weapons.scene.children) A.gear[c.name] = c;
    for (const g of Object.values(A.gear)) g.traverse((o) => { if (o.isMesh) { o.material = toon(o.material); o.castShadow = true; } });
    A.ready = true;
    return A;
  }).catch((err) => { console.warn('모델을 불러오지 못해 기본 도형으로 그립니다.', err); A.failed = true; return A; });
  return loading;
}

function addClip(c) {
  const U = c.clone(), L = c.clone();
  U.tracks = c.tracks.filter((t) => !LOWER.test(t.name.split('.')[0]));
  L.tracks = c.tracks.filter((t) => LOWER.test(t.name.split('.')[0]));
  U.name = c.name + '#U'; L.name = c.name + '#L';
  A.clips[c.name] = { full: c, U, L, dur: c.duration };
}

// ───────── 옷 색 바꾸기 (텍스처에서 주 색만 골라 색상을 돌림) ─────────
const ACCENT = { knight_texture: [335, 10], mage_texture: [225, 345], rogue_texture: [128, 196], barbarian_texture: [186, 220] };
const recolorCache = new Map();
function hsv(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx];
}
function rgb(h, s, v) {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m];
}
function recolorTex(tex, color) {
  const name = (tex.name || '').replace(/\.png$/, '');
  const rng = ACCENT[name];
  if (!rng || !color || !tex.image) return tex;
  const key = name + color;
  if (recolorCache.has(key)) return recolorCache.get(key);
  const img = tex.image, w = img.width, h = img.height;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
  const id = g.getImageData(0, 0, w, h), d = id.data;
  const c = new THREE.Color(color);
  const [th, ts, tv] = hsv(c.r, c.g, c.b);
  const [lo, hi] = rng, center = lo <= hi ? (lo + hi) / 2 : ((lo + hi + 360) / 2) % 360;
  for (let i = 0; i < d.length; i += 4) {
    const [hh, ss, vv] = hsv(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255);
    if (ss < 0.25 || vv < 0.12) continue;
    const inRange = lo <= hi ? hh >= lo && hh <= hi : hh >= lo || hh <= hi;
    if (!inRange) continue;
    let dh = hh - center; if (dh > 180) dh -= 360; if (dh < -180) dh += 360;
    const nh = (th + dh * 0.25 + 360) % 360;
    const ns = Math.min(1, ss * 0.35 + ts * 0.75);
    const nv = Math.min(1, (vv / 0.78) * (0.25 + tv * 0.8));
    const [r, gg, b] = rgb(nh, ns, nv);
    d[i] = r * 255; d[i + 1] = gg * 255; d[i + 2] = b * 255;
  }
  g.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.flipY = tex.flipY; t.colorSpace = tex.colorSpace; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT;
  t.magFilter = tex.magFilter; t.minFilter = tex.minFilter;
  t.offset.copy(tex.offset); t.repeat.copy(tex.repeat); t.rotation = tex.rotation; t.center.copy(tex.center);
  recolorCache.set(key, t);
  return t;
}

/**
 * 모델 머리에 그려진 머리카락 색 바꾸기: 머리 꼭대기 삼각형들이 쓰는 텍스처 색 = 머리카락 색.
 * 그 색과 비슷한 픽셀만 고른 색으로 칠한 텍스처를 (머리 메시 전용으로) 만들어요.
 */
function hairTex(mesh, tex, color) {
  if (!tex || !tex.image || !color) return tex;
  const key = 'hair' + tex.uuid + mesh.name + color;
  if (recolorCache.has(key)) return recolorCache.get(key);
  const geo = mesh.geometry, pos = geo.attributes.position, uv = geo.attributes.uv;
  if (!pos || !uv) return tex;
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const img = tex.image, w = img.width, h = img.height;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
  const id = g.getImageData(0, 0, w, h), d = id.data;
  // 꼭대기 정점들 (머리카락) · 가운데 띠 정점들 (피부) 이 가리키는 픽셀 색 모으기
  const H = bb.max.y - bb.min.y;
  const vote = (test) => {
    const votes = new Map();
    for (let i = 0; i < pos.count; i++) {
      if (!test(pos.getY(i))) continue;
      let u = uv.getX(i), v = uv.getY(i);
      u = ((u % 1) + 1) % 1; v = ((v % 1) + 1) % 1;
      const px = Math.min(w - 1, Math.floor(u * w)), py = Math.min(h - 1, Math.floor((tex.flipY === false ? v : 1 - v) * h));
      const j = (py * w + px) * 4, q = ((d[j] >> 4) << 8) | ((d[j + 1] >> 4) << 4) | (d[j + 2] >> 4);
      const e = votes.get(q) || { n: 0, r: d[j], g: d[j + 1], b: d[j + 2] }; e.n++; votes.set(q, e);
    }
    return [...votes.values()].sort((a, b) => b.n - a.n);
  };
  const skin = vote((y) => y < bb.min.y + H * 0.4)[0];
  const dist = (r, g2, b, e) => (e ? Math.hypot(r - e.r, g2 - e.g, b - e.b) : 999);
  // 피부색은 머리카락이 아님 (머리 위가 맨살인 몸도 있어요)
  const best = vote((y) => y >= bb.min.y + H * 0.7).find((e) => dist(e.r, e.g, e.b, skin) > 18 && e.n >= 3);
  if (!best) { recolorCache.set(key, tex); return tex; }
  const [bh, bs, bv] = hsv(best.r / 255, best.g / 255, best.b / 255);
  const c = new THREE.Color(color); const [th, ts, tv] = hsv(c.r, c.g, c.b);
  for (let i = 0; i < d.length; i += 4) {
    const [hh, ss, vv] = hsv(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255);
    if (dist(d[i], d[i + 1], d[i + 2], best) >= dist(d[i], d[i + 1], d[i + 2], skin)) continue;
    let dh = Math.abs(hh - bh); if (dh > 180) dh = 360 - dh;
    const near = bs < 0.15 ? ss < 0.2 && Math.abs(vv - bv) < 0.12 : dh < 15 && Math.abs(ss - bs) < 0.2 && Math.abs(vv - bv) < 0.3;
    if (!near) continue;
    const [r, gg, b] = rgb(th, ts, Math.min(1, Math.max(0, tv * (vv / Math.max(0.05, bv)))));
    d[i] = r * 255; d[i + 1] = gg * 255; d[i + 2] = b * 255;
  }
  g.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.flipY = tex.flipY; t.colorSpace = tex.colorSpace; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT;
  t.magFilter = tex.magFilter; t.minFilter = tex.minFilter;
  recolorCache.set(key, t);
  return t;
}
/** 텍스처 전체 색 바꾸기: hue(주 색상을 이 색상으로), sat(채도 배율), val(밝기 배율) */
function filterTex(tex, f) {
  if (!f || !tex || !tex.image) return tex;
  const key = (tex.uuid) + JSON.stringify(f);
  if (recolorCache.has(key)) return recolorCache.get(key);
  const img = tex.image, w = img.width, h = img.height;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
  const id = g.getImageData(0, 0, w, h), d = id.data;
  // 가장 많이 쓰인 색상(몸 색)을 찾음
  const bins = new Array(36).fill(0);
  for (let i = 0; i < d.length; i += 16) { const [hh, ss, vv] = hsv(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255); if (ss > 0.2 && vv > 0.15) bins[Math.floor(hh / 10) % 36]++; }
  const dom = bins.indexOf(Math.max(...bins)) * 10 + 5;
  for (let i = 0; i < d.length; i += 4) {
    const [hh, ss, vv] = hsv(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255);
    let nh = hh, ns = Math.min(1, ss * (f.sat ?? 1)), nv = Math.min(1, vv * (f.val ?? 1));
    let dh = hh - dom; if (dh > 180) dh -= 360; if (dh < -180) dh += 360;
    if (f.hue != null && ss > 0.12 && Math.abs(dh) < 60) nh = (f.hue + dh * 0.5 + 360) % 360;
    if (f.all === false && Math.abs(dh) >= 60) { ns = ss; nv = vv; }
    const [r, gg, b] = rgb(nh, ns, nv);
    d[i] = r * 255; d[i + 1] = gg * 255; d[i + 2] = b * 255;
  }
  g.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.flipY = tex.flipY; t.colorSpace = tex.colorSpace; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT;
  t.magFilter = tex.magFilter; t.minFilter = tex.minFilter;
  t.offset.copy(tex.offset); t.repeat.copy(tex.repeat); t.rotation = tex.rotation; t.center.copy(tex.center);
  recolorCache.set(key, t);
  return t;
}

// ───────── 직업 → 몸 · 무기 ─────────
export const BODIES = {
  sw: ['Knight', 'Barbarian', 'Rogue', 'Rogue_Hooded', 'Mage'],
  mg: ['Mage', 'Rogue_Hooded', 'Knight', 'Barbarian', 'Rogue'],
  ar: ['Rogue_Hooded', 'Rogue', 'Knight', 'Barbarian', 'Mage'],
  cl: ['Mage', 'Knight', 'Rogue_Hooded', 'Barbarian', 'Rogue'],
};
export const BODY_NAMES = { Knight: '기사', Barbarian: '전사', Mage: '마법사', Rogue: '모험가', Rogue_Hooded: '두건' };
const GEAR = {
  sw: { r: '1H_Sword', l: 'Round_Shield', st: '1h' }, guardian: { r: '1H_Sword', l: 'Badge_Shield', st: '1h' },
  berserker: { r: '2H_Axe', st: '2h' }, lancer: { r: '2H_Sword', st: '2h' }, dancer: { r: 'Knife', l: 'Knife_Offhand', st: 'dual' },
  mg: { r: '2H_Staff', st: 'staff' }, pyro: { r: '2H_Staff', st: 'staff' }, cryo: { r: '1H_Wand', l: 'Spellbook_open', st: 'wand' },
  storm: { r: '1H_Wand', l: 'Spellbook', st: 'wand' }, necro: { r: 'Skeleton_Staff', st: 'staff' },
  ar: { r: '2H_Crossbow', st: 'xbow2' }, sniper: { r: '2H_Crossbow', st: 'xbow2' }, trapper: { r: '1H_Crossbow', l: 'Knife_Offhand', st: 'xbow1' },
  falconer: { r: '1H_Crossbow', l: 'Round_Shield', st: 'xbow1' }, rainer: { r: '2H_Crossbow', st: 'xbow2' },
  cl: { r: '1H_Wand', l: 'Spellbook_open', st: 'wand' }, priest: { r: '2H_Staff', st: 'staff' }, monk: { st: 'fist' },
  exorcist: { r: '1H_Sword', l: 'spellbook_open', st: '1h' }, oracle: { r: '1H_Wand', l: 'Spellbook', st: 'wand' },
};
const SWING = {
  '1h': ['1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Horizontal'],
  '2h': ['2H_Melee_Attack_Chop', '2H_Melee_Attack_Spin'], dual: ['Dualwield_Melee_Attack_Slice', '1H_Melee_Attack_Stab'],
  staff: ['1H_Melee_Attack_Chop'], wand: ['1H_Melee_Attack_Slice_Diagonal'], fist: ['Unarmed_Melee_Attack_Punch_A', 'Unarmed_Melee_Attack_Kick'],
  xbow1: ['1H_Melee_Attack_Stab'], xbow2: ['2H_Melee_Attack_Stab'],
};
/** 무기 등급이 오르면 모양도 바뀜 (등급 1~2, 3~4, 5~6, 7) */
const TIER_GEAR = {
  '1h': { r: ['1H_Sword', '1H_Axe', 'Skeleton_Blade', 'sword_2handed_color'], l: ['Round_Shield', 'Rectangle_Shield', 'Badge_Shield', 'Spike_Shield'] },
  '2h': { r: ['2H_Sword', '2H_Axe', 'Skeleton_Axe', 'sword_2handed_color'] },
  dual: { r: ['Knife', 'dagger', 'Skeleton_Blade', '1H_Sword'], l: ['Knife_Offhand', 'Knife_Offhand', '1H_Axe_Offhand', '1H_Sword_Offhand'] },
  staff: { r: ['2H_Staff', '2H_Staff', 'Skeleton_Staff', 'Skeleton_Staff'] },
  wand: { r: ['1H_Wand', 'wand', '1H_Wand', 'wand'] },
  xbow1: { r: ['1H_Crossbow', '1H_Crossbow', 'Skeleton_Crossbow', 'Skeleton_Crossbow'] },
  xbow2: { r: ['2H_Crossbow', '2H_Crossbow', 'Skeleton_Crossbow', 'Skeleton_Crossbow'] },
};
export const RARITY_COLORS = ['#e8e8e8', '#68d868', '#58a8ff', '#c878ff', '#ffb030'];
/** 꾸미기: 다른 몸의 모자 · 망토를 빌려 씀 (같은 뼈대라 그대로 붙음) */
const ACC = {
  hat: { knight: ['Knight', 'Knight_Helmet'], barb: ['Barbarian', 'Barbarian_Hat'], mage: ['Mage', 'Mage_Hat'], skel: ['Skeleton_Warrior', 'Skeleton_Warrior_Helmet'], hood: ['Skeleton_Rogue', 'Skeleton_Rogue_Hood'], witch: ['Skeleton_Mage', 'Skeleton_Mage_Hat'] },
  cape: { knight: ['Knight', 'Knight_Cape'], barb: ['Barbarian', 'Barbarian_Cape'], mage: ['Mage', 'Mage_Cape'], rogue: ['Rogue', 'Rogue_Cape'], dark: ['Skeleton_Rogue', 'Skeleton_Rogue_Cape'] },
};
/** 옷 갈아입기: 상의 · 하의를 빌려 올 몸 */
const OUTFIT = { knight: 'Knight', barb: 'Barbarian', mage: 'Mage', rogue: 'Rogue', skelwar: 'Skeleton_Warrior', skelmage: 'Skeleton_Mage', skelrogue: 'Skeleton_Rogue', skelmin: 'Skeleton_Minion' };
export function heroSpec(base, cls, look, eq) {
  const list = BODIES[base] || BODIES.sw;
  const body = list[Math.abs(look.face | 0) % list.length];
  const gear = GEAR[cls] || GEAR[base] || GEAR.sw;
  let { r, l } = gear;
  const [wt = 0, wr = 0, , ar = 0] = eq || [];
  const T = TIER_GEAR[gear.st];
  if (T && wt > 0) {
    const gi = wt <= 2 ? 0 : wt <= 4 ? 1 : wt <= 6 ? 2 : 3;
    if (r && !/^Skeleton_/.test(r)) r = T.r[gi];
    if (T.l && l && (/Shield/.test(l) || /Offhand/.test(l)) && /Shield/.test(l) === /Shield/.test(T.l[gi])) l = T.l[gi];
  }
  return { body, r, l, st: gear.st, cloth: look.cloth, hat: look.hat, cape: look.cape, wRar: wr, aRar: ar, cos: look };
}

/** 사람 모양 모델 하나 만들기 */
/** 옷 같은 코스튬의 몸 색: t 윗옷 · b 아래옷 · h 손(skin이면 맨손) · f 발. acc: 고른 색을 따라가는 부분 */
const SUIT_BODY = {
  bearsuit: { t: '#b07848', b: '#b07848', h: '#f4dcc0', f: '#7a5034', acc: 'tb', one: 1 },
  dinosuit: { t: '#78c860', b: '#78c860', h: '#e8f8c0', f: '#4a9040', acc: 'tb', one: 1 },
  sailor: { t: '#ffffff', b: '#2a3a78', h: 'skin', f: '#3a2a28' },
  hanbok: { t: '#fff6ea', b: '#e84858', h: 'skin', f: '#ffffff', acc: 'b' },
  apron: { t: '#ffe4d0', b: '#6a5a8a', h: 'skin', f: '#5a3a30' },
  tutu: { t: '#ffd0e4', b: '#ffe8f2', h: 'skin', f: '#ff9ab8', acc: 't' },
  flowerskirt: { t: '#e4f6d4', b: '#fff2f6', h: 'skin', f: '#ffb0c8' },
  armor: { t: '#8a90a8', b: '#5a6078', h: '#c8ccd8', f: '#4a4e60' },
  poncho: { t: '#f2e2c4', b: '#7a5a40', h: 'skin', f: '#4a3428' },
  royal: { t: '#fff4e0', b: '#c03050', h: '#ffffff', f: '#ffd040' },
  starcape: { t: '#3a3a80', b: '#24245a', h: '#e8e0ff', f: '#ffd040' },
};
const SKIN_C = '#f4d2b4', BONE_C = '#e8e2d2';
function dressSuit(model, body, SB, cos, cape, hat) {
  const acc = cos && /^#[0-9a-f]{6}$/i.test(cos.acc || '') ? cos.acc : null;
  const top = acc && SB.acc && SB.acc.includes('t') ? acc : SB.t, bot = acc && SB.acc && SB.acc.includes('b') ? acc : SB.b;
  const skin = /^Skeleton/.test(body) ? BONE_C : SKIN_C, hand = SB.h === 'skin' ? skin : SB.h;
  // 1) 맨 몸: 무늬 없는 모험가 몸(같은 뼈대)으로 몸통 · 팔 · 다리를 바꿔 끼움
  const rig = model.getObjectByName('Rig') || model, RE = /_(Body|ArmLeft|ArmRight|Cloak|LegLeft|LegRight)$/;
  const donor = A.chars.Rogue && SkeletonUtils.clone(A.chars.Rogue.scene);
  if (donor) {
    const add = []; donor.traverse((o) => { if (o.isSkinnedMesh && RE.test(o.name)) add.push(o); });
    const bonesOk = add.every((o) => o.skeleton.bones.every((bn) => model.getObjectByName(bn.name)));
    if (bonesOk) {
      const old = []; model.traverse((o) => { if (o.isSkinnedMesh && RE.test(o.name)) old.push(o); });
      for (const o of old) o.parent.remove(o);
      for (const o of add) { o.bind(new THREE.Skeleton(o.skeleton.bones.map((bn) => model.getObjectByName(bn.name)), o.skeleton.boneInverses.map((m) => m.clone())), o.bindMatrix.clone()); o.parent.remove(o); rig.add(o); }
    }
  }
  // 2) 원래 망토는 벗음 (망토를 따로 골랐으면 그대로)
  if (!cape || cape === 'auto' || cape === 'none') { const ch = model.getObjectByName('chest'); if (ch) for (const c of [...ch.children]) if (c.isMesh && !c.isSkinnedMesh && /Cape/.test(c.name)) ch.remove(c); }
  // 기본 투구 · 모자(직업 옷에 딸린 것)도 벗음 — 모자를 따로 골랐으면 그대로
  if (!hat || hat === 'auto') { const hd = model.getObjectByName('head'); if (hd) for (const c of [...hd.children]) if (c.isMesh && !c.isSkinnedMesh && /Hat|Helmet|Hood/.test(c.name)) hd.remove(c); }
  // 3) 옷 색칠: 무늬 대신 옷 색 · 손은 맨손이나 장갑 · 발은 신발 (꼭짓점 색으로)
  const cT = new THREE.Color(top), cB = new THREE.Color(bot), cH = new THREE.Color(hand), cF = new THREE.Color(SB.f), cBelt = new THREE.Color(top).lerp(new THREE.Color(bot), 0.5).multiplyScalar(0.8);
  model.traverse((o) => {
    if (!o.isSkinnedMesh || !RE.test(o.name)) return;
    const part = /Arm/.test(o.name) ? 'arm' : /Leg/.test(o.name) ? 'leg' : 'body';
    const geo = o.geometry.clone(), pos = geo.attributes.position, n = pos.count, v = new THREE.Vector3(), P = [];
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.bindMatrix); P.push(v.clone()); const k = part === 'arm' ? Math.abs(v.x) : v.y; lo = Math.min(lo, k); hi = Math.max(hi, k); }
    const col = new Float32Array(n * 3), span = Math.max(1e-6, hi - lo);
    for (let i = 0; i < n; i++) {
      const p = P[i]; let c;
      if (part === 'arm') c = (Math.abs(p.x) - lo) / span > 0.72 ? cH : cT;
      else if (part === 'leg') c = (p.y - lo) / span < 0.24 ? cF : cB;
      else { const f = (p.y - lo) / span; c = SB.one ? cT : f < 0.16 ? cB : f < 0.24 ? cBelt : cT; }
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    o.geometry = geo;
    const t = toon(o.material).clone(); t.map = null; t.vertexColors = true; t.color.set('#ffffff');
    o.userData.suitMat = t;
  });
}
/** 머리 모양을 고르면 원래 머리카락(머리 모델에 붙어 있는 덩어리)을 두피 쪽으로 납작하게 눌러서 없앰 → 고른 머리 모양만 보임 */
const flatCache = new Map();
function flattenHair(mesh, tex) {
  if (!tex || !tex.image) return;
  const key = mesh.geometry.uuid + ':' + tex.uuid;
  if (flatCache.has(key)) { mesh.geometry = flatCache.get(key); return; }
  const src = mesh.geometry, pos = src.attributes.position, uv = src.attributes.uv;
  if (!pos || !uv) return;
  const img = tex.image, w = img.width, h = img.height;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, w, h).data;
  const colUV = (u, v) => { u = ((u % 1) + 1) % 1; v = ((v % 1) + 1) % 1; const px = Math.min(w - 1, Math.floor(u * w)), py = Math.min(h - 1, Math.floor((tex.flipY === false ? v : 1 - v) * h)); const j = (py * w + px) * 4; return [d[j], d[j + 1], d[j + 2]]; };
  let lo = Infinity, hi = -Infinity; for (let i = 0; i < pos.count; i++) { lo = Math.min(lo, pos.getY(i)); hi = Math.max(hi, pos.getY(i)); }
  const H = hi - lo;
  // 삼각형 가운데 색으로 머리카락 / 피부 가름 (꼭짓점은 텍스처 칸 경계에 걸려 옆 칸 색이 나올 수 있음)
  const IX = src.index ? src.index.array : null, nT = (IX ? IX.length : pos.count) / 3, vi = (t, k) => (IX ? IX[t * 3 + k] : t * 3 + k);
  const TY = [], TC = [];
  for (let t = 0; t < nT; t++) { let u = 0, v = 0, y = 0; for (let k = 0; k < 3; k++) { const i = vi(t, k); u += uv.getX(i); v += uv.getY(i); y += pos.getY(i); } TY.push(y / 3); TC.push(colUV(u / 3, v / 3)); }
  const vote = (test) => { const m = new Map(); for (let t = 0; t < nT; t++) { if (!test(TY[t])) continue; const [r, gg, b] = TC[t], q = ((r >> 4) << 8) | ((gg >> 4) << 4) | (b >> 4); const e = m.get(q) || { n: 0, r, g: gg, b }; e.n++; m.set(q, e); } return [...m.values()].sort((a, b) => b.n - a.n); };
  const dist = (c, e) => (e ? Math.hypot(c[0] - e.r, c[1] - e.g, c[2] - e.b) : 999);
  // hairTex 와 같은 기준 (그래야 색이 바뀐 곳 = 안으로 들어가는 곳)
  const skin = vote((y) => y < lo + H * 0.4)[0];
  const hair = vote((y) => y >= lo + H * 0.7).find((e) => dist([e.r, e.g, e.b], skin) > 18 && e.n >= 3);
  if (!skin || !hair) { flatCache.set(key, src); return; }
  const [bh, bs, bv] = hsv(hair.r / 255, hair.g / 255, hair.b / 255);
  const triHair = TC.map((c) => {
    if (dist(c, hair) >= dist(c, skin)) return false;
    const [hh, ss, vv] = hsv(c[0] / 255, c[1] / 255, c[2] / 255);
    let dh = Math.abs(hh - bh); if (dh > 180) dh = 360 - dh;
    return bs < 0.15 ? ss < 0.2 && Math.abs(vv - bv) < 0.12 : dh < 15 && Math.abs(ss - bs) < 0.2 && Math.abs(vv - bv) < 0.3;
  });
  // 꼭짓점: 닿은 삼각형이 모두 머리카락일 때만 안으로 밀어 넣음 (피부 경계는 그대로)
  const hairN = new Int32Array(pos.count), allN = new Int32Array(pos.count);
  for (let t = 0; t < nT; t++) for (let k = 0; k < 3; k++) { const i = vi(t, k); allN[i]++; if (triHair[t]) hairN[i]++; }
  const isHair = [...allN].map((n, i) => n > 0 && hairN[i] === n);
  // 두피 모양 = 피부 점들로 잰 타원
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.count; i++) if (!isHair[i]) { const p = [pos.getX(i), pos.getY(i), pos.getZ(i)]; for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); } }
  const c = mn.map((a, k) => (a + mx[k]) / 2), R = mn.map((a, k) => Math.max(0.05, (mx[k] - a) / 2));
  // 머리 위쪽은 피부 점이 적어서: 위로는 얼굴 높이만큼 둥글게
  R[1] = Math.max(R[1], (mx[1] - c[1]) * 1.0, R[0] * 0.9);
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (isHair[i]) {
      const dx = x - c[0], dy = y - c[1], dz = z - c[2], k = Math.hypot(dx / R[0], dy / R[1], dz / R[2]);
      if (k > 0.8) { const t = 0.8 / k; x = c[0] + dx * t; y = c[1] + dy * t; z = c[2] + dz * t; }
    }
    out[i * 3] = x; out[i * 3 + 1] = y; out[i * 3 + 2] = z;
  }
  const geo = src.clone(); geo.setAttribute('position', new THREE.BufferAttribute(out, 3)); geo.computeVertexNormals(); geo.computeBoundingSphere();
  geo.userData.hairTri = triHair; // 얼굴 장식은 피부에만 붙게
  flatCache.set(key, geo); mesh.geometry = geo;
}
export function makeHero({ body, r, l, st, cloth, tint, hideHat, scale = 0.78, emissive, fx, hat, cape, wRar = 0, aRar = 0, cos }) {
  const src = A.chars[body];
  const model = SkeletonUtils.clone(src.scene);
  const themed = []; // [메시, 테마]: 재질을 만든 뒤 물들임
  let procCape = null;
  // 모자 · 망토 바꿔 끼우기 (재질은 아래에서 같이 다듬음)
  for (const [kind, choice0, bone, re] of [['hat', hat, 'head', /Hat|Helmet|Hood/], ['cape', cape, 'chest', /Cape/]]) {
    if (!choice0 || choice0 === 'auto') continue;
    const [choice, th] = splitKey(choice0);
    const b = model.getObjectByName(bone);
    if (!b) continue;
    for (const c of [...b.children]) if (((c.isMesh && !c.isSkinnedMesh) || c.userData.procCape) && re.test(c.name)) b.remove(c);
    if (kind === 'cape' && PROC_CAPES.has(choice)) { const m = makeCape(choice); b.add(m); procCape = m; if (th && typeof th === 'object') themed.push([m, th]); continue; }
    const a = ACC[kind][choice];
    const tpl = a && A.chars[a[0]]?.scene.getObjectByName(a[1]);
    if (tpl) { const m = tpl.clone(); b.add(m); if (th && typeof th === 'object') themed.push([m, th]); }
  }
  // 옷 갈아입기: 상의(몸통 · 팔) · 하의(다리)를 다른 몸에서 빌려 입음 (같은 뼈대라 그대로 맞음)
  for (const [part, re] of [['top', /_(Body|ArmLeft|ArmRight|Cloak)$/], ['bottom', /_(LegLeft|LegRight)$/]]) {
    const [ok, th] = splitKey(cos && cos[part]);
    const from = OUTFIT[ok];
    if (!from || !A.chars[from]) continue;
    const rig = model.getObjectByName('Rig') || model;
    const old = []; model.traverse((o) => { if (o.isSkinnedMesh && re.test(o.name)) old.push(o); });
    if (from !== body) {
      for (const o of old) o.parent.remove(o);
      const donor = SkeletonUtils.clone(A.chars[from].scene), add = [];
      donor.traverse((o) => { if (o.isSkinnedMesh && re.test(o.name)) add.push(o); });
      for (const o of add) {
        const bones = o.skeleton.bones.map((bn) => model.getObjectByName(bn.name));
        if (bones.some((x) => !x)) continue;
        o.bind(new THREE.Skeleton(bones, o.skeleton.boneInverses.map((m) => m.clone())), o.bindMatrix.clone());
        o.parent.remove(o); rig.add(o);
        if (th && typeof th === 'object') themed.push([o, th]);
      }
      // 망토를 따로 고르지 않았으면 망토도 상의를 따라감
      if (part === 'top' && (!cape || cape === 'auto')) {
        const ch = model.getObjectByName('chest');
        if (ch) {
          for (const c of [...ch.children]) if (c.isMesh && !c.isSkinnedMesh && /Cape/.test(c.name)) ch.remove(c);
          const dc = A.chars[from].scene.getObjectByName('chest'), tp = dc && dc.children.find((c) => c.isMesh && /Cape/.test(c.name));
          if (tp) { const m = tp.clone(); ch.add(m); if (th && typeof th === 'object') themed.push([m, th]); }
        }
      }
    } else if (th && typeof th === 'object') for (const o of old) themed.push([o, th]);
  }
  // 옷 같은 코스튬(잠옷 · 세일러복 · 한복 …): 원래 옷(갑옷 · 망토)을 벗고 맨 몸에서 그 옷으로 갈아입음
  const [suitK] = splitKey(cos && cos.suit), SB = SUIT_BODY[suitK];
  if (SB) dressSuit(model, body, SB, cos, cape, hat);
  const mats = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    if (o.userData.suitMat) { const t = o.userData.suitMat; if (tint) t.color.set(tint); mats.push(t); o.material = t; o.castShadow = true; o.frustumCulled = false; return; }
    let m = o.material;
    const map = m.map ? filterTex(recolorTex(m.map, cloth), fx) : null;
    const t = toon(m).clone();
    if (map) t.map = map;
    if (/_Head$/.test(o.name) && m.map && cos && cos.hair && !['none', 'auto', ''].includes(splitKey(cos.hair)[0]) && !(cos.hat && /hood$|^pumpkin$|cap$/.test(splitKey(cos.hat)[0] || ''))) flattenHair(o, m.map);
    if (cos && cos.hc && t.map && /_Head$/.test(o.name)) t.map = hairTex(o, t.map, cos.hc);
    if (tint) t.color.set(tint);
    if (emissive) { t.emissive.set(emissive); t.emissiveIntensity = 0.25; }
    o.material = t; mats.push(t);
    o.castShadow = true; o.frustumCulled = false;
  });
  for (const [m, th] of themed) applyTheme(m, th, { deco: false, tint: true });
  // 원래 들고 있던 물건 · 모자 정리
  for (const slot of ['handslotl', 'handslotr']) { const hs = model.getObjectByName(slot); if (hs) for (const c of [...hs.children]) hs.remove(c); }
  // 마법사 모자는 챙이 넓어서 위에서 보면 몸을 가려요 → 조금 작게
  model.traverse((o) => { if (/_Hat$/.test(o.name)) { if (hideHat) o.visible = false; else if (/Mage_Hat$/.test(o.name)) o.scale.multiplyScalar(0.72); } });
  // 갑옷 희귀도 → 망토 색이 물듦 (영웅 이상은 은은히 빛남)
  if (aRar > 0) model.traverse((o) => { if (o.isMesh && /Cape/.test(o.name)) { o.material.color.lerp(new THREE.Color(RARITY_COLORS[aRar]), 0.5); if (aRar >= 3) { o.material.emissive.set(RARITY_COLORS[aRar]); o.material.emissiveIntensity = 0.25; } } });
  const attach = (slot, name) => {
    const tpl = name && A.gear[name]; const hs = model.getObjectByName(slot);
    if (!tpl || !hs) return null;
    const w = tpl.clone(true); hs.add(w);
    w.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); if (tint) o.material.color.set(tint); if (fx && o.material.map) o.material.map = filterTex(o.material.map, fx); mats.push(o.material); } });
    return w;
  };
  const wr = attach('handslotr', r), wl = attach('handslotl', l);
  // 무기 희귀도 → 무기가 그 색으로 빛남
  if (wRar >= 2) for (const w of [wr, wl]) if (w) w.traverse((o) => { if (o.isMesh) { o.material.emissive.set(RARITY_COLORS[wRar]); o.material.emissiveIntensity = [0, 0, 0.3, 0.5, 0.75][wRar]; } });
  const live = cos ? attachCosmetics(model, cos, mats) : [];
  if (procCape) live.push(procCape);
  const inner = new THREE.Group(); inner.add(model); inner.rotation.y = Math.PI / 2; inner.scale.setScalar(scale);
  return { inner, model, mats, st: st || '1h', wr, wl, wRar, live, ctl: new HeroAnim(model, st || '1h') };
}

/** 사람 모양 동작: 다리(L) 와 상체(U) 를 따로 섞음 */
export class HeroAnim {
  constructor(root, st) {
    this.mixer = new THREE.AnimationMixer(root);
    this.st = st; this.cur = { U: null, L: null }; this.one = null; this.dead = false; this.swingN = 0; this.moving = false;
    this.idle = st === '2h' ? '2H_Melee_Idle' : 'Idle';
    this.set('U', this.idle, 0); this.set('L', this.idle, 0);
    this.mixer.update(Math.random() * 2);
  }
  action(name, part) {
    const c = A.clips[name] || A.clips.Idle;
    return this.mixer.clipAction(part === 'U' ? c.U : part === 'L' ? c.L : c.full);
  }
  set(part, name, fade = 0.15, once = false, speed = 1) {
    const a = this.action(name, part);
    if (this.cur[part] === a && !once) return a;
    if (once) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } else a.setLoop(THREE.LoopRepeat, Infinity);
    a.timeScale = speed;
    a.reset().setEffectiveWeight(1);
    if (fade) a.fadeIn(fade);
    a.play();
    const old = this.cur[part];
    if (old && old !== a) { if (fade) old.fadeOut(fade); else old.stop(); }
    this.cur[part] = a;
    return a;
  }
  /** 한 번 하는 동작: kind = swing | cast | raise | shoot | dash | hit | attack(몬스터) */
  trigger(kind) {
    if (this.dead) return;
    let name, dur;
    if (kind === 'swing' || kind === 'attack') { const L = SWING[this.st] || SWING['1h']; name = L[this.swingN++ % L.length]; dur = 0.5; }
    else if (kind === 'shoot') { name = this.st === 'xbow2' ? '2H_Ranged_Shoot' : this.st === 'xbow1' ? '1H_Ranged_Shoot' : 'Throw'; dur = 0.45; }
    else if (kind === 'cast') { name = 'Spellcast_Shoot'; dur = 0.55; }
    else if (kind === 'raise') { name = 'Spellcast_Raise'; dur = 0.75; }
    else if (kind === 'summon') { name = 'Spellcast_Summon'; dur = 0.9; }
    else if (kind === 'dash') { name = 'Dodge_Forward'; dur = 0.4; }
    else if (kind === 'hit') { if (this.one) return; name = 'Hit_A'; dur = 0.35; }
    else if (kind === 'cheer') { name = 'Cheer'; dur = 1.6; }
    else return;
    const c = A.clips[name]; if (!c) return;
    const speed = c.dur / dur;
    this.one = { name, t: 0, dur, speed, full: kind === 'dash' };
    this.set('U', name, 0.06, true, speed);
    if (!this.moving || this.one.full) this.set('L', name, 0.06, true, speed);
  }
  update(dt, moving, dead, runSpeed = 1) {
    this.moving = moving;
    if (dead && !this.dead) { this.dead = true; this.one = null; this.set('U', 'Death_A', 0.1, true); this.set('L', 'Death_A', 0.1, true); }
    else if (!dead && this.dead) { this.dead = false; this.one = { name: 'Lie_StandUp', t: 0, dur: 0.9, speed: A.clips.Lie_StandUp.dur / 0.9, full: true }; this.set('U', 'Lie_StandUp', 0.05, true, this.one.speed); this.set('L', 'Lie_StandUp', 0.05, true, this.one.speed); }
    if (!this.dead) {
      const loco = moving ? 'Running_A' : (this.work && A.clips[this.work.name] ? this.work.name : this.idle);
      if (this.one) {
        this.one.t += dt;
        if (this.one.t >= this.one.dur) this.one = null;
      }
      if (this.one) {
        if (moving && !this.one.full) { const a = this.set('L', loco, 0.12); a.timeScale = runSpeed; }
      } else {
        const fade = 0.16;
        const u = this.set('U', loco, fade), l = this.set('L', loco, fade);
        if (moving) { u.timeScale = runSpeed; l.timeScale = runSpeed; } else { const ws = this.work ? this.work.speed || 1 : 1; u.timeScale = ws; l.timeScale = ws; }
      }
    }
    this.mixer.update(dt);
  }
}

// ───────── 몬스터 ─────────
// m: 귀여운 몬스터 모델, hero: 사람 모양(해골·기사) 모델. s: 크기 보정, tint: 색 곱하기
export const MOBM = {
  shroom: { m: 'mushroom', s: 1.0 }, bunny: { m: 'panda', s: 0.95 }, sprout: { m: 'cactus', s: 0.9 },
  wolf: { m: 'deer', s: 0.95 }, turtle: { m: 'tree', s: 0.85 }, goblin: { m: 'greendemon', s: 0.95 },
  skeleton: { hero: 'Skeleton_Warrior', r: 'Skeleton_Blade', l: 'Skeleton_Shield_Small_A', st: '1h' },
  wraith: { m: 'ghost', s: 1.0, tint: '#d8e4ff', glow: '#a0b8ff' }, gargoyle: { m: 'demon', s: 0.95, fx: { sat: 0.12, val: 1.25 } },
  crab: { m: 'crab', s: 0.85, fx: { sat: 1.1, val: 1.25 } }, bat: { m: 'bat', s: 0.8 },
  cgolem: { m: 'alientall', s: 0.9, fx: { hue: 190, sat: 0.6, val: 1.7 }, glow: '#80e0ff' },
  lizard: { m: 'dragon', s: 0.75, fx: { hue: 18, sat: 1.1 } }, imp: { m: 'demon', s: 0.9, glow: '#ff7040' }, ogre: { m: 'yeti', s: 0.85, fx: { hue: 28, sat: 0.7, val: 0.85 } },
  icewolf: { m: 'deer', s: 0.95, fx: { hue: 205, sat: 0.45, val: 1.3 } }, yeti: { m: 'yeti', s: 0.9 }, frostwisp: { m: 'ghost', s: 0.95, tint: '#b8f4ff', glow: '#80e8ff' },
  shadowk: { hero: 'Knight', r: '1H_Sword', l: 'Spike_Shield', st: '1h', fx: { hue: 270, sat: 0.6, val: 0.45, all: true }, emissive: '#3a1868' },
  starsp: { m: 'skull', s: 1.0, fx: { hue: 48, sat: 1.4, val: 1.2 }, glow: '#ffe080' }, voidb: { m: 'cthulhu', s: 0.75, fx: { hue: 285, sat: 0.8, val: 1.6 }, glow: '#c080ff' },
  b_shroom: { m: 'mushroom', s: 0.75 }, b_goblin: { m: 'greendemon', s: 0.75 },
  b_abbot: { hero: 'Skeleton_Mage', r: 'Skeleton_Staff', st: 'staff', fx: { hue: 320, sat: 1.2 }, emissive: '#601040' },
  b_crystal: { m: 'cyclops', s: 0.75, fx: { hue: 195, sat: 0.9, val: 1.15 }, glow: '#80f0ff' }, b_wyvern: { m: 'dragon', s: 0.6, fx: { hue: 8, sat: 1.2 } },
  b_queen: { hero: 'Mage', r: '2H_Staff', st: 'staff', cloth: '#6898e8', fx: { sat: 0.7, val: 1.15 }, emissive: '#2050a0' },
  b_lord: { hero: 'Knight', r: '2H_Sword', st: '2h', fx: { hue: 275, sat: 0.7, val: 0.4 }, emissive: '#6020a0' },
  skel: { hero: 'Skeleton_Minion', r: 'Skeleton_Blade', st: '1h' }, hawk: { m: 'bird', s: 1, k: 0.12 },
  // 2장 몬스터 (같은 CC0 모델을 새 색으로)
  bogshroom: { m: 'mushroom', s: 1.0, fx: { hue: 95, sat: 0.8, val: 0.9 }, glow: '#a0ff80' }, bogtree: { m: 'tree', s: 0.95, fx: { hue: 70, sat: 0.5, val: 0.6 } }, wisp: { m: 'ghost', s: 0.9, tint: '#c8ffc0', glow: '#80ff90' },
  scarab: { m: 'crab', s: 0.9, fx: { hue: 42, sat: 1.3, val: 1.3 }, glow: '#ffd060' }, mummy: { hero: 'Skeleton_Minion', r: 'Skeleton_Blade', st: '1h', fx: { hue: 40, sat: 0.4, val: 1.1, all: true } }, sandimp: { m: 'demon', s: 0.85, fx: { hue: 38, sat: 1.1, val: 1.2 } },
  skybird: { m: 'bird', s: 1.3, k: 0.12, fx: { hue: 52, sat: 0.8, val: 1.4 }, glow: '#fff080' }, cloudsp: { m: 'ghost', s: 0.95, tint: '#fff4fa', glow: '#ffd0f0' }, thunderg: { m: 'alientall', s: 0.95, fx: { hue: 225, sat: 0.7, val: 1.3 }, glow: '#ffe060' },
  magmab: { m: 'cyclops', s: 0.6, fx: { hue: 12, sat: 1.3, val: 1.0 }, glow: '#ff7020' }, firedemon: { m: 'greendemon', s: 0.95, fx: { hue: 5, sat: 1.2, val: 1.0 }, glow: '#ff5020' }, cinder: { m: 'skull', s: 1.0, fx: { hue: 22, sat: 1.4, val: 1.2 }, glow: '#ff8030' },
  dreamk: { hero: 'Knight', r: '1H_Sword', l: 'Spike_Shield', st: '1h', fx: { hue: 310, sat: 0.6, val: 1.0, all: true }, emissive: '#602060' }, nightm: { m: 'cthulhu', s: 0.8, fx: { hue: 300, sat: 0.9, val: 1.2 }, glow: '#ff80e0' }, dwyrm: { m: 'dragon', s: 0.7, fx: { hue: 275, sat: 0.6, val: 1.4 }, glow: '#e0c0ff' },
  b_hydra: { m: 'cthulhu', s: 0.7, fx: { hue: 100, sat: 0.9, val: 1.0 }, glow: '#a0ff70' },
  b_pharaoh: { hero: 'Skeleton_Mage', r: 'Skeleton_Staff', st: 'staff', fx: { hue: 45, sat: 1.4, val: 1.25 }, emissive: '#806010' },
  b_storm: { m: 'dragon', s: 0.62, fx: { hue: 220, sat: 1.0, val: 1.2 }, glow: '#ffe060' },
  b_titan: { m: 'cyclops', s: 0.85, fx: { hue: 10, sat: 1.3, val: 0.95 }, glow: '#ff6020' },
  b_dream: { hero: 'Mage', r: '2H_Staff', st: 'staff', cloth: '#e0a0f0', fx: { hue: 300, sat: 0.6, val: 1.15 }, emissive: '#8030a0' },
  // 3장
  seacrab: { m: 'crab', s: 0.9, fx: { hue: 5, sat: 1.2, val: 1.2 } }, gull: { m: 'bird', s: 1.2, k: 0.12, fx: { sat: 0.2, val: 1.5 } }, jelly: { m: 'ghost', s: 0.95, tint: '#ffc0ec', glow: '#ff90e0' },
  drowned: { hero: 'Skeleton_Warrior', r: 'Skeleton_Blade', l: 'Skeleton_Shield_Small_A', st: '1h', fx: { hue: 170, sat: 0.5, val: 0.9, all: true }, emissive: '#104040' }, coralg: { m: 'alientall', s: 0.95, fx: { hue: 8, sat: 0.8, val: 1.6 }, glow: '#ffb0a0' }, siren: { m: 'ghost', s: 1.0, tint: '#a0fff0', glow: '#40e0d0' },
  angler: { m: 'cthulhu', s: 0.8, fx: { hue: 225, sat: 0.7, val: 0.7 }, glow: '#ffe060' }, deepeye: { m: 'cyclops', s: 0.55, fx: { hue: 215, sat: 0.9, val: 1.0 }, glow: '#80f0ff' }, pearl: { m: 'skull', s: 1.0, fx: { sat: 0.1, val: 1.5 }, glow: '#c0e0ff' },
  bonedeer: { m: 'deer', s: 0.95, fx: { sat: 0.05, val: 1.5 } }, ghoul: { hero: 'Skeleton_Rogue', r: 'Skeleton_Blade', st: '1h', fx: { hue: 140, sat: 0.3, val: 0.9, all: true } }, bonedrake: { m: 'dragon', s: 0.7, fx: { sat: 0.1, val: 1.6 }, glow: '#70f0c0' },
  tritonk: { hero: 'Knight', r: '1H_Sword', l: 'Round_Shield', st: '1h', fx: { hue: 185, sat: 0.6, val: 0.9, all: true }, emissive: '#104858' }, kraken: { m: 'cthulhu', s: 0.8, fx: { hue: 280, sat: 0.9, val: 1.1 }, glow: '#ff80a0' }, abyssimp: { m: 'demon', s: 0.85, fx: { hue: 220, sat: 1.0, val: 1.0 }, glow: '#4080ff' },
  b_crabking: { m: 'crab', s: 0.8, fx: { hue: 35, sat: 1.3, val: 1.3 }, glow: '#ff6040' }, b_siren: { hero: 'Mage', r: '2H_Staff', st: 'staff', cloth: '#40c0b0', fx: { hue: 170, sat: 0.6, val: 1.1 }, emissive: '#106060' },
  b_abyss: { m: 'cthulhu', s: 0.72, fx: { hue: 225, sat: 0.8, val: 0.6 }, glow: '#ffe060' }, b_whale: { m: 'dragon', s: 0.62, fx: { sat: 0.1, val: 1.6 }, glow: '#70f0c0' },
  b_nereus: { hero: 'Knight', r: '2H_Sword', st: '2h', fx: { hue: 185, sat: 0.7, val: 0.85 }, emissive: '#106070' },
  // 4장
  windsp: { m: 'ghost', s: 0.95, tint: '#d0ffe8', glow: '#80ffc0' }, harpy: { m: 'bird', s: 1.4, k: 0.12, fx: { hue: 275, sat: 0.6, val: 1.2 } }, stoneg: { m: 'alientall', s: 1.0, fx: { sat: 0.1, val: 1.1 }, glow: '#80e0ff' },
  gearbot: { hero: 'Knight', r: '1H_Axe', l: 'Badge_Shield', st: '1h', fx: { hue: 32, sat: 0.7, val: 1.0, all: true }, emissive: '#402000' }, clockimp: { m: 'greendemon', s: 0.9, fx: { hue: 38, sat: 0.8, val: 1.1 } }, tickbat: { m: 'bat', s: 0.85, fx: { hue: 45, sat: 1.2, val: 1.4 } },
  aurdeer: { m: 'deer', s: 1.0, fx: { hue: 160, sat: 0.6, val: 1.4 }, glow: '#a0ffd0' }, snowg: { m: 'yeti', s: 0.95, fx: { hue: 190, sat: 0.5, val: 1.2 } }, aurwisp: { m: 'ghost', s: 0.95, tint: '#a0ffd0', glow: '#c080ff' },
  nebshroom: { m: 'mushroom', s: 1.0, fx: { hue: 260, sat: 0.9, val: 1.1 }, glow: '#c0a0ff' }, nebtree: { m: 'tree', s: 0.95, fx: { hue: 250, sat: 0.7, val: 0.9 }, glow: '#a0c0ff' }, comet: { m: 'skull', s: 1.0, fx: { hue: 210, sat: 0.8, val: 1.4 }, glow: '#c0e0ff' },
  seraph: { hero: 'Knight', r: '2H_Sword', st: '2h', fx: { hue: 45, sat: 0.3, val: 1.4, all: true }, emissive: '#806020' }, geneye: { m: 'cyclops', s: 0.55, fx: { hue: 45, sat: 0.2, val: 1.7 }, glow: '#ffe080' }, chaos: { m: 'cthulhu', s: 0.85, fx: { sat: 0.2, val: 0.35 }, glow: '#ff4080' },
  b_harpyq: { m: 'bird', s: 2.6, k: 0.12, fx: { hue: 280, sat: 0.8, val: 1.1 }, glow: '#ffe060' }, b_clock: { m: 'alientall', s: 0.8, fx: { hue: 32, sat: 0.8, val: 1.1 }, glow: '#80f0ff' },
  b_frostd: { m: 'dragon', s: 0.62, fx: { hue: 190, sat: 0.6, val: 1.5 }, glow: '#c080ff' }, b_witch: { hero: 'Skeleton_Mage', r: 'Skeleton_Staff', st: 'staff', fx: { hue: 265, sat: 1.0, val: 1.1 }, emissive: '#402080' },
  b_astra: { hero: 'Mage', r: '2H_Staff', st: 'staff', cloth: '#fff0c0', fx: { hue: 45, sat: 0.5, val: 1.3 }, emissive: '#806020' },
  goldbun: { m: 'panda', s: 0.95, fx: { hue: 45, sat: 1.4, val: 1.5 }, glow: '#ffe060' }, sorb: { m: 'ghost', s: 0.8, tint: '#ffb0ff', glow: '#ff60ff' },
  bknight: { hero: 'Skeleton_Warrior', r: 'Skeleton_Blade', l: 'Skeleton_Shield_Small_A', st: '1h', fx: { hue: 265, sat: 0.5, val: 0.9 }, emissive: '#402060' },
  shade: { hero: 'Rogue_Hooded', r: '1H_Sword', st: '1h', fx: { hue: 270, sat: 0.6, val: 0.45, all: true }, emissive: '#3a1868' },
};
const MOB_K = 0.0085;
export function makeMob(def) {
  const spec = MOBM[def.id];
  if (!spec) return null;
  const size = def.size || 1;
  if (spec.hero) {
    const h = makeHero({ body: spec.hero, r: spec.r, l: spec.l, st: spec.st, cloth: spec.cloth, tint: spec.tint, emissive: spec.emissive, fx: spec.fx, scale: 0.72 * size });
    return { ...h, hero: true };
  }
  const g = A.mobs[spec.m];
  const model = SkeletonUtils.clone(g.scene);
  const mats = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    const t = toon(o.material).clone();
    if (spec.tint) t.color.set(spec.tint);
    if (spec.fx && t.map) t.map = filterTex(t.map, spec.fx);
    o.material = t; mats.push(t); o.castShadow = true; o.frustumCulled = false;
  });
  const inner = new THREE.Group(); inner.add(model); inner.rotation.y = Math.PI / 2;
  inner.scale.setScalar((spec.k || MOB_K) * (spec.s || 1) * size);
  return { inner, model, mats, glow: spec.glow, ctl: new MobAnim(model, g.animations), spec };
}

/** 귀여운 몬스터 동작 */
export class MobAnim {
  constructor(root, clips) {
    this.mixer = new THREE.AnimationMixer(root);
    this.clips = Object.fromEntries(clips.map((c) => [c.name, c]));
    const has = (n) => this.clips[n];
    this.idle = has('Idle') ? 'Idle' : has('Flying') ? 'Flying' : clips[0] && clips[0].name;
    this.walk = has('Walk') ? 'Walk' : has('Flying') ? 'Flying' : null;
    this.bite = has('Bite_Front') ? 'Bite_Front' : has('Bite_InPlace') ? 'Bite_InPlace' : null;
    this.cur = null; this.one = null; this.dead = false;
    this.procWalk = !this.walk; // 걷는 동작이 없으면 통통 튀며 걷기
    if (this.idle) { this.play(this.idle, 0); this.mixer.update(Math.random() * 2); }
  }
  play(name, fade = 0.15, once = false, speed = 1) {
    const c = this.clips[name]; if (!c) return null;
    const a = this.mixer.clipAction(c);
    if (this.cur === a && !once) return a;
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity); a.clampWhenFinished = once;
    a.timeScale = speed; a.reset().setEffectiveWeight(1); if (fade) a.fadeIn(fade); a.play();
    if (this.cur && this.cur !== a) { if (fade) this.cur.fadeOut(fade); else this.cur.stop(); }
    this.cur = a; return a;
  }
  trigger(kind) {
    if (this.dead) return;
    const name = kind === 'hit' ? (this.one ? null : 'HitRecieve') : kind === 'cast' ? (this.clips.Bite_InPlace ? 'Bite_InPlace' : this.bite) : this.bite;
    if (!name || !this.clips[name]) return;
    const dur = kind === 'hit' ? 0.3 : 0.45;
    this.one = { t: 0, dur };
    this.play(name, 0.05, true, this.clips[name].duration / dur);
  }
  die() { this.dead = true; if (this.clips.Death) this.play('Death', 0.05, true, 1.3); }
  update(dt, moving) {
    if (!this.dead) {
      if (this.one) { this.one.t += dt; if (this.one.t >= this.one.dur) this.one = null; }
      if (!this.one) { const a = this.play(moving && this.walk ? this.walk : this.idle, 0.15); if (a) a.timeScale = moving && this.walk === 'Walk' ? 1.6 : 1; }
    }
    this.mixer.update(dt);
  }
}

// ───────── 소품 (지역마다 하나로 합쳐 그림) ─────────
const R = (rnd, a, b) => a + rnd() * (b - a);
const pick = (rnd, arr) => arr[Math.floor(rnd() * arr.length) % arr.length];
/** 소품 종류 → [[묶음, 모델 이름, 크기, 색]] (없으면 null = 직접 만든 도형 사용) */
export function propModel(k, theme, rnd, p) {
  const snow = theme === 'snow', star = theme === 'star', canyon = theme === 'canyon', abbey = theme === 'abbey';
  const T2 = { swamp: '#6a7858', desert: '#f8e0a8', sky: '#e8f4ff', volcano: '#a07060', dream: '#ffd0f8', beach: '#f0ffe0', beachtown: '#f0ffe0', sunken: '#90d0c8', deep: '#6080c0', bone: '#e8e0d0', abyss: '#7090c0', skytown: '#f0f8ff', wind: '#e0ffe8', clock: '#d8b890', aurora: '#e0fff8', nebula: '#b8a0ff', genesis: '#fff4d8' }[theme];
  const tint = snow ? '#f0f8ff' : star ? '#c8b8ff' : canyon ? '#f0c8a0' : abbey ? '#c8d0c0' : T2 || null;
  switch (k) {
    case 'tree': {
      if (star) return null;
      const n = pick(rnd, ['tree_single_A', 'tree_single_B', 'tree_single_B', 'trees_B_small']);
      return [['nature', n, R(rnd, 2.4, 3.0) * (n.startsWith('trees') ? 0.85 : 1), tint]];
    }
    case 'pine': return [['nature', pick(rnd, ['tree_single_A', 'trees_A_small']), R(rnd, 2.4, 3.0), tint]];
    case 'snowpine': return [['nature', pick(rnd, ['tree_single_A', 'trees_A_small', 'tree_single_B']), R(rnd, 2.4, 3.0), '#e8f4ff']];
    case 'rock': return [['nature', pick(rnd, ['rock_single_A', 'rock_single_B', 'rock_single_C', 'rock_single_D', 'rock_single_E']), R(rnd, 4.5, 6), snow ? '#f4f8ff' : star ? '#b8a8e8' : canyon ? '#e8b090' : theme === 'cave' ? '#a8b0d0' : T2 || null]];
    case 'stump': return [['nature', 'tree_single_A_cut', R(rnd, 4, 5), null]];
    case 'deadtree': return [['spooky', pick(rnd, ['tree_dead_large', 'tree_dead_medium', 'tree_dead_small']), R(rnd, 0.6, 0.75), canyon ? '#c09070' : T2 || null]];
    case 'grave': return [['spooky', pick(rnd, ['grave_A', 'grave_B', 'gravestone', 'gravemarker_A']), R(rnd, 0.5, 0.6), null]];
    case 'pillar': return star ? [['spooky', 'pillar', 0.5, '#c8b8ff']] : [['dungeon', pick(rnd, ['pillar', 'pillar_decorated']), 0.45, T2 || null]];
    case 'ruin': return [['dungeon', pick(rnd, ['rubble_large', 'rubble_half']), 0.38, null], ['spooky', 'arch', 0.5, null, [0, 0, -0.6]]];
    case 'fence': return [['town', 'fence_wood_straight', 4.2, null, [0, 0, 0], Math.PI / 2]];
    case 'house': {
      const col = { '#d86848': 'red', '#5878b8': 'blue', '#68a058': 'green', '#c89838': 'yellow' }[p.c] || 'red';
      const kind = col === 'red' ? 'building_home_A_red' : col === 'blue' ? 'building_home_B_blue' : col === 'green' ? 'building_home_A_green' : 'building_home_B_yellow';
      return [['town', kind, 5.6, null]];
    }
    case 'barrel': return [['town', 'barrel', 4.5, null]];
    case 'cart': return [['town', 'wheelbarrow', 5.5, null]];
    case 'lamp': return [['spooky', 'post_lantern', 0.75, null]];
    case 'well': return [['town', 'building_well_blue', 5.0, null]];
    case 'market': return [['town', 'building_market_blue', 4.2, null]];
    case 'tavern': return [['town', 'building_tavern_red', 4.6, null]];
    case 'smith': return [['town', 'building_blacksmith_green', 4.4, null]];
    case 'crates': return [['town', pick(rnd, ['crate_A_big', 'crate_B_small']), 4.5, null]];
    case 'tent': return [['town', 'tent', 5, null]];
    case 'rack': return [['town', 'weaponrack', 4.5, null]];
    case 'torch': return [['dungeon', 'torch_lit', 0.8, null]];
    default: return null;
  }
}
const propCache = new Map();
/** 모델 노드 → [{geo(원점 기준), mat}] */
export function propPieces(pack, name) {
  const key = pack + '/' + name;
  if (propCache.has(key)) return propCache.get(key);
  const g = A.packs[pack]; const node = g && g.scene.getObjectByName(name);
  if (!node) { propCache.set(key, null); return null; }
  g.scene.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(node.matrixWorld).invert();
  const out = [];
  node.traverse((o) => {
    if (!o.isMesh) return;
    const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    // 압축(정수로 줄인) 좌표를 실수로 풀어야 변환·합치기가 됨
    let geo = new THREE.BufferGeometry();
    for (const a of ['position', 'normal', 'uv']) {
      const src = o.geometry.attributes[a]; if (!src) continue;
      const n = src.count, sz = src.itemSize, arr = new Float32Array(n * sz);
      for (let i = 0; i < n; i++) for (let j = 0; j < sz; j++) arr[i * sz + j] = src.getComponent(i, j);
      geo.setAttribute(a, new THREE.BufferAttribute(arr, sz));
    }
    if (o.geometry.index) geo.setIndex(o.geometry.index.clone());
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    geo.applyMatrix4(m);
    if (geo.index) geo = geo.toNonIndexed();
    if (!geo.attributes.normal) geo.computeVertexNormals();
    out.push({ geo, mat: o.material });
  });
  propCache.set(key, out);
  return out;
}
