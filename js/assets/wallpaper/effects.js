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
      const depth=random(.18,.98);
      const scale=.56+depth*.76;
      const duration=cfg.constellationDuration*(1.18-depth*.32)*random(.92,1.08);
      this.groups.push({
        start:performance.now()+delay,duration,
        fromX,toX,fromY,toY,
        control1X:this.width*random(.62,.88),
        control2X:this.width*random(.02,.3),
        bend,depth,scale,
        opacity:.24+depth*.76,
        blur:(1-depth)*.82,
        flameWidth:.82+depth*.48,
        flameFlex:.72+depth*.72,
        seed:random(0,TAU),
        trailLength:random(185,255)*(.76+depth*.42)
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
      const depthOpacity=group.opacity;
      const sway=Math.sin(phase)*17*s;
      const swayFine=Math.sin(phase*1.73+1.2)*7*s;
      const drift=Math.cos(phase*.72)*10*s;
      const directionX=group.toX-group.fromX;
      const directionY=group.toY-group.fromY;
      const directionLength=Math.hypot(directionX,directionY)||1;
      const unitX=directionX/directionLength;
      const unitY=directionY/directionLength;
      const trailPulse=.9+.1*Math.sin(phase*1.35);
      const trailX=-unitX*group.trailLength*s*trailPulse;
      const trailY=-unitY*group.trailLength*s*trailPulse;
      const tailStart={x:x+trailX+drift*.35,y:y+trailY+sway*.42};
      const controlA={x:x+trailX*.72+drift,y:y+trailY*.72-sway};
      const controlB={x:x+trailX*.32-drift*.45,y:y+trailY*.32+swayFine};
      const tailEnd={x:x,y:y};

      const basePoint=(u)=>{
        const v=1-u;
        return {
          x:v*v*v*tailStart.x+3*v*v*u*controlA.x+3*v*u*u*controlB.x+u*u*u*tailEnd.x,
          y:v*v*v*tailStart.y+3*v*v*u*controlA.y+3*v*u*u*controlB.y+u*u*u*tailEnd.y
        };
      };
      const point=(u,offset=0)=>{
        const p=basePoint(u);
        const before=basePoint(Math.max(0,u-.012));
        const after=basePoint(Math.min(1,u+.012));
        const dx=after.x-before.x,dy=after.y-before.y;
        const length=Math.hypot(dx,dy)||1;
        const normalX=-dy/length,normalY=dx/length;
        const ripple=(
          Math.sin(phase*1.85-u*17+offset)*1.8+
          Math.sin(phase*3.1-u*29+offset*.63)*1.05
        )*group.flameFlex*s;
        return {x:p.x+normalX*ripple,y:p.y+normalY*ripple};
      };

      c.save();
      c.globalAlpha=fade*depthOpacity;
      c.globalCompositeOperation="lighter";
      if ("filter" in c && group.blur>0) c.filter=`blur(${group.blur.toFixed(2)}px)`;

      const paintFlameRibbon=(baseWidth,phaseOffset,alpha,inner=false)=>{
        const left=[],right=[];
        const steps=36;
        for(let i=0;i<=steps;i++){
          const u=i/steps;
          const p=point(u,phaseOffset);
          const before=point(Math.max(0,u-.014),phaseOffset);
          const after=point(Math.min(1,u+.014),phaseOffset);
          const dx=after.x-before.x,dy=after.y-before.y;
          const length=Math.hypot(dx,dy)||1;
          const normalX=-dy/length,normalY=dx/length;
          const envelope=Math.pow(Math.max(0,Math.sin(Math.PI*u)),inner?.58:.72);
          const flicker=.72+.28*Math.sin(phase*2.2+u*13+phaseOffset);
          const waviness=Math.sin(phase*1.55-u*22+phaseOffset)*group.flameFlex*s*(.35+u*.65);
          const width=(.35+baseWidth*envelope*flicker)*group.flameWidth*s;
          const centre=waviness+(inner?-1.3:0)*s;
          left.push({x:p.x+normalX*(centre+width),y:p.y+normalY*(centre+width)});
          right.push({x:p.x+normalX*(centre-width),y:p.y+normalY*(centre-width)});
        }
        c.beginPath();
        c.moveTo(left[0].x,left[0].y);
        for(let i=1;i<left.length;i++)c.lineTo(left[i].x,left[i].y);
        for(let i=right.length-1;i>=0;i--)c.lineTo(right[i].x,right[i].y);
        c.closePath();
        const gradient=c.createLinearGradient(tailStart.x,tailStart.y,x,y);
        if(inner){
          gradient.addColorStop(0,"rgba(255,255,255,0)");
          gradient.addColorStop(.38,"rgba(206,224,252,.025)");
          gradient.addColorStop(.76,"rgba(226,238,255,.26)");
          gradient.addColorStop(1,"rgba(255,255,255,.88)");
          c.shadowBlur=12*s;
          c.shadowColor="rgba(221,237,255,.86)";
        }else{
          gradient.addColorStop(0,"rgba(119,159,216,0)");
          gradient.addColorStop(.2,"rgba(128,166,221,.025)");
          gradient.addColorStop(.53,"rgba(150,187,237,.13)");
          gradient.addColorStop(.82,"rgba(190,214,247,.34)");
          gradient.addColorStop(1,"rgba(246,250,255,.76)");
          c.shadowBlur=(19+group.depth*17)*s;
          c.shadowColor="rgba(154,192,248,.68)";
        }
        c.globalAlpha=fade*depthOpacity*alpha;
        c.fillStyle=gradient;
        c.fill();
      };

      paintFlameRibbon(10.8,0,1,false);
      paintFlameRibbon(4.1,2.25,.78,true);
      paintFlameRibbon(2.2,-2.6,.38,true);

      for(let strand=0;strand<3;strand++){
        const phaseOffset=strand*2.1+group.seed;
        const start=point(.16+strand*.12,phaseOffset);
        const middle=point(.55+strand*.08,phaseOffset);
        const end=point(.91,phaseOffset);
        const strandGradient=c.createLinearGradient(start.x,start.y,end.x,end.y);
        strandGradient.addColorStop(0,"rgba(255,255,255,0)");
        strandGradient.addColorStop(.65,"rgba(196,218,250,.12)");
        strandGradient.addColorStop(1,"rgba(255,255,255,.74)");
        c.globalAlpha=fade*depthOpacity*(.22+group.depth*.2);
        c.beginPath();
        c.moveTo(start.x,start.y);
        c.quadraticCurveTo(middle.x+swayFine*.14,middle.y-drift*.12,end.x,end.y);
        c.strokeStyle=strandGradient;
        c.lineWidth=(.8+strand*.34)*s;
        c.lineCap="round";
        c.shadowBlur=7*s;
        c.stroke();
      }

      for(let i=0;i<14;i++){
        const u=(i/14+((now*.000065+i*.113+group.seed)%1))%1;
        const p=point(u,group.seed+i*.31);
        const pulse=.32+.68*Math.sin(now*.009+i*1.47+group.seed);
        const radius=(.48+(i%4)*.3)*s;
        c.globalAlpha=fade*depthOpacity*pulse*(.18+u*.76);
        c.fillStyle=i%4===0?"#ffffff":"#d4e5ff";
        c.shadowBlur=(6+u*8)*s;
        c.shadowColor="rgba(219,235,255,.98)";
        c.beginPath();
        c.arc(p.x,p.y,radius,0,TAU);
        c.fill();
      }

      c.globalAlpha=fade*depthOpacity;
      const nodes=[
        {x:x+trailX*.82+drift*.35,y:y+trailY*.82+sway*.25,r:1.45*s},
        {x:x+trailX*.43-drift*.2,y:y+trailY*.43-swayFine*.35,r:1.7*s},
        {x:x+trailX*.06,y:y+trailY*.06,r:2.35*s}
      ];
      c.strokeStyle="rgba(218,231,250,.62)";
      c.lineWidth=.8*s;
      c.beginPath();
      c.moveTo(nodes[0].x,nodes[0].y);
      c.quadraticCurveTo(
        (nodes[0].x+nodes[1].x)/2+drift,
        (nodes[0].y+nodes[1].y)/2-swayFine,
        nodes[1].x,nodes[1].y
      );
      c.lineTo(nodes[2].x,nodes[2].y);
      c.stroke();
      nodes.forEach((node,i)=>this.drawStar(
        node.x,node.y,node.r,fade*depthOpacity*(i===2?1:.68),phase*.22+i
      ));

      c.save();
      c.translate(x-5*s,y+1*s);
      const flame=c.createRadialGradient(0,0,0,0,0,27*s);
      flame.addColorStop(0,"rgba(255,255,255,1)");
      flame.addColorStop(.16,"rgba(228,239,255,.88)");
      flame.addColorStop(.42,"rgba(164,198,246,.34)");
      flame.addColorStop(1,"rgba(151,188,240,0)");
      c.fillStyle=flame;
      c.beginPath();
      c.ellipse(-4*s,0,25*s,8.5*s,Math.atan2(directionY,directionX),0,TAU);
      c.fill();
      c.restore();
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
      this.groups.sort((a,b)=>a.depth-b.depth);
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