'use strict';
// 별빛 순례자 — 게임 데이터 (클래스·스킬·몬스터·지역·아이템·퀘스트)
// 모두 이 게임을 위해 새로 만든 설정입니다.

// ───────────── 기본 수치 ─────────────
const MAX_LV = 60;
const CLASS_MAX = 10; // 한 랭크의 클래스 레벨 최대
const MAX_RANK = 4;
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
const expNeed = (lv) => Math.round(30 + lv * lv * 4.5);
/** 클래스 경험치: 랭크가 높을수록 많이 필요 */
const classNeed = (rank, clv) => { const eq = 15 * (rank - 1) + clv * 1.5; return Math.round((30 + eq * eq * 4.5) * 0.75); };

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
    S('sw_shout', '도발의 함성', '📣', { kind: 'nova', dmg: 'p', mult: 0.6, radius: 5, sp: 16, cd: 16, taunt: true, buff: { def: 0.3 }, buffDur: 8, color: '#ff9050', desc: '주변 적을 끌어모으고 잠시 방어력이 30% 오릅니다.' }),
  ] },
  mg: { base: 'mg', rank: 1, ...BASE.mg, skills: [
    S('mg_bolt', '에너지 볼트', '🔹', { kind: 'proj', dmg: 'm', mult: 2.3, speed: 17, range: 11, radius: 0.7, sp: 10, cd: 3, explode: 1.6, color: '#88a8ff', desc: '마력 덩어리를 날려 맞은 곳 주변에 피해를 줍니다.' }),
    S('mg_quake', '대지 균열', '🌋', { kind: 'line', dmg: 'm', mult: 2.0, len: 9, width: 2, delay: 0.35, sp: 16, cd: 9, status: { slow: 0.4, dur: 2 }, color: '#d8a060', desc: '앞으로 땅을 갈라 줄지어 선 적을 느리게 만듭니다.' }),
    S('mg_shield', '마나 보호막', '🛡', { kind: 'buff', sp: 18, cd: 20, buff: { shield: 1 }, buffDur: 10, color: '#a0c8ff', desc: '마법 공격력에 비례한 보호막을 둘러 피해를 흡수합니다.' }),
  ] },
  ar: { base: 'ar', rank: 1, ...BASE.ar, skills: [
    S('ar_multi', '연속 사격', '🎯', { kind: 'proj', dmg: 'p', mult: 1.2, speed: 24, range: 12, radius: 0.45, count: 3, burst: 0.12, sp: 10, cd: 4, arrow: true, color: '#fff0b0', desc: '화살 세 발을 빠르게 연속으로 쏩니다.' }),
    S('ar_leg', '다리 쏘기', '🦵', { kind: 'proj', dmg: 'p', mult: 1.6, speed: 24, range: 12, radius: 0.45, pierce: true, status: { slow: 0.55, dur: 3 }, sp: 12, cd: 7, arrow: true, color: '#c0ffa0', desc: '꿰뚫는 화살로 맞은 적을 모두 느리게 만듭니다.' }),
    S('ar_roll', '구르기', '🌀', { kind: 'dash', dist: 5, back: false, mult: 0, sp: 8, cd: 6, color: '#d0ffd0', buff: { spd: 0.35 }, buffDur: 3, desc: '조준한 방향으로 재빨리 구르고 잠시 빨라집니다.' }),
  ] },
  cl: { base: 'cl', rank: 1, ...BASE.cl, skills: [
    S('cl_heal', '치유의 빛', '💖', { kind: 'zone', range: 8, radius: 2.6, dur: 6, tick: 1, heal: 0.6, sp: 18, cd: 12, color: '#90ffb0', desc: '바닥에 빛을 깔아 그 위에 선 동료를 계속 치유합니다.' }),
    S('cl_smite', '신성 타격', '🔆', { kind: 'nova', dmg: 'm', mult: 2.1, radius: 3.4, sp: 14, cd: 6, color: '#fff080', desc: '주변에 신성한 빛을 터뜨립니다.' }),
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
// ── 3·4랭크: 2랭크에서 고른 길을 그대로 이어 올라가는 상위 클래스 ──
// [3랭크 이름, 설명, 스킬 이름 3개], [4랭크 …] — 스킬은 2랭크 스킬을 더 강하게 다듬은 것
const UPGRADES = {
  guardian: [['성기사', '빛의 가호로 동료를 지키는 기사.', ['심판의 방패', '성스러운 맹세', '불굴의 성벽']], ['수호 성자', '무너지지 않는 전설의 수호자.', ['천벌의 방패', '영원의 서약', '금강 성채']]],
  berserker: [['파괴자', '피에 굶주린 전사.', ['피의 회오리', '피의 광기', '대지 붕괴']], ['전쟁의 화신', '전장을 휩쓰는 폭풍.', ['멸살 선풍', '광신의 각성', '천지 개벽']]],
  lancer: [['용기사', '용의 힘을 담은 창의 기사.', ['용아 관통', '용창 투척', '용의 돌격']], ['천룡기사', '하늘을 가르는 창.', ['천룡섬', '천룡창', '천룡 돌파']]],
  dancer: [['검성', '칼끝이 춤추는 검의 명인.', ['천검 폭풍', '그림자 난무', '혈화 베기']], ['검신', '보이지 않는 칼날.', ['만검 폭풍', '무영살', '혈우 난무']]],
  pyro: [['업화술사', '꺼지지 않는 업화를 다루는 마법사.', ['업화구', '화염 폭주', '대유성']], ['화염의 군주', '불꽃 그 자체가 된 대마법사.', ['지옥불 구', '연옥의 불기둥', '종말의 운석']]],
  cryo: [['혹한술사', '모든 것을 얼리는 혹한의 마법사.', ['빙하 창', '절대 영도', '대빙설']], ['빙결의 군주', '영원한 겨울을 부르는 대마법사.', ['영원 빙창', '빙하기', '만년 설풍']]],
  storm: [['뇌격술사', '번개를 부리는 마법사.', ['뇌룡 연쇄', '천둥 낙뢰', '뇌운의 장']], ['뇌제', '하늘의 벼락을 다스리는 대마법사.', ['천뢰 연쇄', '신의 낙뢰', '폭풍의 눈']]],
  necro: [['사령술사', '망자를 이끄는 마법사.', ['해골 기사 소환', '저주 뼈창', '영혼 흡수']], ['죽음의 군주', '죽음을 다스리는 대마법사.', ['망자의 군단', '멸망의 뼈창', '생명 강탈']]],
  sniper: [['명사수', '한 발도 빗나가지 않는 궁수.', ['정밀 저격', '철갑 관통', '치명 표식']], ['신궁', '전설로 불리는 활의 신.', ['일격필살', '천공 관통', '사신의 표식']]],
  trapper: [['함정 장인', '덫으로 전장을 지배하는 사냥꾼.', ['독가시 덫', '화약 덫', '강철 그물']], ['사냥의 지배자', '어떤 짐승도 빠져나가지 못한다.', ['지옥 가시밭', '대폭발 덫', '사냥꾼의 올가미']]],
  falconer: [['매의 주인', '매 무리와 함께 싸우는 사냥꾼.', ['매 무리 부르기', '맹금 급습', '야성 본능']], ['하늘의 왕', '하늘의 모든 새가 따르는 사냥꾼.', ['폭풍 매 떼', '천공 급습', '하늘의 눈']]],
  rainer: [['폭우 사수', '화살을 폭우처럼 쏟아붓는 궁수.', ['폭우 화살', '확산 사격', '질풍 속사']], ['천궁', '하늘을 화살로 뒤덮는 궁수.', ['천벌의 화살비', '만궁 난사', '신속']]],
  priest: [['대사제', '큰 빛으로 동료를 살리는 사제.', ['성광 치유', '대부활', '대성역']], ['빛의 성자', '기적을 일으키는 성자.', ['기적', '영광의 부활', '천상의 성역']]],
  monk: [['권사', '주먹 하나로 바위를 깨는 수도승.', ['백렬권', '기공파', '철갑신공']], ['권성', '하늘을 무너뜨리는 주먹.', ['천붕권', '파천장', '불괴신']]],
  exorcist: [['대퇴마사', '어둠을 몰아내는 퇴마사.', ['대퇴마진', '정화의 업화', '봉인의 부적']], ['파사의 현자', '모든 악을 물리치는 현자.', ['천라퇴마진', '신성한 정화', '만겁 봉인']]],
  oracle: [['대예언자', '운명을 읽는 예언자.', ['대신탁', '운명의 사슬', '대천사의 날개']], ['운명의 주관자', '운명을 다시 쓰는 예언자.', ['천명', '운명 절단', '대천사 강림']]],
};
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
/** 스킬을 한 단계(step 1) / 두 단계(step 2) 강하게 */
function upSkill(o, id, name, step) {
  const k = step === 1 ? 1.6 : 2.3;
  const s = JSON.parse(JSON.stringify(o));
  Object.assign(s, { id, name });
  if (s.mult) s.mult = r2(s.mult * k);
  if (s.radius) s.radius = r1(s.radius * (1 + 0.12 * step));
  if (s.explode) s.explode = r1(s.explode * (1 + 0.12 * step));
  if (s.range) s.range = r1(s.range + step);
  if (s.heal) s.heal = r2(s.heal * k);
  if (s.count) s.count += step;
  if (s.buff) for (const [bk, v] of Object.entries(s.buff)) if (v > 0) s.buff[bk] = bk === 'shield' ? r2(v * k) : r2(v * (1 + 0.25 * step));
  if (s.status && s.status.mark) s.status.mark = r2(s.status.mark * (1 + 0.3 * step));
  s.sp = Math.round(s.sp * (1 + 0.35 * step));
  s.desc = `${o.desc} (「${o.name}」의 ${step === 1 ? '상급' : '궁극'} 기술 · ${s.mult ? `위력 ${Math.round(k * 100)}%` : '효과 강화'})`;
  return s;
}
/** 클래스 계보: 2랭크 → 3랭크 → 4랭크 */
const LINES = {};
for (const [line, ups] of Object.entries(UPGRADES)) {
  const L = CLASSES[line];
  LINES[line] = [line];
  ups.forEach(([name, desc, names], i) => {
    const step = i + 1, id = `${line}${step + 2}`;
    CLASSES[id] = { base: L.base, rank: step + 2, line, name, icon: L.icon, color: L.color, desc,
      skills: L.skills.map((sk, j) => upSkill(sk, `${sk.id}${step + 2}`, names[j], step)) };
    LINES[line].push(id);
  });
  L.line = line;
}
for (const [id, c] of Object.entries(CLASSES)) { c.id = id; if (!c.rank) c.rank = 2; for (const s of c.skills) s.cls = id; }
const SKILLS = {};
for (const c of Object.values(CLASSES)) for (const s of c.skills) SKILLS[s.id] = s;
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

  // ── 보스 ──
  b_shroom: { name: '거대 버섯왕', shape: 'mushroom', color: '#c83838', c2: '#fff0d8', size: 2.6, boss: true, ai: 'melee', spd: 2.0, patterns: ['slam', 'summon', 'rain'], minion: 'shroom', sig: ['spore'], tip: '포자 폭탄이 붙은 동료에게 모여서 피해를 나눠 맞으세요!' },
  b_goblin: { name: '고블린 족장 우르그', shape: 'goblin', color: '#5a9840', c2: '#c84838', size: 2.2, boss: true, ai: 'melee', spd: 2.6, patterns: ['charge', 'barrage', 'slam', 'summon'], minion: 'goblin', sig: ['drums'], tip: '전쟁 북이 울리면 족장이 단단해져요. 둘이 나눠서 양쪽 북을 부수세요!' },
  b_abbot: { name: '타락한 수도원장', shape: 'skeleton', color: '#d8c8a8', c2: '#7a2858', size: 2.2, boss: true, ai: 'caster', spd: 2.2, patterns: ['rain', 'barrage', 'line', 'summon'], minion: 'skeleton', sig: ['brand'], tip: '저주 낙인이 찍히면 서로 멀리 떨어지세요! 겹치면 두 배로 아파요.' },
  b_crystal: { name: '수정 거인', shape: 'golem', color: '#5888c8', c2: '#c0ffff', size: 2.8, boss: true, ai: 'melee', spd: 1.8, patterns: ['slam', 'line', 'barrage', 'charge'], def: 1.6, sig: ['guard'], tip: '수정 갑옷은 앞에서 공격이 막혀요. 한 명이 앞에서 끌고, 다른 한 명이 등 뒤를 노리세요!' },
  b_wyvern: { name: '잿불 와이번', shape: 'dragon', color: '#b83828', c2: '#f8a838', size: 2.6, boss: true, ai: 'caster', spd: 3.0, patterns: ['rain', 'line', 'charge', 'barrage'], fly: true, sig: ['haven'], tip: '불바다! 초록 안전지대는 한 사람만 지켜줘요. 서로 다른 안전지대로!' },
  b_queen: { name: '서리 여왕 엘사리아', shape: 'queen', color: '#d8f0ff', c2: '#4878c8', size: 2.2, boss: true, ai: 'caster', spd: 2.4, patterns: ['rain', 'barrage', 'nova', 'summon', 'line'], minion: 'frostwisp', sig: ['prison'], tip: '얼음 감옥에 갇힌 동료를 빨리 꺼내 주세요! 감옥을 공격하면 깨져요.' },
  b_lord: { name: '그림자 군주 노크타', shape: 'knight', color: '#282030', c2: '#c058ff', size: 2.6, boss: true, ai: 'melee', spd: 2.8, patterns: ['slam', 'rain', 'charge', 'barrage', 'nova', 'summon', 'line'], minion: 'shadowk', sig: ['seals', 'spore', 'brand'], tip: '쌍둥이 봉인은 두 곳 모두 누군가 밟고 있어야 막을 수 있어요!' },
  // 보스 공략 장치 (공격하지 않고 움직이지 않음)
  wdrum: { name: '전쟁 북', shape: 'golem', color: '#8a5a30', c2: '#e04030', size: 1.1, ai: 'none', spd: 0, hp: 1, prop: true },
  iceprison: { name: '얼음 감옥', shape: 'golem', color: '#bfe8ff', c2: '#ffffff', size: 1.0, ai: 'none', spd: 0, hp: 1, prop: true },
};
for (const [id, m] of Object.entries(MOBS)) m.id = id;

/** 몬스터 능력치 (레벨 기준) */
function mobStats(m, lv) {
  const hpMul = (m.hp || 1) * (m.boss ? 28 : 1);
  return {
    hp: Math.round((40 + lv * 14 + lv * lv * 0.9) * hpMul),
    atk: Math.round((6 + lv * 3.2 + lv * lv * 0.05) * (m.boss ? 1.5 : m.atk || 1)),
    def: Math.round(lv * 1.2 * (m.def || 1)),
    exp: Math.round((5 + lv * 2.2 + lv * lv * 0.12) * (m.boss ? 40 : (m.hp || 1))),
    silver: Math.round((3 + lv * 1.5) * (m.boss ? 30 : 1)),
  };
}

// ───────────── 지역 ─────────────
// 0 = 마을. 나머지는 사냥터 (입구는 아래쪽, 보스 제단은 위쪽)
const ZONES = [
  { id: 0, name: '새벽빛 마을', town: true, theme: 'town', size: [44, 40], lv: [1, 1], bgm: 'town',
    desc: '순례자들이 쉬어 가는 작은 마을. 상인과 교관, 별의 석상이 있습니다.' },
  { id: 1, name: '이슬 숲길', theme: 'forest', size: [64, 76], lv: [1, 7], mobs: ['shroom', 'bunny', 'sprout'], boss: 'b_shroom', bossLv: 9 },
  { id: 2, name: '바람 언덕', theme: 'hill', size: [70, 80], lv: [7, 14], mobs: ['wolf', 'turtle', 'goblin'], boss: 'b_goblin', bossLv: 16 },
  { id: 3, name: '잊힌 수도원', theme: 'abbey', size: [66, 80], lv: [14, 22], mobs: ['skeleton', 'wraith', 'gargoyle'], boss: 'b_abbot', bossLv: 24 },
  { id: 4, name: '수정 동굴', theme: 'cave', size: [70, 82], lv: [22, 30], mobs: ['crab', 'bat', 'cgolem'], boss: 'b_crystal', bossLv: 32 },
  { id: 5, name: '잿빛 협곡', theme: 'canyon', size: [72, 84], lv: [30, 39], mobs: ['lizard', 'imp', 'ogre'], boss: 'b_wyvern', bossLv: 41 },
  { id: 6, name: '서리 첨탑', theme: 'snow', size: [72, 84], lv: [39, 48], mobs: ['icewolf', 'yeti', 'frostwisp'], boss: 'b_queen', bossLv: 50 },
  { id: 7, name: '별의 정원', theme: 'star', size: [74, 86], lv: [48, 56], mobs: ['shadowk', 'starsp', 'voidb'], boss: 'b_lord', bossLv: 58 },
];

const THEMES = {
  town: { ground: '#9cc070', ground2: '#b8d488', path: '#d8c09a', fog: '#f4e8d0', sky: '#f8eedc', light: '#fff4e0', prop: ['tree', 'tree', 'bush', 'flower'] },
  forest: { ground: '#7cb058', ground2: '#a0c870', path: '#c8aa78', fog: '#d8ecc8', sky: '#e4f2d8', light: '#fff8e0', prop: ['tree', 'tree', 'pine', 'bush', 'stump', 'flower', 'rock'] },
  hill: { ground: '#b0c068', ground2: '#d0d088', path: '#d8b880', fog: '#f0ecd0', sky: '#f4f0d8', light: '#fff4d0', prop: ['rock', 'rock', 'bush', 'tree', 'fence', 'flower'] },
  abbey: { ground: '#8a9070', ground2: '#a0a488', path: '#b8b0a0', fog: '#c8c8d0', sky: '#d0d0d8', light: '#e8e8ff', prop: ['pillar', 'ruin', 'grave', 'deadtree', 'rock'] },
  cave: { ground: '#4a5068', ground2: '#5a6480', path: '#787890', fog: '#283048', sky: '#202838', light: '#a8c8ff', prop: ['crystal', 'crystal', 'rock', 'stalag', 'rock'] },
  canyon: { ground: '#a86848', ground2: '#c08058', path: '#d8a070', fog: '#e8b088', sky: '#f0c098', light: '#ffd8b0', prop: ['rock', 'rock', 'deadtree', 'lava', 'stalag'] },
  snow: { ground: '#e0e8f0', ground2: '#f4f8fc', path: '#b8c8d8', fog: '#e8f0f8', sky: '#e8f0fa', light: '#f0f8ff', prop: ['snowpine', 'snowpine', 'icerock', 'rock'] },
  star: { ground: '#4a4078', ground2: '#5a5098', path: '#8878b8', fog: '#302858', sky: '#281e48', light: '#d8c8ff', prop: ['startree', 'crystal', 'pillar', 'flower'] },
};

// ───────────── 마을 NPC ─────────────
const NPCS = [
  { id: 'shop', name: '잡화상 마르타', role: 'shop', x: 13, y: 17, look: { hair: '#a85830', cloth: '#d87858', hat: 'scarf' }, line: '어서 와요, 순례자님! 물약이랑 장비 있어요.' },
  { id: 'master', name: '교관 이든', role: 'master', x: 31, y: 17, look: { hair: '#383838', cloth: '#5868a8', hat: 'none' }, line: '클래스 레벨이 다 찼다면 다음 길을 골라 보게.' },
  { id: 'statue', name: '별의 석상', role: 'warp', x: 22, y: 12, statue: true, line: '석상이 은은하게 빛납니다. 가 본 곳으로 순간이동할 수 있습니다.' },
  { id: 'style', name: '의상실 루루', role: 'style', x: 16.5, y: 26.5, look: { hair: '#e88aa8', cloth: '#e07aa0', hat: 'none' }, line: '어머, 멋쟁이 순례자님! 오늘은 어떤 모습으로 바꿔 볼까요?' },
  { id: 'elder', name: '장로 한나', role: 'story', x: 22, y: 26, look: { hair: '#e8e8e8', cloth: '#8a6a48', hat: 'hood' }, line: '하늘의 별들이 하나씩 꺼져 가고 있어요. 북쪽 길 끝에서 그 이유를 찾아 주세요.' },
];

// ───────────── 꾸미기 (의상실) ─────────────
// 겉모습(face)은 클래스별 몸 5가지, 모자·망토는 모든 몸에 씌울 수 있어요. auto = 그 몸의 원래 것
// 꾸미기: 칸마다 물건 { n: 이름, p: 값 (0 = 공짜), r: 1 = 보스·필드 보스에게서만, how: 칭호 얻는 법 }
const it = (n, p, extra) => ({ n, p, ...extra });
const STYLE = {
  faces: 5,
  price: { face: 300, cloth: 150, acc: 100 },
  slots: ['hat', 'head', 'facc', 'back', 'tail', 'cape', 'aura', 'pet', 'title'],
  names: { hat: '모자', head: '머리 장식', facc: '얼굴 장식', back: '등 장식', tail: '꼬리', cape: '망토', aura: '오라', pet: '펫', title: '칭호' },
  icons: { hat: '🎩', head: '🎀', facc: '👓', back: '🪽', tail: '🦊', cape: '🧣', aura: '✨', pet: '🐾', title: '🏷' },
  items: {
    hat: {
      auto: it('기본', 0), none: it('없음', 0),
      knight: it('기사 투구', 200), barb: it('털모자', 200), mage: it('마법사 모자', 200), skel: it('해골 투구', 250), hood: it('어둠 두건', 250), witch: it('뾰족 모자', 250),
      straw: it('밀짚모자', 300), beret: it('베레모', 300), party: it('고깔모자', 250), santa: it('겨울 방울모자', 400), pirate: it('선장 모자', 500),
      frog: it('개구리 모자', 600), shroom: it('버섯 모자', 600), chef: it('요리사 모자', 400), tophat: it('신사 모자', 700), bunnyhood: it('토끼 후드', 800),
      catcap: it('고양이 모자', 800), cloud: it('구름 모자', 1200, { r: 1 }), starhat: it('별빛 마법모', 1500, { r: 1 }),
    },
    head: {
      none: it('없음', 0), cat: it('고양이 귀', 400), bunny: it('토끼 귀', 400), fox: it('여우 귀', 450), bear: it('곰 귀', 400), ribbon: it('큰 리본', 350),
      flower: it('꽃 화관', 500), sprout: it('새싹', 250), antenna: it('더듬이', 300), horns: it('꼬마 뿔', 500), headphone: it('헤드폰', 600), pin: it('별 머리핀', 300),
      halo: it('천사 고리', 2000, { r: 1 }), crown: it('작은 왕관', 2500, { r: 1 }), flamecrown: it('불꽃 왕관', 3000, { r: 1 }),
    },
    facc: {
      none: it('없음', 0), glasses: it('동그란 안경', 250), shades: it('선글라스', 400), blush: it('발그레 볼', 150), patch: it('안대', 300), mustache: it('콧수염', 200),
      heart: it('하트 안경', 500), star: it('별 스티커', 200), mask: it('여우 가면', 700), mono: it('외알 안경', 600, { r: 1 }),
    },
    back: {
      none: it('없음', 0), bag: it('모험 가방', 300), angel: it('천사 날개', 1500), bat: it('박쥐 날개', 1200), fairy: it('요정 날개', 1200), butterfly: it('나비 날개', 1000),
      balloon: it('하트 풍선', 600), shell: it('거북 등껍질', 500), dragon: it('용의 날개', 3000, { r: 1 }), starwing: it('별빛 날개', 4000, { r: 1 }), crystal: it('수정 날개', 3500, { r: 1 }),
    },
    tail: {
      none: it('없음', 0), cat: it('고양이 꼬리', 350), fox: it('여우 꼬리', 500), bunny: it('토끼 꼬리', 250), devil: it('악마 꼬리', 600), dragon: it('용 꼬리', 1800, { r: 1 }), nine: it('구미호 꼬리', 4000, { r: 1 }),
    },
    cape: { auto: it('기본', 0), none: it('없음', 0), knight: it('기사 망토', 200), barb: it('털 망토', 200), mage: it('마법사 망토', 200), rogue: it('여행자 망토', 200), dark: it('해진 망토', 300) },
    aura: {
      none: it('없음', 0), sparkle: it('반짝이', 800), heart: it('하트', 1000), petal: it('꽃잎', 1000), snow: it('눈송이', 1000), leaf: it('나뭇잎', 800), note: it('음표', 1000),
      bubble: it('비눗방울', 900), flame: it('불꽃', 2500, { r: 1 }), star: it('별가루', 3000, { r: 1 }), void: it('어둠 소용돌이', 3500, { r: 1 }),
    },
    pet: {
      none: it('없음', 0), shroom: it('버섯이', 800), bunny: it('판다', 1000), sprout: it('선인장', 800), wolf: it('아기 사슴', 1000), turtle: it('나무 정령', 900), hawk: it('짹짹이', 900),
      bat: it('꼬마 박쥐', 1000), crab: it('꽃게', 900), goblin: it('꼬마 도깨비', 1200), wraith: it('꼬마 유령', 1500), lizard: it('아기 용', 4000, { r: 1 }), yeti: it('아기 설인', 3000, { r: 1 }),
      starsp: it('별 해골', 3500, { r: 1 }), voidb: it('꼬마 문어', 3500, { r: 1 }), imp: it('꼬마 악마', 3000, { r: 1 }),
    },
    title: {
      none: it('없음', 0), pilgrim: it('새내기 순례자', 0), b_shroom: it('버섯 사냥꾼', -1, { how: '거대 버섯왕 처치' }), b_goblin: it('족장의 천적', -1, { how: '고블린 족장 처치' }),
      b_abbot: it('수도원 정화자', -1, { how: '타락한 수도원장 처치' }), b_crystal: it('수정 부수는 자', -1, { how: '수정 거인 처치' }), b_wyvern: it('하늘을 꺾은 자', -1, { how: '잿불 와이번 처치' }),
      b_queen: it('서리를 녹인 자', -1, { how: '서리 여왕 처치' }), b_lord: it('별을 되찾은 영웅', -1, { how: '그림자 군주 처치' }), hunter: it('필드 보스 사냥꾼', -1, { how: '필드 보스 3마리 처치' }),
      duo: it('환상의 짝꿍', -1, { how: '친구와 함께 보스 5번 처치' }), lv30: it('숙련된 모험가', -1, { how: '레벨 30 달성' }), lv60: it('전설의 순례자', -1, { how: '레벨 60 달성' }),
      rich: it('반짝이는 부자', -1, { how: '실버 50,000 모으기' }), fashion: it('패션 리더', -1, { how: '꾸미기 25개 모으기' }), slayer: it('천 마리 사냥꾼', -1, { how: '몬스터 1,000마리 처치' }),
    },
  },
  accColors: ['#ffffff', '#ffd0e0', '#ff7aa8', '#e84848', '#ffa040', '#ffe060', '#90e070', '#40c0a0', '#60b8ff', '#5870e8', '#a070f0', '#5a4038', '#303040'],
  emotes: ['👋', '😊', '😂', '😍', '😢', '😮', '😡', '👍', '🎉', '💤', '❓', '❗', '💖', '🙏'],
};

// ───────────── 퀘스트 ─────────────
const QUEST_TEXT = {
  1: ['숲을 어지럽히는 버섯깨비들', '이슬 숲길의 몬스터가 갑자기 사나워졌어요. 숲을 정리해 주세요.', '숲 깊은 곳의 거대 버섯왕', '숲의 주인 버섯왕이 검은 별빛에 물들었어요. 제단에서 쓰러뜨려 주세요.'],
  2: ['언덕 위의 고블린 무리', '바람 언덕을 지나는 순례자들이 습격당하고 있어요.', '족장 우르그', '고블린을 이끄는 족장을 물리쳐 길을 여세요.'],
  3: ['잠들지 못한 수도병', '버려진 수도원에서 해골들이 일어났습니다.', '타락한 수도원장', '수도원장이 꺼진 별의 힘으로 죽은 자들을 부리고 있어요.'],
  4: ['반짝이는 위협', '수정 동굴의 생물들이 검게 물들고 있어요.', '수정 거인', '동굴 가장 깊은 곳의 거인을 잠재우세요.'],
  5: ['불타는 협곡', '협곡의 불꽃 새끼용과 임프를 몰아내세요.', '잿불 와이번', '협곡 하늘을 지배하는 와이번을 쓰러뜨리세요.'],
  6: ['얼어붙은 길', '서리 첨탑으로 가는 길을 막는 짐승들을 처치하세요.', '서리 여왕 엘사리아', '여왕은 마지막 별을 얼음 속에 가두었어요.'],
  7: ['그림자의 정원', '별의 정원이 그림자로 뒤덮였습니다.', '그림자 군주 노크타', '모든 별을 삼키려는 군주를 막아 주세요. 마지막 싸움입니다!'],
};
const QUESTS = [];
for (let z = 1; z <= 7; z++) {
  const t = QUEST_TEXT[z];
  QUESTS.push({ id: `q${z}a`, zone: z, type: 'kill', n: 14 + z * 3, title: t[0], text: t[1], exp: Math.round(expNeed(ZONES[z].lv[0] + 2) * 0.6), silver: 150 * z });
  QUESTS.push({ id: `q${z}b`, zone: z, type: 'boss', n: 1, title: t[2], text: t[3], exp: Math.round(expNeed(ZONES[z].bossLv) * 1.2), silver: 600 * z, unlock: z + 1, item: true });
}

// ───────────── 아이템 ─────────────
const RARITY = [
  { id: 0, name: '일반', color: '#e8e8e8', mult: 1, bonus: 0 },
  { id: 1, name: '고급', color: '#68d868', mult: 1.12, bonus: 1 },
  { id: 2, name: '희귀', color: '#58a8ff', mult: 1.25, bonus: 2 },
  { id: 3, name: '영웅', color: '#c878ff', mult: 1.42, bonus: 3 },
  { id: 4, name: '전설', color: '#ffb030', mult: 1.65, bonus: 4 },
];
const ITEM_BASES = {
  sword: { slot: 'weapon', name: '검', icon: '🗡', patk: 1.0, matk: 0.2 },
  staff: { slot: 'weapon', name: '지팡이', icon: '🪄', patk: 0.2, matk: 1.05 },
  bow: { slot: 'weapon', name: '활', icon: '🏹', patk: 0.95, matk: 0.1, crit: 3 },
  mace: { slot: 'weapon', name: '메이스', icon: '🔨', patk: 0.65, matk: 0.75 },
  armor: { slot: 'armor', name: '갑옷', icon: '🥋', def: 1, mdef: 0.6 },
  robe: { slot: 'armor', name: '로브', icon: '👘', def: 0.55, mdef: 1.1 },
  ring: { slot: 'acc', name: '반지', icon: '💍' },
  amulet: { slot: 'acc', name: '목걸이', icon: '📿' },
};
const TIER_NAMES = ['견습', '여행자의', '숙련된', '기사의', '수정', '잿불', '서리', '별빛'];
const BONUS_KEYS = ['str', 'con', 'int', 'spr', 'dex', 'hp', 'crit'];
const BONUS_NAMES = { str: '힘', con: '체력', int: '지능', spr: '정신', dex: '민첩', hp: '최대 HP', crit: '치명타', patk: '물리 공격', matk: '마법 공격', def: '방어', mdef: '마법 방어' };

const POTIONS = {
  hp: { name: 'HP 물약', icon: '❤️', price: 25, heal: 0.35, desc: '최대 HP의 35%(+α)를 회복합니다.' },
  sp: { name: 'SP 물약', icon: '💙', price: 30, heal: 0.4, desc: '최대 SP의 40%(+α)를 회복합니다.' },
};

module.exports = {
  MAX_LV, CLASS_MAX, MAX_RANK, SKILL_MAX, STATS, STAT_NAMES, STAT_DESC, expNeed, classNeed,
  BASE, CLASSES, SKILLS, ADVANCE, LINES, advOptions, PETS, MOBS, mobStats, ZONES, THEMES, NPCS, QUESTS,
  RARITY, ITEM_BASES, TIER_NAMES, BONUS_KEYS, BONUS_NAMES, POTIONS, STYLE,
};
