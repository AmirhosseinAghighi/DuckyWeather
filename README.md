# Ducky Weather

> **For the exam reviewer:** Please read [Midterm-Explanation.md](Midterm-Explanation.md) first. It explains how the project meets the midterm requirements and which files to review.

A Persian weather app with a rotatable globe, city search, and a seven-day forecast. Built with HTML, CSS, and plain JavaScript. The interface is right-to-left and uses Persian text and digits.

## Run locally

From the project directory, start a static server:

```sh
python3 -m http.server 8000
```

Open [localhost:8000](http://localhost:8000). There are no packages to install, no build step, and no API key to configure. Search and fresh forecasts need an internet connection.

## Using the app

- Search for a city. Suggestions appear above the search field after a short typing delay. Use the arrow keys to choose a result and Enter to open it, or click a suggestion. A search with only one result opens it automatically.
- Drag the globe to rotate it, or focus it and use the arrow keys. Automatic rotation pauses after you interact with it.
- Open a recent location from its globe marker or the badges below the search field. With no saved locations, the globe shows Tehran.
- The results page shows current conditions, temperature, feels-like temperature, humidity, wind, daily highs and lows, and a seven-day forecast. Switch between Celsius and Fahrenheit beside the city name.

The transition to results moves the globe and reveals the weather sections in sequence. Skeleton placeholders keep the layout in place while the forecast loads. On screens below 600px, forecast cards stack vertically.

## Saved locations and forecasts

The app keeps the last six selected locations in `localStorage`, under `ducky-weather.places.v1`. Each entry is keyed by its latitude and longitude and includes the location details, forecast, and timestamps.

Forecasts are reused for 30 minutes. After that, the app marks the saved forecast as stale and requests a replacement when the location is opened again. Results loaded from a valid cache show a small label. Temperature data stays in Celsius in storage; changing the display unit does not request another forecast.

The selected temperature unit is saved separately under `ducky-weather.temperature-unit`. If browser storage is unavailable, the app keeps location data in memory for the current page session.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page structure, controls, and script and stylesheet loading. |
| `style.css` | RTL layout, responsive styles, loading placeholders, and page transitions. |
| `script.js` | Search input, suggestions, keyboard navigation, and location selection. |
| `weather.js` | Forecast requests, result rendering, temperature units, and transitions between views. |
| `places.js` | Recent locations and forecast caching. |
| `map.js` | Canvas globe rendering, rotation, geographic selection, and location markers. |
| `geography.js` | Embedded geographic boundary data used to draw the globe. |
| `effects/` | Weather overlays and their shared runtime. |
| `weather.svg` | App logo. |
| `fonts/` | Local font assets and their license. |

## Weather effects

Effects appear over the globe on the results page and fade in according to the selected city's **current** conditions. They include rain on glass, sunlight, partial cloud cover, overcast skies, fog, snow, wind, and lightning. Wind can appear alongside another effect. Motion is reduced when the browser's reduced-motion preference is enabled.

`effects/effects.js` and `effects/effects.css` provide the shared runtime and overlay styles. Rain lives in `effects/rain.js` and `effects/rain.css`; the other effects each have their own directory with matching JavaScript and CSS files.

To disable an individual effect, remove its script and stylesheet tags from `index.html`. Keep the shared runtime for the remaining effects.

## Data and fonts

- [Open-Meteo Geocoding](https://open-meteo.com/en/docs/geocoding-api) provides city search, using GeoNames location data. Requests use `language=fa` and return up to five suggestions.
- [Open-Meteo Forecast](https://open-meteo.com/en/docs) provides current conditions and seven days of forecasts, using the selected location's timezone.
- [Natural Earth](https://www.naturalearthdata.com/) provides the geographic boundaries used by the globe.
- [Vazirmatn](https://fonts.google.com/specimen/Vazirmatn) is loaded through Google Fonts for Persian text. DM Sans is served from the local `fonts/` directory.
