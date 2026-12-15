/* Button interaction adapter. All arbitration is delegated to system.js. */
(() => {
  "use strict";
  const central = window.OutOfContextAnimations;
  if (!central) {
    console.error("Out of context: animation central must load before adt.js.");
    return;
  }

  const LONG_PRESS_MS = 2000;
  const PRESS_SELECTOR = ".lobby-button";
  const CLOSE_SELECTOR = "[data-window-close]";
  const NO_EFFECT_SELECTOR = "[data-animation='none'], [data-no-animation]";
  let pointerPress = null;
  let pointerTap = null;
  let serial = 0;
  const activeLeases = new Set();

  const buttonFrom = (target) => target instanceof Element ? target.closest("button") : null;
  const isDisabled = (button) => !button || button.disabled || button.getAttribute("aria-disabled") === "true";
  const isClose = (button) => button?.matches(CLOSE_SELECTOR);
  const isPressButton = (button) => button?.matches(PRESS_SELECTOR);
  const isExcluded = (button) => isDisabled(button) || button.matches(NO_EFFECT_SELECTOR) || isClose(button) || isPressButton(button);

  function playCloseSound() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    try {
      const context = new AudioContext();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const now = context.currentTime;
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(880, now);
      oscillator.frequency.exponentialRampToValueAtTime(510, now + 0.13);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.075, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(now);
      oscillator.stop(now + 0.2);
      oscillator.addEventListener("ended", () => context.close(), { once: true });
    } catch (error) {
      /* Audio is optional; visual feedback must remain available. */
    }
  }

  function createRipple(button, x, y) {
    const id = "button-ripple-" + (++serial);
    const resource = "button:" + (button.id || button.dataset.effectId || (button.dataset.effectId = "auto-" + serial));
    const lease = central.requestNow({
      id, type: "ADP", resources: [resource], priority: 10,
      metadata: { effect: "contained-button-ripple" }
    });
    if (!lease) return;
    const rect = button.getBoundingClientRect();
    const localX = Math.max(0, Math.min(rect.width, x - rect.left));
    const localY = Math.max(0, Math.min(rect.height, y - rect.top));
    const radius = Math.max(
      Math.hypot(localX, localY),
      Math.hypot(rect.width - localX, localY),
      Math.hypot(localX, rect.height - localY),
      Math.hypot(rect.width - localX, rect.height - localY)
    );
    const wave = document.createElement("span");
    wave.className = "button-wave";
    wave.setAttribute("aria-hidden", "true");
    wave.style.setProperty("--wave-x", localX + "px");
    wave.style.setProperty("--wave-y", localY + "px");
    wave.style.setProperty("--wave-scale", String(Math.max(1, (radius + 8) / 9)));
    button.append(wave);
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      wave.remove();
      lease.release("completed");
      activeLeases.delete(finish);
    };
    activeLeases.add(finish);
    wave.addEventListener("animationend", finish, { once: true });
    window.setTimeout(finish, 850);
  }

  function beginLobbyPress(button, event) {
    if (pointerPress) endLobbyPress(pointerPress, false);
    pointerTap = null;
    const press = {
      button,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startedAt: performance.now(),
      longPressTimer: 0,
      lease: null,
      longTriggered: false
    };
    pointerPress = press;
    button.classList.add("is-pressing");
    press.longPressTimer = window.setTimeout(() => {
      if (pointerPress !== press || !button.isConnected) return;
      const lease = central.requestNow({
        id: "lobby-long-press",
        type: "ADT",
        resources: ["lobby:primary-button-press"],
        conflictsWith: ["panel-open", "panel-close"],
        priority: 90,
        metadata: { gesture: "two-second-hold" }
      });
      if (!lease) return;
      press.lease = lease;
      press.longTriggered = true;
      button.classList.add("is-long-pressing");
    }, LONG_PRESS_MS);
  }

  function endLobbyPress(press, animateRelease = true) {
    if (!press) return;
    window.clearTimeout(press.longPressTimer);
    press.button.classList.remove("is-pressing", "is-long-pressing");
    if (animateRelease && press.button.isConnected) {
      press.button.classList.remove("is-releasing");
      void press.button.offsetWidth;
      press.button.classList.add("is-releasing");
      window.setTimeout(() => press.button?.classList.remove("is-releasing"), 260);
    }
    press.lease?.release("pointer-released");
    if (pointerPress === press) pointerPress = null;
  }

  function runCloseButton(button) {
    if (button.dataset.closeAnimationRunning === "true") return;
    button.dataset.closeAnimationRunning = "true";
    const lease = central.requestNow({
      id: "window-close-button",
      type: "ADS",
      resources: ["button:window-close", "panel:section-window"],
      conflictsWith: ["panel-open", "panel-close"],
      priority: 80,
      metadata: { effect: "spring-close-control" }
    });
    if (!lease) {
      delete button.dataset.closeAnimationRunning;
      return;
    }
    button.classList.remove("is-close-activating");
    void button.offsetWidth;
    button.classList.add("is-close-activating");
    playCloseSound();
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      button.classList.remove("is-close-activating");
      delete button.dataset.closeAnimationRunning;
      lease.release("close-control-finished");
      window.dispatchEvent(new CustomEvent("ooc:requestwindowclose"));
    };
    button.addEventListener("animationend", (event) => {
      if (event.target === button) finish();
    }, { once: true });
    window.setTimeout(finish, 320);
  }

  function onPointerDown(event) {
    if (event.button !== undefined && event.button !== 0) return;
    const button = buttonFrom(event.target);
    if (isDisabled(button)) return;
    if (isPressButton(button)) { beginLobbyPress(button, event); return; }
    if (!isClose(button) && !button.matches(NO_EFFECT_SELECTOR)) {
      pointerTap = { button, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    }
  }

  function onPointerUp(event) {
    if (pointerPress && (event.pointerId === undefined || event.pointerId === pointerPress.pointerId)) endLobbyPress(pointerPress);
    if (pointerTap && (event.pointerId === undefined || event.pointerId === pointerTap.pointerId)) {
      const tap = pointerTap;
      pointerTap = null;
      if (tap.button.isConnected && !isDisabled(tap.button)) createRipple(tap.button, event.clientX || tap.x, event.clientY || tap.y);
    }
  }

  function onPointerCancel(event) {
    if (pointerPress && (event.pointerId === undefined || event.pointerId === pointerPress.pointerId)) endLobbyPress(pointerPress, false);
    if (pointerTap && (event.pointerId === undefined || event.pointerId === pointerTap.pointerId)) pointerTap = null;
  }

  function onClickCapture(event) {
    const button = buttonFrom(event.target);
    if (!button || isDisabled(button)) return;
    if (isClose(button)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      runCloseButton(button);
      return;
    }
    if (isExcluded(button)) return;
    if (event.detail === 0) {
      const rect = button.getBoundingClientRect();
      createRipple(button, rect.left + rect.width / 2, rect.top + rect.height / 2);
    }
  }

  function onKeyDown(event) {
    if (event.repeat || (event.key !== " " && event.key !== "Enter")) return;
    const button = buttonFrom(event.target);
    if (isPressButton(button)) button.classList.add("is-pressing");
  }

  function onKeyUp(event) {
    const button = buttonFrom(event.target);
    if (isPressButton(button)) {
      button.classList.remove("is-pressing");
      button.classList.add("is-releasing");
      window.setTimeout(() => button.classList.remove("is-releasing"), 260);
    }
  }

  function onAnimationEnd(event) {
    if (!event.target.matches?.(".button-wave")) return;
    event.target.remove();
  }

  function dispose() {
    if (pointerPress) endLobbyPress(pointerPress, false);
    activeLeases.forEach((finish) => finish());
    activeLeases.clear();
    central.stop("lobby-long-press", "page-disposed");
    central.stop("window-close-button", "page-disposed");
  }

  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("pointerup", onPointerUp, true);
  document.addEventListener("pointercancel", onPointerCancel, true);
  document.addEventListener("click", onClickCapture, true);
  document.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("keyup", onKeyUp, true);
  document.addEventListener("animationend", onAnimationEnd);
  window.addEventListener("pagehide", dispose, { once: true });

  window.OutOfContextADT = Object.freeze({
    get isLocked() { return central.getState().active.some((item) => item.type === "ADT"); },
    duration: LONG_PRESS_MS,
    cancel(id) { return central.stop(id || "lobby-long-press", "cancelled"); }
  });
})();