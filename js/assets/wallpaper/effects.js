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
      const profile=Math.random();
      const dropRatio=profile<.2?random(.12,.23):profile<.78?random(.24,.43):random(.44,.6);
      const fromY=this.height*random(.06,.32);
      const toY=Math.min(this.height*.94,fromY+this.height*dropRatio);
      const fromX=this.width*1.16+random(0,this.width*.12);
      const toX=-this.width*.18-random(0,this.width*.1);
      const bend=random(-this.height*.12,this.height*.12);
      const duration=cfg.constellationDuration*random(.88,1.16);
      this.groups.push({
        start:performance.now()+delay,duration,
        fromX,toX,fromY,toY,
        control1X:this.width*random(.62,.88),
        control2X:this.width*random(.02,.3),
        bend,scale:random(.78,1.08),seed:random(0,TAU),
        trailLength:random(205,275)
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
      const x=this.cubic(group.fromX,group.control1X,group.control2X,group.toX,eased);
      const y=this.cubic(
        group.fromY,
        group.fromY+(group.toY-group.fromY)*.25+group.bend,
        group.fromY+(group.toY-group.fromY)*.75-group.bend,
        group.toY,
        eased
      );
      const fade=Math.min(1,t*7,(1-t)*7);
      const s=group.scale;
      const phase=now*.0032+group.seed;
      const sway=Math.sin(phase)*17*s;
      const swayFine=Math.sin(phase*1.73+1.2)*7*s;
      const drift=Math.cos(phase*.72)*10*s;
      const directionX=group.toX-group.fromX;
      const directionY=group.toY-group.fromY;
      const directionLength=Math.hypot(directionX,directionY)||1;
      const unitX=directionX/directionLength;
      const unitY=directionY/directionLength;
      const trailPulse=.92+.08*Math.sin(phase*1.35);
      const trailX=-unitX*group.trailLength*s*trailPulse;
      const trailY=-unitY*group.trailLength*s*trailPulse;
      const tailStart={x:x+trailX+drift*.35,y:y+trailY+sway*.42};
      const controlA={x:x+trailX*.72+drift,y:y+trailY*.72-sway};
      const controlB={x:x+trailX*.32-drift*.45,y:y+trailY*.32+swayFine};
      const tailEnd={x:x,y:y};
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
      const ribbon=c.createLinearGradient(tailStart.x,tailStart.y,x,y);
      ribbon.addColorStop(0,"rgba(155,180,218,0)");
      ribbon.addColorStop(.24,"rgba(157,185,229,.035)");
      ribbon.addColorStop(.58,"rgba(177,202,239,.18)");
      ribbon.addColorStop(.86,"rgba(222,235,255,.62)");
      ribbon.addColorStop(1,"rgba(255,255,255,.98)");
      c.beginPath();c.moveTo(tailStart.x,tailStart.y);
      c.bezierCurveTo(controlA.x,controlA.y,controlB.x,controlB.y,tailEnd.x,tailEnd.y);
      c.strokeStyle=ribbon;c.lineWidth=(11+Math.sin(phase*1.8)*1.7)*s;c.lineCap="round";c.lineJoin="round";
      c.shadowBlur=31*s;c.shadowColor="rgba(174,205,250,.72)";c.stroke();
      const inner=c.createLinearGradient(tailStart.x,tailStart.y,x,y);
      inner.addColorStop(0,"rgba(255,255,255,0)");
      inner.addColorStop(.52,"rgba(207,224,252,.14)");
      inner.addColorStop(1,"rgba(255,255,255,.96)");
      c.beginPath();c.moveTo(tailStart.x+unitY*3*s,tailStart.y-unitX*3*s);
      c.bezierCurveTo(
        controlA.x+unitY*5*s,controlA.y-unitX*5*s,
        controlB.x+unitY*3*s,controlB.y-unitX*3*s,
        x,y
      );
      c.strokeStyle=inner;c.lineWidth=2.15*s;c.shadowBlur=13*s;c.stroke();
      const filamentStart={x:x+trailX*.66,y:y+trailY*.66+swayFine};
      const filament=c.createLinearGradient(filamentStart.x,filamentStart.y,x,y);
      filament.addColorStop(0,"rgba(255,255,255,0)");
      filament.addColorStop(.68,"rgba(220,234,255,.2)");
      filament.addColorStop(1,"rgba(255,255,255,.96)");
      c.beginPath();c.moveTo(filamentStart.x,filamentStart.y);
      c.quadraticCurveTo(
        x+trailX*.34+drift,
        y+trailY*.34-swayFine,
        x-unitX*3*s,y-unitY*3*s
      );
      c.strokeStyle=filament;c.lineWidth=.95*s;c.shadowBlur=9*s;c.stroke();
      for(let i=0;i<12;i++){
        const u=(i/12+((now*.00006+i*.119+group.seed)%1))%1;
        const p=point(u);
        const pulse=.38+.62*Math.sin(now*.008+i*1.53+group.seed);
        const radius=(.5+(i%4)*.28)*s;
        c.globalAlpha=fade*pulse*(.28+u*.68);
        c.fillStyle=i%4===0?"#ffffff":"#c9dcfa";
        c.shadowBlur=(7+u*5)*s;c.shadowColor="rgba(206,226,255,.96)";
        c.beginPath();c.arc(p.x,p.y,radius,0,TAU);c.fill();
      }
      c.globalAlpha=fade;
      const nodes=[
        {x:x+trailX*.82+drift*.35,y:y+trailY*.82+sway*.25,r:1.55*s},
        {x:x+trailX*.43-drift*.2,y:y+trailY*.43-swayFine*.35,r:1.8*s},
        {x:x+trailX*.06,y:y+trailY*.06,r:2.45*s}
      ];
      c.strokeStyle="rgba(218,231,250,.62)";c.lineWidth=.85*s;c.beginPath();
      c.moveTo(nodes[0].x,nodes[0].y);
      c.quadraticCurveTo(
        (nodes[0].x+nodes[1].x)/2+drift,
        (nodes[0].y+nodes[1].y)/2-swayFine,
        nodes[1].x,nodes[1].y
      );
      c.lineTo(nodes[2].x,nodes[2].y);c.stroke();
      nodes.forEach((node,i)=>this.drawStar(node.x,node.y,node.r,fade*(i===2?1:.72),phase*.22+i));
      c.save();c.translate(x-5*s,y+1*s);
      const flame=c.createRadialGradient(0,0,0,0,0,27*s);
      flame.addColorStop(0,"rgba(255,255,255,1)");
      flame.addColorStop(.16,"rgba(228,239,255,.86)");
      flame.addColorStop(.42,"rgba(164,198,246,.34)");
      flame.addColorStop(1,"rgba(151,188,240,0)");
      c.fillStyle=flame;c.beginPath();
      c.ellipse(-4*s,0,25*s,8.5*s,Math.atan2(directionY,directionX),0,TAU);c.fill();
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