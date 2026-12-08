'use strict';

const assert = require('node:assert/strict');
const P = require('../src/v3-physics.js');
const near = (a, b, delta = 0.001) => assert.ok(Math.abs(a - b) <= delta, `${a} vs ${b}`);
const body = (x, y, vx = 0, vy = 0, kind = 'red') => ({ x, y, vx, vy, kind, half: 10 });
const box = (fields = {}) => ({ id: 'wall', shape: 'box', x: 0, y: 0, w: 12, h: 220, solid: true, material: 'rigid', ...fields });

function testMaterialContract() {
 const square = body(-21, 0, 1000, 120);
 const thin = box();
 const trigger = box({ id: 'trigger', solid: false, material: 'booster', x: -9, w: 1 });
 const hidden = box({ id: 'hidden', solid: false, x: 34 });
 const hit = [];
 let outcome = P.move(square, [thin, hidden, trigger], P.fixedStep, event => {
  hit.push(event);
  return { restitution: 0 };
 });
 assert.equal(outcome.safe, true);
 assert.deepEqual(hit.map(e => e.shape.id), ['trigger', 'wall']);
 assert.ok(hit.every(e => e.phase === 'enter' && e.enter && e.toi >= 0));
 near(hit[1].nx, -1);
 near(hit[1].ny, 0);
 near(hit[1].speed, 1000);
 near(hit[1].pointX, -6);
 near(square.x, -16);
 near(square.vx, 0);
 near(square.vy, 120);

 square.vx = 100;
 outcome = P.move(square, [thin], P.fixedStep, event => {
  assert.equal(event.phase, 'stay');
  assert.equal(event.enter, false);
 });
 assert.ok(outcome.contacts.some(e => e.shape.id === 'hidden') === false);
 square.vx = -150;
 outcome = P.move(square, [thin], P.fixedStep);
 assert.ok(outcome.contacts.some(e => e.shape.id === 'wall' && e.phase === 'exit'));

 const passing = body(-18, 0, 1200, 0);
 const gates = P.move(passing, [thin], P.fixedStep, () => ({ pass: true }));
 near(passing.x, -8);
 assert.equal(gates.safe, true);
 assert.ok(gates.contacts.some(e => e.shape.id === 'wall'));

 const crossing = body(-15, 0, 1200, 0);
 const sensor = box({ id: 'sensor', w: 1, solid: false });
 const crossed = P.move(crossing, [sensor], 0.03);
 assert.deepEqual(crossed.contacts.map(contact => contact.phase), ['enter', 'exit']);
 near(crossing.x, 21);

 const reflecting = body(-20, 0, 900, 0);
 const moving = box({ vx: -90, restitution: 1 });
 const bounce = P.move(reflecting, [moving], P.fixedStep);
 assert.ok(bounce.contacts.length > 0);
 near(reflecting.vx, -1080);
 assert.ok(reflecting.x < -18);

 const driven = body(0, 0, 0, 0, 'black');
 P.impulse(driven, 2000, 2000);
 near(Math.hypot(driven.vx, driven.vy), 1000);
 P.impulse(driven, -100, 0);
 assert.ok(driven.vx < driven.vy);
 P.reset(driven);
}

function testGeometry() {
 const circle = { id: 'disc', shape: 'circle', x: 0, y: 0, r: 12, solid: true };
 assert.equal(P.overlap(body(20, 20), circle), false);
 assert.equal(P.overlap(body(16, 16), circle), true);
 const sample = body(-20, -20, 700, 700);
 const swept = P.sweep(sample, circle, P.fixedStep);
 assert.ok(swept && swept.toi > 0);
 near(swept.nx, -Math.SQRT1_2);
 near(swept.ny, -Math.SQRT1_2);
 P.move(sample, [circle], P.fixedStep, () => ({ restitution: 1 }));
 assert.ok(sample.vx < 0 && sample.vy < 0);
 const expanding = body(22.5, 0);
 P.move(expanding, [{ ...circle, radialSpeed: 360 }], P.fixedStep);
 assert.ok(expanding.x >= 25);
 assert.ok(expanding.vx >= 350);

 const rotor = box({ w: 90, h: 12, a: 0, omega: 10 });
 const stationary = body(39, 18);
 const turn = P.move(stationary, [rotor], P.fixedStep);
 assert.ok(turn.contacts.some(e => e.shape.id === 'wall'));
 assert.ok(stationary.y > 18 && stationary.vy > 100);
 assert.ok(turn.safe);
 const edge = box({ id: 'edge', x: -700, y: -320, w: 12, h: 1200 });
 const index = P.spatialHash([edge, circle]);
 const indexed = body(-721, -320, 1000);
 const indexedHit = P.move(indexed, index, P.fixedStep);
 assert.ok(indexedHit.contacts.some(e => e.shape.id === 'edge'));
 near(indexed.x, -716);
}

function runHighSpeedMatrix() {
 let state = 0x28f068ad;
 const random = () => {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return state / 4294967296;
 };
 let impacts = 0;
 for (let i = 0; i < 1200; i++) {
  const hz = [30, 60, 120][i % 3];
  const kind = i % 2 ? 'black' : 'red';
  const angle = random() * Math.PI * 2;
  const nx = Math.cos(angle), ny = Math.sin(angle);
  const x = (random() - 0.5) * 4000, y = (random() - 0.5) * 4000;
  const translation = i % 3 === 0 ? 0 : (random() - 0.5) * 100;
  const omega = i % 3 === 2 ? (random() - 0.5) * 2.8 : 0;
  const speed = 180 + random() * 1020;
  const separation = 6 + 10 * (Math.abs(nx) + Math.abs(ny)) + 3 + random() * 10;
  const tangent = (random() - 0.5) * 24;
  const square = body(x - nx * separation - ny * tangent, y - ny * separation + nx * tangent, nx * speed, ny * speed, kind);
  let impacted = false, elapsed = 0, accumulator = 0;
  for (let frame = 0; frame < hz / 6; frame++) {
   accumulator += 1 / hz;
   while (accumulator >= P.fixedStep - 1e-10) {
    const wall = box({
     x: x + nx * translation * elapsed,
     y: y + ny * translation * elapsed,
     vx: nx * translation, vy: ny * translation,
     a: angle + omega * elapsed, omega, h: 180,
    });
    const output = P.move(square, [wall], P.fixedStep, () => { impacted = true; });
    elapsed += P.fixedStep;
    accumulator -= P.fixedStep;
    const final = {
     ...wall,
     x: wall.x + wall.vx * P.fixedStep,
     y: wall.y + wall.vy * P.fixedStep,
     a: wall.a + omega * P.fixedStep,
    };
    const relative = (square.x - final.x) * Math.cos(final.a) + (square.y - final.y) * Math.sin(final.a);
    assert.ok(output.safe, `case ${i} must resolve overlap`);
    assert.ok(relative < 0 && !P.overlap(square, final), `case ${i} tunnelled or remained embedded`);
    assert.ok(Number.isFinite(square.x) && Number.isFinite(square.y), `case ${i} produced a non-finite position`);
   }
  }
  if (impacted) impacts++;
 }
 assert.equal(impacts, 1200);
 console.log('1200 swept wall encounters passed at 30/60/120 Hz with static, translating and rotating walls');
}

function runMovingWallStability() {
 const square = body(0, 0);
 const obstacles = Array.from({ length: 16 }, (_, i) =>
  box({ id: i, x: (i % 4 - 1.5) * 75, y: (Math.floor(i / 4) - 1.5) * 75, h: 55 }));
 for (let i = 0; i < 72000; i++) {
  const time = i * P.fixedStep;
  square.vx += Math.cos(time * 2.7) * 3;
  square.vy += Math.sin(time * 1.9) * 3;
  // Return toward the moving walls whenever the actor leaves their field.
  if (Math.abs(square.x) > 185) square.vx = -Math.sign(square.x) * 350;
  if (Math.abs(square.y) > 185) square.vy = -Math.sign(square.y) * 350;
  if (i % 360 === 0) P.impulse(square, 730 * Math.sin(time), 730 * Math.cos(time));
  const shapes = obstacles.map((shape, index) => {
   const phase = time + index, sin = Math.sin(phase), cos = Math.cos(phase);
   return { ...shape, x: shape.x + 5 * sin, vx: 5 * cos, a: 0.4 * sin, omega: 0.4 * cos };
  });
  const result = P.move(square, shapes, P.fixedStep, () => ({ restitution: 0.7 }));
  assert.ok(result.safe && !result.recovered && Number.isFinite(square.x) && Number.isFinite(square.y),
   'moving wall stability failed at step ' + i);
 }
 console.log('600 s of fixed steps through moving and rotating walls passed without recovery');
}

testMaterialContract();
testGeometry();
runHighSpeedMatrix();
runMovingWallStability();
console.log('Contact lifecycle, materials callback, speed limits, circles and indexed broadphase passed');
