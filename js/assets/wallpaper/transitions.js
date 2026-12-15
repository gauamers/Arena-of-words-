/* Adaptive launch sequence: 2–60 comets, completed within eight seconds. */
(() => {
"use strict";
const cfg=window.OOCWallpaper?.config;if(!cfg)return;
class Sequence{
constructor(renderer){this.renderer=renderer;this.timer=0;this.token=0;this.active=false;this.disposed=false;this.cometCount=0;}
getCount(){
 const area=Math.max(1,this.renderer.width)*Math.max(1,this.renderer.height);
 return Math.max(cfg.minComets,Math.min(cfg.maxComets,Math.round(area/cfg.cometAreaPerUnit)));
}
schedule(delay){
 clearTimeout(this.timer);if(this.disposed)return;
 const token=++this.token;
 this.timer=setTimeout(()=>{if(!this.disposed&&token===this.token)this.play();},delay);
}
play(){
 if(this.disposed||this.active||!this.renderer)return;
 this.active=true;
 const count=this.getCount();this.cometCount=count;
 const launchWindow=Math.min(cfg.cometLaunchWindow,5200);
 let latestEnd=0;
 for(let i=0;i<count;i++){
  const progress=count<=1?0:i/(count-1);
  const jitter=(Math.random()-.5)*Math.min(45,launchWindow/Math.max(1,count));
  const delay=Math.max(0,Math.min(launchWindow,progress*launchWindow+jitter));
  const result=this.renderer.addConstellation(delay,i,count);
  if(result)latestEnd=Math.max(latestEnd,result.delay+result.duration);
 }
 const token=this.token;
 this.timer=setTimeout(()=>{
  if(this.disposed||token!==this.token)return;
  this.active=false;
  this.schedule(cfg.constellationIntervalMin+Math.random()*(cfg.constellationIntervalMax-cfg.constellationIntervalMin));
 },Math.min(8000,Math.max(1000,latestEnd+180)));
}
cancel(){++this.token;clearTimeout(this.timer);this.timer=0;this.active=false;this.cometCount=0;this.renderer?.clear();}
dispose(){this.cancel();this.disposed=true;}
}
window.OOCWallpaper.Sequence=Sequence;
})();
