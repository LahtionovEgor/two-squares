/* A square clears the wall and lands beside fragments to assemble them. */
'use strict';

(() => {
  const arena = 0.75;
  const ground = 0.73;
  const radius = 0.02;
  const gravity = 0.92;
  const origin = { x: 0.12, y: 0.65 };
  const wall = { x: 0.36, y: 0.51, w: 0.07, h: ground - 0.51 };
  const landingWidth = 0.063;
  const assemblyTime = 0.68;
  const restTime = 0.40;
  const minSpeed = 0.48;
  const maxSpeed = 1.08;
  const angleStep = 0.035;
  const speedStep = 0.025;

  // Each position is [horizontal offset, height above ground, angle].
  const groups = [
    { x: 0.53, pieces: [
      { form: 'circle', color: 'yellow', w: 0.037, h: 0.037, from: [-0.043, 0.019, 0], to: [0.002, 0.113, 0] },
      { form: 'rectangle', color: 'red', w: 0.061, h: 0.031, from: [0.006, 0.018, 0.1], to: [0.004, 0.076, -0.42] },
      { form: 'rectangle', color: 'ink', w: 0.010, h: 0.064, from: [0.038, 0.033, 0.5], to: [-0.023, 0.032, 0.35] },
      { form: 'rectangle', color: 'wine', w: 0.012, h: 0.057, from: [-0.032, 0.041, 1.05], to: [0.023, 0.029, -0.39] },
    ] },
    { x: 0.69, pieces: [
      { form: 'triangle', color: 'blue', w: 0.066, h: 0.050, from: [-0.021, 0.025, 0.1], to: [0, 0.116, 0] },
      { form: 'rectangle', color: 'ink', w: 0.049, h: 0.063, from: [0.028, 0.024, 1.57], to: [0, 0.059, 0] },
      { form: 'rectangle', color: 'orange', w: 0.081, h: 0.018, from: [0.009, 0.014, -0.15], to: [0, 0.009, 0] },
      { form: 'circle', color: 'yellow', w: 0.023, h: 0.023, from: [-0.040, 0.054, 0], to: [0, 0.064, 0] },
    ] },
    { x: 0.86, pieces: [
      { form: 'rectangle', color: 'violet', w: 0.020, h: 0.110, from: [0.006, 0.011, 1.57], to: [0.026, 0.055, 0.48] },
      { form: 'rectangle', color: 'red', w: 0.069, h: 0.023, from: [0.028, 0.022, -0.10], to: [0.016, 0.080, -0.59] },
      { form: 'triangle', color: 'yellow', w: 0.039, h: 0.031, from: [0.043, 0.025, -0.20], to: [0.045, 0.113, 0.55] },
      { form: 'circle', color: 'blue', w: 0.037, h: 0.037, from: [-0.040, 0.020, 0], to: [-0.026, 0.019, 0] },
    ] },
  ];
  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
  const bounded = (value, min, max, fallback) => Number.isFinite(value) ? clamp(value, min, max) : fallback;
  const inside = (p, r) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;
  const lerp = (a, b, t) => a + (b - a) * t;

  function layout(view) {
    const top = view.top + 8;
    const available = Math.max(1, view.bottom - top - 8);
    const side = view.w >= 480 && available < 330;
    const h = side ? available : Math.max(1, available - 78);
    const w = Math.min(side ? view.w - 200 : view.w - 24, h / arena, 400);
    const total = w + (side ? 182 : 0);
    const x = (view.w - total) / 2;
    const y = top + Math.max(0, (available - w * arena - (side ? 0 : 78)) / 2);
    const area = { x, y, w, h: w * arena };
    const toolsWidth = side ? 170 : Math.min(view.w - 24, Math.max(w, 220));
    const toolsX = side ? x + w + 12 : (view.w - toolsWidth) / 2;
    const toolsY = side ? top + Math.max(0, (available - 70) / 2) : y + area.h + 8;
    const half = (toolsWidth - 6) / 2;
    return {
      area,
      arc: { x: toolsX, y: toolsY, w: half, h: 44 },
      launch: { x: toolsX + half + 6, y: toolsY, w: half, h: 44 },
      status: { x: toolsX + toolsWidth / 2, y: toolsY + 61 },
    };
  }

  function box(ctx, rect, fill, border = COLORS.ink) {
    const { x, y, w, h } = rect;
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = border;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
  }

  function caption(ctx, text, x, y, color = COLORS.ink) {
    ctx.fillStyle = color;
    ctx.font = '700 12px Titul, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  function button(ctx, rect, label, active = false) {
    box(ctx, rect, active ? COLORS.red : COLORS.light);
    caption(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2, active ? COLORS.light : COLORS.ink);
  }

  function position(shot, time = shot.time) {
    return {
      x: origin.x + Math.cos(shot.angle) * shot.speed * time,
      y: origin.y - Math.sin(shot.angle) * shot.speed * time + gravity * time * time / 2,
    };
  }

  function inWall(p) {
    return p.x + radius >= wall.x && p.x - radius <= wall.x + wall.w && p.y + radius >= wall.y;
  }

  function groupAt(x, hit) {
    return groups.findIndex((group, i) => !hit[i] && Math.abs(group.x - x) <= landingWidth);
  }

  function aimAt(state) {
    const dx = state.target.x - origin.x;
    const dy = origin.y - (ground - radius);
    const squared = state.speed * state.speed;
    const discriminant = squared * squared - gravity * (gravity * dx * dx + 2 * dy * squared);
    const tangent = (squared + (state.high ? 1 : -1) * Math.sqrt(Math.max(0, discriminant))) / (gravity * dx);
    state.angle = clamp(Math.atan(tangent), 0.04, 1.48);
  }

  function landing(state, x, reason = '') {
    const group = reason ? -1 : groupAt(x, state.hit);
    state.shot = null;
    state.landing = { x, group, reason, age: 0 };
    state.notice = group >= 0 ? 'СБОРКА' : reason === 'wall' ? 'ПОДНИМИ ДУГУ' : 'ЦЕЛЬСЯ В ДЕТАЛИ';
  }

  function fall(shot, x, y, reason, fromX = x) {
    shot.drop = {
      x, y, reason, time: 0, fromX,
      speed: Math.max(0.10, gravity * shot.time - Math.sin(shot.angle) * shot.speed),
    };
  }

  function dropPosition(drop) {
    const slide = Math.abs(drop.x - drop.fromX) / 0.55;
    const time = Math.max(0, drop.time - slide);
    return {
      x: slide > 0 ? lerp(drop.fromX, drop.x, Math.min(1, drop.time / slide)) : drop.x,
      y: drop.y + drop.speed * time + gravity * time * time / 2,
    };
  }

  function advanceShot(state, dt) {
    const shot = state.shot;
    if (shot.drop) {
      shot.drop.time += dt;
      if (dropPosition(shot.drop).y + radius >= ground) landing(state, shot.drop.x, shot.drop.reason);
      return;
    }
    const before = position(shot);
    shot.time += dt;
    const next = position(shot);
    if (inWall(next)) {
      if (before.y + radius < wall.y) {
        const edge = next.x < wall.x + wall.w / 2 ? wall.x - radius : wall.x + wall.w + radius;
        fall(shot, edge, wall.y - radius, 'wall', next.x);
      } else {
        fall(shot, wall.x - radius, Math.min(next.y, ground - radius), 'wall');
      }
    } else if (next.x + radius >= 1) {
      fall(shot, 1 - radius, Math.min(next.y, ground - radius), 'edge');
    } else if (next.y + radius >= ground) {
      const t = next.y > before.y ? clamp((ground - radius - before.y) / (next.y - before.y), 0, 1) : 1;
      landing(state, lerp(before.x, next.x, t));
    }
  }

  function drawPiece(ctx, piece, area, group, progress) {
    const [dx, height, angle] = piece.from.map((value, i) => lerp(value, piece.to[i], progress));
    const w = piece.w * area.w;
    const h = piece.h * area.w;
    ctx.save();
    ctx.translate(area.x + (group.x + dx) * area.w, area.y + (ground - height) * area.w);
    ctx.rotate(angle);
    ctx.fillStyle = COLORS[piece.color];
    if (piece.form === 'rectangle') ctx.fillRect(-w / 2, -h / 2, w, h);
    else {
      ctx.beginPath();
      if (piece.form === 'circle') ctx.arc(0, 0, w / 2, 0, 2 * Math.PI);
      else {
        ctx.moveTo(0, -h / 2);
        ctx.lineTo(w / 2, h / 2);
        ctx.lineTo(-w / 2, h / 2);
        ctx.closePath();
      }
      ctx.fill();
    }
    ctx.restore();
  }

  function restoreShot(shot) {
    if (!shot || !Number.isFinite(shot.time) || shot.time < 0 || shot.time > 3
        || !Number.isFinite(shot.angle) || !Number.isFinite(shot.speed)) return null;
    const restored = { time: shot.time, angle: clamp(shot.angle, 0.04, 1.48), speed: clamp(shot.speed, minSpeed, maxSpeed) };
    const drop = shot.drop;
    if (drop && ['wall', 'edge'].includes(drop.reason)) {
      const x = bounded(drop.x, radius, 1 - radius, wall.x - radius);
      restored.drop = {
        x, fromX: bounded(drop.fromX, radius, 1 - radius, x),
        y: bounded(drop.y, -0.2, ground - radius, wall.y),
        speed: bounded(drop.speed, 0.1, 3, 0.1), time: bounded(drop.time, 0, 3, 0),
        reason: drop.reason,
      };
    }
    return restored;
  }

  CampaignModes[5] = {
    goal: groups.length,
    hint: 'перелети стену · приземлись у деталей для сборки',
    create(saved) {
      const hit = groups.map((_, i) => saved?.hit?.[i] === true);
      const oldLanding = saved?.landing;
      let rest = null;
      if (oldLanding && Number.isFinite(oldLanding.x) && Number.isFinite(oldLanding.age)) {
        const reason = ['wall', 'edge'].includes(oldLanding.reason) ? oldLanding.reason : '';
        const x = clamp(oldLanding.x, radius, 1 - radius);
        const group = reason ? -1 : groupAt(x, hit);
        rest = { x, group, reason, age: clamp(oldLanding.age, 0, group >= 0 ? assemblyTime : restTime) };
      }
      return {
        hit, score: hit.filter(Boolean).length, high: saved?.high === true,
        angle: bounded(saved?.angle, 0.04, 1.48, 0.57),
        speed: bounded(saved?.speed, minSpeed, maxSpeed, 0.96),
        target: saved?.target && Number.isFinite(saved.target.x)
          ? { x: clamp(saved.target.x, wall.x + wall.w + radius, 1 - radius) } : null,
        shot: rest ? null : restoreShot(saved?.shot),
        landing: rest, notice: rest?.group >= 0 ? 'СБОРКА' : '',
      };
    },
    update(state, dt) {
      if (state.landing) {
        const rest = state.landing;
        rest.age += dt;
        if (rest.age < (rest.group >= 0 ? assemblyTime : restTime)) return;
        if (rest.group >= 0) {
          state.hit[rest.group] = true;
          state.score++;
          state.notice = 'СОБРАНО';
        }
        state.landing = null;
        return;
      }
      const steps = Math.max(1, Math.ceil(dt * 180));
      for (let i = 0; i < steps && state.shot; i++) advanceShot(state, dt / steps);
    },
    draw(state, ctx, view) {
      const { area, launch, arc, status } = layout(view);
      const x = n => area.x + n * area.w;
      const y = n => area.y + n * area.w;
      const color = view.kind === 'black' ? COLORS.ink : COLORS.red;
      ctx.save();
      ctx.fillStyle = COLORS.ink;
      ctx.fillRect(area.x, y(ground), area.w, 2);
      box(ctx, { x: x(wall.x), y: y(wall.y), w: wall.w * area.w, h: wall.h * area.w }, COLORS.wine);
      ctx.fillStyle = COLORS.ink;
      ctx.fillRect(x(0.06), y(origin.y + radius), area.w * 0.12, y(ground) - y(origin.y + radius));
      for (const [i, group] of groups.entries()) {
        const progress = state.hit[i] ? 1 : state.landing?.group === i ? state.landing.age / assemblyTime : 0;
        const eased = 1 - (1 - progress) ** 3;
        ctx.fillStyle = state.hit[i] ? COLORS.ink : COLORS.blue;
        ctx.fillRect(x(group.x - landingWidth), y(ground) + 2, 2 * landingWidth * area.w, 3);
        for (const piece of group.pieces) drawPiece(ctx, piece, area, group, eased);
      }
      if (!state.shot && !state.landing && state.score < this.goal) {
        ctx.fillStyle = color;
        for (let t = 0.04; t < 2.4; t += 0.04) {
          const p = position(state, t);
          if (inWall(p) || p.y + radius >= ground || p.x + radius >= 1) break;
          if (p.y > 0) ctx.fillRect(x(p.x) - 1, y(p.y) - 1, 3, 3);
        }
      }
      const drop = state.shot?.drop;
      const p = state.landing ? { x: state.landing.x, y: ground - radius }
        : drop ? dropPosition(drop) : state.shot ? position(state.shot) : origin;
      const r = radius * area.w;
      if (p.y >= 0) box(ctx, { x: x(p.x) - r, y: y(p.y) - r, w: 2 * r, h: 2 * r }, color);
      button(ctx, arc, state.high ? 'ДУГА ↑' : 'ДУГА ↓', state.high);
      button(ctx, launch, state.shot ? 'ПОЛЁТ' : state.landing ? 'ЗЕМЛЯ' : 'ПУСК', !state.shot && !state.landing);
      if (status.y + 7 <= view.bottom) {
        caption(ctx, state.notice || 'СИЛА ' + Math.round(state.speed / maxSpeed * 100) + '%', status.x, status.y);
      }
      ctx.restore();
    },
    input(state, action, point, view) {
      if (state.shot || state.landing || state.score >= this.goal) return;
      const { area, arc, launch } = layout(view);
      state.notice = '';
      if (action === 'activate' || (action === 'tap' && point && inside(point, launch))) {
        state.shot = { time: 0, speed: state.speed, angle: state.angle };
      } else if (action === 'tap' && point && inside(point, arc)) {
        state.high = !state.high;
        if (state.target) aimAt(state);
      } else if (action === 'tap' && point && inside(point, area)) {
        const x = (point.x - area.x) / area.w;
        const group = groupAt(x, state.hit);
        state.target = { x: group >= 0 ? groups[group].x : clamp(x, wall.x + wall.w + radius, 1 - radius) };
        aimAt(state);
      } else {
        const move = action.replace(/^swipe/, '').toLowerCase();
        if (move === 'up' || move === 'down') {
          state.angle = clamp(state.angle + (move === 'up' ? angleStep : -angleStep), 0.04, 1.48);
          state.target = null;
        } else if (move === 'left' || move === 'right') {
          state.speed = clamp(state.speed + (move === 'right' ? speedStep : -speedStep), minSpeed, maxSpeed);
          if (state.target) aimAt(state);
        }
      }
    },
  };
})();
