'use strict';
const Rules = (function makeRules(){
 const zones=[{id:0,name:"БЕЛОЕ",goal:100,letters:"БЕЛОЕ",required:5},{id:1,name:"ЧЁРНОЕ ТРЕВОЖНОЕ",goal:100,letters:"КРАСКА",required:4}];
 const ready=(id,taken,letters)=>zones[id]!==undefined&&taken>=zones[id].goal&&letters>=zones[id].required;
 const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
 const hit=(a,b,r)=>Math.hypot(a.x-b.x,a.y-b.y)<r;
 const paint=(time,until)=>Math.max(0,until-time);
 return {zones,ready,clamp,hit,paint};
})();
if(typeof module !== 'undefined') module.exports = Rules;
