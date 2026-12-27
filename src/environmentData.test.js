import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadBiodiversityRecords,
  classifyMappedHabitat,
  analyzeElevationGrid,
  clearEnvironmentDataCache,
  createElevationSamples,
  loadSoilProfile,
  searchAlgerianLocations,
  loadAirQuality,
  loadCurrentWeather,
  loadElevationGrid,
  loadAlgerianWilayaBoundaries,
  loadOpenStreetMapFeatures,
  loadRainfallHistory,
  summarizeOpenStreetMap,
  normalizeAlgerianWilayaBoundaries
} from './environmentData.js';
import {
  deriveEnvironmentalCoupling,
  deriveSoilIndicators
} from './scienceMetrics.js';

test('elevation sampling creates a 9 by 9 grid centered on the consented location', () => {
  const samples = createElevationSamples(36.5, 3.1);

  assert.equal(samples.length, 81);
  assert.deepEqual(samples[40], { latitude: 36.5, longitude: 3.1 });
  assert.ok(samples[0].latitude < samples[40].latitude);
  assert.ok(samples[0].longitude < samples[40].longitude);
});

test('rejects coordinates outside geographic bounds', () => {
  assert.throws(() => createElevationSamples(91, 0), /valid range/);
  assert.throws(() => createElevationSamples(0, -181), /valid range/);
});

test('keeps elevation samples valid across the poles and date line', () => {
  const samples = createElevationSamples(89.999, 179.999);
  assert.ok(samples.every((sample) => sample.latitude >= -90 && sample.latitude <= 90));
  assert.ok(samples.every((sample) => sample.longitude >= -180 && sample.longitude < 180));
});

test('reports vegetation coverage only for mapped, closed land-use polygons', () => {
  const extent = 500 / 111320;
  const forest = {
    type: 'way',
    id: 1,
    tags: { landuse: 'forest' },
    geometry: [
      { lat: -extent, lon: -extent },
      { lat: -extent, lon: extent },
      { lat: extent, lon: extent },
      { lat: extent, lon: -extent },
      { lat: -extent, lon: -extent }
    ]
  };

  const summary = summarizeOpenStreetMap([forest], 0, 0);
  assert.ok(summary.vegetationCoverage > 20);
  assert.ok(summary.vegetationCoverage < 40);
  assert.equal(summarizeOpenStreetMap([], 0, 0).vegetationCoverage, null);
});

test('classifies habitats from mapped features without inventing a fallback class', () => {
  assert.equal(classifyMappedHabitat({ wetland: 1, forest: 4, sand: 0, grassland: 0 }), 'wetland');
  assert.equal(classifyMappedHabitat({ wetland: 0, forest: 0, sand: 0, grassland: 0, desert: 1 }), 'desert');
  assert.equal(classifyMappedHabitat({ wetland: 0, forest: 0, sand: 1, grassland: 0, desert: 0 }), 'sand');
  assert.equal(classifyMappedHabitat({ wetland: 0, forest: 0, sand: 0, grassland: 2 }), 'steppe');
  assert.equal(classifyMappedHabitat({ wetland: 0, forest: 0, sand: 0, grassland: 0 }), null);
});

test('normalizes only mapped Algerian wilaya relations and keeps boundary provenance', () => {
  const result = normalizeAlgerianWilayaBoundaries({
    elements: [
      {
        type: 'relation',
        id: 10,
        tags: { boundary: 'administrative', admin_level: '4', 'name:fr': 'Alger' },
        members: [{
          type: 'way',
          ref: 101,
          role: 'outer',
          geometry: [{ lat: '36.7', lon: '3.0' }, { lat: 36.8, lon: 3.1 }]
        }, {
          type: 'way',
          ref: 102,
          role: 'inner',
          geometry: [{ lat: 36.71, lon: 3.01 }, { lat: 36.72, lon: 3.02 }]
        }]
      },
      {
        type: 'relation',
        id: 11,
        tags: { boundary: 'administrative', admin_level: '6', name: 'A district' },
        members: [{
          type: 'way',
          ref: 103,
          role: 'outer',
          geometry: [{ lat: 36.7, lon: 3.0 }, { lat: 36.8, lon: 3.1 }]
        }]
      }
    ]
  });

  assert.equal(result.wilayaCount, 1);
  assert.equal(result.segmentCount, 1);
  assert.equal(result.boundaries[0].name, 'Alger');
  assert.deepEqual(result.boundaries[0].geometry[0], { lat: 36.7, lon: 3 });
  assert.match(result.interpretation, /not an official cadastral survey/);
});

test('requests relation member geometry for the wilaya boundary layer', async (t) => {
  const originalFetch = globalThis.fetch;
  clearEnvironmentDataCache();
  t.after(() => {
    globalThis.fetch = originalFetch;
    clearEnvironmentDataCache();
  });

  globalThis.fetch = async (_url, options) => {
    const query = new URLSearchParams(options.body).get('data');
    assert.match(query, /out body geom;/);
    return {
      ok: true,
      json: async () => ({
        elements: [{
          type: 'relation',
          id: 12,
          tags: { boundary: 'administrative', admin_level: '4', 'name:fr': 'Alger' },
          members: [{
            type: 'way',
            ref: 104,
            role: 'outer',
            geometry: [{ lat: 36.7, lon: 3.0 }, { lat: 36.8, lon: 3.1 }]
          }]
        }]
      })
    };
  };

  const result = await loadAlgerianWilayaBoundaries();
  assert.equal(result.segmentCount, 1);
  assert.equal(result.boundaries[0].name, 'Alger');
});

test('summarizes mapped urban, industrial and drainage features separately', () => {
  const summary = summarizeOpenStreetMap([
    { type: 'way', id: 1, tags: { landuse: 'residential' } },
    { type: 'way', id: 2, tags: { landuse: 'industrial' } },
    { type: 'way', id: 3, tags: { waterway: 'stream' } },
    { type: 'way', id: 4, tags: { highway: 'road' } }
  ], 36.5, 3.1);

  assert.equal(summary.counts.urban, 1);
  assert.equal(summary.counts.industrial, 1);
  assert.equal(summary.counts.waterways, 1);
  assert.equal(summary.counts.roads, 1);
});

test('loads weather and optional soil/wind fields from Open-Meteo', async (t) => {
  const originalFetch = globalThis.fetch;
  clearEnvironmentDataCache();
  t.after(() => {
    globalThis.fetch = originalFetch;
    clearEnvironmentDataCache();
  });

  globalThis.fetch = async (url) => {
    const requestUrl = new URL(url);
    assert.equal(requestUrl.origin, 'https://api.open-meteo.com');
    assert.equal(
      requestUrl.searchParams.get('current'),
      'temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,soil_moisture_0_to_1cm'
    );
    return {
      ok: true,
      json: async () => ({
        current: {
          temperature_2m: 19.5,
          relative_humidity_2m: 62,
          precipitation: 0.2,
          wind_speed_10m: 11,
          wind_direction_10m: 245,
          wind_gusts_10m: 18,
          cloud_cover: 45,
          soil_moisture_0_to_1cm: 0.17
        },
        hourly: {
          time: ['2026-12-01T12:00'],
          wind_speed_10m: [11],
          wind_direction_10m: [245],
          wind_gusts_10m: [18]
        },
        current_units: { precipitation: 'mm', wind_speed_10m: 'km/h' },
        timezone: 'UTC'
      })
    };
  };

  const weather = await loadCurrentWeather(12.3456, 45.6789);
  assert.equal(weather.temperature, 19.5);
  assert.equal(weather.humidity, 62);
  assert.equal(weather.precipitation, 0.2);
  assert.equal(weather.windSpeed, 11);
  assert.equal(weather.windDirection, 245);
  assert.equal(weather.windGusts, 18);
  assert.deepEqual(weather.windSeries[0], {
    time: '2026-12-01T12:00',
    speed: 11,
    directionFrom: 245,
    gusts: 18
  });
  assert.equal(weather.cloudCover, 45);
  assert.equal(weather.soilMoisture, 0.17);
});

test('loads an 81-point Open-Meteo elevation surface', async (t) => {
  const originalFetch = globalThis.fetch;
  clearEnvironmentDataCache();
  t.after(() => {
    globalThis.fetch = originalFetch;
    clearEnvironmentDataCache();
  });

  globalThis.fetch = async (url) => {
    const requestUrl = new URL(url);
    assert.match(requestUrl.pathname, /\/v1\/elevation$/);
    assert.equal(requestUrl.searchParams.get('latitude').split(',').length, 81);
    assert.equal(requestUrl.searchParams.get('longitude').split(',').length, 81);
    return { ok: true, json: async () => ({ elevation: Array.from({ length: 81 }, (_, i) => i) }) };
  };

  const terrain = await loadElevationGrid(12.3456, 45.6789);
  assert.equal(terrain.center, 40);
  assert.equal(terrain.gridSize, 9);
  assert.equal(terrain.sampleCount, 81);
});

test('loads CAMS current air quality and a pollutant time series', async (t) => {
  const originalFetch = globalThis.fetch;
  clearEnvironmentDataCache();
  t.after(() => {
    globalThis.fetch = originalFetch;
    clearEnvironmentDataCache();
  });

  globalThis.fetch = async (url) => {
    const requestUrl = new URL(url);
    assert.equal(requestUrl.origin, 'https://air-quality-api.open-meteo.com');
    assert.equal(requestUrl.searchParams.get('current'), 'pm2_5,pm10,nitrogen_dioxide,ozone');
    return {
      ok: true,
      json: async () => ({
        timezone: 'UTC',
        current: {
          time: '2026-12-01T12:00',
          pm2_5: 4.2,
          pm10: 12,
          nitrogen_dioxide: 1.1,
          ozone: 38
        },
        current_units: { pm2_5: 'μg/m³' },
        hourly: {
          time: ['2026-12-01T11:00', '2026-12-01T12:00'],
          pm2_5: [3.8, 4.2],
          pm10: [11, 12]
        }
      })
    };
  };

  const airQuality = await loadAirQuality(36.5, 3.1);
  assert.equal(airQuality.pollutants.pm25, 4.2);
  assert.equal(airQuality.pollutants.ozone, 38);
  assert.equal(airQuality.series.length, 2);
});

test('compares recent rainfall with a matching 1991–2020 reference window', async (t) => {
  const originalFetch = globalThis.fetch;
  clearEnvironmentDataCache();
  t.after(() => {
    globalThis.fetch = originalFetch;
    clearEnvironmentDataCache();
  });

  globalThis.fetch = async (url) => {
    const requestUrl = new URL(url);
    assert.equal(requestUrl.origin, 'https://archive-api.open-meteo.com');
    assert.match(requestUrl.searchParams.get('daily'), /precipitation_sum/);
    const start = new Date(`${requestUrl.searchParams.get('start_date')}T00:00:00Z`);
    const end = new Date(`${requestUrl.searchParams.get('end_date')}T00:00:00Z`);
    const dates = [];
    const precipitation = [];
    const temperature = [];
    for (const date = new Date(start); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
      const dateText = date.toISOString().slice(0, 10);
      dates.push(dateText);
      precipitation.push(
        date.getUTCFullYear() >= 2026 &&
          date >= new Date(`${requestUrl.searchParams.get('end_date')}T00:00:00Z`).setUTCDate(
            new Date(`${requestUrl.searchParams.get('end_date')}T00:00:00Z`).getUTCDate() - 29
          )
          ? 2
          : 1
      );
      temperature.push(date.getUTCFullYear() >= 2026 ? 12 : 10);
    }
    return {
      ok: true,
      json: async () => ({
        daily: {
          time: dates,
          precipitation_sum: precipitation,
          temperature_2m_mean: temperature
        }
      })
    };
  };

  const history = await loadRainfallHistory(36.5, 3.1);
  assert.equal(history.previousPeriod.rainfallMm, 30);
  assert.equal(history.recentPeriod.rainfallMm, 60);
  assert.equal(history.rainfallChangePercent, 100);
  assert.equal(history.climatology.years, 30);
  assert.equal(history.rainfallAnomalyPercent, 100);
  assert.equal(history.temperatureAnomaly, 2);
});

test('derives slope and downhill flow accumulation from real elevation samples', () => {
  const values = Array.from({ length: 25 }, (_, index) => 100 - Math.floor(index / 5) * 10);
  const analysis = analyzeElevationGrid({
    gridSize: 5,
    radiusMeters: 200,
    values
  });
  assert.ok(analysis.meanSlopeDegrees > 0);
  assert.ok(analysis.maxSlopeDegrees >= analysis.meanSlopeDegrees);
  assert.ok(Math.max(...analysis.accumulation) > 1);
  assert.equal(analyzeElevationGrid(null), null);
});

test('sends nearby feature queries to Overpass as POST data', async (t) => {
  const originalFetch = globalThis.fetch;
  clearEnvironmentDataCache();
  t.after(() => {
    globalThis.fetch = originalFetch;
    clearEnvironmentDataCache();
  });

  globalThis.fetch = async (url, options) => {
    assert.match(String(url), /overpass-api\.de\/api\/interpreter$/);
    assert.equal(options.method, 'POST');
    assert.match(options.body.get('data'), /around:1200,12\.3456,45\.6789/);
    return { ok: true, json: async () => ({ elements: [] }) };
  };

  const response = await loadOpenStreetMapFeatures(12.3456, 45.6789);
  assert.deepEqual(response.elements, []);
});

test('falls back across public Overpass instances after rate limits', async (t) => {
  const originalFetch = globalThis.fetch;
  clearEnvironmentDataCache();
  t.after(() => {
    globalThis.fetch = originalFetch;
    clearEnvironmentDataCache();
  });
  const requests = [];
  globalThis.fetch = async (url) => {
    requests.push(String(url));
    if (requests.length < 3) return { ok: false, status: 429 };
    return { ok: true, json: async () => ({ elements: [] }) };
  };

  const response = await loadOpenStreetMapFeatures(12.3456, 45.6789);
  assert.equal(requests.length, 3);
  assert.match(requests[2], /overpass\.private\.coffee/);
  assert.deepEqual(response.elements, []);
});

test('searches Algerian place names and returns both geocoder matches', async (t) => {
  const originalFetch = globalThis.fetch;
  clearEnvironmentDataCache();
  t.after(() => {
    globalThis.fetch = originalFetch;
    clearEnvironmentDataCache();
  });
  globalThis.fetch = async (url) => {
    const requestUrl = new URL(url);
    if (requestUrl.hostname === 'geocoding-api.open-meteo.com') {
      return {
        ok: true,
        json: async () => ({
          results: [{
            id: 1,
            name: "M'Sila",
            latitude: 35.70889,
            longitude: 4.53722,
            country_code: 'DZ',
            country: 'Algeria',
            admin1: "M'Sila",
            feature_code: 'PPLA'
          }]
        })
      };
    }
    return {
      ok: true,
      json: async () => [{
        place_id: 2,
        name: "M'Sila",
        lat: '35.70890',
        lon: '4.53721',
        address: { country_code: 'dz', country: 'Algeria', state: "M'Sila" }
      }]
    };
  };

  const places = await searchAlgerianLocations("M'Sila", 'fr');
  assert.equal(places.length, 1);
  assert.equal(places[0].name, "M'Sila");
  assert.equal(places[0].admin, "M'Sila");
  assert.equal(places[0].latitude, 35.70889);
});

test('loads SoilGrids profiles with unit scaling and source metadata', async (t) => {
  const originalFetch = globalThis.fetch;
  clearEnvironmentDataCache();
  t.after(() => {
    globalThis.fetch = originalFetch;
    clearEnvironmentDataCache();
  });
  globalThis.fetch = async (url) => {
    const requestUrl = new URL(url);
    assert.equal(requestUrl.origin, 'https://rest.isric.org');
    assert.equal(requestUrl.searchParams.getAll('depth').length, 6);
    return {
      ok: true,
      json: async () => ({
        properties: {
          layers: [
            {
              name: 'sand',
              unit_measure: { d_factor: 10 },
              depths: [{ label: '0-5cm', values: { mean: 650 } }]
            },
            {
              name: 'clay',
              unit_measure: { d_factor: 10 },
              depths: [{ label: '0-5cm', values: { mean: 180 } }]
            },
            {
              name: 'silt',
              unit_measure: { d_factor: 10 },
              depths: [{ label: '0-5cm', values: { mean: 170 } }]
            },
            {
              name: 'soc',
              unit_measure: { d_factor: 10 },
              depths: [{ label: '0-5cm', values: { mean: 230 } }]
            }
          ]
        }
      })
    };
  };
  const soil = await loadSoilProfile(36.5, 3.1);
  assert.equal(soil.profile[0].values.sand, 65);
  assert.equal(soil.profile[0].values.soc, 23);
  assert.equal(soil.resolution, '250 m nominal grid');
});

test('loads biodiversity records without returning occurrence coordinates', async (t) => {
  const originalFetch = globalThis.fetch;
  clearEnvironmentDataCache();
  t.after(() => {
    globalThis.fetch = originalFetch;
    clearEnvironmentDataCache();
  });
  globalThis.fetch = async (url) => {
    const requestUrl = new URL(url);
    if (requestUrl.pathname.endsWith('/vernacularNames')) {
      return {
        ok: true,
        json: async () => ({
          results: [
            { language: 'ara', vernacularName: 'أرز الأطلس' },
            { language: 'fra', vernacularName: 'Cèdre de l’Atlas' }
          ]
        })
      };
    }
    const kingdomKey = Number(requestUrl.searchParams.get('kingdomKey'));
    return {
      ok: true,
      json: async () => ({
        count: 1,
        results: [{
          speciesKey: kingdomKey === 6 ? 5284702 : 2435099,
          species: kingdomKey === 6 ? 'Cedrus atlantica' : 'Gazella cuvieri',
          kingdom: kingdomKey === 6 ? 'Plantae' : 'Animalia',
          class: kingdomKey === 6 ? 'Pinopsida' : 'Mammalia',
          eventDate: '2024-04-12',
          decimalLatitude: 36.5001,
          decimalLongitude: 3.1001,
          iucnRedListCategory: 'EN',
          license: 'CC_BY_4_0'
        }]
      })
    };
  };
  const data = await loadBiodiversityRecords(36.5, 3.1, 1200);
  assert.equal(data.records.length, 2);
  assert.equal(data.records[0].commonNames.ar, 'أرز الأطلس');
  assert.equal(data.records.some((record) => 'decimalLatitude' in record), false);
  assert.equal(data.records.some((record) => 'decimalLongitude' in record), false);
});

test('derives transparent soil and environmental coupling without inventing missing values', () => {
  const indicators = deriveSoilIndicators({
    profile: [{
      depth: '0-5cm',
      values: { sand: 65, silt: 17, clay: 18, soc: 23 }
    }]
  });
  assert.equal(indicators.textureClass, 'sand-rich');
  assert.equal(indicators.infiltrationProxy, 48.25);
  const coupling = deriveEnvironmentalCoupling({
    soilIndicators: indicators,
    soilMoisture: 0.1,
    temperature: 35,
    rainfallIntensity: 60,
    slopeDegrees: 18,
    vegetationDensity: 50,
    maximumFlowAccumulation: 25
  });
  assert.ok(coupling.runoffMultiplier > 0 && coupling.runoffMultiplier <= 1);
  assert.ok(coupling.erosionExposure > 0 && coupling.erosionExposure <= 100);
  assert.ok(coupling.floodExposure > 0 && coupling.floodExposure <= 100);
  assert.ok(coupling.soilMoistureStress > 0 && coupling.soilMoistureStress <= 100);
  assert.equal(deriveSoilIndicators(null).infiltrationProxy, null);
  assert.equal(deriveEnvironmentalCoupling({
    soilIndicators: indicators,
    temperature: 20,
    rainfallIntensity: 0,
    slopeDegrees: 0,
    vegetationDensity: 50
  }).runoffMultiplier, null);
});
