'use strict';

const CampaignModes = {};
const CampaignZones = [
  { title: 'Белое' },
  { title: 'Чёрное тревожное', reward: 'Красный дом' },
  { title: 'Круги', reward: 'Круглая башня' },
  null, // ID 3 зарезервирован для сохранений прежней кампании.
  { title: 'Скорость', reward: 'Мост' },
  { title: 'Проун', reward: 'Проун' },
  { title: 'Ритм', reward: 'Ритм города' },
  { title: 'Победа над солнцем' },
];

function drawCampaignGrid(ctx, view, time, zone) {
  const fast=zone===4;
  const size=zone===6?32:zone===5?56:40;
  const x = (time * (fast ? 12 : 4)) % size;
  const y = (time * (fast ? 22 : 6)) % size;
  ctx.strokeStyle = '#D6CDBC';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let column = x; column < view.w; column += size) {
    ctx.moveTo(column, 0);
    ctx.lineTo(column+(zone===5?view.h*.2:0), view.h);
  }
  for (let row = y; row < view.h; row += size) {
    if(zone===4)continue;
    ctx.moveTo(0, row);
    ctx.lineTo(view.w, row+(zone===5?-view.w*.15:0));
  }
  ctx.stroke();
}

function drawFigure(ctx, {x,y,size,color,type,angle=0,eyes=false}) {
  const r=size/2;
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(angle);
  ctx.fillStyle=color;
  ctx.beginPath();
  if(type==='circle')ctx.arc(0,0,r,0,Math.PI*2);
  else if(type==='triangle'){
    ctx.moveTo(0,-r);
    ctx.lineTo(r,r);
    ctx.lineTo(-r,r);
  }else if(type==='diamond'){
    ctx.moveTo(0,-r);
    ctx.lineTo(r,0);
    ctx.lineTo(0,r);
    ctx.lineTo(-r,0);
  }else if(type==='arch'){
    ctx.moveTo(-r,r);
    ctx.lineTo(-r,-r);
    ctx.lineTo(r,-r);
    ctx.lineTo(r,r);
    ctx.lineTo(r*.38,r);
    ctx.lineTo(r*.38,0);
    ctx.lineTo(-r*.38,0);
    ctx.lineTo(-r*.38,r);
  }else ctx.rect(-r,-r,size,size);
  ctx.closePath();
  ctx.fill();
  if(eyes){
    ctx.fillStyle=[COLORS.yellow,COLORS.light,COLORS.orange].includes(color)?COLORS.ink:COLORS.light;
    const eye=Math.max(1.5,size*.09);
    ctx.fillRect(-r*.37,-r*.2,eye,eye);
    ctx.fillRect(r*.19,-r*.2,eye,eye);
  }
  ctx.restore();
}
