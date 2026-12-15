import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const read = (path) => readFileSync(path, "utf8");
const html = read("index.html");
const style = read("css/style.css");
const responsive = read("css/responsive.css");
const lobby = read("js/system/lobby.js");
const profile = read("js/system/profile.js");
const resilience = read("js/system/resilience.js");
const config = read("js/assets/wallpaper/config.js");
const eligibility = read("js/assets/wallpaper/eligibility.js");
const effects = read("js/assets/wallpaper/effects.js");
const transitions = read("js/assets/wallpaper/transitions.js");
const visualSystem = read("js/assets/wallpaper/system.js");
const browserChecks = read("js/layout-check.js");

let passed = 0;
function check(name, condition) {
  assert.ok(condition, name);
  passed += 1;
  process.stdout.write(`PASS ${name}\n`);
}
const viewport = html.match(/<meta\s+name=["']viewport["']\s+content=["']([^"']+)["']/i)?.[1] || "";
check("viewport metadata exists", Boolean(viewport));
check("pinch zoom remains enabled", !/user-scalable\s*=\s*no|max(?:imum)?-scale\s*=\s*1(?:\.0)?(?:\s|,|$)/i.test(viewport));
check("safe-area viewport mode is enabled", viewport.includes("viewport-fit=cover"));
check("visual stability controller loads first", html.indexOf("resilience.js") >= 0 && html.indexOf("resilience.js") < html.indexOf("wallpaper/config.js"));
check("animation modules load in dependency order", ["config.js","eligibility.js","effects.js","transitions.js","wallpaper/system.js","system/lobby.js"].every((name,i,array)=>html.indexOf(name)<(i===array.length-1?Infinity:html.indexOf(array[i+1]))));
check("two primary actions are present", /data-navigation="play"/.test(html) && /data-navigation="achievements"/.test(html));
check("data access is a separate utility action", /class="utility-button"[^>]*data-navigation="data"/.test(html));
check("only two actions occupy the primary navigation", (html.match(/<button class="lobby-button[^"]*"[^>]*data-navigation=/g)||[]).length===2);
check("three total navigation entry points exist", (html.match(/data-navigation=/g)||[]).length===3);
check("navigation actions expose dialog semantics", (html.match(/aria-haspopup="dialog"/g)||[]).length===3);
check("two visual cards remain present", (html.match(/class="game-card game-card--/g)||[]).length===2);
check("cards are docked in the lower profile console", /class="console__card-dock"/.test(html) && /class="lobby-console"/.test(html));
check("primary actions precede the lower profile console", html.indexOf("class=\"lobby-navigation\"") < html.indexOf("class=\"lobby-console\""));
check("profile panel exposes session and local time", /data-session-time/.test(html) && /data-total-time/.test(html));
check("local activity ledger is implemented", /ooc\.profile\.v1/.test(profile) && /data-activity-list/.test(profile));
check("profile data stays local and handles storage failures", /localStorage/.test(profile) && /catch\(error\)/.test(profile));
check("canvas effect layer is present", /id="effect-canvas"/.test(html));
check("lower card dock has its own orbital environment", /class="console__card-orbit"/.test(html) && /class="console__card-dock"/.test(html));
check("title and subtitle remain in the hero copy", /id="lobby-title"/.test(html) && /data-rotating-word/.test(html));
check("dialog has accessible title and description", /aria-labelledby="window-title"/.test(html) && /aria-describedby="window-copy"/.test(html));
check("safe-area insets are applied independently", /safe-area-inset-left/.test(style) && /safe-area-inset-right/.test(style));
check("small viewport sizing is supported", /100svh/.test(style));
check("short landscape layout is handled", /orientation:landscape/.test(responsive));
check("reduced-motion CSS is present", /prefers-reduced-motion:reduce/.test(style));
check("canvas rendering has a frame-rate cap", /targetFps:\s*40/.test(config));
check("renderer caps device pixel ratio", /maxDpr:\s*1\.5/.test(config));
check("renderer uses a bounded starfield", /desktopStars:\s*76/.test(config) && /mobileStars:\s*38/.test(config));
check("three constellations are sequenced", /maxConstellations:\s*3/.test(config) && /groupStagger/.test(config));
check("constellation path has a multi-node structure", /nodes=\[/.test(effects) && /quadraticCurveTo\([^;]*nodes\[1\]/.test(effects) && /lineTo\(nodes\[2\]/.test(effects));
check("constellation has a shaped luminous trail", /createLinearGradient/.test(effects) && /quadraticCurveTo/.test(effects));
check("comet tail flexes with animated curves and moving sparks", /swayFine/.test(effects) && /bezierCurveTo/.test(effects) && /for\(let i=0;i<9;i\+\+\)/.test(effects));
check("card reflections are clipped to card surfaces", /\.game-card\{overflow:hidden;isolation:isolate\}/.test(style) && /clip-path:inset\(0 round 4px\)/.test(style));
check("animation loop uses requestAnimationFrame", /requestAnimationFrame/.test(effects));
check("animation can be stopped and disposed", /cancelAnimationFrame/.test(effects) && /dispose\(\)/.test(effects));
check("animation eligibility respects visibility and motion", /document.hidden/.test(eligibility) && /prefers-reduced-motion/.test(eligibility));
check("sequenced effects support cancellation", /cancel\(\)/.test(transitions) && /this.token/.test(transitions));
check("visual system exposes a controlled trigger", /triggerConstellation/.test(visualSystem));
check("button ripple interaction is implemented", /button-ripple/.test(lobby) && /createRipple/.test(lobby));
check("card parallax is animation-frame throttled", /pointerFrame/.test(lobby) && /requestAnimationFrame/.test(lobby));
check("click duplication is guarded", /clickLockUntil/.test(lobby));
check("dialog focus is restored", /restoreFocus/.test(lobby));
check("viewport scale is observed without layout writes", /visualViewport/.test(resilience) && !/visualViewport\.(?:width|height)\s*=/.test(resilience));
check("layout checks pause during pinch zoom", /state\.pinchActive/.test(resilience));
check("orientation is detected", /orientationchange/.test(resilience));
check("resize observation has a fallback", /ResizeObserver/.test(resilience));
check("motion preference is persisted", /localStorage/.test(resilience) && /ooc\.preferences\.v1/.test(resilience));
check("global pinch gestures are not cancelled", !/preventDefault\s*\(/.test(lobby + resilience));
check("body is not fixed-positioned in the visual stylesheet", !/body\s*\{[^}]*position:\s*fixed/s.test(style));
check("layout diagnostics are available", /OutOfContextDiagnostics/.test(resilience) && /console\.table/.test(browserChecks));
function balancedCss(source) {
  const clean = source.replace(/\/\*[\s\S]*?\*\//g, "");
  let depth = 0;
  for (const character of clean) {
    if (character === "{") depth++;
    if (character === "}") depth--;
    if (depth < 0) return false;
  }
  return depth === 0;
}
check("main stylesheet braces are balanced", balancedCss(style));
check("responsive stylesheet braces are balanced", balancedCss(responsive));
const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]);
check("HTML IDs are unique", new Set(ids).size === ids.length);
process.stdout.write(`\n${passed} project integrity checks passed.\n`);
