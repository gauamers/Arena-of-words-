import { ENGINE_CONFIG } from "./config.js";

const DEFAULT_OPTIONS = Object.freeze({
  targetFPS: ENGINE_CONFIG.targetFPS ?? 40,
  maxParticles: ENGINE_CONFIG.maxParticles ?? 180,
  maxDPR: 2,
  particleScale: 1,
  backgroundColor: "transparent",
  respectReducedMotion: true,
  autoStart: true
});

function createId(prefix = "effect") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 9)}`;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function normalizeColor(color, fallback = "#ffffff") {
  return typeof color === "string" && color.trim()
    ? color.trim()
    : fallback;
}

function getReducedMotionPreference() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export class EffectRenderer {
  constructor(options = {}) {
    this.options = {
      ...DEFAULT_OPTIONS,
      ...options
    };

    this.canvas =
      options.canvas ??
      document.querySelector("#effect-canvas");

    this.particleLayer =
      options.particleLayer ??
      document.querySelector("#particle-layer");

    if (!this.canvas) {
      throw new Error(
        "EffectRenderer: #effect-canvas não foi encontrado."
      );
    }

    this.context = this.canvas.getContext("2d", {
      alpha: true,
      desynchronized: true
    });

    if (!this.context) {
      throw new Error(
        "EffectRenderer: não foi possível inicializar o Canvas 2D."
      );
    }

    this.particles = [];
    this.effects = new Map();
    this.trails = new Map();

    this.frameId = null;
    this.lastFrameTime = 0;
    this.frameInterval = 1000 / Math.max(1, this.options.targetFPS);

    this.width = 0;
    this.height = 0;
    this.pixelRatio = 1;

    this.destroyed = false;
    this.running = false;
    this.paused = false;

    this.resizeObserver = null;
    this.abortController = new AbortController();

    this.reducedMotion = this.options.respectReducedMotion
      ? getReducedMotionPreference()
      : false;

    this.performanceLevel = this.detectPerformanceLevel();

    this.particleScale = this.getParticleScale();

    this.stats = {
      frames: 0,
      renderedFrames: 0,
      droppedFrames: 0,
      emittedParticles: 0,
      activeParticles: 0,
      activeEffects: 0,
      fps: 0
    };

    this.fpsSamples = [];
    this.lastFPSUpdate = 0;

    this.setupCanvas();
    this.setupResizeObserver();
    this.setupVisibilityHandling();
    this.setupReducedMotionHandling();

    if (this.options.autoStart) {
      this.start();
    }
  }

  assertAlive() {
    if (this.destroyed) {
      throw new Error(
        "EffectRenderer: o renderizador já foi destruído."
      );
    }
  }

  detectPerformanceLevel() {
    const memory = navigator.deviceMemory ?? 4;
    const cores = navigator.hardwareConcurrency ?? 4;

    if (
      memory <= ENGINE_CONFIG.lowMemoryThreshold ||
      cores <= ENGINE_CONFIG.lowCoreThreshold
    ) {
      return "low";
    }

    if (memory <= 4 || cores <= 6) {
      return "medium";
    }

    return "high";
  }

  getParticleScale() {
    if (this.reducedMotion) {
      return 0;
    }

    const scales = {
      low: ENGINE_CONFIG.lowPerformanceParticleScale ?? 0.35,
      medium: ENGINE_CONFIG.mediumPerformanceParticleScale ?? 0.65,
      high: ENGINE_CONFIG.highPerformanceParticleScale ?? 1
    };

    return clamp(
      scales[this.performanceLevel] *
        this.options.particleScale,
      0,
      1
    );
  }

  setupCanvas() {
    this.resize();

    this.context.clearRect(
      0,
      0,
      this.width,
      this.height
    );
  }

  setupResizeObserver() {
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener(
        "resize",
        this.handleResize,
        {
          passive: true,
          signal: this.abortController.signal
        }
      );

      return;
    }

    this.resizeObserver = new ResizeObserver(() => {
      this.resize();
    });

    this.resizeObserver.observe(this.canvas);
  }

  setupVisibilityHandling() {
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.hidden) {
          this.pause();
        } else {
          this.resume();
        }
      },
      {
        signal: this.abortController.signal
      }
    );
  }

  setupReducedMotionHandling() {
    if (
      !this.options.respectReducedMotion ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }

    this.motionQuery = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );

    this.motionChangeHandler = (event) => {
      this.reducedMotion = event.matches;
      this.particleScale = this.getParticleScale();

      if (this.reducedMotion) {
        this.clear();
        this.stop();
      }
    };

    this.motionQuery.addEventListener?.(
      "change",
      this.motionChangeHandler
    );
  }

  resize() {
    if (this.destroyed) return;

    const rect = this.canvas.getBoundingClientRect();

    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);

    this.pixelRatio = Math.min(
      window.devicePixelRatio || 1,
      this.options.maxDPR
    );

    this.canvas.width = Math.round(
      this.width * this.pixelRatio
    );

    this.canvas.height = Math.round(
      this.height * this.pixelRatio
    );

    this.context.setTransform(
      this.pixelRatio,
      0,
      0,
      this.pixelRatio,
      0,
      0
    );

    this.context.clearRect(
      0,
      0,
      this.width,
      this.height
    );
  }

  start() {
    this.assertAlive();

    if (this.running || this.paused) return;

    if (this.reducedMotion) return;

    this.running = true;
    this.lastFrameTime = 0;

    this.frameId = requestAnimationFrame(
      this.renderFrame
    );
  }

  stop() {
    if (!this.running) return;

    this.running = false;

    if (this.frameId !== null) {
      cancelAnimationFrame(this.frameId);
      this.frameId = null;
    }
  }

  pause() {
    if (this.paused || this.destroyed) return;

    this.paused = true;
    this.stop();
  }

  resume() {
    if (!this.paused || this.destroyed) return;

    this.paused = false;

    if (
      this.particles.length ||
      this.effects.size ||
      this.trails.size
    ) {
      this.start();
    }
  }

  renderFrame = (timestamp) => {
    if (!this.running || this.destroyed) return;

    this.frameId = requestAnimationFrame(
      this.renderFrame
    );

    if (!this.lastFrameTime) {
      this.lastFrameTime = timestamp;
    }

    const elapsed = timestamp - this.lastFrameTime;

    if (elapsed < this.frameInterval) {
      return;
    }

    this.lastFrameTime = timestamp -
      (elapsed % this.frameInterval);

    const deltaTime = Math.min(
      elapsed / 16.667,
      3
    );

    this.updateEffects(elapsed);
    this.updateParticles(deltaTime);
    this.updateTrails(elapsed);

    this.draw();

    this.stats.frames += 1;
    this.stats.renderedFrames += 1;

    this.updateFPS(timestamp);
    this.updateStats();
    this.resolveFinishedEffects();

    if (
      this.particles.length === 0 &&
      this.effects.size === 0 &&
      this.trails.size === 0
    ) {
      this.stop();
    }
  };

  updateFPS(timestamp) {
    this.fpsSamples.push(timestamp);

    this.fpsSamples = this.fpsSamples.filter(
      (time) => timestamp - time <= 1000
    );

    if (timestamp - this.lastFPSUpdate >= 1000) {
      this.stats.fps = this.fpsSamples.length;
      this.lastFPSUpdate = timestamp;
    }
  }

  updateStats() {
    this.stats.activeParticles = this.particles.length;
    this.stats.activeEffects = this.effects.size;
  }

  getAvailableParticleCount() {
    const scaledLimit = Math.floor(
      this.options.maxParticles *
        this.particleScale
    );

    return Math.max(
      0,
      scaledLimit - this.particles.length
    );
  }

  createParticle(options = {}) {
    const angle = options.angle ??
      randomBetween(0, Math.PI * 2);

    const speed = options.speed ??
      randomBetween(0.5, 2.5);

    const life = options.life ??
      randomBetween(700, 1600);

    return {
      x: options.x ?? this.width / 2,
      y: options.y ?? this.height / 2,

      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,

      gravity: options.gravity ?? 0,
      friction: options.friction ?? 0.99,

      size: options.size ??
        randomBetween(1, 3),

      initialSize: options.size ??
        randomBetween(1, 3),

      life,
      maxLife: life,

      color: normalizeColor(options.color),
      alpha: options.alpha ?? 1,

      glow: options.glow ?? 0,
      glowColor: normalizeColor(
        options.glowColor,
        options.color ?? "#ffffff"
      ),

      shape: options.shape ?? "circle",

      rotation: randomBetween(0, Math.PI * 2),
      rotationSpeed: options.rotationSpeed ?? 0,

      fade: options.fade !== false,
      shrink: options.shrink !== false,

      trail: options.trail === true,
      trailLength: options.trailLength ?? 5,
      trailColor: normalizeColor(
        options.trailColor,
        options.color ?? "#ffffff"
      ),

      history: [],
      effectId: options.effectId ?? null
    };
  }

  addParticle(options = {}) {
    if (
      this.destroyed ||
      this.reducedMotion ||
      this.getAvailableParticleCount() <= 0
    ) {
      return false;
    }

    const particle = this.createParticle(options);

    this.particles.push(particle);
    this.stats.emittedParticles += 1;

    if (!this.running && !this.paused) {
      this.start();
    }

    return true;
  }

  emitParticles(options = {}) {
    this.assertAlive();

    if (this.reducedMotion) {
      return {
        id: null,
        count: 0,
        stop: () => {},
        finished: Promise.resolve()
      };
    }

    const requestedCount = Math.max(
      0,
      Math.floor(options.count ?? 20)
    );

    const count = Math.min(
      requestedCount,
      this.getAvailableParticleCount()
    );

    const id = options.id ?? createId("burst");

    const effect = {
      id,
      type: "burst",
      createdAt: performance.now(),
      stopped: false,
      resolve: null,
      finished: null
    };

    effect.finished = new Promise((resolve) => {
      effect.resolve = resolve;
    });

    this.effects.set(id, effect);

    for (let index = 0; index < count; index += 1) {
      const angle = randomBetween(
        options.angle ?? 0,
        (options.angle ?? 0) +
          (options.spread ?? Math.PI * 2)
      );

      this.addParticle({
        ...options,
        angle,
        speed: randomBetween(
          options.minSpeed ?? 0.5,
          options.maxSpeed ?? 3
        ),
        size: randomBetween(
          options.minSize ?? 1,
          options.maxSize ?? 3
        ),
        life: randomBetween(
          options.minLife ?? 700,
          options.maxLife ?? 1500
        ),
        effectId: id
      });
    }

    const handle = this.createEffectHandle(id);

    if (options.signal) {
      if (options.signal.aborted) {
        handle.stop();
      } else {
        options.signal.addEventListener(
          "abort",
          handle.stop,
          { once: true }
        );
      }
    }

    return {
      ...handle,
      count
    };
  }

  createEffectHandle(id) {
    const effect = this.effects.get(id);

    if (!effect) {
      return {
        id,
        stop: () => {},
        finished: Promise.resolve()
      };
    }

    return {
      id,

      stop: () => {
        this.stopEffect(id);
      },

      finished: effect.finished
    };
  }

  stopEffect(id) {
    const effect = this.effects.get(id);

    if (!effect) return false;

    effect.stopped = true;

    this.particles = this.particles.filter(
      (particle) => particle.effectId !== id
    );

    this.effects.delete(id);
    effect.resolve?.();

    this.updateStats();

    if (
      this.particles.length === 0 &&
      this.effects.size === 0 &&
      this.trails.size === 0
    ) {
      this.stop();
    }

    return true;
  }

  startRain(options = {}) {
    this.assertAlive();

    if (this.reducedMotion) {
      return {
        id: null,
        count: 0,
        stop: () => {},
        finished: Promise.resolve()
      };
    }

    const id = options.id ?? createId("rain");

    if (this.effects.has(id)) {
      throw new Error(
        `EffectRenderer: já existe um efeito com o ID "${id}".`
      );
    }

    const requestedCount = Math.max(
      0,
      Math.floor(options.count ?? 40)
    );

    const count = Math.min(
      requestedCount,
      Math.floor(
        this.options.maxParticles *
          this.particleScale
      )
    );

    const duration = Math.max(
      100,
      options.duration ?? 5000
    );

    const effect = {
      id,
      type: "rain",
      createdAt: performance.now(),
      duration,
      total: count,
      spawned: 0,
      completed: false,
      stopped: false,
      resolve: null,
      finished: null,
      options
    };

    effect.finished = new Promise((resolve) => {
      effect.resolve = resolve;
    });

    this.effects.set(id, effect);

    const handle = this.createEffectHandle(id);

    if (options.signal) {
      if (options.signal.aborted) {
        handle.stop();
      } else {
        options.signal.addEventListener(
          "abort",
          handle.stop,
          { once: true }
        );
      }
    }

    if (count === 0) {
      effect.completed = true;
      effect.resolve();
      this.effects.delete(id);
    } else if (!this.running && !this.paused) {
      this.start();
    }

    return {
      ...handle,
      count
    };
  }

  updateEffects() {
    const now = performance.now();

    for (const effect of this.effects.values()) {
      if (
        effect.type !== "rain" ||
        effect.completed ||
        effect.stopped
      ) {
        continue;
      }

      const progress = clamp(
        (now - effect.createdAt) / effect.duration,
        0,
        1
      );

      const targetSpawn = Math.floor(
        effect.total * progress
      );

      const amount = targetSpawn - effect.spawned;

      if (amount > 0) {
        for (let index = 0; index < amount; index += 1) {
          this.spawnRainParticle(effect);
        }

        effect.spawned = targetSpawn;
      }

      if (progress >= 1) {
        effect.completed = true;
      }
    }
  }

  spawnRainParticle(effect) {
    const options = effect.options;

    const x = randomBetween(
      options.minX ?? 0,
      options.maxX ?? this.width
    );

    const y = options.startY ?? -20;

    const speed = randomBetween(
      options.minSpeed ?? 2,
      options.maxSpeed ?? 5
    );

    this.addParticle({
      x,
      y,

      angle: randomBetween(
        Math.PI / 2 - 0.12,
        Math.PI / 2 + 0.12
      ),

      speed,

      gravity: options.gravity ?? 0.025,

      friction: 1,

      size: randomBetween(
        options.minSize ?? 1.5,
        options.maxSize ?? 3.5
      ),

      life: randomBetween(
        options.minLife ?? 1800,
        options.maxLife ?? 3500
      ),

      color: normalizeColor(
        options.color,
        "#d9d5ff"
      ),

      alpha: options.alpha ?? 0.9,

      glow: options.glow ?? 12,

      glowColor: normalizeColor(
        options.glowColor,
        options.color ?? "#d9d5ff"
      ),

      trail: options.trail !== false,

      trailLength: options.trailLength ?? 7,

      trailColor: normalizeColor(
        options.trailColor,
        options.glowColor ?? "#d9d5ff"
      ),

      effectId: effect.id,

      shrink: false,
      fade: true
    });
  }

  createTrail(options = {}) {
    this.assertAlive();

    const id = options.id ?? createId("trail");

    if (this.trails.has(id)) {
      throw new Error(
        `EffectRenderer: já existe um rastro com o ID "${id}".`
      );
    }

    const trail = {
      id,
      points: [],
      color: normalizeColor(options.color),
      width: Math.max(0.5, options.width ?? 2),
      life: Math.max(50, options.life ?? 450),
      glow: Math.max(0, options.glow ?? 10),
      glowColor: normalizeColor(
        options.glowColor,
        options.color ?? "#ffffff"
      ),
      stopped: false
    };

    this.trails.set(id, trail);

    const addPoint = (x, y) => {
      if (
        trail.stopped ||
        this.destroyed ||
        !Number.isFinite(x) ||
        !Number.isFinite(y)
      ) {
        return false;
      }

      trail.points.push({
        x,
        y,
        createdAt: performance.now()
      });

      const maxPoints = options.maxPoints ?? 80;

      if (trail.points.length > maxPoints) {
        trail.points.splice(
          0,
          trail.points.length - maxPoints
        );
      }

      if (!this.running && !this.paused) {
        this.start();
      }

      return true;
    };

    const stop = () => {
      trail.stopped = true;
      this.trails.delete(id);

      if (
        this.particles.length === 0 &&
        this.effects.size === 0 &&
        this.trails.size === 0
      ) {
        this.stop();
      }
    };

    if (options.signal) {
      if (options.signal.aborted) {
        stop();
      } else {
        options.signal.addEventListener(
          "abort",
          stop,
          { once: true }
        );
      }
    }

    return {
      id,
      addPoint,
      stop
    };
  }

  updateParticles(deltaTime) {
    for (
      let index = this.particles.length - 1;
      index >= 0;
      index -= 1
    ) {
      const particle = this.particles[index];

      particle.history.push({
        x: particle.x,
        y: particle.y
      });

      if (
        particle.history.length >
        particle.trailLength
      ) {
        particle.history.shift();
      }

      particle.vx *= Math.pow(
        particle.friction,
        deltaTime
      );

      particle.vy *= Math.pow(
        particle.friction,
        deltaTime
      );

      particle.vy += particle.gravity * deltaTime;

      particle.x += particle.vx * deltaTime;
      particle.y += particle.vy * deltaTime;

      particle.rotation +=
        particle.rotationSpeed * deltaTime;

      particle.life -= 16.667 * deltaTime;

      const progress = clamp(
        particle.life / particle.maxLife,
        0,
        1
      );

      if (particle.fade) {
        particle.alpha = progress;
      }

      if (particle.shrink) {
        particle.size =
          particle.initialSize * progress;
      }

      if (
        particle.life <= 0 ||
        particle.size <= 0.05 ||
        particle.alpha <= 0.01
      ) {
        this.particles.splice(index, 1);
      }
    }
  }

  updateTrails() {
    const now = performance.now();

    for (const [id, trail] of this.trails) {
      trail.points = trail.points.filter(
        (point) => now - point.createdAt < trail.life
      );

      if (
        trail.stopped ||
        trail.points.length === 0
      ) {
        this.trails.delete(id);
      }
    }
  }

  resolveFinishedEffects() {
    for (const [id, effect] of this.effects) {
      const hasParticles = this.particles.some(
        (particle) => particle.effectId === id
      );

      const canFinish =
        effect.type === "burst" ||
        effect.completed;

      if (canFinish && !hasParticles) {
        this.effects.delete(id);
        effect.resolve?.();
      }
    }
  }

  draw() {
    const context = this.context;

    context.clearRect(
      0,
      0,
      this.width,
      this.height
    );

    this.drawTrails();

    for (const particle of this.particles) {
      this.drawParticle(particle);
    }
  }

  drawParticle(particle) {
    const context = this.context;

    context.save();

    context.globalAlpha = clamp(
      particle.alpha,
      0,
      1
    );

    if (particle.glow > 0) {
      context.shadowBlur = particle.glow;
      context.shadowColor = particle.glowColor;
    }

    if (particle.trail && particle.history.length > 1) {
      this.drawParticleTrail(particle);
    }

    context.translate(
      particle.x,
      particle.y
    );

    context.rotate(particle.rotation);

    context.fillStyle = particle.color;

    if (particle.shape === "square") {
      context.fillRect(
        -particle.size / 2,
        -particle.size / 2,
        particle.size,
        particle.size
      );
    } else if (particle.shape === "diamond") {
      context.beginPath();
      context.moveTo(0, -particle.size);
      context.lineTo(particle.size, 0);
      context.lineTo(0, particle.size);
      context.lineTo(-particle.size, 0);
      context.closePath();
      context.fill();
    } else {
      context.beginPath();

      context.arc(
        0,
        0,
        particle.size,
        0,
        Math.PI * 2
      );

      context.fill();
    }

    context.restore();
  }

  drawParticleTrail(particle) {
    const context = this.context;
    const history = particle.history;

    context.save();

    context.beginPath();

    context.moveTo(
      history[0].x - particle.x,
      history[0].y - particle.y
    );

    for (let index = 1; index < history.length; index += 1) {
      context.lineTo(
        history[index].x - particle.x,
        history[index].y - particle.y
      );
    }

    context.lineTo(0, 0);

    context.strokeStyle = particle.trailColor;
    context.lineWidth = Math.max(
      0.5,
      particle.size * 0.75
    );

    context.lineCap = "round";
    context.lineJoin = "round";
    context.stroke();

    context.restore();
  }

  drawTrails() {
    const context = this.context;
    const now = performance.now();

    for (const trail of this.trails.values()) {
      const points = trail.points;

      if (points.length < 2) continue;

      context.save();

      context.lineCap = "round";
      context.lineJoin = "round";
      context.lineWidth = trail.width;

      context.strokeStyle = trail.color;
      context.shadowBlur = trail.glow;
      context.shadowColor = trail.glowColor;

      for (let index = 1; index < points.length; index += 1) {
        const previous = points[index - 1];
        const current = points[index];

        const age = now - current.createdAt;

        const alpha = clamp(
          1 - age / trail.life,
          0,
          1
        );

        context.globalAlpha = alpha;

        context.beginPath();

        context.moveTo(
          previous.x,
          previous.y
        );

        context.lineTo(
          current.x,
          current.y
        );

        context.stroke();
      }

      context.restore();
    }
  }

  getStats() {
    return {
      ...this.stats,
      activeParticles: this.particles.length,
      activeEffects: this.effects.size,
      activeTrails: this.trails.size,
      performanceLevel: this.performanceLevel,
      particleScale: this.particleScale,
      reducedMotion: this.reducedMotion,
      running: this.running,
      paused: this.paused
    };
  }

  clear() {
    if (this.destroyed) return;

    this.particles.length = 0;

    for (const effect of this.effects.values()) {
      effect.stopped = true;
      effect.resolve?.();
    }

    this.effects.clear();
    this.trails.clear();

    this.context.clearRect(
      0,
      0,
      this.width,
      this.height
    );

    this.updateStats();
    this.stop();
  }

  destroy() {
    if (this.destroyed) return;

    this.clear();

    this.destroyed = true;

    this.abortController.abort();

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    if (this.motionQuery && this.motionChangeHandler) {
      this.motionQuery.removeEventListener?.(
        "change",
        this.motionChangeHandler
      );
    }

    this.stop();

    this.canvas = null;
    this.context = null;
    this.particleLayer = null;
  }
}

export function createEffectRenderer(options = {}) {
  return new EffectRenderer(options);
}