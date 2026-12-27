// What the game does with each kind of block: its name, whether it is drawn, and in what colour and finish.

export const SOLID = 0, GLASS = 1, GLOW = 2, GLOW_GLASS = 3, LIQUID = 4, UNDRAWN = 5, OPEN = 6;

// Only these show the colour stored in the voxel.
const OWN_COLOUR = [18, 21, 23, 24, 25, 26, 28, 29, 52, 54, 55, 56];

const UNSEEN = new Set([
  0, 4, 5, 7, 8, 9, 11, 12, 34, 38, 57, 58, 59, 60, 61, 62, 63, 64, 66, 72, 74, 77, 78, 82, 85, 89, 94, 97, 105, 106, 107,
  109, 120, 121, 122, 150, 152, 153, 155, 156, 157, 159, 160, 171, 173, 174, 175, 177, 178, 180, 181,
]);
const LAST_KIND = 181;

const DIRT = [
  [155, 70, 18], [104, 100, 76], [44, 33, 23], [70, 52, 40], [55, 46, 48], [163, 88, 79], [41, 32, 21], [35, 39, 43],
  [8, 129, 110], [126, 93, 30], [37, 27, 15], [52, 11, 19], [210, 120, 44], [153, 45, 174], [202, 53, 10], [0, 127, 147],
  [178, 63, 78], [23, 151, 193], [0, 127, 147], [106, 234, 226],
];
const GRASS = [
  [23, 117, 7], [53, 60, 93], [79, 99, 5], [163, 88, 79], [7, 102, 66], [56, 42, 39], [243, 101, 50], [228, 157, 190],
  [36, 37, 43], [9, 153, 142], [204, 186, 149], [5, 4, 1], [48, 38, 23], [87, 19, 48], [25, 100, 4],
];
const STONE = [
  [56, 48, 42], [132, 129, 105], [53, 49, 44], [36, 34, 32], [31, 17, 17], [121, 60, 52], [75, 128, 156], [242, 238, 219],
  [24, 26, 28], [129, 125, 107], [63, 64, 59], [56, 48, 42], [132, 129, 105], [36, 34, 32], [24, 26, 28], [36, 34, 32],
  [41, 33, 30], [137, 134, 112],
];
const ICE = [[141, 211, 225], [141, 211, 225]];
// For these the stored colour is a number that picks one of the looks.
const BY_VALUE = { 1: DIRT, 2: GRASS, 3: STONE, 50: DIRT, 51: STONE, 102: ICE };
const NO_LOOK = [128, 128, 128];

// [colour, finish]
const FIXED = {
  6: [[61, 50, 56], 1], 15: [[34, 30, 32], 0], 16: [[132, 129, 105], 0], 17: [[255, 255, 255], 0], 22: [[121, 60, 52], 0],
  35: [[155, 70, 18], 0], 36: [[139, 139, 139], 0], 37: [[255, 255, 255], 0], 53: [[136, 136, 133], 0],
  75: [[255, 255, 255], 0], 76: [[34, 30, 32], 0], 79: [[255, 218, 76], 1], 100: [[211, 226, 230], 2],
  101: [[190, 208, 217], 2], 103: [[39, 45, 51], 2], 108: [[255, 218, 76], 1],
  // These have a picture in the game; this is its average colour.
  151: [[30, 85, 41], 0], 158: [[197, 214, 120], 0],
};
const PICTURED = { 64: [[25, 114, 231], GLOW], 72: [[124, 124, 124], SOLID] };
const LIQUIDS = {
  19: [[0, 186, 170], 0], 67: [[250, 180, 0], 7], 70: [[67, 209, 255], 7], 80: [[59, 24, 8], 0], 83: [[10, 255, 55], 7],
  86: [[50, 176, 44], 7], 95: [[255, 255, 255], 0],
};
const CARAMEL = [235, 175, 76];
const UNKNOWN = [110, 110, 110];

export const NAMES = {
  1: 'Dirt', 2: 'Grass', 3: 'Stone', 4: 'Prefab', 5: 'Game object', 6: 'Cornerstone base', 7: 'Sign', 8: 'Grass patch',
  9: 'Medium decoration', 10: 'Pictured block', 11: 'Trophy', 12: 'Player trophy', 19: 'Water', 23: 'Colour', 24: 'Player colour',
  25: 'Colour', 26: 'Colour', 28: 'Reflective', 34: 'Small decoration', 36: 'Path', 38: 'Tag', 39: 'Fake air', 53: 'Colour rock',
  59: 'Prefab decoration', 66: 'Water source', 67: 'Lava', 70: 'Plasma', 75: 'Spawner', 79: 'Gold', 80: 'Chocolate', 83: 'Acid',
  86: 'Lava', 94: 'LED', 95: 'Milk', 100: 'Snow', 102: 'Ice', 105: 'Prefab without collision', 121: 'Monorail track',
  151: 'Air vent', 158: 'Air current source', 159: 'Air current', 174: 'Anti-gravity',
};

export const isDrawn = (t) => t <= LAST_KIND && !UNSEEN.has(t);
export const hasOwnColour = (t) => OWN_COLOUR.includes(t);

// [r, g, b, kind, level, spec]: level is the opacity of glass and the height of liquids, 255 elsewhere.
export function look(r, g, b, w, t) {
  const finish = w & 7;
  const value = (r << 16) | (g << 8) | b;
  if (t === 18 || t === 54) return [r, g, b, GLASS, 16 + 32 * finish, 0];
  if (t === 56) return [r, g, b, GLOW_GLASS, 16 + 32 * finish, 0];
  if (t === 55 || t === 25) return [r, g, b, GLOW, 255, 0];
  if (t === 28) return [r, g, b, SOLID, 255, 0];
  if (hasOwnColour(t)) return [r, g, b, SOLID, 255, finish];
  if (!isDrawn(t)) return [...UNKNOWN, UNDRAWN, 255, 0];
  if (t === 39) return [255, 255, 255, OPEN, 255, 0];
  if (BY_VALUE[t]) return [...(BY_VALUE[t][value] || NO_LOOK), SOLID, 255, finish];
  if (FIXED[t]) return [...FIXED[t][0], SOLID, 255, FIXED[t][1]];
  if (LIQUIDS[t]) {
    const colour = t === 80 && value >= 32 ? CARAMEL : LIQUIDS[t][0];
    return [...colour, LIQUID, b & 16 ? 255 : 128, LIQUIDS[t][1]];
  }
  if (t === 10 && PICTURED[value]) return [...PICTURED[value][0], PICTURED[value][1], 255, 0];
  return [...UNKNOWN, SOLID, 255, 0];
}
