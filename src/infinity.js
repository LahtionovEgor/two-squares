'use strict';
(function bootInfinity(){
 'use strict';
 const I=InfinityRules, $=id=>document.getElementById(id), canvas=$('scene'),ctx=canvas.getContext('2d'),tg=window.Telegram?.WebApp, inTG=!!tg?.initData, key='two-squares-infinity-v21';
 const safe=fn=>{try{return fn()}catch(e){return undefined}};
 let stored=safe(()=>JSON.parse(localStorage.getItem(key)));if(!stored){const legacy=safe(()=>JSON.parse(localStorage.getItem('two-squares-infinity-v2')));stored=legacy?{...legacy,world:{...legacy.world,taken:{},visit:{},tutorial:true},portal:legacy.mode==='proun'?{level:legacy.portal?.level,completed:legacy.portal?.completed}:legacy.portal}:{};}let s=I.create(stored.world||{}),mode=['speed','proun'].includes(stored.mode)?stored.mode:'world',ps=mode==='world'?null:InfinityPortals[mode].create(stored.portal||{}),anchor=stored.anchor&&Number.isFinite(stored.anchor.x)&&Number.isFinite(stored.anchor.y)?stored.anchor:null;
 let w=1,h=1,dpr=1,screen='menu',paused=false,help=false,last=0,clock=0,saveAge=0,flash=0,transition=0,active=true,audio=null,pointer=null,keys=new Set(),trail=[],trailAge=0,frameId=0,overlay='',lastTap=-1000,camX=s.x,camY=s.y,zoom=1,portalEntry=null,ambience=0,lastHaptic=-1,galleryIndex=0,coachAge=0,grain=null,hudAge=0;
 const paper='#EAE3D5',ink='#171513',red='#D2241B',blue='#2354C9',light='#FBFAF3';
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;const fxOn=()=>!reduced&&s.effects;let grainCanvas=document.createElement('canvas');grainCanvas.width=grainCanvas.height=96;let gc=grainCanvas.getContext('2d');const gr=I.rng(17);for(let i=0;i<800;i++){gc.fillStyle=i%2?'rgba(23,21,19,.045)':'rgba(255,255,255,.10)';gc.fillRect(gr()*96,gr()*96,1,1);}grain=ctx.createPattern(grainCanvas,'repeat');
 function save(){safe(()=>localStorage.setItem(key,JSON.stringify({world:I.snapshot(s),mode,portal:ps,anchor})));saveAge=0;}
 function resetInput(){pointer=null;keys.clear();}
 function resize(){const r=canvas.getBoundingClientRect();w=Math.max(1,r.width);h=Math.max(1,r.height);dpr=Math.min(2,window.devicePixelRatio||1);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);if(inTG){const a=tg.safeAreaInset||{},b=tg.contentSafeAreaInset||{};document.documentElement.style.setProperty('--top',Math.max(14,(a.top||0)+(b.top||0)+12)+'px');document.documentElement.style.setProperty('--bottom',Math.max(14,(a.bottom||0)+(b.bottom||0)+12)+'px');}}
 function view(){return {w,h,top:Math.min(h*.36,$('hud').getBoundingClientRect().bottom+10),bottom:h-8,kind:s.kind};}
 function syncUI(){
  $('menu').hidden=screen!=='menu';$('hud').hidden=screen!=='game';$('pause').hidden=screen!=='game'||!paused||help;$('help').hidden=screen!=='game'||!help;for(const id of ['settings','stats','gallery'])$(id).hidden=overlay!==id;$('pause').hidden=screen!=='game'||!paused||help||!!overlay;$('play').textContent=s.total||s.distance||mode!=='world'?'Продолжить':'Начать';for(const id of ['music','haptic','effects'])$(id).textContent=({music:'Атмосфера',haptic:'Вибрация',effects:'Эффекты'})[id]+': '+(s[id]?'вкл':'выкл');
  $('returnWorld').hidden=mode==='world';$('sound').textContent='Звук: '+(s.sound?'вкл':'выкл');$('chooseRed').setAttribute('aria-pressed',String(s.kind==='red'));$('chooseBlack').setAttribute('aria-pressed',String(s.kind==='black'));
  $('helpText').textContent=mode==='speed'?'Свайп влево или вправо — смена полосы. Свайп вверх, касание своей полосы или пробел — прыжок. Фиолетовый знак даёт длинный прыжок.':mode==='proun'?'Коснись цели, выбери дугу и нажми «ПУСК». Перелети стену и приземлись рядом с деталями. Собери три фигуры, чтобы открыть новую композицию.':'Веди пальцем в нужном направлении или используй WASD / стрелки. Синие частицы притягиваются вблизи квадрата. Каждые 10 энергий автоматически ускоряют движение на 3 секунды. Чёрные дыры ведут в другие игры. Вернуться можно через паузу.';
  updateHUD();
  if(inTG)safe(()=>screen==='menu'?tg.BackButton.hide():tg.BackButton.show());
 }
 function updateHUD(){
  const energy=mode==='world';$('energyDots').hidden=!energy;$('metric').textContent=energy?'ЭНЕРГИЯ':mode==='speed'?'СКОРОСТЬ · '+InfinityPortals.speed.level(ps):'ПРОУН · '+ps.level;
  $('value').textContent=energy?String(s.total):mode==='speed'?ps.score+' / '+s.record.speed:ps.completed+' / '+s.record.proun;
  for(let i=0;i<10;i++)$('energyDots').children[i].classList.toggle('filled',i<s.energy);$('energyCard').classList.toggle('boost',energy&&s.boost>0);$('boostTrack').hidden=!energy||s.boost<=0;$('boostFill').style.width=(100*Math.min(1,s.boost/I.DURATION))+'%';$('coach').hidden=screen!=='game'||paused||mode!=='world'||s.tutorial||coachAge>60; if(!$('coach').hidden)$('coach').textContent=coachAge<4?'Веди пальцем':s.total<1?'Приблизься к синим частицам':'Собери 10 энергий';
 }
 function showGame(){overlay='';coachAge=0;screen='game';paused=false;help=false;resetInput();syncUI();}
 function pauseGame(){if(screen!=='game')return;overlay='';paused=true;help=false;resetInput();save();syncUI();}
 function returnToWorld(){if(mode==='world')return;if(anchor){s.x=anchor.x;s.y=anchor.y;}s.vx=s.vy=0;s.companion={x:s.x-27,y:s.y};camX=s.x;camY=s.y;zoom=1;s.portalLock=2;mode='world';ps=null;anchor=null;trail=[];transition=.45;paused=false;help=false;resetInput();save();syncUI();}
 function menu(){save();overlay='';screen='menu';paused=false;help=false;resetInput();syncUI();}
 function tone(freq=660,kind='sine'){if(!s.sound)return;safe(()=>{const A=window.AudioContext||window.webkitAudioContext;if(!A)return;audio=audio||new A();if(audio.state==='suspended')audio.resume().catch(()=>{});const t=audio.currentTime,o=audio.createOscillator(),g=audio.createGain();o.type=kind;o.frequency.setValueAtTime(freq,t);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.055,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+.13);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+.14);});}
 function feel(kind){if(!s.haptic||!inTG||clock-lastHaptic<.12)return;lastHaptic=clock;safe(()=>kind==='success'?tg.HapticFeedback.notificationOccurred('success'):tg.HapticFeedback.impactOccurred(kind));}
 function startPortal(portal){portalEntry={portal,t:0};resetInput();}
 function completePortal(portal){portalEntry=null;
  const dx=s.x-portal.x,dy=s.y-portal.y,d=Math.hypot(dx,dy)||1;anchor={x:portal.x+(dx||dy?dx/d:1)*86,y:portal.y+(dx||dy?dy/d:0)*86};s.vx=s.vy=0;mode=portal.mode;ps=InfinityPortals[mode].create();transition=.35;resetInput();tone(150,'triangle');feel('medium');save();syncUI();
 }
 function direction(){
  let x=0,y=0;if(keys.has('ArrowLeft')||keys.has('KeyA'))x--;if(keys.has('ArrowRight')||keys.has('KeyD'))x++;if(keys.has('ArrowUp')||keys.has('KeyW'))y--;if(keys.has('ArrowDown')||keys.has('KeyS'))y++;
  if(pointer&&mode==='world'){x=(pointer.x-pointer.ox)/40;y=(pointer.y-pointer.oy)/40;}
  const d=Math.hypot(x,y);return d>1?{x:x/d,y:y/d}:{x,y};
 }
 function update(dt){
  transition=Math.max(0,transition-dt);flash=Math.max(0,flash-dt);if(portalEntry){portalEntry.t+=dt;if(portalEntry.t>=.8)completePortal(portalEntry.portal);return;}coachAge+=dt;
  if(mode==='world'){
   let events={collected:0,boosted:false,impact:false,portal:null};const steps=Math.max(1,Math.ceil(dt/.0167));for(let i=0;i<steps;i++){const e=I.step(s,dt/steps,direction());events.collected+=e.collected;events.boosted||=e.boosted;events.impact||=e.impact;events.portal||=e.portal;}const k=1-Math.exp(-dt*5),look=fxOn()?Math.min(w,h)*.15:0;camX=I.lerp(camX,s.x+I.clamp(s.vx/200,-1,1)*look,k);camY=I.lerp(camY,s.y+I.clamp(s.vy/200,-1,1)*look,k);zoom=I.lerp(zoom,fxOn()&&s.boost>0?.88:1,1-Math.exp(-dt*4));if(!fxOn()){camX=s.x;camY=s.y;zoom=1;}trailAge+=dt;
   if(s.boost>0&&trailAge>.035){trailAge=0;trail.push({x:s.x,y:s.y});if(trail.length>8)trail.shift();}else if(!s.boost)trail=[];
   if(events.boosted){tone(990,'triangle');feel('success');flash=.22;}else if(events.collected){tone(440*Math.pow(2,[0,2,4,7,9,12,14,16,19,21][s.energy]/12));feel('light');}ambience+=dt;if(s.music&&ambience>2.7){ambience=0;tone([196,65,247,294,110,220,82,147,98][I.area(s.x,s.y)],'sine');}
   if(events.impact){tone(100,'triangle');feel('medium');flash=.18;}
   if(events.portal)startPortal(events.portal);
  }else{
   const p=InfinityPortals[mode],before=mode==='speed'?ps.score:ps.completed,oldLevel=p.level(ps),hits=ps.hits||0;p.update(ps,dt);
   const score=mode==='speed'?ps.score:ps.completed;s.record[mode]=Math.max(s.record[mode],score);
   if(score>before){tone(700);if(p.level(ps)>oldLevel){feel('success');if(mode==='proun'){if(!s.gallery.includes(oldLevel))s.gallery.push(oldLevel);if(s.gallery.length>200)s.gallery.shift();}}}
   if((ps.hits||0)>hits){tone(120);feel('medium');flash=.2;}
  }
  saveAge+=dt;if(saveAge>=2)save();hudAge+=dt;if(hudAge>=.1){hudAge=0;updateHUD();}
 }
 const rgb=a=>'rgb('+a.join(',')+')';
 function disk(x,y,r,fill,stroke,width=1){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}}
 function rect(x,y,ww,hh,a,fill,stroke){ctx.save();ctx.translate(x,y);ctx.rotate(a);if(fill){ctx.fillStyle=fill;ctx.fillRect(-ww/2,-hh/2,ww,hh);}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.strokeRect(-ww/2,-hh/2,ww,hh);}ctx.restore();}
 function line(x,y,x2,y2,color,width=1){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}
 const bgCanvas=document.createElement('canvas'),bgCtx=bgCanvas.getContext('2d'),bgCache=new Map();let bgKey='';
 function drawBG(left,top){const step=48,x=Math.floor(left/step)-1,y=Math.floor(top/step)-1,nx=Math.ceil((left+w/zoom)/step)-x+2,ny=Math.ceil((top+h/zoom)/step)-y+2,k=[x,y,nx,ny].join(',');
  if(k!==bgKey){bgKey=k;bgCanvas.width=nx;bgCanvas.height=ny;for(let row=0;row<ny;row++)for(let col=0;col<nx;col++){const id=(x+col)+','+(y+row);let color=bgCache.get(id);if(!color){color=rgb(I.background((x+col)*step,(y+row)*step));bgCache.set(id,color);if(bgCache.size>2048)bgCache.delete(bgCache.keys().next().value);}bgCtx.fillStyle=color;bgCtx.fillRect(col,row,1,1);}}
  ctx.imageSmoothingEnabled=true;ctx.drawImage(bgCanvas,((x-.5)*step-left)*zoom,((y-.5)*step-top)*zoom,nx*step*zoom,ny*step*zoom);
 }
 function drawShape(o,z){
  const dark=z===1||z===6,primary=dark?'#C3B9AE':ink,secondary=dark?'#766C67':'#928B80';
  if(o.kind==='ring'){disk(o.x,o.y,o.r,'rgba(119,21,29,.18)',red,2);disk(o.x,o.y,o.r*.52,null,secondary,1);return;}
  if(o.kind==='gravity'){for(let i=1;i<=3;i++)disk(o.x,o.y,o.r+i*22,null,secondary,.7);disk(o.x,o.y,o.r,red,primary,1);return;}
  if(o.kind==='pulse'){disk(o.x,o.y,o.r,'rgba(119,21,29,.10)',primary,2);disk(o.x,o.y,o.r*.66,null,red,1);return;}
  if(o.kind==='vector'){const dx=35*Math.cos(o.a),dy=35*Math.sin(o.a);line(o.x-dx,o.y-dy,o.x+dx,o.y+dy,primary,3);line(o.x+dx,o.y+dy,o.x+dx-12*Math.cos(o.a-.6),o.y+dy-12*Math.sin(o.a-.6),primary,2);line(o.x+dx,o.y+dy,o.x+dx-12*Math.cos(o.a+.6),o.y+dy-12*Math.sin(o.a+.6),primary,2);return;}
  if(o.kind==='mirror'){rect(o.x,o.y,o.w,o.h,o.a,primary);rect(o.x+o.w+7,o.y,o.w,o.h,-o.a,null,secondary);return;}
  if(o.kind==='fragment'){ctx.save();ctx.translate(o.x,o.y);ctx.rotate(o.a);ctx.fillStyle=primary;ctx.beginPath();ctx.moveTo(-o.w/2,-o.h/2);ctx.lineTo(o.w/2,-o.h/2);ctx.lineTo(o.w/2,o.h/2);ctx.lineTo(-o.w/2,o.h/2-9);ctx.closePath();ctx.fill();if(o.warn){ctx.strokeStyle=red;ctx.lineWidth=2;ctx.stroke();}ctx.restore();return;}
  rect(o.x,o.y,o.w,o.h,o.a,o.solid?(o.harm?red:primary):null,o.warn?red:secondary);
 }
 function drawPortal(p,t){
  for(let i=0;i<3;i++){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(t*.22+i*1.1);ctx.beginPath();ctx.ellipse(0,0,40+i*7,19+i*4,0,0,Math.PI*2);ctx.strokeStyle=i===1?red:'#9E9387';ctx.lineWidth=1.2;ctx.stroke();ctx.restore();}
  disk(p.x,p.y,25,'#090808',red,1.5);
  ctx.strokeStyle=light;ctx.lineWidth=2;ctx.beginPath();
  if(p.mode==='speed'){ctx.moveTo(p.x-9,p.y-8);ctx.lineTo(p.x+2,p.y);ctx.lineTo(p.x-9,p.y+8);ctx.moveTo(p.x+1,p.y-8);ctx.lineTo(p.x+12,p.y);ctx.lineTo(p.x+1,p.y+8);}
  else{ctx.rect(p.x-7,p.y-7,14,14);ctx.moveTo(p.x-7,p.y-7);ctx.lineTo(p.x+7,p.y+7);}
  ctx.stroke();
 }
 function drawWorld(){
  const left=camX-w/(2*zoom),top=camY-h/(2*zoom);drawBG(left,top);ctx.save();ctx.scale(zoom,zoom);ctx.translate(-left,-top);
  const chunks=I.nearby(s,w/(2*zoom)+200,h/(2*zoom)+200);
  for(const c of chunks){
   if(c.z===4){const x=c.cx*I.CHUNK,y=c.cy*I.CHUNK;for(let i=0;i<=I.CHUNK;i+=48){line(x+i,y,x+i,y+I.CHUNK,'rgba(80,75,68,.22)');line(x,y+i,x+I.CHUNK,y+i,'rgba(80,75,68,.22)');}}
   for(const o of c.objects)drawShape(I.shape(o,c.z,s.time,s),c.z);
   for(const d of c.dots){if((s.taken[c.key]||0)&(1<<d.id))continue;disk(d.x,d.y,3.8,c.z===1||c.z===6?'#86B4FF':blue);}
   if(c.portal)drawPortal(c.portal,s.time);
  }
  if(fxOn())for(let i=0;i<trail.length;i++){ctx.globalAlpha=(i+1)/trail.length*.25;rect(trail[i].x,trail[i].y,I.SIDE,I.SIDE,0,s.kind==='red'?red:ink);}ctx.globalAlpha=1;
  if(s.boost>0&&fxOn())disk(s.x,s.y,27+3*Math.sin(s.time*9),null,red,1.3);
  const bg=I.background(s.x,s.y),contrast=bg[0]<100?light:ink;
  rect(s.x,s.y,I.SIDE,I.SIDE,Math.atan2(s.vy,s.vx)*.035,s.kind==='black'?ink:red,contrast);
  // A second, smaller square follows the active hero as a visual companion.
  const dx=s.vx,dy=s.vy,len=Math.hypot(dx,dy),offX=len>10?-dx/len*27:27,offY=len>10?-dy/len*27:0;
  rect(s.companion.x,s.companion.y,12,12,0,s.kind==='red'?ink:red,contrast);
  ctx.restore();
 }
 function drawMenu(){
  ctx.fillStyle=paper;ctx.fillRect(0,0,w,h);const t=reduced?0:clock,cy=h*.43,cx=w*.5,scale=Math.min(w,h)*.17;
  for(let i=0;i<10;i++){let x=(i*93+t*(i%2?12:-9))%Math.max(1,w);if(x<0)x+=w;rect(x,(i*71)%h,6,40,i*.6,'#D6CDBD');}
  rect(cx-scale*.4,cy+Math.sin(t*1.4)*12,scale,scale,-.17+t*.08,ink);
  rect(cx+scale*.46,cy+Math.cos(t*1.2)*12,scale,scale,.17-t*.07,red);
 }
 function drawPortalMode(){
  ctx.fillStyle=paper;ctx.fillRect(0,0,w,h);const t=clock;
  for(let i=-1;i<w/56+1;i++){const x=i*56+(mode==='speed'?0:Math.sin(t*.25)*14);line(x,0,x+(mode==='proun'?h*.16:0),h,'#D6CDBD');}
  for(let y=(mode==='speed'?t*70:Math.sin(t*.2)*15)%45-45;y<h;y+=45)line(0,y,w,y,'#D6CDBD');
  InfinityPortals[mode].draw(ps,ctx,view());
 }
 function frame(stamp){
  frameId=0;if(!active)return;const dt=last?Math.min(.05,Math.max(0,(stamp-last)/1000)):1/60;last=stamp;if(screen==='menu'||!paused)clock+=dt;
  if(screen==='game'&&!paused)update(dt);
  if(screen==='menu')drawMenu();else if(mode==='world')drawWorld();else drawPortalMode();
  if(grain){ctx.fillStyle=grain;ctx.fillRect(0,0,w,h);}if(portalEntry&&fxOn()){const p=portalEntry.t/.8;ctx.fillStyle='rgba(9,8,8,'+p*.65+')';ctx.fillRect(0,0,w,h);disk(w/2,h/2,20+p*Math.max(w,h),null,red,2);rect(w/2,h/2,20*(1-p),20*(1-p),p*6.28,red);}if(fxOn()&&(transition||flash)){ctx.fillStyle=transition?'rgba(15,13,12,'+Math.min(.7,transition)+')':'rgba(210,36,27,'+flash*.55+')';ctx.fillRect(0,0,w,h);}
  frameId=requestAnimationFrame(frame);
 }
 function portalInput(a,p){if(screen==='game'&&!paused&&mode!=='world')InfinityPortals[mode].input(ps,a,p,view());}
 const pos=e=>{const r=canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}};
 canvas.addEventListener('pointerdown',e=>{if(screen==='menu'&&!overlay&&mode==='world'){const p=pos(e);if(p.y>h*.25&&p.y<h*.62){s.kind=p.x<w/2?'black':'red';save();syncUI();}return;}if(screen!=='game'||paused||pointer||portalEntry)return;const p=pos(e);pointer={id:e.pointerId,x:p.x,y:p.y,ox:p.x,oy:p.y};safe(()=>canvas.setPointerCapture(e.pointerId));});
 canvas.addEventListener('pointermove',e=>{if(pointer?.id!==e.pointerId)return;Object.assign(pointer,pos(e));if(mode==='speed'&&!pointer.sent){const dx=pointer.x-pointer.ox,dy=pointer.y-pointer.oy;if(Math.hypot(dx,dy)>26){portalInput(Math.abs(dx)>Math.abs(dy)?dx>0?'swipeRight':'swipeLeft':dy>0?'swipeDown':'swipeUp',pointer);pointer.sent=true;}}});
 canvas.addEventListener('pointerup',e=>{if(pointer?.id!==e.pointerId)return;const p=pos(e),dx=p.x-pointer.ox,dy=p.y-pointer.oy;const sent=pointer.sent;pointer=null;if(mode==='world'){if(Math.hypot(dx,dy)<12&&Math.hypot(s.vx,s.vy)<30){const now=performance.now();if(now-lastTap<340){I.switchHero(s);lastTap=-1000;feel('light');save();syncUI();}else lastTap=now;}return;}if(!sent){if(Math.hypot(dx,dy)>26){portalInput(Math.abs(dx)>Math.abs(dy)?dx>0?'swipeRight':'swipeLeft':dy>0?'swipeDown':'swipeUp',p);}else portalInput('tap',p);}});
 for(const ev of ['pointercancel','lostpointercapture'])canvas.addEventListener(ev,e=>{if(pointer?.id===e.pointerId)pointer=null;});
 const keyMap={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',Space:'activate'};
 window.addEventListener('keydown',e=>{if(e.code==='Escape'&&overlay){overlay='';syncUI();return;}if(e.code==='Escape'&&screen==='game'){e.preventDefault();paused?($('resume').click()):pauseGame();return;}if(screen!=='game'||paused||e.target?.tagName==='BUTTON'||!keyMap[e.code])return;e.preventDefault();if(mode==='world'){if(e.code!=='Space')keys.add(e.code);}else if(!e.repeat)portalInput(keyMap[e.code]);});
 window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',resetInput);
 $('play').onclick=()=>{tone(440);showGame();};$('chooseRed').onclick=()=>{if(mode==='world')s.kind='red';save();syncUI();};$('chooseBlack').onclick=()=>{if(mode==='world')s.kind='black';save();syncUI();};
 $('sound').onclick=()=>{s.sound=!s.sound;save();syncUI();if(s.sound)tone();};for(const id of ['music','haptic','effects'])$(id).onclick=()=>{s[id]=!s[id];save();syncUI();};$('settingsOpen').onclick=()=>{overlay='settings';syncUI();};$('settingsBack').onclick=()=>{overlay='';syncUI();};$('statsOpen').onclick=()=>{overlay='stats';$('statsText').textContent=['Области: '+s.visited.size+'/9','Энергия: '+s.total,'Расстояние: '+Math.round(s.distance),'Время: '+Math.floor(s.time/60)+' мин','Скорость: '+(Math.floor(s.record.speed/14)+1)+' ур.','Проуны: '+s.record.proun].join(String.fromCharCode(10));syncUI();};$('statsBack').onclick=()=>{overlay='';syncUI();};function gallery(){const c=$('galleryCanvas'),g=c.getContext('2d');g.fillStyle=paper;g.fillRect(0,0,c.width,c.height);const n=s.gallery[galleryIndex];$('galleryLabel').textContent=n?'Композиция '+n+' · '+(galleryIndex+1)+'/'+s.gallery.length:'Пока нет собранных композиций';if(n)InfinityPortals.proun.gallery(n,g,c.width,c.height);$('galleryPrev').disabled=galleryIndex===0;$('galleryNext').disabled=galleryIndex>=s.gallery.length-1;}$('galleryOpen').onclick=()=>{overlay='gallery';galleryIndex=Math.max(0,s.gallery.length-1);syncUI();gallery();};$('galleryPrev').onclick=()=>{galleryIndex=Math.max(0,galleryIndex-1);gallery();};$('galleryNext').onclick=()=>{galleryIndex=Math.min(s.gallery.length-1,galleryIndex+1);gallery();};$('galleryBack').onclick=()=>{overlay='stats';syncUI();};$('pauseBtn').onclick=pauseGame;$('resume').onclick=()=>{paused=false;help=false;resetInput();syncUI();};$('returnWorld').onclick=returnToWorld;$('toMenu').onclick=menu;$('how').onclick=()=>{help=true;syncUI();};$('helpBack').onclick=()=>{help=false;syncUI();};
 $('exit').onclick=()=>{save();if(inTG)safe(()=>tg.close());else menu();};
 function activity(on){active=on;if(!on){pauseGame();save();if(frameId)cancelAnimationFrame(frameId);frameId=0;}else if(!frameId){last=0;frameId=requestAnimationFrame(frame);}}
 document.addEventListener('visibilitychange',()=>activity(!document.hidden&&(!inTG||tg.isActive!==false)));window.addEventListener('pagehide',save);window.addEventListener('resize',resize);
 if(inTG){safe(()=>tg.ready());safe(()=>tg.expand());safe(()=>tg.setHeaderColor(paper));safe(()=>tg.setBackgroundColor(paper));safe(()=>tg.disableVerticalSwipes());if(['ios','android','android_x'].includes(tg.platform)){safe(()=>tg.requestFullscreen());safe(()=>tg.lockOrientation());}safe(()=>tg.BackButton.onClick(()=>{if(screen==='game')pauseGame();else tg.close();}));for(const ev of ['safeAreaChanged','contentSafeAreaChanged','fullscreenChanged','viewportChanged'])safe(()=>tg.onEvent(ev,resize));safe(()=>tg.onEvent('deactivated',()=>activity(false)));safe(()=>tg.onEvent('activated',()=>activity(!document.hidden)));}
 resize();syncUI();activity(!document.hidden);
})();
