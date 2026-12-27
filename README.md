# ECO VISION AI

An Algerian environmental GIS application built around a CesiumJS 3D globe.
It combines real satellite imagery and global elevation terrain with
consented GPS, Algerian place search, public environmental datasets, GIS
overlays, and explicitly labeled scenario simulations.

## Run and verify

```sh
npm install
npm run dev
```

In a second terminal, start the API server:

```sh
npm run server
```

The Vite development server proxies `/api` to port `3001`. For a production
build, set the server environment variables below, then run:

```sh
npm run build
npm start
npm test
```

## OpenAI environmental assistant

The React client calls the same-origin `POST /api/ai/chat` endpoint. The
Express server uses the official OpenAI SDK and Responses API; the OpenAI key
is only read by the server and is never included in frontend bundles or
requests. The API validates bounded messages, language, location coordinates,
layer identifiers and context size, and rate-limits assistant requests.
`OPENAI_MODEL` selects the model and defaults to `gpt-4.1-mini`.
The limiter is in-memory (20 requests per IP per 15 minutes); a public
multi-instance deployment should add authentication and a shared rate-limit
store. Set `TRUST_PROXY_HOPS` only to the exact trusted reverse-proxy hop count
when running behind a proxy.

For local use, copy `.env.example` to `.env` and set `OPENAI_API_KEY` there.
Keep `.env` private; it is ignored by Git. Environmental context is assembled
from data already loaded in the browser and includes source/time metadata,
selected region/location, active layers, chart values, and explicitly labeled
simulation outputs. Missing sources are omitted. Biodiversity occurrence
coordinates are not forwarded. Responses can suggest validated map/layer
actions, but the user must select an action before it changes the map.

Backend validation and API route tests do not require an OpenAI key. A real
assistant response requires a valid `OPENAI_API_KEY`, network access to the
OpenAI API, and a model available to that account. No generated AI response is
stubbed in tests.

```sh
cp .env.example .env
# Edit .env and set OPENAI_API_KEY using a secure local editor.
```

## Run and verify environmental data

```sh
node --test src/environmentData.test.js src/environmentalContext.test.js
npm test
npm run build
```

## Location and privacy

The browser location permission prompt is requested only after the user selects
**Detect My Location**. Manual coordinates are also supported. A selected
location is held in page memory, sent to the data providers below, and is not
saved to browser storage. **Clear location data** also clears the in-memory
request cache. Coordinates appear in an export only after the user chooses to
download or print a report. When the user submits an assistant question,
selected coordinates and loaded environmental context are sent to OpenAI for
that request; Responses API storage is disabled.

## Data sources and scientific interpretation

| Source | Data shown | Resolution / interpretation |
| --- | --- | --- |
| [Open-Meteo Forecast API](https://open-meteo.com/en/docs) | Current model temperature, relative humidity, precipitation, wind speed/direction, cloud cover and optional top-centimetre soil moisture | Model output at a location, not a local sensor measurement; unavailable variables remain blank. |
| [CAMS air-quality data via Open-Meteo](https://open-meteo.com/en/docs/air-quality-api) | PM₂.₅, PM₁₀, NO₂ and O₃; hourly PM₂.₅/PM₁₀ series | Atmospheric-composition model output (about 11 km in the European domain or 45 km globally, depending on domain), not a monitoring-station reading. |
| [Open-Meteo Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api) | Daily precipitation and mean temperature over the latest 60 available days, plus the matching 30-day calendar window in 1991–2020 | Archive/reanalysis, with model-dependent grid spacing. The displayed anomaly is recent 30-day reanalysis minus the average matching 30-day window in the 1991–2020 reanalysis reference. It is not a station observation or an official local climate normal. |
| [Open-Meteo Elevation API](https://open-meteo.com/en/docs/elevation-api), using Copernicus DEM GLO-90 | 9 × 9 elevation samples within 900 m of the selected point; interpolated terrain, slope and illustrative downhill paths | DEM source resolution is about 90 m; this app samples the service at roughly 225 m spacing. Slope and flow accumulation are derived from these samples. |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) via public Overpass API | Nearby mapped land use, vegetation polygons, water features, waterways, urban/industrial polygons and roads | Vector mapping within a 1.2 km query radius; map coverage is incomplete and Overpass can rate-limit requests. © OpenStreetMap contributors, ODbL. |
| [OpenStreetMap administrative relations](https://www.openstreetmap.org/copyright) via public Overpass API | On-demand Algerian admin-level-4 boundary relations and segments | Community-maintained mapping, not an official cadastral survey; returned relations can include subregional units, so the count is not an official wilaya total. Availability and coverage vary. © OpenStreetMap contributors, ODbL. |
| OpenStreetMap standard map embed | Interactive map centered on a selected location | Standard OSM map tiles, not satellite imagery. |
| [ArcGIS World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9) | Global satellite/aerial basemap | Public ArcGIS MapServer; imagery dates and resolution vary by location. Provider attribution is displayed in the globe. |
| [ArcGIS World Elevation](https://elevation3d.arcgis.com/arcgis/rest/services/WorldElevation3D/Terrain3D/ImageServer) | Progressive global terrain mesh for the Cesium globe | Public tiled elevation ImageServer; compiled from multiple sources with variable coverage/resolution. Provider attribution is displayed in the globe. No client API key is configured or required by the current public endpoints. |

Weather and air-quality values are remotely modelled estimates. Elevation is
sampled public DEM data. Vegetation coverage is estimated from closed mapped
OSM land-use polygons; it is **not NDVI**. No satellite imagery/NDVI provider
is configured, so that layer is explicitly unavailable. Soil moisture is
shown only when the weather model returns it. Missing or failed sources are
reported rather than filled with fabricated measurements.

## CesiumJS geographical globe

The main viewport is CesiumJS, not the former procedural Three.js landscape.
It starts focused on Algeria and renders ArcGIS World Imagery with
ArcGIS World Elevation terrain. Cesium progressively loads imagery/elevation
tiles as the camera zooms. Its camera supports globe navigation, orbit,
tilt, heading, zoom, and smooth fly-to transitions. Place search, GPS, and
ecosystem selection move the globe to the selected coordinates or region.

The imagery and elevation services were checked as public, CORS-enabled
endpoints during implementation. They are external services and can still
rate-limit, change access rules, or be unavailable. If terrain initialization
fails, the globe keeps the satellite basemap and reports that elevation is
unavailable; it does not replace missing terrain with generated relief. If
Cesium/WebGL 2 cannot initialize or its context does not recover, the viewport
offers a 2D OpenStreetMap fallback. Rendering resolution and terrain
screen-space detail adapt to device/GPU capabilities. Cesium's imagery and
terrain credits remain visible.

The existing Open-Meteo elevation grid remains a separate local 9 × 9 DEM
sample overlay around the selected location. OSM water/land-use geometry is
rendered at its mapped coordinates. The optional **Wilaya boundaries** layer
requests available Algeria admin-level-4 relations from Overpass; the app
shows the count actually returned, labels it as mapped relations (not an
official wilaya total), and does not claim missing boundaries or legal
precision. Search remains geocoder-based and accepts place names and
coordinates.

Environmental forecast, air-quality, soil and weather values are point-model
outputs, not continuous raster surfaces. They are labeled at the selected
coordinate instead of being stretched across the globe. Wind arrows show the
selected point's modeled direction; their display length is illustrative, not
a trajectory forecast. Pollution dispersion and runoff are separate,
hypothetical scenario layers. Runoff paths are derived from the loaded local
DEM grid. GBIF record coordinates remain withheld, so occurrence counts are
not plotted as false point locations.

Pollution dispersion, its concentration field, rainfall runoff paths,
vegetation density/seasonal stress, fire and the ecosystem-health score are
illustrative scenario outputs; they are not calibrated or scientifically
validated forecasts. The runoff lines follow the steepest lower sampled DEM
neighbor, not a full hydrological model. The health-score formula and
data/model distinctions are disclosed in the interface. The historical
timeline covers the available daily archive series; chart gaps remain gaps.

## Research interface

- Toggle air quality, rainfall, temperature/humidity, vegetation, soil
  moisture, elevation, slope, mapped water/drainage, land use, urban/
  industrial polygons, and available wilaya boundaries. Point outputs are
  labeled as point data, not rasters.
- Change between aerial, ground, satellite, and fly-to views; drag to orbit,
  pan, tilt, and zoom on the globe. GPS, search results, and region selection
  smoothly move the camera.
- Configure hypothetical PM₂.₅/PM₁₀, wind speed/direction and a relative
  emission-source position. The plume is explicitly an illustration.
- Configure rainfall intensity and view DEM-derived runoff only when an
  elevation grid is available.
- Adjust vegetation display density and seasonal appearance; existing drought,
  warming, reduced-rainfall, fire, desertification and pollution scenarios
  remain available.
- Scrub the daily historical timeline and compare archived rainfall and
  temperature, air-quality trends, current model values and the model-based
  1991–2020 reference.
- Download CSV data or use **Print / Save as PDF** in the browser.
- English, French and Arabic interface options are available; Arabic switches
  the page to right-to-left layout.

## Public-source availability

The no-key Open-Meteo forecast, air-quality, elevation and archive endpoints
were verified with public Algerian coordinates during development. OSM feature
queries use three public Overpass instances as fallbacks, but public instances
may still be busy or return HTTP 429; the interface reports that source as
unavailable when all retries fail.
