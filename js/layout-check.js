if(typeof document!=="undefined"){
(() => {
"use strict";
const root=document.documentElement,app=document.querySelector("#app"),lobby=document.querySelector("#lobby-display"),nav=document.querySelector(".lobby-navigation"),buttons=[...(nav?.querySelectorAll("button")||[])],dialog=document.querySelector("#section-window"),checks=[];
const test=(name,ok)=>checks.push({name,passed:Boolean(ok)});
test("application root exists",Boolean(app&&lobby));
test("one central title and no brand header/footer",document.querySelectorAll(".hero__title").length===1&&!document.querySelector(".brand,.header,.footer"));
test("two descriptive navigation buttons exist",buttons.length===2&&buttons.some(b=>b.textContent.includes("START A SESSION"))&&buttons.some(b=>b.textContent.includes("VIEW ACHIEVEMENTS")));
test("navigation buttons have fluid widths",Boolean(nav)&&buttons.every(b=>getComputedStyle(b).minWidth==="0px"));
test("button labels can wrap to fit their width",buttons.every(b=>getComputedStyle(b.querySelector(".lobby-button__label")).whiteSpace==="normal"));
test("dialog remains accessible",Boolean(dialog?.getAttribute("aria-labelledby")&&dialog?.getAttribute("aria-describedby")));
test("ambient canvas exists",Boolean(document.querySelector("#ambient-canvas")));
test("star field settings load",window.OOCWallpaper?.config?.desktopStars>=100&&window.OOCWallpaper?.config?.mobileStars>=60);
test("pinch zoom remains enabled",!document.querySelector('meta[name="viewport"]')?.content.includes("user-scalable=no")&&!document.querySelector('meta[name="viewport"]')?.content.includes("maximum-scale=1"));
test("vertical scrolling is not locked",getComputedStyle(document.body).overflowY!=="hidden"&&getComputedStyle(root).overflowY!=="hidden");
test("horizontal scrolling is not locked",getComputedStyle(document.body).overflowX!=="hidden"&&getComputedStyle(root).overflowX!=="hidden");
test("app follows document flow",getComputedStyle(app).position!=="fixed"&&getComputedStyle(app).overflow!=="hidden");
test("animation director is available",Boolean(window.OutOfContextAnimations));
test("motion preference API exists",Boolean(window.OutOfContextPreferences));
const failed=checks.filter(x=>!x.passed);console.table(checks);return{passed:checks.length-failed.length,failed:failed.length,total:checks.length,checks};
})();
}
if(typeof require==="function"&&typeof process!=="undefined"){
"use strict";
const {readFileSync,existsSync}=require("node:fs"),assert=require("node:assert/strict");
const read=p=>readFileSync(p,"utf8"),html=read("index.html"),css=read("css/style.css"),responsive=read("css/responsive.css"),central=read("js/system/system.js"),behavior=read("js/system/behavior.js"),lobby=read("js/system/lobby.js"),wallpaper=read("js/assets/wallpaper/system.js"),config=read("js/assets/wallpaper/config.js"),effects=read("js/assets/wallpaper/effects.js");
let passed=0;function check(name,condition){assert.ok(condition,name);passed++;process.stdout.write("PASS "+name+"\n");}
function balanced(source){let depth=0;for(const char of source){if(char==="{")depth++;if(char==="}")depth--;if(depth<0)return false;}return depth===0;}
check("renamed language module exists and old typo is absent",existsSync("js/system/languageengine.js")&&!existsSync("js/system/languagengine.js"));
check("removed helper files remain absent",!existsSync("js/system/adt.js")&&!existsSync("js/system/resilience.js")&&!existsSync("js/validate-project.mjs"));
check("obsolete visual scheduler is removed",!existsSync("js/assets/wallpaper/transitions.js")&&!html.includes("wallpaper/transitions.js"));
check("JavaScript modules parse",["js/system/system.js","js/system/behavior.js","js/system/languageengine.js","js/system/lobby.js","js/assets/wallpaper/config.js","js/assets/wallpaper/eligibility.js","js/assets/wallpaper/effects.js","js/assets/wallpaper/system.js"].every(path=>{try{new Function(read(path));return true;}catch(error){return false;}}));
check("main navigation labels are preserved",html.includes("START A SESSION")&&html.includes("VIEW ACHIEVEMENTS"));
check("animation director loads before visual clients",html.indexOf("system/system.js")<html.indexOf("system/behavior.js")&&html.indexOf("system/behavior.js")<html.indexOf("wallpaper/system.js"));
check("wallpaper lifecycle uses one renderer",wallpaper.includes("api.Renderer")&&!wallpaper.includes("Sequence")&&!wallpaper.includes("triggerConstellation"));
check("renderer is limited to the ambient star field",effects.includes("seedStars()")&&effects.includes("this.stars")&&!effects.includes("groups")&&!effects.includes("drawConstellation"));
check("wallpaper settings contain rendering and star-density values",config.includes("desktopStars:120")&&config.includes("mobileStars:76")&&config.length<500);
check("close-control state is cleared after activation",behavior.includes('b.classList.remove("is-close-activating")')&&!behavior.includes('b.classList.add("is-close-activating")'));
check("close action releases its lease before requesting closure",behavior.includes('lease.release("close-control-activated")')&&behavior.includes("ooc:requestwindowclose"));
check("panel closing state resets after the transition",lobby.includes('dialog.classList.remove("is-closing")')&&lobby.includes("closing=false"));
check("panel opening and closing transitions remain coordinated",css.includes("@keyframes window-soft-enter")&&css.includes("@keyframes window-soft-exit"));
check("desktop typography scales with viewport",css.includes("10.5vw")&&css.includes("1.05rem")&&css.includes("4.4rem"));
check("navigation buttons use quarter-viewport sizing",css.includes("flex:0 1 25vw")&&responsive.includes("flex-basis:25vw"));
check("small-screen layout rules are present",responsive.includes("@media(max-width:560px)")&&responsive.includes("@media(max-height:560px)"));
check("zoom and touch scrolling remain available",html.includes("user-scalable=yes")&&!html.includes("maximum-scale=1")&&!css.includes("touch-action:none")&&!responsive.includes("touch-action:none"));
check("CSS braces remain balanced",balanced(css)&&balanced(responsive));

check("constellation renderer draws colored stars and connecting lines",effects.includes("palette=")&&effects.includes("ctx.lineTo(b.x,b.y)")&&effects.includes("shadowBlur"));
check("opening and closing synchronize background visibility",lobby.includes('document.body.classList.add("panel-active")')&&lobby.includes('document.body.classList.remove("panel-active")')&&css.includes("body.panel-active .app")&&css.includes("body.panel-active .ambient-field"));
check("panel transition animates the complete dialog including its outline",css.includes("@keyframes window-constellation-enter")&&css.includes("@keyframes window-constellation-exit"));
check("primary button uses a cool textured white surface",responsive.includes(".lobby-button--primary::before")&&responsive.includes("#ffffff")&&responsive.includes("repeating-linear-gradient"));
check("navigation is vertically stacked and centred",responsive.includes("flex-direction:column")&&responsive.includes("align-items:center")&&responsive.includes("lobby-navigation{width:min(82vw,380px)"));
check("subtitle is larger and closer to title on phones",responsive.includes("font-size:clamp(1rem,3.7vw,1.25rem)")&&responsive.includes("margin-top:12px"));
check("buttons are white with dark text at every viewport",responsive.includes("color:#101722")&&responsive.includes("background:linear-gradient(145deg,#fff"));
check("responsive sizing covers compact phones, tablet, laptop and large desktop",responsive.includes("@media(max-width:380px)")&&responsive.includes("@media(max-width:900px)")&&responsive.includes("@media(min-width:1200px)")&&responsive.includes("@media(min-width:1900px)"));

process.stdout.write("\n"+passed+" project integrity checks passed.\n");
}

check("cold palette excludes warm coral, pink and amber accents",effects.includes('"#72d7e8","#9d91ff","#8ab8ff","#8ed9bd","#b7c8ff"')&&css.includes("--accent-cold:#79d9f2")&&css.includes("#477fd4")&&!css.slice(css.lastIndexOf("/* Cool accent system")).includes("#e94f69"));
check("responsive layout has centralized phone, tablet, laptop and desktop sizing",responsive.includes("RESPONSIVE LAYOUT CONTROL")&&responsive.includes("@media(min-width:1500px)")&&responsive.includes("@media(min-width:761px)")&&responsive.includes("@media(max-width:560px)"));
check("mobile text and button labels have readable minimum sizes",responsive.includes("font-size:clamp(.68rem,2.8vw,.82rem)")&&responsive.includes("font-size:clamp(.76rem,2vw,1rem)"));
check("large-screen title, subtitle and controls scale up together",responsive.includes("font-size:clamp(8rem,10vw,13.5rem)")&&responsive.includes("font-size:clamp(1.05rem,1.15vw,1.35rem)")&&responsive.includes("min-height:76px"));
