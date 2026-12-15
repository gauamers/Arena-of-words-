/* Canvas renderer: ambient starfield and three linked comet constellations */
(() => {
  "use strict";
  const cfg = window.OOCWallpaper?.config;
  if (!cfg) return;
  const TAU = Math.PI * 2;
  const random = (min,max) => min + Math.random() * (max-min);
  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas?.getContext("2d", {alpha:true});
      this.width = 0; this.height = 0; this.dpr = 1;
      this.stars = []; this.groups = []; this.lastFrame = 0; this.lastTime = 0;
      this.running = false; this.raf = 0; this.disposed = false;
      this.quality = "full";
      if (!this.ctx) return;
      this.resize = this.resize.bind(this);
      this.frame = this.frame.bind(this);
      this.resize();
      if ("ResizeObserver" in window) {
        this.observer = new ResizeObserver(this.resize);
        this.observer.observe(canvas.parentElement || canvas);
      } else window.addEventListener("resize", this.resize, {passive:true});
      this.seedStars();
    }
    resize() {
      if (this.disposed || !this.ctx) return;
      const rect = this.canvas.getBoundingClientRect();
      this.width = Math.max(1, rect.width);
      this.height = Math.max(1, rect.height);
      this.dpr = Math.min(window.devicePixelRatio || 1, cfg.maxDpr);
      this.canvas.width = Math.round(this.width * this.dpr);
      this.canvas.height = Math.round(this.height * this.dpr);
      this.ctx.setTransform(this.dpr,0,0,this.dpr,0,0);
      this.seedStars();
    }
    seedStars() {
      const count = this.quality === "economy" ? cfg.mobileStars : cfg.desktopStars;
      this.stars = Array.from({length:count},(_,i)=>({
        x:Math.random()*this.width,y:Math.random()*this.height,
        radius:random(.35,1.35),phase:random(0,TAU),speed:random(.00035,.0011),
        alpha:random(.16,.62),drift:random(-.025,.025),id:i
      }));
    }
    setQuality(value) {
      if (this.quality === value) return;
      this.quality = value; this.seedStars();
    }
    addConstellation(delay=0,index=0) {
      if (this.disposed || this.groups.length >= cfg.maxConstellations) return false;
      const y = this.height * (.22 + index * .25 + random(-.035,.035));
      const duration = cfg.constellationDuration;
      this.groups.push({
        start:performance.now()+delay,duration,
        fromX:-this.width*.22-random(0,70),toX:this.width*1.22,
        fromY:y,toY:y+random(-this.height*.12,this.height*.12),
        bend:random(-this.height*.11,this.height*.11),
        scale:random(.78,1.08),seed:random(0,TAU)
      });
      return true;
    }
    cubic(a,b,c,d,t) {
      const u=1-t;
      return u*u*u*a+3*u*u*t*b+3*u*t*t*c+t*t*t*d;
    }
    drawStar(x,y,r,alpha,rotation=0) {
      const c=this.ctx;
      c.save();c.translate(x,y);c.rotate(rotation);c.globalAlpha=alpha;
      c.shadowBlur=r*8;c.shadowColor="rgba(228,237,250,.95)";
      c.fillStyle="#f1f5fc";c.beginPath();
      c.moveTo(0,-r*2.5);c.lineTo(r*.42,-r*.42);c.lineTo(r*2.5,0);
      c.lineTo(r*.42,r*.42);c.lineTo(0,r*2.5);c.lineTo(-r*.42,r*.42);
      c.lineTo(-r*2.5,0);c.lineTo(-r*.42,-r*.42);c.closePath();c.fill();
      c.restore();
    }
    drawConstellation(group,now) {
      const c=this.ctx;
      const elapsed=now-group.start;
      const t=Math.max(0,Math.min(1,elapsed/group.duration));
      const eased=t*t*(3-2*t);
      const x=this.cubic(group.fromX,group.fromX+this.width*.28,group.toX-this.width*.28,group.toX,eased);
      const y=this.cubic(group.fromY,group.fromY+group.bend,group.toY-group.bend,group.toY,eased);
      const fade=Math.min(1,t*7,(1-t)*7);
      const s=group.scale;
      const nodes=[
        {x:x,y:y,r:2.2*s},
        {x:x+25*s,y:y-17*s,r:1.65*s},
        {x:x+49*s,y:y+7*s,r:2*s}
      ];
      c.save();c.globalAlpha=fade;
      const tail=c.createLinearGradient(x-190*s,y+35*s,x+15*s,y);
      tail.addColorStop(0,"rgba(170,191,222,0)");
      tail.addColorStop(.52,"rgba(177,199,231,.055)");
      tail.addColorStop(.88,"rgba(215,228,249,.36)");
      tail.addColorStop(1,"rgba(255,255,255,.85)");
      c.strokeStyle=tail;c.lineWidth=9*s;c.lineCap="round";
      c.shadowBlur=24*s;c.shadowColor="rgba(185,211,248,.55)";
      c.beginPath();c.moveTo(x-190*s,y+35*s);c.quadraticCurveTo(x-85*s,y-28*s,x+8*s,y);c.stroke();
      const fine=c.createLinearGradient(x-130*s,y+19*s,x+15*s,y);
      fine.addColorStop(0,"rgba(255,255,255,0)");fine.addColorStop(1,"rgba(255,255,255,.9)");
      c.strokeStyle=fine;c.lineWidth=1.2*s;c.beginPath();c.moveTo(x-130*s,y+19*s);c.quadraticCurveTo(x-55*s,y-12*s,x+12*s,y);c.stroke();
      c.strokeStyle="rgba(218,231,250,.58)";c.lineWidth=.8*s;c.beginPath();
      c.moveTo(nodes[0].x,nodes[0].y);c.lineTo(nodes[1].x,nodes[1].y);c.lineTo(nodes[2].x,nodes[2].y);c.stroke();
      nodes.forEach((node,i)=>this.drawStar(node.x,node.y,node.r,fade*(i===1?.95:.78),now*.0005+i));
      c.save();c.globalAlpha=fade*.55;c.translate(x-5*s,y+1*s);
      const flame=c.createRadialGradient(0,0,0,0,0,19*s);
      flame.addColorStop(0,"rgba(255,255,255,.95)");flame.addColorStop(.18,"rgba(222,235,255,.68)");
      flame.addColorStop(.5,"rgba(151,188,240,.22)");flame.addColorStop(1,"rgba(151,188,240,0)");
      c.fillStyle=flame;c.beginPath();c.ellipse(-3*s,0,19*s,7*s,-.24,0,TAU);c.fill();c.restore();
      c.restore();
      return t>=1;
    }
    frame(now) {
      if (!this.running || this.disposed || !this.ctx) return;
      this.raf=requestAnimationFrame(this.frame);
      if (now-this.lastFrame < 1000/cfg.targetFps) return;
      const delta=this.lastTime?Math.min(48,now-this.lastTime):16;
      this.lastFrame=now;this.lastTime=now;
      const c=this.ctx;c.clearRect(0,0,this.width,this.height);
      for(const star of this.stars){
        star.phase+=star.speed*delta;
        star.y+=star.drift*delta;
        if(star.y< -3)star.y=this.height+3;
        if(star.y>this.height+3)star.y=-3;
        const alpha=star.alpha*(.68+.32*Math.sin(star.phase));
        c.globalAlpha=alpha;c.fillStyle="#dfe8f7";
        c.shadowBlur=star.radius>1?5:0;c.shadowColor="rgba(204,222,250,.7)";
        c.beginPath();c.arc(star.x,star.y,star.radius,0,TAU);c.fill();
      }
      c.globalAlpha=1;c.shadowBlur=0;
      this.groups=this.groups.filter(group=>!this.drawConstellation(group,now));
    }
    start() {
      if(this.running||this.disposed||!this.ctx)return;
      this.running=true;this.lastFrame=0;this.lastTime=0;this.raf=requestAnimationFrame(this.frame);
    }
    stop() {
      this.running=false;if(this.raf)cancelAnimationFrame(this.raf);this.raf=0;
    }
    clear() { this.groups.length=0;if(this.ctx)this.ctx.clearRect(0,0,this.width,this.height); }
    dispose() {
      this.stop();this.disposed=true;this.observer?.disconnect();
      window.removeEventListener("resize",this.resize);this.clear();this.stars.length=0;
    }
  }
  window.OOCWallpaper.Renderer=Renderer;
})();