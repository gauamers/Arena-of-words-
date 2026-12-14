
let transitionActive = false;

export async function runUniversalBridge(
  bridge,
  switchFunction,
  {
    duration = 480
  } = {}
) {
  if (!bridge || transitionActive) {
    return false;
  }

  transitionActive = true;

  try {
    const fadeOut = bridge.animate(
      [
        { opacity: 0 },
        { opacity: 1 }
      ],
      {
        duration,
        easing: "ease-in-out",
        fill: "forwards"
      }
    );

    await fadeOut.finished;

    bridge.style.opacity = "1";
    fadeOut.cancel();

    if (typeof switchFunction === "function") {
      await switchFunction();
    }

    const fadeIn = bridge.animate(
      [
        { opacity: 1 },
        { opacity: 0 }
      ],
      {
        duration,
        easing: "ease-in-out",
        fill: "forwards"
      }
    );

    await fadeIn.finished;

    bridge.style.opacity = "0";
    fadeIn.cancel();

    return true;
  } catch (error) {
    bridge.style.opacity = "0";

    return false;
  } finally {
    transitionActive = false;
  }
}
