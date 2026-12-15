/* Lightweight visual environment configuration */
(() => {
  "use strict";
  window.OOCWallpaper = window.OOCWallpaper || {};
  window.OOCWallpaper.config = Object.freeze({
    desktopFps: 28,
    mobileFps: 20,
    idleFps: 14,
    mobileIdleFps: 10,
    maxDpr: 1.25,
    economyDpr: 0.88,
    desktopStars: 112,
    mobileStars: 72,
    adaptiveStars: 30,
    firstConstellationDelay: 16000,
    constellationIntervalMin: 34000,
    constellationIntervalMax: 46000,
    constellationDuration: 6800,
    groupStagger: 1550,
    minComets: 3,
    maxComets: 50,
    cometAreaPerUnit: 42000,
    cometStagger: 850,
    maxTrailParticles: 5,
    lowPowerWidth: 420
  });
})();