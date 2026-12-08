'use strict';

const V3World = (() => {
  const CHUNK = 384;
  const MACRO = CHUNK * 4;
  const CELL = 64;
  const COUNT = MACRO / CELL;
  const HALF = COUNT / 2;
  const WALL = 20;
  const START = {x: 768, y: 768};
  const names = [
    'Белое', 'Чёрное тревожное', 'Круги', 'Векторы', 'Решётка', 'Отражение',
    'Гравитация', 'Пульсация', 'Разлом', 'Импульс', 'Рикошет', 'Хрупкость', 'Упругость',
    'Полярность', 'Каскад', 'Момент', 'Скольжение', 'Вязкость', 'Компрессия',
    'Резонанс', 'Транспорт', 'Фаза', 'Трансформация', 'Синтез',
  ];
  const colors = [
    [234, 227, 213], [28, 25, 24], [219, 215, 203], [229, 224, 210],
    [195, 192, 181], [232, 229, 220], [43, 39, 39], [222, 215, 199],
    [184, 180, 171], [234, 215, 197], [219, 219, 207], [237, 224, 211],
    [217, 219, 202], [222, 217, 217], [222, 206, 191], [228, 219, 197],
    [217, 224, 222], [202, 195, 186], [216, 205, 194], [219, 207, 204],
    [217, 223, 204], [221, 218, 228], [231, 211, 192], [206, 210, 204],
  ];
  const materials = [
    ['movable', 'movable', 'rigid'], ['hazard', 'hazard', 'rigid'],
    ['reflector', 'reflector', 'reflector'], ['flow', 'booster', 'flow'], [],
    ['mirror', 'mirror', 'phase'], ['gravity', 'gravity', 'gravity'],
    ['elastic', 'resonant', 'elastic'], [],
    ['booster', 'catapult', 'booster'], ['reflector', 'reflector', 'reflector'],
    ['fragile', 'fragile', 'movable'], ['spring', 'spring', 'elastic'],
    ['magnetic', 'magnetic', 'elastic'], ['linked', 'linked', 'linked', 'linked', 'booster'],
    ['rotor', 'rotor', 'rotor'], ['slick', 'brake', 'slick'], ['viscous', 'viscous', 'movable'],
    ['compression', 'compression', 'booster'], ['resonant', 'resonant', 'elastic'],
    ['conveyor', 'conveyor', 'booster'], ['phase', 'phase', 'phase'], ['transform', 'transform', 'movable'],
  ];
  const synthesis = [
    ['booster', 'reflector', 'spring'], ['flow', 'conveyor', 'brake'], ['magnetic', 'elastic', 'resonant', 'magnetic'],
    ['catapult', 'fragile', 'transform'], ['rotor', 'phase', 'viscous'], ['spring', 'resonant', 'movable', 'conveyor'],
  ];
  const sensor = new Set(['booster', 'catapult', 'flow', 'slick', 'brake', 'viscous', 'conveyor']);
  const circular = new Set(['gravity', 'elastic', 'magnetic', 'resonant']);
  const portalRegions = new Set([1, 5, 6, 13, 16, 19, 23]);
  const macroCache = new Map();
  const mod = (value, n) => ((value % n) + n) % n;
  const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
  const smooth = value => value * value * (3 - 2 * value);

  function hash(x, y, worldSeed, salt = 0) {
    let a = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(worldSeed + salt, 1446648773);
    a = Math.imul(a ^ (a >>> 13), 1274126177);
    return (a ^ (a >>> 16)) >>> 0;
  }

  function rng(n) {
    return () => {
      n = (n + 0x6D2B79F5) | 0;
      let t = Math.imul(n ^ (n >>> 15), 1 | n);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function macroType(mx, my, worldSeed = 0) {
    if (mx === 0 && my === 0) return 0;
    if (mx === 1 && my === 0) return 4;
    if (mx === 0 && my === 1) return 8;
    if (mx === -1 && my === 0) return 1;
    if (mx === 0 && my === -1) return 6;
    return mod(mx * 5 + my * 7 + hash(mx, my, worldSeed, 3) % 17, names.length);
  }

  function regionCandidates(x, y, worldSeed) {
    const cx = Math.floor(x / MACRO);
    const cy = Math.floor(y / MACRO);
    const candidates = [];
    for (let my = cy - 1; my <= cy + 1; my++) {
      for (let mx = cx - 1; mx <= cx + 1; mx++) {
        const random = rng(hash(mx, my, worldSeed, 21));
        const dx = x - (mx + .5 + (random() - .5) * .54) * MACRO;
        const dy = y - (my + .5 + (random() - .5) * .54) * MACRO;
        candidates.push({z: macroType(mx, my, worldSeed), distance: Math.hypot(dx, dy)});
      }
    }
    return candidates;
  }

  function area(x, y, worldSeed = 0) {
    const local = macroType(Math.floor(x / MACRO), Math.floor(y / MACRO), worldSeed);
    if (local === 4 || local === 8) return local;
    const candidates = regionCandidates(x, y, worldSeed);
    const nearest = candidates.reduce((a, b) => a.distance < b.distance ? a : b);
    return nearest.z === 4 || nearest.z === 8 ? local : nearest.z;
  }

  function background(x, y, worldSeed = 0) {
    const candidates = regionCandidates(x, y, worldSeed);
    const nearest = Math.min(...candidates.map(candidate => candidate.distance));
    const sum = [0, 0, 0];
    let weight = 0;
    for (const candidate of candidates) {
      const current = 1 - smooth(clamp((candidate.distance - nearest) / 245, 0, 1));
      weight += current;
      for (let channel = 0; channel < 3; channel++) {
        sum[channel] += colors[candidate.z][channel] * current;
      }
    }
    return sum.map(value => Math.round(value / weight));
  }

  function connector(edgeX, my, worldSeed = 0) {
    // The west neighbor's east edge and this macro's west edge use the same coordinate.
    return 8 + hash(edgeX, my, worldSeed, 75) % 8;
  }

  function makeObject(id, z, x, y, w, h, extra = {}) {
    return {id, z, x, y, w, h, r: Math.min(w, h) / 2, a: 0, material: 'rigid', kind: 'wall',
      shape: 'box', solid: true, phase: 0, vx: 0, vy: 0, omega: 0, radialSpeed: 0,
      warn: false, harm: false, ...extra};
  }

  function shell(mx, my, worldSeed) {
    const ox = mx * MACRO;
    const oy = my * MACRO;
    const objects = [];
    const materialZone = (mx1, my1, mx2, my2) => {
      const next = macroType(mx2, my2, worldSeed);
      return next === 4 || next === 8 ? next : macroType(mx1, my1, worldSeed);
    };
    for (const edge of [my, my + 1]) {
      objects.push(makeObject(`edge:y:${mx},${edge}`, materialZone(mx, edge - 1, mx, edge),
        ox + MACRO / 2, edge * MACRO, MACRO + WALL, WALL));
    }
    for (const edge of [mx, mx + 1]) {
      const z = materialZone(edge - 1, my, edge, my);
      const first = (connector(edge, my, worldSeed) + .5) * CELL - 22;
      const last = first + 44;
      objects.push(makeObject(`edge:x:${edge},${my}:north`, z, edge * MACRO,
        oy + (first - WALL) / 2, WALL, first + WALL));
      objects.push(makeObject(`edge:x:${edge},${my}:south`, z, edge * MACRO,
        oy + (MACRO + last + WALL) / 2, WALL, MACRO - last + WALL));
    }
    return objects;
  }

  function gridPlan(mx, my, worldSeed = 0) {
    const ox = mx * MACRO;
    const oy = my * MACRO;
    const family = hash(mx, my, worldSeed, 77) % 3;
    const random = rng(hash(mx, my, worldSeed, 78));
    const entrance = connector(mx, my, worldSeed);
    const exit = connector(mx + 1, my, worldSeed);
    const gateRow = 8 + Math.floor(random() * 8);
    const cells = new Set();
    const route = [];
    const edges = new Set();
    const objects = shell(mx, my, worldSeed);
    const id = (x, y) => y * COUNT + x;
    const edgeKey = (a, b) => a < b ? a * COUNT * COUNT + b : b * COUNT * COUNT + a;
    let x = 0;
    let y = entrance;

    function walkTo(tx, ty) {
      while (x !== tx || y !== ty) {
        const previous = id(x, y);
        if (x !== tx) x += Math.sign(tx - x);
        else y += Math.sign(ty - y);
        const here = id(x, y);
        route.push(here);
        edges.add(edgeKey(previous, here));
      }
    }

    route.push(id(x, y));
    walkTo(3 + family, entrance);
    walkTo(x, clamp(gateRow + (family - 1) * 3, 5, 18));
    walkTo(7 + family, y);
    walkTo(x, gateRow);
    walkTo(HALF + 2, gateRow);
    walkTo(x, clamp(exit + (1 - family) * 3, 5, 18));
    walkTo(19, y);
    walkTo(x, exit);
    walkTo(COUNT - 1, exit);

    const mainPath = new Set(route);
    const blocked = new Set();
    for (let row = 1; row < COUNT - 1; row++) {
      for (let column = 1; column < COUNT - 1; column++) {
        const cell = id(column, row);
        // Spaced filled cells keep the wall network dense and the remaining plan connected.
        if (column % 3 === 0 && (row + column / 3 + family) % 4 < 2 && !mainPath.has(cell)) blocked.add(cell);
      }
    }
    for (let cell = 0; cell < COUNT * COUNT; cell++) if (!blocked.has(cell)) cells.add(cell);

    const neighbors = cell => {
      const column = cell % COUNT;
      const row = Math.floor(cell / COUNT);
      const result = [];
      if (column > 0 && (column !== HALF || row === gateRow)) result.push(cell - 1);
      if (column < COUNT - 1 && (column !== HALF - 1 || row === gateRow)) result.push(cell + 1);
      if (row > 0) result.push(cell - COUNT);
      if (row < COUNT - 1) result.push(cell + COUNT);
      return result.filter(next => cells.has(next));
    };

    const seen = new Set(route);
    const frontier = route.slice();
    while (frontier.length) {
      const index = Math.floor(random() * frontier.length);
      const current = frontier[index];
      const choices = neighbors(current).filter(next => !seen.has(next));
      if (!choices.length) {
        frontier[index] = frontier[frontier.length - 1];
        frontier.pop();
        continue;
      }
      const next = choices[Math.floor(random() * choices.length)];
      edges.add(edgeKey(current, next));
      seen.add(next);
      frontier.push(next);
    }
    for (const cell of cells) {
      for (const next of neighbors(cell)) {
        if (cell < next && random() < .085) edges.add(edgeKey(cell, next));
      }
    }

    const baseId = `grid:${mx},${my}:`;
    const add = (name, x, y, w, h, extra) => objects.push(makeObject(baseId + name, 4, x, y, w, h, extra));

    function wallRuns(closed, run) {
      let start = -1;
      for (let i = 0; i <= COUNT; i++) {
        if (i < COUNT && closed(i)) {
          if (start < 0) start = i;
        } else if (start >= 0) {
          run(start, i);
          start = -1;
        }
      }
    }

    for (let column = 1; column < COUNT; column++) {
      wallRuns(row => !edges.has(edgeKey(id(column - 1, row), id(column, row))),
        (start, end) => add(`v:${column}:${start}`, ox + column * CELL,
        oy + (start + end) * CELL / 2, WALL, (end - start) * CELL + WALL));
    }
    for (let row = 1; row < COUNT; row++) {
      wallRuns(column => !edges.has(edgeKey(id(column, row - 1), id(column, row))),
      (start, end) => add(`h:${row}:${start}`, ox + (start + end) * CELL / 2,
        oy + row * CELL, (end - start) * CELL + WALL, WALL));
    }
    for (const cell of blocked) {
      add(`block:${cell}`, ox + (cell % COUNT + .5) * CELL, oy + (Math.floor(cell / COUNT) + .5) * CELL, CELL, CELL);
    }

    const gx = ox + HALF * CELL;
    const gy = oy + (gateRow + .5) * CELL;
    const gatePeriod = 5.2 + family * .55;
    const gatePhase = random() * gatePeriod;
    const pockets = [{x: gx - CELL / 2, y: gy}, {x: gx + CELL / 2, y: gy}];
    for (const side of [-1, 1]) {
      add(`gate:${side}`, gx, gy, WALL, 27, {
        kind: 'gate', material: 'phase', phase: gatePhase,
        throat: {side, period: gatePeriod}, escapes: pockets, escapeAxis: 'x',
      });
    }

    return {family, objects, entrance, exit, gateRow, gatePeriod, gatePhase,
      route, mainPath, cells, edges, pockets, ox, oy, z: 4};
  }

  function fracturePlan(mx, my, worldSeed = 0) {
    const ox = mx * MACRO;
    const oy = my * MACRO;
    const family = hash(mx, my, worldSeed, 81) % 3;
    const random = rng(hash(mx, my, worldSeed, 82));
    const entrance = connector(mx, my, worldSeed);
    const exit = connector(mx + 1, my, worldSeed);
    const phase = random() * 6.8;
    const objects = shell(mx, my, worldSeed);
    const chokes = [];
    const add = (name, x, y, w, h, extra) => objects.push(
      makeObject(`fracture:${mx},${my}:${name}`, 8, x, y, w, h, extra)
    );

    for (let index = 0; index < 3; index++) {
      const x = ox + (index + 1) * MACRO / 4;
      const y = oy + MACRO / 2 + (family - 1) * 64 + (index - 1) * (family === 1 ? -64 : 48);
      const width = 122 + (index + family) % 3 * 16;
      const length = 6.8;
      const escapes = [{x: x - width / 2 - 38, y}, {x: x + width / 2 + 38, y}];
      const throat = {length, width, x, y, ox, oy, phase: phase + index * 1.77, escapes};
      chokes.push(throat);
      for (const side of [-1, 1]) {
        add(`plate:${index}:${side}`, x, oy + MACRO / 2, width, MACRO, {
          kind: 'fracture', material: 'compression', phase: throat.phase,
          throat: {...throat, side}, escapes, escapeAxis: 'x',
        });
      }
    }
    return {family, objects, chokes, entrance, exit, ox, oy, z: 8};
  }
  function gridPose(t, period) {
    t = mod(t, period);
    if (t < 2.96) return {opening: 44, warn: t >= 2.2};
    if (t < 3.36) return {opening: 44 * (1 - smooth((t - 2.96) / .4)), warn: true};
    if (t < period - .55) return {opening: 0, warn: false};
    return {opening: 44 * smooth((t - period + .55) / .55), warn: false};
  }

  function fracturePose(t, period) {
    t = mod(t, period);
    if (t < 3.24) return {opening: 72, warn: t >= 2.46};
    if (t < 4.22) return {opening: 72 - 60 * smooth((t - 3.24) / .98), warn: true};
    if (t < 5.24) return {opening: 12, warn: false};
    if (t < 6.42) return {opening: 12 + 60 * smooth((t - 5.24) / 1.18), warn: false};
    return {opening: 72, warn: false};
  }

  function indexPlan(plan) {
    const buckets = new Map();
    for (const object of plan.objects) {
      const margin = object.kind === 'gate' ? 45 : 0;
      const left = Math.floor((object.x - object.w / 2 - margin) / CHUNK);
      const right = Math.floor((object.x + object.w / 2 + margin) / CHUNK);
      const top = Math.floor((object.y - object.h / 2 - margin) / CHUNK);
      const bottom = Math.floor((object.y + object.h / 2 + margin) / CHUNK);
      for (let cy = top; cy <= bottom; cy++) {
        for (let cx = left; cx <= right; cx++) {
          const key = cx + ',' + cy;
          if (!buckets.has(key)) buckets.set(key, []);
          buckets.get(key).push(object);
        }
      }
    }
    return {...plan, buckets};
  }

  function getPlan(mx, my, z, worldSeed) {
    const key = worldSeed + ':' + mx + ',' + my;
    let plan = macroCache.get(key);
    if (plan) macroCache.delete(key);
    else plan = indexPlan(z === 4 ? gridPlan(mx, my, worldSeed) : fracturePlan(mx, my, worldSeed));
    macroCache.set(key, plan);
    if (macroCache.size > 12) macroCache.delete(macroCache.keys().next().value);
    return plan;
  }

  function nearbyPlans(cx, cy, worldSeed) {
    const range = value => [Math.floor((value * CHUNK - WALL) / MACRO),
      Math.floor(((value + 1) * CHUNK + WALL) / MACRO)];
    const [left, right] = range(cx);
    const [top, bottom] = range(cy);
    const plans = [];
    for (let my = top; my <= bottom; my++) {
      for (let mx = left; mx <= right; mx++) {
        const z = macroType(mx, my, worldSeed);
        if (z === 4 || z === 8) plans.push(getPlan(mx, my, z, worldSeed));
      }
    }
    return plans;
  }

  function portalAt(cx, cy, z, worldSeed = 0) {
    const nearest = cx === -2 && cy === 2 ? 'speed' : cx === 2 && cy === -2 ? 'proun' : null;
    const valid = portalRegions.has(z) && mod(cx, 4) === 2 && mod(cy, 4) === 2 &&
      hash(cx, cy, worldSeed, 95) % 4 !== 0;
    if (!nearest && !valid) return null;
    const mode = nearest || (z === 1 || z === 16 || z === 19 ? 'speed' : 'proun');
    return {id: `portal:${cx},${cy}`, x: (cx + .5) * CHUNK, y: (cy + .5) * CHUNK, mode};
  }

  function composition(cx, cy, z, family, worldSeed) {
    const x = (cx + .5) * CHUNK;
    const y = (cy + .5) * CHUNK;
    const random = rng(hash(cx, cy, worldSeed, 99));
    const a = Math.floor(random() * 8) * Math.PI / 4;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const prefix = `object:${cx},${cy}:`;
    const list = z === 23 ? synthesis[family] : materials[z];
    const objects = [];

    function add(index, material, u, v, w, h, extra = {}) {
      const px = x + u * c - v * s;
      const py = y + u * s + v * c;
      const angle = a + (index % 2 ? Math.PI / 2 : 0);
      if (Math.hypot(px - START.x, py - START.y) < 148 + Math.hypot(w, h) / 2) return;
      const link = [5, 14].includes(z) ? `link:${cx},${cy}` : undefined;
      const circle = circular.has(material) || z === 2;
      objects.push(makeObject(prefix + index, z, px, py, w, h, {
        material, kind: material, a: angle, axis: a, phase: random() * Math.PI * 2,
        shape: circle ? 'circle' : 'box', solid: !sensor.has(material),
        family, link, linkOrder: index,
        ...(material === 'gravity' || material === 'magnetic' ? {polarity: index % 2 ? -1 : 1, range: 120 + index * 12} : {}),
        ...(material === 'gravity' ? {repel: index % 3 === 0} : {}),
        ...(material === 'flow' ? {range: 89} : {}),
        ...extra,
      }));
    }

    if (z === 2) {
      for (let index = 0; index < 4; index++) {
        const angle = a + index * Math.PI * 2 / 3;
        const rad = index === 0 ? 0 : 55 + family * 14 + (index % 2) * 23;
        add(index, 'reflector', 0, 0, index ? 32 : 46, index ? 32 : 46, {
          orbit: {rad, angle, speed: (index % 2 ? 1 : -1) * (.44 + family * .12)},
        });
      }
      return objects;
    }

    if (z === 18) {
      for (const side of [-1, 1]) {
        add(side + 1, 'compression', 0, side * (55 + family * 8), 96, 25, {
          a, squeeze: {side, distance: 19 + family * 4}, phase: family * .77,
        });
      }
      add(4, 'booster', 76 + family * 6, 0, 42, 30, {a});
      return objects;
    }

    const formations = [
      [[-89, -34], [-22, 39], [40, -36], [94, 37], [0, -93]],
      [[-86, 45], [-44, -62], [49, 64], [96, -46], [0, -111]],
      [[-94, 0], [-32, 63], [30, -58], [91, 0], [0, 108]],
    ];
    list.forEach((material, index) => {
      const [u, v] = formations[family % 3][index];
      const width = material === 'rotor' ? 91 + family * 13 : 25 + random() * 30;
      const height = material === 'rotor' ? 13 : 30 + random() * 60;
      const length = material === 'slick' || material === 'conveyor' ? 83 + family * 12 : width;
      if (z === 5 && material === 'phase') {
        add(index, material, 0, 0, 89, 15, {kind: 'mirrorGate', x, y: y + (family - 1) * 55, a: 0});
      } else {
        add(index, material, u, v, length, height);
      }
    });
    return objects;
  }

  function dotsFor(cx, cy, objects, own, portal, family, worldSeed) {
    const dots = [];
    const ox = cx * CHUNK;
    const oy = cy * CHUNK;
    function add(x, y) {
      if (dots.length >= 18 || x < ox + 10 || x >= ox + CHUNK - 10 ||
          y < oy + 10 || y >= oy + CHUNK - 10) return;
      dots.push({x, y, homeX: x, homeY: y, id: dots.length});
    }
    if (portal) {
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI * 2 / 16;
        const radius = 77 + i % 3 * 28;
        add(portal.x + Math.cos(a) * radius, portal.y + Math.sin(a) * radius);
      }
    } else if (own?.z === 4) {
      for (const cell of own.route) {
        add(own.ox + (cell % COUNT + .5) * CELL, own.oy + (Math.floor(cell / COUNT) + .5) * CELL);
      }
      for (const cell of own.cells) {
        if (hash(cell, family, worldSeed, 201) % 5 !== 0 || own.mainPath.has(cell)) continue;
        add(own.ox + (cell % COUNT + .5) * CELL, own.oy + (Math.floor(cell / COUNT) + .5) * CELL);
      }
    } else if (own?.z === 8) {
      for (const throat of own.chokes) for (const pocket of throat.escapes) add(pocket.x, pocket.y);
      for (let i = 0; i < 18; i++) {
        const x = ox + 27 + i * 19;
        const y = oy + 55 + i % 6 * 53;
        if (own.chokes.every(choke => Math.abs(x - choke.x) > choke.width / 2 + 20)) add(x, y);
      }
    } else {
      const random = rng(hash(cx, cy, worldSeed, 103));
      for (let i = 0; i < 18; i++) {
        const a = i * Math.PI * 2 / 18 + family;
        const radius = 80 + random() * 88;
        const x = ox + CHUNK / 2 + Math.cos(a) * radius;
        const y = oy + CHUNK / 2 + Math.sin(a) * radius;
        if (objects.every(o => Math.hypot(x - o.x, y - o.y) > Math.hypot(o.w, o.h) / 2 + 12)) add(x, y);
      }
      if (Math.floor(START.x / CHUNK) === cx && Math.floor(START.y / CHUNK) === cy) {
        dots.length = 0;
        for (let i = 0; i < 18; i++) add(ox + 24 + i * 12, oy + 25 + 12 * Math.sin(i * .4));
      }
    }
    return dots;
  }

  function chunk(cx, cy, worldSeed = 0) {
    const mx = Math.floor(cx / 4);
    const my = Math.floor(cy / 4);
    const nominal = macroType(mx, my, worldSeed);
    const z = nominal === 4 || nominal === 8 ? nominal : area((cx + .5) * CHUNK, (cy + .5) * CHUNK, worldSeed);
    const key = cx + ',' + cy;
    const plans = nearbyPlans(cx, cy, worldSeed);
    const own = plans.find(plan => plan.ox === mx * MACRO && plan.oy === my * MACRO);
    const family = own?.family ?? mod(cx + 2 * cy + hash(mx, my, worldSeed, 84) % 6, z === 23 ? 6 : 3);
    const portal = own ? null : portalAt(cx, cy, z, worldSeed);
    const geometry = [...new Map(plans.flatMap(plan =>
      (plan.buckets.get(key) || []).map(object => [object.id, object]))).values()];
    const objects = own || portal ? geometry : geometry.concat(composition(cx, cy, z, family, worldSeed));
    const dots = dotsFor(cx, cy, objects, own, portal, family, worldSeed);
    return {cx, cy, z, key, family, objects, dots, portal};
  }

  function kinematics(object, t) {
    const q = t + object.phase;
    if (object.kind === 'gate') {
      const {side, period} = object.throat;
      const f = gridPose(q, period);
      return {...f, y: object.y + side * (f.opening / 2 + object.h / 2)};
    }
    if (object.kind === 'fracture') {
      const {side, y, oy, length} = object.throat;
      const f = fracturePose(q, length);
      const edge = y + side * f.opening / 2;
      const height = side < 0 ? edge - oy : oy + MACRO - edge;
      return {...f, h: height, y: edge + side * height / 2, face: edge};
    }
    if (object.orbit) {
      const {rad, angle, speed} = object.orbit;
      const axis = angle + t * speed;
      return {x: object.x + rad * Math.cos(axis), y: object.y + rad * Math.sin(axis), a: axis};
    }
    if (object.squeeze) {
      const {side, distance} = object.squeeze;
      const cycle = mod(q, 5.7);
      const amount = smooth(clamp((cycle - 2.25) / .8, 0, 1)) * smooth(clamp((5.6 - cycle) / 1.1, 0, 1));
      const offset = -side * distance * amount;
      return {x: object.x - Math.sin(object.a) * offset, y: object.y + Math.cos(object.a) * offset,
        warn: cycle >= 1.57 && cycle < 3.05};
    }
    if (object.material === 'hazard') {
      const cycle = mod(q, 5.6);
      const harm = cycle >= .6 && cycle < 2.24;
      const strike = harm ? 32 * Math.sin((cycle - .6) / 1.64 * Math.PI) : 0;
      return {x: object.x + Math.cos(object.axis) * strike, y: object.y + Math.sin(object.axis) * strike,
        warn: cycle < .6, harm};
    }
    if (object.z === 7 && object.material === 'elastic') {
      return {r: object.r * (.9 + .32 * Math.sin(q * 1.8))};
    }
    if (object.material === 'phase') {
      const cycle = mod(q, 5.4);
      return {solid: cycle >= 2.6, warn: cycle >= 1.86 && cycle < 2.6};
    }
    if (object.material === 'conveyor') {
      const travel = 34 * Math.sin(q * .84);
      return {x: object.x + travel * Math.cos(object.axis), y: object.y + travel * Math.sin(object.axis)};
    }
    return {};
  }

  function shape(object, time, hero) {
    // Narrowphase and drawing share immutable geometry for objects without a time-dependent pose.
    const timeDependent = object.throat || object.orbit || object.squeeze ||
      object.material === 'hazard' || object.material === 'phase' ||
      object.material === 'conveyor' || (object.z === 7 && object.material === 'elastic');
    if (!timeDependent) return object;
    const now = kinematics(object, time);
    const next = kinematics(object, time + .001);
    const derivative = key => ((next[key] ?? object[key]) - (now[key] ?? object[key])) * 1000;
    if (object.kind === 'mirrorGate') {
      const peer = hero?.companion;
      const near = peer && Math.abs(hero.x - object.x) < 48 &&
        Math.abs(hero.y - object.y) < 78 && Math.abs(peer.y - hero.y) < 24;
      const paired = near && Math.abs(peer.x + hero.x - 2 * object.x) < 15;
      if (paired) {
        now.solid = false;
        now.warn = false;
      }
    }
    return {...object, ...now,
      vx: derivative('x'), vy: now.face === undefined ? derivative('y') : derivative('face'),
      omega: derivative('a'), radialSpeed: derivative('r'),
      warn: !!now.warn, harm: !!now.harm,
    };
  }

  return {CHUNK, MACRO, CELL, WALL, names, colors, area, background, chunk, shape, macroType, connector, gridPlan, fracturePlan};
})();

if (typeof module !== 'undefined') module.exports = V3World;
