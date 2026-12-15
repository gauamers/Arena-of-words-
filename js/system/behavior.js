/* Browser motion preference, shared by visual systems. */
(() => {
"use strict";
const motionQuery=window.matchMedia("(prefers-reduced-motion: reduce)");
const preferenceKey="ooc.preferences.v1";
let preferences={motion:"system"};
try{
 const stored=JSON.parse(window.localStorage.getItem(preferenceKey)||"{}");
 if(stored&&["system","reduce","full"].includes(stored.motion))preferences=stored;
}catch(error){/* Preferences remain available for this session. */}
function reducedMotion(){return motionQuery.matches||preferences.motion==="reduce";}
function publish(){
 document.documentElement.dataset.motionPreference=reducedMotion()?"reduce":"full";
}
function set(name,value){
 if(name!=="motion"||!["system","reduce","full"].includes(value))return false;
 preferences.motion=value;
 try{window.localStorage.setItem(preferenceKey,JSON.stringify(preferences));}
 catch(error){return false;}
 publish();
 window.dispatchEvent(new CustomEvent("ooc:preferenceschange",{detail:Object.freeze({...preferences,systemReducedMotion:motionQuery.matches})}));
 return true;
}
function onMotionChange(){
 publish();
 window.dispatchEvent(new CustomEvent("ooc:preferenceschange",{detail:Object.freeze({...preferences,systemReducedMotion:motionQuery.matches})}));
}
publish();
motionQuery.addEventListener?.("change",onMotionChange);
window.addEventListener("pagehide",()=>motionQuery.removeEventListener?.("change",onMotionChange),{once:true});
Object.defineProperty(window,"OutOfContextPreferences",{configurable:false,enumerable:false,value:Object.freeze({
 get(name){return name==="motion"?preferences.motion:undefined;},
 set
})});
})();

/* Delegated button effects. Animation arbitration is centralised. */
(() => {
"use strict";
const central=window.OutOfContextAnimations;if(!central){console.error("Animation central must load before adt.js.");return;}
const LONG_PRESS_MS=2000,CLOSE="[data-window-close],.window__close,[data-animation='close'],[aria-label='Close'],[aria-label^='Close ']",NONE="[data-animation='none'],[data-no-animation]";
let press=null,serial=0;const timers=new Set(),cleanups=new Set();
function later(fn,ms){const id=setTimeout(()=>{timers.delete(id);fn();},ms);timers.add(id);return id;}
function clearLater(id){if(id){clearTimeout(id);timers.delete(id);}}
function buttonAt(target){return target instanceof Element?target.closest("button"):null;}
function mode(b){if(!b||b.disabled||b.getAttribute("aria-disabled")==="true"||b.matches(NONE))return"none";if(b.matches(CLOSE))return"close";return b.classList.contains("lobby-button")?"press":"ripple";}
central.register("lobby-long-press",{type:"ADT",resources:["lobby:primary-button-press"],conflictsWith:["panel-open","panel-close"],priority:90,conflictMode:"interrupt"});
central.register("window-close-button",{type:"ADS",resources:["button:window-close"],conflictsWith:["panel-open","panel-close"],priority:80,conflictMode:"selective"});
function ripple(b,cx,cy){
if(!b?.isConnected)return;const key=b.id||(b.dataset.effectId||=("button-"+(++serial))),wave=document.createElement("span"),rect=b.getBoundingClientRect(),x=Math.max(0,Math.min(rect.width,cx-rect.left)),y=Math.max(0,Math.min(rect.height,cy-rect.top)),radius=Math.max(Math.hypot(x,y),Math.hypot(rect.width-x,y),Math.hypot(x,rect.height-y),Math.hypot(rect.width-x,rect.height-y));
wave.className="button-wave";wave.setAttribute("aria-hidden","true");wave.style.setProperty("--wave-x",x+"px");wave.style.setProperty("--wave-y",y+"px");wave.style.setProperty("--wave-scale",String(Math.max(1,(radius+10)/9)));
let done=false,timer=0;const cleanup=()=>{if(done)return;done=true;clearLater(timer);wave.remove();cleanups.delete(cleanup);};
const lease=central.requestNow({id:"button-ripple-"+(++serial),type:"ADP",resources:["button:"+key],priority:10,conflictMode:"deny",onStop:cleanup,metadata:{effect:"contained-button-ripple"}});
if(!lease)return;b.append(wave);const finish=()=>{cleanup();lease.release("ripple-finished");};
wave.addEventListener("animationend",finish,{once:true});cleanups.add(cleanup);timer=later(finish,760);
}
function playCloseSound(){
const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;let context;
try{context=new Audio();const now=context.currentTime,g=context.createGain();g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(.045,now+.009);g.gain.exponentialRampToValueAtTime(.0001,now+.17);g.connect(context.destination);
const drop=context.createOscillator();drop.type="sine";drop.frequency.setValueAtTime(860,now);drop.frequency.exponentialRampToValueAtTime(430,now+.14);drop.connect(g);drop.start(now);drop.stop(now+.18);
const shimmer=context.createOscillator(),sg=context.createGain();shimmer.type="sine";shimmer.frequency.setValueAtTime(1320,now);shimmer.frequency.exponentialRampToValueAtTime(690,now+.1);sg.gain.setValueAtTime(.0001,now);sg.gain.exponentialRampToValueAtTime(.012,now+.008);sg.gain.exponentialRampToValueAtTime(.0001,now+.12);shimmer.connect(sg);sg.connect(context.destination);shimmer.start(now);shimmer.stop(now+.13);context.resume?.();setTimeout(()=>context.close().catch(()=>{}),260);
}catch(error){try{context?.close();}catch(ignored){/* Optional sound. */}}
}
function closeButton(b){
if(b.dataset.closeAnimationRunning==="true")return;b.dataset.closeAnimationRunning="true";let done=false,timer=0,handler;
const cleanup=()=>{if(done)return;done=true;clearLater(timer);if(handler)b.removeEventListener("animationend",handler);b.classList.remove("is-close-activating");delete b.dataset.closeAnimationRunning;cleanups.delete(cleanup);};
const lease=central.requestNow({id:"window-close-button",type:"ADS",resources:["button:window-close"],conflictsWith:["panel-open","panel-close"],priority:80,conflictMode:"selective",onStop:cleanup});
if(!lease){delete b.dataset.closeAnimationRunning;return;}
const finish=()=>{if(done||!lease.active)return;cleanup();lease.release("close-control-finished");window.dispatchEvent(new CustomEvent("ooc:requestwindowclose",{detail:{sourceButton:b}}));};
handler=e=>{if(e.target===b)finish();};cleanups.add(cleanup);b.classList.remove("is-close-activating");void b.offsetWidth;b.addEventListener("animationend",handler);b.classList.add("is-close-activating");playCloseSound();timer=later(finish,360);
}
function beginPress(b,source,pointerId=null,key=null){
if(press)endPress(press,false);const p={button:b,source,pointerId,key,timer:0,lease:null};press=p;b.classList.add("is-pressing");
p.timer=later(()=>{if(press!==p||!b.isConnected)return;p.longPressed=true;b.dataset.suppressClickUntil=String(Date.now()+1000);const lease=central.requestNow({id:"lobby-long-press",type:"ADT",resources:["lobby:primary-button-press"],conflictsWith:["panel-open","panel-close"],priority:90,conflictMode:"interrupt",onStop:()=>b.classList.remove("is-long-pressing"),metadata:{gesture:"two-second-hold"}});if(!lease)return;p.lease=lease;b.classList.add("is-long-pressing");},LONG_PRESS_MS);
}
function endPress(p,animate=true){if(!p)return;clearLater(p.timer);p.button.classList.remove("is-pressing","is-long-pressing");if(!animate)delete p.button.dataset.suppressClickUntil;if(animate&&p.button.isConnected){p.button.classList.remove("is-releasing");void p.button.offsetWidth;p.button.classList.add("is-releasing");later(()=>p.button.classList.remove("is-releasing"),270);}p.lease?.release("button-released");if(press===p)press=null;}
function onDown(e){if(e.button!==undefined&&e.button!==0)return;const b=buttonAt(e.target);if(mode(b)==="press")beginPress(b,"pointer",e.pointerId);}
function onUp(e){if(press?.source==="pointer"&&(e.pointerId===undefined||e.pointerId===press.pointerId))endPress(press);}
function onCancel(e){if(press?.source==="pointer"&&(e.pointerId===undefined||e.pointerId===press.pointerId))endPress(press,false);}
function onClick(e){const b=buttonAt(e.target);if(!b||b.disabled||b.getAttribute("aria-disabled")==="true")return;const m=mode(b);if(m==="close"){e.preventDefault();e.stopImmediatePropagation();closeButton(b);return;}if(m==="none")return;if(m==="press"){const until=Number(b.dataset.suppressClickUntil||0);if(until>Date.now()){delete b.dataset.suppressClickUntil;e.preventDefault();e.stopImmediatePropagation();return;}delete b.dataset.suppressClickUntil;}if(m!=="ripple"&&m!=="press")return;const r=b.getBoundingClientRect();ripple(b,e.detail===0?r.left+r.width/2:e.clientX,e.detail===0?r.top+r.height/2:e.clientY);}
function onKeyDown(e){if(e.repeat||(e.key!==" "&&e.key!=="Enter"))return;const b=buttonAt(e.target);if(mode(b)==="press"&&press?.source!=="keyboard")beginPress(b,"keyboard",null,e.key);}
function onKeyUp(e){if(press?.source==="keyboard"&&e.key===press.key)endPress(press);}
function cancelPress(){if(press)endPress(press,false);}
function onVisibility(){if(document.hidden)cancelPress();}
function dispose(){cancelPress();[...cleanups].forEach(fn=>fn());[...timers].forEach(clearLater);central.stop("lobby-long-press","page-disposed");central.stop("window-close-button","page-disposed");window.removeEventListener("blur",cancelPress);document.removeEventListener("visibilitychange",onVisibility);}
document.addEventListener("pointerdown",onDown,true);document.addEventListener("pointerup",onUp,true);document.addEventListener("pointercancel",onCancel,true);document.addEventListener("click",onClick,true);document.addEventListener("keydown",onKeyDown,true);document.addEventListener("keyup",onKeyUp,true);window.addEventListener("blur",cancelPress);document.addEventListener("visibilitychange",onVisibility);window.addEventListener("pagehide",dispose,{once:true});
window.OutOfContextADT=Object.freeze({duration:LONG_PRESS_MS,get isLocked(){return central.getState().active.some(x=>x.type==="ADT"&&x.state==="running");},cancel:id=>central.stop(id||"lobby-long-press","cancelled")});
})();
