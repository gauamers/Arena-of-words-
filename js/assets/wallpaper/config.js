/* Viewport-adaptive comet budget and a short, overlapping burst. */
(() => {
"use strict";
window.OOCWallpaper=window.OOCWallpaper||{};
window.OOCWallpaper.config=Object.freeze({
desktopFps:60,mobileFps:40,idleFps:18,mobileIdleFps:14,
maxDpr:1.25,economyDpr:.88,desktopStars:112,mobileStars:72,adaptiveStars:30,
firstConstellationDelay:16000,constellationIntervalMin:9000,constellationIntervalMax:14000,
minComets:3,maxComets:50,cometAreaPerUnit:70000,cometBurstDuration:1200,
minCometDuration:2600,maxCometDuration:8400,maxTrailParticles:5,lowPowerWidth:420
});
})();