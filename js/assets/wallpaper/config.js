/* Adaptive comet budget, trajectory and launch spacing. */
(() => {
"use strict";
window.OOCWallpaper=window.OOCWallpaper||{};
window.OOCWallpaper.config=Object.freeze({
desktopFps:60,mobileFps:40,idleFps:18,mobileIdleFps:14,
maxDpr:1.25,economyDpr:.88,desktopStars:112,mobileStars:72,adaptiveStars:30,
firstConstellationDelay:16000,constellationIntervalMin:9000,constellationIntervalMax:14000,
minComets:2,maxComets:12,cometAreaPerUnit:150000,
minCometGap:420,maxCometGap:1050,cometLaneCoverage:.68,cometLaneJitter:.12,
portraitAngleMin:62,portraitAngleMax:70,squareAngleMin:46,squareAngleMax:56,landscapeAngleMin:28,landscapeAngleMax:42,
minCometDuration:2200,maxCometDuration:5200,cometSpeedMin:340,cometSpeedMax:620,
maxTrailParticles:5,lowPowerWidth:420
});
})();
