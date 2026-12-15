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

  const sections = {
    play: {
      eyebrow: "THE MAIN EXPERIENCE",
      title: "The arena is waiting.",
      copy: "The main experience will open here."
    },
    challenges: {
      eyebrow: "CHALLENGES",
      title: "A different kind of progress.",
      copy: "Discover challenges designed to make you think differently."
    },
    data: {
      eyebrow: "YOUR JOURNEY",
      title: "Your progress, in context.",
      copy: "Your personal progress and collected discoveries will live here."
    }
  };

  function openSection(id) {
    const section = sections[id];
    if (!section || !dialog || !title || !eyebrow || !copy) return;

    eyebrow.textContent = section.eyebrow;
    title.textContent = section.title;
    copy.textContent = section.copy;

    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
  }

  function closeWindow() {
    if (!dialog) return;
    if (typeof dialog.close === "function" && dialog.open) {
      dialog.close();
    } else {
      dialog.removeAttribute("open");
      navigation?.querySelector("[data-navigation]")?.focus();
    }
  }

  navigation?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-navigation]");
    if (!button || !navigation.contains(button)) return;
    openSection(button.dataset.navigation);
  });

  closeButton?.addEventListener("click", closeWindow);

  dialog?.addEventListener("click", (event) => {
    if (event.target === dialog) closeWindow();
  });

  dialog?.addEventListener("close", () => {
    const activeId = dialog.returnValue;
    if (activeId && sections[activeId]) {
      navigation?.querySelector(
        '[data-navigation="' + activeId + '"]'
      )?.focus();
    }
  });

  if (rotatingWord) {
    const phrases = [
      "BREAK IT DOWN",
      "PICK IT UP",
      "TURN IT AROUND",
      "WORK IT OUT",
      "TAKE IT IN"
    ];

    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let phraseIndex = 0;
    let timer = 0;
    let swapTimer = 0;
    let running = false;

    function clearTimers() {
      window.clearTimeout(timer);
      window.clearTimeout(swapTimer);
      timer = 0;
      swapTimer = 0;
    }

    function scheduleNext() {
      clearTimers();
      if (!running || document.hidden || motionPreference.matches) return;
      timer = window.setTimeout(changePhrase, 3000);
    }

    function changePhrase() {
      if (!running || document.hidden || motionPreference.matches) return;

      rotatingWord.classList.add("is-changing");
      swapTimer = window.setTimeout(() => {
        phraseIndex = (phraseIndex + 1) % phrases.length;
        rotatingWord.textContent = phrases[phraseIndex];
        rotatingWord.classList.remove("is-changing");
        scheduleNext();
      }, 180);
    }

    function start() {
      running = true;
      if (motionPreference.matches) {
        rotatingWord.textContent = phrases[phraseIndex];
        clearTimers();
        return;
      }
      scheduleNext();
    }

    function stop() {
      running = false;
      clearTimers();
      rotatingWord.classList.remove("is-changing");
    }

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stop();
      else start();
    });

    const handleMotionChange = () => {
      if (motionPreference.matches) stop();
      else start();
    };
    if (typeof motionPreference.addEventListener === "function") {
      motionPreference.addEventListener("change", handleMotionChange);
    } else {
      motionPreference.addListener?.(handleMotionChange);
    }

    start();
  }
})();