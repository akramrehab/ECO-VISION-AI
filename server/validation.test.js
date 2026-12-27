import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAssistantOutput, validateChatPayload } from './validation.js';

test('validates a multilingual environmental chat request and context bounds', () => {
  const request = validateChatPayload({
    message: 'Compare the recent rainfall.',
    language: 'fr',
    context: {
      schemaVersion: 1,
      selectedLocation: { latitude: 36.7, longitude: 3.1 },
      activeLayers: { rainfall: true }
    },
    conversation: [{ role: 'user', content: 'What data is available?' }]
  });

  assert.equal(request.language, 'fr');
  assert.equal(request.context.selectedLocation.latitude, 36.7);
  assert.equal(request.conversation.length, 1);
});

test('rejects invalid coordinates, unknown layers, oversized text and unknown request fields', () => {
  assert.throws(() => validateChatPayload({
    message: 'Explain this location',
    context: { selectedLocation: { latitude: 91, longitude: 0 } }
  }), /invalid coordinates/);
  assert.throws(() => validateChatPayload({
    message: 'Explain this layer',
    context: { activeLayers: { fakeLayer: true } }
  }), /invalid active layer/);
  assert.throws(() => validateChatPayload({
    message: 'x'.repeat(3001)
  }), /3000 characters/);
  assert.throws(() => validateChatPayload({
    message: 'Hello',
    apiKey: 'should-not-be-accepted'
  }), /unsupported fields/);
});

test('only allows bounded, known map actions from assistant output', () => {
  assert.deepEqual(validateAssistantOutput({
    answer: 'The rainfall series shows a recent increase.',
    actions: [
      { type: 'navigate', latitude: 36.7, longitude: 3.1, label: 'Algiers' },
      { type: 'set_layer', layer: 'rainfall', enabled: true }
    ]
  }).actions.map((action) => action.type), ['navigate', 'set_layer']);

  assert.throws(() => validateAssistantOutput({
    answer: 'Invalid layer.',
    actions: [{ type: 'set_layer', layer: 'unknown', enabled: true }]
  }), /unsupported action/);
  assert.throws(() => validateAssistantOutput({
    answer: 'Invalid coordinate.',
    actions: [{ type: 'navigate', latitude: 95, longitude: 0, label: 'Nowhere' }]
  }), /invalid coordinates/);
});
