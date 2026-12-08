'use strict';

const assert = require('node:assert/strict');
const V3Save = require('../src/v3-save.js');

const V1 = 'two-squares-mvp-v1';
const V2 = 'two-squares-infinity-v2';
const V21 = 'two-squares-infinity-v21';
const { KEY, load, write } = V3Save;

function memory(values = {}) {
  const entries = new Map(Object.entries(values).map(([key, value]) => [key, JSON.stringify(value)]));
  const attempts = [];
  return {
    entries, attempts,
    getItem: key => entries.get(key) ?? null,
    setItem(key, value) {
      attempts.push(key);
      entries.set(key, value);
    },
  };
}

const empty = load(memory());
assert.equal(empty.mode, 'world');
assert.equal(empty.world.total, 0);
assert.deepEqual(empty.modes, {});
assert.equal(empty.worldGenVersion, V3Save.WORLD_GEN_VERSION);
assert.deepEqual(load({ getItem() { throw new Error('Storage disabled'); } }), empty);
assert.deepEqual(load(null), empty);

const campaign = {
  kind: 'black', sound: false, buildings: [1, 2, 4], prologue: true,
  zones: {
    0: { x: 3220, y: 3220, taken: [true, false, true], elapsed: 20 },
    1: { x: 3300, y: 3320, taken: [true, true], elapsed: 30 },
    4: { campaign: { score: 14 } },
  },
};
const v1 = load(memory({ [V1]: campaign }));
assert.equal(v1.world.kind, 'black');
assert.equal(v1.world.sound, false);
assert.equal(v1.world.total, 4);
assert.equal(v1.world.time, 50);
assert.deepEqual(v1.world.visited, [0, 1]);
assert.deepEqual([v1.world.x, v1.world.y], [768, 768]);
assert.deepEqual(v1.modes, {});

const anchor = {
  x: -2048, y: 2048,
  portal: { x: -1900, y: 2048, mode: 'proun', id: 'portal:-5,5' },
  companion: { x: -2021, y: 2055 },
};
const speed = { score: 169, rowIndex: 172, jump: 0.21, approach: 0.4 };
const proun = {
  level: 8, completed: 7, hit: [true, true, false], score: 2,
  shot: { speed: 0.8, time: 0.3, angle: 0.7 }, target: { x: 0.7 }, landing: null,
};
const legacy = {
  world: {
    x: -2060, y: 2050, kind: 'black', energy: 7, total: 342, boost: 6.1,
    time: 621, distance: 21730.7, visited: [0, 8, 8, 9], record: { speed: 169, proun: 7 },
    sound: false, music: false, haptic: false, effects: false, tutorial: true, gallery: [1, 7],
    taken: { '0,-2': 255 }, visit: { '0,-2': 620 },
  },
  anchor, mode: 'proun', portal: proun,
};
const v2Storage = memory({ [V2]: legacy, [V1]: campaign });
const v2 = load(v2Storage);
assert.equal(v2.worldGenVersion, 2);
assert.equal(v2.world.total, 342);
assert.equal(v2.world.tutorial, true);
assert.equal(v2.world.energy, 7);
assert.equal(v2.world.boost, 6.1);
assert.deepEqual(v2.world.taken, {});
assert.deepEqual(v2.world.visited, [0, 8]);
assert.deepEqual(v2.anchor, anchor);
assert.equal(v2.mode, 'proun');
assert.deepEqual(v2.portal.hit, [true, true, false]);
assert.equal(v2.portal.level, 8);
assert.equal(v2.portal.completed, 7);
assert.equal(v2.portal.shot, undefined);
assert.equal(v2.portal.target, undefined);
assert.equal(v2Storage.attempts.length, 0);

const v21Storage = memory({ [V21]: legacy, [V2]: { world: { total: 11 } }, [V1]: campaign });
v21Storage.entries.set(KEY, 'not JSON');
const v21 = load(v21Storage);
assert.equal(v21.worldGenVersion, 21);
assert.deepEqual(v21.world.gallery, [1, 7]);
assert.deepEqual(v21.world.record, { speed: 169, proun: 7 });
assert.equal(v21.world.distance, 21730.7);
assert.deepEqual([v21.world.x, v21.world.y], [-2060, 2050]);
assert.deepEqual([v21.world.sound, v21.world.music, v21.world.haptic, v21.world.effects], [false, false, false, false]);
assert.deepEqual(v21.world.taken, {});
assert.deepEqual(v21.portal, proun);
assert.deepEqual(v21.modes.proun, proun);
assert.notEqual(v21.portal, v21.modes.proun);
const oldRaw = new Map(v21Storage.entries);
assert.ok(write(v21Storage, v21));
for (const key of [V1, V2, V21]) assert.equal(v21Storage.getItem(key), oldRaw.get(key));
assert.deepEqual(v21Storage.attempts, [KEY]);
assert.equal(load(v21Storage).worldGenVersion, V3Save.WORLD_GEN_VERSION);

const storage = memory();
const portalLock = { x: -1900, y: 2048, mode: 'proun', until: 625, left: false };
const world = {
  ...legacy.world,
  seed: 145847201,
  worldGenVersion: V3Save.WORLD_GEN_VERSION,
  visited: [0, 14, 23, 24],
  taken: { '0,-2': 255, '1,0': 32768, '-1,-1': 2 ** 18, bad: 6 },
  visit: { '0,-2': 620, '1,0': 10 },
  dynamic: { 'grid:15,2': { x: 540.7, y: -280.2, vx: -14, vy: 31, angle: 0.6, updated: 620, broken: true } },
};
const snapshot = {
  world, mode: 'proun', portal: proun, anchor, modes: { speed },
  seenMechanics: ['impulse', 'tunnel', 'impulse', '', false], portalLock,
};
assert.ok(write(storage, snapshot));
const saved = load(storage);
assert.equal(saved.world.seed, world.seed);
assert.deepEqual(saved.world.visited, [0, 14, 23]);
assert.deepEqual(saved.world.taken, { '0,-2': 255 });
assert.deepEqual(saved.world.visit, { '0,-2': 620 });
assert.deepEqual(saved.world.dynamic, world.dynamic);
assert.deepEqual(saved.modes, { speed, proun });
assert.deepEqual(saved.anchor, anchor);
assert.deepEqual(saved.seenMechanics, ['impulse', 'tunnel']);
assert.deepEqual(saved.portalLock, portalLock);
assert.equal(saved.schemaVersion, V3Save.SCHEMA_VERSION);
assert.notEqual(saved.portal, saved.modes.proun);
saved.portal.shot.time = 1.2;
assert.equal(saved.modes.proun.shot.time, 0.3);
assert.equal(load(storage).portal.shot.time, 0.3);

const rollbackStorage = memory();
const enter = { world: { ...world, x: anchor.x, y: anchor.y }, mode: 'world', modes: { speed, proun }, transition: { phase: 'entering' } };
assert.ok(write(rollbackStorage, enter));
assert.equal(load(rollbackStorage).world.x, anchor.x);
assert.equal(load(rollbackStorage).mode, 'world');
assert.equal('transition' in load(rollbackStorage), false);
assert.deepEqual(load(rollbackStorage).modes.proun, proun);
assert.ok(write(rollbackStorage, { ...snapshot, transition: { phase: 'exiting' } }));
assert.equal(load(rollbackStorage).mode, 'proun');
assert.deepEqual(load(rollbackStorage).anchor, anchor);
assert.equal('transition' in load(rollbackStorage), false);

const beforeFailure = storage.getItem(KEY);
storage.setItem = () => { throw new Error('QuotaExceededError'); };
assert.equal(write(storage, { world: { total: 9999 } }), false);
assert.equal(storage.getItem(KEY), beforeFailure);
assert.equal(load(storage).world.total, 342);
assert.equal(write(null, { world: {} }), false);

const damaged = memory({
  [KEY]: { schemaVersion: 999, world: { total: 999 } },
  [V21]: { world: { total: 333 } },
});
assert.equal(load(damaged).world.total, 333);
damaged.entries.set(KEY, '{"schemaVersion":3,"world":{"x":-325,"y":"bad","energy":99,"total":-3,"visited":[2,23,null],"taken":{"0,0":5,"__proto__":8},"dynamic":{"__proto__":{"bad":true},"a":{"constructor":5,"angle":0.5}}},"mode":"bad"}');
const sanitized = load(damaged);
assert.deepEqual([sanitized.world.x, sanitized.world.y], [-325, 768]);
assert.equal(sanitized.mode, 'world');
assert.equal(sanitized.world.energy, 9);
assert.equal(sanitized.world.total, 0);
assert.deepEqual(sanitized.world.taken, { '0,0': 5 });
assert.deepEqual(sanitized.world.dynamic, { a: { angle: 0.5 } });
assert.equal({}.bad, undefined);

const differentWorld = memory({
  [KEY]: {
    schemaVersion: 3, worldGenVersion: 11, world: { ...world, total: 12345 },
    modes: { speed, proun },
  },
});
const generationMigration = load(differentWorld);
assert.equal(generationMigration.world.total, 12345);
assert.deepEqual(generationMigration.world.visited, [0, 14, 23]);
assert.deepEqual(generationMigration.world.taken, {});
assert.deepEqual(generationMigration.world.dynamic, {});
assert.deepEqual(generationMigration.modes, { speed, proun });
const World = require('../src/v3-world');
const Simulation = require('../src/v3-simulation');
const wall = World.gridPlan(1,0,0).objects.find(item=>item.kind==='wall'&&item.w>=20&&item.h>=20);
assert.ok(wall);
const unsafeFixture = memory({
  [V21]: {world:{x:wall.x,y:wall.y,total:137,energy:7,visited:[0,4],gallery:[2,4]},mode:'world'},
});
const relocated = Simulation.create(load(unsafeFixture).world);
assert.ok(Simulation.isSafe(relocated,relocated));
assert.ok(Math.hypot(relocated.x-wall.x,relocated.y-wall.y)>0);
assert.ok(Math.hypot(relocated.x-wall.x,relocated.y-wall.y)<210);
assert.equal(relocated.total,137);
assert.equal(relocated.energy,7);
assert.deepEqual(relocated.gallery,[2,4]);
console.log('V3 saves: legacy migration, atomic snapshots, portal state, sanitation and quota passed');
