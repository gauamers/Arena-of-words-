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
      const phase=now*.0032+group.seed;
      const sway=Math.sin(phase)*17*s;
      const swayFine=Math.sin(phase*1.73+1.2)*7*s;
      const drift=Math.cos(phase*.72)*10*s;
      const tailStart={x:x-242*s,y:y+31*s+sway*.48};
      const controlA={x:x-168*s,y:y-39*s+sway+drift};
      const controlB={x:x-72*s,y:y+47*s-swayFine};
      const tailEnd={x:x+8*s,y:y};
      const point=(u)=>{
        const v=1-u;
        return {
          x:v*v*v*tailStart.x+3*v*v*u*controlA.x+3*v*u*u*controlB.x+u*u*u*tailEnd.x,
          y:v*v*v*tailStart.y+3*v*v*u*controlA.y+3*v*u*u*controlB.y+u*u*u*tailEnd.y
        };
      };
      c.save();
      c.globalAlpha=fade;
      c.globalCompositeOperation="lighter";
      const ribbon=c.createLinearGradient(tailStart.x,tailStart.y,x+10*s,y);
      ribbon.addColorStop(0,"rgba(155,180,218,0)");
      ribbon.addColorStop(.28,"rgba(157,185,229,.035)");
      ribbon.addColorStop(.62,"rgba(177,202,239,.17)");
      ribbon.addColorStop(.88,"rgba(222,235,255,.58)");
      ribbon.addColorStop(1,"rgba(255,255,255,.96)");
      c.beginPath();c.moveTo(tailStart.x,tailStart.y);
      c.bezierCurveTo(controlA.x,controlA.y,controlB.x,controlB.y,tailEnd.x,tailEnd.y);
      c.strokeStyle=ribbon;c.lineWidth=13*s;c.lineCap="round";c.lineJoin="round";
      c.shadowBlur=30*s;c.shadowColor="rgba(174,205,250,.68)";c.stroke();
      const inner=c.createLinearGradient(tailStart.x,tailStart.y,x,y);
      inner.addColorStop(0,"rgba(255,255,255,0)");
      inner.addColorStop(.55,"rgba(207,224,252,.12)");
      inner.addColorStop(1,"rgba(255,255,255,.9)");
      c.beginPath();c.moveTo(tailStart.x+4*s,tailStart.y-3*s);
      c.bezierCurveTo(controlA.x,controlA.y-7*s,controlB.x,controlB.y+5*s,tailEnd.x+4*s,tailEnd.y);
      c.strokeStyle=inner;c.lineWidth=2.1*s;c.shadowBlur=12*s;c.stroke();
      const filament=c.createLinearGradient(x-150*s,y+sway,x,y);
      filament.addColorStop(0,"rgba(255,255,255,0)");
      filament.addColorStop(.7,"rgba(220,234,255,.16)");
      filament.addColorStop(1,"rgba(255,255,255,.92)");
      c.beginPath();c.moveTo(x-150*s,y+sway);
      c.quadraticCurveTo(x-73*s,y-24*s-swayFine,x+3*s,y);
      c.strokeStyle=filament;c.lineWidth=.85*s;c.shadowBlur=8*s;c.stroke();
      for(let i=0;i<9;i++){
        const u=(i/9+((now*.000055+i*.137)%1))%1;
        const p=point(u);
        const pulse=.45+.55*Math.sin(now*.009+i*1.7);
        const radius=(.55+(i%3)*.35)*s;
        c.globalAlpha=fade*pulse*(.35+u*.58);
        c.fillStyle=i%3===0?"#ffffff":"#c9dcfa";
        c.shadowBlur=9*s;c.shadowColor="rgba(206,226,255,.9)";
        c.beginPath();c.arc(p.x,p.y,radius,0,TAU);c.fill();
      }
      c.globalAlpha=fade;
      const nodes=[
        {x:x-37*s,y:y+8*s+sway*.18,r:1.55*s},
        {x:x-18*s,y:y-10*s+sway*.12,r:1.8*s},
        {x:x+1*s,y:y,r:2.45*s}
      ];
      c.strokeStyle="rgba(218,231,250,.58)";c.lineWidth=.85*s;c.beginPath();
      c.moveTo(nodes[0].x,nodes[0].y);c.quadraticCurveTo(x-18*s,y+2*s+sway*.2,nodes[1].x,nodes[1].y);c.lineTo(nodes[2].x,nodes[2].y);c.stroke();
      nodes.forEach((node,i)=>this.drawStar(node.x,node.y,node.r,fade*(i===2?1:.72),now*.0007+i));
      c.save();c.translate(x-5*s,y+1*s);
      const flame=c.createRadialGradient(0,0,0,0,0,25*s);
      flame.addColorStop(0,"rgba(255,255,255,1)");
      flame.addColorStop(.16,"rgba(228,239,255,.82)");
      flame.addColorStop(.42,"rgba(164,198,246,.3)");
      flame.addColorStop(1,"rgba(151,188,240,0)");
      c.fillStyle=flame;c.beginPath();c.ellipse(-4*s,0,24*s,8*s,-.2+sway*.002,0,TAU);c.fill();
      c.restore();c.restore();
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