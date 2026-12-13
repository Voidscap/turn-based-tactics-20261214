// Canvas rendering: terrain tiles with readable icons, distinct unit
// silhouettes per class, move/attack/heal overlays that never hide the
// board, HP bars, name labels, projectiles and floating combat text.

import { CLASSES, COLS, ROWS, TILE } from './config.js';

function tileHash(col, row, salt) {
  let h = (col * 374761393 + row * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967296;
}

const PLAIN_A = '#8a7350';
const PLAIN_B = '#7d6747';

function drawTerrainTile(ctx, state, col, row, time) {
  const x = col * TILE;
  const y = row * TILE;
  const kind = state.map.terrain[row][col];
  ctx.fillStyle = (col + row) % 2 === 0 ? PLAIN_A : PLAIN_B;
  ctx.fillRect(x, y, TILE, TILE);
  // Ash speckles, deterministic per tile.
  ctx.fillStyle = 'rgba(40,30,18,0.25)';
  for (let i = 0; i < 5; i++) {
    const sx = x + 6 + tileHash(col, row, i) * (TILE - 12);
    const sy = y + 6 + tileHash(col, row, i + 9) * (TILE - 12);
    ctx.fillRect(sx, sy, 3, 2);
  }

  if (kind === 'F') {
    ctx.fillStyle = '#33543a';
    ctx.fillRect(x, y, TILE, TILE);
    for (let i = 0; i < 3; i++) {
      const tx = x + 16 + i * 22 + tileHash(col, row, i + 20) * 6;
      const ty = y + 18 + (i % 2) * 26;
      drawPine(ctx, tx, ty, 15);
    }
  } else if (kind === 'H') {
    ctx.fillStyle = '#9a7a48';
    ctx.fillRect(x, y, TILE, TILE);
    ctx.strokeStyle = 'rgba(70,50,24,0.8)';
    ctx.lineWidth = 3;
    for (const inset of [10, 20]) {
      ctx.beginPath();
      ctx.moveTo(x + inset, y + TILE - inset - 6);
      ctx.lineTo(x + TILE / 2, y + inset);
      ctx.lineTo(x + TILE - inset, y + TILE - inset - 6);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffe9bd';
    ctx.font = 'bold 15px Arial';
    ctx.textAlign = 'right';
    ctx.fillText('▲', x + TILE - 5, y + 18);
  } else if (kind === 'R') {
    ctx.fillStyle = '#6a6259';
    ctx.fillRect(x, y, TILE, TILE);
    drawRock(ctx, x + 24, y + 46, 26);
    drawRock(ctx, x + 52, y + 34, 20);
    drawRock(ctx, x + 40, y + 58, 17);
  } else if (kind === 'W') {
    ctx.fillStyle = '#2c5f7c';
    ctx.fillRect(x, y, TILE, TILE);
    ctx.strokeStyle = 'rgba(190,230,255,0.75)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const wy = y + 18 + i * 20 + Math.sin(time / 500 + col + i) * 2;
      ctx.beginPath();
      ctx.moveTo(x + 8, wy);
      ctx.quadraticCurveTo(x + 24, wy - 7, x + 38, wy);
      ctx.quadraticCurveTo(x + 52, wy + 7, x + TILE - 8, wy);
      ctx.stroke();
    }
  } else if (kind === 'B') {
    ctx.fillStyle = '#7a5c22';
    ctx.fillRect(x, y, TILE, TILE);
    ctx.strokeStyle = '#ffd98a';
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 4, y + 4, TILE - 8, TILE - 8);
    drawBannerFlag(ctx, x + TILE / 2 - 12, y + TILE - 6, 1.35);
  }

  ctx.strokeStyle = 'rgba(20,14,8,0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 0.75, y + 0.75, TILE - 1.5, TILE - 1.5);
}

function drawPine(ctx, x, y, s) {
  ctx.fillStyle = '#4a3421';
  ctx.fillRect(x - 2.5, y + s * 0.55, 5, 8);
  ctx.fillStyle = '#1f4229';
  for (let i = 0; i < 3; i++) {
    const w = s * (1 - i * 0.24);
    const top = y - s + i * s * 0.42;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, top + s * 0.72);
    ctx.lineTo(x, top);
    ctx.lineTo(x + w / 2, top + s * 0.72);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(140,220,160,0.35)';
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  ctx.lineTo(x + s * 0.22, y - s * 0.4);
  ctx.lineTo(x, y - s * 0.4);
  ctx.closePath();
  ctx.fill();
}

function drawRock(ctx, x, y, s) {
  ctx.fillStyle = '#7d766c';
  ctx.beginPath();
  ctx.moveTo(x - s, y);
  ctx.lineTo(x - s * 0.45, y - s * 0.95);
  ctx.lineTo(x + s * 0.25, y - s * 1.15);
  ctx.lineTo(x + s, y - s * 0.3);
  ctx.lineTo(x + s * 0.7, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.45, y - s * 0.95);
  ctx.lineTo(x + s * 0.25, y - s * 1.15);
  ctx.lineTo(x + s * 0.1, y - s * 0.35);
  ctx.lineTo(x - s * 0.3, y - s * 0.3);
  ctx.closePath();
  ctx.fill();
}

export function drawBannerFlag(ctx, x, baseY, scale) {
  ctx.strokeStyle = '#3a2a16';
  ctx.lineWidth = 4 * scale;
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.lineTo(x, baseY - 52 * scale);
  ctx.stroke();
  ctx.fillStyle = '#c0392b';
  ctx.beginPath();
  ctx.moveTo(x, baseY - 52 * scale);
  ctx.lineTo(x + 32 * scale, baseY - 43 * scale);
  ctx.lineTo(x, baseY - 32 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffd98a';
  ctx.lineWidth = 1.6 * scale;
  ctx.stroke();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(x + 9 * scale, baseY - 43 * scale, 4.5 * scale, 0, Math.PI * 2);
  ctx.fill();
}

// One unit: cloak/body in class colour, head, class weapon, side ring,
// glyph badge, HP bar and name. Silhouettes differ: rider has a horse,
// mage a tall hat and staff orb, archer a bow arc, knight a shield.
function drawUnit(ctx, unit, px, py, time, isCurrent) {
  const c = CLASSES[unit.cls];
  const bob = Math.sin(time / 420 + unit.id * 1.7) * 1.6;
  const cx = px + TILE / 2 + (unit.lungeX || 0);
  const cy = py + TILE / 2 + 8 + bob + (unit.lungeY || 0);

  // Ground shadow + side ring.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, py + TILE - 9, 24, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = unit.side === 'hero' ? '#6db3ff' : '#ff7a5c';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.ellipse(cx, py + TILE - 9, 25, 8, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (isCurrent) {
    const pulse = 3 + Math.sin(time / 180) * 1.6;
    ctx.strokeStyle = '#ffd98a';
    ctx.lineWidth = pulse;
    ctx.beginPath();
    ctx.ellipse(cx, py + TILE - 9, 30, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    const ay = py + 2 + Math.sin(time / 220) * 3;
    ctx.moveTo(cx - 9, ay);
    ctx.lineTo(cx + 9, ay);
    ctx.lineTo(cx, ay + 12);
    ctx.closePath();
    ctx.fill();
  }

  if (unit.cls === 'rider') drawHorse(ctx, cx, cy, c);

  // Body / cloak.
  const flash = unit.flash > 0;
  ctx.fillStyle = flash ? '#ffffff' : c.color;
  ctx.beginPath();
  ctx.moveTo(cx - 15, cy + 22);
  ctx.quadraticCurveTo(cx - 16, cy - 8, cx - 8, cy - 14);
  ctx.lineTo(cx + 8, cy - 14);
  ctx.quadraticCurveTo(cx + 16, cy - 8, cx + 15, cy + 22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = flash ? '#ffd9d9' : c.dark;
  ctx.fillRect(cx - 15, cy + 14, 30, 8);
  // Belt / chest strap.
  ctx.strokeStyle = 'rgba(30,20,10,0.65)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 11, cy - 6);
  ctx.lineTo(cx + 11, cy + 12);
  ctx.stroke();

  // Head.
  ctx.fillStyle = flash ? '#fff' : '#f2c99a';
  ctx.beginPath();
  ctx.arc(cx, cy - 23, 11, 0, Math.PI * 2);
  ctx.fill();
  drawHeadgear(ctx, unit, cx, cy - 22, c, flash);
  // Eyes.
  ctx.fillStyle = '#241a10';
  ctx.fillRect(cx - 5, cy - 24, 3, 3);
  ctx.fillRect(cx + 2, cy - 24, 3, 3);

  drawWeapon(ctx, unit, cx, cy, c);

  // Glyph badge (class letter) at lower-left of the tile.
  ctx.fillStyle = unit.side === 'hero' ? '#1d4e89' : '#7c2418';
  ctx.beginPath();
  ctx.arc(px + 13, py + TILE - 13, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffe9bd';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(c.glyph, px + 13, py + TILE - 12);

  drawHpBar(ctx, unit, px, py);
  // Name label under the HP bar, outlined for readability.
  ctx.font = 'bold 11.5px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(10,6,3,0.85)';
  const short = unit.name.replace('Captain ', 'Capt. ').replace('Mother ', '');
  ctx.strokeText(short, cx, py + 24);
  ctx.fillStyle = unit.side === 'hero' ? '#dceeff' : '#ffe0d6';
  ctx.fillText(short, cx, py + 24);
}

function drawHeadgear(ctx, unit, cx, hy, c, flash) {
  ctx.fillStyle = flash ? '#eee' : c.dark;
  if (unit.cls === 'mage' || unit.cls === 'hexer') {
    ctx.beginPath(); // tall pointed hat
    ctx.moveTo(cx - 13, hy - 4);
    ctx.lineTo(cx + 3, hy - 30);
    ctx.lineTo(cx + 13, hy - 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(cx - 15, hy - 7, 30, 5);
  } else if (unit.cls === 'knight' || unit.cls === 'captain' || unit.cls === 'brute') {
    ctx.beginPath(); // helmet dome + crest
    ctx.arc(cx, hy - 2, 11, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(cx - 11, hy - 4, 22, 4);
    ctx.fillStyle = unit.side === 'hero' ? '#ffd98a' : '#e05252';
    ctx.fillRect(cx - 2, hy - 20, 4, 9);
  } else if (unit.cls === 'cleric' || unit.cls === 'acolyte') {
    ctx.beginPath(); // hood
    ctx.arc(cx, hy - 1, 12.5, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(cx + 12, hy + 8);
    ctx.lineTo(cx - 12, hy + 8);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath(); // hair / hood band
    ctx.arc(cx, hy - 2, 10.5, Math.PI, 0);
    ctx.fill();
  }
}

function drawHorse(ctx, cx, cy, c) {
  ctx.fillStyle = '#5a4030';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 20, 27, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath(); // neck + head
  ctx.moveTo(cx + 16, cy + 16);
  ctx.lineTo(cx + 30, cy - 2);
  ctx.lineTo(cx + 38, cy + 2);
  ctx.lineTo(cx + 26, cy + 20);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3d2a1e';
  for (const lx of [-20, -8, 12, 22]) ctx.fillRect(cx + lx, cy + 26, 5, 12);
  ctx.fillStyle = c.dark; // saddle blanket
  ctx.fillRect(cx - 13, cy + 12, 26, 10);
}

function drawWeapon(ctx, unit, cx, cy, c) {
  const w = c.weapon;
  ctx.lineCap = 'round';
  if (w === 'sword' || w === 'dagger') {
    ctx.strokeStyle = '#dfe6ee';
    ctx.lineWidth = w === 'sword' ? 4.5 : 3.5;
    ctx.beginPath();
    ctx.moveTo(cx + 14, cy + 6);
    ctx.lineTo(cx + 27, cy - 16);
    ctx.stroke();
    ctx.strokeStyle = '#8a6c3f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + 10, cy + 2);
    ctx.lineTo(cx + 18, cy + 10);
    ctx.stroke();
    if (unit.cls === 'knight' || unit.cls === 'captain') {
      ctx.fillStyle = c.dark; // shield
      ctx.beginPath();
      ctx.moveTo(cx - 24, cy - 8);
      ctx.lineTo(cx - 9, cy - 8);
      ctx.lineTo(cx - 9, cy + 10);
      ctx.quadraticCurveTo(cx - 16, cy + 20, cx - 24, cy + 10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffd98a';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  } else if (w === 'bow') {
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx + 16, cy - 2, 19, -1.25, 1.25);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.6;
    const top = [cx + 16 + Math.cos(-1.25) * 19, cy - 2 + Math.sin(-1.25) * 19];
    const bot = [cx + 16 + Math.cos(1.25) * 19, cy - 2 + Math.sin(1.25) * 19];
    ctx.beginPath();
    ctx.moveTo(top[0], top[1]);
    ctx.lineTo(cx + 8, cy - 2);
    ctx.lineTo(bot[0], bot[1]);
    ctx.stroke();
  } else if (w === 'staff') {
    ctx.strokeStyle = '#5a4030';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx + 17, cy + 20);
    ctx.lineTo(cx + 21, cy - 26);
    ctx.stroke();
    const glow = unit.cls === 'mage' ? '#ffb13c' : '#c99aff';
    ctx.fillStyle = glow;
    ctx.shadowColor = glow;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(cx + 21, cy - 30, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  } else if (w === 'mace') {
    ctx.strokeStyle = '#8a6c3f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx + 13, cy + 8);
    ctx.lineTo(cx + 24, cy - 12);
    ctx.stroke();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.arc(cx + 25, cy - 15, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (w === 'lance') {
    ctx.strokeStyle = '#c9b18a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx + 6, cy + 14);
    ctx.lineTo(cx + 34, cy - 24);
    ctx.stroke();
    ctx.fillStyle = '#dfe6ee';
    ctx.beginPath();
    ctx.moveTo(cx + 34, cy - 24);
    ctx.lineTo(cx + 28, cy - 26);
    ctx.lineTo(cx + 31, cy - 17);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#b07fe8'; // pennant
    ctx.beginPath();
    ctx.moveTo(cx + 30, cy - 20);
    ctx.lineTo(cx + 16, cy - 15);
    ctx.lineTo(cx + 29, cy - 11);
    ctx.closePath();
    ctx.fill();
  } else if (w === 'axe') {
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(cx + 12, cy + 12);
    ctx.lineTo(cx + 26, cy - 14);
    ctx.stroke();
    ctx.fillStyle = '#b9c2cc';
    ctx.beginPath();
    ctx.moveTo(cx + 26, cy - 20);
    ctx.quadraticCurveTo(cx + 40, cy - 12, cx + 34, cy + 2);
    ctx.quadraticCurveTo(cx + 28, cy - 4, cx + 24, cy - 6);
    ctx.closePath();
    ctx.fill();
  }
}

function drawHpBar(ctx, unit, px, py) {
  const w = 52;
  const x = px + (TILE - w) / 2;
  const y = py + 3;
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(10,6,3,0.85)';
  ctx.fillRect(x - 1.5, y - 1.5, w + 3, 10);
  ctx.fillStyle = frac > 0.5 ? '#57c785' : frac > 0.28 ? '#f0b13c' : '#e05252';
  ctx.fillRect(x, y, w * frac, 7);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 9.5px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(unit.hp + '/' + unit.maxHp, px + TILE / 2, y + 4);
}

// Main board draw. view: {state, moveTiles:Map, attackIds:Set, healIds:Set,
// hover:{col,row}|null, cursor:{col,row}, currentId, floaters, projectiles,
// positions:Map(id->{x,y} pixel offsets), time}
export function renderBoard(ctx, view) {
  const { state, time } = view;
  ctx.clearRect(0, 0, COLS * TILE, ROWS * TILE);
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) drawTerrainTile(ctx, state, col, row, time);
  }

  // Movement overlay: translucent blue + centre dot, terrain stays visible.
  if (view.moveTiles) {
    for (const tile of view.moveTiles.values()) {
      const x = tile.col * TILE;
      const y = tile.row * TILE;
      ctx.fillStyle = 'rgba(79,143,247,0.30)';
      ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(160,205,255,0.9)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 2, y + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(x + TILE / 2, y + TILE / 2, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Attack / heal target rings.
  for (const unit of state.units) {
    if (!unit.alive) continue;
    const x = unit.col * TILE;
    const y = unit.row * TILE;
    if (view.attackIds && view.attackIds.has(unit.id)) {
      ctx.strokeStyle = '#ff4d3d';
      ctx.lineWidth = 4;
      ctx.strokeRect(x + 3, y + 3, TILE - 6, TILE - 6);
      ctx.fillStyle = '#ff4d3d';
      ctx.font = 'bold 19px Arial';
      ctx.textAlign = 'right';
      ctx.fillText('⚔', x + TILE - 5, y + 21);
    }
    if (view.healIds && view.healIds.has(unit.id)) {
      ctx.strokeStyle = '#57e389';
      ctx.lineWidth = 4;
      ctx.strokeRect(x + 3, y + 3, TILE - 6, TILE - 6);
      ctx.fillStyle = '#57e389';
      ctx.font = 'bold 22px Arial';
      ctx.textAlign = 'right';
      ctx.fillText('+', x + TILE - 6, y + 22);
    }
  }

  // Hover + keyboard cursor.
  if (view.hover) {
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 3;
    ctx.strokeRect(view.hover.col * TILE + 1.5, view.hover.row * TILE + 1.5, TILE - 3, TILE - 3);
  }
  if (view.cursor) {
    ctx.strokeStyle = '#ffd98a';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 5]);
    ctx.strokeRect(view.cursor.col * TILE + 5, view.cursor.row * TILE + 5, TILE - 10, TILE - 10);
    ctx.setLineDash([]);
  }

  // Units, back row first so overlaps read correctly.
  const sorted = [...state.units].filter((u) => u.alive).sort((a, b) => a.row - b.row);
  for (const unit of sorted) {
    const pos = view.positions.get(unit.id);
    const px = pos ? pos.x : unit.col * TILE;
    const py = pos ? pos.y : unit.row * TILE;
    drawUnit(ctx, unit, px, py, time, unit.id === view.currentId);
  }

  // Projectiles (arrows, bolts, fireballs).
  for (const p of view.projectiles) {
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = p.radius > 6 ? 18 : 6;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    if (p.trail) {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(p.x - p.vx * 0.09, p.y - p.vy * 0.09);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
  }

  // Floating combat text.
  for (const f of view.floaters) {
    ctx.font = '900 ' + f.size + 'px Arial';
    ctx.textAlign = 'center';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(10,6,3,0.9)';
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.globalAlpha = 1;
  }

  // Vignette to seat the board in its frame.
  const grad = ctx.createRadialGradient(
    COLS * TILE / 2, ROWS * TILE / 2, ROWS * TILE * 0.42,
    COLS * TILE / 2, ROWS * TILE / 2, COLS * TILE * 0.72,
  );
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, COLS * TILE, ROWS * TILE);
}
