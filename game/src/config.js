// Bannerfall: Ashen Grid — static game data: board size, terrain rules,
// unit classes with signature skills, and the three hand-built maps.
// Everything the balance numbers live in is here; logic lives in world.js.

export const COLS = 10;
export const ROWS = 8;
export const TILE = 72;
export const ROUND_LIMIT = 12;

// Terrain: move cost to enter, hit chance modifier for a defender standing
// there, damage bonus for an attacker standing there. cost 99 = impassable.
export const TERRAIN = {
  '.': { name: 'Ashen Plain', cost: 1, cover: 0, high: 0, blurb: 'Open ground.' },
  F: { name: 'Thorn Forest', cost: 2, cover: -25, high: 0, blurb: 'Cover: attackers suffer -25% hit.' },
  H: { name: 'High Ground', cost: 2, cover: -10, high: 2, blurb: 'Attacker +2 damage, defender -10% to be hit.' },
  R: { name: 'Basalt Rock', cost: 99, cover: 0, high: 0, blurb: 'Impassable. Blocks movement.' },
  W: { name: 'Ember Ford', cost: 99, cover: 0, high: 0, blurb: 'Impassable water.' },
  B: { name: 'Ashen Banner', cost: 1, cover: 0, high: 0, blurb: 'End a hero here to seize it and win.' },
};

// Unit classes. range is [min, max] Manhattan distance. skill is the
// signature ability each class brings; speed drives the initiative order.
export const CLASSES = {
  knight: {
    title: 'Knight', glyph: 'K', hp: 34, atk: 11, def: 5, move: 4, range: [1, 1], speed: 6, hit: 90,
    skill: 'Shieldwall', skillText: 'Adjacent allies take -3 damage.',
    color: '#4f8ff7', dark: '#2456a8', weapon: 'sword',
  },
  archer: {
    title: 'Archer', glyph: 'A', hp: 22, atk: 10, def: 2, move: 5, range: [2, 3], speed: 9, hit: 88,
    skill: 'Longshot', skillText: '+1 range and +15% hit from high ground.',
    color: '#57c785', dark: '#2c7a4b', weapon: 'bow',
  },
  mage: {
    title: 'Ember Mage', glyph: 'M', hp: 20, atk: 13, def: 1, move: 4, range: [1, 2], speed: 7, hit: 85,
    skill: 'Fireball', skillText: 'Hits the target and every enemy beside it.',
    color: '#f08a3c', dark: '#a8541a', weapon: 'staff',
  },
  cleric: {
    title: 'Cleric', glyph: 'C', hp: 24, atk: 7, def: 3, move: 5, range: [1, 2], speed: 8, hit: 90,
    skill: 'Mend', skillText: 'Heal an ally in range for 12 instead of attacking.',
    color: '#f2d06b', dark: '#a8832a', weapon: 'mace',
  },
  rider: {
    title: 'Banner Rider', glyph: 'R', hp: 28, atk: 12, def: 3, move: 7, range: [1, 1], speed: 11, hit: 88,
    skill: 'Momentum', skillText: '+1 damage per tile moved this turn (max +5).',
    color: '#b07fe8', dark: '#6d3fb0', weapon: 'lance',
  },
  brute: {
    title: 'Ash Brute', glyph: 'B', hp: 36, atk: 12, def: 4, move: 4, range: [1, 1], speed: 5, hit: 85,
    skill: 'Crush', skillText: 'Slow, but hits like a falling wall.',
    color: '#e05252', dark: '#8c2b2b', weapon: 'axe',
  },
  skirmisher: {
    title: 'Skirmisher', glyph: 'S', hp: 22, atk: 9, def: 2, move: 6, range: [1, 1], speed: 10, hit: 90,
    skill: 'Flank', skillText: 'Hunts wounded heroes first.',
    color: '#e07a9a', dark: '#93395a', weapon: 'dagger',
  },
  hexer: {
    title: 'Hexer', glyph: 'X', hp: 20, atk: 12, def: 1, move: 4, range: [1, 2], speed: 7, hit: 86,
    skill: 'Hexbolt', skillText: 'Dark bolts ignore forest cover.',
    color: '#9a5fe0', dark: '#5b2f96', weapon: 'staff',
  },
  deadeye: {
    title: 'Deadeye', glyph: 'D', hp: 21, atk: 10, def: 2, move: 5, range: [2, 3], speed: 9, hit: 90,
    skill: 'Deadeye', skillText: 'Long range, keeps its distance.',
    color: '#d97b4f', dark: '#8f4a26', weapon: 'bow',
  },
  captain: {
    title: 'Ash Captain', glyph: '!', hp: 42, atk: 13, def: 5, move: 5, range: [1, 1], speed: 8, hit: 90,
    skill: 'Rally', skillText: 'Guards the banner. Defeat or outflank him.',
    color: '#f0b13c', dark: '#9a6a14', weapon: 'sword',
  },
  acolyte: {
    title: 'Ash Acolyte', glyph: '+', hp: 22, atk: 7, def: 2, move: 5, range: [1, 2], speed: 8, hit: 88,
    skill: 'Ashmend', skillText: 'Heals wounded allies; kill her first.',
    color: '#c9c2b8', dark: '#7a7264', weapon: 'mace',
  },
};

// The five heroes, in roster order. Names are original to this game.
export const HEROES = [
  { cls: 'knight', name: 'Ser Brann' },
  { cls: 'archer', name: 'Wren' },
  { cls: 'mage', name: 'Ilsa' },
  { cls: 'cleric', name: 'Mother Sable' },
  { cls: 'rider', name: 'Tomas' },
];

// Three maps. Terrain rows are strings of TERRAIN keys, 10 wide, 8 tall.
// heroes/enemies give spawn tiles as [col, row] with a class key.
export const MAPS = [
  {
    name: 'Map 1 · The Ember Ford',
    objective: 'Rout the Ashen Host — or seize their red banner (top right).',
    terrain: [
      '....FF...B',
      '.FF....H..',
      '...WW..FF.',
      '.H.WW.....',
      '....WW.F..',
      '.FF.WW....',
      '...H...FF.',
      '.....FF...',
    ],
    heroes: [[1, 6], [0, 5], [1, 7], [0, 7], [2, 6]],
    enemies: [
      { cls: 'brute', name: 'Ghor', at: [7, 2] },
      { cls: 'skirmisher', name: 'Vex', at: [6, 4] },
      { cls: 'deadeye', name: 'Marrow', at: [8, 3] },
      { cls: 'hexer', name: 'Odile', at: [7, 5] },
      { cls: 'brute', name: 'Karg', at: [8, 6] },
      { cls: 'captain', name: 'Captain Rook', at: [8, 1] },
    ],
  },
  {
    name: 'Map 2 · Thorn Hollow',
    objective: 'Forest cover is life. Rout the host or seize the banner before round 12.',
    terrain: [
      'FF..R...FB',
      '.F....FF..',
      '..FF.H....',
      '.R..FF..F.',
      '....FF.R..',
      '.FF....FF.',
      '..H.FF....',
      '....R..FF.',
    ],
    heroes: [[1, 6], [0, 4], [1, 7], [0, 6], [2, 7]],
    enemies: [
      { cls: 'skirmisher', name: 'Vex', at: [7, 3] },
      { cls: 'skirmisher', name: 'Nyx', at: [6, 5] },
      { cls: 'hexer', name: 'Odile', at: [8, 2] },
      { cls: 'acolyte', name: 'Sister Ash', at: [8, 4] },
      { cls: 'brute', name: 'Ghor', at: [7, 6] },
      { cls: 'deadeye', name: 'Marrow', at: [9, 5] },
      { cls: 'captain', name: 'Captain Rook', at: [8, 1] },
    ],
  },
  {
    name: 'Map 3 · Banner Heights',
    objective: 'The last stand. Take the heights, break the guard, raise your banner.',
    terrain: [
      '...HH...FB',
      '.F.HH..F..',
      '...RR.H...',
      '.H....HH..',
      '..FF.R....',
      '.H..FF..H.',
      '...FF.....',
      '..H....FF.',
    ],
    heroes: [[1, 6], [0, 5], [1, 7], [0, 7], [2, 6]],
    enemies: [
      { cls: 'brute', name: 'Ghor', at: [6, 2] },
      { cls: 'brute', name: 'Karg', at: [7, 5] },
      { cls: 'hexer', name: 'Odile', at: [8, 3] },
      { cls: 'acolyte', name: 'Sister Ash', at: [9, 2] },
      { cls: 'deadeye', name: 'Marrow', at: [8, 6] },
      { cls: 'skirmisher', name: 'Nyx', at: [5, 4] },
      { cls: 'captain', name: 'Captain Rook', at: [8, 1] },
      { cls: 'brute', name: 'Vale', at: [9, 4] },
    ],
  },
];
