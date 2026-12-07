'use strict';

const CampaignModes = {};
const CampaignZones = [
  { title: 'Белое' },
  { title: 'Чёрное тревожное', reward: 'Красный дом' },
  { title: 'Круги', reward: 'Круглая башня' },
  { title: 'Стройка', reward: 'Ступени' },
  { title: 'Скорость', reward: 'Мост' },
  { title: 'Проун', reward: 'Проун' },
  { title: 'Ритм', reward: 'Ритм города' },
  { title: 'Победа над солнцем' },
];

function drawCampaignGrid(ctx, view, time, fast) {
  const size = 40;
  const x = (time * (fast ? 12 : 4)) % size;
  const y = (time * (fast ? 22 : 6)) % size;
  ctx.strokeStyle = '#D6CDBC';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let column = x; column < view.w; column += size) {
    ctx.moveTo(column, 0);
    ctx.lineTo(column, view.h);
  }
  for (let row = y; row < view.h; row += size) {
    ctx.moveTo(0, row);
    ctx.lineTo(view.w, row);
  }
  ctx.stroke();
}
