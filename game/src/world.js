// Battle state and rules: spawning, initiative order, movement ranges
// (Dijkstra over terrain costs), attack ranges, damage forecasts with
// terrain and skill modifiers, and resolving attacks, heals and deaths.
// Pure logic — rendering and input read this state, they never own it.

import { CLASSES, COLS, HEROES, MAPS, ROWS, ROUND_LIMIT, TERRAIN } from './config.js';
import { makeRng } from './random.js';

let nextId = 1;

export function makeUnit(side, cls, name, col, row) {
  const c = CLASSES[cls];
  // Heroes are outnumbered veterans: +10 HP over their class base.
  const maxHp = c.hp + (side === 'hero' ? 10 : 0);
  return {
    id: nextId++, side, cls, name, col, row,
    hp: maxHp, maxHp, movedTiles: 0, acted: false, alive: true,
    flash: 0, lungeX: 0, lungeY: 0,
  };
}

export function createBattle(mapIndex, seed) {
  const map = MAPS[mapIndex];
  const units = [];
  HEROES.forEach((h, i) => {
    const [col, row] = map.heroes[i];
    units.push(makeUnit('hero', h.cls, h.name, col, row));
  });
  for (const e of map.enemies) units.push(makeUnit('enemy', e.cls, e.name, e.at[0], e.at[1]));
  const state = {
    mapIndex, map, units,
    round: 1, queue: [], turnIndex: 0,
    phase: 'play', // play | victory | defeat
    winnerText: '', rng: makeRng(seed + mapIndex * 7919),
    log: [], kills: 0, losses: 0, damageDealt: 0, healsDone: 0,
    bannerSeized: false,
  };
  startRound(state);
  pushLog(state, map.name + ' — ' + map.objective);
  return state;
}

export function pushLog(state, text) {
  state.log.unshift(text);
  if (state.log.length > 6) state.log.pop();
}

// Initiative: every living unit acts once per round, fastest first.
// Heroes win ties so the player usually opens the round.
export function startRound(state) {
  state.queue = state.units
    .filter((u) => u.alive)
    .sort((a, b) => CLASSES[b.cls].speed - CLASSES[a.cls].speed
      || (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1))
    .map((u) => u.id);
  state.turnIndex = 0;
  for (const u of state.units) { u.acted = false; u.movedTiles = 0; }
}

export function currentUnit(state) {
  while (state.turnIndex < state.queue.length) {
    const u = unitById(state, state.queue[state.turnIndex]);
    if (u && u.alive) return u;
    state.turnIndex++;
  }
  return null;
}

export function advanceTurn(state) {
  const cur = unitById(state, state.queue[state.turnIndex]);
  if (cur) cur.acted = true;
  state.turnIndex++;
  if (!currentUnit(state) && state.phase === 'play') {
    state.round++;
    if (state.round > ROUND_LIMIT) {
      state.phase = 'defeat';
      state.winnerText = 'Round ' + ROUND_LIMIT + ' has passed — the Ashen Host holds the field.';
      return;
    }
    startRound(state);
    pushLog(state, '— Round ' + state.round + ' begins —');
  }
}

export function unitById(state, id) {
  return state.units.find((u) => u.id === id) || null;
}

export function unitAt(state, col, row) {
  return state.units.find((u) => u.alive && u.col === col && u.row === row) || null;
}

export function terrainAt(state, col, row) {
  return TERRAIN[state.map.terrain[row][col]];
}

export function inBounds(col, row) {
  return col >= 0 && col < COLS && row >= 0 && row < ROWS;
}

export function manhattan(a, b) {
  return Math.abs(a.col - b.col) + Math.abs(a.row - b.row);
}

// Dijkstra movement range: returns a Map keyed "col,row" with the cheapest
// cost and the path. Units block tiles; allies may be passed through but
// not stopped on, enemies block entirely.
export function movementRange(state, unit) {
  const budget = CLASSES[unit.cls].move;
  const best = new Map();
  const key = (c, r) => c + ',' + r;
  best.set(key(unit.col, unit.row), { col: unit.col, row: unit.row, cost: 0, path: [] });
  const frontier = [{ col: unit.col, row: unit.row, cost: 0, path: [] }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const node = frontier.shift();
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const col = node.col + dc;
      const row = node.row + dr;
      if (!inBounds(col, row)) continue;
      const terrain = terrainAt(state, col, row);
      if (terrain.cost >= 99) continue;
      const occupant = unitAt(state, col, row);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = node.cost + terrain.cost;
      if (cost > budget) continue;
      const existing = best.get(key(col, row));
      if (existing && existing.cost <= cost) continue;
      const entry = { col, row, cost, path: [...node.path, { col, row }] };
      best.set(key(col, row), entry);
      frontier.push(entry);
    }
  }
  // Cannot end on an occupied tile (except staying put).
  for (const [k, v] of best) {
    const occupant = unitAt(state, v.col, v.row);
    if (occupant && occupant.id !== unit.id) best.delete(k);
  }
  return best;
}

export function effectiveRange(state, unit) {
  const [min, max] = CLASSES[unit.cls].range;
  let hi = max;
  if (unit.cls === 'archer' && state.map.terrain[unit.row][unit.col] === 'H') hi += 1;
  return [min, hi];
}

export function targetsInRange(state, unit, from) {
  const origin = from || unit;
  const [min, max] = effectiveRange(state, unit);
  return state.units.filter((u) => {
    if (!u.alive || u.id === unit.id) return false;
    const d = Math.abs(u.col - origin.col) + Math.abs(u.row - origin.row);
    return d >= min && d <= max;
  });
}

export function attackableFrom(state, unit, from) {
  return targetsInRange(state, unit, from).filter((u) => u.side !== unit.side);
}

export function healableFrom(state, unit, from) {
  if (unit.cls !== 'cleric' && unit.cls !== 'acolyte') return [];
  return targetsInRange(state, unit, from)
    .filter((u) => u.side === unit.side && u.hp < u.maxHp);
}

// Damage forecast: what the UI shows before you commit, and exactly what
// resolveAttack rolls against. Terrain, high ground, Shieldwall aura,
// Momentum and Longshot all feed in here so the preview never lies.
export function forecast(state, attacker, defender) {
  const a = CLASSES[attacker.cls];
  const d = CLASSES[defender.cls];
  const defTerrain = terrainAt(state, defender.col, defender.row);
  const atkTerrain = terrainAt(state, attacker.col, attacker.row);
  let hit = a.hit;
  const notes = [];
  if (attacker.cls === 'hexer' && defTerrain.cover < 0) {
    notes.push('Hexbolt ignores cover');
  } else if (defTerrain.cover !== 0) {
    hit += defTerrain.cover;
    notes.push(defTerrain.name + ' ' + defTerrain.cover + '% hit');
  }
  if (attacker.cls === 'archer' && atkTerrain.high > 0) {
    hit += 15;
    notes.push('Longshot +15% hit');
  }
  hit = Math.max(5, Math.min(100, hit));
  let damage = Math.max(1, a.atk - d.def + atkTerrain.high);
  if (atkTerrain.high > 0) notes.push('High ground +' + atkTerrain.high + ' dmg');
  if (attacker.cls === 'rider' && attacker.movedTiles > 0) {
    const bonus = Math.min(5, attacker.movedTiles);
    damage += bonus;
    notes.push('Momentum +' + bonus + ' dmg');
  }
  const shielded = state.units.some((u) => u.alive && u.cls === 'knight'
    && u.side === defender.side && u.id !== defender.id && manhattan(u, defender) === 1);
  if (shielded) {
    damage = Math.max(1, damage - 3);
    notes.push('Shieldwall -3 dmg');
  }
  const crit = 10;
  const splash = attacker.cls === 'mage'
    ? state.units.filter((u) => u.alive && u.side !== attacker.side
      && u.id !== defender.id && manhattan(u, defender) === 1)
    : [];
  if (splash.length) notes.push('Fireball splashes ' + splash.length + ' more');
  const counter = canCounter(state, defender, attacker)
    ? Math.max(1, Math.round((d.atk - a.def) * 0.6))
    : 0;
  return { hit, damage, crit, notes, splash, counter, kills: damage >= defender.hp };
}

export function canCounter(state, defender, attacker) {
  if (!defender.alive) return false;
  const [min, max] = effectiveRange(state, defender);
  const dist = manhattan(defender, attacker);
  return dist >= min && dist <= max;
}

// Resolve one attack. Returns a list of events for animation/log/sound:
// {kind:'hit'|'miss'|'crit'|'death'|'counter', unit, amount, text}
export function resolveAttack(state, attacker, defender) {
  const events = [];
  const fc = forecast(state, attacker, defender);
  const roll = state.rng() * 100;
  if (roll >= fc.hit) {
    events.push({ kind: 'miss', unit: defender, amount: 0, text: 'MISS — ' + (fc.notes[0] || 'the shot goes wide') });
    pushLog(state, attacker.name + ' misses ' + defender.name + ' (' + fc.hit + '% hit).');
  } else {
    const crit = state.rng() * 100 < fc.crit;
    const amount = crit ? Math.round(fc.damage * 1.6) : fc.damage;
    applyDamage(state, attacker, defender, amount, events, crit);
    for (const extra of fc.splash) {
      applyDamage(state, attacker, extra, Math.ceil(amount / 2), events, false, 'splash');
    }
  }
  if (defender.alive && fc.counter > 0 && attacker.alive) {
    const counterRoll = state.rng() * 100;
    if (counterRoll < 80) {
      applyDamage(state, defender, attacker, fc.counter, events, false, 'counter');
    } else {
      events.push({ kind: 'miss', unit: attacker, amount: 0, text: 'counter misses' });
    }
  }
  checkEnd(state);
  return events;
}

function applyDamage(state, source, target, amount, events, crit, tag) {
  target.hp -= amount;
  target.flash = 1;
  if (source.side === 'hero') state.damageDealt += amount;
  const label = tag === 'counter' ? 'counter ' : tag === 'splash' ? 'splash ' : '';
  events.push({
    kind: crit ? 'crit' : 'hit', unit: target, amount,
    text: (crit ? 'CRIT ' : '') + label + '-' + amount,
  });
  pushLog(state, source.name + ' hits ' + target.name + ' for ' + amount
    + (crit ? ' (critical!)' : '') + '.');
  if (target.hp <= 0 && target.alive) {
    target.hp = 0;
    target.alive = false;
    events.push({ kind: 'death', unit: target, amount: 0, text: target.name + ' falls!' });
    pushLog(state, target.name + ' has fallen.');
    if (target.side === 'enemy') state.kills++;
    else state.losses++;
  }
}

export function resolveHeal(state, healer, target) {
  const amount = Math.min(12, target.maxHp - target.hp);
  target.hp += amount;
  if (healer.side === 'hero') state.healsDone += amount;
  pushLog(state, healer.name + ' mends ' + target.name + ' for +' + amount + ' HP.');
  return [{ kind: 'heal', unit: target, amount, text: '+' + amount + ' HP' }];
}

export function checkEnd(state) {
  if (state.phase !== 'play') return;
  const heroesAlive = state.units.some((u) => u.alive && u.side === 'hero');
  const enemiesAlive = state.units.some((u) => u.alive && u.side === 'enemy');
  if (!enemiesAlive) {
    state.phase = 'victory';
    state.winnerText = 'The Ashen Host is routed. The banner is yours.';
  } else if (!heroesAlive) {
    state.phase = 'defeat';
    state.winnerText = 'Your company has fallen beneath the ash.';
  }
}

export function trySeizeBanner(state, unit) {
  if (unit.side !== 'hero') return false;
  if (state.map.terrain[unit.row][unit.col] !== 'B') return false;
  state.bannerSeized = true;
  state.phase = 'victory';
  state.winnerText = unit.name + ' seizes the Ashen Banner!';
  pushLog(state, state.winnerText);
  return true;
}

export function sideCounts(state) {
  return {
    heroes: state.units.filter((u) => u.alive && u.side === 'hero').length,
    enemies: state.units.filter((u) => u.alive && u.side === 'enemy').length,
  };
}
