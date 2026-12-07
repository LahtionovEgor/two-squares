'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(path.join(__dirname,'..','src',name),'utf8');
const {I,P}=new Function(read('infinity-rules.js')+'\n'+read('infinity-portals.js')+'\nreturn {I:InfinityRules,P:InfinityPortals};')();
const speed=P.speed.create();for(let i=0;i<500;i++){const row=P.speed.rowAt(speed.rowIndex);speed.lane=3-row[0]-row[1];const before=speed.rowIndex;for(let j=0;j<300&&speed.rowIndex===before;j++)P.speed.update(speed,1/60);assert.equal(speed.score,i+1);}
const view={w:390,h:844,top:130,bottom:836,kind:'red'},pr=P.proun.create();for(let level=1;level<=100;level++){const groups=P.proun.composition(level);for(let i=0;i<3;i++){for(let k=0;k<37;k++)P.proun.update(pr,1/60);P.proun.input(pr,'tap',{x:12+366*groups[i].x,y:400},view);P.proun.input(pr,'activate',null,view);for(let j=0;j<300&&(pr.shot||pr.landing);j++)P.proun.update(pr,1/60);assert(pr.hit[i]||pr.level>level);}for(let j=0;j<40;j++)P.proun.update(pr,1/60);assert.equal(pr.level,level+1);}
console.log('500 speed rows, 100 proun levels passed');