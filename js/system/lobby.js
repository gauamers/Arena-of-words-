/* Lobby interaction layer: navigation, feedback and subtle card response */
(() => {
  "use strict";
  const dialog=document.querySelector("#section-window");
  const title=document.querySelector("#window-title");
  const eyebrow=document.querySelector("#window-eyebrow");
  const copy=document.querySelector("#window-copy");
  const navigation=document.querySelector(".lobby-navigation");
  const utility=document.querySelector(".header__right");
  const closeButton=dialog?.querySelector("[data-window-close]");
  const rotatingWord=document.querySelector("[data-rotating-word]");
  const cardEnvironment=document.querySelector("#card-environment");
  const sections=Object.freeze({
    play:{eyebrow:"THE MAIN EXPERIENCE",title:"The arena is waiting.",copy:"The main experience will open here. Your first game experience is being prepared."},
    achievements:{eyebrow:"YOUR DISCOVERIES",title:"Every insight leaves a trace.",copy:"Achievements and personal milestones will be introduced in a later stage."},
    data:{eyebrow:"YOUR JOURNEY",title:"Your progress, in context.",copy:"Your personal progress and collected discoveries will live here when the game systems are ready."}
  });
  let lastTrigger=null,opening=false,clickLockUntil=0;
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  function restoreFocus(){
    const target=lastTrigger?.isConnected?lastTrigger:document.querySelector("[data-navigation]");
    target?.focus?.({preventScroll:true});lastTrigger=null;
  }
  function openSection(id,trigger){
    const section=sections[id];
    if(!section||!dialog||!title||!eyebrow||!copy||opening||dialog.open||Date.now()<clickLockUntil)return;
    opening=true;clickLockUntil=Date.now()+380;lastTrigger=trigger||null;
    try{
      eyebrow.textContent=section.eyebrow;title.textContent=section.title;copy.textContent=section.copy;
      dialog.returnValue=id;
      if(typeof dialog.showModal==="function")dialog.showModal();
      else{dialog.setAttribute("open","");dialog.setAttribute("aria-modal","true");closeButton?.focus({preventScroll:true});}
      const activityLabels={play:"Play panel opened",achievements:"Achievements panel opened",data:"Data panel opened"};
      if(activityLabels[id])window.dispatchEvent(new CustomEvent("ooc:activity",{detail:{label:activityLabels[id]}}));
    }catch(error){console.error("Out of context: could not open the section window.",error);dialog.removeAttribute("open");restoreFocus();}
    finally{opening=false;}
  }
  function closeWindow(){
    if(!dialog)return;
    try{if(typeof dialog.close==="function"&&dialog.open)dialog.close();else{dialog.removeAttribute("open");dialog.removeAttribute("aria-modal");restoreFocus();}}
    catch(error){console.error("Out of context: could not close the section window.",error);dialog.removeAttribute("open");restoreFocus();}
  }
  function createRipple(button,event){
    if(reduced.matches||window.OutOfContextPreferences?.get("motion")==="reduce")return;
    const rect=button.getBoundingClientRect();
    const ripple=document.createElement("span");
    ripple.className="button-ripple";
    ripple.setAttribute("aria-hidden","true");
    const x=event.clientX?event.clientX-rect.left:rect.width/2;
    const y=event.clientY?event.clientY-rect.top:rect.height/2;
    ripple.style.left=`${Math.max(0,Math.min(rect.width,x))}px`;
    ripple.style.top=`${Math.max(0,Math.min(rect.height,y))}px`;
    button.append(ripple);
    ripple.addEventListener("animationend",()=>ripple.remove(),{once:true});
    window.setTimeout(()=>ripple.remove(),900);
  }
  function activate(event){
    const button=event.target.closest("[data-navigation]");
    if(!button||(!navigation?.contains(button)&&!utility?.contains(button)))return;
    if(button.classList.contains("lobby-button"))createRipple(button,event);
    openSection(button.dataset.navigation,button);
  }
  navigation?.addEventListener("click",activate);
  utility?.addEventListener("click",activate);
  closeButton?.addEventListener("click",closeWindow);
  dialog?.addEventListener("click",event=>{if(event.target===dialog)closeWindow();});
  dialog?.addEventListener("close",()=>{dialog.removeAttribute("aria-modal");restoreFocus();});

  let pointerFrame=0,pointerX=0,pointerY=0;
  function onPointerMove(event){
    if(!cardEnvironment||reduced.matches||event.pointerType!=="mouse")return;
    pointerX=(event.clientX/window.innerWidth-.5)*-9;
    pointerY=(event.clientY/window.innerHeight-.5)*-7;
    if(pointerFrame)return;
    pointerFrame=requestAnimationFrame(()=>{
      pointerFrame=0;
      cardEnvironment.style.setProperty("--pointer-x",`${pointerX.toFixed(2)}px`);
      cardEnvironment.style.setProperty("--pointer-y",`${pointerY.toFixed(2)}px`);
    });
  }
  function resetPointer(){
    if(pointerFrame)cancelAnimationFrame(pointerFrame);
    pointerFrame=0;
    cardEnvironment?.style.setProperty("--pointer-x","0px");
    cardEnvironment?.style.setProperty("--pointer-y","0px");
  }
  window.addEventListener("pointermove",onPointerMove,{passive:true});
  window.addEventListener("pointerleave",resetPointer,{passive:true});
  window.addEventListener("blur",resetPointer);

  if(!rotatingWord)return;
  const phrases=["BREAK IT DOWN","PICK IT UP","TURN IT AROUND","WORK IT OUT","TAKE IT IN"];
  let phraseIndex=0,timer=0,swapTimer=0,running=false,disposed=false;
  function shouldReduce(){return reduced.matches||window.OutOfContextPreferences?.get("motion")==="reduce";}
  function clearTimers(){clearTimeout(timer);clearTimeout(swapTimer);timer=0;swapTimer=0;}
  function schedule(){clearTimers();if(!running||disposed||document.hidden||shouldReduce())return;timer=setTimeout(changePhrase,3200);}
  function changePhrase(){
    if(!running||disposed||document.hidden||shouldReduce())return;
    rotatingWord.classList.add("is-changing");
    swapTimer=setTimeout(()=>{
      if(!running||disposed)return;
      phraseIndex=(phraseIndex+1)%phrases.length;
      rotatingWord.textContent=phrases[phraseIndex];
      rotatingWord.classList.remove("is-changing");schedule();
    },180);
  }
  function start(){if(disposed)return;running=true;if(shouldReduce()){clearTimers();rotatingWord.classList.remove("is-changing");return;}schedule();}
  function stop(){running=false;clearTimers();rotatingWord.classList.remove("is-changing");}
  function onVisibility(){if(document.hidden)stop();else start();}
  function onPreference(){if(shouldReduce()){stop();resetPointer();}else start();}
  document.addEventListener("visibilitychange",onVisibility);
  window.addEventListener("ooc:preferenceschange",onPreference);
  reduced.addEventListener?.("change",onPreference);
  window.addEventListener("pagehide",()=>{
    disposed=true;stop();resetPointer();
    document.removeEventListener("visibilitychange",onVisibility);
    window.removeEventListener("ooc:preferenceschange",onPreference);
    reduced.removeEventListener?.("change",onPreference);
    window.removeEventListener("pointermove",onPointerMove);
    window.removeEventListener("pointerleave",resetPointer);
    window.removeEventListener("blur",resetPointer);
    navigation?.removeEventListener("click",activate);
    utility?.removeEventListener("click",activate);
  },{once:true});
  start();
})();