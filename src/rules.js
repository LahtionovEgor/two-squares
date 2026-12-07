'use strict';
const Rules = (function makeRules(){
 const zones=[{id:0,name:"БЕЛОЕ",goal:100,letters:"БЕЛОЕ",required:5},{id:1,name:"ЧЁРНОЕ ТРЕВОЖНОЕ",goal:100,letters:"КРАСКА",required:4}];
 const ready=(id,taken,letters)=>zones[id]!==undefined&&taken>=zones[id].goal&&letters>=zones[id].required;
 const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
 const hit=(a,b,r)=>Math.hypot(a.x-b.x,a.y-b.y)<r;
 const paint=(time,until)=>Math.max(0,until-time);
 const zoneIds=[0,1,2,4,5,6,7];
 const rewardIds=zoneIds.slice(1,-1);
 const buildingCount=rewardIds.length;
 const requiredBuildings=id=>id===7?buildingCount:id>=4?2:0;
 const available=(id,count,visited=false)=>zoneIds.includes(id)&&(visited||count>=requiredBuildings(id));
 const readBuildings=ids=>Array.isArray(ids)
   ? [...new Set(ids.filter(id=>rewardIds.includes(id)))]
   : [];
 return {zones,ready,clamp,hit,paint,zoneIds,rewardIds,buildingCount,requiredBuildings,available,readBuildings};
})();
if(typeof module !== 'undefined') module.exports = Rules;
