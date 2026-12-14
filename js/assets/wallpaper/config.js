
/* =========================================================
   OUT OF CONTEXT
   ANIMATION ENGINE
   CENTRAL CONFIGURATION
========================================================= */


/* =========================================================
   01. ENGINE DEFAULTS
========================================================= */

export const ENGINE_CONFIG = Object.freeze({

  // Maximum simultaneous ADP executions.
  maxConcurrentADP: 5,

  // Maximum simultaneous ADT executions.
  maxConcurrentADT: 1,

  // Maximum simultaneous visual particles.
  maxParticles: 180,

  // Default execution timeout.
  defaultTimeout: 20000,

  // Maximum time window for frequency evaluation.
  frequencyWindow: 60000,

  // Automatically stop animations when page is hidden.
  pauseWhenHidden: true,

  // Respect operating system motion preferences.
  respectReducedMotion: true,

  // Allow compatible ADPs during ADT sequences.
  allowADPDuringADT: true,

  // Default cooldown.
  defaultCooldown: 3000,

  // Default priority.
  defaultPriority: 1

});


/* =========================================================
   02. ANIMATION TYPES
========================================================= */

export const ANIMATION_TYPES = Object.freeze({

  ADP: "ADP",

  ADT: "ADT"

});


/* =========================================================
   03. PRIORITY LEVELS
========================================================= */

export const ANIMATION_PRIORITY = Object.freeze({

  LOW: 1,

  NORMAL: 2,

  HIGH: 3,

  CRITICAL: 4

});


/* =========================================================
   04. ANIMATION CHANNELS
========================================================= */

export const ANIMATION_CHANNELS = Object.freeze({

  AMBIENT: "ambient",

  LIGHTING: "lighting",

  CARDS: "cards",

  ORBITS: "orbits",

  PARTICLES: "particles",

  TRANSITIONS: "transitions",

  CONSTELLATIONS: "constellations",

  GLOBAL: "global"

});


/* =========================================================
   05. APPEARANCE CONDITIONS
========================================================= */

export const DEFAULT_APPEARANCE = Object.freeze({

  theme: "default",

  cardAppearance: "standard",

  orbitAppearance: "standard",

  lighting: "standard",

  particles: "standard",

  unlockedAnimations: ["default"],

  specialEffects: []

});


/* =========================================================
   06. ANIMATION DEFINITION FACTORY
========================================================= */

export function defineAnimation(options = {}) {

  const {

    id,

    name = id,

    type = ANIMATION_TYPES.ADP,

    trigger = "manual",

    duration = 3000,

    timeout = ENGINE_CONFIG.defaultTimeout,

    priority = ANIMATION_PRIORITY.NORMAL,

    cooldown = ENGINE_CONFIG.defaultCooldown,

    maxPerMinute = 20,

    channel = ANIMATION_CHANNELS.AMBIENT,

    conflictsWith = [],

    requiredElements = [],

    requiredAppearance = {},

    allowedAppearances = null,

    allowReducedMotion = false,

    requiresVisiblePage = true,

    requiresVisibleElements = true,

    requiresResources = true,

    requiresPermission = true,

    interruptible = true,

    lockInteractions = type === ANIMATION_TYPES.ADT,

    allowDuringADT = false,

    enabled = true

  } = options;


  if (!id || typeof id !== "string") {

    throw new Error(
      "Every animation must have a valid unique ID."
    );

  }


  if (
    !Object.values(ANIMATION_TYPES).includes(type)
  ) {

    throw new Error(
      `Invalid animation type: ${type}`
    );

  }


  return Object.freeze({

    id,

    name,

    type,

    trigger,

    duration,

    timeout,

    priority,

    cooldown,

    maxPerMinute,

    channel,

    conflictsWith: [...conflictsWith],

    requiredElements: [...requiredElements],

    requiredAppearance: {
      ...requiredAppearance
    },

    allowedAppearances:
      allowedAppearances
        ? [...allowedAppearances]
        : null,

    allowReducedMotion,

    requiresVisiblePage,

    requiresVisibleElements,

    requiresResources,

    requiresPermission,

    interruptible,

    lockInteractions,

    allowDuringADT,

    enabled

  });

}


/* =========================================================
   07. GLOBAL ENGINE STATES
========================================================= */

export const ENGINE_STATES = Object.freeze({

  IDLE: "idle",

  RUNNING: "running",

  LOCKED: "locked",

  PAUSED: "paused",

  DESTROYED: "destroyed"

});
