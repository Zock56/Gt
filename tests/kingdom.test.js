'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const K = require('../kingdom.js');

function advance(state, seconds) {
  for (let i = 0; i < Math.round(seconds * 20); i++) K.update(state, .05);
}

function spot(state, type = 'farm') {
  for (let y = .15; y < .85; y += .05) {
    for (let x = .15; x < .9; x += .05) {
      if (!K.placementError(state, type, x, y)) return { x, y };
    }
  }
  throw new Error('No free building site');
}

function construct(state, type) {
  const { x, y } = spot(state, type);
  assert.equal(K.build(state, type, x, y), '');
  return state.buildings.at(-1);
}

test('placement rejects river, overlap and invalid coordinates without spending resources', () => {
  const s = K.create(1), initial = K.serialize(s);
  assert.ok(K.build(s, 'farm', K.riverX(.4), .4));
  assert.ok(K.build(s, 'farm', .47, .47));
  assert.ok(K.build(s, 'farm', NaN, .5));
  assert.ok(K.build(s, 'unknown', .2, .2));
  assert.equal(K.serialize(s), initial);
  const b = construct(s, 'farm');
  assert.equal(s.res.wood, 80);
  assert.ok(K.build(s, 'farm', b.x, b.y));
  assert.equal(s.res.wood, 80);
  s.res.wood = 0;
  const p = spot(s);
  assert.ok(K.build(s, 'farm', p.x, p.y));
  assert.equal(s.buildings.length, 1);
});

test('farms and quarries add their advertised production', () => {
  const baseline = K.create(42), farm = K.create(42), mine = K.create(42);
  construct(farm, 'farm'); construct(mine, 'mine');
  for (const s of [baseline, farm, mine]) advance(s, 8.1);
  assert.equal(farm.res.food - baseline.res.food, 6);
  assert.equal(mine.res.stone - baseline.res.stone, 4);
  assert.equal(mine.res.gold - baseline.res.gold, 1);
});

test('population counts villagers and guards, and cabins add housing rather than inhabitants', () => {
  const s = K.create(3);
  s.res.food = 1000; s.res.gold = 1000;
  for (let i = 0; i < 4; i++) assert.equal(K.recruit(s, i % 2 === 0), '');
  assert.equal(K.population(s), 12);
  const full = K.serialize(s);
  assert.ok(K.recruit(s));
  assert.equal(K.serialize(s), full);
  construct(s, 'cabin');
  assert.equal(K.population(s), 12);
  assert.equal(K.capacity(s), 16);
  assert.equal(K.recruit(s), '');
  assert.equal(K.population(s), 13);
});

test('pause freezes economy, enemy movement, attacks and wave timers', () => {
  const s = K.create(4);
  s.wave = .01; K.update(s, .05);
  assert.equal(s.enemies.length, 4);
  s.paused = true;
  const frozen = K.serialize(s);
  advance(s, 20);
  assert.ok(K.recruit(s));
  assert.ok(K.repair(s));
  const p = spot(s);
  assert.ok(K.build(s, 'farm', p.x, p.y));
  assert.equal(K.serialize(s), frozen);
  s.paused = false;
  advance(s, 1);
  assert.notEqual(s.enemies[0].x, .96);
});

test('watchtowers damage enemies only inside their range', () => {
  const s = K.create(5);
  const b = construct(s, 'tower');
  s.guards = [];
  s.enemies = [{ x: b.x + .05, y: b.y, hp: 100 }, { x: .96, y: .85, hp: 100 }];
  advance(s, 1);
  assert.ok(s.enemies[0].hp < 92);
  assert.equal(s.enemies[1].hp, 100);
});

test('guards fight, victory grants rewards once, and the next wave grows', () => {
  const s = K.create(6);
  s.wave = .01; K.update(s, .05);
  s.enemies = [{ x: .5, y: .5, hp: .1 }];
  s.guards[0] = { x: .5, y: .5 };
  const gold = s.res.gold;
  K.update(s, .05);
  assert.equal(s.enemies.length, 0);
  assert.equal(s.victories, 1);
  assert.equal(s.res.gold - gold, 12);
  assert.ok(s.wave > 0);
  advance(s, 1);
  assert.equal(s.victories, 1);
  s.wave = .01; K.update(s, .05);
  assert.equal(s.waveNumber, 2);
  assert.equal(s.enemies.length, 5);
});

test('food shortages damage the realm and repairs have a real cost', () => {
  const s = K.create(7);
  s.dayTime = 29.99; s.res.food = 0;
  K.update(s, .05);
  assert.equal(s.day, 2);
  assert.equal(s.health, 92);
  const { wood, stone } = s.res;
  assert.equal(K.repair(s), '');
  assert.equal(s.health, 100);
  assert.equal(s.res.wood, wood - 25);
  assert.equal(s.res.stone, stone - 10);
  const repaired = K.serialize(s);
  assert.ok(K.repair(s));
  assert.equal(K.serialize(s), repaired);
});

test('breached defenses cause defeat and freeze the simulation', () => {
  const s = K.create(8);
  s.guards = []; s.health = .1;
  s.enemies = [{ x: .47, y: .47, hp: 30 }];
  K.update(s, .1);
  assert.equal(s.health, 0);
  assert.equal(s.gameOver, true);
  const ended = K.serialize(s);
  advance(s, 30);
  assert.equal(K.serialize(s), ended);
  assert.equal(K.restore(ended).gameOver, true);
});

test('saving mid-combat restores the exact subsequent simulation', () => {
  const original = K.create(9);
  construct(original, 'mine');
  advance(original, 122);
  assert.ok(original.enemies.length > 0);
  const restored = K.restore(K.serialize(original));
  assert.deepEqual(restored, original);
  advance(original, 60); advance(restored, 60);
  assert.deepEqual(restored, original);
});

test('invalid saves are rejected instead of breaking the game loop', () => {
  for (const text of ['not json', 'null', '{}', '{"version":2}']) assert.throws(() => K.restore(text));
  for (const mutate of [
    s => { s.res.wood = -1; },
    s => { s.villagers[0].job = 'unknown'; },
    s => { s.buildings.push({ type: '__proto__', x: .2, y: .2 }); },
    s => { s.health = 0; },
    s => { s.events[0].title = null; },
    s => { s.guards = null; },
  ]) {
    const s = K.create(10); mutate(s);
    assert.throws(() => K.restore(K.serialize(s)));
  }
});
