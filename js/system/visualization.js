/* Visualization Core — centralized presentation policies for the rendered interface. */
(() => {
  "use strict";

  const root = document.documentElement;
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const pointerQuery = window.matchMedia("(pointer: coarse)");
  const hoverQuery = window.matchMedia("(hover: hover)");
  const portraitQuery = window.matchMedia("(orientation: portrait)");
  const metrics = new Map();
  const observers = [];
  let frame = 0;
  let disposed = false;
  let snapshot = null;

  const selectors = Object.freeze({
    essential: '[data-visual-priority="P0"]',
    important: '[data-visual-priority="P1"]',
    complementary: '[data-visual-priority="P2"]',
    decorative: '[data-visual-priority="P3"]'
  });

  const policyCatalog = Object.freeze({
    SHOW: "Keep the component visible in its normal presentation.",
    HIDE: "Hide a non-essential component when space or performance is constrained.",
    COLLAPSE: "Reduce a complementary component to its compact state.",
    REPOSITION: "Move a component to the active layout region.",
    RESIZE: "Allow the component to use the compact or expanded sizing policy.",
    REORDER: "Change the presentation order without changing the content or action.",
    SIMPLIFY: "Use the component's simpler, still-readable presentation.",
    ALTERNATIVE: "Use an alternate surface pattern suited to the current context."
  });

  const finite = value => Number.isFinite(value) && value > 0 ? value : 0;
  const media = query => window.matchMedia(query).matches;

  function readDimensions() {
    const visual = window.visualViewport;
    const layoutWidth = finite(root.clientWidth) || finite(window.innerWidth);
    const layoutHeight = finite(root.clientHeight) || finite(window.innerHeight);
    const width = visual?.width ? Math.min(layoutWidth, visual.width) : layoutWidth;
    const height = visual?.height ? Math.min(layoutHeight, visual.height) : layoutHeight;
    return {
      width: Math.round(width),
      height: Math.round(height),
      layoutWidth: Math.round(layoutWidth),
      layoutHeight: Math.round(layoutHeight),
      visualScale: visual?.scale || 1
    };
  }

  function classify(dimensions) {
    const { width, height } = dimensions;
    const ratio = width / Math.max(1, height);
    const portrait = portraitQuery.matches || height > width;
    const landscape = !portrait;
    const touch = pointerQuery.matches || (navigator.maxTouchPoints || 0) > 0;
    const hover = hoverQuery.matches && !pointerQuery.matches;
    const lowHeight = height < 620;
    const veryCompact = width < 320 || height < 420;
    const constrained = width < 920 || height < 660;
    const lowPower = touch || (Number(navigator.deviceMemory) > 0 && navigator.deviceMemory < 4);

    let profile;
    if (touch && portrait && width >= 900 && ratio <= .7) profile = "touch-desktop-portrait";
    else if (touch && landscape && width >= 560 && height <= 620) profile = "touch-landscape";
    else if (touch && width >= 600 && height >= 600 && ratio >= .7 && ratio <= 1.1) profile = "touch-square";
    else if (width < 600) profile = portrait ? "phone-portrait" : "phone-landscape";
    else if (width < 900) profile = portrait ? "tablet-portrait" : "compact-landscape";
    else if (width < 1200) profile = "compact-desktop";
    else if (width < 1440) profile = "notebook";
    else if (width < 1920) profile = "desktop";
    else profile = "ultrawide";

    const space = veryCompact ? "tight" : constrained ? "constrained" : "comfortable";
    const density = veryCompact || lowHeight ? "compact" : width >= 1440 && height >= 820 ? "spacious" : "comfortable";

    return Object.freeze({
      ...dimensions,
      ratio: Number(ratio.toFixed(3)),
      orientation: portrait ? "portrait" : "landscape",
      profile,
      space,
      density,
      touch,
      hover,
      lowHeight,
      veryCompact,
      constrained,
      lowPower,
      reducedMotion: motionQuery.matches || window.OutOfContextPreferences?.get("motion") === "reduce"
    });
  }

  function heroMetrics() {
    return metrics.get("hero") || { width: 0, height: 0 };
  }

  function decisionFor(element, context) {
    const priority = element.dataset.visualPriority || "P2";
    const role = element.dataset.visualRole || "";

    if (priority === "P0") return "SHOW";

    if (role === "hero-support") {
      return context.lowHeight || context.veryCompact ? "SIMPLIFY" : "SHOW";
    }
    if (role === "eyebrow") {
      const width = heroMetrics().width;
      return context.veryCompact || (width > 0 && width < 280) ? "COLLAPSE" : "SHOW";
    }
    if (role === "secondary-action") {
      return context.profile === "touch-landscape" || context.profile === "touch-square" ||
        context.profile === "tablet-portrait" ? "REPOSITION" : "SHOW";
    }
    if (role === "navigation") {
      if (context.profile === "touch-landscape") return "REORDER";
      if (context.profile === "desktop" || context.profile === "notebook" ||
          context.profile === "ultrawide" || context.profile === "compact-desktop" ||
          context.profile === "compact-landscape") return "REPOSITION";
      return "SHOW";
    }
    if (role === "dialog") {
      if (context.profile === "phone-portrait" || context.profile === "touch-desktop-portrait") return "ALTERNATIVE";
      if (context.profile === "touch-landscape" || context.lowHeight) return "RESIZE";
      return "SHOW";
    }
    if (priority === "P2") {
      return context.veryCompact || context.lowHeight ? "COLLAPSE" : "SHOW";
    }
    if (priority === "P3") {
      if (role === "background") return context.constrained ? "SIMPLIFY" : "SHOW";
      if (role === "ambient") {
        if (context.veryCompact) return "HIDE";
        return context.lowPower && context.constrained ? "SIMPLIFY" : "SHOW";
      }
      if (context.veryCompact || (context.lowPower && context.constrained)) return "HIDE";
      if (context.constrained) return "SIMPLIFY";
      return "SHOW";
    }
    return "SHOW";
  }

  function applyDecisions(context) {
    const changed = [];
    for (const selector of Object.values(selectors)) {
      for (const element of document.querySelectorAll(selector)) {
        const next = decisionFor(element, context);
        const previous = element.dataset.visualDecision;
        if (previous !== next) {
          element.dataset.visualDecision = next;
          changed.push({ role: element.dataset.visualRole || element.tagName.toLowerCase(), priority: element.dataset.visualPriority, from: previous || null, to: next });
        }
      }
    }

    const hero = heroMetrics();
    const contentFit = hero.width > 0 && hero.width < 480 ? "narrow" : "wide";
    root.dataset.visualContent = contentFit;
    return changed;
  }

  function refresh(reason = "manual") {
    if (disposed) return snapshot;
    const context = classify(readDimensions());
    const previousProfile = snapshot?.profile;
    const previousSpace = snapshot?.space;

    root.dataset.visualProfile = context.profile;
    root.dataset.visualSpace = context.space;
    root.dataset.visualDensity = context.density;
    root.dataset.visualOrientation = context.orientation;
    root.dataset.visualInput = context.touch ? (context.hover ? "hybrid" : "touch") : "pointer";
    root.dataset.visualMotion = context.reducedMotion ? "reduced" : "full";

    const decisions = applyDecisions(context);
    snapshot = Object.freeze({
      ...context,
      containers: Object.freeze(Object.fromEntries([...metrics].map(([name, size]) => [name, Object.freeze({ ...size })]))),
      reason
    });

    if (previousProfile !== context.profile || previousSpace !== context.space || decisions.length) {
      window.dispatchEvent(new CustomEvent("ooc:visualizationchange", {
        detail: Object.freeze({ snapshot, decisions: Object.freeze(decisions) })
      }));
    }
    return snapshot;
  }

  function schedule(reason) {
    if (disposed || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      refresh(reason);
    });
  }

  function observeContainers() {
    if (!("ResizeObserver" in window)) return;
    const observer = new ResizeObserver(entries => {
      for (const entry of entries) {
        const name = entry.target.dataset.visualContainer;
        if (!name) continue;
        const box = entry.borderBoxSize?.[0];
        const width = finite(box?.inlineSize) || finite(entry.contentRect.width);
        const height = finite(box?.blockSize) || finite(entry.contentRect.height);
        const old = metrics.get(name);
        if (!old || Math.abs(old.width - width) > 1 || Math.abs(old.height - height) > 1) {
          metrics.set(name, { width: Math.round(width), height: Math.round(height) });
          schedule("container-resize");
        }
      }
    });

    for (const element of document.querySelectorAll("[data-visual-container]")) observer.observe(element);
    observers.push(observer);
  }

  function onMediaChange() { schedule("media-capability-change"); }
  function onVisibility() { if (!document.hidden) schedule("page-visible"); }

  window.addEventListener("resize", onMediaChange, { passive: true });
  window.addEventListener("orientationchange", onMediaChange, { passive: true });
  window.visualViewport?.addEventListener("resize", onMediaChange, { passive: true });
  window.visualViewport?.addEventListener("scroll", onMediaChange, { passive: true });
  document.addEventListener("visibilitychange", onVisibility);
  [motionQuery, pointerQuery, hoverQuery, portraitQuery].forEach(query => query.addEventListener?.("change", onMediaChange));

  observeContainers();
  refresh("initial");

  const api = Object.freeze({
    refresh,
    getSnapshot: () => snapshot,
    getDecision(target) {
      const element = typeof target === "string" ? document.querySelector(target) : target;
      return element?.dataset?.visualDecision || null;
    },
    getPriorities: () => Object.freeze({ P0: "Essential", P1: "Important", P2: "Complementary", P3: "Decorative" }),
    getPolicies: () => policyCatalog
  });

  Object.defineProperty(window, "OutOfContextVisualization", {
    configurable: false,
    enumerable: false,
    value: api
  });

  function dispose() {
    disposed = true;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    observers.forEach(observer => observer.disconnect());
    window.removeEventListener("resize", onMediaChange);
    window.removeEventListener("orientationchange", onMediaChange);
    window.visualViewport?.removeEventListener("resize", onMediaChange);
    window.visualViewport?.removeEventListener("scroll", onMediaChange);
    document.removeEventListener("visibilitychange", onVisibility);
    [motionQuery, pointerQuery, hoverQuery, portraitQuery].forEach(query => query.removeEventListener?.("change", onMediaChange));
  }

  window.addEventListener("pagehide", dispose, { once: true });
  window.dispatchEvent(new CustomEvent("ooc:visualizationready", { detail: api }));
})();
