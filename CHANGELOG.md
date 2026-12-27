# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Fixed

- v3 and v4 models keep the point the game holds them by when they are edited, turned or merged.
- Objects placed in v4 models are read and saved in the game's own form.
- Erasing or replacing a voxel removes the object that belongs to it, which the game would otherwise refuse to load.
- Gold, ice, dirt, grass, stone, liquids and other game blocks show their real colours and finishes.
- Blocks that the game never draws no longer show in the viewer, and show as ghosts in the editor.
- Corners are shaded like in the game, glass has its real opacity, and only the nearest pane is seen.
- `.qb` maps are read and written by the game's rules, including every colour of the type map.

## [0.1.0] - 2026-11-18

First standalone release, split out of KiwiAPI.

### Added

- View mode: open a folder or files, filter the list, and see each blueprint with the game's shading, backdrops, a sun control and PNG snapshots.
- Edit mode: the Blueprint Editor, with painting, materials, add, erase, box fill, selection, slicing, transforms, layers and union, the Creations check, `.qb` export and import, and autosave in the browser.
- The blueprint decoder, encoder and every editing operation run in the browser; the decoder was checked against the reference implementation on all of Trove's blueprints, and the editor on a sample of them.
- Optional specular map from the user's own game files.
- A demo lantern model.
