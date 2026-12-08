'use strict';

const assert = require('node:assert/strict');
const World = require('../src/v3-world');
const Physics = require('../src/v3-physics');
const Materials = require('../src/v3-materials');

const representatives = [
  'movable', 'hazard', 'reflector', 'flow', 'phase', 'mirror', 'gravity', 'elastic',
  'compression', 'catapult', 'reflector', 'fragile', 'spring', 'magnetic',
  'linked', 'rotor', 'slick', 'viscous', 'compression', 'resonant',
  'conveyor', 'phase', 'transform', 'booster',
];
const representativeShapes = new Map();
for (let cy = -34; cy <= 34; cy++) {
  for (let cx = -34; cx <= 34; cx++) {
    const { z, objects } = World.chunk(cx, cy, 97);
    if (representativeShapes.has(z)) continue;
    const candidate = objects.find(o => o.z === z && o.material === representatives[z]);
    if (candidate) representativeShapes.set(z, candidate);
  }
}
assert.equal(representativeShapes.size, World.names.length);

const dt = Physics.fixedStep;
const atTime = o => {
  for (let i = 0; i < 80; i++) {
    const shape = World.shape(o, i * .1);
    if (o.material === 'hazard' && !shape.harm) continue;
    if (o.material === 'phase' && !shape.solid) continue;
    return shape;
  }
  throw Error('Could not find active phase for ' + o.id);
};
const fixture = companion => ({
  time: dt, total: 40, energy: 7, boost: 0, guard: 0, viscous: 0,
  waves: [], fragments: [], cascade: [], dynamic: Object.create(null), companion,
});
const softFields = new Set(['slick', 'viscous', 'conveyor']);

for (const [region, original] of representativeShapes) {
  const shape = { ...atTime(original), vx: 0, vy: 0, omega: 0, radialSpeed: 0 };
  const extent = Math.max(shape.w, shape.h, shape.r * 2);
  for (const kind of ['red', 'black']) {
    const body = { kind, half: 10, x: shape.x - extent - 60, y: shape.y, vx: 420, vy: 0 };
    const nearby = [shape];
    const record = fixture({ x: shape.x - 26, y: shape.y });
    const effects = [];
    const contact = collision => Materials.materialContact(record, body, Physics, collision, nearby, effects);
    const missed = Physics.move(body, nearby, dt, contact);
    assert.equal(missed.contacts.length, 0, World.names[region] + ' no reaction out of range');
    assert.equal(effects.length, 0);
    assert.equal(record.energy, 7);

    if (softFields.has(shape.material)) {
      body.x = shape.x;
      body.vx = 0;
      const field = Materials.areaEffect(record, body, nearby, dt, { x: 1, y: 0 });
      if (shape.material === 'slick') assert.ok(field.damping < .3);
      if (shape.material === 'viscous') assert.ok(field.dragged);
      if (shape.material === 'conveyor') assert.ok(field.transported && Math.hypot(body.vx, body.vy) > 0);
      continue;
    }

    const probe = Physics.sweep(body, shape, 5);
    assert.ok(probe, World.names[region] + ' generated target intersects a real path');
    body.x += body.vx * Math.max(0, probe.toi - dt / 2);
    const result = Physics.move(body, nearby, dt, contact);
    assert.ok(result.contacts.some(e => e.id === shape.id || e.shape.id === shape.id), World.names[region]);
    assert.ok(result.safe && Number.isFinite(body.vx) && Number.isFinite(body.vy));
    const patch = record.dynamic[shape.id];
    switch (shape.material) {
      case 'movable': case 'mirror': case 'linked': case 'rotor':
        assert.ok(patch && (patch.vx || patch.vy || shape.material === 'rotor'));
        break;
      case 'fragile': case 'transform':
        assert.ok(patch.broken && record.fragments.length > 0);
        break;
      case 'magnetic':
        assert.equal(patch.polarity, -shape.polarity);
        break;
      case 'spring':
        assert.ok(patch.releaseAt > record.time);
        break;
      case 'resonant':
        assert.equal(record.waves.length, 1);
        break;
      case 'hazard':
        assert.equal(record.energy, kind === 'black' ? 6 : 5);
        assert.equal(record.total, 40);
        break;
      case 'booster': case 'catapult': case 'flow':
        assert.ok(effects.some(event => event.material === shape.material));
        break;
      default:
        assert.ok(body.vx < 400, World.names[region] + ' resolves instead of passing through');
    }
  }
}

console.log('24 generated areas: positive and out-of-range controls, red and black heroes');
