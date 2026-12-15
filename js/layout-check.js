/* OUT OF CONTEXT — visual and layout smoke checks
   Run in the browser console. This script reports only; it never mutates the lobby.
*/
(() => {
  "use strict";
  const app=document.querySelector("#app");
  const nav=document.querySelector(".lobby-navigation");
  const primary=[...(nav?.querySelectorAll("[data-navigation]")||[])];
  const all=[...document.querySelectorAll("[data-navigation]")];
  const data=document.querySelector(".header__right [data-navigation='data']");
  const cards=[...document.querySelectorAll(".game-card")];
  const canvas=document.querySelector("#effect-canvas");
  const dialog=document.querySelector("#section-window");
  const results=[];
  const test=(name,condition,detail="")=>results.push({test:name,passed:Boolean(condition),detail});
  test("application root exists",Boolean(app));
  test("two primary lobby actions exist",primary.length===2,String(primary.length));
  test("secondary data access exists",Boolean(data));
  test("three total navigation entry points exist",all.length===3,String(all.length));
  test("primary actions are buttons",primary.every(button=>button.tagName==="BUTTON"));
  test("primary actions have readable labels",primary.every(button=>button.textContent.trim().length>0));
  test("play action exists",Boolean(nav?.querySelector("[data-navigation='play']")));
  test("achievements action exists",Boolean(nav?.querySelector("[data-navigation='achievements']")));
  test("data action is outside primary navigation",Boolean(data&&!nav?.contains(data)));
  test("both display cards exist",cards.length===2,String(cards.length));
  test("visual effects canvas exists",Boolean(canvas));
  test("dialog has an accessible title",Boolean(dialog?.getAttribute("aria-labelledby")));
  test("dialog has an accessible description",Boolean(dialog?.getAttribute("aria-describedby")));
  test("pinch zoom remains enabled",!/user-scalable\s*=\s*no|max(?:imum)?-scale\s*=\s*1(?:\.0)?(?:\s|,|$)/i.test(document.querySelector('meta[name="viewport"]')?.content||""));
  test("reduced-motion preference is detectable",matchMedia("(prefers-reduced-motion: reduce)").media!=="not all");
  test("visual viewport is optional",true,typeof window.visualViewport);
  test("navigation has visible dimensions",Boolean(nav?.getBoundingClientRect().width&&nav?.getBoundingClientRect().height));
  test("data action has visible dimensions",Boolean(data?.getBoundingClientRect().width&&data?.getBoundingClientRect().height));
  test("no document horizontal overflow",document.documentElement.scrollWidth<=document.documentElement.clientWidth+2);
  test("no document vertical overflow",document.documentElement.scrollHeight<=document.documentElement.clientHeight+2);
  test("diagnostics API is installed",Boolean(window.OutOfContextDiagnostics));
  test("motion preference API is installed",Boolean(window.OutOfContextPreferences));
  test("motion preference has a valid value",["system","reduce","full"].includes(window.OutOfContextPreferences?.get("motion")));
  const failed=results.filter(item=>!item.passed);
  const report={passed:results.length-failed.length,failed:failed.length,total:results.length,results};
  console.table(results);
  console.info("Out of context visual check:",report);
  return report;
})();
