// Mouse + keyboard input: converts screen points to board tiles and buttons.
import { BOARD_X, BOARD_Y, TILE, W, H, getButtons } from "./render.js";
import { COLS, ROWS } from "./maps.js";

export function canvasPoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (W / rect.width),
    y: (event.clientY - rect.top) * (H / rect.height),
  };
}

export function tileFromPoint(point) {
  const x = Math.floor((point.x - BOARD_X) / TILE);
  const y = Math.floor((point.y - BOARD_Y) / TILE);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return { x, y };
}

export function buttonFromPoint(state, point) {
  return getButtons(state).find((b) =>
    point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h) || null;
}

export function attachInput(canvas, handlers) {
  canvas.addEventListener("pointermove", (event) => {
    const point = canvasPoint(canvas, event);
    handlers.onHover(point, tileFromPoint(point));
  });
  canvas.addEventListener("pointerdown", (event) => {
    const point = canvasPoint(canvas, event);
    const button = buttonFromPoint(handlers.getState(), point);
    if (button) { handlers.onButton(button); return; }
    handlers.onTile(tileFromPoint(point), point);
  });
  window.addEventListener("keydown", (event) => {
    const keys = ["Tab", " ", "Enter", "Escape", "q", "Q", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "m", "M"];
    if (keys.includes(event.key)) event.preventDefault();
    handlers.onKey(event.key);
  });
}
