
/* =========================================================
   OUT OF CONTEXT
   CENTRAL ANIMATION ENGINE
   SYSTEM.JS — PART 1/2
========================================================= */

import {

  ENGINE_CONFIG,
  ANIMATION_TYPES,
  ENGINE_STATES

} from "./config.js";


import {

  evaluateEligibility,
  evaluateResources

} from "./eligibility.js";


/* =========================================================
   01. ANIMATION ENGINE CLASS
========================================================= */

export class AnimationEngine {

  constructor(options = {}) {

    this.config = {

      ...ENGINE_CONFIG,

      ...options

    };


    this.state = ENGINE_STATES.IDLE;


    // Registered animations.
    this.registry = new Map();


    // Currently executing animations.
    this.active = new Map();


    // Last execution timestamps.
    this.lastExecution = new Map();


    // Frequency history.
    this.executionHistory = new Map();


    // Current appearance.
    this.appearance = {

      theme: "default",

      cardAppearance: "standard",

      orbitAppearance: "standard",

      lighting: "standard",

      particles: "standard",

      unlockedAnimations: ["default"],

      specialEffects: []

    };


    // Current ADT lock.
    this.lockOwner = null;


    // Global execution counter.
    this.executionCounter = 0;


    // Device resources.
    this.resources = evaluateResources();


    // Global permission callback.
    this.permissionCheck = null;


    // Event subscribers.
    this.listeners = new Map();


    // Destruction state.
    this.destroyed = false;


    // Visibility handler.
    this.visibilityHandler = () => {

      if (
        document.visibilityState === "hidden" &&
        this.config.pauseWhenHidden
      ) {

        this.cancelAll(
          "page-hidden"
        );

      }

    };


    document.addEventListener(
      "visibilitychange",
      this.visibilityHandler
    );


    this.emit("engine:ready", {

      state: this.state,

      resources: this.resources

    });

  }


  /* =======================================================
     02. EVENT SYSTEM
  ======================================================= */

  on(eventName, callback) {

    if (typeof callback !== "function") {

      return () => {};

    }


    if (!this.listeners.has(eventName)) {

      this.listeners.set(
        eventName,
        new Set()
      );

    }


    this.listeners
      .get(eventName)
      .add(callback);


    return () => {

      this.off(eventName, callback);

    };

  }


  off(eventName, callback) {

    this.listeners
      .get(eventName)
      ?.delete(callback);

  }


  emit(eventName, detail = {}) {

    const callbacks =
      this.listeners.get(eventName);


    if (callbacks) {

      for (const callback of callbacks) {

        try {

          callback(detail);

        }

        catch (error) {

          console.error(
            `[AnimationEngine] Event error: ${eventName}`,
            error
          );

        }

      }

    }


    document.dispatchEvent(

      new CustomEvent(
        `ooc:${eventName}`,
        {

          detail

        }

      )

    );

  }


  /* =======================================================
     03. REGISTER ANIMATION
  ======================================================= */

  register(definition, handler) {

    this.assertAlive();


    if (!definition?.id) {

      throw new Error(
        "Animation definition requires an ID."
      );

    }


    if (this.registry.has(definition.id)) {

      throw new Error(
        `Animation already registered: ${definition.id}`
      );

    }


    if (typeof handler !== "function") {

      throw new Error(
        `Animation handler missing: ${definition.id}`
      );

    }


    if (
      definition.type !== ANIMATION_TYPES.ADP &&
      definition.type !== ANIMATION_TYPES.ADT
    ) {

      throw new Error(
        `Invalid animation type: ${definition.type}`
      );

    }


    this.registry.set(

      definition.id,

      {

        definition,

        handler

      }

    );


    this.emit("animation:registered", {

      id: definition.id,

      type: definition.type

    });


    return this;

  }


  /* =======================================================
     04. REGISTER MULTIPLE ANIMATIONS
  ======================================================= */

  registerMany(animations = []) {

    for (const animation of animations) {

      this.register(

        animation.definition,

        animation.handler

      );

    }

    return this;

  }


  /* =======================================================
     05. UPDATE APPEARANCE
  ======================================================= */

  setAppearance(appearance = {}) {

    this.appearance = {

      ...this.appearance,

      ...appearance

    };


    this.emit("appearance:changed", {

      appearance: this.appearance

    });

  }


  getAppearance() {

    return {

      ...this.appearance

    };

  }


  /* =======================================================
     06. PERMISSION CONTROL
  ======================================================= */

  setPermissionCheck(callback) {

    this.permissionCheck =

      typeof callback === "function"

        ? callback

        : null;

  }


  /* =======================================================
     07. ANIMATION LOOKUP
  ======================================================= */

  getDefinition(id) {

    return this.registry.get(id)?.definition || null;

  }


  getActiveAnimations() {

    return Array.from(

      this.active.values()

    ).map(entry => ({

      id: entry.id,

      type: entry.type,

      startedAt: entry.startedAt,

      priority: entry.priority

    }));

  }


  isRunning(id) {

    return this.active.has(id);

  }


  isLocked() {

    return this.lockOwner !== null;

  }


  /* =======================================================
     08. CONFLICT EVALUATION
  ======================================================= */

  evaluateConflicts(definition) {

    const activeAnimations = [

      ...this.active.values()

    ];


    if (
      definition.type === ANIMATION_TYPES.ADP &&
      this.isLocked() &&
      !definition.allowDuringADT
    ) {

      return {

        eligible: false,

        reason: "adt-locked"

      };

    }


    if (
      definition.type === ANIMATION_TYPES.ADT &&
      this.isLocked()
    ) {

      return {

        eligible: false,

        reason: "another-adt-active"

      };

    }


    for (const running of activeAnimations) {

      const other = running.definition;


      const directConflict =

        definition.conflictsWith.includes(other.id);


      const reverseConflict =

        other.conflictsWith.includes(definition.id);


      const sameChannel =

        definition.channel === other.channel;


      const globalChannel =

        definition.channel === "global" ||
        other.channel === "global";


      if (
        directConflict ||
        reverseConflict ||
        globalChannel ||
        (
          sameChannel &&
          definition.channel !== "ambient"
        )
      ) {

        return {

          eligible: false,

          reason: "animation-conflict",

          conflictingAnimation: other.id

        };

      }


      if (
        definition.type === ANIMATION_TYPES.ADT &&
        other.type === ANIMATION_TYPES.ADP
      ) {

        if (
          definition.priority < other.priority
        ) {

          return {

            eligible: false,

            reason: "lower-priority"

          };

        }

      }

    }


    return {

      eligible: true

    };

  }


  /* =======================================================
     09. CHECK ANIMATION ELIGIBILITY
  ======================================================= */

  async canRun(id, context = {}) {

    this.assertAlive();


    const entry = this.registry.get(id);


    if (!entry) {

      return {

        eligible: false,

        reason: "animation-not-registered"

      };

    }


    const { definition } = entry;


    const conflict = this.evaluateConflicts(
      definition
    );


    if (!conflict.eligible) {

      return conflict;

    }


    if (
      definition.type === ANIMATION_TYPES.ADP &&
      this.getActiveCount(ANIMATION_TYPES.ADP) >=
      this.config.maxConcurrentADP
    ) {

      return {

        eligible: false,

        reason: "adp-concurrency-limit"

      };

    }


    if (
      definition.type === ANIMATION_TYPES.ADT &&
      this.getActiveCount(ANIMATION_TYPES.ADT) >=
      this.config.maxConcurrentADT
    ) {

      return {

        eligible: false,

        reason: "adt-concurrency-limit"

      };

    }


    const result = await evaluateEligibility({

      definition,

      appearance: this.appearance,

      lastExecution: this.lastExecution,

      executionHistory: this.executionHistory,

      resources: this.resources,

      context: {

        ...context,

        permissionCheck:
          this.permissionCheck

      },

      frequencyWindow:
        this.config.frequencyWindow

    });


    return result;

  }


  /* =======================================================
     10. ACTIVE ANIMATION COUNT
  ======================================================= */

  getActiveCount(type = null) {

    let count = 0;


    for (const entry of this.active.values()) {

      if (!type || entry.type === type) {

        count++;

      }

    }


    return count;

  }


  /* =======================================================
     11. INTERNAL EXECUTION HISTORY
  ======================================================= */

  recordExecution(id) {

    const now = Date.now();


    this.lastExecution.set(id, now);


    const history =
      this.executionHistory.get(id) || [];


    history.push(now);


    const cutoff =
      now - this.config.frequencyWindow;


    this.executionHistory.set(

      id,

      history.filter(
        timestamp => timestamp >= cutoff
      )

    );

  }


  /* =======================================================
     12. LIFECYCLE ASSERTION
  ======================================================= */

  assertAlive() {

    if (this.destroyed) {

      throw new Error(
        "Animation engine has been destroyed."
      );

    }

  }

}


/* =========================================================
   END OF PART 1/2
   CONTINUE WITH PART 2/2
========================================================= */


/* =========================================================
   OUT OF CONTEXT
   CENTRAL ANIMATION ENGINE
   SYSTEM.JS — PART 2/2
========================================================= */


/* =========================================================
   13. RUN ANIMATION
========================================================= */

AnimationEngine.prototype.run = async function(
  id,
  context = {}
) {

  this.assertAlive();


  const entry = this.registry.get(id);


  if (!entry) {

    return {

      success: false,

      reason: "animation-not-registered"

    };

  }


  if (this.active.has(id)) {

    return {

      success: false,

      reason: "already-running"

    };

  }


  const { definition, handler } = entry;


  const eligibility = await this.canRun(
    id,
    context
  );


  if (!eligibility.eligible) {

    this.emit("animation:rejected", {

      id,

      reason: eligibility.reason

    });


    return {

      success: false,

      reason: eligibility.reason,

      details: eligibility

    };

  }


  // Recheck after asynchronous eligibility evaluation.

  this.assertAlive();


  if (this.active.has(id)) {

    return {

      success: false,

      reason: "already-running"

    };

  }


  const finalConflict =
    this.evaluateConflicts(definition);


  if (!finalConflict.eligible) {

    return {

      success: false,

      reason: finalConflict.reason

    };

  }


  if (
    definition.type === ANIMATION_TYPES.ADP &&
    this.getActiveCount(ANIMATION_TYPES.ADP) >=
    this.config.maxConcurrentADP
  ) {

    return {

      success: false,

      reason: "adp-concurrency-limit"

    };

  }


  if (
    definition.type === ANIMATION_TYPES.ADT &&
    this.getActiveCount(ANIMATION_TYPES.ADT) >=
    this.config.maxConcurrentADT
  ) {

    return {

      success: false,

      reason: "adt-concurrency-limit"

    };

  }


  const executionId =
    ++this.executionCounter;


  const controller = new AbortController();


  const execution = {

    id,

    executionId,

    type: definition.type,

    definition,

    controller,

    signal: controller.signal,

    startedAt: Date.now(),

    priority: definition.priority,

    cleanup: null,

    timeoutId: null,

    abortHandler: null,

    status: "running"

  };


  // Register execution before starting the handler.

  this.active.set(id, execution);


  this.recordExecution(id);


  // ADT takes temporary interaction control.

  if (
    definition.type === ANIMATION_TYPES.ADT &&
    definition.lockInteractions
  ) {

    this.acquireLock(execution);

  }


  this.state = this.isLocked()

    ? ENGINE_STATES.LOCKED

    : ENGINE_STATES.RUNNING;


  this.emit("animation:start", {

    id,

    executionId,

    type: definition.type,

    priority: definition.priority,

    startedAt: execution.startedAt

  });


  let timeoutId = null;

  let abortHandler = null;


  try {

    const elements = {};


    for (
      const selector
      of definition.requiredElements
    ) {

      const element =

        selector instanceof Element

          ? selector

          : document.querySelector(selector);


      if (element) {

        elements[selector] = element;

      }

    }


    // Handler receives everything needed for execution.

    const handlerPromise = Promise.resolve().then(

      () => handler({

        id,

        executionId,

        definition,

        elements,

        signal: controller.signal,

        engine: this,

        context,

        startedAt: execution.startedAt

      })

    );


    // Automatically stop execution after its timeout.

    const timeoutPromise = new Promise(

      (_, reject) => {

        timeoutId = setTimeout(() => {

          const error = new Error(
            `Animation timeout: ${id}`
          );

          error.name = "AnimationTimeoutError";


          controller.abort(error);


          reject(error);

        }, definition.timeout);

      }

    );


    // Allow immediate cancellation.

    const abortPromise = new Promise(

      (_, reject) => {

        abortHandler = () => {

          const error =

            controller.signal.reason instanceof Error

              ? controller.signal.reason

              : new DOMException(
                  "Animation cancelled.",
                  "AbortError"
                );


          reject(error);

        };


        if (controller.signal.aborted) {

          abortHandler();

        }

        else {

          controller.signal.addEventListener(

            "abort",

            abortHandler,

            { once: true }

          );

        }

      }

    );


    const result = await Promise.race([

      handlerPromise,

      timeoutPromise,

      abortPromise

    ]);


    if (typeof result === "function") {

      execution.cleanup = result;

    }

    else if (
      result &&
      typeof result.cleanup === "function"
    ) {

      execution.cleanup = result.cleanup;

    }


    execution.status = "completed";


    this.emit("animation:complete", {

      id,

      executionId,

      type: definition.type,

      duration:
        Date.now() - execution.startedAt

    });


    return {

      success: true,

      id,

      executionId,

      duration:
        Date.now() - execution.startedAt

    };

  }

  catch (error) {

    const cancelled =

      controller.signal.aborted;


    const reason =

      error.name === "AnimationTimeoutError"

        ? "timeout"

        : cancelled

          ? "cancelled"

          : "execution-error";


    execution.status = reason;


    this.emit("animation:error", {

      id,

      executionId,

      reason,

      error

    });


    if (!cancelled) {

      console.error(
        `[AnimationEngine] ${id}:`,
        error
      );

    }


    return {

      success: false,

      id,

      executionId,

      reason

    };

  }

  finally {

    clearTimeout(timeoutId);


    if (abortHandler) {

      controller.signal.removeEventListener(

        "abort",

        abortHandler

      );

    }


    // Always release resources and interaction locks.

    try {

      if (typeof execution.cleanup === "function") {

        await execution.cleanup();

      }

    }

    catch (cleanupError) {

      console.error(
        `[AnimationEngine] Cleanup error: ${id}`,
        cleanupError
      );

    }


    if (
      this.active.get(id)?.executionId === executionId
    ) {

      this.active.delete(id);

    }


    if (this.lockOwner?.executionId === executionId) {

      this.releaseLock(execution);

    }


    this.state = this.destroyed

      ? ENGINE_STATES.DESTROYED

      : this.isLocked()

        ? ENGINE_STATES.LOCKED

        : this.active.size > 0

          ? ENGINE_STATES.RUNNING

          : ENGINE_STATES.IDLE;


    this.emit("animation:stopped", {

      id,

      executionId,

      status: execution.status,

      state: this.state

    });

  }

};


/* =========================================================
   14. ADT LOCK ACQUISITION
========================================================= */

AnimationEngine.prototype.acquireLock = function(
  execution
) {

  if (this.lockOwner) {

    throw new Error(
      "Another ADT already owns the interaction lock."
    );

  }


  this.lockOwner = {

    id: execution.id,

    executionId: execution.executionId

  };


  this.state = ENGINE_STATES.LOCKED;


  this.emit("lobby:lock", {

    animationId: execution.id,

    executionId: execution.executionId

  });

};


/* =========================================================
   15. ADT LOCK RELEASE
========================================================= */

AnimationEngine.prototype.releaseLock = function(
  execution
) {

  if (
    !this.lockOwner ||
    this.lockOwner.executionId !== execution.executionId
  ) {

    return false;

  }


  this.lockOwner = null;


  this.emit("lobby:unlock", {

    animationId: execution.id,

    executionId: execution.executionId

  });


  return true;

};


/* =========================================================
   16. CANCEL SINGLE ANIMATION
========================================================= */

AnimationEngine.prototype.cancel = async function(
  id,
  reason = "manual-cancellation"
) {

  const execution = this.active.get(id);


  if (!execution) {

    return false;

  }


  if (!execution.definition.interruptible) {

    return false;

  }


  execution.controller.abort(

    new DOMException(
      reason,
      "AbortError"
    )

  );


  this.emit("animation:cancel", {

    id,

    executionId: execution.executionId,

    reason

  });


  return true;

};


/* =========================================================
   17. CANCEL ALL ANIMATIONS
========================================================= */

AnimationEngine.prototype.cancelAll = async function(
  reason = "global-cancellation"
) {

  const executions = [

    ...this.active.values()

  ];


  const cancellations = executions.map(

    execution => this.cancel(
      execution.id,
      reason
    )

  );


  await Promise.all(cancellations);


  return {

    cancelled: executions.length

  };

};


/* =========================================================
   18. CANCEL BY TYPE
========================================================= */

AnimationEngine.prototype.cancelByType = async function(
  type,
  reason = "type-cancellation"
) {

  const executions = [

    ...this.active.values()

  ].filter(

    execution => execution.type === type

  );


  await Promise.all(

    executions.map(

      execution => this.cancel(
        execution.id,
        reason
      )

    )

  );


  return {

    cancelled: executions.length

  };

};


/* =========================================================
   19. ENGINE STATUS
========================================================= */

AnimationEngine.prototype.getStatus = function() {

  return {

    state: this.state,

    registered:
      this.registry.size,

    active:
      this.active.size,

    activeADP:
      this.getActiveCount(ANIMATION_TYPES.ADP),

    activeADT:
      this.getActiveCount(ANIMATION_TYPES.ADT),

    locked:
      this.isLocked(),

    lockOwner:
      this.lockOwner?.id || null,

    resources:
      this.resources

  };

};


/* =========================================================
   20. DESTROY ENGINE
========================================================= */

AnimationEngine.prototype.destroy = async function() {

  if (this.destroyed) {

    return;

  }


  await this.cancelAll(
    "engine-destroyed"
  );


  document.removeEventListener(

    "visibilitychange",

    this.visibilityHandler

  );


  this.lockOwner = null;


  this.registry.clear();

  this.active.clear();

  this.listeners.clear();

  this.lastExecution.clear();

  this.executionHistory.clear();


  this.destroyed = true;

  this.state = ENGINE_STATES.DESTROYED;


  this.emit("engine:destroyed");

};
