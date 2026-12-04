"use strict";

/* Keep bounded location history and forecast caching behind one storage interface. */
const placeStore = (() => {
  const storageKey = "ducky-weather.places.v1";
  const cacheLifetime = 30 * 60 * 1000;
  const listeners = new Set();

  /* Identify a place by numeric coordinates. */
  function locationKey(city) {
    return `${Number(city.latitude)},${Number(city.longitude)}`;
  }

  /* Reject malformed or out-of-range saved locations before using them on the globe. */
  function validCity(city) {
    return (
      city &&
      typeof city.name === "string" &&
      Number.isFinite(city.latitude) &&
      Math.abs(city.latitude) <= 90 &&
      Number.isFinite(city.longitude) &&
      Math.abs(city.longitude) <= 180
    );
  }

  /* Recover only valid, recent entries while tolerating missing or corrupt storage. */
  function readStorage() {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
      return Object.fromEntries(
        Object.entries(stored)
          /* Reject records whose stored coordinate key or recency metadata does not match their city. */
          .filter(
            ([key, entry]) =>
              validCity(entry?.city) &&
              key === locationKey(entry.city) &&
              Number.isFinite(entry.searchedAt),
          )
          /* Restore newest-first ordering before enforcing the six-place limit. */
          .sort((a, b) => b[1].searchedAt - a[1].searchedAt)
          .slice(0, 6),
      );
    } catch {
      return {};
    }
  }

  let places = readStorage();

  /* Persist opportunistically so unavailable storage never blocks the weather interface. */
  function persist() {
    // Browsing and forecasts still work if storage is blocked or full.
    try {
      localStorage.setItem(storageKey, JSON.stringify(places));
    } catch {}
  }

  /* Expose recent city metadata without leaking the internal forecast-cache records. */
  function history() {
    /* Return locations in their most recent selection order. */
    /* Expose each record's city rather than its cache bookkeeping. */
    return Object.values(places)
      .sort((a, b) => b.searchedAt - a.searchedAt)
      .map((entry) => entry.city);
  }

  /* Update recency without discarding an existing forecast for the same coordinates. */
  function remember(city) {
    if (!validCity(city)) return;
    const key = locationKey(city);
    /* Keep selection order monotonic even if the system clock moves backward. */
    const searchedAt = Math.max(
      Date.now(),
      ...Object.values(places).map((entry) => entry.searchedAt + 1),
    );
    places[key] = { ...places[key], city: { ...city }, searchedAt };
    places = Object.fromEntries(
      Object.entries(places)
        /* Retain the newest coordinate entries when pruning history. */
        .sort((a, b) => b[1].searchedAt - a[1].searchedAt)
        .slice(0, 6),
    );
    persist();
    /* Notify history consumers after the saved location list changes. */
    listeners.forEach((listener) => listener());
  }

  /* Return fresh forecasts and persist stale status for expired or future-dated cache entries. */
  function cachedWeather(city) {
    const entry = places[locationKey(city)];
    if (!entry?.weather?.current || !entry.weather.daily?.time?.length)
      return null;
    const age = Date.now() - entry.cachedAt;
    const stale = !Number.isFinite(age) || age < 0 || age >= cacheLifetime;
    if (entry.stale !== stale) {
      entry.stale = stale;
      persist();
    }
    return stale ? null : entry.weather;
  }

  /* Update a retained location's forecast without resurrecting an evicted history entry. */
  function saveWeather(city, weather) {
    const entry = places[locationKey(city)];
    if (!entry) return;
    entry.weather = weather;
    entry.cachedAt = Date.now();
    entry.stale = false;
    persist();
  }

  /* Synchronize in-memory history after another tab changes or clears saved storage 😎. */
  window.addEventListener("storage", (event) => {
    if (event.key !== storageKey && event.key !== null) return;
    places = readStorage();
    /* Refresh subscribers after accepting another tab's storage changes. */
    listeners.forEach((listener) => listener());
  });

  return {
    locationKey,
    history,
    remember,
    cachedWeather,
    saveWeather,
    /* Register lightweight observers for marker and quick-access badge updates. */
    subscribe(listener) {
      listeners.add(listener);
    },
  };
})();
