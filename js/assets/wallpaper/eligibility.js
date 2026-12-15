/* Motion eligibility and lifecycle policy */
(() => {
  "use strict";
  const api = {
    motionQuery: window.matchMedia("(prefers-reduced-motion: reduce)"),
    visible: !document.hidden,
    reduced: false,
    coarse: window.matchMedia("(pointer: coarse)").matches,
    refresh() {
      this.visible = !document.hidden;
      this.reduced = this.motionQuery.matches || window.OutOfContextPreferences?.get("motion") === "reduce";
      return this.canAnimate();
    },
    canAnimate() {
      return this.visible && !this.reduced;
    },
    getQuality() {
      const narrow = window.matchMedia("(max-width: 420px)").matches;
      return narrow || this.coarse ? "economy" : "full";
    }
  };
  api.refresh();
  document.addEventListener("visibilitychange", () => {
    api.visible = !document.hidden;
    window.dispatchEvent(new CustomEvent("ooc:visualeligibility", {detail:{eligible:api.refresh()}}));
  });
  api.motionQuery.addEventListener?.("change", () => {
    window.dispatchEvent(new CustomEvent("ooc:visualeligibility", {detail:{eligible:api.refresh()}}));
  });
  window.addEventListener("ooc:preferenceschange", () => {
    window.dispatchEvent(new CustomEvent("ooc:visualeligibility", {detail:{eligible:api.refresh()}}));
  });
  window.OOCWallpaper.eligibility = api;
})();