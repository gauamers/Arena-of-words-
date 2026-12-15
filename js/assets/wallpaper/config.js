/* Visual environment configuration */
(() => {
  "use strict";
  window.OOCWallpaper = window.OOCWallpaper || {};
  window.OOCWallpaper.config = Object.freeze({
    targetFps: 40,
    maxDpr: 1.5,
    desktopStars: 76,
    mobileStars: 38,
    reducedStars: 0,
    firstConstellationDelay: 16000,
    constellationIntervalMin: 30000,
    constellationIntervalMax: 42000,
    constellationDuration: 7200,
    groupStagger: 1050,
    maxConstellations: 3,
    maxTrailParticles: 72,
    glowScale: 1,
    lowPowerWidth: 420
  });
})();