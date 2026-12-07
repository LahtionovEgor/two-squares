'use strict';

(() => {
  const legacyScale = 2.45;
  const size = { w: 320 * legacyScale, h: 400 * legacyScale };
  const circleGoal = 16;
  const food = [
    [123, 194, 6], [194, 216, 7], [181, 155, 8], [145, 245, 7],
    [98, 144, 9], [220, 259, 8], [63, 225, 11], [260, 185, 11],
    [252, 315, 13], [114, 322, 12], [190, 92, 12], [66, 83, 13],
    [91, 359, 16], [273, 69, 16], [152, 49, 17], [42, 284, 17],
    [217, 363, 18], [274, 266, 18], [43, 157, 19], [125, 103, 20],
  ].map(([x, y, r]) => [x * legacyScale, y * legacyScale, r]);
  const patrols = [
    { x: 91, y: 58, w: 58, h: 17, rate: .8, phase: 0, r: 23 },
    { x: 263, y: 148, w: 24, h: 49, rate: 1, phase: 2, r: 27 },
    { x: 164, y: 314, w: 64, h: 17, rate: .9, phase: 4, r: 29 },
    { x: 174, y: 242, w: 31, h: 53, rate: .64, phase: 1.8, r: 24 },
    { x: 96, y: 295, w: 39, h: 28, rate: .71, phase: 4.2, r: 25 },
  ].map(p => ({...p, x: p.x * legacyScale, y: p.y * legacyScale,
    w: p.w * 1.5, h: p.h * 1.5}));
  const monuments = [
    [170, 205, 18, 'yellow'], [596, 244, 22, 'orange'], [311, 687, 32, 'violet'],
    [644, 788, 29, 'yellow'], [126, 834, 21, 'orange'], [422, 398, 24, 'violet'],
    [348, 126, 30, 'orange'], [664, 487, 27, 'violet'], [217, 532, 21, 'yellow'],
  ];
  const number = (value, fallback, min, max) => Number.isFinite(value)
    ? Rules.clamp(value, min, max) : fallback;
  const int = (value, fallback, min, max) => Math.floor(number(value, fallback, min, max));
  const heroColor = kind => kind === 'black' ? COLORS.ink : COLORS.red;
  const radius = state => 10 + state.score * .85;
  const runnerGoal = 14;
  const period = 1.75;
  const jumpTime = .56;
  const longJumpTime = .94;
  const pairGap = .46;
  const landingDelay = .48;
  const track = [
    [0, 1], [1, 2, false, 0], [2, 0, true], [1, 0],
    [2, 1, false, 0], [0, 2, true], [2, 0], [0, 1, false, 2],
    [1, 2, true], [1, 0], [0, 2, false, 1], [2, 1, true], [2, 0], [1, 2],
  ];
  const arena = (state, view) => {
    const scale = Math.min(1.3, Math.max(.9, view.w / 360));
    const cameraX = Rules.clamp(state.x, Math.min(size.w / 2, view.w / (scale * 2)),
      Math.max(size.w / 2, size.w - view.w / (scale * 2)));
    return {
      scale,
      x: view.w / 2 - cameraX * scale,
      y: (view.top + view.bottom) / 2 - state.y * scale,
    };
  };

  function disk(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function triangle(ctx, x, y, r, angle, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(-r * .7, -r * .65);
    ctx.lineTo(-r * .7, r * .65);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function patrolPosition({x, y, w, h, phase, rate}, time) {
    return {
      x: x + w * Math.cos(time * rate + phase),
      y: y + h * Math.sin(time * rate + phase),
    };
  }

  function loseLife(state) {
    state.lives = state.lives > 1 ? state.lives - 1 : 3;
  }

  function circlesState(saved, kind) {
    const from = saved || {};
    const taken = food.map((_, i) => from.taken?.[i] === true);
    const score = Math.min(circleGoal, taken.filter(Boolean).length);
    const state = {
      layout: 2,
      kind: kind === 'black' ? 'black' : 'red', taken, score,
      lives: int(from.lives, 3, 1, 3),
      time: number(from.time, 0, 0, Number.MAX_SAFE_INTEGER),
      guard: number(from.guard, 1, 0, 1),
      cooldown: number(from.cooldown, 0, 0, CONTROL.dashCooldown),
      dash: number(from.dash, 0, 0, .23),
      dx: number(from.dx, 0, -1, 1),
      dy: number(from.dy, -1, -1, 1),
      target: null,
    };
    const r = radius(state);
    const savedScale = from.layout === 2 ? 1 : legacyScale;
    state.x = number(from.x * savedScale, size.w / 2, r, size.w - r);
    state.y = number(from.y * savedScale, size.h / 2, r, size.h - r);
    return state;
  }

  function updateCircles(state, dt, direction) {
    if (state.score >= circleGoal) return;
    state.time += dt;
    state.guard = Math.max(0, state.guard - dt);
    state.cooldown = Math.max(0, state.cooldown - dt);

    let {x, y} = direction;
    let speed = HEROES[state.kind].speed * 40;
    let strength = Math.min(1, Math.hypot(x, y));
    if (x || y) state.target = null;
    if (state.target) {
      strength = 1;
      x = state.target.x - state.x;
      y = state.target.y - state.y;
      if (Math.hypot(x, y) <= speed * dt) {
        state.target = null;
        x = y = 0;
      }
    }
    const length = Math.hypot(x, y);
    if (state.dash > 0) {
      state.dash = Math.max(0, state.dash - dt);
      x = state.dx;
      y = state.dy;
      speed = 480;
    } else if (length) {
      x /= length;
      y /= length;
      state.dx = x;
      state.dy = y;
      speed *= strength;
    }

    let r = radius(state);
    state.x = Rules.clamp(state.x + x * speed * dt, r, size.w - r);
    state.y = Rules.clamp(state.y + y * speed * dt, r, size.h - r);
    for (let i = 0; i < food.length; i++) {
      if (state.taken[i]) continue;
      const [fx, fy, fr] = food[i];
      if (!Rules.hit(state, {x: fx, y: fy}, r + fr)) continue;
      if (r > fr) {
        state.taken[i] = true;
        state.score++;
        if (state.score >= circleGoal) return;
        r = radius(state);
      } else if (!state.guard) {
        resetCircles(state);
        return;
      }
    }
    if (state.guard) return;
    if (patrols.some(patrol => Rules.hit(state, patrolPosition(patrol, state.time), r + patrol.r))) {
      resetCircles(state);
    }
  }

  function resetCircles(state) {
    loseLife(state);
    state.x = size.w / 2;
    state.y = size.h / 2;
    state.guard = 1;
    state.dash = 0;
    state.target = null;
  }

  function circlesInput(state, action, point, view) {
    if (action === 'tap' && point) {
      const field = arena(state, view);
      const r = radius(state);
      state.target = {
        x: Rules.clamp((point.x - field.x) / field.scale, r, size.w - r),
        y: Rules.clamp((point.y - field.y) / field.scale, r, size.h - r),
      };
      return;
    }
    if (state.cooldown || (action !== 'activate' && action !== 'flick')) return;
    if (action === 'flick') {
      const length = Math.hypot(point?.dx, point?.dy);
      if (!Number.isFinite(length) || !length) return;
      state.dx = point.dx / length;
      state.dy = point.dy / length;
    }
    state.dash = .23;
    state.cooldown = CONTROL.dashCooldown;
    state.target = null;
  }

  function drawCircleNavigation(state, ctx, view, field) {
    const r = radius(state);
    const mapHeight = Math.min(87, (view.bottom - view.top) / 3);
    const mapScale = mapHeight / size.h;
    const mapWidth = size.w * mapScale;
    const left = view.w - mapWidth - 13;
    const top = view.bottom - mapHeight - 8;
    ctx.fillStyle = COLORS.light;
    ctx.fillRect(left, top, mapWidth, mapHeight);
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 1;
    ctx.strokeRect(left, top, mapWidth, mapHeight);
    let nearest;
    let distance = Infinity;
    for (let i = 0; i < food.length; i++) {
      if (state.taken[i] || food[i][2] >= r) continue;
      const [x, y] = food[i];
      disk(ctx, left + x * mapScale, top + y * mapScale, 1.6, COLORS.blue);
      const d = Math.hypot(x - state.x, y - state.y);
      if (d >= distance) continue;
      distance = d;
      nearest = { x, y };
    }
    ctx.fillStyle = COLORS.red;
    ctx.fillRect(left + state.x * mapScale - 2, top + state.y * mapScale - 2, 4, 4);
    if (!nearest || state.score >= circleGoal) return;
    const tx = field.x + nearest.x * field.scale;
    const ty = field.y + nearest.y * field.scale;
    if (tx >= 18 && tx <= view.w - 18 && ty >= view.top + 16 && ty <= view.bottom - 16) return;
    const hx = field.x + state.x * field.scale;
    const hy = field.y + state.y * field.scale;
    const dx = tx - hx;
    const dy = ty - hy;
    const edgeX = (dx < 0 ? 17 - hx : view.w - 17 - hx) / dx;
    const edgeY = (dy < 0 ? view.top + 17 - hy : view.bottom - 17 - hy) / dy;
    const fraction = Math.min(edgeX, edgeY);
    triangle(ctx, hx + dx * fraction, hy + dy * fraction, 9, Math.atan2(dy, dx), COLORS.blue);
  }

  function drawCircles(state, ctx, view) {
    const field = arena(state, view);
    ctx.save();
    ctx.translate(field.x, field.y);
    ctx.scale(field.scale, field.scale);
    const step = 40;
    const left = -field.x / field.scale;
    const top = -field.y / field.scale;
    ctx.strokeStyle = '#D6CDBC';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.floor(left / step) * step; x <= left + view.w / field.scale; x += step) {
      ctx.moveTo(x, top);
      ctx.lineTo(x, top + view.h / field.scale);
    }
    for (let y = Math.floor(top / step) * step; y <= top + view.h / field.scale; y += step) {
      ctx.moveTo(left, y);
      ctx.lineTo(left + view.w / field.scale, y);
    }
    ctx.stroke();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, size.w, size.h);
    for (const [x, y, side, color] of monuments) {
      triangle(ctx, x, y, side, Math.PI / 4, COLORS[color]);
      ctx.lineWidth = 2;
      ctx.strokeRect(x - side / 2, y - side / 2, side, side);
    }
    const r = radius(state);
    for (let i = 0; i < food.length; i++) {
      if (state.taken[i]) continue;
      const [x, y, smaller] = food[i];
      disk(ctx, x, y, smaller, r > smaller ? COLORS.blue : COLORS.wine);
    }
    for (const patrol of patrols) {
      const p = patrolPosition(patrol, state.time);
      disk(ctx, p.x, p.y, patrol.r, COLORS.wine);
      triangle(ctx, p.x, p.y, patrol.r * .73, state.time * patrol.rate + patrol.phase, COLORS.ink);
    }
    const side = r * 1.45;
    ctx.fillStyle = heroColor(view.kind);
    ctx.fillRect(state.x - side / 2, state.y - side / 2, side, side);
    if (state.guard) {
      ctx.strokeStyle = COLORS.yellow;
      ctx.strokeRect(state.x - side / 2 - 3, state.y - side / 2 - 3, side + 6, side + 6);
    }
    ctx.restore();
    drawCircleNavigation(state, ctx, view, field);
  }

  function runnerState(saved) {
    const from = saved || {};
    const jumpLength = from.jumpLength === longJumpTime ? longJumpTime : jumpTime;
    return {
      score: int(from.score, 0, 0, runnerGoal),
      lives: int(from.lives, 3, 1, 3),
      lane: int(from.lane, 1, 0, 2),
      distance: number(from.distance, 0, 0, period),
      approach: number(from.approach, .4, 0, .8),
      jump: number(from.jump, 0, 0, jumpLength),
      jumpLength,
      recovery: number(from.recovery, 0, 0, landingDelay),
      trail: number(from.trail, 0, 0, .28),
      boost: int(from.boost, 0, 0, 2),
      time: number(from.time, 0, 0, Number.MAX_SAFE_INTEGER),
      pulse: 0,
    };
  }

  function jumpHeight(state) {
    return Math.sin(Math.PI * (state.jump / state.jumpLength));
  }

  function runnerCollision(state) {
    loseLife(state);
    state.distance = 0;
    state.approach = .55;
    state.jump = 0;
    state.recovery = 0;
    state.trail = 0;
  }

  function updateRunner(state, dt) {
    if (state.score >= runnerGoal) return;
    state.time += dt;
    state.trail = Math.max(0, state.trail - dt);
    state.recovery = Math.max(0, state.recovery - dt);
    const jumping = state.jump > 0;
    state.jump = Math.max(0, state.jump - dt);
    if (jumping && state.jump === 0) state.recovery = landingDelay;
    if (state.approach > 0) {
      state.approach = Math.max(0, state.approach - dt);
      return;
    }
    const previous = state.distance;
    state.distance += dt;
    const [wall, hurdle, pair, boostLane] = track[state.score];
    if (pair && previous < period - pairGap && state.distance >= period - pairGap
      && state.lane === hurdle && jumpHeight(state) < .35) {
      runnerCollision(state);
      return;
    }
    if (state.distance < period) return;

    if (state.lane === wall || (state.lane === hurdle && jumpHeight(state) < .35)) {
      runnerCollision(state);
      return;
    }
    if (state.lane === boostLane) {
      state.boost = Math.min(2, state.boost + 1);
      state.pulse++;
    }
    state.score++;
    state.distance -= period;
    state.trail = .28;
  }

  const trackWidth = view => Math.min(view.w - 48, 390);

  function runnerInput(state, action, point, view) {
    if (action === 'tap' && point) {
      const width = trackWidth(view);
      const desired = Rules.clamp(Math.floor((point.x - (view.w - width) / 2) / (width / 3)), 0, 2);
      action = desired < state.lane ? 'left' : desired > state.lane ? 'right' : 'up';
    }
    if (action === 'left' || action === 'swipeLeft') state.lane = Math.max(0, state.lane - 1);
    if (action === 'right' || action === 'swipeRight') state.lane = Math.min(2, state.lane + 1);
    if ((action === 'up' || action === 'activate' || action === 'swipeUp')
      && state.jump === 0 && state.recovery === 0) {
      const row = track[state.score];
      const long = state.boost > 0 && row?.[2] && row[1] === state.lane
        && state.distance < period - pairGap;
      if (long) state.boost--;
      state.jumpLength = long ? longJumpTime : jumpTime;
      state.jump = state.jumpLength;
    }
  }

  function drawRunner(state, ctx, view) {
    const width = trackWidth(view);
    const left = (view.w - width) / 2;
    const laneWidth = width / 3;
    const laneX = lane => left + (lane + .5) * laneWidth;
    const ground = view.bottom - Math.min(42, (view.bottom - view.top) * .17);
    const reach = Math.max(30, ground - view.top - 18);
    const scale = Math.min(1, reach / 220);

    ctx.save();
    ctx.lineWidth = 2;
    ctx.strokeStyle = COLORS.ink;
    ctx.beginPath();
    for (let lane = 0; lane <= 3; lane++) {
      const x = left + lane * laneWidth;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, view.h);
    }
    ctx.stroke();
    ctx.fillStyle = COLORS.blue;
    for (let y = (state.time * 55) % 32 - 32; y < view.h; y += 32) {
      ctx.fillRect(left - 7, y, 5, 2);
      ctx.fillRect(left + width + 2, y, 5, 2);
    }
    // Signal runners stay on the rail outside the three playable lanes.
    const sideRunnerY = index => view.top + (view.bottom - view.top) * (.5 + .31 * Math.sin(state.time * .9 + index * 2));
    triangle(ctx, left - 12, sideRunnerY(0), 9, -Math.PI / 2, COLORS.orange);
    triangle(ctx, left + width + 12, sideRunnerY(1), 9, -Math.PI / 2, COLORS.violet);
    for (let i = state.trail > 0 && state.score > 0 ? -1 : 0; i < 2; i++) {
      const row = track[state.score + i];
      if (!row) break;
      const y = ground - reach * (i + 1 - state.distance / period);
      const [wall, hurdle, pair, boostLane] = row;
      const half = laneWidth * .32;
      ctx.fillStyle = COLORS.wine;
      ctx.fillRect(laneX(wall) - half, y - 22 * scale, half * 2, 22 * scale);
      ctx.fillStyle = COLORS.yellow;
      ctx.strokeStyle = pair ? COLORS.violet : COLORS.ink;
      ctx.fillRect(laneX(hurdle) - half, y - 7 * scale, half * 2, 7 * scale);
      ctx.strokeRect(laneX(hurdle) - half, y - 7 * scale, half * 2, 7 * scale);
      if (pair) {
        const front = y + reach * pairGap / period;
        if (front < ground + Math.max(22, reach * .14)) {
          ctx.fillRect(laneX(hurdle) - half, front - 7 * scale, half * 2, 7 * scale);
          ctx.strokeRect(laneX(hurdle) - half, front - 7 * scale, half * 2, 7 * scale);
        }
      }
      if (i >= 0 && boostLane !== undefined) {
        triangle(ctx, laneX(boostLane), y - 10 * scale, 10, -Math.PI / 2, COLORS.violet);
        triangle(ctx, laneX(boostLane), y - 17 * scale, 8, -Math.PI / 2, COLORS.blue);
      }
    }

    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(left, ground + 1, width, 2);
    const side = Math.min(laneWidth * .42, Math.max(16, 29 * scale));
    const height = jumpHeight(state) * Math.max(26, state.jumpLength === longJumpTime ? 65 * scale : 44 * scale);
    const x = laneX(state.lane);
    if (state.jump) {
      ctx.fillStyle = COLORS.ink;
      ctx.fillRect(x - side / 2, ground - 2, side, 2);
      ctx.save();
      ctx.translate(x, ground - height - side / 2);
      ctx.rotate(jumpHeight(state) * .32);
    } else {
      ctx.save();
      ctx.translate(x, ground - side / 2);
    }
    ctx.fillStyle = heroColor(view.kind);
    ctx.fillRect(-side / 2, -side / 2, side, side);
    ctx.restore();
    if (state.boost) {
      const label = 'ДЛИННЫЙ ПРЫЖОК ×' + state.boost;
      ctx.font = '700 12px Titul, sans-serif';
      ctx.textAlign = 'center';
      const textWidth = ctx.measureText(label).width + 13;
      ctx.fillStyle = COLORS.light;
      ctx.fillRect(view.w / 2 - textWidth / 2, view.bottom - 18, textWidth, 17);
      ctx.fillStyle = COLORS.violet;
      ctx.fillText(label, view.w / 2, view.bottom - 5);
    }
    ctx.restore();
  }

  Object.assign(CampaignModes, {
    2: {
      goal: circleGoal,
      hint: 'ищи синие круги по карте · избегай тёмных',
      create: circlesState,
      update: updateCircles,
      draw: drawCircles,
      input: circlesInput,
    },
    4: {
      goal: runnerGoal,
      hint: 'тап, ↑ или пробел — прыжок · фиолетовый знак — усиление',
      create: runnerState,
      update: updateRunner,
      draw: drawRunner,
      input: runnerInput,
    },
  });
})();
