"use strict";

const placeStore = (() => {
  const storageKey = "ducky-weather.places.v1";
  const cacheLifetime = 30 * 60 * 1000;
  const listeners = new Set();

  function locationKey(city) {
    return `${Number(city.latitude)},${Number(city.longitude)}`;
  }

  function validCity(city) {
    return city && typeof city.name === "string" &&
      Number.isFinite(city.latitude) && Math.abs(city.latitude) <= 90 &&
      Number.isFinite(city.longitude) && Math.abs(city.longitude) <= 180;
  }

  function readStorage() {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
      return Object.fromEntries(Object.entries(stored)
        .filter(([key, entry]) => validCity(entry?.city) && key === locationKey(entry.city) && Number.isFinite(entry.searchedAt))
        .sort((a, b) => b[1].searchedAt - a[1].searchedAt)
        .slice(0, 6));
    } catch {
      return {};
    }
  }

  let places = readStorage();

  function persist() {
    // Browsing and forecasts still work if storage is blocked or full.
    try { localStorage.setItem(storageKey, JSON.stringify(places)); } catch {}
  }

  function history() {
    return Object.values(places).sort((a, b) => b.searchedAt - a.searchedAt).map(entry => entry.city);
  }

  function remember(city) {
    if (!validCity(city)) return;
    const key = locationKey(city);
    const searchedAt = Math.max(Date.now(), ...Object.values(places).map(entry => entry.searchedAt + 1));
    places[key] = { ...places[key], city: { ...city }, searchedAt };
    places = Object.fromEntries(Object.entries(places)
      .sort((a, b) => b[1].searchedAt - a[1].searchedAt).slice(0, 6));
    persist();
    listeners.forEach(listener => listener());
  }

  function cachedWeather(city) {
    const entry = places[locationKey(city)];
    if (!entry?.weather?.current || !entry.weather.daily?.time?.length) return null;
    const age = Date.now() - entry.cachedAt;
    const stale = !Number.isFinite(age) || age < 0 || age >= cacheLifetime;
    if (entry.stale !== stale) {
      entry.stale = stale;
      persist();
    }
    return stale ? null : entry.weather;
  }

  function saveWeather(city, weather) {
    const entry = places[locationKey(city)];
    if (!entry) return;
    entry.weather = weather;
    entry.cachedAt = Date.now();
    entry.stale = false;
    persist();
  }

  window.addEventListener("storage", (event) => {
    if (event.key !== storageKey && event.key !== null) return;
    places = readStorage();
    listeners.forEach(listener => listener());
  });

  return { locationKey, history, remember, cachedWeather, saveWeather,
    subscribe(listener) { listeners.add(listener); } };
})();
