"use strict";

// A local glass surface: impacts bead up in place; only heavy drops begin to run.
window.rainGlass = (() => {
  const globe = document.getElementById("globe");
  const pane = globe.parentElement;
  const canvas = document.createElement("canvas");
  canvas.className = "rain-glass";
  canvas.setAttribute("aria-hidden", "true");
  canvas.hidden = true;
  pane.append(canvas);
  const context = canvas.getContext("2d");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0;
  let height = 0;
  let ratio = 1;
  let drops = [];
  let trails = [];
  let active = false;
  let inView = true;
  let intensity = .6;
  let animation = 0;
  let lastTime = 0;
  let spawnBudget = 0;

  function resize() {
    const previousWidth = width;
    const previousHeight = height;
    width = pane.clientWidth;
    height = pane.clientHeight;
    ratio = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (previousWidth && previousHeight) {
      for (const drop of drops) {
        drop.x *= width / previousWidth;
        drop.y *= height / previousHeight;
      }
    }
    trails = [];
    if (active) paint();
  }

  function bead(x, y, radius, age = 0) {
    return { x, y, radius, age, life: 18 + Math.random() * 32,
      slideAt: 3 + Math.random() * 12, velocity: 0, wobble: Math.random() * Math.PI * 2 };
  }

  function impact() {
    const x = 12 + Math.random() * Math.max(1, width - 24);
    const y = 12 + Math.random() * Math.max(1, height - 24);
    const radius = Math.random() < .1 ? 4.5 + Math.random() * 3 : 1.2 + Math.random() ** 2 * 3.2;
    drops.push(bead(x, y, radius));
    if (radius > 4) {
      // An impact leaves a few tiny satellites beside the main bead.
      for (let i = 0; i < 3; i++) {
        const angle = Math.random() * Math.PI * 2;
        const distance = radius * (1.5 + Math.random() * 2);
        drops.push(bead(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance, .6 + Math.random()));
      }
    }
  }

  function update(dt) {
    spawnBudget += dt * (3 + intensity * 7) * Math.min(1, width * height / 350000);
    while (spawnBudget >= 1 && drops.length < 160) {
      impact();
      spawnBudget--;
    }
    spawnBudget = Math.min(spawnBudget, 1);
    for (const drop of drops) {
      drop.age += dt;
      if (drop.radius > 4.8 && drop.age > drop.slideAt) {
        const previousX = drop.x;
        const previousY = drop.y;
        drop.velocity = Math.min(65, drop.velocity + dt * drop.radius * 2);
        drop.y += drop.velocity * dt;
        drop.x += Math.sin(drop.y * .035 + drop.wobble) * dt * 3;
        trails.push({ x: previousX, y: previousY, endX: drop.x, endY: drop.y, radius: drop.radius * .35, age: 0 });
      }
    }
    // Surface tension merges touching beads, conserving their approximate area.
    for (let i = 0; i < drops.length; i++) {
      const a = drops[i];
      if (a.dead) continue;
      for (let j = i + 1; j < drops.length; j++) {
        const b = drops[j];
        if (b.dead || Math.abs(a.x - b.x) > a.radius + b.radius || Math.abs(a.y - b.y) > a.radius + b.radius) continue;
        if (Math.hypot(a.x - b.x, a.y - b.y) < (a.radius + b.radius) * .7) {
          const area = a.radius ** 2 + b.radius ** 2;
          a.x = (a.x * a.radius ** 2 + b.x * b.radius ** 2) / area;
          a.y = (a.y * a.radius ** 2 + b.y * b.radius ** 2) / area;
          a.radius = Math.min(12, Math.sqrt(area));
          a.life = Math.max(a.life, b.life);
          b.dead = true;
        }
      }
    }
    drops = drops.filter(drop => !drop.dead && drop.age < drop.life && drop.y < height + drop.radius);
    trails.forEach(trail => { trail.age += dt; });
    trails = trails.filter(trail => trail.age < 2.5).slice(-240);
  }

  function drawBead(drop) {
    const { x, y, radius: r } = drop;
    const settling = Math.min(1, drop.age / .14);
    const opacity = Math.min(1, (drop.life - drop.age) / 2);
    const ry = r * (drop.velocity ? 1.25 : .83 + .17 * settling);
    context.save();
    context.globalAlpha = opacity * settling;
    context.beginPath();
    context.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
    context.fillStyle = "rgba(0, 9, 18, .32)";
    context.fill();
    context.save();
    context.clip();
    if (!reducedMotion.matches) {
      // Magnification and an offset make the bead act as a small water lens.
      const sourceScale = globe.width / width;
      const sampleRadius = r * .7;
      const sx = Math.max(0, Math.min(globe.width - sampleRadius * 2 * sourceScale, (x - sampleRadius - r * .15) * sourceScale));
      const sy = Math.max(0, Math.min(globe.height - sampleRadius * 2 * sourceScale, (y - sampleRadius + r * .28) * sourceScale));
      context.drawImage(globe, sx, sy, sampleRadius * 2 * sourceScale, sampleRadius * 2 * sourceScale, x - r, y - ry, r * 2, ry * 2);
    }
    const glass = context.createRadialGradient(x - r * .28, y - ry * .3, r * .1, x, y, r * 1.15);
    glass.addColorStop(0, "rgba(199,235,255,.04)");
    glass.addColorStop(.64, "rgba(4,19,31,.08)");
    glass.addColorStop(.87, "rgba(1,10,18,.42)");
    glass.addColorStop(1, "rgba(171,222,245,.36)");
    context.fillStyle = glass;
    context.fillRect(x - r, y - ry, r * 2, ry * 2);
    context.restore();
    context.beginPath();
    context.ellipse(x - r * .12, y - ry * .13, r * .74, ry * .7, -.25, Math.PI * 1.05, Math.PI * 1.58);
    context.strokeStyle = "rgba(225,246,255,.65)";
    context.lineWidth = Math.max(.5, r * .12);
    context.stroke();
    context.beginPath();
    context.ellipse(x + r * .1, y + ry * .28, r * .55, ry * .46, 0, .15, Math.PI * .85);
    context.strokeStyle = "rgba(168,219,242,.3)";
    context.lineWidth = Math.max(.5, r * .1);
    context.stroke();
    context.restore();
  }

  function paint() {
    context.clearRect(0, 0, width, height);
    context.lineCap = "round";
    for (const trail of trails) {
      context.beginPath();
      context.moveTo(trail.x, trail.y);
      context.lineTo(trail.endX, trail.endY);
      context.lineWidth = trail.radius;
      context.strokeStyle = `rgba(170,216,236,${.07 * (1 - trail.age / 2.5)})`;
      context.stroke();
    }
    drops.forEach(drawBead);
  }

  function tick(now) {
    animation = requestAnimationFrame(tick);
    if (!lastTime) lastTime = now;
    if (now - lastTime < 1000 / 30) return;
    const dt = Math.min((now - lastTime) / 1000, .08);
    lastTime = now;
    update(dt);
    paint();
  }

  function reconcile() {
    cancelAnimationFrame(animation);
    animation = 0;
    lastTime = 0;
    if (!active || document.hidden || !inView) return;
    paint();
    if (!reducedMotion.matches) animation = requestAnimationFrame(tick);
  }

  function clear() {
    active = false;
    cancelAnimationFrame(animation);
    animation = 0;
    drops = [];
    trails = [];
    spawnBudget = 0;
    canvas.classList.remove("is-active");
    canvas.hidden = true;
    context.clearRect(0, 0, width, height);
  }

  function setWeather(current) {
    clear();
    const rainCodes = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82];
    const rainyStorm = [95, 96, 99].includes(current.weather_code) && current.precipitation > 0;
    if (!rainCodes.includes(current.weather_code) && !rainyStorm) return;
    active = true;
    intensity = [55, 65, 67, 82, 95, 96, 99].includes(current.weather_code) ? 1 : .5;
    canvas.hidden = false;
    resize();
    const count = Math.min(65, Math.round(width * height / 8000));
    for (let i = 0; i < count; i++) {
      impact();
    }
    drops.forEach(drop => { drop.age = 1; });
    void canvas.offsetWidth;
    canvas.classList.add("is-active");
    reconcile();
  }

  new ResizeObserver(resize).observe(pane);
  new IntersectionObserver(entries => {
    inView = entries[0].isIntersecting;
    reconcile();
  }).observe(pane);
  document.addEventListener("visibilitychange", reconcile);
  reducedMotion.addEventListener("change", reconcile);
  return { setWeather, clear };
})();

window.weatherEffects?.register("rain", window.rainGlass);
