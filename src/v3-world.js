'use strict';

const V3World = (() => {
  const CHUNK = 384;
  const MACRO = CHUNK * 4;
  const CELL = 64;
  const COUNT = MACRO / CELL;
  const HALF = COUNT / 2;
  const WALL = 16;
  const HERO_SIDE = 40;
  const CORRIDOR = CELL - WALL;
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
    if (Math.abs(mx) === 1 && Math.abs(my) === 1) return my < 0 ? (mx < 0 ? 2 : 3) : (mx < 0 ? 5 : 7);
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
      const first = (connector(edge, my, worldSeed) + .5) * CELL - CORRIDOR / 2;
      const last = first + CORRIDOR;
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
    if (t < 2.96) return {opening: CORRIDOR, warn: t >= 2.2};
    if (t < 3.36) return {opening: CORRIDOR * (1 - smooth((t - 2.96) / .4)), warn: true};
    if (t < period - .55) return {opening: 0, warn: false};
    return {opening: CORRIDOR * smooth((t - period + .55) / .55), warn: false};
  }

  function fracturePose(t, period) {
    t = mod(t, period);
    if (t < 3.24) return {opening: 84, warn: t >= 2.46};
    if (t < 4.22) return {opening: 84 - 60 * smooth((t - 3.24) / .98), warn: true};
    if (t < 5.24) return {opening: 12, warn: false};
    if (t < 6.42) return {opening: 12 + 72 * smooth((t - 5.24) / 1.18), warn: false};
    return {opening: 84, warn: false};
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
    const valid = z !== 4 && z !== 8 && mod(cx, 2) === 0 && mod(cy, 2) === 0 &&
      Math.hypot((cx + .5) * CHUNK - START.x, (cy + .5) * CHUNK - START.y) > 400;
    if (!nearest && !valid) return null;
    const art = ['gravity','orbits','architectonics','broadway','darkness','fracture','light','fugue'];
    const selector = hash(cx, cy, worldSeed, 97) % 12;
    const mode = nearest || (selector < 8 ? art[selector] : (z === 1 || z === 16 || z === 19 ? 'speed' : 'proun'));
    return {id: `portal:${cx},${cy}`, x: (cx + .5) * CHUNK, y: (cy + .5) * CHUNK, mode};
  }

  function portalCandidate(cx,cy,worldSeed=0){if(mod(cx,2)!==0||mod(cy,2)!==0)return null;const nominal=macroType(Math.floor(cx/4),Math.floor(cy/4),worldSeed);if(nominal===4||nominal===8)return null;return portalAt(cx,cy,area((cx+.5)*CHUNK,(cy+.5)*CHUNK,worldSeed),worldSeed);}
  function composition(cx, cy, z, family, worldSeed) {
    const x = (cx + .5) * CHUNK;
    const y = (cy + .5) * CHUNK;
    const random = rng(hash(cx, cy, worldSeed, 99));
    const a = [0,3,6,9,16,17,20].includes(z) ? (z===0?Math.PI/8:0) : z===5 ? 0 : Math.floor(random() * 16) * Math.PI / 8;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const prefix = `object:${cx},${cy}:`;
    const list = z === 23 ? synthesis[family] : materials[z];
    const objects = [];

    function add(index, material, u, v, w, h, extra = {}) {
      const px = x + u * c - v * s;
      const py = y + u * s + v * c;
      const angle = a + (index % 2 ? Math.PI / 2 : 0);
      if (Math.hypot(px - START.x, py - START.y) < 280 + Math.hypot(w, h) / 2) return;
      const link = [5, 14].includes(z) ? `link:${cx},${cy}` : undefined;
      const circle = circular.has(material) || z === 2;
       const radius = Math.hypot(w,h)/2;
       if (Math.abs(px-x)+radius>181 || Math.abs(py-y)+radius>181) return;
       for(let pyc=cy-1;pyc<=cy+1;pyc++) for(let pxc=cx-1;pxc<=cx+1;pxc++) {
         if(pxc===cx&&pyc===cy) continue;
         if(mod(pxc,2)!==0||mod(pyc,2)!==0) continue;
         const nominal=macroType(Math.floor(pxc/4),Math.floor(pyc/4),worldSeed);
         if(nominal===4||nominal===8) continue;
         const p=portalAt(pxc,pyc,area((pxc+.5)*CHUNK,(pyc+.5)*CHUNK,worldSeed),worldSeed);
         if(p && Math.hypot(px-p.x,py-p.y)<220+radius+(extra.orbit?.rad||0)) return;
       }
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
      for (let index = 0; index < 6; index++) {
        const angle = a + index * Math.PI * 2 / 5;
        const rad = index === 0 ? 0 : 58 + family * 11 + (index % 2) * 30;
        add(index, 'reflector', 0, 0, index ? 26 + index%2*12 : 54, index ? 26 + index%2*12 : 54, {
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

    // Art direction is independent from material: zone-specific spatial grammar.
    // Slots: [u,v,width,height,material,quarter-turn].
    const layouts = {
      0:[[-90,-100,100,20,'rigid',0],[16,-100,96,20,'rigid',0],[-105,70,76,20,'rigid',0],[-23,70,76,20,'rigid',0],[59,70,76,20,'rigid',0],[108,-22,19,64,'movable',0]],
      1:[[-95,-50,28,101,'hazard',0],[80,-65,22,87,'hazard',1],[-45,85,79,20,'rigid',1],[100,74,24,44,'hazard',0]],
      3:[[-112,0,46,46,'booster',0],[-36,0,74,40,'flow',0],[48,0,46,46,'booster',0],[118,0,62,40,'flow',0]],
      5:[[-82,-43,27,84,'mirror',0],[82,-43,27,84,'mirror',0],[0,52,15,86,'phase',0]],
      6:[[-110,0,62,62,'gravity',0],[0,0,62,62,'gravity',0],[110,0,62,62,'gravity',0],[0,-115,38,38,'gravity',0]],
      7:[[-90,-73,42,42,'elastic',0],[64,-72,62,62,'elastic',0],[-63,57,51,51,'elastic',0],[77,62,41,41,'elastic',0],[0,0,27,27,'resonant',0]],
      9:[[-110,0,47,63,'booster',0],[0,0,70,77,'catapult',0],[110,0,48,63,'booster',0]],
      10:[[-81,-52,19,114,'reflector',0],[72,-37,19,101,'reflector',1],[-13,97,112,18,'reflector',0]],
      11:[[-71,-60,88,77,'fragile',0],[79,57,88,65,'fragile',1],[80,-75,34,41,'movable',0]],
      12:[[-80,-55,76,45,'spring',0],[75,46,74,47,'spring',1],[-65,87,56,56,'elastic',0]],
      13:[[-83,-58,54,54,'magnetic',0],[79,61,65,65,'magnetic',0],[-69,92,33,33,'elastic',0]],
      14:[[-112,-45,22,55,'linked',0],[-52,-15,22,55,'linked',0],[8,15,22,55,'linked',0],[68,45,22,55,'linked',0],[112,96,44,34,'booster',0]],
      15:[[-79,-64,118,16,'rotor',0],[70,48,116,16,'rotor',1],[-63,94,83,14,'rotor',0]],
      16:[[-65,-17,172,32,'slick',1],[-48,87,130,65,'brake',0],[65,0,178,38,'slick',1]],
      17:[[-78,-42,118,100,'viscous',0],[69,68,93,76,'viscous',1],[84,-68,34,54,'movable',0]],
      19:[[-76,-68,53,53,'resonant',0],[69,43,60,60,'resonant',0],[-61,95,34,34,'elastic',0]],
      20:[[-108,0,90,40,'conveyor',0],[0,0,90,40,'conveyor',0],[108,0,46,40,'booster',0]],
      21:[[-92,-70,38,68,'phase',0],[0,-60,38,76,'phase',0],[94,-66,38,68,'phase',0],[-50,78,79,23,'phase',1],[75,78,64,23,'phase',1]],
      22:[[-72,-63,75,75,'transform',0],[70,63,88,60,'transform',1],[72,-77,28,48,'movable',0]],
    };
    const mixes = [[[-90,-55], [72,-60], [0,90], [90,75]], [[-100,0],[0,-98],[85,65],[-65,86]], [[-85,-85],[85,0],[-5,85],[90,-82]]];
    const slots = z===23 ? list.map((m,i)=>[...mixes[family%3][i],m==='rotor'?105:50,m==='rotor'?15:55,m,i%2]) : layouts[z];
    const variant=family%3;
    (slots||[]).forEach(([u,v,w,h,material,turn],index)=>{
      if(![0,3,6,9,20].includes(z)){if(variant===1){ u*=.89; v*=1.13; }if(variant===2){ u*=1.10; v*=-.88; }}
      if(z===5){
        const m=material==='phase';
        const px=m?0:u, py=m?52:v;
        add(index,material,px,py,w,h,{x:x+px,y:y+py,a:m?0:(index===0?-1:1)*(.35+variant*.22),axis:0,...(m?{kind:'mirrorGate'}:{})});
      }else{
        const size=.92+variant*.08;
        add(index,material,u,v,w*size,h*size,{a:a+(turn||0)*Math.PI/2,axis:a,...(z===6?{repel:index===3,polarity:index===3?-1:1,range:145,redOrbit:index!==3}:{})});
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

  function kinematics(object, t, hero) {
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
      const dist=hero?Math.hypot(hero.x-object.x,hero.y-object.y):0;
      const active=!hero||dist<165;
      const harm = active && cycle >= .6 && cycle < 2.24;
      const strike = harm ? 32 * Math.sin((cycle - .6) / 1.64 * Math.PI) : 0;
      const aim=hero&&dist>1?Math.atan2(hero.y-object.y,hero.x-object.x):object.axis;
      return {x: object.x + Math.cos(aim) * strike, y: object.y + Math.sin(aim) * strike,
        warn: active && cycle < .6, harm};
    }
    if (object.z === 7 && object.material === 'elastic') {
      return {r: object.r * (.9 + .32 * Math.sin(t * 1.35 + object.family * .55 + object.linkOrder*.18))};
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
    const now = kinematics(object, time, hero);
    const next = kinematics(object, time + .001, hero);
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

  return {CHUNK, MACRO, CELL, WALL, HERO_SIDE, CORRIDOR, names, colors, area, background, chunk, portalCandidate, shape, macroType, connector, gridPlan, fracturePlan};
})();

if (typeof module !== 'undefined') module.exports = V3World;
