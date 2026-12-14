
(() => {
  "use strict";

  const root = document.documentElement;

  const selectors = [
    ".hero-title",
    ".main-menu",
    ".visual-stage",
    ".card-scene"
  ];

  let resizeObserver = null;
  let scheduled = false;

  function checkLayout() {
    scheduled = false;

    const shell = document.querySelector(".app-shell");

    if (!shell) return;

    const shellRect = shell.getBoundingClientRect();

    let problemFound = false;

    for (const selector of selectors) {
      const element = document.querySelector(selector);

      if (!element) continue;

      const rect = element.getBoundingClientRect();

      if (
        rect.width <= 0 ||
        rect.height <= 0 ||
        rect.left < shellRect.left - 2 ||
        rect.right > shellRect.right + 2 ||
        rect.top < shellRect.top - 2 ||
        rect.bottom > shellRect.bottom + 2
      ) {
        problemFound = true;
      }
    }

    const horizontalOverflow =
      root.scrollWidth > root.clientWidth + 2;

    const verticalOverflow =
      root.scrollHeight > root.clientHeight + 2;

    const health =
      problemFound || horizontalOverflow || verticalOverflow
        ? "needs-review"
        : "ok";

    root.dataset.layoutHealth = health;

    root.style.setProperty(
      "--viewport-width",
      `${window.innerWidth}px`
    );

    root.style.setProperty(
      "--viewport-height",
      `${window.innerHeight}px`
    );
  }

  function scheduleCheck() {
    if (scheduled) return;

    scheduled = true;

    requestAnimationFrame(checkLayout);
  }

  function initialize() {
    scheduleCheck();

    if ("ResizeObserver" in window) {
      resizeObserver = new ResizeObserver(scheduleCheck);

      const shell = document.querySelector(".app-shell");

      if (shell) {
        resizeObserver.observe(shell);
      }

      document.querySelectorAll(
        ".hero, .visual-stage, .card-scene"
      ).forEach((element) => {
        resizeObserver.observe(element);
      });
    }

    window.addEventListener("resize", scheduleCheck);
    window.addEventListener("orientationchange", scheduleCheck);

    window.visualViewport?.addEventListener(
      "resize",
      scheduleCheck
    );

    document.fonts?.ready.then(scheduleCheck);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, {
      once: true
    });
  } else {
    initialize();
  }
})();

