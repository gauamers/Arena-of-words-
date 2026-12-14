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

// ------------------------------------------------------------
// ADT LOCK
// ------------------------------------------------------------

  acquireLock(execution) {
    if (!execution.definition.lockInteractions) {
      return false;
    }

    if (this.lockOwner) {
      throw new Error("[OOC] Lobby is already locked.");
    }

    this.lockOwner = execution;
    this.updateState();

    this.emit("lobby:lock", {
      id: execution.id,
      executionId: execution.executionId,
      definition: execution.definition
    });

    this.emit("engine:locked", {
      id: execution.id,
      executionId: execution.executionId
    });

    return true;
  }

  releaseLock(execution) {
    if (!this.lockOwner) return false;

    if (
      execution &&
      this.lockOwner.executionId !== execution.executionId
    ) {
      return false;
    }

    const previousOwner = this.lockOwner;
    this.lockOwner = null;

    this.updateState();

    this.emit("lobby:unlock", {
      id: previousOwner.id,
      executionId: previousOwner.executionId
    });

    this.emit("engine:unlocked", {
      id: previousOwner.id,
      executionId: previousOwner.executionId
    });

    return true;
  }

  updateState() {
    if (this.destroyed) {
      this.state = ENGINE_STATES.DESTROYED;
    } else if (this.destroying) {
      this.state = ENGINE_STATES.PAUSED;
    } else if (this.lockOwner) {
      this.state = ENGINE_STATES.LOCKED;
    } else if (this.active.size > 0) {
      this.state = ENGINE_STATES.RUNNING;
    } else {
      this.state = ENGINE_STATES.IDLE;
    }
  }

// ------------------------------------------------------------
// WAIT WITH A SAFETY LIMIT
// ------------------------------------------------------------

  async waitWithGrace(promise, grace = this.config.cleanupGracePeriod) {
    let timer;

    try {
      await Promise.race([
        promise,
        new Promise(resolve => {
          timer = setTimeout(resolve, grace);
        })
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

// ------------------------------------------------------------
// PREPARE ADT
// ------------------------------------------------------------

  async prepareADT(definition, reservation) {
    const waiting = [];

    // Interrupt incompatible pending ADPs.
    for (const other of this.pending.values()) {
      if (other === reservation) continue;

      if (other.definition.type !== ANIMATION_TYPES.ADP) {
        continue;
      }

      if (
        !this.canADPContinueDuringADT(
          other.definition,
          definition
        )
      ) {
        other.controller.abort("preempted-by-adt");
        waiting.push(other.finishedPromise);
      }
    }

    // Interrupt incompatible active ADPs.
    for (const execution of [...this.active.values()]) {
      if (execution.definition.type !== ANIMATION_TYPES.ADP) {
        continue;
      }

      if (
        this.canADPContinueDuringADT(
          execution.definition,
          definition
        )
      ) {
        continue;
      }

      if (!execution.definition.interruptible) {
        throw new Error(
          `[OOC] ADT cannot interrupt non-interruptible animation: ${execution.id}`
        );
      }

      this.cancel(execution.id, "preempted-by-adt");
      waiting.push(execution.finished);
    }

    await this.waitWithGrace(
      Promise.allSettled(waiting)
    );

    if (reservation.controller.signal.aborted) {
      throw createAbortError(
        reservation.controller.signal.reason
      );
    }

    // Verify that no incompatible active ADP remains.
    for (const execution of this.active.values()) {
      if (
        execution.definition.type === ANIMATION_TYPES.ADP &&
        !this.canADPContinueDuringADT(
          execution.definition,
          definition
        )
      ) {
        throw new Error(
          `[OOC] Incompatible animation is still active: ${execution.id}`
        );
      }
    }
  }

// ------------------------------------------------------------
// HANDLER RESULT
// ------------------------------------------------------------

  acceptHandlerResult(execution, result) {
    if (typeof result === "function") {
      this.registerCleanup(execution, result);
    } else if (
      result &&
      typeof result === "object" &&
      typeof result.cleanup === "function"
    ) {
      this.registerCleanup(execution, result.cleanup);
    }

    execution.result = result;
  }

// ------------------------------------------------------------
// MAIN EXECUTION
// ------------------------------------------------------------

  async run(id, context = {}) {
    this.assertAlive();

    const entry = this.registry.get(id);

    if (!entry) {
      return {
        started: false,
        reason: "not-registered"
      };
    }

    const { definition, handler } = entry;

    if (this.active.has(id) || this.pending.has(id)) {
      return {
        started: false,
        reason: "already-running"
      };
    }

    if (!this.hasAvailableSlot(definition.type)) {
      return {
        started: false,
        reason: "concurrency-limit"
      };
    }

    // Reserve synchronously before any asynchronous operation.
    const reservation = this.reserve(
      id,
      definition,
      context
    );

    let execution = null;
    let started = false;

    try {
      this.assertAlive();

      if (reservation.controller.signal.aborted) {
        throw createAbortError(
          reservation.controller.signal.reason
        );
      }

      // Check whether another ADT is already active.
      const activeConflict = this.evaluateConflicts(definition);

      if (!activeConflict.allowed) {
        return {
          started: false,
          reason: activeConflict.reason
        };
      }

      // Check pending ADT reservations before doing expensive work.
      const pendingConflict = this.evaluatePendingConflicts(
        definition,
        reservation
      );

      if (!pendingConflict.allowed) {
        return {
          started: false,
          reason: pendingConflict.reason
        };
      }

      const eligibility = await evaluateEligibility({
        definition,
        appearance: this.appearance,
        lastExecution: this.lastExecution.get(id),
        executionHistory: this.executionHistory.get(id) || [],
        resources: this.resources,
        frequencyWindow: this.config.frequencyWindow,
        respectReducedMotion: this.config.respectReducedMotion,

        context: {
          ...context,
          signal: reservation.controller.signal,
          permissionCheck:
            context.permissionCheck || this.permissionCheck,
          conditionCheck:
            context.conditionCheck || this.conditionCheck,
          resourceCheck:
            context.resourceCheck || this.resourceCheck
        }
      });

      this.assertAlive();

      if (reservation.controller.signal.aborted) {
        throw createAbortError(
          reservation.controller.signal.reason
        );
      }

      if (!eligibility.allowed) {
        return {
          started: false,
          reason: eligibility.reason,
          details: eligibility.details
        };
      }

      // ADT takes priority over incompatible active ADPs.
      if (definition.type === ANIMATION_TYPES.ADT) {
        await this.prepareADT(definition, reservation);
      }

      if (reservation.controller.signal.aborted) {
        throw createAbortError(
          reservation.controller.signal.reason
        );
      }

      // Recheck active and pending conflicts after async checks.
      const finalConflict = this.evaluateConflicts(definition);

      if (!finalConflict.allowed) {
        return {
          started: false,
          reason: finalConflict.reason
        };
      }

      const finalPendingConflict = this.evaluatePendingConflicts(
        definition,
        reservation
      );

      if (!finalPendingConflict.allowed) {
        return {
          started: false,
          reason: finalPendingConflict.reason
        };
      }

      const limit = definition.type === ANIMATION_TYPES.ADP
        ? this.config.maxConcurrentADP
        : this.config.maxConcurrentADT;

      if (this.getActiveCount(definition.type) >= limit) {
        return {
          started: false,
          reason: "concurrency-limit"
        };
      }

      // Create the execution and transfer the reservation.
      execution = this.createExecution(
        id,
        definition,
        reservation,
        context
      );

      execution.elements = eligibility.elements || [];
      execution.resources = eligibility.resources || this.resources;

      // ADT acquires interaction lock before becoming active.
      if (definition.type === ANIMATION_TYPES.ADT) {
        this.acquireLock(execution);
      }

      this.releaseReservation(id, reservation);

      this.active.set(id, execution);

      execution.status = "running";
      started = true;

      this.recordExecution(id);
      this.updateState();

      this.emit("animation:start", {
        id,
        executionId: execution.executionId,
        definition,
        startedAt: execution.startedAt
      });

      // ------------------------------------------------------
      // HANDLER CONTEXT
      // ------------------------------------------------------

      const handlerContext = {
        id,
        executionId: execution.executionId,

        definition,
        elements: execution.elements,

        signal: execution.signal,
        engine: this,

        context,

        appearance: this.getAppearance(),
        resources: execution.resources,

        startedAt: execution.startedAt,

        registerCleanup: cleanup => {
          this.registerCleanup(execution, cleanup);
        }
      };

      // ------------------------------------------------------
      // START HANDLER
      // ------------------------------------------------------

      execution.handlerPromise = Promise.resolve()
        .then(() => handler(handlerContext))
        .then(result => {
          this.acceptHandlerResult(execution, result);
          execution.handlerSettled = true;
          return result;
        })
        .catch(error => {
          execution.handlerSettled = true;
          throw error;
        });

      // ------------------------------------------------------
      // TIMEOUT
      // ------------------------------------------------------

      const timeoutPromise = new Promise((_, reject) => {
        execution.timeoutId = setTimeout(() => {
          execution.abortReason = "timeout";

          if (!execution.signal.aborted) {
            execution.controller.abort("timeout");
          }

          reject(createTimeoutError(id));
        }, definition.timeout);
      });

      // ------------------------------------------------------
      // ABORT
      // ------------------------------------------------------

      const abortPromise = new Promise((_, reject) => {
        execution.abortListener = () => {
          const reason = execution.signal.reason || "aborted";

          if (reason === "timeout") {
            reject(createTimeoutError(id));
          } else {
            reject(createAbortError(reason));
          }
        };

        execution.signal.addEventListener(
          "abort",
          execution.abortListener,
          { once: true }
        );

        if (execution.signal.aborted) {
          execution.abortListener();
        }
      });

      // ------------------------------------------------------
      // EXECUTION RACE
      // ------------------------------------------------------

      const result = await Promise.race([
        execution.handlerPromise,
        timeoutPromise,
        abortPromise
      ]);

      return {
        started: true,
        completed: true,
        id,
        executionId: execution.executionId,
        result
      };

    } catch (error) {
      if (isAbortError(error)) {
        return {
          started,
          completed: false,
          cancelled: true,
          reason: error.reason || "aborted",
          id
        };
      }

      if (error.name === "TimeoutError") {
        return {
          started,
          completed: false,
          timedOut: true,
          reason: "timeout",
          id
        };
      }

      this.emit("animation:error", {
        id,
        executionId: execution?.executionId || null,
        error
      });

      return {
        started,
        completed: false,
        reason: "execution-error",
        error,
        id
      };

    } finally {
      if (execution) {
        execution.status = "finishing";

        clearTimeout(execution.timeoutId);

        if (execution.abortListener) {
          execution.signal.removeEventListener(
            "abort",
            execution.abortListener
          );
        }

        // Allow the handler to finish its cancellation routine.
        if (!execution.handlerSettled) {
          await this.waitWithGrace(
            execution.handlerPromise.catch(() => undefined)
          );
        }

        await this.runCleanup(execution);

        execution.status = "finished";

        if (
          this.active.get(id)?.executionId === execution.executionId
        ) {
          this.active.delete(id);
        }

        this.releaseLock(execution);

        this.updateState();

        this.emit("animation:stopped", {
          id,
          executionId: execution.executionId,
          reason: execution.abortReason ||
            (execution.error?.name === "TimeoutError"
              ? "timeout"
              : "completed")
        });

        execution.resolveFinished();
      }

      this.releaseReservation(id, reservation);

      reservation.resolveFinished();

      if (!execution && !started) {
        this.emit("animation:rejected", {
          id,
          reason: reservation.controller.signal.aborted
            ? reservation.controller.signal.reason || "aborted"
            : "not-eligible"
        });
      }
    }
  }

// ------------------------------------------------------------
// CANCELLATION
// ------------------------------------------------------------

  cancel(id, reason = "manual-cancel") {
    const reservation = this.pending.get(id);

    if (reservation) {
      reservation.controller.abort(reason);
      return true;
    }

    const execution = this.active.get(id);

    if (!execution) return false;

    if (!execution.definition.interruptible) {
      return false;
    }

    execution.abortReason = reason;

    if (!execution.signal.aborted) {
      execution.controller.abort(reason);
    }

    this.emit("animation:cancel", {
      id,
      executionId: execution.executionId,
      reason
    });

    return true;
  }

  async cancelAll(reason = "cancel-all") {
    const pending = [...this.pending.values()];
    const active = [...this.active.values()];

    for (const reservation of pending) {
      reservation.controller.abort(reason);
    }

    const tasks = [];

    for (const execution of active) {
      if (!execution.definition.interruptible) continue;

      this.cancel(execution.id, reason);
      tasks.push(execution.finished);
    }

    const pendingTasks = pending.map(item =>
      item.finishedPromise
    );

    await this.waitWithGrace(
      Promise.allSettled([...tasks, ...pendingTasks])
    );

    return {
      cancelled: tasks.length,
      pendingCancelled: pending.length
    };
  }

  async cancelByType(type, reason = "type-cancel") {
    if (!Object.values(ANIMATION_TYPES).includes(type)) {
      throw new Error(`[OOC] Invalid animation type: ${type}`);
    }

    const pending = [...this.pending.values()].filter(
      item => item.definition.type === type
    );

    const active = [...this.active.values()].filter(
      item => item.definition.type === type
    );

    for (const reservation of pending) {
      reservation.controller.abort(reason);
    }

    const tasks = [];

    for (const execution of active) {
      if (!execution.definition.interruptible) continue;

      this.cancel(execution.id, reason);
      tasks.push(execution.finished);
    }

    await this.waitWithGrace(
      Promise.allSettled([
        ...tasks,
        ...pending.map(item => item.finishedPromise)
      ])
    );

    return {
      cancelled: tasks.length,
      pendingCancelled: pending.length
    };
  }

// ------------------------------------------------------------
// STATUS
// ------------------------------------------------------------

  getStatus() {
    return {
      state: this.state,
      destroyed: this.destroyed,
      destroying: this.destroying,

      locked: this.isLocked(),

      lockOwner: this.lockOwner?.id || null,

      registered: this.registry.size,

      active: this.getActiveAnimations(),

      pending: [...this.pending.values()].map(item => ({
        id: item.id,
        type: item.definition.type,
        status: item.status,
        createdAt: item.createdAt
      })),

      resources: { ...this.resources },

      appearance: this.getAppearance()
    };
  }

// ------------------------------------------------------------
// RESOURCE REFRESH
// ------------------------------------------------------------

  refreshResources() {
    this.assertAlive();

    this.resources = evaluateResources();

    this.emit("engine:resources-changed", {
      resources: this.resources
    });

    return { ...this.resources };
  }

// ------------------------------------------------------------
// DESTRUCTION
// ------------------------------------------------------------

  async destroy() {
    if (this.destroyed || this.destroying) return;

    // Block new executions immediately.
    this.destroying = true;
    this.updateState();

    const pending = [...this.pending.values()];

    for (const reservation of pending) {
      reservation.controller.abort("engine-destroyed");
    }

    await this.cancelAll("engine-destroyed");

    if (typeof document !== "undefined") {
      document.removeEventListener(
        "visibilitychange",
        this.visibilityHandler
      );
    }

    this.releaseLock();

    this.registry.clear();
    this.pending.clear();

    this.lastExecution.clear();
    this.executionHistory.clear();

    this.destroyed = true;
    this.destroying = false;

    this.state = ENGINE_STATES.DESTROYED;

    this.emit("engine:destroyed", {
      state: this.state
    });

    this.listeners.clear();
  }
}