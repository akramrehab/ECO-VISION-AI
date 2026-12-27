import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseRenderQuality } from './renderQuality.js';

test('selects low quality for constrained devices and limited GPU texture support', () => {
  assert.equal(chooseRenderQuality({ deviceMemory: 4 }), 'low');
  assert.equal(chooseRenderQuality({ hardwareConcurrency: 4 }), 'low');
  assert.equal(chooseRenderQuality({ maxTextureSize: 4096 }), 'low');
});

test('selects balanced quality for mobile and mid-range capability', () => {
  assert.equal(chooseRenderQuality({ isMobile: true }), 'balanced');
  assert.equal(chooseRenderQuality({ deviceMemory: 8 }), 'balanced');
  assert.equal(chooseRenderQuality({ maxTextureSize: 8192 }), 'balanced');
});

test('uses high quality only when device and GPU capabilities support it', () => {
  assert.equal(chooseRenderQuality({
    deviceMemory: 16,
    hardwareConcurrency: 16,
    maxTextureSize: 16384
  }), 'high');
  assert.equal(chooseRenderQuality({}), 'balanced');
});
