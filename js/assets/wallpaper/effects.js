/* Animated constellation field: stars connected by restrained, shifting light. */
(() => {
"use strict";
const cfg=window.OOCWallpaper?.config;if(!cfg)return;
const TAU=Math.PI*2,random=(min,max)=>min+Math.random()*(max-min);
const palette=["#72d7e8","#9d91ff","#f18eae","#f3c47b","#8ed9bd"];
class Renderer{
 constructor(canvas){
  this.canvas=canvas;this.ctx=canvas?.getContext("2d",{alpha:true,desynchronized:true})||canvas?.getContext("2d",{alpha:true});
  this.width=0;this.height=0;this.dpr=1;this.stars=[];this.running=false;this.raf=0;this.disposed=false;this.quality="full";this.lastFrame=0;this.lastTime=0;
  this.frame=this.frame.bind(this);this.resize=this.resize.bind(this);if(!this.ctx)return;
  this.resize();
  if("ResizeObserver" in window){this.observer=new ResizeObserver(this.resize);this.observer.observe(canvas.parentElement||canvas);}
  window.addEventListener("resize",this.resize,{passive:true});
 }
 getFrameRate(){return this.quality==="economy"?cfg.mobileFps:cfg.desktopFps;}
 resize(seed=true){
  if(this.disposed||!this.ctx)return;
  const rect=this.canvas.getBoundingClientRect(),width=Math.max(1,rect.width),height=Math.max(1,rect.height);
  const ratio=window.devicePixelRatio||1,limit=this.quality==="economy"?cfg.economyDpr:cfg.maxDpr,dpr=Math.min(ratio,limit);
  if(width===this.width&&height===this.height&&dpr===this.dpr)return;
  this.width=width;this.height=height;this.dpr=dpr;this.canvas.width=Math.max(1,Math.round(width*dpr));this.canvas.height=Math.max(1,Math.round(height*dpr));
  this.ctx.setTransform(dpr,0,0,dpr,0,0);if(seed)this.seedStars();
 }
 seedStars(){
  const count=this.quality==="economy"?cfg.mobileStars:cfg.desktopStars;
  this.stars=Array.from({length:count},()=>({x:Math.random()*this.width,y:Math.random()*this.height,radius:random(.8,1.8),phase:random(0,TAU),speed:random(.00025,.0007),alpha:random(.34,.78),driftX:random(-.009,.009),driftY:random(-.009,.009),color:palette[Math.floor(Math.random()*palette.length)]}));
 }
 setQuality(value){const next=value==="economy"?"economy":"full";if(this.quality===next)return;this.quality=next;this.resize(false);this.seedStars();}
 frame(now){
  if(!this.running||this.disposed||!this.ctx)return;this.raf=requestAnimationFrame(this.frame);
  if(now-this.lastFrame<1000/this.getFrameRate())return;
  const delta=this.lastTime?Math.min(80,now-this.lastTime):16;this.lastFrame=now;this.lastTime=now;
  const ctx=this.ctx;ctx.clearRect(0,0,this.width,this.height);
  const maxDistance=Math.min(qualityDistance(this.width,this.height,this.quality),Math.max(92,this.width*.19));
  for(const star of this.stars){
   star.phase+=star.speed*delta;star.x+=star.driftX*delta;star.y+=star.driftY*delta;
   if(star.x< -4)star.x=this.width+4;if(star.x>this.width+4)star.x=-4;
   if(star.y< -4)star.y=this.height+4;if(star.y>this.height+4)star.y=-4;
  }
  for(let i=0;i<this.stars.length;i++){
   const a=this.stars[i];let links=0;
   for(let j=i+1;j<this.stars.length;j++){
    const b=this.stars[j],dx=a.x-b.x,dy=a.y-b.y,distance=Math.hypot(dx,dy);
    if(distance>maxDistance||links>=3)continue;
    ctx.globalAlpha=(1-distance/maxDistance)*.22;
    ctx.strokeStyle=a.color;ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();links++;
   }
  }
  for(const star of this.stars){
   const pulse=.72+.28*Math.sin(star.phase);
   ctx.globalAlpha=star.alpha*pulse;ctx.fillStyle=star.color;
   ctx.shadowColor=star.color;ctx.shadowBlur=star.radius*5;
   ctx.beginPath();ctx.arc(star.x,star.y,star.radius*pulse,0,TAU);ctx.fill();
  }
  ctx.shadowBlur=0;ctx.globalAlpha=1;
 }
 start(){if(this.running||this.disposed||!this.ctx)return;this.running=true;this.lastFrame=0;this.lastTime=0;this.raf=requestAnimationFrame(this.frame);}
 stop(){this.running=false;if(this.raf)cancelAnimationFrame(this.raf);this.raf=0;}
 dispose(){this.stop();this.disposed=true;this.observer?.disconnect();window.removeEventListener("resize",this.resize);this.stars.length=0;this.ctx?.clearRect(0,0,this.width,this.height);}
}
function qualityDistance(width,height,quality){return quality==="economy"?118:Math.min(178,Math.max(128,Math.hypot(width,height)*.12));}
window.OOCWallpaper.Renderer=Renderer;
})();