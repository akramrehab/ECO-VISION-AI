export const ACTIVE_LAYERS = Object.freeze([
  'airQuality',
  'rainfall',
  'temperature',
  'wind',
  'vegetation',
  'soil',
  'elevation',
  'slope',
  'water',
  'landUse',
  'urban',
  'wilayas'
]);

const CONTEXT_KEYS = new Set([
  'schemaVersion',
  'generatedAt',
  'language',
  'selectedLocation',
  'selectedRegion',
  'activeLayers',
  'dataAvailability',
  'dataErrors',
  'dataQuality',
  'weather',
  'airQuality',
  'historicalStatistics',
  'terrain',
  'soil',
  'mappedFeatures',
  'biodiversity',
  'simulation'
]);

const cleanText = (value, maximumLength) => value
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
  .trim()
  .slice(0, maximumLength);

function normalizeJson(value, depth = 0) {
  if (depth > 8) throw new TypeError('Environmental context is nested too deeply.');
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('Environmental context contains an invalid number.');
    return value;
  }
  if (typeof value === 'string') {
    if (value.length > 1000) throw new TypeError('Environmental context contains an oversized string.');
    return cleanText(value, 1000);
  }
  if (Array.isArray(value)) {
    if (value.length > 60) throw new TypeError('Environmental context contains too many items.');
    return value.map((item) => normalizeJson(item, depth + 1));
  }
  if (typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) {
    throw new TypeError('Environmental context must contain plain JSON data.');
  }

  const entries = Object.entries(value);
  if (entries.length > 60) throw new TypeError('Environmental context contains too many fields.');
  return Object.fromEntries(entries.map(([key, item]) => {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(key)) {
      throw new TypeError('Environmental context contains an invalid field name.');
    }
    return [key, normalizeJson(item, depth + 1)];
  }));
}

export function validateChatPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new TypeError('Request body must be a JSON object.');
  }
  const allowedFields = new Set(['message', 'language', 'context', 'conversation']);
  if (Object.keys(body).some((field) => !allowedFields.has(field))) {
    throw new TypeError('Request contains unsupported fields.');
  }
  if (typeof body.message !== 'string') {
    throw new TypeError('A message is required.');
  }
  const message = cleanText(body.message, 3000);
  if (!message || body.message.length > 3000) {
    throw new TypeError('Message must be between 1 and 3000 characters.');
  }
  const language = body.language || 'en';
  if (!['en', 'fr', 'ar'].includes(language)) {
    throw new TypeError('Language must be en, fr, or ar.');
  }

  const context = body.context ?? {};
  if (!context || typeof context !== 'object' || Array.isArray(context)) {
    throw new TypeError('Environmental context must be a JSON object.');
  }
  if (Object.keys(context).some((key) => !CONTEXT_KEYS.has(key))) {
    throw new TypeError('Environmental context contains unsupported fields.');
  }
  const normalizedContext = normalizeJson(context);
  if (
    normalizedContext.selectedLocation &&
    (
      !Number.isFinite(normalizedContext.selectedLocation.latitude) ||
      normalizedContext.selectedLocation.latitude < -90 ||
      normalizedContext.selectedLocation.latitude > 90 ||
      !Number.isFinite(normalizedContext.selectedLocation.longitude) ||
      normalizedContext.selectedLocation.longitude < -180 ||
      normalizedContext.selectedLocation.longitude > 180
    )
  ) {
    throw new TypeError('Environmental context contains invalid coordinates.');
  }
  for (const [layer, enabled] of Object.entries(normalizedContext.activeLayers || {})) {
    if (!ACTIVE_LAYERS.includes(layer) || typeof enabled !== 'boolean') {
      throw new TypeError('Environmental context contains an invalid active layer.');
    }
  }

  const conversation = body.conversation ?? [];
  if (!Array.isArray(conversation) || conversation.length > 8) {
    throw new TypeError('Conversation history may contain at most 8 messages.');
  }
  const normalizedConversation = conversation.map((item) => {
    if (
      !item ||
      typeof item !== 'object' ||
      Array.isArray(item) ||
      !['user', 'assistant'].includes(item.role) ||
      typeof item.content !== 'string' ||
      item.content.length > 2000
    ) {
      throw new TypeError('Conversation history contains an invalid message.');
    }
    return { role: item.role, content: cleanText(item.content, 2000) };
  });
  const contextBytes = Buffer.byteLength(JSON.stringify(normalizedContext));
  if (contextBytes > 18000) {
    throw new TypeError('Environmental context exceeds the 18 KB limit.');
  }

  return {
    message,
    language,
    context: normalizedContext,
    conversation: normalizedConversation
  };
}

export function validateAssistantOutput(value) {
  if (!value || typeof value.answer !== 'string' || !Array.isArray(value.actions)) {
    throw new TypeError('The assistant response has an invalid structure.');
  }
  if (!value.answer.trim() || value.answer.length > 12000 || value.actions.length > 8) {
    throw new TypeError('The assistant response exceeds the allowed size.');
  }

  const actions = value.actions.map((action) => {
    if (action?.type === 'navigate') {
      if (
        !Number.isFinite(action.latitude) ||
        action.latitude < -90 ||
        action.latitude > 90 ||
        !Number.isFinite(action.longitude) ||
        action.longitude < -180 ||
        action.longitude > 180 ||
        typeof action.label !== 'string' ||
        action.label.length > 120
      ) {
        throw new TypeError('The assistant proposed invalid coordinates.');
      }
      return {
        type: 'navigate',
        latitude: action.latitude,
        longitude: action.longitude,
        label: cleanText(action.label, 120)
      };
    }
    if (
      action?.type === 'set_layer' &&
      ACTIVE_LAYERS.includes(action.layer) &&
      typeof action.enabled === 'boolean'
    ) {
      return { type: 'set_layer', layer: action.layer, enabled: action.enabled };
    }
    throw new TypeError('The assistant proposed an unsupported action.');
  });

  return { answer: cleanText(value.answer, 12000), actions };
}
