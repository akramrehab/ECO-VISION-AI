import React, { useEffect, useState } from 'react';
import {
  Activity,
  Download,
  FileDown,
  Layers3,
  Wind,
  CloudRain,
  Leaf,
  Mountain
} from 'lucide-react';
import { localeFor } from './i18n.js';

const LAYERS = [
  ['airQuality', 'layerAirQuality'],
  ['rainfall', 'layerRainfall'],
  ['temperature', 'layerTemperature'],
  ['wind', 'layerWind'],
  ['vegetation', 'layerVegetation'],
  ['soil', 'layerSoil'],
  ['elevation', 'layerElevation'],
  ['slope', 'layerSlope'],
  ['water', 'layerWater'],
  ['landUse', 'layerLandUse'],
  ['urban', 'layerUrban'],
  ['wilayas', 'layerWilayas']
];

function layerAvailability(id, data, statuses, analysis, t, wilayaStatus, wilayaCount) {
  if (id === 'wilayas') {
    return wilayaStatus === 'ready'
      ? {
          state: 'ready',
          detail: `${wilayaCount} mapped admin-level 4 relations · OSM; count is not an official wilaya total`
        }
      : wilayaStatus === 'loading'
      ? { state: 'loading', detail: 'Loading mapped Algerian administrative boundaries from Overpass.' }
      : { state: 'unavailable', detail: 'Enable this layer to request available OSM administrative boundaries.' };
  }
  if (id === 'airQuality') {
    return data.airQuality
      ? { state: 'ready', detail: `${data.airQuality.resolution} · ${data.airQuality.time}` }
      : { state: statuses.airQuality === 'loading' ? 'loading' : 'unavailable', detail: t.noAirQuality };
  }
  if (id === 'rainfall') {
    return data.history
      ? { state: 'ready', detail: `${data.history.resolution} · ${data.history.recentPeriod.start} — ${data.history.recentPeriod.end}` }
      : { state: statuses.history === 'loading' ? 'loading' : 'unavailable', detail: t.noHistory };
  }
  if (id === 'temperature') {
    return data.weather
      ? { state: 'ready', detail: `Open-Meteo forecast model · ${data.weather.time} · point output` }
      : { state: statuses.weather === 'loading' ? 'loading' : 'unavailable', detail: t.pointLayer };
  }
  if (id === 'wind') {
    return data.weather
      ? {
          state: 'ready',
          detail: `Open-Meteo forecast model · ${data.weather.windSeries?.length || 0} hourly wind points · ${data.weather.time}`
        }
      : { state: statuses.weather === 'loading' ? 'loading' : 'unavailable', detail: t.pointLayer };
  }
  if (id === 'vegetation') {
    return data.map?.vegetationCoverage != null
      ? { state: 'estimated', detail: `${t.osmEstimate} · ${data.map.vegetationCoverage}% within sampled area` }
      : {
          state: statuses.map === 'loading' ? 'loading' : 'unavailable',
          detail: data.map ? t.noSatellite : `${t.noSatellite} ${t.osmEstimate}`
        };
  }
  if (id === 'soil') {
    return Number.isFinite(data.weather?.soilMoisture)
      ? {
          state: 'ready',
          detail: `Open-Meteo model · ${data.weather.soilMoisture.toFixed(3)} m³/m³ · top 1 cm point value`
        }
      : {
          state: statuses.weather === 'loading' ? 'loading' : 'unavailable',
          detail: 'No model soil-moisture value returned; no drought index is inferred.'
        };
  }
  if (id === 'elevation') {
    return data.elevation
      ? { state: 'ready', detail: `Copernicus GLO-90 · ${data.elevation.sampleCount} samples · ~${Math.round(data.elevation.radiusMeters * 2 / (data.elevation.gridSize - 1))} m sample spacing` }
      : { state: statuses.elevation === 'loading' ? 'loading' : 'unavailable', detail: 'Elevation grid unavailable; no measured terrain surface.' };
  }
  if (id === 'slope') {
    return analysis
      ? { state: 'ready', detail: `Derived from sampled DEM · mean ${analysis.meanSlopeDegrees.toFixed(1)}° · max ${analysis.maxSlopeDegrees.toFixed(1)}°` }
      : { state: statuses.elevation === 'loading' ? 'loading' : 'unavailable', detail: 'Requires a valid elevation grid.' };
  }
  if (id === 'water') {
    return data.map
      ? {
          state: 'ready',
          detail: `${data.map.counts.water} mapped water features · ${data.map.counts.waterways} mapped waterways · 1.2 km query radius`
        }
      : { state: statuses.map === 'loading' ? 'loading' : 'unavailable', detail: t.mapNotAvailable };
  }
  if (id === 'landUse') {
    return data.map
      ? { state: 'ready', detail: `${data.map.counts.landUse} tagged land-use features · OpenStreetMap / Overpass` }
      : { state: statuses.map === 'loading' ? 'loading' : 'unavailable', detail: t.mapNotAvailable };
  }
  return data.map
    ? {
        state: 'ready',
        detail: `${data.map.counts.urban} urban · ${data.map.counts.industrial} industrial features · OSM mapped polygons`
      }
    : { state: statuses.map === 'loading' ? 'loading' : 'unavailable', detail: t.mapNotAvailable };
}

export function LayerManager({
  data,
  statuses,
  analysis,
  activeLayers,
  setActiveLayers,
  layerOpacity = {},
  setLayerOpacity,
  wilayaStatus = 'idle',
  wilayaCount = 0,
  t
}) {
  return (
    <section className="layer-panel" aria-labelledby="layer-panel-title">
      <div className="research-heading">
        <div className="research-heading-icon"><Layers3 size={18} /></div>
        <div>
          <span className="eyebrow">GIS · DATA PROVENANCE</span>
          <h2 id="layer-panel-title">{t.layerTitle}</h2>
          <p>{t.layerDescription}</p>
        </div>
      </div>
      <div className="layer-grid">
        {LAYERS.map(([id, labelKey]) => {
          const availability = layerAvailability(
            id,
            data,
            statuses,
            analysis,
            t,
            wilayaStatus,
            wilayaCount
          );
          const on = activeLayers[id];
          return (
            <div className={`layer-row ${availability.state}${on ? ' enabled' : ''}`} key={id}>
              <input
                type="checkbox"
                checked={on}
                onChange={() => setActiveLayers((current) => ({
                  ...current,
                  [id]: !current[id]
                }))}
                aria-label={`${t[labelKey]} · ${availability.detail}`}
              />
              <span className="layer-row-main">
                <strong>{t[labelKey]}</strong>
                <small>{availability.detail}</small>
                <span className="layer-provenance">
                  {id === 'wilayas'
                    ? 'OpenStreetMap administrative relations · ODbL'
                    : id === 'airQuality' || id === 'rainfall'
                    ? 'Open-Meteo · Copernicus / ECMWF'
                    : id === 'water' || id === 'landUse' || id === 'urban' || id === 'vegetation'
                    ? 'OpenStreetMap · ODbL'
                    : id === 'elevation' || id === 'slope'
                    ? 'Copernicus GLO-90 · Open-Meteo'
                    : 'Open-Meteo forecast model'}
                </span>
              </span>
              <span className={`layer-state ${availability.state}`}>
                {t[availability.state] || t.unavailable}
              </span>
              <label className="layer-opacity">
                <span>Opacity</span>
                <input
                  type="range"
                  min="15"
                  max="100"
                  value={layerOpacity[id] ?? 70}
                  onChange={(event) => setLayerOpacity?.((current) => ({
                    ...current,
                    [id]: Number(event.target.value)
                  }))}
                  disabled={!on}
                  aria-label={`${t[labelKey]} opacity`}
                />
                <strong>{layerOpacity[id] ?? 70}%</strong>
              </label>
            </div>
          );
        })}
      </div>
      <div className="layer-legend">
        <strong>{t.layerLegend}</strong>
        <span><i className="legend-swatch dem" />{t.legendElevation}</span>
        <span><i className="legend-swatch slope" />{t.legendSlope}</span>
        <span><i className="legend-swatch water" />{t.legendWater}</span>
        <span><i className="legend-swatch landuse" />{t.legendLandUse}</span>
        <span><i className="legend-swatch plume" />{t.legendPollution}</span>
      </div>
      <p className="layer-integrity">
        {t.noSatellite} {t.pointLayer} · Point data are not spatial rasters.
      </p>
    </section>
  );
}

function chartLine(values, min, max, width = 680, height = 170) {
  if (values.filter(Number.isFinite).length < 2) return '';
  const range = Math.max(max - min, 1e-6);
  let drawingSegment = false;
  return values.map((value, index) => {
    if (!Number.isFinite(value)) {
      drawingSegment = false;
      return '';
    }
    const x = 35 + (index / Math.max(values.length - 1, 1)) * width;
    const y = height - 12 - ((value - min) / range) * (height - 24);
    const command = drawingSegment ? 'L' : 'M';
    drawingSegment = true;
    return `${command}${x.toFixed(2)},${y.toFixed(2)}`;
  }).join(' ');
}

function TimeChart({ title, series, seriesDefinitions, noData, t, locale, unit }) {
  const allValues = series.flatMap((point) => (
    seriesDefinitions.map(({ key }) => point[key]).filter(Number.isFinite)
  ));
  const pollutantChart = seriesDefinitions.some(({ key }) => key.startsWith('pm'));
  const min = allValues.length
    ? Math.min(...allValues, ...(pollutantChart ? [0] : []))
    : 0;
  const max = allValues.length ? Math.max(...allValues, min + 1) : 1;
  const formatTime = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(date);
  };

  return (
    <article className="chart-card">
      <div className="chart-title">
        <div>
          <span className="eyebrow">{t.timestamp}</span>
          <h3>{title}</h3>
        </div>
        <span className="chart-unit">{unit}</span>
      </div>
      {series.length < 2 || allValues.length < 2 ? (
        <div className="chart-empty">{noData}</div>
      ) : (
        <>
          <svg className="time-chart" viewBox="0 0 720 170" role="img" aria-label={title}>
            {[0, 1, 2, 3].map((line) => (
              <line
                key={line}
                x1="35"
                x2="720"
                y1={12 + line * 48}
                y2={12 + line * 48}
                className="chart-gridline"
              />
            ))}
            {[0, 1, 2, 3].map((line) => (
              <text key={`axis-${line}`} x="1" y={16 + line * 48} className="chart-y-label">
                {(max - ((max - min) * line) / 3).toFixed(1)}
              </text>
            ))}
            {seriesDefinitions.map(({ key, color, label }) => (
              <path
                key={key}
                d={chartLine(series.map((point) => point[key]), min, max)}
                fill="none"
                stroke={color}
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
              >
                <title>{label}</title>
              </path>
            ))}
          </svg>
          <div className="chart-axis">
            <span>{formatTime(series[0].time || series[0].date)}</span>
            <span>{formatTime(series.at(-1).time || series.at(-1).date)}</span>
          </div>
          <div className="chart-legend">
            {seriesDefinitions.map(({ key, color, label }) => (
              <span key={key}><i style={{ background: color }} />{label}</span>
            ))}
          </div>
        </>
      )}
    </article>
  );
}

function RainfallChart({ history, t, selectedDate }) {
  const series = history?.series || [];
  const max = Math.max(1, ...series.map((point) => point.precipitation || 0));
  const period = history?.recentPeriod;
  const change = history?.rainfallChangePercent;

  return (
    <article className="chart-card">
      <div className="chart-title">
        <div>
          <span className="eyebrow">{t.periodComparison}</span>
          <h3>{t.archiveChart}</h3>
        </div>
        <span className="chart-unit">mm / day</span>
      </div>
      {series.length === 0 ? (
        <div className="chart-empty">{t.noHistory}</div>
      ) : (
        <>
          <div
            className="rain-bars"
            role="img"
            aria-label={`${t.archiveChart}; ${series.length} daily reanalysis values`}
          >
            {series.map((point) => (
              <span
                key={point.date}
                title={`${point.date}: ${point.precipitation == null ? t.none : `${point.precipitation} mm`}`}
                className={point.date === selectedDate ? 'selected' : ''}
                style={{ height: `${point.precipitation == null ? 0 : Math.max(2, (point.precipitation / max) * 100)}%` }}
              />
            ))}
          </div>
          <div className="rain-scale"><span>0 mm/day</span><span>{max.toFixed(1)} mm/day</span></div>
          <div className="chart-axis">
            <span>{series[0].date}</span>
            <span>{series.at(-1).date}</span>
          </div>
          <div className="period-summary">
            <div><small>{t.rainfallTotal} · {period?.start} — {period?.end}</small><strong>{period?.rainfallMm?.toFixed(1) ?? t.none} mm</strong></div>
            <div><small>{t.temperatureDifference}</small><strong>{history.temperatureChange == null ? t.none : `${history.temperatureChange > 0 ? '+' : ''}${history.temperatureChange.toFixed(1)} °C`}</strong></div>
            <div><small>{t.rainfallTotal} · period change</small><strong>{change == null ? t.none : `${change > 0 ? '+' : ''}${change.toFixed(1)}%`}</strong></div>
            <div><small>{t.rainfallAnomaly}</small><strong>{history.rainfallAnomalyPercent == null ? t.none : `${history.rainfallAnomalyPercent > 0 ? '+' : ''}${history.rainfallAnomalyPercent.toFixed(1)}%`}</strong></div>
            <div><small>{t.temperatureAnomaly}</small><strong>{history.temperatureAnomaly == null ? t.none : `${history.temperatureAnomaly > 0 ? '+' : ''}${history.temperatureAnomaly.toFixed(1)} °C`}</strong></div>
          </div>
        </>
      )}
      <p className="chart-disclosure">
        {history
          ? `${history.climatologyMethod} · ${history.climatology.years} reference years.`
          : 'Archive/reanalysis comparison; no reference baseline is available.'}
      </p>
    </article>
  );
}

function csvCell(value) {
  const text = value == null ? '' : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

function exportCsv(data, location, t, simulations) {
  const rows = [
    [t.reportTitle, 'ECO VISION AI'],
    [t.noCoordinates, location ? `${location.latitude}, ${location.longitude}` : t.none],
    ['Location source', location?.source || t.none],
    ['GPS accuracy (m)', location?.accuracy ?? t.none],
    [t.timestamp, new Date().toISOString()],
    ['Metric', t.value, t.sourceLabel, t.dataStatus]
  ];
  const weather = data.weather;
  if (weather) {
    rows.push(['Temperature', weather.temperature, 'Open-Meteo forecast model', weather.time]);
    rows.push(['Relative humidity', weather.humidity, 'Open-Meteo forecast model', weather.time]);
    rows.push(['Precipitation', weather.precipitation, 'Open-Meteo forecast model', weather.time]);
    rows.push(['Wind speed', weather.windSpeed, 'Open-Meteo forecast model', weather.time]);
    if (weather.soilMoisture != null) {
      rows.push(['Soil moisture (0–1 cm)', weather.soilMoisture, 'Open-Meteo forecast model', weather.time]);
    }
  }
  if (data.elevation) rows.push(['Elevation', data.elevation.center, 'Copernicus GLO-90 via Open-Meteo', 'DEM sample']);
  if (data.map?.vegetationCoverage != null) {
    rows.push(['Mapped vegetation coverage estimate (%)', data.map.vegetationCoverage, 'OpenStreetMap polygons; estimated', '1.2 km query radius']);
  }
  if (data.map) {
    for (const [key, value] of Object.entries(data.map.counts)) {
      rows.push([`OpenStreetMap ${key} feature count`, value, 'OpenStreetMap / Overpass', '1.2 km query radius']);
    }
  }
  if (data.airQuality) {
    Object.entries(data.airQuality.pollutants).forEach(([name, value]) => {
      rows.push([name, value, data.airQuality.source, data.airQuality.time]);
    });
    rows.push(['Air-quality spatial resolution', data.airQuality.resolution, data.airQuality.source, data.airQuality.time]);
  }
  data.history?.series.forEach((point) => {
    rows.push([`Daily precipitation ${point.date}`, point.precipitation, data.history.source, point.date]);
    rows.push([`Daily mean temperature ${point.date}`, point.temperature, data.history.source, point.date]);
  });
  if (data.history?.climatology) {
    rows.push(['Recent 30-day rainfall anomaly (%)', data.history.rainfallAnomalyPercent, data.history.source, data.history.climatologyMethod]);
    rows.push(['Recent 30-day rainfall anomaly (mm)', data.history.rainfallAnomalyMm, data.history.source, data.history.climatologyMethod]);
    rows.push(['Recent 30-day temperature anomaly (°C)', data.history.temperatureAnomaly, data.history.source, data.history.climatologyMethod]);
    rows.push(['Reference period rainfall (mm)', data.history.climatology.rainfallMm, data.history.source, data.history.climatology.start + ' to ' + data.history.climatology.end]);
    rows.push(['Reference period mean temperature (°C)', data.history.climatology.meanTemperature, data.history.source, data.history.climatology.start + ' to ' + data.history.climatology.end]);
  }
  rows.push(['Hypothetical PM2.5 input (µg/m³)', simulations.pollution.pm25, 'User-selected scenario', 'Hypothetical']);
  rows.push(['Hypothetical PM10 input (µg/m³)', simulations.pollution.pm10, 'User-selected scenario', 'Hypothetical']);
  rows.push(['Hypothetical wind speed (km/h)', simulations.pollution.windSpeed, 'User-selected scenario', 'Hypothetical']);
  rows.push(['Hypothetical wind direction toward (degrees)', simulations.pollution.windDirection, 'User-selected scenario', 'Hypothetical']);
  rows.push(['Rainfall scenario slider (%)', simulations.rain, 'User-selected scenario', 'Hypothetical']);
  rows.push(['Temperature scenario slider (°C)', simulations.temperature, 'User-selected scenario', 'Hypothetical']);
  rows.push(['Pollution scenario slider (0-100)', simulations.pollutionLevel, 'User-selected scenario', 'Hypothetical']);
  rows.push(['Simulated ecosystem score (0-100)', simulations.health, 'Transparent formula shown in interface', 'Model output']);
  rows.push(['Active climate scenarios', simulations.scenarios.join('; '), 'User-selected scenarios', 'Hypothetical']);
  rows.push(['Hydrology rainfall intensity (mm/h)', simulations.rainfallIntensity, 'User-selected scenario', 'Hypothetical']);
  rows.push(['DEM runoff visualization enabled', simulations.runoffEnabled, 'Steepest-downhill DEM visualization', 'Not a calibrated model']);
  rows.push(['Vegetation display density (%)', simulations.vegetationDensity, 'User-selected visualization parameter', 'Illustrative']);
  rows.push(['Vegetation appearance season', simulations.season, 'User-selected visualization parameter', 'Illustrative']);
  rows.push(['NDVI', '', 'Unavailable; no satellite imagery feed configured', '']);
  rows.push(['Pollution dispersion', '', 'Hypothetical visualization; not a validated model', '']);

  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `eco-vision-report-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function ResearchDashboard({
  data,
  location,
  airStatus,
  historyStatus,
  health,
  baselineHealth,
  simulations,
  activeLayers,
  t,
  language
}) {
  const locale = localeFor(language);
  const historySeries = data.history?.series || [];
  const [timelineIndex, setTimelineIndex] = useState(0);
  useEffect(() => {
    if (historySeries.length) setTimelineIndex(historySeries.length - 1);
  }, [data.history]);
  const selectedIndex = Math.min(timelineIndex, Math.max(0, historySeries.length - 1));
  const selectedPoint = historySeries[selectedIndex];
  const comparison = [
    { label: t.baseline, value: baselineHealth, color: '#78a9db' },
    { label: t.activeScenario, value: health, color: '#6fdfa0' }
  ];

  return (
    <section className="research-dashboard" aria-labelledby="research-dashboard-title">
      <div className="research-dashboard-heading">
        <div>
          <span className="eyebrow">ANALYSIS · EXPORT</span>
          <h2 id="research-dashboard-title">{t.analyticsTitle}</h2>
          <p>{t.remoteModels} · time series are model/reanalysis data, not field observations.</p>
        </div>
        <div className="report-actions">
          <strong>{t.reportTitle}</strong>
          <button type="button" onClick={() => exportCsv(data, location, t, simulations)}>
            <Download size={14} /> {t.exportCsv}
          </button>
          <button type="button" onClick={() => window.print()}>
            <FileDown size={14} /> {t.savePdf}
          </button>
        </div>
      </div>
      <p className="export-privacy">{t.exportPrivacy}</p>
      <p className="research-report-context">
        {location
          ? `Location · ${location.latitude.toFixed(5)}°, ${location.longitude.toFixed(5)}° · ${
              location.source === 'gps' ? 'browser GPS with permission' : 'manually entered'
            }`
          : t.noCoordinates}
        {data.weather?.time ? ` · ${t.timestamp} ${data.weather.time} ${data.weather.timezone || ''}` : ''}
      </p>
      <p className="research-report-context">
        {t.activeScenario} · {t.annualRainfall}: {simulations.rain}% · {t.airTemperature}: {simulations.temperature}°C ·
        {' '}{t.pollutionLevel}: {simulations.pollutionLevel}/100 · PM₂.₅ {simulations.pollution.pm25} µg/m³ ·
        {' '}PM₁₀ {simulations.pollution.pm10} µg/m³ · wind {simulations.pollution.windSpeed} km/h
      </p>

      <div className="research-chart-grid">
        {activeLayers.rainfall && (
          <RainfallChart
            history={historyStatus === 'ready' ? data.history : null}
            t={t}
            selectedDate={selectedPoint?.date}
          />
        )}
        {activeLayers.airQuality && (
          <TimeChart
            title={t.pmChart}
            series={airStatus === 'ready' ? data.airQuality?.series || [] : []}
            seriesDefinitions={[
              { key: 'pm25', color: '#e88966', label: 'PM₂.₅' },
              { key: 'pm10', color: '#d9bc68', label: 'PM₁₀' }
            ]}
            noData={t.noAirQuality}
            t={t}
            locale={locale}
            unit="µg/m³"
          />
        )}
        {activeLayers.temperature && (
          <TimeChart
            title={t.tempChart}
            series={historyStatus === 'ready' ? data.history?.series || [] : []}
            seriesDefinitions={[
              { key: 'temperature', color: '#ee9d70', label: 'Mean temperature' }
            ]}
            noData={t.noHistory}
            t={t}
            locale={locale}
            unit="°C"
          />
        )}
      </div>

      {(activeLayers.rainfall || activeLayers.temperature) && (
        <div className="timeline-control">
          <div className="timeline-heading">
            <div><span className="eyebrow">{t.selectedDay}</span><strong>{selectedPoint?.date || t.noHistory}</strong></div>
            <span>{t.timeline} · {historySeries.length || 0} days</span>
          </div>
          <input
            type="range"
            min="0"
            max={Math.max(0, historySeries.length - 1)}
            value={selectedIndex}
            disabled={!historySeries.length || historyStatus !== 'ready'}
            onChange={(event) => setTimelineIndex(Number(event.target.value))}
            aria-label={t.timeline}
          />
          <div className="timeline-values">
            <span>{t.dailyRainfall}<strong>{Number.isFinite(selectedPoint?.precipitation) ? `${selectedPoint.precipitation.toFixed(1)} mm` : t.none}</strong></span>
            <span>{t.dailyTemperature}<strong>{Number.isFinite(selectedPoint?.temperature) ? `${selectedPoint.temperature.toFixed(1)} °C` : t.none}</strong></span>
          </div>
        </div>
      )}

      <div className="comparison-card">
        <div className="comparison-copy">
          <div className="research-heading-icon"><Activity size={17} /></div>
          <div><span className="eyebrow">{t.whatIf}</span><h3>{t.comparisonTitle}</h3></div>
        </div>
        <div className="comparison-bars">
          {comparison.map((item) => (
            <div key={item.label}>
              <span><b>{item.label}</b><strong>{t.healthScore}: {item.value}/100</strong></span>
              <div><i style={{ width: `${item.value}%`, background: item.color }} /></div>
            </div>
          ))}
        </div>
        <p>{t.ecologyScoreDisclosure}</p>
      </div>

      <p className="research-attribution">
        Sources:
        {' '}<a href="https://open-meteo.com/en/docs" target="_blank" rel="noreferrer">Open-Meteo Forecast API</a>,
        {' '}<a href="https://open-meteo.com/en/docs/air-quality-api" target="_blank" rel="noreferrer">CAMS via Open-Meteo</a>,
        {' '}<a href="https://open-meteo.com/en/docs/historical-weather-api" target="_blank" rel="noreferrer">Open-Meteo archive</a>,
        {' '}<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap ODbL</a>.
      </p>
    </section>
  );
}

function ScientificSlider({ label, value, min, max, step = 1, unit, onChange, color }) {
  return (
    <label className="science-slider">
      <span>{label}<strong>{value}{unit}</strong></span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        style={{ '--accent': color }}
      />
      <small>{min}{unit}<i />{max}{unit}</small>
    </label>
  );
}

export function PollutionControls({
  values,
  onChange,
  enabled,
  onEnabledChange,
  t
}) {
  const sources = [
    ['center', t.sourceCenter],
    ['north', t.sourceNorth],
    ['east', t.sourceEast],
    ['west', t.sourceWest]
  ];

  return (
    <section className="simulation-card" aria-labelledby="pollution-title">
      <div className="simulation-heading">
        <div className="research-heading-icon pollution-icon"><Wind size={17} /></div>
        <div><span className="eyebrow">{t.hypothetical}</span><h3 id="pollution-title">{t.pollutionTitle}</h3></div>
        <label className="switch-control">
          <input type="checkbox" checked={enabled} onChange={(event) => onEnabledChange(event.target.checked)} />
          <span>{t.simulatedPlume}</span>
        </label>
      </div>
      <div className="simulation-controls">
        <ScientificSlider label={t.pm25} value={values.pm25} min={0} max={250} unit=" µg/m³" color="#e88966" onChange={(pm25) => onChange((current) => ({ ...current, pm25 }))} />
        <ScientificSlider label={t.pm10} value={values.pm10} min={0} max={500} unit=" µg/m³" color="#d9bc68" onChange={(pm10) => onChange((current) => ({ ...current, pm10 }))} />
        <ScientificSlider label={t.windSpeed} value={values.windSpeed} min={0} max={60} unit=" km/h" color="#7cbfd2" onChange={(windSpeed) => onChange((current) => ({ ...current, windSpeed }))} />
        <ScientificSlider label={t.windDirectionToward} value={values.windDirection} min={0} max={359} unit="°" color="#8aaed7" onChange={(windDirection) => onChange((current) => ({ ...current, windDirection }))} />
        <label className="source-select">
          <span>{t.emissionSource}</span>
          <select value={values.source} onChange={(event) => onChange((current) => ({ ...current, source: event.target.value }))}>
            {sources.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
          </select>
        </label>
      </div>
      <p className="simulation-disclosure">{t.plumeDisclosure}</p>
    </section>
  );
}

export function HydrologyControls({
  intensity,
  setIntensity,
  enabled,
  setEnabled,
  analysis,
  t
}) {
  return (
    <section className="simulation-card hydrology-card" aria-labelledby="hydrology-title">
      <div className="simulation-heading">
        <div className="research-heading-icon"><CloudRain size={17} /></div>
        <div><span className="eyebrow">DEM · RUNOFF</span><h3 id="hydrology-title">{t.hydrologyTitle}</h3></div>
        <label className="switch-control">
          <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} disabled={!analysis} />
          <span>{t.showRunoff}</span>
        </label>
      </div>
      <div className="hydrology-body">
        <ScientificSlider label={t.rainfallIntensity} value={intensity} min={0} max={100} unit={` ${t.mmPerHour}`} color="#62bde8" onChange={setIntensity} />
        <div className="slope-stats">
          <span><small>{t.meanSlope}</small><strong>{analysis ? `${analysis.meanSlopeDegrees.toFixed(1)}°` : t.none}</strong></span>
          <span><small>{t.maximumSlope}</small><strong>{analysis ? `${analysis.maxSlopeDegrees.toFixed(1)}°` : t.none}</strong></span>
        </div>
      </div>
      <p className="simulation-disclosure">{t.runoffMethod}</p>
    </section>
  );
}

export function VegetationControls({
  density,
  setDensity,
  season,
  setSeason,
  waterStress,
  t
}) {
  return (
    <section className="simulation-card vegetation-card" aria-labelledby="vegetation-title">
      <div className="simulation-heading">
        <div className="research-heading-icon"><Leaf size={17} /></div>
        <div><span className="eyebrow">ECOSYSTEM RESPONSE</span><h3 id="vegetation-title">{t.vegetationModel}</h3></div>
        <Mountain size={17} className="simulation-heading-mark" />
      </div>
      <div className="vegetation-controls">
        <ScientificSlider label={t.vegetationDensity} value={density} min={0} max={100} unit="%" color="#69d493" onChange={setDensity} />
        <label className="source-select">
          <span>{t.season}</span>
          <select value={season} onChange={(event) => setSeason(event.target.value)}>
            <option value="spring">{t.spring}</option>
            <option value="summer">{t.summer}</option>
            <option value="autumn">{t.autumn}</option>
            <option value="winter">{t.winter}</option>
          </select>
        </label>
        <div className="stress-meter">
          <span>{t.waterStress}</span><strong>{Math.round(waterStress)}%</strong>
          <div><i style={{ width: `${waterStress}%` }} /></div>
        </div>
      </div>
      <p className="simulation-disclosure">{t.vegetationDisclosure}</p>
    </section>
  );
}
