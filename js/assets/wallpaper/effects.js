
export function createAmbientEffects() {
  const container = document.getElementById("wallpaper-particles");

  if (!container) return;

  const particleCount = window.matchMedia("(max-width: 700px)").matches
    ? 12
    : 24;

  const fragment = document.createDocumentFragment();

  for (let i = 0; i < particleCount; i++) {
    const particle = document.createElement("span");

    particle.className = "wallpaper-particle";
    particle.style.left = `${Math.random() * 100}%`;
    particle.style.top = `${Math.random() * 100}%`;
    particle.style.setProperty(
      "--duration",
      `${8 + Math.random() * 12}s`
    );
    particle.style.animationDelay = `${Math.random() * -15}s`;

    fragment.appendChild(particle);
  }

  container.replaceChildren(fragment);
}

