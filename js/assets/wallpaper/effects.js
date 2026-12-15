/* Low-cost canvas renderer: ambient stars and tapered, animated comet flames */
(() => {
  "use strict";
  const cfg=window.OOCWallpaper?.config;
  if(!cfg)return;
  const TAU=Math.PI*2;
  const random=(min,max)=>min+Math.random()*(max-min);

  class Renderer{
    constructor(canvas){
      this.canvas=canvas;
      this.ctx=canvas?.getContext("2d",{alpha:true,desynchronized:true})||canvas?.getContext("2d",{alpha:true});
      this.width=0;this.height=0;this.dpr=1;this.pixelRatio=window.devicePixelRatio||1;this.physicalWidth=0;this.physicalHeight=0;
      this.stars=[];this.groups=[];
      this.lastFrame=0;this.lastTime=0;
      this.running=false;this.raf=0;this.disposed=false;
      this.quality="full";this.slowFrames=0;this.adaptiveLite=false;
      this.frame=this.frame.bind(this);this.resize=this.resize.bind(this);
      if(!this.ctx)return;
      this.resize();
      if("ResizeObserver" in window){
        this.observer=new ResizeObserver(this.resize);
        this.observer.observe(canvas.parentElement||canvas);
      }
      window.addEventListener("resize",this.resize,{passive:true});
      this.seedStars();
    }

    getFrameRate(){
      const active=this.groups.length>0;
      if(active)return this.adaptiveLite?40:(this.quality==="economy"?cfg.mobileFps:cfg.desktopFps);
      return this.quality==="economy"?cfg.mobileIdleFps:cfg.idleFps;
    }

    resize(){
      if(this.disposed||!this.ctx)return;
      const rect=this.canvas.getBoundingClientRect();
      const width=Math.max(1,rect.width),height=Math.max(1,rect.height);
      const oldWidth=this.width,oldHeight=this.height;
      const pixelRatio=window.devicePixelRatio||1;
      const limit=this.quality==="economy"?cfg.economyDpr:cfg.maxDpr;
      const dpr=Math.min(pixelRatio,limit);
      if(width===this.width&&height===this.height&&dpr===this.dpr&&pixelRatio===this.pixelRatio)return;
      const sx=oldWidth?width/oldWidth:1,sy=oldHeight?height/oldHeight:1;
      if(oldWidth&&oldHeight&&(sx!==1||sy!==1)){
        const trailScale=Math.min(sx,sy);
        for(const group of this.groups){
          group.fromX*=sx;group.toX*=sx;group.control1X*=sx;group.control2X*=sx;
          group.fromY*=sy;group.toY*=sy;group.control1Y*=sy;group.control2Y*=sy;
          group.trailLength*=trailScale;
        }
      }
      this.width=width;this.height=height;this.dpr=dpr;this.pixelRatio=pixelRatio;
      this.physicalWidth=width*pixelRatio;this.physicalHeight=height*pixelRatio;
      this.canvas.width=Math.max(1,Math.round(width*dpr));
      this.canvas.height=Math.max(1,Math.round(height*dpr));
      this.ctx.setTransform(dpr,0,0,dpr,0,0);
      this.seedStars();
    }

    seedStars(){
      const count=this.adaptiveLite
        ?Math.min(cfg.adaptiveStars,this.quality==="economy"?cfg.mobileStars:cfg.desktopStars)
        :(this.quality==="economy"?cfg.mobileStars:cfg.desktopStars);
      this.stars=Array.from({length:count},()=>({
        x:Math.random()*this.width,y:Math.random()*this.height,
        radius:random(.35,.95),phase:random(0,TAU),
        speed:random(.00035,.00085),alpha:random(.12,.42),drift:random(-.012,.012)
      }));
    }

    setQuality(value){
      const next=value==="economy"?"economy":"full";
      if(this.quality===next)return;
      this.quality=next;
      this.resize();
      this.seedStars();
    }

    addConstellation(delay=0,index=0,total=1){
      if(this.disposed||this.groups.length>=cfg.maxComets)return false;
      const width=this.width,height=this.height,aspect=width/Math.max(1,height);
      const angleRange=aspect<.85
        ?[cfg.portraitAngleMin,cfg.portraitAngleMax]
        :aspect>1.2
          ?[cfg.landscapeAngleMin,cfg.landscapeAngleMax]
          :[cfg.squareAngleMin,cfg.squareAngleMax];
      const angle=random(...angleRange)*Math.PI/180;
      const ux=-Math.cos(angle),uy=Math.sin(angle);
      const nx=Math.sin(angle),ny=Math.cos(angle);
      const coverage=Math.max(.25,Math.min(1,cfg.cometLaneCoverage));
      const laneSpan=(Math.abs(nx)*width+Math.abs(ny)*height)*coverage;
      const lane=total<=1?0:((index/(total-1))-.5)*laneSpan;
      const jitter=laneSpan*cfg.cometLaneJitter*(Math.random()-.5);
      const offset=lane+jitter;
      const centerX=width*.5+nx*offset,centerY=height*.5+ny*offset;
      const margin=Math.min(width,height)*.16+24;
      const extent=(Math.abs(ux)*width+Math.abs(uy)*height)*.5+margin;
      const fromX=centerX-ux*extent,fromY=centerY-uy*extent;
      const toX=centerX+ux*extent,toY=centerY+uy*extent;
      const dx=toX-fromX,dy=toY-fromY,distance=Math.hypot(dx,dy)||1;
      const curve=random(-.055,.055)*Math.min(width,height);
      const control1X=fromX+dx*.32+nx*curve,control1Y=fromY+dy*.32+ny*curve;
      const control2X=fromX+dx*.68-nx*curve*.72,control2Y=fromY+dy*.68-ny*curve*.72;
      const depth=random(.12,.98),speed=random(cfg.cometSpeedMin,cfg.cometSpeedMax);
      const duration=Math.max(cfg.minCometDuration,Math.min(cfg.maxCometDuration,distance/speed*1000));
      const trailLength=Math.max(90,Math.min(330,Math.min(width,height)*random(.13,.23)));
      const launchDelay=Math.max(0,delay);
      this.groups.push({
        start:performance.now()+launchDelay,duration,fromX,toX,fromY,toY,
        control1X,control1Y,control2X,control2Y,
        depth,scale:.54+depth*.8,opacity:.36+depth*.62,seed:random(0,TAU),
        trailLength,flameFlex:.72+depth*.72,flameStrength:random(.7,1.4),
        particleCount:Math.floor(random(2,6)),fps:Math.floor(random(40,61)),
        launchAngle:angle
      });
      this.groups.sort((a,b)=>a.depth-b.depth);
      return{delay:launchDelay,duration};
    }

    cubic(a,b,c,d,t){
      const u=1-t;
      return u*u*u*a+3*u*u*t*b+3*u*t*t*c+t*t*t*d;
    }

    drawStar(x,y,r,alpha,rotation){
      const c=this.ctx;
      c.globalAlpha=alpha;c.fillStyle="#eaf1fc";c.beginPath();
      for(let point=0;point<8;point++){
        const angle=rotation+point*Math.PI/4;
        const radius=point%2===0?r:r*.34;
        const px=x+Math.cos(angle)*radius,py=y+Math.sin(angle)*radius;
        if(point===0)c.moveTo(px,py);else c.lineTo(px,py);
      }
      c.closePath();c.fill();
    }

    drawConstellation(group,now){
      const c=this.ctx;
      const frameStep=1000/(group.fps||60);
      const visualNow=Math.floor(now/frameStep)*frameStep;
      const elapsed=visualNow-group.start;
      if(elapsed<0)return false;
      const t=Math.max(0,Math.min(1,elapsed/group.duration));
      const eased=t*t*(3-2*t);
      const x=this.cubic(group.fromX,group.control1X,group.control2X,group.toX,eased);
      const y=this.cubic(group.fromY,group.control1Y,group.control2Y,group.toY,eased);
      const fade=Math.min(1,t*6,(1-t)*6);
      const scale=group.scale,phase=visualNow*.0034+group.seed,flex=group.flameFlex;
      const dx=group.toX-group.fromX,dy=group.toY-group.fromY;
      const directionLength=Math.hypot(dx,dy)||1;
      const ux=dx/directionLength,uy=dy/directionLength,nx=-uy,ny=ux;
      const length=group.trailLength*scale;
      const sway=Math.sin(phase*1.17)*13*flex*scale;
      const fineSway=Math.sin(phase*1.91+1.2)*6*flex*scale;
      const flicker=.86+.14*Math.sin(phase*2.15);
      const rootX=x-ux*length,rootY=y-uy*length;
      const middleX=x-ux*length*.49+nx*sway;
      const middleY=y-uy*length*.49+ny*sway;
      const width=7.2*scale*flicker*group.flameStrength;

      c.save();
      c.globalCompositeOperation="source-over";
      c.globalAlpha=fade*group.opacity;

      const flame=c.createLinearGradient(rootX,rootY,x,y);
      flame.addColorStop(0,"rgba(128,165,220,0)");
      flame.addColorStop(.28,"rgba(139,177,233,.09)");
      flame.addColorStop(.66,"rgba(183,210,248,.3)");
      flame.addColorStop(1,"rgba(247,250,255,.82)");
      c.beginPath();c.moveTo(x,y);
      c.bezierCurveTo(
        x-ux*length*.16+nx*width*.3,y-uy*length*.16+ny*width*.3,
        middleX+nx*(width*1.38+sway*.18),middleY+ny*(width*1.38+sway*.18),
        rootX+nx*width*.38,rootY+ny*width*.38
      );
      c.quadraticCurveTo(
        rootX-ux*length*.055+nx*fineSway*.24,
        rootY-uy*length*.055+ny*fineSway*.24,
        rootX-nx*width*.36,rootY-ny*width*.36
      );
      c.bezierCurveTo(
        middleX-nx*(width*1.22-fineSway*.12),middleY-ny*(width*1.22-fineSway*.12),
        x-ux*length*.15-nx*width*.18,y-uy*length*.15-ny*width*.18,
        x,y
      );
      c.closePath();c.fillStyle=flame;c.fill();

      const core=c.createLinearGradient(rootX,rootY,x,y);
      core.addColorStop(0,"rgba(255,255,255,0)");
      core.addColorStop(.58,"rgba(220,234,255,.1)");
      core.addColorStop(1,"rgba(255,255,255,.94)");
      c.globalAlpha=fade*group.opacity*.74;
      c.beginPath();c.moveTo(rootX+nx*width*.12,rootY+ny*width*.12);
      c.quadraticCurveTo(middleX+nx*fineSway*.2,middleY+ny*fineSway*.2,x,y);
      c.strokeStyle=core;c.lineWidth=Math.max(.7,1.45*scale);c.lineCap="round";c.stroke();

      if(!this.adaptiveLite){
        for(let tongue=0;tongue<(group.flameStrength>1.08?3:1);tongue++){
          const offset=tongue===0?1:-1;
          const ratio=.38+tongue*.12;
          const tx=x-ux*length*ratio,ty=y-uy*length*ratio;
          const wave=Math.sin(phase*1.7+tongue*2.3)*7*scale;
          c.globalAlpha=fade*group.opacity*.28;
          c.beginPath();c.moveTo(tx,ty);
          c.quadraticCurveTo(
            tx-ux*length*.18+nx*(wave+offset*4*scale),
            ty-uy*length*.18+ny*(wave+offset*4*scale),
            tx-ux*length*.34+nx*(wave*.35),
            ty-uy*length*.34+ny*(wave*.35)
          );
          c.strokeStyle="rgba(205,225,252,.7)";
          c.lineWidth=.75*scale;c.lineCap="round";c.stroke();
        }
      }

      const particleCount=this.adaptiveLite?2:Math.min(cfg.maxTrailParticles,group.particleCount);
      for(let i=0;i<particleCount;i++){
        const u=(i/particleCount+(visualNow*.000075+i*.173+group.seed)%1)%1;
        const wave=Math.sin(phase*1.6-u*8+i)*3.6*scale;
        const px=rootX+(x-rootX)*u+nx*wave,py=rootY+(y-rootY)*u+ny*wave;
        const pulse=.5+.5*Math.sin(phase*2.4+i*1.8);
        c.globalAlpha=fade*group.opacity*pulse*(.22+u*.68);
        c.fillStyle=i===particleCount-1?"#ffffff":"#d9e8ff";
        c.beginPath();c.arc(px,py,(.55+(i%3)*.24)*scale,0,TAU);c.fill();
      }

      c.globalAlpha=fade*group.opacity;
      const firstX=x-ux*length*.78+nx*sway*.3;
      const firstY=y-uy*length*.78+ny*sway*.3;
      const secondX=x-ux*length*.4-nx*fineSway*.3;
      const secondY=y-uy*length*.4-ny*fineSway*.3;
      c.beginPath();c.moveTo(firstX,firstY);
      c.quadraticCurveTo(middleX+nx*sway*.15,middleY+ny*sway*.15,secondX,secondY);
      c.lineTo(x-ux*length*.035,y-uy*length*.035);
      c.strokeStyle="rgba(219,232,251,.48)";c.lineWidth=.72*scale;c.stroke();
      this.drawStar(firstX,firstY,1.55*scale,fade*group.opacity*.62,phase*.24);
      this.drawStar(secondX,secondY,1.9*scale,fade*group.opacity*.76,phase*.24+1);
      this.drawStar(x-ux*length*.035,y-uy*length*.035,2.55*scale,fade*group.opacity,phase*.24+2);

      c.globalAlpha=fade*group.opacity*.8;c.fillStyle="#f7fbff";
      c.beginPath();c.arc(x,y,3.2*scale,0,TAU);c.fill();
      c.restore();
      return t>=1;
    }

    frame(now){
      if(!this.running||this.disposed||!this.ctx)return;
      this.raf=requestAnimationFrame(this.frame);
      if(now-this.lastFrame<1000/this.getFrameRate())return;

      const frameStart=performance.now();
      const delta=this.lastTime?Math.min(80,now-this.lastTime):16;
      this.lastFrame=now;this.lastTime=now;
      const c=this.ctx;
      c.clearRect(0,0,this.width,this.height);

      for(const star of this.stars){
        star.phase+=star.speed*delta;
        star.y+=star.drift*delta;
        if(star.y< -2)star.y=this.height+2;
        if(star.y>this.height+2)star.y=-2;
        c.globalAlpha=star.alpha*(.7+.3*Math.sin(star.phase));
        c.fillStyle="#dfe8f7";
        c.fillRect(star.x,star.y,star.radius,star.radius);
      }
      c.globalAlpha=1;
      for(let i=0;i<this.groups.length;){
        if(this.drawConstellation(this.groups[i],now))this.groups.splice(i,1);
        else i++;
      }

      const frameCost=performance.now()-frameStart;
      if(frameCost>8){
        this.slowFrames++;
        if(this.slowFrames>=3&&!this.adaptiveLite){
          this.adaptiveLite=true;
          this.stars.length=Math.min(this.stars.length,cfg.adaptiveStars);
        }
      }else{
        this.slowFrames=Math.max(0,this.slowFrames-1);
      }
    }

    start(){
      if(this.running||this.disposed||!this.ctx)return;
      this.running=true;this.lastFrame=0;this.lastTime=0;
      this.raf=requestAnimationFrame(this.frame);
    }
    stop(){
      this.running=false;
      if(this.raf)cancelAnimationFrame(this.raf);
      this.raf=0;
    }
    clear(){
      this.groups.length=0;
      if(this.ctx)this.ctx.clearRect(0,0,this.width,this.height);
    }
    dispose(){
      this.stop();this.disposed=true;this.observer?.disconnect();
      window.removeEventListener("resize",this.resize);
      this.clear();this.stars.length=0;
    }
  }
  window.OOCWallpaper.Renderer=Renderer;
})();