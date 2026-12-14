'use strict';

const V3Materials = (() => {
  const limits = { patches: 128, waves: 16, fragments: 96, events: 64 };
  const strength = { light: 14400, heavy: 34000 };
  const speed = body => body.kind === 'black' ? 160 : 200;
  const mass = body => body.kind === 'black' ? 2 : 1;
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const size = shape => shape.shape === 'circle' ? shape.r : Math.max(shape.w, shape.h) / 2;
  const patchMaterials = new Set([
    'booster','catapult','spring','fragile','transform','movable','mirror','linked','rotor','magnetic','resonant','conveyor','flow','compression',
  ]);

  function patch(world, shape) {
    let entry = world.dynamic[shape.id];
    if (!entry && Object.keys(world.dynamic).length >= limits.patches) {
      const idle = Object.entries(world.dynamic).find(([,candidate]) =>
        !candidate.broken && !candidate.damage && !candidate.vx && !candidate.vy &&
        world.time - candidate.updated >= 2 && (candidate.releaseAt ?? 0) <= world.time);
      if (idle) delete world.dynamic[idle[0]];
    }
    if (!entry && Object.keys(world.dynamic).length < limits.patches) {
      entry = world.dynamic[shape.id] = { updated: world.time };
    }
    if (entry) entry.updated = world.time;
    return entry;
  }

  function applyPatch(shape, entry, time) {
    if (!entry) return shape;
    const age = Math.max(0, time - (entry.hitAt ?? -10));
    const remaining = Math.max(0, (entry.releaseAt ?? 0) - time);
    return {
      ...shape,
      x: shape.x + (entry.x || 0), y: shape.y + (entry.y || 0),
      vx: shape.vx + (entry.vx || 0), vy: shape.vy + (entry.vy || 0),
      a: shape.a + (entry.angle || 0), omega: shape.omega + (entry.omega || 0),
      polarity: entry.polarity ?? shape.polarity,
      hitAge: age, damage: entry.damage || 0,
      compression: remaining / Math.max(.12, entry.springDuration || .2),
      active: time < (entry.cooldown || 0),
      broken: entry.broken === true,
      solid: shape.solid && !entry.broken && (entry.openUntil ?? 0) <= time,
    };
  }

  function movePatch(world, shape, dt) {
    const entry = world.dynamic[shape.id];
    if (!entry || entry.movedAt === world.time) return;
    if (world.time - (entry.movedAt ?? world.time) > .25) {
      entry.vx = 0;
      entry.vy = 0;
      entry.omega = 0;
    }
    entry.movedAt = world.time;
    if (shape.z === 0 && shape.material === 'movable' && (entry.x || entry.y || entry.angle)) {
      entry.vx = (entry.vx || 0) - (entry.x || 0) * 5.2 * dt;
      entry.vy = (entry.vy || 0) - (entry.y || 0) * 5.2 * dt;
      entry.omega = (entry.omega || 0) - (entry.angle || 0) * 5.2 * dt;
      if (Math.hypot(entry.x || 0, entry.y || 0) < .15 && Math.hypot(entry.vx,entry.vy) < .3) {
        entry.x = entry.y = entry.vx = entry.vy = 0;
      }
      if (Math.abs(entry.angle || 0) < .005 && Math.abs(entry.omega) < .01) entry.angle=entry.omega=0;
    }
    if (entry.vx || entry.vy || entry.omega) {
      entry.x = clamp((entry.x || 0) + (entry.vx || 0) * dt, -55, 55);
      entry.y = clamp((entry.y || 0) + (entry.vy || 0) * dt, -55, 55);
      entry.angle = (entry.angle || 0) + (entry.omega || 0) * dt;
      const drag = Math.exp(-4.2 * dt);
      entry.vx = (entry.vx || 0) * drag;
      entry.vy = (entry.vy || 0) * drag;
      entry.omega = (entry.omega || 0) * drag;
      if (Math.hypot(entry.vx, entry.vy) < .2) entry.vx = entry.vy = 0;
      if (Math.abs(entry.omega) < .005) entry.omega = 0;
      entry.updated = world.time;
    }
  }

  function cooldown(world, entry, duration) {
    if (!entry || (entry.cooldown || 0) > world.time) return false;
    entry.cooldown = world.time + duration;
    return true;
  }

  function addEvent(events, material, shape, strength = 1) {
    if (events.length < limits.events) events.push({ material, x: shape.x, y: shape.y, strength });
  }

  function launch(physics, body, axis, multiplier) {
    const force = multiplier * speed(body) * (body.kind === 'black' ? .85 : 1);
    const x = Math.cos(axis), y = Math.sin(axis);
    const current = body.vx * x + body.vy * y;
    const delta = Math.max(force - current, 0);
    physics.impulse(body, x * delta, y * delta);
  }

  function fragment(world, shape, entry) {
    entry.broken = true;
    entry.drops = 0;
    for (let i = 0; i < 6 && world.fragments.length < limits.fragments; i++) {
      const angle = shape.a + i * Math.PI / 3;
      world.fragments.push({
        x: shape.x, y: shape.y, w: 6 + i, h: 5 + i % 3, a: angle,
        vx: Math.cos(angle) * (90 + i * 19), vy: Math.sin(angle) * (90 + i * 19), ttl: .55 + i * .12,
      });
    }
  }

  function emitWave(world, shape, entry) {
    if (world.waves.length >= limits.waves || !cooldown(world,entry,1.1)) return false;
    world.waves.push({x:shape.x,y:shape.y,r:0,age:0,duration:.68,maxRadius:173,hit:new Set(),source:shape.id});
    return true;
  }

  function pushObject(entry, contact, body, scale = 1) {
    if (!entry) return;
    const force = clamp(contact.speed * mass(body) * scale, 18, 320);
    entry.vx = clamp((entry.vx || 0) - contact.nx * force, -380, 380);
    entry.vy = clamp((entry.vy || 0) - contact.ny * force, -380, 380);
    const armX = contact.pointX - contact.shape.x;
    const armY = contact.pointY - contact.shape.y;
    const torque = (-armX * contact.ny + armY * contact.nx) * force;
    entry.omega = clamp((entry.omega || 0) + torque / Math.max(400, size(contact.shape) ** 2 * 8), -3.2, 3.2);
  }

  function areaEffect(world, body, shapes, dt, dir) {
    let damping = 1.05, dragged = false, transported = false;
    for (const shape of shapes) {
      if (shape.broken) continue;
      const { material } = shape;
      const dx = shape.x - body.x, dy = shape.y - body.y;
      const d = Math.hypot(dx, dy), margin=body.half??10;
      const range = ['flow','conveyor','slick','brake','viscous'].includes(material) ? Math.max(shape.range||125, Math.hypot(shape.w,shape.h)/2+margin) : shape.range||125;
      if (d >= range) continue;
      const axis = shape.axis ?? shape.a;
      if ((material === 'gravity' || material === 'magnetic') && d > 1) {
        const color = body.kind === 'black' ? -1 : 1;
        const sign = material === 'gravity' ? (shape.repel || shape.polarity === -1 ? -1 : 1) : -(shape.polarity ?? 1) * color;
        const strength=material==='gravity'&&shape.redOrbit?(color<0?0:95):material==='gravity'&&color<0?125:250;
        const force = strength * sign * (1 - d / range) * dt / d;
        if(material==='gravity'&&shape.redOrbit){const orbit=Math.max(42,shape.r+22),radial=clamp((d-orbit)/Math.max(1,range-orbit),-.35,1),tangent=color>0?force*.35:0;body.vx+=dx*force*radial-dy*tangent;body.vy+=dy*force*radial+dx*tangent;}
        else{body.vx += dx * force;body.vy += dy * force;}
      }
      const c = Math.cos(shape.a), s = Math.sin(shape.a);
      const inside = shape.shape === 'circle' ? d <= shape.r + margin :
        Math.abs(dx * c + dy * s) <= shape.w / 2 + margin && Math.abs(-dx * s + dy * c) <= shape.h / 2 + margin;
      if (!inside) continue;
      if (material === 'flow' || material === 'conveyor') {
        const along = body.vx * Math.cos(axis) + body.vy * Math.sin(axis);
        const pull = material === 'flow' ? 270 : clamp((180 - along) * 4, -520, 520);
        body.vx += Math.cos(axis) * pull * dt;
        body.vy += Math.sin(axis) * pull * dt;
        transported ||= material === 'conveyor';
      }
      if (material === 'slick') damping = Math.min(damping, .24);
      if (material === 'brake') damping = Math.max(damping, 7.5);
      if (material === 'viscous') {
        const effort = Math.hypot(dir.x, dir.y);
        world.viscous += dt * (effort > .3 ? 1 : -.5);
        world.viscous = Math.max(0, world.viscous);
        if (world.viscous < (Math.hypot(world.companion.x - body.x, world.companion.y - body.y) < (body.half??10)*2+24 ? .72 : 1.45)) {
          damping = Math.max(damping, 6);
          dragged = true;
        }
      }
    }
    if (!shapes.some(shape => shape.material === 'viscous' && Math.hypot(shape.x - body.x, shape.y - body.y) <= size(shape) + (body.half??10))) world.viscous = 0;
    return { damping, dragged, transported };
  }

  function materialContact(world, body, physics, contact, nearby, events) {
    const { shape } = contact;
    const { material } = shape;
    const axis = shape.axis ?? shape.a;
    const normalAngle = Math.atan2(contact.ny, contact.nx);
    const impact = contact.enter || contact.phase === 'enter';
    const reactivePulse=material==='elastic'&&shape.z===7;
    const entry = impact && (patchMaterials.has(material)||reactivePulse) ? patch(world, shape) : world.dynamic[shape.id];
    if (impact && entry) entry.hitAt = world.time;
    switch (material) {
      case 'rigid':
        if (impact && contact.speed > 50) addEvent(events, material, shape);
        return { restitution: 0, friction: .05 };
      case 'elastic':
      case 'gravity':
        if (impact && reactivePulse && emitWave(world,shape,entry)) addEvent(events,'resonant',shape,3);
        if (impact) addEvent(events, material, shape);
        return { restitution: .94, friction: .025 };
      case 'reflector':
        if (impact) addEvent(events, material, shape, 2);
        return { restitution: 1.15, friction: 0 };
      case 'booster':
      case 'catapult':
        if (impact && cooldown(world, entry, .9)) {
          launch(physics, body, axis, material === 'catapult' ? 5 : 3.7);
          addEvent(events, material, shape, 4);
        }
        return { pass: true };
      case 'spring':
        if (impact && cooldown(world, entry, .95)) {
          entry.springDuration = clamp(.13 + contact.speed / 2000, .13, .32);
          entry.releaseAt = world.time + entry.springDuration;
          entry.springPower = clamp(2.2 + contact.speed / 270, 2.2, 4.5);
          entry.springAxis = shape.axis ?? normalAngle;
          addEvent(events, material, shape);
        }
        return { restitution: .08, friction: .12 };
      case 'fragile':
      case 'transform':
        if (entry?.broken) return { pass: true };
        if (impact && entry) {
          const energy = .5 * mass(body) * contact.speed ** 2;
          const threshold = material === 'fragile' ? strength.light : strength.heavy;
          entry.damage = (entry.damage || 0) + energy / threshold;
          if (entry.damage >= 1) {
            fragment(world, shape, entry);
            addEvent(events, material, shape, 3);
            body.vx *= .76;
            body.vy *= .76;
            return { pass: true };
          }
          addEvent(events, material, shape);
        }
        return { restitution: .14, friction: .15 };
      case 'movable':
      case 'mirror':
      case 'linked':
      case 'rotor':
        if (impact) {
          pushObject(entry, contact, body, material === 'rotor' ? .8 : .56);
          if (material === 'rotor' && entry) entry.vx = entry.vy = 0;
          if (material === 'mirror' && shape.link) {
            const peer = nearby.find(other => other.link === shape.link && other.id !== shape.id && other.material === 'mirror');
            if (peer) pushObject(patch(world, peer), { ...contact, shape: peer, nx: -contact.nx,
              pointX: peer.x - (contact.pointX-shape.x), pointY: peer.y+(contact.pointY-shape.y) }, body, .56);
            const gate = nearby.find(other=>other.link===shape.link&&other.kind==='mirrorGate');
            if(gate&&world.companion&&Math.hypot(world.companion.x-gate.x,world.companion.y-gate.y)<124){
              const gateState=patch(world,gate);
              if(gateState)gateState.openUntil=world.time+2.6;
            }
          }
          if (material === 'linked' && shape.link && cooldown(world, entry, 1.15)) {
            const chain = nearby.filter(other => other.link === shape.link && other.id !== shape.id && other.material === 'linked')
              .sort((a,b) => (a.linkOrder || 0) - (b.linkOrder || 0)).slice(0, 7);
            chain.forEach((other,i) => {
              if (world.cascade.length < limits.events && !world.cascade.some(event => event.id === other.id)) {
                world.cascade.push({ id: other.id, when: world.time + (i + 1) * .10, x: -contact.nx * 235 * .77 ** i, y: -contact.ny * 235 * .77 ** i });
              }
            });
          }
          if (material === 'rotor') {
            const radius = clamp(Math.hypot(contact.pointX - shape.x, contact.pointY - shape.y), 0, 96);
            if (radius > 16 && cooldown(world, entry, .85)) {
              const spin = Math.sign(entry.omega || 1);
              launch(physics, body, normalAngle + spin * Math.PI / 3, 1.45 + radius / 58);
            }
          }
          addEvent(events, material, shape);
        }
        return { restitution: material === 'rotor' ? .53 : .22, friction: .10 };
      case 'magnetic':
        if (impact && cooldown(world, entry, .65)) {
          entry.polarity = -(entry.polarity ?? shape.polarity ?? 1);
          addEvent(events, material, shape);
        }
        return { restitution: .75, friction: .02 };
      case 'slick':
        return shape.solid ? { restitution: .75, friction: 0 } : { pass: true };
      case 'brake':
        if (impact) {
          body.vx *= .37;
          body.vy *= .37;
          addEvent(events, material, shape);
        }
        return { restitution: 0, friction: .58 };
      case 'viscous':
        if (impact) addEvent(events, material, shape);
        return { pass: true };
      case 'phase':
        if (impact && shape.solid) addEvent(events, material, shape);
        // The front of a sliding gate blocks the approach without carrying
        // the player sideways as the leaves retract into the corridor walls.
        if (shape.kind === 'gate' && Math.abs(contact.nx) > .5) return { restitution: 0, friction: 0 };
        return { restitution: .58, friction: .05 };
      case 'resonant':
        if (impact && emitWave(world,shape,entry)) addEvent(events,material,shape,3);
        return { restitution: .34, friction: .05 };
      case 'conveyor':
        if (contact.phase === 'exit' && cooldown(world, entry, .8)) {
          launch(physics, body, axis, 2.6);
          addEvent(events, material, shape, 3);
        }
        return { pass: true };
      case 'flow':
        if (impact && cooldown(world, entry, .65)) {
          launch(physics, body, axis, 1.85);
          addEvent(events, material, shape);
        }
        return { pass: true };
      case 'compression':
        if (impact && shape.squeeze && Math.hypot(shape.vx,shape.vy)>12 && cooldown(world,entry,1)) {
          launch(physics,body,axis,2.7);
          addEvent(events,material,shape,3);
          return {restitution:.12,friction:.04};
        }
        if (impact && contact.speed > 15) addEvent(events, material, shape, 2);
        return { restitution: .12, friction: .04 };
      case 'hazard':
        if (shape.harm && !world.guard) {
          world.guard = 1;
          world.boost = 0;
          world.energy = Math.max(0, world.energy - (body.kind === 'black' ? 1 : 2));
          launch(physics, body, normalAngle, 2.15);
          addEvent(events, material, shape, 3);
        }
        return { restitution: .10, friction: .05 };
      case 'energy':
      case 'portal':
        return { pass: true };
      default:
        throw new Error('Undefined physical material: ' + material);
    }
  }

  function advanceEffects(world, body, physics, shapes, dt, events) {
    const byId = world.cascade.length ? new Map(shapes.map(shape => [shape.id, shape])) : null;
    for (const shape of shapes) {
      movePatch(world, shape, dt);
      const entry = world.dynamic[shape.id];
      if (!entry?.releaseAt || entry.releaseAt > world.time) continue;
      if (Math.hypot(body.x - shape.x, body.y - shape.y) <= size(shape) + 65) {
        launch(physics, body, entry.springAxis, entry.springPower);
        addEvent(events, 'spring', shape, 4);
      }
      entry.releaseAt = 0;
    }
    if(byId)world.cascade = world.cascade.filter(event => {
      if (event.when > world.time) return true;
      const shape = byId.get(event.id);
      if (!shape) return false;
      const entry = patch(world, shape);
      if (entry) {
        entry.vx = event.x;
        entry.vy = event.y;
        entry.omega = Math.hypot(event.x, event.y) / 100;
        entry.hitAt = world.time;
      }
      if (Math.hypot(body.x - shape.x, body.y - shape.y) < size(shape) + 22) {
        physics.impulse(body, event.x, event.y);
      }
      addEvent(events, 'linked', shape);
      return false;
    });
    for (const wave of world.waves) {
      const previous = wave.r;
      wave.age += dt;
      wave.r = Math.min(wave.maxRadius, wave.age / wave.duration * wave.maxRadius);
      const push = (target, id, callback) => {
        if (wave.hit.has(id)) return;
        const x = target.x - wave.x, y = target.y - wave.y, d = Math.hypot(x, y);
        if (!d || d > wave.r + 10 || d < previous - 12) return;
        wave.hit.add(id);
        const k = 450 * (1 - .5 * d / wave.maxRadius) / d;
        callback(x * k,y * k);
      };
      push(body, 'hero', (x,y) => {
        physics.impulse(body, x * (body.kind === 'black' ? .85 : 1), y * (body.kind === 'black' ? .85 : 1));
        addEvent(events, 'resonant', wave, 3);
      });
      for (const shape of shapes) {
        if (shape.id === wave.source || !['movable','linked','mirror','rotor','transform'].includes(shape.material)) continue;
        push(shape, shape.id, (x,y) => {
          const entry = patch(world, shape);
          if (entry) {
            entry.vx = clamp((entry.vx || 0) + .55 * x, -380, 380);
            entry.vy = clamp((entry.vy || 0) + .55 * y, -380, 380);
            entry.hitAt = world.time;
          }
        });
      }
    }
    if(world.waves.length)world.waves = world.waves.filter(wave => wave.age < wave.duration);
    for (const piece of world.fragments) {
      piece.x += piece.vx * dt;
      piece.y += piece.vy * dt;
      piece.a += dt * 3;
      piece.ttl -= dt;
    }
    if(world.fragments.length)world.fragments = world.fragments.filter(piece => piece.ttl > 0);
  }

  function split(shape) {
    if (shape.material !== 'transform' || !shape.broken) return [];
    const direction = shape.a;
    return [-1,1].map(sign => ({
      ...shape, id: shape.id + (sign < 0 ? ':a' : ':b'),
      x: shape.x + Math.cos(direction) * sign * (shape.w * .27 + 8),
      y: shape.y + Math.sin(direction) * sign * (shape.w * .27 + 8),
      w: shape.w * .42, h: shape.h * .61, a: direction + sign * .15,
      shape: 'box', material: sign < 0 ? 'movable' : 'elastic', solid: true, broken: false, damage: 0,
    }));
  }

  function cleanup(world) {
    for (const [id, entry] of Object.entries(world.dynamic)) {
      const age = world.time - entry.updated;
      if (age >= 600 || (age >= 2.5 && !entry.broken && !entry.damage && !entry.polarity &&
        !entry.x && !entry.y && !entry.angle && (entry.releaseAt ?? 0) <= world.time &&
        (entry.openUntil ?? 0) <= world.time)) delete world.dynamic[id];
    }
  }

  return { limits, patch, applyPatch, materialContact, areaEffect, advanceEffects, split, cleanup, addEvent, launch };
})();
if (typeof module !== 'undefined') module.exports = V3Materials;
