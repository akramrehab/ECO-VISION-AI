const WEATHER_TTL = 10 * 60 * 1000;
const AIR_QUALITY_TTL = 60 * 60 * 1000;
const HISTORY_TTL = 6 * 60 * 60 * 1000;
const MAP_TTL = 6 * 60 * 60 * 1000;
const ELEVATION_TTL = 24 * 60 * 60 * 1000;
const GEOCODING_TTL = 24 * 60 * 60 * 1000;
const SOIL_TTL = 7 * 24 * 60 * 60 * 1000;
const BIODIVERSITY_TTL = 24 * 60 * 60 * 1000;
const WILAYA_BOUNDARY_TTL = 7 * 24 * 60 * 60 * 1000;
let wilayaBoundaryCache;
export const ELEVATION_GRID_SIZE = 9;
export const ELEVATION_RADIUS_METERS = 900;
export const DEFAULT_SEARCH_RADIUS_METERS = 1200;
const responseCache = new Map();

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const cacheKeyFor = (prefix, latitude, longitude) =>
  `${prefix}:${latitude.toFixed(4)},${longitude.toFixed(4)}`;

function cacheValue(key, value, ttl) {
  if (responseCache.size >= 32) {
    responseCache.delete(responseCache.keys().next().value);
  }
  responseCache.set(key, { value, expiresAt: Date.now() + ttl });
}

async function fetchJson(url, signal, key, ttl, postBody) {
  const cached = responseCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const request = postBody
    ? {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'
        },
        body: new URLSearchParams({ data: postBody }),
        signal
      }
    : { headers: { Accept: 'application/json' }, signal };
  const response = await fetch(url, request);
  if (!response.ok) {
    throw new Error(`Service returned HTTP ${response.status}.`);
  }

  const data = await response.json();
  if (data?.error) {
    throw new Error(data.reason || 'The data service rejected the request.');
  }

  cacheValue(key, data, ttl);
  return data;
}

function assertCoordinatePair(latitude, longitude) {
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw new Error('Latitude or longitude is outside the valid range.');
  }
}

function normalizeLongitude(longitude) {
  if (longitude >= -180 && longitude < 180) return longitude;
  return ((longitude + 180) % 360 + 360) % 360 - 180;
}

function normalizeGeocoderResult(result, provider) {
  const rawLatitude = result.latitude ?? result.lat;
  const rawLongitude = result.longitude ?? result.lon;
  if (rawLatitude == null || rawLongitude == null) return null;
  const latitude = Number(rawLatitude);
  const longitude = Number(rawLongitude);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  const address = result.address || {};
  const name = result.name || address.city || address.town || address.village ||
    address.municipality || address.county || address.state || result.display_name;
  if (!name) return null;
  const admin = result.admin1 || address.state || address.province || address.county || '';
  const country = result.country || address.country || 'Algeria';

  return {
    id: `${provider}:${result.id ?? `${latitude.toFixed(5)},${longitude.toFixed(5)}`}`,
    name: String(name),
    admin: String(admin),
    country: String(country),
    label: [name, admin, country].filter(Boolean).join(', '),
    feature: result.feature_code || result.type || result.addresstype || result.class || 'place',
    latitude,
    longitude,
    source: provider
  };
}

export async function searchAlgerianLocations(query, language = 'en', signal) {
  const name = String(query || '').trim();
  if (name.length < 2 || name.length > 120) {
    throw new Error('Enter a place name between 2 and 120 characters.');
  }
  const locale = ['fr', 'ar'].includes(language) ? language : 'en';
  const encodedName = name.toLocaleLowerCase();
  const openMeteoParams = new URLSearchParams({
    name,
    count: '8',
    language: locale,
    format: 'json',
    countryCode: 'DZ'
  });
  const nominatimParams = new URLSearchParams({
    q: `${name}, Algeria`,
    countrycodes: 'dz',
    format: 'jsonv2',
    addressdetails: '1',
    limit: '8'
  });
  const results = await Promise.allSettled([
    fetchJson(
      `https://geocoding-api.open-meteo.com/v1/search?${openMeteoParams}`,
      signal,
      `geocode:open-meteo:${locale}:${encodedName}`,
      GEOCODING_TTL
    ),
    fetchJson(
      `https://nominatim.openstreetmap.org/search?${nominatimParams}`,
      signal,
      `geocode:nominatim:${encodedName}`,
      GEOCODING_TTL
    )
  ]);
  if (signal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError');

  const places = [];
  const errors = [];
  const openMeteo = results[0];
  const nominatim = results[1];
  if (openMeteo.status === 'fulfilled') {
    for (const result of openMeteo.value.results || []) {
      if (result.country_code !== 'DZ') continue;
      const place = normalizeGeocoderResult(result, 'Open-Meteo geocoding');
      if (place) places.push(place);
    }
  } else {
    errors.push(`Open-Meteo: ${openMeteo.reason?.message || 'unavailable'}`);
  }
  if (nominatim.status === 'fulfilled') {
    for (const result of nominatim.value || []) {
      if ((result.address?.country_code || '').toLowerCase() !== 'dz') continue;
      const place = normalizeGeocoderResult(result, 'OpenStreetMap Nominatim');
      if (place) places.push(place);
    }
  } else if (nominatim.reason?.name !== 'AbortError') {
    errors.push(`OpenStreetMap: ${nominatim.reason?.message || 'unavailable'}`);
  }

  if (!places.length && errors.length === results.length) {
    throw new Error(`Place search is unavailable. ${errors.join(' · ')}`);
  }
  const uniquePlaces = [];
  for (const place of places) {
    const duplicate = uniquePlaces.some((candidate) => {
      const northSouth = (candidate.latitude - place.latitude) * 111320;
      const eastWest = (candidate.longitude - place.longitude) *
        111320 * Math.cos(place.latitude * Math.PI / 180);
      return Math.hypot(northSouth, eastWest) < 250 &&
        candidate.name.toLocaleLowerCase() === place.name.toLocaleLowerCase();
    });
    if (!duplicate) uniquePlaces.push(place);
  }

  if (!uniquePlaces.length && errors.length) {
    throw new Error(`Place search returned no results. ${errors.join(' · ')}`);
  }
  return uniquePlaces.slice(0, 12);
}

export function createElevationSamples(
  latitude,
  longitude,
  radiusMeters = ELEVATION_RADIUS_METERS
) {
  assertCoordinatePair(latitude, longitude);
  const latitudeStep = (radiusMeters / 4) / 111320;
  const longitudeStep = latitudeStep / Math.max(Math.cos(latitude * Math.PI / 180), 0.01);
  const samples = [];

  for (let row = 0; row < ELEVATION_GRID_SIZE; row += 1) {
    for (let column = 0; column < ELEVATION_GRID_SIZE; column += 1) {
      samples.push({
        latitude: Math.max(
          -90,
          Math.min(90, latitude + (row - (ELEVATION_GRID_SIZE - 1) / 2) * latitudeStep)
        ),
        longitude: normalizeLongitude(
          longitude + (column - (ELEVATION_GRID_SIZE - 1) / 2) * longitudeStep
        )
      });
    }
  }

  return samples;
}

export async function loadCurrentWeather(latitude, longitude, signal) {
  assertCoordinatePair(latitude, longitude);
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: [
      'temperature_2m',
      'relative_humidity_2m',
      'precipitation',
      'wind_speed_10m',
      'wind_direction_10m',
      'wind_gusts_10m',
      'cloud_cover',
      'soil_moisture_0_to_1cm'
    ].join(','),
    hourly: 'wind_speed_10m,wind_direction_10m,wind_gusts_10m',
    forecast_days: '2',
    timezone: 'auto'
  });
  const key = cacheKeyFor('weather', latitude, longitude);
  const data = await fetchJson(`https://api.open-meteo.com/v1/forecast?${params}`, signal, key, WEATHER_TTL);
  const current = data.current;

  if (
    !current ||
    !Number.isFinite(current.temperature_2m) ||
    !Number.isFinite(current.relative_humidity_2m) ||
    !Number.isFinite(current.precipitation) ||
    !Number.isFinite(current.wind_speed_10m)
  ) {
    throw new Error('Open-Meteo returned incomplete current weather data.');
  }

  return {
    temperature: current.temperature_2m,
    humidity: current.relative_humidity_2m,
    precipitation: current.precipitation,
    windSpeed: current.wind_speed_10m,
    windDirection: Number.isFinite(current.wind_direction_10m)
      ? current.wind_direction_10m
      : null,
    windGusts: Number.isFinite(current.wind_gusts_10m)
      ? current.wind_gusts_10m
      : null,
    windSeries: Array.isArray(data.hourly?.time)
      ? data.hourly.time.map((time, index) => ({
          time,
          speed: Number.isFinite(data.hourly.wind_speed_10m?.[index])
            ? data.hourly.wind_speed_10m[index]
            : null,
          directionFrom: Number.isFinite(data.hourly.wind_direction_10m?.[index])
            ? data.hourly.wind_direction_10m[index]
            : null,
          gusts: Number.isFinite(data.hourly.wind_gusts_10m?.[index])
            ? data.hourly.wind_gusts_10m[index]
            : null
        }))
      : [],
    cloudCover: Number.isFinite(current.cloud_cover) ? current.cloud_cover : null,
    soilMoisture: Number.isFinite(current.soil_moisture_0_to_1cm)
      ? current.soil_moisture_0_to_1cm
      : null,
    time: current.time,
    timezone: data.timezone,
    units: data.current_units
  };
}

export async function loadAirQuality(latitude, longitude, signal) {
  assertCoordinatePair(latitude, longitude);
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: 'pm2_5,pm10,nitrogen_dioxide,ozone',
    hourly: 'pm2_5,pm10',
    past_days: '1',
    forecast_days: '1',
    timezone: 'auto'
  });
  const key = cacheKeyFor('air-quality', latitude, longitude);
  const data = await fetchJson(
    `https://air-quality-api.open-meteo.com/v1/air-quality?${params}`,
    signal,
    key,
    AIR_QUALITY_TTL
  );
  const current = data.current;

  if (!current || !Number.isFinite(Date.parse(current.time || ''))) {
    throw new Error('Open-Meteo returned incomplete air-quality data.');
  }

  const pollutants = {
    pm25: Number.isFinite(current.pm2_5) ? current.pm2_5 : null,
    pm10: Number.isFinite(current.pm10) ? current.pm10 : null,
    nitrogenDioxide: Number.isFinite(current.nitrogen_dioxide)
      ? current.nitrogen_dioxide
      : null,
    ozone: Number.isFinite(current.ozone) ? current.ozone : null
  };

  if (Object.values(pollutants).every((value) => value === null)) {
    throw new Error('No air-quality pollutants are available for this location.');
  }

  const hourly = data.hourly;
  const series = Array.isArray(hourly?.time)
    ? hourly.time.reduce((points, time, index) => {
        const pm25 = hourly.pm2_5?.[index];
        const pm10 = hourly.pm10?.[index];
        if (Number.isFinite(pm25) || Number.isFinite(pm10)) {
          points.push({
            time,
            pm25: Number.isFinite(pm25) ? pm25 : null,
            pm10: Number.isFinite(pm10) ? pm10 : null
          });
        }
        return points;
      }, [])
    : [];

  return {
    pollutants,
    time: current.time,
    timezone: data.timezone,
    units: data.current_units,
    series,
    resolution: 'CAMS model grid; approximately 11–45 km depending on model domain',
    source: 'Copernicus Atmosphere Monitoring Service (CAMS), via Open-Meteo'
  };
}

function shiftUtcDate(date, days) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

export async function loadRainfallHistory(latitude, longitude, signal) {
  assertCoordinatePair(latitude, longitude);
  const endDate = shiftUtcDate(new Date(), -5);
  const recentStart = shiftUtcDate(new Date(`${endDate}T00:00:00Z`), -59);
  const requestPeriod = async (startDate, lastDate, periodKey) => {
    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      start_date: startDate,
      end_date: lastDate,
      daily: 'precipitation_sum,temperature_2m_mean',
      timezone: 'UTC'
    });
    const key = `${cacheKeyFor('archive', latitude, longitude)}:${periodKey}`;
    const data = await fetchJson(
      `https://archive-api.open-meteo.com/v1/archive?${params}`,
      signal,
      key,
      HISTORY_TTL
    );
    const daily = data.daily;
    const times = daily?.time;
    const precipitation = daily?.precipitation_sum;
    const temperature = daily?.temperature_2m_mean;
    if (
      !Array.isArray(times) ||
      !Array.isArray(precipitation) ||
      times.length !== precipitation.length ||
      times.length < 2 ||
      !times.every((time) => typeof time === 'string')
    ) {
      throw new Error('Open-Meteo returned incomplete historical weather data.');
    }
    return times.map((date, index) => ({
      date,
      precipitation: Number.isFinite(precipitation[index]) ? precipitation[index] : null,
      temperature: Number.isFinite(temperature?.[index]) ? temperature[index] : null
    }));
  };
  const climatologyStart = '1991-01-01';
  const climatologyEnd = '2020-12-31';
  const [series, climatologySeries] = await Promise.all([
    requestPeriod(recentStart, endDate, `${recentStart}:${endDate}`),
    requestPeriod(climatologyStart, climatologyEnd, `${climatologyStart}:${climatologyEnd}`)
  ]);
  const splitAt = Math.floor(series.length / 2);
  const summarizePeriod = (points) => {
    const rainValues = points
      .map((point) => point.precipitation)
      .filter(Number.isFinite);
    const temperatureValues = points
      .map((point) => point.temperature)
      .filter(Number.isFinite);
    return {
      start: points[0]?.date || null,
      end: points.at(-1)?.date || null,
      rainfallMm: rainValues.length
        ? rainValues.reduce((total, value) => total + value, 0)
        : null,
      meanTemperature: temperatureValues.length
        ? temperatureValues.reduce((total, value) => total + value, 0) / temperatureValues.length
        : null
    };
  };
  const previousPeriod = summarizePeriod(series.slice(0, splitAt));
  const recentPeriod = summarizePeriod(series.slice(splitAt));
  const climatologyStartDate = new Date(`${recentPeriod.start}T00:00:00Z`);
  const climatologyByDate = new Map(climatologySeries.map((point) => [point.date, point]));
  const climatologyPeriods = [];
  for (let year = 1991; year <= 2020; year += 1) {
    const month = climatologyStartDate.getUTCMonth();
    const requestedDay = climatologyStartDate.getUTCDate();
    const day = Math.min(requestedDay, new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
    const periodStart = new Date(Date.UTC(year, month, day));
    const window = Array.from({ length: 30 }, (_, index) => (
      climatologyByDate.get(shiftUtcDate(periodStart, index))
    )).filter(Boolean);
    if (window.length < 25) continue;
    const rainValues = window.map((point) => point.precipitation).filter(Number.isFinite);
    const temperatureValues = window.map((point) => point.temperature).filter(Number.isFinite);
    climatologyPeriods.push({
      rainfallMm: rainValues.length >= 25
        ? rainValues.reduce((total, value) => total + value, 0)
        : null,
      meanTemperature: temperatureValues.length >= 25
        ? temperatureValues.reduce((total, value) => total + value, 0) / temperatureValues.length
        : null
    });
  }
  const climatologySummary = {
    start: climatologyStart,
    end: climatologyEnd,
    years: climatologyPeriods.length,
    rainfallMm: climatologyPeriods.filter((period) => Number.isFinite(period.rainfallMm))
      .reduce((total, period, _, periods) => total + period.rainfallMm / periods.length, 0),
    meanTemperature: climatologyPeriods.filter((period) => Number.isFinite(period.meanTemperature))
      .reduce((total, period, _, periods) => total + period.meanTemperature / periods.length, 0)
  };
  if (!climatologyPeriods.some((period) => Number.isFinite(period.rainfallMm))) {
    climatologySummary.rainfallMm = null;
  }
  if (!climatologyPeriods.some((period) => Number.isFinite(period.meanTemperature))) {
    climatologySummary.meanTemperature = null;
  }

  return {
    series,
    previousPeriod,
    recentPeriod,
    climatology: climatologySummary,
    rainfallAnomalyMm: Number.isFinite(recentPeriod.rainfallMm) &&
      Number.isFinite(climatologySummary.rainfallMm)
      ? recentPeriod.rainfallMm - climatologySummary.rainfallMm
      : null,
    rainfallAnomalyPercent: Number.isFinite(recentPeriod.rainfallMm) &&
      Number.isFinite(climatologySummary.rainfallMm) &&
      climatologySummary.rainfallMm > 0
      ? ((recentPeriod.rainfallMm - climatologySummary.rainfallMm) / climatologySummary.rainfallMm) * 100
      : null,
    temperatureAnomaly: Number.isFinite(recentPeriod.meanTemperature) &&
      Number.isFinite(climatologySummary.meanTemperature)
      ? recentPeriod.meanTemperature - climatologySummary.meanTemperature
      : null,
    rainfallChangePercent: Number.isFinite(previousPeriod.rainfallMm) &&
      previousPeriod.rainfallMm > 0 &&
      Number.isFinite(recentPeriod.rainfallMm)
      ? ((recentPeriod.rainfallMm - previousPeriod.rainfallMm) / previousPeriod.rainfallMm) * 100
      : null,
    temperatureChange: Number.isFinite(previousPeriod.meanTemperature) &&
      Number.isFinite(recentPeriod.meanTemperature)
      ? recentPeriod.meanTemperature - previousPeriod.meanTemperature
      : null,
    resolution: 'Open-Meteo archive reanalysis; model-dependent grid (~9–25 km)',
    source: 'ECMWF / ERA5-family reanalysis, via Open-Meteo',
    climatologyMethod: 'Same 30-day calendar window averaged over 1991–2020; model reanalysis reference, not a station normal'
  };
}

const SOIL_PROPERTIES = ['clay', 'sand', 'silt', 'soc', 'phh2o', 'bdod'];
const SOIL_DEPTHS = ['0-5cm', '5-15cm', '15-30cm', '30-60cm', '60-100cm', '100-200cm'];

export async function loadSoilProfile(latitude, longitude, signal) {
  assertCoordinatePair(latitude, longitude);
  const params = new URLSearchParams({
    lon: String(longitude),
    lat: String(latitude),
    value: 'mean'
  });
  SOIL_PROPERTIES.forEach((property) => params.append('property', property));
  SOIL_DEPTHS.forEach((depth) => params.append('depth', depth));
  const key = cacheKeyFor('soilgrids', latitude, longitude);
  const data = await fetchJson(
    `https://rest.isric.org/soilgrids/v2.0/properties/query?${params}`,
    signal,
    key,
    SOIL_TTL
  );
  const layers = data.properties?.layers;
  if (!Array.isArray(layers)) {
    throw new Error('SoilGrids returned an incomplete soil profile.');
  }

  const profile = SOIL_DEPTHS.map((depth) => ({ depth, values: {} }));
  for (const layer of layers) {
    if (!SOIL_PROPERTIES.includes(layer.name)) continue;
    const divisor = Number(layer.unit_measure?.d_factor) || 1;
    for (const depth of layer.depths || []) {
      const target = profile.find((item) => item.depth === depth.label);
      const rawValue = depth.values?.mean;
      if (target && Number.isFinite(rawValue) && rawValue > -9990) {
        target.values[layer.name] = rawValue / divisor;
      }
    }
  }
  if (!profile.some((depth) => Object.keys(depth.values).length)) {
    throw new Error('SoilGrids has no modeled soil values at this coordinate.');
  }

  return {
    profile,
    source: 'ISRIC SoilGrids v2.0',
    dataType: 'Static modeled soil-property prediction',
    resolution: '250 m nominal grid',
    datasetDate: 'SoilGrids v2.0 release; no local observation date is provided',
    retrievedAt: new Date().toISOString(),
    uncertainty: 'Per-location uncertainty intervals were not requested; values are model predictions.'
  };
}

function createOccurrencePolygon(latitude, longitude, radiusMeters, vertexCount = 24) {
  const latitudeRadius = radiusMeters / 111320;
  const longitudeRadius = latitudeRadius /
    Math.max(Math.cos(latitude * Math.PI / 180), 0.01);
  const points = Array.from({ length: vertexCount }, (_, index) => {
    const angle = 2 * Math.PI * index / vertexCount;
    const lat = latitude + Math.sin(angle) * latitudeRadius;
    const lon = longitude + Math.cos(angle) * longitudeRadius;
    return `${normalizeLongitude(lon).toFixed(6)} ${clamp(lat, -90, 90).toFixed(6)}`;
  });
  points.push(points[0]);
  return `POLYGON((${points.join(',')}))`;
}

const LICENSED_IMAGE_PATTERN =
  /creativecommons\.org\/(licenses\/(by|by-sa)\/|publicdomain\/zero\/)/i;

function licensedOccurrenceImage(record) {
  const media = [
    ...(Array.isArray(record.media) ? record.media : []),
    ...(record.extensions?.['http://rs.gbif.org/terms/1.0/Multimedia'] || [])
  ];
  const allowed = media.find((item) => (
    typeof item['http://purl.org/dc/terms/identifier'] === 'string' &&
    item['http://purl.org/dc/terms/identifier'].startsWith('https://') &&
    LICENSED_IMAGE_PATTERN.test(item['http://purl.org/dc/terms/license'] || '')
  ));
  if (allowed) {
    return {
      url: allowed['http://purl.org/dc/terms/identifier'],
      license: allowed['http://purl.org/dc/terms/license'],
      creator: allowed['http://purl.org/dc/terms/creator'] || '',
      attribution: allowed['http://purl.org/dc/terms/references'] || ''
    };
  }

  const standardMedia = media.find((item) => (
    typeof item.identifier === 'string' &&
    item.identifier.startsWith('https://') &&
    LICENSED_IMAGE_PATTERN.test(item.license || '')
  ));
  return standardMedia
    ? {
        url: standardMedia.identifier,
        license: standardMedia.license,
        creator: standardMedia.creator || '',
        attribution: standardMedia.references || ''
      }
    : null;
}

async function fetchOccurrenceGroup(latitude, longitude, radiusMeters, kingdomKey, signal) {
  const polygon = createOccurrencePolygon(latitude, longitude, radiusMeters);
  const params = new URLSearchParams({
    geometry: polygon,
    hasCoordinate: 'true',
    kingdomKey: String(kingdomKey),
    limit: '100',
    orderBy: 'eventDate',
    order: 'DESC'
  });
  const key = `${cacheKeyFor('gbif', latitude, longitude)}:${radiusMeters}:${kingdomKey}`;
  const cached = responseCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const response = await fetch(
    `https://api.gbif.org/v1/occurrence/search?${params}`,
    { headers: { Accept: 'application/json' }, signal }
  );
  if (!response.ok) throw new Error(`GBIF returned HTTP ${response.status}.`);
  const raw = await response.json();
  const records = [];
  for (const record of raw.results || []) {
    const scientificName = record.species || record.acceptedScientificName || '';
    const taxonKey = Number(record.speciesKey || record.acceptedTaxonKey || record.taxonKey);
    if (!scientificName || !Number.isSafeInteger(taxonKey) || taxonKey <= 0) continue;
    const media = licensedOccurrenceImage(record);
    const existing = records.find((item) => item.taxonKey === taxonKey);
    const eventDate = typeof record.eventDate === 'string' ? record.eventDate : null;
    if (existing) {
      existing.sampledRecordCount += 1;
      if (eventDate && (!existing.latestRecordDate || eventDate > existing.latestRecordDate)) {
        existing.latestRecordDate = eventDate;
      }
      if (!existing.image && media) existing.image = media;
      if (!existing.conservationStatus && record.iucnRedListCategory) {
        existing.conservationStatus = record.iucnRedListCategory;
      }
      continue;
    }
    records.push({
      taxonKey,
      scientificName,
      kingdom: record.kingdom || (kingdomKey === 6 ? 'Plantae' : 'Animalia'),
      taxonomicClass: record.class || '',
      latestRecordDate: eventDate,
      sampledRecordCount: 1,
      conservationStatus: record.iucnRedListCategory || null,
      license: record.license || null,
      image: media
    });
  }

  const sanitized = {
    totalRecords: Number.isFinite(raw.count) ? raw.count : records.length,
    sampledRecords: Array.isArray(raw.results) ? raw.results.length : 0,
    records
  };
  cacheValue(key, sanitized, BIODIVERSITY_TTL);
  return sanitized;
}

async function loadVernacularNames(taxonKey, signal) {
  const params = new URLSearchParams({ limit: '100' });
  const data = await fetchJson(
    `https://api.gbif.org/v1/species/${taxonKey}/vernacularNames?${params}`,
    signal,
    `gbif-names:${taxonKey}`,
    BIODIVERSITY_TTL
  );
  const names = data.results || [];
  const selectName = (languages) => names.find((name) => (
    languages.includes((name.language || '').toLowerCase())
  ))?.vernacularName || null;
  return {
    ar: selectName(['ara', 'ar']),
    fr: selectName(['fra', 'fre', 'fr'])
  };
}

export async function loadBiodiversityRecords(
  latitude,
  longitude,
  radiusMeters = DEFAULT_SEARCH_RADIUS_METERS,
  signal
) {
  assertCoordinatePair(latitude, longitude);
  if (!Number.isFinite(radiusMeters) || radiusMeters < 100 || radiusMeters > 25000) {
    throw new Error('Biodiversity search radius must be between 100 m and 25 km.');
  }
  const groups = await Promise.allSettled([
    fetchOccurrenceGroup(latitude, longitude, radiusMeters, 6, signal),
    fetchOccurrenceGroup(latitude, longitude, radiusMeters, 1, signal)
  ]);
  if (signal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError');

  const warnings = [];
  const allRecords = [];
  let totalFloraRecords = 0;
  let totalFaunaRecords = 0;
  groups.forEach((result, index) => {
    const groupName = index === 0 ? 'flora' : 'fauna';
    if (result.status === 'rejected') {
      warnings.push(`${groupName} records unavailable: ${result.reason?.message || 'request failed'}`);
      return;
    }
    if (index === 0) totalFloraRecords = result.value.totalRecords;
    else totalFaunaRecords = result.value.totalRecords;
    allRecords.push(...result.value.records);
  });
  if (groups.every((result) => result.status === 'rejected')) {
    throw new Error(`GBIF occurrence data is unavailable: ${warnings.join(' · ')}`);
  }

  const uniqueRecords = [...new Map(
    allRecords.map((record) => [record.taxonKey, record])
  ).values()]
    .sort((left, right) => right.sampledRecordCount - left.sampledRecordCount)
    .slice(0, 24);
  const nameResults = await Promise.allSettled(
    uniqueRecords.slice(0, 8).map((record) => loadVernacularNames(record.taxonKey, signal))
  );
  let commonNameFailures = 0;
  nameResults.forEach((result, index) => {
    if (result.status === 'fulfilled') uniqueRecords[index].commonNames = result.value;
    else {
      commonNameFailures += 1;
      uniqueRecords[index].commonNames = { ar: null, fr: null };
    }
  });
  if (signal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError');
  if (commonNameFailures) {
    warnings.push(`Common names unavailable for ${commonNameFailures} queried taxa.`);
  }

  return {
    records: uniqueRecords,
    totalRecords: totalFloraRecords + totalFaunaRecords,
    totalFloraRecords,
    totalFaunaRecords,
    radiusMeters,
    source: 'GBIF occurrence and taxonomic APIs',
    dataType: 'Published biodiversity occurrence records; not a complete species inventory',
    resolution: `Occurrence query within ${Math.round(radiusMeters / 1000)} km; exact record coordinates are withheld`,
    retrievedAt: new Date().toISOString(),
    warnings
  };
}

export async function loadElevationGrid(
  latitude,
  longitude,
  signal,
  radiusMeters = ELEVATION_RADIUS_METERS
) {
  const samples = createElevationSamples(latitude, longitude, radiusMeters);
  const params = new URLSearchParams({
    latitude: samples.map((sample) => sample.latitude.toFixed(6)).join(','),
    longitude: samples.map((sample) => sample.longitude.toFixed(6)).join(',')
  });
  const key = `${cacheKeyFor('elevation', latitude, longitude)}:${radiusMeters}`;
  const data = await fetchJson(`https://api.open-meteo.com/v1/elevation?${params}`, signal, key, ELEVATION_TTL);

  if (
    !Array.isArray(data.elevation) ||
    data.elevation.length !== samples.length ||
    data.elevation.some((value) => !Number.isFinite(value))
  ) {
    throw new Error('Open-Meteo returned incomplete elevation samples.');
  }

  return {
    values: data.elevation,
    gridSize: ELEVATION_GRID_SIZE,
    radiusMeters,
    center: data.elevation[Math.floor(data.elevation.length / 2)],
    sampleCount: data.elevation.length,
    min: Math.min(...data.elevation),
    max: Math.max(...data.elevation)
  };
}

function buildOverpassQuery(latitude, longitude, radiusMeters) {
  const around = `around:${radiusMeters},${latitude},${longitude}`;
  return `[out:json][timeout:25];
(
  way(${around})[landuse~"^(forest|meadow|grass|grassland|orchard|vineyard|residential|commercial|retail|industrial|farmland|construction|brownfield|quarry)$"];
  relation(${around})[landuse~"^(forest|meadow|grass|grassland|orchard|vineyard|residential|commercial|retail|industrial|farmland|construction|brownfield|quarry)$"];
  way(${around})[natural~"^(wood|wetland|water|desert|sand|scrub|heath|grassland)$"];
  relation(${around})[natural~"^(wood|wetland|water|desert|sand|scrub|heath|grassland)$"];
  way(${around})[water];
  relation(${around})[water];
  way(${around})[waterway];
);
out tags geom;
way(${around})[highway];
out tags center;`;
}

export async function loadOpenStreetMapFeatures(
  latitude,
  longitude,
  signal,
  radiusMeters = DEFAULT_SEARCH_RADIUS_METERS
) {
  assertCoordinatePair(latitude, longitude);
  if (!Number.isFinite(radiusMeters) || radiusMeters < 100 || radiusMeters > 25000) {
    throw new Error('OpenStreetMap search radius must be between 100 m and 25 km.');
  }
  const normalizedRadius = Math.round(radiusMeters);
  const query = buildOverpassQuery(latitude, longitude, normalizedRadius);
  const key = `${cacheKeyFor('openstreetmap', latitude, longitude)}:${normalizedRadius}`;
  const endpoints = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.private.coffee/api/interpreter'
  ];
  let lastError;

  for (const endpoint of endpoints) {
    try {
      const response = await fetchJson(
        endpoint,
        signal,
        key,
        MAP_TTL,
        query
      );
      return response;
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      lastError = error;
    }
  }

  throw new Error(`OpenStreetMap data is unavailable: ${lastError?.message || 'request failed'}`);
}

export function normalizeAlgerianWilayaBoundaries(payload) {
  if (!Array.isArray(payload?.elements)) {
    throw new Error('OpenStreetMap returned an invalid wilaya-boundary response.');
  }
  const relations = payload.elements.filter((element) =>
    element.type === 'relation' &&
    element.tags?.boundary === 'administrative' &&
    element.tags?.admin_level === '4'
  );
  const boundaries = [];
  const wilayas = new Set();
  let coordinateCount = 0;

  for (const relation of relations) {
    const name = relation.tags?.['name:fr'] ||
      relation.tags?.name ||
      relation.tags?.['name:ar'] ||
      relation.tags?.official_name;
    if (!name || !Array.isArray(relation.members)) continue;
    wilayas.add(String(relation.id));

    for (const member of relation.members) {
      if (
        member.type !== 'way' ||
        member.role === 'inner' ||
        !Array.isArray(member.geometry) ||
        member.geometry.length < 2
      ) continue;
      const geometry = member.geometry
        .map(({ lat, lon }) => ({ lat: Number(lat), lon: Number(lon) }))
        .filter(({ lat, lon }) => (
          Number.isFinite(lat) &&
          Number.isFinite(lon) &&
          lat >= -90 &&
          lat <= 90 &&
          lon >= -180 &&
          lon <= 180
        ));
      if (geometry.length < 2) continue;
      if (coordinateCount + geometry.length > 150000) break;
      coordinateCount += geometry.length;
      boundaries.push({
        id: `${relation.id}-${member.ref}`,
        wilayaId: String(relation.id),
        name,
        geometry
      });
      if (boundaries.length >= 2500) break;
    }
    if (boundaries.length >= 2500 || coordinateCount >= 150000) break;
  }

  if (!boundaries.length) {
    throw new Error('OpenStreetMap returned no mapped Algerian wilaya boundaries.');
  }
  return {
    boundaries,
    wilayaCount: wilayas.size,
    segmentCount: boundaries.length,
    coordinateCount,
    source: 'OpenStreetMap administrative relations · admin_level 4',
    interpretation: 'Community-mapped administrative boundaries; not an official cadastral survey.',
    retrievedAt: new Date().toISOString()
  };
}

export async function loadAlgerianWilayaBoundaries(signal) {
  const query = `[out:json][timeout:60];
area["ISO3166-1"="DZ"]["admin_level"="2"]->.algeria;
relation["boundary"="administrative"]["admin_level"="4"](area.algeria);
out body geom;`;
  if (wilayaBoundaryCache?.expiresAt > Date.now()) return wilayaBoundaryCache.value;
  const errors = [];
  const endpoints = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.private.coffee/api/interpreter'
  ];

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'
        },
        body: new URLSearchParams({ data: query }),
        signal
      });
      if (!response.ok) throw new Error(`Service returned HTTP ${response.status}.`);
      const result = normalizeAlgerianWilayaBoundaries(await response.json());
      wilayaBoundaryCache = {
        value: result,
        expiresAt: Date.now() + WILAYA_BOUNDARY_TTL
      };
      return result;
    } catch (error) {
      if (signal?.aborted) throw error;
      errors.push(error.message);
    }
  }
  throw new Error(`Wilaya boundary data is unavailable: ${errors.join(' · ')}`);
}

function getVegetationTag(tags = {}) {
  const landuse = tags.landuse;
  const natural = tags.natural;

  if (landuse === 'forest' || natural === 'wood') return 'forest';
  if (
    ['meadow', 'grass', 'grassland', 'orchard', 'vineyard'].includes(landuse) ||
    ['grassland', 'scrub', 'heath'].includes(natural)
  ) {
    return 'grassland';
  }

  return null;
}

function toLocalMeters(point, latitude, longitude) {
  const longitudeScale = 111320 * Math.cos(latitude * Math.PI / 180);
  return {
    x: (point.lon - longitude) * longitudeScale,
    y: (point.lat - latitude) * 111320
  };
}

function pointInPolygon(point, polygon) {
  let inside = false;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const current = polygon[i];
    const previous = polygon[j];
    const crosses = (current.y > point.y) !== (previous.y > point.y);
    const xAtCrossing = ((previous.x - current.x) * (point.y - current.y))
      / (previous.y - current.y || Number.EPSILON) + current.x;

    if (crosses && point.x < xAtCrossing) inside = !inside;
  }

  return inside;
}

function estimateVegetationCoverage(elements, latitude, longitude, radiusMeters) {
  const polygons = elements
    .filter((element) => (
      element.type === 'way' &&
      getVegetationTag(element.tags) &&
      Array.isArray(element.geometry) &&
      element.geometry.length >= 4 &&
      element.geometry[0].lat === element.geometry.at(-1).lat &&
      element.geometry[0].lon === element.geometry.at(-1).lon
    ))
    .map((element) => element.geometry.map((point) => toLocalMeters(point, latitude, longitude)));

  if (polygons.length === 0) return null;

  let samples = 0;
  let covered = 0;

  const sampleStep = radiusMeters * 2 / 40;
  for (let y = -radiusMeters; y <= radiusMeters; y += sampleStep) {
    for (let x = -radiusMeters; x <= radiusMeters; x += sampleStep) {
      if (x * x + y * y > radiusMeters * radiusMeters) continue;
      samples += 1;
      if (polygons.some((polygon) => pointInPolygon({ x, y }, polygon))) covered += 1;
    }
  }

  return samples > 0 ? Math.round((covered / samples) * 100) : null;
}

export function summarizeOpenStreetMap(
  elements = [],
  latitude,
  longitude,
  radiusMeters = DEFAULT_SEARCH_RADIUS_METERS
) {
  const uniqueElements = [...new Map(
    elements.map((element) => [`${element.type}/${element.id}`, element])
  ).values()];
  const counts = {
    features: uniqueElements.length,
    roads: 0,
    water: 0,
    waterways: 0,
    forest: 0,
    wetland: 0,
    desert: 0,
    sand: 0,
    grassland: 0,
    urban: 0,
    industrial: 0,
    landUse: 0
  };

  for (const element of uniqueElements) {
    const tags = element.tags || {};
    if (tags.highway) counts.roads += 1;
    if (tags.waterway) counts.waterways += 1;
    if (
      tags.water ||
      tags.waterway ||
      tags.natural === 'water' ||
      tags.natural === 'wetland'
    ) counts.water += 1;
    if (tags.natural === 'wetland') counts.wetland += 1;
    if (tags.natural === 'desert') counts.desert += 1;
    if (tags.natural === 'sand') counts.sand += 1;
    if (tags.landuse) counts.landUse += 1;
    if (['residential', 'commercial', 'retail'].includes(tags.landuse)) counts.urban += 1;
    if (['industrial', 'quarry'].includes(tags.landuse)) counts.industrial += 1;
    const vegetationTag = getVegetationTag(tags);
    if (vegetationTag) counts[vegetationTag] += 1;
  }

  return {
    elements: uniqueElements,
    counts,
    radiusMeters,
    vegetationCoverage: estimateVegetationCoverage(
      uniqueElements,
      latitude,
      longitude,
      radiusMeters
    )
  };
}

export function classifyMappedHabitat(counts) {
  if (counts.wetland > 0) return 'wetland';
  if (counts.forest > 0) return 'forest';
  if (counts.desert > 0) return 'desert';
  if (counts.sand > 0) return 'sand';
  if (counts.grassland > 0) return 'steppe';
  return null;
}

export function analyzeElevationGrid(elevation) {
  const gridSize = elevation?.gridSize || Math.round(Math.sqrt(elevation?.values?.length || 0));
  const values = elevation?.values;
  if (
    !Array.isArray(values) ||
    gridSize < 2 ||
    values.length !== gridSize * gridSize ||
    values.some((value) => !Number.isFinite(value))
  ) {
    return null;
  }

  const spacingMeters = (elevation.radiusMeters || ELEVATION_RADIUS_METERS) * 2 / (gridSize - 1);
  const downstream = new Array(values.length).fill(-1);
  const slopeDegrees = new Array(values.length).fill(0);
  const accumulation = new Array(values.length).fill(1);

  for (let row = 0; row < gridSize; row += 1) {
    for (let column = 0; column < gridSize; column += 1) {
      const index = row * gridSize + column;
      let steepestSlope = 0;
      for (let rowOffset = -1; rowOffset <= 1; rowOffset += 1) {
        for (let columnOffset = -1; columnOffset <= 1; columnOffset += 1) {
          if (rowOffset === 0 && columnOffset === 0) continue;
          const nextRow = row + rowOffset;
          const nextColumn = column + columnOffset;
          if (nextRow < 0 || nextRow >= gridSize || nextColumn < 0 || nextColumn >= gridSize) continue;
          const nextIndex = nextRow * gridSize + nextColumn;
          const distance = spacingMeters * (rowOffset && columnOffset ? Math.SQRT2 : 1);
          const slope = (values[index] - values[nextIndex]) / distance;
          if (slope > steepestSlope) {
            steepestSlope = slope;
            downstream[index] = nextIndex;
          }
        }
      }
      slopeDegrees[index] = Math.atan(steepestSlope) * 180 / Math.PI;
    }
  }

  const descending = values.map((value, index) => ({ value, index }))
    .sort((left, right) => right.value - left.value);
  for (const { index } of descending) {
    const target = downstream[index];
    if (target >= 0) accumulation[target] += accumulation[index];
  }

  return {
    gridSize,
    spacingMeters,
    downstream,
    slopeDegrees,
    accumulation,
    meanSlopeDegrees: slopeDegrees.reduce((sum, value) => sum + value, 0) / slopeDegrees.length,
    maxSlopeDegrees: Math.max(...slopeDegrees)
  };
}

export function clearEnvironmentDataCache() {
  responseCache.clear();
  wilayaBoundaryCache = undefined;
}
