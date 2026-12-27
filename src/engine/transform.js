// Quarter turns and mirrors that carry the box, the attachment point and placed objects.
import { fault } from './bytes.js';
import { attachment, readEntityRecords, writeEntityRecords } from './codec.js';

export const OPERATIONS = [
  ['rotate_x', 'Rotate on X'],
  ['rotate_y', 'Rotate on Y'],
  ['rotate_z', 'Rotate on Z'],
  ['mirror_x', 'Flip left-right'],
  ['mirror_y', 'Flip upside-down'],
  ['mirror_z', 'Flip front-back'],
];

const tf = fault('transform');

function mapper(op, [sx, sy, sz]) {
  const s = [sx, sy, sz];
  switch (op) {
    case 'rotate_x': return [([x, y, z]) => [x, z, s[1] - 1 - y], [sx, sz, sy]];
    case 'rotate_y': return [([x, y, z]) => [z, y, s[0] - 1 - x], [sz, sy, sx]];
    case 'rotate_z': return [([x, y, z]) => [y, s[0] - 1 - x, z], [sy, sx, sz]];
    case 'mirror_x': return [([x, y, z]) => [s[0] - 1 - x, y, z], s];
    case 'mirror_y': return [([x, y, z]) => [x, s[1] - 1 - y, z], s];
    case 'mirror_z': return [([x, y, z]) => [x, y, s[2] - 1 - z], s];
    default: return null;
  }
}

function rewriteEntities(blob, point) {
  if (blob.length < 4) return blob.slice();
  const read = readEntityRecords(blob);
  if (!read) throw tf("This model has placed objects whose data can't be read, so it can't be moved without leaving them behind.");
  if (!read.records.length) return blob.slice();
  return writeEntityRecords(read.records.map(([x, y, z, sub]) => [...point([x, y, z]), sub]), read.tail);
}

// The game refuses a file in which a placed object has no voxel, so the objects of voxels that are gone go too.
export function dropEntities(blob, gone) {
  const read = readEntityRecords(blob);
  if (!read) throw tf("This model has placed objects whose data can't be read, so its voxels can't be erased or replaced.");
  const kept = read.records.filter(([x, y, z]) => !gone(x + ',' + y + ',' + z));
  if (kept.length === read.records.length) return [blob, 0];
  return [writeEntityRecords(kept, read.tail), read.records.length - kept.length];
}

export function translateEntities(blob, shift) {
  if (!shift[0] && !shift[1] && !shift[2]) return blob.slice();
  return rewriteEntities(blob, ([x, y, z]) => [x + shift[0], y + shift[1], z + shift[2]]);
}

// The origin a reshaped box gets, so that the attachment point stays where it is on the model: [pos, offset].
export function reorigin(version, attach) {
  const pos = attach.map((a) => 0 - a);
  return [pos, version === 5 ? [0, 0, 0] : pos];
}

export function apply(doc, ops) {
  if (!Array.isArray(ops) || !ops.length) throw tf('No transform was given.');
  if (ops.length > 16) throw tf("That's more transforms than one step should carry.");
  let voxels = doc.voxels.map((v) => ({ ...v }));
  let size = doc.size;
  let attach = attachment(doc);
  let entity = doc.entity.slice();
  for (const op of ops) {
    const m = typeof op === 'string' ? mapper(op, size) : null;
    if (!m) throw tf(`Unknown transform: ${op}.`);
    const [point, next] = m;
    size = next;
    for (const v of voxels) [v.x, v.y, v.z] = point([v.x, v.y, v.z]);
    attach = point(attach);
    entity = rewriteEntities(entity, point);
  }
  const [pos, offset] = reorigin(doc.version, attach);
  return { version: doc.version, size, pos, voxels, entity, offset };
}
