/* Local session clock and ten-entry activity log */
(() => {
  "use strict";
  const STORAGE_KEY = "ooc.profile.v1";
  const MAX_EVENTS = 10;
  const sessionNode = document.querySelector("[data-session-time]");
  const activityNode = document.querySelector("[data-activity-list]");
  const countNode = document.querySelector("[data-activity-count]");
  if (!sessionNode || !activityNode || !countNode) return;

  const sessionStartedAt = performance.now();
  let events = [];
  let timer = 0;
  let disposed = false;

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    if (saved && Array.isArray(saved.events)) {
      events = saved.events
        .filter(item => item && typeof item.label === "string" && Number.isFinite(item.at))
        .slice(0, MAX_EVENTS);
    }
  } catch (error) {
    // The live clock and current activity remain available without storage.
  }

  const formatDuration = milliseconds => {
    const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return [hours, minutes, seconds]
      .map(value => String(value).padStart(2, "0"))
      .join(":");
  };

  const relativeTime = timestamp => {
    const elapsed = Math.max(0, Date.now() - timestamp);
    if (elapsed < 60000) return "NOW";
    if (elapsed < 3600000) return Math.floor(elapsed / 60000) + "M AGO";
    if (elapsed < 86400000) return Math.floor(elapsed / 3600000) + "H AGO";
    return Math.floor(elapsed / 86400000) + "D AGO";
  };

  function createEntry(item, animate = false) {
    const entry = document.createElement("li");
    entry.className = "activity-item";
    if (animate) entry.classList.add("is-entering");

    const marker = document.createElement("span");
    marker.className = "activity-item__marker";
    marker.setAttribute("aria-hidden", "true");

    const label = document.createElement("span");
    label.className = "activity-item__label";
    label.textContent = item.label;

    const time = document.createElement("time");
    time.textContent = relativeTime(item.at);
    time.dateTime = new Date(item.at).toISOString();

    entry.append(marker, label, time);
    return entry;
  }

  function updateCount() {
    const visibleCount = Math.min(events.length, MAX_EVENTS);
    countNode.textContent = String(visibleCount).padStart(2, "0") + " / 10";
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        events: events.slice(0, MAX_EVENTS)
      }));
    } catch (error) {
      // Storage limits must never interrupt the session.
    }
  }

  function removeOldestWithMotion(entry) {
    if (!entry || entry.dataset.removing === "true") return;
    entry.dataset.removing = "true";
    entry.classList.add("is-leaving");
    const remove = () => entry.remove();
    entry.addEventListener("animationend", remove, { once: true });
    window.setTimeout(remove, 420);
  }

  function record(label) {
    if (disposed || typeof label !== "string") return false;
    const cleanLabel = label.trim().replace(/\s+/g, " ").slice(0, 72);
    if (!cleanLabel) return false;

    const item = { label: cleanLabel, at: Date.now() };
    events.unshift(item);
    events = events.slice(0, MAX_EVENTS);

    activityNode.prepend(createEntry(item, true));
    while (activityNode.children.length > MAX_EVENTS) {
      removeOldestWithMotion(activityNode.lastElementChild);
    }

    updateCount();
    persist();
    return true;
  }

  function renderSavedEvents() {
    activityNode.replaceChildren();
    for (const item of events) {
      activityNode.append(createEntry(item));
    }
    updateCount();
  }

  function updateClock() {
    if (disposed) return;
    sessionNode.textContent = formatDuration(performance.now() - sessionStartedAt);
  }

  function onActivity(event) {
    const label = event.detail?.label;
    if (typeof label === "string") record(label);
  }

  if (events.length === 0) {
    events = [{ label: "Session started", at: Date.now() }];
    persist();
  }
  renderSavedEvents();
  updateClock();
  timer = window.setInterval(updateClock, 1000);

  window.addEventListener("ooc:activity", onActivity);
  window.OutOfContextActivity = Object.freeze({ record });

  window.addEventListener("pagehide", () => {
    if (disposed) return;
    disposed = true;
    window.clearInterval(timer);
    window.removeEventListener("ooc:activity", onActivity);
    persist();
  }, { once: true });
})();