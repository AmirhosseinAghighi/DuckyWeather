"use strict";
window.weatherEffects?.createEffect({
  name: "snow",
  matches: current => [71, 73, 75, 77, 85, 86].includes(current.weather_code),
  createState: () => ({ flakes: Array.from({ length: 65 }, () => ({
    x: Math.random(), y: Math.random(), depth: Math.random(), phase: Math.random() * Math.PI * 2,
  })) }),
  draw(ctx, w, h, time, state) {
    for (const flake of state.flakes) {
      const x = (flake.x + Math.sin(time * .25 + flake.phase) * .025 + time * .003) % 1 * w;
      const y = (flake.y + time * (.012 + flake.depth * .022)) % 1 * h;
      const r = .6 + flake.depth * 2.4;
      if (flake.depth > .94) {
        const blur = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
        blur.addColorStop(0, "rgba(216,241,255,.2)");
        blur.addColorStop(1, "rgba(216,241,255,0)");
        ctx.fillStyle = blur;
        ctx.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
      } else if (flake.depth > .66) {
        ctx.strokeStyle = "rgba(232,249,255,.75)";
        ctx.lineWidth = .8;
        ctx.beginPath();
        for (let arm = 0; arm < 3; arm++) {
          const angle = arm * Math.PI / 3 + flake.phase + time * .05;
          ctx.moveTo(x - Math.cos(angle) * r, y - Math.sin(angle) * r);
          ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
        }
        ctx.stroke();
      } else {
        ctx.fillStyle = `rgba(221,244,255,${.2 + flake.depth * .5})`;
        ctx.beginPath();
        ctx.arc(x, y, r * .5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  },
});
