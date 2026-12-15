/* Lightweight canvas star field. */
(() => {
"use strict";
const cfg=window.OOCWallpaper?.config;if(!cfg)return;
const TAU=Math.PI*2,random=(min,max)=>min+Math.random()*(max-min);
class Renderer{
 constructor(canvas){
  this.canvas=canvas;this.ctx=canvas?.getContext("2d",{alpha:true,desynchronized:true})||canvas?.getContext("2d",{alpha:true});
  this.width=0;this.height=0;this.dpr=1;this.stars=[];this.running=false;this.raf=0;this.disposed=false;this.quality="full";this.lastFrame=0;this.lastTime=0;
  this.frame=this.frame.bind(this);this.resize=this.resize.bind(this);if(!this.ctx)return;
  this.resize();
  if("ResizeObserver" in window){this.observer=new ResizeObserver(this.resize);this.observer.observe(canvas.parentElement||canvas);}
  window.addEventListener("resize",this.resize,{passive:true});
 }
 getFrameRate(){return this.running?(this.quality==="economy"?cfg.mobileFps:cfg.desktopFps):(this.quality==="economy"?cfg.mobileIdleFps:cfg.idleFps);}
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
  this.stars=Array.from({length:count},()=>({x:Math.random()*this.width,y:Math.random()*this.height,radius:random(.35,1.05),phase:random(0,TAU),speed:random(.00035,.0009),alpha:random(.12,.4),drift:random(-.012,.012)}));
 }
 setQuality(value){const next=value==="economy"?"economy":"full";if(this.quality===next)return;this.quality=next;this.resize(false);this.seedStars();}
 frame(now){
  if(!this.running||this.disposed||!this.ctx)return;this.raf=requestAnimationFrame(this.frame);
  if(now-this.lastFrame<1000/this.getFrameRate())return;
  const delta=this.lastTime?Math.min(80,now-this.lastTime):16;this.lastFrame=now;this.lastTime=now;
  const ctx=this.ctx;ctx.clearRect(0,0,this.width,this.height);
  for(const star of this.stars){
   star.phase+=star.speed*delta;star.y+=star.drift*delta;
   if(star.y< -2)star.y=this.height+2;if(star.y>this.height+2)star.y=-2;
   ctx.globalAlpha=star.alpha*(.7+.3*Math.sin(star.phase));ctx.fillStyle="#dfe8f7";ctx.fillRect(star.x,star.y,star.radius,star.radius);
  }
  ctx.globalAlpha=1;
 }
 start(){if(this.running||this.disposed||!this.ctx)return;this.running=true;this.lastFrame=0;this.lastTime=0;this.raf=requestAnimationFrame(this.frame);}
 stop(){this.running=false;if(this.raf)cancelAnimationFrame(this.raf);this.raf=0;}
 dispose(){this.stop();this.disposed=true;this.observer?.disconnect();window.removeEventListener("resize",this.resize);this.stars.length=0;this.ctx?.clearRect(0,0,this.width,this.height);}
}
window.OOCWallpaper.Renderer=Renderer;
})();
