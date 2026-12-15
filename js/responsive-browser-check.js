"use strict";
const assert=require("node:assert/strict");
const {spawn,spawnSync}=require("node:child_process");
const fs=require("node:fs");
const http=require("node:http");
const os=require("node:os");
const path=require("node:path");
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const candidates=["google-chrome","google-chrome-stable","chromium","chromium-browser"];
const browser=candidates.find(name=>spawnSync("which",[name],{stdio:"ignore"}).status===0);
if(!browser)throw new Error("Headless Chromium/Chrome is required for viewport matrix tests.");
const mime={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".json":"application/json; charset=utf-8"};
const root=process.cwd();
const proofDir=path.join(root,"visual-proof");
fs.mkdirSync(proofDir,{recursive:true});
const server=http.createServer((req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,"http://localhost").pathname);
    const relative=pathname==="/"?"index.html":pathname.replace(/^\/+/,"");
    const file=path.resolve(root,relative);
    if(!file.startsWith(root+path.sep)&&file!==path.join(root,"index.html")){res.writeHead(403).end("Forbidden");return;}
    if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end("Not found");return;}
    res.writeHead(200,{"content-type":mime[path.extname(file)]||"application/octet-stream"});
    fs.createReadStream(file).pipe(res);
  }catch{res.writeHead(400).end("Bad request");}
});
const pending=new Map();let commandId=0,socket;
function command(method,params={}){
  const id=++commandId;
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>{pending.delete(id);reject(new Error("CDP timeout: "+method));},10000);
    pending.set(id,{resolve,reject,timeout,method});
    socket.send(JSON.stringify({id,method,params}));
  });
}
async function evaluate(expression){
  const response=await command("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
  if(response.exceptionDetails)throw new Error(response.exceptionDetails.text||"Browser evaluation failed");
  return response.result?.value;
}
async function setViewport(width,height,mobile,touch=false){
  const params={width,height,deviceScaleFactor:1,mobile};
  if(mobile)params.screenOrientation={type:width>=height?"landscapePrimary":"portraitPrimary",angle:width>=height?90:0};
  await command("Emulation.setDeviceMetricsOverride",params);
  await command("Emulation.setTouchEmulationEnabled",{enabled:touch,maxTouchPoints:touch?5:1});
  await wait(100);
}
const snapshotExpression=[
"(() => {",
" const rect = selector => { const el=document.querySelector(selector); if(!el)return null; const r=el.getBoundingClientRect(); return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}; };",
" const nav=document.querySelector('.lobby-navigation'); const navStyle=getComputedStyle(nav);",
" const labels=[...document.querySelectorAll('.lobby-button__label')]; const buttons=[...document.querySelectorAll('.lobby-button')];",
" return {width:innerWidth,height:innerHeight,scrollWidth:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth),",
" navDisplay:navStyle.display,navDirection:navStyle.flexDirection,navColumns:navStyle.gridTemplateColumns,areas:getComputedStyle(document.querySelector('.lobby')).gridTemplateAreas,pointer:matchMedia('(pointer: coarse)').matches?'coarse':'fine',profile:document.documentElement.dataset.visualProfile,navDecision:nav.dataset.visualDecision,dialogDecision:document.querySelector('#section-window').dataset.visualDecision,",
" hero:rect('.hero'),nav:rect('.lobby-navigation'),title:rect('.hero__title'),titleScrollWidth:document.querySelector('.hero__title').scrollWidth,titleClientWidth:document.querySelector('.hero__title').clientWidth,subtitle:rect('.hero__subline'),",
" buttons:buttons.map(b=>{const r=b.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};}),",
" labelFits:labels.every((el,i)=>el.scrollWidth<=buttons[i].clientWidth+1),",
" labelFont:labels.length?parseFloat(getComputedStyle(labels[0]).fontSize):0,subtitleFont:parseFloat(getComputedStyle(document.querySelector('.hero__subline')).fontSize)};",
"})()"
].join("\n");
const modalExpression=[
"(() => {",
" const d=document.querySelector('#section-window');",
" const measure=()=>{const r=d.getBoundingClientRect();const c=d.querySelector('.window__close').getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,closeLeft:c.left,closeRight:c.right,closeTop:c.top,closeBottom:c.bottom};};",
" if(d.open){return new Promise(resolve=>d.addEventListener('close',()=>{d.showModal();const result=measure();d.addEventListener('close',()=>resolve(result),{once:true});d.close();},{once:true}));}",
" d.showModal();const result=measure();",
" return new Promise(resolve=>{d.addEventListener('close',()=>resolve(result),{once:true});d.close();});",
"})()"
].join("\n");
async function inspect(label,width,height,mobile,expected,touch=false){
  await setViewport(width,height,mobile,touch);
  const snap=await evaluate(snapshotExpression);
  assert.ok(snap,label+": snapshot missing");
  const proofNames=["smartphone standard","smartphone landscape","smartphone desktop-site portrait","tablet portrait","compact notebook","ultrawide"];
  if(proofNames.includes(label)){
    const shot=await command("Page.captureScreenshot",{format:"png",fromSurface:true,captureBeyondViewport:false});
    const name=label.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
    fs.writeFileSync(path.join(proofDir,name+".png"),Buffer.from(shot.data,"base64"));
  }
  assert.ok(snap.scrollWidth<=snap.width+1,label+": unexpected horizontal overflow");
  assert.ok(snap.hero?.width>0&&snap.nav?.width>0,label+": primary layout region missing");
  assert.ok(snap.profile,label+": Visualization Core profile was not assigned");
  assert.ok(snap.navDecision && snap.dialogDecision,label+": presentation decisions were not assigned");
  assert.ok(snap.buttons.length===2&&snap.buttons.every(b=>b.width>0&&b.height>=44),label+": navigation targets are missing or too small");
  assert.ok(snap.buttons.every(b=>b.left>=-1&&b.right<=snap.width+1),label+": button extends beyond viewport");
  assert.ok(snap.labelFits,label+": button label overflows its control");
  assert.ok(snap.titleScrollWidth<=snap.titleClientWidth+1,label+": title text overflows its available title container");
  assert.ok(snap.subtitleFont>=16,label+": subtitle is below 16 CSS pixels");
  assert.ok(snap.labelFont>=14,label+": button label is below 14 CSS pixels");
  assert.ok(snap.title.bottom<=snap.subtitle.top+2,label+": subtitle overlaps title");
  if(expected==="phone-portrait"){
    assert.equal(snap.navDisplay,"flex",label+": phone navigation should use flex");
    assert.equal(snap.navDirection,"column",label+": phone actions should be stacked");
    assert.ok(snap.hero.bottom<=snap.nav.top+2,label+": phone actions should sit below the hero");
  }else if(expected==="tablet-portrait"){
    assert.equal(snap.navDisplay,"grid",label+": tablet navigation should use a two-up grid");
    assert.equal(snap.navColumns.trim().split(/\s+/).length,2,label+": tablet should have two action columns");
  }else if(expected==="mobile-desktop"){
    assert.equal(snap.pointer,"coarse",label+": touch input was not detected");
    assert.equal(snap.profile,"touch-desktop-portrait",label+": desktop-site phone profile was not selected");
    assert.equal(snap.dialogDecision,"ALTERNATIVE",label+": mobile dialog alternative was not selected");
    assert.equal(snap.navDisplay,"flex",label+": mobile desktop-site navigation should use flex");
    assert.equal(snap.navDirection,"column",label+": mobile desktop-site actions should be stacked");
    assert.ok(snap.hero.bottom<=snap.nav.top+2,label+": mobile desktop-site should restore a vertical composition");
  }else if(expected==="touch-landscape"){
    assert.equal(snap.pointer,"coarse",label+": touch input was not detected");
    assert.equal(snap.profile,"touch-landscape",label+": touch landscape profile was not selected");
    assert.equal(snap.dialogDecision,"RESIZE",label+": compact side-panel policy was not selected");
    assert.equal(snap.navDisplay,"grid",label+": touch landscape should use a paired action rail");
    assert.equal(snap.navColumns.trim().split(/\s+/).length,2,label+": touch landscape should have two action columns");
  }else if(expected==="wide-layout"){
    assert.ok(snap.hero.right<=snap.nav.left+2,label+": wide layout should use separate hero and action columns: "+JSON.stringify({profile:snap.profile,pointer:snap.pointer,areas:snap.areas,hero:snap.hero,nav:snap.nav,navDisplay:snap.navDisplay,navDirection:snap.navDirection,navColumns:snap.navColumns}));
  }
  const modal=await evaluate(modalExpression);
  assert.ok(modal.left>=-1&&modal.right<=snap.width+1,label+": modal exceeds horizontal viewport");
  assert.ok(modal.top>=-1&&modal.bottom<=snap.height+1,label+": modal exceeds vertical viewport");
  assert.ok(modal.closeLeft>=modal.left&&modal.closeRight<=modal.right+1&&modal.closeTop>=modal.top&&modal.closeBottom<=modal.bottom+1,label+": modal close control is outside panel");
  process.stdout.write("PASS "+label+" ("+width+"x"+height+" CSS px)\n");
}
(async()=>{
  const address=await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",()=>resolve(server.address()));});
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),"outext-chrome-"));
  const portFile=path.join(profile,"DevToolsActivePort");
  const child=spawn(browser,["--headless=new","--no-sandbox","--disable-gpu","--disable-dev-shm-usage","--no-first-run","--no-default-browser-check","--disable-background-networking","--disable-extensions","--disable-features=Translate,BackForwardCache","--no-zygote","--remote-debugging-address=127.0.0.1","--remote-debugging-port=0","--hide-scrollbars","--user-data-dir="+profile,"about:blank"],{stdio:["ignore","ignore","pipe"]});
  const browserErrors=[];
  child.stderr?.on("data",chunk=>browserErrors.push(String(chunk)));
  let browserSpawnError=null;
  child.once("error",error=>{browserSpawnError=error;});
  try{
    for(let i=0;i<250&&!fs.existsSync(portFile);i++){
      if(child.exitCode!==null)throw new Error("Browser exited before DevTools started (code "+child.exitCode+"). "+browserErrors.join("").slice(-2500));
      if(browserSpawnError)throw new Error("Browser could not start: "+browserSpawnError.message);
      await wait(100);
    }
    assert.ok(fs.existsSync(portFile),"Chrome DevTools did not start. "+browserErrors.join("").slice(-3000));
    const port=Number(fs.readFileSync(portFile,"utf8").split(/\s+/)[0]);
    let targets;
    for(let i=0;i<50;i++){try{targets=await(await fetch("http://127.0.0.1:"+port+"/json/list")).json();if(targets.some(t=>t.type==="page"))break;}catch{await wait(100);}}
    const target=targets?.find(t=>t.type==="page");
    assert.ok(target?.webSocketDebuggerUrl,"Chrome page target was not created.");
    socket=new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{socket.addEventListener("open",resolve,{once:true});socket.addEventListener("error",reject,{once:true});});
    socket.addEventListener("message",event=>{
      const message=JSON.parse(String(event.data));if(!message.id||!pending.has(message.id))return;
      const item=pending.get(message.id);pending.delete(message.id);clearTimeout(item.timeout);
      if(message.error)item.reject(new Error(item.method+": "+message.error.message));else item.resolve(message.result||{});
    });
    await command("Page.enable");await command("Runtime.enable");
    await command("Page.navigate",{url:"http://127.0.0.1:"+address.port+"/index.html"});
    for(let i=0;i<100;i++){if(await evaluate("document.readyState==='complete'").catch(()=>false))break;await wait(50);}
    await evaluate("document.fonts && document.fonts.ready");await wait(180);
    const matrix=[
      {name:"extra-small smartphone",width:280,height:560,mobile:true,expected:"phone-portrait"},
      {name:"small smartphone",width:320,height:568,mobile:true,expected:"phone-portrait"},
      {name:"compact smartphone",width:360,height:640,mobile:true,expected:"phone-portrait"},
      {name:"smartphone standard",width:375,height:812,mobile:true,expected:"phone-portrait"},
      {name:"smartphone 390",width:390,height:844,mobile:true,expected:"phone-portrait"},
      {name:"smartphone large",width:430,height:932,mobile:true,expected:"phone-portrait"},
      {name:"smartphone landscape",width:844,height:390,mobile:true,expected:"touch-landscape",touch:true},
      {name:"smartphone landscape compact",width:640,height:360,mobile:true,expected:"touch-landscape",touch:true},
      {name:"smartphone desktop-site portrait",width:980,height:2178,mobile:false,expected:"mobile-desktop",touch:true},
      {name:"touch foldable near-square",width:800,height:800,mobile:false,expected:"tablet-portrait",touch:true},
      {name:"compact desktop window",width:800,height:700,mobile:false,expected:"wide-layout"},
      {name:"tablet portrait",width:768,height:1024,mobile:true,expected:"tablet-portrait"},
      {name:"tablet landscape",width:1024,height:768,mobile:true,expected:"wide-layout"},
      {name:"compact notebook",width:1280,height:720,mobile:false,expected:"wide-layout"},
      {name:"desktop",width:1440,height:900,mobile:false,expected:"wide-layout"},
      {name:"large desktop",width:1920,height:1080,mobile:false,expected:"wide-layout"},
      {name:"ultrawide",width:2560,height:1080,mobile:false,expected:"wide-layout"}
    ];
    for(const item of matrix)await inspect(item.name,item.width,item.height,item.mobile,item.expected,Boolean(item.touch));
    /* Exercise the same delegated open/close path used by real mouse and touch clicks. */
    await evaluate("document.querySelector('[data-navigation=play]').click()");
    await wait(470);
    let interaction=await evaluate("(() => { const d=document.querySelector('#section-window'); const b=document.querySelector('[data-navigation=play]'); return {open:d.open,active:document.body.classList.contains('panel-active'),title:document.querySelector('#window-title').textContent,classes:[...d.classList],buttonDisabled:b.disabled,buttonAriaDisabled:b.getAttribute('aria-disabled'),central:!!window.OutOfContextAnimations,animationState:window.OutOfContextAnimations?.getState()}; })()");
    assert.ok(interaction.open&&interaction.active&&interaction.title==="The arena is waiting.", "Start a Session did not open its dialog: "+JSON.stringify(interaction));
    interaction=await evaluate("new Promise(resolve=>{const d=document.querySelector('#section-window');let finished=false;const report=()=>{if(finished)return;finished=true;requestAnimationFrame(()=>resolve({open:d.open,active:document.body.classList.contains('panel-active'),classes:[...d.classList],animationState:window.OutOfContextAnimations?.getState()}));};d.addEventListener('close',report,{once:true});document.querySelector('[data-window-close]').click();setTimeout(report,1200);})");
    assert.ok(!interaction.open&&!interaction.active,"Start a Session dialog did not close cleanly: "+JSON.stringify(interaction));
    await evaluate("document.querySelector('[data-navigation=achievements]').click()");
    await wait(470);
    interaction=await evaluate("({open:document.querySelector('#section-window').open,active:document.body.classList.contains('panel-active'),title:document.querySelector('#window-title').textContent})");
    assert.ok(interaction.open&&interaction.active&&interaction.title==="Every insight leaves a trace.", "Achievements did not open after a previous close");
    interaction=await evaluate("new Promise(resolve=>{const d=document.querySelector('#section-window');let finished=false;const report=()=>{if(finished)return;finished=true;requestAnimationFrame(()=>resolve({open:d.open,active:document.body.classList.contains('panel-active'),classes:[...d.classList],animationState:window.OutOfContextAnimations?.getState()}));};d.addEventListener('close',report,{once:true});document.querySelector('[data-window-close]').click();setTimeout(report,1200);})");
    assert.ok(!interaction.open&&!interaction.active,"Achievements dialog did not close cleanly: "+JSON.stringify(interaction));
    process.stdout.write("PASS repeated user-path open/close interactions\n");

    for(const zoom of [80,90,100,110,125,150,175,200]){
      const width=Math.round(1440/(zoom/100)),height=Math.round(900/(zoom/100));
      await inspect("browser zoom equivalent "+zoom+"%",width,height,false,"wide-layout");
    }
    process.stdout.write("\n25 Chromium viewport/modal scenarios passed. Zoom values use equivalent CSS viewport sizes, not a change to browser zoom settings. Six representative PNG viewport captures are written to visual-proof/.\n");
  }finally{
    try{socket?.close();}catch{}
    for(const item of pending.values()){clearTimeout(item.timeout);item.reject(new Error("Browser session closed"));}
    child.kill("SIGTERM");
    if (child.exitCode === null) {
      await Promise.race([
        new Promise(resolve => child.once("exit", resolve)),
        wait(2500)
      ]);
    }
    if (child.exitCode === null) child.kill("SIGKILL");
    await wait(250);
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(profile,{recursive:true,force:true,maxRetries:10,retryDelay:150});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
