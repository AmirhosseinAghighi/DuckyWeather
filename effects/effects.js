"use strict";

window.weatherEffects = (() => {
  const effects = new Map();
  const pane = document.getElementById("globe").parentElement;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  function vaporSprite(color = "160,191,207") {
    const sprite = document.createElement("canvas");
    sprite.width = 384;
    sprite.height = 192;
    const ctx = sprite.getContext("2d");
    for (let i = 0; i < 32; i++) {
      const x = 80 + Math.random() * 224;
      const y = 58 + Math.random() * 76;
      const r = 25 + Math.random() * 50;
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, `rgba(${color},.13)`);
      gradient.addColorStop(1, `rgba(${color},0)`);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 384, 192);
    }
    return sprite;
  }

  function createEffect({ name, matches, draw, createState = () => ({}), animated = true }) {
    const canvas = document.createElement("canvas");
    canvas.className = `weather-effect effect-${name}`;
    canvas.setAttribute("aria-hidden", "true");
    canvas.hidden = true;
    pane.append(canvas);
    const ctx = canvas.getContext("2d");
    let width = 0, height = 0, frame = 0, lastTime = 0, elapsed = 0;
    let active = false, inView = true, hideTimer;
    let state, current;

    function paint() {
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      draw(ctx, width, height, reducedMotion.matches ? 0 : elapsed, state, current);
      ctx.restore();
    }
    function resize() {
      width = pane.clientWidth;
      height = pane.clientHeight;
      const ratio = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (active) paint();
    }
    function tick(now) {
      frame = requestAnimationFrame(tick);
      if (!lastTime) lastTime = now;
      if (now - lastTime < 1000 / 30) return;
      elapsed += Math.min((now - lastTime) / 1000, .1);
      lastTime = now;
      paint();
    }
    function reconcile() {
      cancelAnimationFrame(frame);
      frame = 0;
      lastTime = 0;
      if (!active || !inView || document.hidden) return;
      paint();
      if (animated && !reducedMotion.matches) frame = requestAnimationFrame(tick);
    }
    function clear() {
      active = false;
      cancelAnimationFrame(frame);
      clearTimeout(hideTimer);
      canvas.classList.remove("is-active");
      hideTimer = setTimeout(() => {
        canvas.hidden = true;
        ctx.clearRect(0, 0, width, height);
      }, reducedMotion.matches ? 0 : 650);
    }
    function setWeather(weather) {
      if (!matches(weather)) { clear(); return; }
      clearTimeout(hideTimer);
      cancelAnimationFrame(frame);
      current = weather;
      state = createState(weather);
      elapsed = 0;
      active = true;
      canvas.hidden = false;
      resize();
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
    const effect = { setWeather, clear };
    effects.set(name, effect);
    return effect;
  }

  return {
    createEffect, vaporSprite,
    register(name, effect) { effects.set(name, effect); },
    setWeather(current) { effects.forEach(effect => effect.setWeather(current)); },
    clear() { effects.forEach(effect => effect.clear()); },
  };
})();
