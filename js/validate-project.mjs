import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const read = (path) => readFileSync(path, "utf8");
const html = read("index.html");
const style = read("css/style.css");
const responsive = read("css/responsive.css");
const lobby = read("js/system/lobby.js");
const resilience = read("js/system/resilience.js");
const browserChecks = read("js/layout-check.js");

let passed = 0;
function check(name, condition) {
  assert.ok(condition, name);
  passed += 1;
  process.stdout.write(`PASS ${name}\n`);
}

const viewport = html.match(/<meta\\s+name=["']viewport["']\\s+content=["']([^"']+)["']/i)?.[1] || "";
check("viewport metadata exists", Boolean(viewport));
check("pinch zoom is not disabled", !/user-scalable\\s*=\\s*no|max(?:imum)?-scale\\s*=\\s*1(?:\\.0)?(?:\\s|,|$)/i.test(viewport));
check("viewport-fit covers safe areas", viewport.includes("viewport-fit=cover"));
check("resilience controller loads before lobby interactions", html.indexOf("resilience.js") >= 0 && html.indexOf("resilience.js") < html.indexOf("lobby.js"));
check("three primary navigation actions are present", (html.match(/data-navigation=/g) || []).length === 3);
check("navigation buttons expose dialog semantics", (html.match(/aria-haspopup="dialog"/g) || []).length === 3);
check("dialog has accessible title and description", /aria-labelledby="window-title"/.test(html) && /aria-describedby="window-copy"/.test(html));
check("safe-area insets are supported", /safe-area-inset-(top|bottom|left|right)/.test(style));
check("small viewport height fallback exists", /100svh/.test(style));
check("short landscape layout is handled", /orientation:\\s*landscape/.test(responsive));
check("reduced-motion CSS exists", /prefers-reduced-motion:\\s*reduce/.test(style));
check("pinch monitoring uses VisualViewport", /visualViewport/.test(resilience));
check("pinch monitoring does not write viewport dimensions", !/visualViewport\\.(?:width|height)\\s*=/.test(resilience));
check("layout checks pause while pinch zoom is active", /state\\.pinchActive/.test(resilience));
check("orientation is detected", /orientationchange/.test(resilience));
check("resize observation has a fallback", /ResizeObserver/.test(resilience));
check("animation timers are cancelled", /clearTimeout/.test(lobby) && /pagehide/.test(lobby));
check("reduced-motion preference is persisted", /localStorage/.test(resilience) && /ooc\\.preferences\\.v1/.test(resilience));
check("navigation blocks duplicate activation", /clickLockUntil/.test(lobby));
check("navigation restores focus after dialog close", /restoreFocus/.test(lobby));
check("diagnostic smoke checks are available", /OutOfContextDiagnostics/.test(resilience) && /console\\.table/.test(browserChecks));
check("global pinch gestures are not cancelled", !/preventDefault\\s*\\(/.test(lobby + resilience));
check("body is no longer fixed-positioned in the final CSS rule", (() => {
  const rules = [...style.matchAll(/body\\s*\\{([^}]*)\\}/g)];
  return rules.length > 0 && !/position:\\s*fixed/.test(rules[rules.length - 1][1]);
})());

function balancedCss(source) {
  const clean = source.replace(/\\/\\*[\\s\\S]*?\\*\\//g, "");
  let depth = 0;
  for (const character of clean) {
    if (character === "{") depth += 1;
    if (character === "}") depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
}
check("main stylesheet braces are balanced", balancedCss(style));
check("responsive stylesheet braces are balanced", balancedCss(responsive));

const ids = [...html.matchAll(/\\bid=["']([^"']+)["']/g)].map((match) => match[1]);
check("HTML IDs are unique", new Set(ids).size === ids.length);

process.stdout.write(`\\n${passed} project integrity checks passed.\\n`);
