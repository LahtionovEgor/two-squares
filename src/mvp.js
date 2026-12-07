/* MVP 0.1 — extensions to the original Canvas engine. */
'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const c = World.CELL, key = 'two-squares-mvp-v1';
  const names = ['БЕЛОЕ','ЧЁРНОЕ ТРЕВОЖНОЕ','КРУГИ','СТРОЙКА','СКОРОСТЬ','ПРОУН','РИТМ','ПОБЕДА НАД СОЛНЦЕМ'];
  let progress = {kind:'red',zones:{},buildings:[],sound:true};
  try {
    const saved=JSON.parse(localGet(key)||'null');
    if(saved && typeof saved==='object'){
      progress.kind=saved.kind==='black'?'black':'red';
      progress.zones=saved.zones && typeof saved.zones==='object'?saved.zones:{};
      progress.buildings=Array.isArray(saved.buildings)&&saved.buildings.includes(1)?[1]:[];
      progress.sound=saved.sound!==false;
    }
  } catch(e){}
  let zone=0, loading=false, active=false, letters=[], enemies=[], paintItems=[], paintUntil=0, invulnerable=0, elapsed=0, done=false;
  const keys=new Set();
  const original={build:World.build.bind(World),draw:World.draw.bind(World),
    start:Game.startRun.bind(Game),update:Game.update.bind(Game),screen:showScreen};
  const decor=World.DECOR;
  const point=(x,y)=>({x:x*c,y:y*c});
  const center=point(80.5,80.5);
  const persist=()=>localSet(key,JSON.stringify(progress));
  function snapshot(){
    if(!active||loading||!Game.hero)return;
    const h=Game.hero;
    progress.zones[zone]={x:h.x,y:h.y,taken:World.dots.map(d=>!!d.taken),letters:letters.map(l=>!!l.taken),
      lives:Game.stats.lives,elapsed,done};
    persist();
  }
  function feel(kind){try{Game.feel(kind);}catch(e){}}
  function sound(){if(progress.sound){try{blip();}catch(e){}}}
  const panel=(id,body)=>{const s=document.createElement('section');s.id=id;s.className='screen mvp-panel';s.innerHTML=body;document.body.append(s);};
  panel('choose','<h2 class="cap-title">КЕМ <em>ИГРАЕШЬ?</em></h2><p class="cap-sub">квадраты разные — выбери своего</p><div class="mvp-choices"><button class="mvp-choice" id="pickBlack"><i style="background:var(--ink)"></i><b>ЧЁРНЫЙ</b><span>тяжёлый · 4 клетки/с</span></button><button class="mvp-choice" id="pickRed"><i style="background:var(--red)"></i><b>КРАСНЫЙ</b><span>лёгкий · 5 клеток/с</span></button></div><div class="stage"></div><button class="btn btn-red" id="chooseGo">ПОЛЕТЕЛИ!</button><button class="btn btn-note" id="chooseBack">МЕНЮ</button>');
  panel('map','<h2 class="cap-title">КАРТА <em>МИРА</em></h2><p class="cap-sub" id="mapCount"></p><div id="mapGrid"></div><p class="small">Сплошная рамка — доступно. Пунктир — зона в разработке.</p><div class="stage"></div><button class="btn btn-note" id="mapBack">МЕНЮ</button>');
  panel('result','<h2 class="cap-title">ВОТ ЧТО <em>ПОСТРОИЛОСЬ!</em></h2><p class="cap-sub">Постройка 1 из 6 · «Чёрное тревожное»</p><div class="mvp-art" aria-label="Красный дом"><i></i><i></i><i></i><i></i></div><h3 class="cap-title">ПОСТРОЙКА 1 — КРАСНЫЙ ДОМ</h3><p class="small" id="resultStats"></p><div class="stage"></div><button class="btn btn-red" id="resultNext">ДАЛЬШЕ →</button><button class="btn btn-note" id="resultReplay">ПРОЙТИ ЕЩЁ РАЗ</button>');
  $('btnCheck').insertAdjacentHTML('beforebegin','<button class="btn btn-note" id="btnMap">КАРТА МИРА</button><button class="btn btn-note" id="btnSoundToggle">ЗВУК: ВКЛ</button>');
  $('worldHud').insertAdjacentHTML('afterend','<div id="mvpTools"><button class="btn btn-note" id="worldMap">КАРТА</button><button class="btn btn-red" id="worldNext" hidden>ДАЛЬШЕ →</button></div>');
  const css=document.createElement('link');css.rel='stylesheet';css.href='src/mvp.css?v=5';document.head.append(css);
  function refreshChoice(){
    $('pickRed').setAttribute('aria-pressed',String(progress.kind==='red'));
    $('pickBlack').setAttribute('aria-pressed',String(progress.kind==='black'));
    $('chooseGo').textContent=progress.kind==='red'?'ВЫБРАТЬ КРАСНОГО':'ВЫБРАТЬ ЧЁРНОГО';
    $('btnSoundToggle').textContent='ЗВУК: '+(progress.sound?'ВКЛ':'ВЫКЛ');
  }
  function refreshMap(){
    $('mapCount').textContent='построек '+progress.buildings.length+' из 6';
    $('mapGrid').textContent='';
    names.forEach((name,id)=>{
      const b=document.createElement('button');b.className='map-tile';
      b.disabled=id>1;
      b.innerHTML='<i class="map-shape shape-'+id+'"></i><span>'+id+' · '+name+'</span>';
      if(id===1&&progress.buildings.includes(1))b.classList.add('completed');
      if(id>1)b.append(document.createElement('small'));
      if(id>1){const status=b.querySelector('small');status.textContent=id>=4&&id<=6?'нужны 2 постройки · позже':id===7?'нужны 6 построек · позже':'в разработке';}
      if(id<=1)b.onclick=()=>loadZone(id);
      $('mapGrid').append(b);
    });
  }
  // Existing showScreen is shared by the Telegram back button, pause and menu.
  showScreen=function(name){
    if(current==='world'&&name!=='world')snapshot();
    keys.clear();
    original.screen(name);
    if(name==='map')refreshMap();
    if(name==='choose'||name==='menu')refreshChoice();
  };
  $('btnPlay').addEventListener('click',e=>{e.stopImmediatePropagation();showScreen('choose');},true);
  $('btnMap').onclick=()=>showScreen('map');
  $('worldMap').onclick=()=>showScreen('map');
  $('mapBack').onclick=$('chooseBack').onclick=()=>showScreen('menu');
  $('pickRed').onclick=()=>{progress.kind='red';persist();refreshChoice();};
  $('pickBlack').onclick=()=>{progress.kind='black';persist();refreshChoice();};
  $('chooseGo').onclick=()=>loadZone(0);
  $('btnSoundToggle').onclick=()=>{progress.sound=!progress.sound;persist();refreshChoice();if(progress.sound)sound();};
  $('resultNext').onclick=()=>showScreen('map');
  $('resultReplay').onclick=()=>loadZone(1,true);
  $('worldNext').onclick=()=>{if(zone===0)loadZone(1);else finish();};
  function validPoint(p,half){return Number.isFinite(p.x)&&Number.isFinite(p.y)&&!World.inWall(p.x,p.y,half);}
  const rect=(x,y,w,h,kind='black')=>({x:x*c,y:y*c,w:w*c,h:h*c,kind});
  World.build=function(){
    if(zone===0){
      World.DECOR=decor;original.build();
      World.walls.push(rect(57,56,48,1),rect(57,104,48,1),rect(57,57,1,47),rect(104,57,1,47));
      return;
    }
    World.DECOR=[];
    World.walls=[rect(67,67,27,1),rect(67,93,27,1),rect(67,68,1,25),rect(93,68,1,25),
      rect(72,73,4,1),rect(84,73,1,5),rect(72,85,1,5),rect(85,87,4,1),rect(78,77,1,3),rect(81,84,3,1)];
    const candidates=[];
    for(let y=69.5;y<92;y+=1.3)for(let x=69.5;x<92;x+=1.3){
      const p=point(x,y);
      if(validPoint(p,c*.5)&&!Rules.hit(p,center,c*1.6))candidates.push(p);
    }
    const selected=[];
    for(let i=0;i<Math.min(150,candidates.length);i++)selected.push(candidates[Math.floor(i*candidates.length/Math.min(150,candidates.length))]);
    World.dots=selected.map(p=>({...p,taken:false,takenAt:0}));
  };
  function loadZone(id,replay=false){
    if(id!==0&&id!==1)return;
    snapshot();loading=true;zone=id;active=true;done=false;elapsed=0;paintUntil=0;invulnerable=0;
    original.start(progress.kind);
    const positions=id===0?[[80.5,77.5],[77.5,80.5],[83.5,83.5],[75.5,86.5],[87.5,72.5]]:
      [[70.5,70.5],[90.5,70.5],[70.5,80.5],[90.5,80.5],[70.5,91.5],[90.5,91.5]];
    letters=positions.map(([x,y],i)=>({...point(x,y),char:Rules.zones[id].letters[i],taken:false}));
    enemies=id===1?[[75,71],[89,76],[75,90],[89,90]].map(([x,y],i)=>({...point(x,y),ox:x*c,oy:y*c,phase:i*1.7})): [];
    paintItems=id===1?[[78.5,71.5],[90.5,85.5],[77.5,90.5]].map(([x,y])=>({...point(x,y),cool:0})):[];
    const saved=!replay&&progress.zones[id];
    if(saved&&typeof saved==='object'){
      if(Array.isArray(saved.taken))World.dots.forEach((d,i)=>{d.taken=saved.taken[i]===true;d.takenAt=-1000;});
      if(Array.isArray(saved.letters))letters.forEach((l,i)=>l.taken=saved.letters[i]===true);
      if(validPoint(saved,Game.hero.half)){Game.hero.x=saved.x;Game.hero.y=saved.y;Game.cam.x=saved.x;Game.cam.y=saved.y;}
      Game.stats.taken=World.dots.filter(d=>d.taken).length;Game.stats.energy=Game.stats.taken%100;
      Game.stats.lives=Number.isFinite(saved.lives)?Rules.clamp(Math.floor(saved.lives),1,9):3;
      elapsed=Number.isFinite(saved.elapsed)?Math.max(0,saved.elapsed):0;done=saved.done===true;
    }
    loading=false;
    // Do not save new zone through the screen wrapper before fully switching.
    original.screen('world');
    document.activeElement?.blur();
    keys.clear();refresh();snapshot();
  }
  function refresh(){
    if(loading||!active)return;
    const count=letters.filter(l=>l.taken).length, goal=Rules.zones[zone];
    document.querySelector('.hud-num').textContent=zone===0?'ЦЕНТР':String(zone);
    document.querySelector('.hud-name').textContent=goal.name;
    $('hudEnergy').textContent=Game.stats.taken+' / '+goal.goal;
    const lives=$('hudLives'), n=Math.min(9,Game.stats.lives);
    if(lives.children.length!==n){lives.textContent='';for(let i=0;i<n;i++)lives.append(document.createElement('i'));lives.setAttribute('aria-label',n+' жизни');}
    const slots=$('hudLetters'), signature=letters.map(l=>l.taken?l.char:'_').join('');
    if(slots.dataset.word!==signature){
      slots.dataset.word=signature;
      slots.replaceChildren(...letters.map(l=>{
        const tile=document.createElement('span');
        tile.className='hud-letter'+(l.taken?' collected':'');
        tile.textContent=l.taken?l.char:'';
        tile.setAttribute('aria-hidden','true');
        return tile;
      }));
      slots.setAttribute('aria-label','Буквы: '+count+' из '+letters.length+'; нужно '+goal.required);
    }
    $('hudHint').textContent=zone===0?'собери энергию и найди 5 букв':'обходи кляксы · найди 4 буквы · краска 6 с';
    syncHudBounds();
    const ready=Rules.ready(zone,Game.stats.taken,count);
    $('worldNext').hidden=!ready;
    $('worldNext').textContent=zone===0?'В ЧЁРНОЕ →':'ПОСТРОИТЬ →';
  }
  Game.onChange=()=>{refresh();snapshot();};
  function finish(){
    if(zone!==1||!Rules.ready(zone,Game.stats.taken,letters.filter(l=>l.taken).length))return;
    if(!progress.buildings.includes(1))progress.buildings.push(1);
    done=true;snapshot();feel('success');sound();
    $('resultStats').textContent='Энергия '+Game.stats.taken+'/150 · буквы '+letters.filter(l=>l.taken).length+'/6 · время '+Math.floor(elapsed/60)+':'+String(Math.floor(elapsed%60)).padStart(2,'0');
    showScreen('result');
  }
  window.addEventListener('keydown',e=>{
    if(current!=='world'||Game.paused)return;
    if(e.code==='Space'){
      if(document.activeElement?.matches('button'))return;
      e.preventDefault();
      const d=direction(),n=Math.hypot(d.x,d.y);
      if(n&&!e.repeat)Game.dash(d.x/n,d.y/n);
    }else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD'].includes(e.code)){
      e.preventDefault();keys.add(e.code);
    }
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
  function suspendInput(){
    keys.clear();
    Game.stick.active=false;
    snapshot();
  }
  window.addEventListener('blur',suspendInput);
  window.addEventListener('pagehide',suspendInput);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspendInput();});
  $('btnPause').addEventListener('click',suspendInput);
  $('btnResume').addEventListener('click',()=>{
    keys.clear();
    $('btnResume').blur();
  });
  function direction(){return {x:Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA')),y:Number(keys.has('ArrowDown')||keys.has('KeyS'))-Number(keys.has('ArrowUp')||keys.has('KeyW'))};}
  Game.update=function(dt){
    if(!active||loading)return;
    elapsed+=dt;const h=Game.hero,s=Game.stick,d=direction(),n=Math.hypot(d.x,d.y);
    const keyboard=n>0&&!s.active;
    if(keyboard){s.active=true;s.ox=s.oy=0;s.x=d.x/n*CONTROL.stickMax;s.y=d.y/n*CONTROL.stickMax;}
    original.update(dt);
    if(keyboard)s.active=false;
    for(const l of letters)if(!l.taken&&Rules.hit(h,l,c*.62)){l.taken=true;sound();feel('light');Game.changed();}
    if(zone!==1)return;
    for(const p of paintItems)if(elapsed>=p.cool&&Rules.hit(h,p,c*.72)){paintUntil=elapsed+6;p.cool=elapsed+18;feel('success');}
    for(const e of enemies){
      // Patrol paths bounded; collision response follows original nine-piece motif.
      e.x=e.ox+Math.cos(elapsed*.95+e.phase)*c*1.5;e.y=e.oy+Math.sin(elapsed*.85+e.phase)*c*1.5;
      if(elapsed>=invulnerable&&elapsed>=paintUntil&&Rules.hit(h,e,c*.78)){
        Game.stats.lives--;invulnerable=elapsed+2;h.dash=0;h.vx=h.vy=0;
        h.x=center.x;h.y=center.y;Game.cam.x=h.x;Game.cam.y=h.y;
        if(Game.stats.lives<=0)Game.stats.lives=3; // checkpoint; collected objects stay
        feel('error');Game.changed();break;
      }
    }
  };
  World.draw=function(ctx,cam,w,h,time){
    original.draw(ctx,cam,w,h,time);
    if(!active)return;
    const x=p=>p.x-cam.x+w/2,y=p=>p.y-cam.y+h/2;
    for(const l of letters)if(!l.taken){
      ctx.fillStyle=COLORS.ink;ctx.fillRect(x(l)-14,y(l)-14,28,28);ctx.fillStyle=COLORS.light;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 18px Titul, sans-serif';ctx.fillText(l.char,x(l),y(l)+1);
    }
    for(const p of paintItems)if(elapsed>=p.cool){ctx.fillStyle=COLORS.red;ctx.fillRect(x(p)-10,y(p)-10,20,20);ctx.strokeStyle=COLORS.ink;ctx.strokeRect(x(p)-12,y(p)-12,24,24);}
    for(const e of enemies){
      ctx.save();ctx.translate(x(e),y(e));ctx.rotate(elapsed*.35+e.phase);ctx.strokeStyle=elapsed<paintUntil?COLORS.wine:COLORS.ink;ctx.lineWidth=5;
      for(let i=0;i<7;i++){ctx.rotate(Math.PI/7);ctx.beginPath();ctx.moveTo(-17,0);ctx.lineTo(17,0);ctx.stroke();}
      ctx.restore();
    }
    if(zone===1&&elapsed<paintUntil){ctx.fillStyle=COLORS.red;ctx.font='700 14px Titul, sans-serif';ctx.textAlign='center';ctx.fillText('КРАСКА '+Math.ceil(paintUntil-elapsed)+' с',w/2,h-95);}
    // Direction hint towards nearest missing letter; avoids getting lost in large world.
    const h0=Game.hero;
    const target=letters.filter(l=>!l.taken).sort((a,b)=>Math.hypot(a.x-h0.x,a.y-h0.y)-Math.hypot(b.x-h0.x,b.y-h0.y))[0];
    if(target&&(x(target)<24||x(target)>w-24||y(target)<Game.hudBottom+24||y(target)>h-90)){
      const dx=target.x-h0.x,dy=target.y-h0.y,angle=Math.atan2(dy,dx);
      const px=Rules.clamp(w/2+Math.cos(angle)*Math.min(w,h)*.35,22,w-22),py=Rules.clamp(h/2+Math.sin(angle)*Math.min(w,h)*.35,Game.hudBottom+22,Math.max(Game.hudBottom+22,h-105));
      ctx.save();ctx.translate(px,py);ctx.rotate(angle);ctx.fillStyle=COLORS.red;ctx.beginPath();ctx.moveTo(12,0);ctx.lineTo(-8,-8);ctx.lineTo(-8,8);ctx.closePath();ctx.fill();ctx.restore();
    }
  };
  refreshChoice();
})();
