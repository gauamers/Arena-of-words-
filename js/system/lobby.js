/* Lobby navigation and ADT panel transitions coordinated by the central director. */
(() => {
"use strict";
const dialog=document.querySelector("#section-window"),frame=dialog?.querySelector(".window__frame"),title=document.querySelector("#window-title"),eyebrow=document.querySelector("#window-eyebrow"),copy=document.querySelector("#window-copy"),navigation=document.querySelector(".lobby-navigation"),closeButton=dialog?.querySelector("[data-window-close]"),word=document.querySelector("[data-rotating-word]"),central=window.OutOfContextAnimations;
if(!central){console.error("Animation central unavailable to lobby.");return;}
const sections=Object.freeze({play:{eyebrow:"THE MAIN EXPERIENCE",title:"The arena is waiting.",copy:"The main experience will open here. Your first game experience is being prepared."},achievements:{eyebrow:"YOUR DISCOVERIES",title:"Every insight leaves a trace.",copy:"Achievements and personal milestones will be introduced in a later stage."}});
const OPEN=560,CLOSE=500,reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
let lastTrigger=null,opening=false,closing=false,disposed=false,transitionTimer=0,transitionLease=null;
central.register("panel-open",{type:"ADT",resources:["panel:section-window","panel:transition"],conflictsWith:["panel-close","window-close-button"],priority:110,conflictMode:"interrupt"});
central.register("panel-close",{type:"ADT",resources:["panel:section-window","panel:transition"],conflictsWith:["panel-open","window-close-button"],priority:110,conflictMode:"interrupt"});
function restoreFocus(){if(lastTrigger?.isConnected&&!lastTrigger.disabled)lastTrigger.focus({preventScroll:true});lastTrigger=null;}
function clearDust(){dialog?.querySelectorAll(".window-dust").forEach(p=>p.remove());dialog?.querySelectorAll(".is-close-disintegrating,.is-close-activating").forEach(b=>b.classList.remove("is-close-disintegrating","is-close-activating"));}
function addParticle(x,y,dx,dy,delay,size,rotation){const p=document.createElement("span");p.className="window-dust";p.setAttribute("aria-hidden","true");p.style.setProperty("--dust-x",x+"px");p.style.setProperty("--dust-y",y+"px");p.style.setProperty("--dust-dx",dx+"px");p.style.setProperty("--dust-dy",dy+"px");p.style.setProperty("--dust-delay",delay+"ms");p.style.setProperty("--dust-size",size+"px");p.style.setProperty("--dust-rotation",rotation+"deg");dialog.append(p);}
function createDust(source=null){
 if(!dialog)return;clearDust();
 const rect=dialog.getBoundingClientRect(),area=rect.width*rect.height;
 const count=Math.max(72,Math.min(132,Math.round(area/2600)));
 for(let i=0;i<count;i++){
  const x=Math.random()*rect.width,y=Math.random()*rect.height;
  const angle=Math.atan2(y-rect.height*.48,x-rect.width*.5)+randomDust(-.55,.55);
  const distance=28+Math.random()*Math.min(190,Math.max(rect.width,rect.height)*.34);
  addParticle(x,y,Math.cos(angle)*distance,Math.sin(angle)*distance-12,Math.random()*24,1.5+Math.random()*3.5,randomDust(-100,100));
 }
 if(source?.isConnected){
  const b=source.getBoundingClientRect(),x=b.left-rect.left,y=b.top-rect.top;
  for(let i=0;i<18;i++){
   const angle=Math.random()*Math.PI*2,distance=18+Math.random()*70;
   addParticle(x+Math.random()*b.width,y+Math.random()*b.height,Math.cos(angle)*distance,Math.sin(angle)*distance,Math.random()*20,2+Math.random()*3,randomDust(-150,150));
  }
 }
}
function randomDust(min,max){return min+Math.random()*(max-min);}

function finishTransition(){clearTimeout(transitionTimer);transitionTimer=0;transitionLease?.release("transition-finished");transitionLease=null;}
function openSection(id,trigger){const s=sections[id];if(!s||!dialog||!title||!eyebrow||!copy||opening||closing||dialog.open)return;const lease=central.requestNow({id:"panel-open",type:"ADT",resources:["panel:section-window","panel:transition"],conflictsWith:["panel-close","window-close-button"],priority:110,conflictMode:"interrupt",metadata:{transition:"rise-from-bottom"}});if(!lease)return;opening=true;transitionLease=lease;lastTrigger=trigger||null;clearDust();dialog.classList.remove("is-disintegrating","is-opening");eyebrow.textContent=s.eyebrow;title.textContent=s.title;copy.textContent=s.copy;dialog.returnValue=id;try{if(typeof dialog.showModal==="function")dialog.showModal();else{dialog.setAttribute("open","");dialog.setAttribute("aria-modal","true");}void frame?.offsetWidth;dialog.classList.add("is-opening");transitionTimer=setTimeout(()=>{dialog.classList.remove("is-opening");opening=false;finishTransition();},reduced.matches?180:OPEN);}catch(error){console.error("Could not open section window.",error);dialog.removeAttribute("open");opening=false;finishTransition();restoreFocus();}}
function closeWindow(source=null){if(!dialog?.open||closing||opening)return;const lease=central.requestNow({id:"panel-close",type:"ADT",resources:["panel:section-window","panel:transition"],conflictsWith:["panel-open","window-close-button"],priority:110,conflictMode:"interrupt",metadata:{transition:"dust-disintegration"}});if(!lease)return;closing=true;transitionLease=lease;dialog.classList.remove("is-opening");createDust(source);dialog.classList.add("is-disintegrating");transitionTimer=setTimeout(()=>{try{if(typeof dialog.close==="function"&&dialog.open)dialog.close();else{dialog.removeAttribute("open");dialog.removeAttribute("aria-modal");restoreFocus();}}catch(error){console.error("Could not close section window.",error);dialog.removeAttribute("open");restoreFocus();}dialog.classList.remove("is-disintegrating");clearDust();closing=false;finishTransition();},reduced.matches?160:CLOSE);}
function activate(e){const b=e.target instanceof Element?e.target.closest("[data-navigation]"):null;if(b&&navigation?.contains(b))openSection(b.dataset.navigation,b);}
function closeRequest(e){closeWindow(e.detail?.sourceButton||null);}
function backdrop(e){if(e.target===dialog)closeWindow();}
function cancel(e){e.preventDefault();closeWindow();}
function closed(){dialog?.removeAttribute("aria-modal");restoreFocus();}
function preventCloseDefault(e){e.preventDefault();}
navigation?.addEventListener("click",activate);window.addEventListener("ooc:requestwindowclose",closeRequest);dialog?.addEventListener("click",backdrop);dialog?.addEventListener("cancel",cancel);dialog?.addEventListener("close",closed);closeButton?.addEventListener("click",preventCloseDefault);
const phrases=["BREAK IT DOWN","PICK IT UP","TURN IT AROUND","WORK IT OUT","TAKE IT IN"];let phraseIndex=0,timer=0,swapTimer=0,running=false;
function shouldReduce(){return reduced.matches||window.OutOfContextPreferences?.get("motion")==="reduce";}
function clearTimers(){clearTimeout(timer);clearTimeout(swapTimer);timer=0;swapTimer=0;}
function schedule(){clearTimers();if(running&&!disposed&&!document.hidden&&!shouldReduce())timer=setTimeout(changePhrase,3200);}
function changePhrase(){if(!running||disposed||document.hidden||shouldReduce())return;word?.classList.add("is-changing");swapTimer=setTimeout(()=>{if(!running||disposed||!word)return;phraseIndex=(phraseIndex+1)%phrases.length;word.textContent=phrases[phraseIndex];word.classList.remove("is-changing");schedule();},180);}
function start(){if(disposed)return;running=true;if(shouldReduce()){clearTimers();word?.classList.remove("is-changing");return;}schedule();}
function stop(){running=false;clearTimers();word?.classList.remove("is-changing");}
function visibility(){if(document.hidden)stop();else start();}
function preference(){if(shouldReduce())stop();else start();}
function dispose(){disposed=true;stop();clearTimeout(transitionTimer);transitionLease?.release("page-disposed");transitionLease=null;central.stop("panel-open","page-disposed");central.stop("panel-close","page-disposed");clearDust();document.removeEventListener("visibilitychange",visibility);window.removeEventListener("ooc:preferenceschange",preference);reduced.removeEventListener?.("change",preference);navigation?.removeEventListener("click",activate);window.removeEventListener("ooc:requestwindowclose",closeRequest);dialog?.removeEventListener("click",backdrop);dialog?.removeEventListener("cancel",cancel);dialog?.removeEventListener("close",closed);closeButton?.removeEventListener("click",preventCloseDefault);}
document.addEventListener("visibilitychange",visibility);window.addEventListener("ooc:preferenceschange",preference);reduced.addEventListener?.("change",preference);window.addEventListener("pagehide",dispose,{once:true});start();
})();