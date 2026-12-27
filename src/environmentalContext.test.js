import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEnvironmentalContext } from './environmentalContext.js';

test('context includes only loaded measurements and preserves their provenance', () => {
  const context = buildEnvironmentalContext({
    location: { latitude: 36.7, longitude: 3.1, source: 'gps', accuracy: 24 },
    region: { id: 'tellAtlas', name: 'Mediterranean Forest', region: 'Tell Atlas' },
    activeLayers: { rainfall: true, soil: false },
    data: {
      weather: {
        temperature: 21,
        humidity: 55,
        time: '2026-12-27T09:00',
        windSeries: []
      },
      history: {
        source: 'Historical weather API',
        rainfallAnomalyPercent: 18,
        series: [{ date: '2026-12-01', precipitation: 3, temperature: 16 }]
      },
      biodiversity: {
        records: [{
          scientificName: 'Cedrus atlantica',
          latestRecordDate: '2024-04-12',
          sampledRecordCount: 3
        }]
      }
    },
    sourceStatus: { weather: 'ready', elevation: 'error' },
    simulation: { healthScore: 72, classification: 'Hypothetical' },
    language: 'ar'
  });

  assert.equal(context.selectedLocation.accuracyMeters, 24);
  assert.equal(context.weather.temperature, 21);
  assert.equal(context.weather.source, 'Open-Meteo forecast model');
  assert.equal(context.historicalStatistics.rainfallAnomalyPercent, 18);
  assert.equal(context.biodiversity.records[0].scientificName, 'Cedrus atlantica');
  assert.equal('terrain' in context, false);
  assert.equal(context.activeLayers.rainfall, true);
  assert.equal(context.language, 'ar');
});

test('context limits chart and occurrence records and never forwards occurrence coordinates', () => {
  const context = buildEnvironmentalContext({
    data: {
      history: {
        series: Array.from({ length: 80 }, (_, index) => ({
          date: `2026-01-${String((index % 28) + 1).padStart(2, '0')}`,
          precipitation: index
        }))
      },
      biodiversity: {
        records: Array.from({ length: 30 }, (_, index) => ({
          scientificName: `Species ${index}`,
          decimalLatitude: 36,
          decimalLongitude: 3
        }))
      }
    }
  });

  assert.equal(context.historicalStatistics.chartSeries.length, 30);
  assert.equal(context.biodiversity.records.length, 12);
  assert.equal(context.biodiversity.records.some((record) => 'decimalLatitude' in record), false);
  assert.equal('weather' in context, false);
});
