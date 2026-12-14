
import { initializeWallpaper } from "../assets/wallpaper/system.js";

/* ==================================================
   ARENA OF WORDS — CENTRAL SYSTEM
================================================== */

const subscribers = new Map();
const lockReasons = new Set();

/* --------------------------------------------------
   EVENT BUS
-------------------------------------------------- */

const eventBus = {
  on(eventName, callback) {
    if (typeof callback !== "function") {
      throw new TypeError("Event callback must be a function.");
    }

    if (!subscribers.has(eventName)) {
      subscribers.set(eventName, new Set());
    }

    subscribers.get(eventName).add(callback);

    return () => {
      subscribers.get(eventName)?.delete(callback);
    };
  },

  emit(eventName, detail = {}) {
    const callbacks = subscribers.get(eventName);

    if (!callbacks) return;

    callbacks.forEach((callback) => {
      try {
        callback(detail);
      } catch (error) {
        console.error(
          `Error in event "${eventName}":`,
          error
        );
      }
    });
  }
};

/* --------------------------------------------------
   INTERACTION LOCK
-------------------------------------------------- */

function updateLockState() {
  const locked = lockReasons.size > 0;

  document.body.classList.toggle(
    "is-adt-locked",
    locked
  );

  const app = document.getElementById("app-shell");

  if (app) {
    app.setAttribute("aria-busy", String(locked));
  }

  eventBus.emit("interaction:lock-change", {
    locked,
    reasons: [...lockReasons]
  });
}

const interactionGate = {
  lock(reason = "unknown") {
    lockReasons.add(reason);
    updateLockState();
  },

  unlock(reason = "unknown") {
    lockReasons.delete(reason);
    updateLockState();
  },

  isLocked() {
    return lockReasons.size > 0;
  },

  getReasons() {
    return [...lockReasons];
  }
};

/* --------------------------------------------------
   PUBLIC GAME STATE
-------------------------------------------------- */

const gameState = {
  screen: "home",

  appearanceId: "default",

  equippedAchievement: null,

  modifiers: {
    cursedCard: false,
    allowDefaultAnimations: true
  }
};

/* --------------------------------------------------
   PUBLIC API
-------------------------------------------------- */

const AOW = {
  version: "1.0.0",

  events: eventBus,

  interaction: interactionGate,

  state: gameState,

  wallpaper: null,

  runAnimation(id, payload) {
    return AOW.wallpaper?.runAnimation(id, payload) ?? false;
  },

  registerAnimation(definition) {
    return AOW.wallpaper?.registerAnimation(definition) ?? false;
  },

  setAppearance(options) {
    const result = AOW.wallpaper?.configureAppearance(options);

    if (result) {
      gameState.appearanceId = options.id || "default";

      gameState.equippedAchievement =
        options.equippedAchievement ?? null;

      gameState.modifiers = {
        ...gameState.modifiers,
        ...(options.modifiers || {})
      };
    }

    return result;
  }
};

window.AOW = AOW;

/* --------------------------------------------------
   DISABLE TEXT SELECTION AND CONTEXT COPYING
-------------------------------------------------- */

document.addEventListener("contextmenu", (event) => {
  if (event.target.closest(".app-shell")) {
    event.preventDefault();
  }
});

document.addEventListener("dragstart", (event) => {
  if (event.target.closest(".app-shell")) {
    event.preventDefault();
  }
});

/* --------------------------------------------------
   START WALLPAPER SYSTEM
-------------------------------------------------- */

try {
  AOW.wallpaper = initializeWallpaper({
    interactionGate,
    eventBus
  });

  document.body.classList.add("aow-ready");

  eventBus.emit("system:ready", {
    version: AOW.version
  });

} catch (error) {
  console.error("Arena of Words failed to initialize:", error);
}

