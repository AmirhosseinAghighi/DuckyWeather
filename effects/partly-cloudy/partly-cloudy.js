"use strict";

function partlyCloudyPatch() {
  const sprite = document.createElement("canvas");
  sprite.width = 384;
  sprite.height = 192;
  const ctx = sprite.getContext("2d");
  // Soft, overlapping lobes give each cloud a distinct silhouette and clear gaps.
  const lobes = [[72, 115, 38], [113, 91, 45], [164, 80, 57],
    [213, 91, 50], [260, 108, 43], [300, 120, 31], [183, 120, 49]];
  for (const [x, y, radius] of lobes) {
    const r = radius * (.9 + Math.random() * .2);
    const light = ctx.createRadialGradient(x - r * .15, y - r * .2, r * .12, x, y, r);
    light.addColorStop(0, "rgba(246,251,255,.85)");
    light.addColorStop(.55, "rgba(233,243,250,.65)");
    light.addColorStop(1, "rgba(211,231,244,0)");
    ctx.fillStyle = light;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.globalCompositeOperation = "source-atop";
  const shade = ctx.createLinearGradient(0, 60, 0, 165);
  shade.addColorStop(0, "rgba(255,255,255,.1)");
  shade.addColorStop(1, "rgba(40,70,93,.35)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 384, 192);
  return sprite;
}

window.weatherEffects?.createEffect({
  name: "partly-cloudy",
  matches: current => current.weather_code === 2,
  createState: () => ({
    clouds: Array.from({ length: 3 }, partlyCloudyPatch),
    shadow: window.weatherEffects.vaporSprite("8,25,40"),
  }),
  draw(ctx, w, h, time, state) {
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * .462, 0, Math.PI * 2);
    ctx.clip();
    const patches = [[.05, .15, .6], [.46, .32, .5], [.17, .57, .43]];
    patches.forEach(([left, top, size], index) => {
      const drift = Math.sin(time * .055 + index) * w * .035;
      const x = left * w + drift;
      const y = top * h;
      ctx.globalAlpha = .45;
      ctx.drawImage(state.shadow, x + w * .012, y + h * .025, w * size, h * size * .5);
      ctx.globalAlpha = .8;
      ctx.drawImage(state.clouds[index], x, y, w * size, h * size * .5);
    });
  },
});
