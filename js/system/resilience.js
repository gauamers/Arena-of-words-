/* OUT OF CONTEXT — viewport and interface resilience
   visualViewport is observed, never used to resize or reposition the lobby.
   Pinch zoom is a browser viewing action, not a reason to rebuild page layout.
*/
(() => {
  "use strict";

  const root = document.documentElement;
  const app = document.querySelector("#app");
  const lobby = document.querySelector("#lobby-display");
  const navigation = document.querySelector(".lobby-navigation");
  const utilityNavigation = document.querySelector(".header__right");
  const hero = document.querySelector(".hero");
  const footer = document.querySelector(".footer");
  const dialog = document.querySelector("#section-window");
  if (!root || !app) return;

  const state = {
    pinchActive: false,
    orientation: "unknown",
    layout: "stable",
    lastViewportScale: 1,
    lastError: null,
    checks: Object.create(null)
  };
  const preferenceKey = "ooc.preferences.v1";
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const coarsePointerQuery = window.matchMedia("(pointer: coarse)");
  let preferences = { motion: "system" };
  let pinchReleaseTimer = 0;
  let layoutFrame = 0;
  let disposed = false;
  let resizeObserver = null;

  function readPreferences() {
    try {
      const stored = JSON.parse(window.localStorage.getItem(preferenceKey) || "{}");
      if (stored && ["system", "reduce", "full"].includes(stored.motion)) {
        preferences.motion = stored.motion;
      }
    } catch (error) {
      state.lastError = "Preference storage is unavailable.";
    }
  }

  function effectiveReducedMotion() {
    // An operating-system accessibility request always takes priority.
    return motionQuery.matches || preferences.motion === "reduce";
  }

  function publishMotionPreference() {
    root.dataset.motionPreference = effectiveReducedMotion() ? "reduce" : "full";
    record("motion-preference", true, root.dataset.motionPreference);
  }

  function setPreference(name, value) {
    if (name !== "motion" || !["system", "reduce", "full"].includes(value)) return false;
    preferences.motion = value;
    try {
      window.localStorage.setItem(preferenceKey, JSON.stringify(preferences));
    } catch (error) {
      state.lastError = "Preference could not be saved in this browser.";
      return false;
    }
    publishMotionPreference();
    window.dispatchEvent(new CustomEvent("ooc:preferenceschange", {
      detail: Object.freeze({ ...preferences })
    }));
    return true;
  }

  readPreferences();
  Object.defineProperty(window, "OutOfContextPreferences", {
    configurable: false,
    enumerable: false,
    value: Object.freeze({
      get(name) {
        return name === "motion" ? preferences.motion : undefined;
      },
      set: setPreference
    })
  });

  function safeCall(callback, fallback = null) {
    try {
      return callback();
    } catch (error) {
      state.lastError = String(error?.message || error);
      return fallback;
    }
  }

  function record(name, passed, detail = "") {
    state.checks[name] = {
      passed: Boolean(passed),
      detail: String(detail || ""),
      checkedAt: Date.now()
    };
  }

  function readScale() {
    const scale = window.visualViewport?.scale;
    return Number.isFinite(scale) && scale > 0 ? scale : 1;
  }

  function markPinchActivity() {
    if (disposed) return;
    const scale = readScale();
    state.lastViewportScale = scale;
    if (scale > 1.005) {
      state.pinchActive = true;
      root.dataset.zoomState = "active";
      window.clearTimeout(pinchReleaseTimer);
      return;
    }
    window.clearTimeout(pinchReleaseTimer);
    pinchReleaseTimer = window.setTimeout(() => {
      if (readScale() <= 1.005) {
        state.pinchActive = false;
        delete root.dataset.zoomState;
        scheduleLayoutCheck();
      }
    }, 240);
  }

  function updateOrientation() {
    const next = window.matchMedia("(orientation: landscape)").matches
      ? "landscape"
      : "portrait";
    state.orientation = next;
    root.dataset.orientation = next;
    record("orientation-detected", true, next);
    scheduleLayoutCheck();
  }

  function measureElement(element) {
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    return {
      width: rect.width,
      height: rect.height,
      right: rect.right,
      bottom: rect.bottom,
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth
    };
  }

  function runLayoutChecks() {
    layoutFrame = 0;
    if (disposed || state.pinchActive || !app.isConnected) return;
    const appBox = measureElement(app);
    const navBox = measureElement(navigation);
    const heroBox = measureElement(hero);
    const footerBox = measureElement(footer);
    if (!appBox) return;

    const horizontalOverflow =
      appBox.scrollWidth > appBox.clientWidth + 2 ||
      Boolean(navBox && navBox.scrollWidth > navBox.clientWidth + 2);
    const navPresent = Boolean(navBox && navBox.width > 0 && navBox.height > 0);
    const navInsideApp = Boolean(navBox && navBox.right <= appBox.right + 2 && navBox.width > 0);
    const footerInsideApp = Boolean(footerBox && footerBox.bottom <= appBox.bottom + 2 && footerBox.height > 0);
    const heroPresent = Boolean(heroBox && heroBox.width > 0 && heroBox.height > 0);
    const navButtons = [...(navigation?.querySelectorAll("button[data-navigation]") || [])];
    const navButtonsVisible = navButtons.length === 2 && navButtons.every((button) => {
      const rect = button.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 &&
        rect.left >= appBox.left - 2 && rect.right <= appBox.right + 2;
    });
    const navButtonsDoNotOverlap = navButtons.every((button, index) => {
      const a = button.getBoundingClientRect();
      return navButtons.slice(index + 1).every((other) => {
        const b = other.getBoundingClientRect();
        return a.right <= b.left + 1 || b.right <= a.left + 1;
      });
    });
    const navFooterSeparated = Boolean(navBox && footerBox && navBox.bottom <= footerBox.top + 2);

    record("app-measurable", appBox.width > 0 && appBox.height > 0);
    record("no-horizontal-app-overflow", !horizontalOverflow);
    record("navigation-present", navPresent);
    record("navigation-within-app", navInsideApp);
    record("navigation-buttons-visible", navButtonsVisible);
    record("navigation-buttons-do-not-overlap", navButtonsDoNotOverlap);
    record("navigation-footer-separated", navFooterSeparated);
    record("navigation-within-safe-horizontal-area", Boolean(navBox && navBox.right <= appBox.right + 2));
    record("footer-within-app", footerInsideApp);
    record("hero-present", heroPresent);
    record("primary-navigation-count", navButtons.length === 2);
    const utilityButton = utilityNavigation?.querySelector('button[data-navigation="data"]');
    const utilityRect = utilityButton?.getBoundingClientRect();
    record("secondary-data-access-visible", Boolean(utilityRect && utilityRect.width > 0 && utilityRect.height > 0));
    record("primary-navigation-centred", Boolean(navBox && Math.abs((navBox.right - navBox.width / 2) - (appBox.left + appBox.width / 2)) < appBox.width * .25));
    record("dialog-available", Boolean(dialog));
    record("reduced-motion-detected", true, effectiveReducedMotion() ? "reduce" : "full");
    record("coarse-pointer-detected", true, coarsePointerQuery.matches ? "coarse" : "fine");

    state.layout = horizontalOverflow || appBox.width < 350 ? "compact" : "stable";
    app.dataset.layoutState = state.layout;
    record("layout-state", true, state.layout);
  }

  function scheduleLayoutCheck() {
    if (disposed || state.pinchActive || layoutFrame) return;
    layoutFrame = window.requestAnimationFrame(runLayoutChecks);
  }

  function onViewportChange() {
    // Deliberately no style writes, dimension writes or forced reflow during pinch.
    markPinchActivity();
  }

  function onWindowResize() {
    if (readScale() > 1.005 || state.pinchActive) {
      markPinchActivity();
      return;
    }
    scheduleLayoutCheck();
  }

  function onOrientationChange() {
    window.setTimeout(updateOrientation, 180);
  }

  function onMotionChange() {
    publishMotionPreference();
    window.dispatchEvent(new CustomEvent("ooc:preferenceschange", {
      detail: Object.freeze({ ...preferences, systemReducedMotion: motionQuery.matches })
    }));
  }

  function onVisibilityChange() {
    if (document.hidden) {
      if (layoutFrame) window.cancelAnimationFrame(layoutFrame);
      layoutFrame = 0;
    } else {
      markPinchActivity();
      scheduleLayoutCheck();
    }
  }

  function onUnhandledError(event) {
    state.lastError = String(event?.message || event?.reason || "Unknown runtime error");
    record("runtime-error-state", false, state.lastError);
  }

  function dispose() {
    disposed = true;
    window.clearTimeout(pinchReleaseTimer);
    if (layoutFrame) window.cancelAnimationFrame(layoutFrame);
    resizeObserver?.disconnect();
    window.removeEventListener("resize", onWindowResize);
    window.removeEventListener("orientationchange", onOrientationChange);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.visualViewport?.removeEventListener("resize", onViewportChange);
    window.visualViewport?.removeEventListener("scroll", onViewportChange);
    window.removeEventListener("error", onUnhandledError);
    window.removeEventListener("unhandledrejection", onUnhandledError);
    motionQuery.removeEventListener?.("change", onMotionChange);
    motionQuery.removeListener?.(onMotionChange);
  }

  safeCall(() => {
    root.dataset.inputMode = coarsePointerQuery.matches ? "coarse" : "fine";
    updateOrientation();
    publishMotionPreference();

    if ("ResizeObserver" in window) {
      resizeObserver = new ResizeObserver(scheduleLayoutCheck);
      [app, lobby, navigation, hero, footer].forEach((element) => {
        if (element) resizeObserver.observe(element);
      });
    }

    window.addEventListener("resize", onWindowResize, { passive: true });
    window.addEventListener("orientationchange", onOrientationChange, { passive: true });
    window.visualViewport?.addEventListener("resize", onViewportChange, { passive: true });
    window.visualViewport?.addEventListener("scroll", onViewportChange, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("error", onUnhandledError);
    window.addEventListener("unhandledrejection", onUnhandledError);
    if (typeof motionQuery.addEventListener === "function") {
      motionQuery.addEventListener("change", onMotionChange);
    } else {
      motionQuery.addListener?.(onMotionChange);
    }
    window.addEventListener("pagehide", dispose, { once: true });
    markPinchActivity();
    scheduleLayoutCheck();
  }, undefined);

  Object.defineProperty(window, "OutOfContextDiagnostics", {
    configurable: false,
    enumerable: false,
    value: Object.freeze({
      snapshot() {
        return Object.freeze({
          pinchActive: state.pinchActive,
          viewportScale: state.lastViewportScale,
          orientation: state.orientation,
          layout: state.layout,
          lastError: state.lastError,
          checks: Object.freeze({ ...state.checks })
        });
      },
      recheck: scheduleLayoutCheck
    })
  });
})();