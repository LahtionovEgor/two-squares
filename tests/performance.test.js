'use strict';

const assert = require('node:assert/strict');
const os = require('node:os');
const { performance } = require('node:perf_hooks');
const World = require('../src/v3-world');
const Simulation = require('../src/v3-simulation');
const Save = require('../src/v3-save');
const { limits } = require('../src/v3-materials');

const framesPerSecond = 60;
const stepsPerFrame = Math.round(1 / framesPerSecond / Simulation.fixedStep);
const worldSeed = 42;

function gridRoute() {
  const plan = World.gridPlan(1, 0, worldSeed);
  const cellsAcross = World.MACRO / World.CELL;
  return plan.route.map(cell => ({
    x: plan.ox + (cell % cellsAcross + .5) * World.CELL,
    y: plan.oy + (Math.floor(cell / cellsAcross) + .5) * World.CELL,
  }));
}

function fractureRoute() {
  const plan = World.fracturePlan(0, 1, worldSeed);
  return plan.chokes.flatMap(choke => choke.escapes);
}

function synthesisRoute() {
  for (let y = -24; y <= 24; y++) {
    for (let x = -24; x <= 24; x++) {
      if (World.area((x + .5) * World.CHUNK, (y + .5) * World.CHUNK, worldSeed) !== 23) continue;
      const chunk = World.chunk(x, y, worldSeed);
      if (chunk.portal || chunk.objects.length < 4 ||
          new Set(chunk.objects.map(object => object.material)).size < 3) continue;
      const start = { x: (x + .5) * World.CHUNK - 122, y: (y + .5) * World.CHUNK - 122 };
      return [start, ...chunk.objects.map(object => ({ x: object.x, y: object.y }))];
    }
  }
  throw new Error('No mixed Synthesis chunk found for the benchmark seed');
}

function routeController(route, allowSkip) {
  let index = 1, direction = 1, attempts = 0;
  let reached = 0;
  return {
    move(state) {
      let target = route[index];
      const distance = Math.hypot(target.x - state.x, target.y - state.y);
      if (distance < 7 || (allowSkip && attempts > 2.4 * framesPerSecond)) {
        if (distance < 7) reached++;
        if (index === route.length - 1) direction = -1;
        if (index === 0) direction = 1;
        index += direction;
        target = route[index];
        attempts = 0;
      }
      attempts++;
      const x = target.x - state.x, y = target.y - state.y;
      const length = Math.max(12, Math.hypot(x, y));
      return { x: x / length, y: y / length };
    },
    reached: () => reached,
  };
}

function snapshotSize(state) {
  let size = 0;
  const storage = { setItem(_, value) { size = Buffer.byteLength(value); } };
  assert(Save.write(storage, { world: Simulation.snapshot(state) }), 'stress snapshot fits the save format');
  return size;
}

function benchmark(name, spec, seconds) {
  const route = spec.route();
  // Use the slower hero in the narrow layouts and leave the normal energy rules active.
  const state = Simulation.create({ ...route[0], kind: spec.kind, seed: worldSeed });
  assert.equal(World.area(state.x, state.y, worldSeed), spec.zone);
  const control = routeController(route, spec.zone === 23);
  const measurements = new Float64Array(Math.round(seconds * framesPerSecond));
  const memoryStart = process.memoryUsage().heapUsed;
  const peaks = { patches: 0, waves: 0, fragments: 0, cascade: 0, chunks: 0, heap: memoryStart, save: 0 };
  const collisions = new Map();
  let total = 0;
  const started = performance.now();

  for (let frame = 0; frame < measurements.length; frame++) {
    const input = control.move(state);
    const start = performance.now();
    for (let step = 0; step < stepsPerFrame; step++) {
      const result = Simulation.step(state, Simulation.fixedStep, input);
      for (const event of result.materials) collisions.set(event.material, (collisions.get(event.material) || 0) + 1);
    }
    measurements[frame] = performance.now() - start;

    assert(Number.isFinite(state.x) && Number.isFinite(state.y), name + ' position stays finite');
    assert(Number.isFinite(state.vx) && Number.isFinite(state.vy), name + ' speed stays finite');
    assert(state.total >= total, name + ' cumulative score never falls');
    total = state.total;

    peaks.patches = Math.max(peaks.patches, Object.keys(state.dynamic).length);
    peaks.waves = Math.max(peaks.waves, state.waves.length);
    peaks.fragments = Math.max(peaks.fragments, state.fragments.length);
    peaks.cascade = Math.max(peaks.cascade, state.cascade.length);
    peaks.chunks = Math.max(peaks.chunks, state.cache.size);
    if (frame % framesPerSecond === 0 || frame === measurements.length - 1) {
      peaks.heap = Math.max(peaks.heap, process.memoryUsage().heapUsed);
      peaks.save = Math.max(peaks.save, snapshotSize(state));
    }
  }
  assert(peaks.patches <= limits.patches);
  assert(peaks.waves <= limits.waves);
  assert(peaks.fragments <= limits.fragments);
  assert(peaks.cascade <= limits.events);
  assert(peaks.chunks <= 100);
  assert(peaks.save <= 1024 * 1024);
  if (seconds >= 60) {
    if (spec.zone === 23) assert(collisions.size >= 2, 'Synthesis stress must exercise multiple materials');
    else assert(control.reached() >= route.length - 1, name + ' stress must complete a traversal');
  }

  const cpuTime = measurements.reduce((sum, value) => sum + value, 0);
  measurements.sort();
  const ms = value => Math.round(value * 1000) / 1000;
  const mib = value => Math.round(value / 1024 / 1024 * 10) / 10;
  const { heap, ...boundedPeaks } = peaks;
  console.log(JSON.stringify({
    case: name,
    start: route[0],
    simulatedSeconds: seconds,
    wallSeconds: ms((performance.now() - started) / 1000),
    frames: measurements.length,
    meanStepPairMs: ms(cpuTime / measurements.length),
    p95StepPairMs: ms(measurements[Math.ceil(measurements.length * .95) - 1]),
    maxStepPairMs: ms(measurements[measurements.length - 1]),
    distance: Math.round(state.distance),
    pathPoints: route.length,
    targetsReached: control.reached(),
    recoveries: state.relocations,
    materialEvents: Object.fromEntries(collisions),
    peaks: { ...boundedPeaks, heapMiB: mib(heap), initialHeapMiB: mib(memoryStart) },
  }));
}

const workloads = {
  grid: { zone: 4, route: gridRoute, kind: 'black' },
  fracture: { zone: 8, route: fractureRoute, kind: 'black' },
  synthesis: { zone: 23, route: synthesisRoute, kind: 'red' },
};
const selection = process.argv[2] ? [process.argv[2]] : Object.keys(workloads);
const seconds = Number(process.env.V3_PERF_SECONDS || 600);
assert(Number.isInteger(seconds) && seconds >= 1 && seconds <= 3600, 'V3_PERF_SECONDS must be an integer from 1 to 3600');
for (const name of selection) assert(Object.hasOwn(workloads, name), 'Select grid, fracture or synthesis');
console.log(JSON.stringify({
  runtime: process.version, os: os.platform(), arch: os.arch(), cpu: os.cpus()[0].model,
  seed: worldSeed, simulationStep: Simulation.fixedStep,
  measurement: 'Node simulation time per 60 Hz frame (2 fixed steps), excludes Canvas, presentation and input latency',
}));
for (const name of selection) benchmark(name, workloads[name], seconds);

for (const name of selection.filter(name => name === 'grid' || name === 'fracture')) {
  const [x, y] = name === 'grid' ? [4, 0] : [0, 4];
  const samples = [];
  for (let seed = 1001; seed <= 1030; seed++) {
    const start = performance.now();
    World.chunk(x, y, seed);
    samples.push(performance.now() - start);
  }
  samples.sort((a, b) => a - b);
  console.log(JSON.stringify({
    case: name + '-cold-generation',
    samples: samples.length,
    p95Ms: Number(samples[Math.ceil(samples.length * .95) - 1].toFixed(3)),
    maxMs: Number(samples[samples.length - 1].toFixed(3)),
  }));
}
