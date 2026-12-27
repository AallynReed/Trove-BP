# Architecture

Trove-BP has two halves. The engine (`src/engine/`) reads and writes `.blueprint` files and does every editing operation; it is plain ES modules and runs in Node, which is how the tests and the corpus check work. The UI (`src/viewer/`, `src/editor/`, `src/app/`) draws models with three.js and drives the engine.

```
.blueprint ──decode──▶ document ──pack──▶ viewer payload ──mesh──▶ three.js
                 │                                        viewer/voxel-mesh
                 └──inspect──▶ editor rows ──edit list──▶ apply / flatten / transform ──encode──▶ .blueprint
                                                          engine/editor                       engine/codec
```

## The file format

A blueprint starts with `kiwib` and a little-endian `u32` version.

- **v3 and v4**: a LEB128 voxel count, then per voxel three zigzag varints (absolute x, y, z), a `u16` type and four bytes `b g r w`. These are final coordinates: the game holds the model by 0, 0, 0. v4 is followed by the entity section (placed objects): a varint count, then the records, with absolute coordinates. The game refuses a v4 file whose objects stand on blocks that aren't made for them. v3 has no entity section. The decoder shifts coordinates so the smallest is 0 and keeps the shift as both `offset` and `pos`, so the attachment point is `-pos` in every version.
- **v5**: a zlib stream. Inside, eight `i32`s (origin x y z, size x y z, count, first cell), then `count - 1` cell deltas, `count` `u16` types and `count` `u32` colours (`w r g b`, high byte first). A cell index `l` is `x + z·sx + y·sx·sz`. The origin is the negated attachment point. The entity section follows the tables: a `u32` count and the records. Every object belongs to the voxel in the same cell, and the game refuses a file with an object whose voxel is missing, so erasing or covering a voxel drops its object.

Trove writes v5 streams without a final block, so inflating must keep everything that decodes rather than fail on the truncation. `engine/zlib.js` does that with fflate's streaming inflater; the browser's `DecompressionStream` drops buffered output when it reports the truncation, which breaks large models.

`(type, w)` is the material. Types 21, 18, 54, 55 and 56 are solid, glass, tiled glass, glowing solid and glowing glass. Bits 0 to 2 of `w` are the finish on solids and the opacity step on glass, bits 3 and 4 are quarter turns. Other types are the game's own and the editor leaves their materials alone. `engine/kinds.js` lists what the game does with each: some show a fixed colour, dirt, grass, stone and ice pick their colour by the stored number, liquids are half a block high, and placeholders, tags and prefabs are never drawn. `look()` maps a voxel to its colour, render kind (0 solid, 1 glass, 2 glow, 3 glowing glass, 4 liquid, 5 not drawn, 6 drawn but hiding nothing), level (glass opacity `16 + 32·(w & 7)`, or the height of a liquid) and finish.

## Source layout

| Path | Role |
| --- | --- |
| `src/engine/bytes.js` | Varints with fixed masking rules, Python floor division and half-even rounding, the `Fault` error type. |
| `src/engine/format.js` | The raw tables: version detection, v3/v4 records, v5 grid, render materials, the cell merge, and the table encoder. |
| `src/engine/kinds.js` | What each block type looks like in the game. |
| `src/engine/codec.js` | Whole files: the v5 container, exact error messages, empty-placeholder detection, entity records. |
| `src/engine/zlib.js` | Inflate and deflate (fflate). |
| `src/engine/pack.js` | The viewer payload: one entry per occupied cell as typed arrays `{count, size, x, y, z, rgb, kind, level, spec?}`. Refuses empty placeholders and models over 250,000 voxels. |
| `src/engine/editor.js` | Inspect, apply an edit list, composite a layer stack, transform, `.qb` export and import, and the Creations check. |
| `src/engine/materials.js`, `transform.js`, `merge.js`, `lint.js`, `qb.js` | The material palette, quarter turns and mirrors, layer flattening, the Creations rules, and Qubicle Binary with Trove's `_a`/`_s`/`_t` maps. |
| `src/engine/api.js` | The editor UI was written against HTTP endpoints. This answers the same `FormData` requests with `Response` objects, in the page. |
| `src/engine/zip.js`, `dds.js` | A stored-zip writer for the `.qb` export, and an uncompressed DDS reader for the specular atlas. |
| `src/viewer/` | `voxel-mesh.js` builds geometry (only faces that can be seen) and runs Trove's object shader; `viewer.js` is the orbit viewer; `viewer-stage.js` adds the backdrop, sun control and PNG snapshot. |
| `src/editor/` | `voxel-scene.js` is the editor's scene (picking, strokes, overlays, layers); `editor.js` and `editor.css` are the Blueprint Editor UI. |
| `src/app/` | The page: model list, View/Edit modes, file opening, the specular-map loader and the demo lantern. |
| `public/vendor/three.min.js` | three.js r134, loaded as a classic script and used through `window.THREE`. |

## Rendering

`voxel-mesh.js` emits a face unless a solid block, or glass of the same kind, sits against it. Corners darken where solid blocks meet: 0.7 when both sides are taken, otherwise 7.5% per block, and each square is cut between its two brighter corners. Blocks that the game doesn't draw appear only in the editor, as ghosts. One mesh per material group (kind, glass level, finish). The fragment shader is Trove's `terrain.fragment` lighting with no world inputs: wrapped diffuse `pow(max(N·L·0.7 + 0.3, 0), 0.65)`, a specular lobe looked up in the 4×2 atlas by `(N·H, L·H)`, plus ambient. Glass opacity is `level / 255`, raised wherever the highlight lands. Glass fills in its depth first, so only the nearest pane is seen, like in the game. The atlas is a game file, so it is loaded from the user's own install and kept in IndexedDB.

## Checking against the game

The rules above were checked against how the game itself reads and builds models, on made-up models and on files the game ships: which files it accepts, where voxels end up, which faces are built, how corners are shaded and which finish each block has.

`scripts/corpus-check.mjs` compares this engine with dumps made by the KiwiAPI implementation, which this code came from. KiwiAPI is not the game: version 0.1.0 matched it on all 73,987 shipped blueprints, and since then this engine follows the game where the two differ (block looks, the origin and objects of v3 and v4, and the `.qb` maps), so mismatches there are expected.

`tests/fixtures/` holds three tiny synthetic blueprints and this engine's stored results for them, so the unit tests need no game files.

## Known differences

- Blocks with a picture in the game (air vents, some terrain) show its average colour, and tiled glass shows without its pattern.
- The reflective block has no reflections, and liquids don't flow or glow.
- The game ignores where a Qubicle matrix is placed. The `.qb` import uses it as the attachment point when there is no marker and the placement isn't zero.

- A v5 file whose zlib data is corrupt (not merely truncated) partway through may yield a partial model here where KiwiAPI reports it as empty. No shipped file does this.
- Saved v5 files are deflated by fflate at level 9, so their bytes differ from KiwiAPI's; the decoded contents are identical.
- Whole creature projects (a `.tmod` or several parts assembled on the game's rig), the game-model search and animation preview are not part of this app: they need the game's rig data.
