"use strict";

function selectCountry(id) {
  const country = countries.find((country) => country.id === id) ?? null;
  map.selectCountry(country);
}
