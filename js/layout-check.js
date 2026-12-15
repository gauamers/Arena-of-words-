"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = file => fs.readFileSync(file, "utf8");
const exists = file => fs.existsSync(file);
const html = read("index.html");
const style = read("css/style.css");
const responsive = read("css/responsive.css");
const workflow = read(".github/workflows/jekyll-docker.yml");
const jsFiles = [
  "js/system/system.js",
  "js/system/behavior.js",
  "js/system/lobby.js",
  "js/system/visualization.js",
  "js/system/languageengine.js",
  "js/assets/wallpaper/config.js",
  "js/assets/wallpaper/eligibility.js",
  "js/assets/wallpaper/effects.js",
  "js/assets/wallpaper/system.js"
];
let passed = 0;
const check = (name, condition) => {
  assert.ok(condition, name);
  passed += 1;
  process.stdout.write("PASS " + name + "\n");
};
const balanced = source => {
  let depth = 0;
  for (const ch of source) {
    if (ch === "{") depth += 1;
    if (ch === "}") depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
};

check("main document and both style layers are present",
  exists("index.html") && exists("css/style.css") && exists("css/responsive.css"));
check("viewport keeps native zoom available",
  /<meta name="viewport"[^>]*user-scalable=yes/i.test(html) && !/maximum-scale\s*=\s*1/i.test(html));
check("document contains one lobby and one accessible dialog",
  (html.match(/class="lobby"/g) || []).length === 1 &&
  /<dialog[^>]+aria-labelledby="window-title"[^>]+aria-describedby="window-copy"/i.test(html));
check("lobby, hero, navigation and dialog have explicit layout regions",
  ["grid-template-areas", "hero", "navigation", ".section-window", ".window__frame"].every(x => style.includes(x) || responsive.includes(x)));
check("fluid design tokens and reusable layout primitives exist",
  ["--gutter", "--space-1", "--space-6", "--content-max", ".adaptive-shell", ".adaptive-grid"].every(x => style.includes(x)));
check("layout uses grid, flex and intrinsic sizing primitives",
  style.includes("display: grid") && style.includes("display: flex") &&
  style.includes("repeat(auto-fit") && responsive.includes("minmax("));
check("container queries exist for hero and modal content",
  style.includes("container-name: hero") && responsive.includes("@container hero") &&
  style.includes("container-name: panel") && responsive.includes("@container panel"));
check("adaptive compositions cover phone, tablet, desktop and ultrawide",
  responsive.includes("@media (max-width: 599px)") &&
  responsive.includes("@media (min-width: 600px) and (max-width: 899px)") &&
  responsive.includes("@media (min-width: 900px)") &&
  responsive.includes("@media (min-width: 1440px)") &&
  responsive.includes("@media (min-width: 1920px)"));
check("touch landscape phones and short desktop windows have distinct compositions",
  responsive.includes("(pointer: coarse) and (orientation: landscape) and (min-width: 560px) and (max-height: 620px)") &&
  responsive.includes("(orientation: landscape) and (max-height: 620px) and (min-width: 600px)") &&
  responsive.includes('html:not([data-visual-profile="touch-landscape"]) .lobby'));
check("touch desktop-site mode is classified centrally and receives a portrait composition",
  read("js/system/visualization.js").includes('profile = "touch-desktop-portrait"') &&
  responsive.includes('html[data-visual-profile="touch-desktop-portrait"] .lobby') &&
  responsive.includes('html[data-visual-profile="touch-desktop-portrait"] .section-window'));
check("touch landscape, compact windows and near-square displays have dedicated layouts",
  responsive.includes("(pointer: coarse) and (orientation: landscape) and (min-width: 560px)") &&
  responsive.includes("(min-width: 600px) and (max-width: 899px) and (orientation: landscape)") &&
  read("js/system/visualization.js").includes('profile = "touch-square"') &&
  responsive.includes('html[data-visual-profile="touch-square"] .lobby'));
check("browser matrix emulates touch and includes desktop-site phone dimensions",
  read("js/responsive-browser-check.js").includes("Emulation.setTouchEmulationEnabled") &&
  read("js/responsive-browser-check.js").includes("smartphone desktop-site portrait") &&
  read("js/responsive-browser-check.js").includes("touch foldable near-square"));
check("modal is bounded by viewport and its content can scroll internally",
  style.includes("max-height: min(88dvh, 54rem)") &&
  style.includes("overscroll-behavior: contain") && style.includes("overflow: auto"));
check("global zoom hacks are absent",
  !/^\s*zoom\s*:/mi.test(style + "\n" + responsive) &&
  !/transform\s*:\s*scale\([^)]*\)\s*!important/mi.test(style + "\n" + responsive));
check("global horizontal overflow is clipped without hiding page content",
  /overflow-x:\s*clip/i.test(style) && !/body\s*\{[^}]*overflow:\s*hidden/i.test(style));
check("interactive motion and reduced-motion support are retained",
  style.includes(".lobby-button.is-pressing") &&
  style.includes(".button-wave") &&
  style.includes(".section-window.is-opening") &&
  style.includes("@media (prefers-reduced-motion: reduce)"));
check("panel and backdrop animations remain coordinated",
  style.includes("@keyframes window-constellation-enter") &&
  style.includes("@keyframes window-constellation-exit") &&
  style.includes("@keyframes window-backdrop-enter") &&
  style.includes("@keyframes window-backdrop-exit"));
check("cool constellation background and canvas are preserved",
  html.includes('id="ambient-canvas"') &&
  style.includes(".ambient-field__canvas") &&
  read("js/assets/wallpaper/effects.js").includes("ctx.lineTo(b.x,b.y)"));
check("primary and secondary controls use the established cool white surfaces",
  style.includes("rgb(255 255 255 / 99%)") &&
  style.includes("#f5f8fc") &&
  style.includes("#eaf6ff") &&
  !/#(?:e94f69|ff8c78|f15d78|a94379)/i.test(style));
check("Visualization Core loads before the visual modules and lobby",
  html.indexOf("./js/system/visualization.js") > html.indexOf("./js/system/behavior.js") &&
  html.indexOf("./js/system/visualization.js") < html.indexOf("./js/system/lobby.js"));
check("Visualization Core classifies viewport, orientation and input capabilities",
  read("js/system/visualization.js").includes("visualViewport") &&
  read("js/system/visualization.js").includes("(pointer: coarse)") &&
  read("js/system/visualization.js").includes("(hover: hover)") &&
  read("js/system/visualization.js").includes("(orientation: portrait)"));
check("Visualization Core observes real component dimensions and publishes policies",
  read("js/system/visualization.js").includes("ResizeObserver") &&
  read("js/system/visualization.js").includes("OutOfContextVisualization") &&
  ["SHOW","HIDE","COLLAPSE","REPOSITION","RESIZE","REORDER","SIMPLIFY","ALTERNATIVE"].every(x => read("js/system/visualization.js").includes(x)));
check("P0 through P3 priorities are assigned to actual interface elements",
  ["data-visual-priority=\"P0\"","data-visual-priority=\"P1\"","data-visual-priority=\"P2\"","data-visual-priority=\"P3\""].every(x => html.includes(x)) &&
  read("js/system/visualization.js").includes("if (priority === \"P0\") return \"SHOW\""));
check("desktop title has no forced line break and can wrap at natural word boundaries",
  !/<h1[^>]*>[\s\S]*?<br\s*\/?>([\s\S]*?)<\/h1>/i.test(html) &&
  style.includes(".hero__title-first") && style.includes("flex-wrap: wrap") && responsive.includes("flex-wrap: nowrap"));
check("editorial type tokens and complete interactive button states exist",
  style.includes("--font-display") && style.includes("--font-ui") &&
  style.includes("--type-heading") && style.includes(".lobby-button:active") &&
  style.includes(".lobby-button:disabled") && style.includes(".lobby-button:focus-visible"));
check("dialog has dedicated phone sheet and landscape side-panel compositions",
  responsive.includes("section-window.is-opening") &&
  responsive.includes("window-sheet-enter") && responsive.includes("window-side-enter") &&
  responsive.includes('data-visual-profile="touch-desktop-portrait"'));
check("dialog footer presents status rather than non-functional pseudo-actions",
  html.includes("INTERFACE PREVIEW") && !html.includes("DISCOVER MORE"));
check("browser proof captures and repeated open/close checks are included",
  read("js/responsive-browser-check.js").includes("Page.captureScreenshot") &&
  read("js/responsive-browser-check.js").includes("Start a Session dialog did not close cleanly") &&
  read("js/responsive-browser-check.js").includes("Achievements did not open after a previous close"));
check("existing application scripts and modules remain present",
  jsFiles.every(exists));
check("all active JavaScript modules parse",
  jsFiles.every(file => {
    try { new Function(read(file)); return true; } catch { return false; }
  }));
check("existing interaction contracts remain in the lobby and behavior modules",
  read("js/system/lobby.js").includes('data-navigation') &&
  read("js/system/lobby.js").includes("ooc:requestwindowclose") &&
  read("js/system/behavior.js").includes("data-window-close"));
check("central animation director and wallpaper lifecycle remain connected",
  read("js/system/system.js").includes("window.OutOfContextAnimations") &&
  read("js/assets/wallpaper/system.js").includes("api.Renderer"));
check("CSS braces are balanced",
  balanced(style) && balanced(responsive));
check("workflow runs syntax and integrity validation",
  workflow.includes("node --check js/system/lobby.js") && workflow.includes("node --check js/system/visualization.js") &&
  workflow.includes("node js/layout-check.js"));

const auditedEmptyModules = [
  "js/game/challenge.js", "js/game/game.js", "js/system/bots.js",
  "js/system/cards.js", "js/system/damage.js",
  "js/assets/data/english.json", "js/assets/data/gamedata.json", "js/assets/data/spanish.json"
].filter(file => exists(file) && fs.statSync(file).size === 0);
process.stdout.write("\n" + passed + " architectural integrity checks passed.\n");
process.stdout.write("Existing empty modules/data files (not treated as implemented UI): " + auditedEmptyModules.join(", ") + "\n");
