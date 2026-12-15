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
