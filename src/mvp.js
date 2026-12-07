/* Scenes and progression for the Canvas game. */
'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const c = World.CELL, key = 'two-squares-mvp-v1';
  const progress = {kind:'red',zones:{},buildings:[],sound:true,prologue:false,finale:false};
  try {
    const saved=JSON.parse(localGet(key)||'null');
    if(saved && typeof saved==='object'){
      progress.kind=saved.kind==='black'?'black':'red';
      progress.zones=saved.zones && typeof saved.zones==='object'?saved.zones:{};
      progress.buildings=Rules.readBuildings(saved.buildings);
      progress.sound=saved.sound!==false;
      progress.prologue=saved.prologue===true||progress.zones[0]?.done===true;
      progress.finale=saved.finale===true;
    }
  } catch(e){}
  let zone=0, loading=false, active=false, letters=[], enemies=[], paintItems=[], paintUntil=0, invulnerable=0, elapsed=0, done=false;
  let campaign=null, savedAt=0, selectedZone=0;
  const keys=new Set();
  const keyActions = {
    ArrowLeft:'left', KeyA:'left', ArrowRight:'right', KeyD:'right',
    ArrowUp:'up', KeyW:'up', ArrowDown:'down', KeyS:'down',
  };
  const original={build:World.build.bind(World),draw:World.draw.bind(World),
    start:Game.startRun.bind(Game),update:Game.update.bind(Game),drawWorld:Game.drawWorld.bind(Game),
    setPaused:Game.setPaused.bind(Game),screen:showScreen};
  const decor=World.DECOR;
  const point=(x,y)=>({x:x*c,y:y*c});
  const center=point(80.5,80.5);
  const guides = [
    [
      [78.2,82.5,'triangle','blue','Синие точки дают энергию.'],
      [83,78.5,'diamond','orange','Резко веди пальцем для рывка.'],
      [72.7,76.4,'circle','violet','За плитами тоже есть буквы.'],
      [88,69.5,'arch','yellow','Ищи оставшиеся буквы по стрелке.'],
      [93.5,83.8,'square','blue','Можно собрать и больше ста точек.'],
    ],[
      [78,82.3,'arch','orange','Краска на время защищает от клякс.'],
      [82.5,77.5,'triangle','yellow','Обходи движущиеся фигуры.'],
      [88,82.5,'diamond','blue','Проверь, остались ли буквы у стен.'],
      [75.5,87,'circle','violet','Собранное останется после удара.'],
    ],
  ];
  const scenery = [
    [
      [77.1,79.7,'diamond','yellow',55],[85.8,84.6,'arch','blue',68],
      [75,83.7,'triangle','orange',60],[90.5,70.5,'circle','violet',44],
      [65.5,72,'square','yellow',46],[94,93,'diamond','blue',82],
      [78,88.4,'triangle','violet',38],[80.7,84,'circle','orange',38],
    ],[
      [81.5,79.4,'diamond','violet',44],[77,78.4,'arch','wine',50],
      [87.5,86,'triangle','orange',60],[73,84.2,'circle','blue',42],
      [90.2,73.6,'arch','violet',62],[78.5,89,'square','yellow',52],
      [74,72.3,'triangle','violet',45],[83.5,82.6,'diamond','orange',32],
    ],
  ];
  const persist=()=>localSet(key,JSON.stringify(progress));
  const completed=id=>id===0?progress.prologue:id===7?progress.finale:progress.buildings.includes(id);
  const canEnter=id=>Rules.available(id,progress.buildings.length,!!progress.zones[id]||completed(id));
  function snapshot(){
    if(!active||loading)return;
    if(campaign){
      progress.zones[zone]={campaign,elapsed,done};
    }else if(Game.hero){
      const h=Game.hero;
      progress.zones[zone]={x:h.x,y:h.y,taken:World.dots.map(d=>!!d.taken),letters:letters.map(l=>!!l.taken),
        lives:Game.stats.lives,elapsed,done};
    }
    savedAt=elapsed;
    persist();
  }
  function feel(kind){try{Game.feel(kind);}catch(e){}}
  function sound(){if(progress.sound){try{blip();}catch(e){}}}
  function rhythmTone(freq,duration=.12){
    if(!progress.sound)return;
    try{const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)return;audio=audio||new Ctx();if(audio.state==='suspended')audio.resume();const t=audio.currentTime,osc=audio.createOscillator(),gain=audio.createGain();osc.type='triangle';osc.frequency.value=freq;gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.09,t+.008);gain.gain.exponentialRampToValueAtTime(.0001,t+duration);osc.connect(gain);gain.connect(audio.destination);osc.start(t);osc.stop(t+duration+.01);}catch(e){}
  }
  const panel=(id,body)=>{const s=document.createElement('section');s.id=id;s.className='screen mvp-panel';s.innerHTML=body;document.body.append(s);};
  panel('choose','<h2 class="cap-title">КЕМ <em>ИГРАЕШЬ?</em></h2><p class="cap-sub">квадраты разные — выбери своего</p><div class="mvp-choices"><button class="mvp-choice" id="pickBlack"><i style="background:var(--ink)"></i><b>ЧЁРНЫЙ</b><span>тяжёлый · 4 клетки/с</span></button><button class="mvp-choice" id="pickRed"><i style="background:var(--red)"></i><b>КРАСНЫЙ</b><span>лёгкий · 5 клеток/с</span></button></div><div class="stage"></div><button class="btn btn-red" id="chooseGo">ПОЛЕТЕЛИ!</button><button class="btn btn-note" id="chooseBack">МЕНЮ</button>');
  panel('map','<h2 class="cap-title">КАРТА <em>МИРА</em></h2><p class="cap-sub" id="mapCount"></p><div id="mapGrid"></div><div id="mapActions" role="group"><button class="btn btn-red" id="mapContinue">ИГРАТЬ</button><button class="btn btn-note" id="mapReplay" hidden>ЗАНОВО</button></div><div class="stage"></div><button class="btn btn-note" id="mapBack">МЕНЮ</button>');
  panel('result','<h2 class="cap-title"><span id="resultHeading"></span> <em id="resultAccent"></em></h2><p class="cap-sub" id="resultZone"></p><div class="mvp-art" aria-hidden="true"><i></i><i></i><i></i><i></i></div><h3 class="cap-title" id="resultTitle"></h3><p class="small" id="resultStats"></p><div class="stage"></div><button class="btn btn-red" id="resultNext">К КАРТЕ →</button><button class="btn btn-note" id="resultContinue">ВЕРНУТЬСЯ В ЗОНУ</button><button class="btn btn-note" id="resultReplay">ПРОЙТИ ЕЩЁ РАЗ</button>');
  $('worldHud').insertAdjacentHTML('afterend','<div id="mvpTools"><button class="btn btn-red" id="worldNext" hidden>ДАЛЬШЕ →</button></div>');
  const css=document.createElement('link');css.rel='stylesheet';css.href='src/mvp.css?v=9';document.head.append(css);
  function refreshChoice(){
    $('pickRed').setAttribute('aria-pressed',String(progress.kind==='red'));
    $('pickBlack').setAttribute('aria-pressed',String(progress.kind==='black'));
    $('chooseGo').textContent=progress.kind==='red'?'ВЫБРАТЬ КРАСНОГО':'ВЫБРАТЬ ЧЁРНОГО';
    $('btnSoundToggle').textContent='ЗВУК: '+(progress.sound?'ВКЛ':'ВЫКЛ');
  }
  function refreshMap(){
    const count=progress.buildings.length;
    $('mapCount').textContent='Построек '+count+' из '+Rules.buildingCount+
      (progress.finale?' · история завершена':'');
    $('mapGrid').textContent='';
    $('mapGrid').dataset.count=count;
    $('mapGrid').insertAdjacentHTML('beforeend','<svg class="map-lines" viewBox="0 0 300 400" preserveAspectRatio="none" aria-hidden="true"><path d="M150 45L75 150L225 150L150 45 M75 150L50 250L150 250L250 250L225 150 M50 250L150 350L250 250 M150 250V350"/></svg>');
    for(const id of Rules.zoneIds){
      const {title}=CampaignZones[id];
      const b=document.createElement('button');
      b.className='map-tile';
      b.dataset.zone=id;
      b.disabled=!canEnter(id);
      b.innerHTML='<i class="map-shape shape-'+id+'" aria-hidden="true"></i><span></span><small></small>';
      b.querySelector('span').textContent=title.toUpperCase();
      const complete=completed(id);
      if(complete&&Rules.rewardIds.includes(id))b.querySelector('i').innerHTML='<b></b><b></b><b></b>';
      if(complete)b.classList.add('completed');
      b.querySelector('small').textContent=complete?'Пройдено':b.disabled
        ?'Нужно построек: '+Rules.requiredBuildings(id)
        :progress.zones[id]?'В процессе':'Доступно';
      b.onclick=()=>selectMapZone(id);
      $('mapGrid').append(b);
    }
    selectMapZone(selectedZone);
  }
  function selectMapZone(id){
    if(!canEnter(id))id=0;
    selectedZone=id;
    for(const card of $('mapGrid').querySelectorAll('button[data-zone]')){
      const selected=Number(card.dataset.zone)===id;
      card.classList.toggle('selected',selected);
      card.setAttribute('aria-pressed',String(selected));
    }
    const saved=progress.zones[id];
    $('mapActions').setAttribute('aria-label',CampaignZones[id].title);
    $('mapContinue').textContent=saved?(saved.done&&id>=2?'ОТКРЫТЬ':'ПРОДОЛЖИТЬ'):'ИГРАТЬ';
    $('mapReplay').hidden=!saved;
  }
  // Existing showScreen is shared by the Telegram back button, pause and menu.
  showScreen=function(name){
    if(current==='world'&&name!=='world'){snapshot();$('tutorial').hidden=true;}
    keys.clear();
    original.screen(name);
    if(name==='map')refreshMap();
    if(name==='choose'||name==='menu')refreshChoice();
  };
  $('btnPlay').onclick=()=>{feel('medium');showScreen('choose');};
  $('btnMap').onclick=()=>showScreen('map');
  $('pauseMap').onclick=()=>showScreen('map');
  $('pauseHelp').onclick=()=>{ $('pause').hidden=true; Game.setPaused(false); showTutorial(true); };
  $('mapBack').onclick=$('chooseBack').onclick=()=>showScreen('menu');
  $('mapContinue').onclick=()=>loadZone(selectedZone);
  $('mapReplay').onclick=()=>loadZone(selectedZone,true);
  $('pickRed').onclick=()=>{progress.kind='red';persist();refreshChoice();};
  $('pickBlack').onclick=()=>{progress.kind='black';persist();refreshChoice();};
  $('chooseGo').onclick=()=>loadZone(0);
  $('btnSoundToggle').onclick=()=>{progress.sound=!progress.sound;persist();refreshChoice();if(progress.sound)sound();};
  $('resultNext').onclick=()=>{showScreen('map');const tile=$('mapGrid').querySelector('[data-zone="'+zone+'"]');if(tile){tile.classList.add('new-reward');}};
  $('resultContinue').onclick=()=>loadZone(zone);
  $('resultReplay').onclick=()=>loadZone(zone,true);
  $('worldNext').onclick=finish;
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
    if(!canEnter(id))return;
    snapshot();loading=true;zone=id;selectedZone=id;active=true;done=false;elapsed=0;paintUntil=0;invulnerable=0;
    const saved=!replay&&progress.zones[id];
    campaign=id>=2?CampaignModes[id].create(saved?.campaign,progress.kind):null;
    Game.onGesture=campaign?campaignInput:null;
    Game.onFlick=id===2?point=>campaignInput('flick',point):null;
    if(campaign){
      Game.hero=null;
      Game.stick.active=false;
      elapsed=Number.isFinite(saved?.elapsed)?Math.max(0,saved.elapsed):0;
      done=saved?.done===true;
      enterWorld();
      return;
    }

    original.start(progress.kind);
    const positions=id===0?[[80.5,77.5],[77.5,80.5],[83.5,83.5],[75.5,86.5],[87.5,72.5]]:
      [[70.5,70.5],[90.5,70.5],[70.5,80.5],[90.5,80.5],[70.5,91.5],[90.5,91.5]];
    letters=positions.map(([x,y],i)=>({...point(x,y),char:Rules.zones[id].letters[i],taken:false}));
    enemies=id===1?[
      [75,71,'blot'],[89,76,'blot'],[75,90,'blot'],[89,90,'blot'],
      [72,76.5,'triangle'],[90.5,83,'diamond'],[83.5,89,'arch'],
    ].map(([x,y,type],i)=>({...point(x,y),ox:x*c,oy:y*c,phase:i*1.7,type})): [];
    paintItems=id===1?[[78.5,71.5],[90.5,85.5],[77.5,90.5]].map(([x,y])=>({...point(x,y),cool:0})):[];
    if(saved&&typeof saved==='object'){
      if(Array.isArray(saved.taken))World.dots.forEach((d,i)=>{d.taken=saved.taken[i]===true;d.takenAt=-1000;});
      if(Array.isArray(saved.letters))letters.forEach((l,i)=>l.taken=saved.letters[i]===true);
      if(validPoint(saved,Game.hero.half)){Game.hero.x=saved.x;Game.hero.y=saved.y;Game.cam.x=saved.x;Game.cam.y=saved.y;}
      Game.stats.taken=World.dots.filter(d=>d.taken).length;Game.stats.energy=Game.stats.taken%100;
      Game.stats.lives=Number.isFinite(saved.lives)?Rules.clamp(Math.floor(saved.lives),1,9):3;
      elapsed=Number.isFinite(saved.elapsed)?Math.max(0,saved.elapsed):0;done=saved.done===true;
    }
    enterWorld();
  }
  function enterWorld(){
    loading=false;
    // Do not save new zone through the screen wrapper before fully switching.
    original.screen('world');
    document.activeElement?.blur();
    keys.clear();refresh();snapshot();showTutorial(false);
  }
  const tutorialKey='two-squares-tutorial-v2';
  let tutorialSeen={}; try{tutorialSeen=JSON.parse(localGet(tutorialKey)||'{}')||{};}catch(e){}
  const tutorial=document.createElement('div'); tutorial.id='tutorial'; tutorial.hidden=true;
  tutorial.innerHTML='<div class="tutorial-box"><div class="tutorial-demo" id="practice" tabindex="0" role="button" aria-label="Тренировка действия"><i></i><b>→</b><span></span></div><p id="practiceStatus" role="status"></p><h2 class="cap-title" id="tutorialTitle"></h2><p id="tutorialText"></p><button class="btn btn-red" id="tutorialGo">НАЧАТЬ →</button><button class="btn btn-note" id="tutorialSkip">Пропустить</button></div>';
  $('world').append(tutorial);
  const practice=$('practice');let practiceStart=null,practicePhase=0,practiceAt=0,practiceReady=false;
  const practicePrompts={0:'Проведи квадрат вправо, затем сделай резкий свайп.',1:'Проведи квадрат вправо, чтобы обойти препятствие.',2:'Проведи квадрат к синему кругу.',4:'Смахни в сторону, затем коснись поля для прыжка.',5:'Коснись цели, затем коснись ещё раз для пуска.',6:'Коснись поля, когда метка станет синей.',7:'Коснись фигуры трижды, чтобы повернуть её по контуру.'};
  function practiceDone(){practiceReady=true;practice.classList.add('passed');$('practiceStatus').textContent='Действие выполнено';$('tutorialGo').disabled=false;feel('success');}
  function practiceAction(dx,dy,ms){
    if(tutorial.hidden||practiceReady)return;
    const dist=Math.hypot(dx,dy);
    if(zone===0){if(!practicePhase&&dist>=25){practicePhase=1;$('practiceStatus').textContent='Теперь резко смахни';practice.classList.add('step-two');}else if(practicePhase&&dist>=35&&dist/Math.max(1,ms)>.35)practiceDone();}
    else if(zone===1||zone===2){if(dist>=25)practiceDone();}
    else if(zone===4){if(!practicePhase&&Math.abs(dx)>=25){practicePhase=1;practice.classList.add('step-two');$('practiceStatus').textContent='Теперь коснись для прыжка';}else if(practicePhase&&dist<15)practiceDone();}
    else if(zone===5||zone===7){if(dist<15){practicePhase++;practice.style.setProperty('--turn',practicePhase*90+'deg');if(practicePhase>=(zone===5?2:3))practiceDone();else $('practiceStatus').textContent=zone===5?'Теперь пуск':'Поверни ещё';}}
    else if(zone===6&&dist<15){const phase=(performance.now()-practiceAt)%1000;if(phase>=350&&phase<=650)practiceDone();else $('practiceStatus').textContent='Попробуй на синей метке';}
  }
  practice.addEventListener('pointerdown',e=>{practiceStart={x:e.clientX,y:e.clientY,t:performance.now()};try{practice.setPointerCapture(e.pointerId);}catch(err){}});
  practice.addEventListener('pointercancel',()=>{practiceStart=null;});
  practice.addEventListener('pointerup',e=>{if(!practiceStart)return;practiceAction(e.clientX-practiceStart.x,e.clientY-practiceStart.y,performance.now()-practiceStart.t);practiceStart=null;});
  practice.addEventListener('keydown',e=>{if(['ArrowRight','ArrowLeft','ArrowUp','ArrowDown','Space','Enter'].includes(e.code)){e.preventDefault();practiceAction(e.code.startsWith('Arrow')?60:0,0,80);}});
  function showTutorial(force){
    if(!force&&(tutorialSeen[zone]||zoneReady()))return;
    $('tutorialTitle').textContent=CampaignZones[zone].title.toUpperCase();
    $('tutorialText').textContent=({0:'Веди пальцем по полю. Резко ускорь палец для рывка. Собери 100 энергии и 5 букв.',1:'Собери 100 энергии и 4 из 6 букв. Избегай клякс и тёмных фигур. Краска защищает 6 секунд.',2:'Собери 16 синих кругов меньше тебя. Веди пальцем, избегай тёмных кругов.',4:'Смахни в сторону для смены полосы. Коснись для прыжка. Фиолетовый знак усиливает прыжок.',5:'Настрой угол и силу, запусти квадрат и приземлись у трёх групп деталей.',6:'Коснись экрана, когда фигура пересекает черту. Сделай 12 прыжков в такт.',7:'Касайся фрагментов, чтобы повернуть их до совпадения с контуром.'})[zone];
    tutorial.dataset.zone=zone; tutorial.hidden=false; Game.setPaused(true);
    practicePhase=0;practiceReady=false;practiceStart=null;practice.className='tutorial-demo';practice.style.setProperty('--turn','0deg');practiceAt=performance.now();
    $('practiceStatus').textContent=practicePrompts[zone];$('tutorialGo').disabled=true;practice.focus();
  }
  const closeTutorial=()=>{tutorialSeen[zone]=true;localSet(tutorialKey,JSON.stringify(tutorialSeen));tutorial.hidden=true;Game.setPaused(false);document.activeElement?.blur();};
  $('tutorialGo').onclick=closeTutorial;$('tutorialSkip').onclick=closeTutorial;
  function zoneReady(){
    return campaign?campaign.score>=CampaignModes[zone].goal
      :Rules.ready(zone,Game.stats.taken,letters.filter(l=>l.taken).length);
  }
  function refresh(){
    if(loading||!active)return;
    const mode=CampaignModes[zone], goal=mode||Rules.zones[zone];
    const metric={0:'Энергия',1:'Энергия',2:'Круги',4:'Ряды',5:'Детали',6:'Прыжки',7:'Фрагменты'}[zone];
    $('worldHud').dataset.zone=zone; $('hudMetric').textContent=metric; $('hudMetric').classList.toggle('sr-only',zone<2);
    $('worldHud').classList.toggle('campaign-hud',!!campaign);
    $('hudEnergy').textContent=(campaign?campaign.score:Game.stats.taken)+' / '+goal.goal;
    const lives=$('hudLives'), n=Math.min(9,campaign?(campaign.lives||0):Game.stats.lives);
    lives.hidden=zone===0||n===0;
    if(lives.children.length!==n){lives.textContent='';for(let i=0;i<n;i++)lives.append(document.createElement('i'));lives.setAttribute('aria-label',n+' жизни');}
    const slots=$('hudLetters');
    slots.hidden=!!campaign;
    const signature=campaign?'':letters.map(l=>l.taken?l.char:'_').join('');
    if(!campaign&&slots.dataset.word!==signature){
      slots.dataset.word=signature;
      slots.replaceChildren(...letters.map(l=>{
        const tile=document.createElement('span');
        tile.className='hud-letter'+(l.taken?' collected':'');
        tile.textContent=l.taken?l.char:'';
        tile.setAttribute('aria-hidden','true');
        return tile;
      }));
      slots.setAttribute('aria-label','Буквы: '+letters.filter(l=>l.taken).length+' из '+letters.length+'; нужно '+goal.required);
    }
    const ready=zoneReady();
    $('hudLetterGoal').hidden=!!campaign||zone===0;
    $('hudLetterGoal').textContent=zone===1?'Буквы '+letters.filter(l=>l.taken).length+' / 4':'';
    syncHudBounds();
    $('worldNext').hidden=!ready;
    $('worldNext').textContent=zone===0?'В ЧЁРНОЕ →':zone===7?'ФИНАЛ →':'ПОСТРОИТЬ →';
  }
  Game.onChange=()=>{refresh();snapshot();};
  function finish(){
    if(!zoneReady())return;
    done=true;
    if(zone===0){
      progress.prologue=true;
      loadZone(1);
      return;
    }

    if(zone===7)progress.finale=true;
    else if(!progress.buildings.includes(zone))progress.buildings.push(zone);
    feel('success');sound();
    const {title,reward}=CampaignZones[zone];
    const result=$('result');
    result.dataset.zone=zone;
    $('resultHeading').textContent=zone===7?'ПОБЕДА НАД':'ВОТ ЧТО';
    $('resultAccent').textContent=zone===7?'СОЛНЦЕМ':'ПОСТРОИЛОСЬ!';
    $('resultZone').textContent=zone===7?'Все пять построек собраны':'Зона «'+title+'»';
    $('resultTitle').hidden=zone===7;
    $('resultTitle').textContent=reward?'ПОСТРОЙКА '+(Rules.rewardIds.indexOf(zone)+1)+' — '+reward.toUpperCase():'';
    const time=Math.floor(elapsed/60)+':'+String(Math.floor(elapsed%60)).padStart(2,'0');
    $('resultStats').textContent=campaign?('Счёт '+campaign.score+'/'+CampaignModes[zone].goal+' · время '+time)
      :('Энергия '+Game.stats.taken+'/150 · буквы '+letters.filter(l=>l.taken).length+'/6 · время '+time);
    showScreen('result');
    result.classList.remove('celebrate'); void result.offsetWidth; result.classList.add('celebrate');
  }
  function campaignView(){
    const top=Game.hudBottom+5;
    const bottom=Math.max(top+1,$('worldNext').hidden?Game.h-24:$('mvpTools').getBoundingClientRect().top-8);
    return {w:Game.w,h:Game.h,top,bottom,kind:progress.kind};
  }
  function applyCampaignChange(score,lives){
    if(campaign.score===score&&campaign.lives===lives)return;
    if(campaign.score>score){feel('light');if(zone===6)rhythmTone(880,.16);else sound();}
    else if(campaign.lives!==lives)feel('error');
    refresh();
    snapshot();
  }
  function campaignInput(action,point=null){
    if(current!=='world'||Game.paused||!campaign||zoneReady())return;
    const mode=CampaignModes[zone];
    const {score,lives}=campaign;
    const started=campaign.started;
    mode.input?.(campaign,action,point,campaignView());
    if(!started&&campaign.started){if(zone===6)rhythmTone(440);else sound();}
    applyCampaignChange(score,lives);
  }
  window.addEventListener('keydown',e=>{
    if(current!=='world'||Game.paused)return;
    if(e.code==='Space'){
      if(document.activeElement?.matches('button'))return;
      e.preventDefault();
      if(campaign){
        if(!e.repeat)campaignInput('activate');
        return;
      }
      const d=direction(),n=Math.hypot(d.x,d.y);
      if(n&&!e.repeat)Game.dash(d.x/n,d.y/n);
    }else if(Object.prototype.hasOwnProperty.call(keyActions,e.code)){
      e.preventDefault();keys.add(e.code);
      if(campaign&&!e.repeat)campaignInput(keyActions[e.code]);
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
  Game.setPaused=function(on){
    original.setPaused(on);
    if(on)suspendInput();
  };
  $('btnResume').addEventListener('click',()=>{
    keys.clear();
    $('btnResume').blur();
  });
  function direction(){return {x:Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA')),y:Number(keys.has('ArrowDown')||keys.has('KeyS'))-Number(keys.has('ArrowUp')||keys.has('KeyW'))};}
  function campaignDirection(){
    const s=Game.stick;
    if(!s.active)return direction();
    const dx=s.x-s.ox, dy=s.y-s.oy, length=Math.hypot(dx,dy);
    if(length<5)return {x:0,y:0};
    const strength=Math.min(1,length/CONTROL.stickMax);
    return {x:dx/length*strength,y:dy/length*strength};
  }
  Game.update=function(dt){
    if(!active||loading)return;
    if(campaign){
      if(zoneReady()){
        if(zone===6&&campaign.jump>0)CampaignModes[zone].update(campaign,dt,campaignDirection());
        return;
      }
      elapsed+=dt;
      const {score,lives,pulse}=campaign;
      CampaignModes[zone].update(campaign,dt,campaignDirection());
      if(campaign.pulse!==pulse){if(zone===6)rhythmTone(campaign.pulse%4===0?220:330,.065);else sound();}
      applyCampaignChange(score,lives);
      if(elapsed-savedAt>=1)snapshot();
      return;
    }
    elapsed+=dt;const h=Game.hero,s=Game.stick,d=direction(),n=Math.hypot(d.x,d.y);
    const keyboard=n>0&&!s.active;
    if(keyboard){s.active=true;s.ox=s.oy=0;s.x=d.x/n*CONTROL.stickMax;s.y=d.y/n*CONTROL.stickMax;}
    original.update(dt);
    if(keyboard)s.active=false;
    for(const l of letters)if(!l.taken&&Rules.hit(h,l,c*.62)){l.taken=true;sound();feel('light');Game.changed();}
    if(elapsed-savedAt>=1)snapshot();
    if(zone!==1)return;
    for(const p of paintItems)if(elapsed>=p.cool&&Rules.hit(h,p,c*.72)){paintUntil=elapsed+6;p.cool=elapsed+18;feel('success');}
    for(const e of enemies){
      // Patrol paths bounded; collision response follows original nine-piece motif.
      const span=e.type==='blot'?1.5:.85;
      e.x=e.ox+Math.cos(elapsed*.95+e.phase)*c*span;e.y=e.oy+Math.sin(elapsed*.85+e.phase)*c*span;
      if(elapsed>=invulnerable&&elapsed>=paintUntil&&Rules.hit(h,e,c*.78)){
        Game.stats.lives--;invulnerable=elapsed+2;h.dash=0;h.vx=h.vy=0;
        h.x=center.x;h.y=center.y;Game.cam.x=h.x;Game.cam.y=h.y;
        if(Game.stats.lives<=0)Game.stats.lives=3; // checkpoint; collected objects stay
        feel('error');Game.changed();break;
      }
    }
  };
  Game.drawWorld=function(ctx){
    if(!campaign){
      original.drawWorld(ctx);
      return;
    }
    const view=campaignView();
    ctx.save();
    if(zone!==2)drawCampaignGrid(ctx,view,elapsed,zone);
    CampaignModes[zone].draw(campaign,ctx,view);
    ctx.restore();
  };
  World.draw=function(ctx,cam,w,h,time){
    original.draw(ctx,cam,w,h,time);
    if(!active)return;
    const x=p=>p.x-cam.x+w/2,y=p=>p.y-cam.y+h/2;
    const visible=(sx,sy,margin)=>sx>=-margin&&sx<=w+margin&&sy>=-margin&&sy<=h+margin;
    for(const [gx,gy,type,color,size] of scenery[zone]){
      const sx=x({x:gx*c}),sy=y({y:gy*c});
      if(visible(sx,sy,size)){
        ctx.save();
        ctx.globalAlpha=.22;
        drawFigure(ctx,{x:sx,y:sy,type,size,color:COLORS[color],angle:(gx%2-.9)*.35});
        ctx.restore();
      }
    }
    let speech=null;
    guides[zone].forEach(([gx,gy,type,color,text],index)=>{
      const p=point(gx+Math.cos(elapsed*1.2+index)*.32,gy+Math.sin(elapsed*1.8+index)*.28);
      const sx=x(p),sy=y(p);
      if(!visible(sx,sy,32))return;
      const near=Rules.hit(Game.hero,p,c*1.65);
      drawFigure(ctx,{x:sx,y:sy,type,size:near?30:26,color:COLORS[color],angle:Math.sin(elapsed*2+index)*.17,eyes:true});
      if(near&&sy>Game.hudBottom+35&&!speech)speech={x:sx,y:sy-24,text};
    });
    for(const l of letters)if(!l.taken){
      ctx.fillStyle=COLORS.ink;ctx.fillRect(x(l)-14,y(l)-14,28,28);ctx.fillStyle=COLORS.light;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 18px Titul, sans-serif';ctx.fillText(l.char,x(l),y(l)+1);
    }
    for(const p of paintItems)if(elapsed>=p.cool){ctx.fillStyle=COLORS.red;ctx.fillRect(x(p)-10,y(p)-10,20,20);ctx.strokeStyle=COLORS.ink;ctx.strokeRect(x(p)-12,y(p)-12,24,24);}
    for(const e of enemies){
      if(e.type!=='blot'){
        drawFigure(ctx,{x:x(e),y:y(e),type:e.type,size:34,color:elapsed<paintUntil?COLORS.violet:COLORS.wine,
          angle:Math.sin(elapsed*2+e.phase)*.42,eyes:false});
        ctx.strokeStyle=COLORS.ink;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x(e)-6,y(e)+6);ctx.lineTo(x(e),y(e)-6);ctx.lineTo(x(e)+6,y(e)+6);ctx.stroke();
        continue;
      }
      ctx.save();ctx.translate(x(e),y(e));ctx.rotate(elapsed*.35+e.phase);ctx.strokeStyle=elapsed<paintUntil?COLORS.wine:COLORS.ink;ctx.lineWidth=5;
      for(let i=0;i<7;i++){ctx.rotate(Math.PI/7);ctx.beginPath();ctx.moveTo(-17,0);ctx.lineTo(17,0);ctx.stroke();}
      ctx.restore();
    }
    if(speech){
      ctx.save();
      ctx.font='700 12px Manrope, sans-serif';
      const width=Math.min(w-24,ctx.measureText(speech.text).width+18);
      const left=Rules.clamp(speech.x-width/2,12,w-width-12);
      ctx.fillStyle=COLORS.light;ctx.fillRect(left,speech.y-22,width,20);
      ctx.strokeStyle=COLORS.ink;ctx.lineWidth=1;ctx.strokeRect(left,speech.y-22,width,20);
      ctx.fillStyle=COLORS.ink;ctx.textBaseline='middle';ctx.textAlign='center';
      ctx.fillText(speech.text,left+width/2,speech.y-12,width-10);
      ctx.restore();
    }
    if(zone===1&&elapsed<paintUntil){ctx.fillStyle=COLORS.red;ctx.font='700 14px Titul, sans-serif';ctx.textAlign='center';ctx.fillText('КРАСКА '+Math.ceil(paintUntil-elapsed)+' с',w/2,h-95);}
    // Direction hint towards nearest missing letter; avoids getting lost in large world.
    const h0=Game.hero;
    const target=letters.filter(l=>!l.taken).sort((a,b)=>Math.hypot(a.x-h0.x,a.y-h0.y)-Math.hypot(b.x-h0.x,b.y-h0.y))[0];
    if(target&&(x(target)<24||x(target)>w-24||y(target)<Game.hudBottom+24||y(target)>h-90)){
      const dx=target.x-h0.x,dy=target.y-h0.y,angle=Math.atan2(dy,dx);
      const px=Rules.clamp(w/2+Math.cos(angle)*Math.min(w,h)*.35,22,w-22),py=Rules.clamp(h/2+Math.sin(angle)*Math.min(w,h)*.35,Game.hudBottom+22,Math.max(Game.hudBottom+22,h-105));
      ctx.save();ctx.translate(px,py);ctx.rotate(angle);ctx.strokeStyle=COLORS.blue;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(12,0);ctx.lineTo(-8,-8);ctx.lineTo(-3,0);ctx.lineTo(-8,8);ctx.closePath();ctx.stroke();ctx.restore();
    }
  };
  refreshChoice();
})();
