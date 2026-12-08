'use strict';

const V3Physics = (() => {
 const fixedStep = 1 / 120;
 const epsilon = 1e-7;
 const skin = 1e-4;
 const contactSkin = 0.02;
 const maxCollisionIterations = 10;
 const maxMotionSubsteps = 24;
 const cellSize = 96;
 const history = new WeakMap();

 const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
 const isCircle = shape => shape.shape === 'circle';
 const isSolid = shape => shape.solid !== false;
 const halfSide = body => body.half ?? 10;
 const idOf = shape => shape.id ?? shape;
 const radius = shape => isCircle(shape) ? shape.r : Math.hypot(shape.w, shape.h) / 2;
 const velocityX = shape => shape.vx || 0;
 const velocityY = shape => shape.vy || 0;
 const maxSpeed = body => body.kind === 'black' ? 1000 : 1200;

 function limit(body) {
  const magnitude = Math.hypot(body.vx, body.vy);
  const ceiling = maxSpeed(body);
  if (magnitude > ceiling) {
   body.vx *= ceiling / magnitude;
   body.vy *= ceiling / magnitude;
  }
 }

 // Arguments are velocity deltas. Material code divides physical impulse by mass.
 function impulse(body, vx, vy) {
  body.vx += vx;
  body.vy += vy;
  limit(body);
 }

 function boxAxes(shape) {
  const angle = shape.a || 0;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const hw = shape.w / 2, hh = shape.h / 2;
  const axes = [
   [1, 0, hw * Math.abs(cos) + hh * Math.abs(sin)],
   [0, 1, hw * Math.abs(sin) + hh * Math.abs(cos)],
  ];
  if (Math.abs(sin * cos) > epsilon) axes.push([cos, sin, hw], [-sin, cos, hh]);
  return axes;
 }

 function boxContact(body, shape, tolerance) {
  const x = body.x - shape.x, y = body.y - shape.y, half = halfSide(body);
  let nearest = null;
  for (const [ax, ay, extent] of boxAxes(shape)) {
   const projection = x * ax + y * ay;
   const penetration = extent + half * (Math.abs(ax) + Math.abs(ay)) - Math.abs(projection);
   if (penetration < -tolerance) return null;
   if (!nearest || penetration < nearest.penetration) {
    const sign = projection < 0 ? -1 : 1;
    nearest = { nx: ax * sign, ny: ay * sign, penetration };
   }
  }
  return nearest;
 }

 function circleContact(body, shape, tolerance) {
  const x = body.x - shape.x, y = body.y - shape.y, half = halfSide(body);
  const dx = x - clamp(x, -half, half), dy = y - clamp(y, -half, half);
  const distance = Math.hypot(dx, dy);
  if (distance > shape.r + tolerance) return null;
  if (distance > epsilon) {
   return { nx: dx / distance, ny: dy / distance, penetration: shape.r - distance };
  }
  if (Math.abs(x) >= Math.abs(y)) {
   return { nx: x < 0 ? -1 : 1, ny: 0, penetration: shape.r + half - Math.abs(x) };
  }
  return { nx: 0, ny: y < 0 ? -1 : 1, penetration: shape.r + half - Math.abs(y) };
 }

 function intersect(body, shape, tolerance = 0) {
  return isCircle(shape) ? circleContact(body, shape, tolerance) : boxContact(body, shape, tolerance);
 }

 function overlap(body, shape) {
  if (!isSolid(shape)) return false;
  const depth = intersect(body, shape)?.penetration;
  return depth > epsilon;
 }

 // Compute the intersection window of the projections of a moving point
 // against a convex shape. The intervals include the player's support radius.
 function projectedSweep(x, y, vx, vy, axes, duration, half = 0) {
  let enter = -Infinity, leave = duration, nx = 0, ny = 0;
  for (const [ax, ay, extent] of axes) {
   const span = extent + half * (Math.abs(ax) + Math.abs(ay));
   const position = x * ax + y * ay, speed = vx * ax + vy * ay;
   if (Math.abs(speed) < epsilon) {
    if (Math.abs(position) > span) return null;
    continue;
   }
   const first = (-span - position) / speed, second = (span - position) / speed;
   const start = Math.min(first, second);
   if (start > enter) {
    enter = start;
    const sign = speed > 0 ? -1 : 1;
    nx = ax * sign;
    ny = ay * sign;
   }
   leave = Math.min(leave, Math.max(first, second));
   if (enter > leave + epsilon) return null;
  }
  if (enter < -epsilon || enter > duration || leave < 0) return null;
  return { nx, ny, toi: Math.max(0, enter), penetration: 0 };
 }

 function circleSweep(x, y, vx, vy, half, r, duration) {
  // The Minkowski sum of a square and a circle is two rectangular strips
  // with four rounded corners. Sweeping the union preserves the true corners.
  const horizontal = projectedSweep(x, y, vx, vy, [[1, 0, half + r], [0, 1, half]], duration);
  const vertical = projectedSweep(x, y, vx, vy, [[1, 0, half], [0, 1, half + r]], duration);
  let first = horizontal;
  if (vertical && (!first || vertical.toi < first.toi)) first = vertical;
  const speedSq = vx * vx + vy * vy;
  if (speedSq < epsilon) return first;
  for (const cx of [-half, half]) {
   for (const cy of [-half, half]) {
    const dx = x - cx, dy = y - cy;
    const dot = dx * vx + dy * vy;
    const determinant = dot * dot - speedSq * (dx * dx + dy * dy - r * r);
    if (dot >= 0 || determinant <= 0) continue;
    const toi = (-dot - Math.sqrt(determinant)) / speedSq;
    if (toi < -epsilon || toi > duration || (first && toi >= first.toi)) continue;
    const distance = Math.max(epsilon, r);
    first = { nx: (dx + vx * toi) / distance, ny: (dy + vy * toi) / distance, toi: Math.max(0, toi), penetration: 0 };
   }
  }
  return first;
 }

 function sweep(body, shape, duration) {
  const touch = intersect(body, shape);
  if (touch?.penetration > epsilon) return { ...touch, toi: 0 };
  const x = body.x - shape.x, y = body.y - shape.y;
  const vx = body.vx - velocityX(shape), vy = body.vy - velocityY(shape);
  const half = halfSide(body);
  return isCircle(shape)
   ? circleSweep(x, y, vx, vy, half, shape.r, duration)
   : projectedSweep(x, y, vx, vy, boxAxes(shape), duration, half);
 }

 function poseAt(shape, t) {
  if (!t || !(shape.vx || shape.vy || shape.omega || shape.radialSpeed)) return shape;
  return {
   ...shape,
   x: shape.x + velocityX(shape) * t,
   y: shape.y + velocityY(shape) * t,
   a: (shape.a || 0) + (shape.omega || 0) * t,
   r: isCircle(shape) ? Math.max(epsilon, shape.r + (shape.radialSpeed || 0) * t) : shape.r,
  };
 }

 function bounds(item, dt) {
  const r = radius(item) + Math.abs(item.radialSpeed || 0) * dt;
  const endX = item.x + velocityX(item) * dt, endY = item.y + velocityY(item) * dt;
  return {
   item,
   left: Math.min(item.x, endX) - r,
   right: Math.max(item.x, endX) + r,
   top: Math.min(item.y, endY) - r,
   bottom: Math.max(item.y, endY) + r,
  };
 }

 // Reuse a prepared index when more than one body moves against the same
 // shape snapshots. Oversized walls remain in a separate short list.
 function spatialHash(shapes, dt = fixedStep) {
  const cells = new Map(), large = [];
  for (const shape of shapes) {
   if (shape.decorative) continue;
   const record = bounds(shape, dt);
   const x0 = Math.floor(record.left / cellSize), x1 = Math.floor(record.right / cellSize);
   const y0 = Math.floor(record.top / cellSize), y1 = Math.floor(record.bottom / cellSize);
   if ((x1 - x0 + 1) * (y1 - y0 + 1) > 16) {
    large.push(record);
    continue;
   }
   for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
     const key = x + ',' + y;
     let list = cells.get(key);
     if (!list) cells.set(key, list = []);
     list.push(record);
    }
   }
  }
  function query(left, top, right, bottom) {
   const found = new Set(large);
   for (let y = Math.floor(top / cellSize); y <= Math.floor(bottom / cellSize); y++) {
    for (let x = Math.floor(left / cellSize); x <= Math.floor(right / cellSize); x++) {
     for (const record of cells.get(x + ',' + y) || []) found.add(record);
    }
   }
   return Array.from(found).filter(r => r.left <= right && r.right >= left && r.top <= bottom && r.bottom >= top).map(r => r.item);
  }
  return { query };
 }

 function nearby(body, shapes, dt) {
  // Include any trajectory a contact callback can produce after an impulse.
  const reach = 2 * halfSide(body) + maxSpeed(body) * dt + contactSkin;
  const x0 = body.x - reach, x1 = body.x + reach, y0 = body.y - reach, y1 = body.y + reach;
  if (!Array.isArray(shapes)) return shapes.query(x0, y0, x1, y1);
  return shapes.filter(shape => {
   if (shape.decorative) return false;
   const r = radius(shape) + Math.abs(shape.radialSpeed || 0) * dt;
   const endX = shape.x + velocityX(shape) * dt, endY = shape.y + velocityY(shape) * dt;
   return Math.min(shape.x, endX) - r <= x1 && Math.max(shape.x, endX) + r >= x0
    && Math.min(shape.y, endY) - r <= y1 && Math.max(shape.y, endY) + r >= y0;
  });
 }

 function supportPoint(body, nx, ny) {
  const half = halfSide(body);
  return {
   x: body.x - (Math.abs(nx) < epsilon ? 0 : Math.sign(nx) * half),
   y: body.y - (Math.abs(ny) < epsilon ? 0 : Math.sign(ny) * half),
  };
 }

 function surfaceVelocity(shape, point, nx, ny) {
  const angleRate = shape.omega || 0, radiusRate = isCircle(shape) ? shape.radialSpeed || 0 : 0;
  return {
   x: velocityX(shape) - angleRate * (point.y - shape.y) + radiusRate * nx,
   y: velocityY(shape) + angleRate * (point.x - shape.x) + radiusRate * ny,
  };
 }

 function move(body, shapes, dt, onContact) {
  dt = clamp(dt, 0, 0.05);
  limit(body);
  const before = history.get(body) || { touching: new Map(), safe: null };
  const seen = new Map(), contacts = [], bypass = new Set();
  const candidates = nearby(body, shapes, dt);
  const initX = body.x, initY = body.y;
  const startedClear = !candidates.some(shape => overlap(body, shape));
  const tipMotion = candidates.reduce((max, shape) => {
   const rate = Math.abs(shape.omega || 0) * radius(shape) + Math.abs(shape.radialSpeed || 0);
   return Math.max(max, rate * dt);
  }, 0);
  const steps = clamp(Math.ceil(tipMotion / 1.5), 1, maxMotionSubsteps);
  const slice = dt / steps;

  function react(shape, geometry, time) {
   const id = idOf(shape);
   if (seen.has(id)) return seen.get(id);
   const { nx, ny, penetration } = geometry;
   const point = supportPoint(body, nx, ny);
   const velocity = surfaceVelocity(shape, point, nx, ny);
   const relativeVx = body.vx - velocity.x, relativeVy = body.vy - velocity.y;
   const enter = !before.touching.has(id);
   const contact = {
    shape, nx, ny, penetration, toi: time, enter, phase: enter ? 'enter' : 'stay',
    pointX: point.x, pointY: point.y,
    speed: Math.max(0, -nx * relativeVx - ny * relativeVy),
    relativeVx, relativeVy,
   };
   contacts.push(contact);
   const response = onContact?.(contact) || {};
   if (!isSolid(shape) || response.pass) bypass.add(id);
   seen.set(id, response);
   limit(body);
   return response;
  }

  function resolve(shape, hit, time) {
   const reaction = react(shape, hit, time);
   if (bypass.has(idOf(shape))) return;
   const { nx, ny } = hit;
   const point = supportPoint(body, nx, ny);
   const velocity = surfaceVelocity(shape, point, nx, ny);
   const vx = body.vx - velocity.x, vy = body.vy - velocity.y;
   const normal = vx * nx + vy * ny;
   if (normal < 0) {
    const e = clamp(reaction.restitution ?? shape.restitution ?? 0, 0, 1.3);
    const friction = clamp(reaction.friction ?? shape.friction ?? 0, 0, 1);
    const rebound = -normal * (1 + e);
    impulse(body, nx * rebound - (vx - normal * nx) * friction, ny * rebound - (vy - normal * ny) * friction);
   }
   const offset = Math.max(0, hit.penetration) + skin;
   body.x += nx * offset;
   body.y += ny * offset;
  }

  function clearOverlaps(time) {
   for (let i = 0; i < maxCollisionIterations; i++) {
    let shallowest = null;
    for (const candidate of candidates) {
     if (bypass.has(idOf(candidate))) continue;
     const shape = poseAt(candidate, time);
     const geometry = intersect(body, shape);
     if (!geometry || geometry.penetration <= epsilon) continue;
     if (!isSolid(shape)) react(shape, geometry, time);
     else if (!shallowest || geometry.penetration < shallowest.geometry.penetration) shallowest = { shape, geometry };
    }
    if (!shallowest) return;
    resolve(shallowest.shape, shallowest.geometry, time);
   }

   // Near-parallel jaws can converge too slowly through single-normal pushes.
   // Try the joint solution at the intersection of two separating planes.
   const solid = candidates
    .filter(shape => isSolid(shape) && !bypass.has(idOf(shape)))
    .map(shape => poseAt(shape, time));
   const planes = [];
   for (const shape of solid) {
    const hit = intersect(body, shape, contactSkin);
    if (hit && planes.length < maxCollisionIterations) {
     planes.push({ x: hit.nx, y: hit.ny, depth: hit.penetration + skin });
    }
   }
   let best = null;
   function consider(dx, dy) {
    const distance = Math.hypot(dx, dy);
    if (distance > halfSide(body) || (best && distance >= best.distance)) return;
    const position = { x: body.x + dx, y: body.y + dy, half: halfSide(body) };
    if (!solid.some(shape => overlap(position, shape))) best = { x: position.x, y: position.y, distance };
   }
   planes.forEach((plane, index) => {
    consider(plane.x * plane.depth, plane.y * plane.depth);
    for (let j = index + 1; j < planes.length; j++) {
     const other = planes[j];
     const determinant = plane.x * other.y - plane.y * other.x;
     if (Math.abs(determinant) < epsilon) continue;
     consider(
      (plane.depth * other.y - plane.y * other.depth) / determinant,
      (plane.x * other.depth - plane.depth * other.x) / determinant,
     );
    }
   });
   if (best) {
    body.x = best.x;
    body.y = best.y;
   }
  }

  for (let step = 0; step < steps; step++) {
   let time = step * slice;
   const end = time + slice;
   clearOverlaps(time);
   for (let iteration = 0; iteration < maxCollisionIterations && time < end - epsilon; iteration++) {
    let earliest = null;
    for (const candidate of candidates) {
     if (bypass.has(idOf(candidate))) continue;
     const shape = poseAt(candidate, time);
     const hit = sweep(body, shape, end - time);
     if (!hit || (earliest && hit.toi >= earliest.hit.toi)) continue;
     earliest = { shape: candidate, hit };
    }
    const distanceTime = earliest ? earliest.hit.toi : end - time;
    body.x += body.vx * distanceTime;
    body.y += body.vy * distanceTime;
    time += distanceTime;
    if (earliest) resolve(poseAt(earliest.shape, time), earliest.hit, time);
   }
  }
  clearOverlaps(dt);

  function clearAt(point) {
   const position = { x: point.x, y: point.y, half: halfSide(body) };
   // A previous safe position can be outside this step's swept candidates.
   const colliders = nearby(position, shapes, dt);
   return !colliders.some(shape => !bypass.has(idOf(shape)) && overlap(position, poseAt(shape, dt)));
  }

  const maxDisplacement = maxSpeed(body) * dt + halfSide(body);
  let safe = Number.isFinite(body.x) && Number.isFinite(body.y)
   && Math.hypot(body.x - initX, body.y - initY) <= maxDisplacement
   && !candidates.some(shape => !bypass.has(idOf(shape)) && overlap(body, poseAt(shape, dt)));
  const recovered = !safe;
  if (!safe) {
   const fallback = startedClear ? { x: initX, y: initY } : before.safe;
   if (fallback && clearAt(fallback)) {
    body.x = fallback.x;
    body.y = fallback.y;
    safe = true;
   }
   body.vx = 0;
   body.vy = 0;
  }

  const touching = new Map();
  for (const candidate of candidates) {
   const shape = poseAt(candidate, dt);
   if (intersect(body, shape, contactSkin)) touching.set(idOf(shape), shape);
  }
  const existed = new Map(before.touching);
  for (const contact of contacts) existed.set(idOf(contact.shape), contact.shape);
  for (const [id, shape] of existed) {
   if (!touching.has(id)) contacts.push({ shape, phase: 'exit', enter: false, toi: dt });
  }
  history.set(body, { touching, safe: safe ? { x: body.x, y: body.y } : before.safe });
  return { safe, recovered, contacts };
 }

 function reset(body) {
  history.delete(body);
 }

 return { fixedStep, maxSpeed, move, overlap, sweep, spatialHash, impulse, limit, reset };
})();

if (typeof module !== 'undefined') module.exports = V3Physics;
