"use strict";
window.weatherEffects?.createEffect({
  name: "thunderstorm",
  matches: current => [95, 96, 99].includes(current.weather_code),
  createState: () => ({
    interval: 8 + Math.random() * 6,
    points: Array.from({ length: 12 }, (_, i) => ({ x: .95 - i * .014 + (Math.random() - .5) * .025, y: .045 + i * .009 + (Math.random() - .5) * .018 })),
  }),
  draw(ctx, w, h, time, state) {
    const phase = time % state.interval;
    // One soft, local flash. No repeated strobes or whole-screen flashes.
    if (phase < .8 || phase > 1.7) return;
    const alpha = Math.sin((phase - .8) / .9 * Math.PI) * .85;
    const halo = ctx.createRadialGradient(w * .87, h * .09, 0, w * .87, h * .09, w * .16);
    halo.addColorStop(0, `rgba(131,158,255,${alpha * .2})`);
    halo.addColorStop(1, "rgba(131,158,255,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = `rgba(170,195,255,${alpha})`;
    ctx.shadowColor = "#819dff";
    ctx.shadowBlur = 12;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    state.points.forEach((point, i) => i ? ctx.lineTo(point.x * w, point.y * h) : ctx.moveTo(point.x * w, point.y * h));
    const fork = state.points[6];
    ctx.moveTo(fork.x * w, fork.y * h);
    ctx.lineTo((fork.x - .015) * w, (fork.y + .04) * h);
    ctx.lineTo((fork.x - .009) * w, (fork.y + .05) * h);
    ctx.stroke();
  },
});
