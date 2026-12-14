
/* =========================================================
   OUT OF CONTEXT
   ANIMATION ELIGIBILITY SYSTEM
========================================================= */


/* =========================================================
   01. UTILITIES
========================================================= */

function getElement(selector) {

  if (selector instanceof Element) {

    return selector;

  }

  if (typeof selector !== "string") {

    return null;

  }

  return document.querySelector(selector);

}


function isElementVisible(element) {

  if (!element || !element.isConnected) {

    return false;

  }

  const rect = element.getBoundingClientRect();

  const style = getComputedStyle(element);

  return (

    rect.width > 0 &&

    rect.height > 0 &&

    style.display !== "none" &&

    style.visibility !== "hidden" &&

    Number(style.opacity) > 0

  );

}


/* =========================================================
   02. RESOURCE EVALUATION
========================================================= */

export function evaluateResources() {

  const hardware = {

    memory:
      navigator.deviceMemory || 4,

    cores:
      navigator.hardwareConcurrency || 4,

    reducedMotion:
      window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches

  };


  let performanceLevel = "high";


  if (
    hardware.memory <= 2 ||
    hardware.cores <= 2
  ) {

    performanceLevel = "low";

  }

  else if (
    hardware.memory <= 4 ||
    hardware.cores <= 4
  ) {

    performanceLevel = "medium";

  }


  return {

    ...hardware,

    performanceLevel

  };

}


/* =========================================================
   03. REQUIRED ELEMENTS
========================================================= */

export function evaluateElements(definition) {

  const elements = {};

  for (const selector of definition.requiredElements) {

    const element = getElement(selector);

    if (!element) {

      return {

        eligible: false,

        reason: "missing-element",

        selector

      };

    }

    if (
      definition.requiresVisibleElements &&
      !isElementVisible(element)
    ) {

      return {

        eligible: false,

        reason: "element-not-visible",

        selector

      };

    }

    elements[selector] = element;

  }


  return {

    eligible: true,

    elements

  };

}


/* =========================================================
   04. APPEARANCE VALIDATION
========================================================= */

export function evaluateAppearance(
  definition,
  appearance
) {

  if (!appearance) {

    return {

      eligible: false,

      reason: "appearance-unavailable"

    };

  }


  for (
    const [key, expected]
    of Object.entries(
      definition.requiredAppearance
    )
  ) {

    if (appearance[key] !== expected) {

      return {

        eligible: false,

        reason: "appearance-requirement-failed",

        property: key

      };

    }

  }


  if (
    definition.allowedAppearances &&
    !definition.allowedAppearances.includes(
      appearance.theme
    )
  ) {

    return {

      eligible: false,

      reason: "appearance-not-allowed"

    };

  }


  return {

    eligible: true

  };

}


/* =========================================================
   05. REDUCED MOTION VALIDATION
========================================================= */

export function evaluateMotion(
  definition,
  resources
) {

  if (
    resources.reducedMotion &&
    !definition.allowReducedMotion
  ) {

    return {

      eligible: false,

      reason: "reduced-motion"

    };

  }


  return {

    eligible: true

  };

}


/* =========================================================
   06. PAGE VISIBILITY
========================================================= */

export function evaluatePageVisibility(definition) {

  if (
    definition.requiresVisiblePage &&
    document.visibilityState !== "visible"
  ) {

    return {

      eligible: false,

      reason: "page-not-visible"

    };

  }


  return {

    eligible: true

  };

}


/* =========================================================
   07. COOLDOWN VALIDATION
========================================================= */

export function evaluateCooldown(
  definition,
  lastExecution,
  now = Date.now()
) {

  const last = lastExecution.get(definition.id);

  if (!last) {

    return {

      eligible: true

    };

  }


  const elapsed = now - last;

  if (elapsed < definition.cooldown) {

    return {

      eligible: false,

      reason: "cooldown",

      remaining: definition.cooldown - elapsed

    };

  }


  return {

    eligible: true

  };

}


/* =========================================================
   08. FREQUENCY VALIDATION
========================================================= */

export function evaluateFrequency(
  definition,
  executionHistory,
  now = Date.now(),
  windowSize = 60000
) {

  const history =
    executionHistory.get(definition.id) || [];


  const recent = history.filter(

    timestamp => now - timestamp < windowSize

  );


  if (
    recent.length >= definition.maxPerMinute
  ) {

    return {

      eligible: false,

      reason: "frequency-limit",

      executions: recent.length

    };

  }


  return {

    eligible: true

  };

}


/* =========================================================
   09. PERMISSION VALIDATION
========================================================= */

export async function evaluatePermission(
  definition,
  context
) {

  if (!definition.requiresPermission) {

    return {

      eligible: true

    };

  }


  if (
    typeof context.permissionCheck === "function"
  ) {

    const allowed = await context.permissionCheck(
      definition
    );

    if (!allowed) {

      return {

        eligible: false,

        reason: "permission-denied"

      };

    }

  }


  return {

    eligible: true

  };

}


/* =========================================================
   10. COMPLETE ELIGIBILITY EVALUATION
========================================================= */

export async function evaluateEligibility({

  definition,

  appearance,

  lastExecution,

  executionHistory,

  resources,

  context = {},

  frequencyWindow = 60000

}) {

  if (!definition.enabled) {

    return {

      eligible: false,

      reason: "disabled"

    };

  }


  const checks = [

    evaluatePageVisibility(definition),

    evaluateElements(definition),

    evaluateAppearance(definition, appearance),

    evaluateMotion(definition, resources),

    evaluateCooldown(definition, lastExecution),

    evaluateFrequency(
      definition,
      executionHistory,
      Date.now(),
      frequencyWindow
    )

  ];


  for (const result of checks) {

    if (!result.eligible) {

      return result;

    }

  }


  if (
    definition.requiresResources &&
    resources.performanceLevel === "low" &&
    definition.priority < 3
  ) {

    return {

      eligible: false,

      reason: "insufficient-resources"

    };

  }


  const permission = await evaluatePermission(
    definition,
    context
  );


  if (!permission.eligible) {

    return permission;

  }


  return {

    eligible: true,

    reason: null

  };

}
