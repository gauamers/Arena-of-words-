import { AnimationEngine } from "../assets/wallpaper/system.js";

import {
  ENGINE_CONFIG,
  ANIMATION_TYPES,
  ANIMATION_PRIORITY,
  ANIMATION_CHANNELS,
  defineAnimation
} from "../assets/wallpaper/config.js";

import {
  createEffectRenderer
} from "../assets/wallpaper/effects.js";

import {
  createTransitionController
} from "../assets/wallpaper/transitions.js";

/* =========================================
   CONFIGURAÇÃO DO LOBBY
========================================= */

const LOBBY_CONFIG = Object.freeze({
  selectors: {
    app: "#app",
    lobby: "#lobby",
    monitor: "#lobby-monitor",
    display: "#lobby-display",
    stars: "#orbital-stars",
    canvas: "#effect-canvas",
    particles: "#particle-layer",
    navigation: ".lobby-navigation"
  },

  animation: {
    constellationRain: "constellation-rain"
  },

  engine: {
    maxConcurrentADP: 5,
    maxConcurrentADT: 1,
    maxParticles: ENGINE_CONFIG.maxParticles,
    defaultTimeout: 25000,
    frequencyWindow: 60000,
    pauseWhenHidden: true,
    respectReducedMotion: true,
    allowADPDuringADT: true
  },

  effects: {
    targetFPS: ENGINE_CONFIG.targetFPS,
    maxParticles: ENGINE_CONFIG.maxParticles,
    respectReducedMotion: true,
    autoStart: true
  }
});

/* =========================================
   UTILITÁRIOS
========================================= */

function requireElement(selector, description) {
  const element = document.querySelector(selector);

  if (!element) {
    throw new Error(
      `Lobby: elemento obrigatório não encontrado: ${description} (${selector}).`
    );
  }

  return element;
}

function createEventDetail(event) {
  return event?.detail ?? event ?? {};
}

/* =========================================
   INICIALIZAÇÃO
========================================= */

class LobbySystem {
  constructor() {
    this.initialized = false;
    this.destroyed = false;

    this.elements = {};
    this.engine = null;
    this.effects = null;
    this.transitions = null;

    this.unsubscribers = [];
    this.navigationStates = new Map();

    this.initialize();
  }

  initialize() {
    if (this.initialized) return;

    this.validateDOM();

    this.createEngine();
    this.createEffects();
    this.createTransitions();

    this.registerAnimations();
    this.connectEngineEvents();
    this.connectNavigation();

    this.initialized = true;

    this.emit("ooc:lobby-ready", {
      version: "1.0.0",
      animationsRegistered: 1
    });
  }

  validateDOM() {
    const selectors = LOBBY_CONFIG.selectors;

    this.elements.app = requireElement(
      selectors.app,
      "aplicação"
    );

    this.elements.lobby = requireElement(
      selectors.lobby,
      "lobby"
    );

    this.elements.monitor = requireElement(
      selectors.monitor,
      "monitor"
    );

    this.elements.display = requireElement(
      selectors.display,
      "área visual do monitor"
    );

    this.elements.stars = requireElement(
      selectors.stars,
      "estrelas orbitais"
    );

    this.elements.canvas = requireElement(
      selectors.canvas,
      "canvas de efeitos"
    );

    this.elements.particles = requireElement(
      selectors.particles,
      "camada de partículas"
    );

    this.elements.navigation = document.querySelector(
      selectors.navigation
    );
  }

  createEngine() {
    this.engine = new AnimationEngine({
      ...LOBBY_CONFIG.engine
    });
  }

  createEffects() {
    this.effects = createEffectRenderer({
      ...LOBBY_CONFIG.effects,

      canvas: this.elements.canvas,
      particleLayer: this.elements.particles
    });
  }

  createTransitions() {
    this.transitions = createTransitionController({
      renderer: this.effects,

      root: this.elements.display,
      starContainer: this.elements.stars
    });
  }

  /* =======================================
     REGISTRO DAS ANIMAÇÕES
  ======================================= */

  registerAnimations() {
    this.registerConstellationRain();
  }

  registerConstellationRain() {
    const definition = defineAnimation({
      id: LOBBY_CONFIG.animation.constellationRain,

      name: "Chuva de Constelações",

      type: ANIMATION_TYPES.ADT,

      trigger: "manual",

      duration: 18000,

      priority: ANIMATION_PRIORITY.HIGH,

      cooldown: 30000,

      maxPerMinute: 2,

      channel: ANIMATION_CHANNELS.CONSTELLATIONS,

      channels: [
        ANIMATION_CHANNELS.CONSTELLATIONS,
        ANIMATION_CHANNELS.ORBITS,
        ANIMATION_CHANNELS.PARTICLES,
        ANIMATION_CHANNELS.LIGHTING
      ],

      conflictsWith: [
        ANIMATION_CHANNELS.ORBITS,
        ANIMATION_CHANNELS.PARTICLES,
        ANIMATION_CHANNELS.LIGHTING
      ],

      resourceClaims: [
        "orbital-stars",
        "particle-canvas",
        "constellation-sequence"
      ],

      requiredElements: [
        "#lobby-display",
        "#orbital-stars",
        "#effect-canvas"
      ],

      requiresVisibleElements: true,

      requiresPermission: false,

      requiresConditions: false,

      allowDuringADT: false,

      lockInteractions: true,

      interruptible: true,

      exclusive: true
    });

    this.engine.register(
      definition,

      async ({
        executionId,
        signal
      }) => {
        return this.transitions.runConstellationRain({
          id: executionId,
          signal
        });
      }
    );
  }

  /* =======================================
     EVENTOS DO MOTOR
  ======================================= */

  connectEngineEvents() {
    this.subscribe("lobby:lock", (event) => {
      const detail = createEventDetail(event);

      this.lockNavigation(detail);
    });

    this.subscribe("lobby:unlock", (event) => {
      const detail = createEventDetail(event);

      this.unlockNavigation(detail);
    });

    this.subscribe("animation:start", (event) => {
      const detail = createEventDetail(event);

      this.emit("ooc:animation-start", detail);
    });

    this.subscribe("animation:complete", (event) => {
      const detail = createEventDetail(event);

      this.emit("ooc:animation-complete", detail);
    });

    this.subscribe("animation:stopped", (event) => {
      const detail = createEventDetail(event);

      this.emit("ooc:animation-stopped", detail);
    });

    this.subscribe("animation:error", (event) => {
      const detail = createEventDetail(event);

      this.emit("ooc:animation-error", detail);

      console.error(
        "Out of context: erro no motor de animações.",
        detail
      );
    });

    this.subscribe("animation:rejected", (event) => {
      const detail = createEventDetail(event);

      this.emit("ooc:animation-rejected", detail);
    });

    this.subscribe("appearance:changed", (event) => {
      const detail = createEventDetail(event);

      this.emit("ooc:appearance-changed", detail);
    });
  }

  subscribe(eventName, callback) {
    const unsubscribe = this.engine.on(
      eventName,
      callback
    );

    if (typeof unsubscribe === "function") {
      this.unsubscribers.push(unsubscribe);
    }
  }

  /* =======================================
     CONTROLE DA NAVEGAÇÃO
  ======================================= */

  connectNavigation() {
    if (!this.elements.navigation) return;

    this.elements.navigation.addEventListener(
      "click",
      (event) => {
        const button = event.target.closest(
          "[data-navigation]"
        );

        if (!button) return;

        if (
          this.engine.getStatus().locked ||
          button.disabled
        ) {
          event.preventDefault();
          event.stopPropagation();
        }
      },
      true
    );
  }

  lockNavigation(detail = {}) {
    const navigation = this.elements.navigation;

    if (!navigation) return;

    const buttons = navigation.querySelectorAll(
      "button, a"
    );

    buttons.forEach((element) => {
      if (!this.navigationStates.has(element)) {
        this.navigationStates.set(element, {
          disabled: "disabled" in element
            ? element.disabled
            : false,

          ariaDisabled: element.getAttribute(
            "aria-disabled"
          ),

          tabIndex: element.getAttribute("tabindex")
        });
      }

      if ("disabled" in element) {
        element.disabled = true;
      }

      element.setAttribute(
        "aria-disabled",
        "true"
      );

      element.setAttribute(
        "tabindex",
        "-1"
      );

      element.classList.add("is-adt-locked");
    });

    navigation.setAttribute(
      "aria-busy",
      "true"
    );

    navigation.dataset.lockOwner =
      detail.id ?? detail.animationId ?? "adt";
  }

  unlockNavigation() {
    const navigation = this.elements.navigation;

    if (!navigation) return;

    for (const [element, state] of this.navigationStates) {
      if (!element.isConnected) continue;

      if ("disabled" in element) {
        element.disabled = state.disabled;
      }

      if (state.ariaDisabled === null) {
        element.removeAttribute("aria-disabled");
      } else {
        element.setAttribute(
          "aria-disabled",
          state.ariaDisabled
        );
      }

      if (state.tabIndex === null) {
        element.removeAttribute("tabindex");
      } else {
        element.setAttribute(
          "tabindex",
          state.tabIndex
        );
      }

      element.classList.remove("is-adt-locked");
    }

    this.navigationStates.clear();

    navigation.removeAttribute("aria-busy");
    delete navigation.dataset.lockOwner;
  }

  /* =======================================
     EVENTOS PÚBLICOS
  ======================================= */

  emit(name, detail = {}) {
    window.dispatchEvent(
      new CustomEvent(name, {
        detail
      })
    );
  }

  /* =======================================
     INTERFACE PÚBLICA
  ======================================= */

  createPublicAPI() {
    const engine = this.engine;
    const effects = this.effects;
    const transitions = this.transitions;

    const animationAPI = Object.freeze({
      register: (definition, handler) => {
        return engine.register(definition, handler);
      },

      run: (id, context = {}) => {
        return engine.run(id, context);
      },

      cancel: (id, reason) => {
        return engine.cancel(id, reason);
      },

      cancelAll: (reason) => {
        return engine.cancelAll(reason);
      },

      cancelByType: (type, reason) => {
        return engine.cancelByType(type, reason);
      },

      canRun: (id, context = {}) => {
        return engine.canRun(id, context);
      },

      status: () => {
        return engine.getStatus();
      },

      on: (event, callback) => {
        return engine.on(event, callback);
      }
    });

    const appearanceAPI = Object.freeze({
      update: (appearance) => {
        return engine.setAppearance(appearance);
      },

      get: () => {
        return engine.getAppearance();
      }
    });

    const effectsAPI = Object.freeze({
      emitParticles: (options = {}) => {
        return effects.emitParticles(options);
      },

      startRain: (options = {}) => {
        return effects.startRain(options);
      },

      createTrail: (options = {}) => {
        return effects.createTrail(options);
      },

      clear: () => {
        return effects.clear();
      },

      stats: () => {
        return effects.getStats();
      }
    });

    const transitionsAPI = Object.freeze({
      runConstellationRain: (context = {}) => {
        return engine.run(
          LOBBY_CONFIG.animation.constellationRain,
          context
        );
      },

      cancel: (id, reason) => {
        return transitions.cancel(id, reason);
      },

      cancelAll: (reason) => {
        return transitions.cancelAll(reason);
      },

      status: () => {
        return transitions.getStatus();
      }
    });

    return Object.freeze({
      animation: animationAPI,
      appearance: appearanceAPI,
      effects: effectsAPI,
      transitions: transitionsAPI,

      destroy: () => this.destroy()
    });
  }

  /* =======================================
     DESTRUIÇÃO E LIMPEZA
  ======================================= */

  async destroy() {
    if (this.destroyed) return;

    this.destroyed = true;

    // Primeiro interrompe o motor central.
    // Isso permite que as ADTs recebam o sinal
    // de cancelamento e iniciem sua limpeza.
    if (this.engine) {
      await this.engine.destroy();
    }

    // Depois encerra as transições e o renderizador.
    this.transitions?.destroy();
    this.effects?.destroy();

    // Restaura a navegação, caso estivesse bloqueada.
    this.unlockNavigation();

    // Remove inscrições de eventos.
    for (const unsubscribe of this.unsubscribers) {
      try {
        unsubscribe();
      } catch (error) {
        console.error(
          "Lobby: falha ao remover inscrição de evento.",
          error
        );
      }
    }

    this.unsubscribers.length = 0;

    if (window.OOC) {
      delete window.OOC;
    }

    this.emit("ooc:lobby-destroyed", {
      destroyed: true
    });
  }
}

/* =========================================
   INICIALIZAÇÃO GLOBAL
========================================= */

function initializeLobby() {
  if (window.OOC) {
    console.warn(
      "Out of context: o lobby já foi inicializado."
    );

    return;
  }

  try {
    const lobby = new LobbySystem();

    window.OOC = lobby.createPublicAPI();

    window.dispatchEvent(
      new CustomEvent("ooc:lobby-ready", {
        detail: {
          engine: lobby.engine,
          effects: lobby.effects,
          transitions: lobby.transitions
        }
      })
    );

    console.info(
      "Out of context: lobby e motor de animações inicializados."
    );

  } catch (error) {
    console.error(
      "Out of context: falha ao inicializar o lobby.",
      error
    );

    window.dispatchEvent(
      new CustomEvent("ooc:lobby-error", {
        detail: {
          message: error.message,
          error
        }
      })
    );
  }
}

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    initializeLobby,
    { once: true }
  );
} else {
  initializeLobby();
}