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
 function entries(storage){const a=read(storage,KEY,[]),seen=new Set();return Array.isArray(a)?a.filter(x=>{if(!x||!Number.isInteger(x.slot)||x.slot<0||x.slot>=N||!x.state)return false;const k=x.state.portalKey;if(!k)return true;if(seen.has(k))return false;seen.add(k);return true;}):[];}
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
  return {slot,level:slot+1,portalKey:typeof saved.portalKey==='string'?saved.portalKey.slice(0,128):'',editing:saved.editing===true||(!('marks' in saved)&&saved.editing!==false),review:!!saved.review,
   edits:Array.isArray(saved.edits)?saved.edits.filter(a=>Array.isArray(a)&&a.length===5&&a.every(Number.isFinite)).slice(0,48).map(a=>[Math.floor(a[0]),clamp(a[1],0,W),clamp(a[2],0,H),clamp(a[3],.5,3),clamp(Math.floor(a[4]),-1,palette.length-1)]):[],
   shapes:Array.isArray(saved.shapes)?saved.shapes.filter(a=>Array.isArray(a)&&a.length===6&&a.every(Number.isFinite)).slice(0,32).map(a=>[clamp(a[0],0,W),clamp(a[1],0,H),clamp(Math.floor(a[2]),0,6),mod(Math.floor(a[3]),palette.length),clamp(a[4],.5,3),a[5]]):[],
   lines:Array.isArray(saved.lines)?saved.lines.filter(a=>Array.isArray(a)&&a.length===5&&a.every(Number.isFinite)).slice(0,32).map(a=>[clamp(a[0],0,W),clamp(a[1],0,H),clamp(a[2],0,W),clamp(a[3],0,H),mod(Math.floor(a[4]),palette.length)]):[],
   source:validRecord(saved.source)?saved.source:null,prepared:!!saved.prepared,original:!!saved.original,
   wait:0,t:clamp(num(saved.t,0),0,DURATION),x:clamp(num(saved.x,W/2),10,W-10),y:clamp(num(saved.y,H/2),10,H-10),
   tx:clamp(num(saved.tx,W/2),10,W-10),ty:clamp(num(saved.ty,H/2),10,H-10),brush:mod(Math.floor(num(saved.brush,0)),4),
   color:mod(Math.floor(num(saved.color,0)),palette.length),marks:Array.isArray(saved.marks)?saved.marks.slice(0,32).filter(m=>Array.isArray(m)&&m.length===6&&m.every(Number.isFinite)):[],
   pulse:clamp(num(saved.pulse,0),0,1),stamp:clamp(num(saved.stamp,0),0,1),done:!!saved.done,recorded:!!saved.recorded,doneAge:clamp(num(saved.doneAge,0),0,2),captureId:typeof saved.captureId==='string'?saved.captureId.slice(0,80):''};
 }
 function portalKey(portal,seed=0){return portal&&Number.isFinite(portal.x)&&Number.isFinite(portal.y)?String(seed>>>0)+':'+portal.x+','+portal.y:'';}
 function hash(key){let h=2166136261;for(let i=0;i<key.length;i++)h=Math.imul(h^key.charCodeAt(i),16777619);return h>>>0;}
 function draftKey(key){return KEY+'-draft-'+key;}
 function start(storage,portal,seed=0){
  const key=portalKey(portal,seed),old=key&&entries(storage).find(e=>e.state.portalKey===key);
  if(old)return create({...old.state,review:true,done:true,recorded:true});
  const draft=key&&read(storage,draftKey(key),null);
  if(draft?.portalKey===key&&!draft.done)return create(draft);
  // A reload or aborted visit must never change the assigned source once prepared.
  const slot=key?hash(key)%N:nextSlot(storage);loadCatalog(storage);
  return create({slot,portalKey:key,source:catalog[slot]||null,editing:true});
 }
 function checkpoint(storage,s){if(!s?.portalKey||s.done)return true;return write(storage,draftKey(s.portalKey),create(s));}
 function forgetDraft(storage,s){if(s.portalKey)try{storage?.removeItem?.(draftKey(s.portalKey));}catch{}}
 function prepare(s,dt){
  if(s.prepared)return true;
  s.wait+=dt;
  if(!s.source&&catalog[s.slot])s.source=catalog[s.slot];
  const im=image(s.source);
  if(im?.status==='ready'){s.prepared=true;s.original=!s.editing||!!raster(s);if(!s.original)s.source=null;return true;}
  if(im?.status==='failed'||s.wait>=6||(!loading&&!s.source)){
   s.prepared=true;s.original=false;s.source=null;return true;
  }
  return false;
 }
 function mark(s,x,y,angle){if(s.marks.length>=32)s.marks.shift();s.marks.push([x,y,s.brush,s.color,angle,s.t]);}
 function update(s,dt){
  if(s.editing){
   if(s.done||!Number.isFinite(dt)||dt<=0)return;
   dt=Math.min(.25,dt);if(!prepare(s,dt))return;
   if(s.original&&image(s.source)?.status==='loading'&&s.wait<6){s.wait+=dt;return;}
   const g=gestures.get(s);
   if(g)g.age+=dt;
   s.t=Math.min(DURATION,s.t+dt);if(s.t>=DURATION-1e-8){s.t=DURATION;s.done=true;cancel(s);}return;
  }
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
  if(s.editing||s.review){if(s.done||!s.prepared)return;if((a==='tap'||a==='activate')&&p&&v){const q=local(p,v);if(inside(q))tapAt(s,q);}else if(a==='activate')tapAt(s,{x:W/2,y:H/2});return;}
  if(s.done||!s.prepared)return;
  const dirs={left:[-1,0],swipeLeft:[-1,0],right:[1,0],swipeRight:[1,0],up:[0,-1],swipeUp:[0,-1],down:[0,1],swipeDown:[0,1]};
  if(dirs[a]){const d=dirs[a];s.tx=clamp(s.x+d[0]*110,10,W-10);s.ty=clamp(s.y+d[1]*110,10,H-10);s.brush=mod(s.brush+1,4);s.color=mod(s.color+1,palette.length);mark(s,s.x,s.y,Math.atan2(d[1],d[0]));}
  else if(a==='tap'||a==='activate'){if(p&&v){const b=board(v);s.tx=clamp((p.x-b.x)/b.k,10,W-10);s.ty=clamp((p.y-b.y)/b.k,10,H-10);}s.color=mod(s.color+1,palette.length);mark(s,s.tx,s.ty,s.t);s.pulse=1;}
 }
 function move(s,p,v){if(s.editing||s.review){drag(s,p,v);return;}if(!s.prepared||s.done)return;const b=board(v);s.tx=clamp((p.x-b.x)/b.k,10,W-10);s.ty=clamp((p.y-b.y)/b.k,10,H-10);}
 const selections=new WeakMap(),taps=new WeakMap(),gestures=new WeakMap(),rasters=new Map(),vectors=new Map(),replays=new Map();
 function local(p,v){const b=board(v);return {x:(p.x-b.x)/b.k,y:(p.y-b.y)/b.k};}
 function inside(p){return p.x>=0&&p.x<=W&&p.y>=0&&p.y<=H;}
 function vector(slot){
  if(vectors.has(slot))return vectors.get(slot);
  const r=rng((slot+1)*2654435761),style=slot%5,a=[];
  for(let i=0;i<18;i++){const x=r()*W,y=r()*H,angle=style===1?0:r()*TAU,color=Math.floor(r()*palette.length),w=12+r()*100,h=5+r()*65;
   a.push({id:i,x,y,angle,color,w,h,kind:style===2||i%5===0?'circle':style===3?'triangle':'rect'});}
  vectors.set(slot,a);return a;
 }
 function makeCanvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
 // Flat-colour connected components in a fitted raster, not invented semantic object recognition.
 function raster(s){
  if(typeof document==='undefined'||!s.source)return null;const item=image(s.source);
  if(item?.status!=='ready')return null;const key=s.source.id;
  if(rasters.has(key))return rasters.get(key);
  let result=null;
  try{
   const img=item.img,base=makeCanvas(W,H),g=base.getContext('2d',{willReadFrequently:true});
   const k=Math.min(W/img.naturalWidth,H/img.naturalHeight),iw=img.naturalWidth*k,ih=img.naturalHeight*k;
   g.fillStyle='#EFE7D8';g.fillRect(0,0,W,H);g.drawImage(img,(W-iw)/2,(H-ih)/2,iw,ih);
   const cols=80,rows=100,small=makeCanvas(cols,rows),sg=small.getContext('2d',{willReadFrequently:true});
   sg.drawImage(base,0,0,cols,rows);const pixels=sg.getImageData(0,0,cols,rows).data;
   const labels=new Int32Array(cols*rows);labels.fill(-1);const groups=[];
   const rgb=i=>[pixels[4*i],pixels[4*i+1],pixels[4*i+2]];
   const near=(i,ref)=>Math.abs(pixels[4*i]-ref[0])+Math.abs(pixels[4*i+1]-ref[1])+Math.abs(pixels[4*i+2]-ref[2])<84;
   for(let i=0;i<labels.length;i++){if(labels[i]!==-1)continue;const id=groups.length,ref=rgb(i),cells=[i];labels[i]=id;
    let x0=cols,y0=rows,x1=0,y1=0;
    for(let j=0;j<cells.length;j++){const p=cells[j],x=p%cols,y=Math.floor(p/cols);x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
     for(const q of [x>0?p-1:-1,x<cols-1?p+1:-1,y>0?p-cols:-1,y<rows-1?p+cols:-1])if(q>=0&&labels[q]===-1&&near(q,ref)){labels[q]=id;cells.push(q);}}
    groups.push({id,cells,x0,y0,x1,y1,ref});}
   const largest=groups.reduce((a,b)=>a.cells.length>=b.cells.length?a:b),background='rgb('+largest.ref.join(',')+')';
   const regions=groups.filter(q=>q!==largest&&q.cells.length>=5).sort((a,b)=>b.cells.length-a.cells.length).slice(0,96).sort((a,b)=>a.id-b.id).map(q=>{
    const unit=4,x0=q.x0*unit,y0=q.y0*unit,w=(q.x1-q.x0+1)*unit,h=(q.y1-q.y0+1)*unit,mask=makeCanvas(w,h),m=mask.getContext('2d');
    for(const i of q.cells)m.fillRect((i%cols-q.x0)*unit,(Math.floor(i/cols)-q.y0)*unit,unit,unit);
    const cut=makeCanvas(w,h),cg=cut.getContext('2d');cg.drawImage(mask,0,0);cg.globalCompositeOperation='source-in';cg.drawImage(base,-x0,-y0);
    const erase=makeCanvas(w,h),eg=erase.getContext('2d');eg.drawImage(mask,0,0);eg.globalCompositeOperation='source-in';eg.fillStyle=background;eg.fillRect(0,0,w,h);
    return {id:q.id,x:x0+w/2,y:y0+h/2,w,h,x0,y0,mask,cut,erase,tints:new Map()};});
   result={base,regions,labels,cols,rows};
  }catch{/* An unreadable cross-origin raster cannot be segmented. */}
  rasters.set(key,result);if(rasters.size>4)rasters.delete(rasters.keys().next().value);return result;
 }
 function originalElements(s){return s.original?(raster(s)?.regions||[]):vector(s.slot);}
 function editFor(s,o,createNew=false){let e=s.edits.find(a=>a[0]===o.id);if(!e&&createNew&&s.edits.length<48){e=[o.id,o.x,o.y,1,-1];s.edits.push(e);}return e;}
 function hit(s,q){
  for(let i=s.shapes.length-1;i>=0;i--){const a=s.shapes[i],dx=q.x-a[0],dy=q.y-a[1],scale=a[4],angle=a[5],x=(dx*Math.cos(angle)+dy*Math.sin(angle))/scale,y=(-dx*Math.sin(angle)+dy*Math.cos(angle))/scale;
   if(Math.abs(x)<(a[2]===0?10:28)&&Math.abs(y)<(a[2]===1?7:a[2]===0?10:24))return {type:'shape',index:i};}
  const els=originalElements(s),ordered=[...els.filter(o=>!editFor(s,o)),...els.filter(o=>editFor(s,o))];
  for(let i=ordered.length-1;i>=0;i--){const o=ordered[i],e=editFor(s,o),dx=(q.x-(e?.[1]??o.x))/(e?.[3]??1),dy=(q.y-(e?.[2]??o.y))/(e?.[3]??1);
   if(s.original){const r=raster(s),x=o.x+dx,y=o.y+dy;if(x>=o.x0&&x<o.x0+o.w&&y>=o.y0&&y<o.y0+o.h&&r.labels[Math.floor(y/4)*r.cols+Math.floor(x/4)]===o.id)return {type:'original',o};}
   else{const x=dx*Math.cos(o.angle)+dy*Math.sin(o.angle),y=-dx*Math.sin(o.angle)+dy*Math.cos(o.angle);
    if(o.kind==='circle'?Math.hypot(x,y)<=o.w*.48:Math.abs(x)<=o.w/2&&Math.abs(y)<=o.h/2)return {type:'original',o};}}
  return null;
 }
 function targetValues(s,t){return t.type==='shape'?s.shapes[t.index]:editFor(s,t.o,true);}
 function targetPosition(s,t){if(t.type==='shape'){const a=s.shapes[t.index];return [a[0],a[1],a[4]];}const e=editFor(s,t.o);return [e?.[1]??t.o.x,e?.[2]??t.o.y,e?.[3]??1];}
 function resizeTarget(s,t,size){const a=targetValues(s,t);if(a)a[t.type==='shape'?4:3]=clamp(size,.5,3);}
 function moveTarget(s,t,x,y){const a=targetValues(s,t);if(a){const j=t.type==='shape'?0:1;a[j]=clamp(x,0,W);a[j+1]=clamp(y,0,H);}}
 function tapAt(s,q,target=hit(s,q)){
  if(target?.type==='original'){const a=targetValues(s,target);if(a)a[4]=mod((a[4]<0?(target.o.color??s.color):a[4])+1,palette.length);return;}
  if(target?.type==='shape'){const a=s.shapes[target.index];a[2]=mod(a[2]+1,7);a[3]=mod(a[3]+1,palette.length);return;}
  if(s.shapes.length<32){s.color=mod(s.color+1,palette.length);s.shapes.push([q.x,q.y,0,s.color,1,0]);}
 }
 function same(a,b){return !!a&&!!b&&a.type===b.type&&(a.type==='shape'?a.index===b.index:a.o.id===b.o.id);}
 function down(s,p,v){if(!s.editing||!s.prepared||s.done)return;const q=local(p,v);if(!inside(q))return;const target=hit(s,q),selected=selections.get(s),start=selected?targetPosition(s,selected):[q.x,q.y,1];gestures.set(s,{q,target,selected,x:start[0],y:start[1],age:0,drag:false,line:null});}
 function drag(s,p,v){const g=gestures.get(s);if(!g||s.done)return;const q=local(p,v),dx=q.x-g.q.x,dy=q.y-g.q.y;if(Math.hypot(dx,dy)>6)g.drag=true;if(!g.drag)return;taps.delete(s);
  if(g.selected){moveTarget(s,g.selected,g.x+dx,g.y+dy);return;}
  if(!g.line&&s.lines.length<32){s.color=mod(s.color+1,palette.length);g.line=[g.q.x,g.q.y,q.x,q.y,s.color];s.lines.push(g.line);}
  if(g.line){g.line[2]=clamp(q.x,0,W);g.line[3]=clamp(q.y,0,H);}
 }
 function up(s,p,v){const g=gestures.get(s);if(!g)return;drag(s,p,v);gestures.delete(s);if(s.done||g.drag)return;const q=local(p,v);if(!inside(q))return;
  const prev=taps.get(s);if(prev&&s.t-prev.t<=.34&&Math.hypot(q.x-prev.x,q.y-prev.y)<20&&prev.target){
   if(prev.dot&&s.shapes.includes(prev.dot))s.shapes.splice(s.shapes.indexOf(prev.dot),1);
   selections.set(s,prev.target);taps.delete(s);return;
  }
  if(!g.target)selections.delete(s);let dot=null;
  if(s.shapes.length<32){s.color=mod(s.color+1,palette.length);dot=[q.x,q.y,0,s.color,1,0];s.shapes.push(dot);}
  taps.set(s,{t:s.t,x:q.x,y:q.y,target:g.target,dot});
 }
 function cancel(s){if(s){gestures.delete(s);taps.delete(s);selections.delete(s);}}
  function drawVector(ctx,s,o){const e=editFor(s,o);ctx.save();ctx.translate(e?.[1]??o.x,e?.[2]??o.y);ctx.rotate(o.angle);const z=e?.[3]??1;ctx.scale(z,z);ctx.fillStyle=palette[e&&e[4]>=0?e[4]:o.color];if(o.kind==='circle'){ctx.beginPath();ctx.arc(0,0,o.w*.48,0,TAU);ctx.fill();}else if(o.kind==='triangle'){ctx.beginPath();ctx.moveTo(-o.w/2,o.h/2);ctx.lineTo(o.w/2,o.h/2);ctx.lineTo(0,-o.h/2);ctx.closePath();ctx.fill();}else ctx.fillRect(-o.w/2,-o.h/2,o.w,o.h);ctx.restore();}
 function drawShape(ctx,a){const [x,y,kind,c,scale,angle]=a;ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(scale,scale);ctx.fillStyle=ctx.strokeStyle=palette[c];ctx.beginPath();
  if(kind===0||kind===2){ctx.arc(0,0,kind===0?3:18,0,TAU);ctx.fill();}
  else if(kind===1){ctx.lineWidth=3;ctx.moveTo(-23,0);ctx.lineTo(23,0);ctx.stroke();}
  else if(kind===3||kind===4){const w=kind===3?32:48,h=kind===3?32:22;ctx.fillRect(-w/2,-h/2,w,h);}
  else{ctx.moveTo(kind===5?-14:0,-18);if(kind===5)ctx.lineTo(14,-18);ctx.lineTo(24,18);ctx.lineTo(-24,18);ctx.closePath();ctx.fill();}ctx.restore();}
 function drawEditing(ctx,s){if(!s.original){ctx.fillStyle=s.slot%7===0?'#25221F':'#EFE7D8';ctx.fillRect(0,0,W,H);const els=vector(s.slot);for(const o of els.filter(o=>!editFor(s,o)))drawVector(ctx,s,o);for(const o of els.filter(o=>editFor(s,o)))drawVector(ctx,s,o);}
  else{const r=raster(s);if(r){ctx.drawImage(r.base,0,0);for(const e of s.edits){const o=r.regions.find(q=>q.id===e[0]);if(o)ctx.drawImage(o.erase,o.x0,o.y0);}for(const e of s.edits){const o=r.regions.find(q=>q.id===e[0]);if(!o)continue;ctx.save();ctx.translate(e[1],e[2]);ctx.scale(e[3],e[3]);if(e[4]>=0){let tint=o.tints.get(e[4]);if(!tint){tint=makeCanvas(o.w,o.h);const g=tint.getContext('2d');g.drawImage(o.cut,0,0);g.globalCompositeOperation='source-in';g.fillStyle=palette[e[4]];g.fillRect(0,0,o.w,o.h);o.tints.set(e[4],tint);}ctx.drawImage(tint,-o.w/2,-o.h/2);}else ctx.drawImage(o.cut,-o.w/2,-o.h/2);ctx.restore();}}}
  for(const a of s.shapes)drawShape(ctx,a);
  for(const [x,y,x2,y2,c] of s.lines){ctx.strokeStyle=palette[c];ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke();}
  const selected=selections.get(s);if(selected&&!s.done){const [x,y]=targetPosition(s,selected);ctx.strokeStyle='#2354C9';ctx.lineWidth=1;ctx.strokeRect(x-25,y-25,50,50);}
 }
 function replay(s){if(!s.captureId||typeof Image==='undefined')return null;let item=replays.get(s.captureId);if(!item){item={img:null};replays.set(s.captureId,item);if(replays.size>8)replays.delete(replays.keys().next().value);savedImage(s.captureId).then(blob=>{if(!blob)return;const url=URL.createObjectURL(blob),im=new Image();im.onload=()=>{item.img=im;URL.revokeObjectURL(url);};im.onerror=()=>URL.revokeObjectURL(url);im.src=url;});}return item.img;}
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
  if(s.review){const im=replay(s);if(im){ctx.drawImage(im,0,0,W,H);return;}}
  if(s.editing){drawEditing(ctx,s);return;}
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
  picture(ctx,s,s.t);if(!s.editing&&s.prepared&&!s.done){ctx.fillStyle=v.kind==='black'?'#171513':'#D2241B';ctx.strokeStyle='#FBFAF3';ctx.lineWidth=1.5;ctx.fillRect(s.x-10,s.y-10,20,20);ctx.strokeRect(s.x-10,s.y-10,20,20);}
  ctx.restore();
  ctx.fillStyle='#171513';ctx.font='bold 11px sans-serif';ctx.textAlign='center';ctx.fillText(s.review?'Твоя картина · коснись для выхода':s.prepared?label(s):'Подготовка картины…',v.w/2,Math.min(v.bottom-5,b.y+H*b.k+19),Math.max(1,v.w-16));
 }
 let dbPromise=null;
 function db(){if(typeof indexedDB==='undefined')return Promise.resolve(null);if(!dbPromise)dbPromise=new Promise(resolve=>{try{const q=indexedDB.open(KEY+'-images',1);q.onupgradeneeded=()=>q.result.createObjectStore('pictures');q.onsuccess=()=>resolve(q.result);q.onerror=q.onblocked=()=>resolve(null);}catch{resolve(null);}});return dbPromise;}
 function snapshot(s,removed){if(typeof document==='undefined'||!s.captureId)return;try{const c=document.createElement('canvas');c.width=W*2;c.height=H*2;const g=c.getContext('2d');g.scale(2,2);picture(g,s,s.t);c.toBlob(blob=>{if(!blob)return;db().then(d=>{if(!d)return;try{const tx=d.transaction('pictures','readwrite'),os=tx.objectStore('pictures');os.put(blob,s.captureId);for(const id of removed)if(id)os.delete(id);}catch{}});},'image/jpeg',.88);}catch{/* CORS or storage refusal: the vector recipe remains saved. */}}
 function savedImage(id){return db().then(d=>new Promise(resolve=>{if(!d||!id){resolve(null);return;}try{const q=d.transaction('pictures','readonly').objectStore('pictures').get(id);q.onsuccess=()=>resolve(q.result||null);q.onerror=()=>resolve(null);}catch{resolve(null);}}));}
 function record(storage,s){
  if(!s.done)return false;
  const a=entries(storage);if(s.recorded)return true;if(s.portalKey&&a.some(e=>e.state.portalKey===s.portalKey)){s.recorded=true;forgetDraft(storage,s);return true;}if(!s.captureId)s.captureId=Date.now().toString(36)+'-'+s.slot+'-'+a.length;const state=create(s);state.recorded=true;
  const last=a[a.length-1];if(last&&last.slot===s.slot&&JSON.stringify(last.state)===JSON.stringify(state)){s.recorded=true;return true;}
  a.push({slot:s.slot,state});if(!write(storage,KEY,a))return false;s.recorded=true;forgetDraft(storage,s);snapshot(state,[]);return true;
 }
 function gallery(entry,ctx,w,h,stillCurrent){const s=create(entry.state),k=Math.min(w/W,h/H),x=(w-W*k)/2,y=(h-H*k)/2;ctx.save();ctx.translate(x,y);ctx.scale(k,k);ctx.beginPath();ctx.rect(0,0,W,H);ctx.clip();picture(ctx,s,s.t);ctx.restore();if(stillCurrent&&s.captureId&&typeof Image!=='undefined')savedImage(s.captureId).then(blob=>{if(!blob||!stillCurrent())return;const url=URL.createObjectURL(blob),im=new Image();im.onload=()=>{if(stillCurrent())ctx.drawImage(im,x,y,W*k,H*k);URL.revokeObjectURL(url);};im.onerror=()=>URL.revokeObjectURL(url);im.src=url;});}
 function label(s){return s.original&&s.source?s.source.artist+' · '+s.source.title+' · '+s.source.date:'Авторская игровая композиция №'+(s.slot+1)+' (не оригинал художника)';}
 function worldPicture(state,ctx,x,y){ctx.save();ctx.translate(x-44,y-55);ctx.scale(88/W,110/H);ctx.beginPath();ctx.rect(0,0,W,H);ctx.clip();const im=replay(state);if(im)ctx.drawImage(im,0,0,W,H);else picture(ctx,state,state.t);ctx.restore();ctx.strokeStyle='#928B80';ctx.lineWidth=1;ctx.strokeRect(x-44,y-55,88,110);}
 function count(){return catalog.length;}
 return {N,DURATION,KEY,loadCatalog,entries,nextSlot,start,portalKey,checkpoint,create,update,input,move,down,up,cancel,render,record,gallery,label,count,worldPicture};
})();
if(typeof module!=='undefined')module.exports=LivingArt;
if(typeof InfinityPortals!=='undefined')InfinityPortals.artwork={create:LivingArt.create,update:LivingArt.update,input:LivingArt.input,draw:LivingArt.render,level:s=>s.level};
