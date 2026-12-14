'use strict';

const V3Simulation = (() => {
  const Base = typeof module === 'undefined' ? InfinityRules : require('./infinity-rules');
  const World = typeof module === 'undefined' ? V3World : require('./v3-world');
  const Physics = typeof module === 'undefined' ? V3Physics : require('./v3-physics');
  const Materials = typeof module === 'undefined' ? V3Materials : require('./v3-materials');
  const Hole = typeof module === 'undefined' ? V3BlackHole : require('./v3-black-hole');
  const { clamp, lerp, collect, RESTORE, COST, DURATION } = Base;
  const SIDE = World.HERO_SIDE;
  const COMPANION_HALF = 12;
  const { CHUNK, names, colors } = World;
  const MAX_CHUNKS = 100;
  const CONTROL_RADIUS = 216;
  const START = { x: 768, y: 768 };
  const bounds = new WeakMap();

  function getChunk(s, x, y) {
    const key = x + ',' + y;
    const saved = s.cache.get(key);
    if (saved) {
      s.cache.delete(key);
      s.cache.set(key, saved);
      return saved;
    }
    const chunk = World.chunk(x,y,s.seed);
    s.cache.set(key, chunk);
    if (s.cache.size > MAX_CHUNKS) s.cache.delete(s.cache.keys().next().value);
    return chunk;
  }

  function nearby(s, rx, ry = rx, point = s) {
    const result = [];
    for (let y = Math.floor((point.y - ry) / CHUNK); y <= Math.floor((point.y + ry) / CHUNK); y++) {
      for (let x = Math.floor((point.x - rx) / CHUNK); x <= Math.floor((point.x + rx) / CHUNK); x++) {
        result.push(getChunk(s,x,y));
      }
    }
    return result;
  }

  function shape(o, time, s) {
    const raw = World.shape(o, time, s);
    return Materials.applyPatch(raw, s.dynamic[raw.id], time);
  }

  function shapes(chunks, s, time = s.time) {
    const seen = new Set(), result = [];
    for (const chunk of chunks) {
      for (const object of chunk.objects) {
        if (seen.has(object.id)) continue;
        seen.add(object.id);
        const item = shape(object,time,s);
        if (!item.broken) result.push(item);
        else result.push(...Materials.split(item).map(part => Materials.applyPatch(part,s.dynamic[part.id],time)));
      }
    }
    return result;
  }

  function within(shape, point, marginX, marginY = marginX) {
    let b=bounds.get(shape);
    if(!b){
      if(shape.shape==='circle')b={x:shape.r,y:shape.r};
      else if(!shape.a)b={x:shape.w/2,y:shape.h/2};
      else{
        const c=Math.abs(Math.cos(shape.a)),sin=Math.abs(Math.sin(shape.a));
        b={x:(shape.w*c+shape.h*sin)/2,y:(shape.w*sin+shape.h*c)/2};
      }
      bounds.set(shape,b);
    }
    return Math.abs(shape.x-point.x)<=b.x+marginX&&Math.abs(shape.y-point.y)<=b.y+marginY;
  }

  function collision(point, colliders, half = SIDE / 2) {
    const body={x:point.x,y:point.y,half};
    for (const shape of colliders) {
      if(shape.solid&&within(shape,point,half)&&Physics.overlap(body,shape))return shape;
    }
    return null;
  }

  function activePortal(s,p){return !!p&&!s.finishedPortals?.has(String(s.seed>>>0)+':'+p.x+','+p.y);}
  function isSafe(s, point, avoidPortals = true) {
    const chunks = nearby(s, 45, 45, point);
    if (collision(point, shapes(chunks,s))) return false;
    return !avoidPortals || !chunks.some(c => activePortal(s,c.portal) && Math.hypot(point.x - c.portal.x, point.y - c.portal.y) < Hole.HORIZON + SIDE/2 + 5);
  }

  function safePosition(s, point, radius = 210) {
    if (isSafe(s,point)) return point;
    const colliders = shapes(nearby(s,radius + 24,radius + 24,point),s);
    const portals = nearby(s,radius + 48,radius + 48,point).map(c => c.portal).filter(p=>activePortal(s,p));
    for (let range = 5; range <= radius; range += 5) {
      const samples = Math.ceil(2 * Math.PI * range / 9);
      for (let i = 0; i < samples; i++) {
        const a = i * Math.PI * 2 / samples;
        const p = {x:point.x + range * Math.cos(a),y:point.y + range * Math.sin(a)};
        if (collision(p,colliders) || portals.some(c => Math.hypot(p.x-c.x,p.y-c.y) < Hole.HORIZON + SIDE/2 + 5)) continue;
        return p;
      }
    }
    return null;
  }

  function companionPosition(s, preferred) {
    const candidates = [
      preferred,
      {x:s.x-48,y:s.y}, {x:s.x+48,y:s.y},
      {x:s.x,y:s.y-48}, {x:s.x,y:s.y+48},
    ];
    const colliders=shapes(nearby(s,76),s);
    for (const p of candidates) {
      if (Number.isFinite(p?.x) && Number.isFinite(p?.y) &&
          Math.hypot(p.x-s.x,p.y-s.y)<90 && !collision(p,colliders,COMPANION_HALF)) return {x:p.x,y:p.y};
    }
    return {x:s.x,y:s.y};
  }

  function create(saved = {}) {
    const s = Base.create(saved);
    s.seed = Number.isSafeInteger(saved.seed) ? saved.seed | 0 : 0;
    s.half = SIDE / 2;
    s.visited = new Set((Array.isArray(saved.visited) ? saved.visited : [0]).filter(id => Number.isInteger(id) && id >= 0 && id < names.length));
    s.seenMechanics = new Set(Array.isArray(saved.seenMechanics) ? saved.seenMechanics.filter(id => typeof id === 'string').slice(0,20) : []);
    s.dynamic = Object.assign(Object.create(null), Object.fromEntries(
      Object.entries(saved.dynamic || {}).slice(-Materials.limits.patches)));
    s.waves = [];
    s.fragments = [];
    s.cascade = [];
    s.controlX = s.controlY = s.viscous = 0;
    s.safeX = s.x;
    s.safeY = s.y;
    s.portalLock = null;
    s.finishedPortals = new Map();
    s.relocations = 0;
    const requested = {x:s.x,y:s.y};
    const safe = safePosition(s,requested) || safePosition(s,START);
    if (safe && (safe.x !== requested.x || safe.y !== requested.y)) s.relocations++;
    Object.assign(s,safe || START);
    s.safeX = s.x;
    s.safeY = s.y;
    s.companion = companionPosition(s,saved.companion);
    s.visited.add(World.area(s.x,s.y,s.seed));
    return s;
  }

  function snapshot(s) {
    return {
      ...Base.snapshot(s), seed:s.seed, dynamic:s.dynamic,
      companion:s.companion, seenMechanics:[...s.seenMechanics],
    };
  }

  function zeroVelocity(s) {
    s.vx = s.vy = s.controlX = s.controlY = 0;
  }

  function recover(s, old, colliders, contacts, events) {
    const crush = contacts.find(event => event.shape.escapes?.length);
    const point = {x:s.safeX,y:s.safeY};
    if (crush) {
      const { shape: plate } = crush;
      const axis = plate.escapeAxis === 'y' ? 'y' : 'x';
      const side = Math.sign(old[axis] - plate[axis]);
      const ranked = plate.escapes.slice().sort((a,b) => Math.abs(a[axis] - old[axis]) - Math.abs(b[axis] - old[axis]));
      const pocket = ranked.find(p => (!side || Math.sign(p[axis] - plate[axis]) === side) && !collision(p,colliders));
      if (pocket) {
        Object.assign(s,pocket);
        zeroVelocity(s);
        const angle = Math.atan2(pocket.y - old.y, pocket.x - old.x);
        Materials.launch(Physics,s,angle,2.1);
        Materials.addEvent(events,'compression',plate,3);
        s.relocations++;
        return;
      }
    }
    const safe = collision(point,colliders) ? safePosition(s,old,75) : point;
    Object.assign(s,safe || safePosition(s,old) || START);
    zeroVelocity(s);
    s.relocations++;
    Materials.addEvent(events,'recovery',s);
  }

  function companionStep(s, dt, colliders) {
    const velocity = Math.hypot(s.vx,s.vy);
    const axis = (Math.floor(s.x / CHUNK) + .5) * CHUNK;
    const mirror = World.area(s.x,s.y,s.seed) === 5 && Math.abs(s.x - axis) < 48;
    const goal = {
      x: mirror ? 2 * axis - s.x : s.x - (velocity > 10 ? s.vx / velocity * 52 : 48),
      y: mirror ? s.y : s.y - (velocity > 10 ? s.vy / velocity * 52 : 0),
    };
    const t = 1 - Math.exp(-dt * 5);
    const p = {x:lerp(s.companion.x,goal.x,t),y:lerp(s.companion.y,goal.y,t)};
    if (!collision(p,colliders,COMPANION_HALF)) s.companion = p;
    else if (!collision({x:p.x,y:s.companion.y},colliders,COMPANION_HALF)) s.companion.x = p.x;
    else if (!collision({x:s.companion.x,y:p.y},colliders,COMPANION_HALF)) s.companion.y = p.y;
    else if (Math.hypot(s.companion.x-s.x,s.companion.y-s.y) > 85) s.companion = {x:s.x,y:s.y};
    return mirror;
  }

  function takeEnergy(s) {
    s.total++;
    s.energy++;
    if (s.energy === COST) {
      s.energy = 0;
      s.boost = Math.min(Base.MAX_BOOST, s.boost + DURATION);
      return 'boost';
    }
    return 'energy';
  }

  function energy(s, chunks, colliders, portals, dt, mirror) {
    let count = 0, boosted = false;
    const radius = s.kind === 'black' ? 80 : 60;
    const register = event => {
      if (event) count++;
      if (event === 'boost') boosted = true;
    };
    for (const c of chunks) {
      Base.restore(s,c);
      const hasField = c.z === 6 || (c.z === 5 && mirror) || c.portal;
      for (const d of c.dots) {
        if (d.sink || ((s.taken[c.key] || 0) & (1 << d.id))) continue;
        const dx = s.x - d.x, dy = s.y - d.y, distance = Math.hypot(dx,dy);
        // Keep distant particles at their homes outside locally simulated fields.
        if (distance > 285) continue;
        let x = d.x, y = d.y;
        if (distance > 0 && distance < radius) {
          const step = Math.min(distance,(110 + 220 * (1 - distance / radius)) * dt);
          x = d.x + dx / distance * step;
          y = d.y + dy / distance * step;
        }
        if (hasField) {
          for (const shape of colliders) {
            if (shape.material !== 'gravity') continue;
            const xdiff = shape.x - d.x, ydiff = shape.y - d.y, range = Math.hypot(xdiff,ydiff);
            if (range > 5 && range < 105) {
              const f = (shape.repel ? -1 : 1) * (110 - range) * .55 * dt / range;
              x += xdiff * f;
              y += ydiff * f;
            }
          }
        }
        if (!collision({x,y},colliders,2)) {
          d.x = x;
          d.y = y;
        }
        if (Math.hypot(s.x - d.x,s.y - d.y) < SIDE/2+3 ||
          (mirror && c.z === 5 && Math.hypot(s.companion.x - d.x,s.companion.y - d.y) < COMPANION_HALF+4)) register(collect(s,c,d));
      }
    }
    // A broken plate leaves three stable drops. The object's bit mask survives eviction.
    for (const c of chunks) {
      for (const original of c.objects) {
        const entry = s.dynamic[original.id];
        if (!entry?.broken || entry.drops === 7) continue;
        const plate = shape(original,s.time,s);
        for (let i=0;i<3;i++) {
          const x = plate.x + (i - 1) * 13, y = plate.y + 5;
          if (!(entry.drops & (1 << i)) && Math.hypot(s.x - x,s.y - y) < SIDE/2+6) {
            entry.drops |= 1 << i;
            register(takeEnergy(s));
          }
        }
      }
    }
    return {collected:count,boosted};
  }

  function driftEnergy(s,dt,radius=700){
    const chunks=nearby(s,Math.min(900,Math.max(500,radius))),cx=Math.floor(s.x/CHUNK),cy=Math.floor(s.y/CHUNK),key=cx+','+cy;
    if(s.energyPortalCache?.key!==key){const candidates=[];
      for(let y=cy-5;y<=cy+5;y++)for(let x=cx-5;x<=cx+5;x++){
        const p=World.portalCandidate(x,y,s.seed);if(p)candidates.push(p);
      }s.energyPortalCache={key,candidates};
    }
    const portals=s.energyPortalCache.candidates.filter(p=>activePortal(s,p)),ids=new Set(portals.map(p=>p.id));
    s.driftChunks=chunks;let collected=0,boosted=false;
    for(const c of chunks){for(const d of c.dots){
      if((s.taken[c.key]||0)&(1<<d.id))continue;
      if(d.sink){if(ids.has(d.sink))continue;d.sink=null;d.x=d.homeX;d.y=d.homeY;}
      const dx=s.x-d.x,dy=s.y-d.y,distance=Math.hypot(dx,dy),magnet=s.kind==='black'?80:60;
      // A displaced particle remains collectible even when its source chunk is outside the physics neighborhood.
      if(distance<SIDE/2+3){const e=Base.collect(s,c,d);if(e)collected++;if(e==='boost')boosted=true;continue;}
      if(distance<magnet){const k=Math.min(distance,(100+120*(1-distance/magnet))*dt)/distance;d.x+=dx*k;d.y+=dy*k;continue;}
      let nearest=null,best=Infinity;for(const p of portals){const dist=Math.hypot(p.x-d.x,p.y-d.y);if(dist<best){best=dist;nearest=p;}}
      if(nearest&&best<=18){d.sink=nearest.id;continue;}
      if(nearest){const k=Math.min(best-18,(38+180*Math.max(0,1-best/Hole.ENERGY_FIELD))*dt)/best;d.x+=(nearest.x-d.x)*k;d.y+=(nearest.y-d.y)*k;}
      else {d.x=lerp(d.x,d.homeX,dt);d.y=lerp(d.y,d.homeY,dt);}
    }}
    return {collected,boosted};
  }
  function step(s, dt, dir) {
    const time = s.time;
    s.time += dt;
    s.guard = Math.max(0, s.guard - dt);
    s.boost = Math.max(0, s.boost - dt);
    if (Math.floor(time / 15) !== Math.floor(s.time / 15)) {
      Materials.cleanup(s);
      for (const key of Object.keys(s.visit)) {
        if (s.time - s.visit[key] >= RESTORE) {
          delete s.taken[key];
          delete s.visit[key];
        }
      }
    }
    const old = {x:s.x,y:s.y};
    const radiusX = Math.max(CONTROL_RADIUS,Hole.FIELD) + Math.abs(s.vx) * dt;
    const radiusY = Math.max(CONTROL_RADIUS,Hole.FIELD) + Math.abs(s.vy) * dt;
    const chunks = nearby(s,radiusX,radiusY);
    const colliders = shapes(chunks,s,time).filter(o=>within(o,s,radiusX,radiusY));
    const portals = chunks.map(c => c.portal).filter(p=>activePortal(s,p));
    const events = [];
    const direction = Math.hypot(dir.x,dir.y);
    const n = Math.max(1,direction);
    const black = s.kind === 'black';
    const effect = Materials.areaEffect(s,s,colliders,dt,dir);
    const base = (black ? 160 : 200) * (s.boost > 0 ? 1.6 : 1) * (effect.dragged ? .45 : 1);
    const grip = effect.damping < .5 ? 2.8 : black ? 6.4 : 12;
    const k = 1 - Math.exp(-grip * dt);
    const drag = Math.exp(-effect.damping * dt);
    let extX = (s.vx - s.controlX) * drag, extY = (s.vy - s.controlY) * drag;
    if(s.portalLock&&!Hole.locked(s.portalLock,s.portalLock,s,s.time))s.portalLock=null;
    for (const portal of portals) {
      if (Hole.locked(s.portalLock,portal,s,s.time)) continue;
      const force = Hole.force(portal,s,dir);
      extX += force.x * dt;
      extY += force.y * dt;
    }
    s.controlX = lerp(s.controlX,dir.x / n * base,k);
    s.controlY = lerp(s.controlY,dir.y / n * base,k);
    s.vx = s.controlX + extX;
    s.vy = s.controlY + extY;
    Materials.advanceEffects(s,s,Physics,colliders,dt,events);
    Physics.limit(s);
    const result = Physics.move(s,colliders,dt,contact => {
      const response = Materials.materialContact(s,s,Physics,contact,colliders,events);
      if (contact.shape.solid && !response?.pass) {
        const projected = s.controlX * contact.nx + s.controlY * contact.ny;
        if (projected < 0) {
          s.controlX -= projected * contact.nx;
          s.controlY -= projected * contact.ny;
        }
      }
      return response;
    });
    for (const contact of result.contacts) {
      if (contact.phase === 'exit' && contact.shape.material === 'conveyor') {
        Materials.materialContact(s,s,Physics,contact,colliders,events);
      }
    }
    if (!result.safe) recover(s,old,shapes(chunks,s),result.contacts,events);
    else {
      s.safeX = s.x;
      s.safeY = s.y;
      s.distance += Math.hypot(s.x - old.x,s.y - old.y);
    }
    let portal = null;
    for (const p of portals) {
      const locked = Hole.locked(s.portalLock,p,s,s.time);
      if (Hole.capture(p,old,s,dir,locked)) {
        portal = p;
        break;
      }
    }
    if (s.portalLock && s.time >= s.portalLock.until && !portals.some(p => p.x === s.portalLock.x && p.y === s.portalLock.y)) s.portalLock = null;
    s.visited.add(World.area(s.x,s.y,s.seed));
    const mirror = companionStep(s,dt,colliders);
    const observed = energy(s,chunks,colliders,portals,dt,mirror);
    if (s.total >= 10) s.tutorial = true;
    return { ...observed, materials:events, impact:events.some(event => event.material === 'hazard'), portal, from:old };
  }

  function switchHero(s) {
    const companion = s.companion;
    if (Math.hypot(companion.x-s.x,companion.y-s.y) >= 90 || !isSafe(s,companion)) return null;
    s.companion = {x:s.x,y:s.y};
    s.x = s.safeX = companion.x;
    s.y = s.safeY = companion.y;
    s.kind = s.kind === 'red' ? 'black' : 'red';
    zeroVelocity(s);
    return s.kind;
  }

  const area = (x,y,seed) => World.area(x,y,seed);
  const background = (x,y,seed) => World.background(x,y,seed);
  return { CHUNK, SIDE, DURATION, names, colors, rng:Base.rng, fixedStep:Physics.fixedStep,
    create,snapshot,nearby,shape,shapes,within,isSafe,safePosition,companionPosition,step,activePortal,driftEnergy,takeEnergy,switchHero,zeroVelocity,area,background,lerp,clamp };
})();
if (typeof module !== 'undefined') module.exports = V3Simulation;
