/* Viewport-scaled natural comet field with staggered launches and overlap control */
(() => {
  "use strict";
  const cfg=window.OOCWallpaper?.config;
  class Sequence {
    constructor(renderer){this.renderer=renderer;this.timer=0;this.token=0;this.active=false;this.disposed=false;this.cometCount=0;}
    getCount(){
      const area=Math.max(1,window.innerWidth)*Math.max(1,window.innerHeight);
      return Math.max(cfg.minComets,Math.min(cfg.maxComets,Math.round(area/cfg.cometAreaPerUnit)));
    }
    schedule(delay){
      window.clearTimeout(this.timer);
      if(this.disposed)return;
      const token=++this.token;
      this.timer=window.setTimeout(()=>{
        if(this.disposed||token!==this.token)return;
        this.play();
      },delay);
    }
    play(){
      if(this.disposed||this.active||!this.renderer)return;
      this.active=true;
      const count=this.getCount();
      this.cometCount=count;
      for(let i=0;i<count;i++){
        this.renderer.addConstellation(i*cfg.cometStagger,i,count);
      }
      const token=this.token;
      const cycleDuration=(count-1)*cfg.cometStagger+cfg.constellationDuration;
      this.timer=window.setTimeout(()=>{
        if(this.disposed||token!==this.token)return;
        this.active=false;
        this.schedule(cfg.constellationIntervalMin+Math.random()*(cfg.constellationIntervalMax-cfg.constellationIntervalMin));
      },cycleDuration);
    }
    cancel(){
      ++this.token;window.clearTimeout(this.timer);this.timer=0;this.active=false;this.cometCount=0;
      this.renderer?.clear();
    }
    dispose(){this.cancel();this.disposed=true;}
  }
  window.OOCWallpaper.Sequence=Sequence;
})();