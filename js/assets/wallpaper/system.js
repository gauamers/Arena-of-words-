/* Ambient canvas lifecycle coordinated by the central animation director. */
(() => {
"use strict";
const api=window.OOCWallpaper,central=window.OutOfContextAnimations;if(!api?.Renderer||!api?.eligibility||!central)return;
const canvas=document.querySelector("#ambient-canvas"),renderer=new api.Renderer(canvas);
let disposed=false,lease=null;
function startVisuals(){if(disposed||!api.eligibility.refresh())return;renderer.setQuality(api.eligibility.getQuality());renderer.start();}
function stopVisuals(){renderer.stop();}
central.register("wallpaper-renderer",{type:"ADP",resources:["canvas:wallpaper"],priority:10,conflictMode:"deny",onSuspend:stopVisuals,onResume:startVisuals,onStop:()=>{lease=null;stopVisuals();},metadata:{effect:"ambient-star-field"}});
function start(){if(disposed||!api.eligibility.refresh())return;if(lease&&!lease.active)lease=null;if(!lease){lease=central.requestNow({id:"wallpaper-renderer"});if(!lease)return;}if(lease.state!=="suspended")startVisuals();}
function stop(){const current=lease;lease=null;stopVisuals();if(current?.active)current.release("wallpaper-ineligible");}
function onEligibility(event){if(event.detail?.eligible)start();else stop();}
function onResize(){if(renderer.running)renderer.setQuality(api.eligibility.getQuality());}
function dispose(){if(disposed)return;disposed=true;stop();renderer.dispose();window.removeEventListener("ooc:visualeligibility",onEligibility);window.removeEventListener("resize",onResize);}
window.addEventListener("ooc:visualeligibility",onEligibility);window.addEventListener("resize",onResize,{passive:true});window.addEventListener("pagehide",dispose,{once:true});start();
api.system=Object.freeze({start,stop,getState:()=>({running:renderer.running,stars:renderer.stars.length,animationLease:lease?.state||"inactive"})});
})();
