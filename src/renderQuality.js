export function chooseRenderQuality({
  deviceMemory,
  hardwareConcurrency,
  isMobile = false,
  maxTextureSize
}) {
  const hasTextureSize = Number.isFinite(maxTextureSize);
  if (
    !hasTextureSize &&
    !Number.isFinite(deviceMemory) &&
    !Number.isFinite(hardwareConcurrency)
  ) return 'balanced';
  if (
    (hasTextureSize && maxTextureSize <= 4096) ||
    (Number.isFinite(deviceMemory) && deviceMemory <= 4) ||
    (Number.isFinite(hardwareConcurrency) && hardwareConcurrency <= 4)
  ) return 'low';
  if (
    isMobile ||
    (Number.isFinite(deviceMemory) && deviceMemory <= 8) ||
    (Number.isFinite(hardwareConcurrency) && hardwareConcurrency <= 8) ||
    (hasTextureSize && maxTextureSize < 16384)
  ) return 'balanced';
  return 'high';
}
