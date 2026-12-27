const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function deriveSoilIndicators(profile) {
  const surface = profile?.profile?.find((layer) => layer.depth === '0-5cm');
  const values = surface?.values || {};
  const sand = values.sand;
  const silt = values.silt;
  const clay = values.clay;
  const hasTexture = [sand, silt, clay].every(Number.isFinite);
  let textureClass = null;
  let infiltrationProxy = null;

  if (hasTexture) {
    if (clay >= 40) textureClass = 'clay-rich';
    else if (sand >= 65) textureClass = 'sand-rich';
    else if (silt >= 60) textureClass = 'silt-rich';
    else textureClass = 'mixed texture';
    infiltrationProxy = clamp(sand * 0.65 + silt * 0.3 + clay * 0.05, 0, 100);
  }

  return {
    surface,
    textureClass,
    infiltrationProxy,
    infiltrationTendency: infiltrationProxy == null
      ? null
      : infiltrationProxy >= 60
      ? 'higher relative tendency'
      : infiltrationProxy <= 35
      ? 'lower relative tendency'
      : 'intermediate relative tendency'
  };
}

export function deriveEnvironmentalCoupling({
  soilIndicators,
  soilMoisture,
  temperature,
  rainfallIntensity,
  slopeDegrees,
  vegetationDensity,
  maximumFlowAccumulation
}) {
  const infiltration = soilIndicators?.infiltrationProxy;
  const slope = Number.isFinite(slopeDegrees) ? clamp(slopeDegrees / 45, 0, 1) : null;
  const vegetation = Number.isFinite(vegetationDensity)
    ? clamp(vegetationDensity / 100, 0, 1)
    : null;
  const rainfall = Number.isFinite(rainfallIntensity)
    ? clamp(rainfallIntensity / 100, 0, 1)
    : null;
  const moistureSaturation = Number.isFinite(soilMoisture)
    ? clamp(soilMoisture / 0.3, 0, 1)
    : null;

  const runoffMultiplier = Number.isFinite(infiltration) &&
    Number.isFinite(slope) &&
    Number.isFinite(vegetation) &&
    Number.isFinite(moistureSaturation)
    ? clamp(
        0.25 + 0.35 * slope +
          0.2 * (1 - infiltration / 100) +
          0.1 * (1 - vegetation) +
          0.1 * moistureSaturation,
        0.25,
        1
      )
    : null;
  const erosionExposure = Number.isFinite(soilIndicators?.surface?.values?.silt) &&
    Number.isFinite(slope) &&
    Number.isFinite(vegetation) &&
    Number.isFinite(rainfall)
    ? Math.round(clamp(
        100 * (
          0.4 * slope +
          0.25 * rainfall +
          0.2 * clamp(soilIndicators.surface.values.silt / 100, 0, 1) +
          0.15 * (1 - vegetation)
        ),
        0,
        100
      ))
    : null;
  const soilMoistureStress = Number.isFinite(soilMoisture) &&
    Number.isFinite(temperature)
    ? Math.round(100 * clamp(
        0.7 * clamp((0.3 - soilMoisture) / 0.3, 0, 1) +
          0.3 * clamp((temperature - 20) / 20, 0, 1),
        0,
        1
      ))
    : null;
  const floodExposure = Number.isFinite(slope) &&
      Number.isFinite(maximumFlowAccumulation)
      ? Math.round(clamp(
          100 * (
            0.55 * (1 - slope) +
            0.45 * clamp((maximumFlowAccumulation - 1) / 80, 0, 1)
          ),
          0,
          100
        ))
      : null;

  return { runoffMultiplier, erosionExposure, floodExposure, soilMoistureStress };
}
