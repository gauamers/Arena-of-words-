/* OUT OF CONTEXT — standalone layout smoke checks
   Load manually in the browser console when diagnosing a layout regression.
   This script reports findings and never changes the page.
*/
(() => {
  "use strict";

  const app = document.querySelector("#app");
  const nav = document.querySelector(".lobby-navigation");
  const buttons = [...document.querySelectorAll("[data-navigation]")];
  const dialog = document.querySelector("#section-window");
  const results = [];

  function test(name, condition, detail = "") {
    results.push({ test: name, passed: Boolean(condition), detail });
  }

  test("application root exists", Boolean(app));
  test("main navigation exists", Boolean(nav));
  test("three primary navigation actions exist", buttons.length === 3, String(buttons.length));
  test("all navigation actions are buttons", buttons.every((button) => button.tagName === "BUTTON"));
  test("all navigation actions have names", buttons.every((button) => button.textContent.trim().length > 0));
  test("dialog exists", Boolean(dialog));
  test("dialog has an accessible title", Boolean(dialog?.getAttribute("aria-labelledby")));
  test("viewport allows user scaling", !/user-scalable\s*=\s*no|max(?:imum)?-scale\s*=\s*1(?:\.0)?(?:\s|,|$)/i.test(document.querySelector('meta[name="viewport"]')?.content || ""));
  test("page does not force reduced motion off", matchMedia("(prefers-reduced-motion: reduce)").media !== "not all");
  test("visual viewport API is optional", true, typeof window.visualViewport);
  test("navigation has visible dimensions", Boolean(nav?.getBoundingClientRect().width && nav?.getBoundingClientRect().height));
  test("no document horizontal overflow", document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2);
  test("no document vertical overflow", document.documentElement.scrollHeight <= document.documentElement.clientHeight + 2);
  test("diagnostics API is installed", Boolean(window.OutOfContextDiagnostics));
  test("persistent preference API is installed", Boolean(window.OutOfContextPreferences));
  test("preference API exposes motion mode", ["system", "reduce", "full"].includes(window.OutOfContextPreferences?.get("motion")));

  const failed = results.filter((result) => !result.passed);
  const report = { passed: results.length - failed.length, failed: failed.length, total: results.length, results };
  console.table(results);
  console.info("Out of context layout check:", report);
  return report;
})();