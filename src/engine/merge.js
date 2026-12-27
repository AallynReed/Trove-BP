// Flatten a layer stack into one blueprint; where two overlap the later layer wins.
import { commas, fault, roundHalfEven } from './bytes.js';
import { attachment, entityCount, readEntityRecords, writeEntityRecords } from './codec.js';
import { dropEntities, reorigin, translateEntities } from './transform.js';

export const ALIGN_MODES = [
  ['attachment', 'Line up the attachment points'],
  ['centre', 'Line up the centres'],
  ['corner', 'Line up the corners'],
];

const MAX_MERGED_VOXELS = 150_000;
const mg = fault('merge');

function alignOffset(base, over, mode) {
  if (mode === 'corner') return [0, 0, 0];
  if (mode === 'centre') return [0, 1, 2].map((i) => roundHalfEven((base.size[i] - 1) / 2 - (over.size[i] - 1) / 2));
  const a = attachment(base), b = attachment(over);
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

// layers: [{doc, mode, offset}]. Returns [mergedDoc, summary].
export function flatten(layers, anchor) {
  if (!layers.length) throw mg("There's nothing to flatten.");
  if (anchor >= layers.length) throw mg("The anchor layer isn't in the stack.");
  const base = layers[anchor].doc;
  if (!base.voxels.length) throw mg('The anchor blueprint needs at least one voxel.');
  const total = layers.reduce((n, l) => n + l.doc.voxels.length, 0);
  if (total > MAX_MERGED_VOXELS) throw mg(`Together those are more than ${commas(MAX_MERGED_VOXELS)} voxels, past what the editor can hold.`);

  const placements = [];
  const at = new Map();
  const cells = [];
  const owner = [];
  let hidden = 0;
  layers.forEach((layer, i) => {
    if (!layer.doc.voxels.length) throw mg('A layer has no voxels.');
    let t = [0, 0, 0];
    if (i !== anchor) {
      if (!ALIGN_MODES.some(([m]) => m === layer.mode)) throw mg(`Unknown alignment: ${layer.mode}.`);
      const a = alignOffset(base, layer.doc, layer.mode);
      t = [a[0] + layer.offset[0], a[1] + layer.offset[1], a[2] + layer.offset[2]];
    }
    placements.push(t);
    for (const v of layer.doc.voxels) {
      const moved = { ...v, x: v.x + t[0], y: v.y + t[1], z: v.z + t[2] };
      const key = moved.x + ',' + moved.y + ',' + moved.z;
      const j = at.get(key);
      if (j !== undefined) { hidden++; cells[j] = moved; owner[j] = i; } else { at.set(key, cells.length); cells.push(moved); owner.push(i); }
    }
  });

  const mn = [0, 1, 2].map((k) => Math.min(0, cells.reduce((m, v) => Math.min(m, [v.x, v.y, v.z][k]), Infinity)));
  const shift = [-mn[0], -mn[1], -mn[2]];
  const voxels = cells.map((v) => ({ ...v, x: v.x + shift[0], y: v.y + shift[1], z: v.z + shift[2] }));
  voxels.sort((a, b) => a.y - b.y || a.z - b.z || a.x - b.x);
  const size = [0, 1, 2].map((k) => Math.max(voxels.reduce((m, v) => Math.max(m, [v.x, v.y, v.z][k]), -Infinity) + 1, base.size[k] + shift[k]));

  const [entity, note] = mergeEntities(anchor, layers, placements, shift, (key, i) => owner[at.get(key)] === i);
  const a = attachment(base);
  const attach = [a[0] + shift[0], a[1] + shift[1], a[2] + shift[2]];
  // v3 has no room for placed objects.
  const version = base.version === 3 && entityCount(entity) ? 5 : base.version;
  const [pos, offset] = reorigin(version, attach);
  const merged = { version, size, pos, voxels, entity, offset };
  return [merged, {
    voxels: voxels.length,
    from_base: base.voxels.length,
    from_layers: total - base.voxels.length,
    layers: layers.length - 1,
    anchor,
    hidden,
    placed_at: placements,
    size,
    attachment: attach,
    entities: note,
  }];
}

// Only the objects whose own voxel came through: visible("x,y,z", layer).
function mergeEntities(anchor, layers, placed, shift, visible) {
  const reads = layers.map((l) => readEntityRecords(l.doc.entity));
  if (reads.some((r) => !r)) {
    const [kept] = dropEntities(layers[anchor].doc.entity, (key) => !visible(key, anchor));
    return [translateEntities(kept, shift), "the placed objects couldn't be read on one of the models, so only the anchor's were kept"];
  }
  const tail = reads[anchor].tail;
  const out = [];
  let carried = 0;
  reads.forEach(({ records }, i) => {
    for (const [x, y, z, sub] of records) {
      const to = [x + placed[i][0], y + placed[i][1], z + placed[i][2]];
      if (!visible(to.join(','), i)) continue;
      if (i !== anchor) carried++;
      out.push([to[0] + shift[0], to[1] + shift[1], to[2] + shift[2], sub]);
    }
  });
  if (!out.length && !tail.length) return [new Uint8Array(0), ''];
  const note = carried > 0 ? `${carried} placed object${carried !== 1 ? 's' : ''} came across too` : '';
  return [writeEntityRecords(out, tail), note];
}
