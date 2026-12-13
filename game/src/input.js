// Mouse and keyboard input, translated into tile events for main.js.
// Mouse: hover previews, click confirms. Keyboard: arrows/WASD move the
// cursor, Enter/Space confirm, Esc undoes a move, E waits, H/M/R and
// 1/2/3 drive help, sound, restart and map choice.

import { COLS, ROWS, TILE } from './config.js';

export function tileFromEvent(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const col = Math.floor(((event.clientX - rect.left) * scaleX) / TILE);
  const row = Math.floor(((event.clientY - rect.top) * scaleY) / TILE);
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return null;
  return { col, row };
}

export function attachInput(canvas, handlers) {
  canvas.addEventListener('mousemove', (event) => {
    handlers.onHover(tileFromEvent(canvas, event));
  });
  canvas.addEventListener('mouseleave', () => handlers.onHover(null));
  canvas.addEventListener('click', (event) => {
    const tile = tileFromEvent(canvas, event);
    if (tile) handlers.onTile(tile.col, tile.row);
  });

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    const cursor = handlers.getCursor();
    const moves = {
      arrowleft: [-1, 0], a: [-1, 0],
      arrowright: [1, 0], d: [1, 0],
      arrowup: [0, -1], w: [0, -1],
      arrowdown: [0, 1], s: [0, 1],
    };
    if (moves[key]) {
      event.preventDefault();
      const [dc, dr] = moves[key];
      handlers.onCursor(
        Math.max(0, Math.min(COLS - 1, cursor.col + dc)),
        Math.max(0, Math.min(ROWS - 1, cursor.row + dr)),
      );
    } else if (key === 'enter' || key === ' ') {
      event.preventDefault();
      handlers.onTile(cursor.col, cursor.row);
    } else if (key === 'escape') {
      handlers.onUndo();
    } else if (key === 'e') {
      handlers.onWait();
    } else if (key === 'h') {
      handlers.onHelp();
    } else if (key === 'm') {
      handlers.onSound();
    } else if (key === 'r') {
      handlers.onRestart();
    } else if (key === '1' || key === '2' || key === '3') {
      handlers.onMap(Number(key) - 1);
    }
  });
}
