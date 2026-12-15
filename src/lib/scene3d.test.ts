import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MATERIAL_FINISHES,
  MATERIAL_FINISH_ORDER,
  SCENE_CAMERA_PRESETS,
  SCENE_PRESET_ORDER,
  computeCardTilt,
  computeExplodedPosition,
} from './scene3d';

test('SCENE_CAMERA_PRESETS defines valid coordinates and actions for every preset', () => {
  assert.equal(SCENE_PRESET_ORDER.length, 5);
  for (const id of SCENE_PRESET_ORDER) {
    const preset = SCENE_CAMERA_PRESETS[id];
    assert.ok(preset, `Missing preset ${id}`);
    assert.ok(preset.label.length >= 3);
    assert.ok(preset.title.length >= 5);
    assert.ok(Number.isFinite(preset.position.x));
    assert.ok(Number.isFinite(preset.position.y));
    assert.ok(Number.isFinite(preset.position.z));
    assert.ok(preset.position.z > 0, `Camera preset ${id} should view from positive Z`);
  }
});

test('MATERIAL_FINISHES maintain realistic PBR roughness contrast between chassis and trim', () => {
  assert.equal(MATERIAL_FINISH_ORDER.length, 3);
  for (const id of MATERIAL_FINISH_ORDER) {
    const finish = MATERIAL_FINISHES[id];
    assert.ok(finish.chassisRoughness >= 0.1 && finish.chassisRoughness <= 0.9);
    assert.ok(finish.trimRoughness >= 0.1 && finish.trimRoughness <= 0.9);
    assert.notEqual(finish.chassisHex, finish.trimHex);
  }
});

test('computeExplodedPosition clamps factor to [0, 1] and shifts along direction vector', () => {
  const base = { x: 2, y: 1, z: -1 };
  const dir = { x: 1, y: 0.5, z: 0 };

  assert.deepEqual(computeExplodedPosition(base, dir, 0, 2), base);
  assert.deepEqual(computeExplodedPosition(base, dir, -0.5, 2), base);
  assert.deepEqual(computeExplodedPosition(base, dir, 1, 2), { x: 4, y: 2, z: -1 });
  assert.deepEqual(computeExplodedPosition(base, dir, 2.5, 2), { x: 4, y: 2, z: -1 });
  assert.deepEqual(computeExplodedPosition(base, dir, 0.5, 2), { x: 3, y: 1.5, z: -1 });
});

test('computeCardTilt clamps tilt angles safely and maps glare coordinates to percentages', () => {
  const center = computeCardTilt(0, 0, 8);
  assert.equal(center.rotateX, 0);
  assert.equal(center.rotateY, 0);
  assert.equal(center.glareX, 50);
  assert.equal(center.glareY, 50);

  const corner = computeCardTilt(0.9, -0.9, 6);
  assert.equal(corner.rotateY, 6);
  assert.equal(corner.rotateX, 6);
  assert.equal(corner.glareX, 100);
  assert.equal(corner.glareY, 0);
});
