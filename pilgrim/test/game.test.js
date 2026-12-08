'use strict';
// 별빛 순례자 — 규칙 엔진 테스트 (node --test)
const test = require('node:test');
const assert = require('node:assert');
const D = require('../server/game/data');
const { MAPS } = require('../server/game/maps');
const { World, newChar, makeItem, calcStats } = require('../server/game/game');

const run = (w, sec) => { for (let i = 0; i < sec * 20; i++) { w.tick(); w.flush(); } };
function setup(base = 'sw', opts = {}) {
  const w = new World();
  const p = w.addPlayer('a', newChar({ id: 'ca', name: 'A', base }));
  if (opts.bot) w.addPlayer('b', newChar({ id: 'cb', name: 'B', base: 'cl' }), { bot: true, leader: 'a' });
  return { w, p };
}

test('데이터: 모든 클래스에 스킬 6개, 전직 경로가 올바르다', () => {
  for (const [b, adv] of Object.entries(D.ADVANCE)) {
    assert.ok(D.CLASSES[b] && D.CLASSES[b].rank === 1);
    assert.strictEqual(adv.length, 4);
    for (const id of adv) { assert.strictEqual(D.CLASSES[id].base, b); assert.strictEqual(D.CLASSES[id].skills.length, 6); }
  }
  for (const c of Object.values(D.CLASSES)) assert.ok(c.skills.length >= 6, c.id);
  {
  }
  for (const s of Object.values(D.SKILLS)) assert.ok(s.kind && s.name && s.desc, s.id);
  for (const z of D.ZONES) if (!z.town) { for (const m of z.mobs) assert.ok(D.MOBS[m], m); assert.ok(D.MOBS[z.boss].boss); }
  assert.strictEqual(D.QUESTS.length, 59);
  assert.ok(D.MAX_LV >= 100 && D.expNeed(60) > 30 + 60 * 60 * 4.5 * 1.5, '2장: 레벨이 더 진득하게');
});

test('지도: 입구·출구·석상 자리가 막혀 있지 않다', () => {
  const w = new World();
  for (const m of MAPS) {
    const z = w.zone(m.id);
    for (const pt of m.portals) assert.ok(!w.blockedAt(z, pt.x, pt.y - (pt.id === 'next' ? -2 : 2), 0.45), `${m.name} ${pt.id}`);
    const [sx, sy] = m.arrive.start;
    assert.ok(!w.blockedAt(z, sx, sy, 0.45), `${m.name} 도착 자리`);
    if (m.warp) assert.ok(!w.blockedAt(z, m.warp.x, m.warp.y + 2, 0.45), `${m.name} 석상 앞`);
  }
});

test('새 캐릭터: 첫 스킬을 배운 채, 장비를 낀 채로 시작', () => {
  for (const b of Object.keys(D.BASE)) {
    const c = newChar({ id: 'x', name: 'x', base: b });
    assert.strictEqual(c.hotbar[0], D.CLASSES[b].skills[0].id);
    assert.ok(c.equip.weapon && c.equip.armor);
    const S = calcStats(c);
    assert.ok(S.mhp > 100 && S.msp > 50);
  }
});

test('사냥: 몬스터를 잡으면 경험치·실버·퀘스트가 오른다 (같은 지역 동료도)', () => {
  const { w, p } = setup('sw', { bot: true });
  w.travel(p, 1, 'start');
  run(w, 0.2);
  const z = w.zone(1);
  const m = z.mobs.find((x) => x.team !== 'ally');
  const bot = w.player('b');
  const before = { exp: p.char.exp, silver: p.char.silver, bexp: bot.char.exp };
  w.damage(z, m, { flat: 99999, src: 'a', team: 'ally' });
  assert.ok(p.char.exp > before.exp);
  assert.ok(p.char.silver > before.silver);
  assert.ok(bot.char.exp > before.bexp, '동료도 경험치');
  assert.strictEqual(p.char.qprog, 1);
});

test('레벨업 · 스탯 · 스킬 · 전직', () => {
  const { w, p } = setup('mg');
  const z = w.zone(0);
  w.gainExp(p, 200000, z);
  assert.ok(p.char.lv > 20);
  assert.strictEqual(p.char.classes[0].lv, D.CLASS_MAX);
  assert.ok(p.char.statPts > 0);
  assert.strictEqual(w.command('a', { t: 'stat', s: 'int', n: 3 }), null);
  assert.strictEqual(p.char.alloc.int, 3);
  assert.strictEqual(w.command('a', { t: 'skillUp', id: 'mg_quake' }), null);
  assert.strictEqual(p.char.skills.mg_quake, 2, '처음부터 배운 스킬 + 1');
  assert.ok(p.char.hotbar.includes('mg_quake'));
  // 교관에게서 멀면 전직 불가
  assert.match(w.command('a', { t: 'advance', cls: 'pyro' }), /교관/);
  const npc = D.NPCS.find((n) => n.role === 'master');
  p.x = npc.x; p.y = npc.y + 1.5;
  assert.match(w.command('a', { t: 'advance', cls: 'sniper' }) || 'x', /x/); // 다른 계열은 무시
  assert.strictEqual(p.char.classes.length, 1);
  assert.strictEqual(w.command('a', { t: 'advance', cls: 'pyro' }), null);
  assert.strictEqual(p.char.classes[1].id, 'pyro');
  assert.ok(p.char.skillPts.all >= 2, '전직하면 포인트 +2');
  assert.ok(p.char.classes[1].lv > 1, '전직 전에 모은 클래스 경험치가 넘어감');
  assert.ok(D.CLASSES.pyro.skills.every((s) => p.char.skills[s.id] >= 1), '전직하면 스킬 3개를 모두 배움');
});

test('모든 스킬을 실제로 써도 오류가 없고, 범위 공격은 몬스터를 맞힌다', () => {
  for (const id of Object.keys(D.SKILLS)) {
    const { w, p } = setup(D.CLASSES[D.SKILLS[id].cls].base, { bot: true });
    p.char.skills[id] = 3;
    w.travel(p, 2, 'start');
    const z = w.zone(2);
    const m = w.spawnMob(z, 'wolf', 8, p.x, p.y - 3);
    const t = w.player('b'); t.hp = 10; t.x = p.x + 1; t.y = p.y;
    if (D.SKILLS[id].kind === 'revive') { t.hp = 0; t.dead = true; }
    p.sp = 9999;
    const r = w.useSkill(p, id, m.x, m.y);
    assert.ok(r === null, `${id}: ${r}`);
    run(w, 3);
    const sk = D.SKILLS[id];
    if (sk.mult && ['arc', 'nova', 'circle', 'line', 'proj', 'chain', 'blink', 'zone'].includes(sk.kind)) assert.ok(m.hp < m.mhp || !z.mobs.includes(m), `${id} 가 맞히지 못함`);
    if (sk.kind === 'revive') assert.ok(!t.dead, '부활');
  }
});

test('보스: 제단에 들어가면 깨어나 패턴(경고 장판)을 쓰고, 쓰러뜨리면 다음 지역이 열린다', () => {
  const { w, p } = setup('sw');
  w.travel(p, 1, 'start');
  run(w, 4); // 보스 등장
  const z = w.zone(1);
  assert.ok(z.boss, '보스 등장');
  p.char.quest = 1; // 보스 퀘스트
  p.S.mhp = p.hp = 1e7;
  p.x = z.map.arena.x; p.y = z.map.arena.y + 5;
  let warned = false;
  for (let i = 0; i < 20 * 20; i++) { w.tick(); if (z.warns.length) warned = true; w.flush(); }
  assert.ok(z.boss.engaged, '보스가 깨어남');
  assert.ok(warned, '경고 장판');
  w.damage(z, z.boss, { flat: 1e9, src: 'a', team: 'ally' });
  assert.ok(!z.boss);
  assert.strictEqual(p.char.maxZone, 2);
  assert.strictEqual(p.char.quest, 2);
  assert.ok(z.drops.length >= 3, '보상');
});

test('쓰러짐 · 동료가 일으키기 · 다시 일어나기', () => {
  const { w, p } = setup('sw', { bot: true });
  const b = w.player('b');
  w.travel(p, 1, 'start');
  run(w, 0.5);
  const z = w.zone(1);
  w.damage(z, p, { flat: 1e9, src: 0, team: 'mob' });
  assert.ok(p.dead);
  // AI 동료가 와서 일으켜 줌
  for (let i = 0; i < 20 * 20 && p.dead; i++) { w.tick(); w.flush(); }
  assert.ok(!p.dead, 'AI 동료가 일으켜 줌');
  w.damage(z, p, { flat: 1e9, src: 0, team: 'mob' });
  w.removePlayer('b'); void b;
  run(w, 3.1);
  assert.strictEqual(w.command('a', { t: 'respawn' }), null);
  assert.ok(!p.dead && p.hp > 0);
});

test('장비 · 상점 · 물약', () => {
  const { w, p } = setup('ar');
  const it = makeItem(1, 3, 'bow');
  assert.ok(it.s.patk > 0 && Object.keys(it.s).length >= 4);
  p.char.inv.push(it);
  const atk = p.S.patk;
  assert.strictEqual(w.command('a', { t: 'equip', uid: it.uid }), null);
  assert.ok(p.S.patk > atk);
  assert.ok(p.char.inv.some((x) => x.base === 'bow'), '원래 무기는 가방으로');
  // 상점 (가까이 가야 함)
  assert.match(w.command('a', { t: 'buy', pot: 'hp', n: 2 }), /상인/);
  const shop = D.NPCS.find((n) => n.role === 'shop');
  p.x = shop.x + 1.5; p.y = shop.y;
  const silver = p.char.silver, pots = p.char.pots.hp;
  assert.strictEqual(w.command('a', { t: 'buy', pot: 'hp', n: 2 }), null);
  assert.strictEqual(p.char.pots.hp, pots + 2);
  assert.strictEqual(p.char.silver, silver - 50);
  p.hp = 10;
  assert.strictEqual(w.command('a', { t: 'potion', k: 'hp' }), null);
  assert.ok(p.hp > 10);
  assert.match(w.command('a', { t: 'potion', k: 'hp' }), /대기/);
});

test('차원문: 잠긴 지역은 못 가고, 열리면 갈 수 있다', () => {
  const { w, p } = setup('sw');
  const town = MAPS[0];
  const pt = town.portals[0];
  p.x = pt.x; p.y = pt.y + 1;
  assert.strictEqual(w.command('a', { t: 'portal', id: 'next' }), null);
  assert.strictEqual(p.zone, 1);
  const nx = MAPS[1].portals.find((x) => x.id === 'next');
  p.x = nx.x; p.y = nx.y + 1;
  assert.match(w.command('a', { t: 'portal', id: 'next' }), /보스/);
  p.char.maxZone = 2;
  assert.strictEqual(w.command('a', { t: 'portal', id: 'next' }), null);
  assert.strictEqual(p.zone, 2);
});

test('긴 시간 돌려도 멈추지 않는다 (AI 동료와 사냥)', () => {
  const { w, p } = setup('mg', { bot: true });
  w.travel(p, 1, 'start');
  p.S.mhp = p.hp = 1e6;
  for (let i = 0; i < 20 * 60; i++) {
    const z = w.zone(p.zone);
    const m = w.nearestFoe(z, 'ally', p.x, p.y, 30);
    if (m) w.input('a', { mx: Math.sign(m.x - p.x) * 0.7, my: Math.sign(m.y - p.y) * 0.7, ax: m.x, ay: m.y, atk: true });
    if (i % 40 === 0) w.useSkill(p, 'mg_bolt', m ? m.x : p.x, m ? m.y : p.y - 3);
    w.tick();
    const v = w.view('a');
    assert.ok(JSON.stringify(v).length < 60000);
    w.flush();
  }
  assert.ok(p.char.kills > 0, '처치 ' + p.char.kills);
});

test('구르기: 앞으로 빠르게 이동하고, 잠깐 피해를 받지 않으며, 재사용 대기가 있다', () => {
  const { w, p } = setup('sw');
  w.travel(p, 1, 'start');
  run(w, 0.2);
  const z = w.zone(1);
  const x0 = p.x, y0 = p.y;
  assert.strictEqual(w.command('a', { t: 'dodge', a: -Math.PI / 2 }), null);
  const hp = p.hp;
  w.damage(z, p, { atk: 500, mult: 1, src: 0, team: 'mob' });
  assert.strictEqual(p.hp, hp, '구르는 동안 무적');
  run(w, 0.5);
  assert.ok(Math.hypot(p.x - x0, p.y - y0) > 2.5, '구르기로 이동');
  const x1 = p.x, y1 = p.y;
  w.command('a', { t: 'dodge', a: Math.PI / 2 }); // 대기 중이라 무시
  run(w, 0.4);
  assert.ok(Math.hypot(p.x - x1, p.y - y1) < 0.5, '재사용 대기 중엔 못 구름');
  w.damage(z, p, { atk: 500, mult: 1, src: 0, team: 'mob' });
  assert.ok(p.hp < hp, '구르기가 끝나면 다시 맞음');
});

test('의상실: 새 꾸미기는 루루 곁에서 사고, 가진 것은 어디서나 공짜로 바꿔 입는다', () => {
  const { w, p } = setup('sw');
  const I = D.STYLE.items;
  p.char.silver = 5000;
  assert.match(w.command('a', { t: 'restyle', look: { hat: 'mage' } }), /루루/);
  const n = D.NPCS.find((x) => x.role === 'style');
  p.x = n.x; p.y = n.y + 1.5;
  assert.match(w.command('a', { t: 'restyle', look: { hat: 'auto', cape: 'auto', face: 0 } }), /바뀐 곳/);
  assert.match(w.command('a', { t: 'restyle', look: { hat: '없는모자' } }), /없는/);
  assert.match(w.command('a', { t: 'restyle', look: { back: 'starwing' } }), /보스/, '보물은 살 수 없음');
  assert.match(w.command('a', { t: 'restyle', look: { title: 'b_lord' } }), /칭호/);
  assert.strictEqual(w.command('a', { t: 'restyle', look: { hat: 'mage', cape: 'none', face: 2, head: 'cat', back: 'angel', pet: 'shroom', aura: 'heart', acc: '#ff7aa8' } }), null);
  assert.deepStrictEqual([p.char.look.hat, p.char.look.cape, p.char.look.face, p.char.look.head, p.char.look.pet], ['mage', 'none', 2, 'cat', 'shroom']);
  assert.strictEqual(p.char.silver, 5000 - I.hat.mage.p - D.STYLE.price.face - I.head.cat.p - I.back.angel.p - I.pet.shroom.p - I.aura.heart.p - D.STYLE.price.acc);
  // 멀리 가도 가진 것은 공짜로 바꿔 입음
  p.x = 40; p.y = 40;
  const s0 = p.char.silver;
  assert.strictEqual(w.command('a', { t: 'restyle', look: { head: 'none', back: 'none', pet: 'none' } }), null);
  assert.strictEqual(w.command('a', { t: 'restyle', look: { head: 'cat', back: 'angel', pet: 'shroom' } }), null);
  assert.strictEqual(p.char.silver, s0);
  assert.match(w.command('a', { t: 'restyle', look: { head: 'bunny' } }), /루루/);
  assert.strictEqual(w.view('a').ps[0].look.pet, 'shroom');
  assert.deepStrictEqual(w.view('a').ps[0].eq.length, 4);
  assert.ok(w.sheet(p).owned.includes('back:angel'));
});

test('꾸미기: 보스 보물·칭호를 얻고, 감정 표현이 보인다', () => {
  const { w, p } = setup('sw');
  w.travel(p, 1, 'start');
  const z = w.zone(1), A = z.map.arena;
  const boss = w.spawnMob(z, 'b_shroom', 9, A.x, A.y); z.boss = boss;
  p.x = A.x; p.y = A.y + 2;
  const r = Math.random; Math.random = () => 0.01;
  try { w.damage(z, boss, { flat: 1e9, src: 'a', team: 'ally' }); } finally { Math.random = r; }
  const own = p.char.owned;
  assert.ok(own.some((x) => { const [sl, k] = x.split(':'); return D.STYLE.items[sl][k].r; }), '보스 보물');
  assert.ok(own.includes('title:b_shroom'), '보스 칭호');
  assert.strictEqual(w.command('a', { t: 'restyle', look: { title: 'b_shroom' } }), null);
  w.command('a', { t: 'emote', e: 3 });
  assert.ok(z.fx.some((f) => f.k === 'emote' && f.e === D.STYLE.emotes[3]), '감정 표현');
  p.char.lv = 30; w.checkTitles(p);
  assert.ok(p.char.owned.includes('title:lv30'));
});

test('교환: 둘 다 확인하면 아이템·실버를 맞바꾸고, 바뀌면 확인이 풀린다', () => {
  const w = new World();
  const a = w.addPlayer('a', newChar({ id: 'ca', name: 'A', base: 'sw' }));
  const b = w.addPlayer('b', newChar({ id: 'cb', name: 'B', base: 'mg' }));
  const ia = makeItem(2, 2, 'sword'), ib = makeItem(2, 3, 'staff');
  a.char.inv.push(ia); b.char.inv.push(ib);
  a.char.silver = 500; b.char.silver = 100;
  assert.strictEqual(w.command('a', { t: 'trade', act: 'open', to: 'b' }), null);
  assert.match(w.command('b', { t: 'trade', act: 'open', to: 'a' }), /이미/);
  w.command('a', { t: 'trade', act: 'add', uid: ia.uid });
  w.command('b', { t: 'trade', act: 'add', uid: ib.uid });
  w.command('a', { t: 'trade', act: 'silver', n: 200 });
  assert.match(w.command('a', { t: 'trade', act: 'add', uid: 'nope' }), /가방/);
  w.command('a', { t: 'trade', act: 'ok' });
  w.command('b', { t: 'trade', act: 'silver', n: 50 }); // 바뀜 → 확인 풀림
  assert.strictEqual(w.sheet(a).trade.myOk, false);
  assert.strictEqual(w.sheet(b).trade.theirs[0].uid, ia.uid);
  w.command('a', { t: 'trade', act: 'ok' });
  w.command('b', { t: 'trade', act: 'ok' });
  assert.ok(a.char.inv.includes(ib) && !a.char.inv.includes(ia));
  assert.ok(b.char.inv.includes(ia) && !b.char.inv.includes(ib));
  assert.strictEqual(a.char.silver, 500 - 200 + 50);
  assert.strictEqual(b.char.silver, 100 + 200 - 50);
  assert.strictEqual(w.sheet(a).trade, null);
  // 나가면 취소
  w.command('a', { t: 'trade', act: 'open', to: 'b' });
  w.removePlayer('b');
  assert.strictEqual(w.tradeOf('a'), null);
});

test('전직 계보: 2랭크에서 고른 길로 3·4랭크까지 이어서 올라간다', () => {
  const { w, p } = setup('mg');
  p.char.lv = 60;
  const npc = D.NPCS.find((n) => n.role === 'master');
  p.x = npc.x; p.y = npc.y + 1.5;
  const up = (cls) => { p.char.classes[p.char.classes.length - 1].lv = D.CLASS_MAX; return w.command('a', { t: 'advance', cls }); };
  assert.deepStrictEqual(D.advOptions(p.char), ['pyro', 'cryo', 'storm', 'necro']);
  assert.strictEqual(up('pyro'), null);
  assert.deepStrictEqual(D.advOptions(p.char), ['pyro3']);
  assert.strictEqual(up('cryo'), null); // 다른 원소는 무시
  assert.strictEqual(p.char.classes.length, 2);
  assert.strictEqual(up('pyro3'), null);
  assert.strictEqual(up('pyro4'), null);
  assert.deepStrictEqual(p.char.classes.map((c) => D.CLASSES[c.id].name), ['마법사', '화염술사', '업화술사', '화염의 군주']);
  assert.match(up('pyro5'), /레벨 95/, '5랭크는 레벨이 높아야');
  p.char.lv = 150;
  assert.strictEqual(up('pyro5'), null);
  assert.strictEqual(up('pyro6'), null);
  assert.deepStrictEqual(D.advOptions(p.char), []);
  // 6랭크 스킬은 4랭크보다 훨씬 셈
  assert.ok(D.CLASSES.pyro6.skills[0].mult > D.CLASSES.pyro4.skills[0].mult * 1.8);
  for (const line of Object.values(D.LINES)) assert.strictEqual(line.length, 5);
  // 3·4랭크 스킬은 이름도 종류도 2랭크와 다른 새 스킬
  const names = new Set(), all = Object.values(D.SKILLS);
  for (const sk of all) { assert.ok(!names.has(sk.name), `이름 중복: ${sk.name}`); names.add(sk.name); }
  for (const line of Object.values(D.LINES)) {
    const kinds = new Set(line.flatMap((id) => D.CLASSES[id].skills.map((x) => x.kind)));
    assert.ok(kinds.size >= 4, `${line[0]} 계열 스킬 종류가 다양함`);
    assert.ok(line.slice(1).some((id) => D.CLASSES[id].skills.some((x) => x.combo)), `${line[0]} 계열에 연속기`);
  }
  assert.ok(D.CLASSES.pyro4.skills.every((sk) => p.char.skills[sk.id] >= 1));
});

test('연속기: 같은 스킬을 다시 누르면 2·3단계가 이어지고, 기본 공격 3타는 더 세다', () => {
  const { w, p } = setup('sw');
  w.travel(p, 1, 'start');
  const z = w.zone(1);
  z.mobs = [];
  const m = w.spawnMob(z, 'shroom', 3, p.x + 1.5, p.y); m.mhp = m.hp = 1e7; m.atkCd = 1e9;
  p.sp = p.S.msp = 999;
  assert.strictEqual(w.command('a', { t: 'skill', id: 'sw_cleave', x: m.x, y: m.y }), null);
  assert.ok(p.combo && p.combo.stage === 1);
  assert.strictEqual(w.view('a').me.cb.st, 2);
  run(w, 0.4);
  const h1 = m.hp;
  assert.strictEqual(w.command('a', { t: 'skill', id: 'sw_cleave', x: m.x, y: m.y }), null, '쿨타임 중이어도 2단계');
  run(w, 0.4);
  assert.ok(m.hp < h1);
  w.command('a', { t: 'skill', id: 'sw_cleave', x: m.x, y: m.y });
  assert.ok(!p.combo, '3단계로 끝');
  assert.ok(w.view('a').me.hc >= 3, '연속 타격 수');
  // 창이 닫히면 다시 처음부터 (쿨타임 중이라 안 나감)
  run(w, 2);
  w.command('a', { t: 'skill', id: 'sw_cleave', x: m.x, y: m.y });
  assert.ok(!p.combo);
  // 새 스킬 종류들이 오류 없이 나감
  p.char.skills = {}; for (const id of ['py4_meteors', 'bk4_cyclone', 'tp4_field', 'tp3_hook', 'py3_trail', 'ln4_break', 'pr4_miracle', 'pr3_revive', 'bk3_thirst']) p.char.skills[id] = 1;
  for (const id of Object.keys(p.char.skills)) { p.cds = {}; p.lock = 0; p.sp = 999; assert.strictEqual(w.useSkill(p, id, m.x, m.y), null, id); run(w, 0.3); }
  run(w, 3);
  assert.ok(m.hp < h1);
});

test('보스 던전: 문으로 들어가고 나오며, 사냥터 쪽과 벽으로 막혀 있다', () => {
  const { w, p } = setup('sw', { bot: true });
  w.travel(p, 1, 'start');
  run(w, 0.3);
  const z = w.zone(1), m = z.map;
  assert.ok(w.blockedAt(z, m.w / 2, m.wallY, 0.45), '벽');
  const gate = m.portals.find((x) => x.id === 'boss');
  p.x = gate.x; p.y = gate.y + 1;
  assert.strictEqual(w.command('a', { t: 'portal', id: 'boss' }), null);
  assert.ok(p.y < m.wallY, '보스 방 안');
  run(w, 0.5);
  assert.ok(w.player('b').y < m.wallY, 'AI 동료도 따라옴');
  const out = m.portals.find((x) => x.id === 'leave');
  p.x = out.x; p.y = out.y - 1;
  assert.strictEqual(w.command('a', { t: 'portal', id: 'leave' }), null);
  assert.ok(p.y > m.wallY, '사냥터로 나옴');
});

for (const zid of [1, 2, 3, 4]) test(`보스 던전 (${zid}장 지역): 방마다 몬스터 · 퍼즐을 풀어야 문이 열리고, 보스를 잡은 뒤 다시 들어오면 처음부터`, () => {
  const { w, p } = setup('sw');
  w.travel(p, zid, 'start');
  run(w, 0.2);
  const z = w.zone(zid), m = z.map, DG = m.dungeon;
  assert.ok(DG.rooms.length >= 3 && DG.doors.length === DG.rooms.length);
  p.S.mhp = p.hp = 1e12;
  const gate = m.portals.find((x) => x.id === 'boss');
  p.x = gate.x; p.y = gate.y + 1;
  w.command('a', { t: 'portal', id: 'boss' });
  assert.ok(p.x < DG.rooms[0].x1, '첫 방에서 시작');
  // 닫힌 문은 지나갈 수 없음
  assert.ok(w.blockedAt(z, DG.doors[0].x, DG.midY, 0.45), '닫힌 문');
  const clearMobs = (rm) => { for (const mm of z.mobs.filter((x) => x.dgRoom === rm.id)) w.damage(z, mm, { flat: 1e13, src: 'a', team: 'ally' }); };
  const solve = (rm) => {
    const st = z.dg.pz[rm.id];
    if (rm.pz === 'plates') for (const q of rm.parts) { p.x = q.x; p.y = q.y; run(w, 0.1); }
    else if (rm.pz === 'torch') for (const q of rm.parts) { p.x = q.x; p.y = q.y + 1; w.command('a', { t: 'act', id: q.id }); }
    else if (rm.pz === 'order') { run(w, 6); for (const j of st.seq) { const q = rm.parts[j]; p.x = q.x; p.y = q.y + 1; w.command('a', { t: 'act', id: q.id }); } }
    else { // 룬: 가능한 레버 조합을 찾아 당김
      for (let mask = 0; mask < 16; mask++) { const on = st.on.slice(); for (let j = 0; j < 4; j++) if (mask >> j & 1) for (const k of [j - 1, j, j + 1]) if (k >= 0 && k < 4) on[k] = !on[k]; if (on.every(Boolean)) { for (let j = 0; j < 4; j++) if (mask >> j & 1) { const q = rm.parts.find((x) => x.lever === j); p.x = q.x; p.y = q.y + 1; w.command('a', { t: 'act', id: q.id }); } break; } }
    }
    run(w, 0.1);
  };
  DG.rooms.forEach((rm, i) => {
    p.x = (rm.x0 + rm.x1) / 2; p.y = DG.midY; run(w, 0.2);
    if (rm.kind === 'puzzle') solve(rm);
    else { assert.ok(z.mobs.some((x) => x.dgRoom === rm.id), '방에 몬스터가 나옴'); if (rm.guard) assert.ok(z.mobs.some((x) => x.dgRoom === rm.id && x.elite), '문지기'); clearMobs(rm); run(w, 0.2); }
    assert.ok(z.dg.open['d' + i], `문 ${i} 열림`);
    assert.ok(!w.blockedAt(z, DG.doors[i].x, DG.midY, 0.45));
  });
  // 한 번 잡은 방 몬스터는 다시 안 나옴
  p.x = (DG.rooms[0].x0 + DG.rooms[0].x1) / 2; run(w, 1);
  assert.ok(!z.mobs.some((x) => x.dgRoom === DG.rooms[0].id));
  assert.ok(w.view('a').dg.c.length === DG.rooms.length);
  // 보스 잡기
  p.x = m.arena.x - m.arena.r - 1; p.y = m.arena.y; z.bossAt = w.time; run(w, 1);
  assert.ok(z.boss, '보스 등장');
  w.damage(z, z.boss, { flat: 1e15, src: 'a', team: 'ally' });
  run(w, 0.1);
  assert.ok(z.dg.done);
  // 나갔다 다시 들어오면 처음부터
  const out = m.portals.find((x) => x.id === 'leave2');
  p.x = out.x; p.y = out.y; w.command('a', { t: 'portal', id: 'leave2' });
  assert.ok(p.y > m.wallY);
  p.x = gate.x; p.y = gate.y + 1; w.command('a', { t: 'portal', id: 'boss' });
  assert.ok(!z.dg.done && !z.dg.open.d0, '던전 초기화');
  run(w, 0.3);
  assert.ok(z.mobs.some((x) => x.dgRoom === DG.rooms[0].id), '첫 방 몬스터가 다시');
});

test('필드 보스: 때가 되면 나타나고, 쓰러뜨리면 좋은 장비를 떨어뜨린다', () => {
  const { w, p } = setup('sw');
  w.travel(p, 1, 'start');
  p.S.mhp = p.hp = 1e9; p.x = 3; p.y = 3; // 멀리 피해 있음
  const z = w.zone(1);
  run(w, 100);
  assert.ok(z.fb, '필드 보스 등장');
  assert.ok(w.view('a').fb && w.view('a').ms.some((x) => x[13] === 1));
  const fb = z.fb, before = z.drops.length;
  w.damage(z, fb, { flat: 1e12, src: 'a', team: 'ally' });
  const items = z.drops.slice(before).filter((d) => d.item);
  assert.ok(items.length >= 3 && items.every((d) => d.item.rarity >= 2), '희귀 이상 장비');
  run(w, 0.1);
  assert.ok(!z.fb && w.view('a').fbIn > 200, '다음 필드 보스까지 대기');
});

// ───────── 보스 협동 공략 패턴 ─────────
function bossRoom(zid, opts = {}) {
  const w = new World();
  const a = w.addPlayer('a', newChar({ id: 'ca', name: 'A', base: 'sw' }));
  const b = opts.bot ? w.addPlayer('b', newChar({ id: 'cb', name: 'B', base: 'sw' }), { bot: true, leader: 'a' }) : w.addPlayer('b', newChar({ id: 'cb', name: 'B', base: 'sw' }));
  for (const p of [a, b]) { w.travel(p, zid, 'start'); p.S.mhp = p.hp = 1e6; p.S.def = p.S.mdef = 0; }
  const z = w.zone(zid), A = z.map.arena;
  z.mobs = []; z.bossAt = 0; z.hzOff = !opts.hz; z.noPhase = !opts.phase;
  const boss = w.spawnMob(z, z.def.boss, z.def.bossLv, A.x, A.y);
  z.boss = boss; boss.engaged = true; boss.nextPat = 1e9; boss.atkCd = 1e9;
  a.x = A.x + 3; a.y = A.y + 3; b.x = A.x - 3; b.y = A.y + 3;
  return { w, z, A, a, b, boss };
}
const lost = (p) => 1e6 - p.hp;

test('보스 패턴: 포자 폭탄은 모여서 맞으면 나눠 맞는다', () => {
  const { w, z, a, b, boss } = bossRoom(1);
  w.bossSig(z, boss, a, 'spore');
  const mk = z.warns.find((x) => x.fol); assert.ok(mk, '사람을 따라다니는 표식');
  const tg = w.player(mk.fol), other = tg === a ? b : a;
  other.x = tg.x + 0.5; other.y = tg.y; // 함께 맞기
  boss.target = null;
  for (let i = 0; i < 4.3 * 20; i++) { other.x = tg.x + 0.5; other.y = tg.y; w.tick(); w.flush(); }
  const shared = lost(tg);
  assert.ok(shared > 0 && lost(other) > 0, '둘 다 나눠 맞음');
  // 혼자 맞으면 훨씬 아픔
  const r2 = bossRoom(1); r2.w.bossSig(r2.z, r2.boss, r2.a, 'spore');
  const t2 = r2.w.player(r2.z.warns.find((x) => x.fol).fol), o2 = t2 === r2.a ? r2.b : r2.a;
  o2.x = t2.x + 12; o2.y = t2.y;
  for (let i = 0; i < 4.3 * 20; i++) { o2.x = t2.x + 12; o2.y = t2.y; r2.w.tick(); r2.w.flush(); }
  assert.ok(lost(t2) > shared * 1.6, `혼자 ${lost(t2)} > 함께 ${shared}`);
  assert.strictEqual(lost(o2), 0);
});

test('보스 패턴: 전쟁 북이 있으면 단단하고, 둘 다 부수면 휘청인다', () => {
  const { w, z, a, boss } = bossRoom(2);
  w.bossSig(z, boss, a, 'drums');
  const drums = z.mobs.filter((x) => x.drumOf === boss.id);
  assert.strictEqual(drums.length, 2);
  assert.ok(drums[0].x < boss.x && drums[1].x > boss.x, '양쪽에 하나씩');
  const hp0 = boss.hp; w.damage(z, boss, { atk: 1000, mult: 1, type: 'p', src: 'a', team: 'ally' }); const guarded = hp0 - boss.hp;
  for (const d of drums) w.damage(z, d, { flat: 1e9, src: 'a', team: 'ally' });
  assert.ok(!boss.guard && boss.status.stunUntil > w.time, '방어 풀림 + 기절');
  const hp1 = boss.hp; w.damage(z, boss, { atk: 1000, mult: 1, type: 'p', src: 'a', team: 'ally' });
  assert.ok(hp1 - boss.hp > guarded * 3, '북을 부수면 훨씬 잘 들어감');
});

test('보스 패턴: 수정 갑옷은 앞을 막고 등 뒤가 약하다', () => {
  const { w, z, a, b, boss } = bossRoom(4);
  w.bossSig(z, boss, a, 'guard');
  boss.f = 0; a.x = boss.x + 2; a.y = boss.y; b.x = boss.x - 2; b.y = boss.y;
  const h0 = boss.hp; w.damage(z, boss, { atk: 1000, mult: 1, type: 'p', src: 'a', team: 'ally' });
  const front = h0 - boss.hp, h1 = boss.hp; w.damage(z, boss, { atk: 1000, mult: 1, type: 'p', src: 'b', team: 'ally' });
  assert.ok(h1 - boss.hp > front * 6, '등 뒤가 훨씬 아픔');
  assert.ok(w.view('a').boss.g === 'f' && w.view('a').ms.find((x) => x[0] === boss.id)[8] & 128);
});

test('보스 패턴: 얼음 감옥은 동료가 부숴서 꺼내 준다', () => {
  const { w, z, a, boss } = bossRoom(6);
  boss.target = a.id;
  w.bossSig(z, boss, a, 'prison');
  const pr = z.mobs.find((x) => x.prisonOf); assert.ok(pr);
  const q = w.player(pr.prisonOf);
  assert.ok(w.stunned(q), '갇힌 사람은 못 움직임');
  w.damage(z, pr, { flat: 1e9, src: 'a', team: 'ally' });
  assert.ok(!w.stunned(q), '풀려남');
  run(w, 7);
  assert.ok(lost(q) < q.S.mhp * 0.3, '제때 구하면 큰 피해 없음');
});

test('보스 패턴: 쌍둥이 봉인은 둘이 동시에 밟아야 막는다', () => {
  const { w, z, a, b, boss } = bossRoom(7);
  w.bossSig(z, boss, a, 'seals');
  const [s1, s2] = z.mech.spots;
  for (let i = 0; i < 6.2 * 20; i++) { a.x = s1[0]; a.y = s1[1]; b.x = s2[0]; b.y = s2[1]; w.tick(); w.flush(); }
  assert.ok(boss.status.stunUntil > w.time - 1, '막아 내면 군주가 비틀거림');
  const r = bossRoom(7); r.w.bossSig(r.z, r.boss, r.a, 'seals');
  const [t1] = r.z.mech.spots;
  for (let i = 0; i < 6.2 * 20; i++) { r.a.x = t1[0]; r.a.y = t1[1]; r.b.x = t1[0]; r.b.y = t1[1]; r.w.tick(); r.w.flush(); }
  assert.ok(lost(r.a) > 0, '한쪽만 밟으면 모두 피해');
});

test('보스 패턴: AI 동료도 공략에 맞춰 움직인다', () => {
  const { w, z, a, b, boss } = bossRoom(3, { bot: true });
  boss.pcd = {}; boss.sigNext = 0; boss.engagedAt = -99;
  a.x = b.x = z.map.arena.x; a.y = b.y = z.map.arena.y + 4;
  w.bossSig(z, boss, a, 'brand');
  run(w, 2.5);
  assert.ok(dist2(a, b) > 4, `흩어짐 ${dist2(a, b)}`);
  // 보스는 일정 간격으로 고유 패턴을 쓴다
  const r = bossRoom(5); r.boss.nextPat = 0; r.boss.engagedAt = -99;
  r.w.bossPattern(r.z, r.boss, r.a);
  assert.ok(r.z.mech && ['haven', 'beam'].includes(r.z.mech.k), r.z.mech && r.z.mech.k);
});

test('보스 새 공략: 기둥 뒤 숨기 · 운석 함께 막기 · 구슬 · 사슬 · 십자/회전 탄막', () => {
  // 광선: 기둥 뒤에 숨은 사람만 무사
  let r = bossRoom(4);
  r.w.bossSig(r.z, r.boss, r.a, 'beam');
  const pl = r.z.mobs.find((x) => x.pillarOf);
  assert.ok(pl, '기둥이 생김');
  const ang = Math.atan2(pl.y - r.boss.y, pl.x - r.boss.x);
  r.a.x = pl.x + Math.cos(ang) * 1.6; r.a.y = pl.y + Math.sin(ang) * 1.6;
  r.b.x = r.boss.x - Math.cos(ang) * 4; r.b.y = r.boss.y - Math.sin(ang) * 4;
  r.w.damage(r.z, pl, { flat: 999999, src: 'a', team: 'ally' });
  assert.ok(r.z.mobs.includes(pl), '기둥은 부서지지 않음');
  for (let i = 0; i < 5.2 * 20; i++) { r.a.x = pl.x + Math.cos(ang) * 1.6; r.a.y = pl.y + Math.sin(ang) * 1.6; r.w.tick(); r.w.flush(); }
  assert.strictEqual(lost(r.a), 0, '숨은 사람은 안전');
  assert.ok(lost(r.b) > 0, '안 숨은 사람은 맞음');
  // 운석: 둘 다 모이면 보스가 휘청
  r = bossRoom(2);
  r.w.bossSig(r.z, r.boss, r.a, 'meteor');
  const [mx, my] = r.z.mech.spots[0];
  for (const p of [r.a, r.b]) { p.x = mx; p.y = my; }
  run(r.w, 5.3);
  assert.ok(r.boss.status.stunUntil > r.w.time, '함께 막으면 보스가 기절');
  // 구슬: 그냥 두면 보스가 회복
  r = bossRoom(1);
  r.boss.hp = r.boss.mhp * 0.5;
  r.w.bossSig(r.z, r.boss, r.a, 'orbs');
  assert.ok(r.z.mobs.filter((x) => x.orbOf).length >= 3);
  run(r.w, 14);
  assert.ok(r.boss.hp > r.boss.mhp * 0.55, '구슬이 닿아 회복');
  // 사슬: 멀리 떨어지면 아픔
  r = bossRoom(3);
  r.w.bossSig(r.z, r.boss, r.a, 'tether');
  r.a.x = r.z.map.arena.x - 8; r.b.x = r.z.map.arena.x + 8;
  let hurtA = 0, hurtB = 0;
  for (let i = 0; i < 60; i++) { r.w.tick(); r.w.flush(); hurtA = Math.max(hurtA, lost(r.a)); hurtB = Math.max(hurtB, lost(r.b)); }
  assert.ok(hurtA > 0 && hurtB > 0, '사슬이 끊어져 둘 다 아픔');
  // 새 탄막 패턴이 오류 없이 돈다
  r = bossRoom(5);
  for (const k of ['cross', 'spiral']) { D.MOBS[r.boss.k].patterns.splice(0, 99, k); r.boss.pcd = {}; r.boss.sigNext = 1e9; r.w.bossPattern(r.z, r.boss, r.a); run(r.w, 3); }
});
function dist2(p, q) { return Math.hypot(p.x - q.x, p.y - q.y); }

test('2장: 1장을 끝낸 캐릭터는 달빛 항구·안개 늪으로 갈 수 있다', () => {
  const w = new World();
  const c = newChar({ id: 'c2', name: 'C', base: 'mg' });
  c.lv = 60; c.quest = D.QUESTS.findIndex((q) => q.id === 'q7b') + 1; c.maxZone = 7; c.cleared = true;
  const p = w.addPlayer('a', c);
  assert.strictEqual(c.maxZone, 9);
  assert.strictEqual(D.QUESTS[c.quest].zone, 9);
  // 별의 정원 → 달빛 항구
  const nx = MAPS[7].portals.find((x) => x.id === 'next');
  w.place(p, 7, nx.x, nx.y + 1);
  assert.strictEqual(w.command('a', { t: 'portal', id: 'next' }), null);
  assert.strictEqual(p.zone, 8);
  assert.ok(MAPS[8].town);
  // 항구에도 상인·의상실·교관·석상이 있음
  for (const role of ['shop', 'style', 'master', 'warp']) { const n = D.NPCS.find((x) => x.z === 8 && x.role === role); w.place(p, 8, n.x, n.y + 1.5); assert.ok(w.nearNpc(p, role), role); }
  const shop = D.NPCS.find((x) => x.z === 8 && x.role === 'shop'); w.place(p, 8, shop.x, shop.y + 1.5);
  c.silver = 99999;
  assert.match(w.command('a', { t: 'buy', pot: 'hp', n: 1 }), /팔지 않는/); // 항구에서는 달빛 물약만
  assert.strictEqual(w.command('a', { t: 'buy', pot: 'hp2', n: 2 }), null);
  p.hp = 10; p.potCd = 0;
  assert.strictEqual(w.command('a', { t: 'potion', k: 'hp' }), null);
  assert.strictEqual(c.pots.hp2, 1, '좋은 물약부터 씀');
  // 항구 → 안개 늪, 그리고 늪 → 항구로 돌아오기
  const n2 = MAPS[8].portals.find((x) => x.id === 'next');
  w.place(p, 8, n2.x, n2.y + 1);
  assert.strictEqual(w.command('a', { t: 'portal', id: 'next' }), null);
  assert.strictEqual(p.zone, 9);
  const back = MAPS[9].portals.find((x) => x.id === 'back');
  w.place(p, 9, back.x, back.y - 1);
  assert.strictEqual(w.command('a', { t: 'portal', id: 'back' }), null);
  assert.strictEqual(p.zone, 8);
  // 2장 장비 등급
  const it = makeItem(13, 2, 'staff');
  assert.match(it.name, /꿈결/);
  // 2장 지역 몬스터·보스가 돌아간다
  w.place(p, 13, MAPS[13].arrive.start[0], MAPS[13].arrive.start[1]);
  run(w, 3);
});

test('즐길거리: 보물상자·제단·별조각·강화·상점·이벤트', () => {
  const { w, p } = setup('sw');
  const c = p.char; c.lv = 20; c.maxZone = 3;
  w.travel(p, 2, 'start');
  const z = w.zone(2), m = z.map;
  // 별조각 광맥
  const nd = m.nodes[0]; p.x = nd.x; p.y = nd.y + 1;
  assert.strictEqual(w.command('a', { t: 'act', id: nd.id }), null);
  assert.ok(c.shards > 0);
  assert.match(w.command('a', { t: 'act', id: nd.id }), /아직/);
  // 제단 축복
  if (m.shrines.length) { const sh = m.shrines[0]; p.x = sh.x; p.y = sh.y + 1; w.command('a', { t: 'act', id: sh.id }); assert.ok(p.buffs.some((b) => b.id === 'shrine')); }
  // 보물상자 (미믹이 아니면 실버)
  const s0 = c.silver, ch = m.chests[0]; p.x = ch.x; p.y = ch.y + 1;
  w.command('a', { t: 'act', id: ch.id });
  assert.ok(c.silver > s0 || z.mobs.some((x) => x.treasure));
  // 상점: 희귀 이상 장비를 팔고, 산 물건은 목록에서 빠짐
  w.travel(p, 0, 'start');
  const shop = D.NPCS.find((x) => x.z === 0 && x.role === 'shop'); p.x = shop.x; p.y = shop.y + 1.5;
  const list = w.shopStockCached(p);
  assert.ok(list.length >= 8 && list.every((it) => it.rarity >= 2));
  c.silver = 1e7;
  const first = list[0];
  assert.strictEqual(w.command('a', { t: 'buy', uid: first.uid }), null);
  assert.ok(c.inv.some((it) => it.uid === first.uid));
  assert.ok(!w.shopStockCached(p).some((it) => it.uid === first.uid));
  // 강화: 별조각과 실버로 +1 (1·2단계는 반드시 성공)
  c.shards = 100;
  const it = c.inv.find((x) => x.uid === first.uid), before = it.s.patk || it.s.def || 0;
  assert.strictEqual(w.command('a', { t: 'enhance', uid: it.uid }), null);
  assert.strictEqual(it.en, 1);
  assert.match(it.name, /^\+1 /);
  assert.ok((it.s.patk || it.s.def || 0) >= before);
  // 이벤트: 시간이 되면 열리고, 성공하면 이벤트 코인
  w.travel(p, 2, 'start');
  w.evAt = 0; w.eventTick();
  const z2 = w.zone(2);
  assert.ok(z2.ev, '이벤트 시작');
  z2.ev.prog = z2.ev.need; w.eventZoneTick(z2);
  assert.ok(c.evc > 0 && !z2.ev);
  // 이벤트 꾸미기는 코인으로 의상실에서
  const st = D.NPCS.find((x) => x.z === 0 && x.role === 'style');
  w.travel(p, 0, 'start'); p.x = st.x; p.y = st.y + 1.5;
  c.evc = 5;
  assert.match(w.command('a', { t: 'restyle', look: { hat: 'evcrown' } }), /코인/);
  c.evc = 100;
  assert.strictEqual(w.command('a', { t: 'restyle', look: { hat: 'evcrown' } }), null);
  assert.strictEqual(c.evc, 80);
  // 황금 토끼는 도망쳐요
  w.travel(p, 2, 'start');
  const zz = w.zone(2); zz.ev = null; w.evAt = 0;
  const gb = w.spawnMob(zz, 'goldbun', 10, p.x + 2, p.y);
  const d0 = Math.hypot(gb.x - p.x, gb.y - p.y);
  run(w, 2);
  assert.ok(Math.hypot(gb.x - p.x, gb.y - p.y) > d0);
});

test('채집 · 제작: 들판에서 캐고, 마을에서 기술을 배워 만들고, 먹고, 주문서로 강화한다', () => {
  const { w, p } = setup('sw');
  const c = p.char; c.lv = 10; c.maxZone = 2;
  w.travel(p, 1, 'start');
  const z = w.zone(1), m = z.map;
  // 채집터는 양옆 들판에 있고 몬스터 무리와 멀다
  assert.ok(m.gathers.length >= 10);
  for (const g of m.gathers) { assert.ok(g.x < m.meadow[0] || g.x > m.meadow[1]); for (const s of m.spawns) assert.ok(Math.hypot(s.x - g.x, s.y - g.y) >= 12); }
  const herb = m.gathers.find((g) => g.k === 'herb' && !g.rare);
  // 희귀 채집물은 숙련도가 모자라면 못 캔다
  const rare = m.gathers.find((g) => g.rare && g.need > 1);
  p.x = rare.x; p.y = rare.y + 1;
  assert.match(w.command('a', { t: 'gather', id: rare.id }), /숙련도/);
  p.x = herb.x; p.y = herb.y + 1;
  assert.strictEqual(w.command('a', { t: 'gather', id: herb.id }), null);
  assert.ok(p.gather);
  run(w, 3);
  assert.ok(!p.gather && c.mats.herb_z1 >= 1, '이 지역의 약초를 캤다');
  assert.ok(c.glv.herb > 0, '숙련 경험이 쌓였다');
  assert.match(w.command('a', { t: 'gather', id: herb.id }) || '', /자라는/);
  // 숙련도가 채집터보다 한참 높으면 훨씬 빨리 캔다
  const herb2 = m.gathers.find((g) => g.k === 'herb' && !g.rare && g.id !== herb.id);
  const slow = (() => { p.x = herb2.x; p.y = herb2.y + 1; w.command('a', { t: 'gather', id: herb2.id }); const d = p.gather.dur; p.gather = null; return d; })();
  const saveG = c.glv.herb; c.glv.herb = 2 * 21 * 21;
  p.x = herb2.x; p.y = herb2.y + 1; w.command('a', { t: 'gather', id: herb2.id });
  assert.ok(p.gather.dur < slow * 0.5, `숙련도 차이가 크면 빨리 캔다 (${p.gather.dur} < ${slow})`);
  p.gather = null; c.glv.herb = saveG;
  // 움직이면 멈춤
  const ore = m.gathers.find((g) => g.k === 'ore'); p.x = ore.x; p.y = ore.y + 1;
  w.command('a', { t: 'gather', id: ore.id }); p.x += 2; run(w, 0.2);
  assert.ok(!p.gather);
  // 마을에서 배우기 (둘까지)
  assert.match(w.command('a', { t: 'learnProf', k: 'cook' }), /마을/);
  w.travel(p, 0, 'start');
  for (const k of ['cook', 'scroll']) assert.strictEqual(w.command('a', { t: 'learnProf', k }), null);
  assert.match(w.command('a', { t: 'learnProf', k: 'alch' }), /둘까지/);
  // 요리 → 먹기 → 버프
  c.mats = { fish1: 10, herb1: 10, ess1: 10, wood1: 5 };
  assert.match(w.command('a', { t: 'craft', id: 'c_atk1' }), /작업대/);
  const bench = D.NPCS.find((x) => x.z === 0 && x.role === 'craft'); p.x = bench.x + 1.5; p.y = bench.y;
  assert.match(w.command('a', { t: 'craft', id: 'c_atk2' }), /레벨/);
  assert.strictEqual(w.command('a', { t: 'craft', id: 'c_atk1', n: 2 }), null);
  assert.strictEqual(c.cons.food_atk1, 4);
  assert.strictEqual(c.mats.fish1, 6);
  assert.ok(c.profs.cook.exp > 0);
  const atk0 = w.stat(p, 'patk');
  w.command('a', { t: 'useCons', id: 'food_atk1' });
  assert.ok(w.stat(p, 'patk') > atk0);
  // 강화 주문서: 별조각 없이 반드시 성공
  w.command('a', { t: 'craft', id: 'r_enh1' });
  assert.strictEqual(c.cons.escroll1, 1);
  const shop = D.NPCS.find((x) => x.z === 0 && x.role === 'shop'); p.x = shop.x; p.y = shop.y + 1.5;
  c.silver = 1e6; c.shards = 0;
  const wep = c.equip.weapon;
  assert.strictEqual(w.command('a', { t: 'enhance', uid: wep.uid, scroll: 'escroll1' }), null);
  assert.strictEqual(wep.en, 1);
  assert.ok(!c.cons.escroll1);
  // 대장장이: 희귀 이상 장비
  p.x = bench.x + 1.5; p.y = bench.y;
  w.command('a', { t: 'forgetProf', k: 'cook' }); w.command('a', { t: 'learnProf', k: 'smith' });
  Object.assign(c.mats, { ore1: 10, wood1: 5, ess1: 5 });
  const n0 = c.inv.length;
  assert.strictEqual(w.command('a', { t: 'craft', id: 's_wep1' }), null);
  assert.strictEqual(c.inv.length, n0 + 1);
  assert.ok(c.inv[c.inv.length - 1].rarity >= 2 && c.inv[c.inv.length - 1].slot === 'weapon');
  // 지역 재료도 "그 장의 같은 종류 아무거나"로 쓰이고, 희귀는 2개 몫
  c.mats = { ore_z1: 2, ore_z2r: 2, wood_z3: 2, ess1: 2 };
  assert.strictEqual(w.command('a', { t: 'craft', id: 's_wep1' }), null);
  assert.ok(!c.mats.ore_z1 && !c.mats.ore_z2r && !c.mats.wood_z3, '보통부터 쓰고 희귀로 채움');
  // 대장장이 레벨이 높으면 더 높은 등급: Lv.15부터 영웅 이상만, 전설도 나옴
  assert.strictEqual(D.craftOdds(5).leg, 0); assert.ok(D.craftOdds(10).leg > 0); assert.strictEqual(D.craftOdds(15).min, 3);
  assert.ok(D.craftOdds(20).hero + D.craftOdds(20).leg > 0.99 && D.craftOdds(20).q > D.craftOdds(1).q);
  c.profs.smith.lv = 20; const rs = [];
  for (let i = 0; i < 40; i++) { c.mats = { ore1: 6, wood1: 2, ess1: 2 }; c.silver = 1e6; c.inv.length = 0; assert.strictEqual(w.command('a', { t: 'craft', id: 's_wep1' }), null); rs.push(c.inv[0].rarity); }
  assert.ok(rs.every((r) => r >= 3), '영웅 이상만'); assert.ok(rs.some((r) => r === 4), '전설도 나옴');
});

test('지역마다 채집물이 다르고, 물이 있는 곳에서만 물가에서 낚시를 한다. 숙련도가 오르면 깊은 곳도 캔다', () => {
  const { MAPS, inWater } = require('../server/game/maps');
  const names = new Set();
  for (const z of D.ZONES.filter((q) => !q.town && q.gather)) {
    const m = MAPS[z.id];
    const mats = new Set(m.gathers.map((g) => g.mat));
    for (const k of mats) { assert.strictEqual(D.MATS[k].zone, z.id); names.add(D.MATS[k].name); }
    const fish = m.gathers.filter((g) => g.k === 'fish');
    if (!z.water) assert.strictEqual(fish.length, 0, `${z.name}: 물이 없으면 낚시터도 없음`);
    else {
      assert.ok(fish.length >= 6, `${z.name}: 물가 낚시터`);
      for (const f of fish) { assert.ok(!inWater(m.water, f.x, f.y, 0.2)); assert.ok(inWater(m.water, f.x + Math.cos(f.f) * 1.6, f.y + Math.sin(f.f) * 1.6), '물 쪽을 봄'); }
    }
    for (const g of m.gathers.filter((q) => q.k !== 'fish')) assert.ok(!inWater(m.water, g.x, g.y, 0.5));
  }
  assert.ok(names.size > 150, '지역마다 이름이 다른 채집물');
  // 물에는 못 들어감 (투사체는 지나감)
  const { w, p } = setup('sw');
  const z = w.zone(1), m = z.map;
  assert.ok(m.water && m.water.k);
  const f = m.gathers.find((g) => g.k === 'fish');
  const wx = f.x + Math.cos(f.f) * 2, wy = f.y + Math.sin(f.f) * 2;
  assert.ok(w.blockedAt(z, wx, wy, 0.45));
  assert.ok(!w.blockedAt(z, wx, wy, 0.05));
  // 숙련도: 깊은 지역 채집물은 경험을 더 줌
  const c = p.char; c.glv = {};
  c.glv.ore = 2 * 46 * 46; // Lv.47
  const deep = MAPS[25].gathers.find((g) => g.k === 'ore' && g.rare);
  assert.ok(deep.need <= 47);
  c.maxZone = 25; w.travel(p, 25, 'start');
  p.x = deep.x; p.y = deep.y + 1;
  assert.strictEqual(w.command('a', { t: 'gather', id: deep.id }), null);
  run(w, 4);
  assert.ok(c.mats[deep.mat] >= 1 && c.glv.ore > 2 * 46 * 46 + 20);
});

test('순한 몬스터는 먼저 때리기 전엔 덤비지 않고, 선공 몬스터는 다가온다. 채집 중엔 노리지 않는다', () => {
  const { w, p } = setup('sw');
  p.char.maxZone = 2;
  w.travel(p, 1, 'start');
  const z = w.zone(1);
  for (const x of z.mobs) w.kill(z, x);
  const pas = w.spawnMob(z, 'shroom', 3, p.x + 3, p.y);
  run(w, 2);
  assert.ok(!pas.target, '버섯깨비는 가만히');
  const agg = w.spawnMob(z, 'sprout', 3, p.x - 3, p.y);
  run(w, 1);
  assert.strictEqual(agg.target, p.id, '선인장은 덤빔');
  // 때리면 반격
  w.damage(z, pas, { dmg: 1, src: p, type: 'p' });
  run(w, 1);
  assert.strictEqual(pas.target, p.id);
  assert.ok(D.MOBS.sprout && !D.MOBS.sprout.passive && D.MOBS.shroom.passive);
});

test('캐릭터 만들기: 성별 · 머리 모양 · 머리색 · 눈 색', () => {
  const c = newChar({ id: 'x', name: 'X', base: 'mg', look: { sex: 'f', hs: 'twin', hc: '#ff8ab0', ec: '#40a060' } });
  assert.strictEqual(c.look.sex, 'f'); assert.strictEqual(c.look.hair, 'twin'); assert.strictEqual(c.look.hc, '#ff8ab0'); assert.strictEqual(c.look.ec, '#40a060');
  assert.ok(c.owned.includes('hair:twin'));
  const m = newChar({ id: 'y', name: 'Y', base: 'sw', look: { hs: 'long', hc: 'javascript:' } });
  assert.strictEqual(m.look.sex, 'm'); assert.strictEqual(m.look.hair, 'none'); assert.ok(!m.look.hc);
});

test('각성 연속기: 전직하면 이전 랭크 스킬에 연속 단계가 붙고, 상위 랭크 스킬은 더 세다', () => {
  const { w, p } = setup('mg');
  const s0 = D.SKILLS.mg_quake;
  assert.ok(!w.comboOf(p.char, s0));
  w.debugClass(p, 'pyro3');
  const cb = w.comboOf(p.char, s0);
  assert.strictEqual(cb.length, 2, '3랭크면 1랭크 스킬에 각성 2단계');
  assert.ok(/각성/.test(cb[0].name));
  for (const line of Object.values(D.LINES)) for (let i = 1; i < line.length; i++) assert.ok(D.rankPower(line[i]) >= D.rankPower(line[i - 1]) * 1.25, `${line[i]} 가 더 셈`);
});

test('장비 부위 일곱 칸 · 보스 세트 장비 (전설 다음 등급) · 세트 효과', () => {
  const { w, p } = setup('sw');
  const c = p.char;
  assert.deepStrictEqual(Object.keys(c.equip).sort(), Object.keys(D.SLOTS).sort());
  for (const b of ['helm', 'gloves', 'boots']) { const it = makeItem(3, 2, b); assert.ok(Object.keys(it.s).length >= 3, b); assert.ok(D.SLOTS[it.slot]); }
  assert.strictEqual(makeItem(3, 1, 'amulet').slot, 'neck');
  // 세트: 보스마다 정해진 부위, 8번째에는 반드시
  c.lv = 60; c.inv = [];
  for (let i = 0; i < 8; i++) w.setDrop(p, 3);
  const piece = c.inv.find((x) => x.set === 'pilgrim');
  assert.ok(piece && piece.slot === 'feet' && piece.rarity === 5);
  // 다섯 부위 다 입으면 세트 효과
  const spd0 = w.moveSpeed(p), atk0 = w.stat(p, 'patk');
  for (const zid of [3, 4, 5, 6, 7]) for (let i = 0; i < 8; i++) w.setDrop(p, zid);
  for (const it of c.inv.filter((x) => x.set === 'pilgrim')) { it.lv = 1; w.command('a', { t: 'equip', uid: it.uid }); }
  assert.strictEqual(p.S.sets.pilgrim, 5);
  assert.ok(w.moveSpeed(p) > spd0 * 1.07, '2세트: 이동 속도');
  assert.ok(w.stat(p, 'patk') > atk0, '3세트: 공격력');
  assert.ok(w.buffSum(p, 'cdr') >= 0.08, '5세트: 재사용 대기 감소');
  // 옛 저장: 장신구 칸의 목걸이 → 목걸이 칸
  const old = newChar('old', 'mg'); delete old.equip.neck; delete old.equip.head; old.equip.acc = makeItem(2, 1, 'amulet'); old.equip.acc.slot = 'acc';
  w.addPlayer('o', old);
  assert.ok(old.equip.neck && old.equip.neck.base === 'amulet' && !old.equip.acc && 'head' in old.equip);
});

test('보스 특성: 보스마다 다른 성질 (재생 · 껍질 · 보호막 · 원소 순환 · 치유 저주 · 중력)', () => {
  for (const k of Object.keys(D.MOBS).filter((x) => D.MOBS[x].boss)) assert.ok(D.MOBS[k].traits && D.MOBS[k].traits.every((t) => D.BOSS_TRAITS[t]), k);
  const sig = new Set(Object.values(D.MOBS).filter((m) => m.boss).map((m) => m.traits.join('+')));
  assert.ok(sig.size >= 15, '조합이 다양함');
  // 재생: 안 맞으면 체력이 참
  { const { w, z, boss } = bossRoom(1); boss.hp = boss.mhp * 0.5; boss.hurtAt = -10; for (let i = 0; i < 40; i++) w.bossTraits(z, boss); assert.ok(boss.hp > boss.mhp * 0.5); }
  // 껍질: 등 뒤가 훨씬 아픔
  { const { w, z, a, boss } = bossRoom(4); boss.f = 0; const hit = () => { const h0 = boss.hp; w.damage(z, boss, { atk: 1000, mult: 1, type: 'p', src: 'a', team: 'ally', critBonus: -999 }); return h0 - boss.hp; };
    a.x = boss.x + 2; a.y = boss.y; const front = hit(); a.x = boss.x - 2; const back = hit(); assert.ok(back > front * 2, `등 ${back} 앞 ${front}`); }
  // 마력 보호막: 마법이 두 배로 깎음
  { const { w, z, boss } = bossRoom(6); boss.engagedAt = w.time; boss.shAt = w.time - 1; w.bossTraits(z, boss); const sh = boss.shield; assert.ok(sh > 0); const h0 = boss.hp;
    w.damage(z, boss, { flat: 100, src: 'a', team: 'ally', type: 'm' }); assert.strictEqual(boss.hp, h0, '보호막이 막음'); assert.strictEqual(boss.shield, sh - 200); }
  // 원소 순환: 보호 중인 쪽은 덜 아픔
  { const { w, z, a, boss } = bossRoom(10); boss.engagedAt = w.time; w.bossTraits(z, boss); assert.strictEqual(boss.ward, 'p'); a.x = boss.x + 2; a.y = boss.y;
    const h0 = boss.hp; w.damage(z, boss, { atk: 1000, mult: 1, type: 'p', src: 'a', team: 'ally', critBonus: -999 }); const p1 = h0 - boss.hp;
    const h1 = boss.hp; w.damage(z, boss, { atk: 1000, mult: 1, type: 'm', src: 'a', team: 'ally', critBonus: -999 }); const m1 = h1 - boss.hp; assert.ok(m1 > p1 * 2, `마법 ${m1} 물리 ${p1}`); }
  // 치유 저주: 가까이서는 절반만 회복
  { const { w, z, a, boss } = bossRoom(3); a.hp = 1000; a.S.mhp = 1e6; a.x = boss.x + 2; a.y = boss.y; w.healP(a, 1000, z); assert.strictEqual(a.hp, 1500); }
  // 중력: 끌어당김
  { const { w, z, a, boss } = bossRoom(13); a.x = boss.x + 8; a.y = boss.y; boss.pullAt = w.time - 1; const d0 = Math.hypot(a.x - boss.x, a.y - boss.y); w.bossTraits(z, boss); assert.ok(Math.hypot(a.x - boss.x, a.y - boss.y) < d0 - 2); }
  // 보스 바에 특성이 보임
  { const { w } = bossRoom(10); assert.ok(w.view('a').boss.k === 'b_pharaoh'); }
});

test('마을: 의뢰 → 훈장, 창고 · 가방 넓히기, 훈장 상점 · 탈것', () => {
  const { w, p } = setup('sw');
  const c = p.char; c.lv = 20; c.maxZone = 3; c.silver = 1e6;
  for (const z of [0, 8, 14, 20]) for (const r of ['craft', 'bank', 'quest', 'medal']) assert.ok(D.NPCS.some((n) => n.z === z && n.role === r), `${z} ${r}`);
  w.travel(p, 0, 'start');
  const at = (n) => { p.x = n.x + 1.5; p.y = n.y; };
  // 사냥 의뢰
  const hunter = D.NPCS.find((n) => n.z === 0 && n.qk === 'hunt');
  assert.match(w.command('a', { t: 'task', npc: hunter.id, act: 'take' }), /곁/);
  at(hunter);
  assert.strictEqual(w.command('a', { t: 'task', npc: hunter.id, act: 'take' }), null);
  const tk = c.tasks[hunter.id];
  assert.ok(tk && tk.k === 'hunt' && tk.zone <= 3 && D.ZONES[tk.zone].mobs.includes(tk.mob));
  assert.match(w.command('a', { t: 'task', npc: hunter.id, act: 'done' }), /아직/);
  w.travel(p, tk.zone, 'start');
  const z = w.zone(tk.zone);
  for (let i = 0; i < tk.n; i++) { const m = w.spawnMob(z, tk.mob, 1, p.x + 3, p.y); w.damage(z, m, { flat: 1e9, src: 'a', team: 'ally' }); }
  assert.strictEqual(tk.have, tk.n);
  w.travel(p, 0, 'start'); at(hunter);
  const med0 = c.medals;
  assert.strictEqual(w.command('a', { t: 'task', npc: hunter.id, act: 'done' }), null);
  assert.ok(c.medals > med0 && !c.tasks[hunter.id]);
  // 창고와 가방
  const bank = D.NPCS.find((n) => n.z === 0 && n.role === 'bank'); at(bank);
  const it = makeItem(2, 1, 'sword'); c.inv.push(it);
  assert.strictEqual(w.command('a', { t: 'bank', act: 'put', uid: it.uid }), null);
  assert.ok(c.bank.includes(it) && !c.inv.includes(it));
  assert.strictEqual(w.command('a', { t: 'bank', act: 'take', uid: it.uid }), null);
  assert.ok(c.inv.includes(it));
  assert.strictEqual(w.command('a', { t: 'bank', act: 'bag' }), null);
  assert.strictEqual(w.sheet(p).bag, 45);
  // 훈장 상점: 탈것 → 싸우지 않을 때 빨라짐
  const shop = D.NPCS.find((n) => n.z === 0 && n.role === 'medal'); at(shop);
  c.medals = 100; p.combatUntil = 0;
  const v0 = w.moveSpeed(p);
  assert.strictEqual(w.command('a', { t: 'medal', id: 'pony' }), null);
  assert.ok(c.mounts.includes('pony') && c.mount === 'pony' && c.medals === 70);
  assert.ok(w.moveSpeed(p) > v0 * 1.3 && w.pview(p).rd === 'pony');
  p.combatUntil = w.time + 5;
  assert.ok(w.moveSpeed(p) < v0 * 1.01, '싸우는 중엔 내림');
  p.combatUntil = 0;
  // 세트 조각 선택권
  c.medals = 200;
  assert.match(w.command('a', { t: 'medal', id: 'setbox' }), /골라/);
  assert.strictEqual(w.command('a', { t: 'medal', id: 'setbox', set: 'pilgrim', slot: 'hands' }), null);
  assert.ok(c.inv.some((x) => x.set === 'pilgrim' && x.slot === 'hands'));
});

test('이벤트 보스: 정해진 때에 알리고 나타나며, 모두 함께 잡으면 훈장을 준다', () => {
  const { w, p } = setup('sw');
  const c = p.char; c.maxZone = 2; c.lv = 10;
  w.travel(p, 1, 'start');
  w.tick(); w.flush();
  assert.ok(w.view('a').wb.in > 0, '남은 시간이 보임');
  w.wb.next = w.time + 59;
  let warned = false;
  for (let i = 0; i < 61 * 20; i++) { w.tick(); if (w.msgs.some((m) => /1분 뒤/.test(m.text))) warned = true; w.flush(); }
  assert.ok(warned, '1분 전 알림');
  const W = w.wb; assert.ok(W.mob && W.zone === 2, '갈 수 있는 가장 깊은 곳에 나타남');
  const v = w.view('a'); assert.ok(v.wb.hp > 0 && v.wb.mhp > 0);
  w.travel(p, 2, 'start');
  const med = c.medals;
  w.damage(w.zone(2), W.mob, { flat: 1e12, src: 'a', team: 'ally' });
  assert.ok(c.medals > med && !w.wb.mob && w.wb.next > w.time + 1000);
});

test('일일 임무: 매일 4개, 끝내면 경험치와 별 토큰 · 낮은 몬스터는 사냥 임무에 안 셈', () => {
  const { w, p } = setup('sw');
  w.travel(p, 1, 'start');
  run(w, 0.2);
  const z = w.zone(1), c = p.char;
  const M = w.missions(c);
  assert.strictEqual(M.list.length, 4);
  assert.strictEqual(M.list[0].k, 'hunt');
  assert.ok(w.sheet(p).missions && w.sheet(p).tokens === 0);
  // 레벨 차이가 큰 몬스터는 안 셈
  c.lv = 40;
  const low = w.spawnMob(z, z.def.mobs[0], 3, p.x + 1, p.y);
  w.damage(z, low, { flat: 1e9, src: 'a', team: 'ally' });
  assert.strictEqual(M.list[0].have, 0);
  c.lv = 5; c.exp = 0;
  const lv0 = c.lv;
  for (let i = 0; i < M.list[0].n; i++) { const m = w.spawnMob(z, z.def.mobs[0], 5, p.x + 1, p.y); w.damage(z, m, { flat: 1e9, src: 'a', team: 'ally' }); }
  assert.ok(M.list[0].done, '사냥 임무 완료');
  assert.strictEqual(c.tokens, 2);
  assert.ok(c.lv > lv0, '임무 경험치로 레벨 업');
  // 날이 바뀌면 새 임무
  M.day = '2000-01-01';
  assert.ok(!w.missions(c).list[0].done);
});

test('물약: 장마다 작은 · 중간 · 큰 물약과 엘릭서, Q는 가장 좋은 것부터 · 고른 물약 마시기', () => {
  const { w, p } = setup('sw');
  run(w, 0.2);
  const ch = p.char;
  assert.ok(D.POTIONS.hpm && D.POTIONS.hpl && D.POTIONS.elix1 && D.POTIONS.sp4l);
  assert.ok(D.POTIONS.hpl.heal > D.POTIONS.hpm.heal && D.POTIONS.hpm.heal > D.POTIONS.hp.heal);
  ch.silver = 1e6;
  const shop = D.NPCS.find((n) => n.role === 'shop' && n.z === 0) || D.NPCS.find((n) => n.id === 'shop'); p.x = shop.x; p.y = shop.y + 1.2;
  for (const k of ['hp', 'hpm', 'hpl', 'elix1']) assert.strictEqual(w.command('a', { t: 'buy', pot: k, n: 1 }), null, k);
  ch.pots.hp = 1; ch.pots.hpm = 1; ch.pots.hpl = 1;
  p.hp = 1; w.command('a', { t: 'potion', k: 'hp' });
  assert.strictEqual(ch.pots.hpl, 0, '큰 물약부터');
  p.potCd = 0; p.hp = 1; p.sp = 0;
  w.command('a', { t: 'potion', k: 'hp', id: 'elix1' });
  assert.ok(p.sp > p.S.msp * 0.8 && ch.pots.elix1 === 0, '엘릭서는 SP도');
});

test('캐스팅 스킬: 기를 모은 뒤 나가고, 움직이면 끊긴다 (SP는 나갈 때만)', () => {
  const { w, p } = setup('mg');
  w.travel(p, 1, 'start');
  run(w, 0.2);
  const z = w.zone(1);
  p.char.skills.mg_meteor = 1; p.S.msp = p.sp = 500;
  const m = w.spawnMob(z, z.def.mobs[0], 1, p.x + 4, p.y); m.spd = 0;
  // 끊기
  assert.strictEqual(w.command('a', { t: 'skill', id: 'mg_meteor', x: m.x, y: m.y }), null);
  assert.ok(p.casting);
  w.input('a', { mx: 1, my: 0 }); run(w, 0.1); w.input('a', { mx: 0, my: 0 });
  assert.ok(!p.casting && p.sp >= 499, '움직이면 끊기고 SP는 그대로');
  // 끝까지 모으기
  w.command('a', { t: 'skill', id: 'mg_meteor', x: m.x, y: m.y });
  const hp0 = m.hp;
  run(w, 1.0);
  assert.ok(p.casting && m.hp === hp0, '아직 모으는 중');
  run(w, 1.6);
  assert.ok(!p.casting && p.sp < 480, '나감');
  assert.ok(m.hp < hp0 || !z.mobs.includes(m), '맞음');
});

test('사냥터 모양: 지역마다 길과 지형이 다르고, 입구에서 보스 문 · 석상 · 몬스터 자리 · 보물까지 걸어갈 수 있다', () => {
  const w = new World();
  const fields = MAPS.filter((m) => !m.town);
  const kinds = new Set(fields.map((m) => m.layout));
  assert.ok(kinds.size >= 6, '모양 여섯 가지');
  for (let i = 1; i < fields.length; i++) if (fields[i].layout === fields[i - 1].layout) assert.fail(`이웃 지역 모양이 같음: ${fields[i].name}`);
  assert.ok(new Set(fields.map((m) => m.w)).size > 6, '크기도 여러 가지');
  for (const m of fields) {
    const z = w.zone(m.id), S = 0.5, W = Math.ceil(m.w / S), H = Math.ceil(m.h / S);
    const seen = new Uint8Array(W * H), q = [];
    const [sx, sy] = m.arrive.start;
    const push = (i, j) => { if (i < 0 || j < 0 || i >= W || j >= H) return; const k = j * W + i; if (seen[k]) return; const x = i * S, y = j * S; if (y < m.wallY + 0.6 || w.blockedAt(z, x, y, 0.45)) return; seen[k] = 1; q.push(k); };
    push(Math.round(sx / S), Math.round(sy / S));
    while (q.length) { const k = q.pop(), i = k % W, j = (k / W) | 0; push(i + 1, j); push(i - 1, j); push(i, j + 1); push(i, j - 1); }
    const ok = (x, y, rad = 1.2) => { for (let dj = -rad; dj <= rad; dj += S) for (let di = -rad; di <= rad; di += S) { const i = Math.round((x + di) / S), j = Math.round((y + dj) / S); if (i >= 0 && j >= 0 && i < W && j < H && seen[j * W + i]) return true; } return false; };
    const gate = m.portals.find((p) => p.id === 'boss');
    assert.ok(ok(gate.x, gate.y + 1.5), `${m.name}(${m.layout}) 보스 문`);
    assert.ok(ok(m.warp.x, m.warp.y + 2), `${m.name} 석상`);
    for (const s of m.spawns) assert.ok(ok(s.x, s.y, 2), `${m.name} 몬스터 자리 ${s.x | 0},${s.y | 0}`);
    for (const c of m.chests) assert.ok(ok(c.x, c.y, 1.6), `${m.name} 보물 ${c.id}`);
  }
});

test('마을 놀이터: 미니게임은 하루 5판, 별 토큰으로 무기 외형을 산다 · 둘이 하면 보너스', () => {
  const w = new World();
  const a = w.addPlayer('a', newChar({ id: 'ca', name: 'A', base: 'sw' }));
  const b = w.addPlayer('b', newChar({ id: 'cb', name: 'B', base: 'mg' }));
  const npc = D.NPCS.find((n) => n.role === 'play' && n.z === 0), m = MAPS[0];
  assert.ok(m.w >= 70 && m.play && npc, '넓어진 마을에 놀이터');
  assert.match(w.command('a', { t: 'mgStart', g: 'memory' }), /놀이터지기/);
  for (const p of [a, b]) { p.x = npc.x; p.y = npc.y + 1.5; }
  // 짝 맞추기: 너무 빨리 끝내면 무효, 제대로 하면 토큰
  assert.strictEqual(w.command('a', { t: 'mgStart', g: 'memory' }), null);
  assert.ok(a.mgRun);
  const t0 = a.char.tokens || 0; // (오늘의 임무 '놀이 한 판' 토큰은 시작할 때 받음)
  w.command('a', { t: 'mgEnd', g: 'memory', score: 16 });
  assert.strictEqual(a.char.tokens || 0, t0, '바로 끝내면 무효');
  w.command('a', { t: 'mgStart', g: 'memory' }); run(w, 8);
  w.command('a', { t: 'mgEnd', g: 'memory', score: 18 });
  assert.strictEqual(a.char.tokens, t0 + 5);
  for (let i = 0; i < D.MINIGAMES.memory.daily - 2; i++) w.command('a', { t: 'mgStart', g: 'memory' });
  assert.match(w.command('a', { t: 'mgStart', g: 'memory' }), /내일/);
  // 별똥별 받기: 둘이 함께
  assert.strictEqual(w.command('a', { t: 'mgStart', g: 'stars' }), null);
  assert.strictEqual(w.command('b', { t: 'mgStart', g: 'stars' }), null);
  const z = w.zone(0);
  assert.deepStrictEqual(z.mg.ids, ['a', 'b']);
  run(w, 7);
  assert.strictEqual(z.mg.phase, 'play');
  let got = 0;
  for (let i = 0; i < 40 * 20; i++) {
    if (!z.mg) break;
    const s = z.mg.stars.find((x) => x.k !== 2 && x.land <= w.time + 0.05);
    if (s) { a.x = s.x; a.y = s.y; got++; }
    else { a.x = m.play.x; a.y = m.play.y - m.play.r + 0.3; }
    b.x = m.play.x + 20; b.y = m.play.y;
    w.tick(); w.flush();
  }
  assert.ok(!z.mg, '끝남');
  assert.ok(got > 10 && b.char.tokens >= 1, '둘 다 토큰');
  assert.strictEqual(a.char.missions.list.find((x) => x.k === 'game')?.done ?? true, true);
  // 무기 외형 (놀이터지기 곁으로 돌아와서 삼)
  a.char.tokens = 50; a.x = npc.x; a.y = npc.y + 1.5;
  assert.strictEqual(w.command('a', { t: 'tokBuy', k: 'gold' }), null);
  assert.strictEqual(a.char.look.wskin, 'gold');
  assert.strictEqual(a.char.tokens, 50 - D.WSKINS.gold.tok);
  assert.match(w.command('a', { t: 'wskin', k: 'star' }), /없는/);
  assert.strictEqual(w.command('a', { t: 'wskin', k: 'none' }), null);
});

test('강이 흐르는 들판: 다리로 강 건너편까지 걸어갈 수 있다', () => {
  const { MAPS, inWater } = require('../server/game/maps');
  const rivers = Object.values(MAPS).filter((m) => m.water && m.water.river);
  assert.ok(rivers.length > 0);
  for (const m of rivers) {
    assert.ok(m.water.bridges.length >= 2, m.name);
    // 강 왼쪽 끝 → 오른쪽 끝, 물만 피해서 0.5 격자 BFS
    const S = 0.5, W = Math.ceil(m.w / S), H = Math.ceil(m.h / S), seen = new Uint8Array(W * H), q = [];
    const free = (i, j) => i >= 0 && j >= 0 && i < W && j < H && j * S > m.wallY + 1 && !inWater(m.water, i * S, j * S, 0.3);
    const rx = m.water.river.map((p) => p[0]), lo = Math.min(...rx) - m.water.rw - 2, hi = Math.max(...rx) + m.water.rw + 2;
    for (let j = 0; j < H; j++) { const i = Math.floor(lo / S); if (free(i, j)) { seen[j * W + i] = 1; q.push([i, j]); } }
    let ok = false;
    while (q.length && !ok) { const [i, j] = q.pop(); if (i * S >= hi) ok = true; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + a, nj = j + b; if (free(ni, nj) && !seen[nj * W + ni]) { seen[nj * W + ni] = 1; q.push([ni, nj]); } } }
    assert.ok(ok, m.name + ' 강을 건널 수 없어요');
  }
});

test('세례 스킬은 잡아 둔 대상을 따라 떨어지고, 스킬 초기화로 포인트를 돌려받는다', () => {
  const id = Object.keys(D.SKILLS).find((k) => D.SKILLS[k].kind === 'barrage' && D.SKILLS[k].cls === 'mg' && !D.SKILLS[k].castT) || Object.keys(D.SKILLS).find((k) => D.SKILLS[k].kind === 'barrage' && !D.SKILLS[k].castT);
  const { w, p } = setup(D.CLASSES[D.SKILLS[id].cls].base);
  p.char.skills[id] = 1;
  w.travel(p, 2, 'start');
  const z = w.zone(2);
  for (const m of z.mobs) m.hp = 0;
  const m = w.spawnMob(z, 'wolf', 8, p.x + 6, p.y); m.hp = m.maxHp = 1e6; m.spd = 0;
  p.sp = 9999;
  // 엉뚱한 곳을 조준해도 대상(tg)이 있으면 그 대상에게 떨어짐
  assert.strictEqual(w.useSkill(p, id, p.x - 6, p.y, m.id), null);
  run(w, 3);
  assert.ok(m.hp < 1e6, '대상이 맞아야 해요');
  // 초기화
  const ch = p.char, base = D.CLASSES[D.SKILLS[id].cls].skills[0].id;
  ch.skillPts.all = 3;
  w.command('a', { t: 'skillUp', id: base }); w.command('a', { t: 'skillUp', id: base });
  const before = ch.skillPts.all, silver = ch.silver;
  assert.strictEqual(w.command('a', { t: 'skillReset' }), null);
  assert.strictEqual(ch.skills[base], 1);
  assert.ok(ch.skillPts.all >= before + 2);
  assert.strictEqual(ch.silver, silver, '처음 한 번은 무료');
  ch.skills[base] = 3; ch.silver = 0;
  assert.match(w.command('a', { t: 'skillReset' }), /은화/);
});

test('⭐ 토큰 꾸미기: 놀이터지기 곁에서 토큰으로 사서 바로 입는다', () => {
  const w = new World();
  const a = w.addPlayer('a', newChar({ id: 'ca', name: 'A', base: 'sw' }));
  const npc = D.NPCS.find((n) => n.role === 'play' && n.z === 0);
  const toks = Object.entries(D.STYLE.items).flatMap(([sl, o]) => Object.entries(o).filter(([, it]) => it.tok).map(([k]) => sl + ':' + k));
  assert.ok(toks.length >= 20, '토큰 꾸미기가 넉넉해요');
  assert.ok(Object.keys(D.STYLE.items.suit).length >= 15 && Object.keys(D.STYLE.items.hat).length >= 40);
  a.char.tokens = 5;
  assert.match(w.command('a', { t: 'restyle', look: { hat: 'pandahood' } }), /토큰이 부족/);
  a.char.tokens = 50;
  assert.match(w.command('a', { t: 'restyle', look: { hat: 'pandahood' } }), /놀이터지기/);
  a.x = npc.x; a.y = npc.y + 1.5;
  assert.strictEqual(w.command('a', { t: 'restyle', look: { hat: 'pandahood' } }), null);
  assert.strictEqual(a.char.tokens, 50 - D.STYLE.items.hat.pandahood.tok);
  assert.strictEqual(a.char.look.hat, 'pandahood');
  assert.strictEqual(w.command('a', { t: 'restyle', look: { suit: 'tutu' } }), null);
  assert.ok(a.char.owned.includes('suit:tutu'));
});

test('교환: 만든 주문서 · 요리도 개수를 정해 맞바꾼다', () => {
  const w = new World();
  const a = w.addPlayer('a', newChar({ id: 'ca', name: 'A', base: 'sw' }));
  const b = w.addPlayer('b', newChar({ id: 'cb', name: 'B', base: 'mg' }));
  a.char.cons = { escroll1: 3 }; b.char.cons = { food_atk1: 2 };
  assert.strictEqual(w.command('a', { t: 'trade', act: 'open', to: 'b' }), null);
  assert.match(w.command('a', { t: 'trade', act: 'cons', id: 'food_atk1', n: 1 }), /가진 것만/);
  w.command('a', { t: 'trade', act: 'cons', id: 'escroll1', n: 9 }); // 가진 만큼으로 줄어듦
  w.command('b', { t: 'trade', act: 'cons', id: 'food_atk1', n: 1 });
  assert.deepStrictEqual(w.tradeView(b).tc, { escroll1: 3 });
  w.command('a', { t: 'trade', act: 'cons', id: 'escroll1', n: 2 });
  w.command('a', { t: 'trade', act: 'ok' }); w.command('b', { t: 'trade', act: 'ok' });
  assert.strictEqual(a.char.cons.escroll1, 1);
  assert.strictEqual(b.char.cons.escroll1, 2);
  assert.strictEqual(a.char.cons.food_atk1, 1);
  assert.strictEqual(b.char.cons.food_atk1, 1);
});

test('교환: 광석 · 물고기 같은 재료도 개수를 정해 맞바꾼다', () => {
  const w = new World();
  const a = w.addPlayer('a', newChar({ id: 'ca', name: 'A', base: 'sw' }));
  const b = w.addPlayer('b', newChar({ id: 'cb', name: 'B', base: 'mg' }));
  const [ore, fish] = [Object.keys(D.MATS).find((k) => k.startsWith('ore')), Object.keys(D.MATS).find((k) => k.startsWith('fish'))];
  a.char.mats = { [ore]: 20 }; b.char.mats = { [fish]: 5 };
  w.command('a', { t: 'trade', act: 'open', to: 'b' });
  assert.match(w.command('a', { t: 'trade', act: 'cons', id: 'm:' + fish, n: 1 }), /가진 것만/);
  assert.strictEqual(w.command('a', { t: 'trade', act: 'cons', id: 'm:nope', n: 1 }), null);
  w.command('a', { t: 'trade', act: 'cons', id: 'm:' + ore, n: 15 });
  w.command('b', { t: 'trade', act: 'cons', id: 'm:' + fish, n: 99 });
  assert.deepStrictEqual(w.tradeView(a).tc, { ['m:' + fish]: 5 });
  w.command('a', { t: 'trade', act: 'ok' }); w.command('b', { t: 'trade', act: 'ok' });
  assert.strictEqual(a.char.mats[ore], 5);
  assert.strictEqual(b.char.mats[ore], 15);
  assert.strictEqual(a.char.mats[fish], 5);
  assert.ok(!b.char.mats[fish], '다 넘긴 재료는 사라짐');
});

test('보스 방: 보스마다 방 모양이 다르고 새 패턴·위험지대·단계 변화가 돈다', () => {
  const arenas = MAPS.filter((m) => m.arena && !m.town);
  assert.ok(new Set(arenas.map((m) => m.arena.n)).size >= arenas.length - 1, '방 이름이 제각각');
  assert.ok(arenas.every((m) => m.arena.r >= 16), '넓은 방');
  assert.ok(arenas.some((m) => m.arena.hz.length) && arenas.some((m) => m.props.some((p) => p.arena)), '위험지대·장애물');
  // 새 패턴이 오류 없이 돌고 경고를 띄움
  const r = bossRoom(4);
  for (const k of ['quake', 'sweep', 'pull', 'donut', 'waves', 'mines', 'leap', 'firewall', 'puddle']) {
    D.MOBS[r.boss.k].patterns.splice(0, 99, k); r.boss.pcd = {}; r.boss.sigNext = 1e9;
    r.boss.x = r.A.x; r.boss.y = r.A.y;
    r.w.bossPattern(r.z, r.boss, r.a);
    let hit = 0; for (let i = 0; i < 80; i++) { r.w.tick(); r.w.flush(); hit = Math.max(hit, lost(r.a) + lost(r.b)); }
    if (k !== 'donut' && k !== 'mines') assert.ok(hit > 0, k + ' 패턴에 맞음');
  }
  // 단계 변화: 체력이 2/3 아래로 떨어지면 장판이 생김
  const q = bossRoom(4, { phase: true, hz: true });
  q.boss.hp = q.boss.mhp * 0.6; q.boss.nextPat = 0;
  run(q.w, 1);
  assert.strictEqual(q.boss.phase, 1);
  assert.ok(q.z.gz.some((g) => g.bossOf === q.boss.id), '단계 장판');
});

test('지역 특산 · 내 집 · 펫: 지역 재료로 가구를 만들고 집에 놓고, 펫 밥을 주면 능력치가 오른다', () => {
  const w = new World();
  const a = w.addPlayer('a', newChar({ id: 'ca', name: 'A', base: 'sw' }));
  const z = w.zone(0), c = a.char;
  // 지역마다 레시피가 다르고 그 지역 재료만 씀
  const r1 = Object.values(D.RECIPES).filter((r) => r.prof === 'region' && r.zone === 1), r5 = Object.values(D.RECIPES).filter((r) => r.prof === 'region' && r.zone === 5);
  assert.ok(r1.length >= 5 && r5.length >= 4);
  assert.ok(r1.every((r) => Object.keys(r.mats).every((k) => D.MATS[k].zone === 1)));
  assert.notDeepStrictEqual(r1.map((r) => D.FURN[r.out.furn]?.m).filter(Boolean), r5.map((r) => D.FURN[r.out.furn]?.m).filter(Boolean));
  const cr = D.NPCS.find((n) => n.z === 0 && n.role === 'craft'); w.place(a, 0, cr.x, cr.y + 1.5);
  c.silver = 99999; c.mats.wood_z1 = 3; c.mats.fish_z1 = 2; c.mats.herb_z1 = 1;
  assert.strictEqual(w.command('a', { t: 'craft', id: 'h_fz1a', n: 1 }), null);
  assert.strictEqual(c.furn.fz1a, 1); assert.strictEqual(c.mats.wood_z1, 0);
  assert.strictEqual(w.command('a', { t: 'craft', id: 'h_dish1', n: 1 }), null);
  assert.strictEqual(c.cons.dish_z1, 2);
  assert.match(w.command('a', { t: 'craft', id: 'h_fz1a', n: 1 }), /재료/);
  assert.strictEqual(w.command('a', { t: 'furnBuy', f: 'f_bowl' }), null);
  assert.strictEqual(w.command('a', { t: 'treatBuy', id: 't_basic', n: 30 }), null);
  // 집은 아직 없음 → 빈 집터 앞에서 사면 모두의 집
  assert.match(w.command('a', { t: 'goHome' }), /산 집이 없어요/);
  assert.match(w.command('a', { t: 'houseBuy', i: 2 }), /가까이/);
  const pl = z.map.plots[2];
  assert.strictEqual(w.command('a', { t: 'goPlot', i: 2 }), null); // H 창의 '가 보기'
  assert.ok(Math.hypot(a.x - pl.cx, a.y - pl.cy) < 1);
  assert.match(w.command('a', { t: 'furnPlace', f: 'fz1a', x: 0, y: 0 }), /집 안/);
  c.silver = 100;
  assert.match(w.command('a', { t: 'houseBuy', i: 2 }), /실버/);
  c.silver = 99999;
  assert.strictEqual(w.command('a', { t: 'houseBuy', i: 2 }), null);
  assert.strictEqual(c.silver, 99999 - D.HOUSE_PRICE[0]);
  assert.match(w.command('a', { t: 'houseBuy', i: 2 }), /이미/);
  assert.ok(w.atHome(a, z) && !w.blockedAt(z, a.x, a.y, 0.45));
  assert.strictEqual(w.command('a', { t: 'furnPlace', f: 'fz1a', x: pl.cx + 99, y: pl.cy, r: 2 }), null);
  const H = w.houses['0:2'];
  assert.ok(H.items[0][1] < (pl.x1 - pl.x0) / 2, '집 밖으로 못 나감');
  // 다른 마을에도 하나 더 (여기저기 하나씩)
  c.maxZone = 8; const pl8 = w.zone(8).map.plots[5];
  w.place(a, 8, pl8.cx, pl8.y1 + 1);
  assert.strictEqual(w.command('a', { t: 'houseBuy' }), null);
  assert.ok(w.houses['8:5']);
  assert.strictEqual(w.command('a', { t: 'goHome', h: '0:2' }), null);
  assert.strictEqual(a.zone, 0); assert.ok(w.atHome(a, z));
  // 함께 쓰는 집: 다른 사람도 보고, 꾸미고, 집 창고를 같이 씀
  const b = w.addPlayer('b', newChar({ id: 'cb', name: 'B', base: 'mg' }));
  w.place(b, 0, 60, 40);
  const vb = w.view('b');
  assert.ok(vb.hs.some(([i, n]) => i === pl.i && /A/.test(n)) && vb.hsd[pl.i].length === 1);
  assert.match(w.command('b', { t: 'goHome', h: '8:5' }), /가 본 적 없는/);
  assert.strictEqual(w.command('b', { t: 'goHome', h: '0:2' }), null);
  w.view('b'); assert.strictEqual(w.sheet(b).hin, '0:2');
  b.char.furn.f_bowl = 1;
  assert.strictEqual(w.command('b', { t: 'furnPlace', f: 'f_bowl', x: pl.cx, y: pl.cy }), null);
  assert.strictEqual(H.items.length, 2);
  const it = makeItem(1, 2, 'sword'); a.char.inv.push(it);
  assert.strictEqual(w.command('a', { t: 'hbank', act: 'put', uid: it.uid }), null);
  assert.strictEqual(H.bank.length, 1);
  w.view('b'); assert.strictEqual(w.sheet(b).hcur.bank.length, 1);
  assert.strictEqual(w.command('b', { t: 'hbank', act: 'take', uid: it.uid }), null);
  assert.ok(b.char.inv.some((x) => x.uid === it.uid), 'B가 집 창고에서 꺼냄');
  assert.strictEqual(w.command('b', { t: 'hname', n: '별빛 오두막' }), null);
  assert.ok(w.view('a').hs.some(([i, n]) => i === pl.i && n === '별빛 오두막'));
  // 펫 밥: 펫 + 밥그릇이 있어야
  w.place(a, 0, 60, 40);
  c.look.pet = 'kitty'; a.S = calcStats(c);
  assert.match(w.command('a', { t: 'feedPet', id: 't_basic' }), /집 안/);
  w.command('a', { t: 'goHome', h: '0:2' });
  const crit0 = w.stat(a, 'crit');
  for (let i = 0; i < 20; i++) assert.strictEqual(w.command('a', { t: 'feedPet', id: 't_basic' }), null);
  assert.ok(c.pets.kitty.lv >= 3);
  assert.ok(w.stat(a, 'crit') > crit0, '펫 친밀도 · 배부름으로 치명타가 오름');
  // 치우면 치운 사람 가방으로
  assert.strictEqual(w.command('a', { t: 'furnTake', i: 1 }), null);
  assert.strictEqual(c.furn.f_bowl, 2, "B가 놓은 밥그릇을 A가 치우면 A 가방으로");
  assert.match(w.command('a', { t: 'feedPet', id: 't_basic' }), /밥그릇/);
  // 나가도 집은 그대로 (모두의 집)
  w.removePlayer('a');
  assert.ok(w.houses['0:2'] && w.houses['8:5']);
  // 예전 혼자 쓰던 집의 가구는 가방으로 돌아옴
  const old = newChar({ id: 'cc', name: 'C', base: 'sw' }); old.house = [['fz1a', 0, 0, 0]];
  const cc = w.addPlayer('c', old);
  assert.strictEqual(cc.char.furn.fz1a, 1); assert.ok(!cc.char.house);
});

test('마을 이벤트: 고양이 찾기 · 풍선 · 보물찾기 · 춤 파티, 마을 채집', () => {
  const w = new World();
  const a = w.addPlayer('a', newChar({ id: 'ca', name: 'A', base: 'sw' }));
  w.place(a, 0, 22, 30);
  const z = w.zone(0);
  const start = (k) => { z.tev = null; z.tevAt = 0; z.tevForce = k; w.tick(); w.flush(); assert.strictEqual(z.tev.k, k); };
  // 고양이: 먼저 닿은 사람이 별 토큰
  start('cat');
  const cat = z.tev.pts[0];
  assert.ok(!w.blockedAt(z, cat.x, cat.y, 0.5));
  assert.match(w.view('a').tev.h, /야옹/);
  const tok = a.char.tokens || 0;
  a.x = cat.x; a.y = cat.y; w.tick(); w.flush();
  assert.strictEqual(z.tev, null); assert.strictEqual(a.char.tokens, tok + 3);
  // 풍선: 닿으면 터지고 은화
  start('balloon');
  const n0 = z.tev.pts.length, sv = a.char.silver, bl = z.tev.pts[0];
  a.x = bl.x; a.y = bl.y; w.tick(); w.flush();
  assert.ok(z.tev.pts.length < n0 && a.char.silver > sv);
  // 보물찾기: 사람마다 따로, 같은 보물은 한 번만
  start('hunt');
  const gm = z.tev.pts[0];
  a.x = gm.x; a.y = gm.y; w.tick(); w.tick(); w.flush();
  assert.strictEqual(z.tev.got.a.length, 1);
  assert.strictEqual(w.view('a').tev.pts.length, 5);
  // 춤 파티: 광장에서 감정 표현을 하면 점수
  start('dance');
  const P = z.map.plazas[0]; a.x = P.x + P.r - 1; a.y = P.y;
  w.command('a', { t: 'emote', e: 0 }); z.tev.tickAt = 0; w.tick(); w.flush();
  assert.strictEqual(z.tev.sc.a, 1);
  const tk = a.char.tokens; z.tev.until = w.time; w.tick(); w.flush();
  assert.strictEqual(z.tev, null); assert.strictEqual(a.char.tokens, tk + 3);
  // 마을 채집 (호숫가 낚시 · 공원 약초)
  const gs = z.map.gathers;
  assert.ok(gs.some((g) => g.k === 'fish') && gs.some((g) => g.k === 'herb'));
  const f = gs.find((g) => g.k === 'fish'); a.x = f.x; a.y = f.y + 1;
  assert.strictEqual(w.startGather(a, z, f.id), null);
});

test('귀환: 끼었을 때 3초 가만히 있으면 이 지역의 안전한 곳으로, 움직이면 멈춤', () => {
  const w = new World();
  const a = w.addPlayer('a', newChar({ id: 'ca', name: 'A', base: 'sw' }));
  w.place(a, 1, 40, 40);
  const m = MAPS[1], home = m.warp ? [m.warp.x, m.warp.y + 2] : m.arrive.start;
  assert.strictEqual(w.command('a', { t: 'recall' }), null);
  run(w, 1);
  assert.ok(Math.hypot(a.x - 40, a.y - 40) < 0.1, '아직 그대로');
  a.x += 2; run(w, 0.2); // 움직이면 멈춤
  assert.strictEqual(a.recall, null);
  assert.strictEqual(w.command('a', { t: 'recall' }), null);
  run(w, 3.5);
  assert.strictEqual(a.zone, 1);
  assert.ok(Math.hypot(a.x - home[0], a.y - home[1]) < 0.5, '안전한 곳으로');
  assert.match(w.command('a', { t: 'recall' }), /초 뒤/); // 잠깐 다시 못 씀
});

test('의뢰: 받은 마을의 장(챕터) 사냥터로 나온다 (2장 마을 → 2장 사냥터)', () => {
  const w = new World();
  const a = w.addPlayer('a', newChar({ id: 'ca', name: 'A', base: 'sw' }));
  const c = a.char; c.lv = 60; c.maxZone = 9;
  for (const kind of ['hunt', 'gather']) {
    const t2 = w.newTask(c, kind, 8); // 달빛 항구
    assert.strictEqual(D.ZONES[t2.zone].chapter, 2, kind);
    const t1 = w.newTask(c, kind, 0); // 새벽빛 마을
    assert.strictEqual(D.ZONES[t1.zone].chapter, 1, kind);
  }
  // 의뢰인 NPC로 받아도 그 마을 기준
  const n = D.NPCS.find((x) => x.role === 'quest' && x.z === 8);
  if (n) { w.place(a, 8, n.x, n.y + 1); assert.strictEqual(w.command('a', { t: 'task', npc: n.id, act: 'take' }), null); assert.strictEqual(D.ZONES[c.tasks[n.id].zone].chapter, 2); }
});

test('숙련: 남은 스킬 포인트로 능력치를 올리고, 초기화하면 돌려받는다', () => {
  const w = new World();
  const a = w.addPlayer('a', newChar({ id: 'ca', name: 'A', base: 'sw' }));
  const c = a.char; c.skillPts.all = 30;
  const before = w.buffSum(a, 'patk');
  assert.strictEqual(w.command('a', { t: 'mastery', id: 'm_patk', n: 5 }), null);
  assert.strictEqual(c.mastery.m_patk, 5); assert.strictEqual(c.skillPts.all, 25);
  assert.ok(Math.abs(w.buffSum(a, 'patk') - before - 5 * D.MASTERY.m_patk.v) < 1e-9);
  c.mastery.m_crit = D.MASTERY_MAX;
  assert.match(w.command('a', { t: 'mastery', id: 'm_crit' }), /최고/);
  c.skillPts.all = 0;
  assert.match(w.command('a', { t: 'mastery', id: 'm_def' }), /포인트가 없어요/);
  assert.strictEqual(w.command('a', { t: 'skillReset' }), null);
  assert.deepStrictEqual(c.mastery, {});
  assert.ok(c.skillPts.all >= 5 + D.MASTERY_MAX);
});
