import React from 'react';
import {
  Activity,
  CloudRain,
  Compass,
  Database,
  Droplets,
  Leaf,
  Mountain,
  Wind
} from 'lucide-react';
import { deriveEnvironmentalCoupling, deriveSoilIndicators } from './scienceMetrics.js';

const COPY = {
  en: {
    windTitle: '3D wind flow',
    windText: 'Meteorological wind vectors drive the scene particles and, when enabled, the pollution plume.',
    measuredWind: 'Forecast model',
    scenarioWind: 'Hypothetical wind',
    showFlow: 'Show 3D flow',
    scenarioMode: 'Use hypothetical wind',
    speed: 'Speed',
    directionFrom: 'Direction from',
    gust: 'Gust',
    directionToward: 'Flow toward',
    windNoData: 'Select a location to load forecast wind. No regional wind is fabricated.',
    windSource: 'Open-Meteo forecast · hourly model output',
    terrainFlow: 'Particles are draped over the sampled DEM for visualization; terrain deflection is not an atmospheric forecast.',
    soilTitle: 'Soil profile & vulnerability',
    soilLoading: 'Loading SoilGrids profile…',
    soilMissing: 'No SoilGrids values returned for this point.',
    soilClass: 'Simplified texture class',
    infiltration: 'Relative infiltration proxy',
    floodExposure: 'Relative flood susceptibility proxy',
    soilMoisture: 'Modeled surface soil moisture',
    soilCarbon: 'Soil organic carbon',
    soilPh: 'Soil pH',
    soilResolution: '250 m nominal · static modeled SoilGrids values',
    soilMissingMoisture: 'No Open-Meteo soil-moisture value',
    soilSuitability: 'Crop/land-use suitability is not calculated: no target crop or validated suitability model is configured.',
    infiltrationMethod: 'Texture proxy = 0.65 × sand + 0.30 × silt + 0.05 × clay. This is a relative index, not a measured infiltration rate.',
    runoffMethod: 'Runoff multiplier = 0.25 + 0.35 × max slope/45° + 0.20 × (1 − infiltration proxy/100) + 0.10 × (1 − vegetation/100) + 0.10 × soil moisture/0.30, clamped to 0.25–1.00.',
    floodMethod: 'Illustrative index = 0.55 × (1 − max slope/45°) + 0.45 × (maximum 9×9 DEM flow accumulation − 1)/80. Not a flood forecast or catchment model.',
    erosion: 'Relative erosion exposure',
    erosionMethod: 'Illustrative index = 0.40 × slope/45° + 0.25 × rainfall slider/100 + 0.20 × silt/100 + 0.15 × (1 − vegetation/100). Not RUSLE or a calibrated risk map.',
    soilDate: 'Static prediction; no local observation date or uncertainty interval is supplied by this query.',
    profileCaption: 'Modeled texture fractions by soil depth',
    biodiversityTitle: 'Regional flora & fauna records',
    biodiversityLoading: 'Searching published occurrence records…',
    biodiversityMissing: 'Biodiversity records are unavailable for this area.',
    biodiversityEmpty: 'No GBIF occurrence records matched this search area. This does not establish species absence.',
    occurrence: 'Documented database occurrence',
    occurrenceDate: 'Latest record in returned sample',
    conservation: 'IUCN category in GBIF record',
    recordLicense: 'Occurrence record license',
    statusUnavailable: 'Not supplied',
    group: 'Taxonomic group',
    habitatMissing: 'Habitat preference and ecological role are not supplied by this occurrence record; none is inferred.',
    invasiveMissing: 'Native and invasive status are not assessed by this occurrence query.',
    noCommonNames: 'No Arabic/French common name returned',
    noLicensedImage: 'No image with a display-compatible license was returned.',
    sensitiveNote: 'Exact occurrence coordinates are withheld; endangered-species locations are not plotted.',
    occurrenceCount: 'matching records in this radius',
    resultsSample: 'records sampled',
    partialData: 'Some queries or common names were unavailable:',
    relationships: 'Environmental relationships',
    relationshipsText: 'Observed/model inputs and hypothetical scenario inputs are shown separately; links below are model couplings, not independent measurements.',
    runoff: 'Relative runoff multiplier',
    noSoilCoupling: 'Unavailable without modeled soil texture',
    noSlope: 'Unavailable without sampled elevation',
    noStress: 'Unavailable without both modeled soil moisture and temperature',
    hydrologyNote: 'DEM flow paths are illustrative. Mapped waterways are not supplied with discharge measurements; catchments are not delineated from this coarse grid.',
    flowTo: 'Flow toward'
  },
  fr: {
    windTitle: 'Flux de vent 3D',
    windText: 'Les vecteurs météorologiques pilotent les particules de la scène et, si activé, le panache de pollution.',
    measuredWind: 'Modèle de prévision',
    scenarioWind: 'Vent hypothétique',
    showFlow: 'Afficher le flux 3D',
    scenarioMode: 'Utiliser un vent hypothétique',
    speed: 'Vitesse',
    directionFrom: 'Direction depuis',
    gust: 'Rafale',
    directionToward: 'Flux vers',
    windNoData: 'Sélectionnez un lieu pour charger le vent prévu. Aucun vent régional n’est inventé.',
    windSource: 'Prévision Open-Meteo · modèle horaire',
    terrainFlow: 'Les particules suivent le relief DEM échantillonné à titre visuel ; la déviation n’est pas une prévision atmosphérique.',
    soilTitle: 'Profil du sol et vulnérabilité',
    soilLoading: 'Chargement du profil SoilGrids…',
    soilMissing: 'Aucune valeur SoilGrids pour ce point.',
    soilClass: 'Classe texturale simplifiée',
    infiltration: 'Proxy relatif d’infiltration',
    floodExposure: 'Proxy relatif de susceptibilité aux crues',
    soilMoisture: 'Humidité superficielle modélisée',
    soilCarbon: 'Carbone organique du sol',
    soilPh: 'pH du sol',
    soilResolution: '250 m nominal · valeurs statiques modélisées SoilGrids',
    soilMissingMoisture: 'Aucune humidité du sol Open-Meteo',
    soilSuitability: 'Aptitude agricole non calculée : aucune culture cible ni modèle validé configuré.',
    infiltrationMethod: 'Proxy textural = 0,65 × sable + 0,30 × limon + 0,05 × argile. Indice relatif, pas un débit d’infiltration mesuré.',
    runoffMethod: 'Multiplicateur de ruissellement = 0,25 + 0,35 × pente max/45° + 0,20 × (1 − proxy infiltration/100) + 0,10 × (1 − végétation/100) + 0,10 × humidité/0,30, borné entre 0,25 et 1.',
    floodMethod: 'Indice illustratif = 0,55 × (1 − pente max/45°) + 0,45 × (accumulation maximale DEM 9×9 − 1)/80. Ni prévision de crue ni modèle de bassin.',
    erosion: 'Exposition relative à l’érosion',
    erosionMethod: 'Indice illustratif = 0,40 × pente/45° + 0,25 × curseur pluie/100 + 0,20 × limon/100 + 0,15 × (1 − végétation/100). Ni RUSLE ni carte calibrée.',
    soilDate: 'Prédiction statique ; cette requête ne fournit ni date locale d’observation ni intervalle d’incertitude.',
    profileCaption: 'Fractions texturales modélisées par profondeur',
    biodiversityTitle: 'Relevés régionaux de flore et faune',
    biodiversityLoading: 'Recherche des occurrences publiées…',
    biodiversityMissing: 'Les relevés de biodiversité sont indisponibles pour cette zone.',
    biodiversityEmpty: 'Aucune occurrence GBIF dans cette zone. Cela ne prouve pas l’absence d’une espèce.',
    occurrence: 'Occurrence documentée dans la base',
    occurrenceDate: 'Dernier relevé de l’échantillon reçu',
    conservation: 'Catégorie UICN indiquée par GBIF',
    recordLicense: 'Licence de l’occurrence',
    statusUnavailable: 'Non renseigné',
    group: 'Groupe taxonomique',
    habitatMissing: 'L’habitat et le rôle écologique ne sont pas fournis par cette occurrence ; aucune déduction.',
    invasiveMissing: 'Les statuts indigène et invasif ne sont pas évalués par cette recherche.',
    noCommonNames: 'Aucun nom commun arabe/français reçu',
    noLicensedImage: 'Aucune image avec licence compatible reçue.',
    sensitiveNote: 'Les coordonnées exactes sont masquées ; aucun point d’espèce menacée n’est affiché.',
    occurrenceCount: 'occurrences correspondantes dans ce rayon',
    resultsSample: 'relevés échantillonnés',
    partialData: 'Certaines requêtes ou certains noms communs sont indisponibles :',
    relationships: 'Relations environnementales',
    relationshipsText: 'Les données modélisées/observées et les scénarios hypothétiques sont séparés ; les liens sont des couplages, pas des mesures indépendantes.',
    runoff: 'Multiplicateur relatif de ruissellement',
    noSoilCoupling: 'Indisponible sans texture de sol modélisée',
    noSlope: 'Indisponible sans altitude échantillonnée',
    noStress: 'Indisponible sans humidité et température modélisées',
    hydrologyNote: 'Les écoulements DEM sont illustratifs. Les cours d’eau cartographiés n’ont pas de débit mesuré ; le bassin versant n’est pas délimité par cette grille.',
    flowTo: 'Flux vers'
  },
  ar: {
    windTitle: 'تدفق الرياح ثلاثي الأبعاد',
    windText: 'تُحرّك متجهات الطقس جسيمات المشهد وسحابة التلوث عند تفعيلها.',
    measuredWind: 'نموذج التنبؤ',
    scenarioWind: 'رياح افتراضية',
    showFlow: 'إظهار التدفق ثلاثي الأبعاد',
    scenarioMode: 'استخدام رياح افتراضية',
    speed: 'السرعة',
    directionFrom: 'الاتجاه من',
    gust: 'هبات الرياح',
    directionToward: 'التدفق نحو',
    windNoData: 'اختر موقعاً لتحميل توقعات الرياح. لا يتم اختلاق رياح إقليمية.',
    windSource: 'توقعات Open-Meteo · نموذج ساعي',
    terrainFlow: 'تتبع الجسيمات تضاريس DEM لأغراض العرض؛ انحراف الرياح ليس توقعاً جوياً.',
    soilTitle: 'قطاع التربة والهشاشة',
    soilLoading: 'جارٍ تحميل ملف SoilGrids…',
    soilMissing: 'لا توجد قيم SoilGrids لهذه النقطة.',
    soilClass: 'فئة نسيج مبسطة',
    infiltration: 'مؤشر نسبي للتسرب',
    floodExposure: 'مؤشر نسبي لاحتمال الفيضانات',
    soilMoisture: 'رطوبة سطحية مقدّرة بالنموذج',
    soilCarbon: 'الكربون العضوي في التربة',
    soilPh: 'درجة حموضة التربة',
    soilResolution: 'دقة اسمية 250 م · قيم SoilGrids نموذجية ثابتة',
    soilMissingMoisture: 'لا توجد قيمة رطوبة تربة من Open-Meteo',
    soilSuitability: 'لم تُحسب ملاءمة المحاصيل: لا يوجد محصول مستهدف أو نموذج ملاءمة مُعتمد.',
    infiltrationMethod: 'مؤشر النسيج = 0.65 × الرمل + 0.30 × الغرين + 0.05 × الطين. مؤشر نسبي وليس معدل تسرب مقاساً.',
    runoffMethod: 'معامل الجريان = 0.25 + 0.35 × أقصى ميل/45° + 0.20 × (1 − مؤشر التسرب/100) + 0.10 × (1 − الغطاء/100) + 0.10 × رطوبة التربة/0.30، ضمن 0.25–1.',
    floodMethod: 'مؤشر توضيحي = 0.55 × (1 − أقصى ميل/45°) + 0.45 × (أقصى تراكم تدفق في DEM 9×9 − 1)/80. ليس توقع فيضان أو نموذج حوض.',
    erosion: 'التعرض النسبي للتعرية',
    erosionMethod: 'مؤشر توضيحي = 0.40 × الميل/45° + 0.25 × شدة المطر/100 + 0.20 × الغرين/100 + 0.15 × (1 − الغطاء النباتي/100). ليس RUSLE أو خريطة مخاطر معايرة.',
    soilDate: 'تنبؤ ثابت؛ لا يوفر هذا الاستعلام تاريخ قياس محلي أو مجال عدم يقين.',
    profileCaption: 'نسب النسيج المقدّرة حسب عمق التربة',
    biodiversityTitle: 'سجلات النباتات والحيوانات الإقليمية',
    biodiversityLoading: 'جارٍ البحث عن سجلات الأنواع المنشورة…',
    biodiversityMissing: 'سجلات التنوع الحيوي غير متاحة لهذه المنطقة.',
    biodiversityEmpty: 'لم تطابق سجلات GBIF منطقة البحث. هذا لا يثبت غياب الأنواع.',
    occurrence: 'سجل وجود موثق في قاعدة البيانات',
    occurrenceDate: 'أحدث سجل ضمن العينة المستلمة',
    conservation: 'فئة IUCN الواردة في سجل GBIF',
    recordLicense: 'ترخيص سجل الوجود',
    statusUnavailable: 'غير متوفر',
    group: 'المجموعة التصنيفية',
    habitatMissing: 'لا يوفّر سجل الوجود الموطن أو الدور البيئي؛ لم يتم استنتاجهما.',
    invasiveMissing: 'لم يتم تقييم حالة الأنواع المحلية أو الغازية في هذا الاستعلام.',
    noCommonNames: 'لم يُرجع اسماً شائعاً بالعربية أو الفرنسية',
    noLicensedImage: 'لم تُرجع صورة بترخيص مناسب للعرض.',
    sensitiveNote: 'تم إخفاء الإحداثيات الدقيقة؛ لا تُعرض مواقع الأنواع المهددة.',
    occurrenceCount: 'سجل مطابق ضمن هذا النطاق',
    resultsSample: 'سجلاً ضمن العينة',
    partialData: 'بعض الاستعلامات أو الأسماء الشائعة غير متاحة:',
    relationships: 'العلاقات البيئية',
    relationshipsText: 'تُعرض المدخلات النموذجية والسيناريوهات الافتراضية منفصلة؛ الروابط اقترانات نموذجية وليست قياسات مستقلة.',
    runoff: 'معامل نسبي للجريان السطحي',
    noSoilCoupling: 'غير متاح دون نسيج تربة نموذجي',
    noSlope: 'غير متاح دون عينات ارتفاع',
    noStress: 'غير متاح دون رطوبة تربة وحرارة نموذجيتين',
    hydrologyNote: 'مسارات DEM توضيحية. لا تتضمن المجاري المرسومة قياسات تصريف؛ ولم تُحدد الأحواض من هذه الشبكة الخشنة.',
    flowTo: 'التدفق نحو'
  }
};

function text(language, key) {
  return COPY[language]?.[key] || COPY.en[key];
}

function formatted(value, digits = 1) {
  return Number.isFinite(value) ? value.toFixed(digits) : '—';
}

function Slider({ label, value, min, max, unit, onChange, step = 1 }) {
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
      />
    </label>
  );
}

function windChartPath(series) {
  const points = series.filter((point) => Number.isFinite(point.speed)).slice(0, 48);
  if (points.length < 2) return '';
  const max = Math.max(1, ...points.map((point) => point.speed));
  return points.map((point, index) => {
    const x = 3 + index / (points.length - 1) * 294;
    const y = 72 - point.speed / max * 62;
    return `${index ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
}

export function WindSciencePanel({
  weather,
  language,
  layerEnabled,
  onLayerChange,
  scenarioEnabled,
  onScenarioChange,
  simulation,
  onSimulationChange
}) {
  const lang = language || 'en';
  const actualDirection = weather?.windDirection;
  const actualDirectionTo = Number.isFinite(actualDirection)
    ? (actualDirection + 180) % 360
    : null;
  const speed = scenarioEnabled ? simulation.windSpeed : weather?.windSpeed;
  const directionTo = scenarioEnabled ? simulation.windDirection : actualDirectionTo;
  const windSeries = weather?.windSeries?.filter((point) => Number.isFinite(point.speed)) || [];

  return (
    <section className="science-module wind-science" aria-labelledby="wind-science-title">
      <div className="science-module-heading">
        <span className="science-module-icon"><Wind size={18} /></span>
        <div>
          <span className="eyebrow">WIND · 3D VECTOR FIELD</span>
          <h2 id="wind-science-title">{text(lang, 'windTitle')}</h2>
        </div>
        <span className={`science-data-badge ${scenarioEnabled ? 'hypothetical' : 'modeled'}`}>
          {scenarioEnabled ? text(lang, 'scenarioWind') : text(lang, 'measuredWind')}
        </span>
      </div>
      <p className="science-module-description">{text(lang, 'windText')}</p>
      <div className="science-module-switches">
        <label className="switch-control">
          <input type="checkbox" checked={layerEnabled} onChange={(event) => onLayerChange(event.target.checked)} />
          <span>{text(lang, 'showFlow')}</span>
        </label>
        <label className="switch-control">
          <input type="checkbox" checked={scenarioEnabled} onChange={(event) => onScenarioChange(event.target.checked)} />
          <span>{text(lang, 'scenarioMode')}</span>
        </label>
      </div>
      <div className="science-stat-grid wind-stats">
        <div><small>{text(lang, 'speed')}</small><strong>{formatted(speed)} <i>km/h</i></strong></div>
        <div><small>{text(lang, 'directionFrom')}</small><strong>{formatted(weather?.windDirection, 0)}°</strong></div>
        <div><small>{text(lang, 'gust')}</small><strong>{formatted(weather?.windGusts)} <i>km/h</i></strong></div>
        <div><small>{text(lang, 'directionToward')}</small><strong>{formatted(directionTo, 0)}°</strong></div>
      </div>
      {scenarioEnabled && (
        <div className="science-control-pair">
          <Slider
            label={text(lang, 'speed')}
            value={simulation.windSpeed}
            min={0}
            max={100}
            unit=" km/h"
            onChange={(windSpeed) => onSimulationChange((current) => ({ ...current, windSpeed }))}
          />
          <Slider
            label={text(lang, 'directionToward')}
            value={simulation.windDirection}
            min={0}
            max={359}
            unit="°"
            onChange={(windDirection) => onSimulationChange((current) => ({ ...current, windDirection }))}
          />
        </div>
      )}
      {windSeries.length >= 2 ? (
        <div className="wind-forecast">
          <div><strong>48 h</strong><span>hourly wind-speed forecast · km/h</span></div>
          <svg viewBox="0 0 300 76" role="img" aria-label="Hourly forecast wind speed">
            <path d={windChartPath(windSeries)} />
          </svg>
          <div className="wind-forecast-times">
            <span>{windSeries[0].time}</span>
            <span>{windSeries[Math.min(47, windSeries.length - 1)].time}</span>
          </div>
        </div>
      ) : <p className="science-empty">{text(lang, 'windNoData')}</p>}
      <p className="science-provenance">
        {weather
          ? `${text(lang, 'windSource')} · ${weather.time} ${weather.timezone || ''} · ${weather.units?.wind_speed_10m || 'km/h'}`
          : text(lang, 'windNoData')}
      </p>
      <p className="science-disclosure">{text(lang, 'terrainFlow')}</p>
    </section>
  );
}

function SoilProfile({ profile, language }) {
  const lang = language || 'en';
  const labels = {
    en: ['Surface', 'Topsoil', 'Subsoil', 'Deep soil', 'Lower profile', 'Base profile'],
    fr: ['Surface', 'Terre arable', 'Sous-sol', 'Sol profond', 'Profil inférieur', 'Base du profil'],
    ar: ['السطح', 'التربة العليا', 'تحت التربة', 'تربة عميقة', 'الطبقة السفلى', 'قاعدة القطاع']
  }[lang] || ['Surface', 'Topsoil', 'Subsoil', 'Deep soil', 'Lower profile', 'Base profile'];

  return (
    <div className="soil-profile-wrap">
      <div className="soil-profile-3d" role="img" aria-label={text(lang, 'profileCaption')}>
        {profile.map((layer, index) => {
          const { sand, silt, clay } = layer.values;
          const available = [sand, silt, clay].every(Number.isFinite);
          const fractions = [sand, silt, clay];
          return (
            <div className="soil-profile-layer" key={layer.depth}>
              <span>{layer.depth}</span>
              <div className={`soil-profile-mixture${available ? '' : ' unavailable'}`}>
                {available
                  ? fractions.map((fraction, fractionIndex) => (
                      <i
                        key={fractionIndex}
                        style={{
                          width: `${fraction}%`,
                          background: ['#c29a5b', '#867b63', '#8d5747'][fractionIndex]
                        }}
                      />
                    ))
                  : null}
              </div>
              <small>{available ? labels[index] : 'No data'}</small>
            </div>
          );
        })}
      </div>
      <div className="soil-profile-legend">
        <span><i className="sand" />Sand</span>
        <span><i className="silt" />Silt</span>
        <span><i className="clay" />Clay</span>
      </div>
    </div>
  );
}

export function SoilSciencePanel({
  soil,
  soilStatus,
  soilError,
  weather,
  coupling,
  language
}) {
  const lang = language || 'en';
  const indicators = deriveSoilIndicators(soil);
  const surface = indicators.surface?.values;
  const hasSoil = Boolean(soil);

  return (
    <section className="science-module soil-science" aria-labelledby="soil-science-title">
      <div className="science-module-heading">
        <span className="science-module-icon soil"><Mountain size={18} /></span>
        <div>
          <span className="eyebrow">ISRIC · SOILGRIDS</span>
          <h2 id="soil-science-title">{text(lang, 'soilTitle')}</h2>
        </div>
        <span className={`science-data-badge ${soilStatus}`}>
          {soilStatus === 'loading' ? text(lang, 'soilLoading') : hasSoil ? text(lang, 'soilResolution') : text(lang, 'soilMissing')}
        </span>
      </div>
      {soilError && <p className="science-error" role="status">{soilError}</p>}
      {hasSoil ? (
        <>
          <p className="science-module-description">{text(lang, 'profileCaption')}</p>
          <SoilProfile profile={soil.profile} language={lang} />
          <div className="science-stat-grid soil-stats">
            <div><small>{text(lang, 'soilClass')}</small><strong>{indicators.textureClass || '—'}</strong></div>
            <div><small>{text(lang, 'soilCarbon')}</small><strong>{formatted(surface?.soc)} <i>g/kg</i></strong></div>
            <div><small>{text(lang, 'soilPh')}</small><strong>{formatted(surface?.phh2o, 1)}</strong></div>
            <div>
              <small>{text(lang, 'infiltration')}</small>
              <strong>
                {formatted(indicators.infiltrationProxy, 0)} <i>/ 100</i>
              </strong>
              <span>{indicators.infiltrationTendency || '—'}</span>
            </div>
          </div>
          <div className="soil-depth-table">
            {soil.profile.map((layer) => (
              <div key={layer.depth}>
                <strong>{layer.depth}</strong>
                <span>Sand {formatted(layer.values.sand, 0)}%</span>
                <span>Silt {formatted(layer.values.silt, 0)}%</span>
                <span>Clay {formatted(layer.values.clay, 0)}%</span>
                <span>SOC {formatted(layer.values.soc, 1)} g/kg</span>
              </div>
            ))}
          </div>
          <div className="soil-risk-grid">
            <div>
              <small>{text(lang, 'erosion')}</small>
              <strong>{Number.isFinite(coupling.erosionExposure) ? `${coupling.erosionExposure}/100` : '—'}</strong>
            </div>
            <div>
              <small>{text(lang, 'runoff')}</small>
              <strong>{Number.isFinite(coupling.runoffMultiplier) ? `${(coupling.runoffMultiplier * 100).toFixed(0)}%` : text(lang, 'noSoilCoupling')}</strong>
            </div>
            <div>
              <small>{text(lang, 'floodExposure')}</small>
              <strong>{Number.isFinite(coupling.floodExposure) ? `${coupling.floodExposure}/100` : text(lang, 'noSlope')}</strong>
            </div>
          </div>
          <p className="science-method">{text(lang, 'infiltrationMethod')}</p>
          <p className="science-method">{text(lang, 'runoffMethod')}</p>
          <p className="science-method">{text(lang, 'floodMethod')}</p>
          <p className="science-method">{text(lang, 'erosionMethod')}</p>
          <p className="science-method">{text(lang, 'soilSuitability')}</p>
          <p className="science-provenance">
            {soil.source} · {soil.resolution} · {soil.dataType} · {soil.datasetDate}
          </p>
          <p className="science-provenance">{text(lang, 'soilDate')}</p>
        </>
      ) : (
        <p className="science-empty">
          {soilStatus === 'loading' ? text(lang, 'soilLoading') : text(lang, 'soilMissing')}
        </p>
      )}
      {Number.isFinite(weather?.soilMoisture) ? (
        <p className="science-provenance">
          {text(lang, 'soilMoisture')}: {weather.soilMoisture.toFixed(3)} m³/m³ · Open-Meteo ·
          {' '}{weather.time} · top 0–1 cm model output
        </p>
      ) : (
        <p className="science-provenance">{text(lang, 'soilMissingMoisture')}</p>
      )}
      {Number.isFinite(coupling.soilMoistureStress) && (
        <p className="science-provenance">
          Modeled moisture/heat stress proxy: {coupling.soilMoistureStress}/100 ·
          {' '}0.7 × max(0, (0.30 − moisture)/0.30) + 0.3 × max(0, (temperature − 20)/20)
        </p>
      )}
    </section>
  );
}

function faunaGroup(record) {
  const taxonomicClass = record.taxonomicClass.toLowerCase();
  if (record.kingdom === 'Plantae') return 'Flora';
  if (taxonomicClass.includes('aves')) return 'Birds';
  if (taxonomicClass.includes('mammalia')) return 'Mammals';
  if (taxonomicClass.includes('reptilia')) return 'Reptiles';
  if (taxonomicClass.includes('amphibia')) return 'Amphibians';
  return record.taxonomicClass || 'Other fauna';
}

export function BiodiversitySciencePanel({
  data,
  status,
  error,
  radiusMeters,
  language
}) {
  const lang = language || 'en';
  const records = data?.records || [];

  return (
    <section className="science-module biodiversity-science" aria-labelledby="biodiversity-science-title">
      <div className="science-module-heading">
        <span className="science-module-icon biodiversity"><Leaf size={18} /></span>
        <div>
          <span className="eyebrow">GBIF · OCCURRENCE RECORDS</span>
          <h2 id="biodiversity-science-title">{text(lang, 'biodiversityTitle')}</h2>
        </div>
        <span className={`science-data-badge ${status}`}>
          {status === 'loading' ? text(lang, 'biodiversityLoading') : data ? `${data.records.length} taxa` : text(lang, 'biodiversityMissing')}
        </span>
      </div>
      {error && <p className="science-error" role="status">{error}</p>}
      {data && (
        <>
          <div className="biodiversity-summary">
            <strong>{data.totalRecords.toLocaleString()} {text(lang, 'occurrenceCount')}</strong>
            <span>{data.records.reduce((sum, record) => sum + record.sampledRecordCount, 0)} {text(lang, 'resultsSample')} · {Math.round(radiusMeters / 1000)} km</span>
          </div>
          {data.warnings?.length > 0 && (
            <p className="science-warning">{text(lang, 'partialData')} {data.warnings.join(' · ')}</p>
          )}
          {records.length ? (
            <div className="species-grid">
              {records.map((record) => (
                <article className="species-card" key={record.taxonKey}>
                  {record.image ? (
                    <a className="species-image" href={record.image.attribution || record.image.url} target="_blank" rel="noreferrer">
                      <img src={record.image.url} loading="lazy" alt={record.scientificName} />
                      <small>
                        {record.image.creator ? `${record.image.creator} · ` : ''}
                        {record.image.license}
                      </small>
                    </a>
                  ) : <div className="species-image-empty"><Leaf size={18} />{text(lang, 'noLicensedImage')}</div>}
                  <div className="species-card-copy">
                    <a className="species-name" href={`https://www.gbif.org/species/${record.taxonKey}`} target="_blank" rel="noreferrer">
                      <i>{record.scientificName}</i>
                    </a>
                    <div className="species-common-names">
                      {record.commonNames?.ar && <span lang="ar" dir="rtl">{record.commonNames.ar}</span>}
                      {record.commonNames?.fr && <span lang="fr">{record.commonNames.fr}</span>}
                      {!record.commonNames?.ar && !record.commonNames?.fr && <small>{text(lang, 'noCommonNames')}</small>}
                    </div>
                    <small>{text(lang, 'group')}: {faunaGroup(record)} · {record.taxonomicClass || '—'}</small>
                    <small>{text(lang, 'occurrence')}: {record.latestRecordDate || text(lang, 'statusUnavailable')} · {record.sampledRecordCount} sampled</small>
                    <small>{text(lang, 'conservation')}: {record.conservationStatus || text(lang, 'statusUnavailable')}</small>
                    <small>{text(lang, 'recordLicense')}: {record.license || text(lang, 'statusUnavailable')}</small>
                    <small>{text(lang, 'habitatMissing')}</small>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="science-empty">{text(lang, 'biodiversityEmpty')}</p>
          )}
          <p className="science-disclosure">{text(lang, 'sensitiveNote')}</p>
          <p className="science-provenance">
            {data.source} · {data.dataType} · {data.resolution} · retrieved {data.retrievedAt}
          </p>
          <p className="science-method">{text(lang, 'invasiveMissing')}</p>
        </>
      )}
      {!data && status === 'loading' && <p className="science-empty">{text(lang, 'biodiversityLoading')}</p>}
      {!data && status !== 'loading' && <p className="science-empty">{text(lang, 'biodiversityMissing')}</p>}
      <p className="science-provenance">
        <a href="https://www.gbif.org/" target="_blank" rel="noreferrer">Global Biodiversity Information Facility (GBIF)</a>
        {' '}· published records vary by contributor and date.
      </p>
    </section>
  );
}

export function EnvironmentalRelationships({
  weather,
  windScenarioEnabled,
  soilIndicators,
  coupling,
  terrainAnalysis,
  rainfallIntensity,
  vegetationDensity,
  language
}) {
  const lang = language || 'en';
  const windDirection = windScenarioEnabled
    ? null
    : Number.isFinite(weather?.windDirection)
    ? (weather.windDirection + 180) % 360
    : null;

  return (
    <section className="science-relationships" aria-labelledby="environmental-relationships-title">
      <div className="science-module-heading">
        <span className="science-module-icon relationships"><Activity size={18} /></span>
        <div>
          <span className="eyebrow">COUPLED ENVIRONMENTAL PROCESSES</span>
          <h2 id="environmental-relationships-title">{text(lang, 'relationships')}</h2>
          <p>{text(lang, 'relationshipsText')}</p>
        </div>
      </div>
      <div className="relationship-grid">
        <article>
          <CloudRain size={17} />
          <strong>Rainfall → infiltration → runoff</strong>
          <span>
            Scenario intensity {rainfallIntensity} mm/h · soil proxy {formatted(soilIndicators.infiltrationProxy, 0)}/100 ·
            {' '}slope {terrainAnalysis ? `${terrainAnalysis.meanSlopeDegrees.toFixed(1)}° mean` : text(lang, 'noSlope')}
          </span>
          <b>{text(lang, 'runoff')}: {Number.isFinite(coupling.runoffMultiplier) ? `${(coupling.runoffMultiplier * 100).toFixed(0)}%` : text(lang, 'noSoilCoupling')}</b>
        </article>
        <article>
          <Wind size={17} />
          <strong>Wind → pollution transport</strong>
          <span>{windScenarioEnabled ? 'Hypothetical wind drives plume particles.' : weather ? `Forecast direction FROM ${weather.windDirection}°; particles flow toward ${formatted(windDirection, 0)}°.` : text(lang, 'windNoData')}</span>
          <b>{windScenarioEnabled ? text(lang, 'scenarioWind') : text(lang, 'measuredWind')}</b>
        </article>
        <article>
          <Droplets size={17} />
          <strong>Temperature + soil moisture → stress</strong>
          <span>{Number.isFinite(weather?.soilMoisture) ? `Open-Meteo ${weather.soilMoisture.toFixed(3)} m³/m³ · ${weather.time}` : text(lang, 'noStress')}</span>
          <b>{Number.isFinite(coupling.soilMoistureStress) ? `${coupling.soilMoistureStress}/100 proxy` : text(lang, 'noStress')}</b>
        </article>
        <article>
          <Mountain size={17} />
          <strong>Slope + texture + cover → erosion exposure</strong>
          <span>Vegetation scenario {vegetationDensity}% · texture class {soilIndicators.textureClass || '—'}</span>
          <b>{Number.isFinite(coupling.erosionExposure) ? `${coupling.erosionExposure}/100 illustrative exposure` : 'Requires soil, slope and scenario inputs'}</b>
        </article>
      </div>
      <p className="science-disclosure">{text(lang, 'hydrologyNote')}</p>
      <p className="science-provenance">
        <Database size={12} /> {weather ? `Weather: Open-Meteo · ${weather.time}` : 'Weather: unavailable'}
        {' · '}Soil: ISRIC SoilGrids where returned · DEM: Open-Meteo elevation / Copernicus GLO-90
      </p>
    </section>
  );
}

