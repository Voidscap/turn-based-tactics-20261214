// Enemy AI: each Ashen unit scores every tile it can reach by the best
// attack (or heal) available from there, then moves and acts. It focus-
// fires wounded heroes, prefers killing blows and forest cover, keeps
// ranged units at range, heals with the acolyte, and advances when no
// target is reachable. Deterministic given the battle state.

import { CLASSES } from './config.js';
import {
  attackableFrom, forecast, healableFrom, manhattan, movementRange, terrainAt,
} from './world.js';

function scoreAttack(state, unit, target, fromTile) {
  const ghost = { ...unit, col: fromTile.col, row: fromTile.row, movedTiles: fromTile.path.length };
  const fc = forecast(state, ghost, target);
  let score = (fc.hit / 100) * fc.damage * 3;
  if (fc.kills) score += 60; // take the kill
  score += (1 - target.hp / target.maxHp) * 18; // focus fire the wounded
  if (target.cls === 'cleric') score += 10; // kill the healer
  if (target.cls === 'mage') score += 7;
  score -= fc.counter * 1.6; // avoid painful counters
  if (unit.cls === 'skirmisher') score += (1 - target.hp / target.maxHp) * 22;
  return score;
}

function scoreTileSafety(state, unit, tile) {
  const terrain = terrainAt(state, tile.col, tile.row);
  let score = 0;
  if (terrain.cover < 0) score += 6; // forest / high ground shelter
  if (terrain.high > 0) score += 4;
  // Ranged units dislike standing next to heroes who can hit back.
  const ranged = CLASSES[unit.cls].range[1] >= 2;
  for (const hero of state.units) {
    if (!hero.alive || hero.side !== 'hero') continue;
    const d = Math.abs(hero.col - tile.col) + Math.abs(hero.row - tile.row);
    if (ranged && d === 1) score -= 9;
    if (d <= 2 && unit.hp < unit.maxHp * 0.35) score -= 5; // wounded: keep back
  }
  return score;
}

// Returns a plan: { path, action: {type:'attack'|'heal'|'wait', target} }
export function planEnemyTurn(state, unit) {
  const range = movementRange(state, unit);
  let best = null;

  for (const tile of range.values()) {
    const safety = scoreTileSafety(state, unit, tile);

    // Heal first if this unit can mend and someone is badly hurt.
    for (const ally of healableFrom(state, unit, tile)) {
      const missing = ally.maxHp - ally.hp;
      const score = 26 + missing * 2.2 + safety;
      if (!best || score > best.score) {
        best = { score, tile, action: { type: 'heal', target: ally } };
      }
    }

    for (const target of attackableFrom(state, unit, tile)) {
      const score = scoreAttack(state, unit, target, tile) + safety;
      if (!best || score > best.score) {
        best = { score, tile, action: { type: 'attack', target } };
      }
    }
  }

  if (best && best.score > 4) {
    return { path: best.tile.path, action: best.action };
  }

  // No worthwhile action: advance toward the nearest hero, preferring
  // covered tiles and stopping at striking distance for ranged units.
  const heroes = state.units.filter((u) => u.alive && u.side === 'hero');
  if (!heroes.length) return { path: [], action: { type: 'wait' } };
  let bestTile = null;
  let bestScore = -Infinity;
  for (const tile of range.values()) {
    const nearest = Math.min(...heroes.map(
      (h) => Math.abs(h.col - tile.col) + Math.abs(h.row - tile.row),
    ));
    const ideal = CLASSES[unit.cls].range[1];
    let score = -Math.abs(nearest - ideal) * 6 + scoreTileSafety(state, unit, tile);
    // The captain guards the banner instead of chasing across the map.
    if (unit.cls === 'captain') score -= manhattan(unit, tile) * 2.5;
    if (score > bestScore) { bestScore = score; bestTile = tile; }
  }
  return { path: bestTile ? bestTile.path : [], action: { type: 'wait' } };
}
