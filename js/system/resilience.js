/* Runtime preferences and diagnostics — no scroll or gesture interception */
(() => {
"use strict";
const root=document.documentElement,motionQuery=window.matchMedia("(prefers-reduced-motion: reduce)"),state={orientation:"unknown",lastError:null},preferenceKey="ooc.preferences.v1";
let preferences={motion:"system"};
try{const stored=JSON.parse(window.localStorage.getItem(preferenceKey)||"{}");if(stored&&["system","reduce","full"].includes(stored.motion))preferences=stored;}catch(error){state.lastError="Preference storage is unavailable.";}
try{window.localStorage.removeItem("ooc.profile.v1");}catch(error){/* Safe cleanup only. */}
function reducedMotion(){return motionQuery.matches||preferences.motion==="reduce";}
function publishPreference(){root.dataset.motionPreference=reducedMotion()?"reduce":"full";}
function setPreference(name,value){
 if(name!=="motion"||!["system","reduce","full"].includes(value))return false;preferences.motion=value;
 try{window.localStorage.setItem(preferenceKey,JSON.stringify(preferences));}catch(error){state.lastError="Preference could not be saved in this browser.";return false;}
 publishPreference();window.dispatchEvent(new CustomEvent("ooc:preferenceschange",{detail:Object.freeze({...preferences,systemReducedMotion:motionQuery.matches})}));return true;
}
function updateOrientation(){state.orientation=window.matchMedia("(orientation: landscape)").matches?"landscape":"portrait";root.dataset.orientation=state.orientation;}
function onMotionChange(){publishPreference();window.dispatchEvent(new CustomEvent("ooc:preferenceschange",{detail:Object.freeze({...preferences,systemReducedMotion:motionQuery.matches})}));}
function onError(event){state.lastError=String(event?.message||event?.reason||"Unknown runtime error");}
function dispose(){window.removeEventListener("resize",updateOrientation);window.removeEventListener("orientationchange",updateOrientation);motionQuery.removeEventListener?.("change",onMotionChange);window.removeEventListener("error",onError);window.removeEventListener("unhandledrejection",onError);}
publishPreference();updateOrientation();window.addEventListener("resize",updateOrientation,{passive:true});window.addEventListener("orientationchange",updateOrientation,{passive:true});motionQuery.addEventListener?.("change",onMotionChange);window.addEventListener("error",onError);window.addEventListener("unhandledrejection",onError);window.addEventListener("pagehide",dispose,{once:true});
Object.defineProperty(window,"OutOfContextPreferences",{configurable:false,enumerable:false,value:Object.freeze({get(name){return name==="motion"?preferences.motion:undefined;},set:setPreference})});
Object.defineProperty(window,"OutOfContextDiagnostics",{configurable:false,enumerable:false,value:Object.freeze({snapshot(){return Object.freeze({orientation:state.orientation,reducedMotion:reducedMotion(),interactionLocked:Boolean(window.OutOfContextADT?.isLocked),lastError:state.lastError});}})});
})();