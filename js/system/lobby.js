/* Lobby navigation and synchronized foreground/background transitions. */
(() => {
"use strict";
const dialog=document.querySelector("#section-window"),frame=dialog?.querySelector(".window__frame"),title=document.querySelector("#window-title"),eyebrow=document.querySelector("#window-eyebrow"),copy=document.querySelector("#window-copy"),navigation=document.querySelector(".lobby-navigation"),word=document.querySelector("[data-rotating-word]"),central=window.OutOfContextAnimations;
if(!central){console.error("Animation central unavailable to lobby.");return;}
const sections=Object.freeze({play:{eyebrow:"THE MAIN EXPERIENCE",title:"The arena is waiting.",copy:"The main experience will open here. Your first game experience is being prepared."},achievements:{eyebrow:"YOUR DISCOVERIES",title:"Every insight leaves a trace.",copy:"Achievements and personal milestones will be introduced in a later stage."}});
const OPEN=520,CLOSE=440,reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
let lastTrigger=null,opening=false,closing=false,disposed=false,transitionTimer=0,transitionLease=null;
central.register("panel-open",{type:"ADT",resources:["panel:section-window","panel:transition"],conflictsWith:["panel-close","window-close-button"],priority:110,conflictMode:"interrupt"});
central.register("panel-close",{type:"ADT",resources:["panel:section-window","panel:transition"],conflictsWith:["panel-open","window-close-button"],priority:110,conflictMode:"interrupt"});
function restoreFocus(){if(lastTrigger?.isConnected&&!lastTrigger.disabled)lastTrigger.focus({preventScroll:true});lastTrigger=null;}
function finishTransition(){clearTimeout(transitionTimer);transitionTimer=0;transitionLease?.release("transition-finished");transitionLease=null;}
function openSection(id,trigger){
 const s=sections[id];if(!s||!dialog||!title||!eyebrow||!copy||opening||closing||dialog.open)return;
 const lease=central.requestNow({id:"panel-open",type:"ADT",resources:["panel:section-window","panel:transition"],conflictsWith:["panel-close","window-close-button"],priority:110,conflictMode:"interrupt",metadata:{transition:"constellation-panel-enter"}});
 if(!lease)return;opening=true;transitionLease=lease;lastTrigger=trigger||null;
 dialog.classList.remove("is-closing","is-opening");eyebrow.textContent=s.eyebrow;title.textContent=s.title;copy.textContent=s.copy;dialog.returnValue=id;
 document.body.classList.add("panel-active");
 try{
  if(typeof dialog.showModal==="function")dialog.showModal();else{dialog.setAttribute("open","");dialog.setAttribute("aria-modal","true");}
  void frame?.offsetWidth;dialog.classList.add("is-opening");
  transitionTimer=setTimeout(()=>{dialog.classList.remove("is-opening");opening=false;finishTransition();},reduced.matches?180:OPEN);
 }catch(error){console.error("Could not open section window.",error);dialog.removeAttribute("open");document.body.classList.remove("panel-active");opening=false;finishTransition();restoreFocus();}
}
function closeWindow(){
 if(!dialog?.open||closing||opening)return;
 const lease=central.requestNow({id:"panel-close",type:"ADT",resources:["panel:section-window","panel:transition"],conflictsWith:["panel-open","window-close-button"],priority:110,conflictMode:"interrupt",metadata:{transition:"constellation-panel-exit"}});
 if(!lease)return;closing=true;transitionLease=lease;dialog.classList.remove("is-opening");dialog.classList.add("is-closing");
 transitionTimer=setTimeout(()=>{
  try{if(typeof dialog.close==="function"&&dialog.open)dialog.close();else{dialog.removeAttribute("open");dialog.removeAttribute("aria-modal");document.body.classList.remove("panel-active");restoreFocus();}}
  catch(error){console.error("Could not close section window.",error);dialog.removeAttribute("open");document.body.classList.remove("panel-active");restoreFocus();}
  dialog.classList.remove("is-closing");closing=false;finishTransition();
 },reduced.matches?160:CLOSE);
}
function activate(e){const b=e.target instanceof Element?e.target.closest("[data-navigation]"):null;if(b&&navigation?.contains(b))openSection(b.dataset.navigation,b);}
function closeRequest(){closeWindow();}
function backdrop(e){if(e.target===dialog)closeWindow();}
function cancel(e){e.preventDefault();closeWindow();}
function closed(){dialog?.classList.remove("is-opening","is-closing");document.body.classList.remove("panel-active");opening=false;closing=false;finishTransition();dialog?.removeAttribute("aria-modal");restoreFocus();}
navigation?.addEventListener("click",activate);window.addEventListener("ooc:requestwindowclose",closeRequest);dialog?.addEventListener("click",backdrop);dialog?.addEventListener("cancel",cancel);dialog?.addEventListener("close",closed);
const phrases=["BREAK IT DOWN","PICK IT UP","TURN IT AROUND","WORK IT OUT","TAKE IT IN"];let phraseIndex=0,timer=0,swapTimer=0,running=false;
function shouldReduce(){return reduced.matches||window.OutOfContextPreferences?.get("motion")==="reduce";}
function clearTimers(){clearTimeout(timer);clearTimeout(swapTimer);timer=0;swapTimer=0;}
function schedule(){clearTimers();if(running&&!disposed&&!document.hidden&&!shouldReduce())timer=setTimeout(changePhrase,3200);}
function changePhrase(){if(!running||disposed||document.hidden||shouldReduce())return;word?.classList.add("is-changing");swapTimer=setTimeout(()=>{if(!running||disposed||!word)return;phraseIndex=(phraseIndex+1)%phrases.length;word.textContent=phrases[phraseIndex];word.classList.remove("is-changing");schedule();},180);}
function start(){if(disposed)return;running=true;if(shouldReduce()){clearTimers();word?.classList.remove("is-changing");return;}schedule();}
function stop(){running=false;clearTimers();word?.classList.remove("is-changing");}
function visibility(){if(document.hidden)stop();else start();}
function preference(){if(shouldReduce())stop();else start();}
function dispose(){disposed=true;stop();clearTimeout(transitionTimer);transitionLease?.release("page-disposed");transitionLease=null;central.stop("panel-open","page-disposed");central.stop("panel-close","page-disposed");document.body.classList.remove("panel-active");document.removeEventListener("visibilitychange",visibility);window.removeEventListener("ooc:preferenceschange",preference);reduced.removeEventListener?.("change",preference);navigation?.removeEventListener("click",activate);window.removeEventListener("ooc:requestwindowclose",closeRequest);dialog?.removeEventListener("click",backdrop);dialog?.removeEventListener("cancel",cancel);dialog?.removeEventListener("close",closed);}
document.addEventListener("visibilitychange",visibility);window.addEventListener("ooc:preferenceschange",preference);reduced.addEventListener?.("change",preference);window.addEventListener("pagehide",dispose,{once:true});start();
})();