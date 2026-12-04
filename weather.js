"use strict";

const weatherApp = document.querySelector(".weather-app");
const welcomeContent = document.querySelector(".welcome-content");
const brand = document.querySelector(".brand");
const earth = document.querySelector(".earth");
const weatherPanel = document.getElementById("weather-panel");
const backButton = document.getElementById("back-to-search");
const weatherFeedback = document.getElementById("weather-feedback");
const weatherMessage = document.getElementById("weather-message");
const retryWeather = document.getElementById("retry-weather");
const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
let weatherController;
let weatherCity;
let layoutAnimations = [];
let displayedWeather = null;
let temperatureUnit = "celsius";
try {
  if (localStorage.getItem("ducky-weather.temperature-unit") === "fahrenheit") temperatureUnit = "fahrenheit";
} catch {}
const unitButtons = [...document.querySelectorAll("[data-temperature-unit]")];

/* Reflect the chosen temperature scale and disable switching until forecast data is available. */
function updateUnitButtons() {
  /* Keep each unit button's pressed and disabled states synchronized with displayed data. */
  unitButtons.forEach(button => {
    button.disabled = !displayedWeather;
    button.setAttribute("aria-pressed", String(button.dataset.temperatureUnit === temperatureUnit));
  });
}

/* Attach unit selection handlers without rebuilding the persistent controls. */
/* Persist a scale change and reformat the current forecast without replaying weather effects. */
unitButtons.forEach(button => button.addEventListener("click", () => {
  temperatureUnit = button.dataset.temperatureUnit;
  try { localStorage.setItem("ducky-weather.temperature-unit", temperatureUnit); } catch {}
  updateUnitButtons();
  if (displayedWeather) renderWeather(displayedWeather.data, displayedWeather.fromCache, false);
}));
updateUnitButtons();


const weatherSectionIds = ["current-weather", "weather-details", "forecast", "weather-source"];

/* Create a placeholder with text-like dimensions so skeletons reserve realistic space. */
function skeletonLine(width = "65%") {
  const line = document.createElement("span");
  line.className = "skeleton-line";
  line.style.width = width;
  // A non-breaking space keeps the empty skeleton line at its text height.
  line.textContent = "\u00a0";
  return line;
}

// Reuse the real sections' layout rules so loading and data occupy the same slots.
/* Pair each real section with an inert skeleton using the same layout classes. */
const weatherSlots = weatherSectionIds.map((id) => {
  const section = document.getElementById(id);
  const slot = document.createElement("div");
  slot.className = "weather-slot";
  const skeleton = section.cloneNode(true);
  skeleton.removeAttribute("id");
  /* Prevent cloned skeleton markup from duplicating live element IDs. */
  skeleton.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));
  skeleton.classList.remove("weather-reveal");
  skeleton.classList.add("weather-skeleton");
  skeleton.hidden = false;
  skeleton.setAttribute("aria-hidden", "true");
  skeleton.inert = true;
  if (id === "current-weather") {
    skeleton.querySelector(".temperature").append(skeletonLine("1.4em"));
    skeleton.querySelector(".current-icon").classList.add("skeleton-weather-icon");
    skeleton.querySelector(".condition h3").append(skeletonLine("80%"));
    skeleton.querySelector(".condition p").append(skeletonLine("60%"));
  } else if (id === "weather-details") {
    /* Reserve metric-value space, including the wind unit's extra line. */
    skeleton.querySelectorAll("dd").forEach((value, index) => {
      value.append(skeletonLine(index === 1 ? "2em" : "2.5em"));
      if (index === 1) {
        const unit = document.createElement("small");
        unit.className = "metric-unit";
        unit.append(skeletonLine("6em"));
        value.append(unit);
      }
    });
  } else if (id === "forecast") {
    const days = skeleton.querySelector("ol");
    for (let index = 0; index < 7; index++) {
      const day = document.createElement("li");
      day.className = "forecast-day";
      const icon = document.createElement("div");
      icon.className = "weather-icon skeleton-weather-icon";
      day.append(icon);
      for (const [tag, className, width] of [["strong", "", "70%"], ["span", "day-temperatures", "85%"], ["span", "rain-chance", "40%"]]) {
        const text = document.createElement(tag);
        text.className = className;
        text.append(skeletonLine(width));
        day.append(text);
      }
      days.append(day);
    }
  } else {
    skeleton.replaceChildren(skeletonLine("80%"));
  }
  section.before(slot);
  slot.append(section, skeleton);
  return { section, slot, skeleton };
});
weatherSlots[0].slot.append(weatherFeedback);
weatherFeedback.classList.add("visually-hidden");

/* Restore inaccessible loading placeholders before a new city or retry is rendered. */
function resetWeatherSlots() {
  /* Hide each pending section from interaction while making its skeleton available again. */
  weatherSlots.forEach(({ section, slot }) => {
    section.hidden = false;
    section.inert = true;
    section.setAttribute("aria-hidden", "true");
    slot.classList.remove("is-ready", "has-error");
  });
  weatherFeedback.classList.add("visually-hidden");
  weatherFeedback.classList.remove("is-error");
}

/* Provide cancellable reveal delays, eliminating waiting time for reduced-motion users. */
function pauseReveal(milliseconds, signal) {
  /* Tie the pending delay's lifetime to the selected city's abort signal. */
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException("Aborted", "AbortError"));
    /* Reject an obsolete reveal sequence and clear its outstanding timeout. */
    const abort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    /* Detach the abort listener once the reveal delay finishes normally. */
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, motionPreference.matches ? 0 : milliseconds);
    signal.addEventListener("abort", abort, { once: true });
  });
}

/* Cancel shared-element movement before starting a replacement navigation. */
function cancelLayoutAnimations() {
  for (const animation of layoutAnimations) animation.cancel();
  layoutAnimations = [];
}

/* Animate from the old element bounds to the new layout without animating layout properties. */
function animateLayout(element, before) {
  if (motionPreference.matches) return;
  const after = element.getBoundingClientRect();
  if (!after.width || !before.width) return;
  const animation = element.animate([
    { transform: `translate(${before.left - after.left}px, ${before.top - after.top}px) scale(${before.width / after.width})` },
    { transform: "none" },
  ], { duration: 650, easing: "cubic-bezier(.16, 1, .3, 1)" });
  element.style.transformOrigin = "top left";
  layoutAnimations.push(animation);
}

/* Reveal data within its reserved slot and retire the corresponding skeleton. */
function revealWeather(element) {
  element.hidden = false;
  // Commit the initial state before starting this section's reveal.
  void element.offsetWidth;
  element.classList.add("is-visible");
  /* Find the loading slot belonging to the section being revealed. */
  const slot = weatherSlots.find(({ section }) => section === element);
  if (slot) {
    element.inert = false;
    element.removeAttribute("aria-hidden");
    slot.slot.classList.add("is-ready");
  }
}

/* Fade the search view before moving shared elements into the forecast layout. */
async function enterWeatherView(signal) {
  if (weatherApp.classList.contains("forecast-mode")) return;
  weatherApp.classList.add("is-leaving");
  welcomeContent.inert = true;
  await pauseReveal(200, signal);
  const brandBefore = brand.getBoundingClientRect();
  const earthBefore = earth.getBoundingClientRect();
  welcomeContent.hidden = true;
  weatherApp.classList.add("forecast-mode");
  weatherPanel.hidden = false;
  backButton.hidden = false;
  animateLayout(brand, brandBefore);
  animateLayout(earth, earthBefore);
  await pauseReveal(650, signal);
}

/* Map WMO conditions to Persian descriptions and day-appropriate icon variants. */
function weatherCondition(code, isDay = true) {
  if (code === 0) return { label: isDay ? "آفتابی" : "آسمان صاف", icon: isDay ? "sun" : "moon" };
  if (code === 1) return { label: "تقریباً صاف", icon: isDay ? "partly" : "partly-night" };
  if (code === 2) return { label: "کمی ابری", icon: isDay ? "partly" : "partly-night" };
  if (code === 3) return { label: "ابری", icon: "cloud" };
  if ([45, 48].includes(code)) return { label: "مه‌آلود", icon: "fog" };
  if ([51, 53, 55].includes(code)) return { label: "باران ریز", icon: "rain" };
  if ([56, 57].includes(code)) return { label: "باران ریز و یخ‌زن", icon: "rain" };
  if ([61, 63, 65].includes(code)) return { label: "بارانی", icon: "rain" };
  if ([66, 67].includes(code)) return { label: "باران یخ‌زن", icon: "rain" };
  if ([71, 73, 75, 77].includes(code)) return { label: "برفی", icon: "snow" };
  if ([80, 81, 82].includes(code)) return { label: "رگبار باران", icon: "rain" };
  if ([85, 86].includes(code)) return { label: "رگبار برف", icon: "snow" };
  if ([95, 96, 99].includes(code)) return { label: "رعدوبرق", icon: "storm" };
  return { label: "وضعیت هوا مشخص نیست", icon: "unknown" };
}

/* Compose trusted SVG geometry for weather symbols without external image requests. */
function weatherIcon(kind) {
  const sun = '<g stroke="#ffd469" stroke-width="3.5"><circle cx="51" cy="25" r="13" fill="#f5cb61"/><path d="M51 3v5m0 34v5M29 25h-5m49 0h5M35 9l4 4m24 24 4 4M67 9l-4 4M35 41l4-4"/></g>';
  const moon = '<path d="M61 8a20 20 0 1 0 8 34A22 22 0 0 1 61 8Z" fill="#e8efff" stroke="#d3e3fb" stroke-width="2.5"/>';
  const cloud = '<path d="M19 49a11 11 0 0 1-1-22 16 16 0 0 1 30-7 13 13 0 0 1 17 13 8 8 0 0 1-1 16Z" fill="#f2f4f5" stroke="#f7f8fc" stroke-width="2.8"/>';
  const rain = '<path d="m24 55-3 5m17-5-3 5m17-5-3 5" stroke="#70d4ff" stroke-width="3.5"/>';
  const snow = '<g stroke="#b4e9ff" stroke-width="2"><path d="M23 53v9m-4-7 8 5m0-5-8 5M45 53v9m-4-7 8 5m0-5-8 5"/></g>';
  let shapes;
  if (kind === "sun") shapes = sun;
  else if (kind === "moon") shapes = moon;
  else if (kind === "partly") shapes = sun + cloud;
  else if (kind === "partly-night") shapes = moon + cloud;
  else if (kind === "rain") shapes = cloud + rain;
  else if (kind === "snow") shapes = cloud + snow;
  else if (kind === "storm") shapes = cloud + '<path d="m40 43-9 12h9l-5 9 17-15H41l6-6" fill="#ffd469"/>';
  else if (kind === "fog") shapes = cloud + '<path d="M12 54h54M20 61h38" stroke="#a2bfd9" stroke-width="3"/>';
  else if (kind === "cloud") shapes = cloud;
  else shapes = '<path d="M30 22a10 10 0 1 1 13 10c-5 2-5 5-5 8m0 8v1" stroke="#a2bfd9" stroke-width="4" fill="none"/>';
  return `<svg class="weather-icon" viewBox="0 0 80 66" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes}</svg>`;
}

/* Localize digits in arbitrary strings such as times and result counts. */
function toPersianDigits(value) {
  /* Substitute each ASCII digit without changing punctuation or surrounding text. */
  return String(value).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[digit]);
}

/* Format finite weather measurements with Persian digits and an explicit missing-value fallback. */
function formatWeatherNumber(value, suffix = "") {
  return Number.isFinite(value) ? `${new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 0 }).format(value)}${suffix}` : "—";
}

/* Convert canonical Celsius values only for display, leaving cached measurements untouched. */
function formatTemperature(value, suffix = "°") {
  if (!Number.isFinite(value)) return "—";
  return formatWeatherNumber(temperatureUnit === "fahrenheit" ? value * 9 / 5 + 32 : value, suffix);
}

/* Render high and low values with isolated numeric direction inside the RTL interface. */
function setTemperatureRange(element, high, low) {
  /* Keep each signed temperature and its degree symbol together in a separate bidi run. */
  const values = [high, low].map((value) => {
    const number = document.createElement("bdi");
    number.dir = "ltr";
    number.textContent = formatTemperature(value);
    return number;
  });
  element.replaceChildren(values[0], document.createTextNode(" / "), values[1]);
}

/* Reuse fresh forecasts or fetch and cache canonical units with source metadata. */
async function fetchCityWeather(city, signal) {
  const cached = placeStore.cachedWeather(city);
  if (cached) return { data: cached, fromCache: true };
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: city.latitude,
    longitude: city.longitude,
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day,precipitation,rain,showers,wind_gusts_10m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    timezone: "auto",
    forecast_days: "7",
    temperature_unit: "celsius",
    wind_speed_unit: "kmh",
  });
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("Forecast request failed");
  const data = await response.json();
  if (data.error || !data.current || !data.daily?.time?.length) throw new Error("Forecast unavailable");
  if (!signal.aborted) placeStore.saveWeather(city, data);
  return { data, fromCache: false };
}

/* Populate localized measurements and daily cards while optionally preserving active effects. */
function renderWeather(data, fromCache = false, updateEffects = true) {
  displayedWeather = { data, fromCache };
  updateUnitButtons();
  document.getElementById("weather-cache").hidden = !fromCache;
  if (updateEffects) (window.weatherEffects ?? window.rainGlass)?.setWeather(data.current);
  const current = data.current;
  const daily = data.daily;
  const condition = weatherCondition(current.weather_code, current.is_day !== 0);
  document.getElementById("temperature").textContent = formatTemperature(current.temperature_2m);
  document.getElementById("current-icon").innerHTML = weatherIcon(condition.icon);
  document.getElementById("weather-condition").textContent = condition.label;
  document.getElementById("feels-like").textContent = Number.isFinite(current.apparent_temperature)
    ? `انگار ${formatTemperature(current.apparent_temperature, "")} درجه‌ست`
    : "دمای حسی مشخص نیست";
  document.getElementById("humidity").textContent = formatWeatherNumber(current.relative_humidity_2m, "٪");
  const wind = document.getElementById("wind");
  const windSpeed = document.createElement("bdi");
  windSpeed.dir = "ltr";
  windSpeed.textContent = formatWeatherNumber(current.wind_speed_10m);
  const windUnit = document.createElement("small");
  windUnit.className = "metric-unit";
  windUnit.textContent = "کیلومتر بر ساعت";
  wind.replaceChildren(windSpeed, windUnit);
  setTemperatureRange(document.getElementById("high-low"), daily.temperature_2m_max?.[0], daily.temperature_2m_min?.[0]);
  const days = document.getElementById("forecast-days");
  days.replaceChildren();
  const localDateParts = new Intl.DateTimeFormat("en-US", {
    timeZone: data.timezone || "UTC", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  /* Extract a requested Gregorian calendar component for the city's local-date comparison. */
  /* Find the formatter component matching the requested date part. */
  const datePart = (type) => localDateParts.find(part => part.type === type).value;
  const today = `${datePart("year")}-${datePart("month")}-${datePart("day")}`;
  /* Build a daily forecast card whose label and accessible summary share the same local date. */
  daily.time.slice(0, 7).forEach((date, index) => {
    const weather = weatherCondition(daily.weather_code?.[index]);
    // Daily timestamps are local calendar dates; format them without timezone conversion.
    const dayName = date === today ? "امروز" : new Intl.DateTimeFormat("fa-IR", { weekday: "short", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
    const high = formatTemperature(daily.temperature_2m_max?.[index]);
    const low = formatTemperature(daily.temperature_2m_min?.[index]);
    const chance = formatWeatherNumber(daily.precipitation_probability_max?.[index], "٪");
    const item = document.createElement("li");
    item.className = "forecast-day";
    item.setAttribute("aria-label", `${dayName}: ${weather.label}، بیشترین دما ${high}، کمترین دما ${low}، احتمال بارش ${chance}`);
    item.innerHTML = weatherIcon(weather.icon);
    const label = document.createElement("strong");
    label.textContent = dayName;
    const temperatures = document.createElement("span");
    temperatures.className = "day-temperatures";
    setTemperatureRange(temperatures, daily.temperature_2m_max?.[index], daily.temperature_2m_min?.[index]);
    const precipitation = document.createElement("span");
    precipitation.className = "rain-chance";
    precipitation.textContent = chance;
    precipitation.title = "احتمال بارش";
    item.append(label, temperatures, precipitation);
    days.append(item);
  });
  const unitName = temperatureUnit === "fahrenheit" ? "فارنهایت" : "سانتی‌گراد";
  const localTime = toPersianDigits(current.time?.split("T")[1]?.slice(0, 5) ?? "");
  document.getElementById("weather-updated").textContent = localTime
    ? `ساعت محلی ${localTime} · دما به ${unitName} · احتمال بارش به درصد`
    : `دما به ${unitName} · احتمال بارش به درصد`;
}

/* Coordinate selection, loading, cancellation, and staged forecast reveals for a city. */
async function showCityWeather(city) {
  displayedWeather = null;
  updateUnitButtons();
  (window.weatherEffects ?? window.rainGlass)?.clear();
  weatherController?.abort();
  cancelLayoutAnimations();
  weatherController = new AbortController();
  const { signal } = weatherController;
  weatherCity = city;
  document.getElementById("weather-cache").hidden = true;
  placeStore.remember(city);
  const rotateHint = document.getElementById("rotate-hint");
  rotateHint.textContent = "زمین رو بکش و بچرخون";
  rotateHint.lang = "fa";
  rotateHint.dir = "rtl";
  map.selectCity(city);
  for (const section of weatherPanel.querySelectorAll(".weather-reveal")) {
    section.classList.remove("is-visible");
    section.hidden = section.id !== "weather-location";
  }
  resetWeatherSlots();
  weatherPanel.setAttribute("aria-busy", "true");
  weatherFeedback.hidden = true;
  retryWeather.hidden = true;
  document.getElementById("weather-city").textContent = city.name;
  document.getElementById("weather-country").textContent = city.country ?? city.admin1 ?? "";
  /* Preserve cache-source metadata when the request resolves before the view transition finishes. */
  /* Capture early request failures until the reveal sequence is ready to display them. */
  const forecast = fetchCityWeather(city, signal).then(result => result, error => ({ error }));
  try {
    await enterWeatherView(signal);
    if (signal.aborted) return;
    weatherPanel.hidden = false;
    revealWeather(document.getElementById("weather-location"));
    document.getElementById("weather-city").focus({ preventScroll: true });
    weatherMessage.textContent = "داریم وضعیت هوا رو بررسی می‌کنیم…";
    weatherFeedback.hidden = false;
    const result = await forecast;
    if (signal.aborted) return;
    if (result.error) throw result.error;
    renderWeather(result.data, result.fromCache);
    await pauseReveal(220, signal);
    weatherFeedback.hidden = true;
    for (const id of weatherSectionIds) {
      revealWeather(document.getElementById(id));
      await pauseReveal(180, signal);
    }
    weatherPanel.setAttribute("aria-busy", "false");
  } catch (error) {
    if (signal.aborted || error.name === "AbortError") return;
    weatherPanel.setAttribute("aria-busy", "false");
    (window.weatherEffects ?? window.rainGlass)?.clear();
    weatherMessage.textContent = "اطلاعات هوا نرسید.";
    weatherFeedback.hidden = false;
    weatherFeedback.classList.remove("visually-hidden");
    weatherFeedback.classList.add("is-error");
    /* Stop loading animation across all slots when forecast retrieval fails. */
    weatherSlots.forEach(({ slot }) => slot.classList.add("has-error"));
    retryWeather.hidden = false;
  }
}

/* Cancel forecast work and restore the search view with shared-element continuity. */
function returnToSearch() {
  (window.weatherEffects ?? window.rainGlass)?.clear();
  weatherController?.abort();
  const brandBefore = brand.getBoundingClientRect();
  const earthBefore = earth.getBoundingClientRect();
  cancelLayoutAnimations();
  weatherCity = null;
  const rotateHint = document.getElementById("rotate-hint");
  rotateHint.textContent = "زمین رو بکش و بچرخون";
  rotateHint.lang = "fa";
  rotateHint.dir = "rtl";
  weatherPanel.hidden = true;
  /* Stop skeleton pulsing before the hidden results view returns to search. */
  weatherSlots.forEach(({ slot }) => slot.classList.add("is-ready"));
  weatherPanel.removeAttribute("aria-busy");
  backButton.hidden = true;
  welcomeContent.hidden = false;
  welcomeContent.inert = false;
  weatherApp.classList.remove("forecast-mode", "is-leaving");
  animateLayout(brand, brandBefore);
  animateLayout(earth, earthBefore);
  map.selectCountry(null);
  document.getElementById("city").focus({ preventScroll: true });
}

backButton.addEventListener("click", returnToSearch);
/* Retry only when there is still a selected city to fetch. */
retryWeather.addEventListener("click", () => {
  if (weatherCity) showCityWeather(weatherCity);
});
/* Use the brand link as in-app Back navigation while viewing a forecast. */
brand.addEventListener("click", (event) => {
  if (weatherApp.classList.contains("forecast-mode")) {
    event.preventDefault();
    returnToSearch();
  }
});
