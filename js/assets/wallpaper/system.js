/* Natural wallpaper field as a non-blocking ADP in the central animation director. */
(() => {
"use strict";
const api=window.OOCWallpaper,central=window.OutOfContextAnimations;if(!api?.Renderer||!api?.Sequence||!api?.eligibility||!central)return;
const canvas=document.querySelector("#effect-canvas"),renderer=new api.Renderer(canvas),sequence=new api.Sequence(renderer);let disposed=false,startedAt=0,lease=null;
function stopVisuals(){renderer.stop();sequence.cancel();}
function startVisuals(){if(disposed||!api.eligibility.refresh())return;renderer.setQuality(api.eligibility.getQuality());renderer.start();if(!startedAt){startedAt=performance.now();sequence.schedule(api.config.firstConstellationDelay);}else if(!sequence.active&&!sequence.timer)sequence.schedule(5000);}
central.register("wallpaper-renderer",{type:"ADP",resources:["canvas:wallpaper"],priority:10,conflictMode:"deny",onSuspend:()=>renderer.stop(),onResume:startVisuals,onStop:()=>{lease=null;stopVisuals();},metadata:{effect:"ambient-stars-and-constellations"}});
function start(){if(disposed||!api.eligibility.refresh())return;if(lease&&!lease.active)lease=null;if(!lease){lease=central.requestNow({id:"wallpaper-renderer"});if(!lease)return;}if(lease.state!=="suspended")startVisuals();}
function stop(){const current=lease;lease=null;stopVisuals();if(current?.active)current.release("wallpaper-ineligible");}
function onEligibility(e){if(e.detail?.eligible)start();else stop();}
function onResize(){if(renderer.running)renderer.setQuality(api.eligibility.getQuality());}
function onAnimationEnd(){if(!disposed&&api.eligibility.refresh()&&!lease)start();}
function dispose(){disposed=true;stop();sequence.dispose();renderer.dispose();window.removeEventListener("ooc:visualeligibility",onEligibility);window.removeEventListener("resize",onResize);window.removeEventListener("ooc:animationend",onAnimationEnd);}
window.addEventListener("ooc:visualeligibility",onEligibility);window.addEventListener("resize",onResize,{passive:true});window.addEventListener("ooc:animationend",onAnimationEnd);window.addEventListener("pagehide",dispose,{once:true});start();
api.system=Object.freeze({start,stop,triggerConstellation:()=>sequence.play(),getState:()=>({running:renderer.running,sequenceActive:sequence.active,stars:renderer.stars.length,comets:sequence.cometCount,physicalWidth:renderer.physicalWidth,physicalHeight:renderer.physicalHeight,animationLease:lease?.state||"inactive"})});
})();