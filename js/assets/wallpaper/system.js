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

function isPromise(value) {
  return value && typeof value.then === "function";
}

function safeCall(callback, ...args) {
  try {
    return callback?.(...args);
  } catch (error) {
    console.error("[OOC] Callback error:", error);
    return undefined;
  }
}

function cloneAppearance(appearance) {
  if (!appearance || typeof appearance !== "object") {
    return {};
  }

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

function unique(values = []) {
  return [...new Set(values)];
}

function isAbortError(error) {
  return error?.name === "AbortError";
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

    // Registered animations
    this.registry = new Map();

    // Running animations
    this.active = new Map();

    // Pending execution reservations
    this.pending = new Map();

    // Historical execution data
    this.lastExecution = new Map();
    this.executionHistory = new Map();

    // Appearance state
    this.appearance = cloneAppearance(
      options.appearance || ENGINE_CONFIG.defaultAppearance || {
        theme: "default",
        cardAppearance: "standard",
        orbitAppearance: "standard",
        lighting: "standard",
        particles: "standard",
        unlockedAnimations: ["default"],
        specialEffects: []
      }
    );

    // Lock ownership
    this.lockOwner = null;

    // Execution identity
    this.executionCounter = 0;

    // Device resources
    this.resources = evaluateResources();

    // Permission and condition callbacks
    this.permissionCheck = null;
    this.conditionCheck = null;
    this.resourceCheck = null;

    // Event listeners
    this.listeners = new Map();

    // Lifecycle
    this.destroyed = false;
    this.destroying = false;

    // Visibility management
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
  // EVENT SYSTEM
  // ----------------------------------------------------------

  on(eventName, callback) {
    if (typeof callback !== "function") {
      throw new TypeError("[OOC] Event callback must be a function.");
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
        new CustomEvent(`ooc:${eventName}`, {
          detail
        })
      );
    }
  }

  // ----------------------------------------------------------
  // REGISTRATION
  // ----------------------------------------------------------

  register(definition, handler) {
    this.assertAlive();

    if (!definition || !definition.id) {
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
      throw new TypeError("[OOC] registerMany expects an array.");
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
      throw new TypeError("[OOC] Permission check must be a function.");
    }

    this.permissionCheck = callback;
  }

  setConditionCheck(callback) {
    this.assertAlive();

    if (callback !== null && typeof callback !== "function") {
      throw new TypeError("[OOC] Condition check must be a function.");
    }

    this.conditionCheck = callback;
  }

  setResourceCheck(callback) {
    this.assertAlive();

    if (callback !== null && typeof callback !== "function") {
      throw new TypeError("[OOC] Resource check must be a function.");
    }

    this.resourceCheck = callback;
  }

  // ----------------------------------------------------------
  // STATE HELPERS
  // ----------------------------------------------------------

  assertAlive() {
    if (this.destroyed || this.destroying) {
      throw new Error("[OOC] Animation engine is unavailable.");
    }
  }

  isRunning(id) {
    return this.active.has(id);
  }

  isLocked() {
    return Boolean(this.lockOwner);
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
    let count = 0;

    for (const execution of this.active.values()) {
      if (!type || execution.definition.type === type) {
        count++;
      }
    }

    return count;
  }

  getPendingCount(type = null) {
    let count = 0;

    for (const reservation of this.pending.values()) {
      if (!type || reservation.definition.type === type) {
        count++;
      }
    }

    return count;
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
  // CONFLICT DETECTION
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

    // Ambient effects can coexist unless another conflict
    // is explicitly declared.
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
  // ADT COMPATIBILITY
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
    if (this.lockOwner) {
      const owner = this.lockOwner.definition;

      if (definition.type === ANIMATION_TYPES.ADT) {
        return {
          allowed: false,
          reason: "adt-already-active"
        };
      }

      if (
        definition.type === ANIMATION_TYPES.ADP &&
        !this.canADPContinueDuringADT(definition, owner)
      ) {
        return {
          allowed: false,
          reason: "incompatible-with-active-adt"
        };
      }
    }

    for (const execution of this.active.values()) {
      if (execution.definition.type === ANIMATION_TYPES.ADT) {
        if (
          definition.type === ANIMATION_TYPES.ADP &&
          !this.canADPContinueDuringADT(
            definition,
            execution.definition
          )
        ) {
          return {
            allowed: false,
            reason: "incompatible-with-active-adt"
          };
        }
      }

      if (!this.areCompatible(definition, execution.definition)) {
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

  // ----------------------------------------------------------
  // CONCURRENCY
  // ----------------------------------------------------------

  hasAvailableSlot(type) {
    const active = this.getActiveCount(type);
    const pending = this.getPendingCount(type);

    if (type === ANIMATION_TYPES.ADP) {
      return (
        active + pending < this.config.maxConcurrentADP
      );
    }

    if (type === ANIMATION_TYPES.ADT) {
      return (
        active + pending < this.config.maxConcurrentADT
      );
    }

    return false;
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

    const conflictResult = this.evaluateConflicts(definition);

    if (!conflictResult.allowed) {
      return conflictResult;
    }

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
  // INTERNAL RESERVATIONS
  // ----------------------------------------------------------

  reserve(id, definition, context) {
    const reservation = {
      id,
      definition,
      context,
      controller: new AbortController(),
      createdAt: Date.now(),
      status: "checking"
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
  // EXECUTION HELPERS
  // ----------------------------------------------------------

  createExecution(id, definition, reservation, context) {
    const controller = reservation.controller;

    let resolveFinished;

    const finished = new Promise(resolve => {
      resolveFinished = resolve;
    });

    return {
      id,
      definition,
      context,

      executionId: ++this.executionCounter,
      controller,
      signal: controller.signal,

      startedAt: Date.now(),
      status: "starting",

      cleanupStack: [],
      cleanupPromise: null,

      handlerPromise: null,
      timeoutId: null,
      abortListener: null,

      finished,
      resolveFinished,

      abortReason: null,
      handlerSettled: false,
      result: undefined,
      error: null
    };
  }

  // ----------------------------------------------------------
  // CLEANUP REGISTRATION
  // ----------------------------------------------------------

  registerCleanup(execution, cleanup) {
    if (typeof cleanup !== "function") {
      throw new TypeError("[OOC] Cleanup must be a function.");
    }

    if (execution.status === "finished") {
      safeCall(cleanup);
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
// PENDING EXECUTION CONFLICTS
// ------------------------------------------------------------

  evaluatePendingConflicts(definition, ownReservation = null) {
    for (const reservation of this.pending.values()) {
      if (reservation === ownReservation) continue;

      const other = reservation.definition;

      if (definition.type === ANIMATION_TYPES.ADT) {
        if (other.type === ANIMATION_TYPES.ADT) {
          return {
            allowed: false,
            reason: "adt-reservation-exists"
          };
        }

        if (
          other.type === ANIMATION_TYPES.ADP &&
          !this.canADPContinueDuringADT(other, definition)
        ) {
          continue;
        }
      }

      if (other.type === ANIMATION_TYPES.ADT) {
        if (
          definition.type === ANIMATION_TYPES.ADP &&
          !this.canADPContinueDuringADT(definition, other)
        ) {
          return {
            allowed: false,
            reason: "incompatible-with-pending-adt"
          };
        }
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

    this.state = ENGINE_STATES.LOCKED;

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

// ------------------------------------------------------------
// INTERRUPT INCOMPATIBLE ANIMATIONS
// ------------------------------------------------------------

  async prepareADT(definition, reservation) {
    // Cancel incompatible pending ADPs.
    const pendingTasks = [];

    for (const [id, other] of this.pending) {
      if (other === reservation) continue;

      if (
        other.definition.type === ANIMATION_TYPES.ADP &&
        !this.canADPContinueDuringADT(
          other.definition,
          definition
        )
      ) {
        other.controller.abort("preempted-by-adt");

        pendingTasks.push(
          other.finishedPromise?.catch(() => undefined)
        );
      }
    }

    // Cancel incompatible active ADPs.
    const activeTasks = [];

    for (const execution of [...this.active.values()]) {
      if (execution.definition.type !== ANIMATION_TYPES.ADP) {
        continue;
      }

      if (
        !this.canADPContinueDuringADT(
          execution.definition,
          definition
        )
      ) {
        if (!execution.definition.interruptible) {
          throw new Error(
            `[OOC] ADT cannot interrupt non-interruptible animation: ${execution.id}`
          );
        }

        this.cancel(
          execution.id,
          "preempted-by-adt"
        );

        activeTasks.push(execution.finished);
      }
    }

    await Promise.all([
      ...pendingTasks,
      ...activeTasks
    ]);

    if (reservation.controller.signal.aborted) {
      throw createAbortError(
        reservation.controller.signal.reason
      );
    }

    // Recheck for remaining incompatible executions.
    for (const execution of this.active.values()) {
      if (
        execution.definition.type === ANIMATION_TYPES.ADP &&
        !this.canADPContinueDuringADT(
          execution.definition,
          definition
        )
      ) {
        throw new Error(
          `[OOC] Incompatible animation did not stop: ${execution.id}`
        );
      }
    }
  }

// ------------------------------------------------------------
// EXECUTION RESULT HANDLING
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

  async waitForHandler(execution, gracePeriod) {
    if (!execution.handlerPromise) return;

    let graceTimer;

    try {
      await Promise.race([
        execution.handlerPromise.catch(() => undefined),

        new Promise(resolve => {
          graceTimer = setTimeout(resolve, gracePeriod);
        })
      ]);
    } finally {
      clearTimeout(graceTimer);
    }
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

    const reservation = this.reserve(
      id,
      definition,
      context
    );

    let execution = null;
    let started = false;

    // Promise used to let an ADT wait for this reservation
    // to either start or be rejected.
    let resolveReservation;

    reservation.finishedPromise = new Promise(resolve => {
      resolveReservation = resolve;
    });

    try {
      this.assertAlive();

      const initialConflict = this.evaluateConflicts(definition);

      if (!initialConflict.allowed) {
        return {
          started: false,
          reason: initialConflict.reason,
          details: initialConflict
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

      // An ADT takes over only after incompatible ADPs
      // have been safely interrupted.
      if (definition.type === ANIMATION_TYPES.ADT) {
        await this.prepareADT(definition, reservation);
      }

      if (reservation.controller.signal.aborted) {
        throw createAbortError(
          reservation.controller.signal.reason
        );
      }

      // Recheck active conflicts after asynchronous checks.
      const conflictResult = this.evaluateConflicts(definition);

      if (!conflictResult.allowed) {
        return {
          started: false,
          reason: conflictResult.reason,
          details: conflictResult
        };
      }

      const pendingConflict = this.evaluatePendingConflicts(
        definition,
        reservation
      );

      if (!pendingConflict.allowed) {
        return {
          started: false,
          reason: pendingConflict.reason,
          details: pendingConflict
        };
      }

      // The reservation already occupies a concurrency slot.
      const activeCount = this.getActiveCount(definition.type);

      const limit = definition.type === ANIMATION_TYPES.ADP
        ? this.config.maxConcurrentADP
        : this.config.maxConcurrentADT;

      if (activeCount >= limit) {
        return {
          started: false,
          reason: "concurrency-limit"
        };
      }

      execution = this.createExecution(
        id,
        definition,
        reservation,
        context
      );

      execution.elements = eligibility.elements || [];
      execution.resources = eligibility.resources || this.resources;

      // Acquire the ADT lock immediately before activation.
      if (definition.type === ANIMATION_TYPES.ADT) {
        this.acquireLock(execution);
      }

      this.releaseReservation(id, reservation);

      this.active.set(id, execution);

      execution.status = "running";
      started = true;

      this.recordExecution(id);

      this.state = this.lockOwner
        ? ENGINE_STATES.LOCKED
        : ENGINE_STATES.RUNNING;

      this.emit("animation:start", {
        id,
        executionId: execution.executionId,
        definition,
        startedAt: execution.startedAt
      });

      // ------------------------------------------------------
      // CLEANUP REGISTRATION
      // ------------------------------------------------------

      const registerCleanup = cleanup => {
        this.registerCleanup(execution, cleanup);
      };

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

        registerCleanup
      };

      // ------------------------------------------------------
      // HANDLER EXECUTION
      // ------------------------------------------------------

      execution.handlerPromise = Promise.resolve().then(
        () => handler(handlerContext)
      ).then(result => {
        this.acceptHandlerResult(execution, result);
        execution.handlerSettled = true;
        return result;
      }).catch(error => {
        execution.handlerSettled = true;
        throw error;
      });

      // ------------------------------------------------------
      // TIMEOUT
      // ------------------------------------------------------

      let timeoutReject;

      const timeoutPromise = new Promise((_, reject) => {
        timeoutReject = reject;

        execution.timeoutId = setTimeout(() => {
          const error = createTimeoutError(id);

          execution.abortReason = "timeout";

          if (!execution.signal.aborted) {
            execution.controller.abort("timeout");
          }

          reject(error);
        }, definition.timeout);
      });

      // ------------------------------------------------------
      // ABORT
      // ------------------------------------------------------

      const abortPromise = new Promise((_, reject) => {
        execution.abortListener = () => {
          reject(
            createAbortError(
              execution.signal.reason || "aborted"
            )
          );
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
      // RACE
      // ------------------------------------------------------

      try {
        execution.result = await Promise.race([
          execution.handlerPromise,
          timeoutPromise,
          abortPromise
        ]);
      } catch (error) {
        execution.error = error;

        if (!isAbortError(error) && error.name !== "TimeoutError") {
          this.emit("animation:error", {
            id,
            executionId: execution.executionId,
            error
          });
        }

        throw error;
      }

      return {
        started: true,
        completed: true,
        id,
        executionId: execution.executionId,
        result: execution.result
      };

    } catch (error) {
      if (!isAbortError(error) && error.name !== "TimeoutError") {
        this.emit("animation:error", {
          id,
          executionId: execution?.executionId || null,
          error
        });
      }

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

        // Give an aborted handler a short opportunity to settle.
        // Registered cleanup is always executed even if it does not.
        if (!execution.handlerSettled) {
          await this.waitForHandler(
            execution,
            this.config.cleanupGracePeriod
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

        this.state = this.destroyed
          ? ENGINE_STATES.DESTROYED
          : this.lockOwner
            ? ENGINE_STATES.LOCKED
            : this.active.size > 0
              ? ENGINE_STATES.RUNNING
              : ENGINE_STATES.IDLE;

        this.emit("animation:stopped", {
          id,
          executionId: execution.executionId,
          reason: execution.abortReason ||
            (execution.error?.name === "TimeoutError"
              ? "timeout"
              : execution.error
                ? "error"
                : "completed")
        });

        execution.resolveFinished();
      }

      this.releaseReservation(id, reservation);

      resolveReservation?.();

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

    await Promise.all(tasks);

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

    await Promise.all(tasks);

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

      lockOwner: this.lockOwner
        ? this.lockOwner.id
        : null,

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
// ENGINE DESTRUCTION
// ------------------------------------------------------------

  async destroy() {
    if (this.destroyed || this.destroying) return;

    // Prevent new work before cancellation begins.
    this.destroying = true;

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

   