"use strict";
window.weatherEffects?.createEffect({
  name: "wind",
  // Open-Meteo wind values are requested in km/h.
  matches: current => current.wind_speed_10m >= 25 || current.wind_gusts_10m >= 40,
  draw(ctx, w, h, time) {
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.moveTo(w / 2 + w * .467, h / 2);
    ctx.arc(w / 2, h / 2, w * .467, 0, Math.PI * 2);
    ctx.clip("evenodd");
    for (let i = 0; i < 6; i++) {
      const phase = (time * .06 + i * .19) % 1;
      const topLeft = i % 2 === 0;
      const start = (topLeft ? 3.05 : .05) + phase * .35;
      const radius = w * (.49 + Math.floor(i / 2) * .027);
      const light = ctx.createLinearGradient(0, h, w, 0);
      light.addColorStop(0, "rgba(122,215,250,0)");
      light.addColorStop(.5, "rgba(122,215,250,.7)");
      light.addColorStop(1, "rgba(122,215,250,.15)");
      ctx.strokeStyle = light;
      ctx.globalAlpha = Math.sin(phase * Math.PI);
      ctx.lineWidth = i < 2 ? 1.6 : .8;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, radius, start, start + 1.15);
      ctx.stroke();
    }
  },
});
