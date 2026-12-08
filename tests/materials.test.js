'use strict';

const assert = require('node:assert/strict');
const Physics = require('../src/v3-physics.js');
const Materials = require('../src/v3-materials.js');
const Simulation = require('../src/v3-simulation.js');
const dt = Physics.fixedStep;
const near = (a, b, delta = 0.001) => assert.ok(Math.abs(a - b) <= delta, `${a} vs ${b}`);

function state() {
  return {
    time: 0, energy: 7, total: 40, boost: 2, guard: 0, viscous: 0,
    dynamic: Object.create(null), waves: [], fragments: [], cascade: [], companion: { x: 200, y: 200 },
  };
}

function object(material, extra = {}) {
  return { id: material, material, shape: 'box', x: 0, y: 0, w: 20, h: 60, a: 0,
    vx: 0, vy: 0, omega: 0, solid: true, ...extra };
}

function actor(kind, extra = {}) {
  return { kind, x: -20.35, y: 0, vx: 180, vy: 0, half: 10, ...extra };
}

function move(world, body, shapes, events) {
  world.time += dt;
  const result = Physics.move(body, shapes, dt, contact => Materials.materialContact(world, body, Physics, contact, shapes, events));
  assert.ok(result.safe, 'material body separated from its colliders');
  for (const contact of result.contacts) {
    if (contact.phase === 'exit' && contact.shape.material === 'conveyor') {
      Materials.materialContact(world, body, Physics, contact, shapes, events);
    }
  }
  return result.contacts;
}

function advance(world, body, shapes, events, seconds) {
  for (let time = 0; time < seconds - dt / 2; time += dt) {
    world.time += dt;
    Materials.advanceEffects(world, body, Physics, shapes, dt, events);
    assert.ok(world.waves.length <= Materials.limits.waves);
    assert.ok(world.cascade.length <= Materials.limits.events);
    assert.ok(world.fragments.length <= Materials.limits.fragments);
  }
}

function verifyLaunchers(kind) {
  const scale = kind === 'black' ? 160 * .85 : 200;
  for (const [material, gain] of [['booster', 3.7], ['catapult', 5]]) {
    const world = state(), hero = actor(kind), events = [];
    const sensor = object(material, { solid: false, axis: Math.PI / 2 });
    assert.ok(move(world, hero, [sensor], events).some(c => c.enter));
    near(hero.vy, scale * gain);
    near(hero.vx, 180);
    assert.equal(events.length, 1);
    const continued = move(world, hero, [sensor], events);
    assert.ok(continued.some(c => c.phase === 'stay'));
    assert.equal(events.length, 1, 'held sensor does not launch a second time');
    hero.x = -100;
    assert.ok(move(world, hero, [sensor], events).some(c => c.phase === 'exit'));
    Object.assign(hero, { x: -20.35, y: 0, vx: 180, vy: 0 });
    move(world, hero, [sensor], events);
    assert.equal(events.length, 1, 'exit/re-enter still respects cooldown');
    world.time += 1.1;
    hero.x = -100;
    move(world, hero, [sensor], events);
    Object.assign(hero, { x: -20.35, y: 0, vx: 180, vy: 0 });
    move(world, hero, [sensor], events);
    assert.equal(events.length, 2);
    near(hero.vy, scale * gain);
  }

  const spring = object('spring', { axis: Math.PI, w: 16 });
  const world = state(), events = [];
  const hero = actor(kind, { x: -18.35, vx: 220 });
  move(world, hero, [spring], events);
  const stored = world.dynamic[spring.id];
  assert.ok(stored.releaseAt - world.time >= .12 && stored.releaseAt - world.time <= .35);
  assert.ok(Math.abs(hero.vx) < 70);
  advance(world, hero, [spring], events, .36);
  assert.ok(hero.vx < -scale * 2.2);
  assert.equal(stored.releaseAt, 0);
  assert.equal(events.filter(e => e.strength === 4).length, 1);
}

function verifySolids(kind) {
  for (const [material, expected] of [['rigid', 0], ['elastic', -.94], ['reflector', -1.15], ['phase', -.58]]) {
    const world = state(), events = [];
    const hero = actor(kind, { vx: 180, vy: 35 });
    move(world, hero, [object(material)], events);
    near(hero.vx, 180 * expected);
    assert.ok(hero.vy > 30, material + ' preserves direction tangent to the normal');
  }

  const phaseWorld = state(), pass = actor(kind);
  move(phaseWorld, pass, [object('phase', { solid: false })], []);
  assert.ok(pass.x > -20 && pass.vx === 180);
  const brake = actor(kind, { vy: 70 });
  move(state(), brake, [object('brake')], []);
  assert.ok(brake.vy < 20);

  const plate = object('compression', { vx: -110 });
  const pushed = actor(kind, { vx: 0 });
  move(state(), pushed, [plate], []);
  assert.ok(pushed.x < -20.75 && pushed.vx < -100, 'closing plate transfers normal speed');

  const hazard = object('hazard', { harm: false });
  const world = state(), hero = actor(kind), events = [];
  move(world, hero, [hazard], events);
  assert.equal(world.energy, 7);
  Object.assign(hero, actor(kind));
  hazard.harm = true;
  move(world, hero, [hazard], events);
  assert.equal(world.energy, kind === 'black' ? 6 : 5);
  assert.equal(world.total, 40);
  assert.equal(world.boost, 0);
  const charge = world.energy;
  Object.assign(hero, actor(kind));
  move(world, hero, [hazard], events);
  assert.equal(world.energy, charge);
  assert.equal(events.filter(e => e.material === 'hazard').length, 1);
}

function verifyObjectReactions(kind) {
  const movable = object('movable', { z: 0 });
  const moved = state(), hero = actor(kind, { y: 13 }), events = [];
  move(moved, hero, [movable], events);
  assert.ok(moved.dynamic[movable.id].vx > 0);
  advance(moved, hero, [movable], events, .12);
  const shifted = Materials.applyPatch(movable, moved.dynamic[movable.id], moved.time).x;
  assert.ok(shifted > 0);
  advance(moved, hero, [movable], events, 6);
  assert.ok(Math.abs(Materials.applyPatch(movable, moved.dynamic[movable.id], moved.time).x) < .2);
  assert.equal(moved.energy, 7);

  const mirror = object('mirror', { link: 'symmetric' });
  const peer = object('mirror', { id: 'peer', x: 80, link: mirror.link });
  const mirrored = state();
  move(mirrored, actor(kind), [mirror, peer], []);
  assert.ok(mirrored.dynamic[mirror.id].vx > 0 && mirrored.dynamic[peer.id].vx < 0);

  const rotor = object('rotor', { h: 90 });
  const center = state(), end = state();
  move(center, actor(kind), [rotor], []);
  move(end, actor(kind, { y: 28 }), [rotor], []);
  assert.ok(Math.abs(end.dynamic[rotor.id].omega) > Math.abs(center.dynamic[rotor.id].omega));

  const chain = Array.from({ length: 5 }, (_, i) =>
    object('linked', { id: 'link' + i, link: 'chain', linkOrder: i, x: i * 44 }));
  const linked = state(), chainEvents = [];
  move(linked, actor(kind), chain, chainEvents);
  assert.equal(linked.cascade.length, 4);
  advance(linked, actor(kind), chain, chainEvents, .45);
  assert.equal(linked.cascade.length, 0);
  assert.ok(chain.slice(1).every(piece => linked.dynamic[piece.id]?.vx > 0));
  assert.equal(chainEvents.length, 5);

  const fragile = object('fragile');
  const fragWorld = state(), weak = actor(kind, { vx: 75 });
  move(fragWorld, weak, [fragile], []);
  assert.ok(fragWorld.dynamic[fragile.id].damage > 0);
  assert.equal(fragWorld.fragments.length, 0);
  const strong = actor(kind, { vx: 260 });
  move(fragWorld, strong, [fragile], []);
  assert.equal(fragWorld.dynamic[fragile.id].broken, true);
  assert.equal(fragWorld.fragments.length, 6);
  Object.assign(strong, actor(kind, { vx: 500 }));
  move(fragWorld, strong, [fragile], []);
  assert.equal(fragWorld.fragments.length, 6, 'same object cannot fracture twice');
  advance(fragWorld, strong, [fragile], [], 1.3);
  assert.equal(fragWorld.fragments.length, 0);

  const transform = object('transform', { a: 0 });
  const changed = state();
  move(changed, actor(kind, { vx: 400 }), [transform], []);
  const split = Materials.split(Materials.applyPatch(transform, changed.dynamic[transform.id], changed.time));
  assert.deepEqual(split.map(s => s.material).sort(), ['elastic', 'movable']);
  assert.ok(split[0].x < transform.x && split[1].x > transform.x);
  assert.ok(split.every(s => s.solid && s.id !== transform.id));
}

function verifyFieldReactions(kind) {
  const center = actor(kind, { x: 0, y: 0, vx: 0 });
  const magnet = object('magnetic', { x: 30, polarity: 1 });
  Materials.areaEffect(state(), center, [magnet], dt, { x: 0, y: 0 });
  assert.equal(Math.sign(center.vx), kind === 'black' ? 1 : -1);
  const world = state(), hit = actor(kind);
  move(world, hit, [object('magnetic', { polarity: 1 })], []);
  assert.equal(world.dynamic.magnetic.polarity, -1);

  const gravity = object('gravity', { x: 30 });
  const attraction = actor(kind, { x: 0, y: 0, vx: 0 });
  Materials.areaEffect(state(), attraction, [gravity], dt, { x: 0, y: 0 });
  assert.ok(attraction.vx > 0);
  const repelling = actor(kind, { x: 0, y: 0, vx: 0 });
  Materials.areaEffect(state(), repelling, [{ ...gravity, repel: true }], dt, { x: 0, y: 0 });
  near(repelling.vx, -attraction.vx);

  const combined = actor(kind, { x: 0, y: 0, vx: 0 });
  const flow = object('flow', { solid: false, axis: 0 });
  const conveyor = object('conveyor', { solid: false, axis: Math.PI / 2 });
  const area = Materials.areaEffect(state(), combined, [flow, conveyor], dt, { x: 0, y: 0 });
  assert.ok(combined.vx > 0 && combined.vy > 0 && area.transported);
  const counter = actor(kind, { x: 0, y: 0, vx: 0 });
  Materials.areaEffect(state(), counter, [{ ...flow, axis: Math.PI }], dt, { x: 0, y: 0 });
  near(counter.vx, -combined.vx);
  const beltExit = actor(kind);
  const beltState = state(), beltEvents = [];
  move(beltState, beltExit, [conveyor], beltEvents);
  assert.equal(beltExit.vy, 0);
  beltExit.x = 24;
  assert.ok(move(beltState, beltExit, [conveyor], beltEvents).some(c => c.phase === 'exit'));
  assert.ok(beltExit.vy > 250);
  assert.equal(beltEvents.length, 1);

  const inside = actor(kind, { x: 0, y: 0, vx: 0 });
  const slick = object('slick', { solid: false }), viscous = object('viscous', { solid: false });
  assert.ok(Materials.areaEffect(state(), inside, [slick], dt, { x: 0, y: 0 }).damping < .3);
  const stopped = state();
  assert.ok(Materials.areaEffect(stopped, inside, [viscous], dt, { x: 1, y: 0 }).dragged);
  let dragged = true, attempts = 0;
  while (dragged && attempts++ < 240) dragged = Materials.areaEffect(stopped, inside, [viscous], dt, { x: 1, y: 0 }).dragged;
  assert.ok(!dragged && attempts * dt <= 2);

  const resonant = object('resonant'), second = object('resonant', { id: 'second', x: -100 });
  const ripple = state(), events = [];
  move(ripple, actor(kind), [resonant], events);
  move(ripple, actor(kind, { x: -120.35 }), [second], events);
  assert.equal(ripple.waves.length, 2);
  const receiver = actor(kind, { x: 60, y: 0, vx: 0 });
  advance(ripple, receiver, [resonant, second], events, .7);
  assert.equal(ripple.waves.length, 0);
  assert.ok(receiver.vx > 400 && receiver.vx <= Physics.maxSpeed(receiver));
  assert.equal(events.filter(e => e.strength === 3 && e.material === 'resonant').length, 4, 'two contacts and two wave fronts');
}

function verifyExternalMomentum(kind) {
  for (const boost of [0, 3]) {
    const world = Simulation.create({ kind, boost });
    Materials.launch(Physics, world, 0, 3.7);
    const initial = world.vx;
    for (let frame = 0; frame < 30; frame++) Simulation.step(world, dt, { x: 0, y: 1 });
    assert.ok(world.vx / initial > .70, 'external speed persists for the first 0.25 s with steering');
    assert.ok(world.vy > 100 && world.y > 768, 'the hero can steer across the launch direction');
    assert.ok(Math.hypot(world.vx, world.vy) <= Physics.maxSpeed(world));
  }
}

for (const kind of ['red', 'black']) {
  verifyLaunchers(kind);
  verifySolids(kind);
  verifyObjectReactions(kind);
  verifyFieldReactions(kind);
  verifyExternalMomentum(kind);
}

const massResults = ['red', 'black'].map(kind => {
  const world = state(), fragile = object('fragile');
  move(world, actor(kind, { vx: 130 }), [fragile], []);
  return !!world.dynamic.fragile.broken;
});
assert.deepEqual(massResults, [false, true], 'destruction uses mass and speed');
console.log('Material directions, cooldown, physical surfaces, two heroes, chain and combined wave reactions passed');
