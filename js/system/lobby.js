/* =========================================================
   OUT OF CONTEXT — LOBBY CONTROLLER
   Stage 01: navigation windows only
========================================================= */

(() => {
  "use strict";

  const dialog = document.querySelector("#section-window");
  const title = document.querySelector("#window-title");
  const eyebrow = document.querySelector("#window-eyebrow");
  const copy = document.querySelector("#window-copy");

  if (!dialog || !title || !eyebrow || !copy) {
    console.warn("Out of context: lobby window elements are missing.");
    return;
  }

  const sections = {
    play: {
      eyebrow: "THE MAIN EXPERIENCE",
      title: "The arena is waiting.",
      copy: "The main game will live here. For now, this is the first outline of the experience."
    },

    challenges: {
      eyebrow: "CHALLENGES & ACHIEVEMENTS",
      title: "A world of possibilities.",
      copy: "Challenges, milestones and achievements will have their own space here when that part of the project begins."
    },

    data: {
      eyebrow: "YOUR JOURNEY",
      title: "Everything in context.",
      copy: "Your progress, activity and personal data will be organised in this area in a later stage."
    }
  };

  const closeButton = dialog.querySelector("[data-window-close]");
  const navigation = document.querySelector(".lobby-navigation");

  function openSection(sectionId) {
    const section = sections[sectionId];

    if (!section) return;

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
    if (typeof dialog.close === "function") {
      if (dialog.open) dialog.close();
    } else {
      dialog.removeAttribute("open");
    }
  }

  navigation?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-navigation]");

    if (!button || !navigation.contains(button)) return;

    dialog.dataset.lastSection = button.dataset.navigation;
    openSection(button.dataset.navigation);
  });

  closeButton?.addEventListener("click", closeWindow);

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      closeWindow();
    }
  });

  dialog.addEventListener("close", () => {
    const lastButton = navigation?.querySelector(
      '[data-navigation="' + dialog.dataset.lastSection + '"]'
    );

    lastButton?.focus();
  });

})();
