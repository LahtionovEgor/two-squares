'use strict';

(() => {
  const beatSeconds = 0.94;
  const hitWindow = 0.19;
  const firstBeat = beatSeconds * 2;
  const notes = [
    {type:'triangle',color:COLORS.violet},
    {type:'diamond',color:COLORS.orange},
    {type:'circle',color:COLORS.wine},
    {type:'arch',color:COLORS.violet},
  ];
  const phaseOf = (time, beat) => time - (firstBeat + beat * beatSeconds);
  const number = (value, least, most, fallback = least) =>
    Number.isFinite(value) ? Rules.clamp(value, least, most) : fallback;

  CampaignModes[6] = {
    goal: 12,
    hint: 'касание / пробел · прыгай, когда фигура на черте',
    create(saved) {
      // Reload returns to the count-in and preserves the successful jumps.
      return {
        score: Math.floor(number(saved?.score, 0, this.goal)),
        started: false,
        time: 0,
        beat: 0,
        pulse: 0,
        jump: 0,
        missed: 0,
      };
    },
    input(state, action) {
      if (!['tap', 'activate', 'up', 'swipeUp'].includes(action)) return;
      if (!state.started) {
        state.started = true;
        return;
      }
      const beat = Math.max(0, Math.round((state.time - firstBeat) / beatSeconds));
      if (beat >= state.beat && Math.abs(phaseOf(state.time, beat)) <= hitWindow) {
        state.score++;
        state.beat = beat + 1;
        state.jump = 0.66;
        state.missed = 0;
      }
    },
    update(state, dt) {
      if (!state.started) return;
      state.time += dt;
      state.pulse = Math.floor(state.time / beatSeconds);
      state.jump = Math.max(0, state.jump - dt);
      state.missed = Math.max(0, state.missed - dt);
      if (phaseOf(state.time, state.beat) > hitWindow) {
        state.beat++;
        state.missed = 0.25;
      }
    },
    draw(state, ctx, view) {
      const area = view.bottom - view.top;
      const scale = Math.min(1, area / 170);
      const ground = view.top + area * 0.65;
      const marker = view.w * 0.28;
      const travel = Math.max(90, view.w * 0.49);
      const size = 28 * scale;
      const jump = Math.sin(Math.PI * state.jump / 0.66) * 55 * scale;
      const conductor=state.time / beatSeconds;
      if(state.jump>0){ctx.strokeStyle=COLORS.blue;ctx.lineWidth=2;ctx.beginPath();ctx.arc(marker,ground-size/2-jump,size*(1.1-state.jump/1.5),0,Math.PI*2);ctx.stroke();}

      ctx.fillStyle = COLORS.ink;
      ctx.fillRect(0, ground, view.w, 3);
      ctx.fillStyle = state.missed > 0 ? COLORS.red : COLORS.blue;
      ctx.fillRect(marker - hitWindow * travel, ground + 4, 2 * hitWindow * travel, 4);
      ctx.fillRect(marker - 1, ground - 54 * scale, 2, 54 * scale);
      for(let i=0;i<3;i++){
        const note=notes[(i+1)%notes.length];
        const lift=(1+Math.cos((conductor-i*.2)*Math.PI*2))*6*scale;
        drawFigure(ctx,{x:view.w*(.57+i*.13),y:ground+32*scale-lift,size:19*scale,
          type:note.type,color:note.color,angle:Math.sin(conductor*Math.PI+i)*.3,eyes:true});
      }
      if (state.started) {
        for (let beat = state.beat; beat <= state.beat + 4; beat++) {
          const x = marker - phaseOf(state.time, beat) * travel;
          if (x + size < 0 || x - size > view.w) continue;
          const note=notes[beat%notes.length];
          const onBeat=Math.abs(x-marker)<=hitWindow*travel;
          drawFigure(ctx,{x,y:ground-size*.4,size:size*.8,type:note.type,
            color:onBeat?COLORS.blue:note.color,eyes:true});
        }
      } else {
        ctx.fillStyle = COLORS.ink;
        ctx.font = '700 14px Titul, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('КАСАНИЕ ИЛИ ПРОБЕЛ', view.w / 2, view.top + area * 0.25);
      }
      drawSquare(ctx, marker, ground - size / 2 - jump, size, HEROES[view.kind].color, jump / 65);
    },
  };

  const targets = [0, 1, 2, 3, 0, 2];
  const initial = [1, 3, 1, 2, 3, 0];
  const colors = [COLORS.red, COLORS.blue, COLORS.orange, COLORS.wine, COLORS.violet, COLORS.ink];
  const tally = turns => turns.filter((turn, index) => turn === targets[index]).length;
  function panelLayout(view) {
    const area = view.bottom - view.top;
    const size = Math.min(88, (view.w - 36) / 3, area * 0.32);
    const gap = Math.min(12, size / 5);
    return {
      size, gap,
      x: (view.w - size * 3 - gap * 2) / 2,
      y: view.top + (area - size * 2 - gap) * 0.66,
    };
  }
  function fragment(ctx, x, y, tile, angle, color, outline) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle * Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(-tile, -tile);
    ctx.lineTo(0, -tile);
    ctx.lineTo(0, 0);
    ctx.lineTo(tile, 0);
    ctx.lineTo(tile, tile);
    ctx.lineTo(-tile, tile);
    ctx.closePath();
    if (outline) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.fill();
    }
    ctx.restore();
  }

  CampaignModes[7] = {
    goal: 6,
    hint: 'поверни детали по контуру · касание или стрелки + пробел',
    create(saved) {
      const turns = initial.map((turn, i) => Math.floor(number(saved?.turns?.[i], 0, 3, turn)));
      return { turns, score: tally(turns), selected: 0 };
    },
    update() {},
    input(state, action, point, view) {
      const shifts = {
        left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1],
        swipeLeft: [-1, 0], swipeRight: [1, 0], swipeUp: [0, -1], swipeDown: [0, 1],
      };
      if (shifts[action]) {
        const [dx, dy] = shifts[action];
        const col = Rules.clamp((state.selected % 3) + dx, 0, 2);
        const row = Rules.clamp(Math.floor(state.selected / 3) + dy, 0, 1);
        state.selected = row * 3 + col;
        return;
      }

      if (action === 'tap') {
        const box = panelLayout(view);
        const pitch = box.size + box.gap;
        const x = point.x - box.x;
        const y = point.y - box.y;
        const col = Math.floor(x / pitch);
        const row = Math.floor(y / pitch);
        if (col < 0 || col > 2 || row < 0 || row > 1 || x % pitch > box.size || y % pitch > box.size) return;
        state.selected = row * 3 + col;
      } else if (action !== 'activate') {
        return;
      }
      state.turns[state.selected] = (state.turns[state.selected] + 1) % 4;
      state.score = tally(state.turns);
    },
    draw(state, ctx, view) {
      const box = panelLayout(view);
      const sun = Math.min(box.size * 0.54, (box.y - view.top) * 0.8);
      drawSquare(ctx, view.w / 2, (view.top + box.y) / 2, sun, COLORS.yellow, Math.PI / 4);
      const spectatorsY=box.y+box.size*2+box.gap+Math.min(16,box.size*.22);
      ['triangle','circle','diamond'].forEach((type,index)=>{
        drawFigure(ctx,{x:view.w/2+(index-1)*box.size*.65,y:spectatorsY,
          size:box.size*.20,type,color:colors[index+1],eyes:true});
      });

      if(state.score===this.goal){
        const cx=view.w/2,cy=box.y+box.size,unit=box.size*.31;
        ctx.save();ctx.translate(cx,cy);ctx.rotate(-.16);
        ctx.fillStyle=COLORS.yellow;ctx.beginPath();ctx.arc(0,-unit*.6,unit*2.15,0,Math.PI*2);ctx.fill();
        for(let i=0;i<targets.length;i++){fragment(ctx,(i%3-1)*unit*1.6,(Math.floor(i/3)-.5)*unit*1.6,unit*.8,targets[i],colors[i],false);}
        ctx.restore();return;
      }
      for (let i = 0; i < targets.length; i++) {
        const x = box.x + (box.size + box.gap) * (i % 3);
        const y = box.y + (box.size + box.gap) * Math.floor(i / 3);
        const aligned = state.turns[i] === targets[i];
        const size = box.size * 0.21;
        ctx.fillStyle = aligned ? COLORS.paper : COLORS.light;
        ctx.fillRect(x, y, box.size, box.size);
        ctx.strokeStyle = state.selected === i ? COLORS.red : COLORS.ink;
        ctx.lineWidth = state.selected === i ? 3 : 1;
        ctx.strokeRect(x, y, box.size, box.size);
        fragment(ctx, x + box.size / 2, y + box.size / 2, size, state.turns[i], colors[i], false);
        if (!aligned) {
          fragment(ctx, x + box.size / 2, y + box.size / 2, size + 4, targets[i], COLORS.ink, true);
        }
      }
    },
  };
})();
