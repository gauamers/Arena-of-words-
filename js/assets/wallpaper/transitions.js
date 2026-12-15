/* Spaced launch scheduler: count follows available CSS viewport area. */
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
 const ratio=(count-cfg.minComets)/Math.max(1,cfg.maxComets-cfg.minComets);
 const gap=cfg.maxCometGap-ratio*(cfg.maxCometGap-cfg.minCometGap);
 let latestEnd=0;
 for(let i=0;i<count;i++){
  const delay=i===0?0:i*gap*(.9+Math.random()*.2);
  const result=this.renderer.addConstellation(delay,i,count);
  if(result)latestEnd=Math.max(latestEnd,result.delay+result.duration);
 }
 const token=this.token;
 this.timer=setTimeout(()=>{
  if(this.disposed||token!==this.token)return;
  this.active=false;
  this.schedule(cfg.constellationIntervalMin+Math.random()*(cfg.constellationIntervalMax-cfg.constellationIntervalMin));
 },Math.max(1000,latestEnd+180));
}
cancel(){++this.token;clearTimeout(this.timer);this.timer=0;this.active=false;this.cometCount=0;this.renderer?.clear();}
dispose(){this.cancel();this.disposed=true;}
}
window.OOCWallpaper.Sequence=Sequence;
})();
