
/* =========================================================
   OUT OF CONTEXT
   CENTRAL ANIMATION ENGINE
   SYSTEM.JS — PART 1/2

   Responsibilities:
   - Animation registration
   - Eligibility evaluation
   - Execution concurrency
   - ADP / ADT management
   - Appearance management
   - Event communication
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
   01. ANIMATION ENGINE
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


    // Animations currently undergoing eligibility checks.
    this.pending = new Set();


    // Individual cooldown tracking.
    this.lastExecution = new Map();


    // Individual execution history.
    this.executionHistory = new Map();


    // Default visual appearance.
    this.appearance = {

      theme: "default",

      cardAppearance: "standard",

      orbitAppearance: "standard",

      lighting: "standard",

      particles: "standard",

      unlockedAnimations: ["default"],

      specialEffects: []

    };


    // Current ADT interaction lock.
    this.lockOwner = null;


    // Execution counter.
    this.executionCounter = 0;


    // Device capabilities.
    this.resources = evaluateResources();


    // Optional permission callback.
    this.permissionCheck = null;


    // Event subscribers.
    this.listeners = new Map();


    // Lifecycle state.
    this.destroyed = false;


    // Page visibility management.
    this.visibilityHandler = () => {

      if (
        document.visibilityState === "hidden" &&
        this.config.pauseWhenHidden
      ) {

        this.cancelAll("page-hidden");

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

      throw new TypeError(
        "Event callback must be a function."
      );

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


    // Browser event communication.
    if (typeof document !== "undefined") {

      document.dispatchEvent(

        new CustomEvent(

          `ooc:${eventName}`,

          { detail }

        )

      );

    }

  }


  /* =======================================================
     03. ANIMATION REGISTRATION
  ======================================================= */

  register(definition, handler) {

    this.assertAlive();


    if (!definition?.id) {

      throw new Error(
        "Animation definition requires a valid ID."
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

      !Object.values(ANIMATION_TYPES).includes(

        definition.type

      )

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
     05. APPEARANCE MANAGEMENT
  ======================================================= */

  setAppearance(appearance = {}) {

    this.assertAlive();


    this.appearance = {

      ...this.appearance,

      ...appearance

    };


    this.emit("appearance:changed", {

      appearance: this.getAppearance()

    });

  }


  getAppearance() {

    return {

      ...this.appearance,

      unlockedAnimations: [

        ...this.appearance.unlockedAnimations

      ],

      specialEffects: [

        ...this.appearance.specialEffects

      ]

    };

  }


  /* =======================================================
     06. PERMISSION MANAGEMENT
  ======================================================= */

  setPermissionCheck(callback) {

    this.assertAlive();


    this.permissionCheck =

      typeof callback === "function"

        ? callback

        : null;

  }


  /* =======================================================
     07. ANIMATION LOOKUP
  ======================================================= */

  getDefinition(id) {

    return (

      this.registry.get(id)?.definition || null

    );

  }


  getActiveAnimations() {

    return Array.from(

      this.active.values()

    ).map(execution => ({

      id: execution.id,

      type: execution.type,

      startedAt: execution.startedAt,

      priority: execution.priority,

      status: execution.status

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


    // ADP cannot start during an incompatible ADT.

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


    // Only one ADT can own the interaction lock.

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

        other.type === ANIMATION_TYPES.ADP &&

        definition.priority < other.priority

      ) {

        return {

          eligible: false,

          reason: "lower-priority",

          conflictingAnimation: other.id

        };

      }

    }


    return {

      eligible: true

    };

  }


  /* =======================================================
     09. ACTIVE EXECUTION COUNT
  ======================================================= */

  getActiveCount(type = null) {

    let count = 0;


    for (const execution of this.active.values()) {

      if (!type || execution.type === type) {

        count++;

      }

    }


    return count;

  }


  /* =======================================================
     10. EXECUTION HISTORY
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
     11. ELIGIBILITY EVALUATION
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


    const definition = entry.definition;


    if (this.active.has(id)) {

      return {

        eligible: false,

        reason: "already-running"

      };

    }


    if (this.pending.has(id)) {

      return {

        eligible: false,

        reason: "eligibility-pending"

      };

    }


    const conflict =

      this.evaluateConflicts(definition);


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


    return evaluateEligibility({

      definition,

      appearance: this.appearance,

      lastExecution: this.lastExecution,

      executionHistory: this.executionHistory,

      resources: this.resources,

      context: {

        ...context,

        permissionCheck: this.permissionCheck

      },

      frequencyWindow: this.config.frequencyWindow

    });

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
========================================================= */



/* =========================================================
   OUT OF CONTEXT
   CENTRAL ANIMATION ENGINE
   SYSTEM.JS — PART 2/2

   Responsibilities:
   - Animation execution
   - ADT interaction locks
   - Automatic timeout
   - Abort handling
   - Safe resource cleanup
   - Engine destruction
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


  const { definition, handler } = entry;


  if (

    this.active.has(id) ||

    this.pending.has(id)

  ) {

    return {

      success: false,

      reason: "already-running"

    };

  }


  // Evaluate all eligibility conditions.

  const eligibility = await this.canRun(

    id,

    context

  );


  this.assertAlive();


  if (!eligibility.eligible) {

    this.emit("animation:rejected", {

      id,

      reason: eligibility.reason,

      details: eligibility

    });


    return {

      success: false,

      reason: eligibility.reason,

      details: eligibility

    };

  }


  // Recheck after asynchronous permission evaluation.

  if (

    this.active.has(id) ||

    this.pending.has(id)

  ) {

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


  // Reserve the animation before execution.

  this.pending.add(id);


  const executionId =

    ++this.executionCounter;


  const controller = new AbortController();


  // Completion promise used by cancelAll and destroy.

  let finishExecution;


  const finished = new Promise(resolve => {

    finishExecution = resolve;

  });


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

    status: "running",

    finished,

    finish: finishExecution

  };


  try {

    // Acquire the lock before the handler starts.

    if (

      definition.type === ANIMATION_TYPES.ADT &&

      definition.lockInteractions

    ) {

      this.acquireLock(execution);

    }


    // Register active execution atomically.

    this.active.set(id, execution);


    this.recordExecution(id);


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

  }

  catch (error) {

    this.pending.delete(id);

    this.releaseLock(execution);

    execution.finish();

    throw error;

  }


  // Reservation is now represented by active.

  this.pending.delete(id);


  let timeoutId = null;

  let abortHandler = null;


  try {

    // Resolve required DOM elements.

    const elements = {};


    for (

      const selector of definition.requiredElements

    ) {

      const element =

        selector instanceof Element

          ? selector

          : document.querySelector(selector);


      if (element) {

        elements[selector] = element;

      }

    }


    /* ---------------------------------------------------
       HANDLER EXECUTION

       Late cleanup is also handled if the animation
       finishes initialization after cancellation.
    --------------------------------------------------- */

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

    ).then(result => {

      const cleanup =

        typeof result === "function"

          ? result

          : result &&

            typeof result.cleanup === "function"

              ? result.cleanup

              : null;


      if (controller.signal.aborted) {

        // The handler returned after cancellation.
        // Its resources must still be cleaned.

        if (cleanup) {

          return Promise.resolve()

            .then(() => cleanup())

            .catch(error => {

              console.error(

                "[AnimationEngine] Late cleanup error:",

                error

              );

            });

        }

      }

      else {

        execution.cleanup = cleanup;

      }


      return result;

    });


    /* ---------------------------------------------------
       AUTOMATIC TIMEOUT
    --------------------------------------------------- */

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


    /* ---------------------------------------------------
       CANCELLATION PROMISE
    --------------------------------------------------- */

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


    /* ---------------------------------------------------
       EXECUTION RACE
    --------------------------------------------------- */

    await Promise.race([

      handlerPromise,

      timeoutPromise,

      abortPromise

    ]);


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

        `[AnimationEngine] Execution error: ${id}`,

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

    /* ---------------------------------------------------
       1. CLEAR TIMEOUT
    --------------------------------------------------- */

    clearTimeout(timeoutId);


    /* ---------------------------------------------------
       2. REMOVE ABORT LISTENER
    --------------------------------------------------- */

    if (abortHandler) {

      controller.signal.removeEventListener(

        "abort",

        abortHandler

      );

    }


    /* ---------------------------------------------------
       3. EXECUTE CLEANUP
    --------------------------------------------------- */

    try {

      if (

        typeof execution.cleanup === "function"

      ) {

        await execution.cleanup();

      }

    }

    catch (cleanupError) {

      console.error(

        `[AnimationEngine] Cleanup error: ${id}`,

        cleanupError

      );

    }


    /* ---------------------------------------------------
       4. REMOVE ONLY THIS EXECUTION
    --------------------------------------------------- */

    if (

      this.active.get(id)?.executionId ===

      executionId

    ) {

      this.active.delete(id);

    }


    /* ---------------------------------------------------
       5. RELEASE ADT LOCK
    --------------------------------------------------- */

    if (

      this.lockOwner?.executionId ===

      executionId

    ) {

      this.releaseLock(execution);

    }


    /* ---------------------------------------------------
       6. UPDATE ENGINE STATE
    --------------------------------------------------- */

    this.state = this.destroyed

      ? ENGINE_STATES.DESTROYED

      : this.isLocked()

        ? ENGINE_STATES.LOCKED

        : this.active.size > 0

          ? ENGINE_STATES.RUNNING

          : ENGINE_STATES.IDLE;


    /* ---------------------------------------------------
       7. NOTIFY EXECUTION END
    --------------------------------------------------- */

    this.emit("animation:stopped", {

      id,

      executionId,

      status: execution.status,

      state: this.state

    });


    /* ---------------------------------------------------
       8. RESOLVE COMPLETION PROMISE

       Always happens, even if cleanup fails.
    --------------------------------------------------- */

    execution.finish();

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

    this.lockOwner.executionId !==

    execution.executionId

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


  if (execution.signal.aborted) {

    return true;

  }


  const error = new DOMException(

    reason,

    "AbortError"

  );


  execution.controller.abort(error);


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


  const cancellable = executions.filter(

    execution =>

      execution.definition.interruptible

  );


  // Request cancellation.

  await Promise.all(

    cancellable.map(execution =>

      this.cancel(

        execution.id,

        reason

      )

    )

  );


  // Wait for actual completion and cleanup.

  await Promise.all(

    cancellable.map(execution =>

      execution.finished

    )

  );


  return {

    cancelled: cancellable.length,

    skipped: executions.length - cancellable.length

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


  const cancellable = executions.filter(

    execution =>

      execution.definition.interruptible

  );


  await Promise.all(

    cancellable.map(execution =>

      this.cancel(

        execution.id,

        reason

      )

    )

  );


  await Promise.all(

    cancellable.map(execution =>

      execution.finished

    )

  );


  return {

    cancelled: cancellable.length,

    skipped: executions.length - cancellable.length

  };

};


/* =========================================================
   19. ENGINE STATUS
========================================================= */

AnimationEngine.prototype.getStatus = function() {

  return {

    state: this.state,

    destroyed: this.destroyed,

    registered: this.registry.size,

    active: this.active.size,

    pending: this.pending.size,

    activeADP:

      this.getActiveCount(ANIMATION_TYPES.ADP),

    activeADT:

      this.getActiveCount(ANIMATION_TYPES.ADT),

    locked: this.isLocked(),

    lockOwner:

      this.lockOwner?.id || null,

    resources: {

      ...this.resources

    }

  };

};


/* =========================================================
   20. DESTROY ENGINE
========================================================= */

AnimationEngine.prototype.destroy = async function() {

  if (this.destroyed) {

    return;

  }


  // Stop interruptible animations and wait for cleanup.

  const result = await this.cancelAll(

    "engine-destroyed"

  );


  // Prevent future executions.

  this.destroyed = true;


  // Remove page visibility listener.

  document.removeEventListener(

    "visibilitychange",

    this.visibilityHandler

  );


  // Release any remaining lock.

  if (this.lockOwner) {

    const owner = this.active.get(

      this.lockOwner.id

    );


    if (owner) {

      this.releaseLock(owner);

    }

    else {

      this.lockOwner = null;

    }

  }


  // Clear registrations and execution history.

  this.registry.clear();

  this.pending.clear();

  this.lastExecution.clear();

  this.executionHistory.clear();


  // Active non-interruptible executions are allowed
  // to finish naturally. Do not erase their records.


  this.state = ENGINE_STATES.DESTROYED;


  this.emit("engine:destroyed", {

    state: this.state,

    skipped: result.skipped

  });


  // Remove event subscribers after notification.

  this.listeners.clear();

};


/* =========================================================
   END OF CENTRAL ANIMATION ENGINE
========================================================= */

