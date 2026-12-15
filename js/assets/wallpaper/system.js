/* Central visual environment controller */
(() => {
  "use strict";
  const api=window.OOCWallpaper;
  if(!api?.Renderer||!api?.Sequence||!api?.eligibility)return;
  const canvas=document.querySelector("#effect-canvas");
  const renderer=new api.Renderer(canvas);
  const sequence=new api.Sequence(renderer);
  let disposed=false;
  let restartTimer=0;
  let startedAt=0;
  function start(){
    if(disposed||!api.eligibility.refresh())return;
    renderer.setQuality(api.eligibility.getQuality());
    renderer.start();
    if(!startedAt){startedAt=performance.now();sequence.schedule(api.config.firstConstellationDelay);}
    else if(!sequence.active&&!sequence.timer)sequence.schedule(5000);
  }
  function stop(){
    window.clearTimeout(restartTimer);
    renderer.stop();
    sequence.cancel();
  }
  function onEligibility(event){
    if(event.detail?.eligible)start();
    else stop();
  }
  function onResize(){
    renderer.setQuality(api.eligibility.getQuality());
  }
  window.addEventListener("ooc:visualeligibility",onEligibility);
  window.addEventListener("resize",onResize,{passive:true});
  window.addEventListener("pagehide",()=>{
    disposed=true;stop();sequence.dispose();renderer.dispose();
    window.removeEventListener("ooc:visualeligibility",onEligibility);
    window.removeEventListener("resize",onResize);
  },{once:true});
  start();
  api.system=Object.freeze({start,stop,triggerConstellation:()=>sequence.play(),getState:()=>({running:renderer.running,sequenceActive:sequence.active,stars:renderer.stars.length})});
})();