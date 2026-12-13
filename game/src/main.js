// Bannerfall: Ashen Grid — game controller. Owns the battle state, the
// turn flow (hero input vs enemy AI), animations (movement, projectiles,
// lunges, floating text), the sidebar panels and the end-of-map overlay.
// Rules live in world.js, enemy decisions in ai.js, drawing in render.js.

import { CLASSES, TILE } from './config.js';
import {
  advanceTurn, attackableFrom, createBattle, currentUnit, forecast,
  healableFrom, movementRange, pushLog, resolveAttack, resolveHeal,
  sideCounts, terrainAt, trySeizeBanner, unitAt,
} from './world.js';
import { planEnemyTurn } from './ai.js';
import { renderBoard } from './render.js';
import { attachInput } from './input.js';
import { isMuted, sfx, toggleMute } from './audio.js';
import { seedFromUrl } from './random.js';
import { applyShot, shotMapIndex } from './shots.js';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const el = (id) => document.getElementById(id);

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const baseSeed = seedFromUrl();

let mapIndex = shotName ? shotMapIndex(shotName) : 0;
let restartCount = 0;
let state = null;
let hover = null;
let cursor = { col: 0, row: 0 };
let hasMoved = false;
let origin = null; // where the current hero started, for undo
let busy = false; // an animation or the enemy AI is resolving
let floaters = [];
let projectiles = [];
let positions = new Map(); // unit id -> pixel position while animating
let bannerTimer = null;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const tileCenter = (col, row) => ({ x: col * TILE + TILE / 2, y: row * TILE + TILE / 2 });

function newBattle(index) {
  mapIndex = index;
  state = createBattle(index, baseSeed + restartCount * 131);
  hasMoved = false;
  origin = null;
  busy = false;
  floaters = [];
  projectiles = [];
  positions = new Map();
  const cur = currentUnit(state);
  if (cur) cursor = { col: cur.col, row: cur.row };
  el('end-overlay').classList.add('hidden');
  refreshPanels();
  maybeRunEnemy();
}

// ---------- derived view state ----------
function actingHero() {
  const cur = currentUnit(state);
  return cur && cur.side === 'hero' && state.phase === 'play' ? cur : null;
}

function currentMoveTiles() {
  const hero = actingHero();
  if (!hero || hasMoved || busy) return null;
  return movementRange(state, hero);
}

function currentAttackIds() {
  const hero = actingHero();
  if (!hero || busy) return new Set();
  return new Set(attackableFrom(state, hero).map((u) => u.id));
}

function currentHealIds() {
  const hero = actingHero();
  if (!hero || busy) return new Set();
  return new Set(healableFrom(state, hero).map((u) => u.id));
}

// ---------- animations ----------
async function animateMove(unit, path) {
  if (!path.length) return;
  sfx.move();
  let from = { x: unit.col * TILE, y: unit.row * TILE };
  for (const step of path) {
    const to = { x: step.col * TILE, y: step.row * TILE };
    const started = performance.now();
    const dur = 130;
    await new Promise((resolve) => {
      const tick = (now) => {
        const t = Math.min(1, (now - started) / dur);
        positions.set(unit.id, {
          x: from.x + (to.x - from.x) * t,
          y: from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 7,
        });
        if (t < 1) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    unit.col = step.col;
    unit.row = step.row;
    from = to;
  }
  unit.movedTiles = path.length;
  positions.delete(unit.id);
}

async function animateStrike(attacker, defender) {
  const ranged = CLASSES[attacker.cls].range[1] >= 2;
  if (ranged) {
    if (attacker.cls === 'mage' || attacker.cls === 'hexer') sfx.fireball();
    else sfx.bow();
    const from = tileCenter(attacker.col, attacker.row);
    const to = tileCenter(defender.col, defender.row);
    const shot = {
      x: from.x, y: from.y - 18, vx: 0, vy: 0,
      radius: attacker.cls === 'mage' ? 12 : 5,
      color: attacker.cls === 'mage' ? '#ffb13c'
        : attacker.cls === 'hexer' ? '#c99aff' : '#ffe9bd',
      trail: true,
    };
    projectiles.push(shot);
    const started = performance.now();
    const dur = 340;
    await new Promise((resolve) => {
      const tick = (now) => {
        const t = Math.min(1, (now - started) / dur);
        shot.x = from.x + (to.x - from.x) * t;
        shot.y = (from.y - 18) + (to.y - 18 - (from.y - 18)) * t - Math.sin(t * Math.PI) * 34;
        shot.vx = (to.x - from.x) * 2.4;
        shot.vy = (to.y - from.y) * 2.4;
        if (t < 1) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    projectiles = projectiles.filter((p) => p !== shot);
  } else {
    sfx.sword();
    attacker.lungeX = Math.sign(defender.col - attacker.col) * 18;
    attacker.lungeY = Math.sign(defender.row - attacker.row) * 18;
    await sleep(150);
    attacker.lungeX = 0;
    attacker.lungeY = 0;
  }
}

function showEvents(events) {
  for (const ev of events) {
    const c = tileCenter(ev.unit.col, ev.unit.row);
    const color = ev.kind === 'heal' ? '#7dff9a'
      : ev.kind === 'miss' ? '#cfd8e3'
        : ev.kind === 'crit' ? '#ffd98a'
          : ev.kind === 'death' ? '#ff9a86' : '#ffffff';
    floaters.push({
      x: c.x, y: c.y - 30, text: ev.text, color,
      size: ev.kind === 'crit' || ev.kind === 'death' ? 27 : 21, life: 1.4,
    });
    if (ev.kind === 'hit' || ev.kind === 'crit') sfx.hurt();
    if (ev.kind === 'miss') sfx.miss();
    if (ev.kind === 'death') sfx.death();
    if (ev.kind === 'heal') sfx.heal();
  }
}

function showBanner(text, isEnemy) {
  const banner = el('phase-banner');
  banner.textContent = text;
  banner.className = isEnemy ? 'enemy' : '';
  clearTimeout(bannerTimer);
  if (!shotName) {
    bannerTimer = setTimeout(() => banner.classList.add('hidden'), 1250);
  }
}

// ---------- turn flow ----------
async function finishActivation() {
  hasMoved = false;
  origin = null;
  const roundBefore = state.round;
  advanceTurn(state);
  refreshPanels();
  if (state.phase !== 'play') {
    showEndOverlay();
    return;
  }
  if (state.round !== roundBefore) {
    showBanner('ROUND ' + state.round, false);
    sfx.turn();
  }
  const cur = currentUnit(state);
  if (cur) cursor = { col: cur.col, row: cur.row };
  refreshPanels();
  maybeRunEnemy();
}

async function heroAttack(hero, target) {
  busy = true;
  refreshPanels();
  await animateStrike(hero, target);
  showEvents(resolveAttack(state, hero, target));
  await sleep(520);
  busy = false;
  finishActivation();
}

async function heroHeal(hero, target) {
  busy = true;
  refreshPanels();
  showEvents(resolveHeal(state, hero, target));
  await sleep(520);
  busy = false;
  finishActivation();
}

async function heroMove(hero, tile) {
  busy = true;
  origin = { col: hero.col, row: hero.row };
  refreshPanels();
  await animateMove(hero, tile.path);
  hasMoved = true;
  busy = false;
  if (trySeizeBanner(state, hero)) {
    refreshPanels();
    showEndOverlay();
    return;
  }
  refreshPanels();
  const canAct = attackableFrom(state, hero).length > 0
    || healableFrom(state, hero).length > 0;
  if (!canAct) {
    pushLog(state, hero.name + ' moves and waits.');
    await sleep(380);
    finishActivation();
  }
}

function undoMove() {
  const hero = actingHero();
  if (!hero || !hasMoved || !origin || busy) return;
  hero.col = origin.col;
  hero.row = origin.row;
  hero.movedTiles = 0;
  hasMoved = false;
  origin = null;
  sfx.select();
  refreshPanels();
}

function waitTurn() {
  const hero = actingHero();
  if (!hero || busy) return;
  pushLog(state, hero.name + ' waits.');
  finishActivation();
}

async function maybeRunEnemy() {
  if (shotName || busy || state.phase !== 'play') return;
  const cur = currentUnit(state);
  if (!cur || cur.side !== 'enemy') return;
  busy = true;
  refreshPanels();
  await sleep(620);
  const plan = planEnemyTurn(state, cur);
  await animateMove(cur, plan.path);
  if (plan.action.type === 'attack' && plan.action.target.alive) {
    await animateStrike(cur, plan.action.target);
    showEvents(resolveAttack(state, cur, plan.action.target));
    await sleep(540);
  } else if (plan.action.type === 'heal' && plan.action.target.alive) {
    showEvents(resolveHeal(state, cur, plan.action.target));
    await sleep(540);
  } else {
    pushLog(state, cur.name + ' advances.');
    await sleep(260);
  }
  busy = false;
  finishActivation();
}

// ---------- input ----------
function onTile(col, row) {
  if (busy || state.phase !== 'play') return;
  const hero = actingHero();
  if (!hero) return;
  cursor = { col, row };
  const clicked = unitAt(state, col, row);
  if (clicked && clicked.side === 'enemy' && currentAttackIds().has(clicked.id)) {
    heroAttack(hero, clicked);
    return;
  }
  if (clicked && clicked.side === 'hero' && currentHealIds().has(clicked.id)) {
    heroHeal(hero, clicked);
    return;
  }
  if (col === hero.col && row === hero.row) {
    if (hasMoved) waitTurn();
    return;
  }
  const tiles = currentMoveTiles();
  const tile = tiles && tiles.get(col + ',' + row);
  if (tile && tile.path.length) {
    heroMove(hero, tile);
    return;
  }
  sfx.select();
  refreshPanels();
}

attachInput(canvas, {
  onHover(tile) {
    hover = tile;
    refreshForecast();
  },
  onTile,
  getCursor: () => cursor,
  onCursor(col, row) {
    cursor = { col, row };
    hover = { col, row };
    refreshForecast();
  },
  onUndo: undoMove,
  onWait: waitTurn,
  onHelp: toggleHelp,
  onSound: toggleSound,
  onRestart() {
    restartCount++;
    newBattle(mapIndex);
  },
  onMap(index) {
    restartCount++;
    newBattle(index);
  },
});

function toggleHelp() {
  el('help-overlay').classList.toggle('hidden');
}

function toggleSound() {
  const nowMuted = toggleMute();
  el('btn-sound').textContent = nowMuted ? 'Sound: off (M)' : 'Sound: on (M)';
  if (!nowMuted) sfx.select();
}

el('btn-help').addEventListener('click', toggleHelp);
el('btn-close-help').addEventListener('click', toggleHelp);
el('btn-sound').addEventListener('click', toggleSound);
el('btn-restart').addEventListener('click', () => { restartCount++; newBattle(mapIndex); });
el('btn-wait').addEventListener('click', waitTurn);
el('btn-undo').addEventListener('click', undoMove);
el('btn-replay').addEventListener('click', () => { restartCount++; newBattle(mapIndex); });
el('btn-next-map').addEventListener('click', () => {
  restartCount++;
  newBattle(Math.min(2, mapIndex + 1));
});
document.querySelectorAll('#map-picker button').forEach((btn) => {
  btn.addEventListener('click', () => {
    restartCount++;
    newBattle(Number(btn.dataset.map));
  });
});

// ---------- sidebar panels ----------
function refreshPanels() {
  const counts = sideCounts(state);
  el('objective-line').textContent = state.map.objective;
  el('pill-map').textContent = state.map.name;
  el('pill-round').textContent = 'Round ' + state.round + ' / 12';
  el('pill-heroes').textContent = 'Heroes ' + counts.heroes;
  el('pill-enemies').textContent = 'Ashen Host ' + counts.enemies;
  document.querySelectorAll('#map-picker button').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.map) === mapIndex);
  });
  refreshTurnOrder();
  refreshUnitCard();
  refreshForecast();
  refreshLog();
  const hero = actingHero();
  el('btn-wait').disabled = !hero || busy;
  el('btn-undo').disabled = !hero || !hasMoved || busy;
}

function refreshTurnOrder() {
  const list = el('turn-order');
  list.innerHTML = '';
  state.queue.forEach((id, i) => {
    const unit = state.units.find((u) => u.id === id);
    const c = CLASSES[unit.cls];
    const li = document.createElement('li');
    li.className = unit.side
      + (i === state.turnIndex && unit.alive ? ' current' : '')
      + (i < state.turnIndex || !unit.alive ? ' done' : '');
    li.innerHTML = '<span class="dot" style="background:' + c.color + '">'
      + c.glyph + '</span>' + unit.name
      + ' <span class="hp-mini">' + (unit.alive ? unit.hp + ' HP' : 'fallen') + '</span>';
    list.appendChild(li);
  });
}

function refreshUnitCard() {
  const cur = currentUnit(state);
  const card = el('unit-card');
  if (!cur) {
    el('unit-heading').textContent = 'Battle over';
    card.textContent = state.winnerText;
    return;
  }
  const c = CLASSES[cur.cls];
  const terrain = terrainAt(state, cur.col, cur.row);
  el('unit-heading').textContent = state.phase !== 'play' ? 'Battle over'
    : cur.side === 'hero'
    ? (hasMoved ? 'Now acting — choose a target or Wait' : 'Now acting — click a blue tile to move')
    : 'Enemy acting';
  const frac = Math.round((cur.hp / cur.maxHp) * 100);
  card.innerHTML =
    '<span class="unit-name" style="color:' + c.color + '">' + cur.name + '</span> '
    + '<span class="unit-class">' + c.title + ' · ' + (cur.side === 'hero' ? 'Hero' : 'Ashen Host') + '</span>'
    + '<div class="hp-bar"><div class="hp-fill' + (frac <= 35 ? ' low' : '')
    + '" style="width:' + frac + '%"></div></div>'
    + '<div class="stats"><span>HP <b>' + cur.hp + '/' + cur.maxHp + '</b></span>'
    + '<span>ATK <b>' + c.atk + '</b></span><span>DEF <b>' + c.def + '</b></span>'
    + '<span>MOVE <b>' + c.move + '</b></span>'
    + '<span>RANGE <b>' + c.range[0] + '–' + c.range[1] + '</b></span>'
    + '<span>SPD <b>' + c.speed + '</b></span></div>'
    + '<div class="skill">★ ' + c.skill + ' — ' + c.skillText + '</div>'
    + '<div>Standing on: <b>' + terrain.name + '</b> · ' + terrain.blurb + '</div>';
}

function refreshForecast() {
  const body = el('forecast-body');
  const hero = actingHero();
  const target = hover ? unitAt(state, hover.col, hover.row) : null;
  if (hero && target && target.side === 'enemy') {
    if (currentAttackIds().has(target.id)) {
      const fc = forecast(state, hero, target);
      body.innerHTML =
        '<span class="fc-big">' + hero.name + ' ⚔ ' + target.name + '</span><br>'
        + 'Damage <b>' + fc.damage + '</b> · Hit <b>' + fc.hit + '%</b>'
        + ' · Crit <b>' + fc.crit + '%</b>'
        + (fc.counter ? ' · Counter <b>' + fc.counter + '</b>' : ' · No counter')
        + (fc.kills ? '<br><span class="fc-kill">Lethal — this strike kills!</span>' : '')
        + (fc.notes.length ? '<br><span class="fc-note">' + fc.notes.join(' · ') + '</span>' : '')
        + '<br><span class="fc-note">Click the red-ringed enemy to strike.</span>';
      return;
    }
    const c = CLASSES[target.cls];
    body.innerHTML = '<span class="fc-big">' + target.name + ' · ' + c.title + '</span><br>'
      + 'HP ' + target.hp + '/' + target.maxHp + ' · ATK ' + c.atk + ' · DEF ' + c.def
      + '<br><span class="fc-note">Out of ' + hero.name + '’s range — move closer first. '
      + '★ ' + c.skill + ': ' + c.skillText + '</span>';
    return;
  }
  if (hero && target && target.side === 'hero' && currentHealIds().has(target.id)) {
    body.innerHTML = '<span class="fc-big">' + hero.name + ' ✚ ' + target.name + '</span><br>'
      + 'Mend restores <b>' + Math.min(12, target.maxHp - target.hp) + ' HP</b>'
      + ' (' + target.hp + ' → ' + Math.min(target.maxHp, target.hp + 12) + ')'
      + '<br><span class="fc-note">Click the green-ringed ally to heal.</span>';
    return;
  }
  if (hover) {
    const terrain = terrainAt(state, hover.col, hover.row);
    body.innerHTML = '<span class="fc-big">' + terrain.name + '</span><br>'
      + '<span class="fc-note">' + terrain.blurb + '</span>';
    return;
  }
  body.textContent = 'Hover an enemy in range to preview damage, hit chance and counter.';
}

function refreshLog() {
  const lines = el('log-lines');
  lines.innerHTML = state.log
    .map((line, i) => '<div' + (i > 0 ? ' class="old"' : '') + '>' + line + '</div>')
    .join('');
}

function showEndOverlay() {
  const overlay = el('end-overlay');
  const won = state.phase === 'victory';
  overlay.classList.toggle('defeat', !won);
  el('end-title').textContent = won ? 'VICTORY' : 'DEFEAT';
  el('end-text').textContent = state.winnerText;
  el('end-stats').innerHTML =
    state.map.name + ' · finished in round ' + state.round + ' of 12<br>'
    + 'Enemies routed: <b>' + state.kills + '</b> · Heroes fallen: <b>' + state.losses + '</b>'
    + (state.bannerSeized ? ' · Banner seized ★' : '') + '<br>'
    + 'Damage dealt: <b>' + state.damageDealt + '</b> · Healing done: <b>' + state.healsDone + '</b>'
    + (won && mapIndex === 2 ? '<br><b>Campaign complete — the Ashen Grid is yours.</b>' : '');
  el('btn-next-map').style.display = won && mapIndex < 2 ? '' : 'none';
  overlay.classList.remove('hidden');
  if (won) sfx.victory();
  else sfx.defeat();
  refreshPanels();
}

// ---------- main loop ----------
let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  for (const unit of state.units) {
    if (unit.flash > 0) unit.flash = Math.max(0, unit.flash - dt * 3.2);
  }
  floaters = floaters.filter((f) => {
    if (f.pinned) return true;
    f.life -= dt;
    f.y -= dt * 42;
    return f.life > 0;
  });
  const cur = currentUnit(state);
  renderBoard(ctx, {
    state,
    time: now,
    moveTiles: currentMoveTiles(),
    attackIds: currentAttackIds(),
    healIds: currentHealIds(),
    hover,
    cursor,
    currentId: cur ? cur.id : -1,
    floaters,
    projectiles,
    positions,
  });
  requestAnimationFrame(frame);
}

// ---------- boot ----------
newBattle(mapIndex);
if (shotName) {
  applyShot(state, shotName, {
    setHover(tile) { hover = tile; },
    setCursor(tile) { cursor = tile; },
    addFloater(x, y, text, color, size) {
      floaters.push({ x, y, text, color, size, life: 1, pinned: true });
    },
    addProjectile(p) { projectiles.push(p); },
    showBanner,
    setMoved() { hasMoved = true; },
  });
  refreshPanels();
  if (state.phase !== 'play') showEndOverlay();
}
requestAnimationFrame(frame);
