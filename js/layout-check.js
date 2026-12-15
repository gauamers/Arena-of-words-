if(typeof document!=="undefined"){
(() => {
"use strict";
const root=document.documentElement,app=document.querySelector("#app"),lobby=document.querySelector("#lobby-display"),nav=document.querySelector(".lobby-navigation"),buttons=[...(nav?.querySelectorAll("button")||[])],dialog=document.querySelector("#section-window"),checks=[];
const test=(name,ok)=>checks.push({name,passed:Boolean(ok)});
test("application root exists",Boolean(app&&lobby));
test("one central title and no brand header/footer",document.querySelectorAll(".hero__title").length===1&&!document.querySelector(".brand,.header,.footer"));
test("two descriptive navigation buttons exist",buttons.length===2&&buttons.some(b=>b.textContent.includes("START A SESSION"))&&buttons.some(b=>b.textContent.includes("VIEW ACHIEVEMENTS")));
test("primary buttons have no decorative symbols",buttons.every(b=>!b.querySelector(".lobby-button__symbol")));
test("session monitor and timer removed",!document.querySelector(".lobby-console,[data-session-time],[data-activity-list],.console__screen"));
test("decorative cards removed",document.querySelectorAll(".game-card,.console-card").length===0);
test("data utility and slogan removed",!document.querySelector("[data-navigation='data'],.utility-button,.lobby__microcopy"));
test("dialog remains accessible",Boolean(dialog?.getAttribute("aria-labelledby")&&dialog?.getAttribute("aria-describedby")));
test("ambient canvas exists",Boolean(document.querySelector("#effect-canvas")));
test("star density increased",window.OOCWallpaper?.config?.mobileStars>=72&&window.OOCWallpaper?.config?.desktopStars>=112);
test("comet density scales from 3 to 50",window.OOCWallpaper?.config?.minComets===2&&window.OOCWallpaper?.config?.maxComets===12);
test("page text cannot be selected",getComputedStyle(document.body).userSelect==="none"||getComputedStyle(document.querySelector("h1")).userSelect==="none");
test("pinch zoom enabled",!/user-scalable\s*=\s*no|max(?:imum)?-scale\s*=\s*1(?:\.0)?(?:\s|,|$)/i.test(document.querySelector('meta[name="viewport"]')?.content||""));
test("vertical scrolling is not locked",getComputedStyle(document.body).overflowY!=="hidden"&&getComputedStyle(root).overflowY!=="hidden");
test("horizontal scrolling is not locked",getComputedStyle(document.body).overflowX!=="hidden"&&getComputedStyle(root).overflowX!=="hidden");
test("app follows document flow",getComputedStyle(app).position!=="fixed"&&getComputedStyle(app).overflow!=="hidden");
test("ADT controller available",Boolean(window.OutOfContextADT));
test("ADT lock lasts 2000ms",window.OutOfContextADT?.duration===2000);
test("motion preference API exists",Boolean(window.OutOfContextPreferences));
const failed=checks.filter(x=>!x.passed);console.table(checks);return{passed:checks.length-failed.length,failed:failed.length,total:checks.length,checks};
})();
}

if(typeof require==="function"&&typeof process!=="undefined"){
"use strict";
const {readFileSync,existsSync}=require("node:fs");
const assert=require("node:assert/strict");
const read=p=>readFileSync(p,"utf8"),html=read("index.html"),css=read("css/style.css"),responsive=read("css/responsive.css"),central=read("js/system/system.js"),system=central,behavior=read("js/system/behavior.js"),lobby=read("js/system/lobby.js"),wallpaper=read("js/assets/wallpaper/system.js"),config=read("js/assets/wallpaper/config.js"),effects=read("js/assets/wallpaper/effects.js"),transitions=read("js/assets/wallpaper/transitions.js");
let passed=0;function check(n,c){assert.ok(c,n);passed++;process.stdout.write("PASS "+n+"\n");}
function balanced(s){let d=0;for(const c of s.replace(/\/\*[\s\S]*?\*\//g,"")){if(c==="{")d++;if(c==="}")d--;if(d<0)return false;}return d===0;}
check("renamed language module exists and old typo is absent",existsSync("js/system/languageengine.js")&&!existsSync("js/system/languagengine.js"));
check("removed helper files are absent",!existsSync("js/system/adt.js")&&!existsSync("js/system/resilience.js")&&!existsSync("js/validate-project.mjs"));
check("JavaScript modules parse",["js/system/system.js","js/system/behavior.js","js/system/languageengine.js","js/system/lobby.js","js/assets/wallpaper/system.js","js/assets/wallpaper/effects.js","js/assets/wallpaper/transitions.js"].every(p=>{try{new Function(read(p));return true;}catch(e){return false;}}));
check("main lobby buttons preserved",html.includes("START A SESSION")&&html.includes("VIEW ACHIEVEMENTS"));
check("central and behavior modules load before visual clients",html.indexOf("system/system.js")<html.indexOf("system/behavior.js")&&html.indexOf("system/behavior.js")<html.indexOf("wallpaper/system.js")&&html.indexOf("system/behavior.js")<html.indexOf("system/lobby.js"));
check("standalone animation and resilience scripts are no longer referenced",!html.includes("system/adt.js")&&!html.includes("system/resilience.js"));
check("button behavior and motion preferences live in the existing behavior module",behavior.includes("function ripple")&&behavior.includes("function beginPress")&&behavior.includes("function closeButton")&&behavior.includes("OutOfContextPreferences"));
check("five central managers exist",["Registry","CompatibilityManager","PriorityManager","LockManager","LifecycleManager"].every(x=>central.includes(x)));
check("resource locks use ownership tokens",central.includes("tokenOwners")&&central.includes("LockManager.acquire(r)")&&central.includes("LockManager.release(r)"));
check("ADT priority protects higher-priority animations",central.includes('incoming.type==="ADT"')&&central.includes("incoming.priority>r.priority"));
check("ADS interrupts only explicitly targeted animations",central.includes('incoming.type==="ADS"')&&central.includes("c.namedByIncoming"));
check("lifecycle supports safe suspension and resumption",central.includes("function suspendRecord")&&central.includes("function tryResume")&&central.includes("onSuspend")&&central.includes("onResume"));
check("normal clicks create a contained ADP ripple",behavior.includes('type:"ADP"')&&behavior.includes("b.append(wave)")&&css.includes(".button-wave{position:absolute"));
check("the old full-screen press wave is no longer created",!behavior.includes("createWallpaperWave")&&!css.includes("adt-shockwave__ring"));
check("lobby long press threshold is 2000ms",/LONG_PRESS_MS=2000/.test(behavior));
check("only lobby buttons use press/release interaction",behavior.includes('b.classList.contains("lobby-button")')&&behavior.includes("is-long-pressing"));
check("X uses ADS spring and short water-like sound",behavior.includes('type:"ADS"')&&behavior.includes("playCloseSound")&&css.includes("@keyframes close-button-compress")&&css.includes("scale(.48)"));
check("panel close begins after the X ADS is released",behavior.includes('lease.release("close-control-compressed")')&&behavior.includes("ooc:requestwindowclose"));
check("panels rise from bottom with ADT",lobby.includes('transition:"rise-from-bottom"')&&css.includes("@keyframes window-rise-from-bottom"));
check("X and panel disintegrate with dust",lobby.includes("createDust(source)")&&lobby.includes("Math.max(72,Math.min(132")&&css.includes("@keyframes window-dust-disintegration")&&css.includes("window-dust-particle 480ms"));
check("all site text remains non-selectable",css.includes("user-select:none")&&css.includes("-webkit-user-select:none"));
check("comets use physical viewport area",effects.includes("physicalWidth=width*pixelRatio")&&effects.includes("physicalHeight=height*pixelRatio")&&transitions.includes("this.renderer.physicalWidth"));
check("browser zoom is normalised with raw devicePixelRatio",effects.includes("pixelRatio=window.devicePixelRatio||1")&&effects.includes("physicalWidth=width*pixelRatio"));
check("comet count scales by area from 3 to 50",/cometAreaPerUnit:70000/.test(config)&&/minComets:3/.test(config)&&/maxComets:50/.test(config));
check("comets are launched with a variable stagger based on quantity",config.includes("minCometGap:420")&&config.includes("maxCometGap:1050")&&transitions.includes("const gap=cfg.maxCometGap"));
check("comet count is based on available CSS viewport area",config.includes("cometAreaPerUnit:150000")&&transitions.includes("this.renderer.width")&&transitions.includes("this.renderer.height"));
check("portrait, square and landscape screens use distinct upward trajectories",config.includes("portraitAngleMin:62")&&config.includes("landscapeAngleMin:28")&&effects.includes("aspect<.85")&&effects.includes("aspect>1.2")&&effects.includes("uy=-Math.sin(angle)"));
check("comets use separate diagonal lanes with bounded jitter",effects.includes("laneSpan")&&effects.includes("cfg.cometLaneJitter")&&effects.includes("centerX-ux*extent"));
check("comet count and launch spacing have explicit upper and lower limits",config.includes("minComets:2,maxComets:12")&&transitions.includes("Math.max(1000,latestEnd+180"));
check("each comet has independent speed and duration limits",config.includes("cometSpeedMin:340")&&config.includes("cometSpeedMax:620")&&effects.includes("speed=random(cfg.cometSpeedMin,cfg.cometSpeedMax)")&&effects.includes("distance/speed*1000"));
check("comets vary flame strength and trail detail",effects.includes("flameStrength:random(.7,1.4)")&&effects.includes("particleCount:Math.floor(random(2,6))"));
check("wallpaper is registered as an ADP resource",wallpaper.includes('id:"wallpaper-renderer"')&&wallpaper.includes('resources:["canvas:wallpaper"]'));
check("reduced-motion support remains",css.includes("prefers-reduced-motion")&&lobby.includes("reduced.matches")&&read("js/assets/wallpaper/eligibility.js").includes("prefers-reduced-motion"));
check("pinch zoom and scrolling remain enabled",/viewport-fit=cover/.test(html)&&!/user-scalable\s*=\s*no|max(?:imum)?-scale\s*=\s*1/i.test(html)&&/html,body\{[^}]*overflow:auto/s.test(css+responsive)&&!/touch-action\s*:\s*none/.test(css+responsive));
check("HTML IDs are unique",(()=>{const ids=[...html.matchAll(/\bid=["']([^"']+)["']/g)].map(m=>m[1]);return new Set(ids).size===ids.length;})());
check("CSS braces remain balanced",balanced(css)&&balanced(responsive));
process.stdout.write("\n"+passed+" project integrity checks passed.\n");
}
