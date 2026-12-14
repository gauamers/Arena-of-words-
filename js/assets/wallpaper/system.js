// ============================================================
// OUT OF CONTEXT — CENTRAL ANIMATION ENGINE
// File: js/assets/wallpaper/system.js
// PART 1/2
// ============================================================

import {
  ENGINE_CONFIG,
  ANIMATION_TYPES,
  ENGINE_STATES,
  ANIMATION_CHANNELS
} from "./config.js";

import {
  evaluateEligibility,
  evaluateResources
} from "./eligibility.js";

// ------------------------------------------------------------
// UTILITIES
// ------------------------------------------------------------

function createAbortError(reason = "aborted") {
  const error = new Error(`Animation aborted: ${reason}`);
  error.name = "AbortError";
  error.reason = reason;
  return error;
}

function createTimeoutError(id) {
  const error = new Error(`Animation timed out: ${id}`);
  error.name = "TimeoutError";
  return error;
}

function safeCall(callback, ...args) {
  try {
    return callback?.(...args);
  } catch (error) {
    console.error("[OOC] Callback error:", error);
  }
}

function unique(values = []) {
  return [...new Set(values)];
}

function cloneAppearance(appearance = {}) {
  return {
    ...appearance,
    unlockedAnimations: [
      ...(appearance.unlockedAnimations || [])
    ],
    specialEffects: [
      ...(appearance.specialEffects || [])
    ]
  };
}

// ------------------------------------------------------------
// ANIMATION ENGINE
// ------------------------------------------------------------

export class AnimationEngine {
  constructor(options = {}) {
    this.config = {
      ...ENGINE_CONFIG,
      ...options
    };

    this.state = ENGINE_STATES.IDLE;

    this.registry = new Map();
    this.active = new Map();
    this.pending = new Map();

    this.lastExecution = new Map();
    this.executionHistory = new Map();

    this.appearance = cloneAppearance(
      options.appearance || {
        theme: "default",
        cardAppearance: "standard",
        orbitAppearance: "standard",
        lighting: "standard",
        particles: "standard",
        unlockedAnimations: ["default"],
        specialEffects: []
      }
    );

    this.lockOwner = null;

    this.executionCounter = 0;

    this.resources = evaluateResources();

    this.permissionCheck = null;
    this.conditionCheck = null;
    this.resourceCheck = null;

    this.listeners = new Map();

    this.destroyed = false;
    this.destroying = false;

    this.visibilityHandler = () => {
      if (
        this.config.pauseWhenHidden &&
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        this.cancelAll("page-hidden");
      }
    };

    if (typeof document !== "undefined") {
      document.addEventListener(
        "visibilitychange",
        this.visibilityHandler
      );
    }

    this.emit("engine:ready", {
      state: this.state,
      resources: this.resources
    });
  }

  // ----------------------------------------------------------
  // EVENTS
  // ----------------------------------------------------------

  on(eventName, callback) {
    if (typeof callback !== "function") {
      throw new TypeError("[OOC] Invalid event callback.");
    }

    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }

    this.listeners.get(eventName).add(callback);

    return () => this.off(eventName, callback);
  }

  off(eventName, callback) {
    const group = this.listeners.get(eventName);

    if (!group) return;

    group.delete(callback);

    if (group.size === 0) {
      this.listeners.delete(eventName);
    }
  }

  emit(eventName, detail = {}) {
    const callbacks = this.listeners.get(eventName);

    if (callbacks) {
      for (const callback of [...callbacks]) {
        safeCall(callback, detail);
      }
    }

    if (
      typeof document !== "undefined" &&
      typeof CustomEvent !== "undefined"
    ) {
      document.dispatchEvent(
        new CustomEvent(`ooc:${eventName}`, { detail })
      );
    }
  }

  // ----------------------------------------------------------
  // LIFECYCLE
  // ----------------------------------------------------------

  assertAlive() {
    if (this.destroyed || this.destroying) {
      throw new Error("[OOC] Animation engine is unavailable.");
    }
  }

  // ----------------------------------------------------------
  // REGISTRATION
  // ----------------------------------------------------------

  register(definition, handler) {
    this.assertAlive();

    if (!definition?.id) {
      throw new Error("[OOC] Invalid animation definition.");
    }

    if (typeof handler !== "function") {
      throw new TypeError("[OOC] Animation handler must be a function.");
    }

    if (this.registry.has(definition.id)) {
      throw new Error(
        `[OOC] Animation already registered: ${definition.id}`
      );
    }

    if (
      !Object.values(ANIMATION_TYPES).includes(definition.type)
    ) {
      throw new Error(
        `[OOC] Invalid animation type: ${definition.type}`
      );
    }

    this.registry.set(definition.id, {
      definition,
      handler
    });

    this.emit("animation:registered", {
      id: definition.id,
      definition
    });

    return definition.id;
  }

  registerMany(entries = []) {
    this.assertAlive();

    if (!Array.isArray(entries)) {
      throw new TypeError("[OOC] Expected an array.");
    }

    const registered = [];

    for (const entry of entries) {
      registered.push(
        this.register(entry.definition, entry.handler)
      );
    }

    return registered;
  }

  unregister(id) {
    this.assertAlive();

    if (this.active.has(id) || this.pending.has(id)) {
      return false;
    }

    const removed = this.registry.delete(id);

    if (removed) {
      this.emit("animation:unregistered", { id });
    }

    return removed;
  }

  getDefinition(id) {
    return this.registry.get(id)?.definition || null;
  }

  // ----------------------------------------------------------
  // APPEARANCE
  // ----------------------------------------------------------

  setAppearance(nextAppearance = {}) {
    this.assertAlive();

    this.appearance = cloneAppearance({
      ...this.appearance,
      ...nextAppearance
    });

    this.emit("appearance:changed", {
      appearance: this.getAppearance()
    });

    return this.getAppearance();
  }

  getAppearance() {
    return cloneAppearance(this.appearance);
  }

  // ----------------------------------------------------------
  // CUSTOM CHECKS
  // ----------------------------------------------------------

  setPermissionCheck(callback) {
    this.assertAlive();

    if (callback !== null && typeof callback !== "function") {
      throw new TypeError("[OOC] Invalid permission callback.");
    }

    this.permissionCheck = callback;
  }

  setConditionCheck(callback) {
    this.assertAlive();

    if (callback !== null && typeof callback !== "function") {
      throw new TypeError("[OOC] Invalid condition callback.");
    }

    this.conditionCheck = callback;
  }

  setResourceCheck(callback) {
    this.assertAlive();

    if (callback !== null && typeof callback !== "function") {
      throw new TypeError("[OOC] Invalid resource callback.");
    }

    this.resourceCheck = callback;
  }

  // ----------------------------------------------------------
  // STATE
  // ----------------------------------------------------------

  isRunning(id) {
    return this.active.has(id);
  }

  isLocked() {
    return Boolean(this.lockOwner);
  }

  getActiveADT() {
    for (const execution of this.active.values()) {
      if (execution.definition.type === ANIMATION_TYPES.ADT) {
        return execution;
      }
    }

    return null;
  }

  getActiveAnimations() {
    return [...this.active.values()].map(execution => ({
      id: execution.id,
      type: execution.definition.type,
      priority: execution.definition.priority,
      startedAt: execution.startedAt,
      executionId: execution.executionId
    }));
  }

  getActiveCount(type = null) {
    return [...this.active.values()].filter(execution =>
      !type || execution.definition.type === type
    ).length;
  }

  getPendingCount(type = null) {
    return [...this.pending.values()].filter(reservation =>
      !type || reservation.definition.type === type
    ).length;
  }

  hasAvailableSlot(type) {
    const total =
      this.getActiveCount(type) +
      this.getPendingCount(type);

    if (type === ANIMATION_TYPES.ADP) {
      return total < this.config.maxConcurrentADP;
    }

    if (type === ANIMATION_TYPES.ADT) {
      return total < this.config.maxConcurrentADT;
    }

    return false;
  }

  // ----------------------------------------------------------
  // EXECUTION HISTORY
  // ----------------------------------------------------------

  recordExecution(id, now = Date.now()) {
    this.lastExecution.set(id, now);

    if (!this.executionHistory.has(id)) {
      this.executionHistory.set(id, []);
    }

    const history = this.executionHistory.get(id);

    history.push(now);

    const cutoff = now - this.config.frequencyWindow;

    while (history.length && history[0] <= cutoff) {
      history.shift();
    }
  }

  // ----------------------------------------------------------
  // CHANNELS AND CONFLICTS
  // ----------------------------------------------------------

  getChannels(definition) {
    return unique(
      definition.channels?.length
        ? definition.channels
        : [definition.channel || ANIMATION_CHANNELS.AMBIENT]
    );
  }

  hasExplicitConflict(first, second) {
    return (
      first.conflictsWith?.includes(second.id) ||
      second.conflictsWith?.includes(first.id)
    );
  }

  hasResourceConflict(first, second) {
    const firstClaims = first.resourceClaims || [];
    const secondClaims = second.resourceClaims || [];

    return firstClaims.some(resource =>
      secondClaims.includes(resource)
    );
  }

  hasChannelConflict(first, second) {
    const firstChannels = this.getChannels(first);
    const secondChannels = this.getChannels(second);

    if (
      firstChannels.includes(ANIMATION_CHANNELS.GLOBAL) ||
      secondChannels.includes(ANIMATION_CHANNELS.GLOBAL)
    ) {
      return true;
    }

    const exclusiveChannels = new Set([
      ANIMATION_CHANNELS.LIGHTING,
      ANIMATION_CHANNELS.CARDS,
      ANIMATION_CHANNELS.ORBITS,
      ANIMATION_CHANNELS.PARTICLES,
      ANIMATION_CHANNELS.TRANSITIONS,
      ANIMATION_CHANNELS.CONSTELLATIONS
    ]);

    return firstChannels.some(channel =>
      secondChannels.includes(channel) &&
      exclusiveChannels.has(channel)
    );
  }

  areCompatible(first, second) {
    return !(
      this.hasExplicitConflict(first, second) ||
      this.hasResourceConflict(first, second) ||
      this.hasChannelConflict(first, second)
    );
  }

  // ----------------------------------------------------------
  // ADP / ADT COMPATIBILITY
  // ----------------------------------------------------------

  canADPContinueDuringADT(adp, adt) {
    if (
      !this.config.allowADPDuringADT ||
      adp.type !== ANIMATION_TYPES.ADP ||
      adt.type !== ANIMATION_TYPES.ADT
    ) {
      return false;
    }

    if (!adp.allowDuringADT) {
      return false;
    }

    return this.areCompatible(adp, adt);
  }

  evaluateConflicts(definition) {
    const activeADT = this.getActiveADT();

    if (activeADT) {
      if (definition.type === ANIMATION_TYPES.ADT) {
        return {
          allowed: false,
          reason: "adt-already-active"
        };
      }

      if (
        !this.canADPContinueDuringADT(
          definition,
          activeADT.definition
        )
      ) {
        return {
          allowed: false,
          reason: "incompatible-with-active-adt"
        };
      }
    }

    for (const execution of this.active.values()) {
      // An ADT must be allowed to reach prepareADT().
      // It will interrupt incompatible ADPs there.
      if (
        definition.type === ANIMATION_TYPES.ADT &&
        execution.definition.type === ANIMATION_TYPES.ADP
      ) {
        continue;
      }

      if (
        definition.type === ANIMATION_TYPES.ADT &&
        execution.definition.type === ANIMATION_TYPES.ADT
      ) {
        return {
          allowed: false,
          reason: "adt-already-active"
        };
      }

      if (!this.areCompatible(
        definition,
        execution.definition
      )) {
        return {
          allowed: false,
          reason: "animation-conflict",
          conflictingAnimation: execution.id
        };
      }
    }

    return {
      allowed: true,
      reason: null
    };
  }

  evaluatePendingConflicts(definition, ownReservation) {
    for (const reservation of this.pending.values()) {
      if (reservation === ownReservation) continue;

      const other = reservation.definition;

      if (
        definition.type === ANIMATION_TYPES.ADT &&
        other.type === ANIMATION_TYPES.ADP
      ) {
        continue;
      }

      if (
        definition.type === ANIMATION_TYPES.ADT &&
        other.type === ANIMATION_TYPES.ADT
      ) {
        return {
          allowed: false,
          reason: "adt-reservation-exists"
        };
      }

      if (
        other.type === ANIMATION_TYPES.ADT &&
        definition.type === ANIMATION_TYPES.ADP &&
        !this.canADPContinueDuringADT(definition, other)
      ) {
        return {
          allowed: false,
          reason: "incompatible-with-pending-adt"
        };
      }

      if (!this.areCompatible(definition, other)) {
        return {
          allowed: false,
          reason: "pending-animation-conflict",
          conflictingAnimation: reservation.id
        };
      }
    }

    return {
      allowed: true,
      reason: null
    };
  }

  // ----------------------------------------------------------
  // ELIGIBILITY
  // ----------------------------------------------------------

  async canRun(id, context = {}) {
    this.assertAlive();

    const entry = this.registry.get(id);

    if (!entry) {
      return {
        allowed: false,
        reason: "not-registered"
      };
    }

    const definition = entry.definition;

    if (this.active.has(id) || this.pending.has(id)) {
      return {
        allowed: false,
        reason: "already-running"
      };
    }

    if (!this.hasAvailableSlot(definition.type)) {
      return {
        allowed: false,
        reason: "concurrency-limit"
      };
    }

    const conflicts = this.evaluateConflicts(definition);

    if (!conflicts.allowed) return conflicts;

    return evaluateEligibility({
      definition,
      appearance: this.appearance,
      lastExecution: this.lastExecution.get(id),
      executionHistory: this.executionHistory.get(id) || [],
      resources: this.resources,
      frequencyWindow: this.config.frequencyWindow,
      respectReducedMotion: this.config.respectReducedMotion,
      context: {
        ...context,
        permissionCheck: context.permissionCheck || this.permissionCheck,
        conditionCheck: context.conditionCheck || this.conditionCheck,
        resourceCheck: context.resourceCheck || this.resourceCheck
      }
    });
  }

  // ----------------------------------------------------------
  // RESERVATIONS
  // ----------------------------------------------------------

  reserve(id, definition, context) {
    let resolveFinished;

    const finishedPromise = new Promise(resolve => {
      resolveFinished = resolve;
    });

    const reservation = {
      id,
      definition,
      context,
      controller: new AbortController(),
      createdAt: Date.now(),
      status: "checking",
      finishedPromise,
      resolveFinished
    };

    this.pending.set(id, reservation);

    return reservation;
  }

  releaseReservation(id, reservation) {
    if (this.pending.get(id) === reservation) {
      this.pending.delete(id);
    }
  }

  // ----------------------------------------------------------
  // EXECUTION OBJECT
  // ----------------------------------------------------------

  createExecution(id, definition, reservation, context) {
    let resolveFinished;

    const finished = new Promise(resolve => {
      resolveFinished = resolve;
    });

    return {
      id,
      definition,
      context,

      executionId: ++this.executionCounter,

      controller: reservation.controller,
      signal: reservation.controller.signal,

      startedAt: Date.now(),
      status: "starting",

      cleanupStack: [],
      cleanupPromise: null,

      handlerPromise: null,
      handlerSettled: false,

      timeoutId: null,
      abortListener: null,

      finished,
      resolveFinished,

      abortReason: null,
      error: null,
      result: undefined
    };
  }

  // ----------------------------------------------------------
  // CLEANUP
  // ----------------------------------------------------------

  registerCleanup(execution, cleanup) {
    if (typeof cleanup !== "function") {
      throw new TypeError("[OOC] Cleanup must be a function.");
    }

    if (execution.cleanupPromise) {
      execution.cleanupPromise = execution.cleanupPromise.then(
        () => cleanup()
      ).catch(error => {
        this.emit("animation:cleanup-error", {
          id: execution.id,
          error
        });
      });

      return;
    }

    execution.cleanupStack.push(cleanup);
  }

  async runCleanup(execution) {
    if (execution.cleanupPromise) {
      return execution.cleanupPromise;
    }

    execution.cleanupPromise = (async () => {
      const tasks = execution.cleanupStack.splice(0).reverse();

      for (const cleanup of tasks) {
        try {
          await cleanup();
        } catch (error) {
          this.emit("animation:cleanup-error", {
            id: execution.id,
            executionId: execution.executionId,
            error
          });
        }
      }
    })();

    return execution.cleanupPromise;
  }
