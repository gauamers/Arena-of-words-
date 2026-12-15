/* Lobby navigation and rotating subtitle */
(() => {
"use strict";
const dialog=document.querySelector("#section-window"),title=document.querySelector("#window-title"),eyebrow=document.querySelector("#window-eyebrow"),copy=document.querySelector("#window-copy"),navigation=document.querySelector(".lobby-navigation"),closeButton=dialog?.querySelector("[data-window-close]"),rotatingWord=document.querySelector("[data-rotating-word]");
const sections=Object.freeze({play:{eyebrow:"THE MAIN EXPERIENCE",title:"The arena is waiting.",copy:"The main experience will open here. Your first game experience is being prepared."},achievements:{eyebrow:"YOUR DISCOVERIES",title:"Every insight leaves a trace.",copy:"Achievements and personal milestones will be introduced in a later stage."}});
let lastTrigger=null,opening=false,disposed=false;const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
function restoreFocus(){if(lastTrigger?.isConnected&&!lastTrigger.disabled)lastTrigger.focus({preventScroll:true});lastTrigger=null;}
function openSection(id,trigger){
 const section=sections[id];if(!section||!dialog||!title||!eyebrow||!copy||opening||dialog.open)return;opening=true;lastTrigger=trigger||null;
 try{eyebrow.textContent=section.eyebrow;title.textContent=section.title;copy.textContent=section.copy;dialog.returnValue=id;if(typeof dialog.showModal==="function")dialog.showModal();else{dialog.setAttribute("open","");dialog.setAttribute("aria-modal","true");closeButton?.focus({preventScroll:true});}}
 catch(error){console.error("Out of context: could not open the section window.",error);dialog.removeAttribute("open");restoreFocus();}finally{opening=false;}
}
function closeWindow(){if(!dialog)return;try{if(typeof dialog.close==="function"&&dialog.open)dialog.close();else{dialog.removeAttribute("open");dialog.removeAttribute("aria-modal");restoreFocus();}}catch(error){console.error("Out of context: could not close the section window.",error);dialog.removeAttribute("open");restoreFocus();}}
function activate(event){const button=event.target instanceof Element?event.target.closest("[data-navigation]"):null;if(!button||!navigation?.contains(button))return;openSection(button.dataset.navigation,button);}
function onDialogClick(event){if(event.target===dialog)closeWindow();}
function onClose(){dialog?.removeAttribute("aria-modal");restoreFocus();}
navigation?.addEventListener("click",activate);closeButton?.addEventListener("click",closeWindow);dialog?.addEventListener("click",onDialogClick);dialog?.addEventListener("close",onClose);
const phrases=["BREAK IT DOWN","PICK IT UP","TURN IT AROUND","WORK IT OUT","TAKE IT IN"];let phraseIndex=0,timer=0,swapTimer=0,running=false;
function shouldReduceMotion(){return reduced.matches||window.OutOfContextPreferences?.get("motion")==="reduce";}
function clearTimers(){window.clearTimeout(timer);window.clearTimeout(swapTimer);timer=0;swapTimer=0;}
function schedule(){clearTimers();if(!running||disposed||document.hidden||shouldReduceMotion())return;timer=window.setTimeout(changePhrase,3200);}
function changePhrase(){if(!running||disposed||document.hidden||shouldReduceMotion())return;rotatingWord?.classList.add("is-changing");swapTimer=window.setTimeout(()=>{if(!running||disposed||!rotatingWord)return;phraseIndex=(phraseIndex+1)%phrases.length;rotatingWord.textContent=phrases[phraseIndex];rotatingWord.classList.remove("is-changing");schedule();},180);}
function start(){if(disposed)return;running=true;if(shouldReduceMotion()){clearTimers();rotatingWord?.classList.remove("is-changing");return;}schedule();}
function stop(){running=false;clearTimers();rotatingWord?.classList.remove("is-changing");}
function onVisibilityChange(){if(document.hidden)stop();else start();}
function onPreferenceChange(){if(shouldReduceMotion())stop();else start();}
function dispose(){disposed=true;stop();document.removeEventListener("visibilitychange",onVisibilityChange);window.removeEventListener("ooc:preferenceschange",onPreferenceChange);reduced.removeEventListener?.("change",onPreferenceChange);navigation?.removeEventListener("click",activate);closeButton?.removeEventListener("click",closeWindow);dialog?.removeEventListener("click",onDialogClick);dialog?.removeEventListener("close",onClose);}
document.addEventListener("visibilitychange",onVisibilityChange);window.addEventListener("ooc:preferenceschange",onPreferenceChange);reduced.addEventListener?.("change",onPreferenceChange);window.addEventListener("pagehide",dispose,{once:true});start();
})();