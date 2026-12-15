/* Lobby navigation, modal ADT transitions and rotating subtitle. */
(() => {
  "use strict";
  const dialog = document.querySelector("#section-window");
  const frame = dialog?.querySelector(".window__frame");
  const title = document.querySelector("#window-title");
  const eyebrow = document.querySelector("#window-eyebrow");
  const copy = document.querySelector("#window-copy");
  const navigation = document.querySelector(".lobby-navigation");
  const closeButton = dialog?.querySelector("[data-window-close]");
  const rotatingWord = document.querySelector("[data-rotating-word]");
  const central = window.OutOfContextAnimations;
  if (!central) {
    console.error("Out of context: animation central is unavailable to the lobby.");
    return;
  }

  const sections = Object.freeze({
    play: { eyebrow: "THE MAIN EXPERIENCE", title: "The arena is waiting.", copy: "The main experience will open here. Your first game experience is being prepared." },
    achievements: { eyebrow: "YOUR DISCOVERIES", title: "Every insight leaves a trace.", copy: "Achievements and personal milestones will be introduced in a later stage." }
  });
  const OPEN_DURATION = 560;
  const CLOSE_DURATION = 720;
  let lastTrigger = null;
  let opening = false;
  let closing = false;
  let disposed = false;
  let transitionTimer = 0;
  let transitionLease = null;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  function restoreFocus() {
    if (lastTrigger?.isConnected && !lastTrigger.disabled) lastTrigger.focus({ preventScroll: true });
    lastTrigger = null;
  }

  function clearDust() {
    dialog?.querySelectorAll(".window-dust").forEach((particle) => particle.remove());
  }

  function createDust() {
    if (!dialog || reduced.matches) return;
    clearDust();
    const count = 34;
    for (let index = 0; index < count; index += 1) {
      const particle = document.createElement("span");
      particle.className = "window-dust";
      particle.setAttribute("aria-hidden", "true");
      particle.style.setProperty("--dust-x", (Math.random() * 100).toFixed(2) + "%");
      particle.style.setProperty("--dust-y", (Math.random() * 100).toFixed(2) + "%");
      particle.style.setProperty("--dust-dx", ((Math.random() - 0.5) * 170).toFixed(1) + "px");
      particle.style.setProperty("--dust-dy", ((Math.random() - 0.65) * 150).toFixed(1) + "px");
      particle.style.setProperty("--dust-delay", (Math.random() * 170).toFixed(0) + "ms");
      particle.style.setProperty("--dust-size", (2 + Math.random() * 4).toFixed(1) + "px");
      dialog.append(particle);
    }
  }

  function finishTransition() {
    window.clearTimeout(transitionTimer);
    transitionTimer = 0;
    transitionLease?.release("transition-finished");
    transitionLease = null;
  }

  function openSection(id, trigger) {
    const section = sections[id];
    if (!section || !dialog || !title || !eyebrow || !copy || opening || closing || dialog.open) return;
    const lease = central.requestNow({
      id: "panel-open",
      type: "ADT",
      resources: ["panel:section-window", "panel:transition"],
      conflictsWith: ["window-close-button", "panel-close"],
      priority: 100,
      metadata: { transition: "rise-from-bottom" }
    });
    if (!lease) return;

    opening = true;
    transitionLease = lease;
    lastTrigger = trigger || null;
    clearDust();
    dialog.classList.remove("is-disintegrating", "is-opening");
    eyebrow.textContent = section.eyebrow;
    title.textContent = section.title;
    copy.textContent = section.copy;
    dialog.returnValue = id;
    try {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else {
        dialog.setAttribute("open", "");
        dialog.setAttribute("aria-modal", "true");
      }
      void frame?.offsetWidth;
      dialog.classList.add("is-opening");
      transitionTimer = window.setTimeout(() => {
        dialog.classList.remove("is-opening");
        opening = false;
        finishTransition();
      }, OPEN_DURATION);
    } catch (error) {
      console.error("Out of context: could not open the section window.", error);
      dialog.removeAttribute("open");
      opening = false;
      finishTransition();
      restoreFocus();
    }
  }

  function closeWindow() {
    if (!dialog?.open || closing || opening) return;
    const lease = central.requestNow({
      id: "panel-close",
      type: "ADT",
      resources: ["panel:section-window", "panel:transition"],
      conflictsWith: ["window-close-button", "panel-open"],
      priority: 100,
      metadata: { transition: "dust-disintegration" }
    });
    if (!lease) return;

    closing = true;
    transitionLease = lease;
    dialog.classList.remove("is-opening");
    createDust();
    dialog.classList.add("is-disintegrating");
    transitionTimer = window.setTimeout(() => {
      try {
        if (typeof dialog.close === "function" && dialog.open) dialog.close();
        else {
          dialog.removeAttribute("open");
          dialog.removeAttribute("aria-modal");
          restoreFocus();
        }
      } catch (error) {
        console.error("Out of context: could not close the section window.", error);
        dialog.removeAttribute("open");
        restoreFocus();
      }
      dialog.classList.remove("is-disintegrating");
      clearDust();
      closing = false;
      finishTransition();
    }, CLOSE_DURATION);
  }

  function activate(event) {
    const button = event.target instanceof Element ? event.target.closest("[data-navigation]") : null;
    if (!button || !navigation?.contains(button)) return;
    openSection(button.dataset.navigation, button);
  }

  function onWindowCloseRequest() { closeWindow(); }
  function onDialogClick(event) { if (event.target === dialog) closeWindow(); }
  function onDialogCancel(event) { event.preventDefault(); closeWindow(); }
  function onClose() {
    dialog?.removeAttribute("aria-modal");
    restoreFocus();
  }

  navigation?.addEventListener("click", activate);
  window.addEventListener("ooc:requestwindowclose", onWindowCloseRequest);
  closeButton?.addEventListener("click", (event) => event.preventDefault());
  dialog?.addEventListener("click", onDialogClick);
  dialog?.addEventListener("cancel", onDialogCancel);
  dialog?.addEventListener("close", onClose);

  const phrases = ["BREAK IT DOWN", "PICK IT UP", "TURN IT AROUND", "WORK IT OUT", "TAKE IT IN"];
  let phraseIndex = 0;
  let timer = 0;
  let swapTimer = 0;
  let running = false;

  function shouldReduceMotion() {
    return reduced.matches || window.OutOfContextPreferences?.get("motion") === "reduce";
  }
  function clearTimers() {
    window.clearTimeout(timer);
    window.clearTimeout(swapTimer);
    timer = 0;
    swapTimer = 0;
  }
  function schedule() {
    clearTimers();
    if (!running || disposed || document.hidden || shouldReduceMotion()) return;
    timer = window.setTimeout(changePhrase, 3200);
  }
  function changePhrase() {
    if (!running || disposed || document.hidden || shouldReduceMotion()) return;
    rotatingWord?.classList.add("is-changing");
    swapTimer = window.setTimeout(() => {
      if (!running || disposed || !rotatingWord) return;
      phraseIndex = (phraseIndex + 1) % phrases.length;
      rotatingWord.textContent = phrases[phraseIndex];
      rotatingWord.classList.remove("is-changing");
      schedule();
    }, 180);
  }
  function start() {
    if (disposed) return;
    running = true;
    if (shouldReduceMotion()) {
      clearTimers();
      rotatingWord?.classList.remove("is-changing");
      return;
    }
    schedule();
  }
  function stop() {
    running = false;
    clearTimers();
    rotatingWord?.classList.remove("is-changing");
  }
  function onVisibilityChange() {
    if (document.hidden) stop();
    else start();
  }
  function onPreferenceChange() {
    if (shouldReduceMotion()) stop();
    else start();
  }
  function dispose() {
    disposed = true;
    stop();
    window.clearTimeout(transitionTimer);
    transitionLease?.release("page-disposed");
    transitionLease = null;
    central.stop("panel-open", "page-disposed");
    central.stop("panel-close", "page-disposed");
    clearDust();
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("ooc:preferenceschange", onPreferenceChange);
    reduced.removeEventListener?.("change", onPreferenceChange);
    navigation?.removeEventListener("click", activate);
    window.removeEventListener("ooc:requestwindowclose", onWindowCloseRequest);
    dialog?.removeEventListener("click", onDialogClick);
    dialog?.removeEventListener("cancel", onDialogCancel);
    dialog?.removeEventListener("close", onClose);
  }

  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("ooc:preferenceschange", onPreferenceChange);
  reduced.addEventListener?.("change", onPreferenceChange);
  window.addEventListener("pagehide", dispose, { once: true });
  start();
})();