
let transitionRunning = false;

export function runWallpaperTransition({
  onSwitch,
  duration = 650
} = {}) {
  const bridge = document.getElementById("wallpaper-bridge");

  if (!bridge || transitionRunning) return Promise.resolve(false);

  transitionRunning = true;

  return new Promise((resolve) => {
    bridge.animate(
      [
        { opacity: 0 },
        { opacity: 1 }
      ],
      {
        duration,
        easing: "ease-in-out",
        fill: "forwards"
      }
    ).finished
      .then(() => {
        if (typeof onSwitch === "function") {
          onSwitch();
        }

        return bridge.animate(
          [
            { opacity: 1 },
            { opacity: 0 }
          ],
          {
            duration,
            easing: "ease-in-out",
            fill: "forwards"
          }
        ).finished;
      })
      .then(() => {
        transitionRunning = false;
        resolve(true);
      })
      .catch(() => {
        transitionRunning = false;
        resolve(false);
      });
  });
}

