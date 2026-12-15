/* Sequenced ambient events with cancellation and overlap protection */
(() => {
  "use strict";
  const cfg=window.OOCWallpaper?.config;
  class Sequence {
    constructor(renderer){this.renderer=renderer;this.timer=0;this.token=0;this.active=false;this.disposed=false;}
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
      for(let i=0;i<cfg.maxConstellations;i++)this.renderer.addConstellation(i*cfg.groupStagger,i);
      const token=this.token;
      this.timer=window.setTimeout(()=>{
        if(this.disposed||token!==this.token)return;
        this.active=false;
        this.schedule(cfg.constellationIntervalMin+Math.random()*(cfg.constellationIntervalMax-cfg.constellationIntervalMin));
      },cfg.constellationDuration+cfg.groupStagger*(cfg.maxConstellations-1));
    }
    cancel(){
      ++this.token;window.clearTimeout(this.timer);this.timer=0;this.active=false;
      this.renderer?.clear();
    }
    dispose(){this.cancel();this.disposed=true;}
  }
  window.OOCWallpaper.Sequence=Sequence;
})();