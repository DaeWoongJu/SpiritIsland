'use strict';
// 별빛 순례자 — 게임 데이터 (클래스·스킬·몬스터·지역·아이템·퀘스트)
// 모두 이 게임을 위해 새로 만든 설정입니다.

// ───────────── 기본 수치 ─────────────
const MAX_LV = 210;
const CLASS_MAX = 10; // 한 랭크의 클래스 레벨 최대
const MAX_RANK = 6;
/** 랭크마다 전직에 필요한 기본 레벨 (5·6랭크는 후반 장에서) */
const RANK_LV = [0, 1, 10, 30, 55, 95, 140];
const SKILL_MAX = 5;
const STATS = ['str', 'con', 'int', 'spr', 'dex'];
const STAT_NAMES = { str: '힘', con: '체력', int: '지능', spr: '정신', dex: '민첩' };
const STAT_DESC = {
  str: '물리 공격력이 오릅니다.',
  con: '최대 HP와 방어력이 오릅니다.',
  int: '마법 공격력과 SP가 오릅니다.',
  spr: 'SP·회복량·마법 방어와 SP 회복 속도가 오릅니다.',
  dex: '치명타 확률과 공격 속도가 오릅니다.',
};

/** 다음 레벨까지 필요한 경험치 */
// 15레벨부터 점점 더 많이 필요해요 (60레벨에서 약 2배, 100레벨에서 약 3배) — 진득하게 올라가는 맛
const expNeed = (lv) => Math.round((30 + lv * lv * 4.5) * (1 + Math.max(0, lv - 15) * 0.025));
/** 클래스 경험치: 랭크가 높을수록 많이 필요 */
const classNeed = (rank, clv) => { const eq = 15 * (rank - 1) + clv * 1.5; return Math.round((30 + eq * eq * 4.5) * 0.75 * (rank >= 5 ? (rank - 3) * 2.5 : 1)); };

// ───────────── 클래스 · 스킬 ─────────────
// kind: arc(앞쪽 부채꼴) proj(투사체) circle(지점 범위) nova(내 주변) zone(장판) line(직선) dash(돌진)
//       blink(순간이동) buff(강화) heal(회복) summon(소환) chain(연쇄) trap(덫) revive(부활) mark(지정 약화)
// dmg: 'p' 물리 / 'm' 마법.  mult: 공격력 배율 (스킬 레벨마다 +25%)
const BASE = {
  sw: { name: '검사', icon: '⚔️', color: '#e0704a', weapon: 'sword', growth: { str: 1.2, con: 1.0, int: 0.1, spr: 0.3, dex: 0.5 }, start: { str: 9, con: 8, int: 3, spr: 4, dex: 6 },
    desc: '앞에 서서 적을 베어 넘기는 근접 전사. 튼튼하고 묵직합니다.',
    basic: { kind: 'arc', dmg: 'p', mult: 1, range: 2.3, angle: 130, color: '#ffe0b0' } },
  mg: { name: '마법사', icon: '🔮', color: '#7a78f0', weapon: 'staff', growth: { str: 0.1, con: 0.5, int: 1.4, spr: 0.8, dex: 0.3 }, start: { str: 3, con: 5, int: 10, spr: 8, dex: 4 },
    desc: '멀리서 강력한 원소 마법을 퍼붓는 마법사. 몸은 약하지만 범위 공격이 강합니다.',
    basic: { kind: 'proj', dmg: 'm', mult: 0.95, speed: 15, range: 9, radius: 0.5, color: '#a8a0ff' } },
  ar: { name: '궁수', icon: '🏹', color: '#58b858', weapon: 'bow', growth: { str: 0.8, con: 0.6, int: 0.1, spr: 0.3, dex: 1.3 }, start: { str: 7, con: 6, int: 3, spr: 4, dex: 10 },
    desc: '빠른 발과 정확한 화살로 거리를 두고 싸우는 사수. 치명타가 자주 터집니다.',
    basic: { kind: 'proj', dmg: 'p', mult: 1, speed: 22, range: 11, radius: 0.4, color: '#f0f0c0', arrow: true } },
  cl: { name: '성직자', icon: '✨', color: '#f0c848', weapon: 'mace', growth: { str: 0.5, con: 0.8, int: 0.6, spr: 1.3, dex: 0.2 }, start: { str: 6, con: 7, int: 6, spr: 9, dex: 3 },
    desc: '동료를 치유하고 축복하는 사제. 둘이서 할 때 가장 든든합니다.',
    basic: { kind: 'arc', dmg: 'm', mult: 0.95, range: 2.1, angle: 110, color: '#fff2a0' } },
};

const S = (id, name, icon, o) => ({ id, name, icon, sp: 10, cd: 6, ...o });

const CLASSES = {
  // ── 1랭크: 기본 클래스 ──
  sw: { base: 'sw', rank: 1, ...BASE.sw, skills: [
    S('sw_cleave', '내려베기', '🗡', { kind: 'arc', dmg: 'p', mult: 2.2, range: 2.8, angle: 150, sp: 12, cd: 5, color: '#ffd090', desc: '앞쪽 넓은 범위를 힘껏 내려벱니다.', knock: 1.2 }),
    S('sw_thrust', '돌진 찌르기', '💨', { kind: 'dash', dmg: 'p', mult: 1.8, dist: 6, width: 1.4, sp: 14, cd: 8, color: '#ffb070', desc: '앞으로 돌진하며 길 위의 적을 찌릅니다.' }),
    S('sw_crush', '산 쪼개기', '⛰', { kind: 'line', castT: 1.2, dmg: 'p', mult: 5.2, len: 9, width: 2.6, delay: 0.1, sp: 30, cd: 14, status: { stun: 1 }, color: '#ffb050', desc: '[캐스팅 1.2초] 검에 힘을 모았다가 앞으로 땅을 갈라 크게 벱니다. 움직이면 끊겨요.' }),
    S('sw_shout', '도발의 함성', '📣', { kind: 'nova', dmg: 'p', mult: 0.6, radius: 5, sp: 16, cd: 16, taunt: true, buff: { def: 0.3 }, buffDur: 8, color: '#ff9050', desc: '주변 적을 끌어모으고 잠시 방어력이 30% 오릅니다.' }),
  ] },
  mg: { base: 'mg', rank: 1, ...BASE.mg, skills: [
    S('mg_bolt', '에너지 볼트', '🔹', { kind: 'proj', dmg: 'm', mult: 2.3, speed: 17, range: 11, radius: 0.7, sp: 10, cd: 3, explode: 1.6, color: '#88a8ff', desc: '마력 덩어리를 날려 맞은 곳 주변에 피해를 줍니다.' }),
    S('mg_quake', '대지 균열', '🌋', { kind: 'line', dmg: 'm', mult: 2.0, len: 9, width: 2, delay: 0.35, sp: 16, cd: 9, status: { slow: 0.4, dur: 2 }, color: '#d8a060', desc: '앞으로 땅을 갈라 줄지어 선 적을 느리게 만듭니다.' }),
    S('mg_meteor', '메테오', '☄', { kind: 'circle', castT: 1.8, dmg: 'm', mult: 7.5, range: 11, radius: 3.4, delay: 0.5, sp: 40, cd: 18, status: { burn: 0.3, dur: 3 }, color: '#ff7040', desc: '[캐스팅 1.8초] 하늘에서 거대한 운석을 불러 떨어뜨립니다. 움직이면 끊겨요.' }),
    S('mg_shield', '마나 보호막', '🛡', { kind: 'buff', sp: 18, cd: 20, buff: { shield: 1 }, buffDur: 10, color: '#a0c8ff', desc: '마법 공격력에 비례한 보호막을 둘러 피해를 흡수합니다.' }),
  ] },
  ar: { base: 'ar', rank: 1, ...BASE.ar, skills: [
    S('ar_multi', '연속 사격', '🎯', { kind: 'proj', dmg: 'p', mult: 1.2, speed: 24, range: 12, radius: 0.45, count: 3, burst: 0.12, sp: 10, cd: 4, arrow: true, color: '#fff0b0', desc: '화살 세 발을 빠르게 연속으로 쏩니다.' }),
    S('ar_leg', '다리 쏘기', '🦵', { kind: 'proj', dmg: 'p', mult: 1.6, speed: 24, range: 12, radius: 0.45, pierce: true, status: { slow: 0.55, dur: 3 }, sp: 12, cd: 7, arrow: true, color: '#c0ffa0', desc: '꿰뚫는 화살로 맞은 적을 모두 느리게 만듭니다.' }),
    S('ar_snipe', '숨 고른 한 발', '🔭', { kind: 'proj', castT: 1.4, dmg: 'p', mult: 6.0, speed: 40, range: 16, radius: 0.6, pierce: true, critBonus: 30, sp: 28, cd: 12, arrow: true, color: '#ffe060', desc: '[캐스팅 1.4초] 숨을 고르고 꿰뚫는 화살 한 발. 치명타 확률 +30%. 움직이면 끊겨요.' }),
    S('ar_roll', '구르기', '🌀', { kind: 'dash', dist: 5, back: false, mult: 0, sp: 8, cd: 6, color: '#d0ffd0', buff: { spd: 0.35 }, buffDur: 3, desc: '조준한 방향으로 재빨리 구르고 잠시 빨라집니다.' }),
  ] },
  cl: { base: 'cl', rank: 1, ...BASE.cl, skills: [
    S('cl_heal', '치유의 빛', '💖', { kind: 'zone', range: 8, radius: 2.6, dur: 6, tick: 1, heal: 0.6, sp: 18, cd: 12, color: '#90ffb0', desc: '바닥에 빛을 깔아 그 위에 선 동료를 계속 치유합니다.' }),
    S('cl_smite', '신성 타격', '🔆', { kind: 'nova', dmg: 'm', mult: 2.1, radius: 3.4, sp: 14, cd: 6, color: '#fff080', desc: '주변에 신성한 빛을 터뜨립니다.' }),
    S('cl_judge', '심판의 빛', '⚜', { kind: 'circle', castT: 1.5, dmg: 'm', mult: 5.0, range: 10, radius: 3, delay: 0.2, heal: 0, sp: 32, cd: 15, status: { stun: 1.2 }, color: '#fff4a0', desc: '[캐스팅 1.5초] 하늘의 빛 기둥을 내려 적을 기절시킵니다. 움직이면 끊겨요.' }),
    S('cl_bless', '축복', '🙏', { kind: 'buff', party: true, sp: 20, cd: 30, buff: { patk: 0.15, matk: 0.15 }, buffDur: 30, color: '#ffe0a0', desc: '나와 동료의 공격력을 30초 동안 높입니다.' }),
  ] },

  // ── 검사 계열 ──
  guardian: { base: 'sw', name: '수호기사', icon: '🛡️', color: '#5898d8', desc: '방패로 동료를 지키는 기사. 기절과 방어 강화가 특기.', skills: [
    S('gd_bash', '방패 강타', '🛡', { kind: 'arc', dmg: 'p', mult: 2.4, range: 2.6, angle: 100, sp: 14, cd: 7, status: { stun: 1.5 }, color: '#a0d0ff', desc: '방패로 앞의 적을 쳐서 기절시킵니다.' }),
    S('gd_oath', '수호의 맹세', '⛨', { kind: 'buff', party: true, sp: 22, cd: 35, buff: { def: 0.35, mdef: 0.35 }, buffDur: 25, color: '#80b8ff', desc: '나와 동료의 방어력·마법 방어를 크게 높입니다.' }),
    S('gd_wall', '철벽', '🧱', { kind: 'buff', sp: 18, cd: 25, buff: { dmgRed: 0.5 }, buffDur: 6, taunt: 6, color: '#6080c0', desc: '6초 동안 받는 피해가 절반이 되고 주변 적의 시선을 끕니다.' }),
  ] },
  berserker: { base: 'sw', name: '광전사', icon: '🪓', color: '#d84838', desc: '방어를 버리고 공격에 모든 것을 거는 전사.', skills: [
    S('bk_spin', '회전베기', '🌪', { kind: 'nova', dmg: 'p', mult: 1.1, radius: 3.2, hits: 4, interval: 0.25, sp: 18, cd: 9, color: '#ff8060', desc: '빙글빙글 돌며 주변을 네 번 벱니다.' }),
    S('bk_rage', '광폭화', '😤', { kind: 'buff', sp: 15, cd: 30, buff: { patk: 0.35, aspd: 0.3, def: -0.25 }, buffDur: 15, color: '#ff4030', desc: '공격력·공격 속도가 크게 오르지만 방어력이 낮아집니다.' }),
    S('bk_split', '대지 가르기', '⚡', { kind: 'line', dmg: 'p', mult: 3.2, len: 8, width: 2.2, delay: 0.3, sp: 20, cd: 10, status: { stun: 0.8 }, color: '#ffb040', desc: '도끼를 내리쳐 앞으로 일직선의 충격파를 보냅니다.' }),
  ] },
  lancer: { base: 'sw', name: '창기사', icon: '🔱', color: '#c8a038', desc: '긴 창으로 멀리까지 꿰뚫는 기사.', skills: [
    S('ln_pierce', '관통 찌르기', '➶', { kind: 'line', dmg: 'p', mult: 2.8, len: 6, width: 1.3, delay: 0.1, sp: 14, cd: 5, color: '#ffe080', desc: '창으로 앞의 적을 한 줄로 꿰뚫습니다.' }),
    S('ln_throw', '창 투척', '🎯', { kind: 'proj', dmg: 'p', mult: 3.0, speed: 26, range: 14, radius: 0.6, pierce: true, sp: 16, cd: 8, color: '#ffd060', spear: true, desc: '창을 던져 길 위의 모든 적을 꿰뚫습니다.' }),
    S('ln_charge', '돌격', '🐎', { kind: 'dash', dmg: 'p', mult: 3.4, dist: 9, width: 1.8, sp: 20, cd: 12, status: { stun: 1 }, color: '#ffc040', desc: '멀리 돌격해 부딪힌 적을 기절시킵니다.' }),
  ] },
  dancer: { base: 'sw', name: '검무사', icon: '🗡️', color: '#c858c8', desc: '두 자루 검으로 춤추듯 베는 검객. 순간이동과 출혈.', skills: [
    S('dc_storm', '칼날 폭풍', '✴', { kind: 'arc', dmg: 'p', mult: 0.9, range: 3, angle: 200, hits: 5, interval: 0.12, sp: 16, cd: 7, color: '#f0a0ff', desc: '눈에 보이지 않을 만큼 빠르게 다섯 번 벱니다.' }),
    S('dc_shadow', '그림자 베기', '👤', { kind: 'blink', dmg: 'p', mult: 2.6, range: 8, radius: 2.4, sp: 16, cd: 9, color: '#b060ff', desc: '조준한 곳으로 순간이동하며 주변을 벱니다.' }),
    S('dc_bleed', '출혈 베기', '🩸', { kind: 'arc', dmg: 'p', mult: 1.6, range: 2.6, angle: 120, sp: 12, cd: 6, status: { bleed: 0.5, dur: 6 }, color: '#ff4060', desc: '깊게 베어 6초 동안 피를 흘리게 합니다.' }),
  ] },

  // ── 마법사 계열 ──
  pyro: { base: 'mg', name: '화염술사', icon: '🔥', color: '#f06030', desc: '모든 것을 태우는 불꽃의 마법사.', skills: [
    S('py_ball', '화염구', '☄', { kind: 'proj', dmg: 'm', mult: 2.8, speed: 15, range: 11, radius: 0.8, explode: 2.6, status: { burn: 0.35, dur: 4 }, sp: 16, cd: 5, color: '#ff7030', desc: '폭발하는 불덩이를 날려 맞은 곳을 불태웁니다.' }),
    S('py_pillar', '불기둥', '🔥', { kind: 'zone', dmg: 'm', mult: 0.9, range: 9, radius: 2.4, dur: 5, tick: 0.5, sp: 20, cd: 12, color: '#ff5020', desc: '바닥에 불기둥을 세워 그 위의 적을 계속 태웁니다.' }),
    S('py_meteor', '유성 낙하', '🌠', { kind: 'circle', dmg: 'm', mult: 6.0, range: 10, radius: 3.6, delay: 1.1, sp: 30, cd: 22, status: { stun: 1.2 }, color: '#ff9030', desc: '잠시 뒤 하늘에서 거대한 유성이 떨어집니다.' }),
  ] },
  cryo: { base: 'mg', name: '빙결술사', icon: '❄️', color: '#58c8f0', desc: '적을 얼려 꼼짝 못 하게 만드는 마법사.', skills: [
    S('cr_lance', '얼음 창', '🧊', { kind: 'proj', dmg: 'm', mult: 2.6, speed: 20, range: 12, radius: 0.6, pierce: true, status: { slow: 0.5, dur: 3 }, sp: 14, cd: 5, color: '#a0e8ff', desc: '꿰뚫는 얼음 창을 쏘아 적을 느리게 만듭니다.' }),
    S('cr_frost', '서리 폭발', '💠', { kind: 'nova', dmg: 'm', mult: 2.2, radius: 4, sp: 18, cd: 11, status: { freeze: 2.2 }, color: '#c0f0ff', desc: '주변을 순식간에 얼려 적을 얼음에 가둡니다.' }),
    S('cr_blizzard', '눈보라', '🌨', { kind: 'zone', dmg: 'm', mult: 0.7, range: 10, radius: 3.6, dur: 6, tick: 0.5, status: { slow: 0.6, dur: 1 }, sp: 24, cd: 15, color: '#d0f4ff', desc: '넓은 곳에 눈보라를 일으켜 적을 느리게 하며 피해를 줍니다.' }),
  ] },
  storm: { base: 'mg', name: '뇌전술사', icon: '⚡', color: '#f0d838', desc: '번개를 다루는 마법사. 여러 적을 한꺼번에 노립니다.', skills: [
    S('st_chain', '연쇄 번개', '⚡', { kind: 'chain', dmg: 'm', mult: 2.2, range: 10, jumps: 5, jumpRange: 5, sp: 16, cd: 5, color: '#fff060', desc: '번개가 적에서 적으로 다섯 번 튀어 다닙니다.' }),
    S('st_bolt', '낙뢰', '🌩', { kind: 'circle', dmg: 'm', mult: 3.4, range: 10, radius: 2.6, delay: 0.45, sp: 18, cd: 8, status: { stun: 1.4 }, color: '#ffff90', desc: '조준한 곳에 벼락을 내리꽂아 기절시킵니다.' }),
    S('st_field', '전격의 장', '🔋', { kind: 'zone', dmg: 'm', mult: 1.0, range: 9, radius: 3, dur: 5, tick: 0.4, sp: 22, cd: 14, color: '#e0e040', desc: '전기가 흐르는 장판을 깔아 빠르게 피해를 줍니다.' }),
  ] },
  necro: { base: 'mg', name: '강령술사', icon: '💀', color: '#8a58a8', desc: '해골 병사를 일으켜 함께 싸우는 어둠의 마법사.', skills: [
    S('nc_raise', '해골 병사 소환', '💀', { kind: 'summon', summon: 'skel', count: 2, dur: 40, sp: 26, cd: 30, color: '#c8b8e8', desc: '40초 동안 함께 싸우는 해골 병사 둘을 일으킵니다.' }),
    S('nc_spear', '뼈창', '🦴', { kind: 'proj', dmg: 'm', mult: 2.6, speed: 18, range: 11, radius: 0.6, pierce: true, sp: 14, cd: 5, color: '#e8e0c8', desc: '날카로운 뼈창을 날려 줄지어 선 적을 꿰뚫습니다.' }),
    S('nc_drain', '생명 흡수', '🩸', { kind: 'proj', dmg: 'm', mult: 2.4, speed: 16, range: 10, radius: 0.7, drain: 0.4, sp: 16, cd: 7, color: '#c04080', desc: '적의 생명력을 빼앗아 준 피해의 40%만큼 회복합니다.' }),
  ] },

  // ── 궁수 계열 ──
  sniper: { base: 'ar', name: '저격수', icon: '🎯', color: '#388848', desc: '한 발 한 발이 치명적인 명사수.', skills: [
    S('sn_aim', '조준 사격', '🎯', { kind: 'proj', dmg: 'p', mult: 5.0, speed: 34, range: 16, radius: 0.5, critBonus: 30, sp: 18, cd: 9, arrow: true, color: '#ffffff', desc: '숨을 고르고 쏘는 강력한 한 발. 치명타 확률 +30%.' }),
    S('sn_pierce', '관통 화살', '➹', { kind: 'proj', dmg: 'p', mult: 2.6, speed: 30, range: 16, radius: 0.55, pierce: true, sp: 14, cd: 6, arrow: true, color: '#d0ffd0', desc: '모든 적을 꿰뚫고 날아가는 화살.' }),
    S('sn_mark', '약점 표식', '❌', { kind: 'mark', range: 12, status: { mark: 0.3, dur: 10 }, sp: 12, cd: 15, color: '#ff6060', desc: '조준한 곳 가까운 적에게 표식을 남겨 받는 피해를 30% 늘립니다.' }),
  ] },
  trapper: { base: 'ar', name: '덫사냥꾼', icon: '🪤', color: '#a87838', desc: '덫과 그물로 사냥감을 묶어 두는 사냥꾼.', skills: [
    S('tp_spike', '가시 덫', '📌', { kind: 'trap', dmg: 'p', mult: 3.0, range: 6, radius: 2.2, dur: 20, status: { root: 2 }, sp: 12, cd: 6, color: '#c09060', desc: '밟으면 터지며 적을 묶는 가시 덫을 놓습니다.' }),
    S('tp_bomb', '폭발 덫', '💣', { kind: 'trap', dmg: 'p', mult: 4.4, range: 6, radius: 3.2, dur: 20, status: { stun: 1 }, sp: 18, cd: 10, color: '#ff9040', desc: '크게 폭발하는 덫을 놓습니다.' }),
    S('tp_net', '그물 던지기', '🕸', { kind: 'circle', dmg: 'p', mult: 1.2, range: 9, radius: 3, delay: 0.3, status: { root: 3 }, sp: 14, cd: 12, color: '#e0d0a0', desc: '그물을 던져 넓은 범위의 적을 묶습니다.' }),
  ] },
  falconer: { base: 'ar', name: '매사냥꾼', icon: '🦅', color: '#c87838', desc: '매와 함께 사냥하는 궁수.', skills: [
    S('fc_hawk', '매 부르기', '🦅', { kind: 'summon', summon: 'hawk', count: 1, dur: 60, sp: 20, cd: 40, color: '#d8a060', desc: '60초 동안 적을 쪼아 대는 매를 부릅니다.' }),
    S('fc_dive', '매의 급습', '🪶', { kind: 'circle', dmg: 'p', mult: 1.3, range: 11, radius: 2.4, delay: 0.25, hits: 3, interval: 0.25, sp: 16, cd: 8, color: '#ffc080', desc: '조준한 곳에 매가 내리꽂혀 세 번 할퀴습니다.' }),
    S('fc_instinct', '사냥 본능', '👁', { kind: 'buff', party: true, sp: 16, cd: 35, buff: { crit: 15, spd: 0.15 }, buffDur: 25, color: '#ffe080', desc: '나와 동료의 치명타 확률 +15%, 이동 속도 +15%.' }),
  ] },
  rainer: { base: 'ar', name: '화살비 사수', icon: '🌧️', color: '#58a8a8', desc: '하늘을 화살로 뒤덮는 궁수.', skills: [
    S('rn_rain', '화살비', '☔', { kind: 'zone', dmg: 'p', mult: 0.8, range: 11, radius: 3.4, dur: 4, tick: 0.3, sp: 22, cd: 12, color: '#c0f0f0', desc: '넓은 곳에 화살비를 퍼붓습니다.' }),
    S('rn_scatter', '산탄 사격', '🎆', { kind: 'proj', dmg: 'p', mult: 1.4, speed: 22, range: 9, radius: 0.45, count: 7, spread: 60, sp: 14, cd: 5, arrow: true, color: '#e0ffff', desc: '부채꼴로 일곱 발을 한꺼번에 쏩니다.' }),
    S('rn_rapid', '속사', '⏩', { kind: 'buff', sp: 16, cd: 25, buff: { aspd: 0.6 }, buffDur: 10, color: '#80ffff', desc: '10초 동안 공격 속도가 60% 빨라집니다.' }),
  ] },

  // ── 성직자 계열 ──
  priest: { base: 'cl', name: '사제', icon: '⛪', color: '#f8e0a0', desc: '치유와 부활의 대가. 동료를 쓰러지지 않게 합니다.', skills: [
    S('pr_great', '대치유', '💞', { kind: 'heal', radius: 9, heal: 2.4, sp: 26, cd: 14, color: '#a0ffc0', desc: '주변 모든 동료의 HP를 크게 회복합니다.' }),
    S('pr_revive', '부활', '🕊', { kind: 'revive', radius: 6, sp: 30, cd: 45, color: '#ffffff', desc: '주변에 쓰러진 동료를 즉시 일으켜 세웁니다.' }),
    S('pr_sanct', '성역', '🏛', { kind: 'zone', range: 8, radius: 3.4, dur: 10, tick: 0.5, allyBuff: { dmgRed: 0.3 }, heal: 0.15, sp: 24, cd: 25, color: '#fff0c0', desc: '성역 안의 동료는 받는 피해가 30% 줄고 조금씩 회복됩니다.' }),
  ] },
  monk: { base: 'cl', name: '수도승', icon: '👊', color: '#e89848', desc: '맨주먹으로 싸우는 수행자. 성직자 중 가장 공격적입니다.', skills: [
    S('mk_fists', '연타권', '👊', { kind: 'arc', dmg: 'p', mult: 0.8, range: 2.4, angle: 90, hits: 6, interval: 0.1, sp: 14, cd: 6, color: '#ffd090', desc: '눈 깜짝할 새에 여섯 번 주먹을 내지릅니다.' }),
    S('mk_palm', '장풍', '🖐', { kind: 'proj', dmg: 'p', mult: 2.8, speed: 16, range: 9, radius: 1.0, pierce: true, knock: 2, sp: 16, cd: 7, color: '#ffe0b0', desc: '기를 모아 꿰뚫는 장풍을 날립니다.' }),
    S('mk_iron', '금강체', '🧘', { kind: 'buff', sp: 18, cd: 28, buff: { def: 0.5, patk: 0.25, regen: 0.02 }, buffDur: 15, color: '#ffb060', desc: '몸을 단단하게 하고 공격력을 높이며 HP가 서서히 찹니다.' }),
  ] },
  exorcist: { base: 'cl', name: '퇴마사', icon: '📿', color: '#d84868', desc: '부적과 진법으로 악을 몰아내는 성직자.', skills: [
    S('ex_circle', '퇴마진', '☯', { kind: 'zone', dmg: 'm', mult: 1.0, range: 9, radius: 3, dur: 6, tick: 0.5, status: { slow: 0.3, dur: 1 }, sp: 20, cd: 12, color: '#ff8098', desc: '바닥에 진을 그려 그 위의 적을 계속 정화합니다.' }),
    S('ex_flame', '정화의 불꽃', '🕯', { kind: 'proj', dmg: 'm', mult: 2.6, speed: 16, range: 10, radius: 0.7, explode: 2, status: { burn: 0.3, dur: 4 }, sp: 14, cd: 5, color: '#ffa0c0', desc: '맑은 불꽃을 날려 터뜨립니다.' }),
    S('ex_seal', '속박의 부적', '📜', { kind: 'circle', dmg: 'm', mult: 1.6, range: 10, radius: 2.8, delay: 0.3, status: { stun: 2.2 }, sp: 18, cd: 14, color: '#ffd0e0', desc: '부적을 던져 범위 안의 적을 꼼짝 못 하게 묶습니다.' }),
  ] },
  oracle: { base: 'cl', name: '예언자', icon: '🔮', color: '#9878e8', desc: '운명을 읽어 동료를 돕는 신비로운 성직자.', skills: [
    S('or_oracle', '신탁', '🌟', { kind: 'buff', party: true, sp: 20, cd: 35, buff: { crit: 20, cdr: 0.2 }, buffDur: 20, color: '#c0a8ff', desc: '나와 동료의 치명타 확률 +20%, 재사용 대기 시간 20% 감소.' }),
    S('or_fate', '운명 봉인', '⏳', { kind: 'mark', range: 12, status: { stun: 3, mark: 0.2, dur: 6 }, sp: 16, cd: 16, color: '#a080ff', desc: '적 하나의 운명을 봉인해 3초 기절시키고 받는 피해를 늘립니다.' }),
    S('or_angel', '수호 천사', '😇', { kind: 'buff', party: true, sp: 26, cd: 40, buff: { shield: 1.4 }, buffDur: 12, color: '#fff8d0', desc: '나와 동료에게 큰 보호막을 씌웁니다.' }),
  ] },
};
// ── 3·4랭크: 2랭크에서 고른 길을 이어 올라가는 상위 클래스 (스킬은 모두 새것) ──
// combo: 같은 스킬을 다시 누르면 이어지는 2·3단계 (연속기)
const ST = (name, o) => ({ name, ...o });
const UPGRADES = {
  guardian: [['성기사', '빛의 가호로 동료를 지키는 기사. 연속 방패술과 성역.', [
    S('gd3_judge', '심판의 방패 (3연격)', '⚔', { kind: 'arc', dmg: 'p', mult: 2.6, range: 2.8, angle: 120, sp: 18, cd: 9, status: { stun: 0.8 }, color: '#c0e0ff', desc: '방패 강타 → 방패 돌진 → 심판의 빛 폭발로 이어지는 3연속 기술. 키를 다시 누르면 이어져요.',
      combo: [ST('방패 돌진', { kind: 'dash', mult: 2.8, dist: 5, width: 1.8, color: '#a0d0ff' }), ST('심판의 빛', { kind: 'nova', mult: 4.2, radius: 3.8, status: { stun: 1.5 }, color: '#ffffff' })] }),
    S('gd3_vow', '성스러운 맹세', '✝', { kind: 'buff', party: true, sp: 26, cd: 35, buff: { def: 0.45, mdef: 0.45, regen: 0.02 }, buffDur: 25, color: '#a0c8ff', desc: '나와 동료의 방어를 크게 높이고 HP가 조금씩 차오릅니다.' }),
    S('gd3_brand', '신성 낙인', '🔱', { kind: 'circle', dmg: 'm', mult: 3.2, range: 8, radius: 3.4, delay: 0.4, sp: 22, cd: 16, status: { stun: 1.2 }, leave: { radius: 3.4, dur: 6, tick: 0.5, mult: 0.25, color: '#fff0a0' }, color: '#ffe890', desc: '빛의 낙인을 찍어 적을 기절시키고, 6초 동안 성스러운 땅을 남깁니다.' }),
  ]], ['수호 성자', '무너지지 않는 전설의 수호자. 하늘의 망치와 성채.', [
    S('gd4_hammer', '천벌의 망치', '🔨', { kind: 'circle', dmg: 'p', mult: 8.5, range: 9, radius: 4.2, delay: 0.7, sp: 30, cd: 18, status: { stun: 2 }, color: '#fff4c0', desc: '하늘에서 거대한 빛의 망치가 떨어져 넓은 범위를 내려칩니다.' }),
    S('gd4_aegis', '불멸의 서약', '🛡', { kind: 'buff', party: true, sp: 30, cd: 45, buff: { shield: 2.2, dmgRed: 0.2 }, buffDur: 12, color: '#d0e8ff', desc: '나와 동료에게 아주 큰 보호막을 씌우고 받는 피해를 20% 줄입니다.' }),
    S('gd4_fort', '빛의 성채', '🏰', { kind: 'orbit', dmg: 'm', mult: 1.1, radius: 4.2, dur: 8, tick: 0.5, sp: 30, cd: 30, pull: 1.2, buff: { dmgRed: 0.4 }, buffDur: 8, color: '#a0c8ff', desc: '8초 동안 나를 중심으로 성채를 세워 적을 끌어당기며 계속 치고, 받는 피해를 40% 줄입니다.' }),
  ]]],
  berserker: [['파괴자', '피에 굶주린 전사. 피를 마시며 싸웁니다.', [
    S('bk3_rend', '피의 회오리 (3연격)', '🌪', { kind: 'nova', dmg: 'p', mult: 1.4, radius: 3.4, hits: 3, interval: 0.2, sp: 20, cd: 9, color: '#ff6050', desc: '회오리 베기 → 포효 돌진 → 대지 내려찍기의 3연속 기술.',
      combo: [ST('포효 돌진', { kind: 'dash', mult: 3.0, dist: 7, width: 2, hits: 1, color: '#ff8060' }), ST('대지 내려찍기', { kind: 'line', mult: 5.5, len: 9, width: 3, delay: 0.25, hits: 1, status: { stun: 1 }, color: '#ffb040' })] }),
    S('bk3_thirst', '피의 갈증', '🩸', { kind: 'buff', sp: 18, cd: 30, buff: { steal: 0.12, patk: 0.25 }, buffDur: 15, color: '#ff3040', desc: '15초 동안 준 피해의 12%만큼 HP를 회복하고 공격력이 오릅니다.' }),
    S('bk3_exec', '처형', '🪓', { kind: 'arc', dmg: 'p', mult: 5.0, range: 3, angle: 100, sp: 20, cd: 10, execute: 0.35, knock: 1.5, color: '#ff4020', desc: '도끼를 크게 휘두릅니다. HP가 35% 아래인 적에게는 피해가 두 배.' }),
  ]], ['전쟁의 화신', '전장을 휩쓰는 폭풍. 뛰어올라 내려찍습니다.', [
    S('bk4_leap', '대지 분쇄 도약', '☄', { kind: 'blink', dmg: 'p', mult: 7.0, range: 10, radius: 3.8, sp: 28, cd: 14, status: { stun: 1.5 }, color: '#ff7030', desc: '조준한 곳으로 뛰어올라 내려찍어 주변을 기절시킵니다.' }),
    S('bk4_frenzy', '광신', '😡', { kind: 'buff', sp: 24, cd: 40, buff: { patk: 0.6, aspd: 0.45, steal: 0.15, def: -0.3 }, buffDur: 15, color: '#ff2020', desc: '공격력 +60%, 공격 속도 +45%, 흡혈 15%. 대신 방어가 약해집니다.' }),
    S('bk4_cyclone', '멸살 선풍', '🌀', { kind: 'orbit', dmg: 'p', mult: 1.3, radius: 3.4, dur: 6, tick: 0.3, sp: 30, cd: 24, pull: 0.8, color: '#ff9060', desc: '6초 동안 도끼 폭풍이 몸을 감싸 주변 적을 빨아들이며 계속 벱니다.' }),
  ]]],
  lancer: [['용기사', '용의 힘을 담은 창의 기사. 하늘로 뛰어오릅니다.', [
    S('ln3_fang', '용아 연격 (3연격)', '🐉', { kind: 'line', dmg: 'p', mult: 3.0, len: 6.5, width: 1.4, delay: 0.08, sp: 18, cd: 8, color: '#ffe080', desc: '찌르기 → 휩쓸기 → 용의 창 투척으로 이어지는 3연속 기술.',
      combo: [ST('용미 휩쓸기', { kind: 'arc', mult: 3.2, range: 3.4, angle: 220, color: '#ffd060' }), ST('용의 창', { kind: 'proj', mult: 5.5, speed: 28, range: 15, radius: 0.9, pierce: true, spear: true, explode: 2.2, color: '#ffc040' })] }),
    S('ln3_dive', '용의 도약', '🪂', { kind: 'blink', dmg: 'p', mult: 4.6, range: 10, radius: 3, sp: 22, cd: 12, knock: 2, color: '#ffd080', desc: '높이 뛰어올라 창을 꽂으며 내려앉습니다.' }),
    S('ln3_scale', '용린의 가호', '🐲', { kind: 'buff', sp: 18, cd: 30, buff: { dmgRed: 0.25, spd: 0.2, patk: 0.2 }, buffDur: 15, color: '#f0c060', desc: '용의 비늘이 몸을 감싸 받는 피해 -25%, 이동 속도·공격력이 오릅니다.' }),
  ]], ['천룡기사', '하늘을 가르는 창. 창이 폭풍처럼 쏟아집니다.', [
    S('ln4_skyfall', '천룡 강하', '🌠', { kind: 'circle', dmg: 'p', mult: 9.0, range: 11, radius: 4.4, delay: 0.8, sp: 30, cd: 18, status: { stun: 1.5 }, color: '#ffe0a0', desc: '천룡이 하늘에서 내리꽂혀 넓은 곳을 박살 냅니다.' }),
    S('ln4_storm', '창의 폭풍', '🔱', { kind: 'proj', dmg: 'p', mult: 3.2, speed: 26, range: 14, radius: 0.7, count: 7, spread: 50, pierce: true, spear: true, sp: 26, cd: 11, color: '#ffd060', desc: '창 일곱 자루를 부채꼴로 던져 모두 꿰뚫습니다.' }),
    S('ln4_break', '천룡 돌파', '💥', { kind: 'dash', dmg: 'p', mult: 6.0, dist: 12, width: 2.6, slam: 3.4, sp: 28, cd: 14, status: { stun: 1 }, color: '#ffb040', desc: '먼 거리를 돌파한 뒤 도착한 곳에서 충격파를 터뜨립니다.' }),
  ]]],
  dancer: [['검성', '칼끝이 춤추는 검의 명인. 그림자 분신을 부립니다.', [
    S('dc3_waltz', '검무 (3연격)', '💃', { kind: 'arc', dmg: 'p', mult: 1.2, range: 3, angle: 180, hits: 3, interval: 0.1, sp: 18, cd: 8, color: '#f0a0ff', desc: '세 번 베기 → 순간이동 베기 → 360도 칼날 회오리로 이어지는 3연속 기술.',
      combo: [ST('섬광 이동', { kind: 'blink', mult: 3.2, range: 7, radius: 2.6, hits: 1, color: '#c080ff' }), ST('칼날 회오리', { kind: 'nova', mult: 1.0, radius: 3.4, hits: 6, interval: 0.08, status: { bleed: 0.4, dur: 5 }, color: '#ff80e0' })] }),
    S('dc3_clone', '그림자 분신', '👥', { kind: 'summon', summon: 'shade', count: 2, dur: 20, power: 1.3, sp: 24, cd: 28, color: '#a060ff', desc: '20초 동안 함께 싸우는 그림자 분신 둘을 불러냅니다.' }),
    S('dc3_fan', '혈화 비도', '🗡', { kind: 'proj', dmg: 'p', mult: 2.2, speed: 22, range: 10, radius: 0.5, count: 5, spread: 45, status: { bleed: 0.5, dur: 6 }, sp: 16, cd: 7, color: '#ff5080', desc: '단검 다섯 자루를 부채꼴로 던져 피를 흘리게 합니다.' }),
  ]], ['검신', '보이지 않는 칼날. 순간이동 연속 베기의 극의.', [
    S('dc4_phantom', '무영살 (3연격)', '👤', { kind: 'blink', dmg: 'p', mult: 4.0, range: 8, radius: 2.6, sp: 24, cd: 12, color: '#b060ff', desc: '순간이동 베기를 세 번 이어 씁니다. 마지막은 가장 강합니다.',
      combo: [ST('무영 2식', { kind: 'blink', mult: 4.6, range: 8, radius: 2.8, color: '#c070ff' }), ST('무영 종식', { kind: 'blink', mult: 8.0, range: 8, radius: 3.6, status: { stun: 1 }, execute: 0.3, color: '#ff60ff' })] }),
    S('dc4_blades', '만검 폭풍', '⚔', { kind: 'orbit', dmg: 'p', mult: 1.2, radius: 3.2, dur: 6, tick: 0.25, sp: 28, cd: 22, buff: { spd: 0.3 }, buffDur: 6, color: '#f0a0ff', desc: '6초 동안 수많은 칼날이 몸 주위를 돌며 적을 벱니다. 이동 속도 +30%.' }),
    S('dc4_rain', '혈우 난무', '🩸', { kind: 'circle', dmg: 'p', mult: 1.3, range: 9, radius: 3.2, delay: 0.2, hits: 8, interval: 0.1, status: { bleed: 0.6, dur: 6 }, sp: 24, cd: 13, color: '#ff4070', desc: '조준한 곳을 여덟 번 베어 피를 비처럼 흩뿌립니다.' }),
  ]]],
  pyro: [['업화술사', '꺼지지 않는 업화를 다루는 마법사. 불꽃을 이어 터뜨립니다.', [
    S('py3_chain', '화염 연격 (3연격)', '🔥', { kind: 'proj', dmg: 'm', mult: 3.2, speed: 17, range: 11, radius: 0.8, explode: 2.2, sp: 18, cd: 8, status: { burn: 0.4, dur: 4 }, color: '#ff7030', desc: '화염구 → 불꽃 세 갈래 → 대폭발로 이어지는 3연속 기술.',
      combo: [ST('세 갈래 불꽃', { kind: 'proj', mult: 2.4, count: 3, spread: 30, explode: 1.8, color: '#ff9040' }), ST('업화 폭발', { kind: 'circle', mult: 6.0, range: 10, radius: 3.6, delay: 0.35, status: { burn: 0.6, dur: 5 }, color: '#ff5020' })] }),
    S('py3_phoenix', '불사조', '🦅', { kind: 'proj', dmg: 'm', mult: 4.5, speed: 10, range: 14, radius: 1.4, pierce: true, explode: 3, status: { burn: 0.6, dur: 5 }, sp: 24, cd: 12, color: '#ffa030', desc: '불사조가 천천히 날아가며 지나는 모든 적을 태우고 마지막에 터집니다.' }),
    S('py3_trail', '불길 가르기', '🧨', { kind: 'line', dmg: 'm', mult: 3.4, len: 10, width: 2.4, delay: 0.3, leave: { radius: 1.8, dur: 6, tick: 0.5, mult: 0.35, status: { burn: 0.3, dur: 2 } }, sp: 22, cd: 12, color: '#ff6020', desc: '땅을 불길로 갈라 6초 동안 불타는 길을 남깁니다.' }),
  ]], ['화염의 군주', '불꽃 그 자체가 된 대마법사. 하늘에서 유성을 쏟아냅니다.', [
    S('py4_meteors', '유성우', '☄', { kind: 'barrage', dmg: 'm', mult: 4.0, range: 11, radius: 2.4, spreadR: 4.5, count: 9, delay: 0.6, interval: 0.15, sp: 34, cd: 20, status: { burn: 0.5, dur: 4 }, color: '#ff8030', desc: '조준한 곳 주변에 유성 아홉 개가 쏟아집니다.' }),
    S('py4_vortex', '지옥불 소용돌이', '🌋', { kind: 'zone', dmg: 'm', mult: 1.3, range: 10, radius: 4, dur: 6, tick: 0.4, pull: 2.0, status: { burn: 0.4, dur: 2 }, sp: 30, cd: 18, color: '#ff4010', desc: '적을 한가운데로 빨아들이며 태우는 불의 소용돌이를 만듭니다.' }),
    S('py4_sun', '태양 강림', '🌞', { kind: 'nova', dmg: 'm', mult: 8.0, radius: 6, sp: 36, cd: 24, status: { burn: 0.8, dur: 5 }, color: '#ffd040', desc: '내 몸에서 작은 태양이 터져 주변을 모두 불태웁니다.' }),
  ]]],
  cryo: [['혹한술사', '모든 것을 얼리는 혹한의 마법사.', [
    S('cr3_volley', '빙창 연사 (3연격)', '🧊', { kind: 'proj', dmg: 'm', mult: 3.0, speed: 22, range: 12, radius: 0.6, pierce: true, sp: 18, cd: 8, status: { slow: 0.5, dur: 3 }, color: '#a0e8ff', desc: '얼음 창 → 얼음 창 세 발 → 주변 얼리기로 이어지는 3연속 기술.',
      combo: [ST('삼연 빙창', { kind: 'proj', mult: 2.4, count: 3, burst: 0.1, color: '#c0f0ff' }), ST('혹한 폭발', { kind: 'nova', mult: 4.0, radius: 4.4, status: { freeze: 2.5 }, color: '#e0f8ff' })] }),
    S('cr3_prison', '얼음 감옥', '🧊', { kind: 'mark', dmg: 'm', mult: 3.0, range: 12, status: { freeze: 4, mark: 0.25, dur: 6 }, sp: 20, cd: 16, color: '#80d8ff', desc: '적 하나를 4초 동안 얼음에 가두고 받는 피해를 25% 늘립니다.' }),
    S('cr3_armor', '서리 갑옷', '❄', { kind: 'buff', sp: 20, cd: 28, buff: { shield: 1.3, def: 0.3, mdef: 0.3 }, buffDur: 12, color: '#c0f0ff', desc: '얼음 갑옷이 보호막이 되고 방어가 오릅니다.' }),
  ]], ['빙결의 군주', '영원한 겨울을 부르는 대마법사.', [
    S('cr4_breath', '빙룡의 숨결', '🐉', { kind: 'line', dmg: 'm', mult: 2.8, len: 12, width: 3.6, delay: 0.3, hits: 4, interval: 0.25, status: { slow: 0.7, dur: 2 }, sp: 30, cd: 16, color: '#b0f0ff', desc: '얼음 용의 숨결을 앞으로 네 번 내뿜습니다.' }),
    S('cr4_ice', '빙하기', '🏔', { kind: 'zone', dmg: 'm', mult: 1.0, range: 11, radius: 5, dur: 8, tick: 0.5, status: { slow: 0.8, dur: 1 }, sp: 32, cd: 22, color: '#d8f8ff', desc: '넓은 땅을 빙하로 덮어 적을 거의 못 움직이게 합니다.' }),
    S('cr4_comet', '얼음 혜성', '☄', { kind: 'circle', dmg: 'm', mult: 9.0, range: 11, radius: 4.2, delay: 1.0, sp: 34, cd: 20, status: { freeze: 3 }, color: '#a0e0ff', desc: '거대한 얼음 혜성을 떨어뜨려 넓은 곳을 통째로 얼립니다.' }),
  ]]],
  storm: [['뇌격술사', '번개를 부리는 마법사. 번개 구슬을 굴립니다.', [
    S('st3_strike', '뇌격 연타 (3연격)', '⚡', { kind: 'chain', dmg: 'm', mult: 2.6, range: 10, jumps: 5, jumpRange: 5, sp: 18, cd: 8, color: '#fff060', desc: '연쇄 번개 → 낙뢰 → 번개 폭발로 이어지는 3연속 기술.',
      combo: [ST('낙뢰', { kind: 'circle', mult: 4.0, range: 10, radius: 2.8, delay: 0.25, status: { stun: 1 }, color: '#ffff90' }), ST('뇌전 폭발', { kind: 'nova', mult: 4.5, radius: 4.5, status: { stun: 1 }, color: '#f0f080' })] }),
    S('st3_ball', '번개 구슬', '🔮', { kind: 'proj', dmg: 'm', mult: 2.6, speed: 6, range: 12, radius: 1.8, pierce: true, sp: 22, cd: 12, color: '#e8f060', desc: '천천히 굴러가며 닿는 모든 적에게 번개를 흘리는 커다란 구슬.' }),
    S('st3_haste', '뇌신의 가호', '🌩', { kind: 'buff', sp: 18, cd: 30, buff: { aspd: 0.4, crit: 15, spd: 0.15 }, buffDur: 15, color: '#ffff60', desc: '번개가 몸에 흘러 공격 속도·치명타·이동 속도가 오릅니다.' }),
  ]], ['뇌제', '하늘의 벼락을 다스리는 대마법사.', [
    S('st4_judg', '천벌', '🌩', { kind: 'barrage', dmg: 'm', mult: 3.6, range: 11, radius: 2.2, spreadR: 5, count: 12, delay: 0.4, interval: 0.1, status: { stun: 0.6 }, sp: 34, cd: 20, color: '#ffff80', desc: '조준한 곳 주변에 벼락 열두 개가 연달아 떨어집니다.' }),
    S('st4_eye', '폭풍의 눈', '🌀', { kind: 'orbit', dmg: 'm', mult: 1.3, radius: 4, dur: 8, tick: 0.35, sp: 30, cd: 26, color: '#e0e040', desc: '8초 동안 나를 감싼 폭풍이 주변 적을 계속 감전시킵니다.' }),
    S('st4_dragon', '뇌룡', '🐲', { kind: 'chain', dmg: 'm', mult: 4.5, range: 12, jumps: 10, jumpRange: 6, sp: 28, cd: 12, status: { stun: 0.5 }, color: '#ffffa0', desc: '번개 용이 적 열 마리 사이를 튀어 다닙니다.' }),
  ]]],
  necro: [['사령술사', '망자를 이끄는 마법사. 저주를 잇달아 겁니다.', [
    S('nc3_knight', '해골 기사 소환', '💀', { kind: 'summon', summon: 'bknight', count: 2, dur: 45, power: 1.4, sp: 28, cd: 32, color: '#c8b8e8', desc: '45초 동안 함께 싸우는 튼튼한 해골 기사 둘을 일으킵니다.' }),
    S('nc3_curse', '저주 연격 (3연격)', '☠', { kind: 'proj', dmg: 'm', mult: 3.0, speed: 18, range: 11, radius: 0.6, pierce: true, sp: 18, cd: 8, color: '#e8e0c8', desc: '뼈창 → 영혼 사슬 → 저주 폭발로 이어지는 3연속 기술.',
      combo: [ST('영혼 사슬', { kind: 'chain', mult: 2.4, range: 10, jumps: 4, jumpRange: 5, status: { slow: 0.4, dur: 3 }, color: '#a060c0' }), ST('저주 폭발', { kind: 'circle', mult: 5.0, range: 10, radius: 3.2, delay: 0.3, drain: 0.3, color: '#8030a0' })] }),
    S('nc3_soul', '영혼 흡수', '👻', { kind: 'nova', dmg: 'm', mult: 3.4, radius: 4.2, drain: 0.4, sp: 22, cd: 12, color: '#c04080', desc: '주변 적의 영혼을 빨아들여 준 피해의 40%를 회복합니다.' }),
  ]], ['죽음의 군주', '죽음을 다스리는 대마법사.', [
    S('nc4_legion', '망자의 군단', '⚰', { kind: 'summon', summon: 'bknight', count: 4, dur: 40, power: 1.7, sp: 36, cd: 40, color: '#b0a0d8', desc: '40초 동안 해골 기사 넷을 일으켜 군단을 이룹니다.' }),
    S('nc4_scythe', '죽음의 낫', '🌙', { kind: 'arc', dmg: 'm', mult: 6.5, range: 4.2, angle: 260, drain: 0.25, execute: 0.3, sp: 28, cd: 12, color: '#9040c0', desc: '거대한 낫을 휘둘러 넓게 벱니다. 약한 적에게는 두 배.' }),
    S('nc4_plague', '역병 구름', '☁', { kind: 'zone', dmg: 'm', mult: 1.1, range: 10, radius: 4.4, dur: 8, tick: 0.5, pull: 0.8, status: { mark: 0.2, slow: 0.3, dur: 2 }, sp: 30, cd: 20, color: '#80a040', desc: '적을 끌어당기는 역병 구름. 안의 적은 받는 피해가 늘어납니다.' }),
  ]]],
  sniper: [['명사수', '한 발도 빗나가지 않는 궁수.', [
    S('sn3_triple', '연속 저격 (3연격)', '🎯', { kind: 'proj', dmg: 'p', mult: 3.4, speed: 34, range: 16, radius: 0.5, sp: 18, cd: 9, arrow: true, color: '#ffffff', desc: '세 번 이어 쏘는 저격. 세 번째 화살은 거의 반드시 치명타.',
      combo: [ST('두 번째 저격', { mult: 3.8, color: '#f0fff0' }), ST('마무리 저격', { mult: 6.5, critBonus: 70, pierce: true, color: '#ffe080' })] }),
    S('sn3_blast', '폭발 화살', '💥', { kind: 'proj', dmg: 'p', mult: 3.8, speed: 26, range: 14, radius: 0.6, explode: 3, arrow: true, sp: 18, cd: 8, status: { stun: 0.6 }, color: '#ff9040', desc: '맞으면 크게 터지는 화살.' }),
    S('sn3_eye', '매의 눈', '👁', { kind: 'buff', sp: 16, cd: 30, buff: { crit: 25, patk: 0.2 }, buffDur: 15, color: '#ffffa0', desc: '치명타 확률 +25%, 공격력 +20%.' }),
  ]], ['신궁', '전설로 불리는 활의 신.', [
    S('sn4_kill', '일격필살', '💀', { kind: 'proj', dmg: 'p', mult: 14, speed: 40, range: 18, radius: 0.6, critBonus: 50, execute: 0.4, pierce: true, arrow: true, sp: 34, cd: 20, color: '#ff3030', desc: '모든 힘을 담은 한 발. 치명타 +50%, HP 40% 아래인 적에게 두 배.' }),
    S('sn4_ray', '관통 광선', '✴', { kind: 'line', dmg: 'p', mult: 8.0, len: 18, width: 1.8, delay: 0.5, sp: 28, cd: 14, color: '#fff8c0', desc: '빛의 화살이 일직선으로 맵 끝까지 꿰뚫습니다.' }),
    S('sn4_storm', '화살 폭풍', '🌪', { kind: 'proj', dmg: 'p', mult: 2.4, speed: 22, range: 10, radius: 0.5, count: 16, spread: 340, arrow: true, sp: 26, cd: 12, color: '#f0fff0', desc: '사방으로 화살 열여섯 발을 쏟아냅니다.' }),
  ]]],
  trapper: [['함정 장인', '덫으로 전장을 지배하는 사냥꾼.', [
    S('tp3_poison', '독안개 덫', '☠', { kind: 'trap', dmg: 'p', mult: 3.4, range: 6, radius: 2.6, dur: 20, status: { slow: 0.4, dur: 2 }, leave: { radius: 2.8, dur: 6, tick: 0.5, mult: 0.35, color: '#80c040' }, sp: 16, cd: 8, color: '#90d050', desc: '터지면 6초 동안 독안개가 남는 덫.' }),
    S('tp3_chain', '덫 연계 (3연격)', '🪤', { kind: 'trap', dmg: 'p', mult: 3.0, range: 6, radius: 2.4, dur: 20, status: { root: 2 }, sp: 16, cd: 9, color: '#c09060', desc: '덫 → 덫 → 그물 폭탄으로 이어지는 3연속 기술. 덫을 깔고 몰아넣으세요.',
      combo: [ST('두 번째 덫', { mult: 3.0, color: '#d0a070' }), ST('그물 폭탄', { kind: 'circle', mult: 4.5, range: 9, radius: 3.2, delay: 0.3, status: { root: 3 }, color: '#e0d0a0' })] }),
    S('tp3_hook', '쇠사슬 갈고리', '⛓', { kind: 'circle', dmg: 'p', mult: 2.4, range: 10, radius: 3.4, delay: 0.25, pull: 2.5, status: { root: 2 }, sp: 18, cd: 12, color: '#b0b0c0', desc: '갈고리 그물로 넓은 곳의 적을 한데 끌어모아 묶습니다.' }),
  ]], ['사냥의 지배자', '어떤 짐승도 빠져나가지 못한다.', [
    S('tp4_field', '지뢰밭', '💣', { kind: 'traps', dmg: 'p', mult: 5.0, range: 8, radius: 2.8, spreadR: 2.6, count: 6, dur: 25, status: { stun: 1 }, sp: 30, cd: 20, color: '#ff9040', desc: '조준한 곳에 폭발 덫 여섯 개를 한꺼번에 깔아 둡니다.' }),
    S('tp4_bear', '거대 곰덫', '🐻', { kind: 'trap', dmg: 'p', mult: 11, range: 6, radius: 2, dur: 25, status: { root: 4, stun: 1 }, sp: 28, cd: 16, color: '#a08060', desc: '보스도 꼼짝 못 하는 거대한 덫. 아주 큰 피해.' }),
    S('tp4_snare', '사냥꾼의 올가미', '🎯', { kind: 'mark', dmg: 'p', mult: 4.0, range: 13, status: { root: 5, mark: 0.4, dur: 8 }, sp: 22, cd: 16, color: '#ffa060', desc: '적 하나를 5초 묶고 받는 피해를 40% 늘립니다.' }),
  ]]],
  falconer: [['매의 주인', '매 무리와 함께 싸우는 사냥꾼.', [
    S('fc3_flock', '매 무리', '🦅', { kind: 'summon', summon: 'hawk', count: 3, dur: 60, power: 1.3, sp: 26, cd: 40, color: '#d8a060', desc: '60초 동안 매 세 마리를 부립니다.' }),
    S('fc3_raid', '맹금 연격 (3연격)', '🪶', { kind: 'circle', dmg: 'p', mult: 2.2, range: 11, radius: 2.4, delay: 0.2, hits: 2, interval: 0.2, sp: 18, cd: 8, color: '#ffc080', desc: '급습 → 급습 → 하늘에서 내리꽂기로 이어지는 3연속 기술.',
      combo: [ST('두 번째 급습', { mult: 2.4, hits: 2, color: '#ffd090' }), ST('천공 낙하', { mult: 6.0, radius: 3.2, hits: 1, delay: 0.35, status: { stun: 1.2 }, color: '#ffe0a0' })] }),
    S('fc3_wild', '야성 본능', '🐾', { kind: 'buff', party: true, sp: 20, cd: 35, buff: { crit: 18, spd: 0.2, aspd: 0.2 }, buffDur: 25, color: '#ffe080', desc: '나와 동료의 치명타·이동 속도·공격 속도가 오릅니다.' }),
  ]], ['하늘의 왕', '하늘의 모든 새가 따르는 사냥꾼.', [
    S('fc4_swarm', '폭풍 매 떼', '🌪', { kind: 'barrage', dmg: 'p', mult: 3.4, range: 12, radius: 2.4, spreadR: 4.5, count: 10, delay: 0.3, interval: 0.12, sp: 32, cd: 18, color: '#ffc080', desc: '매 떼가 조준한 곳에 열 번 내리꽂힙니다.' }),
    S('fc4_sweep', '천공 휩쓸기', '🪶', { kind: 'line', dmg: 'p', mult: 3.0, len: 14, width: 3, delay: 0.2, hits: 3, interval: 0.25, sp: 26, cd: 12, color: '#ffe0b0', desc: '매 무리가 앞쪽을 세 번 휩쓸고 지나갑니다.' }),
    S('fc4_eye', '하늘의 눈', '👁', { kind: 'buff', party: true, sp: 24, cd: 40, buff: { crit: 30, patk: 0.25 }, buffDur: 20, color: '#fff0a0', desc: '나와 동료의 치명타 확률 +30%, 공격력 +25%.' }),
  ]]],
  rainer: [['폭우 사수', '화살을 폭우처럼 쏟아붓는 궁수.', [
    S('rn3_burst', '폭우 연사 (3연격)', '🎆', { kind: 'proj', dmg: 'p', mult: 1.8, speed: 22, range: 10, radius: 0.45, count: 7, spread: 55, arrow: true, sp: 18, cd: 8, color: '#e0ffff', desc: '산탄 → 산탄 → 화살 폭우로 이어지는 3연속 기술.',
      combo: [ST('두 번째 산탄', { mult: 2.0, count: 9, spread: 70 }), ST('화살 폭우', { kind: 'circle', mult: 1.2, range: 11, radius: 3.6, delay: 0.2, hits: 6, interval: 0.15, color: '#c0f0f0' })] }),
    S('rn3_gale', '질풍 속사', '💨', { kind: 'buff', sp: 18, cd: 28, buff: { aspd: 0.8, spd: 0.2 }, buffDur: 10, color: '#80ffff', desc: '10초 동안 공격 속도 +80%, 이동 속도 +20%.' }),
    S('rn3_whirl', '화살 회오리', '🌀', { kind: 'orbit', dmg: 'p', mult: 1.0, radius: 3.2, dur: 6, tick: 0.3, sp: 24, cd: 20, color: '#c0f0f0', desc: '6초 동안 화살 회오리가 몸을 감싸 주변을 계속 찌릅니다.' }),
  ]], ['천궁', '하늘을 화살로 뒤덮는 궁수.', [
    S('rn4_heaven', '천벌의 화살비', '☔', { kind: 'zone', dmg: 'p', mult: 1.3, range: 12, radius: 5.5, dur: 5, tick: 0.2, sp: 34, cd: 18, color: '#c0f0f0', desc: '아주 넓은 곳에 엄청난 화살비를 퍼붓습니다.' }),
    S('rn4_thousand', '만궁 난사', '🎇', { kind: 'proj', dmg: 'p', mult: 2.2, speed: 24, range: 12, radius: 0.45, count: 9, spread: 40, burst: 0.06, arrow: true, sp: 28, cd: 10, color: '#e0ffff', desc: '눈 깜짝할 새에 화살 아홉 발을 연달아 쏩니다.' }),
    S('rn4_seek', '유도 화살', '🧭', { kind: 'chain', dmg: 'p', mult: 4.0, range: 14, jumps: 8, jumpRange: 7, sp: 24, cd: 10, color: '#a0ffe0', desc: '적을 쫓아가는 화살이 여덟 번 튀어 다닙니다.' }),
  ]]],
  priest: [['대사제', '큰 빛으로 동료를 살리는 사제. 빛으로 심판도 합니다.', [
    S('pr3_light', '빛의 심판 (3연격)', '🔆', { kind: 'circle', dmg: 'm', mult: 3.0, range: 9, radius: 2.6, delay: 0.3, sp: 18, cd: 8, color: '#fff080', desc: '빛기둥 → 빛기둥 → 성광 폭발(동료 치유)로 이어지는 3연속 기술.',
      combo: [ST('두 번째 빛기둥', { mult: 3.4, color: '#fff4a0' }), ST('성광 폭발', { kind: 'heal', mult: 4.0, radius: 6, heal: 1.4, color: '#ffffc0' })] }),
    S('pr3_great', '성광 치유', '💞', { kind: 'heal', radius: 10, heal: 3.6, sp: 30, cd: 14, buff: { regen: 0.02 }, buffDur: 8, color: '#a0ffc0', desc: '주변 동료를 크게 회복하고 8초 동안 HP가 조금씩 차오릅니다.' }),
    S('pr3_revive', '대부활', '🕊', { kind: 'revive', radius: 10, reviveHp: 0.8, heal: 1.5, sp: 34, cd: 40, color: '#ffffff', desc: '넓은 범위의 쓰러진 동료를 HP 80%로 일으키고 모두를 회복합니다.' }),
  ]], ['빛의 성자', '기적을 일으키는 성자.', [
    S('pr4_miracle', '기적', '✨', { kind: 'heal', radius: 12, heal: 6.0, buff: { shield: 1.4 }, buffDur: 10, sp: 40, cd: 30, color: '#ffffe0', desc: '주변 동료를 거의 다 회복시키고 보호막을 씌웁니다.' }),
    S('pr4_heaven', '천상의 성역', '🏛', { kind: 'zone', range: 8, radius: 4.6, dur: 12, tick: 0.5, allyBuff: { dmgRed: 0.45 }, heal: 0.35, sp: 32, cd: 30, color: '#fff0c0', desc: '성역 안의 동료는 받는 피해 -45%, 계속 회복됩니다.' }),
    S('pr4_spear', '신의 창', '⚡', { kind: 'line', dmg: 'm', mult: 7.5, len: 14, width: 2.6, delay: 0.4, sp: 28, cd: 14, status: { stun: 1 }, color: '#fff8a0', desc: '하늘에서 빛의 창이 내려와 일직선을 꿰뚫습니다.' }),
  ]]],
  monk: [['권사', '주먹 하나로 바위를 깨는 수도승.', [
    S('mk3_hundred', '백렬권 (3연격)', '👊', { kind: 'arc', dmg: 'p', mult: 0.9, range: 2.6, angle: 100, hits: 8, interval: 0.07, sp: 18, cd: 8, color: '#ffd090', desc: '백렬권 → 돌진 장타 → 기공 폭발로 이어지는 3연속 기술.',
      combo: [ST('돌진 장타', { kind: 'dash', mult: 3.6, dist: 5, width: 1.8, knock: 2, hits: 1, color: '#ffc080' }), ST('기공 폭발', { kind: 'nova', mult: 2.0, radius: 3.6, hits: 3, interval: 0.15, status: { stun: 0.8 }, color: '#ffe0a0' })] }),
    S('mk3_wave', '기공파', '🖐', { kind: 'proj', dmg: 'p', mult: 4.2, speed: 15, range: 11, radius: 1.5, pierce: true, knock: 3, sp: 20, cd: 9, color: '#ffe0b0', desc: '거대한 기의 파도가 꿰뚫고 나아가며 적을 밀어냅니다.' }),
    S('mk3_iron', '철갑신공', '🧘', { kind: 'buff', sp: 20, cd: 28, buff: { def: 0.6, patk: 0.35, regen: 0.03 }, buffDur: 15, color: '#ffb060', desc: '몸이 강철처럼 단단해지고 공격력이 오르며 HP가 찹니다.' }),
  ]], ['권성', '하늘을 무너뜨리는 주먹.', [
    S('mk4_sky', '천붕권', '💥', { kind: 'blink', dmg: 'p', mult: 7.5, range: 9, radius: 3.6, sp: 30, cd: 14, status: { stun: 1.5 }, color: '#ffb040', desc: '뛰어올라 내리치는 주먹이 땅을 무너뜨립니다.' }),
    S('mk4_palm', '파천장', '🌊', { kind: 'line', dmg: 'p', mult: 6.5, len: 10, width: 4.5, delay: 0.25, knock: 3, sp: 28, cd: 12, color: '#ffe0b0', desc: '거대한 손바닥 기운이 앞쪽 넓은 길을 밀어 버립니다.' }),
    S('mk4_trance', '무아지경', '🔥', { kind: 'buff', sp: 24, cd: 40, buff: { aspd: 0.6, patk: 0.4, steal: 0.1 }, buffDur: 15, color: '#ff9040', desc: '공격 속도 +60%, 공격력 +40%, 흡혈 10%.' }),
  ]]],
  exorcist: [['대퇴마사', '어둠을 몰아내는 퇴마사. 부적을 연달아 던집니다.', [
    S('ex3_talisman', '부적 연격 (3연격)', '📜', { kind: 'proj', dmg: 'm', mult: 3.0, speed: 18, range: 10, radius: 0.7, explode: 1.8, sp: 18, cd: 8, color: '#ffa0c0', desc: '부적 → 부적 세 장 → 봉인진으로 이어지는 3연속 기술.',
      combo: [ST('삼중 부적', { mult: 2.4, count: 3, spread: 30 }), ST('봉인진', { kind: 'circle', mult: 4.5, range: 10, radius: 3.4, delay: 0.3, status: { stun: 2 }, color: '#ffd0e0' })] }),
    S('ex3_circle', '대퇴마진', '☯', { kind: 'zone', dmg: 'm', mult: 1.2, range: 10, radius: 4, dur: 7, tick: 0.4, pull: 1.0, status: { slow: 0.4, dur: 1 }, sp: 26, cd: 16, color: '#ff8098', desc: '적을 끌어당기며 계속 정화하는 커다란 진.' }),
    S('ex3_fire', '정화의 업화', '🕯', { kind: 'nova', dmg: 'm', mult: 4.2, radius: 4.4, status: { burn: 0.5, dur: 5 }, sp: 22, cd: 12, color: '#ffb0d0', desc: '맑은 불꽃이 주변에서 터져 적을 태웁니다.' }),
  ]], ['파사의 현자', '모든 악을 물리치는 현자.', [
    S('ex4_net', '천라지망', '🕸', { kind: 'circle', dmg: 'm', mult: 5.0, range: 11, radius: 5.5, delay: 0.5, pull: 2.0, status: { root: 3, mark: 0.25, dur: 6 }, sp: 32, cd: 20, color: '#ffd0e0', desc: '하늘 그물로 넓은 범위의 적을 끌어모아 묶고 약하게 만듭니다.' }),
    S('ex4_seal', '만겁 봉인', '🔒', { kind: 'mark', dmg: 'm', mult: 5.0, range: 13, status: { stun: 5, mark: 0.3, dur: 8 }, sp: 26, cd: 20, color: '#ff80a0', desc: '적 하나를 5초 동안 봉인합니다.' }),
    S('ex4_barrier', '퇴마 결계', '⛩', { kind: 'orbit', dmg: 'm', mult: 1.3, radius: 4.5, dur: 8, tick: 0.4, buff: { dmgRed: 0.3 }, buffDur: 8, sp: 30, cd: 28, color: '#ff8098', desc: '8초 동안 나를 따라다니는 결계가 적을 계속 정화하고 받는 피해를 30% 줄입니다.' }),
  ]]],
  oracle: [['대예언자', '운명을 읽는 예언자.', [
    S('or3_chain', '운명의 사슬', '⛓', { kind: 'chain', dmg: 'm', mult: 3.0, range: 12, jumps: 6, jumpRange: 6, status: { stun: 1 }, sp: 20, cd: 10, color: '#a080ff', desc: '운명의 사슬이 적 여섯을 묶어 기절시킵니다.' }),
    S('or3_foresee', '예지', '🔮', { kind: 'buff', party: true, sp: 24, cd: 35, buff: { cdr: 0.3, crit: 20, spd: 0.15 }, buffDur: 20, color: '#c0a8ff', desc: '나와 동료의 재사용 대기 -30%, 치명타 +20%, 이동 속도 +15%.' }),
    S('or3_star', '별점 (3연격)', '⭐', { kind: 'circle', dmg: 'm', mult: 3.0, range: 10, radius: 2.6, delay: 0.3, sp: 18, cd: 8, color: '#d0c0ff', desc: '별 → 별 → 운명의 별똥별로 이어지는 3연속 기술.',
      combo: [ST('두 번째 별', { mult: 3.4, color: '#e0d0ff' }), ST('운명의 별똥별', { kind: 'barrage', mult: 3.0, radius: 2.2, spreadR: 3.5, count: 5, delay: 0.3, interval: 0.1, color: '#fff0ff' })] }),
  ]], ['운명의 주관자', '운명을 다시 쓰는 예언자.', [
    S('or4_destiny', '천명', '🌟', { kind: 'buff', party: true, sp: 30, cd: 45, buff: { patk: 0.35, matk: 0.35, cdr: 0.25 }, buffDur: 20, color: '#e0d0ff', desc: '나와 동료의 공격력 +35%, 재사용 대기 -25%.' }),
    S('or4_cut', '운명 절단', '✂', { kind: 'line', dmg: 'm', mult: 8.0, len: 13, width: 2.4, delay: 0.4, status: { mark: 0.3, dur: 8 }, sp: 28, cd: 14, color: '#c080ff', desc: '운명의 실을 끊어 일직선의 적에게 큰 피해를 주고 약하게 만듭니다.' }),
    S('or4_fall', '별의 낙하', '🌠', { kind: 'barrage', dmg: 'm', mult: 4.0, range: 11, radius: 2.6, spreadR: 4.5, count: 8, delay: 0.5, interval: 0.15, status: { stun: 0.6 }, sp: 32, cd: 18, color: '#f0e0ff', desc: '하늘에서 별 여덟 개가 쏟아집니다.' }),
  ]]],
};
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
/** 클래스 계보: 2랭크 → 3랭크 → 4랭크 */
const LINES = {};
for (const [line, ups] of Object.entries(UPGRADES)) {
  const L = CLASSES[line];
  LINES[line] = [line];
  ups.forEach(([name, desc, skills], i) => {
    const id = `${line}${i + 3}`;
    CLASSES[id] = { base: L.base, rank: i + 3, line, name, icon: L.icon, color: L.color, desc, skills };
    LINES[line].push(id);
  });
  L.line = line;
}
// 1·2랭크 스킬 중 몇 개도 연속기로
const addCombo = (id, combo) => { for (const c of Object.values(CLASSES)) for (const s of c.skills) if (s.id === id) s.combo = combo; };
addCombo('sw_cleave', [ST('올려베기', { kind: 'arc', mult: 2.0, range: 2.8, angle: 120, color: '#ffe0a0' }), ST('회전베기', { kind: 'nova', mult: 2.6, radius: 3.2, knock: 1.5, color: '#ffc070' })]);
addCombo('mk_fists', [ST('돌려차기', { kind: 'arc', mult: 2.6, range: 2.8, angle: 200, hits: 1, knock: 1.5 }), ST('발경', { kind: 'nova', mult: 3.0, radius: 3, hits: 1, status: { stun: 0.8 } })]);
addCombo('ln_pierce', [ST('두 번째 찌르기', { mult: 2.6 }), ST('창 휩쓸기', { kind: 'arc', mult: 3.0, range: 3.6, angle: 200 })]);
addCombo('dc_storm', [ST('그림자 걸음', { kind: 'blink', mult: 2.2, range: 6, radius: 2.4, hits: 1 })]);
addCombo('ar_multi', [ST('연속 사격 2', { mult: 1.3 }), ST('마무리 화살', { count: 1, mult: 3.4, pierce: true, color: '#ffe080' })]);
for (const c of Object.values(CLASSES)) for (const s of c.skills) if (s.combo && !/연격|\(/.test(s.desc)) s.desc += ` (연속기: 다시 누르면 ${s.combo.map((x) => x.name).join(' → ')})`;
// ───────── 1~4랭크에도 스킬 3개씩 더 (클래스마다 6개) ─────────
const MORE_WORD = { sw: '강철', mg: '비전', ar: '바람깃', cl: '축복',
  guardian: ['수호', '성검', '천공'], berserker: ['분노', '핏빛', '광란'], lancer: ['창날', '돌격', '천창'], dancer: ['칼춤', '꽃잎', '환영'],
  pyro: ['불꽃', '업화', '홍련'], cryo: ['냉기', '설빙', '혹한'], storm: ['전류', '뇌운', '폭뢰'], necro: ['망령', '저주', '명계'],
  sniper: ['조준', '관통', '필중'], trapper: ['덫', '가시', '맹독'], falconer: ['깃털', '송곳발톱', '천공매'], rainer: ['빗줄기', '폭우', '화살비'],
  priest: ['은총', '신성', '천상'], monk: ['기공', '철권', '무극'], exorcist: ['부적', '파사', '봉마'], oracle: ['별빛', '운명', '천궁'] };
const MORE_STATUS = { pyro: { burn: 0.4, dur: 4 }, cryo: { slow: 0.5, dur: 2.5 }, storm: { stun: 0.5 }, necro: { mark: 0.15, dur: 5 }, trapper: { root: 1.2 }, sniper: { mark: 0.15, dur: 5 }, exorcist: { stun: 0.6 }, guardian: { stun: 0.5 }, monk: { stun: 0.4 }, lancer: { slow: 0.3, dur: 2 }, rainer: { slow: 0.3, dur: 2 } };
const KIND_NAME = { proj: ['탄', '🔹'], circle: ['낙하', '🔻'], nova: ['폭발', '💫'], line: ['파동', '〰️'], zone: ['영역', '⭕'], arc: ['난격', '🌙'], barrage: ['세례', '🌧️'], dash: ['돌진', '💨'], chain: ['연쇄', '🔗'] };
const KIND_DESC = { proj: '앞으로 날아가 맞은 곳에서 터지는', circle: '조준한 곳에 내리꽂히는', nova: '내 주변을 한꺼번에 휩쓰는', line: '앞으로 길게 뻗어 나가는', zone: '바닥에 남아 계속 피해를 주는', arc: '앞쪽 넓은 부채꼴을 연달아 베는', barrage: '조준한 곳 주변에 여러 번 쏟아지는', dash: '앞으로 내달리며 길 위의 적을 치는', chain: '적에서 적으로 튀어 다니는' };
function moreSkill(cls, C, kind, n) {
  const r = C.rank, M = [1.9, 2.8, 4.0, 5.6][r - 1];
  const dmg = (C.skills.find((x) => x.dmg) || {}).dmg || (C.base === 'mg' || C.base === 'cl' ? 'm' : 'p');
  const line = C.line || cls;
  const word = Array.isArray(MORE_WORD[line]) ? MORE_WORD[line][r - 2] : MORE_WORD[cls];
  const st = MORE_STATUS[line];
  const T = {
    proj: { mult: M, speed: 18, range: 11, radius: 0.6, explode: 1.6 + r * 0.2, cd: 7 },
    circle: { mult: M * 1.25, range: 10, radius: 2.4 + r * 0.2, delay: 0.4, cd: 9 },
    nova: { mult: M * 1.15, radius: 3 + r * 0.25, cd: 9 },
    line: { mult: M * 1.2, len: 8 + r, width: 2, delay: 0.3, cd: 9 },
    zone: { mult: M * 0.3, range: 9, radius: 2.8 + r * 0.2, dur: 5, tick: 0.5, cd: 14 },
    arc: { mult: M * 1.1, range: 3 + r * 0.2, angle: 150, cd: 6 },
    barrage: { mult: M * 0.8, range: 10, radius: 2, spreadR: 3.5, count: 4 + r, delay: 0.4, interval: 0.12, cd: 14 },
    dash: { mult: M, dist: 5 + r * 0.5, width: 1.6, cd: 8 },
    chain: { mult: M * 0.9, range: 11, jumps: 3 + r, jumpRange: 5, cd: 9 },
  }[kind];
  const [kn, ic] = KIND_NAME[kind];
  return S(`${cls}_x${n}`, `${word} ${kn}`, ic, { kind, dmg, ...T, mult: Math.round(T.mult * 10) / 10, sp: [12, 18, 24, 30][r - 1] + (T.cd > 10 ? 6 : 0), color: C.color, ...(st ? { status: st } : {}),
    desc: `${KIND_DESC[kind]} ${word}의 기술.${st ? (st.burn ? ' 불태워요.' : st.slow ? ' 느리게 해요.' : st.stun ? ' 잠깐 기절시켜요.' : st.root ? ' 묶어 둬요.' : ' 표식을 남겨요.') : ''}` });
}
for (const [cls, C] of Object.entries(CLASSES)) {
  if (!C.rank) C.rank = 2;
  if (C.rank > 4 || C.skills.length >= 6) continue;
  const melee = C.base === 'sw' || cls === 'monk' || C.line === 'monk';
  const pref = melee ? ['arc', 'dash', 'nova', 'line', 'circle', 'chain', 'barrage', 'zone', 'proj'] : ['circle', 'line', 'barrage', 'chain', 'zone', 'proj', 'nova', 'arc', 'dash'];
  const have = new Set(C.skills.map((x) => x.kind));
  const kinds = pref.filter((k) => !have.has(k)).slice(0, 6 - C.skills.length);
  kinds.forEach((k, i) => C.skills.push(moreSkill(cls, C, k, i + 1)));
}
// ───────── 5 · 6랭크: 계열의 끝 (새 스킬 4개씩 — 앞 랭크 스킬보다 훨씬 강해서 단축키를 새로 채우게 됨) ─────────
// [5랭크 이름, 설명, [스킬 이름·아이콘 ×4]], [6랭크 …]
const HIGH = {
  guardian: [['천공의 수호자', '하늘의 방패를 두른 수호자.', [['천공 방패격', '🌤'], ['수호 성벽', '🧱'], ['빛의 사슬', '⛓️‍💥'], ['천벌 돌격', '🐎']]], ['불멸의 성채', '어떤 공격도 꿰뚫지 못하는 살아 있는 요새.', [['성채 붕괴', '🏰'], ['영원의 맹세', '♾️'], ['신성 방진', '🔷'], ['최후의 심판', '⚖️']]]],
  berserker: [['피의 군주', '피를 마실수록 강해지는 전사.', [['핏빛 회오리', '🩸'], ['광란의 도약', '🦘'], ['혈투', '🥩'], ['짐승의 포효', '🐺']]], ['멸망의 화신', '세상을 부수는 분노 그 자체.', [['천지 양단', '🪓'], ['종말의 회전', '🌀'], ['분노 폭발', '💢'], ['멸망의 일격', '☄']]]],
  lancer: [['천창 기사', '하늘을 꿰뚫는 창.', [['천창 투척', '🌠'], ['용 사냥 찌르기', '🐉'], ['폭풍 창술', '🎐'], ['낙뢰 창', '⚡']]], ['용기사', '용의 힘을 깃든 창의 극의.', [['용의 낙하', '🐲'], ['천룡 돌격', '🏇'], ['창의 비', '🎏'], ['천지 관통', '🗻']]]],
  dancer: [['칼날 무희', '꽃처럼 흩날리는 검.', [['백화 난무', '💮'], ['그림자 춤', '🩰'], ['꽃잎 칼날', '🌼'], ['달빛 베기', '🌙']]], ['검의 여제', '천 자루의 검을 다루는 검무의 끝.', [['천검 난무', '⚔️'], ['환영 군무', '👯'], ['벚꽃 폭풍', '🌸'], ['일섬', '〽️']]]],
  pyro: [['태양 술사', '태양을 품은 마법사.', [['홍염 창', '🔱'], ['불새 떼', '🐤'], ['작열 장판', '🟧'], ['플레어', '✴️']]], ['원초의 불꽃', '세상이 처음 타오른 불꽃.', [['초신성', '💥'], ['화룡 강림', '🐉'], ['겁화', '🔥'], ['태양 붕괴', '🌅']]]],
  cryo: [['빙하 군주', '빙하를 움직이는 마법사.', [['빙하 창', '🧊'], ['서리 폭풍', '🌬️'], ['서리 관', '🥶'], ['빙결 파동', '💠']]], ['절대영도', '모든 것이 멈추는 순간.', [['절대영도', '❄️'], ['빙룡의 숨', '🐋'], ['영구 동토', '🏔️'], ['다이아몬드 더스트', '💎']]]],
  storm: [['천둥 군주', '먹구름을 부리는 마법사.', [['뇌신의 창', '⚡'], ['번개 그물', '🕸'], ['뇌운 소용돌이', '🌀'], ['천둥 북', '🥁']]], ['뇌신', '번개 그 자체가 된 존재.', [['천뢰', '🌩️'], ['천둥 이무기', '🐍'], ['멸망의 폭풍', '⛈️'], ['심판의 낙뢰', '🔆']]]],
  necro: [['망령 군주', '수많은 망령을 거느린 강령술사.', [['망령 행진', '💀'], ['혼백 착취', '👻'], ['저주 늪', '🟪'], ['뼈 감옥', '🦴']]], ['죽음의 왕', '삶과 죽음의 경계를 지배하는 왕.', [['명왕의 낫', '⚰️'], ['영혼 폭풍', '🌫️'], ['불사 대군', '🧟'], ['명계 개방', '🕳️']]]],
  sniper: [['천리안 사수', '보이는 모든 것을 맞히는 사수.', [['관통 저격', '🎯'], ['폭렬 탄', '💣'], ['연사', '🔫'], ['약점 간파', '🔎']]], ['신궁', '빗나가지 않는 화살의 전설.', [['신궁의 일격', '🏹'], ['별 꿰뚫기', '✨'], ['천 발의 화살', '🎇'], ['운명의 화살', '➶']]]],
  trapper: [['사냥의 달인', '숲 전체가 덫이 되는 사냥꾼.', [['가시 덩굴', '🌵'], ['연쇄 폭뢰', '🧨'], ['독안개', '☁️'], ['그물 비', '🥅']]], ['숲의 지배자', '숲이 그의 뜻대로 움직인다.', [['고목의 분노', '🌳'], ['대지 함정', '🕳'], ['맹독 정원', '🌿'], ['숲의 심판', '🍂']]]],
  falconer: [['하늘 사냥꾼', '매 떼를 부리는 사냥꾼.', [['매 떼 습격', '🦅'], ['급강하', '🪂'], ['깃털 폭풍', '🪶'], ['사냥 신호', '📯']]], ['폭풍의 매왕', '폭풍과 함께 날아드는 매의 왕.', [['폭풍 매', '🌪️'], ['천공의 발톱', '🐾'], ['깃털 비', '🌧'], ['매왕 강림', '👑']]]],
  rainer: [['폭우 사수', '하늘을 화살로 덮는 사수.', [['폭우 화살', '☔'], ['소나기', '🌦'], ['얼음 비', '🧊'], ['화살 태풍', '🎠']]], ['하늘의 사수', '하늘 전체가 활시위.', [['천상의 비', '🌈'], ['유성 화살', '🌠'], ['해일 화살', '🌊'], ['종말의 비', '🌑']]]],
  priest: [['대주교', '빛의 기적을 행하는 성직자.', [['성광 폭발', '🌟'], ['치유의 비', '💧'], ['빛의 창', '🗡'], ['축성', '🙏']]], ['성인', '기적 그 자체가 된 성인.', [['천국의 문', '⛩️'], ['대천사 강림', '👼'], ['영원한 빛', '☀️'], ['부활의 기적', '🕊️']]]],
  monk: [['권성', '주먹 하나로 산을 부수는 무도가.', [['백렬권', '👊'], ['용권', '🐉'], ['진공 장타', '🔵'], ['금강불괴', '🛡']]], ['무신', '무의 경지에 오른 신.', [['천지 붕괴권', '🌋'], ['무한 연타', '♾'], ['패왕 진각', '🦶'], ['무아', '🧘']]]],
  exorcist: [['천사', '하늘의 뜻을 전하는 퇴마사.', [['봉마 부적', '📜'], ['오행진', '☯️'], ['파사 화염', '🕯️'], ['결계 붕괴', '⛓']]], ['신선', '세상의 이치를 깨달은 퇴마의 끝.', [['천라 결계', '🔯'], ['뇌정 부적', '⚡'], ['만다라', '🪷'], ['승천', '🌄']]]],
  oracle: [['성좌의 예언자', '별자리를 읽는 예언자.', [['성좌 낙하', '♈'], ['운명 교차', '✖️'], ['별의 장막', '🌌'], ['예정된 파멸', '⏳']]], ['시간의 주인', '시간마저 다루는 예언자.', [['시간 정지', '⏸️'], ['영겁의 별', '🌟'], ['운명 재편', '🔄'], ['종언', '🔚']]]],
};
const HIGH_EXTRA = {"guardian": [[["수호의 낙인", "🔰"], ["방패 폭풍", "🌪"]], [["불굴의 함성", "📣"], ["천상 방벽", "🪟"]]], "berserker": [[["피의 축제", "🎪"], ["광전 난타", "🔨"]], [["파멸의 도끼", "🪚"], ["광기의 폭주", "🐗"]]], "lancer": [[["회전 창격", "🔄"], ["하늘 꿰기", "🪝"]], [["용의 숨결 창", "💨"], ["천창 낙하", "🪂"]]], "dancer": [[["나비의 춤", "🦋"], ["칼날 꽃비", "🏵️"]], [["월하 검무", "🎑"], ["만화경 베기", "🔮"]]], "pyro": [[["화염 채찍", "🪢"], ["불꽃 해일", "🌊"]], [["불사조 강림", "🐦‍🔥"], ["화산 분화", "🌋"]]], "cryo": [[["눈사태", "🏂"], ["얼음 꽃", "🌨"]], [["빙하 낙하", "🧊"], ["서리 왕관", "👑"]]], "storm": [[["전격 채찍", "🪄"], ["뇌광 구체", "🔮"]], [["천둥 왕좌", "🪑"], ["폭풍 군단", "🌩"]]], "necro": [[["해골 폭탄", "💣"], ["망령의 손", "✋"]], [["뼈의 군주", "🦴"], ["저승 문", "🚪"]]], "sniper": [[["관통탄 연사", "📍"], ["섬광탄", "📸"]], [["절대 조준", "🎯"], ["초장거리 사격", "🔭"]]], "trapper": [[["덩굴 감옥", "🪤"], ["독침 폭풍", "🦂"]], [["숲의 포옹", "🌲"], ["만개한 독꽃", "🌺"]]], "falconer": [[["사냥매의 시선", "👁️"], ["발톱 난무", "🪶"]], [["천공 사냥", "🏹"], ["매 군단", "🦅"]]], "rainer": [[["안개비", "🌫"], ["우박 화살", "🧊"]], [["뇌우 화살", "⛈"], ["천상의 폭포", "💦"]]], "priest": [[["정화의 빛", "✨"], ["신성 방패", "🛡️"]], [["빛의 심판", "⚖"], ["성역 강림", "🏛️"]]], "monk": [[["철산고", "🏯"], ["연환각", "🦵"]], [["천마 신권", "🐎"], ["일권 필살", "💥"]]], "exorcist": [[["봉인 사슬", "🔗"], ["부적 폭풍", "🀄"]], [["천벌 부적", "🧧"], ["금강 결계", "💠"]]], "oracle": [[["별의 눈물", "💧"], ["운명의 실", "🧵"]], [["시간 역행", "⏪"], ["영원의 별자리", "🌠"]]]};
for (const [l, [a, b]] of Object.entries(HIGH_EXTRA)) { HIGH[l][0][2].push(...a); HIGH[l][1][2].push(...b); }
for (const [line, ranks] of Object.entries(HIGH)) {
  const r3 = CLASSES[line + '3'].skills, r4 = CLASSES[line + '4'].skills, L = CLASSES[line];
  ranks.forEach(([name, desc, sk], i) => {
    const rk = i + 5, mul = rk === 5 ? 1.55 : 2.2;
    const src = rk === 5 ? [r3[0], r3[1], r4[0], r3[2], r4[1], r4[2]] : [r4[0], r4[1], r4[2], r3[0], r3[1], r3[2]];
    const skills = sk.map(([nm, ic], j) => {
      const b = src[j];
      const o = { ...b, id: `${line}${rk}_${j}`, name: nm, icon: ic, combo: b.combo ? b.combo.map((c) => ({ ...c, mult: c.mult ? Math.round(c.mult * mul * 10) / 10 : c.mult })) : undefined };
      if (o.mult) o.mult = Math.round(o.mult * mul * 10) / 10;
      for (const k of ['radius', 'len', 'range']) if (o[k]) o[k] = Math.round(o[k] * (rk === 5 ? 1.12 : 1.25) * 10) / 10;
      if (o.count) o.count = Math.round(o.count * (rk === 5 ? 1.25 : 1.5));
      if (o.buff) o.buff = Object.fromEntries(Object.entries(o.buff).map(([k, v]) => [k, Math.round(v * (rk === 5 ? 1.3 : 1.6) * 100) / 100]));
      if (o.heal) o.heal = Math.round(o.heal * mul * 100) / 100;
      o.sp = Math.round((b.sp || 10) * (rk === 5 ? 1.3 : 1.6));
      o.desc = `${b.desc.replace(/\s*\(연속기:.*\)$/, '')} — 「${b.name.replace(/\s*\(.*\)/, '')}」보다 훨씬 강력해요 (${rk}랭크).`;
      return o;
    });
    UPGRADES[line].push([name, desc, skills]);
    const id = `${line}${rk}`;
    CLASSES[id] = { base: L.base, rank: rk, line, name, icon: L.icon, color: L.color, desc, skills };
    LINES[line].push(id);
  });
}
/** 스킬 한 번의 대략적인 위력 (여러 번 맞히는 스킬 · 연속기 포함) — 밸런스용 */
function skillPower(s) {
  if (!s.mult) return 0;
  let m = s.mult;
  if (s.kind === 'zone' || s.kind === 'orbit') m *= Math.min(14, (s.dur || 4) / (s.tick || 0.5)) * 0.45;
  if (s.kind === 'barrage' || s.kind === 'traps') m *= (s.count || 3) * 0.55;
  if (s.kind === 'proj' && s.count > 1) m *= s.count * 0.6;
  if (s.kind === 'chain') m *= 1 + (s.jumps || 3) * 0.35;
  if (s.combo) m += s.combo.reduce((a, c) => a + (c.mult || s.mult) * (c.count > 1 ? c.count * 0.6 : 1), 0) * 0.8;
  return m / Math.max(4, s.cd || 6) * 6;
}
const rankPower = (id) => { const k = CLASSES[id].skills.filter((x) => x.mult); return k.length ? k.reduce((a, x) => a + skillPower(x), 0) / k.length : 0; };
// 랭크가 오를수록 확실히 세게: 각 계열에서 앞 랭크보다 평균 위력이 1.3배 이상이 되도록 맞춤
for (const line of Object.values(LINES)) {
  const chain = [CLASSES[line[0]].base, ...line];
  for (let i = 1; i < chain.length; i++) {
    const prev = rankPower(chain[i - 1]), cur = rankPower(chain[i]), want = prev * 1.3;
    if (cur > 0 && cur < want) {
      const f = want / cur;
      for (const x of CLASSES[chain[i]].skills) { if (x.mult) x.mult = Math.round(x.mult * f * 10) / 10; if (x.combo) x.combo = x.combo.map((c) => (c.mult ? { ...c, mult: Math.round(c.mult * f * 10) / 10 } : c)); }
    }
  }
}
for (const [id, c] of Object.entries(CLASSES)) { c.id = id; if (!c.rank) c.rank = 2; for (const s of c.skills) s.cls = id; }
const SKILLS = {};
for (const c of Object.values(CLASSES)) for (const s of c.skills) SKILLS[s.id] = s;
// 전직 스킬은 아이콘도 모두 다르게 (같은 그림이 겹치지 않게)
const ICON_FIX = {"gd_bash": "🔰", "ln_throw": "🥢", "st_chain": "🔗", "nc_drain": "🧛", "sn_aim": "🔭", "bk3_rend": "🌹", "bk3_thirst": "🍷", "dc3_fan": "🀄", "py3_chain": "🪔", "py3_phoenix": "🐦‍🔥", "cr3_volley": "🧷", "cr3_prison": "🥶", "st3_strike": "🌐", "st3_haste": "🏃", "nc3_knight": "🛡️", "sn3_triple": "🎳", "sn3_eye": "🧿", "tp3_poison": "🍄", "fc3_flock": "🐦", "fc3_raid": "🦉", "rn3_burst": "🎐", "rn3_gale": "🍃", "rn3_whirl": "🎠", "pr3_light": "💫", "pr3_great": "🌷", "pr3_revive": "🌅", "mk3_hundred": "🥊", "mk3_wave": "🌬", "mk3_iron": "🗿", "ex3_talisman": "🧧", "ex3_circle": "🔯", "ex3_fire": "🏮", "or3_chain": "♾", "or3_foresee": "⌛", "gd4_aegis": "👑", "bk4_leap": "🏔️", "bk4_cyclone": "🌪️", "ln4_skyfall": "🐦‍⬛", "ln4_storm": "🎋", "ln4_break": "🚀", "dc4_phantom": "🌑", "dc4_blades": "🗡️", "dc4_rain": "🌺", "py4_meteors": "🌌", "py4_vortex": "♨", "cr4_breath": "🐋", "cr4_comet": "🌨️", "st4_judg": "🌩️", "st4_eye": "👁️‍🗨️", "st4_dragon": "🐍", "sn4_kill": "☠️", "sn4_ray": "📡", "sn4_storm": "🏹", "tp4_field": "🪨", "tp4_snare": "🪢", "fc4_swarm": "🕊️", "fc4_sweep": "🌬️", "fc4_eye": "🦚", "rn4_heaven": "🌈", "pr4_heaven": "⛪", "pr4_spear": "🗼", "mk4_sky": "☄️", "mk4_trance": "🪷", "ex4_net": "🕸️", "or4_destiny": "🪐", "or4_fall": "💎"};
for (const [id, ic] of Object.entries(ICON_FIX)) if (SKILLS[id]) SKILLS[id].icon = ic;
/** 기본 클래스에서 나아갈 수 있는 상위 클래스 */
const ADVANCE = { sw: ['guardian', 'berserker', 'lancer', 'dancer'], mg: ['pyro', 'cryo', 'storm', 'necro'], ar: ['sniper', 'trapper', 'falconer', 'rainer'], cl: ['priest', 'monk', 'exorcist', 'oracle'] };
/** 다음에 전직할 수 있는 클래스: 1랭크면 4갈래 중 하나, 그다음은 고른 길의 다음 단계 하나 */
function advOptions(c) {
  if (c.classes.length >= MAX_RANK) return [];
  if (c.classes.length === 1) return ADVANCE[c.base].slice();
  const line = CLASSES[c.classes[1].id]?.line;
  const next = line && LINES[line][c.classes.length - 1];
  return next && !c.classes.some((x) => x.id === next) ? [next] : [];
}

// 소환수 (플레이어 편)
const PETS = {
  skel: { name: '해골 병사', shape: 'humanoid', color: '#e8e0d0', c2: '#6a5a8a', size: 0.85, hp: 0.6, atk: 0.55, range: 1.6, spd: 4.2, aspd: 1.1 },
  bknight: { name: '해골 기사', shape: 'humanoid', color: '#d8d0c0', c2: '#4a3a6a', size: 1.0, hp: 0.9, atk: 0.7, range: 1.8, spd: 4.4, aspd: 1.0 },
  shade: { name: '그림자 분신', shape: 'humanoid', color: '#403050', c2: '#c080ff', size: 0.9, hp: 0.5, atk: 0.75, range: 1.8, spd: 6, aspd: 0.7 },
  hawk: { name: '매', shape: 'bird', color: '#a07040', c2: '#f0e0c0', size: 0.6, hp: 0.4, atk: 0.7, range: 1.4, spd: 9, aspd: 0.8, fly: true },
};

// ───────────── 몬스터 ─────────────
// shape: 화면에서 어떤 모양으로 그릴지. ai: melee(근접) ranged(원거리) charge(돌진) caster(지점 마법)
const MOBS = {
  // 1. 이슬 숲길
  shroom: { name: '버섯깨비', shape: 'mushroom', color: '#e05848', c2: '#f8ecd8', size: 0.8, ai: 'melee', spd: 2.4 },
  bunny: { name: '말랑 판다', shape: 'bunny', color: '#f0f0e0', c2: '#88c860', size: 0.7, ai: 'melee', spd: 3.4, hp: 0.8 },
  sprout: { name: '가시 선인장', shape: 'plant', color: '#58a848', c2: '#e8d060', size: 0.8, ai: 'ranged', spd: 0, hp: 0.9, proj: '#a8e070' },
  // 2. 바람언덕
  wolf: { name: '뿔사슴', shape: 'beast', color: '#8a8a98', c2: '#d8d0c8', size: 0.95, ai: 'melee', spd: 4.2 },
  turtle: { name: '이끼 나무정령', shape: 'turtle', color: '#6a8858', c2: '#a89878', size: 1.1, ai: 'melee', spd: 1.6, hp: 1.6, def: 1.6 },
  goblin: { name: '고블린 사수', shape: 'goblin', color: '#78b058', c2: '#8a5a38', size: 0.8, ai: 'ranged', spd: 2.8, hp: 0.8, proj: '#e0c080' },
  // 3. 잊힌 수도원
  skeleton: { name: '해골 수도병', shape: 'skeleton', color: '#e8e0c8', c2: '#5a4868', size: 0.95, ai: 'melee', spd: 3.0 },
  wraith: { name: '떠도는 원혼', shape: 'ghost', color: '#a0b8f0', c2: '#4858a8', size: 0.9, ai: 'caster', spd: 2.4, hp: 0.8, fly: true },
  gargoyle: { name: '뿔 가고일', shape: 'golem', color: '#8a8890', c2: '#58c0e8', size: 1.1, ai: 'charge', spd: 2.6, hp: 1.4, def: 1.5 },
  // 4. 수정 동굴
  crab: { name: '수정게', shape: 'crab', color: '#58b8d8', c2: '#c0f0ff', size: 0.95, ai: 'melee', spd: 3.0, def: 1.6 },
  bat: { name: '동굴 박쥐', shape: 'bat', color: '#5a4868', c2: '#c06080', size: 0.75, ai: 'melee', spd: 4.6, hp: 0.7, fly: true },
  cgolem: { name: '수정 정령', shape: 'golem', color: '#6890b8', c2: '#a0f0ff', size: 1.3, ai: 'charge', spd: 2.2, hp: 1.8, def: 1.8 },
  // 5. 잿빛 협곡
  lizard: { name: '불꽃 새끼용', shape: 'beast', color: '#c85030', c2: '#f8b040', size: 0.95, ai: 'melee', spd: 3.8 },
  imp: { name: '잿불 임프', shape: 'goblin', color: '#d84838', c2: '#3a2020', size: 0.75, ai: 'caster', spd: 3.2, hp: 0.8, fly: true },
  ogre: { name: '협곡 털보', shape: 'ogre', color: '#a87858', c2: '#5a3a28', size: 1.5, ai: 'charge', spd: 2.4, hp: 2.2 },
  // 6. 서리 첨탑
  icewolf: { name: '서리 사슴', shape: 'beast', color: '#d0e8f8', c2: '#68a8e0', size: 1.0, ai: 'melee', spd: 4.4 },
  yeti: { name: '눈보라 설인', shape: 'ogre', color: '#f0f4f8', c2: '#7888a8', size: 1.4, ai: 'charge', spd: 2.6, hp: 2.0 },
  frostwisp: { name: '얼음 정령', shape: 'ghost', color: '#c8f0ff', c2: '#58a8e8', size: 0.85, ai: 'ranged', spd: 2.6, hp: 0.8, fly: true, proj: '#c0f0ff' },
  // 7. 별의 정원
  shadowk: { name: '그림자 기사', shape: 'knight', color: '#383048', c2: '#a878f8', size: 1.1, ai: 'melee', spd: 3.2, hp: 1.3, def: 1.4 },
  starsp: { name: '별빛 해골령', shape: 'ghost', color: '#f8e8a0', c2: '#8858c8', size: 0.85, ai: 'caster', spd: 2.8, fly: true },
  voidb: { name: '공허의 촉수', shape: 'beast', color: '#483858', c2: '#d058f8', size: 1.2, ai: 'charge', spd: 3.6, hp: 1.4 },

  // ═══ 2장 ═══
  // 9. 안개 늪
  bogshroom: { name: '독안개 버섯', shape: 'mushroom', color: '#6a9a48', c2: '#d0e8a0', size: 0.9, ai: 'caster', spd: 2.2, hp: 0.9 },
  bogtree: { name: '늪지 고목', shape: 'turtle', color: '#4a5a38', c2: '#8a7a58', size: 1.25, ai: 'charge', spd: 2.0, hp: 1.8, def: 1.5 },
  wisp: { name: '도깨비불', shape: 'ghost', color: '#a0f0a0', c2: '#40a060', size: 0.8, ai: 'ranged', spd: 3.0, hp: 0.7, fly: true, proj: '#a0ffa0' },
  // 10. 태양 모래 신전
  scarab: { name: '황금 쇠똥벌레', shape: 'crab', color: '#e8b840', c2: '#5a3a18', size: 0.95, ai: 'melee', spd: 3.4, def: 1.7 },
  mummy: { name: '붕대 수호병', shape: 'skeleton', color: '#e8dcc0', c2: '#a08050', size: 1.0, ai: 'melee', spd: 2.8, hp: 1.3 },
  sandimp: { name: '모래바람 임프', shape: 'goblin', color: '#e0a040', c2: '#6a3818', size: 0.8, ai: 'caster', spd: 3.4, hp: 0.8, fly: true },
  // 11. 천둥 구름섬
  skybird: { name: '번개 깃털새', shape: 'bird', color: '#f8f0a0', c2: '#5888e8', size: 0.9, ai: 'melee', spd: 5.2, hp: 0.8, fly: true },
  cloudsp: { name: '구름 요정', shape: 'ghost', color: '#ffffff', c2: '#ffb0d8', size: 0.85, ai: 'ranged', spd: 2.8, hp: 0.8, fly: true, proj: '#fff0a0' },
  thunderg: { name: '뇌운 거인', shape: 'golem', color: '#8090c8', c2: '#ffe060', size: 1.35, ai: 'charge', spd: 2.6, hp: 2.0, def: 1.4 },
  // 12. 용암 심장부
  magmab: { name: '용암 외눈이', shape: 'golem', color: '#c84828', c2: '#ffb030', size: 1.3, ai: 'charge', spd: 2.4, hp: 2.1, def: 1.5 },
  firedemon: { name: '화염 악마', shape: 'goblin', color: '#e03828', c2: '#401010', size: 0.95, ai: 'caster', spd: 3.2, hp: 0.9 },
  cinder: { name: '불씨 해골', shape: 'ghost', color: '#ffa040', c2: '#c03010', size: 0.85, ai: 'ranged', spd: 3.0, hp: 0.8, fly: true, proj: '#ff9040' },
  // 13. 꿈의 끝
  dreamk: { name: '악몽 기사', shape: 'knight', color: '#e8a0d8', c2: '#6030a0', size: 1.15, ai: 'melee', spd: 3.4, hp: 1.4, def: 1.5 },
  nightm: { name: '악몽 촉수', shape: 'beast', color: '#5a3880', c2: '#ff80d0', size: 1.2, ai: 'charge', spd: 3.8, hp: 1.5 },
  dwyrm: { name: '꿈결 새끼용', shape: 'dragon', color: '#c8a0ff', c2: '#ffe0ff', size: 1.0, ai: 'caster', spd: 3.4, hp: 1.0, fly: true },

  // ═══ 3장: 잃어버린 바다 왕국 ═══
  seacrab: { name: '집게 대장', shape: 'crab', color: '#e05040', c2: '#ffd0a0', size: 1.0, ai: 'melee', spd: 3.2, def: 1.7 },
  gull: { name: '갈매기 검객', shape: 'bird', color: '#f0f4f8', c2: '#f0a040', size: 0.85, ai: 'melee', spd: 5.0, hp: 0.8, fly: true },
  jelly: { name: '해파리 정령', shape: 'ghost', color: '#ffb0e0', c2: '#a060ff', size: 0.85, ai: 'ranged', spd: 2.6, hp: 0.8, fly: true, proj: '#ffb0f0' },
  drowned: { name: '물에 잠긴 기사', shape: 'skeleton', color: '#90c8c0', c2: '#305850', size: 1.05, ai: 'melee', spd: 3.0, hp: 1.3, def: 1.3 },
  coralg: { name: '산호 골렘', shape: 'golem', color: '#ff8070', c2: '#ffe0d0', size: 1.35, ai: 'charge', spd: 2.4, hp: 2.0, def: 1.6 },
  siren: { name: '세이렌의 메아리', shape: 'ghost', color: '#80e0d0', c2: '#2080a0', size: 0.9, ai: 'caster', spd: 2.8, hp: 0.9, fly: true },
  angler: { name: '초롱 아귀', shape: 'beast', color: '#283860', c2: '#ffe070', size: 1.2, ai: 'charge', spd: 3.6, hp: 1.6 },
  deepeye: { name: '심해 외눈이', shape: 'golem', color: '#3858a8', c2: '#80f0ff', size: 1.25, ai: 'melee', spd: 2.6, hp: 1.8, def: 1.4 },
  pearl: { name: '진주 해골', shape: 'ghost', color: '#f8f4f0', c2: '#a0c8ff', size: 0.85, ai: 'ranged', spd: 3.0, hp: 0.8, fly: true, proj: '#f0f8ff' },
  bonedeer: { name: '뼈 사슴', shape: 'beast', color: '#e8e4d8', c2: '#6a6058', size: 1.0, ai: 'melee', spd: 4.6, hp: 1.0 },
  ghoul: { name: '유령 선원', shape: 'skeleton', color: '#b0c8b8', c2: '#3a4a40', size: 0.95, ai: 'melee', spd: 3.4, hp: 1.1 },
  bonedrake: { name: '뼈 비룡', shape: 'dragon', color: '#e0dcd0', c2: '#70f0c0', size: 1.05, ai: 'caster', spd: 3.4, hp: 1.1, fly: true },
  tritonk: { name: '해왕 근위병', shape: 'knight', color: '#40a8b0', c2: '#f0d060', size: 1.15, ai: 'melee', spd: 3.4, hp: 1.5, def: 1.5 },
  kraken: { name: '새끼 크라켄', shape: 'beast', color: '#7040a0', c2: '#ff80a0', size: 1.2, ai: 'charge', spd: 3.8, hp: 1.5 },
  abyssimp: { name: '심연 임프', shape: 'goblin', color: '#3060c0', c2: '#101830', size: 0.85, ai: 'caster', spd: 3.4, hp: 0.9, fly: true },
  // ═══ 4장: 하늘 끝 성채 ═══
  windsp: { name: '바람 정령', shape: 'ghost', color: '#c8ffe0', c2: '#60d0a0', size: 0.85, ai: 'ranged', spd: 3.4, hp: 0.8, fly: true, proj: '#c0ffe0' },
  harpy: { name: '하피 전사', shape: 'bird', color: '#a070d0', c2: '#ffe0a0', size: 1.0, ai: 'melee', spd: 5.2, hp: 0.9, fly: true },
  stoneg: { name: '돌 수호자', shape: 'golem', color: '#9898a0', c2: '#80e0ff', size: 1.4, ai: 'charge', spd: 2.4, hp: 2.2, def: 1.8 },
  gearbot: { name: '태엽 병정', shape: 'knight', color: '#c89048', c2: '#603818', size: 1.1, ai: 'melee', spd: 3.2, hp: 1.4, def: 1.6 },
  clockimp: { name: '시계 도깨비', shape: 'goblin', color: '#d0a050', c2: '#403020', size: 0.85, ai: 'caster', spd: 3.4, hp: 0.9 },
  tickbat: { name: '똑딱 박쥐', shape: 'bat', color: '#e0b040', c2: '#503010', size: 0.8, ai: 'melee', spd: 5.4, hp: 0.7, fly: true },
  aurdeer: { name: '오로라 사슴', shape: 'beast', color: '#a0f0d0', c2: '#8060ff', size: 1.0, ai: 'melee', spd: 4.8 },
  snowg: { name: '서리 거인', shape: 'ogre', color: '#c0f0ff', c2: '#4080c0', size: 1.5, ai: 'charge', spd: 2.6, hp: 2.3 },
  aurwisp: { name: '오로라 정령', shape: 'ghost', color: '#80ffc0', c2: '#c080ff', size: 0.85, ai: 'ranged', spd: 3.0, hp: 0.8, fly: true, proj: '#a0ffd0' },
  nebshroom: { name: '별무리 버섯', shape: 'mushroom', color: '#8060e0', c2: '#ffe0ff', size: 0.95, ai: 'caster', spd: 2.6, hp: 1.0 },
  nebtree: { name: '성운 나무', shape: 'turtle', color: '#5040a0', c2: '#a0c0ff', size: 1.3, ai: 'charge', spd: 2.2, hp: 2.0, def: 1.6 },
  comet: { name: '혜성 해골', shape: 'ghost', color: '#a0d0ff', c2: '#ffffff', size: 0.85, ai: 'ranged', spd: 3.4, hp: 0.8, fly: true, proj: '#c0e0ff' },
  seraph: { name: '창세의 기사', shape: 'knight', color: '#f8f0d0', c2: '#ffd040', size: 1.2, ai: 'melee', spd: 3.6, hp: 1.6, def: 1.6 },
  geneye: { name: '창세의 눈', shape: 'golem', color: '#ffffff', c2: '#ffd040', size: 1.2, ai: 'caster', spd: 2.6, hp: 1.4 },
  chaos: { name: '혼돈의 촉수', shape: 'beast', color: '#202028', c2: '#ff4080', size: 1.3, ai: 'charge', spd: 4.0, hp: 1.7 },

  // ── 보스 ──
  b_shroom: { name: '거대 버섯왕', shape: 'mushroom', color: '#c83838', c2: '#fff0d8', size: 2.6, boss: true, ai: 'melee', spd: 2.0, patterns: ['slam', 'summon', 'rain'], minion: 'shroom', sig: ['spore', 'orbs'], tip: '포자 폭탄은 모여서 나눠 맞고, 왕에게 굴러가는 포자 구슬은 둘이 나눠서 부수세요!' },
  b_goblin: { name: '고블린 족장 우르그', shape: 'goblin', color: '#5a9840', c2: '#c84838', size: 2.2, boss: true, ai: 'melee', spd: 2.6, patterns: ['charge', 'barrage', 'slam', 'summon', 'cross'], minion: 'goblin', sig: ['drums', 'meteor'], tip: '북이 서면 양쪽으로 나눠 부수고, 큰 바위(운석)는 노란 원에 함께 모여 막으세요! 십자 돌격은 대각선으로 피해요.' },
  b_abbot: { name: '타락한 수도원장', shape: 'skeleton', color: '#d8c8a8', c2: '#7a2858', size: 2.2, boss: true, ai: 'caster', spd: 2.2, patterns: ['rain', 'barrage', 'line', 'summon', 'spiral'], minion: 'skeleton', sig: ['brand', 'tether'], tip: '낙인이 찍히면 흩어지고, 영혼의 사슬에 묶이면 서로 붙어 있어야 해요. 회전 탄막은 틈으로!' },
  b_crystal: { name: '수정 거인', shape: 'golem', color: '#5888c8', c2: '#c0ffff', size: 2.8, boss: true, ai: 'melee', spd: 1.8, patterns: ['slam', 'line', 'barrage', 'charge', 'cross'], def: 1.6, sig: ['guard', 'beam'], tip: '수정 갑옷은 등 뒤를 노리고, 광선이 모이면 바위 기둥 뒤로 숨으세요!' },
  b_wyvern: { name: '잿불 와이번', shape: 'dragon', color: '#b83828', c2: '#f8a838', size: 2.6, boss: true, ai: 'caster', spd: 3.0, patterns: ['rain', 'line', 'charge', 'barrage', 'spiral'], fly: true, sig: ['haven', 'beam'], tip: '불바다엔 서로 다른 안전지대로, 광선이 모이면 기둥 뒤에 숨어요!' },
  b_queen: { name: '서리 여왕 엘사리아', shape: 'queen', color: '#d8f0ff', c2: '#4878c8', size: 2.2, boss: true, ai: 'caster', spd: 2.4, patterns: ['rain', 'barrage', 'nova', 'summon', 'line', 'spiral'], minion: 'frostwisp', sig: ['prison', 'meteor'], tip: '얼음 감옥에 갇힌 동료를 빨리 구하고, 운석은 함께 모여서 막아요!' },
  b_lord: { name: '그림자 군주 노크타', shape: 'knight', color: '#282030', c2: '#c058ff', size: 2.6, boss: true, ai: 'melee', spd: 2.8, patterns: ['slam', 'rain', 'charge', 'barrage', 'nova', 'summon', 'line', 'cross'], minion: 'shadowk', sig: ['seals', 'tether', 'beam', 'brand'], tip: '봉인 두 곳 동시에 밟기 · 사슬은 붙어 있기 · 광선은 기둥 뒤 · 낙인은 흩어지기! 모든 공략이 나와요.' },
  // 2장 보스
  b_hydra: { name: '늪의 군주 므로가', shape: 'beast', color: '#4a7a48', c2: '#c0f070', size: 2.6, boss: true, ai: 'caster', spd: 2.2, patterns: ['rain', 'barrage', 'summon', 'nova', 'spiral'], minion: 'wisp', sig: ['spore', 'brand', 'orbs'], tip: '포자는 모이고, 낙인은 흩어지고, 구슬은 부수세요. 둘이 번갈아 움직여야 해요.' },
  b_pharaoh: { name: '태양왕 세트라', shape: 'skeleton', color: '#f0c850', c2: '#3858c8', size: 2.4, boss: true, ai: 'caster', spd: 2.4, patterns: ['line', 'rain', 'barrage', 'summon', 'charge', 'cross'], minion: 'mummy', def: 1.3, sig: ['guard', 'beam', 'drums'], tip: '태양 방패는 등 뒤에서! 광선은 기둥 뒤로, 북은 둘이 나눠서 부숴요.' },
  b_storm: { name: '폭풍룡 텐페스', shape: 'dragon', color: '#5888e8', c2: '#ffe060', size: 2.8, boss: true, ai: 'caster', spd: 3.2, patterns: ['rain', 'line', 'charge', 'barrage', 'nova', 'spiral'], fly: true, sig: ['haven', 'seals', 'tether'], tip: '안전지대는 한 사람씩, 봉인은 동시에, 사슬은 가까이! 하늘을 나는 용이라 돌진이 빨라요.' },
  b_titan: { name: '용암 거신 볼카르', shape: 'golem', color: '#b83818', c2: '#ffc040', size: 3.0, boss: true, ai: 'melee', spd: 2.0, patterns: ['slam', 'charge', 'rain', 'nova', 'line', 'cross'], def: 1.6, sig: ['guard', 'meteor', 'orbs'], tip: '거신은 앞이 단단해요. 운석은 함께 막고, 용암 구슬은 닿기 전에 부수세요!' },
  b_dream: { name: '꿈을 삼킨 자 루나크', shape: 'queen', color: '#f0c0ff', c2: '#6020a0', size: 2.6, boss: true, ai: 'caster', spd: 2.8, patterns: ['rain', 'barrage', 'nova', 'summon', 'line', 'charge', 'spiral'], minion: 'dreamk', sig: ['seals', 'prison', 'brand', 'beam', 'orbs'], tip: '봉인·감옥·낙인·광선·구슬이 모두 나와요! 둘이서 차근차근 처리하세요.' },
  // 3장 보스
  b_crabking: { name: '대왕 집게 클라브', shape: 'crab', color: '#f0a030', c2: '#ff5040', size: 3.0, boss: true, ai: 'melee', spd: 2.2, patterns: ['slam', 'charge', 'barrage', 'cross'], def: 1.6, minion: 'seacrab', sig: ['guard', 'orbs', 'meteor'], tip: '단단한 등딱지는 뒤에서! 진주 구슬은 닿기 전에 부수고, 거대 파도(운석)는 함께 막으세요.' },
  b_siren: { name: '세이렌 여왕 로렐라', shape: 'queen', color: '#80e0d0', c2: '#2080a0', size: 2.4, boss: true, ai: 'caster', spd: 2.8, patterns: ['rain', 'barrage', 'line', 'spiral', 'summon'], minion: 'siren', sig: ['brand', 'tether', 'prison'], tip: '노래(낙인)는 흩어지고, 사슬은 붙어 있고, 물방울 감옥은 동료가 깨 주세요!' },
  b_abyss: { name: '심해의 군주 아비스', shape: 'beast', color: '#203050', c2: '#ffe060', size: 2.8, boss: true, ai: 'caster', spd: 2.4, patterns: ['rain', 'nova', 'line', 'spiral', 'charge'], minion: 'angler', sig: ['beam', 'spore', 'orbs'], tip: '초롱불 광선은 기둥 뒤로! 포자는 모이고 구슬은 부수세요.' },
  wb_orca: { name: '별을 삼킨 고래 오르카', shape: 'dragon', color: '#3a3070', c2: '#ffe880', size: 3.4, ai: 'caster', spd: 2.4, fly: true, ev: true },
  b_whale: { name: '망령 고래왕 모비', shape: 'dragon', color: '#e8e4d8', c2: '#70f0c0', size: 3.0, boss: true, ai: 'caster', spd: 2.6, patterns: ['slam', 'rain', 'barrage', 'cross', 'nova'], fly: true, sig: ['meteor', 'haven', 'brand'], tip: '뼈 해일은 안전지대로 각자, 뼈 운석은 함께, 낙인은 흩어지세요!' },
  b_nereus: { name: '해왕 네레우스', shape: 'knight', color: '#30a0b0', c2: '#f0d060', size: 2.8, boss: true, ai: 'melee', spd: 3.0, patterns: ['slam', 'charge', 'line', 'cross', 'spiral', 'summon'], minion: 'tritonk', sig: ['seals', 'beam', 'tether', 'meteor', 'prison'], tip: '바다의 모든 힘! 봉인·광선·사슬·운석·감옥을 둘이 차근차근 처리하세요.' },
  // 4장 보스
  b_harpyq: { name: '폭풍 하피 여왕', shape: 'bird', color: '#a070d0', c2: '#ffe060', size: 2.6, boss: true, ai: 'caster', spd: 3.6, patterns: ['charge', 'rain', 'spiral', 'line'], fly: true, minion: 'harpy', sig: ['haven', 'orbs', 'brand'], tip: '돌풍엔 각자 안전지대로, 바람 구슬은 부수고, 깃털 낙인은 흩어지세요!' },
  b_clock: { name: '시간의 기계왕 크로노', shape: 'golem', color: '#c89048', c2: '#80f0ff', size: 2.8, boss: true, ai: 'melee', spd: 2.2, patterns: ['slam', 'cross', 'barrage', 'line', 'summon'], def: 1.6, minion: 'gearbot', sig: ['guard', 'seals', 'drums', 'beam'], tip: '태엽 갑옷은 뒤에서, 시간 봉인은 동시에, 태엽 북은 나눠서, 광선은 기둥 뒤로!' },
  b_frostd: { name: '오로라 서리룡 보레아스', shape: 'dragon', color: '#a0f0ff', c2: '#c080ff', size: 3.0, boss: true, ai: 'caster', spd: 3.0, patterns: ['rain', 'line', 'nova', 'spiral', 'charge'], fly: true, minion: 'aurwisp', sig: ['prison', 'meteor', 'haven', 'tether'], tip: '얼음 감옥은 구하고, 오로라 운석은 함께, 눈보라는 각자 안전지대로, 사슬은 붙어서!' },
  b_witch: { name: '성운의 마녀 네뷸라', shape: 'queen', color: '#8060e0', c2: '#ffb0ff', size: 2.4, boss: true, ai: 'caster', spd: 2.8, patterns: ['rain', 'barrage', 'spiral', 'cross', 'summon'], minion: 'nebshroom', sig: ['spore', 'orbs', 'beam', 'brand'], tip: '별가루 포자는 모이고, 성운 구슬은 부수고, 광선은 기둥 뒤로, 낙인은 흩어지세요!' },
  b_astra: { name: '창세신 아스트라', shape: 'queen', color: '#fff4d0', c2: '#ffc030', size: 3.0, boss: true, ai: 'caster', spd: 3.0, patterns: ['slam', 'rain', 'barrage', 'nova', 'line', 'cross', 'spiral', 'charge', 'summon'], minion: 'seraph', sig: ['seals', 'prison', 'brand', 'beam', 'orbs', 'meteor', 'tether', 'haven', 'spore'], tip: '이 세상의 모든 공략이 나와요! 최후의 싸움입니다.' },
  // 보스 공략 장치 (공격하지 않고 움직이지 않음)
  wdrum: { name: '전쟁 북', shape: 'golem', color: '#8a5a30', c2: '#e04030', size: 1.1, ai: 'none', spd: 0, hp: 1, prop: true },
  goldbun: { name: '황금 토끼', shape: 'bunny', color: '#ffd040', c2: '#fff0a0', size: 0.9, ai: 'flee', spd: 6.2, hp: 14, def: 1.2 },
  rpillar: { name: '바위 기둥', shape: 'golem', color: '#a8a098', c2: '#e8e0d0', size: 1.3, ai: 'none', spd: 0, hp: 1, prop: true },
  sorb: { name: '힘의 구슬', shape: 'ghost', color: '#ff80ff', c2: '#ffffff', size: 0.8, ai: 'none', spd: 0, hp: 1, prop: true, fly: true },
  iceprison: { name: '얼음 감옥', shape: 'golem', color: '#bfe8ff', c2: '#ffffff', size: 1.0, ai: 'none', spd: 0, hp: 1, prop: true },
};
for (const [id, m] of Object.entries(MOBS)) m.id = id;

/** 몬스터 경험치 배율: 사냥만으로는 천천히 오르고, 퀘스트 · 의뢰 · 일일 임무로 크게 올라요 */
const MOB_EXP = 0.4;
/** 몬스터 능력치 (레벨 기준) */
function mobStats(m, lv) {
  const hpMul = (m.hp || 1) * (m.boss ? 28 : 1);
  return {
    hp: Math.round((40 + lv * 14 + lv * lv * 0.9) * hpMul),
    atk: Math.round((6 + lv * 3.2 + lv * lv * 0.05) * (m.boss ? 1.5 : m.atk || 1)),
    def: Math.round(lv * 1.2 * (m.def || 1)),
    exp: Math.round((5 + lv * 2.2 + lv * lv * 0.12) * (m.boss ? 40 : (m.hp || 1)) * MOB_EXP),
    silver: Math.round((3 + lv * 1.5) * (m.boss ? 30 : 1)),
  };
}

// ───────────── 지역 ─────────────
// 0 = 마을. 나머지는 사냥터 (입구는 아래쪽, 보스 제단은 위쪽)
const ZONES = [
  { id: 0, name: '새벽빛 마을', town: true, theme: 'town', size: [120, 80], lv: [1, 1], bgm: 'town',
    desc: '순례자들이 쉬어 가는 작은 마을. 상인과 교관, 별의 석상이 있습니다.' },
  { id: 1, name: '이슬 숲길', theme: 'forest', size: [64, 76], lv: [1, 7], mobs: ['shroom', 'bunny', 'sprout'], boss: 'b_shroom', bossLv: 9 },
  { id: 2, name: '바람 언덕', theme: 'hill', size: [70, 80], lv: [7, 14], mobs: ['wolf', 'turtle', 'goblin'], boss: 'b_goblin', bossLv: 16 },
  { id: 3, name: '잊힌 수도원', theme: 'abbey', size: [66, 80], lv: [14, 22], mobs: ['skeleton', 'wraith', 'gargoyle'], boss: 'b_abbot', bossLv: 24 },
  { id: 4, name: '수정 동굴', theme: 'cave', size: [70, 82], lv: [22, 30], mobs: ['crab', 'bat', 'cgolem'], boss: 'b_crystal', bossLv: 32 },
  { id: 5, name: '잿빛 협곡', theme: 'canyon', size: [72, 84], lv: [30, 39], mobs: ['lizard', 'imp', 'ogre'], boss: 'b_wyvern', bossLv: 41 },
  { id: 6, name: '서리 첨탑', theme: 'snow', size: [72, 84], lv: [39, 48], mobs: ['icewolf', 'yeti', 'frostwisp'], boss: 'b_queen', bossLv: 50 },
  { id: 7, name: '별의 정원', theme: 'star', size: [74, 86], lv: [48, 56], mobs: ['shadowk', 'starsp', 'voidb'], boss: 'b_lord', bossLv: 58 },
  // ═══ 2장: 꿈의 바다 ═══
  { id: 8, name: '달빛 항구', town: true, chapter: 2, theme: 'harbor', size: [120, 80], lv: [58, 60], bgm: 'town',
    desc: '꿈의 바다로 떠나는 배가 머무는 항구 마을. 새 상인과 교관, 별의 석상이 있습니다.' },
  { id: 9, name: '안개 늪', chapter: 2, theme: 'swamp', size: [74, 88], lv: [60, 68], mobs: ['bogshroom', 'bogtree', 'wisp'], boss: 'b_hydra', bossLv: 70 },
  { id: 10, name: '태양 모래 신전', chapter: 2, theme: 'desert', size: [76, 88], lv: [68, 77], mobs: ['scarab', 'mummy', 'sandimp'], boss: 'b_pharaoh', bossLv: 79 },
  { id: 11, name: '천둥 구름섬', chapter: 2, theme: 'sky', size: [76, 90], lv: [77, 86], mobs: ['skybird', 'cloudsp', 'thunderg'], boss: 'b_storm', bossLv: 88 },
  { id: 12, name: '용암 심장부', chapter: 2, theme: 'volcano', size: [78, 90], lv: [86, 95], mobs: ['magmab', 'firedemon', 'cinder'], boss: 'b_titan', bossLv: 97 },
  { id: 13, name: '꿈의 끝', chapter: 2, theme: 'dream', size: [78, 92], lv: [95, 104], mobs: ['dreamk', 'nightm', 'dwyrm'], boss: 'b_dream', bossLv: 106 },
  // ═══ 3장: 잃어버린 바다 왕국 ═══
  { id: 14, name: '산호 등대 마을', town: true, chapter: 3, theme: 'beachtown', size: [120, 80], lv: [104, 106], bgm: 'town',
    desc: '바다 밑 왕국으로 가는 등대가 서 있는 마을. 새 상인과 물약이 있습니다.' },
  { id: 15, name: '산호초 해변', chapter: 3, theme: 'beach', size: [96, 116], lv: [106, 115], mobs: ['seacrab', 'gull', 'jelly'], boss: 'b_crabking', bossLv: 117 },
  { id: 16, name: '가라앉은 신전', chapter: 3, theme: 'sunken', size: [96, 116], lv: [115, 124], mobs: ['drowned', 'coralg', 'siren'], boss: 'b_siren', bossLv: 126 },
  { id: 17, name: '심해 협곡', chapter: 3, theme: 'deep', size: [98, 118], lv: [124, 133], mobs: ['angler', 'deepeye', 'pearl'], boss: 'b_abyss', bossLv: 135 },
  { id: 18, name: '고래 뼈 들판', chapter: 3, theme: 'bone', size: [98, 118], lv: [133, 142], mobs: ['bonedeer', 'ghoul', 'bonedrake'], boss: 'b_whale', bossLv: 144 },
  { id: 19, name: '해왕의 궁전', chapter: 3, theme: 'abyss', size: [100, 120], lv: [142, 151], mobs: ['tritonk', 'kraken', 'abyssimp'], boss: 'b_nereus', bossLv: 153 },
  // ═══ 4장: 하늘 끝 성채 ═══
  { id: 20, name: '구름 정거장', town: true, chapter: 4, theme: 'skytown', size: [120, 80], lv: [151, 153], bgm: 'town',
    desc: '하늘 끝 성채로 가는 비행선이 서는 구름 위 마을. 최고급 물약과 장비가 있습니다.' },
  { id: 21, name: '바람의 계단', chapter: 4, theme: 'wind', size: [104, 122], lv: [153, 162], mobs: ['windsp', 'harpy', 'stoneg'], boss: 'b_harpyq', bossLv: 164 },
  { id: 22, name: '시계탑 미궁', chapter: 4, theme: 'clock', size: [104, 122], lv: [162, 171], mobs: ['gearbot', 'clockimp', 'tickbat'], boss: 'b_clock', bossLv: 173 },
  { id: 23, name: '오로라 설원', chapter: 4, theme: 'aurora', size: [106, 124], lv: [171, 180], mobs: ['aurdeer', 'snowg', 'aurwisp'], boss: 'b_frostd', bossLv: 182 },
  { id: 24, name: '별무리 숲', chapter: 4, theme: 'nebula', size: [106, 124], lv: [180, 190], mobs: ['nebshroom', 'nebtree', 'comet'], boss: 'b_witch', bossLv: 192 },
  { id: 25, name: '창세의 제단', chapter: 4, theme: 'genesis', size: [110, 128], lv: [190, 200], mobs: ['seraph', 'geneye', 'chaos'], boss: 'b_astra', bossLv: 203 },
];
// 장 이름 (지도·퀘스트 창에 씀)
const CHAPTERS = { 1: '⭐ 1장 · 꺼져 가는 별', 2: '🌙 2장 · 꿈의 바다', 3: '🐚 3장 · 잃어버린 바다 왕국', 4: '☁ 4장 · 하늘 끝 성채' };
// 사냥터를 더 넓게 (1장 1.25배, 2장 1.2배)
for (const z of ZONES) { if (!z.chapter) z.chapter = 1; if (!z.town && z.chapter <= 2) { const k = z.chapter === 1 ? 1.25 : 1.2; z.size = [Math.round(z.size[0] * k), Math.round(z.size[1] * k)]; } }

const THEMES = {
  town: { ground: '#86b858', ground2: '#a8d070', path: '#d8c09a', fog: '#f4e8d0', sky: '#f8eedc', light: '#fff4e0', prop: ['tree', 'tree', 'bush', 'flower'] },
  forest: { ground: '#64a443', ground2: '#94cc5c', path: '#c8aa78', fog: '#d8ecc8', sky: '#e4f2d8', light: '#fff8e0', prop: ['tree', 'tree', 'pine', 'bush', 'stump', 'flower', 'rock'] },
  hill: { ground: '#98bc54', ground2: '#c0d474', path: '#d8b880', fog: '#f0ecd0', sky: '#f4f0d8', light: '#fff4d0', prop: ['rock', 'rock', 'bush', 'tree', 'fence', 'flower'] },
  abbey: { ground: '#8a9070', ground2: '#a0a488', path: '#b8b0a0', fog: '#c8c8d0', sky: '#d0d0d8', light: '#e8e8ff', prop: ['pillar', 'ruin', 'grave', 'deadtree', 'rock'] },
  cave: { ground: '#4a5068', ground2: '#5a6480', path: '#787890', fog: '#283048', sky: '#202838', light: '#a8c8ff', prop: ['crystal', 'crystal', 'rock', 'stalag', 'rock'] },
  canyon: { ground: '#a86848', ground2: '#c08058', path: '#d8a070', fog: '#e8b088', sky: '#f0c098', light: '#ffd8b0', prop: ['rock', 'rock', 'deadtree', 'lava', 'stalag'] },
  snow: { ground: '#e0e8f0', ground2: '#f4f8fc', path: '#b8c8d8', fog: '#e8f0f8', sky: '#e8f0fa', light: '#f0f8ff', prop: ['snowpine', 'snowpine', 'icerock', 'rock'] },
  harbor: { ground: '#d8c898', ground2: '#e8dcb0', path: '#b8a8a0', fog: '#d8e4f0', sky: '#c8d8f0', light: '#e8f0ff', prop: ['tree', 'bush', 'flower', 'rock'] },
  swamp: { ground: '#4a5a48', ground2: '#56684e', path: '#7a7058', fog: '#7a9080', sky: '#8aa090', light: '#d8f0d0', prop: ['deadtree', 'deadtree', 'pine', 'rock', 'stump', 'grave', 'lava'] },
  desert: { ground: '#e0c088', ground2: '#ecd09a', path: '#c8a070', fog: '#f8e0b0', sky: '#fce8c0', light: '#fff0c8', prop: ['rock', 'pillar', 'ruin', 'deadtree', 'stalag'] },
  sky: { ground: '#d8e8f8', ground2: '#f0f6ff', path: '#b8c8e8', fog: '#e8f0ff', sky: '#a8d0ff', light: '#ffffff', prop: ['tree', 'flower', 'pillar', 'crystal', 'bush'] },
  volcano: { ground: '#3a2a28', ground2: '#4a3430', path: '#6a4838', fog: '#5a2818', sky: '#401810', light: '#ffb080', prop: ['rock', 'rock', 'lava', 'stalag', 'deadtree', 'crystal'] },
  dream: { ground: '#d8b8e8', ground2: '#e8c8f0', path: '#f0d8f8', fog: '#c8a8e0', sky: '#b898d8', light: '#ffe8ff', prop: ['startree', 'crystal', 'flower', 'pillar', 'startree'] },
  beachtown: { ground: '#f0e0b0', ground2: '#f8ecc8', path: '#c8b090', fog: '#d0f0ff', sky: '#a8e0ff', light: '#fff8e8', prop: ['tree', 'bush', 'flower', 'rock'] },
  beach: { ground: '#f0dca8', ground2: '#f8e8c0', path: '#d8c098', fog: '#c8ecff', sky: '#98d8ff', light: '#fffaf0', prop: ['tree', 'rock', 'rock', 'bush', 'crystal', 'lava'] },
  sunken: { ground: '#5a9090', ground2: '#68a0a0', path: '#88b0a8', fog: '#4a8890', sky: '#3a7080', light: '#c0f0ff', prop: ['pillar', 'ruin', 'crystal', 'rock', 'lava'] },
  deep: { ground: '#203050', ground2: '#283860', path: '#405070', fog: '#102040', sky: '#081830', light: '#80c0ff', prop: ['crystal', 'rock', 'stalag', 'crystal', 'lava'] },
  bone: { ground: '#c8c0a8', ground2: '#d8d0b8', path: '#a8a088', fog: '#a0a898', sky: '#90a0a0', light: '#e0fff0', prop: ['deadtree', 'grave', 'rock', 'stalag', 'grave'] },
  abyss: { ground: '#2a3a58', ground2: '#344668', path: '#506888', fog: '#203050', sky: '#182840', light: '#a0e0ff', prop: ['pillar', 'crystal', 'ruin', 'crystal', 'lava'] },
  skytown: { ground: '#e8f0fa', ground2: '#ffffff', path: '#c8d0e0', fog: '#e0f0ff', sky: '#b0d8ff', light: '#ffffff', prop: ['tree', 'bush', 'flower', 'crystal'] },
  wind: { ground: '#90cc80', ground2: '#b8e8a0', path: '#d8d0c0', fog: '#e0fff0', sky: '#b0e8ff', light: '#ffffff', prop: ['rock', 'pillar', 'tree', 'flower', 'bush'] },
  clock: { ground: '#8a7058', ground2: '#9a8068', path: '#c0a078', fog: '#a08868', sky: '#806850', light: '#ffe8c0', prop: ['pillar', 'ruin', 'rock', 'stalag', 'lava'] },
  aurora: { ground: '#e0f4f8', ground2: '#f4fcff', path: '#b8d8e8', fog: '#a0d0e0', sky: '#304878', light: '#c0ffe8', prop: ['snowpine', 'icerock', 'crystal', 'snowpine'] },
  nebula: { ground: '#3a3068', ground2: '#483c80', path: '#7868b0', fog: '#281e50', sky: '#1a1438', light: '#d0b0ff', prop: ['startree', 'crystal', 'flower', 'startree'] },
  genesis: { ground: '#f8f0d8', ground2: '#fff8e8', path: '#e8d098', fog: '#fff0c8', sky: '#ffe8b8', light: '#fff8e0', prop: ['pillar', 'crystal', 'startree', 'flower', 'pillar'] },
  star: { ground: '#4a4078', ground2: '#5a5098', path: '#8878b8', fog: '#302858', sky: '#281e48', light: '#d8c8ff', prop: ['startree', 'crystal', 'pillar', 'flower'] },
};

// ───────────── 마을 NPC ─────────────
const NPCS = [
  { id: 'shop', name: '잡화상 마르타', role: 'shop', x: 13, y: 17, look: { hair: '#a85830', cloth: '#d87858', hat: 'scarf' }, line: '어서 와요, 순례자님! 물약이랑 장비 있어요.' },
  { id: 'master', name: '교관 이든', role: 'master', x: 31, y: 17, look: { hair: '#383838', cloth: '#5868a8', hat: 'none' }, line: '클래스 레벨이 다 찼다면 다음 길을 골라 보게.' },
  { id: 'statue', name: '별의 석상', role: 'warp', x: 22, y: 12, statue: true, line: '석상이 은은하게 빛납니다. 가 본 곳으로 순간이동할 수 있습니다.' },
  { id: 'style', name: '의상실 루루', role: 'style', x: 16.5, y: 26.5, look: { hair: '#e88aa8', cloth: '#e07aa0', hat: 'none' }, line: '어머, 멋쟁이 순례자님! 오늘은 어떤 모습으로 바꿔 볼까요?' },
  { id: 'elder', name: '장로 한나', role: 'story', x: 22, y: 26, look: { hair: '#e8e8e8', cloth: '#8a6a48', hat: 'hood' }, line: '하늘의 별들이 하나씩 꺼져 가고 있어요. 북쪽 길 끝에서 그 이유를 찾아 주세요.' },
  // 2장 · 달빛 항구 (z: 8)
  { id: 'shop2', z: 8, name: '항구 상인 오렌', role: 'shop', x: 13, y: 17, look: { hair: '#383050', cloth: '#4878a8', hat: 'scarf' }, line: '바다 건너 들어온 좋은 물건이 많아요!' },
  { id: 'master2', z: 8, name: '검성 비올라', role: 'master', x: 31, y: 17, look: { hair: '#c8c8d8', cloth: '#6a3a78', hat: 'none' }, line: '여기까지 온 순례자라니, 대단하구나. 전직은 여기서도 할 수 있어.' },
  { id: 'statue2', z: 8, name: '달의 석상', role: 'warp', x: 22, y: 12, statue: true, line: '석상이 달빛처럼 빛납니다. 가 본 곳으로 순간이동할 수 있습니다.' },
  { id: 'style2', z: 8, name: '재단사 미루', role: 'style', x: 16.5, y: 26.5, look: { hair: '#80c8f0', cloth: '#6ab0e0', hat: 'none' }, line: '항구 최신 유행이에요! 무엇이든 골라 보세요.' },
  { id: 'captain', z: 8, name: '선장 레아', role: 'story', x: 27.5, y: 26, look: { hair: '#e8b040', cloth: '#3a4a78', hat: 'pirate' }, line: '별은 돌아왔지만, 이번엔 사람들이 깨어나지 않아요. 꿈의 바다 끝에 무언가 있어요.' },
];
// 3장·4장 마을 사람들 (자리는 같고 사람과 말이 달라요)
for (const [z, ppl] of [[14, [['산호 상인 마리나', '#40a0b0', '바다 밑에서 건진 귀한 물건이에요!'], ['등대지기 검사 하로', '#305878', '깊은 바다로 가려면 더 강해져야 해.'], ['등대의 석상', '', ''], ['조개 재단사 펄', '#ff90b0', '반짝이는 조개 장식, 어때요?'], ['등대지기 노아', '#2a5a80', '바다 왕국이 다시 떠오르고 있어요. 해왕이 깨어났대요.']]],
  [20, [['구름 상인 시엘', '#c0d8ff', '하늘 끝에서만 파는 최고급 물건이에요!'], ['창술사 에이라', '#6a50a0', '여기까지 오다니, 진정한 영웅이군.'], ['하늘의 석상', '', ''], ['바람 재단사 루미', '#a0f0d0', '하늘 유행은 가볍고 반짝여야죠!'], ['비행선장 카이', '#c08040', '하늘 끝 성채에서 세상을 새로 만들려는 존재가 있어요.']]]]) {
  const roles = ['shop', 'master', 'warp', 'style', 'story'], pos = [[13, 17], [31, 17], [22, 12], [16.5, 26.5], [27.5, 26]];
  ppl.forEach(([name, col, line], i) => NPCS.push({ id: roles[i] + z, z, name, role: roles[i], x: pos[i][0], y: pos[i][1], ...(roles[i] === 'warp' ? { statue: true, line: '석상이 빛납니다. 가 본 곳으로 순간이동할 수 있습니다.' } : { look: { hair: '#e8d0a0', cloth: col, hat: 'none' }, line }) }));
}
// 마을마다 늘어난 사람들: 작업대 · 창고지기 · 의뢰인 둘 · 훈장 상인(탈것)
const TOWN_FOLK = {
  0: [['작업대 장인 도윤', '#a07040'], ['창고지기 보람', '#7a8a5a'], ['사냥꾼 길드 레오', '#8a3a3a', '사냥 의뢰가 잔뜩 밀려 있어! 좀 도와줄래?'], ['약초 할머니 소피', '#7aa060', '들판에서 이것 좀 모아다 주겠니?'], ['훈장 상인 아르테', '#d0a040', '훈장을 모아 오면 탈것이랑 귀한 물건을 줄게요!']],
  8: [['항구 대장장이 바크', '#705040'], ['항구 창고지기 미나', '#5a7a9a'], ['현상금 사냥꾼 제드', '#6a2a3a', '늪이랑 신전 쪽에 골칫거리가 많아.'], ['어부 노인 한스', '#4a7aa0', '물고기랑 약초, 많을수록 좋아!'], ['훈장 상인 마로', '#c09040', '바다 건너 온 탈것, 구경해 보세요!']],
  14: [['산호 세공사 코랄', '#e08070'], ['등대 창고지기 솔', '#6090a0'], ['해적 사냥꾼 리아', '#3a5a7a', '바다 괴물들 좀 혼내 줘!'], ['해초 연구가 미오', '#40a080', '바닷가 재료를 모아 주세요.'], ['훈장 상인 진주', '#f0c0d0', '반짝이는 훈장, 반짝이는 보상!']],
  20: [['구름 기술자 테오', '#8090c0'], ['하늘 창고지기 유키', '#a0b8e0'], ['별 수호대 카렌', '#5040a0', '하늘 끝 괴물들이 넘쳐 나고 있어.'], ['구름 정원사 포포', '#90d0a0', '하늘 재료는 구하기 어렵지만 값져요!'], ['훈장 상인 스텔라', '#e0c060', '하늘에서만 타는 탈것도 있어요!']],
};
const FOLK_ROLES = ['craft', 'bank', 'quest', 'quest', 'medal'], FOLK_POS = [[6.5, 21.5], [37.5, 21.5], [9, 36.5], [35, 36.5], [28, 21.5]];
const FOLK_LINE = { craft: '작업대를 쓰고 싶으면 언제든 와요. 여기서 제작할 수 있어요!', bank: '물건 맡겨 둘래요? 가방도 넓혀 줄 수 있어요.' };
for (const [z, folk] of Object.entries(TOWN_FOLK)) folk.forEach(([name, col, line], i) => {
  const role = FOLK_ROLES[i];
  NPCS.push({ id: `${role}${i === 3 ? 'B' : ''}_${z}`, z: +z, name, role, x: FOLK_POS[i][0], y: FOLK_POS[i][1], look: { hair: '#5a3a28', cloth: col, hat: role === 'craft' ? 'none' : role === 'quest' ? 'hood' : 'scarf' }, line: line || FOLK_LINE[role], ...(role === 'quest' ? { qk: i === 2 ? 'hunt' : 'gather' } : {}) });
});
// 놀이터지기 (미니게임 · 별 토큰 상점) — 마을 동쪽 놀이터
for (const [z, name, col, line] of [[0, '놀이터지기 뽀삐', '#ff9ac0', '놀자 놀자! 하루에 다섯 판씩! 별 토큰을 모아서 무기도 반짝반짝, 인형 탈이랑 코스튬도 사 봐!'], [8, '항구 놀이꾼 토토', '#60b0e0', '파도 소리 들으면서 한 판 어때?'], [14, '모래성 꼬마 소라', '#ffc070', '모래성 쌓기보다 재밌는 놀이가 있어!'], [20, '구름 놀이꾼 몽글', '#c8b0ff', '구름 위 놀이터에 온 걸 환영해!']]) {
  NPCS.push({ id: 'play' + z, z, name, role: 'play', x: 60, y: 20.5, look: { hair: col, cloth: col, hat: 'party' }, line });
}
for (const n of NPCS) n.z = n.z || 0;
/** 탈것: 싸우지 않을 때 빨라져요 (훈장 또는 실버로 사요) */
const MOUNTS = {
  sheep: { name: '푹신 양', icon: '🐑', spd: 0.25, silver: 8000, color: '#fff8f0', c2: '#f0e0d0' },
  pony: { name: '꼬마 조랑말', icon: '🐴', spd: 0.32, medals: 30, color: '#c89060', c2: '#704020' },
  bunny: { name: '큰 토끼', icon: '🐇', spd: 0.36, medals: 60, color: '#fff0f4', c2: '#ffb0c8' },
  boar: { name: '든든 멧돼지', icon: '🐗', spd: 0.38, medals: 90, color: '#906048', c2: '#e8d0b0' },
  cloud: { name: '뭉게구름', icon: '☁️', spd: 0.42, medals: 130, color: '#f4f8ff', c2: '#c0d8ff', fly: 1 },
  drake: { name: '아기 용', icon: '🐉', spd: 0.48, medals: 220, color: '#70c880', c2: '#ffd060' },
};
for (const [k, m] of Object.entries(MOUNTS)) m.id = k;
/** 훈장 상점: 의뢰 · 이벤트 보스로 모은 훈장 🎖 으로 사요 */
const MEDAL_SHOP = {
  cosbox: { name: '보물 꾸미기 상자', icon: '🎁', medals: 25, desc: '아직 없는 보물(보스 전용) 꾸미기 하나를 무작위로 받아요.' },
  legend: { name: '전설 장비 꾸러미', icon: '🟧', medals: 40, desc: '가 본 가장 깊은 사냥터 등급의 전설 장비 하나.' },
  setbox: { name: '세트 조각 선택권', icon: '🌟', medals: 90, desc: '가 본 장의 세트 장비 중 아직 없는 부위 하나를 골라 받아요.' },
  bag: { name: '가방 주머니', icon: '👜', medals: 20, desc: '가방 칸 +5 (최대 80칸).' },
};
/** 의뢰 (마을 의뢰인): 사냥 · 채집 — 끝내면 훈장 · 실버 · 경험치 */
const TASK = { huntN: 18, gatherN: 6, medals: 3, exp: 0.22 };

// ───────────── 일일 임무: 하루에 4개, 끝낼 때마다 경험치 크게 + 별 토큰 ─────────────
const MISSIONS = {
  hunt: { name: '사냥 임무', icon: '⚔', n: 40, desc: '내 레벨 ±6 안쪽 몬스터 잡기' },
  gather: { name: '채집 임무', icon: '🌿', n: 8, desc: '채집터에서 재료 모으기' },
  task: { name: '의뢰 해결', icon: '📋', n: 1, desc: '마을 의뢰인의 의뢰 끝내기' },
  dungeon: { name: '던전 탐험', icon: '🏰', n: 2, desc: '보스 던전의 방 정리 · 퍼즐 풀기' },
  boss: { name: '보스 토벌', icon: '👑', n: 1, desc: '지역 보스 · 필드 보스 잡기' },
  game: { name: '놀이 한 판', icon: '🎲', n: 1, desc: '마을 놀이터에서 미니게임 하기' },
  chest: { name: '보물 찾기', icon: '🎁', n: 2, desc: '보물상자 열기' },
};
// ───────────── 마을 놀이터: 미니게임 (하루 3판씩) → 별 토큰 ─────────────
const MINIGAMES = {
  stars: { name: '별똥별 받기', icon: '🌠', daily: 5, dur: 40, ready: 6, together: true, desc: '놀이터에 쏟아지는 별을 받아요. 금별은 3점, 먹구름은 -2점! 친구와 같이 하면 보너스 토큰.' },
  memory: { name: '짝 맞추기', icon: '🃏', daily: 5, desc: '카드 16장을 뒤집어 짝을 맞춰요. 적게 뒤집을수록 토큰이 많아요.' },
  mole: { name: '말랑이 톡톡', icon: '🐹', daily: 5, dur: 30, desc: '구멍에서 튀어나오는 말랑이를 30초 동안 톡톡! 폭탄 말랑이는 피해요.' },
};
/** 무기 외형 (별 토큰으로 사요): c 색, glow 빛 세기, rainbow 무지개로 바뀜, sparkle 반짝이 */
const WSKINS = {
  none: { name: '기본', tok: 0 },
  rose: { name: '장밋빛', tok: 6, c: '#ff7aa8', glow: 0.2 },
  mint: { name: '박하', tok: 6, c: '#70f0c0', glow: 0.2 },
  sky: { name: '하늘빛', tok: 8, c: '#80c8ff', glow: 0.25 },
  frost: { name: '서리', tok: 12, c: '#c8f4ff', glow: 0.5 },
  ember: { name: '잉걸불', tok: 12, c: '#ff7040', glow: 0.6 },
  gold: { name: '황금', tok: 16, c: '#ffd040', glow: 0.4 },
  shadow: { name: '그림자', tok: 20, c: '#7a48d0', glow: 0.7 },
  star: { name: '별빛', tok: 28, c: '#fff0a0', glow: 0.9, sparkle: 1 },
  rainbow: { name: '무지개', tok: 40, rainbow: 1, glow: 0.7, sparkle: 1 },
};
const MISSION = { perDay: 4, exp: 0.3, allExp: 0.5, tokens: 2, allTokens: 4 };

// ───────────── 꾸미기 (의상실) ─────────────
// 겉모습(face)은 클래스별 몸 5가지, 모자·망토는 모든 몸에 씌울 수 있어요. auto = 그 몸의 원래 것
// 꾸미기: 칸마다 물건 { n: 이름, p: 값 (0 = 공짜), r: 1 = 보스·필드 보스에게서만, how: 칭호 얻는 법 }
const it = (n, p, extra) => ({ n, p, ...extra });
const STYLE = {
  faces: 5,
  price: { face: 300, cloth: 150, acc: 100, hc: 100, ec: 100 },
  slots: ['hair', 'eyes', 'brow', 'mouth', 'top', 'bottom', 'hat', 'head', 'facc', 'suit', 'back', 'tail', 'cape', 'aura', 'pet', 'title'],
  names: { top: '상의', bottom: '하의', hair: '머리 모양', eyes: '눈', brow: '눈썹', mouth: '입', hat: '모자', head: '머리 장식', facc: '얼굴 장식', suit: '코스튬', back: '등 장식', tail: '꼬리', cape: '망토', aura: '오라', pet: '펫', title: '칭호' },
  icons: { top: '👕', bottom: '👖', hair: '💇', eyes: '👀', brow: '〰', mouth: '👄', hat: '🎩', head: '🎀', facc: '👓', suit: '👘', back: '🪽', tail: '🦊', cape: '🧣', aura: '✨', pet: '🐾', title: '🏷' },
  items: {
    top: { auto: it('기본 (얼굴 따라)', 0), knight: it('기사 갑옷', 300), barb: it('전사 털옷', 300), mage: it('마법사 로브', 300), rogue: it('모험가 조끼', 300),
      skelwar: it('해골 기사 갑옷', 900), skelmage: it('해골 마법사 로브', 900), skelrogue: it('해골 도적 옷', 900), skelmin: it('해골 졸병 망토옷', 700) },
    bottom: { auto: it('기본 (얼굴 따라)', 0), knight: it('기사 각반', 200), barb: it('전사 바지', 200), mage: it('마법사 바지', 200), rogue: it('모험가 바지', 200),
      skelwar: it('해골 기사 각반', 600), skelmage: it('해골 마법사 바지', 600), skelrogue: it('해골 도적 바지', 600), skelmin: it('해골 졸병 바지', 500) },
    hair: {
      none: it('기본', 0), twin: it('양갈래', 300), pony: it('포니테일', 300), buns: it('똥머리', 350), long: it('긴 생머리', 400), side: it('별 사이드테일', 450),
      ahoge: it('바보털', 150), spiky: it('삐죽 머리', 350), bob: it('단발 볼륨', 350), braid: it('땋은 머리', 400),
    },
    eyes: {
      none: it('기본', 0), round: it('초롱초롱', 0), big: it('왕방울 눈', 200), sparkle: it('반짝반짝 눈', 400), sleepy: it('졸린 눈', 150), smile: it('웃는 눈', 150), wink: it('윙크', 250),
      cat: it('고양이 눈', 350), dot: it('콩알 눈', 100), angry: it('부릅뜬 눈', 200), spiral: it('빙글빙글 눈', 300), star: it('별 눈', 1200, { r: 1 }), heart: it('하트 눈', 1200, { r: 1 }),
    },
    brow: { none: it('기본', 0), soft: it('순한 눈썹', 0), thick: it('굵은 눈썹', 100), angry: it('화난 눈썹', 100), sad: it('시무룩 눈썹', 100), dot: it('동글 눈썹', 150), sharp: it('날카로운 눈썹', 150) },
    mouth: { none: it('기본', 0), smile: it('미소', 0), grin: it('활짝', 100), cat: it('고양이 입 ω', 200), o: it('동그란 입', 100), tongue: it('메롱', 200), fang: it('덧니', 200), pout: it('삐죽', 100), wavy: it('우물우물', 150) },
    hat: {
      auto: it('기본', 0), none: it('없음', 0),
      knight: it('기사 투구', 200), barb: it('털모자', 200), mage: it('마법사 모자', 200), skel: it('해골 투구', 250), hood: it('어둠 두건', 250), witch: it('뾰족 모자', 250),
      straw: it('밀짚모자', 300), beret: it('베레모', 300), party: it('고깔모자', 250), santa: it('겨울 방울모자', 400), pirate: it('선장 모자', 500),
      frog: it('개구리 모자', 600), shroom: it('버섯 모자', 600), chef: it('요리사 모자', 400), tophat: it('신사 모자', 700), bunnyhood: it('토끼 후드', 800),
      catcap: it('고양이 모자', 800), cloud: it('구름 모자', 1200, { r: 1 }), starhat: it('별빛 마법모', 1500, { r: 1 }),
      evcrown: it('별똥별 왕관', 0, { ev: 20 }), evbunny: it('황금 토끼 모자', 0, { ev: 35 }),
      beanie: it('털실 비니', 350), cowboy: it('카우보이 모자', 600), sailor: it('수병 모자', 500), bucket: it('벙거지 모자', 400), viking: it('바이킹 투구', 900), gradcap: it('학사모', 700),
      bearhood: it('곰돌이 탈', 900), foxhood: it('여우 탈', 900), pighood: it('아기 돼지 탈', 900),
      nightcap: it('잠꾸러기 모자', 0, { tok: 8 }), propeller: it('프로펠러 모자', 0, { tok: 12 }), strawberry: it('딸기 모자', 0, { tok: 12 }), cake: it('생일 케이크 모자', 0, { tok: 15 }),
      pandahood: it('판다 탈', 0, { tok: 18 }), chickhood: it('병아리 탈', 0, { tok: 18 }), sheephood: it('아기 양 탈', 0, { tok: 20 }), dinohood: it('아기 공룡 탈', 0, { tok: 22 }),
      pumpkin: it('호박 탈', 0, { tok: 22 }), unicornhood: it('유니콘 탈', 0, { tok: 35 }),
    },
    head: {
      none: it('없음', 0), cat: it('고양이 귀', 400), bunny: it('토끼 귀', 400), fox: it('여우 귀', 450), bear: it('곰 귀', 400), ribbon: it('큰 리본', 350),
      flower: it('꽃 화관', 500), sprout: it('새싹', 250), antenna: it('더듬이', 300), horns: it('꼬마 뿔', 500), headphone: it('헤드폰', 600), pin: it('별 머리핀', 300),
      evribbon: it('무지개 리본', 0, { ev: 15 }), halo: it('천사 고리', 2000, { r: 1 }), crown: it('작은 왕관', 2500, { r: 1 }), flamecrown: it('불꽃 왕관', 3000, { r: 1 }),
    },
    facc: {
      none: it('없음', 0), glasses: it('동그란 안경', 250), shades: it('선글라스', 400), blush: it('발그레 볼', 150), patch: it('안대', 300), mustache: it('콧수염', 200),
      heart: it('하트 안경', 500), star: it('별 스티커', 200), mask: it('여우 가면', 700), mono: it('외알 안경', 600, { r: 1 }),
    },
    suit: {
      none: it('없음', 0), scarf: it('포근 목도리', 300), bowtie: it('나비넥타이', 250), apron: it('하트 앞치마', 400), sailor: it('세일러 깃', 500), hanbok: it('한복 고름', 600),
      armor: it('꼬마 갑옷', 900), poncho: it('알록달록 판초', 700),
      bell: it('방울 목걸이', 0, { tok: 8 }), lei: it('꽃 목걸이', 0, { tok: 10 }), medal: it('금메달', 0, { tok: 12 }), tutu: it('발레 치마', 0, { tok: 15 }), floatie: it('튜브', 0, { tok: 15 }),
      bearsuit: it('곰돌이 잠옷', 0, { tok: 18 }), dinosuit: it('공룡 잠옷', 0, { tok: 20 }), flowerskirt: it('꽃잎 치마', 0, { tok: 20 }), royal: it('임금님 망토', 0, { tok: 30 }), starcape: it('별밤 망토', 0, { tok: 40 }),
    },
    back: {
      none: it('없음', 0), bag: it('모험 가방', 300), angel: it('천사 날개', 1500), bat: it('박쥐 날개', 1200), fairy: it('요정 날개', 1200), butterfly: it('나비 날개', 1000),
      balloon: it('하트 풍선', 600), shell: it('거북 등껍질', 500), dragon: it('용의 날개', 3000, { r: 1 }), starwing: it('별빛 날개', 4000, { r: 1 }), crystal: it('수정 날개', 3500, { r: 1 }),
      evrainbow: it('무지개 날개', 0, { ev: 45 }),
    },
    tail: {
      none: it('없음', 0), cat: it('고양이 꼬리', 350), fox: it('여우 꼬리', 500), bunny: it('토끼 꼬리', 250), devil: it('악마 꼬리', 600), dragon: it('용 꼬리', 1800, { r: 1 }), nine: it('구미호 꼬리', 4000, { r: 1 }), evcomet: it('혜성 꼬리', 0, { ev: 30 }),
    },
    cape: { auto: it('기본', 0), none: it('없음', 0), knight: it('기사 망토', 200), barb: it('털 망토', 200), mage: it('마법사 망토', 200), rogue: it('여행자 망토', 200), dark: it('해진 망토', 300), feather: it('깃털 망토', 400), snow: it('눈꽃 망토', 400) },
    aura: {
      none: it('없음', 0), sparkle: it('반짝이', 800), heart: it('하트', 1000), petal: it('꽃잎', 1000), snow: it('눈송이', 1000), leaf: it('나뭇잎', 800), note: it('음표', 1000),
      bubble: it('비눗방울', 900), flame: it('불꽃', 2500, { r: 1 }), star: it('별가루', 3000, { r: 1 }), void: it('어둠 소용돌이', 3500, { r: 1 }),
      evrainbow: it('무지개 오라', 0, { ev: 40 }),
    },
    pet: {
      none: it('없음', 0), shroom: it('버섯이', 800), bunny: it('판다', 1000), sprout: it('선인장', 800), wolf: it('아기 사슴', 1000), turtle: it('나무 정령', 900), hawk: it('짹짹이', 900),
      bat: it('꼬마 박쥐', 1000), crab: it('꽃게', 900), goblin: it('꼬마 도깨비', 1200), wraith: it('꼬마 유령', 1500), lizard: it('아기 용', 4000, { r: 1 }), yeti: it('아기 설인', 3000, { r: 1 }),
      starsp: it('별 해골', 3500, { r: 1 }), voidb: it('꼬마 문어', 3500, { r: 1 }), imp: it('꼬마 악마', 3000, { r: 1 }), goldbun: it('황금 토끼', 0, { ev: 60 }),
      kitty: it('아기 고양이', 1200), blackcat: it('까망 고양이', 1400), tabby: it('치즈 고양이', 1200), puppy: it('아기 강아지', 1200), shiba: it('시바견', 1600),
      fox: it('꼬마 여우', 1800), hamster: it('햄찌', 1000), lopbun: it('롭이어 토끼', 1300), bear: it('꿀곰', 1500), pig: it('아기 돼지', 1000),
      cow: it('젖소', 1400), chick: it('병아리', 800), penguin: it('목도리 펭귄', 1800), duck: it('모자 오리', 1300), owl: it('부엉이', 2000),
      frog: it('왕관 개구리', 1600), slime: it('말랑 슬라임', 1500), mochi: it('찹쌀떡', 1200), axolotl: it('우파루파', 2200), seal: it('공놀이 물범', 2000),
      whale: it('꼬마 고래', 2500, { r: 1 }), goldfish: it('금붕어', 1600), jelly: it('해파리', 2500, { r: 1 }), bee: it('꿀벌', 1300), ladybug: it('무당벌레', 1100),
      snail: it('달팽이', 900), hedgehog: it('사과 고슴도치', 1500), raccoon: it('너구리', 1700), tiger: it('아기 호랑이', 2200), lion: it('아기 사자', 2400),
      unicorn: it('유니콘', 0, { tok: 40 }), dino: it('아기 공룡', 2000), dragonp: it('분홍 아기 용', 0, { tok: 45 }), sheep: it('구름 양', 1500), koala: it('코알라', 1800),
      capy: it('유자 카피바라', 2000), otter: it('조개 수달', 1900), cloud: it('무지개 구름', 0, { tok: 30 }), angel: it('천사 곰', 0, { ev: 50 }), pumpkinp: it('호박 요정', 1400),
      moonbun: it('달토끼', 0, { tok: 35 }), panda2: it('대나무 판다', 1800), bird: it('파랑새', 1300),
    },
    title: {
      none: it('없음', 0), pilgrim: it('새내기 순례자', 0), b_shroom: it('버섯 사냥꾼', -1, { how: '거대 버섯왕 처치' }), b_goblin: it('족장의 천적', -1, { how: '고블린 족장 처치' }),
      b_abbot: it('수도원 정화자', -1, { how: '타락한 수도원장 처치' }), b_crystal: it('수정 부수는 자', -1, { how: '수정 거인 처치' }), b_wyvern: it('하늘을 꺾은 자', -1, { how: '잿불 와이번 처치' }),
      b_queen: it('서리를 녹인 자', -1, { how: '서리 여왕 처치' }), b_lord: it('별을 되찾은 영웅', -1, { how: '그림자 군주 처치' }), hunter: it('필드 보스 사냥꾼', -1, { how: '필드 보스 3마리 처치' }),
      duo: it('환상의 짝꿍', -1, { how: '친구와 함께 보스 5번 처치' }), lv30: it('숙련된 모험가', -1, { how: '레벨 30 달성' }), lv60: it('전설의 순례자', -1, { how: '레벨 60 달성' }),
      rich: it('반짝이는 부자', -1, { how: '실버 50,000 모으기' }), fashion: it('패션 리더', -1, { how: '꾸미기 25개 모으기' }), slayer: it('천 마리 사냥꾼', -1, { how: '몬스터 1,000마리 처치' }),
      ev_star: it('축제의 별', -1, { how: '이벤트 5번 성공' }), ev_hero: it('축제의 영웅', -1, { how: '이벤트 20번 성공' }),
      ch2: it('꿈을 지킨 자', -1, { how: '2장 끝내기' }), ch3: it('바다의 왕', -1, { how: '3장 끝내기' }), ch4: it('창세의 영웅', -1, { how: '4장 끝내기' }),
    },
  },
  accColors: ['#ffffff', '#ffd0e0', '#ff7aa8', '#e84848', '#ffa040', '#ffe060', '#90e070', '#40c0a0', '#60b8ff', '#5870e8', '#a070f0', '#5a4038', '#303040'],
  hairColors: ['#5a3a28', '#2a2028', '#8a5a30', '#e8c060', '#f4e8d0', '#ff8ab0', '#e84848', '#ffa040', '#90e070', '#60b8ff', '#a070f0', '#c0c8d8'],
  eyeColors: ['#4a78d8', '#3a2a20', '#40a060', '#e84848', '#a070f0', '#ffb020', '#ff6aa0', '#40c0c0', '#8a8a98'],
  emotes: ['👋', '😊', '😂', '😍', '😢', '😮', '😡', '👍', '🎉', '💤', '❓', '❗', '💖', '🙏'],
  // 테마: 꾸미기마다 색 · 장식이 다른 세 가지 판이 더 있어요 (열쇠 '원래~번호')
  themes: [
    { n: '벚꽃', c: '#ffb0c8', d: 'flower' }, { n: '민트', c: '#8ee8c8', d: 'leaf' }, { n: '밤하늘', c: '#4a4aa8', d: 'star', g: 1 }, { n: '황금', c: '#ffd040', d: 'gem', g: 1 },
    { n: '바닷빛', c: '#60b8ff', d: 'bubble' }, { n: '딸기우유', c: '#ff8aa8', d: 'heart' }, { n: '라벤더', c: '#b890f0', d: 'star' }, { n: '눈꽃', c: '#e0f0ff', d: 'snow', g: 1 },
    { n: '단풍', c: '#ff8040', d: 'leaf' }, { n: '초코', c: '#8a5a3a', d: 'heart' }, { n: '레몬', c: '#fff080', d: 'flower' }, { n: '무지개', c: '#ff8ab0', d: 'star', g: 1, rb: 1 },
  ],
  // 눈 · 눈썹 · 입은 모양을 살짝 바꾼 판
  faceMods: { eyes: [['속눈썹', 'lash'], ['반짝', 'glint'], ['발그레', 'blush']], brow: [['가는', 'thin'], ['긴', 'long'], ['올라간', 'up']], mouth: [['작은', 'small'], ['큰', 'big'], ['발그레', 'blush']] },
};
/** 꾸미기 4배: 모든 꾸미기에 테마 판 3개씩 (눈 · 눈썹 · 입은 모양 판) */
(function themeVariants() {
  const hash = (k) => { let h = 7; for (const ch of k) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
  for (const [slot, items] of Object.entries(STYLE.items)) {
    if (slot === 'title') continue;
    for (const [k, b] of Object.entries({ ...items })) {
      if (k === 'none' || k === 'auto' || k.includes('~')) continue;
      const base = b.p > 0 ? b.p : b.ev ? b.ev * 60 : b.tok ? b.tok * 60 : 300;
      const mods = STYLE.faceMods[slot];
      for (let i = 0; i < 3; i++) {
        let key, name;
        if (mods) { key = `${k}~${mods[i][1]}`; name = `${mods[i][0]} ${b.n}`; }
        else { const t = (hash(slot + k) + i * 4) % STYLE.themes.length; key = `${k}~${t}`; name = `${STYLE.themes[t].n} ${b.n}`; }
        if (b.ev) items[key] = it(name, 0, { ev: Math.round(b.ev * 1.3) });
        else if (b.r) items[key] = it(name, Math.round((base * 1.4) / 50) * 50, { r: 1 });
        else if (i === 2 || b.tok) items[key] = it(name, 0, { tok: Math.max(6, Math.min(45, Math.round(base / 70) + (b.tok || 0))) });
        else items[key] = it(name, Math.max(150, Math.round((base * (1.3 + i * 0.3)) / 50) * 50));
      }
    }
  }
})();

// ───────────── 퀘스트 ─────────────
const QUEST_TEXT = {
  1: ['숲을 어지럽히는 버섯깨비들', '이슬 숲길의 몬스터가 갑자기 사나워졌어요. 숲을 정리해 주세요.', '숲 깊은 곳의 거대 버섯왕', '숲의 주인 버섯왕이 검은 별빛에 물들었어요. 제단에서 쓰러뜨려 주세요.'],
  2: ['언덕 위의 고블린 무리', '바람 언덕을 지나는 순례자들이 습격당하고 있어요.', '족장 우르그', '고블린을 이끄는 족장을 물리쳐 길을 여세요.'],
  3: ['잠들지 못한 수도병', '버려진 수도원에서 해골들이 일어났습니다.', '타락한 수도원장', '수도원장이 꺼진 별의 힘으로 죽은 자들을 부리고 있어요.'],
  4: ['반짝이는 위협', '수정 동굴의 생물들이 검게 물들고 있어요.', '수정 거인', '동굴 가장 깊은 곳의 거인을 잠재우세요.'],
  5: ['불타는 협곡', '협곡의 불꽃 새끼용과 임프를 몰아내세요.', '잿불 와이번', '협곡 하늘을 지배하는 와이번을 쓰러뜨리세요.'],
  6: ['얼어붙은 길', '서리 첨탑으로 가는 길을 막는 짐승들을 처치하세요.', '서리 여왕 엘사리아', '여왕은 마지막 별을 얼음 속에 가두었어요.'],
  9: ['안개 속의 속삭임', '항구 사람들이 잠에서 깨어나지 않아요. 안개 늪의 도깨비불을 쫓아 주세요.', '늪의 군주 므로가', '늪 깊은 곳에서 악몽의 안개를 뿜는 군주를 쓰러뜨리세요.'],
  10: ['모래 속의 신전', '사막 신전의 수호병들이 순례자를 막아섭니다.', '태양왕 세트라', '잠든 태양왕이 꿈의 열쇠를 지키고 있어요.'],
  11: ['하늘 위의 섬', '천둥 구름섬으로 가는 길을 열어야 해요. 번개 새떼를 물리치세요.', '폭풍룡 텐페스', '구름섬을 휘감은 폭풍의 주인을 잠재우세요.'],
  12: ['끓어오르는 땅', '용암 심장부의 불꽃 악마들이 깨어났어요.', '용암 거신 볼카르', '꿈의 바다를 데우는 거신을 멈춰 주세요.'],
  13: ['꿈의 끝으로', '마지막 길목을 지키는 악몽 기사들을 물리치세요.', '꿈을 삼킨 자 루나크', '모든 사람의 꿈을 삼킨 존재와의 마지막 싸움입니다!'],
  15: ['파도 위의 소동', '산호초 해변의 집게 대장들이 마을을 위협해요.', '대왕 집게 클라브', '해변을 지배하는 거대한 집게를 물리치세요.'],
  16: ['물속에서 들리는 노래', '가라앉은 신전의 메아리가 사람들을 홀리고 있어요.', '세이렌 여왕 로렐라', '노래로 바다를 잠재운 여왕을 깨우세요.'],
  17: ['깊은 곳의 불빛', '심해 협곡의 초롱불이 길을 잃게 만들어요.', '심해의 군주 아비스', '빛을 삼키는 심해의 군주를 쓰러뜨리세요.'],
  18: ['잠들지 못한 뼈', '고래 뼈 들판의 망령들이 깨어났어요.', '망령 고래왕 모비', '거대한 고래의 영혼을 편히 쉬게 해 주세요.'],
  19: ['해왕의 근위대', '궁전을 지키는 근위병들을 뚫고 나아가세요.', '해왕 네레우스', '바다 왕국을 다시 띄우려는 해왕과의 결전입니다!'],
  21: ['바람이 부는 계단', '하늘로 이어지는 계단에 하피들이 둥지를 틀었어요.', '폭풍 하피 여왕', '계단 꼭대기의 여왕을 물리치세요.'],
  22: ['멈추지 않는 톱니바퀴', '시계탑 미궁의 태엽 병정들이 폭주하고 있어요.', '시간의 기계왕 크로노', '시간을 멈추려는 기계왕을 막으세요.'],
  23: ['얼어붙은 오로라', '오로라 설원의 짐승들이 하늘빛에 미쳐 날뛰어요.', '오로라 서리룡 보레아스', '하늘을 얼리는 용을 쓰러뜨리세요.'],
  24: ['별이 자라는 숲', '별무리 숲의 성운 나무들이 길을 막아요.', '성운의 마녀 네뷸라', '별을 훔쳐 숲을 키우는 마녀를 막으세요.'],
  25: ['세상의 끝', '창세의 제단을 지키는 기사들을 물리치세요.', '창세신 아스트라', '세상을 처음부터 다시 만들려는 신과의 마지막 싸움입니다!'],
  7: ['그림자의 정원', '별의 정원이 그림자로 뒤덮였습니다.', '그림자 군주 노크타', '모든 별을 삼키려는 군주를 막아 주세요. 마지막 싸움입니다!'],
};
const QUESTS = [];
for (const Z of ZONES) {
  const z = Z.id, t = QUEST_TEXT[z];
  if (Z.town) continue;
  // 2장은 사냥 퀘스트가 두 번 (더 진득하게), 마지막 보스를 잡으면 다음 지역(마을은 건너뜀)이 열려요
  const next = ZONES[z + 1] && ZONES[z + 1].town ? z + 2 : z + 1;
  QUESTS.push({ id: `q${z}a`, zone: z, type: 'kill', n: 14 + Math.min(z, 7) * 3 + (Z.chapter > 1 ? 10 + Z.chapter * 5 : 0), title: t[0], text: t[1], exp: Math.round(expNeed(Z.lv[0] + 2) * 1.0), silver: 150 * z });
  if (Z.chapter > 1) QUESTS.push({ id: `q${z}c`, zone: z, type: 'kill', n: 45, title: t[0] + ' (2)', text: '아직 끝이 아니에요. 더 깊은 곳의 몬스터까지 정리해 주세요.', exp: Math.round(expNeed(Z.lv[0] + 5) * 1.1), silver: 200 * z });
  QUESTS.push({ id: `q${z}b`, zone: z, type: 'boss', n: 1, title: t[2], text: t[3], exp: Math.round(expNeed(Z.bossLv) * 1.8), silver: 600 * z, unlock: next, item: true, chapterEnd: ZONES[z + 1] && ZONES[z + 1].town ? Z.chapter : undefined });
}

// ───────────── 아이템 ─────────────
const RARITY = [
  { id: 0, name: '일반', color: '#e8e8e8', mult: 1, bonus: 0 },
  { id: 1, name: '고급', color: '#68d868', mult: 1.12, bonus: 1 },
  { id: 2, name: '희귀', color: '#58a8ff', mult: 1.25, bonus: 2 },
  { id: 3, name: '영웅', color: '#c878ff', mult: 1.42, bonus: 3 },
  { id: 4, name: '전설', color: '#ffb030', mult: 1.65, bonus: 4 },
  { id: 5, name: '세트', color: '#40f0c8', mult: 1.85, bonus: 4 },
];
const ITEM_BASES = {
  sword: { slot: 'weapon', name: '검', icon: '🗡', patk: 1.0, matk: 0.2 },
  staff: { slot: 'weapon', name: '지팡이', icon: '🪄', patk: 0.2, matk: 1.05 },
  bow: { slot: 'weapon', name: '활', icon: '🏹', patk: 0.95, matk: 0.1, crit: 3 },
  mace: { slot: 'weapon', name: '메이스', icon: '🔨', patk: 0.65, matk: 0.75 },
  armor: { slot: 'armor', name: '갑옷', icon: '🥋', def: 1, mdef: 0.6 },
  robe: { slot: 'armor', name: '로브', icon: '👘', def: 0.55, mdef: 1.1 },
  ring: { slot: 'acc', name: '반지', icon: '💍' },
  amulet: { slot: 'neck', name: '목걸이', icon: '📿' },
  helm: { slot: 'head', name: '투구', icon: '⛑️', def: 0.4, mdef: 0.4, hp: 0.5 },
  gloves: { slot: 'hands', name: '장갑', icon: '🧤', atk: 0.16, crit: 2 },
  boots: { slot: 'feet', name: '신발', icon: '👢', def: 0.3, mdef: 0.25, dex: 1 },
};
/**
 * 보스 특성: 보스마다 늘 켜져 있는 성질 — 보스 체력바에 보여요. 공략을 바꿔야 해요.
 */
const BOSS_TRAITS = {
  regen: { name: '끈질긴 재생', icon: '🌱', desc: '3초 동안 안 맞으면 체력이 빠르게 차올라요. 쉬지 말고 계속 때리세요!' },
  frenzy: { name: '점점 광폭', icon: '😡', desc: '싸움이 길어질수록(20초마다) 주는 피해가 10%씩 늘어요. 빨리 끝내세요!' },
  healcut: { name: '치유 저주', icon: '🩸', desc: '보스 가까이(12m)에서는 회복량이 절반이에요. 멀리서 회복하세요.' },
  lifesteal: { name: '흡혈', icon: '🧛', desc: '때린 피해의 40%만큼 체력을 되찾아요. 맞지 않는 게 곧 딜이에요.' },
  shell: { name: '단단한 껍질', icon: '🛡', desc: '앞에서 맞으면 피해 -50%, 등 뒤에서 맞으면 +30%. 둘이 앞뒤로 나눠요!' },
  thorns: { name: '가시 갑옷', icon: '🌵', desc: '가까이서(3.5m) 때리면 준 피해 일부가 되돌아와요. 원거리가 유리해요.' },
  burn: { name: '화염 오라', icon: '🔥', desc: '5m 안에 있으면 1초마다 최대 체력 1.5%씩 타요. 붙어 있을 때 조심!' },
  chill: { name: '냉기 오라', icon: '❄️', desc: '6m 안에 있으면 이동 속도가 30% 느려져요. 패턴 피할 때 미리 빠지세요.' },
  blink: { name: '순간이동', icon: '🌀', desc: '12초마다 가장 멀리 있는 사람 옆으로 순간이동해요. 원거리도 방심 금물!' },
  dodge: { name: '잔상 회피', icon: '👻', desc: '치명타가 아닌 공격을 25% 확률로 피해요. 치명타가 잘 통해요.' },
  ward: { name: '원소 순환', icon: '☯', desc: '15초마다 물리 ↔ 마법 보호가 바뀌어요. 보호 중인 쪽은 피해 -75%. 보호가 없는 쪽으로 때리세요!' },
  shieldcycle: { name: '마력 보호막', icon: '🔮', desc: '22초마다 최대 체력 8%의 보호막을 둘러요. 보호막에는 마법 피해가 두 배!' },
  pull: { name: '중력 우물', icon: '🕳', desc: '10초마다 14m 안의 모두를 끌어당겨요. 끌려간 뒤 바로 빠져나오세요.' },
  weak: { name: '약점 노출', icon: '🎯', desc: '치명타는 2.2배로 아프지만, 치명타가 아니면 피해 -20%.' },
};
const BOSS_TRAIT_OF = {
  b_shroom: ['regen'], b_goblin: ['frenzy'], b_abbot: ['healcut', 'lifesteal'], b_crystal: ['shell', 'thorns'], b_wyvern: ['burn', 'blink'], b_queen: ['chill', 'shieldcycle'], b_lord: ['dodge', 'blink'],
  b_hydra: ['regen', 'healcut'], b_pharaoh: ['burn', 'ward'], b_storm: ['blink', 'frenzy'], b_titan: ['shell', 'burn'], b_dream: ['dodge', 'pull'],
  b_crabking: ['shell', 'thorns'], b_siren: ['pull', 'lifesteal'], b_abyss: ['pull', 'chill'], b_whale: ['regen', 'ward'], b_nereus: ['shieldcycle', 'thorns'],
  b_harpyq: ['dodge', 'frenzy'], b_clock: ['ward', 'blink'], b_frostd: ['chill', 'shieldcycle'], b_witch: ['ward', 'healcut'], b_astra: ['weak', 'frenzy', 'shieldcycle'],
};
BOSS_TRAIT_OF.wb_orca = ['pull', 'frenzy', 'shieldcycle'];
for (const [k, t] of Object.entries(BOSS_TRAIT_OF)) if (MOBS[k]) MOBS[k].traits = t;
/** 장비 부위 (순서대로 장비창에 보여요) */
const SLOTS = { weapon: '무기', head: '투구', armor: '갑옷', hands: '장갑', feet: '신발', acc: '반지', neck: '목걸이' };
/**
 * 세트 장비 (전설 다음 '세트' 등급): 장마다 한 벌, 다섯 보스가 한 부위씩 떨어뜨려요.
 * 같은 세트를 2 · 3 · 5 부위 맞추면 효과가 생겨요. 보스를 잡을 때마다 사람마다 따로 굴려요.
 */
const SETS = {
  pilgrim: { name: '별그림자 순례자', ch: 1, color: '#9ad0ff',
    bosses: { 3: 'feet', 4: 'hands', 5: 'head', 6: 'armor', 7: 'weapon' },
    bonus: { 2: { spd: 0.08, regen: 0.004 }, 3: { patk: 0.08, matk: 0.08 }, 5: { crit: 6, cdr: 0.08, dmgRed: 0.06 } },
    desc: { 2: '이동 속도 +8%, 체력 재생', 3: '공격력 +8%', 5: '치명타 +6, 재사용 대기 -8%, 받는 피해 -6%' } },
  sunking: { name: '태양 사막왕', ch: 2, color: '#ffd060',
    bosses: { 9: 'feet', 10: 'hands', 11: 'head', 12: 'armor', 13: 'weapon' },
    bonus: { 2: { def: 0.12, mdef: 0.12 }, 3: { patk: 0.1, matk: 0.1 }, 5: { aspd: 0.12, crit: 8, exp: 0.1 } },
    desc: { 2: '방어 · 마법 방어 +12%', 3: '공격력 +10%', 5: '공격 속도 +12%, 치명타 +8, 경험치 +10%' } },
  tide: { name: '해왕의 물결', ch: 3, color: '#60c8ff',
    bosses: { 15: 'feet', 16: 'hands', 17: 'head', 18: 'armor', 19: 'weapon' },
    bonus: { 2: { regen: 0.008, spd: 0.06 }, 3: { patk: 0.12, matk: 0.12, def: 0.08 }, 5: { dmgRed: 0.1, cdr: 0.12, crit: 6 } },
    desc: { 2: '체력 재생, 이동 속도 +6%', 3: '공격력 +12%, 방어 +8%', 5: '받는 피해 -10%, 재사용 대기 -12%, 치명타 +6' } },
  genesis: { name: '창세의 별무리', ch: 4, color: '#e0a0ff',
    bosses: { 21: 'feet', 22: 'hands', 23: 'head', 24: 'armor', 25: 'weapon' },
    bonus: { 2: { spd: 0.1, aspd: 0.08 }, 3: { patk: 0.15, matk: 0.15 }, 5: { crit: 10, cdr: 0.15, dmgRed: 0.1, exp: 0.15 } },
    desc: { 2: '이동 속도 +10%, 공격 속도 +8%', 3: '공격력 +15%', 5: '치명타 +10, 재사용 대기 -15%, 받는 피해 -10%, 경험치 +15%' } },
};
for (const [k, S] of Object.entries(SETS)) S.id = k;
const TIER_NAMES = ['견습', '여행자의', '숙련된', '기사의', '수정', '잿불', '서리', '별빛', '달빛', '안개', '태양', '천공', '용암', '꿈결',
  '산호', '파도', '심해', '고래뼈', '해왕의', '구름', '폭풍', '태엽', '오로라', '성운', '창세의'];
const BONUS_KEYS = ['str', 'con', 'int', 'spr', 'dex', 'hp', 'crit'];
const BONUS_NAMES = { str: '힘', con: '체력', int: '지능', spr: '정신', dex: '민첩', hp: '최대 HP', crit: '치명타', patk: '물리 공격', matk: '마법 공격', def: '방어', mdef: '마법 방어' };

// 물약: 마을(장)마다 파는 물약이 달라요. Q/E를 누르면 가진 것 중 가장 좋은 것부터 써요
const POTIONS = {
  hp: { kind: 'hp', g: 1, town: 0, name: 'HP 물약', icon: '❤️', price: 25, heal: 0.35, add: 6 },
  sp: { kind: 'sp', g: 1, town: 0, name: 'SP 물약', icon: '💙', price: 30, heal: 0.4, add: 2 },
  hp2: { kind: 'hp', g: 2, town: 8, name: '달빛 HP 물약', icon: '🍓', price: 160, heal: 0.48, add: 10 },
  sp2: { kind: 'sp', g: 2, town: 8, name: '달빛 SP 물약', icon: '🫐', price: 180, heal: 0.52, add: 4 },
  hp3: { kind: 'hp', g: 3, town: 14, name: '산호 HP 물약', icon: '🍑', price: 480, heal: 0.6, add: 15 },
  sp3: { kind: 'sp', g: 3, town: 14, name: '진주 SP 물약', icon: '🧋', price: 520, heal: 0.64, add: 6 },
  hp4: { kind: 'hp', g: 4, town: 20, name: '구름 HP 물약', icon: '🍰', price: 1100, heal: 0.72, add: 20 },
  sp4: { kind: 'sp', g: 4, town: 20, name: '별사탕 SP 물약', icon: '🍬', price: 1200, heal: 0.76, add: 8 },
};
// 같은 장 안에서도 크기가 셋: 작은(기본) · 중간 · 큰 물약 — 비쌀수록 많이 채워요
for (const base of Object.values({ ...POTIONS })) {
  for (const [sz, nm, hk, ak, pk, lvReq] of [['m', '중간 ', 0.14, 1.6, 2.6, 0], ['l', '큰 ', 0.26, 2.4, 6, 0]]) {
    const k = (base.g > 1 ? base.kind + base.g : base.kind) + sz;
    POTIONS[k] = { ...base, size: sz, name: nm + base.name, price: Math.round(base.price * pk), heal: Math.min(0.98, base.heal + hk), add: Math.round(base.add * ak), lvReq };
  }
}
// 엘릭서: HP · SP를 한 번에 거의 다 채움 (아주 비쌈, 장마다 하나)
for (const g of [1, 2, 3, 4]) POTIONS['elix' + g] = { kind: 'both', g, town: [0, 8, 14, 20][g - 1], size: 'x', name: ['새벽 엘릭서', '달빛 엘릭서', '산호 엘릭서', '별빛 엘릭서'][g - 1], icon: '🧪', price: [400, 2400, 7000, 16000][g - 1], heal: 0.9, add: 30 * g };
for (const p of Object.values(POTIONS)) p.rk = p.g * 10 + ({ m: 1, l: 2, x: 3 }[p.size] || 0);
for (const [k, p] of Object.entries(POTIONS)) { p.id = k; p.desc = p.kind === 'both' ? `HP · SP를 모두 ${Math.round(p.heal * 100)}% 회복합니다. 재사용 2초.` : `최대 ${p.kind === 'hp' ? 'HP' : 'SP'}의 ${Math.round(p.heal * 100)}%(+레벨×${p.add})를 회복합니다. 재사용 2초.`; }
/** 장(1~4) 의 물약 이름 */
const potKey = (kind, g) => (g > 1 ? kind + g : kind);
// 별조각으로 장비 강화 (+1 ~ +10): 성공 확률
const ENHANCE = { max: 10, step: 0.08, chance: [1, 1, 0.95, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3] };
// 맵 즐길거리: 축복의 제단
const SHRINES = {
  atk: { name: '힘의 제단', icon: '⚔', desc: '공격력 +20% (2분)', v: { patk: 0.2, matk: 0.2 } },
  spd: { name: '바람의 제단', icon: '🍃', desc: '이동 속도 +25%, 공격 속도 +15% (2분)', v: { spd: 0.25, aspd: 0.15 } },
  exp: { name: '지혜의 제단', icon: '📖', desc: '경험치 +40% (2분)', v: { exp: 0.4 } },
  luck: { name: '행운의 제단', icon: '🍀', desc: '장비가 더 자주·더 좋게 떨어져요 (2분)', v: { luck: 1 } },
};
// 시간마다 열리는 이벤트 (성공하면 이벤트 코인 → 의상실에서 이벤트 꾸미기)
const EVENTS = {
  stars: { name: '🌠 별똥별 줍기', desc: '주변에 떨어진 별똥별을 60초 안에 모아요!', dur: 60, need: 12 },
  raid: { name: '⚔ 몬스터 습격', desc: '몰려오는 몬스터를 90초 안에 물리쳐요!', dur: 90, need: 18 },
  golden: { name: '🐰 황금 토끼 사냥', desc: '도망치는 황금 토끼를 60초 안에 잡아요!', dur: 60, need: 1 },
};

/** 마을 이벤트 (마을에 사람이 있으면 몇 분마다 하나씩) */
const TOWN_EVENTS = {
  cat: { name: '🐱 길 잃은 아기 고양이', desc: '마을 어딘가에 숨은 아기 고양이를 먼저 찾아 주세요! (가까이 가면 데려와요)', dur: 180 },
  balloon: { name: '🎈 풍선 축제', desc: '거리 곳곳에 뜬 풍선을 터뜨려요! (풍선에 닿으면 펑)', dur: 120 },
  hunt: { name: '💎 마을 보물찾기', desc: '마을에 숨은 반짝이는 보물 6개를 찾아요! (사람마다 따로)', dur: 210 },
  dance: { name: '💃 광장 춤 파티', desc: '중앙 광장에서 감정 표현(T)으로 춤을 춰요! 많이 출수록 보상이 커요.', dur: 90 },
};
// ───────── 채집 · 제작 ─────────
/** 채집 종류 (필드 양옆의 한적한 들판에 있어요 — 몬스터 무리와 멀리 떨어짐) */
const GATHER = {
  herb: { name: '약초 캐기', verb: '약초를 캐는 중', icon: '🌿', time: 2.2, rare: ['gem', 0] },
  ore: { name: '광물 캐기', verb: '곡괭이질 중', icon: '⛏️', time: 2.8, rare: ['gem', 0.08] },
  fish: { name: '낚시', verb: '낚싯대를 드리우는 중', icon: '🎣', time: 3.2, rare: ['pearl', 0.07] },
  wood: { name: '나무 베기', verb: '나무를 베는 중', icon: '🪓', time: 2.5, rare: ['amber', 0.06] },
};
const MAT_NAMES = {
  herb: ['들꽃 약초', '늪 이끼풀', '바다 해초', '별빛 꽃'], ore: ['구리 원석', '사막 은광석', '심해 청광석', '별철 원석'],
  fish: ['은빛 붕어', '늪 메기', '무지개 참치', '별고래 치어'], wood: ['참나무 가지', '버드나무 가지', '산호 나뭇가지', '성운 나무껍질'],
  ess: ['몬스터 정수', '꿈결 정수', '심해 정수', '창세 정수'],
};
const MAT_ICONS = { herb: '🌿', ore: '🪨', fish: '🐟', wood: '🪵', ess: '🔮' };
const MATS = {
  gem: { name: '반짝이는 원석', icon: '💎', g: 0 }, pearl: { name: '무지개 진주', icon: '🫧', g: 0 }, amber: { name: '호박 수액', icon: '🍯', g: 0 },
};
for (const [k, names] of Object.entries(MAT_NAMES)) names.forEach((n, i) => { MATS[k + (i + 1)] = { name: n, icon: MAT_ICONS[k], g: i + 1, kind: k }; });
const MATS_Z = {};
// ───────── 지역마다 다른 채집물 (약초 | 광석 | 물고기 | 나무, 각각 보통 / 희귀) ─────────
// 물: river(강) lake(호수) sea(바다) — 물이 없는 지역은 낚시를 못 해요
const ZONE_GATHER = {
  1: ['river', '이슬 약초/은방울꽃', '이끼 구리석/숲의 비취', '시냇물 송사리/은빛 송어', '참나무/고목 심재'],
  2: ['river', '바람꽃/하늘 민들레', '언덕 철광석/바람 수정', '여울 피라미/무지개 송어', '자작나무/바람 깃 나무'],
  3: ['lake', '수도원 허브/성수 백합', '석회 원석/성유물 은', '연못 붕어/수련 잉어', '오래된 들보목/성목 가지'],
  4: ['lake', '동굴 이끼/빛 버섯', '수정 원석/심층 자수정', '눈먼 동굴어/수정 비늘 고기', '버섯 줄기목/빛나는 균사목'],
  5: [null, '마른 쑥/불꽃 선인장 꽃', '잿빛 철광석/화염 홍옥', '', '숯나무/불사 나무'],
  6: ['river', '서리 이끼/얼음 연꽃', '빙철 원석/서리 사파이어', '얼음 빙어/서리 연어', '눈 소나무/만년 설목'],
  7: ['lake', '별가루 풀/밤하늘 꽃', '운석 조각/별의 핵', '별빛 금붕어/은하 잉어', '별나무 가지/별빛 심재'],
  9: ['river', '늪 고사리/독안개 난초', '늪 이탄석/검은 진주석', '늪 메기/안개 장어', '버드나무/고대 늪목'],
  10: ['lake', '사막 약초/태양 연꽃', '사암 금광석/태양 호박석', '오아시스 틸라피아/황금 잉어', '야자나무/신전 백향목'],
  11: [null, '구름 이끼/번개 난초', '뇌석/천둥 결정', '', '구름 나무/하늘 물푸레'],
  12: [null, '용암 이끼/화산 백합', '흑요석/용의 심장석', '', '숯 고목/불꽃 심재'],
  13: ['lake', '꿈결 풀/몽환 양귀비', '몽석/꿈의 결정', '꿈 금붕어/잠꾸러기 잉어', '몽환목/꿈나무 심재'],
  15: ['sea', '해변 해초/산호 꽃', '조개 광석/분홍 산호석', '해변 고등어/무지개 참치', '유목/산호 나뭇가지'],
  16: ['sea', '신전 해초/잠든 연꽃', '물에 잠긴 은광/해왕 비취', '신전 도미/황금 돔', '물먹은 기둥목/신전 심재'],
  17: ['sea', '심해 해초/빛 말미잘', '심해 청광석/심연 진주석', '초롱 아귀/심해 은갈치', '해저 고목/심해 산호목'],
  18: ['sea', '뼈 들풀/고래꽃', '골석/고래 호박', '뼈 정어리/유령 가오리', '흰 뼈나무/고래 뼈목'],
  19: ['sea', '궁전 해초/해왕의 꽃', '해왕 청동석/삼지창 금속', '궁전 열대어/해룡 새끼', '궁전 산호목/해왕 심재'],
  21: ['river', '바람 풀/천공 민들레', '바람 철광/폭풍 결정', '계단 시냇물 은어/바람 송어', '바람 소나무/천공 물푸레'],
  22: ['lake', '태엽 이끼/시계꽃', '황동 원석/영구 기관석', '분수 금붕어/시계 잉어', '시계탑 들보/영원목'],
  23: ['river', '오로라 풀/북극 장미', '빙철 원석/오로라 결정', '얼음 송어/오로라 연어', '눈 전나무/오로라 심재'],
  24: ['river', '성운 이끼/별무리 꽃', '성운석/성간 결정', '별무리 피라미/은하 송어', '성운 나무/별무리 심재'],
  25: ['lake', '창세 풀/태초의 꽃', '창세석/태초의 결정', '창세 금잉어/태초의 물고기', '세계수 가지/세계수 심재'],
};
const GK4 = ['herb', 'ore', 'fish', 'wood'];
const GICON = { herb: ['🌿', '🌸'], ore: ['🪨', '💎'], fish: ['🐟', '🐠'], wood: ['🪵', '🌳'] };
let fieldIdx = 0;
for (const z of ZONES) {
  if (z.town) continue;
  fieldIdx++;
  const G = ZONE_GATHER[z.id];
  if (!G) continue;
  z.water = G[0];
  z.gather = {};
  GK4.forEach((k, i) => {
    const txt = G[i + 1]; if (!txt) return;
    const [a, b] = txt.split('/');
    // 필요한 숙련도: 지역이 깊을수록 높음 (희귀는 +4)
    const need = 1 + (fieldIdx - 1) * 2;
    MATS_Z[`${k}_z${z.id}`] = { name: a, icon: GICON[k][0], g: z.chapter, kind: k, need, zone: z.id };
    MATS_Z[`${k}_z${z.id}r`] = { name: b, icon: GICON[k][1], g: z.chapter, kind: k, need: need + 4, zone: z.id, rare: 1 };
    z.gather[k] = [`${k}_z${z.id}`, `${k}_z${z.id}r`];
  });
}
Object.assign(MATS, MATS_Z);
/** 제작 기술 (둘까지 배울 수 있음) */
const PROFS = {
  cook: { name: '요리', icon: '🍳', desc: '물고기 · 약초로 음식을 만들어요. 먹으면 10분 동안 강해져요.' },
  alch: { name: '연금술', icon: '⚗️', desc: '약초로 물약 · 영약을 빚어요. 상점보다 싸고 행운의 물약도 있어요.' },
  smith: { name: '대장장이', icon: '⚒️', desc: '광석 · 나무로 희귀 이상의 무기 · 갑옷을 두드려 만들어요.' },
  jewel: { name: '세공', icon: '💍', desc: '원석을 다듬어 반지 · 목걸이를 만들어요.' },
  scroll: { name: '주문서', icon: '📜', desc: '정수로 강화 주문서(실패 없는 강화)와 힘의 주문서를 써요.' },
};
const PROF_MAX = 20;
/** 대장장이 · 세공 레벨 → 만든 장비 등급 확률 (희귀 2 · 영웅 3 · 전설 4)
 *  Lv.10부터 전설이 나오고, Lv.15부터는 영웅 이상만 나와요. q = 능력치 배율 */
function craftOdds(lv) {
  lv = Math.max(1, Math.min(PROF_MAX, lv | 0));
  const leg = lv >= 10 ? 0.02 + (lv - 10) * 0.02 : 0;
  const hero = lv >= 15 ? 1 - leg : Math.min(1 - leg, 0.08 + lv * 0.03);
  return { rare: Math.max(0, 1 - hero - leg), hero, leg, q: 1.05 + lv * 0.006, min: lv >= 15 ? 3 : 2 };
}
const profNeed = (lv) => 20 + lv * 15;
/** 먹거나 쓰는 것 (요리 · 영약 · 주문서) — buff: 지속 버프 */
const CONS = {};
const RECIPES = {};
const CH_FOOD = [['구운 붕어 꼬치', '약초 생선찜', '들꽃 파이'], ['메기 매운탕', '이끼 스튜', '꿈결 타르트'], ['무지개 초밥', '해초 수프', '진주 푸딩'], ['별고래 스테이크', '별빛 꽃전골', '성운 케이크']];
for (let g = 1; g <= 4; g++) {
  const L = (g - 1) * 5 + 1, m = (k) => k + g;
  const F = CH_FOOD[g - 1];
  CONS['food_atk' + g] = { name: F[0], icon: ['🍢', '🍲', '🍣', '🥩'][g - 1], buff: { id: 'food', v: { patk: 0.05 + 0.03 * g, matk: 0.05 + 0.03 * g, crit: g }, dur: 600 }, desc: `공격력 +${Math.round((0.05 + 0.03 * g) * 100)}%, 치명타 +${g} (10분)` };
  CONS['food_def' + g] = { name: F[1], icon: ['🐟', '🥣', '🍜', '🍱'][g - 1], buff: { id: 'food', v: { def: 0.08 + 0.04 * g, mdef: 0.08 + 0.04 * g, regen: 0.002 + 0.001 * g }, dur: 600 }, desc: `방어력 +${Math.round((0.08 + 0.04 * g) * 100)}%, 체력 재생 (10분)` };
  CONS['food_exp' + g] = { name: F[2], icon: ['🥧', '🍰', '🍮', '🎂'][g - 1], buff: { id: 'food', v: { exp: 0.1 + 0.05 * g }, dur: 600 }, desc: `경험치 +${Math.round((0.1 + 0.05 * g) * 100)}% (10분)` };
  CONS['elix' + g] = { name: ['바람의 영약', '안개의 영약', '물결의 영약', '별바람 영약'][g - 1], icon: '🧪', buff: { id: 'elix', v: { spd: 0.08 + 0.02 * g, aspd: 0.06 + 0.03 * g }, dur: 300 }, desc: `이동 속도 +${Math.round((0.08 + 0.02 * g) * 100)}%, 공격 속도 +${Math.round((0.06 + 0.03 * g) * 100)}% (5분)` };
  CONS['lucky' + g] = { name: ['행운의 물약', '달빛 행운 물약', '진주빛 행운 물약', '별빛 행운 물약'][g - 1], icon: '🍀', buff: { id: 'luck', v: { luck: 1, exp: 0.05 * g }, dur: 300 }, desc: `장비가 두 배로 잘 나와요, 경험치 +${5 * g}% (5분)` };
  CONS['pow' + g] = { name: ['힘의 주문서', '꿈의 주문서', '해일의 주문서', '창세의 주문서'][g - 1], icon: '📜', buff: { id: 'scroll', v: { patk: 0.1 + 0.05 * g, matk: 0.1 + 0.05 * g, dmgRed: 0.03 * g }, dur: 300 }, desc: `공격력 +${Math.round((0.1 + 0.05 * g) * 100)}%, 받는 피해 -${3 * g}% (5분)` };
  CONS['escroll' + g] = { name: ['강화 주문서', '달빛 강화 주문서', '심해 강화 주문서', '창세 강화 주문서'][g - 1], icon: '📃', enh: g, desc: `강화할 때 쓰면 +${2 + g * 2}강까지는 반드시 성공해요 (별조각 필요 없음)` };
  const R = (id, prof, out, mats, extra = {}) => { RECIPES[id] = { id, prof, g, lv: L, out, mats, ...extra }; };
  R('c_atk' + g, 'cook', { cons: 'food_atk' + g, n: 2 }, { [m('fish')]: 2, [m('herb')]: 1 });
  R('c_def' + g, 'cook', { cons: 'food_def' + g, n: 2 }, { [m('herb')]: 2, [m('wood')]: 1 });
  R('c_exp' + g, 'cook', { cons: 'food_exp' + g, n: 2 }, { [m('fish')]: 1, [m('herb')]: 2, [m('ess')]: 1 });
  R('a_hp' + g, 'alch', { pot: potKey('hp', g), n: 5 }, { [m('herb')]: 3 });
  R('a_sp' + g, 'alch', { pot: potKey('sp', g), n: 5 }, { [m('herb')]: 2, [m('fish')]: 1 });
  R('a_elix' + g, 'alch', { cons: 'elix' + g, n: 1 }, { [m('herb')]: 2, amber: 1 });
  R('a_luck' + g, 'alch', { cons: 'lucky' + g, n: 1 }, { [m('herb')]: 2, [m('ess')]: 2 });
  R('s_wep' + g, 'smith', { gear: 'weapon' }, { [m('ore')]: 6, [m('wood')]: 2, [m('ess')]: 2 }, { silver: 300 * g * g });
  R('s_arm' + g, 'smith', { gear: 'armor' }, { [m('ore')]: 5, [m('wood')]: 1, [m('ess')]: 2 }, { silver: 300 * g * g });
  R('s_helm' + g, 'smith', { gear: 'helm' }, { [m('ore')]: 4, [m('herb')]: 1, [m('ess')]: 1 }, { silver: 220 * g * g });
  R('s_glove' + g, 'smith', { gear: 'gloves' }, { [m('ore')]: 2, [m('fish')]: 2, [m('ess')]: 1 }, { silver: 220 * g * g });
  R('s_boot' + g, 'smith', { gear: 'boots' }, { [m('wood')]: 3, [m('ore')]: 2, [m('ess')]: 1 }, { silver: 220 * g * g });
  R('j_ring' + g, 'jewel', { gear: 'ring' }, { [m('ore')]: 3, gem: 1, [m('ess')]: 1 }, { silver: 250 * g * g });
  R('j_amul' + g, 'jewel', { gear: 'amulet' }, { [m('ore')]: 2, pearl: 1, [m('ess')]: 2 }, { silver: 250 * g * g });
  R('j_gem' + g, 'jewel', { mat: 'gem', n: 1 }, { [m('ore')]: 4 });
  R('r_enh' + g, 'scroll', { cons: 'escroll' + g, n: 1 }, { [m('ess')]: 3, [m('wood')]: 1, [m('herb')]: 1 });
  R('r_pow' + g, 'scroll', { cons: 'pow' + g, n: 1 }, { [m('ess')]: 2, [m('herb')]: 1, amber: 1 });
}
// ───────── 지역 특산 제작 · 가구 · 펫 간식 (기술 없이 누구나, 작업대에서) ─────────
// 지역마다 나는 재료로만 만들 수 있어요: 나무 → 가구, 광석 → 장식, 희귀 꽃 → 화분, 희귀 물고기 → 어항, 물고기+약초 → 특산 요리, 약초 → 펫 간식
const FMODEL = {
  chair: '의자', table: '탁자', bed: '침대', shelf: '선반', bookcase: '책장', sofa: '소파', stool: '걸상', cabinet: '장식장', bench: '긴 의자',
  lamp: '등불', statue: '조각상', clock: '괘종시계', chest: '보물 궤짝', hearth: '벽난로', lantern: '초롱', crystal: '수정 장식', banner: '깃발 장식',
  plant: '화분', aquarium: '어항', rug: '깔개', bowl: '펫 밥그릇', petbed: '펫 방석', vase: '꽃병', wardrobe: '옷장',
};
const FURN = {};
// 기본 가구 (제작 장인에게 은화로 사요)
for (const [id, m, n, c, price] of [
  ['f_bowl', 'bowl', '나무 펫 밥그릇', '#c89060', 200], ['f_petbed', 'petbed', '폭신 펫 방석', '#f0a0b0', 400], ['f_chair', 'chair', '소박한 나무 의자', '#b08050', 300],
  ['f_table', 'table', '소박한 나무 탁자', '#b08050', 500], ['f_bed', 'bed', '포근한 침대', '#e0e8f8', 900], ['f_rug', 'rug', '둥근 털 깔개', '#e8c878', 400],
  ['f_plant', 'plant', '작은 화분', '#78b858', 250], ['f_lamp', 'lamp', '스탠드 등불', '#f0d890', 450], ['f_shelf', 'shelf', '벽 선반', '#a87848', 400], ['f_wardrobe', 'wardrobe', '나무 옷장', '#a07040', 800],
]) FURN[id] = { id, m, name: n, c, c2: shade2(c), price, icon: '🪑' };
function shade2(c) { const n = parseInt(c.slice(1), 16); const f = (v) => Math.max(0, Math.min(255, Math.round(v * 0.72))); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join(''); }
// 지역 색: [나무, 광석, 꽃, 물고기]
const ZCOL = {
  1: ['#a07040', '#68a868', '#f0f0ff', '#c0d0e0'], 2: ['#e8dcc8', '#a0b8d0', '#f8e060', '#f0a0c0'], 3: ['#8a6a48', '#e0e0e8', '#ffffff', '#f0a040'],
  4: ['#c8b8a0', '#b080f0', '#80e0ff', '#a0f0ff'], 5: ['#504038', '#e04838', '#ff8040', '#c0a080'], 6: ['#f0f4f8', '#4080e0', '#c0e8ff', '#f08080'],
  7: ['#584898', '#f0d070', '#a080ff', '#ffd040'], 9: ['#6a7850', '#202028', '#c060e0', '#8090a0'], 10: ['#d8b070', '#f0c040', '#ff9040', '#f0c000'],
  11: ['#e8f0ff', '#f0f080', '#a0a0ff', '#c0e0ff'], 12: ['#303030', '#ff3020', '#ff6040', '#ff9060'], 13: ['#d8b0e8', '#f0a0e0', '#ff80c0', '#ffb0e0'],
  15: ['#d8c8a8', '#ff9090', '#ff6080', '#4090e0'], 16: ['#708878', '#40c0a0', '#a0e0ff', '#f0c050'], 17: ['#304860', '#2050c0', '#80ffe0', '#c0c8e0'],
  18: ['#f0ece0', '#e0b060', '#a0c0ff', '#d0e0f0'], 19: ['#e06080', '#e0b040', '#40a0ff', '#ff6060'], 21: ['#7a9a78', '#90a8c0', '#f8f8a0', '#c0d8f0'],
  22: ['#a08060', '#d0a040', '#f0e0a0', '#f0c060'], 23: ['#f0f8ff', '#80f0d0', '#ff80a0', '#ff9070'], 24: ['#504878', '#c0a0ff', '#e0c0ff', '#8090ff'],
  25: ['#f0e0b0', '#ffffff', '#fff0a0', '#ffe080'],
};
const ZMODEL = {
  1: ['chair', 'lamp'], 2: ['table', 'clock'], 3: ['bookcase', 'statue'], 4: ['stool', 'crystal'], 5: ['bench', 'hearth'], 6: ['bed', 'lantern'], 7: ['sofa', 'crystal'],
  9: ['shelf', 'lantern'], 10: ['cabinet', 'statue'], 11: ['chair', 'banner'], 12: ['stool', 'hearth'], 13: ['bed', 'clock'], 15: ['bench', 'lamp'], 16: ['cabinet', 'statue'],
  17: ['shelf', 'crystal'], 18: ['table', 'banner'], 19: ['sofa', 'chest'], 21: ['chair', 'banner'], 22: ['bookcase', 'clock'], 23: ['bed', 'lantern'], 24: ['sofa', 'crystal'], 25: ['table', 'statue'],
};
// 지역 요리 효과 (지역마다 달라요)
const DISH_FX = [
  [{ crit: 3 }, '치명타 +3'], [{ spd: 0.08 }, '이동 속도 +8%'], [{ regen: 0.004 }, '체력 회복 +0.4%/초'], [{ exp: 0.12 }, '경험치 +12%'], [{ dmgRed: 0.05 }, '받는 피해 -5%'],
  [{ aspd: 0.08 }, '공격 속도 +8%'], [{ cdr: 0.06 }, '재사용 대기 -6%'], [{ def: 0.15, mdef: 0.15 }, '방어력 +15%'], [{ patk: 0.08, matk: 0.08 }, '공격력 +8%'], [{ gath: 0.15 }, '채집 속도 +15%'],
];
const DISH_SUF = ['구이', '조림', '맑은탕', '덮밥', '튀김', '찜', '꼬치', '전골'];
/** 펫 간식 (먹이면 펫 친밀도가 올라요) */
const TREATS = { t_basic: { name: '기본 펫 사료', icon: '🥣', xp: 8, price: 60 } };
let zi = 0;
for (const z of ZONES) {
  if (z.town || !z.gather) continue;
  const g = z.gather, nm = (k, rare) => g[k] && MATS[g[k][rare ? 1 : 0]].name, col = ZCOL[z.id] || ['#a07040', '#c0c0c0', '#ffffff', '#c0d0e0'], [mA, mB] = ZMODEL[z.id] || ['chair', 'lamp'];
  const ch = z.chapter || 1, k = (t, r) => g[t] && g[t][r ? 1 : 0];
  const add = (id, m, name, c, c2, mats) => { FURN[id] = { id, m, name, c, c2: c2 || shade2(c), zone: z.id, icon: '🪑' }; RECIPES['h_' + id] = { id: 'h_' + id, prof: 'region', zone: z.id, g: ch, lv: 0, out: { furn: id, n: 1 }, mats }; };
  if (g.wood) add(`fz${z.id}a`, mA, `${nm('wood')} ${FMODEL[mA]}`, col[0], null, { [k('wood')]: 3 });
  if (g.ore) add(`fz${z.id}b`, mB, `${nm('ore')} ${FMODEL[mB]}`, col[1], col[0], { [k('ore')]: 2, ...(g.wood ? { [k('wood')]: 1 } : {}) });
  if (g.herb) add(`fz${z.id}c`, zi % 2 ? 'vase' : 'plant', `${nm('herb', 1)} ${zi % 2 ? '꽃병' : '화분'}`, col[2], col[0], { [k('herb', 1)]: 1, ...(g.wood ? { [k('wood')]: 1 } : {}) });
  if (g.fish) add(`fz${z.id}d`, 'aquarium', `${nm('fish', 1)} 어항`, col[3], col[1], { [k('fish', 1)]: 1, ...(g.ore ? { [k('ore')]: 2 } : {}) });
  else if (g.herb) add(`fz${z.id}d`, 'rug', `${nm('herb')} 깔개`, col[2], col[0], { [k('herb')]: 3 });
  if (g.wood && g.ore) add(`fz${z.id}e`, zi % 3 === 0 ? 'chest' : zi % 3 === 1 ? 'wardrobe' : 'bookcase', `${nm('wood', 1)} ${FMODEL[zi % 3 === 0 ? 'chest' : zi % 3 === 1 ? 'wardrobe' : 'bookcase']}`, col[0], col[1], { [k('wood', 1)]: 1, [k('ore', 1)]: 1 });
  // 특산 요리
  const [fx, fdesc] = DISH_FX[zi % DISH_FX.length];
  const dname = g.fish ? `${nm('fish')} ${DISH_SUF[zi % DISH_SUF.length]}` : `${nm('herb')} 차`;
  CONS['dish_z' + z.id] = { name: dname, icon: g.fish ? ['🍤', '🐟', '🍲', '🍛', '🍢', '🥘', '🍡', '🍜'][zi % 8] : '🍵', buff: { id: 'dish', v: fx, dur: 900 }, desc: `${fdesc} (15분) · ${z.name} 특산 요리`, zone: z.id };
  RECIPES['h_dish' + z.id] = { id: 'h_dish' + z.id, prof: 'region', zone: z.id, g: ch, lv: 0, out: { cons: 'dish_z' + z.id, n: 2 }, mats: g.fish ? { [k('fish')]: 2, [k('herb')]: 1 } : { [k('herb')]: 2, [k('wood')]: 1 } };
  // 펫 간식: 깊은 지역일수록 친밀도가 많이 올라요 · 희귀 재료 간식은 세 배
  const tid = 'treat_z' + z.id, tid2 = 'treat_z' + z.id + 'r';
  TREATS[tid] = { name: `${nm('herb')} 펫 쿠키`, icon: '🍪', xp: 10 + zi * 2, zone: z.id };
  TREATS[tid2] = { name: g.fish ? `${nm('fish', 1)} 펫 츄르` : `${nm('herb', 1)} 펫 젤리`, icon: g.fish ? '🍥' : '🍬', xp: (10 + zi * 2) * 3, zone: z.id };
  RECIPES['h_' + tid] = { id: 'h_' + tid, prof: 'region', zone: z.id, g: ch, lv: 0, out: { treat: tid, n: 3 }, mats: { [k('herb')]: 2 } };
  RECIPES['h_' + tid2] = { id: 'h_' + tid2, prof: 'region', zone: z.id, g: ch, lv: 0, out: { treat: tid2, n: 2 }, mats: g.fish ? { [k('fish', 1)]: 1, [k('herb')]: 1 } : { [k('herb', 1)]: 1, [k('herb')]: 1 } };
  zi++;
}
for (const [k, t] of Object.entries(TREATS)) t.id = k;
/** 펫 능력치 (소소하게): 친밀도 레벨 1~10 → 최대치의 37%~100%, 밥을 먹은 뒤 30분은 50% 더 */
const PET_MAX = 10;
/** 마을 집 값 (마을마다 8채, 함께 쓰는 집) · 집 창고 칸 */
const HOUSE_PRICE = { 0: 3000, 8: 20000, 14: 60000, 20: 150000 };
const HBANK_MAX = 60;
const petNeed = (lv) => 30 + lv * 25;
const PET_STATS = {
  crit: ['치명타', 3, (v) => `+${v.toFixed(1)}`], spd: ['이동 속도', 0.05, (v) => `+${(v * 100).toFixed(1)}%`], exp: ['경험치', 0.06, (v) => `+${(v * 100).toFixed(1)}%`],
  regen: ['체력 회복', 0.002, (v) => `+${(v * 100).toFixed(2)}%/초`], aspd: ['공격 속도', 0.05, (v) => `+${(v * 100).toFixed(1)}%`], cdr: ['재사용 대기', 0.05, (v) => `-${(v * 100).toFixed(1)}%`],
  dmgRed: ['받는 피해', 0.03, (v) => `-${(v * 100).toFixed(1)}%`], patk: ['물리 공격', 0.05, (v) => `+${(v * 100).toFixed(1)}%`], matk: ['마법 공격', 0.05, (v) => `+${(v * 100).toFixed(1)}%`],
  def: ['방어력', 0.08, (v) => `+${(v * 100).toFixed(1)}%`], gath: ['채집 속도', 0.1, (v) => `+${(v * 100).toFixed(1)}%`],
};
/** 📗 숙련: 스킬을 다 올리고 남은 스킬 포인트를 쓰는 곳. 한 칸에 1포인트, 칸마다 최대 MASTERY_MAX
 *  k = 펫과 같은 능력치 키(buffSum 으로 더해짐), v = 1칸당 값 */
const MASTERY_MAX = 20;
const MASTERY = {
  m_patk: { n: '힘 숙련', icon: '🗡', k: 'patk', v: 0.01 }, m_matk: { n: '마력 숙련', icon: '🔮', k: 'matk', v: 0.01 },
  m_crit: { n: '급소 숙련', icon: '🎯', k: 'crit', v: 0.3 }, m_aspd: { n: '속도 숙련', icon: '💨', k: 'aspd', v: 0.008 },
  m_cdr: { n: '집중 숙련', icon: '⏳', k: 'cdr', v: 0.006 }, m_def: { n: '단단함 숙련', icon: '🛡', k: 'def', v: 0.015 },
  m_dmgRed: { n: '버티기 숙련', icon: '🪨', k: 'dmgRed', v: 0.005 }, m_regen: { n: '회복 숙련', icon: '💚', k: 'regen', v: 0.0002 },
  m_spd: { n: '발걸음 숙련', icon: '👟', k: 'spd', v: 0.006 }, m_exp: { n: '배움 숙련', icon: '📖', k: 'exp', v: 0.01 },
};
const PET_STAT_OF = {
  kitty: 'crit', blackcat: 'crit', tabby: 'crit', tiger: 'crit', lion: 'patk', puppy: 'def', shiba: 'spd', fox: 'matk', hamster: 'gath', lopbun: 'spd', bunny: 'spd', goldbun: 'exp',
  bear: 'regen', pig: 'regen', cow: 'regen', chick: 'exp', penguin: 'dmgRed', duck: 'spd', owl: 'matk', frog: 'aspd', slime: 'dmgRed', mochi: 'regen', axolotl: 'regen',
  seal: 'aspd', whale: 'def', goldfish: 'exp', jelly: 'matk', bee: 'gath', ladybug: 'crit', snail: 'def', hedgehog: 'dmgRed', raccoon: 'gath', unicorn: 'cdr', dino: 'patk',
  dragonp: 'matk', sheep: 'def', koala: 'regen', capy: 'cdr', otter: 'gath', cloud: 'cdr', angel: 'regen', pumpkinp: 'exp', moonbun: 'exp', panda2: 'def', bird: 'spd',
  shroom: 'regen', sprout: 'def', wolf: 'spd', turtle: 'def', hawk: 'crit', bat: 'aspd', crab: 'def', goblin: 'patk', wraith: 'matk', lizard: 'patk', yeti: 'def', starsp: 'cdr', voidb: 'matk', imp: 'crit',
};
function petStatOf(k) { if (PET_STAT_OF[k]) return PET_STAT_OF[k]; const ks = Object.keys(PET_STATS); let h = 0; for (const c of String(k)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return ks[h % ks.length]; }
function petBonus(k, lv, fed) { const st = petStatOf(k), P = PET_STATS[st]; const v = P[1] * (0.3 + 0.07 * Math.min(PET_MAX, Math.max(1, lv))) * (fed ? 1.5 : 1); return { k: st, v: st === 'crit' ? Math.round(v * 10) / 10 : Math.round(v * 10000) / 10000 }; }

for (const [k, c] of Object.entries(CONS)) c.id = k;
/** 공격하지 않는 순한 몬스터 (먼저 때리면 반격) */
const PASSIVE = ['shroom', 'bunny', 'wolf', 'turtle', 'crab', 'bogshroom', 'bogtree', 'scarab', 'cloudsp', 'seacrab', 'jelly', 'bonedeer', 'aurdeer', 'nebshroom', 'windsp', 'icewolf'];
for (const k of PASSIVE) if (MOBS[k]) MOBS[k].passive = true;


// ───────── 보스 방 ─────────
// 바닥 위험지대: 밟고 있으면 0.5초마다 최대 체력의 dmg 만큼 아프고 / slow 만큼 느려져요
const HAZARDS = {
  lava: { n: '용암', c: '#ff6020', dmg: 0.045 }, poison: { n: '독 늪', c: '#90e040', dmg: 0.025, slow: 0.3 }, ice: { n: '얼음판', c: '#a8ecff', slow: 0.45 },
  void: { n: '공허', c: '#9050e0', dmg: 0.045 }, tide: { n: '물웅덩이', c: '#50b0f0', slow: 0.35 }, thorn: { n: '가시덤불', c: '#b08040', dmg: 0.03, slow: 0.15 },
  spark: { n: '번개 장판', c: '#ffe040', dmg: 0.04 }, holy: { n: '성스러운 빛', c: '#fff0a0', dmg: 0.035 }, sand: { n: '모래 수렁', c: '#e0b060', slow: 0.5 },
};
// 보스마다 방 모양이 달라요: obs = [소품, 배치, 개수, 거리(반지름 비율), 크기], hz = [위험지대, 배치, 개수, 크기]
//  배치: ring 둘레 · scatter 흩어짐 · rows 양쪽 열주 · cross 십자 · corners 네 귀퉁이 · center 한가운데 · pairs 갈비뼈 · arc 뒤쪽 반원
const ARENAS = {
  b_shroom: { n: '포자 버섯 숲', obs: [['tree', 'ring', 9, 0.78, 1.1], ['stump', 'scatter', 5, 0.55, 1]], hz: [['poison', 'scatter', 6, 2.2]], pats: ['puddle', 'leap', 'donut'] },
  b_goblin: { n: '고블린 전쟁 막사', obs: [['tent', 'corners', 4, 0.68, 0.9], ['crates', 'scatter', 6, 0.6, 1], ['flag', 'ring', 8, 0.88, 1]], hz: [['lava', 'center', 1, 2.6]], pats: ['leap', 'firewall', 'mines'] },
  b_abbot: { n: '무너진 대성당', obs: [['pillar', 'rows', 10, 0.55, 1.2], ['grave', 'scatter', 6, 0.7, 1]], hz: [['void', 'arc', 3, 2.4]], pats: ['sweep', 'waves', 'puddle'] },
  b_crystal: { n: '수정 광맥 심장', obs: [['crystal', 'scatter', 9, 0.62, 1.3]], hz: [['spark', 'corners', 4, 2.4]], pats: ['quake', 'sweep', 'pull'] },
  b_wyvern: { n: '잿불 분화구', obs: [['stalag', 'ring', 10, 0.86, 1.2]], hz: [['lava', 'center', 1, 4.2], ['lava', 'scatter', 3, 1.8]], pats: ['firewall', 'leap', 'puddle'], ring: true },
  b_queen: { n: '서리 왕좌의 방', obs: [['icerock', 'cross', 8, 0.6, 1.1]], hz: [['ice', 'scatter', 6, 2.6]], pats: ['donut', 'waves', 'quake'] },
  b_lord: { n: '그림자 별 제단', obs: [['startree', 'corners', 4, 0.66, 1.1], ['pillar', 'ring', 6, 0.42, 1]], hz: [['void', 'ring', 6, 2.2]], pats: ['sweep', 'pull', 'mines', 'leap'] },
  b_hydra: { n: '썩은 늪지 둥지', obs: [['deadtree', 'scatter', 8, 0.65, 1.1]], hz: [['poison', 'scatter', 9, 2.4]], pats: ['puddle', 'pull', 'waves'] },
  b_pharaoh: { n: '태양왕의 묘실', obs: [['pillar', 'corners', 4, 0.6, 1.4], ['ruin', 'arc', 4, 0.82, 1]], hz: [['sand', 'scatter', 5, 2.4], ['holy', 'center', 1, 2]], pats: ['quake', 'firewall', 'mines'] },
  b_storm: { n: '번개 피뢰침 정상', obs: [['pillar', 'ring', 8, 0.7, 1]], hz: [['spark', 'ring', 4, 2.2]], pats: ['sweep', 'waves', 'mines'] },
  b_titan: { n: '용암 거신의 대장간', obs: [['stalag', 'cross', 8, 0.68, 1.3]], hz: [['lava', 'corners', 4, 3.2], ['lava', 'center', 1, 2.2]], pats: ['quake', 'pull', 'firewall', 'leap'] },
  b_dream: { n: '꿈의 거울 정원', obs: [['crystal', 'ring', 7, 0.58, 1], ['startree', 'scatter', 4, 0.8, 1]], hz: [['void', 'scatter', 5, 2]], pats: ['donut', 'waves', 'sweep', 'mines'] },
  b_crabking: { n: '산호 모래톱', obs: [['rock', 'scatter', 7, 0.66, 1.2]], hz: [['tide', 'scatter', 6, 2.6], ['sand', 'corners', 4, 2]], pats: ['leap', 'quake', 'pull'] },
  b_siren: { n: '노래하는 수몰 홀', obs: [['pillar', 'rows', 8, 0.6, 1.1]], hz: [['tide', 'center', 1, 3.4], ['tide', 'ring', 4, 2]], pats: ['waves', 'donut', 'puddle'] },
  b_abyss: { n: '심연의 낭떠러지', obs: [['crystal', 'arc', 5, 0.86, 1.1]], hz: [['void', 'center', 1, 4], ['void', 'scatter', 3, 2]], pats: ['pull', 'sweep', 'puddle'], ring: true },
  b_whale: { n: '고래 뼈 갈비 동굴', obs: [['bone', 'pairs', 10, 0.55, 1.2]], hz: [['tide', 'scatter', 4, 2.4]], pats: ['waves', 'leap', 'firewall'] },
  b_nereus: { n: '해왕의 물길 옥좌', obs: [['pillar', 'corners', 4, 0.5, 1.3], ['pillar', 'arc', 5, 0.85, 1]], hz: [['tide', 'cross', 4, 2.2]], pats: ['firewall', 'donut', 'sweep', 'quake'] },
  b_harpyq: { n: '바람 둥지 꼭대기', obs: [['rock', 'ring', 6, 0.82, 1.1]], hz: [['spark', 'scatter', 4, 2]], pats: ['mines', 'sweep', 'leap'] },
  b_clock: { n: '톱니바퀴 시계탑', obs: [['pillar', 'cross', 12, 0.66, 1]], hz: [['spark', 'corners', 4, 2.4]], pats: ['quake', 'sweep', 'firewall', 'mines'] },
  b_frostd: { n: '오로라 빙하 협곡', obs: [['icerock', 'scatter', 8, 0.68, 1.3]], hz: [['ice', 'scatter', 7, 2.8]], pats: ['waves', 'donut', 'puddle', 'quake'] },
  b_witch: { n: '성운 버섯 실험실', obs: [['crystal', 'ring', 6, 0.5, 1], ['startree', 'corners', 4, 0.82, 1]], hz: [['poison', 'scatter', 4, 2], ['void', 'scatter', 3, 2]], pats: ['mines', 'puddle', 'donut', 'sweep'] },
  b_astra: { n: '창세의 별 제단', obs: [['pillar', 'ring', 8, 0.72, 1.3], ['startree', 'corners', 4, 0.9, 1]], hz: [['holy', 'ring', 4, 2.4]], pats: ['quake', 'sweep', 'pull', 'donut', 'waves', 'mines', 'leap', 'firewall', 'puddle'] },
};
// 새 패턴을 보스 공격 목록에 더함
for (const [b, A] of Object.entries(ARENAS)) if (MOBS[b]) MOBS[b].patterns = [...MOBS[b].patterns, ...A.pats.filter((k) => !MOBS[b].patterns.includes(k))];

module.exports = {
  MASTERY, MASTERY_MAX, HOUSE_PRICE, HBANK_MAX, TOWN_EVENTS, FURN, FMODEL, TREATS, PET_STATS, PET_MAX, petNeed, petStatOf, petBonus, MISSIONS, MISSION, MOB_EXP, CHAPTERS, MAX_LV, CLASS_MAX, MAX_RANK, RANK_LV, SKILL_MAX, STATS, STAT_NAMES, STAT_DESC, expNeed, classNeed,
  MINIGAMES, WSKINS, BASE, CLASSES, SKILLS, ADVANCE, LINES, advOptions, PETS, MOBS, mobStats, ZONES, THEMES, NPCS, QUESTS,
  RARITY, ITEM_BASES, SLOTS, SETS, BOSS_TRAITS, MOUNTS, MEDAL_SHOP, TASK, TIER_NAMES, BONUS_KEYS, BONUS_NAMES, POTIONS, potKey, ENHANCE, SHRINES, EVENTS, STYLE,
  skillPower, rankPower,
  GATHER, MATS, PROFS, PROF_MAX, profNeed, craftOdds, CONS, RECIPES, HAZARDS, ARENAS,
};
