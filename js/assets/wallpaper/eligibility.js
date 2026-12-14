// ============================================================
// OUT OF CONTEXT — ANIMATION ELIGIBILITY
// File: js/assets/wallpaper/eligibility.js
// PART 1/2
// ============================================================

// ------------------------------------------------------------
// SAFE ENVIRONMENT CHECKS
// ------------------------------------------------------------

function hasWindow() {
  return typeof window !== "undefined";
}

function hasDocument() {
  return typeof document !== "undefined";
}

function isElement(value) {
  if (!value || typeof value !== "object") {
    return false;
  }

  if (typeof Element !== "undefined") {
    return value instanceof Element;
  }

  return value.nodeType === 1;
}

// ------------------------------------------------------------
// ELEMENT RESOLUTION
// ------------------------------------------------------------

export function getElement(reference) {
  if (!reference) return null;

  if (isElement(reference)) {
    return reference;
  }

  if (typeof reference !== "string" || !hasDocument()) {
    return null;
  }

  try {
    return document.querySelector(reference);
  } catch {
    return null;
  }
}

// ------------------------------------------------------------
// ELEMENT VISIBILITY
// ------------------------------------------------------------

export function isElementVisible(element) {
  if (!isElement(element)) {
    return false;
  }

  if (!element.isConnected) {
    return false;
  }

  if (!hasWindow()) {
    return false;
  }

  const rect = element.getBoundingClientRect();

  if (rect.width <= 0 || rect.height <= 0) {
    return false;
  }

  const style = window.getComputedStyle(element);

  if (
    style.display === "none" ||
    style.visibility === "hidden" ||
    Number(style.opacity) === 0
  ) {
    return false;
  }

  return true;
}

// ------------------------------------------------------------
// REQUIRED ELEMENTS
// ------------------------------------------------------------

export function evaluateElements(definition) {
  if (!definition.requiresVisibleElements) {
    return {
      allowed: true,
      reason: null,
      elements: []
    };
  }

  const elements = [];
  const missing = [];
  const invisible = [];

  for (const selector of definition.requiredElements || []) {
    const element = getElement(selector);

    if (!element) {
      missing.push(selector);
      continue;
    }

    if (!isElementVisible(element)) {
      invisible.push(selector);
      continue;
    }

    elements.push(element);
  }

  if (missing.length > 0) {
    return {
      allowed: false,
      reason: "missing-elements",
      details: missing,
      elements
    };
  }

  if (invisible.length > 0) {
    return {
      allowed: false,
      reason: "invisible-elements",
      details: invisible,
      elements
    };
  }

  return {
    allowed: true,
    reason: null,
    elements
  };
}

// ------------------------------------------------------------
// DEVICE RESOURCE EVALUATION
// ------------------------------------------------------------

export function evaluateResources() {
  const memory = hasNavigator() &&
    Number.isFinite(navigator.deviceMemory)
      ? navigator.deviceMemory
      : null;

  const cores = hasNavigator() &&
    Number.isFinite(navigator.hardwareConcurrency)
      ? navigator.hardwareConcurrency
      : null;

  const reducedMotion = hasWindow() &&
    typeof window.matchMedia === "function"
      ? window.matchMedia(
          "(prefers-reduced-motion: reduce)"
        ).matches
      : false;

  let performanceLevel = "high";

  if (
    memory !== null &&
    memory <= 2
  ) {
    performanceLevel = "low";
  } else if (
    cores !== null &&
    cores <= 2
  ) {
    performanceLevel = "low";
  } else if (
    memory !== null &&
    memory <= 4
  ) {
    performanceLevel = "medium";
  } else if (
    cores !== null &&
    cores <= 4
  ) {
    performanceLevel = "medium";
  }

  const particleScale = {
    low: 0.35,
    medium: 0.65,
    high: 1
  }[performanceLevel];

  return {
    memory,
    cores,
    reducedMotion,
    performanceLevel,
    particleScale
  };
}

function hasNavigator() {
  return typeof navigator !== "undefined";
}

// ------------------------------------------------------------
// APPEARANCE EVALUATION
// ------------------------------------------------------------

function getNestedValue(object, path) {
  if (!object || typeof object !== "object") {
    return undefined;
  }

  return path.split(".").reduce((current, key) => {
    if (
      current === null ||
      current === undefined ||
      typeof current !== "object"
    ) {
      return undefined;
    }

    return current[key];
  }, object);
}

export function evaluateAppearance(definition, appearance = {}) {
  const required = definition.requiredAppearance || {};

  for (const [key, expected] of Object.entries(required)) {
    const actual = getNestedValue(appearance, key);

    if (!Object.is(actual, expected)) {
      return {
        allowed: false,
        reason: "appearance-requirement",
        details: {
          property: key,
          expected,
          actual
        }
      };
    }
  }

  const allowedAppearances = definition.allowedAppearances;

  if (
    Array.isArray(allowedAppearances) &&
    allowedAppearances.length > 0 &&
    !allowedAppearances.includes(appearance.theme)
  ) {
    return {
      allowed: false,
      reason: "appearance-not-allowed",
      details: {
        current: appearance.theme,
        allowed: allowedAppearances
      }
    };
  }

  return {
    allowed: true,
    reason: null
  };
}

// ------------------------------------------------------------
// REDUCED MOTION
// ------------------------------------------------------------

export function evaluateMotion(
  definition,
  resources,
  respectReducedMotion = true
) {
  if (!respectReducedMotion) {
    return {
      allowed: true,
      reason: null
    };
  }

  if (
    resources.reducedMotion &&
    !definition.allowReducedMotion
  ) {
    return {
      allowed: false,
      reason: "reduced-motion"
    };
  }

  return {
    allowed: true,
    reason: null
  };
}

// ------------------------------------------------------------
// PAGE VISIBILITY
// ------------------------------------------------------------

export function evaluatePageVisibility(definition) {
  if (!definition.requiresVisiblePage) {
    return {
      allowed: true,
      reason: null
    };
  }

  if (!hasDocument()) {
    return {
      allowed: false,
      reason: "document-unavailable"
    };
  }

  if (document.visibilityState === "hidden") {
    return {
      allowed: false,
      reason: "page-hidden"
    };
  }

  return {
    allowed: true,
    reason: null
  };
}

// ------------------------------------------------------------
// COOLDOWN EVALUATION
// ------------------------------------------------------------

export function evaluateCooldown(
  definition,
  lastExecution,
  now = Date.now()
) {
  if (!Number.isFinite(lastExecution)) {
    return {
      allowed: true,
      reason: null,
      remaining: 0
    };
  }

  const elapsed = Math.max(0, now - lastExecution);
  const remaining = Math.max(
    0,
    definition.cooldown - elapsed
  );

  return {
    allowed: remaining <= 0,
    reason: remaining > 0 ? "cooldown" : null,
    remaining
  };
}

// ------------------------------------------------------------
// FREQUENCY EVALUATION
// ------------------------------------------------------------

export function evaluateFrequency(
  definition,
  executionHistory = [],
  now = Date.now(),
  windowSize = 60000
) {
  const history = Array.isArray(executionHistory)
    ? executionHistory
    : [];

  const validHistory = history.filter(entry => {
    const timestamp = typeof entry === "number"
      ? entry
      : entry?.timestamp;

    return (
      Number.isFinite(timestamp) &&
      timestamp > now - windowSize &&
      timestamp <= now
    );
  });

  const count = validHistory.length;
  const maximum = definition.maxPerMinute;

  return {
    allowed: count < maximum,
    reason: count >= maximum ? "frequency-limit" : null,
    count,
    maximum
  };
}

// ------------------------------------------------------------
// RESOURCE AVAILABILITY
// ------------------------------------------------------------

export async function evaluateResourceAvailability(
  definition,
  resources,
  context = {}
) {
  if (!definition.requiresResources) {
    return {
      allowed: true,
      reason: null
    };
  }

  if (typeof context.resourceCheck === "function") {
    try {
      const result = await context.resourceCheck({
        animation: definition,
        claims: definition.resourceClaims || [],
        resources,
        signal: context.signal
      });

      if (context.signal?.aborted) {
        return {
          allowed: false,
          reason: "aborted"
        };
      }

      if (result === false) {
        return {
          allowed: false,
          reason: "resources-unavailable"
        };
      }

      if (
        result &&
        typeof result === "object" &&
        result.allowed === false
      ) {
        return {
          allowed: false,
          reason: result.reason || "resources-unavailable",
          details: result.details
        };
      }
    } catch (error) {
      return {
        allowed: false,
        reason: "resource-check-error",
        error
      };
    }
  }

  return {
    allowed: true,
    reason: null,
    performanceLevel: resources.performanceLevel,
    particleScale: resources.particleScale
  };
}

// ------------------------------------------------------------
// PERMISSION EVALUATION
// ------------------------------------------------------------

export async function evaluatePermission(
  definition,
  context = {}
) {
  if (!definition.requiresPermission) {
    return {
      allowed: true,
      reason: null
    };
  }

  if (typeof context.permissionCheck !== "function") {
    return {
      allowed: false,
      reason: "permission-check-unavailable"
    };
  }

  if (context.signal?.aborted) {
    return {
      allowed: false,
      reason: "aborted"
    };
  }

  try {
    const result = await context.permissionCheck({
      animation: definition,
      context,
      signal: context.signal
    });

    if (context.signal?.aborted) {
      return {
        allowed: false,
        reason: "aborted"
      };
    }

    if (result === false) {
      return {
        allowed: false,
        reason: "permission-denied"
      };
    }

    if (
      result &&
      typeof result === "object" &&
      result.allowed === false
    ) {
      return {
        allowed: false,
        reason: result.reason || "permission-denied",
        details: result.details
      };
    }

    return {
      allowed: true,
      reason: null
    };
  } catch (error) {
    return {
      allowed: false,
      reason: "permission-check-error",
      error
    };
  }
}

// ------------------------------------------------------------
// CUSTOM CONDITION EVALUATION
// ------------------------------------------------------------

export async function evaluateConditions(
  definition,
  context = {}
) {
  if (typeof context.conditionCheck !== "function") {
    return {
      allowed: true,
      reason: null
    };
  }

  if (context.signal?.aborted) {
    return {
      allowed: false,
      reason: "aborted"
    };
  }

  try {
    const result = await context.conditionCheck({
      animation: definition,
      lobbyState: context.lobbyState,
      appearance: context.appearance,
      signal: context.signal
    });

    if (context.signal?.aborted) {
      return {
        allowed: false,
        reason: "aborted"
      };
    }

    if (result === false) {
      return {
        allowed: false,
        reason: "condition-not-met"
      };
    }

    if (
      result &&
      typeof result === "object" &&
      result.allowed === false
    ) {
      return {
        allowed: false,
        reason: result.reason || "condition-not-met",
        details: result.details
      };
    }

    return {
      allowed: true,
      reason: null
    };
  } catch (error) {
    return {
      allowed: false,
      reason: "condition-check-error",
      error
    };
  }
}

// ------------------------------------------------------------
// UNIFIED ELIGIBILITY EVALUATION
// ------------------------------------------------------------

export async function evaluateEligibility({
  definition,
  appearance = {},
  lastExecution,
  executionHistory = [],
  resources = null,
  context = {},
  frequencyWindow = 60000,
  respectReducedMotion = true
}) {
  if (!definition) {
    return {
      allowed: false,
      reason: "missing-definition"
    };
  }

  const now = Date.now();

  function reject(result) {
    return {
      allowed: false,
      reason: result.reason,
      details: result.details,
      error: result.error
    };
  }

  function wasAborted() {
    return Boolean(context.signal?.aborted);
  }

  if (wasAborted()) {
    return {
      allowed: false,
      reason: "aborted"
    };
  }

  // ----------------------------------------------------------
  // 1. ENABLED
  // ----------------------------------------------------------

  if (!definition.enabled) {
    return {
      allowed: false,
      reason: "disabled"
    };
  }

  // ----------------------------------------------------------
  // 2. PAGE VISIBILITY
  // ----------------------------------------------------------

  const pageResult = evaluatePageVisibility(definition);

  if (!pageResult.allowed) {
    return reject(pageResult);
  }

  // ----------------------------------------------------------
  // 3. REQUIRED ELEMENTS
  // ----------------------------------------------------------

  const elementResult = evaluateElements(definition);

  if (!elementResult.allowed) {
    return reject(elementResult);
  }

  // ----------------------------------------------------------
  // 4. APPEARANCE
  // ----------------------------------------------------------

  const appearanceResult = evaluateAppearance(
    definition,
    appearance
  );

  if (!appearanceResult.allowed) {
    return reject(appearanceResult);
  }

  // ----------------------------------------------------------
  // 5. DEVICE RESOURCES
  // ----------------------------------------------------------

  const currentResources = resources || evaluateResources();

  // ----------------------------------------------------------
  // 6. REDUCED MOTION
  // ----------------------------------------------------------

  const motionResult = evaluateMotion(
    definition,
    currentResources,
    respectReducedMotion
  );

  if (!motionResult.allowed) {
    return reject(motionResult);
  }

  // ----------------------------------------------------------
  // 7. COOLDOWN
  // ----------------------------------------------------------

  const cooldownResult = evaluateCooldown(
    definition,
    lastExecution,
    now
  );

  if (!cooldownResult.allowed) {
    return reject(cooldownResult);
  }

  // ----------------------------------------------------------
  // 8. FREQUENCY
  // ----------------------------------------------------------

  const frequencyResult = evaluateFrequency(
    definition,
    executionHistory,
    now,
    frequencyWindow
  );

  if (!frequencyResult.allowed) {
    return reject(frequencyResult);
  }

  // ----------------------------------------------------------
  // 9. RESOURCE AVAILABILITY
  // ----------------------------------------------------------

  const resourceResult = await evaluateResourceAvailability(
    definition,
    currentResources,
    context
  );

  if (!resourceResult.allowed) {
    return reject(resourceResult);
  }

  if (wasAborted()) {
    return {
      allowed: false,
      reason: "aborted"
    };
  }

  // ----------------------------------------------------------
  // 10. CUSTOM CONDITIONS
  // ----------------------------------------------------------

  const conditionResult = await evaluateConditions(
    definition,
    {
      ...context,
      appearance
    }
  );

  if (!conditionResult.allowed) {
    return reject(conditionResult);
  }

  if (wasAborted()) {
    return {
      allowed: false,
      reason: "aborted"
    };
  }

  // ----------------------------------------------------------
  // 11. PERMISSIONS
  // ----------------------------------------------------------

  const permissionResult = await evaluatePermission(
    definition,
    context
  );

  if (!permissionResult.allowed) {
    return reject(permissionResult);
  }

  // ----------------------------------------------------------
  // ELIGIBLE
  // ----------------------------------------------------------

  return {
    allowed: true,
    reason: null,

    elements: elementResult.elements,

    resources: {
      ...currentResources,
      particleScale: resourceResult.particleScale ??
        currentResources.particleScale
    },

    cooldown: cooldownResult,
    frequency: frequencyResult
  };
}