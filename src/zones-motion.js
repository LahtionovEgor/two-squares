'use strict';

(() => {
  const size = { w: 320, h: 400 };
  const circleGoal = 16;
  const food = [
    [123, 194, 6], [194, 216, 7], [181, 155, 8], [145, 245, 7],
    [98, 144, 9], [220, 259, 8], [63, 225, 11], [260, 185, 11],
    [252, 315, 13], [114, 322, 12], [190, 92, 12], [66, 83, 13],
    [91, 359, 16], [273, 69, 16], [152, 49, 17], [42, 284, 17],
    [217, 363, 18], [274, 266, 18], [43, 157, 19], [125, 103, 20],
  ];
  const patrols = [
    { x: 91, y: 58, w: 58, h: 17, rate: .8, phase: 0, r: 23 },
    { x: 263, y: 148, w: 24, h: 49, rate: 1, phase: 2, r: 27 },
    { x: 164, y: 314, w: 64, h: 17, rate: .9, phase: 4, r: 29 },
  ];
  const signedAxes = {
    swipeLeft: [-1, 0],
    swipeRight: [1, 0],
    swipeUp: [0, -1],
    swipeDown: [0, 1],
  };
  const number = (value, fallback, min, max) => Number.isFinite(value)
    ? Rules.clamp(value, min, max) : fallback;
  const int = (value, fallback, min, max) => Math.floor(number(value, fallback, min, max));
  const heroColor = kind => kind === 'black' ? COLORS.ink : COLORS.red;
  const radius = state => 10 + state.score * .85;
  const runnerGoal = 14;
  const period = 1.75;
  const jumpTime = .67;
  const track = [
    [0, 1], [1, 2], [2, 0], [1, 0], [2, 1], [0, 2], [2, 0],
    [0, 1], [1, 2], [1, 0], [0, 2], [2, 1], [2, 0], [1, 2],
  ];
  const arena = view => {
    const scale = Math.max(.05, Math.min((view.w - 24) / size.w, (view.bottom - view.top - 16) / size.h));
    return {
      scale,
      x: (view.w - size.w * scale) / 2,
      y: (view.top + view.bottom - size.h * scale) / 2,
    };
  };

  function disk(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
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
    state.x = number(from.x, size.w / 2, r, size.w - r);
    state.y = number(from.y, size.h / 2, r, size.h - r);
    return state;
  }

  function updateCircles(state, dt, direction) {
    if (state.score >= circleGoal) return;
    state.time += dt;
    state.guard = Math.max(0, state.guard - dt);
    state.cooldown = Math.max(0, state.cooldown - dt);

    let {x, y} = direction;
    let speed = HEROES[state.kind].speed * 27;
    if (x || y) state.target = null;
    if (state.target) {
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
      speed = 295;
    } else if (length) {
      x /= length;
      y /= length;
      state.dx = x;
      state.dy = y;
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
      const field = arena(view);
      const r = radius(state);
      state.target = {
        x: Rules.clamp((point.x - field.x) / field.scale, r, size.w - r),
        y: Rules.clamp((point.y - field.y) / field.scale, r, size.h - r),
      };
      return;
    }
    if (state.cooldown || (action !== 'activate' && !Object.prototype.hasOwnProperty.call(signedAxes, action))) return;
    if (action !== 'activate') [state.dx, state.dy] = signedAxes[action];
    state.dash = .23;
    state.cooldown = CONTROL.dashCooldown;
    state.target = null;
  }

  function drawCircles(state, ctx, view) {
    const field = arena(view);
    ctx.save();
    ctx.translate(field.x, field.y);
    ctx.scale(field.scale, field.scale);
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, size.w, size.h);
    const r = radius(state);
    for (let i = 0; i < food.length; i++) {
      if (state.taken[i]) continue;
      const [x, y, smaller] = food[i];
      disk(ctx, x, y, smaller, r > smaller ? COLORS.blue : COLORS.wine);
    }
    for (const patrol of patrols) {
      const p = patrolPosition(patrol, state.time);
      disk(ctx, p.x, p.y, patrol.r, COLORS.wine);
      disk(ctx, p.x, p.y, patrol.r * .66, COLORS.ink);
    }
    const side = r * 1.45;
    ctx.fillStyle = heroColor(view.kind);
    ctx.fillRect(state.x - side / 2, state.y - side / 2, side, side);
    if (state.guard) {
      ctx.strokeStyle = COLORS.yellow;
      ctx.strokeRect(state.x - side / 2 - 3, state.y - side / 2 - 3, side + 6, side + 6);
    }
    ctx.restore();
  }

  function runnerState(saved) {
    const from = saved || {};
    return {
      score: int(from.score, 0, 0, runnerGoal),
      lives: int(from.lives, 3, 1, 3),
      lane: int(from.lane, 1, 0, 2),
      distance: number(from.distance, 0, 0, period),
      approach: number(from.approach, .4, 0, .8),
      jump: number(from.jump, 0, 0, jumpTime),
    };
  }

  function jumpHeight(state) {
    return Math.sin(Math.PI * (state.jump / jumpTime));
  }

  function updateRunner(state, dt) {
    if (state.score >= runnerGoal) return;
    state.jump = Math.max(0, state.jump - dt);
    if (state.approach > 0) {
      state.approach = Math.max(0, state.approach - dt);
      return;
    }
    state.distance += dt;
    if (state.distance < period) return;

    const [wall, hurdle] = track[state.score];
    if (state.lane === wall || (state.lane === hurdle && jumpHeight(state) < .35)) {
      loseLife(state);
      state.distance = 0;
      state.approach = .55;
      state.jump = 0;
      return;
    }
    state.score++;
    state.distance -= period;
  }

  const trackWidth = view => Math.min(view.w - 26, 390);

  function runnerInput(state, action, point, view) {
    if (action === 'tap' && point) {
      const width = trackWidth(view);
      const desired = Rules.clamp(Math.floor((point.x - (view.w - width) / 2) / (width / 3)), 0, 2);
      action = desired < state.lane ? 'left' : desired > state.lane ? 'right' : 'up';
    }
    if (action === 'left' || action === 'swipeLeft') state.lane = Math.max(0, state.lane - 1);
    if (action === 'right' || action === 'swipeRight') state.lane = Math.min(2, state.lane + 1);
    if ((action === 'up' || action === 'activate' || action === 'swipeUp') && state.jump === 0) {
      state.jump = jumpTime;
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
    for (let y = ground - reach * 2 + (state.distance / period) * 32; y < view.h; y += 32) {
      ctx.fillRect(left - 7, y, 5, 2);
      ctx.fillRect(left + width + 2, y, 5, 2);
    }
    for (let i = 0; i < 2; i++) {
      const row = track[state.score + i];
      if (!row) break;
      const y = ground - reach * (i + 1 - state.distance / period);
      const [wall, hurdle] = row;
      const half = laneWidth * .32;
      ctx.fillStyle = COLORS.wine;
      ctx.fillRect(laneX(wall) - half, y - 22 * scale, half * 2, 22 * scale);
      ctx.fillStyle = COLORS.yellow;
      ctx.fillRect(laneX(hurdle) - half, y - 7 * scale, half * 2, 7 * scale);
      ctx.strokeRect(laneX(hurdle) - half, y - 7 * scale, half * 2, 7 * scale);
    }

    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(left, ground + 1, width, 2);
    const side = Math.min(laneWidth * .42, Math.max(16, 29 * scale));
    const height = jumpHeight(state) * 44 * scale;
    ctx.fillStyle = heroColor(view.kind);
    ctx.fillRect(laneX(state.lane) - side / 2, ground - height - side, side, side);
    ctx.restore();
  }

  Object.assign(CampaignModes, {
    2: {
      goal: circleGoal,
      hint: 'собирай синие круги · избегай тёмных',
      create: circlesState,
      update: updateCircles,
      draw: drawCircles,
      input: circlesInput,
    },
    4: {
      goal: runnerGoal,
      hint: 'вбок — смени полосу · вверх — прыгни через жёлтую планку',
      create: runnerState,
      update: updateRunner,
      draw: drawRunner,
      input: runnerInput,
    },
  });
})();
