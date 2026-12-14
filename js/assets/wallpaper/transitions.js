import { ENGINE_CONFIG } from "./config.js";

const DEFAULTS = Object.freeze({
  activationWindow: 8000,
  minimumParticles: 20,
  maximumParticles: 80,
  rainDuration: 5000,
  starReturnDuration: 3200,
  starReturnStagger: 180,
  starDimOpacity: 0.18,
  rainColor: "#d9d5ff",
  rainGlowColor: "#a99aff",
  rainTrailColor: "#c5baff",
  rainMinimumLife: 1800,
  rainMaximumLife: 3500,
  dragThreshold: 45,
  starSelector: ".orbital-star",
  displaySelector: "#lobby-display"
});

function createId(prefix = "transition") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function randomInteger(min, max) {
  return Math.floor(
    Math.random() * (max - min + 1)
  ) + min;
}

function wait(milliseconds, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Operação cancelada.", "AbortError"));
      return;
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abortHandler);
      resolve();
    }, milliseconds);

    const abortHandler = () => {
      clearTimeout(timer);
      reject(new DOMException("Operação cancelada.", "AbortError"));
    };

    signal?.addEventListener(
      "abort",
      abortHandler,
      { once: true }
    );
  });
}

function isAbortError(error) {
  return (
    error?.name === "AbortError" ||
    error?.name === "TimeoutError"
  );
}

function getElementCenter(element) {
  const rect = element.getBoundingClientRect();

  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2
  };
}

function saveElementState(element) {
  return {
    style: element.getAttribute("style"),
    className: element.className,
    ariaGrabbed: element.getAttribute("aria-grabbed"),
    rect: element.getBoundingClientRect()
  };
}

function restoreAttribute(element, name, value) {
  if (value === null) {
    element.removeAttribute(name);
  } else {
    element.setAttribute(name, value);
  }
}

export class TransitionController {
  constructor(options = {}) {
    this.options = {
      ...DEFAULTS,
      ...options
    };

    this.renderer = options.renderer ?? null;

    this.root =
      options.root ??
      document.querySelector(this.options.displaySelector);

    this.starContainer =
      options.starContainer ??
      document.querySelector("#orbital-stars");

    this.activeTransitions = new Map();
    this.destroyed = false;

    this.validateDependencies();
  }

  validateDependencies() {
    if (!this.renderer) {
      throw new Error(
        "TransitionController: informe uma instância de EffectRenderer."
      );
    }

    if (!this.root) {
      throw new Error(
        "TransitionController: área visual do lobby não encontrada."
      );
    }

    if (!this.starContainer) {
      throw new Error(
        "TransitionController: contêiner das estrelas não encontrado."
      );
    }
  }

  assertAlive() {
    if (this.destroyed) {
      throw new Error(
        "TransitionController: controlador destruído."
      );
    }
  }

  getStars() {
    return Array.from(
      this.starContainer.querySelectorAll(
        this.options.starSelector
      )
    );
  }

  createTransitionRecord(id, controller) {
    const record = {
      id,
      controller,
      startedAt: performance.now(),
      status: "running",
      cleanup: [],
      finished: null
    };

    this.activeTransitions.set(id, record);

    return record;
  }

  registerCleanup(record, callback) {
    if (typeof callback !== "function") return;

    record.cleanup.push(callback);
  }

  async cleanupRecord(record) {
    const callbacks = [...record.cleanup].reverse();

    record.cleanup.length = 0;

    for (const callback of callbacks) {
      try {
        await callback();
      } catch (error) {
        console.error(
          "TransitionController: falha durante limpeza.",
          error
        );
      }
    }

    if (this.activeTransitions.get(record.id) === record) {
      this.activeTransitions.delete(record.id);
    }
  }

  createLinkedController(externalSignal) {
    const controller = new AbortController();

    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort(externalSignal.reason);
      } else {
        externalSignal.addEventListener(
          "abort",
          () => controller.abort(externalSignal.reason),
          { once: true, signal: controller.signal }
        );
      }
    }

    return controller;
  }

  async runConstellationRain(context = {}) {
    this.assertAlive();

    const id = context.id ?? createId("constellation");

    if (this.activeTransitions.has(id)) {
      throw new Error(
        `TransitionController: a transição "${id}" já está ativa.`
      );
    }

    const controller = this.createLinkedController(
      context.signal
    );

    const signal = controller.signal;

    const record = this.createTransitionRecord(
      id,
      controller
    );

    const stars = this.getStars();

    if (stars.length === 0) {
      this.activeTransitions.delete(id);

      throw new Error(
        "Chuva de Constelações: nenhuma estrela orbital foi encontrada."
      );
    }

    const starStates = new Map();

    for (const star of stars) {
      starStates.set(
        star,
        saveElementState(star)
      );
    }

    let rainHandle = null;
    let successful = false;

    this.registerCleanup(record, () => {
      rainHandle?.stop?.();

      this.restoreAllStars(
        starStates,
        false
      );
    });

    try {
      this.setTransitionState("activating", id);

      const activation = await this.collectStars(
        stars,
        starStates,
        signal
      );

      if (!activation.completed) {
        this.setTransitionState("cancelled", id);

        await this.restoreAllStars(
          starStates,
          true
        );

        return {
          id,
          completed: false,
          reason: "activation-window-expired"
        };
      }

      if (signal.aborted) {
        throw new DOMException(
          "Operação cancelada.",
          "AbortError"
        );
      }

      this.setTransitionState("rain", id);

      const particleCount = randomInteger(
        this.options.minimumParticles,
        this.options.maximumParticles
      );

      rainHandle = this.renderer.startRain({
        id: `${id}-rain`,
        count: particleCount,
        duration: this.options.rainDuration,

        minX: 0,
        maxX: this.renderer.width,

        startY: -25,

        minSpeed: 2.1,
        maxSpeed: 5.2,

        minSize: 1.4,
        maxSize: 3.5,

        minLife: this.options.rainMinimumLife,
        maxLife: this.options.rainMaximumLife,

        gravity: 0.025,

        color: this.options.rainColor,
        glowColor: this.options.rainGlowColor,
        trailColor: this.options.rainTrailColor,

        glow: 13,
        trail: true,
        trailLength: 8,

        signal
      });

      const returnPromise = this.returnStarsDuringRain(
        starStates,
        signal
      );

      await Promise.all([
        rainHandle.finished,
        returnPromise
      ]);

      successful = true;

      this.setTransitionState("completed", id);

      return {
        id,
        completed: true,
        particleCount: rainHandle.count
      };
    } catch (error) {
      this.setTransitionState(
        isAbortError(error) ? "cancelled" : "error",
        id
      );

      if (!isAbortError(error)) {
        throw error;
      }

      return {
        id,
        completed: false,
        reason: "aborted"
      };
    } finally {
      if (!successful) {
        rainHandle?.stop?.();
      }

      await this.cleanupRecord(record);
    }
  }

  setTransitionState(state, id) {
    this.root.dataset.transitionState = state;
    this.root.dataset.transitionId = id;

    this.root.dispatchEvent(
      new CustomEvent("ooc:transition-state", {
        bubbles: true,
        detail: {
          id,
          state
        }
      })
    );
  }

  async collectStars(stars, starStates, signal) {
    const removed = new Set();
    const dragCleanups = [];

    const deadline = performance.now() +
      this.options.activationWindow;

    const completion = this.waitForAllStars(
      stars.length,
      removed,
      deadline,
      signal
    );

    for (const star of stars) {
      const cleanup = this.makeStarDraggable(
        star,
        starStates.get(star),
        removed,
        signal
      );

      dragCleanups.push(cleanup);
    }

    try {
      const result = await completion;

      return {
        completed: result.completed,
        removed: removed.size
      };
    } finally {
      for (const cleanup of dragCleanups) {
        cleanup();
      }
    }
  }

  async waitForAllStars(total, removed, deadline, signal) {
    while (performance.now() < deadline) {
      if (signal.aborted) {
        throw new DOMException(
          "Operação cancelada.",
          "AbortError"
        );
      }

      if (removed.size >= total) {
        return { completed: true };
      }

      await wait(40, signal);
    }

    return {
      completed: removed.size >= total
    };
  }

  makeStarDraggable(
    star,
    originalState,
    removed,
    signal
  ) {
    let dragging = false;
    let pointerId = null;

    let startX = 0;
    let startY = 0;

    let originalX = 0;
    let originalY = 0;

    let currentX = 0;
    let currentY = 0;

    const originalCenter = getElementCenter(star);

    const onPointerDown = (event) => {
      if (
        signal.aborted ||
        removed.has(star) ||
        dragging ||
        event.button !== 0
      ) {
        return;
      }

      dragging = true;
      pointerId = event.pointerId;

      startX = event.clientX;
      startY = event.clientY;

      originalX = originalCenter.x;
      originalY = originalCenter.y;

      currentX = originalX;
      currentY = originalY;

      star.setPointerCapture?.(pointerId);

      star.style.position = "fixed";
      star.style.left = `${originalX}px`;
      star.style.top = `${originalY}px`;
      star.style.right = "auto";
      star.style.bottom = "auto";
      star.style.margin = "0";
      star.style.transform = "translate(-50%, -50%)";
      star.style.zIndex = "1000";
      star.style.cursor = "grabbing";
      star.style.touchAction = "none";

      star.setAttribute("aria-grabbed", "true");
    };

    const onPointerMove = (event) => {
      if (!dragging || event.pointerId !== pointerId) {
        return;
      }

      currentX = originalX + event.clientX - startX;
      currentY = originalY + event.clientY - startY;

      star.style.left = `${currentX}px`;
      star.style.top = `${currentY}px`;

      const distance = Math.hypot(
        currentX - originalX,
        currentY - originalY
      );

      if (distance >= this.options.dragThreshold) {
        removed.add(star);

        star.dataset.removedFromOrbit = "true";

        star.style.opacity = "0.75";
        star.style.filter = "brightness(1.5)";
      }
    };

    const onPointerUp = (event) => {
      if (!dragging || event.pointerId !== pointerId) {
        return;
      }

      dragging = false;

      if (!removed.has(star)) {
        this.restoreStarImmediately(
          star,
          originalState
        );
      }

      star.releasePointerCapture?.(pointerId);
      pointerId = null;
    };

    const onPointerCancel = (event) => {
      if (!dragging || event.pointerId !== pointerId) {
        return;
      }

      dragging = false;

      if (!removed.has(star)) {
        this.restoreStarImmediately(
          star,
          originalState
        );
      }

      pointerId = null;
    };

    star.addEventListener(
      "pointerdown",
      onPointerDown,
      { signal }
    );

    star.addEventListener(
      "pointermove",
      onPointerMove,
      { signal }
    );

    star.addEventListener(
      "pointerup",
      onPointerUp,
      { signal }
    );

    star.addEventListener(
      "pointercancel",
      onPointerCancel,
      { signal }
    );

    return () => {
      star.removeEventListener(
        "pointerdown",
        onPointerDown
      );

      star.removeEventListener(
        "pointermove",
        onPointerMove
      );

      star.removeEventListener(
        "pointerup",
        onPointerUp
      );

      star.removeEventListener(
        "pointercancel",
        onPointerCancel
      );

      if (dragging && !removed.has(star)) {
        this.restoreStarImmediately(
          star,
          originalState
        );
      }
    };
  }

  restoreStarImmediately(star, state) {
    restoreAttribute(
      star,
      "style",
      state.style
    );

    restoreAttribute(
      star,
      "aria-grabbed",
      state.ariaGrabbed
    );

    delete star.dataset.removedFromOrbit;
  }

  async returnStarsDuringRain(starStates, signal) {
    const stars = Array.from(starStates.keys());

    const tasks = stars.map(async (star, index) => {
      await wait(
        index * this.options.starReturnStagger,
        signal
      );

      if (signal.aborted) {
        throw new DOMException(
          "Operação cancelada.",
          "AbortError"
        );
      }

      await this.animateStarReturn(
        star,
        starStates.get(star),
        signal,
        index
      );
    });

    await Promise.all(tasks);
  }

  async animateStarReturn(
    star,
    originalState,
    signal,
    index = 0
  ) {
    if (!star.isConnected) return;

    const currentRect = star.getBoundingClientRect();

    const currentX = currentRect.left +
      currentRect.width / 2;

    const currentY = currentRect.top +
      currentRect.height / 2;

    // Restaura temporariamente o estilo original
    // para descobrir a posição orbital de destino.
    restoreAttribute(
      star,
      "style",
      originalState.style
    );

    const targetRect = star.getBoundingClientRect();

    const targetX = targetRect.left +
      targetRect.width / 2;

    const targetY = targetRect.top +
      targetRect.height / 2;

    // Mantém a estrela na posição atual enquanto
    // prepara a animação de retorno.
    star.style.position = "fixed";
    star.style.left = `${currentX}px`;
    star.style.top = `${currentY}px`;
    star.style.right = "auto";
    star.style.bottom = "auto";
    star.style.margin = "0";
    star.style.transform = "translate(-50%, -50%)";
    star.style.zIndex = "1000";
    star.style.opacity = String(
      this.options.starDimOpacity
    );

    const duration = this.options.starReturnDuration;

    if (typeof star.animate !== "function") {
      restoreAttribute(
        star,
        "style",
        originalState.style
      );

      restoreAttribute(
        star,
        "aria-grabbed",
        originalState.ariaGrabbed
      );

      delete star.dataset.removedFromOrbit;
      return;
    }

    const animation = star.animate(
      [
        {
          left: `${currentX}px`,
          top: `${currentY}px`,
          opacity: this.options.starDimOpacity,
          filter: "brightness(0.45)",
          offset: 0
        },
        {
          left: `${targetX}px`,
          top: `${targetY}px`,
          opacity: 0.65,
          filter: "brightness(0.75)",
          offset: 0.72
        },
        {
          left: `${targetX}px`,
          top: `${targetY}px`,
          opacity: 1,
          filter: "brightness(1)",
          offset: 1
        }
      ],
      {
        duration,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "forwards"
      }
    );

    const abortAnimation = () => {
      animation.cancel();
    };

    signal?.addEventListener(
      "abort",
      abortAnimation,
      { once: true }
    );

    try {
      await animation.finished;
    } catch {
      // O cancelamento é tratado pela restauração abaixo.
    } finally {
      signal?.removeEventListener(
        "abort",
        abortAnimation
      );

      animation.cancel();

      restoreAttribute(
        star,
        "style",
        originalState.style
      );

      restoreAttribute(
        star,
        "aria-grabbed",
        originalState.ariaGrabbed
      );

      delete star.dataset.removedFromOrbit;
    }
  }

  async restoreAllStars(starStates, animate = false) {
    const entries = Array.from(starStates.entries());

    if (!animate) {
      for (const [star, state] of entries) {
        if (!star.isConnected) continue;

        this.restoreStarImmediately(
          star,
          state
        );
      }

      return;
    }

    const tasks = entries.map(
      async ([star, state], index) => {
        await wait(index * 100);

        if (!star.isConnected) return;

        const currentRect = star.getBoundingClientRect();

        const currentX = currentRect.left +
          currentRect.width / 2;

        const currentY = currentRect.top +
          currentRect.height / 2;

        restoreAttribute(
          star,
          "style",
          state.style
        );

        const targetRect = star.getBoundingClientRect();

        const targetX = targetRect.left +
          targetRect.width / 2;

        const targetY = targetRect.top +
          targetRect.height / 2;

        if (typeof star.animate !== "function") {
          this.restoreStarImmediately(star, state);
          return;
        }

        star.style.position = "fixed";
        star.style.left = `${currentX}px`;
        star.style.top = `${currentY}px`;
        star.style.right = "auto";
        star.style.bottom = "auto";
        star.style.margin = "0";
        star.style.transform = "translate(-50%, -50%)";
        star.style.zIndex = "1000";

        const animation = star.animate(
          [
            {
              left: `${currentX}px`,
              top: `${currentY}px`,
              opacity: 0.7
            },
            {
              left: `${targetX}px`,
              top: `${targetY}px`,
              opacity: 1
            }
          ],
          {
            duration: 1100,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            fill: "forwards"
          }
        );

        try {
          await animation.finished;
        } catch {
          // A restauração final continua obrigatória.
        } finally {
          animation.cancel();

          this.restoreStarImmediately(
            star,
            state
          );
        }
      }
    );

    await Promise.all(tasks);
  }

  cancel(id, reason = "manual-cancellation") {
    const record = this.activeTransitions.get(id);

    if (!record) return false;

    record.status = "cancelling";

    record.controller.abort(reason);

    return true;
  }

  cancelAll(reason = "controller-cancellation") {
    const records = Array.from(
      this.activeTransitions.values()
    );

    for (const record of records) {
      record.status = "cancelling";
      record.controller.abort(reason);
    }

    return records.length;
  }

  getStatus() {
    return {
      destroyed: this.destroyed,
      activeCount: this.activeTransitions.size,

      transitions: Array.from(
        this.activeTransitions.values(),
        (record) => ({
          id: record.id,
          status: record.status,
          elapsed: Math.round(
            performance.now() - record.startedAt
          )
        })
      )
    };
  }

  destroy() {
    if (this.destroyed) return;

    this.cancelAll("controller-destroyed");

    this.destroyed = true;

    this.activeTransitions.clear();
  }
}

export function createTransitionController(options = {}) {
  return new TransitionController(options);
}