
/* =========================================================
   OUT OF CONTEXT
   LOBBY CONTROLLER
========================================================= */

import {

  AnimationEngine

} from "../assets/wallpaper/system.js";


/* =========================================================
   01. INITIALIZE ENGINE
========================================================= */

const animationEngine = new AnimationEngine({

  maxConcurrentADP: 5,

  maxConcurrentADT: 1,

  maxParticles: 180,

  defaultTimeout: 20000,

  frequencyWindow: 60000,

  pauseWhenHidden: true,

  respectReducedMotion: true,

  allowADPDuringADT: true

});


/* =========================================================
   02. DOM REFERENCES
========================================================= */

const lobby = document.getElementById("lobby");

const monitor = document.getElementById("lobby-monitor");

const display = document.getElementById("lobby-display");


/* =========================================================
   03. INITIAL VALIDATION
========================================================= */

if (!lobby || !monitor || !display) {

  throw new Error(
    "[OOC] Required lobby elements were not found."
  );

}


/* =========================================================
   04. INTERACTION LOCK
========================================================= */

const navigationButtons = [

  ...lobby.querySelectorAll("[data-navigation]")

];


const previousButtonStates = new Map();


function lockLobby(detail = {}) {

  lobby.classList.add("is-adt-locked");

  lobby.setAttribute("aria-busy", "true");


  for (const button of navigationButtons) {

    previousButtonStates.set(

      button,

      button.disabled

    );


    button.disabled = true;

  }


  lobby.dispatchEvent(

    new CustomEvent("lobby:interaction-locked", {

      detail

    })

  );

}


function unlockLobby(detail = {}) {

  lobby.classList.remove("is-adt-locked");

  lobby.removeAttribute("aria-busy");


  for (const button of navigationButtons) {

    button.disabled =

      previousButtonStates.get(button) ?? false;

  }


  previousButtonStates.clear();


  lobby.dispatchEvent(

    new CustomEvent("lobby:interaction-unlocked", {

      detail

    })

  );

}


/* =========================================================
   05. ENGINE EVENT CONNECTION
========================================================= */

animationEngine.on("lobby:lock", lockLobby);

animationEngine.on("lobby:unlock", unlockLobby);


animationEngine.on("animation:start", detail => {

  monitor.dataset.animation = detail.id;

});


animationEngine.on("animation:stopped", () => {

  if (!animationEngine.isLocked()) {

    delete monitor.dataset.animation;

  }

});


animationEngine.on("animation:error", detail => {

  console.error(
    "[OOC] Animation failure:",
    detail.id,
    detail.reason
  );

});


/* =========================================================
   06. PUBLIC APPEARANCE CONTROL
========================================================= */

function updateAppearance(appearance) {

  animationEngine.setAppearance(appearance);

}


/* =========================================================
   07. PUBLIC ANIMATION REGISTRATION
========================================================= */

function registerAnimation(definition, handler) {

  animationEngine.register(
    definition,
    handler
  );

}


/* =========================================================
   08. PUBLIC ANIMATION EXECUTION
========================================================= */

async function runAnimation(id, context = {}) {

  return animationEngine.run(
    id,
    context
  );

}


/* =========================================================
   09. PUBLIC ANIMATION CANCELLATION
========================================================= */

async function cancelAnimation(id, reason) {

  return animationEngine.cancel(
    id,
    reason
  );

}


/* =========================================================
   10. INITIAL APPEARANCE
========================================================= */

updateAppearance({

  theme: "default",

  cardAppearance: "standard",

  orbitAppearance: "standard",

  lighting: "standard",

  particles: "standard",

  unlockedAnimations: ["default"],

  specialEffects: []

});


/* =========================================================
   11. PUBLIC ENGINE API
========================================================= */

window.OOC = Object.freeze({

  animation: Object.freeze({

    register: registerAnimation,

    run: runAnimation,

    cancel: cancelAnimation,

    cancelAll: reason =>

      animationEngine.cancelAll(reason),

    cancelByType: (type, reason) =>

      animationEngine.cancelByType(type, reason),

    canRun: (id, context) =>

      animationEngine.canRun(id, context),

    status: () =>

      animationEngine.getStatus(),

    on: (event, callback) =>

      animationEngine.on(event, callback)

  }),


  appearance: Object.freeze({

    update: updateAppearance,

    get: () =>

      animationEngine.getAppearance()

  })

});


/* =========================================================
   12. INITIALIZATION COMPLETE
========================================================= */

console.info(

  "[OOC] Lobby initialized.",

  animationEngine.getStatus()

);


document.dispatchEvent(

  new CustomEvent("ooc:lobby-ready", {

    detail: {

      engine: animationEngine

    }

  })

);


/* =========================================================
   END OF LOBBY CONTROLLER
========================================================= */
