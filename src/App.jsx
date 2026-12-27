
import React, { useEffect, useMemo, useState, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Detailed, OrbitControls, Sky, Stars, Sparkles, Float } from '@react-three/drei';
import CesiumGlobe from './CesiumGlobe.jsx';
import * as THREE from 'three';
import {
  Activity, Droplets, Thermometer, Wind, TreePine,
  Leaf, Globe2, ChevronDown, RotateCcw, Maximize2,
  Menu, ShieldCheck, Sun, CloudRain, Waves, Zap, Mountain,
  MapPin, LocateFixed, AlertTriangle, Flame, X,
  Camera, MountainSnow, Search
} from 'lucide-react';
import {
  analyzeElevationGrid,
  classifyMappedHabitat,
  clearEnvironmentDataCache,
  DEFAULT_SEARCH_RADIUS_METERS,
  ELEVATION_GRID_SIZE,
  loadAirQuality,
  loadBiodiversityRecords,
  loadAlgerianWilayaBoundaries,
  loadCurrentWeather,
  loadElevationGrid,
  loadOpenStreetMapFeatures,
  loadRainfallHistory,
  loadSoilProfile,
  searchAlgerianLocations,
  summarizeOpenStreetMap
} from './environmentData.js';
import {
  BiodiversitySciencePanel,
  EnvironmentalRelationships,
  SoilSciencePanel,
  WindSciencePanel
} from './ScienceModules.jsx';
import {
  deriveEnvironmentalCoupling,
  deriveSoilIndicators
} from './scienceMetrics.js';
import {
  HydrologyControls,
  LayerManager,
  PollutionControls,
  ResearchDashboard,
  VegetationControls
} from './ResearchPanels.jsx';
import { getCopy } from './i18n.js';
import { buildEnvironmentalContext } from './environmentalContext.js';
import EnvironmentalAssistant from './EnvironmentalAssistant.jsx';

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

const EMPTY_SOURCE_STATUS = {
  weather: 'idle',
  elevation: 'idle',
  map: 'idle',
  airQuality: 'idle',
  history: 'idle',
  soil: 'idle',
  biodiversity: 'idle'
};

const ECOSYSTEMS = {
  tellAtlas: {
    id: 'tellAtlas',
    name: 'Mediterranean Forest',
    region: 'Tell Atlas',
    description: 'Cork oak, Atlas cedar and pine woodland shaped by mild, wet winters.',
    icon: TreePine,
    terrain: 'mountain',
    ground: '#527451',
    stressedGround: '#7b7548',
    dryGround: '#8c744a',
    sky: '#b4d0c5',
    fog: '#9ab8a0',
    water: 'stream',
    vegetation: 'forest'
  },
  highPlateaus: {
    id: 'highPlateaus',
    name: 'High Plateaus',
    region: 'Hauts Plateaux',
    description: 'Open steppe, hardy alfa grass and juniper across a semi-arid upland.',
    icon: Mountain,
    terrain: 'plateau',
    ground: '#9b8a55',
    stressedGround: '#a07b4d',
    dryGround: '#8c6846',
    sky: '#c9c5a6',
    fog: '#b1a88b',
    water: 'wadi',
    vegetation: 'steppe'
  },
  sahara: {
    id: 'sahara',
    name: 'Sahara Desert',
    region: 'Sahara',
    description: 'Wind-shaped dunes, drought-adapted shrubs and rare oasis water.',
    icon: Sun,
    terrain: 'dunes',
    ground: '#c69b5c',
    stressedGround: '#b98a4e',
    dryGround: '#a77643',
    sky: '#e2c89b',
    fog: '#d2b889',
    water: 'oasis',
    vegetation: 'desert'
  },
  wetlands: {
    id: 'wetlands',
    name: 'Wetlands',
    region: 'Lakes and marshes',
    description: 'El Kala’s freshwater lakes, reed beds and water-loving woodland.',
    icon: Waves,
    terrain: 'wetland',
    ground: '#456b50',
    stressedGround: '#69764d',
    dryGround: '#88784d',
    sky: '#b5d2cf',
    fog: '#9fbbb1',
    water: 'lake',
    vegetation: 'wetland'
  }
};

const MAPPED_HABITATS = {
  forest: {
    terrain: 'mountain',
    vegetation: 'forest',
    water: 'none',
    ground: '#527451',
    stressedGround: '#7b7548',
    dryGround: '#8c744a'
  },
  wetland: {
    terrain: 'wetland',
    vegetation: 'wetland',
    water: 'none',
    ground: '#456b50',
    stressedGround: '#69764d',
    dryGround: '#88784d'
  },
  desert: {
    terrain: 'dunes',
    vegetation: 'desert',
    water: 'none',
    ground: '#c69b5c',
    stressedGround: '#b98a4e',
    dryGround: '#a77643'
  },
  sand: {
    terrain: 'dunes',
    vegetation: 'desert',
    water: 'none',
    ground: '#c69b5c',
    stressedGround: '#b98a4e',
    dryGround: '#a77643'
  },
  steppe: {
    terrain: 'plateau',
    vegetation: 'steppe',
    water: 'none',
    ground: '#9b8a55',
    stressedGround: '#a07b4d',
    dryGround: '#8c6846'
  }
};

const SCENARIOS = [
  { id: 'drought', label: 'Drought', icon: Sun },
  { id: 'warming', label: 'Rising temperatures', icon: Thermometer },
  { id: 'reducedRain', label: 'Reduced rainfall', icon: CloudRain },
  { id: 'wildfire', label: 'Forest fires', icon: Flame },
  { id: 'desertification', label: 'Desertification', icon: Mountain },
  { id: 'pollution', label: 'Pollution event', icon: Wind }
];

const LOCALIZED_REGIONS = {
  tellAtlas: {
    fr: ['Forêt méditerranéenne', 'Atlas tellien', 'Chêne-liège, cèdre de l’Atlas et pin dans un climat aux hivers doux et humides.'],
    ar: ['غابة البحر المتوسط', 'الأطلس التلي', 'غابات البلوط الفليني وأرز الأطلس والصنوبر ذات الشتاء المعتدل الرطب.']
  },
  highPlateaus: {
    fr: ['Hauts Plateaux', 'Hauts Plateaux', 'Steppe ouverte, alfa résistant et genévrier dans un climat semi-aride.'],
    ar: ['الهضاب العليا', 'الهضاب العليا', 'سهوب الحلفاء والعرعار في مناخ شبه جاف.']
  },
  sahara: {
    fr: ['Désert du Sahara', 'Sahara', 'Dunes façonnées par le vent, arbustes adaptés à la sécheresse et oasis rares.'],
    ar: ['الصحراء الكبرى', 'الصحراء', 'كثبان رملية وشجيرات مقاومة للجفاف وواحات نادرة.']
  },
  wetlands: {
    fr: ['Zones humides', 'Lacs et marais', 'Lacs d’eau douce, roselières et forêts humides d’El Kala.'],
    ar: ['الأراضي الرطبة', 'البحيرات والمستنقعات', 'بحيرات المياه العذبة وأحزمة القصب والغابات الرطبة في القالة.']
  }
};

function localizedRegion(id, language, field, fallback) {
  return LOCALIZED_REGIONS[id]?.[language]?.[
    field === 'name' ? 0 : field === 'region' ? 1 : 2
  ] || fallback;
}

function localizedScenario(id, t) {
  const keys = {
    drought: 'scenarioDrought',
    warming: 'scenarioWarming',
    reducedRain: 'scenarioReducedRain',
    wildfire: 'scenarioWildfire',
    desertification: 'scenarioDesertification',
    pollution: 'scenarioPollution'
  };
  return t[keys[id]];
}

function calculateHealth(rain, temperature, pollution) {
  return clamp(
    Math.round(
      100 -
      pollution * 0.48 -
      Math.max(0, temperature - 25) * 1.7 +
      rain * 0.16
    ),
    8,
    100
  );
}

function formatCoordinates(latitude, longitude) {
  return `${latitude.toFixed(5)}°, ${longitude.toFixed(5)}°`;
}

function Tree({ position, scale = 1, health }) {
  const foliage =
    health > 65 ? '#277c4d' :
    health > 35 ? '#a58c3b' : '#95613e';

  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.65, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.15, 1.3, 8]} />
        <meshStandardMaterial color="#725039" roughness={1} />
      </mesh>

      {[1.15, 1.65, 2.1].map((height, i) => (
        <mesh key={i} position={[0, height, 0]} castShadow>
          <coneGeometry args={[0.68 - i * 0.12, 1.2, 8]} />
          <meshStandardMaterial color={foliage} roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function SunObject({ temperature }) {
  const ref = useRef();

  useFrame((state) => {
    if (ref.current) {
      ref.current.position.y =
        5.2 + Math.sin(state.clock.elapsedTime * 0.4) * 0.15;
    }
  });

  return (
    <Float speed={1} floatIntensity={0.15}>
      <mesh ref={ref} position={[5, 5.2, -5]}>
        <sphereGeometry args={[0.65, 32, 32]} />
        <meshBasicMaterial
          color={temperature > 35 ? '#ff8c47' : '#ffe6a0'}
        />
      </mesh>

      <pointLight
        position={[5, 5, -5]}
        intensity={temperature > 35 ? 2 : 1.3}
        color="#ffd99a"
        distance={16}
      />
    </Float>
  );
}

function AtmosphericEnvironment({
  timeOfDay = 12,
  temperature = 24,
  cloudCover,
  pollution = 22,
  quality = 'high'
}) {
  const sunAngle = ((timeOfDay - 6) / 24) * Math.PI * 2;
  const sunHeight = Math.sin(sunAngle);
  const isNight = sunHeight < -0.08;
  const sunPosition = [
    Math.cos(sunAngle) * 45,
    Math.max(-8, sunHeight * 45),
    -18
  ];
  const daylight = isNight ? 0.14 : clamp(0.22 + sunHeight * 0.78, 0.22, 1);
  const haze = Number.isFinite(cloudCover)
    ? clamp(cloudCover / 100 + pollution / 500, 0.05, 0.75)
    : clamp(pollution / 350, 0.05, 0.5);

  return (
    <>
      <color attach="background" args={[isNight ? '#07111c' : '#b8d3cf']} />
      {!isNight && (
        <Sky
          distance={450000}
          turbidity={6 + haze * 8}
          rayleigh={1.4 + daylight * 1.2}
          mieCoefficient={0.005 + haze * 0.018}
          mieDirectionalG={0.78}
          sunPosition={sunPosition}
        />
      )}
      {isNight && (
        <Stars
          radius={80}
          depth={40}
          count={quality === 'high' ? 900 : quality === 'balanced' ? 400 : 160}
          factor={3}
          saturation={0.15}
          fade
          speed={0.2}
        />
      )}
      <hemisphereLight
        color={isNight ? '#89a9c9' : '#d9e9dc'}
        groundColor={isNight ? '#10171d' : '#62705c'}
        intensity={isNight ? 0.12 : 0.35 + daylight * 0.45}
      />
      <directionalLight
        position={sunPosition}
        intensity={isNight ? 0.12 : 0.65 + daylight * 1.55}
        color={temperature > 35 ? '#ffd0a1' : isNight ? '#91aeda' : '#fff2cc'}
        castShadow={quality === 'high'}
        shadow-mapSize-width={quality === 'high' ? 2048 : 1024}
        shadow-mapSize-height={quality === 'high' ? 2048 : 1024}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-bias={-0.00008}
      />
    </>
  );
}

function MovingCloud({ index, cloudCover, windSpeed, windDirection }) {
  const ref = useRef();
  const baseX = ((index * 17) % 27) - 13;
  const baseZ = ((index * 11) % 23) - 11;
  const color = cloudCover > 72 ? '#b9c5c0' : '#f4f1df';
  const angle = ((windDirection || 0) + 180) * Math.PI / 180;

  useFrame((state) => {
    if (!ref.current) return;
    const travel = ((state.clock.elapsedTime * (windSpeed || 0) * 0.028 + index * 7) % 35) - 17.5;
    ref.current.position.set(
      baseX + Math.sin(angle) * travel,
      6.3 + (index % 2) * 0.8,
      baseZ - Math.cos(angle) * travel
    );
  });

  return (
    <group ref={ref}>
      {[
        [0, 0, 0, 1.25, 0.35, 0.55],
        [-0.85, -0.12, 0.05, 0.85, 0.28, 0.45],
        [0.72, -0.05, -0.1, 0.98, 0.3, 0.5],
        [0.02, 0.18, 0.05, 0.7, 0.32, 0.42]
      ].map(([x, y, z, sx, sy, sz], cloudIndex) => (
        <mesh key={cloudIndex} position={[x, y, z]} scale={[sx, sy, sz]}>
          <sphereGeometry args={[1, 12, 8]} />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={0.28 + cloudCover / 400}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}

function WeatherClouds({ cloudCover, windSpeed, windDirection, quality = 'high' }) {
  if (!Number.isFinite(cloudCover) || cloudCover < 12) return null;
  const cloudCount = clamp(
    Math.round(cloudCover / 20),
    1,
    quality === 'high' ? 5 : quality === 'balanced' ? 4 : 2
  );
  return Array.from({ length: cloudCount }, (_, index) => (
    <MovingCloud
      key={index}
      index={index}
      cloudCover={cloudCover}
      windSpeed={windSpeed}
      windDirection={windDirection}
    />
  ));
}

function BroadleafTree({ position, scale = 1, health }) {
  const foliage = health > 65 ? '#34794c' : health > 35 ? '#9b8946' : '#95613e';

  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.7, 0]} castShadow>
        <cylinderGeometry args={[0.11, 0.17, 1.4, 8]} />
        <meshStandardMaterial color="#725039" roughness={1} />
      </mesh>
      {[
        [-0.28, 1.48, 0],
        [0.27, 1.55, 0.08],
        [0, 1.88, -0.12]
      ].map((canopy, i) => (
        <mesh key={i} position={canopy} scale={[1.05, 0.82, 0.95]} castShadow>
          <sphereGeometry args={[0.57, 10, 8]} />
          <meshStandardMaterial color={foliage} roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
}

function Shrub({ position, scale = 1, health, color }) {
  const foliage = health > 35 ? color : '#92744a';

  return (
    <group position={position} scale={scale}>
      <mesh position={[-0.15, 0.2, 0]} castShadow>
        <icosahedronGeometry args={[0.27, 1]} />
        <meshStandardMaterial color={foliage} roughness={1} />
      </mesh>
      <mesh position={[0.16, 0.18, 0.08]} castShadow>
        <icosahedronGeometry args={[0.23, 1]} />
        <meshStandardMaterial color={foliage} roughness={1} />
      </mesh>
    </group>
  );
}

function GrassTuft({ position, health }) {
  const color = health > 35 ? '#a2a45a' : '#a1834d';

  return (
    <group position={position}>
      {[-1, 0, 1].map((i) => (
        <mesh key={i} position={[i * 0.08, 0.22, 0]} rotation={[0, 0, i * -0.22]}>
          <cylinderGeometry args={[0.015, 0.045, 0.5, 4]} />
          <meshStandardMaterial color={color} roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

function Palm({ position, scale = 1, health }) {
  const foliage = health > 35 ? '#648b49' : '#92744a';

  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 1, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.17, 2, 7]} />
        <meshStandardMaterial color="#8b6843" roughness={1} />
      </mesh>
      {Array.from({ length: 7 }, (_, i) => (
        <mesh
          key={i}
          position={[Math.cos(i * Math.PI / 3.5) * 0.4, 2, Math.sin(i * Math.PI / 3.5) * 0.4]}
          rotation={[0.45, i * Math.PI / 3.5, -0.45]}
          castShadow
        >
          <coneGeometry args={[0.16, 1.25, 5]} />
          <meshStandardMaterial color={foliage} roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function Reed({ position, health }) {
  const color = health > 35 ? '#728e4c' : '#a1834d';

  return (
    <group position={position}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[(i - 1) * 0.12, 0.45 + (i % 2) * 0.12, 0]}>
          <cylinderGeometry args={[0.018, 0.035, 0.9 + (i % 2) * 0.25, 5]} />
          <meshStandardMaterial color={color} roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

function terrainHeight(terrain, x, z, elevation, geographic = false) {
  const gridSize = elevation?.gridSize || ELEVATION_GRID_SIZE;
  if (elevation?.values?.length === gridSize * gridSize) {
    const lastIndex = gridSize - 1;
    const column = clamp(((x + 100) / 200) * lastIndex, 0, lastIndex);
    const row = clamp(((100 - z) / 200) * lastIndex, 0, lastIndex);
    const x0 = Math.floor(column);
    const x1 = Math.min(lastIndex, x0 + 1);
    const y0 = Math.floor(row);
    const y1 = Math.min(lastIndex, y0 + 1);
    const xWeight = column - x0;
    const yWeight = row - y0;
    const northWest = elevation.values[y1 * gridSize + x0];
    const northEast = elevation.values[y1 * gridSize + x1];
    const southWest = elevation.values[y0 * gridSize + x0];
    const southEast = elevation.values[y0 * gridSize + x1];
    const north = THREE.MathUtils.lerp(northWest, northEast, xWeight);
    const south = THREE.MathUtils.lerp(southWest, southEast, xWeight);
    return (THREE.MathUtils.lerp(south, north, yWeight) - elevation.center) * 0.008;
  }

  if (geographic) return 0;

  if (terrain === 'dunes') {
    return 0.48 * Math.sin(z * 0.34 + Math.sin(x * 0.12) * 1.5)
      + 0.2 * Math.sin(x * 0.22 + z * 0.11);
  }

  if (terrain === 'plateau') {
    return 0.18 * Math.sin(x * 0.12) + 0.2 * Math.cos(z * 0.14)
      + 0.08 * Math.sin((x + z) * 0.3);
  }

  if (terrain === 'mountain') {
    return 0.22 * Math.sin(x * 0.15) + 0.28 * Math.cos(z * 0.13)
      + 0.1 * Math.sin((x - z) * 0.25);
  }

  return 0.06 * Math.sin(x * 0.2 + z * 0.13);
}

function terrainPosition(terrain, x, z, elevation, geographic = false) {
  return [x, terrainHeight(terrain, x, z, elevation, geographic) - 0.08, z];
}

function AnimatedTerrain({
  terrain,
  elevation,
  color,
  geographic,
  elevationLayer,
  slopeLayer,
  location,
  layerOpacity = 1,
  quality = 'high'
}) {
  const [basemapTexture, setBasemapTexture] = useState(null);
  const renderer = useThree((state) => state.gl);
  const tileUrl = useMemo(() => {
    if (!location) return null;
    const zoom = 14;
    const scale = 2 ** zoom;
    const x = Math.floor((location.longitude + 180) / 360 * scale);
    const latitudeRadians = location.latitude * Math.PI / 180;
    const y = Math.floor(
      (1 - Math.asinh(Math.tan(latitudeRadians)) / Math.PI) / 2 * scale
    );
    return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${y}/${x}`;
  }, [location]);

  useEffect(() => {
    if (!tileUrl) {
      setBasemapTexture(null);
      return undefined;
    }
    let disposed = false;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    const texture = loader.load(tileUrl, (loadedTexture) => {
      if (disposed) {
        loadedTexture.dispose();
        return;
      }
      loadedTexture.colorSpace = THREE.SRGBColorSpace;
      loadedTexture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      loadedTexture.wrapS = THREE.ClampToEdgeWrapping;
      loadedTexture.wrapT = THREE.ClampToEdgeWrapping;
      setBasemapTexture(loadedTexture);
    });
    return () => {
      disposed = true;
      texture.dispose();
    };
  }, [renderer, tileUrl]);

  useEffect(() => () => basemapTexture?.dispose(), [basemapTexture]);

  const terrainDetail = quality === 'high'
    ? [128, 64, 32]
    : quality === 'balanced'
    ? [96, 48, 24]
    : [64, 32, 16];
  const geometries = useMemo(() => terrainDetail.map((segments) => {
    const geometry = new THREE.PlaneGeometry(200, 200, segments, segments);
    geometry.rotateX(-Math.PI / 2);
    return geometry;
  }), [quality]);
  useEffect(() => () => geometries.forEach((geometry) => geometry.dispose()), [geometries]);
  const targetHeights = useMemo(() => geometries.map((geometry) => {
    const positions = geometry.attributes.position;
    return Array.from({ length: positions.count }, (_, index) => (
      terrainHeight(
        terrain,
        positions.getX(index),
        positions.getZ(index),
        elevation,
        geographic
      )
    ));
  }), [elevation, geographic, geometries, terrain]);
  const targetRef = useRef(targetHeights);
  const transitioning = useRef(true);

  targetRef.current = targetHeights;

  useEffect(() => {
    for (const geometry of geometries) {
      const positions = geometry.attributes.position;
      const colors = new Float32Array(positions.count * 3);
      const low = new THREE.Color('#31594d');
      const high = new THREE.Color('#d8c18b');
      const steep = new THREE.Color('#c7c8bd');
      const elevationRange = Math.max((elevation?.max || 0) - (elevation?.min || 0), 1);

      for (let index = 0; index < positions.count; index += 1) {
        const x = positions.getX(index);
        const z = positions.getZ(index);
        const height = terrainHeight(terrain, x, z, elevation, geographic);
        let vertexColor = new THREE.Color(color);
        if (elevation && elevationLayer) {
          const normalized = clamp((height / 0.008 + elevation.center - elevation.min) / elevationRange, 0, 1);
          vertexColor = low.clone().lerp(high, normalized);
        }
        if (elevation && slopeLayer) {
          const dx = terrainHeight(terrain, x + 1, z, elevation, geographic)
            - terrainHeight(terrain, x - 1, z, elevation, geographic);
          const dz = terrainHeight(terrain, x, z + 1, elevation, geographic)
            - terrainHeight(terrain, x, z - 1, elevation, geographic);
          const slope = clamp(Math.atan(Math.hypot(dx, dz) / 2) / (Math.PI / 4), 0, 1);
          vertexColor = vertexColor.lerp(steep, slope);
        }
        vertexColor.toArray(colors, index * 3);
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
  }, [color, elevation, elevationLayer, geographic, geometries, slopeLayer, terrain]);

  useEffect(() => {
    transitioning.current = true;
  }, [targetHeights]);

  useFrame((_, delta) => {
    if (!transitioning.current) return;

    const amount = 1 - Math.exp(-3 * delta);
    let moving = false;

    geometries.forEach((geometry, level) => {
      const positions = geometry.attributes.position;
      const targets = targetRef.current[level];
      for (let index = 0; index < positions.count; index += 1) {
        const current = positions.getY(index);
        const target = targets[index];
        const next = THREE.MathUtils.lerp(current, target, amount);
        positions.setY(index, next);
        if (Math.abs(next - target) > 0.005) moving = true;
      }
      positions.needsUpdate = true;
      geometry.computeVertexNormals();
    });

    transitioning.current = moving;
  });

  return (
    <Detailed distances={[0, 20, 34]}>
      {geometries.map((geometry, index) => (
        <mesh key={index} position={[0, -0.08, 0]} receiveShadow>
          <primitive object={geometry} attach="geometry" />
          <meshStandardMaterial
            color={color}
            map={geographic ? basemapTexture : null}
            vertexColors={Boolean(elevation && (elevationLayer || slopeLayer))}
            roughness={0.9}
            metalness={0.02}
            opacity={clamp(layerOpacity, 0.15, 1)}
            transparent={Boolean(basemapTexture) && layerOpacity < 1}
          />
        </mesh>
      ))}
    </Detailed>
  );
}

function CameraTransition({ mode, sceneKey }) {
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls);
  const destination = useMemo(() => {
    if (mode === 'ground') return new THREE.Vector3(0, 3.2, 8.2);
    if (mode === 'satellite') return new THREE.Vector3(0, 24, 24);
    if (mode === 'fly') return new THREE.Vector3(18, 10, 18);
    return new THREE.Vector3(10, 14, 15);
  }, [mode, sceneKey]);
  const target = useMemo(
    () => new THREE.Vector3(0, mode === 'ground' ? 1 : 0, 0),
    [mode, sceneKey]
  );
  const active = useRef(true);

  useEffect(() => {
    active.current = true;
  }, [destination, sceneKey]);

  useFrame((_, delta) => {
    if (!active.current) return;
    const amount = 1 - Math.exp(-2.2 * delta);
    camera.position.lerp(destination, amount);
    if (controls) {
      controls.target.lerp(target, amount);
      controls.update();
    }
    if (camera.position.distanceTo(destination) < 0.035) active.current = false;
  });

  return null;
}

function FlyNavigation({ enabled }) {
  const camera = useThree((state) => state.camera);
  const keys = useRef({});

  useEffect(() => {
    if (!enabled) return undefined;
    const onKeyDown = (event) => { keys.current[event.code] = true; };
    const onKeyUp = (event) => { keys.current[event.code] = false; };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [enabled]);

  useFrame((_, delta) => {
    if (!enabled) return;
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();
    const movement = new THREE.Vector3();
    if (keys.current.KeyW) movement.add(forward);
    if (keys.current.KeyS) movement.sub(forward);
    if (keys.current.KeyD) movement.add(right);
    if (keys.current.KeyA) movement.sub(right);
    if (keys.current.KeyE) movement.y += 1;
    if (keys.current.KeyQ) movement.y -= 1;
    if (movement.lengthSq()) {
      camera.position.add(movement.normalize().multiplyScalar(delta * 12));
    }
  });

  return null;
}

function MappedLandUse({ elements, location, terrain, elevation, radiusMeters, activeLayers, opacity = 0.68 }) {
  const surfaces = useMemo(() => {
    const polygons = [];
    const latitudeScale = 111320;
    const longitudeScale = latitudeScale * Math.cos(location.latitude * Math.PI / 180);
    const sceneScale = 100 / radiusMeters;
    const colors = {
      forest: '#39784e',
      wetland: '#3c807a',
      grassland: '#a7a15e',
      urban: '#77827e',
      industrial: '#a36b5d',
      farmland: '#a99159',
      other: '#8e987c'
    };

    for (const feature of elements) {
      const tags = feature.tags || {};
      if (!Array.isArray(feature.geometry) || feature.geometry.length < 4) continue;
      const first = feature.geometry[0];
      const last = feature.geometry.at(-1);
      if (first.lat !== last.lat || first.lon !== last.lon) continue;
      const landUse = tags.landuse;
      const kind = ['forest'].includes(landUse) || tags.natural === 'wood'
        ? 'forest'
        : tags.natural === 'wetland' || tags.landuse === 'reservoir'
        ? 'wetland'
        : ['meadow', 'grass', 'grassland', 'orchard', 'vineyard'].includes(landUse) ||
            ['grassland', 'scrub', 'heath'].includes(tags.natural)
        ? 'grassland'
        : ['residential', 'commercial', 'retail'].includes(landUse)
        ? 'urban'
        : ['industrial', 'quarry'].includes(landUse)
        ? 'industrial'
        : ['farmland', 'construction', 'brownfield'].includes(landUse)
        ? 'farmland'
        : null;
      if (!kind) continue;
      if (
        (kind === 'urban' || kind === 'industrial')
          ? !activeLayers.urban
          : !activeLayers.landUse
      ) continue;

      const points = feature.geometry.map((point) => ({
        x: (point.lon - location.longitude) * longitudeScale * sceneScale,
        z: -(point.lat - location.latitude) * latitudeScale * sceneScale
      }));
      const shape = new THREE.Shape();
      shape.moveTo(points[0].x, -points[0].z);
      points.slice(1).forEach((point) => shape.lineTo(point.x, -point.z));
      const geometry = new THREE.ShapeGeometry(shape);
      geometry.rotateX(-Math.PI / 2);
      const positions = geometry.attributes.position;
      for (let index = 0; index < positions.count; index += 1) {
        positions.setY(
          index,
          terrainHeight(terrain, positions.getX(index), positions.getZ(index), elevation, true) - 0.025
        );
      }
      positions.needsUpdate = true;
      polygons.push({ geometry, color: colors[kind], id: `${feature.type}-${feature.id}` });
    }

    return polygons;
  }, [activeLayers.landUse, activeLayers.urban, elements, elevation, location, radiusMeters, terrain]);
  useEffect(() => () => surfaces.forEach((surface) => surface.geometry.dispose()), [surfaces]);

  return (
    <>
      {surfaces.map((surface) => (
        <mesh key={surface.id} geometry={surface.geometry} receiveShadow>
          <meshStandardMaterial
            color={surface.color}
            transparent
            opacity={clamp(opacity, 0.15, 1)}
            side={THREE.DoubleSide}
            roughness={1}
            depthWrite={false}
          />
        </mesh>
      ))}
    </>
  );
}

function WaterFeature({ type, rain }) {
  if (type === 'stream') {
    return (
      <mesh position={[0, 0.08, 4]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.4, 18]} />
        <meshPhysicalMaterial color="#368d9d" roughness={0.14} metalness={0.03} clearcoat={0.85} clearcoatRoughness={0.12} ior={1.333} />
      </mesh>
    );
  }

  if (type === 'lake') {
    const level = clamp(0.45 + rain / 180, 0.45, 1);

    return (
      <mesh position={[0, 0.06, -3]} rotation={[-Math.PI / 2, 0, 0]} scale={[4.3 * level, 2.8 * level, 1]}>
        <circleGeometry args={[1, 48]} />
        <meshPhysicalMaterial color="#438fa0" roughness={0.14} metalness={0.03} clearcoat={0.9} clearcoatRoughness={0.1} ior={1.333} />
      </mesh>
    );
  }

  if (type === 'oasis') {
    const level = clamp(0.5 + rain / 200, 0.5, 1);

    return (
      <mesh position={[0, 0.08, 1]} rotation={[-Math.PI / 2, 0, 0]} scale={[1.7 * level, 1.15 * level, 1]}>
        <circleGeometry args={[1, 36]} />
        <meshPhysicalMaterial color="#4b9294" roughness={0.16} metalness={0.03} clearcoat={0.85} clearcoatRoughness={0.12} ior={1.333} />
      </mesh>
    );
  }

  if (type === 'wadi' && rain > 35) {
    return (
      <mesh position={[0, 0.04, 4]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.1, 14]} />
        <meshPhysicalMaterial color="#729aa0" roughness={0.2} transparent opacity={0.78} clearcoat={0.65} clearcoatRoughness={0.18} ior={1.333} />
      </mesh>
    );
  }

  return null;
}

function MappedWater({ elements, location, terrain, elevation, radiusMeters, opacity = 0.78 }) {
  const shapes = useMemo(() => {
    const surfaces = [];
    const streams = [];
    const latitudeScale = 111320;
    const longitudeScale = latitudeScale * Math.cos(location.latitude * Math.PI / 180);
    const sceneScale = 100 / radiusMeters;

    for (const feature of elements) {
      const tags = feature.tags || {};
      if (
        !tags.water &&
        tags.natural !== 'water' &&
        tags.natural !== 'wetland' &&
        tags.landuse !== 'reservoir' &&
        !tags.waterway
      ) continue;
      if (!Array.isArray(feature.geometry) || feature.geometry.length < 2) continue;

      const points = feature.geometry.map((point) => ({
        x: (point.lon - location.longitude) * longitudeScale * sceneScale,
        z: -(point.lat - location.latitude) * latitudeScale * sceneScale
      }));
      const first = points[0];
      const last = points.at(-1);
      const closed = points.length > 3 && first.x === last.x && first.z === last.z;

      if (closed && (
        tags.water ||
        tags.natural === 'water' ||
        tags.natural === 'wetland' ||
        tags.landuse === 'reservoir'
      )) {
        const shape = new THREE.Shape();
        shape.moveTo(points[0].x, -points[0].z);
        points.slice(1).forEach((point) => shape.lineTo(point.x, -point.z));
        const geometry = new THREE.ShapeGeometry(shape);
        geometry.rotateX(-Math.PI / 2);
        const positions = geometry.attributes.position;

        for (let index = 0; index < positions.count; index += 1) {
          positions.setY(
            index,
            terrainHeight(terrain, positions.getX(index), positions.getZ(index), elevation, true) - 0.025
          );
        }
        positions.needsUpdate = true;
        surfaces.push({
          id: feature.id,
          geometry,
          color: tags.natural === 'wetland' ? '#527f70' : '#438fa0'
        });
      } else if (tags.waterway && points.length > 1) {
        const vertices = points.map((point) => new THREE.Vector3(
          point.x,
          terrainHeight(terrain, point.x, point.z, elevation, true) - 0.015,
          point.z
        ));
        streams.push({
          id: feature.id,
          geometry: new THREE.BufferGeometry().setFromPoints(vertices)
        });
      }
    }

    return { surfaces, streams };
  }, [elements, elevation, location, radiusMeters, terrain]);
  useEffect(() => () => {
    shapes.surfaces.forEach((surface) => surface.geometry.dispose());
    shapes.streams.forEach((stream) => stream.geometry.dispose());
  }, [shapes]);

  return (
    <>
      {shapes.surfaces.map((surface) => (
        <mesh key={`water-${surface.id}`} geometry={surface.geometry}>
          <meshPhysicalMaterial
            color={surface.color}
            roughness={0.14}
            metalness={0.03}
            clearcoat={0.9}
            clearcoatRoughness={0.1}
            ior={1.333}
            transparent
            opacity={clamp(opacity, 0.15, 1)}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
      {shapes.streams.map((stream) => (
        <line key={`stream-${stream.id}`} geometry={stream.geometry}>
          <lineBasicMaterial color="#438fa0" transparent opacity={clamp(opacity, 0.15, 1)} />
        </line>
      ))}
    </>
  );
}

function FirePatch({ position }) {
  return (
    <group position={[position[0], position[1] + 0.1, position[2]]}>
      <mesh>
        <coneGeometry args={[0.2, 0.7, 6]} />
        <meshBasicMaterial color="#ff762f" />
      </mesh>
      <Sparkles count={8} scale={0.9} size={3} speed={2} color="#ffc45c" />
    </group>
  );
}

function mappedVegetationType(tags = {}) {
  const landUse = tags.landuse;
  if (landUse === 'forest' || tags.natural === 'wood') return 'tree';
  if (tags.natural === 'wetland') return 'reed';
  if (['orchard', 'vineyard'].includes(landUse)) return 'oak';
  if (['meadow', 'grass', 'grassland'].includes(landUse) || tags.natural === 'grassland') return 'grass';
  if (tags.natural === 'scrub' || tags.natural === 'heath') return 'shrub';
  return null;
}

function pointInScenePolygon(point, polygon) {
  let inside = false;
  for (let index = 0, previousIndex = polygon.length - 1;
    index < polygon.length;
    previousIndex = index, index += 1) {
    const current = polygon[index];
    const previous = polygon[previousIndex];
    const crosses = (current.z > point.z) !== (previous.z > point.z);
    const xAtCrossing = ((previous.x - current.x) * (point.z - current.z))
      / (previous.z - current.z || Number.EPSILON) + current.x;
    if (crosses && point.x < xAtCrossing) inside = !inside;
  }
  return inside;
}

function mappedVegetationPlants(elements, location, terrain, elevation, radiusMeters, density) {
  const longitudeScale = 111320 * Math.cos(location.latitude * Math.PI / 180);
  const sceneScale = 100 / radiusMeters;
  const polygons = elements
    .filter((element) => (
      element.type === 'way' &&
      mappedVegetationType(element.tags) &&
      Array.isArray(element.geometry) &&
      element.geometry.length >= 4 &&
      element.geometry[0].lat === element.geometry.at(-1).lat &&
      element.geometry[0].lon === element.geometry.at(-1).lon
    ))
    .map((element) => ({
      type: mappedVegetationType(element.tags),
      points: element.geometry.map((point) => ({
        x: (point.lon - location.longitude) * longitudeScale * sceneScale,
        z: -(point.lat - location.latitude) * 111320 * sceneScale
      }))
    }));
  const plants = [];
  const vegetationDensity = clamp(density, 0, 100) / 100;

  for (let x = -90; x <= 90; x += 10) {
    for (let z = -90; z <= 90; z += 10) {
      const variation = Math.abs(Math.sin(x * 12.9898 + z * 78.233));
      if (variation > vegetationDensity) continue;
      const polygon = polygons.find(({ points }) => pointInScenePolygon({ x, z }, points));
      if (!polygon) continue;
      plants.push({
        position: terrainPosition(terrain, x, z, elevation, true),
        type: polygon.type,
        scale: 0.6 + variation * 0.55
      });
    }
  }
  return plants;
}

function WindFlow({
  speed,
  directionTo,
  terrain,
  elevation,
  geographic,
  opacity = 0.82,
  quality = 'high'
}) {
  const pointsRef = useRef();
  const particleCount = quality === 'high' ? 144 : quality === 'balanced' ? 96 : 48;
  const geometry = useMemo(() => {
    const nextGeometry = new THREE.BufferGeometry();
    nextGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(particleCount * 3), 3)
    );
    return nextGeometry;
  }, []);
  const direction = useMemo(() => {
    const angle = (directionTo || 0) * Math.PI / 180;
    return new THREE.Vector3(Math.sin(angle), 0, -Math.cos(angle)).normalize();
  }, [directionTo]);
  const arrows = useMemo(() => {
    const positions = [[-58, -35], [0, 32], [58, -24]];
    return positions.map(([x, z]) => new THREE.ArrowHelper(
      direction,
      new THREE.Vector3(
        x,
        terrainHeight(terrain, x, z, elevation, geographic) + 2.5,
        z
      ),
      8,
      '#82d9e7',
      1.25,
      0.7
    ));
  }, [direction, elevation, geographic, terrain]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => arrows.forEach((arrow) => {
    arrow.line.geometry.dispose();
    arrow.cone.geometry.dispose();
    arrow.line.material.dispose();
    arrow.cone.material.dispose();
  }), [arrows]);

  useFrame((state) => {
    if (!pointsRef.current || speed <= 0) return;
    const positions = geometry.attributes.position;
    const angle = (directionTo || 0) * Math.PI / 180;
    const dx = Math.sin(angle);
    const dz = -Math.cos(angle);
    const crossX = -dz;
    const crossZ = dx;
    const terrainScale = geographic && elevation ? 1 : 0;
    for (let index = 0; index < particleCount; index += 1) {
      const phase = (state.clock.elapsedTime * speed * 0.0015 + index / particleCount) % 1;
      const crossTrack = ((index * 37) % 31 - 15) * 4;
      let x = (phase * 200 - 100) * dx + crossTrack * crossX;
      let z = (phase * 200 - 100) * dz + crossTrack * crossZ;
      if (terrainScale) {
        const slopeX = terrainHeight(terrain, x + 3, z, elevation, true) -
          terrainHeight(terrain, x - 3, z, elevation, true);
        const slopeZ = terrainHeight(terrain, x, z + 3, elevation, true) -
          terrainHeight(terrain, x, z - 3, elevation, true);
        const terrainDeflection = clamp((slopeX * crossX + slopeZ * crossZ) * 0.22, -0.5, 0.5);
        x += crossX * terrainDeflection;
        z += crossZ * terrainDeflection;
      }
      const height = terrainHeight(terrain, x, z, elevation, geographic);
      positions.setXYZ(
        index,
        x,
        height + 2.4 + (index % 5) * 0.45 + Math.sin(state.clock.elapsedTime + index) * 0.12,
        z
      );
    }
    positions.needsUpdate = true;
  });

  if (!Number.isFinite(speed) || !Number.isFinite(directionTo)) return null;
  return (
    <>
      {arrows.map((arrow, index) => <primitive key={index} object={arrow} />)}
      <points ref={pointsRef} geometry={geometry} frustumCulled={false}>
        <pointsMaterial
          color="#8be6ef"
          size={0.42}
          sizeAttenuation
          transparent
          opacity={clamp(opacity, 0.15, 1)}
          depthWrite={false}
        />
      </points>
    </>
  );
}

function RunoffParticles({ paths, terrain, elevation, intensity, quality = 'high' }) {
  const pointsRef = useRef();
  const maximumParticles = quality === 'high' ? 96 : quality === 'balanced' ? 64 : 32;
  const count = Math.min(maximumParticles, Math.max(12, paths.length * 2));
  const geometry = useMemo(() => {
    const nextGeometry = new THREE.BufferGeometry();
    nextGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    return nextGeometry;
  }, [count]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame((state) => {
    if (!pointsRef.current || !paths.length) return;
    const positions = geometry.attributes.position;
    const flowRate = 0.08 + intensity * 0.004;
    for (let index = 0; index < count; index += 1) {
      const [fromX, fromZ, toX, toZ] = paths[index % paths.length];
      const phase = (state.clock.elapsedTime * flowRate + index / count) % 1;
      const x = THREE.MathUtils.lerp(fromX, toX, phase);
      const z = THREE.MathUtils.lerp(fromZ, toZ, phase);
      positions.setXYZ(index, x, terrainHeight(terrain, x, z, elevation, true) + 0.25, z);
    }
    positions.needsUpdate = true;
  });
  if (!paths.length) return null;
  return (
    <points ref={pointsRef} geometry={geometry} frustumCulled={false}>
      <pointsMaterial
        color="#8be8f4"
        size={clamp(intensity / 30, 0.12, 0.5)}
        sizeAttenuation
        transparent
        opacity={0.9}
        depthWrite={false}
      />
    </points>
  );
}

function RunoffLayer({
  elevation,
  analysis,
  terrain,
  intensity,
  runoffMultiplier = 1,
  quality = 'high'
}) {
  const geometries = useMemo(() => {
    if (!elevation || !analysis || intensity <= 0) return null;
    const vertices = [];
    const ponds = [];
    const paths = [];
    const gridSize = analysis.gridSize;

    analysis.downstream.forEach((target, index) => {
      const row = Math.floor(index / gridSize);
      const column = index % gridSize;
      const x = (column / (gridSize - 1)) * 180 - 90;
      const z = (row / (gridSize - 1)) * 180 - 90;
      if (target < 0 && analysis.accumulation[index] >= 3) {
        ponds.push(
          x,
          terrainHeight(terrain, x, z, elevation, true) + 0.2,
          z
        );
      }
      if (target < 0 || analysis.accumulation[target] < 2) return;
      const targetRow = Math.floor(target / gridSize);
      const targetColumn = target % gridSize;
      const targetX = (targetColumn / (gridSize - 1)) * 180 - 90;
      const targetZ = (targetRow / (gridSize - 1)) * 180 - 90;
      vertices.push(
        x,
        terrainHeight(terrain, x, z, elevation, true) + 0.12,
        z,
        targetX,
        terrainHeight(terrain, targetX, targetZ, elevation, true) + 0.12,
        targetZ
      );
      paths.push([x, z, targetX, targetZ]);
    });

    return {
      drainage: vertices.length
        ? new THREE.BufferGeometry().setAttribute(
            'position',
            new THREE.Float32BufferAttribute(vertices, 3)
          )
        : null,
      ponds: ponds.length
        ? new THREE.BufferGeometry().setAttribute(
            'position',
            new THREE.Float32BufferAttribute(ponds, 3)
          )
        : null,
      paths
    };
  }, [analysis, elevation, intensity, terrain]);
  useEffect(() => () => {
    geometries?.drainage?.dispose();
    geometries?.ponds?.dispose();
  }, [geometries]);

  if (!geometries || (!geometries.drainage && !geometries.ponds)) return null;
  return (
    <>
      {geometries.drainage && (
        <lineSegments geometry={geometries.drainage}>
          <lineBasicMaterial
            color="#70d9e9"
            transparent
            opacity={clamp(intensity / 100 * runoffMultiplier, 0.12, 0.85)}
          />
        </lineSegments>
      )}
      {geometries.ponds && (
        <points geometry={geometries.ponds}>
          <pointsMaterial
            color="#65c6e5"
            size={clamp(intensity * runoffMultiplier / 12, 1, 4)}
            transparent
            opacity={0.75}
            depthWrite={false}
          />
        </points>
      )}
      {geometries.paths.length > 0 && (
        <RunoffParticles
          paths={geometries.paths}
          terrain={terrain}
          elevation={elevation}
          intensity={intensity * runoffMultiplier}
          quality={quality}
        />
      )}
    </>
  );
}

function PollutionPlume({
  enabled,
  values,
  terrain,
  elevation,
  geographic,
  opacity = 0.82,
  quality = 'high'
}) {
  const pointsRef = useRef();
  const particleCount = quality === 'high' ? 180 : quality === 'balanced' ? 120 : 60;
  const geometry = useMemo(() => {
    const nextGeometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const concentration = clamp(Math.max(values.pm25 / 250, values.pm10 / 500), 0, 1);
    const color = new THREE.Color('#ed795e').lerp(new THREE.Color('#efd46c'), 1 - concentration);
    for (let index = 0; index < particleCount; index += 1) {
      color.toArray(colors, index * 3);
    }
    nextGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    nextGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return nextGeometry;
  }, [values.pm10, values.pm25]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const source = useMemo(() => ({
    center: [0, 0],
    north: [0, -68],
    east: [68, 0],
    west: [-68, 0]
  }[values.source] || [0, 0]), [values.source]);
  const angle = values.windDirection * Math.PI / 180;
  const windDistance = values.windSpeed / 60 * 72;
  const concentration = clamp(Math.max(values.pm25 / 250, values.pm10 / 500), 0, 1);
  const heatColor = concentration > 0.55 ? '#e8795e' : '#e5c56e';

  useFrame((state) => {
    if (!enabled || !pointsRef.current) return;
    const positions = geometry.attributes.position;
    const angle = values.windDirection * Math.PI / 180;
    const windDistance = values.windSpeed / 60 * 72;
    for (let index = 0; index < particleCount; index += 1) {
      const age = (state.clock.elapsedTime * 0.08 + index / particleCount) % 1;
      const spread = ((index * 37) % 101) / 100 - 0.5;
      const distance = 5 + age * windDistance;
      const x = source[0] + Math.sin(angle) * distance + Math.cos(angle) * spread * 8;
      const z = source[1] - Math.cos(angle) * distance + Math.sin(angle) * spread * 8;
      const y = terrainHeight(terrain, x, z, elevation, geographic)
        + 0.5 + age * 2.6 + Math.sin(state.clock.elapsedTime + index) * 0.13;
      positions.setXYZ(index, x, y, z);
    }
    positions.needsUpdate = true;
  });

  if (!enabled || values.pm25 + values.pm10 <= 0) return null;
  return (
    <>
      {Array.from({ length: 5 }, (_, index) => {
        const age = index / 4;
        const distance = 12 + age * windDistance;
        const x = source[0] + Math.sin(angle) * distance;
        const z = source[1] - Math.cos(angle) * distance;
        const radius = 9 + age * 13;
        return (
          <group
            key={`heat-${index}`}
            position={[
              x,
              terrainHeight(terrain, x, z, elevation, geographic) + 0.04,
              z
            ]}
            rotation={[0, Math.PI / 2 - angle, 0]}
          >
            <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[radius, radius * 0.55, 1]}>
              <circleGeometry args={[1, 48]} />
              <meshBasicMaterial
                color={heatColor}
                transparent
                opacity={clamp((0.1 + concentration * 0.2) * (1 - age * 0.65) * opacity, 0.02, 0.8)}
                depthWrite={false}
              />
            </mesh>
          </group>
        );
      })}
      <points ref={pointsRef} geometry={geometry} frustumCulled={false}>
        <pointsMaterial
          size={0.58}
          sizeAttenuation
          vertexColors
          transparent
          opacity={clamp(opacity, 0.15, 1)}
          depthWrite={false}
        />
      </points>
    </>
  );
}

function Ecosystem({
  ecosystem,
  rain,
  temperature,
  pollution,
  elevation,
  location,
  radiusMeters,
  cloudCover,
  windSpeed,
  windDirection,
  windFlowSpeed,
  windDirectionTo,
  windFlowEnabled,
  mapElements = [],
  fire,
  activeLayers,
  vegetationDensity,
  season,
  pollutionSimulation,
  pollutionSceneValues,
  pollutionEnabled,
  terrainAnalysis,
  runoffIntensity,
  runoffMultiplier,
  runoffEnabled,
  cameraMode,
  timeOfDay,
  layerOpacity,
  renderQuality = 'high'
}) {
  const health = calculateHealth(rain, temperature, pollution);
  const vegetationRef = useRef();
  const seasonalStress = season === 'summer'
    ? Math.max(0, temperature - 28) * 0.6
    : season === 'winter'
    ? 4
    : 0;
  const vegetationHealth = clamp(
    health - seasonalStress - (season === 'autumn' ? 8 : 0),
    8,
    100
  );
  useFrame((state) => {
    if (!vegetationRef.current) return;
    const windFactor = clamp((windSpeed || 0) / 60, 0, 1);
    const direction = ((windDirection || 0) + 180) * Math.PI / 180;
    const sway = (location ? windFactor : 0.12) * 0.025;
    vegetationRef.current.rotation.x = Math.cos(direction) * Math.sin(state.clock.elapsedTime * 1.2) * sway;
    vegetationRef.current.rotation.z = Math.sin(direction) * Math.sin(state.clock.elapsedTime * 1.2) * sway;
  });

  const plants = useMemo(() => {
    if (location) {
      if (!activeLayers.vegetation) return [];
      return mappedVegetationPlants(
        mapElements,
        location,
        ecosystem.terrain,
        elevation,
        radiusMeters,
        vegetationDensity
      );
    }
    const result = [];

    for (let x = -8; x <= 8; x += 1.65) {
      for (let z = -7; z <= 4; z += 1.55) {
        if (Math.abs(x) < 1.4 && z > -1) continue;

        const variation = Math.abs(Math.sin(x * 12.9898 + z * 78.233));
        const plantX = x + Math.sin(x * z) * 0.22;
        const plantZ = z + Math.cos(x + z) * 0.2;
        const position = terrainPosition(ecosystem.terrain, plantX, plantZ, elevation);

        if (ecosystem.vegetation === 'forest' && variation > 0.16) {
          result.push({
            position,
            type: variation > 0.79 ? 'oak' : 'tree',
            scale: 0.7 + variation * 0.35
          });
        } else if (ecosystem.vegetation === 'steppe' && variation > 0.29) {
          result.push({
            position,
            type: variation > 0.82 ? 'tree' : variation > 0.57 ? 'shrub' : 'grass',
            scale: 0.65 + variation * 0.3
          });
        } else if (ecosystem.vegetation === 'desert' && variation > 0.76) {
          result.push({ position, type: 'shrub', scale: 0.5 + variation * 0.3 });
        } else if (ecosystem.vegetation === 'wetland' && variation > 0.28
          && !(Math.abs(x) < 4 && z < 0)) {
          result.push({
            position,
            type: variation > 0.81 ? 'oak' : 'reed',
            scale: 0.75 + variation * 0.24
          });
        }
      }
    }

    if (ecosystem.vegetation === 'desert') {
      result.push(
        { position: terrainPosition(ecosystem.terrain, -2.4, 1.2, elevation), type: 'palm', scale: 0.8 },
        { position: terrainPosition(ecosystem.terrain, 2.1, 1.7, elevation), type: 'palm', scale: 1 },
        { position: terrainPosition(ecosystem.terrain, -1.9, -0.9, elevation), type: 'palm', scale: 0.7 }
      );
    }

    return result.slice(0, Math.round(result.length * vegetationDensity / 100));
  }, [activeLayers.vegetation, ecosystem, elevation, location, mapElements, radiusMeters, vegetationDensity]);
  const visiblePlants = renderQuality === 'low'
    ? plants.filter((_, index) => index % 2 === 0)
    : plants;

  const fogColor = pollution > 65 ? '#9b8771' : ecosystem.fog;
  const groundColor = health > 60
    ? ecosystem.ground
    : health > 35
    ? ecosystem.stressedGround
    : ecosystem.dryGround;

  return (
    <>
      <AtmosphericEnvironment
        timeOfDay={timeOfDay}
        temperature={temperature}
        cloudCover={cloudCover}
        pollution={pollution}
        quality={renderQuality}
      />
      {timeOfDay >= 6 && timeOfDay <= 18 ? (
        <fog attach="fog" args={[fogColor, 12, pollution > 65 ? 24 : 38]} />
      ) : (
        <fog attach="fog" args={['#0e1a24', 14, 32]} />
      )}

      <SunObject temperature={temperature} />
      {activeLayers.temperature && (
        <WeatherClouds
          cloudCover={location ? cloudCover : null}
          windSpeed={windSpeed}
          windDirection={windDirection}
          quality={renderQuality}
        />
      )}
      {activeLayers.wind && windFlowEnabled && (
        <WindFlow
          speed={windFlowSpeed}
          directionTo={windDirectionTo}
          terrain={ecosystem.terrain}
          elevation={elevation}
          geographic={Boolean(location)}
          opacity={(layerOpacity?.wind ?? 82) / 100}
          quality={renderQuality}
        />
      )}

      <AnimatedTerrain
        terrain={ecosystem.terrain}
        elevation={elevation}
        color={groundColor}
        geographic={Boolean(location)}
        elevationLayer={activeLayers.elevation}
        slopeLayer={activeLayers.slope}
        location={location}
        layerOpacity={layerOpacity?.elevation ?? 1}
        quality={renderQuality}
      />

      <group ref={vegetationRef}>
        {visiblePlants.map((plant, i) => {
        if (plant.type === 'shrub') {
          return <Shrub key={i} position={plant.position} scale={plant.scale} health={vegetationHealth} color={groundColor} />;
        }
        if (plant.type === 'grass') {
          return <GrassTuft key={i} position={plant.position} health={vegetationHealth} />;
        }
        if (plant.type === 'oak') {
          return <BroadleafTree key={i} position={plant.position} scale={plant.scale} health={vegetationHealth} />;
        }
        if (plant.type === 'palm') {
          return <Palm key={i} position={plant.position} scale={plant.scale} health={vegetationHealth} />;
        }
        if (plant.type === 'reed') {
          return <Reed key={i} position={plant.position} health={vegetationHealth} />;
        }
        return <Tree key={i} position={plant.position} scale={plant.scale} health={vegetationHealth} />;
        })}
      </group>

      {location && (activeLayers.landUse || activeLayers.urban) && (
        <MappedLandUse
          elements={mapElements}
          location={location}
          terrain={ecosystem.terrain}
          elevation={elevation}
          radiusMeters={radiusMeters}
          activeLayers={activeLayers}
          opacity={(layerOpacity?.landUse ?? 68) / 100}
        />
      )}
      {activeLayers.water && (location
        ? (
          <MappedWater
            elements={mapElements}
            location={location}
            terrain={ecosystem.terrain}
            elevation={elevation}
            radiusMeters={radiusMeters}
            opacity={(layerOpacity?.water ?? 78) / 100}
          />
        )
        : <WaterFeature type={ecosystem.water} rain={rain} />)}

      {location && runoffEnabled && (
        <RunoffLayer
          elevation={elevation}
          analysis={terrainAnalysis}
          terrain={ecosystem.terrain}
          intensity={runoffIntensity}
          runoffMultiplier={runoffMultiplier}
          quality={renderQuality}
        />
      )}

      {activeLayers.airQuality && (
        <PollutionPlume
          enabled={pollutionEnabled}
          values={pollutionSceneValues || pollutionSimulation}
          terrain={ecosystem.terrain}
          elevation={elevation}
          geographic={Boolean(location)}
          opacity={(layerOpacity?.airQuality ?? 82) / 100}
          quality={renderQuality}
        />
      )}

      {fire && visiblePlants.filter((_, index) => index % 12 === 0).map((plant, index) => (
        <FirePatch key={index} position={plant.position} />
      ))}

      {!location && ecosystem.terrain === 'mountain' && [-8, 8].map((x) => (
        <mesh key={x} position={[x, 1.1, -8]}>
          <coneGeometry args={[5, 5, 5]} />
          <meshStandardMaterial color="#657e72" roughness={1} />
        </mesh>
      ))}

      {!location && ecosystem.terrain === 'plateau' && [-8, 8].map((x) => (
        <mesh key={x} position={[x, 1.15, -9]}>
          <boxGeometry args={[9, 2.3, 4]} />
          <meshStandardMaterial color="#a18b5d" roughness={1} />
        </mesh>
      ))}

      {activeLayers.rainfall && (
        <Sparkles
          count={Math.round(rain * 1.2)}
          scale={[16, 8, 16]}
          size={2}
          speed={rain / 30}
          color="#e0f5ff"
          opacity={0.7}
        />
      )}

      <CameraTransition
        mode={cameraMode}
        sceneKey={location ? `${location.latitude},${location.longitude}` : ecosystem.id}
      />
      <FlyNavigation enabled={cameraMode === 'fly'} />
      <OrbitControls
        makeDefault
        enablePan={cameraMode !== 'ground'}
        enableDamping
        dampingFactor={0.075}
        rotateSpeed={cameraMode === 'satellite' ? 0.42 : 0.65}
        panSpeed={0.7}
        zoomSpeed={0.85}
        minDistance={cameraMode === 'ground' ? 4 : cameraMode === 'satellite' ? 12 : 7}
        maxDistance={cameraMode === 'ground' ? 18 : cameraMode === 'satellite' ? 55 : 42}
        maxPolarAngle={Math.PI / 2.05}
      />
    </>
  );
}

function Metric({ icon: Icon, label, value, unit, color }) {
  return (
    <div className="metric">
      <div className="metric-icon" style={{ color }}>
        <Icon size={19} />
      </div>

      <div>
        <div className="metric-label">{label}</div>
        <div className="metric-value">
          {value}<span>{unit}</span>
        </div>
      </div>
    </div>
  );
}

function SourceStatus({ label, source, status, error, t }) {
  const text = {
    idle: t.noCoordinates,
    loading: t.loading,
    ready: t.available,
    error: t.unavailable
  }[status];

  return (
    <div className={`source-status ${status}`}>
      <span className="source-status-dot" />
      <div>
        <strong>{label}</strong>
        <small>{source} · {text}</small>
        {error && <small className="source-error">{error}</small>}
      </div>
    </div>
  );
}

function LocationPanel({
  location,
  gpsStatus,
  gpsError,
  onDetect,
  onManualSubmit,
  onClear,
  latitudeInput,
  longitudeInput,
  onLatitudeChange,
  onLongitudeChange,
  searchQuery,
  onSearchQueryChange,
  onPlaceSearch,
  searchStatus,
  searchError,
  searchResults,
  onSelectSearchResult,
  searchRadiusKm,
  onSearchRadiusChange,
  sourceStatus,
  sourceErrors,
  t
}) {
  const mapSource = useMemo(() => {
    if (!location) return null;
    const latitudeDelta = searchRadiusKm / 111.32;
    const longitudeDelta = searchRadiusKm /
      (111.32 * Math.max(Math.cos(location.latitude * Math.PI / 180), 0.01));
    const params = new URLSearchParams({
      bbox: [
        clamp(location.longitude - longitudeDelta, -180, 180),
        clamp(location.latitude - latitudeDelta, -90, 90),
        clamp(location.longitude + longitudeDelta, -180, 180),
        clamp(location.latitude + latitudeDelta, -90, 90)
      ].join(','),
      layer: 'mapnik',
      marker: `${location.latitude},${location.longitude}`
    });

    return `https://www.openstreetmap.org/export/embed.html?${params}`;
  }, [location, searchRadiusKm]);

  return (
    <section className="location-panel" aria-labelledby="location-title">
      <div className="location-panel-copy">
        <div className="location-heading">
          <div>
            <span className="eyebrow">LIVE GEO-ENVIRONMENT</span>
            <h2 id="location-title">{t.locationContext}</h2>
          </div>
          <span className={`gps-indicator ${location ? 'connected' : gpsStatus}`}>
            <i />
            {location
              ? t.locationSet
              : gpsStatus === 'requesting'
              ? t.locating
              : gpsStatus === 'error'
              ? t.gpsError
              : t.gpsReady}
          </span>
        </div>

        <p className="location-intro">
          {t.locationIntro}
        </p>

        <form className="place-search-form" onSubmit={onPlaceSearch}>
          <label htmlFor="algerian-place-search">{t.searchAlgerianLocation}</label>
          <div>
            <input
              id="algerian-place-search"
              type="search"
              value={searchQuery}
              onChange={(event) => onSearchQueryChange(event.target.value)}
              placeholder={t.searchPlaceholder}
              minLength="2"
              maxLength="120"
              autoComplete="off"
            />
            <button type="submit" disabled={searchStatus === 'loading'}>
              <span
                className={`action-icon${searchStatus === 'loading' ? ' is-loading' : ''}`}
                aria-hidden="true"
              >
                <Search size={15} />
              </span>
              {searchStatus === 'loading' ? t.searchingPlaces : t.searchPlace}
            </button>
          </div>
        </form>
        {searchError && <div className="location-error" role="alert">{searchError}</div>}
        {searchStatus === 'empty' && <p className="science-empty">{t.searchNoMatches}</p>}
        {searchResults.length > 0 && (
          <div className="place-search-results" aria-live="polite">
            <strong>{t.chooseMatch}</strong>
            {searchResults.map((result) => (
              <button
                type="button"
                key={result.id}
                onClick={() => onSelectSearchResult(result)}
              >
                <span>{result.label}</span>
                <small>{result.feature} · {result.source}</small>
              </button>
            ))}
          </div>
        )}

        <button
          className="detect-location-btn"
          type="button"
          onClick={onDetect}
          disabled={gpsStatus === 'requesting'}
        >
          <span
            className={`action-icon action-icon-large${gpsStatus === 'requesting' ? ' is-loading' : ''}`}
            aria-hidden="true"
          >
            <LocateFixed size={17} />
          </span>
          {gpsStatus === 'requesting' ? t.waitingPermission : t.detectLocation}
        </button>

        {gpsError && (
          <div className="location-error" role="alert">
            <AlertTriangle size={15} />
            <span>{gpsError}</span>
          </div>
        )}

        <div className="manual-entry">
          <span className="manual-entry-label">{t.manualCoordinates}</span>
          <form className="coordinate-form" onSubmit={onManualSubmit}>
            <label>
              <span>{t.latitude}</span>
              <input
                type="number"
                name="latitude"
                min="-90"
                max="90"
                step="any"
                value={latitudeInput}
                onChange={(event) => onLatitudeChange(event.target.value)}
                placeholder={t.latitude}
                required
              />
            </label>
            <label>
              <span>{t.longitude}</span>
              <input
                type="number"
                name="longitude"
                min="-180"
                max="180"
                step="any"
                value={longitudeInput}
                onChange={(event) => onLongitudeChange(event.target.value)}
                placeholder={t.longitude}
                required
              />
            </label>
            <button type="submit" className="coordinate-submit">{t.loadLocation}</button>
          </form>
        </div>

        <label className="search-radius-control">
          <span>{t.searchRadius}<strong>{searchRadiusKm.toFixed(1)} km</strong></span>
          <input
            type="range"
            min="0.5"
            max="25"
            step="0.5"
            value={searchRadiusKm}
            onChange={(event) => onSearchRadiusChange(Number(event.target.value))}
            aria-label={t.searchRadius}
          />
          <small>0.5 km<i />25 km</small>
        </label>

        {location && (
          <div className="location-coordinates" aria-live="polite">
            <MapPin size={15} />
            <div>
              <strong>{location.label || formatCoordinates(location.latitude, location.longitude)}</strong>
              <small>{formatCoordinates(location.latitude, location.longitude)}</small>
              <small>
                {location.source === 'gps'
                  ? Number.isFinite(location.accuracy)
                    ? `Browser GPS · ±${Math.round(location.accuracy)} m accuracy`
                    : 'Browser GPS · accuracy unavailable'
                  : location.source === 'search'
                  ? `Geocoded · ${location.geocoderSource || 'location search'}`
                  : location.source === 'assistant'
                  ? 'Assistant-proposed coordinates · user confirmed'
                  : 'Manually entered · GPS accuracy not available'}
              </small>
            </div>
            <button type="button" className="clear-location" onClick={onClear} aria-label={t.clearLocation}>
              <X size={15} />
            </button>
          </div>
        )}

        <p className="privacy-note">
          GPS is requested only after consent. A submitted place query goes to the geocoders; selected
          coordinates are sent to Open-Meteo, OpenStreetMap, ISRIC SoilGrids and GBIF. Location data
          remain in this page’s memory and are not saved to browser storage.
        </p>
      </div>

      <div className="location-map">
        {mapSource
          ? (
            <iframe
              title={`Interactive OpenStreetMap at ${formatCoordinates(location.latitude, location.longitude)}`}
              src={mapSource}
              loading="lazy"
              referrerPolicy="no-referrer"
            />
          )
          : (
            <div className="map-placeholder">
              <div className="map-placeholder-icon"><MapPin size={22} /></div>
              <strong>{t.mapAwait}</strong>
              <span>{t.mapConsent}</span>
            </div>
          )}
        <span className="map-attribution">
          Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>
        </span>
      </div>

      {location && (
        <div className="source-status-grid">
          <SourceStatus
            label={t.sourceWeather}
            source="Open-Meteo"
            status={sourceStatus.weather}
            error={sourceErrors.weather}
            t={t}
          />
          <SourceStatus
            label={t.sourceElevation}
            source="Open-Meteo · Copernicus GLO-90"
            status={sourceStatus.elevation}
            error={sourceErrors.elevation}
            t={t}
          />
          <SourceStatus
            label={t.sourceNearby}
            source="OpenStreetMap · Overpass API"
            status={sourceStatus.map}
            error={sourceErrors.map}
            t={t}
          />
          <SourceStatus
            label={t.sourceAir}
            source="CAMS · Open-Meteo"
            status={sourceStatus.airQuality}
            error={sourceErrors.airQuality}
            t={t}
          />
          <SourceStatus
            label={t.sourceHistory}
            source="Open-Meteo archive"
            status={sourceStatus.history}
            error={sourceErrors.history}
            t={t}
          />
          <SourceStatus
            label="Soil profile"
            source="ISRIC SoilGrids"
            status={sourceStatus.soil}
            error={sourceErrors.soil}
            t={t}
          />
          <SourceStatus
            label="Biodiversity occurrences"
            source="GBIF"
            status={sourceStatus.biodiversity}
            error={sourceErrors.biodiversity}
            t={t}
          />
        </div>
      )}
    </section>
  );
}

function EnvironmentalReadings({ location, sourceErrors, data, t, activeLayers }) {
  if (!location) return null;

  const weather = data.weather;
  const elevation = data.elevation;
  const map = data.map;
  const readings = [
    {
      icon: Thermometer,
      layer: 'temperature',
      label: t.readTemperature,
      value: weather ? Math.round(weather.temperature * 10) / 10 : '—',
      unit: weather ? '°C' : '',
      color: '#f3a36e',
      source: 'Open-Meteo forecast model'
    },
    {
      icon: Droplets,
      layer: 'temperature',
      label: t.readHumidity,
      value: weather ? Math.round(weather.humidity) : '—',
      unit: weather ? '%' : '',
      color: '#62bde8',
      source: 'Open-Meteo forecast model'
    },
    {
      icon: CloudRain,
      layer: 'rainfall',
      label: t.readPrecipitation,
      value: weather ? Math.round(weather.precipitation * 10) / 10 : '—',
      unit: weather ? weather.units?.precipitation || 'mm' : '',
      color: '#62bde8',
      source: 'Current · not annual rainfall'
    },
    {
      icon: Wind,
      layer: 'temperature',
      label: t.readWind,
      value: weather ? Math.round(weather.windSpeed * 10) / 10 : '—',
      unit: weather ? weather.units?.wind_speed_10m || 'km/h' : '',
      color: '#a7c8b2',
      source: 'Open-Meteo forecast model'
    },
    {
      icon: Mountain,
      layer: 'elevation',
      label: t.readElevation,
      value: elevation ? Math.round(elevation.center) : '—',
      unit: elevation ? 'm' : '',
      color: '#d2b16d',
      source: 'Copernicus DEM · 90 m'
    },
    {
      icon: TreePine,
      layer: 'vegetation',
      label: t.readVegetation,
      value: map?.vegetationCoverage == null ? '—' : map.vegetationCoverage,
      unit: map?.vegetationCoverage == null ? '' : '%',
      color: '#65d69a',
      source: map?.vegetationCoverage == null ? 'Estimate unavailable' : 'OSM sampled estimate'
    },
    {
      icon: Wind,
      layer: 'airQuality',
      label: 'PM₂.₅',
      value: data.airQuality?.pollutants.pm25 == null ? '—' : data.airQuality.pollutants.pm25,
      unit: data.airQuality?.pollutants.pm25 == null ? '' : 'µg/m³',
      color: '#e88966',
      source: 'CAMS model · Open-Meteo'
    },
    {
      icon: Wind,
      layer: 'airQuality',
      label: 'PM₁₀',
      value: data.airQuality?.pollutants.pm10 == null ? '—' : data.airQuality.pollutants.pm10,
      unit: data.airQuality?.pollutants.pm10 == null ? '' : 'µg/m³',
      color: '#d9bc68',
      source: 'CAMS model · Open-Meteo'
    },
    {
      icon: Wind,
      layer: 'airQuality',
      label: 'NO₂',
      value: data.airQuality?.pollutants.nitrogenDioxide ?? '—',
      unit: data.airQuality?.pollutants.nitrogenDioxide == null ? '' : 'µg/m³',
      color: '#c29ee1',
      source: 'CAMS model · Open-Meteo'
    },
    {
      icon: Wind,
      layer: 'airQuality',
      label: 'O₃',
      value: data.airQuality?.pollutants.ozone ?? '—',
      unit: data.airQuality?.pollutants.ozone == null ? '' : 'µg/m³',
      color: '#b8a4e0',
      source: 'CAMS model · Open-Meteo'
    },
    {
      icon: Droplets,
      layer: 'soil',
      label: t.readSoil,
      value: Number.isFinite(weather?.soilMoisture) ? weather.soilMoisture.toFixed(3) : '—',
      unit: Number.isFinite(weather?.soilMoisture) ? 'm³/m³' : '',
      color: '#b9966a',
      source: 'Open-Meteo point model'
    }
  ];

  return (
    <section className="environmental-readings" aria-label={t.remoteModels}>
      <div className="readings-heading">
        <div>
          <span className="eyebrow">{t.remoteModels}</span>
          <h2>{t.environmentalReadings}</h2>
        </div>
        {weather?.time && (
          <span className="reading-timestamp">
            Model time · {weather.time}{weather.timezone ? ` ${weather.timezone}` : ''}
          </span>
        )}
      </div>

      <div className="readings-grid">
        {readings.filter((reading) => activeLayers[reading.layer]).map(({ icon: Icon, label, value, unit, color, source }) => (
          <div className="reading-card" key={label}>
            <div className="reading-icon" style={{ color }}><Icon size={17} /></div>
            <span className="reading-label">{label}</span>
            <strong>{value}<small>{unit}</small></strong>
            <span className="reading-source">{source}</span>
          </div>
        ))}
      </div>

      {map && (
        <p className="map-data-note">
          {t.mappedArea}: {map.counts.forest} forest, {map.counts.water} water and {map.counts.roads} road features.
          {map.vegetationCoverage == null
            ? ' Vegetation coverage is unavailable because no closed mapped vegetation polygons were available.'
            : ' Vegetation coverage is an estimate from mapped polygons, not a satellite measurement; OpenStreetMap coverage can be incomplete.'}
        </p>
      )}

      <div className="reading-errors" aria-live="polite">
        {Object.entries(sourceErrors).map(([key, error]) => (
          <p key={key}><AlertTriangle size={13} /> {key}: {error}</p>
        ))}
      </div>

      <p className="measurement-note">
        Weather comes from the Open-Meteo forecast model; elevation uses Copernicus GLO-90 via Open-Meteo.
        Map layers © OpenStreetMap. Vegetation coverage is an OSM-based estimate; the 3D vegetation,
        climate scenarios and ecosystem-health score are simulations, not field measurements.
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer"> Open-Meteo</a>
        {' · '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>
      </p>
    </section>
  );
}

function Control({
  icon: Icon,
  title,
  value,
  min,
  max,
  unit,
  onChange,
  color
}) {
  return (
    <div className="control">
      <div className="control-heading">
        <span>
          <Icon size={16} style={{ color }} />
          {title}
        </span>

        <strong>{value}{unit}</strong>
      </div>

      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ '--accent': color }}
      />

      <div className="range-labels">
        <span>{min}{unit}</span>
        <span>{max}{unit}</span>
      </div>
    </div>
  );
}

export default function App() {
  const [rain, setRain] = useState(55);
  const [temperature, setTemperature] = useState(24);
  const [pollution, setPollution] = useState(22);
  const [regionId, setRegionId] = useState('tellAtlas');
  const [scenarios, setScenarios] = useState([]);
  const [language, setLanguage] = useState('en');
  const [cameraMode, setCameraMode] = useState('aerial');
  const [timeOfDay, setTimeOfDay] = useState(12);
  const [activeLayers, setActiveLayers] = useState({
    airQuality: true,
    rainfall: true,
    temperature: true,
    wind: true,
    vegetation: true,
    soil: true,
    elevation: true,
    slope: false,
    water: true,
    landUse: true,
    urban: true,
    wilayas: false
  });
  const [layerOpacity, setLayerOpacity] = useState({
    airQuality: 82,
    rainfall: 72,
    temperature: 70,
    wind: 82,
    vegetation: 78,
    soil: 72,
    elevation: 70,
    slope: 72,
    water: 78,
    landUse: 68,
    urban: 66,
    wilayas: 80
  });
  const [pollutionEnabled, setPollutionEnabled] = useState(false);
  const [pollutionSimulation, setPollutionSimulation] = useState({
    pm25: 35,
    pm10: 70,
    windSpeed: 12,
    windDirection: 90,
    source: 'center'
  });
  const [rainfallIntensity, setRainfallIntensity] = useState(35);
  const [runoffEnabled, setRunoffEnabled] = useState(false);
  const [vegetationDensity, setVegetationDensity] = useState(75);
  const [season, setSeason] = useState('spring');
  const [location, setLocation] = useState(null);
  const [gpsStatus, setGpsStatus] = useState('idle');
  const [gpsError, setGpsError] = useState('');
  const [latitudeInput, setLatitudeInput] = useState('');
  const [longitudeInput, setLongitudeInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchStatus, setSearchStatus] = useState('idle');
  const [searchError, setSearchError] = useState('');
  const [searchRadiusKm, setSearchRadiusKm] = useState(DEFAULT_SEARCH_RADIUS_METERS / 1000);
  const [windScenarioEnabled, setWindScenarioEnabled] = useState(false);
  const [sourceStatus, setSourceStatus] = useState(EMPTY_SOURCE_STATUS);
  const [sourceErrors, setSourceErrors] = useState({});
  const [wilayaBoundaries, setWilayaBoundaries] = useState(null);
  const [wilayaStatus, setWilayaStatus] = useState('idle');
  const geolocationRequestId = useRef(0);
  const geolocationInFlight = useRef(false);
  const geolocationFallbackTimer = useRef(null);
  const geocoderRequest = useRef(null);
  const [environmentData, setEnvironmentData] = useState({
    weather: null,
    elevation: null,
    map: null,
    airQuality: null,
    history: null,
    soil: null,
    biodiversity: null
  });
  const t = getCopy(language);

  useEffect(() => {
    if (!location) return undefined;

    const controller = new AbortController();
    let active = true;
    let timedOut = false;
    const radiusMeters = Math.round(searchRadiusKm * 1000);
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 35000);

    setEnvironmentData((current) => ({
      ...current,
      elevation: null,
      map: null,
      soil: null,
      biodiversity: null
    }));
    setSourceStatus({
      weather: 'loading',
      elevation: 'loading',
      map: 'loading',
      airQuality: 'loading',
      history: 'loading',
      soil: 'loading',
      biodiversity: 'loading'
    });
    setSourceErrors({});

    const requests = [
      ['weather', () => loadCurrentWeather(location.latitude, location.longitude, controller.signal)],
      ['elevation', () => loadElevationGrid(location.latitude, location.longitude, controller.signal, radiusMeters)],
      ['map', () => loadOpenStreetMapFeatures(location.latitude, location.longitude, controller.signal, radiusMeters)
        .then((response) => {
          if (!Array.isArray(response.elements)) {
            throw new Error('OpenStreetMap returned an invalid feature response.');
          }
          return summarizeOpenStreetMap(
            response.elements,
            location.latitude,
            location.longitude,
            radiusMeters
          );
        })],
      ['airQuality', () => loadAirQuality(location.latitude, location.longitude, controller.signal)],
      ['history', () => loadRainfallHistory(location.latitude, location.longitude, controller.signal)],
      ['soil', () => loadSoilProfile(location.latitude, location.longitude, controller.signal)],
      ['biodiversity', () => loadBiodiversityRecords(
        location.latitude,
        location.longitude,
        radiusMeters,
        controller.signal
      )]
    ];

    requests.forEach(([key, request]) => {
      Promise.resolve()
        .then(request)
        .then((value) => {
          if (!active) return;
          setEnvironmentData((current) => ({ ...current, [key]: value }));
          setSourceStatus((current) => ({ ...current, [key]: 'ready' }));
          setSourceErrors((current) => {
            const nextErrors = { ...current };
            delete nextErrors[key];
            return nextErrors;
          });
        })
        .catch((error) => {
          if (!active) return;
          setSourceStatus((current) => ({ ...current, [key]: 'error' }));
          setSourceErrors((current) => ({
            ...current,
            [key]: error?.name === 'AbortError' && timedOut
              ? 'Request timed out after 35 seconds.'
              : error?.message || 'The data source could not be reached.'
          }));
        });
    });

    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [location, searchRadiusKm]);

  useEffect(() => {
    if (!activeLayers.wilayas) return undefined;
    if (wilayaBoundaries) {
      setWilayaStatus('ready');
      return undefined;
    }

    const controller = new AbortController();
    let active = true;
    setWilayaStatus('loading');
    loadAlgerianWilayaBoundaries(controller.signal)
      .then((result) => {
        if (!active) return;
        setWilayaBoundaries(result);
        setWilayaStatus('ready');
      })
      .catch((error) => {
        if (!active || controller.signal.aborted) return;
        setWilayaStatus('error');
        setSourceErrors((current) => ({
          ...current,
          wilayas: error?.message || 'OpenStreetMap wilaya boundaries could not be loaded.'
        }));
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [activeLayers.wilayas, wilayaBoundaries]);

  const selectLocation = (nextLocation) => {
    clearTimeout(geolocationFallbackTimer.current);
    geolocationInFlight.current = false;
    geocoderRequest.current?.abort();
    geocoderRequest.current = null;
    setLocation(nextLocation);
    setLatitudeInput(String(nextLocation.latitude));
    setLongitudeInput(String(nextLocation.longitude));
    setSearchResults([]);
    setSearchStatus('idle');
    setSearchError('');
    setEnvironmentData({
      weather: null,
      elevation: null,
      map: null,
      airQuality: null,
      history: null,
      soil: null,
      biodiversity: null
    });
    setSourceStatus({
      weather: 'loading',
      elevation: 'loading',
      map: 'loading',
      airQuality: 'loading',
      history: 'loading',
      soil: 'loading',
      biodiversity: 'loading'
    });
    setSourceErrors({});
    setGpsError('');
  };

  const searchPlaces = async (event) => {
    event.preventDefault();
    geolocationRequestId.current += 1;
    clearTimeout(geolocationFallbackTimer.current);
    geolocationInFlight.current = false;
    const query = searchQuery.trim();
    const coordinateMatch = query.match(
      /^(-?\d{1,2}(?:\.\d+)?)\s*(?:,|;|\s)\s*(-?\d{1,3}(?:\.\d+)?)$/
    );
    if (coordinateMatch) {
      const latitude = Number(coordinateMatch[1]);
      const longitude = Number(coordinateMatch[2]);
      if (
        latitude >= -90 && latitude <= 90 &&
        longitude >= -180 && longitude <= 180
      ) {
        selectLocation({
          latitude,
          longitude,
          accuracy: null,
          source: 'search',
          label: 'Coordinates'
        });
        return;
      }
    }

    geocoderRequest.current?.abort();
    const controller = new AbortController();
    geocoderRequest.current = controller;
    setSearchStatus('loading');
    setSearchError('');
    setSearchResults([]);
    try {
      const matches = await searchAlgerianLocations(query, language, controller.signal);
      if (geocoderRequest.current !== controller) return;
      setSearchResults(matches);
      setSearchStatus(matches.length ? 'ready' : 'empty');
    } catch (error) {
      if (controller.signal.aborted) return;
      setSearchStatus('error');
      setSearchError(error?.message || t.geocodingUnavailable);
    } finally {
      if (geocoderRequest.current === controller) geocoderRequest.current = null;
    }
  };

  const selectPlaceResult = (result) => {
    selectLocation({
      ...result,
      accuracy: null,
      source: 'search',
      label: result.label,
      geocoderSource: result.source
    });
    setSearchQuery(result.label);
  };

  const detectLocation = () => {
    setGpsError('');
    if (geolocationInFlight.current) return;
    if (!window.isSecureContext) {
      setGpsStatus('error');
      setGpsError('Location access requires HTTPS or localhost. Open this app over a secure connection.');
      return;
    }
    if (!navigator.geolocation) {
      setGpsStatus('error');
      setGpsError('This browser does not support geolocation. Enter coordinates manually instead.');
      return;
    }

    geolocationRequestId.current += 1;
    const requestId = geolocationRequestId.current;
    geolocationInFlight.current = true;
    setGpsStatus('requesting');
    clearTimeout(geolocationFallbackTimer.current);
    geolocationFallbackTimer.current = setTimeout(() => {
      if (requestId !== geolocationRequestId.current || !geolocationInFlight.current) return;
      geolocationInFlight.current = false;
      setGpsStatus('error');
      setGpsError('Location detection timed out. Try again or enter coordinates manually.');
    }, 17000);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (requestId !== geolocationRequestId.current) return;
        clearTimeout(geolocationFallbackTimer.current);
        geolocationInFlight.current = false;
        setGpsStatus('located');
        setLatitudeInput(String(coords.latitude));
        setLongitudeInput(String(coords.longitude));
        selectLocation({
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
          source: 'gps'
        });
      },
      (error) => {
        if (requestId !== geolocationRequestId.current) return;
        clearTimeout(geolocationFallbackTimer.current);
        geolocationInFlight.current = false;
        const messages = {
          1: 'Location permission was denied. Allow access in your browser, or enter coordinates manually.',
          2: 'Your location could not be determined. Try again or enter coordinates manually.',
          3: 'Location detection timed out. Try again or enter coordinates manually.'
        };
        setGpsStatus('error');
        setGpsError(messages[error.code] || 'Location detection failed. Enter coordinates manually.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const loadManualCoordinates = (event) => {
    event.preventDefault();
    geolocationRequestId.current += 1;
    clearTimeout(geolocationFallbackTimer.current);
    geolocationInFlight.current = false;
    const latitude = Number(latitudeInput);
    const longitude = Number(longitudeInput);

    if (
      !latitudeInput.trim() ||
      !longitudeInput.trim() ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      setGpsStatus('error');
      setGpsError('Enter a valid latitude from −90 to 90 and longitude from −180 to 180.');
      return;
    }

    setGpsStatus('manual');
    selectLocation({
      latitude,
      longitude,
      accuracy: null,
      source: 'manual',
      label: 'Manually entered coordinates'
    });
  };

  const clearLocation = () => {
    geolocationRequestId.current += 1;
    clearTimeout(geolocationFallbackTimer.current);
    geolocationInFlight.current = false;
    geocoderRequest.current?.abort();
    geocoderRequest.current = null;
    clearEnvironmentDataCache();
    setLocation(null);
    setGpsStatus('idle');
    setGpsError('');
    setLatitudeInput('');
    setLongitudeInput('');
    setSearchQuery('');
    setSearchResults([]);
    setSearchStatus('idle');
    setSearchError('');
    setEnvironmentData({
      weather: null,
      elevation: null,
      map: null,
      airQuality: null,
      history: null,
      soil: null,
      biodiversity: null
    });
    setSourceStatus(EMPTY_SOURCE_STATUS);
    setSourceErrors({});
  };

  const selectedEcosystem = ECOSYSTEMS[regionId];
  const mappedHabitat = activeLayers.landUse && sourceStatus.map === 'ready' && environmentData.map
    ? classifyMappedHabitat(environmentData.map.counts)
    : null;
  const mappedProfile = mappedHabitat ? MAPPED_HABITATS[mappedHabitat] : null;
  const baseEcosystem = useMemo(
    () => mappedProfile ? { ...selectedEcosystem, ...mappedProfile } : selectedEcosystem,
    [mappedProfile, selectedEcosystem]
  );
  const ecosystem = useMemo(
    () => scenarios.includes('desertification')
      ? {
          ...baseEcosystem,
          terrain: 'dunes',
          vegetation: 'desert',
          water: 'none',
          ground: '#c69b5c',
          stressedGround: '#b98a4e',
          dryGround: '#a77643'
        }
      : baseEcosystem,
    [baseEcosystem, scenarios]
  );

  const effectiveRain = clamp(
    rain * (scenarios.includes('drought') ? 0.55 : 1) *
      (scenarios.includes('reducedRain') ? 0.5 : 1),
    0,
    100
  );
  const effectiveTemperature = clamp(
    temperature + (scenarios.includes('warming') ? 8 : 0),
    -5,
    58
  );
  const effectivePollution = clamp(
    pollution +
      (scenarios.includes('wildfire') ? 18 : 0) +
      (scenarios.includes('pollution') ? 30 : 0),
    0,
    100
  );
  const health = calculateHealth(effectiveRain, effectiveTemperature, effectivePollution);
  const baselineHealth = calculateHealth(rain, temperature, pollution);
  const terrainAnalysis = useMemo(
    () => analyzeElevationGrid(environmentData.elevation),
    [environmentData.elevation]
  );
  const soilIndicators = useMemo(
    () => deriveSoilIndicators(environmentData.soil),
    [environmentData.soil]
  );
  const environmentalCoupling = useMemo(
    () => deriveEnvironmentalCoupling({
      soilIndicators,
      soilMoisture: environmentData.weather?.soilMoisture,
      temperature: effectiveTemperature,
      rainfallIntensity,
      slopeDegrees: terrainAnalysis?.maxSlopeDegrees,
      vegetationDensity,
      maximumFlowAccumulation: terrainAnalysis
        ? Math.max(...terrainAnalysis.accumulation)
        : null
    }),
    [
      effectiveTemperature,
      environmentData.weather?.soilMoisture,
      rainfallIntensity,
      soilIndicators,
      terrainAnalysis,
      vegetationDensity
    ]
  );
  const scenarioWaterStress = clamp(
    100 - effectiveRain + Math.max(0, effectiveTemperature - 25) * 2,
    0,
    100
  );
  const waterStress = Number.isFinite(environmentalCoupling.soilMoistureStress)
    ? Math.round((scenarioWaterStress + environmentalCoupling.soilMoistureStress) / 2)
    : scenarioWaterStress;
  const sceneWindSpeed = windScenarioEnabled
    ? pollutionSimulation.windSpeed
    : environmentData.weather?.windSpeed;
  const sceneWindDirectionTo = windScenarioEnabled
    ? pollutionSimulation.windDirection
    : Number.isFinite(environmentData.weather?.windDirection)
    ? (environmentData.weather.windDirection + 180) % 360
    : null;
  const pollutionSceneValues = {
    ...pollutionSimulation,
    windSpeed: windScenarioEnabled
      ? pollutionSimulation.windSpeed
      : Number.isFinite(environmentData.weather?.windSpeed)
      ? environmentData.weather.windSpeed
      : pollutionSimulation.windSpeed,
    windDirection: windScenarioEnabled
      ? pollutionSimulation.windDirection
      : Number.isFinite(environmentData.weather?.windDirection)
      ? (environmentData.weather.windDirection + 180) % 360
      : pollutionSimulation.windDirection
  };
  const sceneContext = scenarios.includes('desertification')
    ? 'Desertification scenario · simulated'
    : mappedHabitat
    ? `OSM-mapped ${mappedHabitat} · habitat estimate`
    : location
    ? `${sourceStatus.elevation === 'ready'
      ? 'Copernicus GLO-90 sampled DEM overlay'
      : 'ArcGIS World Elevation terrain'} · ${
      sourceStatus.map === 'ready' ? 'OpenStreetMap features' : 'Map layers loading or unavailable'
    }`
    : 'Global satellite imagery · real terrain · Algeria study area';

  const assistantContext = useMemo(() => buildEnvironmentalContext({
    location,
    region: {
      ...ecosystem,
      name: localizedRegion(regionId, language, 'name', ecosystem.name),
      region: localizedRegion(regionId, language, 'region', ecosystem.region),
      description: localizedRegion(regionId, language, 'description', ecosystem.description)
    },
    activeLayers,
    data: environmentData,
    sourceStatus,
    sourceErrors,
    terrainAnalysis,
    language,
    simulation: {
      climateInputs: {
        rainfallPercent: effectiveRain,
        temperatureCelsius: effectiveTemperature,
        pollutionIndex: effectivePollution
      },
      selectedScenarios: scenarios,
      ecosystemScore: health,
      baselineScore: baselineHealth,
      rainfallIntensityMmPerHour: rainfallIntensity,
      vegetationDisplayDensityPercent: vegetationDensity,
      vegetationSeason: season,
      soilMoistureStressPercent: environmentalCoupling.soilMoistureStress,
      runoffMultiplier: environmentalCoupling.runoffMultiplier,
      erosionExposurePercent: environmentalCoupling.erosionExposure,
      floodExposurePercent: environmentalCoupling.floodExposure,
      waterStressPercent: waterStress
    }
  }), [
    activeLayers,
    ecosystem,
    environmentData,
    effectivePollution,
    effectiveRain,
    effectiveTemperature,
    environmentalCoupling,
    health,
    language,
    location,
    rainfallIntensity,
    regionId,
    scenarios,
    season,
    sourceStatus,
    sourceErrors,
    terrainAnalysis,
    vegetationDensity,
    waterStress,
    baselineHealth
  ]);

  const reset = () => {
    setRain(55);
    setTemperature(24);
    setPollution(22);
    setScenarios([]);
    setCameraMode('aerial');
    setTimeOfDay(12);
    setPollutionEnabled(false);
    setWindScenarioEnabled(false);
    setPollutionSimulation({
      pm25: 35,
      pm10: 70,
      windSpeed: 12,
      windDirection: 90,
      source: 'center'
    });
    setRainfallIntensity(35);
    setRunoffEnabled(false);
    setVegetationDensity(75);
    setSeason('spring');
    setLayerOpacity({
      airQuality: 82,
      rainfall: 72,
      temperature: 70,
      wind: 82,
      vegetation: 78,
      soil: 72,
      elevation: 70,
      slope: 72,
      water: 78,
      landUse: 68,
      urban: 66,
      wilayas: 80
    });
  };

  const toggleScenario = (id) => {
    setScenarios((current) => (
      current.includes(id)
        ? current.filter((scenario) => scenario !== id)
        : [...current, id]
    ));
  };

  return (
    <main className="app-shell" dir={language === 'ar' ? 'rtl' : 'ltr'} lang={language}>

      <aside className="sidebar">
        <div className="brand">
          <div className="brand-symbol">
            <Leaf size={24} />
          </div>

          <div>
            <strong>ECO<span>VISION</span></strong>
            <small>INTELLIGENCE PLATFORM</small>
          </div>
        </div>

        <div className="side-label">{t.workspace.toUpperCase()}</div>

        <div className="nav-item active">
          <Globe2 size={18} /> {t.ecosystemSimulator}
        </div>

        <div className="nav-item">
          <Activity size={18} /> {t.environmentalData}
        </div>

        <div className="nav-item">
          <TreePine size={18} /> {t.biodiversityExplorer}
        </div>

        <div className="nav-item">
          <Waves size={18} /> {t.waterResources}
        </div>

        <div className="side-label second">{t.region.toUpperCase()}</div>

        <div className="region-card">
          <div className="region-flag">🇩🇿</div>

          <div>
            <strong>{location ? 'SELECTED LOCATION' : 'ALGERIA'}</strong>
            <small>{location
              ? location.label || formatCoordinates(location.latitude, location.longitude)
              : `${localizedRegion(regionId, language, 'region', ecosystem.region)} · North Africa`}</small>
          </div>

          <ChevronDown size={15} />
        </div>

        <div className="sidebar-bottom">
          <div className="status-dot" />
          <span>SIMULATION ENGINE ONLINE</span>
          <small>VERSION 1.0.0 · ALPHA</small>
        </div>
      </aside>

      <section className="main-area">

        <header className="topbar">
          <div className="breadcrumb">
            <Menu size={17} />
            <span>{t.workspace}</span>
            <b>/</b>
            <strong>{t.livingEcosystem}</strong>
          </div>

          <div className="top-right">
            <label className="language-control">
              <span>{t.language}</span>
              <select
                value={language}
                onChange={(event) => setLanguage(event.target.value)}
                aria-label={t.language}
              >
                <option value="en">{t.english}</option>
                <option value="fr">{t.french}</option>
                <option value="ar">{t.arabic}</option>
              </select>
            </label>
            <span className="live"><i /> {t.liveSimulation.toUpperCase()}</span>
            <div className="avatar">A</div>
          </div>
        </header>

        <div className="content">

          <div className="page-heading">
            <div>
              <div className="eyebrow">
                <span /> ENVIRONMENTAL DIGITAL TWIN
              </div>

              <h1>{t.livingEcosystem}</h1>

              <p>{t.exploreMonitor}</p>
            </div>

            <button className="reset-btn" onClick={reset}>
              <RotateCcw size={15} />
              {t.resetSimulation}
            </button>
          </div>

          <LocationPanel
            location={location}
            gpsStatus={gpsStatus}
            gpsError={gpsError}
            onDetect={detectLocation}
            onManualSubmit={loadManualCoordinates}
            onClear={clearLocation}
            latitudeInput={latitudeInput}
            longitudeInput={longitudeInput}
            onLatitudeChange={setLatitudeInput}
            onLongitudeChange={setLongitudeInput}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            onPlaceSearch={searchPlaces}
            searchStatus={searchStatus}
            searchError={searchError}
            searchResults={searchResults}
            onSelectSearchResult={selectPlaceResult}
            searchRadiusKm={searchRadiusKm}
            onSearchRadiusChange={setSearchRadiusKm}
            sourceStatus={sourceStatus}
            sourceErrors={sourceErrors}
            t={t}
          />

          <EnvironmentalReadings
            location={location}
            sourceErrors={sourceErrors}
            data={environmentData}
            t={t}
            activeLayers={activeLayers}
          />

          <section className="region-selector" aria-label="Choose an Algerian ecosystem">
            <div className="region-selector-heading">
              <div>
                <span className="eyebrow">{t.exploreAlgeria.toUpperCase()}</span>
                <h2>{t.chooseEcosystem}</h2>
              </div>
              <span className="region-count">{t.regions.toUpperCase()}</span>
            </div>

            <div className="region-options">
              {Object.values(ECOSYSTEMS).map((option) => {
                const Icon = option.icon;
                const selected = option.id === regionId;

                return (
                  <button
                    key={option.id}
                    type="button"
                    className={`region-option${selected ? ' selected' : ''}`}
                    style={{ '--region-accent': option.ground }}
                    aria-pressed={selected}
                    onClick={() => setRegionId(option.id)}
                  >
                    <span className="region-option-icon"><Icon size={18} /></span>
                    <span className="region-option-copy">
                      <strong>{localizedRegion(option.id, language, 'name', option.name)}</strong>
                      <small>{localizedRegion(option.id, language, 'region', option.region)}</small>
                    </span>
                    <span className="region-option-check" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
            <p className="region-description" aria-live="polite">
              {localizedRegion(regionId, language, 'description', ecosystem.description)}
            </p>
          </section>

          <LayerManager
            data={environmentData}
            statuses={sourceStatus}
            analysis={terrainAnalysis}
            activeLayers={activeLayers}
            setActiveLayers={setActiveLayers}
            layerOpacity={layerOpacity}
            setLayerOpacity={setLayerOpacity}
            wilayaStatus={wilayaStatus}
            wilayaCount={wilayaBoundaries?.wilayaCount || 0}
            t={t}
          />

          <div className="simulation-grid">
            <PollutionControls
              values={pollutionSimulation}
              onChange={setPollutionSimulation}
              enabled={pollutionEnabled}
              onEnabledChange={setPollutionEnabled}
              t={t}
            />
            <HydrologyControls
              intensity={rainfallIntensity}
              setIntensity={setRainfallIntensity}
              enabled={runoffEnabled}
              setEnabled={setRunoffEnabled}
              analysis={terrainAnalysis}
              t={t}
            />
            <VegetationControls
              density={vegetationDensity}
              setDensity={setVegetationDensity}
              season={season}
              setSeason={setSeason}
              waterStress={waterStress}
              t={t}
            />
          </div>

          <div className="science-module-grid">
            <WindSciencePanel
              weather={environmentData.weather}
              language={language}
              layerEnabled={activeLayers.wind}
              onLayerChange={(enabled) => setActiveLayers((current) => ({
                ...current,
                wind: enabled
              }))}
              scenarioEnabled={windScenarioEnabled}
              onScenarioChange={setWindScenarioEnabled}
              simulation={pollutionSimulation}
              onSimulationChange={setPollutionSimulation}
            />
            <SoilSciencePanel
              soil={environmentData.soil}
              soilStatus={sourceStatus.soil}
              soilError={sourceErrors.soil}
              weather={environmentData.weather}
              coupling={environmentalCoupling}
              language={language}
            />
          </div>
          <BiodiversitySciencePanel
            data={environmentData.biodiversity}
            status={sourceStatus.biodiversity}
            error={sourceErrors.biodiversity}
            radiusMeters={Math.round(searchRadiusKm * 1000)}
            language={language}
          />
          <EnvironmentalRelationships
            weather={environmentData.weather}
            windScenarioEnabled={windScenarioEnabled}
            soilIndicators={soilIndicators}
            coupling={environmentalCoupling}
            terrainAnalysis={terrainAnalysis}
            rainfallIntensity={rainfallIntensity}
            vegetationDensity={vegetationDensity}
            language={language}
          />

          <div className="dashboard-grid">

            <div className="visual-column">

              <div className="scene-card">

                <div className="scene-top">
                  <div>
                    <span className="scene-kicker">{t.scene.toUpperCase()}</span>
                    <h3>{localizedRegion(regionId, language, 'name', ecosystem.name)}</h3>
                    <span className="scene-context">{sceneContext}</span>
                  </div>

                  <div className="scene-top-actions">
                    <div className="scene-view-controls" role="group" aria-label="Camera view">
                      <button
                        type="button"
                        className={cameraMode === 'aerial' ? 'selected' : ''}
                        aria-pressed={cameraMode === 'aerial'}
                        onClick={() => setCameraMode('aerial')}
                      >
                        <MountainSnow size={13} /> {t.aerial}
                      </button>
                      <button
                        type="button"
                        className={cameraMode === 'ground' ? 'selected' : ''}
                        aria-pressed={cameraMode === 'ground'}
                        onClick={() => setCameraMode('ground')}
                      >
                        <Camera size={13} /> {t.ground}
                      </button>
                      <button
                        type="button"
                        className={cameraMode === 'satellite' ? 'selected' : ''}
                        aria-pressed={cameraMode === 'satellite'}
                        onClick={() => setCameraMode('satellite')}
                      >
                        <Globe2 size={13} /> SAT
                      </button>
                      <button
                        type="button"
                        className={cameraMode === 'fly' ? 'selected' : ''}
                        aria-pressed={cameraMode === 'fly'}
                        onClick={() => setCameraMode('fly')}
                      >
                        <Zap size={13} /> FLY
                      </button>
                    </div>
                    <span className="scene-badge">
                      <span /> {location ? t.locationModel.toUpperCase() : t.regionalModelLabel.toUpperCase()}
                    </span>
                  </div>
                </div>

                <div className="scene">

                  <CesiumGlobe
                    location={location}
                    regionId={regionId}
                    cameraMode={cameraMode}
                    timeOfDay={timeOfDay}
                    data={environmentData}
                    sourceStatus={sourceStatus}
                    wilayaBoundaries={wilayaBoundaries?.boundaries || []}
                    wilayaStatus={wilayaStatus}
                    activeLayers={activeLayers}
                    layerOpacity={layerOpacity}
                    terrainAnalysis={terrainAnalysis}
                    pollutionSimulation={pollutionSceneValues}
                    pollutionEnabled={pollutionEnabled}
                    windScenarioEnabled={windScenarioEnabled}
                    runoffEnabled={runoffEnabled}
                    rainfallIntensity={rainfallIntensity}
                    onDetectLocation={detectLocation}
                  />

                  <label className="daylight-control">
                    <span>{String(Math.round(timeOfDay)).padStart(2, '0')}:00</span>
                    <input
                      type="range"
                      min="0"
                      max="24"
                      step="0.5"
                      value={timeOfDay}
                      onChange={(event) => setTimeOfDay(Number(event.target.value))}
                      aria-label="Time of day"
                    />
                  </label>
                </div>

                <div className="scene-footer">
                  <div>
                    <span className="legend-dot green" />
                    {t.vegetation}
                  </div>

                  <div>
                    <span className="legend-dot blue" />
                    {t.waterResourcesLegend}
                  </div>

                  <div>
                    <span className="legend-dot gold" />
                    {t.terrain}
                  </div>

                  <span className="powered">CESIUMJS · ARCGIS WORLD IMAGERY + TERRAIN · OPENSTREETMAP</span>
                </div>

              </div>

              <div className="metrics-grid">

                <Metric
                  icon={Activity}
                  label={t.healthScore.toUpperCase()}
                  value={health}
                  unit="/100"
                  color="#65d69a"
                />

                <Metric
                  icon={Droplets}
                  label={t.annualRainfall.toUpperCase()}
                  value={Math.round(effectiveRain)}
                  unit="%"
                  color="#62bde8"
                />

                <Metric
                  icon={Thermometer}
                  label={t.airTemperature.toUpperCase()}
                  value={Math.round(effectiveTemperature)}
                  unit="°C"
                  color="#f3a36e"
                />

                <Metric
                  icon={Wind}
                  label={t.pollutionLevel.toUpperCase()}
                  value={Math.round(effectivePollution)}
                  unit="/100"
                  color="#c4a2ee"
                />

              </div>

              <p className="model-metric-note">{t.modelMetricNote}</p>

            </div>

            <aside className="control-panel">

              <div className="panel-heading">
                <div>
                  <span className="eyebrow">{t.interactiveModel.toUpperCase()}</span>
                  <h3>{t.climateControls}</h3>
                </div>

                <div className="sliders-icon">
                  <Zap size={17} />
                </div>
              </div>

              <p className="panel-description">
                {t.climateDescription}
              </p>

              <Control
                icon={CloudRain}
                title={t.annualRainfall}
                value={rain}
                min={0}
                max={100}
                unit="%"
                onChange={setRain}
                color="#62bde8"
              />

              <Control
                icon={Thermometer}
                title={t.airTemperature}
                value={temperature}
                min={-5}
                max={50}
                unit="°C"
                onChange={setTemperature}
                color="#f3a36e"
              />

              <Control
                icon={Wind}
                title={t.pollutionLevel}
                value={pollution}
                min={0}
                max={100}
                unit="%"
                onChange={setPollution}
                color="#c4a2ee"
              />

              <div className="scenario-section">
                <div className="scenario-heading">
                  <div>
                    <span className="eyebrow">{t.whatIf.toUpperCase()}</span>
                    <h4>{t.scenarios}</h4>
                  </div>
                  <Flame size={17} />
                </div>
                <div className="scenario-options">
                  {SCENARIOS.map(({ id, label, icon: Icon }) => {
                    const active = scenarios.includes(id);
                    return (
                      <button
                        key={id}
                        className={`scenario-option${active ? ' active' : ''}`}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleScenario(id)}
                      >
                        <Icon size={14} />
                        {localizedScenario(id, t) || label}
                      </button>
                    );
                  })}
                </div>
                <p className="scenario-note">
                  {t.scenarioNote}
                </p>
              </div>

              <div className="health-card">

                <div className="health-head">
                  <span>{t.simulatedCondition.toUpperCase()}</span>
                  <ShieldCheck size={17} />
                </div>

                <div className="health-score">
                  {health}<small>/100</small>
                </div>

                <div className="health-track">
                  <div style={{ width: `${health}%` }} />
                </div>

                <div className="health-status">
                  <span
                    className={
                      health > 65
                        ? 'good'
                        : health > 35
                        ? 'moderate'
                        : 'bad'
                    }
                  />

                  {health > 65
                    ? t.healthy
                    : health > 35
                    ? t.moderate
                    : t.critical}
                </div>

                <p className="health-method">
                  {t.healthMethod}
                </p>

              </div>

              <div className="insight">
                <div className="insight-icon">
                  <Sun size={17} />
                </div>

                <div>
                  <strong>{t.simulationInsight}</strong>

                  <p>
                    {health > 65
                      ? t.insightStable
                      : health > 35
                      ? t.insightStress
                      : t.insightCritical}
                  </p>
                </div>
              </div>

              <div className="panel-note">
                <Zap size={12} />
                {t.modelInputsNote}
              </div>

            </aside>

          </div>

          <EnvironmentalAssistant
            context={assistantContext}
            language={language}
            onNavigate={selectLocation}
            onLayerChange={(layer, enabled) => setActiveLayers((current) => ({
              ...current,
              [layer]: enabled
            }))}
          />

          <ResearchDashboard
            data={environmentData}
            location={location}
            airStatus={sourceStatus.airQuality}
            historyStatus={sourceStatus.history}
            health={health}
            baselineHealth={baselineHealth}
            simulations={{
              pollution: pollutionSimulation,
              rain,
              temperature,
              pollutionLevel: pollution,
              health,
              scenarios,
              rainfallIntensity,
              runoffEnabled,
              vegetationDensity,
              season
            }}
            activeLayers={activeLayers}
            t={t}
            language={language}
          />

          <footer className="footer">
            <span>© 2026 ECO VISION AI</span>

            <span>
              BUILT FOR A GREENER ALGERIA <Leaf size={13} />
            </span>

            <span>PUBLIC DATA · MODELLED SIMULATION</span>
          </footer>

        </div>
      </section>
    </main>
  );
}
