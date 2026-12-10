'use strict';
// Art portals use a fixed logical board; visual scale never changes the collision rules.
const V3Art = (() => {
 const W=320,H=400,TAU=Math.PI*2,INK='#171513',PAPER='#EAE3D5',RED='#D2241B',BLUE='#2354C9',YELLOW='#D7AE32',GREEN='#338255';
 const modes={
  gravity:{name:'ГРАВИТАЦИЯ',artist:'Казимир Малевич',help:'Направляй квадрат к активной фигуре. Красное притягивает, чёрное отталкивает, синее поворачивает, жёлтое ускоряет.'},
  orbits:{name:'ОРБИТЫ',artist:'Василий Кандинский',help:'Квадрат вращается вокруг центра. Нажми в момент, когда направление совпадёт с активной окружностью. Свайп меняет направление вращения.'},
  architectonics:{name:'АРХИТЕКТОНИКА',artist:'Любовь Попова',help:'Свайп поворачивает плоскость. Совмести её угол с контуром и коснись, чтобы закрепить.'},
  broadway:{name:'БРОДВЕЙ',artist:'Пит Мондриан',help:'Свайпы перемещают квадрат по перекрёсткам. Пройди к выделенному узлу, окрашивая линии.'},
  darkness:{name:'ТЬМА',artist:'Александр Родченко',help:'Коснись поля, чтобы направить квадрат и вызвать световую волну. Найди скрытые фигуры по их отражению.'},
  fracture:{name:'ЦВЕТОВОЙ РАЗЛОМ',artist:'Александра Экстер',help:'Направляй квадрат через движущийся проём. Жёлтые элементы ускоряют. Контакт со стеной отбрасывает назад.'},
  light:{name:'СВЕТ',artist:'Ольга Розанова',help:'Коснись выделенной точки, чтобы направить квадрат. Собирай цвет по пути: движение рисует полосу.'},
  fugue:{name:'ФУГА',artist:'Франтишек Купка',help:'Квадрат скользит по волне. Свайпы вверх и вниз меняют волну, касание ускоряет. Собери выделенные ноты.'}
 };
 // Public-domain photographic reproductions for level one. Later levels use generated art.
 const artworks={
  "gravity": [
    "Супрематическая композиция. Полёт аэроплана",
    1915,
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/73/Suprematist_Composition_-_Airplane_Flying_%28Malevich%2C_1915%29.jpg/500px-Suprematist_Composition_-_Airplane_Flying_%28Malevich%2C_1915%29.jpg",
    "https://commons.wikimedia.org/wiki/File:Suprematist_Composition_-_Airplane_Flying_(Malevich,_1915).jpg"
  ],
  "orbits": [
    "Композиция VIII",
    1923,
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ad/Wassily_Kandinsky_Composition_VIII.jpg/960px-Wassily_Kandinsky_Composition_VIII.jpg",
    "https://commons.wikimedia.org/wiki/File:Wassily_Kandinsky_Composition_VIII.jpg"
  ],
  "architectonics": [
    "Архитектоническая живопись",
    1917,
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6a/Architectonic_Painting_-_Lyubov_Popova.jpg/500px-Architectonic_Painting_-_Lyubov_Popova.jpg",
    "https://commons.wikimedia.org/wiki/File:Architectonic_Painting_-_Lyubov_Popova.jpg"
  ],
  "broadway": [
    "Бродвей. Буги-вуги",
    "1942–1943",
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/30/Piet_Mondrian%2C_1942_-_Broadway_Boogie_Woogie.jpg/500px-Piet_Mondrian%2C_1942_-_Broadway_Boogie_Woogie.jpg",
    "https://commons.wikimedia.org/wiki/File:Piet_Mondrian,_1942_-_Broadway_Boogie_Woogie.jpg"
  ],
  "fracture": [
    "Динамика цвета",
    1916,
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/62/Alexandra_Exter_Dynamique_des_couleurs_1916.jpg/500px-Alexandra_Exter_Dynamique_des_couleurs_1916.jpg",
    "https://commons.wikimedia.org/wiki/File:Alexandra_Exter_Dynamique_des_couleurs_1916.jpg"
  ],
  "light": [
    "Зелёная полоса",
    1917,
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3c/Green_Stripe_%28Rozanova%2C_1917%29.jpg/500px-Green_Stripe_%28Rozanova%2C_1917%29.jpg",
    "https://commons.wikimedia.org/wiki/File:Green_Stripe_(Rozanova,_1917).jpg"
  ]
};
 const images=new Map();let onImageReady=()=>{};
 function imageFor(id,level){
  if(level!==1||!artworks[id]||typeof Image==='undefined')return null;
  if(!images.has(id)){
   const img=new Image();img.referrerPolicy='no-referrer';img.decoding='async';
   images.set(id,img);img.onload=()=>onImageReady();img.onerror=()=>onImageReady();
   img.src=artworks[id][2];
  }
  const img=images.get(id);return img.complete&&img.naturalWidth>0?img:null;
 }
 function label(id,level){
  const a=artworks[id];
  return a&&imageFor(id,level)?modes[id].artist+' · «'+a[0]+'» · '+a[1]:modes[id].artist+' · интерпретация '+level;
 }
 function source(id,level){return level===1&&artworks[id]&&imageFor(id,level)?artworks[id][3]:null;}
 function historical(id,level,ctx,w,h,count){
  const img=imageFor(id,level);if(!img)return false;
  const k=Math.min(w/img.naturalWidth,h/img.naturalHeight),iw=img.naturalWidth*k,ih=img.naturalHeight*k,x=(w-iw)/2,y=(h-ih)/2;
  const progress=Math.min(1,count/pieces(id,level).length);
  // Successful gameplay interactions reveal successive bands; the player never drags puzzle tiles.
  ctx.save();ctx.fillStyle='#F3EEE3';ctx.fillRect(0,0,w,h);
  ctx.beginPath();ctx.rect(x,y,iw,ih*progress);ctx.clip();ctx.drawImage(img,x,y,iw,ih);ctx.restore();return true;
 }
 const ids=Object.keys(modes),clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),mod=(n,m)=>(n%m+m)%m;
 const finite=(v,d)=>Number.isFinite(v)?v:d;
 function seed(id,n){let s=(n*2654435761+ids.indexOf(id)*1013904223)>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
 const pieceCache=new Map();
 function pieces(id,level){
  const key=id+':'+level;if(pieceCache.has(key))return pieceCache.get(key);
  const r=seed(id,level), count=id==='light'?6:8, a=[];
  for(let i=0;i<count;i++){
   const k=i/(count-1), angle=r()*TAU, colors=id==='darkness'?['#282624','#36332F','#4B4540','#1C1B1A']:id==='light'?[GREEN,'#639C65','#36834B','#A4BDA0']:id==='fugue'?[RED,BLUE,INK]:[RED,INK,BLUE,YELLOW];
   let x=48+r()*224,y=55+r()*290;
   if(id==='orbits'){x=160+Math.cos(i*TAU/count)*112;y=200+Math.sin(i*TAU/count)*112;}
   if(id==='broadway'){x=40+Math.floor(r()*5)*60;y=50+Math.floor(r()*6)*60;}
   if(id==='fracture'){x=i%2?70:250;y=65+r()*270;}
   if(id==='light'){x=160+Math.sin(i*.8)*18;y=55+k*290;}
   if(id==='fugue'){x=40+(i%3)*120;y=60+k*280;}
   if(id==='broadway'&&a.length&&a[a.length-1].x===x&&a[a.length-1].y===y)x=x===280?220:x+60;
   a.push({x,y,w:25+r()*80,h:9+r()*48,angle:id==='architectonics'?Math.round(angle/(TAU/8))*(TAU/8):angle,color:colors[i%colors.length],kind:i%3===0?'circle':i%3===1?'rect':'triangle',lane:i%3});
  }
  const result=Object.freeze(a.map(Object.freeze));pieceCache.set(key,result);if(pieceCache.size>64)pieceCache.delete(pieceCache.keys().next().value);return result;
 }
 function create(id,saved={}){
  const level=clamp(Math.floor(finite(saved.level,1)),1,1000000000),count=pieces(id,level).length;
  return {level,completed:clamp(Math.floor(finite(saved.completed,0)),0,level-1),index:clamp(Math.floor(finite(saved.index,0)),0,count),x:clamp(finite(saved.x,id==='fracture'?70:160),12,W-12),y:clamp(finite(saved.y,200),12,H-12),vx:clamp(finite(saved.vx,0),-420,420),vy:clamp(finite(saved.vy,0),-420,420),t:clamp(finite(saved.t,0),0,1000000),angle:mod(finite(saved.angle,0),TAU),rotation:saved.rotation===-1?-1:1,turn:mod(Math.floor(finite(saved.turn,0)),8),lane:clamp(Math.floor(finite(saved.lane,1)),0,2),pulse:clamp(finite(saved.pulse,0),0,1.3),reveal:clamp(finite(saved.reveal,0),0,2.4),hits:clamp(Math.floor(finite(saved.hits,0)),0,1000000000),tx:clamp(finite(saved.tx,id==='fracture'?70:160),12,W-12),ty:clamp(finite(saved.ty,200),12,H-12)};
 }
 const near=(s,p,r=20)=>Math.hypot(s.x-p.x,s.y-p.y)<=r;
 function advance(s,id){
  s.index++;s.vx=s.vy=0;s.tx=s.x;s.ty=s.y;
  if(s.index>=pieces(id,s.level).length)s.reveal=2.4;
 }
 function logical(v){const scale=Math.max(.01,Math.min((v.w-12)/W,(v.bottom-v.top-8)/H));return {scale,x:(v.w-W*scale)/2,y:v.top+(v.bottom-v.top-H*scale)/2};}
 function input(id,s,a,p,v){
  if(s.reveal>0)return;
  const goal=pieces(id,s.level)[s.index];if(!goal)return;
  const dir=({left:[-1,0],swipeLeft:[-1,0],right:[1,0],swipeRight:[1,0],up:[0,-1],swipeUp:[0,-1],down:[0,1],swipeDown:[0,1]})[a];
  const tap=a==='tap'||a==='activate';
  if(id==='orbits'){
   if(dir){s.rotation*= -1;return;}
   if(tap){const target=Math.atan2(goal.y-200,goal.x-160),error=Math.abs(Math.atan2(Math.sin(s.angle-target),Math.cos(s.angle-target)));if(error<.29){s.x=goal.x;s.y=goal.y;advance(s,id);}else s.hits++;}return;
  }
  if(id==='architectonics'){
   if(dir)s.turn=mod(s.turn+(dir[0]+dir[1]>0?1:-1),8);
   if(tap){if(s.turn===Math.round(goal.angle/(TAU/8))%8)advance(s,id);else s.hits++;}return;
  }
  if(id==='broadway'){
   if(dir){s.x=clamp(Math.round((s.x-40)/60)*60+40+dir[0]*60,40,280);s.y=clamp(Math.round((s.y-50)/60)*60+50+dir[1]*60,50,350);}
   if(near(s,goal,1))advance(s,id);return;
  }
  if(id==='fugue'){
   if(dir)s.lane=clamp(s.lane+(dir[1]||dir[0]),0,2);
   if(tap)s.pulse=1.3;return;
  }
  if(id==='darkness')s.pulse=1.3;
  if(dir){s.tx=clamp(s.x+dir[0]*105,12,W-12);s.ty=clamp(s.y+dir[1]*105,12,H-12);}
  else if(tap&&p&&v){const b=logical(v);s.tx=clamp((p.x-b.x)/b.scale,12,W-12);s.ty=clamp((p.y-b.y)/b.scale,12,H-12);}
  else if(tap){s.tx=goal.x;s.ty=goal.y;}
 }
 function update(id,s,dt){
  if(!Number.isFinite(dt)||dt<=0)return;dt=Math.min(.05,dt);
  if(s.reveal>0){s.reveal=Math.max(0,s.reveal-dt);if(s.reveal===0){const next=create(id,{level:s.level+1,completed:s.completed+1,hits:s.hits});Object.assign(s,next);}return;}
  const ps=pieces(id,s.level),g=ps[s.index];if(!g){s.reveal=2.4;return;}
  s.t+=dt;s.pulse=Math.max(0,s.pulse-dt);
  if(id==='orbits'){s.angle=mod(s.angle+s.rotation*dt*Math.min(2.4,1.25+s.level*.025),TAU);s.x=160+Math.cos(s.angle)*78;s.y=200+Math.sin(s.angle)*78;return;}
  if(id==='architectonics'||id==='broadway')return;
  if(id==='fugue'){
   s.y+=dt*(s.pulse>0?135:68);if(s.y>H-15)s.y=15;
   s.x=40+s.lane*120+Math.sin(s.y*.045+s.t*.6)*13;
   if(s.lane===g.lane&&Math.abs(s.y-g.y)<16)advance(s,id);return;
  }
  const dx=s.tx-s.x,dy=s.ty-s.y,d=Math.hypot(dx,dy),speed=id==='light'?100:145;
  let vx=d>1?dx/d*Math.min(speed,d/dt):0,vy=d>1?dy/d*Math.min(speed,d/dt):0;
  if(id==='gravity'){
   const gx=g.x-s.x,gy=g.y-s.y,r=Math.max(15,Math.hypot(gx,gy)),f=clamp(90-r,0,65);
   if(g.color===RED){vx+=gx/r*f;vy+=gy/r*f;}
   if(g.color===INK){vx-=gx/r*f*.65;vy-=gy/r*f*.65;}
   if(g.color===BLUE){vx-=gy/r*f*.7;vy+=gx/r*f*.7;}
   if(g.color===YELLOW&&r<60){vx*=2.6;vy*=2.6;}
  }
  if(id==='fracture'&&g.color===YELLOW&&Math.hypot(s.x-g.x,s.y-g.y)<70){vx*=2.6;vy*=2.6;}
  const oldX=s.x; s.vx=vx;s.vy=vy;s.x=clamp(s.x+vx*dt,12,W-12);s.y=clamp(s.y+vy*dt,12,H-12);
  if(id==='fracture'){
   const gate=200+Math.sin(s.t*1.35)*105,half=Math.max(29,48-Math.min(s.level,12));
   if((oldX<160&&s.x>=160||oldX>160&&s.x<=160)&&Math.abs(s.y-gate)>half){s.x=oldX<160?142:178;s.tx=s.x;s.ty=s.y;s.hits++;}
  }
  if(near(s,g,id==='darkness'?23:20))advance(s,id);
 }
 function shape(ctx,p,alpha=1){ctx.save();ctx.globalAlpha*=alpha;ctx.translate(p.x,p.y);ctx.rotate(p.angle);ctx.fillStyle=p.color;ctx.strokeStyle=p.color;
  if(p.kind==='circle'){ctx.beginPath();ctx.arc(0,0,p.w*.35,0,TAU);ctx.fill();}
  else if(p.kind==='triangle'){ctx.beginPath();ctx.moveTo(-p.w/2,p.h/2);ctx.lineTo(0,-p.h/2);ctx.lineTo(p.w/2,p.h/2);ctx.closePath();ctx.fill();}
  else ctx.fillRect(-p.w/2,-p.h/2,p.w,p.h);ctx.restore();
 }
 function line(ctx,x,y,x2,y2,c,w=1){ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke();}
 function ring(ctx,x,y,r,color,w=1){ctx.strokeStyle=color;ctx.lineWidth=w;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.stroke();}
 function composition(id,level,ctx,w,h,count=Infinity){
  if(historical(id,level,ctx,w,h,count))return;
  ctx.save();ctx.fillStyle=id==='darkness'?'#171513':'#F3EEE3';ctx.fillRect(0,0,w,h);
  const k=Math.min(w/W,h/H);ctx.translate((w-W*k)/2,(h-H*k)/2);ctx.scale(k,k);
  const ps=pieces(id,level).slice(0,count);
  if(id==='broadway'){for(let x=40;x<=280;x+=60)line(ctx,x,20,x,380,'#D7AE32',5);for(let y=50;y<=350;y+=60)line(ctx,20,y,300,y,'#D7AE32',5);}
  if(id==='light'){for(let i=1;i<ps.length;i++)line(ctx,ps[i-1].x,ps[i-1].y,ps[i].x,ps[i].y,ps[i].color,22+3*i);}
  else if(id==='fugue'){for(const p of ps){ctx.strokeStyle=p.color;ctx.lineWidth=12;ctx.beginPath();ctx.arc(160,200,Math.max(20,Math.abs(p.y-200)+25),p.angle,p.angle+Math.PI*1.2);ctx.stroke();}}
  else for(const p of ps)shape(ctx,p);
  ctx.restore();
 }
 function draw(id,s,ctx,v){
  const b=logical(v),ps=pieces(id,s.level),g=ps[s.index],dark=id==='darkness';
  ctx.fillStyle=dark?'#171513':PAPER;ctx.fillRect(0,0,v.w,v.h);
  if(s.reveal>0||!g){
   const ww=Math.max(1,Math.min(v.w-28,(v.bottom-v.top-54)*.8)),hh=ww*1.25;
   ctx.save();ctx.translate((v.w-ww)/2,v.top+8);composition(id,s.level,ctx,ww,hh);ctx.restore();
   ctx.fillStyle=dark?'#EAE3D5':INK;ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.fillText(modes[id].artist,v.w/2,v.top+hh+19,Math.max(1,v.w-20));ctx.font='11px sans-serif';const full=label(id,s.level);ctx.fillText(full.slice(modes[id].artist.length+3),v.w/2,v.top+hh+34,Math.max(1,v.w-20));return;
  }
  ctx.save();ctx.translate(b.x,b.y);ctx.scale(b.scale,b.scale);
  composition(id,s.level,ctx,W,H,s.index);
  if(id==='orbits'){ring(ctx,160,200,78,INK,2);ring(ctx,g.x,g.y,20,BLUE,3);line(ctx,160,200,s.x,s.y,INK);}
  else if(id==='architectonics'){
   shape(ctx,{...g,x:160,y:200},.18);shape(ctx,{...g,x:160,y:200,angle:s.turn*TAU/8},.9);
   ring(ctx,160,200,75,INK);
  }else if(id==='fracture'){
   const gate=200+Math.sin(s.t*1.35)*105,half=Math.max(29,48-Math.min(s.level,12));ctx.fillStyle=INK;ctx.fillRect(153,0,14,gate-half);ctx.fillRect(153,gate+half,14,H-gate-half);
  }else if(id==='fugue'){
   for(let j=0;j<3;j++){ctx.strokeStyle=[BLUE,RED,INK][j];ctx.lineWidth=2;ctx.beginPath();for(let y=12;y<H;y+=4){const x=40+j*120+Math.sin(y*.045+s.t*.6)*13;y===12?ctx.moveTo(x,y):ctx.lineTo(x,y);}ctx.stroke();}
  }
  if(id!=='architectonics'&&id!=='orbits'){
   if(!dark||s.pulse>0){shape(ctx,g,.45);ring(ctx,g.x,g.y,21,dark?'#C9C0AB':BLUE,2);}
   if(dark&&s.pulse>0)ring(ctx,s.x,s.y,(1.3-s.pulse)*155+10,'#777067',1.5);
   if(id==='light')line(ctx,s.x,s.y,s.tx,s.ty,'#85A888',4);
   if(id==='fracture'&&g.color===YELLOW)ring(ctx,g.x,g.y,32,YELLOW,3);
  }
  if(id!=='architectonics'){ctx.fillStyle=dark?'#EAE3D5':v.kind==='black'?INK:RED;ctx.fillRect(s.x-9,s.y-9,18,18);}
  ctx.restore();
 }
 const adapter=id=>({create:s=>create(id,s),update:(s,dt)=>update(id,s,dt),draw:(s,c,v)=>draw(id,s,c,v),input:(s,a,p,v)=>input(id,s,a,p,v),level:s=>s.level,gallery:(n,c,w,h)=>composition(id,n,c,w,h)});
 return {ids,modes,artworks,pieces,create,update,input,draw,composition,adapter,label,source,setImageReady(fn){onImageReady=fn;}};
})();
if(typeof module!=='undefined')module.exports=V3Art;
if(typeof InfinityPortals!=='undefined')for(const id of V3Art.ids)InfinityPortals[id]=V3Art.adapter(id);
