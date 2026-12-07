/* Construction and projectile zones for the Canvas campaign. */
'use strict';

(() => {
  const size = 6;
  const linesPerPlan = 2;
  const shapes = [
    { cells: [[0, 0], [1, 0], [2, 0]], color: 'red' },
    { cells: [[0, 0], [1, 0]], color: 'orange' },
    { cells: [[0, 0], [0, 1], [0, 2]], color: 'blue' },
    { cells: [[0, 0], [1, 0], [0, 1], [1, 1]], color: 'yellow' },
    { cells: [[0, 0], [0, 1], [1, 1]], color: 'wine' },
  ];
  const plans = [
    { rows: ['111000', '000000', '000000', '000000', '110011', '000000'], pieces: [0, 1, 4] },
    { rows: ['010000', '000000', '000000', '000000', '010000', '011111'], pieces: [2, 3, 1] },
    { rows: ['000000', '001000', '111101', '111100', '001000', '000000'], pieces: [4, 2, 0] },
  ];
  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
  const integer = (n, low, high, fallback = low) => Number.isInteger(n) ? clamp(n, low, high) : fallback;
  const inside = (point, rect) => point.x >= rect.x && point.x < rect.x + rect.w
    && point.y >= rect.y && point.y < rect.y + rect.h;

  // Reserve space for the piece tray or launch controls on short, wide screens.
  function layout(view, ratio, reserve, wideTools = 170) {
    const top = view.top + 8;
    const available = Math.max(1, view.bottom - top - 8);
    const side = view.w >= 480 && available < 330;
    const compact = side && available < reserve;
    const toolsWidth = compact ? wideTools : 170;
    const maxWidth = side ? view.w - toolsWidth - 36 : view.w - 24;
    const maxHeight = side ? available : Math.max(1, available - reserve - 8);
    const w = Math.min(maxWidth, maxHeight / ratio, 400);
    const h = w * ratio;
    const groupWidth = w + (side ? toolsWidth + 12 : 0);
    const x = (view.w - groupWidth) / 2;
    const y = top + Math.max(0, (available - h - (side ? 0 : reserve + 8)) / 2);
    return {
      area: { x, y, w, h }, compact,
      tools: { x: side ? x + w + 12 : Math.max(12, (view.w - Math.max(w, 220)) / 2),
        y: side ? top + Math.max(0, (available - (compact ? 44 : reserve)) / 2) : y + h + 8,
        w: side ? toolsWidth : Math.min(view.w - 24, Math.max(w, 220)) },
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

  function caption(ctx, text, x, y, color = COLORS.ink, fontSize = 13) {
    ctx.fillStyle = color;
    ctx.font = '700 ' + fontSize + 'px Titul, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  function button(ctx, rect, label, active = false) {
    box(ctx, rect, active ? COLORS.red : COLORS.light);
    caption(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2, active ? COLORS.light : COLORS.ink, 12);
  }

  function newPlan(plan) {
    const blueprint = plans[plan];
    return {
      plan, score: plan * linesPerPlan, lines: 0,
      board: blueprint.rows.join('').split('').map(Number),
      pieces: [...blueprint.pieces],
      piece: 0, col: 0, row: 0, notice: '', resetSelected: false,
    };
  }

  function restorePlan(saved) {
    const plan = integer(saved?.plan, 0, plans.length - 1);
    const state = newPlan(plan);
    if (!Array.isArray(saved?.board) || saved.board.length !== size * size
        || !saved.board.every(cell => Number.isInteger(cell) && cell >= 0 && cell <= shapes.length + 1)
        || !Array.isArray(saved?.pieces) || saved.pieces.length !== state.pieces.length
        || !saved.pieces.every((piece, index) => piece === -1 || piece === state.pieces[index])) return state;
    state.board = [...saved.board];
    state.pieces = [...saved.pieces];
    const maxLines = plan === plans.length - 1 ? linesPerPlan : linesPerPlan - 1;
    state.lines = integer(saved.lines, 0, maxLines);
    state.score = plan * linesPerPlan + state.lines;
    state.piece = integer(saved.piece, 0, state.pieces.length - 1);
    state.col = integer(saved.col, 0, size - 1);
    state.row = integer(saved.row, 0, size - 1);
    return state;
  }

  function placeable(state, shape, col, row) {
    return shape && shape.cells.every(([dx, dy]) => col + dx < size && row + dy < size
      && state.board[(row + dy) * size + col + dx] === 0);
  }

  function selectPiece(state, index) {
    if (state.pieces[index] >= 0) {
      state.piece = index;
      state.notice = '';
      state.resetSelected = false;
    }
  }

  function boardHasMove(state) {
    return state.pieces.some(piece => piece >= 0 && state.board.some((cell, index) => !cell
      && placeable(state, shapes[piece], index % size, Math.floor(index / size))));
  }

  function placePiece(state) {
    const piece = state.pieces[state.piece];
    const shape = shapes[piece];
    if (!placeable(state, shape, state.col, state.row)) {
      state.notice = 'ЗДЕСЬ НЕ ПОМЕЩАЕТСЯ';
      return;
    }
    for (const [dx, dy] of shape.cells) state.board[(state.row + dy) * size + state.col + dx] = piece + 2;
    state.pieces[state.piece] = -1;
    const indexes = Array.from({ length: size }, (_, i) => i);
    const rows = indexes.filter(row => indexes.every(col => state.board[row * size + col]));
    const cols = indexes.filter(col => indexes.every(row => state.board[row * size + col]));
    state.board = state.board.map((cell, i) => rows.includes(Math.floor(i / size)) || cols.includes(i % size) ? 0 : cell);
    state.lines = Math.min(linesPerPlan, state.lines + rows.length + cols.length);
    state.score = state.plan * linesPerPlan + state.lines;
    if (state.lines === linesPerPlan && state.plan < plans.length - 1) {
      Object.assign(state, newPlan(state.plan + 1));
      return;
    }
    const next = state.pieces.findIndex(candidate => candidate >= 0);
    state.piece = next < 0 ? 0 : next;
    state.notice = state.lines < linesPerPlan && !boardHasMove(state) ? 'НАЧНИ ЧЕРТЁЖ ЗАНОВО' : '';
  }

  function constructionLayout(view) {
    const { area, tools, compact } = layout(view, 1, 114, 240);
    const trayWidth = compact ? tools.w - 90 : tools.w;
    const tray = [0, 1, 2].map(index => ({
      x: tools.x + trayWidth * index / 3 + 2, y: tools.y, w: trayWidth / 3 - 4, h: 44,
    }));
    const reset = compact ? { x: tools.x + trayWidth + 4, y: tools.y, w: 86, h: 44 }
      : { x: tools.x, y: tools.y + 48, w: tools.w, h: 44 };
    return { area, tools, tray, reset, compact };
  }

  const construction = {
    goal: plans.length * linesPerPlan,
    hint: 'очищай ряды и столбцы · жест или стрелки, пробел',
    create: restorePlan,
    update() {},
    draw(state, ctx, view) {
      const { area, tray, reset, tools, compact } = constructionLayout(view);
      const cell = area.w / size;
      const shape = shapes[state.pieces[state.piece]];
      const fits = placeable(state, shape, state.col, state.row);
      ctx.save();
      for (let row = 0; row < size; row++) {
        for (let col = 0; col < size; col++) {
          const value = state.board[row * size + col];
          const color = value === 0 ? COLORS.paper : value === 1 ? COLORS.ink : COLORS[shapes[value - 2].color];
          box(ctx, { x: area.x + col * cell + 1, y: area.y + row * cell + 1, w: cell - 2, h: cell - 2 }, color);
        }
      }
      ctx.strokeStyle = fits ? COLORS.blue : COLORS.red;
      ctx.lineWidth = 3;
      for (const [dx, dy] of state.resetSelected ? [] : shape?.cells || [[0, 0]]) {
        const col = state.col + dx;
        const row = state.row + dy;
        if (col < size && row < size) ctx.strokeRect(area.x + col * cell + 4, area.y + row * cell + 4, cell - 8, cell - 8);
      }
      tray.forEach((rect, index) => {
        const item = shapes[state.pieces[index]];
        box(ctx, rect, index === state.piece && item ? COLORS.paper : COLORS.light, index === state.piece && item ? COLORS.blue : COLORS.ink);
        if (!item) return;
        const width = Math.max(...item.cells.map(([x]) => x)) + 1;
        const height = Math.max(...item.cells.map(([, y]) => y)) + 1;
        ctx.fillStyle = COLORS[item.color];
        for (const [x, y] of item.cells) ctx.fillRect(rect.x + (rect.w - width * 10) / 2 + x * 10, rect.y + (rect.h - height * 10) / 2 + y * 10, 9, 9);
      });
      button(ctx, reset, 'СНАЧАЛА', state.resetSelected);
      if (!compact || reset.y + 65 < view.bottom) {
        caption(ctx, state.notice || 'ЧЕРТЁЖ ' + (state.plan + 1) + ' ИЗ ' + plans.length,
          tools.x + tools.w / 2, reset.y + 58, state.notice ? COLORS.wine : COLORS.ink, 11);
      }
      ctx.restore();
    },
    input(state, action, point, view) {
      if (state.score >= this.goal) return;
      const { area, tray, reset } = constructionLayout(view);
      if (point) {
        const isTap = action === 'tap';
        const start = isTap ? point : { x: point.startX, y: point.startY };
        const piece = tray.findIndex(rect => inside(start, rect));
        selectPiece(state, piece);
        if (inside(point, area) && (isTap || piece >= 0)) {
          state.resetSelected = false;
          state.col = Math.floor((point.x - area.x) / area.w * size);
          state.row = Math.floor((point.y - area.y) / area.h * size);
          placePiece(state);
        } else if (isTap && inside(point, reset)) Object.assign(state, newPlan(state.plan));
        if (isTap || piece >= 0) return;
      }
      if (action === 'activate') {
        if (state.resetSelected || !boardHasMove(state)) Object.assign(state, newPlan(state.plan));
        else placePiece(state);
        return;
      }
      // A horizontal swipe in the control strip cycles the available pieces.
      if ((action === 'swipeLeft' || action === 'swipeRight') && point?.startY >= area.y + area.h) {
        const step = action === 'swipeLeft' ? -1 : 1;
        for (let i = 1; i < state.pieces.length; i++) {
          const index = (state.piece + i * step + state.pieces.length) % state.pieces.length;
          if (state.pieces[index] >= 0) { selectPiece(state, index); break; }
        }
        return;
      }
      // Moving beyond the left/right edge cycles pieces for keyboard players.
      const move = action.replace(/^swipe/, '').toLowerCase();
      const dx = Number(move === 'right') - Number(move === 'left');
      const dy = Number(move === 'down') - Number(move === 'up');
      if (state.resetSelected) {
        if (dy < 0) state.resetSelected = false;
        return;
      }
      if (dy > 0 && state.row === size - 1) {
        state.resetSelected = true;
        return;
      }
      if (dx && (state.col + dx < 0 || state.col + dx >= size)) {
        for (let i = 1; i < state.pieces.length; i++) {
          const index = (state.piece + i * dx + state.pieces.length) % state.pieces.length;
          if (state.pieces[index] >= 0) { selectPiece(state, index); break; }
        }
      }
      state.col = clamp(state.col + dx, 0, size - 1);
      state.row = clamp(state.row + dy, 0, size - 1);
      state.notice = '';
    },
  };

  const arena = 0.75;
  const gravity = 0.92;
  const origin = { x: 0.12, y: 0.65 };
  const walls = [
    { x: 0.05, y: 0.69, w: 0.15, h: 0.06, color: 'ink' },
    { x: 0.43, y: 0.50, w: 0.06, h: 0.25, color: 'wine' },
    { x: 0.73, y: 0.66, w: 0.24, h: 0.09, color: 'orange' },
  ];
  const targets = [
    { x: 0.30, y: 0.58, color: 'yellow' },
    { x: 0.62, y: 0.39, color: 'blue' },
    { x: 0.86, y: 0.60, color: 'red' },
  ];
  const targetRadius = 0.034;
  const shotRadius = 0.013;
  const minSpeed = 0.48;
  const maxSpeed = 1.08;
  const bounded = (value, min, max, fallback) => Number.isFinite(value) ? clamp(value, min, max) : fallback;

  function projectileLayout(view) {
    const { area, tools } = layout(view, arena, 70);
    const half = (tools.w - 6) / 2;
    return {
      area, tools,
      arc: { x: tools.x, y: tools.y, w: half, h: 44 },
      launch: { x: tools.x + half + 6, y: tools.y, w: half, h: 44 },
    };
  }

  function position(shot, time) {
    return { x: origin.x + Math.cos(shot.angle) * shot.speed * time,
      y: origin.y - Math.sin(shot.angle) * shot.speed * time + gravity * time * time / 2 };
  }

  function impact(point, hit) {
    if (point.x > 1 || point.y >= arena || point.x < 0) return -1;
    const target = targets.findIndex((t, i) => !hit[i] && Math.hypot(t.x - point.x, t.y - point.y) <= targetRadius + shotRadius);
    if (target >= 0) return target;
    if (walls.some(wall => point.x + shotRadius > wall.x && point.x - shotRadius < wall.x + wall.w
        && point.y + shotRadius > wall.y && point.y - shotRadius < wall.y + wall.h)) return -1;
    return null;
  }

  function aimAt(state, point) {
    const dx = Math.max(0.03, point.x - origin.x);
    const dy = origin.y - point.y;
    const v2 = state.speed * state.speed;
    const root = v2 * v2 - gravity * (gravity * dx * dx + 2 * dy * v2);
    if (root < 0) {
      state.angle = Math.atan((dy + Math.hypot(dx, dy)) / dx);
      return;
    }
    state.angle = clamp(Math.atan((v2 + (state.high ? 1 : -1) * Math.sqrt(root)) / (gravity * dx)), 0.06, 1.48);
  }

  const projectile = {
    goal: targets.length,
    hint: 'наведи пуск · стрелки меняют угол и силу, пробел запускает',
    create(saved) {
      const hit = targets.map((_, i) => saved?.hit?.[i] === true);
      const shot = saved?.shot;
      return {
        hit, score: hit.filter(Boolean).length, high: saved?.high === true,
        angle: bounded(saved?.angle, 0.06, 1.48, 0.57),
        speed: bounded(saved?.speed, minSpeed, maxSpeed, 0.96),
        target: saved?.target && Number.isFinite(saved.target.x) && Number.isFinite(saved.target.y)
          ? { x: clamp(saved.target.x, 0, 1), y: clamp(saved.target.y, 0, arena) } : null,
        shot: shot && Number.isFinite(shot.time) && shot.time >= 0 && shot.time < 3
          && Number.isFinite(shot.angle) && Number.isFinite(shot.speed)
          ? { time: shot.time, angle: clamp(shot.angle, 0.06, 1.48), speed: clamp(shot.speed, minSpeed, maxSpeed) } : null,
      };
    },
    update(state, dt) {
      const shot = state.shot;
      if (!shot) return;
      const steps = Math.max(1, Math.ceil(dt * 180));
      for (let i = 0; i < steps; i++) {
        shot.time += dt / steps;
        const hit = impact(position(shot, shot.time), state.hit);
        if (hit === null) continue;
        if (hit >= 0) {
          state.hit[hit] = true;
          state.score++;
        }
        state.shot = null;
        return;
      }
    },
    draw(state, ctx, view) {
      const { area, tools, launch, arc } = projectileLayout(view);
      const x = value => area.x + value * area.w;
      const y = value => area.y + value * area.w;
      ctx.save();
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(area.x, area.y, area.w, area.h);
      walls.forEach(wall => box(ctx, { x: x(wall.x), y: y(wall.y), w: wall.w * area.w, h: wall.h * area.w }, COLORS[wall.color]));
      targets.forEach((target, i) => {
        if (state.hit[i]) return;
        ctx.beginPath();
        ctx.arc(x(target.x), y(target.y), targetRadius * area.w, 0, 2 * Math.PI);
        ctx.fillStyle = COLORS[target.color];
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = COLORS.ink;
        ctx.fillRect(x(target.x) - 2, y(target.y) - 2, 4, 4);
      });
      const color = view.kind === 'black' ? COLORS.ink : COLORS.red;
      if (!state.shot) {
        ctx.fillStyle = color;
        for (let t = 0.04; t < 2; t += 0.04) {
          const p = position(state, t);
          if (impact(p, state.hit) !== null) break;
          if (p.y >= 0) ctx.fillRect(x(p.x) - 1, y(p.y) - 1, 3, 3);
        }
      }
      const p = state.shot ? position(state.shot, state.shot.time) : origin;
      const side = Math.max(8, area.w * shotRadius * 2);
      if (p.y >= 0) box(ctx, { x: x(p.x) - side / 2, y: y(p.y) - side / 2, w: side, h: side }, color);
      button(ctx, arc, state.high ? 'ДУГА ↑' : 'ДУГА ↓', state.high);
      button(ctx, launch, state.shot ? 'ПОЛЁТ' : 'ПУСК', !state.shot);
      if (launch.y + 68 < view.bottom) {
        caption(ctx, 'СИЛА ' + Math.round(state.speed / maxSpeed * 100) + '%', tools.x + tools.w / 2, launch.y + 61, COLORS.ink, 11);
      }
      ctx.restore();
    },
    input(state, action, point, view) {
      if (state.shot || state.score >= this.goal) return;
      const { area, launch, arc } = projectileLayout(view);
      if (action === 'activate' || (action === 'tap' && point && inside(point, launch))) {
        state.shot = { time: 0, speed: state.speed, angle: state.angle };
      } else if (action === 'tap' && point && inside(point, arc)) {
        state.high = !state.high;
        if (state.target) aimAt(state, state.target);
      } else if (point && inside(point, area)) {
        state.target = { x: (point.x - area.x) / area.w, y: (point.y - area.y) / area.w };
        aimAt(state, state.target);
      } else {
        const move = action.replace(/^swipe/, '').toLowerCase();
        if (move === 'up' || move === 'down') {
          state.angle = clamp(state.angle + (move === 'up' ? 0.035 : -0.035), 0.06, 1.48);
          state.target = null;
        }
        if (move === 'left' || move === 'right') {
          state.speed = clamp(state.speed + (move === 'right' ? 0.025 : -0.025), minSpeed, maxSpeed);
          if (state.target) aimAt(state, state.target);
        }
      }
    },
  };

  Object.assign(CampaignModes, { 3: construction, 5: projectile });
})();
