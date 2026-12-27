import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as editor from '../src/engine/editor.js';
import { inflate } from '../src/engine/zlib.js';
import { zip, crc32 } from '../src/engine/zip.js';
import { call } from '../src/engine/api.js';
import { decode, encode, entityCount } from '../src/engine/codec.js';
import { write } from '../src/engine/qb.js';
import { expected, fixture, sha, VERSIONS } from './helpers.js';

const payload = async (b) => (b[5] === 5 ? inflate(b.subarray(9)) : b);
const EDITS = [{ i: 0, rgb: 0x123456 }, { i: 3, type: 18, w: 2 }, { i: 5, del: true }, { add: [-1, 0, 0], rgb: 0xff0000, type: 55, w: 0 }];
const withoutBytes = ({ bytes: _bytes, ...rest }) => rest;

test('inspect lists materials and stats', async () => {
  for (const name of VERSIONS) {
    const ins = await editor.inspect(fixture(`${name}.blueprint`), 'm');
    assert.deepEqual(ins.materials, expected[name].inspect_materials);
    assert.deepEqual(ins.stats, expected[name].inspect_stats);
  }
});

test('edits, transforms, checks and .qb export give the stored results', async () => {
  for (const name of VERSIONS) {
    const raw = fixture(`${name}.blueprint`);
    const want = expected[name];
    const [applied, summary] = await editor.applyEdits(raw, EDITS);
    assert.equal(sha(await payload(applied)), want.apply_hex, name);
    assert.deepEqual(withoutBytes(summary), withoutBytes(want.apply_summary));
    const [moved] = await editor.transformFile(raw, [], ['rotate_z', 'mirror_y']);
    assert.equal(sha(await payload(moved)), want.transform_hex, name);
    const [files] = await editor.exportQb(raw, [], [], [], 0, 'm');
    assert.deepEqual(files.map(([n, d]) => [n, sha(d)]), want.qb);
    assert.deepEqual(await editor.checkFile(raw, [], 'melee', [], [], 0), want.check_melee);
  }
});

test('.qb export compiles back to the same model', async () => {
  const raw = fixture('tiny-v5.blueprint');
  const [files] = await editor.exportQb(raw, [], [], [], 0, 'm');
  const [back, summary] = await editor.importQb(files);
  assert.equal(summary.attachment_source, 'marker');
  const a = await editor.inspect(raw, 'm');
  const b = await editor.inspect(back, 'm');
  assert.deepEqual(b.attachment, a.attachment);
  assert.deepEqual(b.size, a.size);
  const kinds = (i) => i.materials.filter((m) => m.type !== 59).map((m) => [m.type, m.w]).sort();
  assert.deepEqual(kinds(b).filter(([t]) => t !== 21), kinds(a).filter(([t]) => t !== 21));
});

test('v3 and v4 files keep the point the game holds them by', async () => {
  for (const name of ['tiny-v3', 'tiny-v4']) {
    const raw = fixture(`${name}.blueprint`);
    const [saved] = await editor.applyEdits(raw, [{ add: [-1, 0, 0], rgb: 0xff0000, type: 21, w: 0 }, { i: 0, del: true }]);
    const before = await decode(raw), after = await decode(saved);
    const places = (d) => new Set(d.voxels.map((v) => [v.x + d.pos[0], v.y + d.pos[1], v.z + d.pos[2]].join()));
    const kept = places(after);
    for (const at of places({ ...before, voxels: before.voxels.slice(1) })) assert.ok(kept.has(at), at);
    assert.deepEqual((await editor.inspect(raw, 'm')).attachment, [2, -5, 1]);
  }
});

test('a placed object goes when its voxel goes', async () => {
  for (const name of ['tiny-v4', 'tiny-v5']) {
    const raw = fixture(`${name}.blueprint`);
    const doc = await decode(raw);
    const i = doc.voxels.findIndex((v) => v.ty === 59);
    const [erased, summary] = await editor.applyEdits(raw, [{ i, del: true }]);
    assert.equal(summary.objects_removed, 1);
    assert.equal(entityCount((await decode(erased)).entity), 0);
    const spec = { mode: 'corner', offset: [3, 3, 2] };
    const one = await encode([{ x: 0, y: 0, z: 0, r: 1, g: 2, b: 3, w: 0, ty: 21 }], 5, [0, 0, 0], new Uint8Array(0), [0, 0, 0]);
    const [covered] = await editor.composite(raw, [], [one], [spec], 0);
    assert.equal(entityCount((await decode(covered)).entity), 0);
    const [beside] = await editor.composite(raw, [], [one], [{ ...spec, offset: [4, 3, 2] }], 0);
    assert.equal(entityCount((await decode(beside)).entity), 1);
  }
});

const box = (cells, size = [3, 1, 1]) => write(new Map(Object.entries(cells)), size, 'm', [0, 0, 0]);

test('.qb maps are read with the rules of the game', async () => {
  const P = [255, 0, 255];
  const read = async (base, t, s, a) => {
    const [data] = await editor.importQb([['m.qb', box(base)], ['m_t.qb', box(t)], ['m_s.qb', box(s)], ['m_a.qb', box(a)]]);
    const d = await decode(data);
    return d.voxels.map((v) => [v.ty, v.w, (v.r << 16) | (v.g << 8) | v.b]);
  };
  const c = { '0,0,0': [10, 20, 30], '1,0,0': [10, 20, 30], '2,0,0': [10, 20, 30] };
  const dark = { '0,0,0': [128, 0, 0], '1,0,0': [128, 0, 0], '2,0,0': [128, 0, 0] };
  assert.deepEqual(
    await read(c, { '0,0,0': [255, 128, 0], '1,0,0': [0, 200, 0], '2,0,0': [1, 2, 3] }, { '0,0,0': [0, 128, 128], '1,0,0': [0, 128, 0], '2,0,0': [128, 0, 128] }, dark),
    [[21, 4, 0x0a141e], [2, 1, 2], [28, 5, 0x0a141e]],
  );
  const glass = { '0,0,0': [128, 128, 128], '1,0,0': [128, 128, 128], '2,0,0': P };
  const alpha = { '0,0,0': [255, 255, 255], '1,0,0': [240, 240, 240], '2,0,0': P };
  assert.deepEqual(await read({ ...c, '2,0,0': P }, glass, dark, alpha), [[18, 7, 0x0a141e], [18, 7, 0x0a141e], [18, 3, 0x0a141e]]);
});

test('a .qb without a marker is held in the middle of its matrix', async () => {
  const [data, summary] = await editor.importQb([['m.qb', box({ '0,1,0': [1, 2, 3] }, [5, 3, 4])]]);
  assert.equal(summary.attachment_source, null);
  assert.deepEqual((await decode(data)).pos, [2, 1, -2]);
});

test('edit errors carry a message for the person', async () => {
  const raw = fixture('tiny-v3.blueprint');
  await assert.rejects(editor.applyEdits(raw, [{ i: 999, rgb: 1 }]), /outside the blueprint/);
  await assert.rejects(editor.applyEdits(raw, [{ i: 0, type: 3, w: 0 }]), /not an editable material/);
  const all = Array.from({ length: 19 }, (_, i) => ({ i, del: true }));
  await assert.rejects(editor.applyEdits(raw, all), /erase the whole model/);
});

test('the in-page endpoints answer like the old HTTP ones', async () => {
  const fd = new FormData();
  fd.append('file', new File([fixture('tiny-v4.blueprint')], 'tiny.blueprint'));
  fd.append('edits', JSON.stringify(EDITS));
  const res = await call('save', fd);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('X-Recoloured'), '1');
  const bad = new FormData();
  bad.append('file', new File([Uint8Array.of(1, 2, 3)], 'x.blueprint'));
  const r2 = await call('inspect', bad);
  assert.equal(r2.status, 400);
  assert.match((await r2.json()).detail, /empty placeholder/);
});

test('zip writer produces a readable archive', () => {
  const data = new TextEncoder().encode('hello');
  const z = zip([['a.txt', data]], new Date(2026, 0, 2, 3, 4, 6));
  const dv = new DataView(z.buffer);
  assert.equal(dv.getUint32(0, true), 0x04034b50);
  assert.equal(dv.getUint32(14, true), crc32(data));
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  assert.equal(dv.getUint32(z.length - 22, true), 0x06054b50);
});
