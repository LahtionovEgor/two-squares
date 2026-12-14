'use strict';

const V3View = (() => {
  const ink = '#171513';
  const red = '#D2241B';
  const blue = '#2354C9';
  const light = '#FBFAF3';
  const paleBlue = '#86B4FF';
  const tau = 2 * Math.PI;

  function ring(ctx, radius) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, tau);
    ctx.stroke();
  }

  function trace(ctx, ...points) {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) {
      ctx.lineTo(points[i], points[i + 1]);
    }
    ctx.stroke();
  }

  function silhouette(ctx, shape, halfW, halfH) {
    ctx.beginPath();
    if (shape.shape === 'circle') {
      ctx.arc(0, 0, shape.r, 0, tau);
    } else {
      ctx.rect(-halfW, -halfH, halfW * 2, halfH * 2);
    }
  }

  function chevrons(ctx, centers, size) {
    for (const x of centers) {
      trace(ctx, x - size * .2, -size * .35, x + size * .14, 0, x - size * .2, size * .35);
    }
  }

  function marker(ctx, shape, size, angle) {
    const s = size;
    const material = shape.material;
    const direction = Number.isFinite(shape.axis) ? shape.axis - angle : 0;
    ctx.lineWidth = Math.max(1, Math.min(3, s / 9));

    switch (material) {
      case 'flow':
      case 'booster':
        ctx.rotate(direction);
        chevrons(ctx, [-s * .5, 0, s * .5], s);
        break;
      case 'catapult':
        ctx.rotate(direction);
        ctx.fillRect(-s * .8, -s * .58, s * .25, s * 1.16);
        ctx.beginPath();
        ctx.moveTo(-s * .36, -s * .58);
        ctx.lineTo(s * .75, 0);
        ctx.lineTo(-s * .36, s * .58);
        ctx.closePath();
        ctx.fill();
        break;
      case 'reflector':
        trace(ctx, -s * .75, s * .55, s * .75, -s * .55);
        trace(ctx, -s * .65, -s * .57, -s * .15, -s * .23, -s * .1, -s * .73);
        break;
      case 'elastic':
      case 'spring': {
        ctx.rotate(direction);
        const compression = Math.max(0, Math.min(1, shape.compression || 0));
        const reach = s * (1 - .5 * compression);
        trace(ctx, -reach * .8, 0, -reach * .54, -s * .4, -reach * .27, s * .4, 0, -s * .4,
          reach * .27, s * .4, reach * .54, -s * .4, reach * .8, 0);
        break;
      }
      case 'rotor':
        ring(ctx, s * .44);
        trace(ctx, -s * .77, 0, s * .77, 0);
        trace(ctx, 0, -s * .64, 0, s * .64);
        break;
      case 'resonant':
        ring(ctx, s * .28);
        ring(ctx, s * .65);
        break;
      case 'compression':
        ctx.rotate(direction);
        trace(ctx, -s * .78, -s * .55, -s * .28, 0, -s * .78, s * .55);
        trace(ctx, s * .78, -s * .55, s * .28, 0, s * .78, s * .55);
        break;
      case 'conveyor':
        ctx.rotate(direction);
        trace(ctx, -s * .76, -s * .65, s * .76, -s * .65);
        trace(ctx, -s * .76, s * .65, s * .76, s * .65);
        chevrons(ctx, [-s * .39, s * .33], s);
        break;
      case 'fragile':
        trace(ctx, -s * .78, -s * .58, -s * .22, -s * .14, s * .15, -s * .28, s * .03,
          s * .15, s * .65, s * .63);
        if (shape.damage > 0) {
          trace(ctx, s * .03, s * .15, -s * .43, s * .42, -s * .54, s * .75);
          trace(ctx, s * .15, -s * .28, s * .61, -s * .65);
        }
        break;
      case 'magnetic':
        if (shape.polarity < 0) {
          ctx.strokeRect(-s * .54, -s * .54, s * 1.08, s * 1.08);
        } else {
          ctx.fillRect(-s * .45, -s * .45, s * .9, s * .9);
        }
        break;
      case 'viscous': {
        const press = Math.max(0, Math.min(1, shape.compression || 0));
        for (let i = -1; i <= 1; i++) {
          const y = i * s * .46;
          trace(ctx, -s * .66, y, -s * .2, y + s * .13 * press, s * .33, y - s * .16 * press, s * .66, y);
        }
        break;
      }
      case 'slick':
        trace(ctx, -s * .81, 0, s * .81, 0);
        break;
      case 'brake':
        trace(ctx, -s * .7, -s * .65, -s * .7, s * .65);
        trace(ctx, 0, -s * .65, 0, s * .65);
        trace(ctx, s * .7, -s * .65, s * .7, s * .65);
        break;
      case 'mirror':
        trace(ctx, 0, -s * .7, 0, s * .7);
        trace(ctx, -s * .72, s * .55, -s * .27, -s * .45);
        trace(ctx, s * .72, s * .55, s * .27, -s * .45);
        break;
      case 'gravity':
        ring(ctx, s * .6);
        ctx.beginPath();
        ctx.arc(0, 0, s * .2, 0, tau);
        ctx.fill();
        break;
      case 'linked':
        ctx.strokeRect(-s * .72, -s * .38, s * .64, s * .76);
        ctx.strokeRect(s * .08, -s * .38, s * .64, s * .76);
        trace(ctx, -s * .29, 0, s * .29, 0);
        break;
      case 'transform':
        ctx.fillRect(-s * .76, -s * .55, s * .65, s * 1.1);
        ctx.fillRect(s * .11, -s * .55, s * .65, s * 1.1);
        trace(ctx, -s * .24, 0, s * .24, 0);
        break;
      case 'hazard':
        trace(ctx, -s * .65, -s * .65, s * .65, s * .65);
        trace(ctx, -s * .65, s * .65, s * .65, -s * .65);
        break;
    }
  }

  function drawShape(ctx, shape, z, fx) {
    const circle = shape.shape === 'circle';
    const halfW = circle ? shape.r : shape.w * .5;
    const halfH = circle ? shape.r : shape.h * .5;
    if (!(halfW > 0 && halfH > 0)) return;

    const dark = z === 1 || z === 6;
    const color = dark ? (z===1?'#C3B9AE':(shape.repel||shape.polarity===-1)?'#C3B9AE':red) : z===2?'#77151D':z===5&&shape.linkOrder===1?'#928B80':ink;
    const angle = shape.a || 0;
    if (shape.kind === 'wall' && !shape.warn && !circle && !angle) {
      ctx.fillStyle = color;
      ctx.fillRect(shape.x - halfW, shape.y - halfH, halfW * 2, halfH * 2);
      return;
    }

    const field = !shape.solid;
    const gate = shape.kind === 'gate';
    const dangerous = !!shape.harm;
    const warning = !!shape.warn;
    const accented = dangerous || warning;
    const hit = fx && shape.hitAge >= 0 && shape.hitAge < .14;
    const mechanical = shape.kind === 'fracture' || gate;
    const contrast = field ? color : dark || dangerous ? ink : light;

    ctx.save();
    ctx.translate(shape.x, shape.y);
    ctx.rotate(angle);
    if(shape.material==='gravity'||shape.material==='magnetic'){
      ctx.strokeStyle=dark?'#766C67':'#928B80';ctx.lineWidth=.85;
      for(let i=1;i<=3;i++)ring(ctx,shape.r+(Math.max(shape.r,shape.range||120)-shape.r)*i/3);
    }
    if(z===2 && shape.orbit){
      ctx.strokeStyle='#928B80';ctx.lineWidth=.7;
      if(shape.orbit?.rad===0){ring(ctx,65);ring(ctx,105);}
      ctx.fillStyle='rgba(119,21,29,.18)';ctx.strokeStyle=red;
      silhouette(ctx,shape,halfW,halfH);ctx.fill();ctx.stroke();
      ctx.strokeStyle='#928B80';ring(ctx,shape.r*.52);
      ctx.restore();return;
    }
    if(z===7&&circle){
      ctx.strokeStyle=ink;ctx.fillStyle='rgba(119,21,29,.10)';
      silhouette(ctx,shape,halfW,halfH);ctx.fill();ctx.stroke();
      ctx.strokeStyle=red;ring(ctx,shape.r*.66);
      ctx.restore();return;
    }
    if(shape.material==='brake'||shape.material==='viscous'){
      ctx.strokeStyle=dark?'#C3B9AE':ink;ctx.lineWidth=.85;
      for(let j=-2;j<=2;j++)for(let i=-1;i<=1;i++){const x=i*halfW*.65+(j%2)*4,y=j*halfH*.38;ctx.beginPath();ctx.moveTo(x-halfW*.22,y);ctx.quadraticCurveTo(x,y-2.5,x+halfW*.22,y);ctx.stroke();}
      ctx.restore();return;
    }
    if(shape.material==='flow'||shape.material==='booster'){
      ctx.strokeStyle=shape.material==='booster'?red:color;ctx.lineWidth=shape.material==='booster'?4:2.4;
      ctx.rotate((shape.axis??angle)-angle);
      const length=halfW*.9, height=Math.max(5,halfH*.55);
      if(shape.material==='booster')ctx.strokeRect(-halfW,-halfH,halfW*2,halfH*2);
      trace(ctx,-length,0,length,0,length-height,-height);
      trace(ctx,length,0,length-height,height);
      ctx.restore();return;
    }
    silhouette(ctx, shape, halfW, halfH);

    if (!field) {
      ctx.fillStyle = dangerous ? red : color;
      if(z===5&&shape.linkOrder===1){ctx.fillStyle='#A8A095';ctx.fill();ctx.strokeStyle=ink;ctx.lineWidth=1;ctx.stroke();}else ctx.fill();
    } else if (shape.material === 'viscous' || shape.material === 'slick' || shape.material === 'brake') {
      const alpha = ctx.globalAlpha;
      ctx.globalAlpha = alpha * .16;
      ctx.fillStyle = color;
      ctx.fill();
      ctx.globalAlpha = alpha;
    }

    if (field || accented || hit) {
      ctx.lineWidth = accented || hit ? 2 : 1;
      ctx.strokeStyle = accented ? red : hit ? (dark ? paleBlue : blue) : color;
      if (field && (shape.material === 'phase' || gate)) ctx.setLineDash([6, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const size = Math.min(halfW, halfH) * .78;
    if (mechanical) {
      ctx.strokeStyle = warning ? red : contrast;
      ctx.lineWidth = warning ? 2 : 1;
      if (gate) {
        const alongX = halfW >= halfH;
        const span = Math.max(halfW, halfH);
        if (!alongX) ctx.rotate(Math.PI / 2);
        for (const end of [-1, 1]) {
          trace(ctx, end * span * .75, -size * .65, end * span * .75, size * .65);
        }
        trace(ctx, -span * .55, 0, span * .55, 0);
      } else {
        const span = Math.max(halfW, halfH);
        if (halfW < halfH) ctx.rotate(Math.PI / 2);
        trace(ctx, -span * .84, 0, -span * .18, 0, 0, size * .58, span * .18, 0, span * .84, 0);
      }
    } else {
      ctx.strokeStyle = contrast;
      ctx.fillStyle = contrast;
      if(!['gravity','mirror'].includes(shape.material))marker(ctx, shape, size, angle);
    }

    ctx.restore();
  }

  function drawEffects(ctx, waves, fragments, time, fx = true) {
    const alpha = ctx.globalAlpha;
    ctx.save();
    ctx.lineWidth = 2;
    ctx.strokeStyle = blue;
    for (const wave of waves) {
      if (!(wave.r > 0) || wave.age >= wave.duration) continue;
      ctx.save();
      ctx.translate(wave.x, wave.y);
      ctx.globalAlpha = alpha * (fx ? Math.max(.18, 1 - wave.age / wave.duration) : .65);
      ring(ctx, wave.r);
      ctx.restore();
    }

    if (fx) {
      ctx.fillStyle = ink;
      for (const fragment of fragments) {
        if (fragment.ttl <= 0) continue;
        ctx.save();
        ctx.translate(fragment.x, fragment.y);
        ctx.rotate(fragment.a || 0);
        ctx.globalAlpha = alpha * Math.min(1, fragment.ttl * 3);
        ctx.fillRect(-fragment.w * .5, -fragment.h * .5, fragment.w, fragment.h);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  return {drawShape, drawEffects};
})();

if (typeof module !== 'undefined') module.exports = V3View;
