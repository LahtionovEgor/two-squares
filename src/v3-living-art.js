'use strict';
// A 100-slot collection of playable paintings. Museum records and generated substitutes
// are intentionally distinguishable. Save the source and every transformation, not a score.
const LivingArt = (() => {
 const N=100,DURATION=10,W=320,H=400,TAU=Math.PI*2,KEY='two-squares-living-art-v1',CAT=KEY+'-catalog';
 const palette=['#D2241B','#2354C9','#E5B928','#171513','#EAE3D5','#39845D','#77151D'];
 const artists=['Wassily Kandinsky','Piet Mondrian','Paul Klee','Kazimir Malevich','Lyonel Feininger','Robert Delaunay','Sonia Delaunay','Fernand Léger','Juan Gris','Georges Braque','Pablo Picasso','Henri Matisse','František Kupka','Gino Severini','Giacomo Balla','Umberto Boccioni','Arthur Dove','Marsden Hartley','Stanton Macdonald-Wright','Morgan Russell','Francis Picabia','Albert Gleizes','Jean Metzinger','Max Weber','Charles Demuth','Charles Sheeler'];
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),num=(v,d)=>Number.isFinite(v)?v:d;
 const mod=(a,b)=>((a%b)+b)%b;
 const rng=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 let catalog=[],loading=null;const images=new Map();
 function read(storage,key,def){try{return JSON.parse(storage?.getItem(key)||'null')??def;}catch{return def;}}
 function write(storage,key,value){try{if(!storage)return false;storage.setItem(key,JSON.stringify(value));return true;}catch{return false;}}
 function validRecord(a){return a&&Number.isInteger(a.id)&&a.id>0&&typeof a.title==='string'&&typeof a.artist==='string'&&typeof a.image==='string'&&/^https:\/\/www\.artic\.edu\/iiif\/2\/[a-f0-9-]+\/full\/843,\/0\/default\.jpg$/i.test(a.image);}
 async function loadCatalog(storage,fetcher=typeof fetch==='function'?fetch:null){
  if(loading)return loading;
  const old=read(storage,CAT,[]);if(Array.isArray(old))catalog=old.filter(validRecord).slice(0,N);
  if(catalog.length===N||!fetcher)return catalog;
  loading=(async()=>{
   const all=new Map(catalog.map(a=>[a.id,a]));
   // Artist names are constrained again locally; unrelated search results are excluded.
   const norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
   for(let i=0;i<artists.length&&all.size<N;i+=4){
    const batches=await Promise.all(artists.slice(i,i+4).map(async artist=>{
     try{
      const q=new URLSearchParams({q:artist,limit:'100',fields:'id,title,artist_title,date_display,artwork_type_title,image_id,is_public_domain'});
      q.set('query[term][is_public_domain]','true');
      const controller=typeof AbortController==='function'?new AbortController():null;
      const timer=controller?setTimeout(()=>controller.abort(),6000):null;
      try{
       const res=await fetcher('https://api.artic.edu/api/v1/artworks/search?'+q,{signal:controller?.signal});
       if(!res.ok)return [];
       const data=(await res.json()).data||[];
       return data.filter(a=>a.is_public_domain===true&&a.image_id&&a.artwork_type_title==='Painting'&&norm(a.artist_title).includes(norm(artist)))
        .map(a=>({id:a.id,title:a.title,artist:a.artist_title,date:a.date_display||'',image:'https://www.artic.edu/iiif/2/'+a.image_id+'/full/843,/0/default.jpg',source:'https://www.artic.edu/artworks/'+a.id})).filter(validRecord);
      }finally{if(timer!==null)clearTimeout(timer);}
     }catch{return [];}
    }));
    // Round-robin across artists, rather than filling the collection with one painter.
    for(let j=0;j<100&&all.size<N;j++)for(const batch of batches)if(batch[j]&&all.size<N)all.set(batch[j].id,batch[j]);
    catalog=[...all.values()].slice(0,N);write(storage,CAT,catalog);
   }
   return catalog;
  })().finally(()=>{loading=null;});
  return loading;
 }
 function entries(storage){const a=read(storage,KEY,[]);return Array.isArray(a)?a.filter(x=>x&&Number.isInteger(x.slot)&&x.slot>=0&&x.slot<N&&x.state).slice(-200):[];}
 function nextSlot(storage){const a=entries(storage),used=new Set(a.map(x=>x.slot)),originals=new Set(a.filter(x=>x.state.original).map(x=>x.state.source?.id));for(let i=0;i<catalog.length;i++)if(!originals.has(catalog[i].id)&&!used.has(i))return i;for(let i=0;i<N;i++)if(!used.has(i))return i;for(let i=0;i<catalog.length;i++)if(!originals.has(catalog[i].id))return i;return mod((a[a.length-1]?.slot??-1)+1,N);}
 function image(a){
  if(!a||typeof Image==='undefined')return null;
  if(!images.has(a.id)){
   const item={img:null,status:'loading'};const request=cors=>{const img=new Image();item.img=img;img.decoding='async';img.referrerPolicy='no-referrer';if(cors)img.crossOrigin='anonymous';img.onload=()=>item.status='ready';img.onerror=()=>cors?request(false):item.status='failed';img.src=a.image;};request(true);images.set(a.id,item);
   if(images.size>12)images.delete(images.keys().next().value);
  }
  return images.get(a.id);
 }
 function create(saved={}){
  const slot=clamp(Math.floor(num(saved.slot,0)),0,N-1);
  return {slot,level:slot+1,source:validRecord(saved.source)?saved.source:null,prepared:!!saved.prepared,original:!!saved.original,
   wait:0,t:clamp(num(saved.t,0),0,DURATION),x:clamp(num(saved.x,W/2),10,W-10),y:clamp(num(saved.y,H/2),10,H-10),
   tx:clamp(num(saved.tx,W/2),10,W-10),ty:clamp(num(saved.ty,H/2),10,H-10),brush:mod(Math.floor(num(saved.brush,0)),4),
   color:mod(Math.floor(num(saved.color,0)),palette.length),marks:Array.isArray(saved.marks)?saved.marks.slice(0,32).filter(m=>Array.isArray(m)&&m.length===6&&m.every(Number.isFinite)):[],
   pulse:clamp(num(saved.pulse,0),0,1),stamp:clamp(num(saved.stamp,0),0,1),done:!!saved.done,recorded:!!saved.recorded,doneAge:clamp(num(saved.doneAge,0),0,2),captureId:typeof saved.captureId==='string'?saved.captureId.slice(0,80):''};
 }
 function start(storage){const slot=nextSlot(storage);loadCatalog(storage);return create({slot,source:catalog[slot]||null});}
 function prepare(s,dt){
  if(s.prepared)return true;
  s.wait+=dt;
  if(!s.source&&catalog[s.slot])s.source=catalog[s.slot];
  const im=image(s.source);
  if(im?.status==='ready'){s.prepared=true;s.original=true;return true;}
  if(im?.status==='failed'||s.wait>=6||(!loading&&!s.source)){
   s.prepared=true;s.original=false;s.source=null;return true;
  }
  return false;
 }
 function mark(s,x,y,angle){if(s.marks.length>=32)s.marks.shift();s.marks.push([x,y,s.brush,s.color,angle,s.t]);}
 function update(s,dt){
  if(s.done||!Number.isFinite(dt)||dt<=0)return;
  dt=Math.min(.25,dt);
  if(!prepare(s,dt))return;
  s.t=Math.min(DURATION,s.t+dt);
  const dx=s.tx-s.x,dy=s.ty-s.y,d=Math.hypot(dx,dy),step=Math.min(d,210*dt);
  if(d>.5){s.x+=dx/d*step;s.y+=dy/d*step;s.stamp+=step/32;if(s.stamp>=1){s.stamp=0;mark(s,s.x,s.y,Math.atan2(dy,dx));}}
  s.pulse=Math.max(0,s.pulse-dt);
  if(s.t>=DURATION-1e-8){s.t=DURATION;s.done=true;}
 }
 function board(v){const k=Math.max(.01,Math.min((v.w-12)/W,(v.bottom-v.top-40)/H));return {k,x:(v.w-W*k)/2,y:v.top+(v.bottom-v.top-30-H*k)/2};}
 function input(s,a,p,v){
  if(s.done||!s.prepared)return;
  const dirs={left:[-1,0],swipeLeft:[-1,0],right:[1,0],swipeRight:[1,0],up:[0,-1],swipeUp:[0,-1],down:[0,1],swipeDown:[0,1]};
  if(dirs[a]){const d=dirs[a];s.tx=clamp(s.x+d[0]*110,10,W-10);s.ty=clamp(s.y+d[1]*110,10,H-10);s.brush=mod(s.brush+1,4);s.color=mod(s.color+1,palette.length);mark(s,s.x,s.y,Math.atan2(d[1],d[0]));}
  else if(a==='tap'||a==='activate'){if(p&&v){const b=board(v);s.tx=clamp((p.x-b.x)/b.k,10,W-10);s.ty=clamp((p.y-b.y)/b.k,10,H-10);}s.color=mod(s.color+1,palette.length);mark(s,s.tx,s.ty,s.t);s.pulse=1;}
 }
 function move(s,p,v){if(!s.prepared||s.done)return;const b=board(v);s.tx=clamp((p.x-b.x)/b.k,10,W-10);s.ty=clamp((p.y-b.y)/b.k,10,H-10);}
 function fallback(ctx,slot){const r=rng((slot+1)*2654435761),style=slot%5;
  ctx.fillStyle=slot%7===0?'#25221F':'#EFE7D8';ctx.fillRect(0,0,W,H);
  for(let i=0;i<18;i++){ctx.save();ctx.translate(r()*W,r()*H);ctx.rotate(style===1?0:r()*TAU);ctx.fillStyle=palette[Math.floor(r()*palette.length)];const a=12+r()*100,b=5+r()*65;
   if(style===2||i%5===0){ctx.beginPath();ctx.arc(0,0,a*.48,0,TAU);ctx.fill();}
   else if(style===3){ctx.beginPath();ctx.moveTo(-a/2,b/2);ctx.lineTo(a/2,b/2);ctx.lineTo(0,-b/2);ctx.closePath();ctx.fill();}
   else ctx.fillRect(-a/2,-b/2,a,b);ctx.restore();}
 }
 function picture(ctx,s,time){
  ctx.fillStyle='#EFE7D8';ctx.fillRect(0,0,W,H);
  const im=s.original&&image(s.source),ready=im?.status==='ready';
  if(ready){const img=im.img,k=Math.min(W/img.naturalWidth,H/img.naturalHeight),iw=img.naturalWidth*k,ih=img.naturalHeight*k;ctx.drawImage(img,(W-iw)/2,(H-ih)/2,iw,ih);}
  else if(!s.original)fallback(ctx,s.slot);
  else {ctx.fillStyle='#171513';ctx.font='12px sans-serif';ctx.textAlign='center';ctx.fillText('Репродукция загружается / недоступна',W/2,H/2);}
  // Each mark transforms a local area: colour overlay, angular line, moving shape,
  // or displaced tile of the original painting. The whole composition remains visible.
  for(const [x,y,kind,c,angle,at] of s.marks){
   const motion=kind===2?Math.sin((time-at)*3+angle)*12:0;ctx.save();ctx.translate(x+motion,y+motion*.35);ctx.rotate(angle+(kind===2?Math.sin((time-at)*2)*.4:0));ctx.fillStyle=ctx.strokeStyle=palette[mod(c,palette.length)];
   if(kind===0){ctx.globalAlpha=.46;ctx.fillRect(-23,-23,46,46);}
   else if(kind===1){ctx.lineWidth=3+c%3;ctx.beginPath();ctx.moveTo(-32,-12);ctx.lineTo(26,12);ctx.stroke();}
   else if(kind===2||kind===3){
    // Reposition a patch of the actual image, not just a foreground decoration.
    if(ready){const img=im.img,k=Math.min(W/img.naturalWidth,H/img.naturalHeight),ix=(W-img.naturalWidth*k)/2,iy=(H-img.naturalHeight*k)/2;
      const sx=clamp((x-ix-20)/k,0,Math.max(0,img.naturalWidth-40/k)),sy=clamp((y-iy-20)/k,0,Math.max(0,img.naturalHeight-40/k));
      const sw=Math.min(img.naturalWidth-sx,40/k),sh=Math.min(img.naturalHeight-sy,40/k);
      if(sw>0&&sh>0){ctx.globalAlpha=.94;ctx.drawImage(img,sx,sy,sw,sh,-24,-24,48,48);}
    }else{ctx.globalAlpha=.83;ctx.beginPath();ctx.moveTo(-17,15);ctx.lineTo(20,15);ctx.lineTo(0,-22);ctx.closePath();ctx.fill();}
    ctx.globalAlpha=.8;ctx.lineWidth=2;ctx.strokeRect(-24,-24,48,48);
   }
   ctx.restore();
  }
 }
 function render(s,ctx,v){
  ctx.fillStyle='#EAE3D5';ctx.fillRect(0,0,v.w,v.h);const b=board(v);
  ctx.save();ctx.translate(b.x,b.y);ctx.scale(b.k,b.k);ctx.beginPath();ctx.rect(0,0,W,H);ctx.clip();
  picture(ctx,s,s.t);if(s.prepared&&!s.done){ctx.fillStyle=v.kind==='black'?'#171513':'#D2241B';ctx.strokeStyle='#FBFAF3';ctx.lineWidth=1.5;ctx.fillRect(s.x-10,s.y-10,20,20);ctx.strokeRect(s.x-10,s.y-10,20,20);}
  ctx.restore();
  ctx.fillStyle='#171513';ctx.font='bold 11px sans-serif';ctx.textAlign='center';ctx.fillText(s.prepared?label(s):'Подготовка картины…',v.w/2,Math.min(v.bottom-5,b.y+H*b.k+19),Math.max(1,v.w-16));
 }
 let dbPromise=null;
 function db(){if(typeof indexedDB==='undefined')return Promise.resolve(null);if(!dbPromise)dbPromise=new Promise(resolve=>{try{const q=indexedDB.open(KEY+'-images',1);q.onupgradeneeded=()=>q.result.createObjectStore('pictures');q.onsuccess=()=>resolve(q.result);q.onerror=q.onblocked=()=>resolve(null);}catch{resolve(null);}});return dbPromise;}
 function snapshot(s,removed){if(typeof document==='undefined'||!s.captureId)return;try{const c=document.createElement('canvas');c.width=W*2;c.height=H*2;const g=c.getContext('2d');g.scale(2,2);picture(g,s,s.t);c.toBlob(blob=>{if(!blob)return;db().then(d=>{if(!d)return;try{const tx=d.transaction('pictures','readwrite'),os=tx.objectStore('pictures');os.put(blob,s.captureId);for(const id of removed)if(id)os.delete(id);}catch{}});},'image/jpeg',.88);}catch{/* CORS or storage refusal: the vector recipe remains saved. */}}
 function savedImage(id){return db().then(d=>new Promise(resolve=>{if(!d||!id){resolve(null);return;}try{const q=d.transaction('pictures','readonly').objectStore('pictures').get(id);q.onsuccess=()=>resolve(q.result||null);q.onerror=()=>resolve(null);}catch{resolve(null);}}));}
 function record(storage,s){
  if(!s.done)return false;
  const a=entries(storage);if(s.recorded)return true;if(!s.captureId)s.captureId=Date.now().toString(36)+'-'+s.slot+'-'+a.length;const state=create(s);state.recorded=true;
  const last=a[a.length-1];if(last&&last.slot===s.slot&&JSON.stringify(last.state)===JSON.stringify(state)){s.recorded=true;return true;}
  a.push({slot:s.slot,state});if(!write(storage,KEY,a.slice(-200)))return false;s.recorded=true;snapshot(state,a.slice(0,Math.max(0,a.length-200)).map(x=>x.state.captureId));return true;
 }
 function gallery(entry,ctx,w,h,stillCurrent){const s=create(entry.state),k=Math.min(w/W,h/H),x=(w-W*k)/2,y=(h-H*k)/2;ctx.save();ctx.translate(x,y);ctx.scale(k,k);ctx.beginPath();ctx.rect(0,0,W,H);ctx.clip();picture(ctx,s,s.t);ctx.restore();if(stillCurrent&&s.captureId&&typeof Image!=='undefined')savedImage(s.captureId).then(blob=>{if(!blob||!stillCurrent())return;const url=URL.createObjectURL(blob),im=new Image();im.onload=()=>{if(stillCurrent())ctx.drawImage(im,x,y,W*k,H*k);URL.revokeObjectURL(url);};im.onerror=()=>URL.revokeObjectURL(url);im.src=url;});}
 function label(s){return s.original&&s.source?s.source.artist+' · '+s.source.title+' · '+s.source.date:'Авторская игровая композиция №'+(s.slot+1)+' (не оригинал художника)';}
 function count(){return catalog.length;}
 return {N,DURATION,KEY,loadCatalog,entries,nextSlot,start,create,update,input,move,render,record,gallery,label,count};
})();
if(typeof module!=='undefined')module.exports=LivingArt;
if(typeof InfinityPortals!=='undefined')InfinityPortals.artwork={create:LivingArt.create,update:LivingArt.update,input:LivingArt.input,draw:LivingArt.render,level:s=>s.level};
