/* Dense comet burst scheduler. Area uses physical canvas pixels, independent of page zoom. */
(() => {
"use strict";
const cfg=window.OOCWallpaper?.config;if(!cfg)return;
class Sequence{
constructor(renderer){this.renderer=renderer;this.timer=0;this.token=0;this.active=false;this.disposed=false;this.cometCount=0;}
getCount(){const area=Math.max(1,this.renderer.physicalWidth)*Math.max(1,this.renderer.physicalHeight);return Math.max(cfg.minComets,Math.min(cfg.maxComets,Math.round(area/cfg.cometAreaPerUnit)));}
schedule(delay){clearTimeout(this.timer);if(this.disposed)return;const token=++this.token;this.timer=setTimeout(()=>{if(!this.disposed&&token===this.token)this.play();},delay);}
play(){if(this.disposed||this.active||!this.renderer)return;this.active=true;const count=this.getCount();this.cometCount=count;let latestEnd=0;for(let i=0;i<count;i++){const progress=count===1?0:i/(count-1),delay=Math.max(0,Math.min(cfg.cometBurstDuration,progress*cfg.cometBurstDuration+(Math.random()-.5)*24)),result=this.renderer.addConstellation(delay,i,count);if(result)latestEnd=Math.max(latestEnd,result.delay+result.duration);}const cycleDuration=Math.min(9900,Math.max(cfg.cometBurstDuration+80,latestEnd+100)),token=this.token;this.timer=setTimeout(()=>{if(this.disposed||token!==this.token)return;this.active=false;this.schedule(cfg.constellationIntervalMin+Math.random()*(cfg.constellationIntervalMax-cfg.constellationIntervalMin));},cycleDuration);}
cancel(){++this.token;clearTimeout(this.timer);this.timer=0;this.active=false;this.cometCount=0;this.renderer?.clear();}
dispose(){this.cancel();this.disposed=true;}
}
window.OOCWallpaper.Sequence=Sequence;
})();