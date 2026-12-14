'use strict';
const InfinityPortals = {};
const COLORS={paper:'#EAE3D5',ink:'#171513',red:'#D2241B',wine:'#77151D',yellow:'#F3BE0F',blue:'#2354C9',orange:'#ED6E16',violet:'#47255E',light:'#FBFAF3'};
const Rules={clamp:InfinityRules.clamp};
const CampaignModes={};
(()=>{
const runnerGoal=Number.MAX_SAFE_INTEGER,period=1.62,jumpTime=.56,longJumpTime=.94,pairGap=.46,landingDelay=.48;
const number=(v,f,min,max)=>Number.isFinite(v)?Rules.clamp(v,min,max):f;
const int=(...a)=>Math.floor(number(...a));
const heroColor=kind=>kind==='black'?COLORS.ink:COLORS.red;
function loseLife(s){s.lives=s.lives>1?s.lives-1:3;s.hits=(s.hits||0)+1;}
function triangle(ctx,x,y,r,a,color){ctx.save();ctx.translate(x,y);ctx.rotate(a);ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(r,0);ctx.lineTo(-r*.7,-r*.65);ctx.lineTo(-r*.7,r*.65);ctx.closePath();ctx.fill();ctx.restore();}
function rowAt(i){if(i<0)return null;const r=InfinityRules.rng(InfinityRules.seed(i,71,4)),wall=Math.floor(r()*3),hurdle=(wall+1+Math.floor(r()*2))%3;const level=Math.floor(i/14)+1;return [wall,hurdle,i>5&&r()<Math.min(.6,.15+i*.005),r()<.65?(3-wall-hurdle):undefined,level>=12&&r()<.32?'double':level>=5&&r()<.30?'moving':level>=8&&r()<.30?'gate':'normal'];}
  function runnerState(saved) {
    const from = saved || {};
    const jumpLength = from.jumpLength === longJumpTime ? longJumpTime : jumpTime;
    return {
      score: int(from.score, 0, 0, runnerGoal), rowIndex:int(from.rowIndex,from.score||0,0,runnerGoal), streak:int(from.streak,0,0,runnerGoal), hits:int(from.hits,0,0,runnerGoal),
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
      energyEarned:int(from.energyEarned,0,0,runnerGoal),
    };
  }

  function jumpHeight(state) {
    return Math.sin(Math.PI * (state.jump / state.jumpLength));
  }

  function runnerCollision(state) {
    loseLife(state);state.rowIndex++;state.streak=0;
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
    const [wall, hurdle, pair, boostLane,variant] = rowAt(state.rowIndex);
    if (pair && variant!=='double' && previous < period - pairGap && state.distance >= period - pairGap
      && state.lane === hurdle && jumpHeight(state) < .35) {
      runnerCollision(state);
      return;
    }
    if (state.distance < period) return;

    if (state.lane === wall || (state.lane === hurdle && (variant==='double'||jumpHeight(state) < .35))) {
      runnerCollision(state);
      return;
    }
    if (state.lane === boostLane) {
      state.boost = Math.min(2, state.boost + 1);
      state.energyEarned++;state.pulse++;
    }
    state.score++;state.rowIndex++;state.streak++;
    state.distance -= period;
    state.trail = .28;
  }

  const trackWidth = (view,state) => Math.min(view.w - 48, 390)*(1-(state&&state.rowIndex>=154?.13*(.5+.5*Math.sin(Math.floor(state.rowIndex/14))):0));

  function runnerInput(state, action, point, view) {
    if (action === 'tap' && point) {
      const width = trackWidth(view,state);
      const desired = Rules.clamp(Math.floor((point.x - (view.w - width) / 2) / (width / 3)), 0, 2);
      if(desired!==state.lane){state.lane=desired;return;}action='up';
    }
    if (action === 'left' || action === 'swipeLeft') state.lane = Math.max(0, state.lane - 1);
    if (action === 'right' || action === 'swipeRight') state.lane = Math.min(2, state.lane + 1);
    if ((action === 'up' || action === 'activate' || action === 'swipeUp')
      && state.jump === 0 && state.recovery === 0) {
      const row = rowAt(state.rowIndex);
      const long = state.boost > 0 && row?.[2] && row[1] === state.lane
        && state.distance < period - pairGap;
      if (long) state.boost--;
      state.jumpLength = long ? longJumpTime : jumpTime;
      state.jump = state.jumpLength;
    }
  }

  function drawRunner(state, ctx, view) {
    const width = trackWidth(view,state);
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
      const row = rowAt(state.rowIndex + i);
      if (!row) break;
      const y = ground - reach * (i + 1 - state.distance / period);
      const [wall, hurdle, pair, boostLane,variant] = row;
      const half = laneWidth * .32;
      ctx.fillStyle = COLORS.wine;
      const shift=variant==='moving'&&i===0?Math.sign(hurdle-wall)*laneWidth*.8*Math.max(0,1-state.distance/period*2):0;ctx.fillRect(laneX(wall) - half+shift, y - 22 * scale, half * 2, 22 * scale);if(variant==='gate'){ctx.strokeStyle=COLORS.red;ctx.strokeRect(laneX(wall)-half,y-29*scale,half*2,29*scale);}
      ctx.fillStyle = variant==='double'?COLORS.wine:COLORS.yellow;
      ctx.strokeStyle = pair ? COLORS.violet : COLORS.ink;
      ctx.fillRect(laneX(hurdle) - half, y - (variant==='double'?22:7) * scale, half * 2, (variant==='double'?22:7) * scale);
      ctx.strokeRect(laneX(hurdle) - half, y - 7 * scale, half * 2, 7 * scale);
      if (pair && variant!=='double') {
        const front = y + reach * pairGap / period;
        if (front < ground + Math.max(22, reach * .14)) {
          ctx.fillRect(laneX(hurdle) - half, front - 7 * scale, half * 2, 7 * scale);
          ctx.strokeRect(laneX(hurdle) - half, front - 7 * scale, half * 2, 7 * scale);
        }
      }
      if (i >= 0 && boostLane !== undefined) {
        ctx.fillStyle=COLORS.blue;ctx.beginPath();ctx.arc(laneX(boostLane),y-13*scale,3.8*scale,0,Math.PI*2);ctx.fill();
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


InfinityPortals.speed={create:runnerState,update(s,dt){updateRunner(s,dt*Math.min(1.85,1.04+Math.floor(s.rowIndex/14)*.075));},draw:drawRunner,input:runnerInput,level:s=>Math.floor(s.rowIndex/14)+1,rowAt};
})();

/* A square clears the wall and lands beside fragments to assemble them. */
'use strict';

(() => {
  const arena = 0.75;
  const ground = 0.73;
  const radius = 0.02;
  let gravity = 0.92;
  const origin = { x: 0.12, y: 0.65 };
  const wall = { x: 0.36, y: 0.51, w: 0.07, h: ground - 0.51 };let extraWall=null;
  const landingWidth = 0.063;
  const assemblyTime = 0.68;
  const restTime = 0.40;
  const minSpeed = 0.48;
  const maxSpeed = 1.08;
  const angleStep = 0.035;
  const speedStep = 0.025;

  // Each position is [horizontal offset, height above ground, angle].
  const templates = [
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
  let groups=templates;
  function composition(level){
    const r=InfinityRules.rng(InfinityRules.seed(level,29,5)),palette=['ink','red','wine','yellow','blue','violet','orange'];
    return [0,1,2].map((_,i)=>({x:[.54,.70,.86][i]+(r()-.5)*.032,pieces:Array.from({length:4+Math.min(3,Math.floor(level/6))},(_,j)=>{const a=r()*6.28,form=['rectangle','circle','triangle'][Math.floor(r()*3)],w=.018+r()*.053,h=.018+r()*.07;return {form,color:palette[Math.floor(r()*palette.length)],w,h,from:[(j%3-1)*.025,.016+Math.floor(j/3)*.035,a],to:[(r()-.5)*.07,.035+j*.023,a+(r()-.5)*1.5]};})}));
  }
  function configure(level){const r=InfinityRules.rng(InfinityRules.seed(level,29,6));gravity=level>=21?.83+r()*.10:.92;wall.y=.49+r()*.045;wall.h=ground-wall.y;groups=composition(level);extraWall=level>=11?{x:.46,y:.65+r()*.02,w:.02,h:0}:null;if(extraWall)extraWall.h=ground-extraWall.y;}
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

  function wallAt(p){return [wall,extraWall].filter(Boolean).find(w=>p.x+radius>=w.x&&p.x-radius<=w.x+w.w&&p.y+radius>=w.y);}
  function inWall(p){return !!wallAt(p);}

  function groupX(group,i,state){return group.x+(state?.level>=6?.012*Math.sin((state.phase||0)*1.3+i*2):0);}
  function groupAt(x,hit,state){return groups.findIndex((group,i)=>!hit[i]&&Math.abs(groupX(group,i,state)-x)<=landingWidth);}

  function aimAt(state) {
    const dx = state.target.x - origin.x;
    const dy = origin.y - (ground - radius);
    const squared = state.speed * state.speed;
    const discriminant = squared * squared - gravity * (gravity * dx * dx + 2 * dy * squared);
    const tangent = (squared + (state.high ? 1 : -1) * Math.sqrt(Math.max(0, discriminant))) / (gravity * dx);
    state.angle = clamp(Math.atan(tangent), 0.04, 1.48);
  }

  function landing(state, x, reason = '') {
    const group = reason ? -1 : groupAt(x,state.hit,state);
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
    const hitWall=wallAt(next);if(hitWall){
      if(before.y+radius<hitWall.y){const edge=next.x<hitWall.x+hitWall.w/2?hitWall.x-radius:hitWall.x+hitWall.w+radius;fall(shot,edge,hitWall.y-radius,'wall',next.x);
      }else{
        fall(shot,hitWall.x-radius,Math.min(next.y,ground-radius),'wall');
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

  const mode = CampaignModes[5] = {
    goal: groups.length,
    hint: 'перелети стену · приземлись у деталей для сборки',
    create(saved) {
      const hit = groups.map((_, i) => saved?.hit?.[i] === true);
      const oldLanding = saved?.landing;
      let rest = null;
      if (oldLanding && Number.isFinite(oldLanding.x) && Number.isFinite(oldLanding.age)) {
        const reason = ['wall', 'edge'].includes(oldLanding.reason) ? oldLanding.reason : '';
        const x = clamp(oldLanding.x, radius, 1 - radius);
        const group = reason ? -1 : groupAt(x,hit,saved);
        rest = { x, group, reason, age: clamp(oldLanding.age, 0, group >= 0 ? assemblyTime : restTime) };
      }
      return {
        hit, score: hit.filter(Boolean).length, high: saved?.high === true,phase:bounded(saved?.phase,0,1e9,0),
        angle: bounded(saved?.angle, 0.04, 1.48, 0.57),
        speed: bounded(saved?.speed, minSpeed, maxSpeed, 0.96),
        target: saved?.target && Number.isFinite(saved.target.x)
          ? { x: clamp(saved.target.x, wall.x + wall.w + radius, 1 - radius) } : null,
        shot: rest ? null : restoreShot(saved?.shot),
        landing: rest, notice: rest?.group >= 0 ? 'СБОРКА' : '',
      };
    },
    update(state, dt) {
      if(!state.shot&&!state.landing&&!state.target)state.phase+=dt;
      if (state.landing) {
        const rest = state.landing;
        rest.age += dt;
        if (rest.age < (rest.group >= 0 ? assemblyTime : restTime)) return;
        if (rest.group >= 0) {
          state.hit[rest.group] = true;
          state.score++;state.target=null;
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
      for(const b of [wall,extraWall].filter(Boolean))box(ctx,{x:x(b.x),y:y(b.y),w:b.w*area.w,h:b.h*area.w},COLORS.wine);
      ctx.fillStyle = COLORS.ink;
      ctx.fillRect(x(0.06), y(origin.y + radius), area.w * 0.12, y(ground) - y(origin.y + radius));
      for (const [i, base] of groups.entries()) {
        const group={...base,x:groupX(base,i,state)};const progress = state.hit[i] ? 1 : state.landing?.group === i ? state.landing.age / assemblyTime : 0;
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
        state.target = { x: group >= 0 ? groupX(groups[group],group,state) : clamp(x, wall.x + wall.w + radius, 1 - radius) };state.high=true;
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
  InfinityPortals.proun={
    create(saved){const level=Math.max(1,Math.floor(saved?.level||1));configure(level);return {...mode.create(saved),level,completed:Math.max(0,Math.floor(saved?.completed||0)),transition:0};},
    update(s,dt){mode.update(s,dt);if(s.score>=mode.goal){s.transition+=dt;if(s.transition>=.42){const completed=s.completed+1,level=s.level+1;configure(level);Object.assign(s,mode.create(null),{level,completed,transition:0});}}},
    draw(s,ctx,v){mode.draw(s,ctx,v);}, gallery(level,ctx,w,h){const g=composition(level);const area={x:0,y:-h*.03,w:Math.min(w,h/.48)};ctx.save();ctx.translate(w*.08,-h*.35);ctx.scale(.93,1);for(const group of g)for(const piece of group.pieces)drawPiece(ctx,piece,area,group,1);ctx.restore();}, composition,
    input(s,a,p,v){mode.input(s,a,p,v);},
    level:s=>s.level
  };
})();
