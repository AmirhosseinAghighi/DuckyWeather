"use strict";
window.weatherEffects?.createEffect({
  name: "fog",
  matches: current => [45, 48].includes(current.weather_code),
  createState: () => ({ mist: window.weatherEffects.vaporSprite("133,184,215") }),
  draw(ctx, w, h, time, state) {
    const veil = ctx.createLinearGradient(0, h * .4, 0, h);
    veil.addColorStop(0, "rgba(126,176,205,0)");
    veil.addColorStop(.8, "rgba(126,176,205,.19)");
    veil.addColorStop(1, "rgba(126,176,205,0)");
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 5; i++) {
      const drift = Math.sin(time * .07 + i) * w * .08;
      ctx.globalAlpha = .6;
      ctx.drawImage(state.mist, -w * .35 + drift + i % 2 * w * .15, h * (.48 + i * .055), w * 1.7, h * .32);
    }
  },
});
