const finiteFields = (value, fields) => Object.fromEntries(
  fields
    .filter((field) => Number.isFinite(value?.[field]))
    .map((field) => [field, value[field]])
);

const includeIfDefined = (value) => value === undefined ? {} : value;

export function buildEnvironmentalContext({
  location,
  region,
  activeLayers,
  data,
  sourceStatus,
  sourceErrors,
  terrainAnalysis,
  simulation,
  language
}) {
  const context = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    language,
    selectedRegion: region
      ? {
          id: region.id,
          name: region.name,
          region: region.region,
          description: region.description
        }
      : undefined,
    activeLayers: Object.fromEntries(
      Object.entries(activeLayers || {}).filter(([, enabled]) => typeof enabled === 'boolean')
    ),
    dataAvailability: Object.fromEntries(
      Object.entries(sourceStatus || {}).filter(([, status]) => typeof status === 'string')
    ),
    dataErrors: Object.fromEntries(
      Object.entries(sourceErrors || {})
        .filter(([, error]) => typeof error === 'string')
        .map(([source, error]) => [source, error.slice(0, 240)])
    ),
    dataQuality: [
      'Weather and air quality are model outputs, not local sensor measurements.',
      'Elevation and slope are DEM-derived estimates.',
      'OpenStreetMap coverage is incomplete; mapped coverage is not a satellite vegetation index.',
      'Scenario values and ecosystem score are hypothetical, not validated forecasts.',
      'Biodiversity entries are documented GBIF records for a search area, not a complete inventory; record coordinates are withheld.'
    ]
  };

  if (location) {
    context.selectedLocation = {
      latitude: location.latitude,
      longitude: location.longitude,
      source: location.source,
      label: location.label || null,
      accuracyMeters: Number.isFinite(location.accuracy) ? location.accuracy : null
    };
  }

  if (data?.weather) {
    context.weather = {
      source: 'Open-Meteo forecast model',
      timestamp: data.weather.time,
      timezone: data.weather.timezone,
      units: data.weather.units,
      ...finiteFields(data.weather, [
        'temperature',
        'humidity',
        'precipitation',
        'windSpeed',
        'windDirection',
        'windGusts',
        'cloudCover',
        'soilMoisture'
      ]),
      windSeries: (data.weather.windSeries || []).slice(-24).map((point) => ({
        time: point.time,
        ...finiteFields(point, ['speed', 'directionFrom', 'gusts'])
      }))
    };
  }

  if (data?.airQuality) {
    context.airQuality = {
      source: data.airQuality.source,
      resolution: data.airQuality.resolution,
      timestamp: data.airQuality.time,
      units: data.airQuality.units,
      pollutants: finiteFields(data.airQuality.pollutants, [
        'pm25',
        'pm10',
        'nitrogenDioxide',
        'ozone'
      ]),
      series: (data.airQuality.series || []).slice(-24).map((point) => ({
        time: point.time,
        ...finiteFields(point, ['pm25', 'pm10'])
      }))
    };
  }

  if (data?.history) {
    context.historicalStatistics = {
      source: data.history.source,
      resolution: data.history.resolution,
      period: data.history.recentPeriod,
      previousPeriod: data.history.previousPeriod,
      climatology: data.history.climatology,
      climatologyMethod: data.history.climatologyMethod,
      rainfallAnomalyPercent: data.history.rainfallAnomalyPercent,
      rainfallAnomalyMm: data.history.rainfallAnomalyMm,
      temperatureAnomaly: data.history.temperatureAnomaly,
      rainfallChangePercent: data.history.rainfallChangePercent,
      temperatureChange: data.history.temperatureChange,
      chartSeries: (data.history.series || []).slice(-30).map((point) => ({
        date: point.date,
        ...finiteFields(point, ['precipitation', 'temperature'])
      }))
    };
  }

  if (data?.elevation) {
    context.terrain = {
      source: 'Copernicus DEM GLO-90 via Open-Meteo Elevation API',
      sampleCount: data.elevation.sampleCount,
      gridSize: data.elevation.gridSize,
      radiusMeters: data.elevation.radiusMeters,
      ...finiteFields(data.elevation, ['center', 'min', 'max']),
      analysis: terrainAnalysis
        ? {
            meanSlopeDegrees: terrainAnalysis.meanSlopeDegrees,
            maxSlopeDegrees: terrainAnalysis.maxSlopeDegrees,
            spacingMeters: terrainAnalysis.spacingMeters,
            maximumFlowAccumulation: Math.max(...terrainAnalysis.accumulation)
          }
        : undefined
    };
  }

  if (data?.soil) {
    context.soil = {
      source: data.soil.source,
      dataType: data.soil.dataType,
      resolution: data.soil.resolution,
      datasetDate: data.soil.datasetDate,
      retrievedAt: data.soil.retrievedAt,
      profile: (data.soil.profile || []).map((layer) => ({
        depth: layer.depth,
        values: finiteFields(layer.values, ['sand', 'silt', 'clay', 'soc', 'phh2o', 'bdod'])
      }))
    };
  }

  if (data?.map) {
    context.mappedFeatures = {
      source: 'OpenStreetMap via Overpass API',
      radiusMeters: data.map.radiusMeters,
      counts: data.map.counts,
      vegetationCoveragePercent: data.map.vegetationCoverage
    };
  }

  if (data?.biodiversity) {
    context.biodiversity = {
      source: data.biodiversity.source,
      dataType: data.biodiversity.dataType,
      resolution: data.biodiversity.resolution,
      retrievedAt: data.biodiversity.retrievedAt,
      totalRecords: data.biodiversity.totalRecords,
      totalFloraRecords: data.biodiversity.totalFloraRecords,
      totalFaunaRecords: data.biodiversity.totalFaunaRecords,
      records: (data.biodiversity.records || []).slice(0, 12).map((record) => ({
        scientificName: record.scientificName,
        kingdom: record.kingdom,
        taxonomicClass: record.taxonomicClass,
        latestRecordDate: record.latestRecordDate,
        sampledRecordCount: record.sampledRecordCount,
        conservationStatus: record.conservationStatus,
        commonNames: record.commonNames
      })),
      warnings: data.biodiversity.warnings || []
    };
  }

  if (simulation) {
    context.simulation = {
      classification: 'Hypothetical scenario; not an observation or validated forecast',
      ...simulation
    };
  }

  for (const key of Object.keys(context)) {
    context[key] = includeIfDefined(context[key]);
  }
  return context;
}
