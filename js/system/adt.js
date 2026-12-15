/* ADT — universal press response and temporary interaction lock */
(() => {
"use strict";
const LOCK_DURATION=2000,LONG_PRESS_THRESHOLD=620,layer=document.querySelector("#particle-layer"),app=document.querySelector("#app");
let pressed=null,locked=false,lockTimer=0,shield=null,allowedButton=null,allowedTimer=0;
const cleanupTimers=new Set();
function buttonFrom(target){return target instanceof Element?target.closest("button"):null;}
function stopEvent(event){event.preventDefault();event.stopImmediatePropagation();}
function createButtonWave(button,clientX,clientY,charged){
 if(!button?.isConnected)return;
 const rect=button.getBoundingClientRect(),x=Math.max(0,Math.min(rect.width,clientX-rect.left)),y=Math.max(0,Math.min(rect.height,clientY-rect.top));
 const radius=Math.max(Math.hypot(x,y),Math.hypot(rect.width-x,y),Math.hypot(x,rect.height-y),Math.hypot(rect.width-x,rect.height-y));
 const wave=document.createElement("span");wave.className=charged?"button-wave button-wave--charged":"button-wave";wave.setAttribute("aria-hidden","true");
 wave.style.setProperty("--wave-x",x+"px");wave.style.setProperty("--wave-y",y+"px");wave.style.setProperty("--wave-scale",String(Math.max(1,(radius+8)/9)));
 button.append(wave);wave.addEventListener("animationend",()=>wave.remove(),{once:true});
 const timer=window.setTimeout(()=>{wave.remove();cleanupTimers.delete(timer);},LOCK_DURATION+120);cleanupTimers.add(timer);
}
function createWallpaperWave(x,y){
 if(!layer)return;
 const w=window.innerWidth,h=window.innerHeight;
 const radius=Math.ceil(Math.max(Math.hypot(x,y),Math.hypot(w-x,y),Math.hypot(x,h-y),Math.hypot(w-x,h-y)))+28;
 const wave=document.createElement("div");wave.className="adt-shockwave";wave.setAttribute("aria-hidden","true");
 wave.style.left=(x-radius)+"px";wave.style.top=(y-radius)+"px";wave.style.width=(radius*2)+"px";wave.style.height=(radius*2)+"px";
 wave.style.setProperty("--wave-scale",String(radius/9));wave.style.setProperty("--light-scale",String(radius/19));
 for(let i=0;i<3;i++){const ring=document.createElement("span");ring.className="adt-shockwave__ring";wave.append(ring);}
 const light=document.createElement("span");light.className="adt-shockwave__light";wave.append(light);layer.append(wave);
 const timer=window.setTimeout(()=>{wave.remove();cleanupTimers.delete(timer);},LOCK_DURATION+180);cleanupTimers.add(timer);
}
function finishADT(){
 if(!locked)return;
 locked=false;window.clearTimeout(lockTimer);lockTimer=0;shield?.remove();shield=null;app?.classList.remove("is-adt-locked");delete document.documentElement.dataset.adtLock;
 document.querySelectorAll(".is-pressing,.is-wave-active").forEach(el=>el.classList.remove("is-pressing","is-wave-active"));
 allowedButton=null;window.dispatchEvent(new CustomEvent("ooc:adtend"));
}
function beginADT(button){
 locked=true;allowedButton=button||null;window.clearTimeout(lockTimer);window.clearTimeout(allowedTimer);
 if(!shield){shield=document.createElement("div");shield.className="adt-shield";shield.setAttribute("aria-hidden","true");document.body.append(shield);}
 app?.classList.add("is-adt-locked");document.documentElement.dataset.adtLock="active";
 window.dispatchEvent(new CustomEvent("ooc:adtstart",{detail:Object.freeze({duration:LOCK_DURATION})}));
 lockTimer=window.setTimeout(finishADT,LOCK_DURATION);
 allowedTimer=window.setTimeout(()=>{allowedButton=null;},240);
}
function releaseButton(button,x,y,heldFor){
 if(!button)return;button.classList.remove("is-pressing");button.classList.add("is-wave-active");
 createButtonWave(button,x,y,heldFor>=280);beginADT(button);
 if(heldFor>=LONG_PRESS_THRESHOLD)createWallpaperWave(x,y);
}
function onPointerDown(event){
 if(locked){stopEvent(event);return;}if(event.button!==undefined&&event.button!==0)return;
 const button=buttonFrom(event.target);if(!button||button.disabled||button.getAttribute("aria-disabled")==="true")return;
 pressed?.button.classList.remove("is-pressing");pressed={button,pointerId:event.pointerId,start:performance.now(),x:event.clientX,y:event.clientY};button.classList.add("is-pressing");
}
function onPointerUp(event){
 if(!pressed||event.pointerId!==pressed.pointerId)return;const active=pressed;pressed=null;
 releaseButton(active.button,event.clientX||active.x,event.clientY||active.y,performance.now()-active.start);
}
function onPointerCancel(event){
 if(!pressed||(event.pointerId!==undefined&&event.pointerId!==pressed.pointerId))return;pressed.button.classList.remove("is-pressing");pressed=null;
}
function onClickCapture(event){
 const button=buttonFrom(event.target);
 if(locked){if(button&&button===allowedButton){allowedButton=null;return;}stopEvent(event);return;}
 if(!button||event.detail!==0||button.disabled)return;
 const rect=button.getBoundingClientRect();releaseButton(button,rect.left+rect.width/2,rect.top+rect.height/2,0);allowedButton=null;
}
function onKeyDown(event){
 if(locked){stopEvent(event);return;}if(event.repeat||(event.key!==" "&&event.key!=="Enter"))return;
 const button=buttonFrom(event.target);if(button&&!button.disabled)button.classList.add("is-pressing");
}
function onKeyUp(event){buttonFrom(event.target)?.classList.remove("is-pressing");}
function blockWhileLocked(event){if(locked)stopEvent(event);}
function onContextMenu(event){if(pressed)stopEvent(event);}
function dispose(){
 window.clearTimeout(lockTimer);window.clearTimeout(allowedTimer);cleanupTimers.forEach(window.clearTimeout);cleanupTimers.clear();
 pressed?.button.classList.remove("is-pressing");pressed=null;shield?.remove();shield=null;locked=false;delete document.documentElement.dataset.adtLock;
}
document.addEventListener("pointerdown",onPointerDown,true);document.addEventListener("pointerup",onPointerUp,true);document.addEventListener("pointercancel",onPointerCancel,true);
document.addEventListener("click",onClickCapture,true);document.addEventListener("keydown",onKeyDown,true);document.addEventListener("keyup",onKeyUp,true);
document.addEventListener("wheel",blockWhileLocked,{capture:true,passive:false});document.addEventListener("touchmove",blockWhileLocked,{capture:true,passive:false});document.addEventListener("contextmenu",onContextMenu,true);
window.addEventListener("pagehide",dispose,{once:true});
window.OutOfContextADT=Object.freeze({duration:LOCK_DURATION,get isLocked(){return locked;},trigger(button,x,y,heldFor=0){if(locked||!(button instanceof HTMLButtonElement))return false;releaseButton(button,Number(x)||0,Number(y)||0,Number(heldFor)||0);return true;},cancel:finishADT});
})();