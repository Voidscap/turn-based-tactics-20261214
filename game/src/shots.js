// Deterministic screenshot setups (?shot=start|play|battle|end&seed=1).
// Each arranges a real battle state — positions, wounds, turn order and
// log — so the screenshots are honest renders of the game mid-play.

import { TILE } from './config.js';
import { pushLog, startRound } from './world.js';

function place(state, name, col, row, hp) {
  const unit = state.units.find((u) => u.name === name);
  if (!unit) return null;
  unit.col = col;
  unit.row = row;
  if (hp !== undefined) unit.hp = hp;
  return unit;
}

// Rebuild the initiative queue, then mark everyone ahead of `name` as
// already acted, so the turn-order panel shows a round in progress.
function makeCurrent(state, name) {
  startRound(state);
  const idx = state.queue.findIndex(
    (id) => state.units.find((u) => u.id === id).name === name,
  );
  if (idx < 0) return;
  state.turnIndex = idx;
  state.queue.slice(0, idx).forEach((id) => {
    state.units.find((u) => u.id === id).acted = true;
  });
}

function center(col, row) {
  return { x: col * TILE + TILE / 2, y: row * TILE + TILE / 2 };
}

// Cover: opening of Map 1, heroes advanced to the ford, the Banner Rider
// (fastest, so first in initiative) showing his full movement range.
function shotStart(state, fx) {
  place(state, 'Ser Brann', 3, 6);
  place(state, 'Wren', 2, 5);
  place(state, 'Ilsa', 2, 7);
  place(state, 'Mother Sable', 1, 7);
  place(state, 'Tomas', 3, 5);
  makeCurrent(state, 'Tomas');
  fx.setHover({ col: 3, row: 5 });
  fx.setCursor({ col: 3, row: 5 });
}

// Mid-battle: Wren the archer to act in round 3, movement range shown,
// a wounded brute in bow range with the damage forecast open.
function shotPlay(state, fx) {
  state.round = 3;
  state.kills = 1;
  state.damageDealt = 47;
  place(state, 'Ser Brann', 4, 6, 24);
  place(state, 'Wren', 3, 4, 22);
  place(state, 'Ilsa', 2, 6, 17);
  place(state, 'Mother Sable', 2, 7, 24);
  place(state, 'Tomas', 4, 7, 19);
  place(state, 'Ghor', 6, 4, 19);
  place(state, 'Vex', 6, 3, 14);
  place(state, 'Marrow', 8, 3, 21);
  place(state, 'Odile', 7, 5, 20);
  place(state, 'Karg', 8, 6, 36);
  place(state, 'Captain Rook', 8, 1, 42);
  makeCurrent(state, 'Wren');
  pushLog(state, 'Tomas charges Vex for 14 (Momentum +4).');
  pushLog(state, 'Ghor hits Ser Brann for 7 — Shieldwall holds the line.');
  fx.setHover({ col: 6, row: 4 });
  fx.setCursor({ col: 6, row: 4 });
}

// Skill moment: Ilsa's fireball mid-flight into a clustered enemy group,
// splash damage numbers rising, round 4.
function shotBattle(state, fx) {
  state.round = 4;
  state.kills = 2;
  state.damageDealt = 96;
  state.healsDone = 12;
  place(state, 'Ser Brann', 4, 7, 21);
  place(state, 'Wren', 2, 5, 18);
  place(state, 'Ilsa', 3, 6, 20);
  place(state, 'Mother Sable', 1, 6, 24);
  place(state, 'Tomas', 3, 7, 16);
  place(state, 'Ghor', 5, 6, 12);
  place(state, 'Vex', 5, 7, 9);
  place(state, 'Marrow', 8, 3, 15);
  place(state, 'Odile', 6, 6, 11);
  place(state, 'Karg', 8, 6, 30);
  place(state, 'Captain Rook', 8, 1, 42);
  makeCurrent(state, 'Ilsa');
  pushLog(state, 'Ilsa hurls a fireball into the Ashen ranks!');
  const from = center(3, 6);
  const to = center(5, 6);
  fx.addProjectile({
    x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 - 26,
    vx: 420, vy: 60, radius: 13, color: '#ffb13c', trail: true, pinned: true,
  });
  const g = center(5, 6);
  const v = center(5, 7);
  const o = center(6, 6);
  fx.addFloater(g.x - 6, g.y - 52, 'CRIT -18', '#ffd98a', 29);
  fx.addFloater(v.x + 4, v.y - 16, 'splash -9', '#ffb13c', 21);
  fx.addFloater(o.x + 10, o.y - 46, 'splash -9', '#ffb13c', 21);
  fx.setMoved();
  fx.showBanner('ILSA — FIREBALL!', false);
  fx.setHover({ col: 5, row: 6 });
  fx.setCursor({ col: 5, row: 6 });
}

// Victory on Map 3: banner seized, campaign stats on the end overlay.
function shotEnd(state, fx) {
  state.round = 6;
  state.kills = 8;
  state.losses = 0;
  state.damageDealt = 214;
  state.healsDone = 36;
  state.bannerSeized = true;
  place(state, 'Ser Brann', 7, 2, 18);
  place(state, 'Wren', 6, 3, 14);
  place(state, 'Ilsa', 5, 5, 11);
  place(state, 'Mother Sable', 6, 5, 20);
  place(state, 'Tomas', 9, 0, 22);
  for (const u of state.units) {
    if (u.side === 'enemy') { u.alive = false; u.hp = 0; }
  }
  state.phase = 'victory';
  state.winnerText = 'Tomas seizes the Ashen Banner!';
  pushLog(state, 'Tomas seizes the Ashen Banner!');
  fx.setHover(null);
}

export function applyShot(state, name, fx) {
  if (name === 'start') shotStart(state, fx);
  else if (name === 'play') shotPlay(state, fx);
  else if (name === 'battle') shotBattle(state, fx);
  else if (name === 'end') shotEnd(state, fx);
}

export function shotMapIndex(name) {
  return name === 'end' ? 2 : 0;
}
