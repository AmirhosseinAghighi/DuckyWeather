"use strict";
window.weatherEffects?.createEffect({
  name: "clear-day",
  matches: current => [0, 1].includes(current.weather_code) && current.is_day === 1,
  animated: false,
  draw(ctx, w, h) {
    const light = ctx.createRadialGradient(w * .8, h * .12, 0, w * .8, h * .12, w * .37);
    light.addColorStop(0, "rgba(255,210,108,.38)");
    light.addColorStop(.35, "rgba(255,196,89,.13)");
    light.addColorStop(1, "rgba(255,196,89,0)");
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * .462, -1.35, -.35);
    ctx.strokeStyle = "rgba(255,218,132,.8)";
    ctx.lineWidth = Math.max(1, w * .003);
    ctx.shadowColor = "#f7bc59";
    ctx.shadowBlur = w * .035;
    ctx.stroke();
  },
});
