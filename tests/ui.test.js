'use strict';
const fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
function smoke(scripts,j,h){
 const ok=(v,m)=>{if(!v)throw Error(m)}, ids=[...h.matchAll(/id="([^"]+)"/g)].map(x=>x[1]);ok(new Set(ids).size===ids.length,'unique ids');for(const m of j.matchAll(/\$\('([^']+)'\)/g))ok(ids.includes(m[1]),'DOM '+m[1]);
 const noop=()=>{},ctx=new Proxy({measureText:t=>({width:t.length*7}),createLinearGradient:()=>({addColorStop:noop}),createPattern:()=>({})},{get:(t,k)=>k in t?t[k]:noop});let listeners={},raf=null,time=0;
 function element(id){return {id,hidden:false,textContent:'',style:{},classList:{toggle:noop},children:Array.from({length:10},()=>({classList:{toggle:noop}})),setAttribute:noop,getBoundingClientRect:()=>({width:390,height:844,left:0,top:0,bottom:112}),getContext:()=>ctx,addEventListener:(e,fn)=>listeners[id+e]=fn,setPointerCapture:noop,click(){this.onclick?.()}}}
 const els=Object.fromEntries(ids.map(id=>[id,element(id)])),doc={hidden:false,documentElement:{style:{setProperty:noop}},getElementById:id=>els[id],createElement:()=>element('temp'),addEventListener:(e,f)=>listeners[e]=f},win={devicePixelRatio:2,matchMedia:()=>({matches:false}),addEventListener:(e,f)=>listeners[e]=f};
 const legacy=JSON.stringify({world:{x:768,y:768,kind:'red',total:44,energy:4,record:{speed:21,proun:2},gallery:[1,2]},mode:'world'}),mem={'two-squares-infinity-v2':legacy};const storage={getItem:k=>mem[k]??null,setItem:(k,v)=>mem[k]=v};
 new Function('window','document','localStorage','requestAnimationFrame','cancelAnimationFrame','performance',scripts.join('\n'))(win,doc,storage,fn=>{raf=fn;return 1},noop,{now:()=>time});
 function tick(n=1){for(let i=0;i<n;i++){time+=16.7;const f=raf;raf=null;f(time);}}
 tick();ok(els.play.textContent==='Продолжить','migration menu');els.settingsOpen.click();ok(!els.settings.hidden,'settings');els.music.click();els.settingsBack.click();els.play.click();ok(!els.hud.hidden,'start');ok(els.value.textContent==='44','migrated score');
 const tap=()=>{listeners.scenepointerdown({pointerId:1,clientX:160,clientY:430});listeners.scenepointerup({pointerId:1,clientX:160,clientY:430});};tap();tick(8);tap();ok(els.chooseBlack!==undefined,'choice DOM');
 listeners.keydown({code:'ArrowRight',preventDefault:noop,target:{}});tick(100);listeners.keyup({code:'ArrowRight'});els.pauseBtn.click();ok(!els.pause.hidden,'pause');ok(!els.exit&&!els.how&&!els.statsOpen,'removed HUD/menu buttons');els.galleryOpen.click();ok(!els.gallery.hidden&&els.galleryLabel.textContent.includes('Композиция'),'gallery');els.galleryBack.click();ok(!els.pause.hidden,'gallery returns to pause');els.resume.click();tick(10);els.pauseBtn.click();els.toMenu.click();const saved=JSON.parse(mem['two-squares-infinity-v3']);ok(saved.world.kind==='black','double tap');ok(saved.world.total>=44&&saved.schemaVersion===3,'save');ok(mem['two-squares-infinity-v2']===legacy,'legacy untouched');ok(!els.menu.hidden,'return menu');
 return 'UI smoke / migration / double tap / settings / direct gallery / save passed';
}
const html=read('index.html');
const scripts=[...html.matchAll(/<script src="(src\/[^"?]+)(?:\?[^"]*)?"/g)].map(match=>read(match[1]));
console.log(smoke(scripts,read('src/infinity.js'),html));
