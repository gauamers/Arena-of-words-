/* OUT OF CONTEXT — lobby interactions */
(() => {
  "use strict";

  const dialog = document.querySelector("#section-window");
  const title = document.querySelector("#window-title");
  const eyebrow = document.querySelector("#window-eyebrow");
  const copy = document.querySelector("#window-copy");
  const navigation = document.querySelector(".lobby-navigation");
  const closeButton = dialog?.querySelector("[data-window-close]");
  const rotatingWord = document.querySelector("[data-rotating-word]");

  const sections = Object.freeze({
    play: { eyebrow: "THE MAIN EXPERIENCE", title: "The arena is waiting.", copy: "The main experience will open here." },
    challenges: { eyebrow: "CHALLENGES", title: "A different kind of progress.", copy: "Discover challenges designed to make you think differently." },
    data: { eyebrow: "YOUR JOURNEY", title: "Your progress, in context.", copy: "Your personal progress and collected discoveries will live here." }
  });

  let lastTrigger = null;
  let opening = false;
  let clickLockUntil = 0;

  function restoreFocus() {
    const target = lastTrigger?.isConnected ? lastTrigger : navigation?.querySelector("[data-navigation]");
    target?.focus?.({ preventScroll: true });
    lastTrigger = null;
  }

  function openSection(id, trigger) {
    const section = sections[id];
    if (!section || !dialog || !title || !eyebrow || !copy || opening || dialog.open || Date.now() < clickLockUntil) return;
    opening = true;
    clickLockUntil = Date.now() + 350;
    lastTrigger = trigger || null;
    try {
      eyebrow.textContent = section.eyebrow;
      title.textContent = section.title;
      copy.textContent = section.copy;
      dialog.returnValue = id;
      if (typeof dialog.showModal === "function") {
        dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
        dialog.setAttribute("aria-modal", "true");
        closeButton?.focus({ preventScroll: true });
      }
    } catch (error) {
      console.error("Out of context: could not open the section window.", error);
      dialog.removeAttribute("open");
      restoreFocus();
    } finally {
      opening = false;
    }
  }

  function closeWindow() {
    if (!dialog) return;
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
  }

  navigation?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-navigation]");
    if (!button || !navigation.contains(button)) return;
    openSection(button.dataset.navigation, button);
  });
  closeButton?.addEventListener("click", closeWindow);
  dialog?.addEventListener("click", (event) => {
    if (event.target === dialog) closeWindow();
  });
  dialog?.addEventListener("close", () => {
    dialog.removeAttribute("aria-modal");
    restoreFocus();
  });

  if (!rotatingWord) return;

  const phrases = ["BREAK IT DOWN", "PICK IT UP", "TURN IT AROUND", "WORK IT OUT", "TAKE IT IN"];
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let phraseIndex = 0;
  let timer = 0;
  let swapTimer = 0;
  let running = false;
  let disposed = false;

  function shouldReduceMotion() {
    return motionQuery.matches || window.OutOfContextPreferences?.get("motion") === "reduce";
  }

  function clearTimers() {
    window.clearTimeout(timer);
    window.clearTimeout(swapTimer);
    timer = 0;
    swapTimer = 0;
  }

  function scheduleNext() {
    clearTimers();
    if (!running || disposed || document.hidden || shouldReduceMotion()) return;
    timer = window.setTimeout(changePhrase, 3200);
  }

  function changePhrase() {
    if (!running || disposed || document.hidden || shouldReduceMotion()) return;
    rotatingWord.classList.add("is-changing");
    swapTimer = window.setTimeout(() => {
      if (!running || disposed) return;
      phraseIndex = (phraseIndex + 1) % phrases.length;
      rotatingWord.textContent = phrases[phraseIndex];
      rotatingWord.classList.remove("is-changing");
      scheduleNext();
    }, 180);
  }

  function start() {
    if (disposed) return;
    running = true;
    if (shouldReduceMotion()) {
      clearTimers();
      rotatingWord.classList.remove("is-changing");
      return;
    }
    scheduleNext();
  }

  function stop() {
    running = false;
    clearTimers();
    rotatingWord.classList.remove("is-changing");
  }

  function handleVisibility() {
    if (document.hidden) stop();
    else start();
  }

  function handlePreferences() {
    if (shouldReduceMotion()) stop();
    else start();
  }

  document.addEventListener("visibilitychange", handleVisibility);
  window.addEventListener("ooc:preferenceschange", handlePreferences);
  if (typeof motionQuery.addEventListener === "function") motionQuery.addEventListener("change", handlePreferences);
  else motionQuery.addListener?.(handlePreferences);

  window.addEventListener("pagehide", () => {
    disposed = true;
    stop();
    document.removeEventListener("visibilitychange", handleVisibility);
    window.removeEventListener("ooc:preferenceschange", handlePreferences);
    motionQuery.removeEventListener?.("change", handlePreferences);
    motionQuery.removeListener?.(handlePreferences);
  }, { once: true });

  start();
})();