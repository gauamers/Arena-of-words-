
// ============================================================
// OUT OF CONTEXT — ANIMATION ENGINE
// File: js/assets/wallpaper/config.js
// PART 1/2
// ============================================================

// ------------------------------------------------------------
// ENGINE CONFIGURATION
// ------------------------------------------------------------

export const ENGINE_CONFIG = Object.freeze({
  // Concurrency
  maxConcurrentADP: 5,
  maxConcurrentADT: 1,

  // Performance
  maxParticles: 180,
  targetFPS: 40,
  lowPerformanceParticleScale: 0.35,
  mediumPerformanceParticleScale: 0.65,
  highPerformanceParticleScale: 1,

  // Timing
  defaultTimeout: 20000,
  defaultCooldown: 3000,
  frequencyWindow: 60000,
  cleanupGracePeriod: 1500,

  // Behaviour
  pauseWhenHidden: true,
  respectReducedMotion: true,
  allowADPDuringADT: true,

  // Execution
  defaultPriority: 2,
  permissionRequiredByDefault: false,

  // Resource thresholds
  lowMemoryThreshold: 2,
  lowCoreThreshold: 4
});

// ------------------------------------------------------------
// ANIMATION TYPES
// ------------------------------------------------------------

export const ANIMATION_TYPES = Object.freeze({
  ADP: "ADP",
  ADT: "ADT"
});

// ------------------------------------------------------------
// ANIMATION PRIORITIES
// ------------------------------------------------------------

export const ANIMATION_PRIORITY = Object.freeze({
  LOW: 1,
  NORMAL: 2,
  HIGH: 3,
  CRITICAL: 4
});

// ------------------------------------------------------------
// ANIMATION CHANNELS
// ------------------------------------------------------------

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

// ------------------------------------------------------------
// ENGINE STATES
// ------------------------------------------------------------

export const ENGINE_STATES = Object.freeze({
  IDLE: "idle",
  RUNNING: "running",
  LOCKED: "locked",
  PAUSED: "paused",
  DESTROYED: "destroyed"
});

// ------------------------------------------------------------
// DEFAULT APPEARANCE
// ------------------------------------------------------------

const DEFAULT_APPEARANCE_DATA = {
  theme: "default",
  cardAppearance: "standard",
  orbitAppearance: "standard",
  lighting: "standard",
  particles: "standard",

  unlockedAnimations: ["default"],
  specialEffects: []
};

function deepFreeze(value) {
  if (
    value === null ||
    typeof value !== "object" ||
    Object.isFrozen(value)
  ) {
    return value;
  }

  Object.freeze(value);

  for (const key of Object.keys(value)) {
    deepFreeze(value[key]);
  }

  return value;
}

export const DEFAULT_APPEARANCE = deepFreeze(
  DEFAULT_APPEARANCE_DATA
);

// ------------------------------------------------------------
// VALIDATION HELPERS
// ------------------------------------------------------------

function validateString(value, name) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`[OOC] Invalid animation ${name}.`);
  }

  return value.trim();
}

function validateNumber(value, name, minimum = 0) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < minimum
  ) {
    throw new Error(`[OOC] Invalid animation ${name}.`);
  }

  return value;
}

function validateStringArray(value, name) {
  if (!Array.isArray(value)) {
    throw new Error(`[OOC] Animation ${name} must be an array.`);
  }

  const result = value.map(item => validateString(item, name));

  return [...new Set(result)];
}

function cloneObject(value, name) {
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    throw new Error(`[OOC] Animation ${name} must be an object.`);
  }

  return { ...value };
}

// ------------------------------------------------------------
// ANIMATION DEFINITION
// ------------------------------------------------------------

export function defineAnimation(options = {}) {
  const {
    id,
    name,
    type = ANIMATION_TYPES.ADP,
    trigger = "manual",

    duration = 3000,
    timeout = ENGINE_CONFIG.defaultTimeout,

    priority = ANIMATION_PRIORITY.NORMAL,
    cooldown = ENGINE_CONFIG.defaultCooldown,
    maxPerMinute = 20,

    channel = ANIMATION_CHANNELS.AMBIENT,
    channels = null,

    conflictsWith = [],
    resourceClaims = [],

    requiredElements = [],
    requiredAppearance = {},
    allowedAppearances = null,

    allowReducedMotion = false,

    requiresVisiblePage = true,
    requiresVisibleElements = true,
    requiresResources = true,
    requiresPermission = ENGINE_CONFIG.permissionRequiredByDefault,

    interruptible = true,
    lockInteractions = type === ANIMATION_TYPES.ADT,

    allowDuringADT = false,
    enabled = true
  } = options;

  // ----------------------------------------------------------
  // IDENTITY
  // ----------------------------------------------------------

  const validId = validateString(id, "ID");

  const validName = name === undefined
    ? validId
    : validateString(name, "name");

  // ----------------------------------------------------------
  // TYPE AND TRIGGER
  // ----------------------------------------------------------

  if (!Object.values(ANIMATION_TYPES).includes(type)) {
    throw new Error(`[OOC] Invalid animation type: ${type}`);
  }

  const validTrigger = validateString(trigger, "trigger");

  // ----------------------------------------------------------
  // TIMING AND LIMITS
  // ----------------------------------------------------------

  const validDuration = validateNumber(
    duration,
    "duration"
  );

  const validTimeout = validateNumber(
    timeout,
    "timeout",
    1
  );

  const validPriority = validateNumber(
    priority,
    "priority",
    1
  );

  if (!Object.values(ANIMATION_PRIORITY).includes(validPriority)) {
    throw new Error("[OOC] Invalid animation priority.");
  }

  const validCooldown = validateNumber(
    cooldown,
    "cooldown"
  );

  const validMaxPerMinute = validateNumber(
    maxPerMinute,
    "maxPerMinute"
  );

  // ----------------------------------------------------------
  // CHANNELS AND CONFLICTS
  // ----------------------------------------------------------

  if (
    !Object.values(ANIMATION_CHANNELS).includes(channel)
  ) {
    throw new Error(`[OOC] Invalid animation channel: ${channel}`);
  }

  const validChannels = channels === null
    ? [channel]
    : validateStringArray(channels, "channels");

  if (validChannels.length === 0) {
    throw new Error("[OOC] An animation needs at least one channel.");
  }

  for (const item of validChannels) {
    if (!Object.values(ANIMATION_CHANNELS).includes(item)) {
      throw new Error(`[OOC] Invalid animation channel: ${item}`);
    }
  }

  const validConflicts = validateStringArray(
    conflictsWith,
    "conflictsWith"
  );

  const validResourceClaims = validateStringArray(
    resourceClaims,
    "resourceClaims"
  );

  // ----------------------------------------------------------
  // REQUIRED ELEMENTS
  // ----------------------------------------------------------

  const validElements = validateStringArray(
    requiredElements,
    "requiredElements"
  );

  // ----------------------------------------------------------
  // APPEARANCE REQUIREMENTS
  // ----------------------------------------------------------

  const validRequiredAppearance = cloneObject(
    requiredAppearance,
    "requiredAppearance"
  );

  const validAllowedAppearances = allowedAppearances === null
    ? null
    : validateStringArray(
        allowedAppearances,
        "allowedAppearances"
      );

  // ----------------------------------------------------------
  // BOOLEAN OPTIONS
  // ----------------------------------------------------------

  const booleanOptions = {
    allowReducedMotion,
    requiresVisiblePage,
    requiresVisibleElements,
    requiresResources,
    requiresPermission,
    interruptible,
    lockInteractions,
    allowDuringADT,
    enabled
  };

  for (const [key, value] of Object.entries(booleanOptions)) {
    if (typeof value !== "boolean") {
      throw new Error(`[OOC] Animation option "${key}" must be boolean.`);
    }
  }

  // ----------------------------------------------------------
  // ADT / ADP RULES
  // ----------------------------------------------------------

  if (type === ANIMATION_TYPES.ADT && allowDuringADT) {
    throw new Error(
      "[OOC] An ADT cannot be configured to run during another ADT."
    );
  }

  if (type === ANIMATION_TYPES.ADP && lockInteractions) {
    throw new Error(
      "[OOC] An ADP cannot lock lobby interactions."
    );
  }

  // ----------------------------------------------------------
  // FINAL IMMUTABLE DEFINITION
  // ----------------------------------------------------------

  const definition = {
    id: validId,
    name: validName,

    type,
    trigger: validTrigger,

    duration: validDuration,
    timeout: validTimeout,

    priority: validPriority,
    cooldown: validCooldown,
    maxPerMinute: validMaxPerMinute,

    channel,
    channels: validChannels,

    conflictsWith: validConflicts,
    resourceClaims: validResourceClaims,

    requiredElements: validElements,

    requiredAppearance: validRequiredAppearance,
    allowedAppearances: validAllowedAppearances,

    allowReducedMotion,

    requiresVisiblePage,
    requiresVisibleElements,
    requiresResources,
    requiresPermission,

    interruptible,
    lockInteractions,

    allowDuringADT,
    enabled
  };

  return deepFreeze(definition);
}