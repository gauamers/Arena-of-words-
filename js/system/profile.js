/* Local profile and session ledger — no account or network dependency */
(() => {
  "use strict";
  const KEY="ooc.profile.v1";
  const sessionNode=document.querySelector("[data-session-time]");
  const totalNode=document.querySelector("[data-total-time]");
  const activityNode=document.querySelector("[data-activity-list]");
  if(!sessionNode||!totalNode||!activityNode)return;
  const now=Date.now();
  let state={totalSeconds:0,lastVisit:null,events:[]};
  try{
    const saved=JSON.parse(localStorage.getItem(KEY)||"{}");
    if(saved&&typeof saved==="object"){
      state.totalSeconds=Number.isFinite(saved.totalSeconds)?Math.max(0,saved.totalSeconds):0;
      state.lastVisit=Number.isFinite(saved.lastVisit)?saved.lastVisit:null;
      state.events=Array.isArray(saved.events)?saved.events.filter(item=>item&&typeof item.label==="string"&&Number.isFinite(item.at)).slice(0,5):[];
    }
  }catch(error){/* The live session remains usable when storage is unavailable. */}
  let sessionStarted=now;
  let checkpoint=now;
  let sessionSeconds=0;
  let timer=0;
  let disposed=false;
  const format=(seconds)=>{
    const value=Math.max(0,Math.floor(seconds));
    const h=Math.floor(value/3600),m=Math.floor(value%3600/60),s=value%60;
    return [h,m,s].map(part=>String(part).padStart(2,"0")).join(":");
  };
  const timeLabel=(stamp)=>{
    const diff=Math.max(0,Date.now()-stamp);
    if(diff<60000)return "JUST NOW";
    if(diff<3600000)return Math.floor(diff/60000)+"M AGO";
    if(diff<86400000)return Math.floor(diff/3600000)+"H AGO";
    return Math.floor(diff/86400000)+"D AGO";
  };
  function addEvent(label,at=Date.now()){
    state.events.unshift({label,at});
    state.events=state.events.slice(0,4);
  }
  function render(){
    sessionNode.textContent=format(sessionSeconds+(Date.now()-sessionStarted)/1000);
    totalNode.textContent=format(state.totalSeconds);
    activityNode.replaceChildren();
    for(const item of state.events){
      const li=document.createElement("li");li.className="activity-item";
      const marker=document.createElement("span");marker.className="activity-item__marker";marker.setAttribute("aria-hidden","true");
      const label=document.createElement("span");label.className="activity-item__label";label.textContent=item.label;
      const time=document.createElement("time");time.textContent=timeLabel(item.at);time.dateTime=new Date(item.at).toISOString();
      li.append(marker,label,time);activityNode.append(li);
    }
  }
  function persist(){
    if(disposed)return;
    const stamp=Date.now();
    const delta=Math.max(0,Math.floor((stamp-checkpoint)/1000));
    if(delta){state.totalSeconds+=delta;sessionSeconds+=delta;checkpoint=stamp;sessionStarted=stamp;}
    state.lastVisit=stamp;
    try{localStorage.setItem(KEY,JSON.stringify(state));}catch(error){/* Do not interrupt the lobby if storage is full or blocked. */}
    render();
  }
  addEvent("Lobby opened",now);
  render();
  timer=window.setInterval(()=>{
    if(document.hidden)return;
    render();
    if(Date.now()-checkpoint>=15000)persist();
  },1000);
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden){persist();}
    else{checkpoint=Date.now();sessionStarted=checkpoint;render();}
  });
  window.addEventListener("pagehide",()=>{
    if(disposed)return;
    persist();disposed=true;window.clearInterval(timer);
  },{once:true});
})();
