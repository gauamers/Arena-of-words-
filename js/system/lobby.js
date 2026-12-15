/* =========================================================
   OUT OF CONTEXT — LOBBY INTERACTIONS
   Full-page composition / rotating phrase / section windows
========================================================= */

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
      copy: "The main game will live here. This space will become available when the game experience is ready."
    },
    challenges: {
      eyebrow: "CHALLENGES",
      title: "A different kind of progress.",
      copy: "Challenges and achievements will have their own space in a later stage of development."
    },
    data: {
      eyebrow: "YOUR JOURNEY",
      title: "Everything in context.",
      copy: "Your progress and personal data will be organised here in a future update."
    }
  };

  function openSection(sectionId, trigger) {
    const section = sections[sectionId];

    if (!section || !dialog || !title || !eyebrow || !copy) return;

    eyebrow.textContent = section.eyebrow;
    title.textContent = section.title;
    copy.textContent = section.copy;
    dialog.dataset.lastSection = sectionId;

    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }

    if (trigger) dialog.dataset.lastTrigger = sectionId;
  }

  function closeWindow() {
    if (!dialog) return;

    if (typeof dialog.close === "function") {
      if (dialog.open) dialog.close();
    } else {
      dialog.removeAttribute("open");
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
    const lastSection = dialog.dataset.lastSection;
    const trigger = navigation?.querySelector(
      '[data-navigation="' + lastSection + '"]'
    );
    trigger?.focus();
  });

  if (rotatingWord) {
    const phrases = [
      "BREAK IT DOWN",
      "PICK IT UP",
      "TURN IT AROUND",
      "WORK IT OUT",
      "TAKE IT IN"
    ];

    let phraseIndex = 0;
    let rotationTimer = null;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    function showNextPhrase() {
      phraseIndex = (phraseIndex + 1) % phrases.length;

      if (reducedMotion.matches) {
        rotatingWord.textContent = phrases[phraseIndex];
        return;
      }

      rotatingWord.classList.add("is-leaving");

      window.setTimeout(() => {
        rotatingWord.textContent = phrases[phraseIndex];
        rotatingWord.classList.remove("is-leaving");

        rotatingWord.style.animation = "none";
        void rotatingWord.offsetWidth;
        rotatingWord.style.animation = "";
      }, 260);
    }

    function startRotation() {
      if (rotationTimer || reducedMotion.matches) return;
      rotationTimer = window.setInterval(showNextPhrase, 2800);
    }

    function stopRotation() {
      if (!rotationTimer) return;
      window.clearInterval(rotationTimer);
      rotationTimer = null;
    }

    startRotation();

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        stopRotation();
      } else {
        startRotation();
      }
    });

    reducedMotion.addEventListener?.("change", () => {
      if (reducedMotion.matches) {
        stopRotation();
      } else {
        startRotation();
      }
    });
  }
})();
