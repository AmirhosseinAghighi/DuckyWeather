"use strict";

function selectCountry(id) {
  const country = countries.find((country) => country.id === id) ?? null;
  map.selectCountry(country);
}

const search = document.querySelector(".search");
const cityInput = document.getElementById("city");
const resultsPanel = document.getElementById("search-results");
const resultsList = document.getElementById("city-results");
const searchMessage = document.getElementById("search-message");
const searchStatus = document.getElementById("search-status");
const searchButton = search.querySelector("button");
let searchTimer;
let searchController;
let searchVersion = 0;
let cityResults = [];
let activeResult = -1;
let composing = false;

function cancelSearch() {
  clearTimeout(searchTimer);
  searchController?.abort();
  searchVersion++;
  cityInput.removeAttribute("aria-busy");
}

function closeResults() {
  cancelSearch();
  resultsPanel.hidden = true;
  cityInput.setAttribute("aria-expanded", "false");
  cityInput.removeAttribute("aria-activedescendant");
  activeResult = -1;
  for (const option of resultsList.children) option.setAttribute("aria-selected", "false");
}

function openResults() {
  const availableHeight = search.getBoundingClientRect().top - 20;
  resultsPanel.style.setProperty("--results-height", `${Math.max(80, availableHeight)}px`);
  resultsPanel.hidden = false;
  cityInput.setAttribute("aria-expanded", "true");
}

function showSearchMessage(message) {
  resultsList.replaceChildren();
  searchMessage.textContent = message;
  searchMessage.hidden = false;
  searchStatus.textContent = message;
  openResults();
}

function setActiveResult(index) {
  activeResult = index;
  for (const [position, option] of [...resultsList.children].entries()) {
    option.setAttribute("aria-selected", String(position === index));
  }
  const option = resultsList.children[index];
  if (option) {
    cityInput.setAttribute("aria-activedescendant", option.id);
    // Scroll only the menu, keeping the page and input stationary.
    const top = option.offsetTop;
    const bottom = top + option.offsetHeight;
    if (top < resultsPanel.scrollTop) resultsPanel.scrollTop = top;
    else if (bottom > resultsPanel.scrollTop + resultsPanel.clientHeight) {
      resultsPanel.scrollTop = bottom - resultsPanel.clientHeight;
    }
  }
}

function chooseCity(index) {
  const city = cityResults[index];
  if (!city) return;
  cityInput.value = city.name;
  closeResults();
  cityResults = [];
  searchStatus.textContent = `${city.name} انتخاب شد.`;
  showCityWeather(city);
}

function renderResults() {
  resultsList.replaceChildren();
  searchMessage.hidden = true;
  cityResults.forEach((city, index) => {
    const option = document.createElement("li");
    option.id = `city-option-${index}`;
    option.className = "city-option";
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", "false");
    option.dir = "auto";
    const name = document.createElement("span");
    name.textContent = city.name;
    const location = document.createElement("small");
    location.textContent = [...new Set([city.admin1, city.country].filter(Boolean))].join("، ");
    option.append(name, location);
    option.addEventListener("pointerdown", (event) => event.preventDefault());
    option.addEventListener("click", () => chooseCity(index));
    resultsList.append(option);
  });
  openResults();
  searchStatus.textContent = `${toPersianDigits(cityResults.length)} شهر پیدا شد. با کلیدهای بالا و پایین بینشون جابه‌جا شو و با اینتر انتخاب کن.`;
}

function uniqueCities(results) {
  const unique = [];
  const radians = Math.PI / 180;
  const normalize = (value) => String(value ?? "").normalize("NFKC").trim().toLocaleLowerCase()
    .replace(/ي/g, "ی").replace(/ك/g, "ک");
  const priority = (city) => city.feature_code === "PPLC" ? 3
    : city.feature_code?.startsWith("PPLA") ? 2 : city.feature_code === "PPLX" ? 0 : 1;

  for (const city of results) {
    if (typeof city.name !== "string" || !Number.isFinite(city.latitude) || !Number.isFinite(city.longitude)) continue;
    const duplicate = unique.findIndex((other) => {
      if (city.id != null && city.id === other.id) return true;
      if (normalize(city.name) !== normalize(other.name) ||
          normalize(city.country_code ?? city.country) !== normalize(other.country_code ?? other.country) ||
          normalize(city.admin1_id ?? city.admin1) !== normalize(other.admin1_id ?? other.admin1)) return false;
      const latitudeDelta = (city.latitude - other.latitude) * radians;
      const longitudeDelta = (city.longitude - other.longitude) * radians;
      const distance = Math.sin(latitudeDelta / 2) ** 2 +
        Math.cos(city.latitude * radians) * Math.cos(other.latitude * radians) * Math.sin(longitudeDelta / 2) ** 2;
      // GeoNames can list a city and its sections under the same display name.
      return 2 * 6371 * Math.asin(Math.sqrt(Math.min(1, distance))) <= 25;
    });
    if (duplicate === -1) unique.push(city);
    else if (priority(city) > priority(unique[duplicate]) ||
      (priority(city) === priority(unique[duplicate]) && (city.population ?? 0) > (unique[duplicate].population ?? 0))) {
      unique[duplicate] = city;
    }
  }
  return unique.slice(0, 5);
}

async function searchCities(selectFirst = false) {
  cancelSearch();
  const query = cityInput.value.trim();
  if (composing) return;
  if (query.length < 2) {
    closeResults();
    cityResults = [];
    if (selectFirst) {
      cityInput.setAttribute("aria-invalid", "true");
      cityInput.setAttribute("aria-describedby", "search-message");
      showSearchMessage(query ? "حداقل دو حرف از اسم شهر رو بنویس." : "اول اسم یه شهر رو بنویس.");
    }
    return;
  }
  cityInput.removeAttribute("aria-invalid");
  cityInput.removeAttribute("aria-describedby");
  const version = searchVersion;
  searchController = new AbortController();
  cityResults = [];
  activeResult = -1;
  cityInput.removeAttribute("aria-activedescendant");
  cityInput.setAttribute("aria-busy", "true");
  showSearchMessage("داریم شهر رو پیدا می‌کنیم…");
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.search = new URLSearchParams({ name: query, count: "5", language: "fa" });
  try {
    const response = await fetch(url, { signal: searchController.signal });
    if (!response.ok) throw new Error("City search failed");
    const data = await response.json();
    if (version !== searchVersion) return;
    if (data.error) throw new Error("City search failed");
    cityResults = uniqueCities(data.results ?? []);
    if (cityResults.length) {
      if (selectFirst || cityResults.length === 1) chooseCity(0);
      else renderResults();
    }
    else showSearchMessage("شهری با این اسم پیدا نشد. یه اسم دیگه امتحان کن.");
  } catch (error) {
    if (error.name === "AbortError" || version !== searchVersion) return;
    showSearchMessage("جست‌وجو انجام نشد. دوباره امتحان کن.");
  } finally {
    if (version === searchVersion) cityInput.removeAttribute("aria-busy");
  }
}

function scheduleSearch() {
  cityInput.removeAttribute("aria-invalid");
  cityInput.removeAttribute("aria-describedby");
  closeResults();
  cityResults = [];
  searchStatus.textContent = "";
  if (composing || cityInput.value.trim().length < 2) return;
  searchTimer = setTimeout(searchCities, 300);
}

cityInput.addEventListener("input", scheduleSearch);
cityInput.addEventListener("compositionstart", () => {
  composing = true;
  closeResults();
});
cityInput.addEventListener("compositionend", () => {
  composing = false;
  scheduleSearch();
});
cityInput.addEventListener("keydown", (event) => {
  if (event.isComposing || composing) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closeResults();
  } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    if (!cityResults.length) {
      if (!cityInput.hasAttribute("aria-busy")) searchCities();
      return;
    }
    openResults();
    const direction = event.key === "ArrowDown" ? 1 : -1;
    const next = activeResult === -1
      ? (direction === 1 ? 0 : cityResults.length - 1)
      : (activeResult + direction + cityResults.length) % cityResults.length;
    setActiveResult(next);
  } else if (event.key === "Enter") {
    event.preventDefault();
    if (!resultsPanel.hidden && cityResults.length) chooseCity(activeResult < 0 ? 0 : activeResult);
    else searchCities(true);
  }
});
cityInput.addEventListener("focus", () => {
  if (cityResults.length) renderResults();
});
searchButton.addEventListener("click", () => {
  cityInput.focus({ preventScroll: true });
  if (activeResult >= 0 && !resultsPanel.hidden) chooseCity(activeResult);
  else if (!resultsPanel.hidden && cityResults.length) chooseCity(0);
  else searchCities(true);
});
search.addEventListener("focusout", (event) => {
  if (!search.contains(event.relatedTarget)) closeResults();
});
document.addEventListener("pointerdown", (event) => {
  if (!search.contains(event.target)) closeResults();
});
window.addEventListener("resize", () => {
  if (!resultsPanel.hidden) openResults();
});

document.getElementById("globe").addEventListener("cityselect", (event) => {
  closeResults();
  showCityWeather(event.detail);
});

const recentLocations = document.getElementById("recent-locations");

function renderRecentLocations() {
  const cities = placeStore.history();
  recentLocations.replaceChildren();
  recentLocations.hidden = cities.length === 0;
  for (const city of cities) {
    const badge = document.createElement("button");
    badge.type = "button";
    badge.className = "location-badge";
    badge.textContent = city.name;
    badge.dir = "auto";
    badge.title = [city.name, city.admin1, city.country].filter(Boolean).join("، ");
    badge.setAttribute("aria-label", `دیدن آب‌وهوای ${city.name}`);
    badge.addEventListener("click", () => {
      closeResults();
      showCityWeather(city);
    });
    recentLocations.append(badge);
  }
}

placeStore.subscribe(renderRecentLocations);
renderRecentLocations();
