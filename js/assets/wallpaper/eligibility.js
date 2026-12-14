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