
export function playConstellationRain(
  canvas,
  {
    count = 40,
    duration = 7600
  } = {}
) {
  if (!canvas) {
    return Promise.resolve(false);
  }

  const context = canvas.getContext("2d");

  if (!context) {
    return Promise.resolve(false);
  }

  const particles = [];
  const schedule = [];

  let animationFrame = 0;
  let lastFrame = 0;
  let previousTime = 0;
  let nextParticle = 0;
  let completed = false;

  const width = window.innerWidth;
  const height = window.innerHeight;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);

  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);

  context.setTransform(
    pixelRatio, 0,
    0, pixelRatio,
    0, 0
  );

  const spawnWindow = duration * 0.62;

  for (let i = 0; i < count; i++) {
    schedule.push(Math.random() * spawnWindow);
  }

  schedule.sort((a, b) => a - b);

  function createParticle() {
    const fallTime = 1900 + Math.random() * 900;

    particles.push({
      x: Math.random() * width,
      y: -30 - Math.random() * 100,

      vx: (Math.random() - 0.5) * 3.2,
      vy: height / fallTime,

      size: 1.4 + Math.random() * 2.3,
      life: 0,
      maxLife: fallTime,

      rotation: Math.random() * Math.PI,
      rotationSpeed: (Math.random() - 0.5) * 0.08,

      hue: Math.random() > 0.76 ? "gold" : "violet"
    });
  }

  function drawStar(x, y, size, rotation, alpha, hue) {
    context.save();

    context.translate(x, y);
    context.rotate(rotation);

    context.globalAlpha = alpha;

    context.shadowBlur = 13;

    context.shadowColor = hue === "gold"
      ? "rgba(255, 218, 159, 0.95)"
      : "rgba(204, 166, 255, 0.95)";

    context.fillStyle = hue === "gold"
      ? "rgba(255, 230, 190, 0.96)"
      : "rgba(231, 213, 255, 0.96)";

    context.beginPath();

    context.moveTo(0, -size * 1.8);
    context.lineTo(size * 0.45, -size * 0.45);
    context.lineTo(size * 1.8, 0);
    context.lineTo(size * 0.45, size * 0.45);
    context.lineTo(0, size * 1.8);
    context.lineTo(-size * 0.45, size * 0.45);
    context.lineTo(-size * 1.8, 0);
    context.lineTo(-size * 0.45, -size * 0.45);

    context.closePath();
    context.fill();

    context.restore();
  }

  function drawParticle(particle) {
    const tailX = particle.x - particle.vx * 12;
    const tailY = particle.y - particle.vy * 12;

    const gradient = context.createLinearGradient(
      particle.x,
      particle.y,
      tailX,
      tailY
    );

    if (particle.hue === "gold") {
      gradient.addColorStop(0, "rgba(255, 228, 174, 0.95)");
      gradient.addColorStop(0.35, "rgba(236, 170, 115, 0.58)");
      gradient.addColorStop(1, "rgba(236, 170, 115, 0)");
    } else {
      gradient.addColorStop(0, "rgba(233, 215, 255, 0.95)");
      gradient.addColorStop(0.35, "rgba(176, 132, 255, 0.58)");
      gradient.addColorStop(1, "rgba(176, 132, 255, 0)");
    }

    context.save();

    context.globalAlpha = 0.82;
    context.strokeStyle = gradient;
    context.lineWidth = particle.size * 1.5;
    context.lineCap = "round";

    context.beginPath();
    context.moveTo(particle.x, particle.y);
    context.lineTo(tailX, tailY);
    context.stroke();

    context.restore();

    drawStar(
      particle.x,
      particle.y,
      particle.size,
      particle.rotation,
      0.75,
      particle.hue
    );
  }

  return new Promise((resolve) => {
    function finish() {
      if (completed) return;

      completed = true;

      cancelAnimationFrame(animationFrame);

      context.clearRect(0, 0, width, height);

      resolve(true);
    }

    function frame(now) {
      if (now - lastFrame < 25) {
        animationFrame = requestAnimationFrame(frame);
        return;
      }

      const delta = previousTime
        ? Math.min((now - previousTime) / 16.667, 2.5)
        : 1;

      lastFrame = now;
      previousTime = now;

      const elapsed = now - startTime;

      context.clearRect(0, 0, width, height);

      while (
        nextParticle < schedule.length &&
        elapsed >= schedule[nextParticle]
      ) {
        createParticle();
        nextParticle++;
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const particle = particles[i];

        particle.x += particle.vx * delta;
        particle.y += particle.vy * 16.667 * delta;

        particle.life += 16.667 * delta;
        particle.rotation += particle.rotationSpeed * delta;

        const fade = Math.min(
          1,
          (particle.maxLife - particle.life) / 350
        );

        drawParticle({
          ...particle,
          size: particle.size * Math.max(0.45, fade)
        });

        if (
          particle.life >= particle.maxLife ||
          particle.y > height + 50
        ) {
          particles.splice(i, 1);
        }
      }

      if (
        nextParticle >= schedule.length &&
        particles.length === 0
      ) {
        finish();
        return;
      }

      animationFrame = requestAnimationFrame(frame);
    }

    const startTime = performance.now();

    animationFrame = requestAnimationFrame(frame);
  });
}
