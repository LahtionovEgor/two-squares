'use strict';
(function bootInfinity(){
 'use strict';
 const I=V3Simulation, H=V3BlackHole, $=id=>document.getElementById(id);
 const canvas=$('scene'),ctx=canvas.getContext('2d'),tg=window.Telegram?.WebApp, inTG=!!tg?.initData;
 const safe=fn=>{try{return fn()}catch(e){return undefined}};
 const storage=safe(()=>window.localStorage) || safe(()=>localStorage);
 LivingArt.loadCatalog(storage);
 const stored=V3Save.load(storage);
 const s=I.create({...stored.world,seenMechanics:stored.seenMechanics});
 s.portalLock=stored.portalLock;
 const refreshPaintings=()=>{s.finishedPortals=new Map(LivingArt.entries(storage).filter(e=>e.state.portalKey&&e.state.done).map(e=>[e.state.portalKey,LivingArt.create({...e.state,review:true})]));};refreshPaintings();
 const NPC_SECONDS=30;let npcElapsed=stored.anchor?.npcId?Math.max(0,stored.anchor.npcElapsed||0):0;
 const npcRuntime=V3NPC.create();let npcLock=stored.npcLock||null;
 const modeStates=stored.modes;
 let mode=stored.mode,ps=mode==='world'?null:InfinityPortals[mode].create(stored.portal||{}),anchor=stored.anchor;
 if(mode==='artwork'&&anchor?.portal){const key=LivingArt.portalKey(anchor.portal,s.seed);const saved=LivingArt.entries(storage).find(e=>e.state.portalKey===key);if(saved)ps=LivingArt.create({...saved.state,review:!!ps.review,done:true,recorded:true});else if(!ps.portalKey)ps.portalKey=key;}
 let w=1,h=1,dpr=1,screen='menu',paused=false,help=false,last=0,clock=0,saveAge=0,flash=0,active=true,audio=null,pointer=null;
 let accumulator=0,trail=[],trailAge=0,frameId=0,overlay='',lastTap=-1000,camX=s.x,camY=s.y,zoom=1,travel=null,ambience=0,lastHaptic=-1;
 const keys=new Set();
 let galleryIndex=0,coachAge=0,hudAge=0,mechanicTip=null;
 const paper='#EAE3D5',ink='#171513',red='#D2241B',blue='#2354C9',light='#FBFAF3';
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');
 const fxOn=()=>!reduced?.matches&&s.effects;
 const grainCanvas=document.createElement('canvas');
 grainCanvas.width=grainCanvas.height=96;
 const gc=grainCanvas.getContext('2d'),gr=I.rng(17);
 for(let i=0;i<800;i++){
  gc.fillStyle=i%2?'rgba(23,21,19,.045)':'rgba(255,255,255,.10)';
  gc.fillRect(gr()*96,gr()*96,1,1);
 }
 if(grainCanvas.toDataURL)$('worldGrain').style.backgroundImage='url('+grainCanvas.toDataURL()+')';

 function save(){
  if(anchor?.npcId)anchor.npcElapsed=npcElapsed;
  let world=I.snapshot(s);
  // Persist the last usable world position while the entrance animation plays.
  if(travel?.type==='enter')world={...world,x:anchor.x,y:anchor.y,companion:anchor.companion};
  V3Save.write(storage,{world,mode,portal:ps,anchor:mode==='world'?null:anchor,
   modes:modeStates,seenMechanics:[...s.seenMechanics],portalLock:s.portalLock,npcLock});
  saveAge=0;
 }
 function resetInput(){if(mode==='artwork')LivingArt.cancel(ps);pointer=null;keys.clear();}
 function resize(){const r=canvas.getBoundingClientRect();w=Math.max(1,r.width);h=Math.max(1,r.height);dpr=Math.min(2,window.devicePixelRatio||1);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);if(inTG){const a=tg.safeAreaInset||{},b=tg.contentSafeAreaInset||{};document.documentElement.style.setProperty('--top',Math.max(14,(a.top||0)+(b.top||0)+12)+'px');document.documentElement.style.setProperty('--bottom',Math.max(14,(a.bottom||0)+(b.bottom||0)+12)+'px');}}
 function view(){return {w,h,top:Math.min(h*.36,$('hud').getBoundingClientRect().bottom+10),bottom:h-8,kind:s.kind};}
 function syncUI(){
  $('menu').hidden=screen!=='menu';$('hud').hidden=screen!=='game';for(const id of ['settings','gallery'])$(id).hidden=overlay!==id;$('pause').hidden=screen!=='game'||!paused||help||!!overlay;$('play').textContent=s.total||s.distance||mode!=='world'?'Продолжить':'Начать';for(const id of ['music','haptic','effects'])$(id).textContent=({music:'Атмосфера',haptic:'Вибрация',effects:'Эффекты'})[id]+': '+(s[id]?'вкл':'выкл');
  $('returnWorld').hidden=mode==='world';$('sound').textContent='Звук: '+(s.sound?'вкл':'выкл');$('chooseRed').setAttribute('aria-pressed',String(s.kind==='red'));$('chooseBlack').setAttribute('aria-pressed',String(s.kind==='black'));
  updateHUD();
  if(inTG)safe(()=>screen==='menu'?tg.BackButton.hide():tg.BackButton.show());
 }
 function updateHUD(){
  const energy=mode==='world';$('energyDots').hidden=!energy;
  if(mode==='artwork'){$('metric').textContent=ps.review?'ТВОЯ КАРТИНА':ps.done?(ps.recorded?'СОХРАНЕНО':'ОШИБКА СОХРАНЕНИЯ'):ps.prepared?'КАРТИНА '+(ps.slot+1)+'/100':'ЗАГРУЗКА';$('value').textContent=ps.done?'✓':Math.ceil(10-ps.t)+' с';$('boostTrack').hidden=!!ps.done;$('boostFill').style.width=(100*(1-ps.t/10))+'%';$('coach').hidden=true;return;}$('metric').textContent=energy?'ЭНЕРГИЯ':mode==='speed'?'СКОРОСТЬ · '+InfinityPortals.speed.level(ps):mode==='proun'?'ПРОУН · '+ps.level:V3Art.modes[mode].name+' · '+ps.level;
  $('value').textContent=energy?String(s.total):mode==='speed'?ps.score+' / '+s.record.speed:mode==='proun'?ps.completed+' / '+s.record.proun:ps.index+' / '+V3Art.pieces(mode,ps.level).length;
  for(let i=0;i<10;i++)$('energyDots').children[i].classList.toggle('filled',i<s.energy);
  if(!energy&&anchor?.npcId)$('metric').textContent+=' · '+Math.max(0,Math.ceil(NPC_SECONDS-npcElapsed))+' с';
  if(energy&&s.boost>0)$('metric').textContent='ЭНЕРГИЯ · '+Math.ceil(s.boost)+' с';
  $('energyCard').classList.toggle('boost',energy&&s.boost>0);
  $('boostTrack').hidden=!energy||s.boost<=0;
  $('boostFill').style.width=(100*Math.min(1,s.boost/7))+'%';
  const showIntro=!s.tutorial&&coachAge<24;
  $('coach').hidden=screen!=='game'||paused||mode!=='world'||!!travel||(!showIntro&&!mechanicTip);
  if(!$('coach').hidden)$('coach').textContent=mechanicTip?.text||(coachAge<4?'Веди пальцем':s.total<1?'Приблизься к синим частицам':'Собери 10 энергий');
 }
 function releaseFocus(){document.activeElement?.blur();}
 function showGame(){overlay='';coachAge=0;screen='game';paused=false;help=false;accumulator=0;resetInput();releaseFocus();syncUI();}
 function pauseGame(){if(screen!=='game')return;overlay='';paused=true;help=false;accumulator=0;resetInput();safe(()=>audio?.suspend().catch(()=>{}));save();syncUI();}
 function finishReturn(point){
  const companion=anchor?.companion;
  s.x=s.safeX=point.x;
  s.y=s.safeY=point.y;
  I.zeroVelocity(s);
  V3Physics.reset(s);
  s.companion=I.companionPosition(s,companion);
  s.portalLock=anchor?.portal ? H.lock(anchor.portal,s.time) : null;
  npcLock={until:s.time+3};
  camX=s.x;camY=s.y;zoom=1;
  mode='world';ps=null;anchor=null;travel=null;trail=[];paused=false;help=false;
  resetInput();releaseFocus();save();syncUI();
 }
 function returnToWorld(){
  if(mode==='world'||travel)return;
  if(mode==='artwork'&&!ps.done){if(!LivingArt.checkpoint(storage,ps)){$('metric').textContent='ОШИБКА СОХРАНЕНИЯ';return;}}
  if(mode==='artwork'&&ps.done&&!ps.recorded&&!LivingArt.record(storage,ps))return;
  if(mode==='artwork'&&ps.done&&ps.recorded)refreshPaintings();
  modeStates[mode]=ps;
  const point=anchor?.portal ? H.landing(anchor.portal,{x:anchor.x-anchor.portal.x,y:anchor.y-anchor.portal.y},p=>I.isSafe(s,p)) : null;
  const landing=point||I.safePosition(s,anchor||s)||I.safePosition(s,{x:768,y:768});
  resetInput();releaseFocus();
  if(!anchor?.portal||!point){finishReturn(landing);return;}
  travel=H.transition('exit',anchor.portal,anchor.portal,point);
  travel.portal=anchor.portal;
  paused=false;help=false;
  save();syncUI();tone(164,'triangle');
 }
 function menu(){save();overlay='';screen='menu';paused=false;help=false;resetInput();syncUI();}
 function tone(freq=660,kind='sine'){if(!s.sound)return;safe(()=>{const A=window.AudioContext||window.webkitAudioContext;if(!A)return;audio=audio||new A();if(audio.state==='suspended')audio.resume().catch(()=>{});const t=audio.currentTime,o=audio.createOscillator(),g=audio.createGain();o.type=kind;o.frequency.setValueAtTime(freq,t);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.055,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+.13);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+.14);});}
 function feel(kind){if(!s.haptic||!inTG||clock-lastHaptic<.12)return;lastHaptic=clock;safe(()=>kind==='success'?tg.HapticFeedback.notificationOccurred('success'):tg.HapticFeedback.impactOccurred(kind));}
 function startPortal(portal,from){
  const landing=H.landing(portal,{x:from.x-portal.x,y:from.y-portal.y},p=>I.isSafe(s,p));
  if(!landing)return;
  const start=H.crossing(portal,from,s)||{x:s.x,y:s.y};
  const companion={x:s.companion.x,y:s.companion.y};
  anchor={...landing,portal,companion};
  travel=H.transition('enter',portal,start,portal);
  travel.portal=portal;
  travel.companion=companion;
  resetInput();save();syncUI();tone(150,'triangle');feel('medium');
 }
 function startNPC(npc,from){
  const landing=I.safePosition(s,from)||I.safePosition(s,s);if(!landing)return false;
  anchor={...landing,npcId:npc.id,companion:{x:s.companion.x,y:s.companion.y}};
  mode=npc.mode;ps=InfinityPortals[mode].create(modeStates[mode]||{});npcElapsed=0;
  s.x=s.safeX=landing.x;s.y=s.safeY=landing.y;I.zeroVelocity(s);V3Physics.reset(s);
  resetInput();save();syncUI();tone(440,'triangle');feel('medium');return true;
 }
 function completePortal(){
  mode='artwork';
  ps=LivingArt.start(storage,anchor.portal,s.seed);
  travel=null;
  s.x=s.safeX=anchor.x;
  s.y=s.safeY=anchor.y;
  I.zeroVelocity(s);
  V3Physics.reset(s);
  resetInput();save();syncUI();
 }
 const dragRadius=40;
 function direction(){
  let x=0,y=0;if(keys.has('ArrowLeft')||keys.has('KeyA'))x--;if(keys.has('ArrowRight')||keys.has('KeyD'))x++;if(keys.has('ArrowUp')||keys.has('KeyW'))y--;if(keys.has('ArrowDown')||keys.has('KeyS'))y++;
  if(!keys.size&&pointer&&mode==='world'){
   x=(pointer.x-pointer.ox)/dragRadius;
   y=(pointer.y-pointer.oy)/dragRadius;
  }
  const d=Math.hypot(x,y);return d>1?{x:x/d,y:y/d}:{x,y};
 }
 const tips={
  booster:'Шевроны придают скорость по стрелке',
  spring:'Пружина сжимается и толкает обратно',
  fragile:'Сильный удар раскалывает хрупкую плиту',
  viscous:'В вязком поле удерживай направление',
  compression:'Дождись широкого прохода',
 };
 const tones={rigid:[105,'triangle'],elastic:[270,'sine'],reflector:[500,'sine'],booster:[760,'triangle'],
  catapult:[875,'triangle'],spring:[335,'triangle'],fragile:[94,'sawtooth'],resonant:[220,'sine'],
  rotor:[183,'triangle'],conveyor:[478,'triangle'],compression:[72,'triangle'],hazard:[100,'triangle']};
 function updateCamera(dt){
  const pose=travel?H.pose(travel,!fxOn()):null;
  const velocity=Math.hypot(s.vx,s.vy),look=fxOn()?Math.min(w,h)*Math.min(.25,velocity/2700):0;
  const k=1-Math.exp(-dt*7);
  const targetX=pose?pose.x:s.x+(velocity?s.vx/velocity*look:0);
  const targetY=pose?pose.y:s.y+(velocity?s.vy/velocity*look:0);
  if(!fxOn()&&!pose){camX=s.x;camY=s.y;zoom=1;return;}
  camX=I.lerp(camX,targetX,k);camY=I.lerp(camY,targetY,k);
  const targetZoom=pose?pose.zoom:1-I.clamp((velocity-235)/710,0,.3);
  zoom=I.lerp(zoom,targetZoom,1-Math.exp(-dt*5));
  const hero=pose||s;
  camX=I.clamp(camX,hero.x-w*.36/zoom,hero.x+w*.36/zoom);
  camY=I.clamp(camY,hero.y-h*.36/zoom,hero.y+h*.36/zoom);
 }
 function update(dt){
  flash=Math.max(0,flash-dt);
  if(travel){
   const done=H.advance(travel,dt);
   updateCamera(dt);
   if(done){
    if(travel.type==='enter')completePortal();
    else finishReturn(travel.to);
   }
   return;
  }
  coachAge+=dt;
  if(mechanicTip){
   mechanicTip.remaining-=dt;
   if(mechanicTip.remaining<=0)mechanicTip=null;
  }
  if(mode==='world'){
   const events={collected:0,boosted:false,materials:[]},dir=direction(),beforeNPC={x:s.x,y:s.y};
   accumulator=Math.min(.05,accumulator+dt);
   while(accumulator+1e-8>=I.fixedStep){
    const event=I.step(s,I.fixedStep,dir);
    accumulator-=I.fixedStep;
    events.collected+=event.collected;
    events.boosted||=event.boosted;
    events.materials.push(...event.materials);
    if(event.portal){
     startPortal(event.portal,event.from);
     if(travel){accumulator=0;break;}
    }
   }
   if(!travel){const drift=I.driftEnergy(s,dt,Math.max(w,h)/(2*zoom)+160);events.collected+=drift.collected;events.boosted||=drift.boosted;}
   if(!travel){const npc=V3NPC.step(npcRuntime,s,beforeNPC,dt,I,V3Physics,npcLock,Math.min(1200,Math.max(700,Math.max(w,h)/(2*zoom)+160)));if(npc&&startNPC(npc,beforeNPC)){accumulator=0;return;}}
   updateCamera(dt);
   const movingFast=Math.hypot(s.vx,s.vy)>270;
   trailAge+=dt;
   if(movingFast&&trailAge>.035){trailAge=0;trail.push({x:s.x,y:s.y});if(trail.length>8)trail.shift();}
   else if(!movingFast)trail=[];
   if(events.boosted){tone(990,'triangle');feel('success');flash=.22;}
   else if(events.collected){tone(440*Math.pow(2,[0,2,4,7,9,12,14,16,19,21][s.energy]/12));feel('light');}
   ambience+=dt;
   if(s.music&&ambience>2.7){
    const melody=[196,82,247,294,110,220,82,147,98,247,294,330];
    ambience=0;tone(melody[I.area(s.x,s.y,s.seed)%melody.length],'sine');
   }
   const contact=events.materials.reduce((best,event)=>!best||event.strength>best.strength?event:best,null);
   if(contact){
    if(tones[contact.material])tone(...tones[contact.material]);
    feel(contact.strength>2?'medium':'light');
    if(tips[contact.material]&&!s.seenMechanics.has(contact.material)){
     s.seenMechanics.add(contact.material);
     mechanicTip={text:tips[contact.material],remaining:3.2};
    }
   }
  }else if(mode==='artwork'){
   LivingArt.update(ps,dt);
   if(ps.done){
    if(!ps.recorded&&LivingArt.record(storage,ps)){refreshPaintings();tone(700);feel('success');save();}
    if(ps.recorded&&!ps.review){ps.doneAge=(ps.doneAge||0)+dt;if(ps.doneAge>=1.2){returnToWorld();return;}}
   }
  }else{
   const p=InfinityPortals[mode],before=mode==='speed'?ps.score:ps.completed,oldLevel=p.level(ps),hits=ps.hits||0;
   const earned=ps.energyEarned||0;p.update(ps,dt);
   if(mode==='speed')for(let j=earned;j<(ps.energyEarned||0);j++)I.takeEnergy(s);
   if(anchor?.npcId)npcElapsed+=dt;
   const score=mode==='speed'?ps.score:ps.completed;
   if(!V3Art.modes[mode])s.record[mode]=Math.max(s.record[mode],score);
   if(score>before){
    tone(700);
    if(p.level(ps)>oldLevel){
     feel('success');
     if(V3Art.modes[mode]){modeStates[mode]=ps;save();}
     if(mode==='proun'){
      if(!s.gallery.includes(oldLevel))s.gallery.push(oldLevel);
      if(s.gallery.length>200)s.gallery.shift();
     }
    }
   }
   if((ps.hits||0)>hits){tone(120);feel('medium');}
   if(anchor?.npcId&&(p.level(ps)>oldLevel||npcElapsed>=NPC_SECONDS)){if(p.level(ps)>oldLevel){s.boost=Math.max(s.boost,7);feel('success');}returnToWorld();return;}
  }
  saveAge+=dt;if(saveAge>=2)save();hudAge+=dt;if(hudAge>=.1){hudAge=0;updateHUD();}
 }
 const rgb=a=>'rgb('+a.join(',')+')';
 function disk(x,y,r,fill,stroke,width=1){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}}
 function rect(x,y,ww,hh,a,fill,stroke){ctx.save();ctx.translate(x,y);ctx.rotate(a);if(fill){ctx.fillStyle=fill;ctx.fillRect(-ww/2,-hh/2,ww,hh);}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.strokeRect(-ww/2,-hh/2,ww,hh);}ctx.restore();}
 function line(x,y,x2,y2,color,width=1){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}
 const bgCanvas=document.createElement('canvas'),bgCtx=bgCanvas.getContext('2d'),bgCache=new Map();let bgKey='';
 function drawBG(left,top){const step=48,x=Math.floor(left/step)-1,y=Math.floor(top/step)-1,nx=Math.ceil((left+w/zoom)/step)-x+2,ny=Math.ceil((top+h/zoom)/step)-y+2,k=[x,y,nx,ny].join(',');
  if(k!==bgKey){bgKey=k;bgCanvas.width=nx;bgCanvas.height=ny;for(let row=0;row<ny;row++)for(let col=0;col<nx;col++){const id=(x+col)+','+(y+row);let color=bgCache.get(id);if(!color){color=rgb(I.background((x+col)*step,(y+row)*step,s.seed));bgCache.set(id,color);if(bgCache.size>2048)bgCache.delete(bgCache.keys().next().value);}bgCtx.fillStyle=color;bgCtx.fillRect(col,row,1,1);}}
  ctx.imageSmoothingEnabled=true;ctx.drawImage(bgCanvas,((x-.5)*step-left)*zoom,((y-.5)*step-top)*zoom,nx*step*zoom,ny*step*zoom);
 }
 function drawWorld(){
  const left=camX-w/(2*zoom),top=camY-h/(2*zoom);
  drawBG(left,top);ctx.save();ctx.scale(zoom,zoom);ctx.translate(-left,-top);
  const view={x:camX,y:camY};
  const chunks=I.nearby(s,w/(2*zoom)+120,h/(2*zoom)+120,view);
  const allPortals=chunks.map(c=>c.portal).filter(Boolean),portals=allPortals.filter(p=>I.activePortal(s,p));
  if(travel&&!portals.some(p=>p.id===travel.portal.id)&&I.activePortal(s,travel.portal))portals.push(travel.portal);
  const pose=travel?H.pose(travel,!fxOn()):null;
  const warped=point=>{
   let output=point;
   for(const p of portals)output=H.warp(p,output,s.time,p.id===travel?.portal.id?pose.warp:1,!fxOn());
   return output;
  };
  const visible=(x,y,r=8)=>x+r>=left&&x-r<=left+w/zoom&&y+r>=top&&y-r<=top+h/zoom;
  for(const c of chunks){
   if(c.z===4){const x=c.cx*I.CHUNK,y=c.cy*I.CHUNK;for(let i=0;i<=I.CHUNK;i+=64){line(x+i,y,x+i,y+I.CHUNK,'rgba(80,75,68,.22)');line(x,y+i,x+I.CHUNK,y+i,'rgba(80,75,68,.22)');}}
   if(c.z===5){const x=(c.cx+.5)*I.CHUNK,y=c.cy*I.CHUNK;line(x,y,x,y+I.CHUNK,'rgba(80,75,68,.30)');}
  }
  for(const body of I.shapes(chunks,s)){
   if(!I.within(body,view,w/(2*zoom)+12,h/(2*zoom)+12))continue;
   const projected=body.solid?body:warped(body);
   V3View.drawShape(ctx,projected===body?body:{...body,...projected},body.z,fxOn(),s.time);
  }
  const drawnDrops=new Set();
  const dotChunks=new Map([...chunks,...(s.driftChunks||[])].map(c=>[c.key,c]));
  for(const c of dotChunks.values()){
   for(const d of c.dots){
    if(d.sink||((s.taken[c.key]||0)&(1<<d.id))||!visible(d.x,d.y,16))continue;
    const pos=warped(d);
    disk(pos.x,pos.y,3.8,c.z===1||c.z===6?'#86B4FF':blue);
   }
  }
  for(const c of chunks){for(const o of c.objects){
    const entry=s.dynamic[o.id];
    if(!entry?.broken||entry.drops===7||drawnDrops.has(o.id)||!visible(o.x,o.y,60))continue;
    drawnDrops.add(o.id);
    const plate=I.shape(o,s.time,s);
    for(let i=0;i<3;i++)if(!(entry.drops&(1<<i)))disk(plate.x+(i-1)*13,plate.y+5,3.4,blue);
   }
  }
  V3View.drawEffects(ctx,s.waves,s.fragments,s.time,fxOn());
  for(const portal of allPortals){const painting=s.finishedPortals.get(LivingArt.portalKey(portal,s.seed));if(painting&&visible(portal.x,portal.y,60))LivingArt.worldPicture(painting,ctx,portal.x,portal.y);}
  for(const portal of portals)if(visible(portal.x,portal.y,H.FIELD)){
   H.draw(ctx,portal,s.time,portal.id===travel?.portal.id?pose.warp:1,!fxOn());
  }
  for(const npc of npcRuntime.visible)if(visible(npc.x,npc.y,V3NPC.SIDE)){const bg=I.background(npc.x,npc.y,s.seed);V3NPC.draw(ctx,npc,bg[0]<100?light:ink);}
  if(fxOn()&&!pose){
   for(let i=0;i<trail.length;i++){
    ctx.globalAlpha=(i+1)/trail.length*.25;
    rect(trail[i].x,trail[i].y,I.SIDE,I.SIDE,0,s.kind==='red'?red:ink);
   }
   ctx.globalAlpha=1;
   if(s.boost>0||flash>0){disk(s.x,s.y,I.SIDE*.95+3*Math.sin(s.time*9),null,red,1.3);}
  }
  const bg=I.background(s.x,s.y,s.seed),contrast=bg[0]<100?light:ink;
  const hero=pose||s,scale=pose?.scale??1;
  const companion=travel?.companion||anchor?.companion||s.companion;
  const companionX=pose?hero.x+(companion.x-s.x)*scale*.55:s.companion.x;
  const companionY=pose?hero.y+(companion.y-s.y)*scale*.55:s.companion.y;
  ctx.globalAlpha=pose?.alpha??1;
  rect(hero.x,hero.y,I.SIDE*scale,I.SIDE*scale,pose?.rotation??0,s.kind==='black'?ink:red,contrast);
  rect(companionX,companionY,24*scale,24*scale,pose?.rotation??0,s.kind==='red'?ink:red,contrast);
  ctx.restore();
 }
 function drawMenu(){
  ctx.fillStyle=paper;ctx.fillRect(0,0,w,h);const t=reduced?0:clock,cy=h*.43,cx=w*.5,scale=Math.min(w,h)*.17;
  for(let i=0;i<10;i++){let x=(i*93+t*(i%2?12:-9))%Math.max(1,w);if(x<0)x+=w;rect(x,(i*71)%h,6,40,i*.6,'#D6CDBD');}
  rect(cx-scale*.4,cy+Math.sin(t*1.4)*12,scale,scale,-.17+t*.08,ink);
  rect(cx+scale*.46,cy+Math.cos(t*1.2)*12,scale,scale,.17-t*.07,red);
 }
 function drawPortalMode(){
  if(mode==='artwork'||V3Art.modes[mode]){InfinityPortals[mode].draw(ps,ctx,view());return;}
  ctx.fillStyle=paper;ctx.fillRect(0,0,w,h);const t=clock;
  for(let i=-1;i<w/56+1;i++){const x=i*56+(mode==='speed'?0:Math.sin(t*.25)*14);line(x,0,x+(mode==='proun'?h*.16:0),h,'#D6CDBD');}
  for(let y=(mode==='speed'?t*70:Math.sin(t*.2)*15)%45-45;y<h;y+=45)line(0,y,w,y,'#D6CDBD');
  InfinityPortals[mode].draw(ps,ctx,view());
 }
 function frame(stamp){
  frameId=0;if(!active)return;const dt=last?Math.min(.05,Math.max(0,(stamp-last)/1000)):1/60;last=stamp;if(screen==='menu'||!paused)clock+=dt;
  if(screen==='game'&&!paused)update(dt);
  if(screen==='menu')drawMenu();else if(mode==='world'||travel)drawWorld();else drawPortalMode();
  frameId=requestAnimationFrame(frame);
 }
 function portalInput(a,p){if(screen==='game'&&!paused&&!travel&&mode!=='world'){if(mode==='artwork'&&ps.review&&a==='activate'){returnToWorld();return;}InfinityPortals[mode].input(ps,a,p,view());}}
 const pos=e=>{const r=canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}};
 const swipe=(dx,dy)=>Math.abs(dx)>Math.abs(dy)?dx>0?'swipeRight':'swipeLeft':dy>0?'swipeDown':'swipeUp';
 canvas.addEventListener('pointerdown',e=>{
  if(e.button>0)return;
  const p=pos(e);
  if(screen==='menu'&&!overlay&&mode==='world'){
   if(p.y>h*.25&&p.y<h*.62){s.kind=p.x<w/2?'black':'red';save();syncUI();}
   return;
  }
  if(screen!=='game'||paused||pointer||travel)return;
  pointer={id:e.pointerId,x:p.x,y:p.y,ox:p.x,oy:p.y,startX:p.x,startY:p.y,dragged:false};
  if(mode==='artwork'&&ps.editing)LivingArt.down(ps,p,view());
  safe(()=>canvas.setPointerCapture(e.pointerId));
 });
 canvas.addEventListener('pointermove',e=>{
  if(pointer?.id!==e.pointerId)return;
  if(e.pointerType==='mouse'&&e.buttons===0){resetInput();lastTap=-1000;return;}
  if(mode==='artwork'&&screen==='game'&&!paused&&!travel){LivingArt.move(ps,pos(e),view());if(ps.editing||ps.review)return;}
  Object.assign(pointer,pos(e));
  const dx=pointer.x-pointer.ox,dy=pointer.y-pointer.oy;
  const distance=Math.hypot(dx,dy);
  if(mode==='world'){
   pointer.dragged||=Math.hypot(pointer.x-pointer.startX,pointer.y-pointer.startY)>=12;
   // Follow a long drag so reversing near a screen edge needs only a short move.
   if(distance>dragRadius){
    pointer.ox=pointer.x-dx/distance*dragRadius;
    pointer.oy=pointer.y-dy/distance*dragRadius;
   }
  }else if(mode==='speed'&&!pointer.sent&&distance>26){
   portalInput(swipe(dx,dy),pointer);
   pointer.sent=true;
  }
 });
 canvas.addEventListener('pointerup',e=>{
  if(pointer?.id!==e.pointerId)return;
  const p=pos(e),dx=p.x-pointer.startX,dy=p.y-pointer.startY;
  const {sent,dragged}=pointer;
  pointer=null;
  const distance=Math.hypot(dx,dy);
  if(mode==='world'){
   if(dragged||distance>=12||Math.hypot(s.vx,s.vy)>=30){lastTap=-1000;return;}
   const now=performance.now();
   if(now-lastTap<340){if(I.switchHero(s)){lastTap=-1000;feel('light');save();syncUI();}}
   else lastTap=now;
   return;
  }
  if(mode==='artwork'&&ps.review){if(distance<12)returnToWorld();return;}
  if(mode==='artwork'&&ps.editing){LivingArt.up(ps,p,view());return;}
  if(!sent)portalInput(distance>26?swipe(dx,dy):'tap',p);
 });
 canvas.addEventListener('pointerleave',e=>{
  if(pointer?.id===e.pointerId&&!canvas.hasPointerCapture?.(e.pointerId))resetInput();
 });
 for(const ev of ['pointercancel','lostpointercapture'])canvas.addEventListener(ev,e=>{if(pointer?.id===e.pointerId)resetInput();});
 const keyMap={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',Space:'activate'};
 window.addEventListener('keydown',e=>{if(e.code==='Escape'&&overlay){overlay='';syncUI();return;}if(e.code==='Escape'&&screen==='game'){e.preventDefault();paused?($('resume').click()):pauseGame();return;}if(screen!=='game'||paused||travel||e.target?.tagName==='BUTTON'||!keyMap[e.code])return;e.preventDefault();if(mode==='world'){if(e.code!=='Space')keys.add(e.code);}else if(!e.repeat)portalInput(keyMap[e.code]);});
 window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',resetInput);
 $('play').onclick=()=>{tone(440);showGame();};$('chooseRed').onclick=()=>{if(mode==='world')s.kind='red';save();syncUI();};$('chooseBlack').onclick=()=>{if(mode==='world')s.kind='black';save();syncUI();};
 $('sound').onclick=()=>{s.sound=!s.sound;save();syncUI();if(s.sound)tone();};for(const id of ['music','haptic','effects'])$(id).onclick=()=>{s[id]=!s[id];save();syncUI();};$('settingsOpen').onclick=()=>{overlay='settings';syncUI();};$('settingsBack').onclick=()=>{overlay='';syncUI();};function galleryItems(){
  const items=s.gallery.map(n=>({mode:'proun',level:n}));
  for(const id of V3Art.ids){
   const state=mode===id?ps:modeStates[id],completed=Math.max(0,Math.floor(state?.completed||0));
   if(completed>25&&V3Art.artworks[id])items.push({mode:id,level:1});
   for(let n=Math.max(1,completed-24);n<=completed;n++)items.push({mode:id,level:n});
  }return items.concat(LivingArt.entries(storage).map(entry=>({mode:'artwork',entry})));
 }
 function gallery(){const c=$('galleryCanvas'),g=c.getContext('2d'),items=galleryItems();g.fillStyle=paper;g.fillRect(0,0,c.width,c.height);galleryIndex=Math.max(0,Math.min(galleryIndex,items.length-1));const entry=items[galleryIndex];$('galleryLabel').textContent=entry?(entry.mode==='artwork'?LivingArt.label(entry.entry.state):entry.mode==='proun'?'Композиция '+entry.level:V3Art.label(entry.mode,entry.level))+' · '+(galleryIndex+1)+'/'+items.length:'Пока нет собранных композиций';if(entry?.mode==='artwork'){const selected=galleryIndex,stillCurrent=()=>overlay==='gallery'&&galleryIndex===selected;LivingArt.gallery(entry.entry,g,c.width,c.height,stillCurrent);setTimeout(()=>{if(stillCurrent()&&entry.entry.state.original)LivingArt.gallery(entry.entry,g,c.width,c.height,stillCurrent);},900);}else if(entry)InfinityPortals[entry.mode].gallery(entry.level,g,c.width,c.height);const source=entry?.mode==='artwork'?entry.entry.state.source?.source:entry&&V3Art.source(entry.mode,entry.level);const link=$('gallerySource');if(link){link.hidden=!source;if(source)link.href=source;else link.href='#';}$('galleryPrev').disabled=galleryIndex===0;$('galleryNext').disabled=galleryIndex>=items.length-1;}$('galleryOpen').onclick=()=>{overlay='gallery';galleryIndex=Math.max(0,galleryItems().length-1);syncUI();gallery();};$('galleryPrev').onclick=()=>{galleryIndex=Math.max(0,galleryIndex-1);gallery();};$('galleryNext').onclick=()=>{galleryIndex=Math.min(galleryItems().length-1,galleryIndex+1);gallery();};V3Art.setImageReady(()=>{if(overlay==='gallery')gallery();});$('galleryBack').onclick=()=>{overlay='';syncUI();};$('pauseBtn').onclick=pauseGame;$('resume').onclick=()=>{paused=false;help=false;accumulator=0;resetInput();releaseFocus();syncUI();};$('returnWorld').onclick=returnToWorld;$('toMenu').onclick=menu;
 function activity(on){
  active=on;accumulator=0;
  if(!on){
   if(screen==='game')pauseGame();else{safe(()=>audio?.suspend().catch(()=>{}));save();}
   if(frameId)cancelAnimationFrame(frameId);
   frameId=0;
  }else if(!frameId){last=0;frameId=requestAnimationFrame(frame);}
 }
 document.addEventListener('visibilitychange',()=>activity(!document.hidden&&(!inTG||tg.isActive!==false)));window.addEventListener('pagehide',save);window.addEventListener('resize',resize);
 if(inTG){safe(()=>tg.ready());safe(()=>tg.expand());safe(()=>tg.setHeaderColor(paper));safe(()=>tg.setBackgroundColor(paper));safe(()=>tg.disableVerticalSwipes());if(['ios','android','android_x'].includes(tg.platform)){safe(()=>tg.requestFullscreen());safe(()=>tg.lockOrientation());}safe(()=>tg.BackButton.onClick(()=>{if(overlay){overlay='';syncUI();}else if(screen==='game')pauseGame();else tg.close();}));for(const ev of ['safeAreaChanged','contentSafeAreaChanged','fullscreenChanged','viewportChanged'])safe(()=>tg.onEvent(ev,resize));safe(()=>tg.onEvent('deactivated',()=>activity(false)));safe(()=>tg.onEvent('activated',()=>activity(!document.hidden)));}
 resize();syncUI();activity(!document.hidden);
})();
