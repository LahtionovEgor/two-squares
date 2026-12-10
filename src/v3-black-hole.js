'use strict';

const V3BlackHole = (() => {
  const FIELD = 188;
  const HORIZON = 22;
  const RETURN_MIN = 110;
  const RETURN_MAX = 160;
  const LOCK_TIME = 2;
  const ENTRY_TIME = 0.86;
  const EXIT_TIME = 0.78;
  const INK = '#171513';
  const PAPER = '#EAE3D5';
  const RED = '#D2241B';
  const WINE = '#77151D';
  const BLUE = '#2354C9';
  const TAU = Math.PI * 2;

  const zero = () => ({ x: 0, y: 0 });
  const clamp = (n, low = 0, high = 1) => Math.min(high, Math.max(low, n));
  const mix = (a, b, t) => a + (b - a) * t;
  const between = (a, b, t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const rotate = (x, y, angle) => ({
    x: x * Math.cos(angle) - y * Math.sin(angle),
    y: x * Math.sin(angle) + y * Math.cos(angle),
  });

  function force(portal, body, dir) {
    const dx = portal.x - body.x;
    const dy = portal.y - body.y;
    const r = Math.hypot(dx, dy);
    if (!r || r >= FIELD) return zero();

    const influence = (1 - r / FIELD) ** 2;
    const inverseMass = body.kind === 'black' ? .5 : 1;
    const retreat = Math.max(0, -((dir?.x || 0) * dx + (dir?.y || 0) * dy) / r);
    // An outward input reduces the field's grip without reversing attraction.
    const acceleration = 390 * influence * inverseMass * (1 - .86 * clamp(retreat));
    return { x: dx / r * acceleration, y: dy / r * acceleration };
  }

  function crossing(portal, from, to) {
    const x = from.x - portal.x;
    const y = from.y - portal.y;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const c = x * x + y * y - HORIZON * HORIZON;
    if (c <= 0) return { x: from.x, y: from.y };
    const a = dx * dx + dy * dy;
    const b = x * dx + y * dy;
    const discriminant = b * b - a * c;
    if (!a || discriminant < 0) return null;
    const t = (-b - Math.sqrt(discriminant)) / a;
    return t >= 0 && t <= 1 ? between(from, to, t) : null;
  }

  function capture(portal, from, to, dir, blocked = false) {
    if (blocked || !dir) return false;
    const dx = portal.x - from.x;
    const dy = portal.y - from.y;
    const length = Math.hypot(dx, dy);
    if (!length || !((dx * dir.x + dy * dir.y) / length >= .30)) return false;
    // A genuine inward component is required even if the swept path is already inside.
    if (dx * (to.x - from.x) + dy * (to.y - from.y) <= 0) return false;
    return crossing(portal, from, to) !== null;
  }

  function landing(portal, dir, isSafe = () => true) {
    const angle = dir && (dir.x || dir.y) ? Math.atan2(dir.y, dir.x) : 0;
    for (let step = 0; step <= 24; step++) {
      const offset = (step % 2 ? 1 : -1) * Math.ceil(step / 2) * Math.PI / 12;
      for (const radius of [135, 125, 145, 115, 155, RETURN_MIN, RETURN_MAX]) {
        const pos = {
          x: portal.x + Math.cos(angle + offset) * radius,
          y: portal.y + Math.sin(angle + offset) * radius,
        };
        if (isSafe(pos)) return pos;
      }
    }
    return null;
  }

  function lock(portal, now) {
    return { x: portal.x, y: portal.y, mode: portal.mode, until: now + LOCK_TIME, left: false };
  }

  function locked(record, portal, body, now) {
    if (!record || record.x !== portal.x || record.y !== portal.y) return false;
    if (distance(portal, body) >= FIELD) record.left = true;
    return now < record.until || !record.left;
  }

  function transition(type, portal, from, to) {
    const center = { x: portal.x, y: portal.y };
    return {
      type,
      center,
      from: { ...(from || center) },
      to: { ...(to || center) },
      duration: type === 'exit' ? EXIT_TIME : ENTRY_TIME,
      time: 0,
    };
  }

  function advance(state, dt) {
    if (Number.isFinite(dt) && dt > 0) state.time = Math.min(state.duration, state.time + dt);
    return state.time >= state.duration;
  }

  function pose(state, reduced = false) {
    const progress = clamp(state.time / state.duration);
    const eased = progress * progress * (3 - 2 * progress);
    const entering = state.type === 'enter';
    const immersion = entering ? eased : 1 - eased;
    const point = between(state.from, state.to, eased);
    if (!reduced && progress > 0 && progress < 1) {
      const swirl = Math.sin(progress * Math.PI) * (entering ? 1.65 : -1.2);
      const p = rotate(point.x - state.center.x, point.y - state.center.y, swirl);
      point.x = p.x + state.center.x;
      point.y = p.y + state.center.y;
    }
    return {
      x: point.x,
      y: point.y,
      scale: reduced ? 1 : 1 - .99 * immersion,
      alpha: 1 - immersion,
      rotation: reduced ? 0 : immersion * (entering ? 4.7 : -4.7),
      zoom: reduced ? 1 : 1 + .68 * immersion,
      warp: reduced ? 1 : 1 + 1.15 * immersion,
      progress,
      done: progress >= 1,
    };
  }

  function warp(portal, point, time, intensity = 1, reduced = false) {
    const dx = point.x - portal.x;
    const dy = point.y - portal.y;
    const r = Math.hypot(dx, dy);
    if (!r || r >= FIELD || !intensity) return point;
    const focus = (1 - r / FIELD) ** 2 * intensity * (reduced ? .55 : 1);
    const turns = portal.mode === 'speed' ? -1 : 1;
    const wave = reduced ? 0 : Math.sin(time * 2.1 + r * .05) * .10;
    const p = rotate(dx, dy, (turns * .58 + wave) * focus);
    const scale = 1 - Math.min(.60, .30 * focus);
    return { x: portal.x + p.x * scale, y: portal.y + p.y * scale };
  }

  function polygon(ctx, points) {
    ctx.beginPath();
    for (let i = 0; i < points.length; i++) {
      if (i) ctx.lineTo(points[i][0], points[i][1]);
      else ctx.moveTo(points[i][0], points[i][1]);
    }
    ctx.closePath();
    ctx.fill();
  }

  function speed(ctx, time) {
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate(i * .83 + time * .24);
      ctx.fillStyle = i % 2 ? BLUE : RED;
      const extent = 75 + i * 10;
      polygon(ctx, [[19, -6], [48, -22], [extent, -16], [extent - 8, -9], [46, -13]]);
      ctx.fillStyle = INK;
      polygon(ctx, [[48, -24], [extent + 9, -23], [extent + 4, -19], [49, -19]]);
      ctx.restore();
    }
  }

  function proun(ctx, time) {
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.rotate(-.8 + i * .72 + time * .20);
      ctx.strokeStyle = i === 1 ? RED : i === 2 ? BLUE : INK;
      ctx.lineWidth = i + 2;
      ctx.beginPath();
      ctx.ellipse(-5 + i * 6, 5 - i * 4, 57 + i * 16, 23 + i * 4, 0, -.62 + i * .54, 4.75 + i * .2);
      ctx.stroke();
      ctx.fillStyle = i % 2 ? WINE : INK;
      ctx.fillRect(43 + i * 15, 5, 12 - i, 9);
      ctx.restore();
    }
    ctx.fillStyle = BLUE;
    polygon(ctx, [[-58, 19], [-73, 4], [-59, -11], [-55, -4], [-63, 4], [-55, 13]]);
  }

  // The caller supplies the world transform; the artistic distortion has no effect on collision coordinates.
  function draw(ctx, portal, time, intensity = 1, reduced = false) {
    const t = reduced ? 0 : time;
    const swell = reduced ? 1 : 1 + (intensity - 1) * .13;
    ctx.save();
    // Warp the actual sampled decorative contours, not physical collision geometry.
    if(!reduced){
      const alpha=ctx.globalAlpha;ctx.globalAlpha=alpha*.27;ctx.lineWidth=1;
      for(let j=0;j<7;j++){
        const angle=j*Math.PI*2/7+t*.09;
        ctx.strokeStyle=j%3===0?RED:INK;ctx.beginPath();
        for(let i=0;i<=24;i++){
          const r=FIELD-i*6.4;
          const p=warp(portal,{x:portal.x+r*Math.cos(angle),y:portal.y+r*Math.sin(angle)},t,intensity,false);
          if(i===0)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);
        }ctx.stroke();
      }ctx.globalAlpha=alpha;
    }
    ctx.translate(portal.x, portal.y);
    ctx.scale(swell, swell);
    const opacity = ctx.globalAlpha;
    ctx.globalAlpha = opacity * .75;
    if (portal.mode === 'speed') speed(ctx, t);
    else if(portal.mode==='proun') proun(ctx,t);
    else {
      const ids=['gravity','orbits','architectonics','broadway','darkness','fracture','light','fugue'], index=ids.indexOf(portal.mode);
      const palette=[RED,BLUE,INK,'#D7AE32',WINE,RED,'#338255',BLUE];
      ctx.strokeStyle=palette[index]||INK;ctx.lineWidth=3;
      for(let i=0;i<3;i++){ctx.save();ctx.rotate(i*TAU/3+t*.15);
        if(index%2===0){ctx.strokeRect(36+i*8,-10,28+i*8,20);}
        else {ctx.beginPath();ctx.arc(0,0,45+i*13,0,1.3);ctx.stroke();}
        ctx.restore();
      }
    }
    ctx.globalAlpha = opacity;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(0, 0, HORIZON, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, HORIZON + 4, -.72, 1.82);
    ctx.stroke();
    ctx.strokeStyle = portal.mode === 'speed' ? RED : BLUE;
    ctx.beginPath();
    ctx.arc(0, 0, HORIZON + 6, 2.20, 4.82);
    ctx.stroke();
    ctx.restore();
  }

  return { FIELD, HORIZON, RETURN_MIN, RETURN_MAX, force, capture, crossing, landing, lock, locked, transition, advance, pose, warp, draw };
})();
if (typeof module !== 'undefined') module.exports = V3BlackHole;
