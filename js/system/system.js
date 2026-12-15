/* Central animation director: registry, compatibility, priority, locks and lifecycle. */
(() => {
"use strict";
const TYPES=Object.freeze({ADP:"ADP",ADT:"ADT",ADS:"ADS"}),registry=new Map(),active=new Map(),locks=new Map(),tokenOwners=new Map(),queue=[];
let serial=0,flushing=false,stopping=false;
const unique=v=>[...new Set((Array.isArray(v)?v:[]).filter(x=>typeof x==="string"&&x.trim()).map(x=>x.trim()))];
function safe(fn,...args){if(typeof fn!=="function")return true;try{fn(...args);return true;}catch(e){console.error("Animation lifecycle error:",e);return false;}}
function emit(name,r,reason){window.dispatchEvent(new CustomEvent(name,{detail:{id:r.id,type:r.type,resources:[...r.resources],reason}}));}
const Registry=Object.freeze({
register(id,d={}){id=String(id||"").trim();if(!id||registry.has(id))return false;const type=TYPES[d.type]?d.type:"ADP";registry.set(id,Object.freeze({id,type,resources:Object.freeze(unique(d.resources)),conflictsWith:Object.freeze(unique(d.conflictsWith)),compatibleWith:Object.freeze(unique(d.compatibleWith)),priority:Number.isFinite(d.priority)?d.priority:(type==="ADT"?100:type==="ADS"?60:10),conflictMode:d.conflictMode||(type==="ADT"?"interrupt":type==="ADS"?"selective":"deny"),onStop:d.onStop,onSuspend:d.onSuspend,onResume:d.onResume,metadata:d.metadata||null}));return true;},
get:id=>registry.get(id)||null,list:()=>[...registry.values()]
});
function normalize(d={}){const id=String(d.id||"").trim(),saved=registry.get(id),type=TYPES[d.type]?d.type:saved?.type;if(!id||!type)return null;const mode=d.conflictMode??saved?.conflictMode??(type==="ADT"?"interrupt":type==="ADS"?"selective":"deny");return{id,type,resources:unique(d.resources??saved?.resources),conflictsWith:unique(d.conflictsWith??saved?.conflictsWith),compatibleWith:unique(d.compatibleWith??saved?.compatibleWith),priority:Number.isFinite(d.priority)?d.priority:(saved?.priority??(type==="ADT"?100:type==="ADS"?60:10)),conflictMode:["deny","interrupt","selective","suspend"].includes(mode)?mode:"deny",queue:d.queue===true,onStop:d.onStop??saved?.onStop,onSuspend:d.onSuspend??saved?.onSuspend,onResume:d.onResume??saved?.onResume,metadata:d.metadata??saved?.metadata??null};}
const LockManager=Object.freeze({
acquire(r){for(const key of r.resources){if(!locks.has(key))locks.set(key,new Set());locks.get(key).add(r.token);}tokenOwners.set(r.token,r);},
release(r){for(const key of r.resources){const set=locks.get(key);set?.delete(r.token);if(set?.size===0)locks.delete(key);}tokenOwners.delete(r.token);},
owns:(key,t)=>locks.get(key)?.has(t)===true,
snapshot:()=>[...locks].map(([resource,set])=>({resource,owners:set.size}))
});
const CompatibilityManager=Object.freeze({
inspect(incoming){const conflicts=[];for(const current of active.values()){if(current.state!=="running"||current.id===incoming.id)continue;const byNew=incoming.conflictsWith.includes(current.id),byCurrent=current.conflictsWith.includes(incoming.id),shared=incoming.resources.filter(key=>current.resources.includes(key)&&LockManager.owns(key,current.token)),mutual=!byNew&&!byCurrent&&(incoming.compatibleWith.includes(current.id)||incoming.compatibleWith.includes(current.type))&&(current.compatibleWith.includes(incoming.id)||current.compatibleWith.includes(incoming.type));if(byNew||byCurrent||(shared.length&&!mutual))conflicts.push({record:current,namedByIncoming:byNew,namedByCurrent:byCurrent,sharedResources:shared});}return{allowed:conflicts.length===0,conflicts};}
});
const PriorityManager=Object.freeze({
resolve(incoming,conflicts){const interrupt=[],suspend=[];for(const c of conflicts){const r=c.record,high=incoming.priority>r.priority;if(high&&incoming.type==="ADT"&&incoming.conflictMode==="interrupt"){interrupt.push(r);continue;}if(high&&incoming.type==="ADS"&&incoming.conflictMode==="selective"&&c.namedByIncoming){interrupt.push(r);continue;}if(high&&incoming.type!=="ADP"&&incoming.conflictMode==="suspend"&&typeof r.onSuspend==="function"&&typeof r.onResume==="function"){suspend.push(r);continue;}return{allowed:false,interrupt:[],suspend:[]};}return{allowed:true,interrupt,suspend};}
});
function tryResume(r){if(!r||r.state!=="suspended"||r.suspendedBy.size||r.manualSuspend||!active.has(r.id)||!CompatibilityManager.inspect(r).allowed)return false;r.state="running";LockManager.acquire(r);if(!safe(r.onResume)){r.state="suspended";LockManager.release(r);return false;}emit("ooc:animationresume",r,"resources-available");return true;}
function resumePending(){if(!stopping)for(const r of active.values())tryResume(r);}
function flushQueue(){if(flushing||stopping||!queue.length)return;flushing=true;try{for(let i=0;i<queue.length;){const item=queue[i],lease=grant(item.spec);if(!lease){i++;continue;}queue.splice(i,1);item.resolve(lease);}}finally{flushing=false;}}
function stopRecord(r,reason="completed",opts={}){if(!r||!active.has(r.id))return false;active.delete(r.id);LockManager.release(r);r.state=reason;safe(r.onStop,reason);for(const child of r.suspendedRecords)child.suspendedBy.delete(r.id);r.suspendedRecords.length=0;if(opts.notify!==false)emit("ooc:animationend",r,reason);if(opts.resume!==false)resumePending();if(opts.flush!==false&&!stopping)flushQueue();return true;}
function suspendRecord(r,by,reason){if(!r||r.state!=="running"||typeof r.onSuspend!=="function"||typeof r.onResume!=="function"||!safe(r.onSuspend,reason))return false;r.state="suspended";if(by)r.suspendedBy.add(by);else r.manualSuspend=true;LockManager.release(r);emit("ooc:animationsuspend",r,reason);return true;}
const LifecycleManager=Object.freeze({
stop:(id,reason="stopped")=>stopRecord(active.get(id),reason),
stopAll(reason="disposed"){stopping=true;while(queue.length)queue.shift().resolve(null);for(const r of [...active.values()])stopRecord(r,reason,{resume:false,flush:false});active.clear();locks.clear();tokenOwners.clear();stopping=false;},
suspend:(id,reason="manual-suspension")=>suspendRecord(active.get(id),null,reason),
resume(id){const r=active.get(id);if(!r||r.state!=="suspended")return false;r.manualSuspend=false;return tryResume(r);},
get:id=>active.get(id)||null,
snapshot:()=>[...active.values()].map(r=>({id:r.id,type:r.type,resources:[...r.resources],priority:r.priority,state:r.state}))
});
function leaseFor(r){return Object.freeze({id:r.id,type:r.type,release:(reason="completed")=>stopRecord(r,reason),suspend:reason=>LifecycleManager.suspend(r.id,reason),resume:()=>LifecycleManager.resume(r.id),get active(){return active.has(r.id);},get state(){return r.state;}});}
function grant(spec){if(stopping||active.has(spec.id))return null;const decision=PriorityManager.resolve(spec,CompatibilityManager.inspect(spec).conflicts);if(!decision.allowed)return null;const suspended=[];for(const r of decision.suspend){if(!suspendRecord(r,spec.id,"suspended-by:"+spec.id)){suspended.forEach(x=>x.suspendedBy.delete(spec.id));resumePending();return null;}suspended.push(r);}const interrupted=[];for(const r of decision.interrupt){stopRecord(r,"interrupted-by:"+spec.id,{resume:false,flush:false,notify:false});interrupted.push(r);}if(!CompatibilityManager.inspect(spec).allowed){suspended.forEach(x=>x.suspendedBy.delete(spec.id));resumePending();return null;}const r={...spec,token:++serial,state:"running",suspendedBy:new Set(),manualSuspend:false,suspendedRecords:suspended};active.set(r.id,r);LockManager.acquire(r);for(const old of interrupted)emit("ooc:animationend",old,"interrupted-by:"+spec.id);emit("ooc:animationstart",r,"granted");resumePending();return leaseFor(r);}
function prepare(input){const spec=normalize(input);if(!spec||stopping)return null;if(!registry.has(spec.id))Registry.register(spec.id,spec);return spec;}
function requestNow(input){const spec=prepare(input);if(!spec)return null;const lease=grant(spec);if(lease)flushQueue();return lease;}
function request(input){const spec=prepare(input);if(!spec||active.has(spec.id)||queue.some(x=>x.spec.id===spec.id))return Promise.resolve(null);const lease=grant(spec);if(lease){flushQueue();return Promise.resolve(lease);}if(!spec.queue)return Promise.resolve(null);return new Promise(resolve=>{queue.push({spec,resolve});queue.sort((a,b)=>b.spec.priority-a.spec.priority);});}
function cancelQueued(id){let count=0;for(let i=queue.length-1;i>=0;i--)if(queue[i].spec.id===id){queue[i].resolve(null);queue.splice(i,1);count++;}return count;}
const api=Object.freeze({types:TYPES,register:Registry.register,request,requestNow,cancelQueued,stop:LifecycleManager.stop,stopAll:LifecycleManager.stopAll,suspend:LifecycleManager.suspend,resume:LifecycleManager.resume,getState(){return Object.freeze({registered:Registry.list().length,active:LifecycleManager.snapshot(),queued:queue.map(x=>({id:x.spec.id,type:x.spec.type,priority:x.spec.priority})),locks:LockManager.snapshot()});},managers:Object.freeze({registry:Registry,compatibility:CompatibilityManager,priority:PriorityManager,locks:LockManager,lifecycle:LifecycleManager})});
window.OutOfContextAnimations=api;window.addEventListener("pagehide",()=>LifecycleManager.stopAll("page-disposed"),{once:true});window.dispatchEvent(new CustomEvent("ooc:animationcentralready"));
})();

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
