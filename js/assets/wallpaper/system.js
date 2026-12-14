
import { playConstellationRain } from "./effects.js";
import { runUniversalBridge } from "./transitions.js";

/* ==================================================
   CENTRAL WALLPAPER ANIMATION SYSTEM
================================================== */

const registry = new Map();

const context = {
  appearanceId: "default",

  allowDefaultAnimations: true,

  disabledAnimations: new Set(),

  dailyLimits: {},

  modifiers: {
    allowConstellationRain: true,
    cursedCard: false
  },

  equippedAchievement: null
};

let gate = null;
let events = null;

let stars = [];
let cardScene = null;
let cardStack = null;
let canvas = null;
let bridge = null;

const lastRuns = new Map();

const wait = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

function emit(name, detail = {}) {
  events?.emit(name, detail);
}

function localDateKey() {
  const now = new Date();

  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${now.getFullYear()}-${month}-${day}`;
}

function getDailyCount(id) {
  try {
    const key = `aow-animation-${id}-${localDateKey()}`;

    return Number(localStorage.getItem(key) || 0);
  } catch {
    return 0;
  }
}

function increaseDailyCount(id) {
  try {
    const key = `aow-animation-${id}-${localDateKey()}`;

    localStorage.setItem(
      key,
      String(getDailyCount(id) + 1)
    );
  } catch {
    // Storage is optional. The animation can still run.
  }
}

/* ==================================================
   ANIMATION REGISTRY
================================================== */

const definitions = [
  {
    id: "constellation-rain",
    type: "ADT",
    cooldownMs: 9000,
    dailyLimit: null,
    requires: [
      ".hero-title",
      ".card-scene",
      ".orbit-star",
      "#constellation-canvas"
    ],
    condition: (state) =>
      state.modifiers.allowConstellationRain !== false &&
      state.modifiers.cursedCard !== true
  },

  {
    id: "entrance-reveal",
    type: "ADP",
    cooldownMs: 0,
    requires: [".home-screen"]
  },

  {
    id: "ambient-breath",
    type: "ADP",
    cooldownMs: 0,
    requires: [".wallpaper-glow"]
  },

  {
    id: "orbit-motion",
    type: "ADP",
    cooldownMs: 0,
    requires: [".wallpaper-orbit", ".card-orbit"]
  },

  {
    id: "card-float",
    type: "ADP",
    cooldownMs: 0,
    requires: [".card-front", ".card-back"]
  },

  {
    id: "card-shimmer",
    type: "ADP",
    cooldownMs: 12000,
    requires: [".card-front"]
  },

  {
    id: "star-twinkle",
    type: "ADP",
    cooldownMs: 1800,
    requires: [".orbit-star"]
  },

  {
    id: "cursor-parallax",
    type: "ADP",
    cooldownMs: 12,
    requires: [".card-scene"]
  },

  {
    id: "card-tilt",
    type: "ADP",
    cooldownMs: 12,
    requires: [".card-stack"]
  },

  {
    id: "button-hover",
    type: "ADP",
    cooldownMs: 100,
    requires: [".menu-button"]
  },

  {
    id: "button-ripple",
    type: "ADP",
    cooldownMs: 100,
    requires: [".menu-button"]
  },

  {
    id: "button-focus",
    type: "ADP",
    cooldownMs: 300,
    requires: [".menu-button"]
  },

  {
    id: "title-shimmer",
    type: "ADP",
    cooldownMs: 10000,
    requires: [".hero-title"]
  },

  {
    id: "background-response",
    type: "ADP",
    cooldownMs: 12,
    requires: [".wallpaper-glow"]
  },

  {
    id: "scroll-feedback",
    type: "ADP",
    cooldownMs: 700,
    requires: [".home-screen"]
  },

  {
    id: "reload-echo",
    type: "ADP",
    cooldownMs: 2000,
    requires: [".wallpaper-glow"]
  },

  {
    id: "idle-glow",
    type: "ADP",
    cooldownMs: 15000,
    requires: [".wallpaper-glow"]
  },

  {
    id: "ambient-click",
    type: "ADP",
    cooldownMs: 120,
    requires: [".wallpaper"]
  },

  {
    id: "keyboard-echo",
    type: "ADP",
    cooldownMs: 900,
    requires: [".hero-title"]
  },

  {
    id: "card-response",
    type: "ADP",
    cooldownMs: 500,
    requires: [".game-card"]
  }
];

function registerAnimation(definition) {
  if (
    !definition ||
    typeof definition.id !== "string" ||
    !["ADT", "ADP"].includes(definition.type)
  ) {
    throw new Error("Invalid animation definition.");
  }

  registry.set(definition.id, {
    cooldownMs: 0,
    dailyLimit: null,
    requires: [],
    ...definition
  });

  return true;
}

definitions.forEach(registerAnimation);

/* ==================================================
   CONDITION EVALUATION
================================================== */

function checkAnimationConditions(id) {
  const definition = registry.get(id);

  if (!definition) return false;

  if (
    !context.allowDefaultAnimations &&
    definition.default !== false
  ) {
    return false;
  }

  if (context.disabledAnimations.has(id)) {
    return false;
  }

  for (const selector of definition.requires) {
    if (!document.querySelector(selector)) {
      return false;
    }
  }

  if (
    typeof definition.condition === "function" &&
    !definition.condition(context)
  ) {
    return false;
  }

  return true;
}

function canRunAnimation(id, ignoreCooldown = false) {
  const definition = registry.get(id);

  if (!definition) return false;
  if (!checkAnimationConditions(id)) return false;

  if (gate?.isLocked()) {
    return false;
  }

  if (!ignoreCooldown) {
    const lastRun = lastRuns.get(id) || 0;
    const now = Date.now();

    if (now - lastRun < definition.cooldownMs) {
      return false;
    }

    const dailyLimit =
      context.dailyLimits[id] ?? definition.dailyLimit;

    if (
      dailyLimit !== null &&
      dailyLimit !== undefined &&
      getDailyCount(id) >= dailyLimit
    ) {
      return false;
    }
  }

  return true;
}

/* ==================================================
   STAR RESTORATION
================================================== */

function restoreStars({ dim = false } = {}) {
  stars.forEach((star) => {
    star.disabled = false;

    star.classList.remove(
      "is-thrown",
      "is-dragging",
      "is-twinkling",
      "is-restored",
      "is-returning"
    );

    star.style.left = `${star.dataset.x}%`;
    star.style.top = `${star.dataset.y}%`;

    if (dim) {
      star.classList.add("is-returning");
    } else {
      star.classList.add("is-restored");
    }
  });
}

/* ==================================================
   ADT: CONSTELLATION RAIN
================================================== */

async function runConstellationRain() {
  const total = 20 + Math.floor(Math.random() * 61);

  const duration = 6800 + Math.floor(Math.random() * 1401);

  // The stars begin returning with very weak light.
  restoreStars({ dim: true });

  emit("wallpaper:constellation-start", {
    total,
    duration
  });

  await playConstellationRain(canvas, {
    count: total,
    duration
  });

  // The stars regain their full brightness.
  stars.forEach((star) => {
    star.classList.remove("is-returning");
    star.classList.add("is-restored");
  });

  await wait(350);

  emit("wallpaper:constellation-end", {
    total
  });

  return true;
}

/* ==================================================
   ADP HANDLERS
================================================== */

const handlers = {
  "constellation-rain": runConstellationRain,

  "entrance-reveal": () => {
    document.body.classList.add("is-entering");

    setTimeout(() => {
      document.body.classList.remove("is-entering");
    }, 1500);
  },

  "ambient-breath": () => {
    document.body.classList.add("animation-ambient-breath");
  },

  "orbit-motion": () => {
    document.body.classList.add("animation-orbit-motion");
  },

  "card-float": () => {
    document.body.classList.add("animation-card-float");
  },

  "card-shimmer": () => {
    const card = document.querySelector(".card-front");

    if (!card) return;

    card.classList.remove("card-shimmer");
    void card.offsetWidth;
    card.classList.add("card-shimmer");

    setTimeout(() => {
      card.classList.remove("card-shimmer");
    }, 1400);
  },

  "star-twinkle": () => {
    const available = stars.filter(
      (star) => !star.disabled
    );

    if (!available.length) return;

    const star = available[
      Math.floor(Math.random() * available.length)
    ];

    star.classList.remove("is-twinkling");
    void star.offsetWidth;
    star.classList.add("is-twinkling");

    setTimeout(() => {
      star.classList.remove("is-twinkling");
    }, 1000);
  },

  "cursor-parallax": ({ x, y } = {}) => {
    if (!cardScene) return;

    cardScene.style.setProperty(
      "--scene-x",
      `${(x || 0) * 5}px`
    );

    cardScene.style.setProperty(
      "--scene-y",
      `${(y || 0) * 5}px`
    );
  },

  "card-tilt": ({ x, y } = {}) => {
    if (!cardStack) return;

    cardStack.style.setProperty(
      "--tilt-x",
      `${(x || 0) * 4}deg`
    );

    cardStack.style.setProperty(
      "--tilt-y",
      `${(y || 0) * -4}deg`
    );
  },

  "button-hover": ({ element, active } = {}) => {
    if (!element) return;

    element.classList.toggle(
      "is-hovered",
      Boolean(active)
    );
  },

  "button-ripple": ({ element, event } = {}) => {
    if (!element || !event) return;

    const rect = element.getBoundingClientRect();

    const ripple = document.createElement("span");

    ripple.className = "menu-ripple";

    ripple.style.left = `${event.clientX - rect.left}px`;
    ripple.style.top = `${event.clientY - rect.top}px`;

    element.appendChild(ripple);

    ripple.addEventListener(
      "animationend",
      () => ripple.remove(),
      { once: true }
    );
  },

  "button-focus": ({ element, active } = {}) => {
    if (!element) return;

    element.classList.toggle(
      "is-focus-pulse",
      Boolean(active)
    );
  },

  "title-shimmer": () => {
    const title = document.querySelector(".hero-title");

    if (!title) return;

    title.classList.remove("is-shimmering");
    void title.offsetWidth;
    title.classList.add("is-shimmering");

    setTimeout(() => {
      title.classList.remove("is-shimmering");
    }, 1400);
  },

  "background-response": ({ x, y } = {}) => {
    const glow = document.getElementById("wallpaper-glow");

    if (!glow) return;

    glow.style.translate =
      `${(x || 0) * 18}px ${(y || 0) * 14}px`;
  },

  "scroll-feedback": () => {
    document.body.classList.remove("scroll-feedback");
    void document.body.offsetWidth;
    document.body.classList.add("scroll-feedback");

    setTimeout(() => {
      document.body.classList.remove("scroll-feedback");
    }, 550);
  },

  "reload-echo": () => {
    document.body.classList.add("reload-echo");

    setTimeout(() => {
      document.body.classList.remove("reload-echo");
    }, 1600);
  },

  "idle-glow": () => {
    document.body.classList.add("is-idle");
  },

  "ambient-click": ({ x, y } = {}) => {
    const wallpaper = document.querySelector(".wallpaper");

    if (!wallpaper) return;

    const ripple = document.createElement("span");

    ripple.className = "ambient-ripple";
    ripple.style.left = `${x || 0}px`;
    ripple.style.top = `${y || 0}px`;

    wallpaper.appendChild(ripple);

    ripple.addEventListener(
      "animationend",
      () => ripple.remove(),
      { once: true }
    );
  },

  "keyboard-echo": () => {
    document.body.classList.remove("keyboard-echo");
    void document.body.offsetWidth;
    document.body.classList.add("keyboard-echo");

    setTimeout(() => {
      document.body.classList.remove("keyboard-echo");
    }, 650);
  },

  "card-response": () => {
    document.body.classList.remove("is-card-active");
    void document.body.offsetWidth;
    document.body.classList.add("is-card-active");

    setTimeout(() => {
      document.body.classList.remove("is-card-active");
    }, 800);
  }
};

/* ==================================================
   ANIMATION EXECUTION
================================================== */

async function runAnimation(id, payload = {}) {
  if (!canRunAnimation(id)) {
    return false;
  }

  const definition = registry.get(id);
  const handler = definition.run || handlers[id];

  if (typeof handler !== "function") {
    return false;
  }

  lastRuns.set(id, Date.now());

  const dailyLimit =
    context.dailyLimits[id] ?? definition.dailyLimit;

  if (dailyLimit !== null && dailyLimit !== undefined) {
    increaseDailyCount(id);
  }

  emit("animation:start", {
    id,
    type: definition.type
  });

  if (definition.type === "ADT") {
    gate?.lock(`animation:${id}`);

    try {
      await handler(payload);

      emit("animation:end", {
        id,
        type: definition.type
      });

      return true;
    } catch (error) {
      console.error(`ADT failed: ${id}`, error);
      return false;
    } finally {
      gate?.unlock(`animation:${id}`);
    }
  }

  try {
    await handler(payload);

    emit("animation:end", {
      id,
      type: definition.type
    });

    return true;
  } catch (error) {
    console.error(`ADP failed: ${id}`, error);
    return false;
  }
}

/* ==================================================
   STAR DRAGGING
================================================== */

function setupStarDragging() {
  stars = [
    ...document.querySelectorAll(".orbit-star")
  ];

  stars.forEach((star) => {
    star.style.left = `${star.dataset.x}%`;
    star.style.top = `${star.dataset.y}%`;

    let dragging = false;

    star.addEventListener("pointerdown", (event) => {
      if (gate?.isLocked()) return;

      if (!canRunAnimation("constellation-rain")) {
        return;
      }

      event.preventDefault();

      dragging = true;

      star.classList.add("is-dragging");

      try {
        star.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture is optional.
      }
    });

    star.addEventListener("pointermove", (event) => {
      if (!dragging) return;

      const rect = cardScene.getBoundingClientRect();

      star.style.left = `${event.clientX - rect.left}px`;
      star.style.top = `${event.clientY - rect.top}px`;
    });

    star.addEventListener("pointerup", (event) => {
      if (!dragging) return;

      dragging = false;

      star.classList.remove("is-dragging");

      const edge = Math.max(
        10,
        Math.min(window.innerWidth, window.innerHeight) * 0.025
      );

      const outside =
        event.clientX <= edge ||
        event.clientX >= window.innerWidth - edge ||
        event.clientY <= edge ||
        event.clientY >= window.innerHeight - edge;

      if (outside) {
        star.classList.add("is-thrown");
        star.disabled = true;

        const allThrown = stars.every(
          (item) => item.classList.contains("is-thrown")
        );

        if (allThrown) {
          runAnimation("constellation-rain").then((success) => {
            if (!success) {
              restoreStars();
            }
          });
        }
      } else {
        star.style.left = `${star.dataset.x}%`;
        star.style.top = `${star.dataset.y}%`;
      }
    });

    star.addEventListener("pointercancel", () => {
      dragging = false;

      star.classList.remove("is-dragging");

      star.style.left = `${star.dataset.x}%`;
      star.style.top = `${star.dataset.y}%`;
    });
  });
}

/* ==================================================
   APPEARANCE AND MODIFIERS
================================================== */

function configureAppearance(options = {}) {
  context.appearanceId = options.id || "default";

  context.allowDefaultAnimations =
    options.allowDefaultAnimations !== false;

  context.disabledAnimations = new Set(
    options.disabledAnimations || []
  );

  context.dailyLimits = {
    ...context.dailyLimits,
    ...(options.dailyLimits || {})
  };

  context.modifiers = {
    ...context.modifiers,
    ...(options.modifiers || {})
  };

  context.equippedAchievement =
    options.equippedAchievement ?? null;

  document.body.dataset.appearance = context.appearanceId;

  const persistentAnimations = [
    "ambient-breath",
    "orbit-motion",
    "card-float"
  ];

  persistentAnimations.forEach((id) => {
    const enabled =
      context.allowDefaultAnimations &&
      !context.disabledAnimations.has(id);

    document.body.classList.toggle(
      `animation-${id}`,
      enabled
    );
  });

  emit("appearance:changed", {
    id: context.appearanceId,
    equippedAchievement: context.equippedAchievement
  });

  return true;
}

function setDailyLimit(id, limit) {
  if (!registry.has(id)) return false;

  if (
    limit !== null &&
    (!Number.isInteger(limit) || limit < 0)
  ) {
    return false;
  }

  context.dailyLimits[id] = limit;

  return true;
}

/* ==================================================
   UNIVERSAL WALLPAPER CHANGE
================================================== */

async function changeWallpaper(switchFunction) {
  if (gate?.isLocked()) return false;

  gate?.lock("wallpaper-transition");

  try {
    return await runUniversalBridge(
      bridge,
      switchFunction,
      { duration: 480 }
    );
  } finally {
    gate?.unlock("wallpaper-transition");
  }
}

/* ==================================================
   USER INTERACTIONS
================================================== */

function setupButtons() {
  const buttons = [
    ...document.querySelectorAll(".menu-button")
  ];

  buttons.forEach((button) => {
    button.addEventListener("pointerenter", () => {
      runAnimation("button-hover", {
        element: button,
        active: true
      });
    });

    button.addEventListener("pointerleave", () => {
      handlers["button-hover"]({
        element: button,
        active: false
      });
    });

    button.addEventListener("click", (event) => {
      runAnimation("button-ripple", {
        element: button,
        event
      });
    });
  });

  document.addEventListener("focusin", (event) => {
    const button = event.target.closest(".menu-button");

    if (!button) return;

    runAnimation("button-focus", {
      element: button,
      active: true
    });
  });

  document.addEventListener("focusout", (event) => {
    const button = event.target.closest(".menu-button");

    if (!button) return;

    handlers["button-focus"]({
      element: button,
      active: false
    });
  });
}

function setupPointerEffects() {
  let pendingPointer = false;
  let pointerX = 0;
  let pointerY = 0;

  window.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") return;

    const rect = cardScene.getBoundingClientRect();

    pointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    pointerY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;

    if (pendingPointer) return;

    pendingPointer = true;

    requestAnimationFrame(() => {
      pendingPointer = false;

      runAnimation("cursor-parallax", {
        x: pointerX,
        y: pointerY
      });

      runAnimation("card-tilt", {
        x: pointerX,
        y: pointerY
      });

      runAnimation("background-response", {
        x: pointerX,
        y: pointerY
      });
    });
  });

  window.addEventListener("pointerleave", () => {
    if (cardScene) {
      cardScene.style.setProperty("--scene-x", "0px");
      cardScene.style.setProperty("--scene-y", "0px");
    }

    if (cardStack) {
      cardStack.style.setProperty("--tilt-x", "0deg");
      cardStack.style.setProperty("--tilt-y", "0deg");
    }
  });
}

function setupCardInteraction() {
  document.querySelectorAll(".game-card").forEach((card) => {
    card.addEventListener("click", () => {
      runAnimation("card-response");
    });
  });
}

function setupAmbientClicks() {
  document.addEventListener("pointerdown", (event) => {
    if (
      event.target.closest(
        ".menu-button, .orbit-star, .game-card"
      )
    ) {
      return;
    }

    runAnimation("ambient-click", {
      x: event.clientX,
      y: event.clientY
    });
  });
}

function setupScrollFeedba
