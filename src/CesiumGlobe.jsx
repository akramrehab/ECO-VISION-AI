import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as Cesium from 'cesium';
import { chooseRenderQuality } from './renderQuality.js';

const IMAGERY_URL = 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer';
const TERRAIN_URL = 'https://elevation3d.arcgis.com/arcgis/rest/services/WorldElevation3D/Terrain3D/ImageServer';

const REGION_FOCUS = {
  tellAtlas: { longitude: 3.05, latitude: 36.65 },
  highPlateaus: { longitude: 5.35, latitude: 36.15 },
  sahara: { longitude: 5.52, latitude: 22.79 },
  wetlands: { longitude: 8.45, latitude: 36.88 }
};

const LAND_COLORS = {
  forest: '#56b879',
  wetland: '#42bed1',
  grassland: '#d2b85f',
  farmland: '#d6a94f',
  urban: '#c29bf0',
  industrial: '#ed856b',
  water: '#63c7e8'
};

const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));

function initialQuality() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'balanced';
  return chooseRenderQuality({
    deviceMemory: navigator.deviceMemory,
    hardwareConcurrency: navigator.hardwareConcurrency || 4,
    isMobile: window.matchMedia?.('(pointer: coarse)')?.matches || false
  });
}

function focusFor(location, regionId) {
  return location || REGION_FOCUS[regionId] || REGION_FOCUS.tellAtlas;
}

function imageryFallbackUrl(location, regionId) {
  const focus = focusFor(location, regionId);
  const delta = location ? 0.15 : 3;
  const west = clamp(focus.longitude - delta, -180, 180);
  const east = clamp(focus.longitude + delta, -180, 180);
  const south = clamp(focus.latitude - delta, -90, 90);
  const north = clamp(focus.latitude + delta, -90, 90);
  const params = new URLSearchParams({
    bbox: [west, south, east, north].join(','),
    layer: 'mapnik',
    marker: `${focus.latitude},${focus.longitude}`
  });
  return `https://www.openstreetmap.org/export/embed.html?${params}`;
}

function formatDistance(meters) {
  if (!Number.isFinite(meters) || meters <= 0) return '—';
  if (meters >= 1000) {
    const kilometers = meters / 1000;
    return `${Number(kilometers.toPrecision(2))} km`;
  }
  return `${Math.round(meters)} m`;
}

function selectScaleDistance(visibleMeters) {
  if (!Number.isFinite(visibleMeters) || visibleMeters <= 0) return null;
  const target = visibleMeters * 0.18;
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const normalized = target / magnitude;
  const factor = normalized >= 5 ? 5 : normalized >= 2 ? 2 : 1;
  return factor * magnitude;
}

function featureKind(tags = {}) {
  if (tags.natural === 'wetland' || tags.landuse === 'reservoir' || tags.water) return 'wetland';
  if (tags.waterway || tags.natural === 'water') return 'water';
  if (tags.landuse === 'forest' || tags.natural === 'wood') return 'forest';
  if (['meadow', 'grass', 'grassland', 'orchard', 'vineyard'].includes(tags.landuse) ||
      ['grassland', 'scrub', 'heath'].includes(tags.natural)) return 'grassland';
  if (['farmland', 'construction', 'brownfield'].includes(tags.landuse)) return 'farmland';
  if (['residential', 'commercial', 'retail'].includes(tags.landuse)) return 'urban';
  if (['industrial', 'quarry'].includes(tags.landuse)) return 'industrial';
  return null;
}

function alphaFor(layerOpacity, key, fallback) {
  const value = layerOpacity?.[key];
  return Number.isFinite(value) ? clamp(value / 100, 0.12, 1) : fallback;
}

function colorForTerrain(value, minimum, maximum, layer) {
  const range = Math.max(maximum - minimum, 1);
  const normalized = clamp((value - minimum) / range, 0, 1);
  if (layer === 'slope') {
    return Cesium.Color.lerp(
      Cesium.Color.fromCssColorString('#4bb77a'),
      Cesium.Color.fromCssColorString('#e7a04d'),
      clamp(value / 35, 0, 1),
      new Cesium.Color()
    );
  }
  return Cesium.Color.lerp(
    Cesium.Color.fromCssColorString('#357eb8'),
    Cesium.Color.fromCssColorString('#d2a65a'),
    normalized,
    new Cesium.Color()
  );
}

function addTerrainCells({ source, location, elevation, terrainAnalysis, layers, opacity }) {
  if (!location || !elevation?.values || !layers.elevation) return;
  const size = elevation.gridSize;
  if (size < 2 || elevation.values.length !== size * size) return;

  const radius = elevation.radiusMeters;
  const latSpacing = radius * 2 / (size - 1);
  const lonSpacing = latSpacing / Math.max(Math.cos(location.latitude * Math.PI / 180), 0.01);
  const latStep = latSpacing / 111320;
  const lonStep = lonSpacing / 111320;
  const opacityValue = alphaFor(opacity, 'elevation', 0.7) * 0.76;
  const minimum = Math.min(...elevation.values);
  const maximum = Math.max(...elevation.values);

  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const index = row * size + column;
      const value = elevation.values[index];
      const latitude = location.latitude + (row - (size - 1) / 2) * latStep;
      const longitude = location.longitude + (column - (size - 1) / 2) * lonStep;
      const halfLat = latStep * (row === 0 || row === size - 1 ? 0.5 : 0.5);
      const halfLon = lonStep * (column === 0 || column === size - 1 ? 0.5 : 0.5);
      source.entities.add({
        id: `dem-cell-${index}`,
        rectangle: {
          coordinates: Cesium.Rectangle.fromDegrees(
            longitude - halfLon,
            latitude - halfLat,
            longitude + halfLon,
            latitude + halfLat
          ),
          height: 0,
          heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
          material: colorForTerrain(value, minimum, maximum, 'elevation').withAlpha(opacityValue),
          outline: false
        },
        properties: {
          layer: 'elevation',
          value,
          units: 'm',
          source: 'Open-Meteo Elevation API · Copernicus DEM GLO-90'
        }
      });

      if (layers.slope && terrainAnalysis?.slopeDegrees?.[index] !== undefined) {
        source.entities.add({
          id: `slope-cell-${index}`,
          rectangle: {
            coordinates: Cesium.Rectangle.fromDegrees(
              longitude - halfLon,
              latitude - halfLat,
              longitude + halfLon,
              latitude + halfLat
            ),
            height: 0,
            heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
            material: colorForTerrain(
              terrainAnalysis.slopeDegrees[index],
              0,
              35,
              'slope'
            ).withAlpha(alphaFor(opacity, 'slope', 0.72) * 0.68),
            outline: false
          },
          properties: {
            layer: 'slope',
            value: terrainAnalysis.slopeDegrees[index],
            units: 'degrees',
            source: 'Derived from the loaded DEM samples'
          }
        });
      }
    }
  }
}

function addMappedFeatures({ source, elements, layers, opacity }) {
  if (!Array.isArray(elements)) return;
  const maximumFeatures = 1200;
  for (const feature of elements.slice(0, maximumFeatures)) {
    const tags = feature.tags || {};
    const kind = featureKind(tags);
    if (!kind || !Array.isArray(feature.geometry) || feature.geometry.length < 2) continue;
    if (kind === 'urban' || kind === 'industrial') {
      if (!layers.urban) continue;
    } else if (kind === 'water' || kind === 'wetland') {
      if (!layers.water) continue;
    } else if (kind === 'forest' || kind === 'grassland') {
      if (!layers.vegetation) continue;
    } else if (!layers.landUse) {
      continue;
    }

    const coordinates = feature.geometry
      .slice(0, 10000)
      .filter((point) => Number.isFinite(point.lat) && Number.isFinite(point.lon));
    if (coordinates.length < 2) continue;
    const positions = coordinates.flatMap((point) => [point.lon, point.lat]);
    const color = Cesium.Color.fromCssColorString(LAND_COLORS[kind]);
    const key = `${feature.type || 'osm'}-${feature.id || source.entities.values.length}`;
    const closed = coordinates.length >= 4 &&
      coordinates[0].lat === coordinates.at(-1).lat &&
      coordinates[0].lon === coordinates.at(-1).lon;
    const name = tags.name || tags.waterway || tags.landuse || tags.natural || kind;

    if (closed) {
      source.entities.add({
        id: `osm-${key}`,
        name,
        polygon: {
          hierarchy: Cesium.Cartesian3.fromDegreesArray(positions),
          height: 0,
          heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
          material: color.withAlpha(alphaFor(
            opacity,
            kind === 'urban' || kind === 'industrial'
              ? 'urban'
              : kind === 'water' || kind === 'wetland'
              ? 'water'
              : kind === 'forest' || kind === 'grassland'
              ? 'vegetation'
              : 'landUse',
            0.58
          ) * 0.62),
          outline: false,
          classificationType: Cesium.ClassificationType.TERRAIN
        },
        properties: { source: 'OpenStreetMap contributors', featureKind: kind }
      });
    } else if (kind === 'water' || tags.waterway) {
      source.entities.add({
        id: `osm-${key}`,
        name,
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArray(positions),
          width: kind === 'water' ? 3 : 2,
          clampToGround: true,
          material: color.withAlpha(alphaFor(opacity, 'water', 0.78) * 0.88)
        },
        properties: { source: 'OpenStreetMap contributors', featureKind: kind }
      });
    }
  }
}

function addWilayaBoundaries({ source, boundaries, enabled, opacity }) {
  if (!enabled || !Array.isArray(boundaries)) return;
  for (const boundary of boundaries) {
    if (!Array.isArray(boundary.geometry) || boundary.geometry.length < 2) continue;
    const positions = boundary.geometry.flatMap((point) => [point.lon, point.lat]);
    source.entities.add({
      id: `wilaya-boundary-${boundary.id}`,
      name: boundary.name,
      polyline: {
        positions: Cesium.Cartesian3.fromDegreesArray(positions),
        width: 2,
        clampToGround: true,
        material: Cesium.Color.fromCssColorString('#f2d474').withAlpha(
          alphaFor(opacity, 'wilayas', 0.8) * 0.9
        )
      },
      properties: {
        source: 'OpenStreetMap administrative boundary · admin_level 4',
        interpretation: 'Community-mapped boundary; not an official cadastral survey.'
      }
    });
  }
}

function addPointMeasurements({ source, location, data, layers }) {
  if (!location) return;
  const weather = data?.weather;
  const air = data?.airQuality;
  const soil = data?.soil;
  const lines = [];

  if (layers.temperature && Number.isFinite(weather?.temperature)) {
    lines.push(`Temperature ${weather.temperature} °C · Open-Meteo model`);
  }
  if (layers.rainfall && Number.isFinite(weather?.precipitation)) {
    lines.push(`Precipitation ${weather.precipitation} mm · model`);
  }
  if (layers.airQuality && Number.isFinite(air?.pollutants?.pm25)) {
    lines.push(`PM₂.₅ ${air.pollutants.pm25} µg/m³ · CAMS model`);
  }
  if (layers.soil && Number.isFinite(weather?.soilMoisture)) {
    lines.push(`Surface soil moisture ${weather.soilMoisture} m³/m³ · model`);
  }
  if (layers.soil && soil?.layers?.length) {
    lines.push(`Soil profile · SoilGrids · ${soil.layers.length} depth intervals`);
  }
  if (layers.vegetation && data?.map?.vegetationCoverage != null) {
    lines.push(`Mapped vegetation ${data.map.vegetationCoverage}% · OSM polygons, not NDVI`);
  }
  if (layers.wind && Number.isFinite(weather?.windSpeed)) {
    const direction = Number.isFinite(weather.windDirection)
      ? `, ${Math.round(weather.windDirection)}° from`
      : '';
    lines.push(`Wind ${weather.windSpeed} km/h${direction} · Open-Meteo model`);
  }
  if (!lines.length) return;

  source.entities.add({
    id: 'environmental-point-measurements',
    name: location.label || 'Selected location',
    position: Cesium.Cartesian3.fromDegrees(location.longitude, location.latitude),
    point: {
      pixelSize: 11,
      color: Cesium.Color.fromCssColorString('#e5f6a8'),
      outlineColor: Cesium.Color.fromCssColorString('#173327'),
      outlineWidth: 2,
      heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
      disableDepthTestDistance: 200000
    },
    label: {
      text: lines.join('\n'),
      font: '12px DM Sans',
      fillColor: Cesium.Color.WHITE,
      outlineColor: Cesium.Color.fromCssColorString('#07130f'),
      outlineWidth: 3,
      style: Cesium.LabelStyle.FILL_AND_OUTLINE,
      showBackground: true,
      backgroundColor: Cesium.Color.fromCssColorString('#0a1712').withAlpha(0.84),
      backgroundPadding: new Cesium.Cartesian2(8, 6),
      pixelOffset: new Cesium.Cartesian2(12, -12),
      heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
      disableDepthTestDistance: 200000
    },
    properties: {
      source: 'Point-model outputs at selected coordinates; not a raster surface',
      observations: lines
    }
  });
}

function addWindVector({ source, location, weather, enabled }) {
  if (!enabled || !location || !Number.isFinite(weather?.windSpeed)) return;
  const direction = Number.isFinite(weather.windDirection) ? weather.windDirection : 0;
  const angle = (direction + 180) * Math.PI / 180;
  const distance = clamp(weather.windSpeed * 240, 2000, 18000);
  const east = Math.sin(angle) * distance;
  const north = Math.cos(angle) * distance;
  const latitude = location.latitude + north / 111320;
  const longitude = location.longitude +
    east / (111320 * Math.max(Math.cos(location.latitude * Math.PI / 180), 0.01));

  source.entities.add({
    id: 'model-wind-vector',
    name: 'Open-Meteo model wind vector',
    polyline: {
      positions: Cesium.Cartesian3.fromDegreesArray([
        location.longitude,
        location.latitude,
        longitude,
        latitude
      ]),
      width: 4,
      clampToGround: true,
      material: new Cesium.PolylineArrowMaterialProperty(
        Cesium.Color.fromCssColorString('#64e1d1')
      )
    },
    properties: {
      source: 'Open-Meteo model at the selected point',
      interpretation: 'Direction arrow; its display length is scaled for readability, not a forecast trajectory.'
    }
  });
}

function addSimulatedPlume({ source, location, simulation, enabled }) {
  if (!enabled || !location) return;
  const speed = Number.isFinite(simulation?.windSpeed) ? simulation.windSpeed : 0;
  const direction = Number.isFinite(simulation?.windDirection) ? simulation.windDirection : 0;
  const angle = (direction + 180) * Math.PI / 180;
  const length = clamp(1800 + speed * 520, 1800, 18000);
  const width = clamp(250 + (simulation?.pm25 || 0) * 18, 250, 1600);
  const toCoordinate = (along, across) => {
    const east = Math.sin(angle) * along + Math.cos(angle) * across;
    const north = Math.cos(angle) * along - Math.sin(angle) * across;
    return [
      location.longitude + east / (111320 * Math.max(Math.cos(location.latitude * Math.PI / 180), 0.01)),
      location.latitude + north / 111320
    ];
  };
  const vertices = [
    toCoordinate(0, -width),
    toCoordinate(length * 0.7, -width * 0.55),
    toCoordinate(length, 0),
    toCoordinate(length * 0.7, width * 0.55),
    toCoordinate(0, width)
  ].flat();

  source.entities.add({
    id: 'hypothetical-pollution-plume',
    name: 'Hypothetical pollutant dispersion · simulation',
    polygon: {
      hierarchy: Cesium.Cartesian3.fromDegreesArray(vertices),
      height: 0,
      heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
      material: Cesium.Color.fromCssColorString('#ef8258').withAlpha(0.34),
      outline: true,
      outlineColor: Cesium.Color.fromCssColorString('#ffd083').withAlpha(0.7),
      classificationType: Cesium.ClassificationType.TERRAIN
    },
    properties: {
      source: 'User-configured hypothetical scenario; not an observed concentration map',
      pm25: simulation.pm25,
      pm10: simulation.pm10
    }
  });
}

function gridCoordinate(index, size, location, radiusMeters) {
  const row = Math.floor(index / size);
  const column = index % size;
  const stepMeters = radiusMeters * 2 / (size - 1);
  const latitude = location.latitude + (row - (size - 1) / 2) * stepMeters / 111320;
  const longitude = location.longitude +
    (column - (size - 1) / 2) * stepMeters /
      (111320 * Math.max(Math.cos(location.latitude * Math.PI / 180), 0.01));
  return [longitude, latitude];
}

function addRunoffPaths({ source, location, elevation, terrainAnalysis, enabled, intensity }) {
  if (
    !enabled ||
    !location ||
    !elevation?.values ||
    !terrainAnalysis?.downstream?.length
  ) return;

  const { gridSize, downstream, accumulation } = terrainAnalysis;
  const sorted = accumulation
    .map((value, index) => ({ value, index }))
    .sort((a, b) => b.value - a.value);
  const chosen = [];
  for (const candidate of sorted) {
    if (candidate.value < 3 || chosen.some((path) => path.has(candidate.index))) continue;
    const path = new Set();
    let current = candidate.index;
    for (let step = 0; step < gridSize * gridSize && current >= 0; step += 1) {
      path.add(current);
      current = downstream[current];
    }
    if (path.size > 2) chosen.push(path);
    if (chosen.length >= 5) break;
  }

  chosen.forEach((path, pathIndex) => {
    const positions = [];
    const start = [...path][0];
    let current = start;
    for (let step = 0; step < gridSize * gridSize && current >= 0; step += 1) {
      positions.push(...gridCoordinate(current, gridSize, location, elevation.radiusMeters));
      current = downstream[current];
    }
    if (positions.length < 6) return;
    source.entities.add({
      id: `simulated-runoff-${pathIndex}`,
      name: 'DEM-derived runoff scenario · illustrative',
      polyline: {
        positions: Cesium.Cartesian3.fromDegreesArray(positions),
        width: clamp(1 + intensity / 35, 1.5, 5),
        clampToGround: true,
        material: new Cesium.PolylineDashMaterialProperty(
          Cesium.Color.fromCssColorString('#55cae8').withAlpha(0.82)
        )
      },
      properties: {
        source: 'Hypothetical surface runoff routed along the steepest lower DEM neighbor',
        rainfallIntensityMmPerHour: intensity
      }
    });
  });
}

function buildOverlaySource({
  source,
  location,
  data,
  layers,
  layerOpacity,
  wilayaBoundaries,
  wilayasEnabled,
  terrainAnalysis,
  simulation,
  windEnabled,
  plumeEnabled,
  runoffEnabled,
  rainfallIntensity
}) {
  source.entities.removeAll();
  addTerrainCells({
    source,
    location,
    elevation: data?.elevation,
    terrainAnalysis,
    layers,
    opacity: layerOpacity
  });
  addMappedFeatures({
    source,
    elements: data?.map?.elements,
    layers,
    opacity: layerOpacity
  });
  addWilayaBoundaries({
    source,
    boundaries: wilayaBoundaries,
    enabled: wilayasEnabled,
    opacity: layerOpacity
  });
  addPointMeasurements({ source, location, data, layers });
  addWindVector({ source, location, weather: data?.weather, enabled: windEnabled && layers.wind });
  addSimulatedPlume({ source, location, simulation, enabled: plumeEnabled && layers.airQuality });
  addRunoffPaths({
    source,
    location,
    elevation: data?.elevation,
    terrainAnalysis,
    enabled: runoffEnabled && layers.water,
    intensity: rainfallIntensity
  });
}

function createViewer(container, quality) {
  const antialias = quality === 'high';
  return new Cesium.Viewer(container, {
    animation: false,
    baseLayer: false,
    baseLayerPicker: false,
    geocoder: false,
    homeButton: false,
    fullscreenButton: false,
    sceneModePicker: false,
    navigationHelpButton: false,
    infoBox: false,
    selectionIndicator: false,
    timeline: false,
    shouldAnimate: false,
    requestRenderMode: true,
    maximumRenderTimeChange: Infinity,
    terrainProvider: new Cesium.EllipsoidTerrainProvider(),
    contextOptions: {
      webgl: {
        alpha: false,
        antialias,
        depth: true,
        stencil: false,
        failIfMajorPerformanceCaveat: false,
        powerPreference: quality === 'high' ? 'high-performance' : 'low-power'
      }
    }
  });
}

function cameraHeightForMode(mode) {
  if (mode === 'ground') return 1800;
  if (mode === 'satellite') return 2200000;
  if (mode === 'fly') return 55000;
  return 430000;
}

function fallbackMarkup(location, regionId, retry, message) {
  return (
    <div className="cesium-fallback" role="alert">
      <iframe
        title="OpenStreetMap 2D fallback"
        src={imageryFallbackUrl(location, regionId)}
        loading="lazy"
        referrerPolicy="no-referrer"
      />
      <div className="cesium-fallback-card">
        <strong>3D globe unavailable</strong>
        <span>{message || 'The 2D map and environmental controls remain available.'}</span>
        <button type="button" onClick={retry}>Retry 3D globe</button>
        <small>© OpenStreetMap contributors · ODbL</small>
      </div>
    </div>
  );
}

export default function CesiumGlobe({
  location,
  regionId,
  cameraMode,
  timeOfDay,
  data,
  sourceStatus,
  wilayaBoundaries,
  wilayaStatus,
  activeLayers,
  layerOpacity,
  terrainAnalysis,
  pollutionSimulation,
  pollutionEnabled,
  windScenarioEnabled,
  runoffEnabled,
  rainfallIntensity,
  onDetectLocation
}) {
  const containerRef = useRef(null);
  const viewerRef = useRef(null);
  const overlaySourceRef = useRef(null);
  const contextTimerRef = useRef(null);
  const [retry, setRetry] = useState(0);
  const [quality, setQuality] = useState(initialQuality);
  const [engineState, setEngineState] = useState('loading');
  const [engineError, setEngineError] = useState('');
  const [imageryState, setImageryState] = useState('loading');
  const [terrainState, setTerrainState] = useState('loading');
  const [viewerRevision, setViewerRevision] = useState(0);
  const [hud, setHud] = useState({
    latitude: null,
    longitude: null,
    altitude: null,
    heading: 0,
    scale: null,
    scaleWidth: 0
  });
  const [dataSourceStatus, setDataSourceStatus] = useState('');

  const retryEngine = useCallback(() => {
    setEngineError('');
    setEngineState('loading');
    setImageryState('loading');
    setTerrainState('loading');
    setRetry((current) => current + 1);
  }, []);

  useEffect(() => {
    if (!containerRef.current) return undefined;
    let active = true;
    let viewer;
    let imageryErrorRemove;
    let terrainErrorRemove;
    let renderErrorRemove;
    let contextLostHandler;
    let contextRestoredHandler;
    let postRenderRemove;
    let dataSource;

    setEngineState('loading');
    setEngineError('');
    setImageryState('loading');
    setTerrainState('loading');

    try {
      viewer = createViewer(containerRef.current, quality);
      viewerRef.current = viewer;
      const webgl2 = viewer.canvas.getContext('webgl2');
      const maxTextureSize = webgl2?.getParameter(webgl2.MAX_TEXTURE_SIZE);
      if (!maxTextureSize) {
        throw new Error('WebGL 2 is unavailable or disabled in this browser.');
      }
      const detectedQuality = chooseRenderQuality({
        deviceMemory: navigator.deviceMemory,
        hardwareConcurrency: navigator.hardwareConcurrency,
        isMobile: window.matchMedia?.('(pointer: coarse)')?.matches || false,
        maxTextureSize
      });
      const rank = { low: 0, balanced: 1, high: 2 };
      const effectiveQuality = rank[detectedQuality] < rank[quality]
        ? detectedQuality
        : quality;
      setQuality(effectiveQuality);
      viewer.scene.globe.enableLighting = true;
      viewer.scene.globe.dynamicAtmosphereLighting = true;
      viewer.scene.globe.showGroundAtmosphere = true;
      viewer.scene.globe.maximumScreenSpaceError = effectiveQuality === 'high' ? 2 : effectiveQuality === 'balanced' ? 3 : 4;
      viewer.scene.skyAtmosphere.show = true;
      viewer.scene.fog.enabled = true;
      viewer.scene.globe.depthTestAgainstTerrain = true;
      viewer.scene.screenSpaceCameraController.minimumZoomDistance = 45;
      viewer.scene.screenSpaceCameraController.maximumZoomDistance = 30000000;
      viewer.scene.screenSpaceCameraController.zoomFactor = 3.2;
      viewer.scene.screenSpaceCameraController.inertiaSpin = 0.82;
      viewer.scene.screenSpaceCameraController.inertiaTranslate = 0.82;
      viewer.resolutionScale = effectiveQuality === 'high'
        ? Math.min(window.devicePixelRatio || 1, 1.5)
        : effectiveQuality === 'balanced'
        ? Math.min(window.devicePixelRatio || 1, 1.1)
        : Math.min(window.devicePixelRatio || 1, 0.85);
      viewer.scene.requestRender();
      dataSource = new Cesium.CustomDataSource('eco-vision-environmental-layers');
      overlaySourceRef.current = dataSource;
      viewer.dataSources.add(dataSource);

      setEngineState('ready');
      setViewerRevision((current) => current + 1);

      const canvas = viewer.canvas;
      contextLostHandler = (event) => {
        event.preventDefault();
        setEngineState('context-lost');
        clearTimeout(contextTimerRef.current);
        contextTimerRef.current = setTimeout(() => {
          if (active) {
            setEngineState('error');
            setEngineError('The WebGL context did not recover. Retry the globe or continue with the 2D map.');
          }
        }, 12000);
      };
      contextRestoredHandler = () => {
        clearTimeout(contextTimerRef.current);
        if (!active || viewer.isDestroyed()) return;
        viewer.resize();
        viewer.scene.requestRender();
        setEngineError('');
        setEngineState('ready');
      };
      canvas.addEventListener('webglcontextlost', contextLostHandler, false);
      canvas.addEventListener('webglcontextrestored', contextRestoredHandler, false);
      renderErrorRemove = viewer.scene.renderError.addEventListener((_scene, error) => {
        console.error('Cesium scene render failed:', error);
        setEngineError(error?.message || 'Cesium could not render the current frame.');
        setEngineState('error');
      });
      let lastHudUpdate = 0;
      postRenderRemove = viewer.scene.postRender.addEventListener(() => {
        if (!active || viewer.isDestroyed()) return;
        const now = performance.now();
        if (now - lastHudUpdate < 180) return;
        lastHudUpdate = now;
        const position = viewer.camera.positionCartographic;
        const canvasHeight = viewer.canvas.clientHeight;
        const frustumHeight = 2 * position.height *
          Math.tan((viewer.camera.frustum.fovy || Math.PI / 3) / 2);
        const scale = selectScaleDistance(frustumHeight);
        setHud({
          latitude: Cesium.Math.toDegrees(position.latitude),
          longitude: Cesium.Math.toDegrees(position.longitude),
          altitude: position.height,
          heading: Cesium.Math.toDegrees(viewer.camera.heading),
          scale,
          scaleWidth: scale && frustumHeight > 0
            ? clamp((scale / frustumHeight) * canvasHeight, 44, 150)
            : 0
        });
      });

      Cesium.ArcGisMapServerImageryProvider.fromUrl(IMAGERY_URL, {
        enablePickFeatures: false
      }).then((provider) => {
        if (!active || viewer.isDestroyed()) return;
        const layer = viewer.imageryLayers.addImageryProvider(provider);
        layer.alpha = 1;
        imageryErrorRemove = provider.errorEvent.addEventListener((error) => {
          console.error('Satellite imagery tile failed:', error);
          setImageryState('error');
        });
        setImageryState('ready');
        setDataSourceStatus((current) => (
          current ? `${current} · satellite imagery` : 'Satellite imagery connected'
        ));
        viewer.scene.requestRender();
      }).catch((error) => {
        if (!active) return;
        console.error('Satellite imagery initialization failed:', error);
        setImageryState('error');
        setDataSourceStatus('Satellite imagery unavailable; 2D fallback remains available');
      });

      Cesium.ArcGISTiledElevationTerrainProvider.fromUrl(TERRAIN_URL).then((provider) => {
        if (!active || viewer.isDestroyed()) return;
        viewer.terrainProvider = provider;
        terrainErrorRemove = provider.errorEvent.addEventListener((error) => {
          console.error('Elevation terrain tile failed:', error);
          setTerrainState('error');
        });
        setTerrainState('ready');
        setDataSourceStatus((current) => (
          current ? `${current} · real elevation terrain` : 'Real elevation terrain connected'
        ));
        viewer.scene.requestRender();
      }).catch((error) => {
        if (!active) return;
        console.error('Elevation terrain initialization failed:', error);
        setTerrainState('error');
        setDataSourceStatus('Real elevation terrain unavailable; globe imagery is retained');
      });

      const focus = focusFor(location, regionId);
      viewer.camera.setView({
        destination: Cesium.Cartesian3.fromDegrees(focus.longitude, focus.latitude, location ? cameraHeightForMode(cameraMode) : 1800000),
        orientation: {
          heading: Cesium.Math.toRadians(0),
          pitch: Cesium.Math.toRadians(cameraMode === 'ground' ? -17 : -48),
          roll: 0
        }
      });
      const initialDate = new Date();
      initialDate.setUTCHours(Math.floor(timeOfDay), Math.floor((timeOfDay % 1) * 60), 0, 0);
      viewer.clock.currentTime = Cesium.JulianDate.fromDate(initialDate);
      viewer.scene.requestRender();
    } catch (error) {
      console.error('Cesium globe initialization failed:', error);
      if (viewer && !viewer.isDestroyed()) viewer.destroy();
      viewerRef.current = null;
      overlaySourceRef.current = null;
      containerRef.current?.replaceChildren();
      setEngineState('error');
      setEngineError(error?.message || 'The 3D globe could not be initialized.');
    }

    return () => {
      active = false;
      clearTimeout(contextTimerRef.current);
      if (imageryErrorRemove) imageryErrorRemove();
      if (terrainErrorRemove) terrainErrorRemove();
      if (renderErrorRemove) renderErrorRemove();
      if (postRenderRemove) postRenderRemove();
      if (viewer && !viewer.isDestroyed()) {
        if (contextLostHandler) viewer.canvas.removeEventListener('webglcontextlost', contextLostHandler, false);
        if (contextRestoredHandler) viewer.canvas.removeEventListener('webglcontextrestored', contextRestoredHandler, false);
        viewer.destroy();
      }
      viewerRef.current = null;
      overlaySourceRef.current = null;
      containerRef.current?.replaceChildren();
    };
  }, [retry]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;
    const focus = focusFor(location, regionId);
    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(
        focus.longitude,
        focus.latitude,
        location ? cameraHeightForMode(cameraMode) : 1800000
      ),
      orientation: {
        heading: Cesium.Math.toRadians(0),
        pitch: Cesium.Math.toRadians(cameraMode === 'ground' ? -17 : -48),
        roll: 0
      },
      duration: 2.4
    });
    viewer.scene.requestRender();
  }, [cameraMode, location, regionId, viewerRevision]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;
    const date = new Date();
    date.setUTCHours(Math.floor(timeOfDay), Math.floor((timeOfDay % 1) * 60), 0, 0);
    viewer.clock.currentTime = Cesium.JulianDate.fromDate(date);
    viewer.scene.requestRender();
  }, [timeOfDay, viewerRevision]);

  useEffect(() => {
    const source = overlaySourceRef.current;
    const viewer = viewerRef.current;
    if (!source || !viewer || viewer.isDestroyed()) return;
    buildOverlaySource({
      source,
      location,
      data,
      layers: activeLayers,
      layerOpacity,
      wilayaBoundaries,
      wilayasEnabled: activeLayers.wilayas,
      terrainAnalysis,
      simulation: pollutionSimulation,
      windEnabled: windScenarioEnabled || Number.isFinite(data?.weather?.windSpeed),
      plumeEnabled: pollutionEnabled,
      runoffEnabled,
      rainfallIntensity
    });
    viewer.scene.requestRender();
  }, [
    activeLayers,
    data,
    layerOpacity,
    location,
    pollutionEnabled,
    pollutionSimulation,
    rainfallIntensity,
    runoffEnabled,
    terrainAnalysis,
    viewerRevision,
    windScenarioEnabled,
    wilayaBoundaries
  ]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;
    const changeQuality = () => {
      viewer.resolutionScale = quality === 'high'
        ? Math.min(window.devicePixelRatio || 1, 1.5)
        : quality === 'balanced'
        ? Math.min(window.devicePixelRatio || 1, 1.1)
        : Math.min(window.devicePixelRatio || 1, 0.85);
      viewer.scene.globe.maximumScreenSpaceError = quality === 'high' ? 2 : quality === 'balanced' ? 3 : 4;
      viewer.scene.requestRender();
    };
    changeQuality();
    window.addEventListener('resize', changeQuality);
    return () => window.removeEventListener('resize', changeQuality);
  }, [quality, viewerRevision]);

  const locationLabel = location?.label || 'Algeria';
  const fallback = engineState === 'error';
  const activeLayerCount = Object.values(activeLayers || {}).filter(Boolean).length;
  const readySourceCount = Object.values(sourceStatus || {}).filter((status) => status === 'ready').length;

  return (
    <div className="cesium-globe">
      <div className="cesium-globe-canvas" ref={containerRef} aria-label="Interactive 3D globe with satellite imagery and terrain" />
      {engineState === 'loading' && (
        <div className="cesium-loading" role="status" aria-live="polite">
          <span className="cesium-loading-spinner" />
          <strong>Preparing satellite globe</strong>
          <small>Loading real imagery and global elevation terrain</small>
        </div>
      )}
      {engineState === 'context-lost' && (
        <div className="cesium-status-overlay" role="status">
          <strong>Restoring 3D graphics</strong>
          <span>Your location, environmental data, and controls are preserved.</span>
        </div>
      )}
      {fallback && fallbackMarkup(location, regionId, retryEngine, engineError)}

      {!fallback && engineState !== 'context-lost' && (
        <>
          <div className="cesium-map-status" aria-live="polite">
            <span className={engineState === 'ready' ? 'ready' : 'pending'} />
            <div>
              <strong>{locationLabel}</strong>
              <small>
                {imageryState === 'ready' ? 'Satellite imagery' : 'Imagery loading'}
                {' · '}
                {terrainState === 'ready' ? 'Real elevation terrain' : terrainState === 'error' ? 'Terrain unavailable' : 'Terrain loading'}
              </small>
            </div>
          </div>
          <div className="cesium-map-actions">
            <button
              type="button"
              onClick={() => onDetectLocation?.()}
              aria-label="Fly to my GPS location"
              title="Fly to my GPS location"
            >
              GPS
            </button>
            <button
              type="button"
              onClick={() => {
                const viewer = viewerRef.current;
                if (!viewer || viewer.isDestroyed()) return;
                const focus = focusFor(null, regionId);
                viewer.camera.flyTo({
                  destination: Cesium.Cartesian3.fromDegrees(focus.longitude, focus.latitude, 1800000),
                  orientation: {
                    heading: 0,
                    pitch: Cesium.Math.toRadians(-55),
                    roll: 0
                  },
                  duration: 2.5
                });
                viewer.scene.requestRender();
              }}
              title="Focus Algeria"
            >
              Algeria
            </button>
            <button
              type="button"
              onClick={() => {
                const viewer = viewerRef.current;
                if (!viewer || viewer.isDestroyed()) return;
                viewer.camera.flyTo({
                  destination: Cesium.Cartesian3.fromDegrees(2.5, 27.8, 7600000),
                  orientation: {
                    heading: 0,
                    pitch: Cesium.Math.toRadians(-90),
                    roll: 0
                  },
                  duration: 2.2
                });
                viewer.scene.requestRender();
              }}
              title="Reset to globe view"
            >
              Globe
            </button>
          </div>
          <div className="cesium-map-hud">
            <span>{Number.isFinite(hud.latitude) ? `${hud.latitude.toFixed(4)}°, ${hud.longitude.toFixed(4)}°` : 'Algeria · 3D globe'}</span>
            <span>Camera altitude {formatDistance(hud.altitude)}</span>
            <div className="cesium-map-scale">
              <span>{formatDistance(hud.scale)}</span>
              <i style={{ width: hud.scaleWidth || 60 }} />
            </div>
          </div>
          <div
            className="cesium-map-compass"
            role="img"
            aria-label={`Map heading ${Math.round(hud.heading)} degrees`}
            title={`Heading ${Math.round(hud.heading)}°`}
          >
            <span>N</span>
            <i style={{ transform: `rotate(${-hud.heading}deg)` }} />
          </div>
          <div className="cesium-layer-summary" aria-live="polite">
            <span>{activeLayerCount} GIS layers active</span>
            <small>
              OSM mapped features · point model values · DEM samples
              {readySourceCount ? ` · ${readySourceCount} environmental sources ready` : ''}
              {activeLayers.wilayas
                ? ` · Wilaya boundaries ${wilayaStatus === 'ready' ? `${wilayaBoundaries?.length || 0} mapped segments` : wilayaStatus}`
                : ''}
              {data?.biodiversity?.records?.length
                ? ` · ${data.biodiversity.records.length} GBIF records in search area (coordinates withheld)`
                : ''}
            </small>
          </div>
          <div className="cesium-attribution-note">
            {dataSourceStatus || 'ArcGIS World Imagery · ArcGIS World Elevation · OpenStreetMap'}
          </div>
          {imageryState === 'error' && (
            <div className="cesium-source-warning" role="status">
              Satellite tiles are unavailable. Check the network; the terrain engine remains active.
            </div>
          )}
          {terrainState === 'error' && (
            <div className="cesium-source-warning terrain" role="status">
              Real terrain is unavailable; no synthetic terrain is being substituted.
            </div>
          )}
        </>
      )}
    </div>
  );
}
