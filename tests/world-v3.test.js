'use strict';

const assert = require('node:assert/strict');
const W = require('../src/v3-world.js');

const START = {x: 768, y: 768};
const HALF = W.HERO_SIDE / 2 + 1;
const N = W.MACRO / W.CELL;
const testedSeeds = 128;

function clear(x, y, shapes, half = HALF) {
  return shapes.every(shape => {
    if (!shape.solid) return true;
    if (shape.shape === 'circle') return Math.hypot(shape.x - x, shape.y - y) >= shape.r + half;
    const c = Math.cos(shape.a);
    const s = Math.sin(shape.a);
    const dx = x - shape.x;
    const dy = y - shape.y;
    return Math.abs(dx * c + dy * s) >= shape.w / 2 + half ||
      Math.abs(-dx * s + dy * c) >= shape.h / 2 + half;
  });
}

function gridReach(plan, t) {
  const shape = plan.objects.map(object => W.shape(object, t));
  const xy = index => [plan.ox + (index % N + .5) * W.CELL, plan.oy + (Math.floor(index / N) + .5) * W.CELL];
  const start = plan.entrance * N;
  const seen = new Set([start]);
  const queue = [start];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const cell = queue[cursor];
    const column = cell % N;
    const [x, y] = xy(cell);
    for (const next of [cell - N, cell + N, column > 0 ? cell - 1 : -1, column < N - 1 ? cell + 1 : -1]) {
      if (!plan.cells.has(next) || seen.has(next)) continue;
      const [tx, ty] = xy(next);
      if (!clear((tx + x) / 2, (ty + y) / 2, shape) || !clear(tx, ty, shape)) continue;
      queue.push(next);
      seen.add(next);
    }
  }
  return seen;
}

function checkBoundary(plan) {
  const shapes = plan.objects.map(o => W.shape(o, 0));
  for (let i = 0; i < N; i++) {
    const center = (i + .5) * W.CELL;
    assert.equal(clear(plan.ox, plan.oy + center, shapes), i === plan.entrance);
    assert.equal(clear(plan.ox + W.MACRO, plan.oy + center, shapes), i === plan.exit);
    assert.equal(clear(plan.ox + center, plan.oy, shapes), false);
    assert.equal(clear(plan.ox + center, plan.oy + W.MACRO, shapes), false);
  }
}

for (let seed = 0; seed < testedSeeds; seed++) {
  // Alternate negative macro coordinates, where modulo and shared-edge errors used to hide.
  const mx = seed % 2 === 0 ? 1 : -6;
  const my = seed % 2 === 0 ? 0 : -3;
  const plan = W.gridPlan(mx, my, seed);
  const gates = plan.objects.filter(o => o.kind === 'gate');
  const openAt = .6 - plan.gatePhase;
  const closedAt = 3.46 - plan.gatePhase;
  const warningAt = 2.45 - plan.gatePhase;
  const closingAt = 3.13 - plan.gatePhase;
  assert.ok(plan.gatePeriod >= 4 && plan.gatePeriod <= 7);
  assert.ok(gates.every(o => W.shape(o, openAt).opening === W.CORRIDOR));
  assert.ok(gates.every(o => W.shape(o, closedAt).opening === 0));
  assert.ok(gates.every(o => W.shape(o, warningAt).warn));
  assert.ok(gates.every(o => Math.abs(W.shape(o, closingAt).vy) > 10));
  const exit = plan.exit * N + N - 1;
  assert.ok(gridReach(plan, openAt).has(exit), `grid ${seed}: open path`);
  assert.equal(gridReach(plan, openAt).size, plan.cells.size, `grid ${seed}: all traversable branches connected`);
  assert.ok(!gridReach(plan, closedAt).has(exit), `grid ${seed}: blocked and no internal bypass`);
  for (const pocket of plan.pockets) {
    for (const t of [openAt, closingAt, closedAt]) assert.ok(clear(pocket.x, pocket.y, plan.objects.map(o => W.shape(o, t))));
  }
  checkBoundary(plan);

  const fracture = W.fracturePlan(mx, my, seed);
  checkBoundary(fracture);
  for (const throat of fracture.chokes) {
    const plates = fracture.objects.filter(o => o.kind === 'fracture' && o.throat.x === throat.x);
    assert.equal(plates.length, 2);
    function at(t) { return plates.map(plate => W.shape(plate, t - throat.phase)); }
    const geometryOpen = at(.5);
    const geometryClosed = at(4.5);
    const actualWidth = ([upper, lower]) => lower.y - lower.h / 2 - upper.y - upper.h / 2;
    assert.equal(actualWidth(geometryOpen), 84);
    assert.equal(actualWidth(geometryClosed), 12);
    assert.ok(at(2.7).every(o => o.warn));
    assert.ok(at(3.75)[0].vy > 0 && at(3.75)[1].vy < 0);
    for (const heroSpeed of [160, 200]) {
      assert.ok((throat.width + HALF * 2) / heroSpeed + .4 < 2.46, 'clearance and recovery fit in safe window');
    }
    for (let x = throat.escapes[0].x; x <= throat.escapes[1].x; x += 2) {
      assert.ok(clear(x, throat.y, geometryOpen), 'continuous corridor at the open phase');
    }
    for (let y = fracture.oy + 4; y <= fracture.oy + W.MACRO; y += 4) {
      assert.ok(!clear(throat.x, y, geometryClosed), 'no lateral path at the closed phase');
    }
    for (const pocket of throat.escapes) {
      for (const point of [.5, 3.75, 4.5]) {
        assert.ok(clear(pocket.x, pocket.y, fracture.objects.map(o => W.shape(o, point - throat.phase))));
      }
    }
  }
}
console.log(`${testedSeeds} grid and fracture seeds: all paths, closed geometry, perimeters, pockets and wall velocities passed`);

for (const seed of [0, 1, 20261208]) {
  const areas = new Set();
  for (let j = -20; j <= 20; j++) {
    for (let i = -20; i <= 20; i++) areas.add(W.area(i * 677 + 19, j * 692 + 31, seed));
  }
  assert.equal(areas.size, W.names.length);
}
assert.equal(W.names.length, 24);

const families = Array.from({length: W.names.length}, () => new Set());
const variants = new Set();
for (let cy = -36; cy <= 36; cy++) {
  for (let cx = -36; cx <= 36; cx++) {
    const chunk = W.chunk(cx, cy, 97);
    families[chunk.z].add(chunk.family);
    if (chunk.z === 23 && chunk.objects.length > 1) {
      const owned = chunk.objects.filter(o => o.id.startsWith('object:'));
      if (owned.length) variants.add(owned.map(o => o.material).join(','));
    }
    assert.equal(chunk.objects.length, new Set(chunk.objects.map(o => o.id)).size);
  }
}
assert.ok(families.every(f => f.size >= 3), `family counts: ${families.map(f => f.size)}`);
assert.equal(families[23].size, 6);
assert.equal(variants.size, 6);
assert.deepEqual(W.chunk(-34, 21, 97), W.chunk(-34, 21, 97));
assert.ok(W.chunk(2, 2).dots.length > 0);
assert.ok(clear(START.x, START.y, W.chunk(2, 2).objects.map(o => W.shape(o, 0))));

for (const [cx, cy, mode] of [[-2, 2, 'speed'], [2, -2, 'proun']]) {
  const portal = W.chunk(cx, cy).portal;
  assert.equal(portal.mode, mode);
  for (let x = cx - 1; x <= cx + 1; x++) {
    for (let y = cy - 1; y <= cy + 1; y++) {
      for (const object of W.chunk(x, y).objects) {
        for (const t of [0, 1, 2, 3, 4, 5]) {
          const s = W.shape(object, t);
          assert.ok(Math.hypot(s.x - portal.x, s.y - portal.y) > 170 +
            (s.shape === 'circle' ? s.r : Math.hypot(s.w, s.h) / 2));
        }
      }
    }
  }
}
const cols = [4, 5, 6, 7];
const samples = cols.flatMap(cx => [0, 1, 2, 3].map(cy => W.chunk(cx, cy)));
for (const sample of samples) {
  for (const object of sample.objects) {
    if (object.x - object.w / 2 < (sample.cx + 1) * W.CHUNK && object.x + object.w / 2 > (sample.cx + 1) * W.CHUNK) {
      const matches = W.chunk(sample.cx + 1, sample.cy).objects.filter(candidate => candidate.id === object.id);
      assert.equal(matches.length, 1);
      assert.deepEqual(matches[0], object);
    }
  }
  for (const d of sample.dots) {
    for (const time of [0, 1, 2.2, 3.3, 4.5, 5.6]) {
      assert.ok(clear(d.x, d.y, sample.objects.map(o => W.shape(o, time)), 4), 'grid energy stays clear of walls');
    }
  }
}
console.log('24 zones, 3+ families each, 6 syntheses, deterministic shared chunk geometry, and both safe portal sites passed');

const S = require('../src/v3-simulation.js');
const grid = W.gridPlan(1, 0);
const throat = W.fracturePlan(0, 1).chokes[0];
function simulate(body, seconds, dir) {
  const materials = new Set();
  for (let i = 0; i < Math.round(seconds / S.fixedStep); i++) {
    const event = S.step(body, S.fixedStep, dir);
    for (const result of event.materials) materials.add(result.material);
    assert.ok(Number.isFinite(body.x) && Number.isFinite(body.y), 'finite position under moving contacts');
  }
  return materials;
}
for (const kind of ['red', 'black']) {
  const gridOpen = grid.gatePeriod - grid.gatePhase + .4;
  for (const side of [0, 1]) {
    const direction = side === 0 ? 1 : -1;
    const body = S.create({...grid.pockets[side], kind, time: gridOpen});
    simulate(body, .65, {x: direction, y: 0});
    assert.ok(direction * (body.x - (grid.pockets[0].x + grid.pockets[1].x) / 2) > 20);
  }
  const gridClosed = S.create({...grid.pockets[0], kind, time: gridOpen + 3.05});
  const gridTouched = simulate(gridClosed, .5, {x: 1, y: 0});
  assert.ok(gridTouched.has('phase') && gridClosed.x < grid.pockets[0].x + 24);
  simulate(gridClosed, 2.45, {x: 1, y: 0});
  assert.ok(gridClosed.x > grid.pockets[1].x - 5, "waiting for a gate's next window works");
  const gateCenter = (grid.pockets[0].x + grid.pockets[1].x) / 2;
  const caught = S.create({ x:gateCenter-2, y:grid.pockets[0].y, kind, time:gridOpen+2.48, total:28 });
  const gateEvents = simulate(caught, 2/3, {x:0,y:0});
  assert.ok(gateEvents.has('phase') && gateEvents.has('compression'));
  assert.ok(caught.x < grid.pockets[0].x && S.isSafe(caught,caught,false) && caught.total >= 28);
  const nearbyBefore=S.nearby(caught,80).map(chunk=>chunk.objects.map(o=>o.id));
  for(let n=0;n<105;n++) S.nearby(caught,1,1,{x:20000+n*W.CHUNK,y:25000});
  assert.deepEqual(S.nearby(caught,80).map(chunk=>chunk.objects.map(o=>o.id)),nearbyBefore);

  const start = {...throat.escapes[0], kind, time: throat.length - throat.phase};
  const fractureOpen = S.create({...start, time: start.time + .4});
  simulate(fractureOpen, 1.75, {x: 1, y: 0});
  assert.ok(fractureOpen.x > throat.escapes[1].x);
  const fractureClosed = S.create({...start, time: start.time + 4.4});
  simulate(fractureClosed, .6, {x: 1, y: 0});
  assert.ok(fractureClosed.x < throat.x - throat.width / 2);
  const late = S.create({
    x: throat.x - throat.width / 4, y: throat.y + 5, kind,
    time: start.time + 3.4, total: 25,
  });
  const expelled = simulate(late, 1.15, {x: 0, y: 0});
  assert.ok(expelled.has('compression') && late.vx < -40);
  assert.ok(late.x < throat.escapes[0].x && S.isSafe(late, late, false));
  assert.ok(late.total >= 25);
}
console.log('Integrated traversal: both heroes pass open gates, wait at closed gates, cross open fracture and escape late squeeze');

const reportedGrid = W.gridPlan(7, -10, 0);
const reportedCenter = (reportedGrid.pockets[0].x + reportedGrid.pockets[1].x) / 2;
const closedTime = (3.60 - reportedGrid.gatePhase + reportedGrid.gatePeriod) % reportedGrid.gatePeriod;
for (const kind of ['red', 'black']) {
  for (const [side, dx] of [[0, 1], [1, -1]]) {
    const pocket = reportedGrid.pockets[side];
    const waiting = S.create({ ...pocket, kind, time: closedTime });
    simulate(waiting, .8, { x:dx, y:0 });
    assert.ok(dx * (waiting.x - reportedCenter) < -15, 'a closed gate still blocks entry');
    simulate(waiting, 2, { x:dx, y:0 });
    assert.ok(dx * (waiting.x - reportedCenter) > 15, 'held input crosses when the gate reopens');
    assert.ok(Math.abs(waiting.y - pocket.y) < 1, 'retracting leaves do not drag the hero sideways');
  }
}
console.log('Grid regression: closed gates reopen while both heroes hold straight input from either side');
