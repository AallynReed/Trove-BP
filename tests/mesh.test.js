import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VoxelMesh } from '../src/viewer/voxel-mesh.js';

const mod = { exports: {} };
new Function('module', 'exports', readFileSync(new URL('../public/vendor/three.min.js', import.meta.url), 'utf8'))(mod, mod.exports);
const THREE = mod.exports;

const SOLID = 0, GLASS = 1, GLOW_GLASS = 3, LIQUID = 4, UNDRAWN = 5;
// cells: [x, y, z, kind, level]
function build(cells, opts) {
  const part = { x: [], y: [], z: [], rgb: [], kind: [], level: [], spec: [] };
  for (const [x, y, z, kind, level = 255] of cells) {
    part.x.push(x); part.y.push(y); part.z.push(z); part.rgb.push(0xffffff); part.kind.push(kind); part.level.push(level); part.spec.push(0);
  }
  return VoxelMesh.build(THREE, part, opts);
}
const seen = (meshes) => meshes.filter((m) => m.material.colorWrite);
const faces = (meshes) => seen(meshes).reduce((n, m) => n + m.geometry.index.count / 6, 0);

test('blocks that are never drawn hide nothing', () => {
  assert.equal(faces(build([[0, 0, 0, SOLID], [1, 0, 0, SOLID]])), 10);
  assert.equal(faces(build([[0, 0, 0, SOLID], [1, 0, 0, UNDRAWN]])), 6);
  assert.equal(faces(build([[0, 0, 0, SOLID], [1, 0, 0, UNDRAWN]], { undrawn: true })), 11);
});

test('glass is joined only with its own kind', () => {
  assert.equal(faces(build([[0, 0, 0, GLASS], [1, 0, 0, GLASS]])), 10);
  assert.equal(faces(build([[0, 0, 0, GLASS], [1, 0, 0, GLOW_GLASS]])), 12);
  assert.equal(faces(build([[0, 0, 0, GLASS], [1, 0, 0, SOLID]])), 11);
});

test('corners get darker where solid blocks meet', () => {
  const top = (cells) => {
    const { position, normal, color } = build(cells)[0].geometry.attributes;
    const out = {};
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      if (normal.getY(i) === 1 && y === 0.5 && Math.abs(x) < 1 && Math.abs(z) < 1) out[[x, z]] = Math.round(color.getX(i) * 200);
    }
    return out;
  };
  const at = (x, y, z) => [x, y, z, SOLID];
  assert.deepEqual(top([at(0, 0, 0)]), { '-0.5,-0.5': 200, '-0.5,0.5': 200, '0.5,0.5': 200, '0.5,-0.5': 200 });
  assert.deepEqual(top([at(0, 0, 0), at(1, 1, 0)]), { '-0.5,-0.5': 200, '-0.5,0.5': 200, '0.5,0.5': 185, '0.5,-0.5': 185 });
  assert.deepEqual(top([at(0, 0, 0), at(1, 1, 0), at(0, 1, 1)]), { '-0.5,-0.5': 200, '-0.5,0.5': 185, '0.5,0.5': 140, '0.5,-0.5': 185 });
});

test('liquids fill half a block, glass is as clear as its level', () => {
  const water = build([[0, 0, 0, LIQUID, 128]])[0].geometry;
  water.computeBoundingBox();
  assert.deepEqual([water.boundingBox.min.y, water.boundingBox.max.y], [-0.5, 0]);
  const [pane] = seen(build([[0, 0, 0, GLASS, 112]]));
  assert.equal(pane.material.uniforms.kOpacity.value, 112 / 255);
});
