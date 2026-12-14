'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const hole = require('../src/v3-black-hole.js');
const rules = require('../src/infinity-rules.js');
const portalsSource = fs.readFileSync(path.join(__dirname, '../src/infinity-portals.js'), 'utf8');
const portals = new Function('InfinityRules', portalsSource + '\nreturn InfinityPortals;')(rules);

const speed = { x: 504, y: -322, mode: 'speed' };
const proun = { x: -340, y: 120, mode: 'proun' };
const inward = { x: -1, y: 0 };
const outward = { x: 1, y: 0 };
const copy = value => JSON.parse(JSON.stringify(value));
const view = { w: 390, h: 844, top: 130, bottom: 836, kind: 'red' };
const at = (portal, x, y = 0) => ({ x: portal.x + x, y: portal.y + y });
const dt = 1 / 120;

function checkApproach(portal, kind) {
  function simulate(direction, start) {
    const body = { ...at(portal, start), kind };
    let vx = 0;
    for (let frame = 0; frame < 360; frame++) {
      const previous = { ...body };
      const target = direction.x * (kind === 'red' ? 200 : 160);
      vx += (target - vx) * (1 - Math.exp(-dt * (kind === 'red' ? 14 : 6)));
      vx += hole.force(portal, body, direction).x * dt;
      body.x += vx * dt;
      if (hole.capture(portal, previous, body, direction)) return { entered: true, body };
    }
    return { entered: false, body };
  }

  assert.equal(simulate(inward, 160).entered, true);
  const escaping = simulate(outward, 25);
  assert.equal(escaping.entered, false);
  assert(escaping.body.x - portal.x > hole.FIELD);
  const floating = simulate({ x: 0, y: 0 }, 70);
  assert.equal(floating.entered, false);
  assert(floating.body.x - portal.x < 70);
}

for (const portal of [speed, proun]) {
  const close = hole.force(portal, { ...at(portal, 30), kind: 'red' });
  const far = hole.force(portal, { ...at(portal, 160), kind: 'red' });
  assert(close.x < far.x && far.x < 0);
  assert.equal(hole.force(portal, { ...at(portal, 30), kind: 'black' }).x, close.x / 2);
  assert.deepEqual(hole.force(portal, at(portal, hole.FIELD)), { x: 0, y: 0 });
  assert(hole.force(portal, at(portal, 30), outward).x > close.x);
  for (const kind of ['red', 'black']) checkApproach(portal, kind);

  // The segment crosses the entire horizon at 1200 units/s even when its endpoints are outside.
  const start = at(portal, 40);
  const end = at(portal, 40 - 1200 / 15);
  assert.deepEqual(hole.crossing(portal, start, end), at(portal, hole.HORIZON));
  assert.equal(hole.capture(portal, start, end, inward), true);
  assert.equal(hole.capture(portal, start, end, outward), false);
  assert.equal(hole.capture(portal, start, end, { x: 0, y: 0 }), false);
  assert.equal(hole.capture(portal, start, end, { x: -1 }), false);
  assert.equal(hole.capture(portal, start, end, inward, true), false);
  assert.equal(hole.capture(portal, at(portal, 40, 23), at(portal, -40, 23), inward), false);

  const edge = at(portal, hole.FIELD + 1);
  const point = at(portal, 70, 35);
  assert.deepEqual(hole.warp(portal, edge, 2), edge);
  assert.notDeepEqual(hole.warp(portal, point, 0), point);
  assert.notDeepEqual(hole.warp(portal, point, 0), hole.warp(portal, point, 1));
  assert.deepEqual(hole.warp(portal, point, 0, 1, true), hole.warp(portal, point, 1, 1, true));
}

function drawOperations(portal, time, reduced) {
  const operations = [];
  const ctx = new Proxy({ globalAlpha: 1 }, {
    get(target, key) {
      return key in target ? target[key] : (...args) => operations.push([key, ...args]);
    },
  });
  hole.draw(ctx, portal, time, 1, reduced);
  return operations;
}

const speedArt = drawOperations(speed, 1);
const prounArt = drawOperations(proun, 1);
assert(!speedArt.some(([name]) => name === 'ellipse'));
assert(!prounArt.some(([name]) => name === 'ellipse'));
assert(prounArt.filter(([name])=>name==='lineTo').length>=500);
assert(prounArt.some(([name]) => name === 'arc'));
assert.deepEqual(drawOperations(proun, 1, true), drawOperations(proun, 2, true));

function finishMotion(state) {
  let frames = 0;
  while (!hole.advance(state, dt)) frames++;
  assert(frames > 80 && frames < 120);
  assert(hole.advance(state, dt));
  assert.equal(hole.pose(state).done, true);
}

function collectSpeedRow(saved) {
  const runner = portals.speed.create(saved);
  if (saved) {
    assert.equal(runner.score, saved.score);
    assert.equal(runner.rowIndex, saved.rowIndex);
    assert.equal(runner.distance, saved.distance);
  }
  const score = runner.score;
  const [wall, hurdle] = portals.speed.rowAt(runner.rowIndex);
  const open = 3 - wall - hurdle;
  while (runner.lane !== open) portals.speed.input(runner, open < runner.lane ? 'left' : 'right');
  let steps = 0;
  while (runner.score === score && steps++ < 400) portals.speed.update(runner, 1 / 60);
  assert.equal(runner.score, score + 1);
  for (let i = 0; i < 13; i++) portals.speed.update(runner, 1 / 60);
  assert(runner.distance > .1);
  return runner;
}

function launchProun(state, target) {
  const group = portals.proun.composition(state.level)[target];
  for (let k = 0; k < 37; k++) portals.proun.update(state, 1 / 60);
  portals.proun.input(state, 'tap', { x: 12 + 366 * group.x, y: 400 }, view);
  portals.proun.input(state, 'activate', null, view);
  assert(state.shot);
}
function landProun(state, target, level) {
  for (let j = 0; j < 300 && (state.shot || state.landing); j++) portals.proun.update(state, 1 / 60);
  assert(state.hit[target] || state.level > level);
}
function completeProunLevel(saved) {
  const state = portals.proun.create(saved);
  const level = state.level;
  if (saved) {
    assert.equal(state.level, saved.level);
    assert.equal(state.completed, saved.completed);
    assert.equal(state.shot.time, saved.shot.time);
    landProun(state, 0, level);
  } else {
    launchProun(state, 0);
    landProun(state, 0, level);
  }
  for (let i = 1; i < 3; i++) {
    launchProun(state, i);
    landProun(state, i, level);
  }
  for (let j = 0; j < 40; j++) portals.proun.update(state, 1 / 60);
  assert.equal(state.level, level + 1);
  launchProun(state, 0);
  for (let j = 0; j < 12; j++) portals.proun.update(state, 1 / 60);
  assert(state.shot && state.shot.time > 0);
  return state;
}

const modes = {};
for (let cycle = 0; cycle < 24; cycle++) {
  for (const portal of [speed, proun]) {
    const now = cycle * 8;
    const startingPoint = at(portal, 26);
    const aim = at(portal, 14);
    assert(hole.capture(portal, startingPoint, aim, inward));
    const hit = hole.crossing(portal, startingPoint, aim);
    const enter = hole.transition('enter', portal, hit);
    assert.equal(hole.pose(enter).x, hit.x);
    assert.equal(hole.pose(enter).alpha, 1);
    assert.equal(hole.advance(enter, .42), false);
    const normal = hole.pose(enter);
    const reduced = hole.pose(enter, true);
    assert(normal.zoom > 1 && normal.rotation > 0 && normal.scale < 1 && normal.warp > 1);
    assert.equal(reduced.rotation, 0);
    assert.equal(reduced.zoom, 1);
    assert.equal(reduced.scale, 1);
    const paused = copy(enter);
    assert.equal(hole.advance(enter, 0), false);
    assert.deepEqual(enter, paused);
    finishMotion({ ...enter, time: 0 });
    const checkpoint = portal.mode === 'speed'
      ? collectSpeedRow(modes.speed) : completeProunLevel(modes.proun);
    modes[portal.mode] = copy(checkpoint);

    // Block the preferred return side with a real collision rectangle expanded by the square.
    const wall = { x: portal.x + 113, y: portal.y, w: 124, h: 68, a: 0, solid: true };
    const isSafe = pos => !rules.overlap(pos, wall, 10);
    assert(!isSafe(at(portal, 135)));
    const landing = hole.landing(portal, outward, isSafe);
    assert(landing && isSafe(landing));
    assert(Math.hypot(landing.x - portal.x, landing.y - portal.y) >= hole.RETURN_MIN - 1e-8);
    assert(Math.hypot(landing.x - portal.x, landing.y - portal.y) <= hole.RETURN_MAX + 1e-8);

    const exiting = hole.transition('exit', portal, portal, landing);
    assert.equal(hole.pose(exiting).alpha, 0);
    finishMotion(exiting);
    assert.deepEqual({ x: hole.pose(exiting).x, y: hole.pose(exiting).y }, landing);
    const lock = copy(hole.lock(portal, now));
    assert(!hole.locked(lock, portal.mode === 'speed' ? proun : speed, landing, now));
    assert(hole.locked(lock, portal, landing, now + 3));
    assert(hole.locked(lock, portal, at(portal, hole.FIELD + 1), now + 1));
    assert(hole.locked(lock, portal, aim, now + 1.99));
    assert(!hole.locked(lock, portal, landing, now + 2));
  }
}
assert.equal(modes.speed.score, 24);
assert.equal(modes.proun.level, 25);
assert.equal(modes.proun.completed, 24);
assert.equal(hole.landing(speed, outward, () => false), null);

console.log('Portal model passed: pull/retreat, swept 1200 capture, local warp, reduced motion, 24 cycles per game, independent gameplay checkpoints');
