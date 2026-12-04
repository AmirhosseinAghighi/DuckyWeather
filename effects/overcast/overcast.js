"use strict";
window.weatherEffects?.createEffect({
  name: "overcast",
  matches: current => current.weather_code === 3,
  createState: () => ({ cloud: window.weatherEffects.vaporSprite("168,188,198") }),
  draw(ctx, w, h, time, state) {
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * .462, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = "rgba(125,156,174,.19)";
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = .38;
    for (let i = 0; i < 5; i++) {
      ctx.drawImage(state.cloud, ((i * .31 + time * .001) % 1.2 - .3) * w, (i * .17 - .1) * h, w * 1.1, h * .65);
    }
  },
});
