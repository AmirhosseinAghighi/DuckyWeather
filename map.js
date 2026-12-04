"use strict";

/* Own the globe's rendering, geographic selection, and direct-manipulation state. */
function createMap(canvas, countries) {
  const scene = canvas.getContext("2d");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const rad = Math.PI / 180;
  const fullTurn = 2 * Math.PI;
  const overview = { longitude: 16 * rad, latitude: 16 * rad, zoom: 1 };
  const ocean = "#075c82";
  const gold = "#ffda78";
  const land = ["#8eb17c", "#83a775", "#99b980", "#88ac76", "#9cba84", "#8aaf7b"];
  let camera = { ...overview };
  let animation = 0;
  let selected = null;
  let selectedCity = null;

  // Paint an equirectangular texture once. Update only the selected outline on change.
  const texture = document.createElement("canvas");
  texture.width = 2048;
  texture.height = 1024;
  const textureContext = texture.getContext("2d", { willReadFrequently: true });
  const mapWidth = texture.width;
  const mapHeight = texture.height;
  const mapPixels = mapWidth * mapHeight;
  const mapContext = document.createElement("canvas").getContext("2d");
  mapContext.canvas.width = mapWidth;
  mapContext.canvas.height = mapHeight;
  let pixels;
  let frame;
  let samples;

  /* Convert geographic polygon rings into paths on the flat map texture. */
  function traceCountry(context, country) {
    context.beginPath();
    for (const ring of country.rings) {
      for (let i = 0; i < ring.length; i += 2) {
        const x = ((ring[i] + 180) * mapWidth) / 360;
        const y = ((90 - ring[i + 1]) * mapHeight) / 180;
        if (i === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.closePath();
    }
  }

  mapContext.fillStyle = ocean;
  mapContext.fillRect(0, 0, mapWidth, mapHeight);
  for (const country of countries) {
    /* Treat a country as small only when every ring stays near its center. */
    country.small = country.rings.every((ring) =>
      ring.every(
        /* Compare longitude and latitude against their corresponding center coordinates. */
        (coordinate, i) =>
          Math.abs(
            coordinate - (i % 2 === 0 ? country.longitude : country.latitude),
          ) < 1,
      ),
    );
    traceCountry(mapContext, country);
    mapContext.fillStyle = land[country.color];
    mapContext.fill("evenodd");
  }
  mapContext.strokeStyle = "#274c51";
  mapContext.lineWidth = 0.75;
  for (const country of countries) {
    traceCountry(mapContext, country);
    mapContext.stroke();
  }

  /* Rebuild the selected outline over the reusable base map and refresh sampled pixels. */
  function updateTexture(country) {
    textureContext.drawImage(mapContext.canvas, 0, 0);
    if (country) {
      traceCountry(textureContext, country);
      textureContext.fillStyle = gold;
      textureContext.strokeStyle = "#523d1c";
      textureContext.lineWidth = 1.6;
      textureContext.stroke();
      textureContext.fill("evenodd");
    }
    pixels = textureContext.getImageData(0, 0, mapWidth, mapHeight).data;
  }

  /* Recompute projection samples only when the raster size changes, with a rendering-cost cap. */
  function resize() {
    const size = Math.min(
      900,
      Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio)),
    );
    if (frame && canvas.width === size) return;
    canvas.width = canvas.height = size;
    frame = scene.createImageData(size, size);
    samples = {
      x: new Float32Array(size),
      y: new Float32Array(size),
      z: new Float32Array(size * size),
      first: new Uint16Array(size),
      last: new Uint16Array(size),
    };
    const radius = size * 0.462;
    for (let i = 0; i < size; i++) {
      samples.x[i] = (i + 0.5 - size / 2) / radius;
      samples.y[i] = -samples.x[i];
    }
    for (let row = 0; row < size; row++) {
      const y = samples.y[row];
      if (Math.abs(y) > 1) {
        samples.first[row] = 1;
        samples.last[row] = 0;
        continue;
      }
      const halfWidth = radius * Math.sqrt(Math.max(0, 1 - y * y));
      const first = Math.ceil(size / 2 - halfWidth - 0.5);
      const last = Math.floor(size / 2 + halfWidth - 0.5);
      samples.first[row] = first;
      samples.last[row] = last;
      for (let col = first; col <= last; col++) {
        const x = samples.x[col];
        samples.z[row * size + col] = Math.sqrt(Math.max(0, 1 - x * x - y * y));
      }
    }
    draw();
  }

  /* Populate overview markers from history, using Tehran when no locations are saved. */
  function recentCities() {
    const history = placeStore.history();
    return history.length ? history : [
      { name: "تهران", country: "ایران", longitude: 51.42151, latitude: 35.69439 },
    ];
  }

  const markerLayer = document.getElementById("city-markers");
  const tooltipTemplate = document.getElementById("city-tooltip");
  const markerButtons = new Map();
  const markerTooltips = new Map();
  let interactingWithMarker = false;

  /* Reuse accessible hit targets and labels for each coordinate-keyed city. */
  function markerButton(city) {
    const key = placeStore.locationKey(city);
    if (!markerButtons.has(key)) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "city-marker";
      button.setAttribute("aria-label", `آب‌وهوای ${city.name}`);
      const tooltip = tooltipTemplate.cloneNode(true);
      tooltip.removeAttribute("id");
      tooltip.removeAttribute("role");
      tooltip.removeAttribute("aria-labelledby");
      /* Avoid duplicate DOM IDs when cloning the tooltip template. */
      tooltip.querySelectorAll("[id]").forEach(element => element.removeAttribute("id"));
      tooltip.querySelector("p").textContent = city.name;
      /* Bridge marker activation to the weather interface without coupling the renderer to it. */
      const select = () => canvas.dispatchEvent(new CustomEvent("cityselect", { detail: city }));
      button.addEventListener("click", select);
      /* Pause idle movement while the pointer is interacting with a city label. */
      tooltip.addEventListener("pointerenter", () => { interactingWithMarker = true; });
      /* Release the pointer-interaction pause after leaving a label. */
      tooltip.addEventListener("pointerleave", () => { interactingWithMarker = false; });
      /* Keep the globe still while a label has keyboard focus. */
      tooltip.addEventListener("focusin", () => { interactingWithMarker = true; });
      /* Release the keyboard-interaction pause when focus leaves the label. */
      tooltip.addEventListener("focusout", () => { interactingWithMarker = false; });
      canvas.parentElement.append(tooltip);
      markerLayer.append(button);
      markerButtons.set(key, button);
      markerTooltips.set(key, tooltip);
    }
    return markerButtons.get(key);
  }

  let cities = recentCities();
  /* Refresh geographic markers when local or cross-tab history changes. */
  placeStore.subscribe(() => {
    cities = recentCities();
    if (frame) draw();
  });

  /* Project visible cities and place labels without displacing their geographic dots. */
  function drawCities() {
    const size = canvas.width;
    const radius = size * 0.462;
    const scale = size / canvas.clientWidth;
    const visibleCities = selectedCity
      ? [{ ...selectedCity, featured: true }]
      /* Emphasize the most recently searched overview location. */
      : cities.map((city, index) => ({ ...city, featured: index === 0 }));
    const visibleKeys = new Set();
    const visibleLabels = new Set();
    /* Cull back-facing cities and project the remaining coordinates onto the globe. */
    const projectedCities = visibleCities.flatMap(city => {
      const latitude = city.latitude * rad;
      const delta = city.longitude * rad - camera.longitude;
      const facing = Math.sin(camera.latitude) * Math.sin(latitude) +
        Math.cos(camera.latitude) * Math.cos(latitude) * Math.cos(delta);
      const x = Math.sin(delta) * Math.cos(latitude) * camera.zoom;
      const y = (Math.cos(camera.latitude) * Math.sin(latitude) -
        Math.sin(camera.latitude) * Math.cos(latitude) * Math.cos(delta)) * camera.zoom;
      if (facing <= 0 || x * x + y * y > .95) return [];
      return [{ city, px: size / 2 + x * radius, py: size / 2 - y * radius }];
    });
    // Geographic dots never move for collision handling; only labels do.
    // Reserve every dot before placing labels, including later cities in the list.
    /* Reserve space around every dot before attempting label placement. */
    const occupied = projectedCities.map(({ px, py }) => ({
      left: px / scale - 14, right: px / scale + 14,
      top: py / scale - 14, bottom: py / scale + 14,
    }));
    /* Reject label positions that collide with reserved marker or label space. */
    /* Include a small gap when comparing a candidate against an occupied rectangle. */
    const overlaps = (box) => occupied.some(other =>
      box.left < other.right + 6 && box.right > other.left - 6 &&
      box.top < other.bottom + 6 && box.bottom > other.top - 6);
    /* Search outward for a label position that fits inside the canvas without collisions. */
    function findSpace(width, height, left, top) {
      const limit = canvas.clientWidth;
      for (let ring = 0; ring <= Math.ceil(limit / 12); ring++) {
        for (let dx = -ring; dx <= ring; dx++) {
          for (const dy of ring ? [-ring, ring] : [0]) {
            const x = Math.max(4, Math.min(limit - width - 4, left + dx * 12));
            const y = Math.max(4, Math.min(limit - height - 4, top + dy * 12));
            const box = { left: x, top: y, right: x + width, bottom: y + height };
            if (!overlaps(box)) return box;
          }
        }
      }
      return null;
    }
    for (const { city, px, py } of projectedCities) {
      if (!selectedCity) {
        const button = markerButton(city);
        button.style.left = `${px / scale}px`;
        button.style.top = `${py / scale}px`;
        const tooltip = markerTooltips.get(placeStore.locationKey(city));
        tooltip.hidden = false;
        const labelBox = findSpace(tooltip.offsetWidth, tooltip.offsetHeight,
          px / scale - tooltip.offsetWidth / 2, py / scale - tooltip.offsetHeight - 22);
        visibleKeys.add(placeStore.locationKey(city));
        button.hidden = false;
        if (labelBox) {
          visibleLabels.add(placeStore.locationKey(city));
          occupied.push(labelBox);
          tooltip.style.left = `${labelBox.left}px`;
          tooltip.style.top = `${labelBox.top}px`;
          scene.beginPath();
          scene.moveTo(px, py);
          scene.lineTo((labelBox.left + tooltip.offsetWidth / 2) * scale, labelBox.bottom * scale);
          scene.strokeStyle = "#96d9ff66";
          scene.lineWidth = scale;
          scene.stroke();
        }
      }
      scene.save();
      scene.fillStyle = "#a9e6ff";
      scene.strokeStyle = "#effcff";
      scene.lineWidth = 1.5 * scale;
      if (city.featured) {
        scene.beginPath();
        scene.arc(px, py, 12 * scale, 0, fullTurn);
        scene.fillStyle = "#8cddff66";
        scene.fill();
        scene.stroke();
      }
      scene.beginPath();
      scene.arc(px, py, (city.featured ? 6.5 : 4.3) * scale, 0, fullTurn);
      scene.fillStyle = "#a9e6ff";
      scene.fill();
      scene.stroke();
      scene.restore();
    }
    for (const [key, button] of markerButtons) {
      button.hidden = !visibleKeys.has(key);
      markerTooltips.get(key).hidden = !visibleLabels.has(key);
      /* Keep DOM markers only while their coordinate key still belongs to the displayed cities. */
      if (!visibleCities.some(city => placeStore.locationKey(city) === key)) {
        button.remove();
        markerTooltips.get(key).remove();
        markerTooltips.delete(key);
        markerButtons.delete(key);
      }
    }
  }

  /* Shade the sampled map texture on a sphere and paint its rim and city markers. */
  function draw() {
    const { longitude, latitude, zoom } = camera;
    const sinLat = Math.sin(latitude);
    const cosLat = Math.cos(latitude);
    const size = canvas.width;
    const output = frame.data;
    for (let row = 0; row < size; row++) {
      const screenY = samples.y[row];
      const y = screenY / zoom;
      for (let col = samples.first[row]; col <= samples.last[row]; col++) {
        const screenX = samples.x[col];
        const x = screenX / zoom;
        const index = row * size + col;
        // Invert the orthographic projection onto the front hemisphere.
        const z = zoom === 1 ? samples.z[index] : Math.sqrt(1 - x * x - y * y);
        const vertical = z * sinLat + y * cosLat;
        const mapLatitude = Math.asin(Math.max(-1, Math.min(1, vertical)));
        const mapLongitude = longitude + Math.atan2(x, z * cosLat - y * sinLat);
        const u = Math.floor(((mapLongitude + Math.PI) * mapWidth) / fullTurn);
        const v = Math.floor(((Math.PI / 2 - mapLatitude) * mapHeight) / Math.PI);
        const mapIndex =
          4 * Math.min(mapPixels - 1, v * mapWidth + (u & (mapWidth - 1)));
        const light =
          0.83 + 0.25 * samples.z[index] - 0.16 * screenX + 0.12 * screenY;
        const target = index * 4;
        output[target] = pixels[mapIndex] * light;
        output[target + 1] = pixels[mapIndex + 1] * light;
        output[target + 2] = pixels[mapIndex + 2] * light;
        output[target + 3] = 255;
      }
    }
    scene.putImageData(frame, 0, 0);
    const center = size / 2;
    const radius = size * 0.462;
    scene.save();
    scene.beginPath();
    scene.arc(center, center, radius, 0, fullTurn);
    scene.lineWidth = Math.max(1, size * 0.003);
    scene.strokeStyle = "#85ddff";
    scene.shadowColor = "#1ba5ee";
    scene.shadowBlur = size * 0.033;
    scene.stroke();
    scene.restore();
    drawCities();

    if (selected?.small) {
      const targetLat = selected.latitude * rad;
      const delta = selected.longitude * rad - longitude;
      const cosTargetLat = Math.cos(targetLat);
      const x = Math.sin(delta) * cosTargetLat * zoom;
      const y =
        (cosLat * Math.sin(targetLat) - sinLat * cosTargetLat * Math.cos(delta)) *
        zoom;
      const facing =
        sinLat * Math.sin(targetLat) + cosLat * cosTargetLat * Math.cos(delta);
      if (facing > 0 && x * x + y * y < 0.9) {
        scene.beginPath();
        scene.arc(
          center + radius * x,
          center - radius * y,
          Math.max(4, size * 0.013),
          0,
          fullTurn,
        );
        scene.lineWidth = 1.5;
        scene.strokeStyle = gold;
        scene.stroke();
      }
    }
  }

  /* Move the camera along the shortest longitude path, honoring reduced motion. */
  function focus(target) {
    cancelAnimationFrame(animation);
    animation = 0;
    if (reduceMotion.matches) {
      camera = { ...target };
      draw();
      return;
    }
    const start = { ...camera };
    // Wrap the delta so crossings of the antimeridian take the shorter route.
    const deltaLongitude = Math.atan2(
      Math.sin(target.longitude - start.longitude),
      Math.cos(target.longitude - start.longitude),
    );
    let started;
    /* Interpolate one camera frame and release animation ownership on arrival. */
    function step(now) {
      started ??= now;
      const progress = Math.min(1, (now - started) / 1050);
      const eased = progress * progress * (3 - 2 * progress);
      camera = {
        longitude: start.longitude + deltaLongitude * eased,
        latitude: start.latitude + (target.latitude - start.latitude) * eased,
        zoom: start.zoom + (target.zoom - start.zoom) * eased,
      };
      draw();
      if (progress < 1) animation = requestAnimationFrame(step);
      else {
        camera = { ...target };
        animation = 0;
      }
    }
    animation = requestAnimationFrame(step);
  }

  /* Build the closer camera target used for country inspection. */
  function countryView(country) {
    return {
      longitude: country.longitude * rad,
      latitude: country.latitude * rad,
      zoom: 1.56,
    };
  }

  /* Apply country highlighting and switch between inspection and overview cameras. */
  function selectCountry(country) {
    selected = country;
    selectedCity = null;
    updateTexture(selected);
    canvas.setAttribute(
      "aria-label",
      selected
        ? `موقعیت ${selected.name} روی زمین`
        : "کرهٔ زمین با مرز کشورها",
    );
    focus(selected ? countryView(selected) : overview);
  }

  /* Focus a city while clearing country highlights and overview-marker interaction state. */
  function selectCity(city) {
    interactingWithMarker = false;
    selected = null;
    selectedCity = city;
    updateTexture(null);
    canvas.setAttribute("aria-label", `موقعیت شهر ${city.name} روی زمین`);
    focus({ longitude: city.longitude * rad, latitude: city.latitude * rad, zoom: 1 });
  }

  /* Restart the selected country's camera journey from the overview. */
  function replayFocus() {
    if (!selected) return;
    camera = { ...overview };
    focus(countryView(selected));
  }

  let drag = null;
  let dragFrame = 0;

  /* Coalesce rapid drag or keyboard updates into a single pending repaint. */
  function scheduleDraw() {
    if (dragFrame) return;
    /* Release the queued repaint flag before rendering the latest camera state. */
    dragFrame = requestAnimationFrame(() => {
      dragFrame = 0;
      draw();
    });
  }

  /* Start a captured drag only for a primary pointer inside the globe's visible disk. */
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || drag) return;
    const bounds = canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - .5;
    const y = (event.clientY - bounds.top) / bounds.height - .5;
    if (x * x + y * y > .462 ** 2) return;
    cancelAnimationFrame(animation);
    animation = 0;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, ...camera };
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add("is-dragging");
    canvas.focus({ preventScroll: true });
  });

  /* Translate the captured pointer's displacement into clamped geographic rotation. */
  canvas.addEventListener("pointermove", (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const sensitivity = Math.PI / (canvas.clientWidth * .75 * camera.zoom);
    camera.longitude = drag.longitude - (event.clientX - drag.x) * sensitivity;
    camera.latitude = Math.max(-Math.PI / 2, Math.min(Math.PI / 2,
      drag.latitude + (event.clientY - drag.y) * sensitivity));
    scheduleDraw();
  });

  /* Finish captured drags and defer automatic rotation for five seconds. */
  function endDrag(event) {
    if (!drag || drag.id !== event.pointerId) return;
    drag = null;
    idleResumeAt = performance.now() + 5000;
    canvas.classList.remove("is-dragging");
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  }

  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("lostpointercapture", endDrag);
  /* Provide keyboard rotation with the same idle delay as pointer manipulation. */
  canvas.addEventListener("keydown", (event) => {
    const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const direction = directions[event.key];
    if (!direction) return;
    event.preventDefault();
    idleResumeAt = performance.now() + 5000;
    cancelAnimationFrame(animation);
    animation = 0;
    camera.longitude += direction[0] * .1;
    camera.latitude = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, camera.latitude + direction[1] * .1));
    scheduleDraw();
  });

  let idleFrame = 0;
  let lastIdleTime = 0;
  let idleResumeAt = 0;

  /* Advance overview rotation at a capped frame rate while respecting interaction pauses. */
  function rotateIdle(now) {
    idleFrame = requestAnimationFrame(rotateIdle);
    if (!lastIdleTime) lastIdleTime = now;
    const elapsed = now - lastIdleTime;
    if (elapsed < 1000 / 30) return;
    lastIdleTime = now;
    // Keep selected locations in view; rotate only the overview.
    if (drag || animation || selected || selectedCity || interactingWithMarker || now < idleResumeAt) return;
    camera.longitude -= Math.min(elapsed, 100) * rad * 0.9 / 1000;
    camera.longitude %= fullTurn;
    draw();
  }

  /* Suspend idle rendering in hidden tabs or when reduced motion is requested. */
  function updateIdleRotation() {
    cancelAnimationFrame(idleFrame);
    lastIdleTime = 0;
    if (!document.hidden && !reduceMotion.matches) {
      idleFrame = requestAnimationFrame(rotateIdle);
    }
  }

  document.addEventListener("visibilitychange", updateIdleRotation);
  reduceMotion.addEventListener("change", updateIdleRotation);

  updateTexture(null);
  resize();
  new ResizeObserver(resize).observe(canvas);
  updateIdleRotation();
  Promise.all([document.fonts.ready, document.fonts.load('600 16px "Vazirmatn"', "تهران")]).then(draw);

  return { selectCountry, selectCity, replayFocus };
}

const countries = getGeography().map(
  /* Give positional geography records named fields for rendering and country lookup. */
  ([
    id,
    name,
    region,
    population,
    year,
    longitude,
    latitude,
    color,
    rings,
  ]) => ({
    id,
    name,
    region,
    population,
    year,
    longitude,
    latitude,
    color,
    rings,
  }),
);
const map = createMap(document.getElementById("globe"), countries);
