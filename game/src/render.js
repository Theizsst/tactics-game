// Canvas rendering: board, terrain, unit silhouettes, juice and HUD panels.
import { COLS, ROWS, TERRAIN, terrainChar } from "./maps.js";
import { CLASSES } from "./units.js";

export const W = 1280, H = 720;
export const BOARD_X = 24, BOARD_Y = 124, TILE = 74;
export const PANEL_X = 788, PANEL_W = 468;
export const tileCenter = (x, y) => ({ cx: BOARD_X + x * TILE + TILE / 2, cy: BOARD_Y + y * TILE + TILE / 2 });

const INK = "#eafcff", MUTED = "#a5d8e6", GOLD = "#fde68a", CORAL = "#fb7185", CYAN = "#22d3ee";

export function getButtons(state) {
  if (state.screen === "title") return [
    { id: "start", label: "▶  START  —  Map 1: Coral Gate", x: 390, y: 548, w: 500, h: 54, primary: true },
    { id: "demo", label: "Watch Demo (AI vs AI)", x: 390, y: 614, w: 500, h: 42 },
  ];
  if (state.screen === "victory" || state.screen === "defeat") return [
    { id: "next", label: state.screen === "victory" ? (state.mapIndex >= 2 ? "▶  PLAY AGAIN" : "▶  NEXT MAP") : "▶  TRY AGAIN", x: 440, y: 520, w: 400, h: 54, primary: true },
    { id: "title", label: "Title Screen", x: 440, y: 586, w: 400, h: 42 },
  ];
  const sel = state.selected;
  return [
    { id: "ability", label: sel ? "✦ " + sel.ability + (sel.cooldown ? " (" + sel.cooldown + ")" : "  [Q]") : "✦ Ability [Q]", x: PANEL_X + 16, y: 584, w: 212, h: 44, disabled: !sel || sel.acted || sel.cooldown > 0 || state.phase !== "player" },
    { id: "wait", label: "Wait  [Space]", x: PANEL_X + 240, y: 584, w: 212, h: 44, disabled: !sel || sel.acted || state.phase !== "player" },
    { id: "undo", label: "↩ Undo Move", x: PANEL_X + 16, y: 636, w: 212, h: 40, disabled: !state.undo || state.phase !== "player" },
    { id: "end", label: state.demo ? "■ Stop Demo" : "END TURN  ⏎", x: PANEL_X + 240, y: 636, w: 212, h: 40, primary: true, disabled: state.phase !== "player" && !state.demo },
  ];
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(ctx, x, y, w, h, fill) {
  rr(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill || "rgba(6,38,54,.88)"; ctx.fill();
  ctx.strokeStyle = "rgba(153,246,228,.28)"; ctx.lineWidth = 1.5; ctx.stroke();
}
function text(ctx, str, x, y, size, color, align, weight, font) {
  ctx.fillStyle = color || INK;
  ctx.font = (weight || 700) + " " + size + "px " + (font || "Georgia, serif");
  ctx.textAlign = align || "left"; ctx.textBaseline = "middle";
  ctx.fillText(str, x, y);
}
function wrap(ctx, str, x, y, maxW, size, color, lineH) {
  ctx.font = "600 " + size + "px Georgia, serif";
  const words = String(str).split(" ");
  let line = "", yy = y;
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      text(ctx, line, x, yy, size, color, "left", 600); line = word; yy += lineH;
    } else line = test;
  }
  if (line) text(ctx, line, x, yy, size, color, "left", 600);
  return yy + lineH;
}
function seeded(n) { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }

function drawBackdrop(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#0a3d57"); g.addColorStop(0.55, "#06283a"); g.addColorStop(1, "#031623");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // god rays
  ctx.save(); ctx.globalAlpha = 0.10; ctx.fillStyle = "#a5f3fc";
  for (let i = 0; i < 5; i++) {
    const x = 120 + i * 260 + Math.sin(t / 2600 + i) * 18;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 90, 0); ctx.lineTo(x + 230, H); ctx.lineTo(x + 40, H); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // drifting plankton / bubbles
  for (let i = 0; i < 70; i++) {
    const x = seeded(i) * W;
    const y = ((seeded(i + 90) * H - t * 0.012 * (0.5 + seeded(i + 7))) % H + H) % H;
    ctx.globalAlpha = 0.12 + seeded(i + 3) * 0.3;
    ctx.fillStyle = i % 9 === 0 ? "#fde68a" : "#bae6fd";
    ctx.beginPath(); ctx.arc(x, y, 1 + seeded(i + 5) * 2.4, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawTerrainTile(ctx, ch, x, y, t) {
  const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
  const checker = (x + y) % 2 === 0;
  const base = { ".": checker ? "#155e6b" : "#124f5e", C: "#175e63", K: "#14532d", V: "#3f2a2a",
    "~": "#0e4a6e", S: "#155e63", R: "#334155", D: "#082f49" }[ch] || "#155e6b";
  ctx.fillStyle = base; ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
  // sand speckle
  ctx.fillStyle = "rgba(254,243,199,.20)";
  for (let i = 0; i < 4; i++) ctx.fillRect(px + 8 + seeded(x * 31 + y * 7 + i) * 56, py + 8 + seeded(y * 17 + x + i * 3) * 56, 3, 2);
  const { cx, cy } = tileCenter(x, y);
  if (ch === "C") { // coral branches
    ctx.strokeStyle = "#fb7185"; ctx.lineWidth = 5; ctx.lineCap = "round";
    for (const [dx, dy, ex, ey] of [[-14, 16, -20, -8], [0, 18, 0, -18], [14, 16, 22, -6], [0, -4, -14, -16], [0, -6, 15, -18]]) {
      ctx.beginPath(); ctx.moveTo(cx + dx, cy + dy); ctx.lineTo(cx + ex, cy + ey); ctx.stroke();
      ctx.fillStyle = "#fda4af"; ctx.beginPath(); ctx.arc(cx + ex, cy + ey, 4, 0, 7); ctx.fill();
    }
    text(ctx, "COVER", cx, py + TILE - 10, 10, "#fecdd3", "center", 800, "Arial, sans-serif");
  } else if (ch === "K") { // kelp fronds
    ctx.strokeStyle = "#4ade80"; ctx.lineWidth = 5; ctx.lineCap = "round";
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(cx + i * 15, py + TILE - 6);
      ctx.quadraticCurveTo(cx + i * 15 + Math.sin(t / 700 + i + x) * 7, cy, cx + i * 15 + Math.sin(t / 600 + i) * 10, py + 10);
      ctx.stroke();
    }
    text(ctx, "KELP", cx, py + TILE - 10, 10, "#bbf7d0", "center", 800, "Arial, sans-serif");
  } else if (ch === "V") { // vent plume
    ctx.fillStyle = "#292524"; ctx.beginPath();
    ctx.moveTo(cx - 20, py + TILE - 6); ctx.lineTo(cx - 7, cy + 6); ctx.lineTo(cx + 8, cy + 6); ctx.lineTo(cx + 21, py + TILE - 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(251,146,60,.85)";
    for (let i = 0; i < 5; i++) {
      const yy = cy + 4 - ((t / 9 + i * 13) % 44);
      ctx.globalAlpha = 0.35 + 0.5 * (1 - (cy + 4 - yy) / 44);
      ctx.beginPath(); ctx.arc(cx + Math.sin(t / 300 + i * 2) * 5, yy, 4 + i, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    text(ctx, "VENT 5", cx, py + TILE - 10, 10, "#fed7aa", "center", 800, "Arial, sans-serif");
  } else if (ch === "~") { // current arrows
    ctx.strokeStyle = "rgba(125,211,252,.9)"; ctx.lineWidth = 4; ctx.lineCap = "round";
    const off = (t / 28) % 22;
    for (const yy of [cy - 14, cy + 8]) {
      ctx.beginPath(); ctx.moveTo(px + 12 + off - 11, yy); ctx.lineTo(px + 34 + off - 11, yy);
      ctx.lineTo(px + 27 + off - 11, yy - 6); ctx.moveTo(px + 34 + off - 11, yy); ctx.lineTo(px + 27 + off - 11, yy + 6); ctx.stroke();
    }
    text(ctx, "CURRENT →", cx, py + TILE - 10, 10, "#bae6fd", "center", 800, "Arial, sans-serif");
  } else if (ch === "S") { // shrine ring
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy - 2, 19 + Math.sin(t / 500) * 2, 0, 7); ctx.stroke();
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(cx, cy - 2, 6, 0, 7); ctx.fill();
    text(ctx, "SHRINE +6", cx, py + TILE - 10, 10, "#fef3c7", "center", 800, "Arial, sans-serif");
  } else if (ch === "R") {
    ctx.fillStyle = "#475569"; ctx.beginPath();
    ctx.moveTo(px + 8, py + TILE - 8); ctx.lineTo(px + 20, py + 22); ctx.lineTo(px + 42, py + 10);
    ctx.lineTo(px + TILE - 10, py + 30); ctx.lineTo(px + TILE - 8, py + TILE - 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.beginPath();
    ctx.moveTo(px + 20, py + 22); ctx.lineTo(px + 42, py + 10); ctx.lineTo(px + 46, py + 34); ctx.lineTo(px + 28, py + 40); ctx.closePath(); ctx.fill();
  } else if (ch === "D") {
    ctx.fillStyle = "#041e33"; ctx.fillRect(px + 5, py + 5, TILE - 10, TILE - 10);
    ctx.strokeStyle = "rgba(56,189,248,.5)"; ctx.lineWidth = 2; ctx.strokeRect(px + 5, py + 5, TILE - 10, TILE - 10);
    text(ctx, "DEEP", cx, cy, 11, "#7dd3fc", "center", 800, "Arial, sans-serif");
  }
  ctx.strokeStyle = "rgba(186,230,253,.20)"; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// Distinct silhouettes per class: turtle shell, seahorse curl, octopus dome,
// crab claws, shark fin, urchin spikes, eel ribbon, maw jaws.
function drawUnitBody(ctx, unit, cx, cy, scale, t) {
  const dir = unit.side === "reef" ? 1 : -1;
  const bob = Math.sin(t / 520 + unit.bobSeed) * 2.5;
  cy += bob;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(dir * scale, scale);
  ctx.fillStyle = "rgba(0,0,0,.30)"; ctx.beginPath(); ctx.ellipse(0, 24, 24, 7, 0, 0, 7); ctx.fill();
  const flash = unit.flash > 0;
  const body = flash ? "#ffffff" : unit.color, dark = flash ? "#fecdd3" : unit.dark;
  if (unit.classKey === "bastion") {
    ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(-2, 2, 27, 20, 0, 0, 7); ctx.fill();
    ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(-3, -2, 23, 16, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = dark; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(-3, -2, 12, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-20, -8); ctx.lineTo(14, 6); ctx.moveTo(-18, 8); ctx.lineTo(12, -12); ctx.stroke();
    ctx.fillStyle = "#99f6e4"; ctx.beginPath(); ctx.arc(24, -4, 8, 0, 7); ctx.fill(); // head
    ctx.fillStyle = "#134e4a"; ctx.beginPath(); ctx.arc(27, -6, 2, 0, 7); ctx.fill();
    ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(12, 16, 10, 5, 0.6, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-18, 16, 10, 5, -0.6, 0, 7); ctx.fill();
    ctx.fillStyle = unit.accent; ctx.fillRect(-4, -24, 3, 10); // banner pole
    ctx.beginPath(); ctx.moveTo(-1, -24); ctx.lineTo(13, -20); ctx.lineTo(-1, -15); ctx.closePath(); ctx.fill();
  } else if (unit.classKey === "pike") {
    ctx.strokeStyle = body; ctx.lineWidth = 11; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-6, 20); ctx.quadraticCurveTo(-20, 8, -8, -4); ctx.quadraticCurveTo(2, -14, 8, -20); ctx.stroke();
    ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(13, -21, 11, 7, 0.2, 0, 7); ctx.fill(); // snout head
    ctx.fillRect(20, -24, 12, 5);
    ctx.fillStyle = dark; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-10 + i * 5, -8 - i * 4); ctx.lineTo(-18 + i * 5, -16 - i * 4); ctx.lineTo(-4 + i * 5, -13 - i * 4); ctx.closePath(); ctx.fill(); }
    ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 3.5; // lance
    ctx.beginPath(); ctx.moveTo(2, 2); ctx.lineTo(36, -12); ctx.stroke();
    ctx.fillStyle = "#f8fafc"; ctx.beginPath(); ctx.moveTo(36, -12); ctx.lineTo(27, -13); ctx.lineTo(31, -5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#451a03"; ctx.beginPath(); ctx.arc(14, -23, 2.2, 0, 7); ctx.fill();
    ctx.strokeStyle = body; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(-12, 18, 8, 0.4, 4.6); ctx.stroke(); // curled tail
  } else if (unit.classKey === "mira") {
    ctx.strokeStyle = dark; ctx.lineWidth = 7; ctx.lineCap = "round";
    for (let i = 0; i < 5; i++) {
      const x0 = -16 + i * 8;
      ctx.beginPath(); ctx.moveTo(x0, 8);
      ctx.quadraticCurveTo(x0 + Math.sin(t / 380 + i * 1.4) * 7, 20, x0 + Math.sin(t / 300 + i) * 10, 27); ctx.stroke();
    }
    ctx.fillStyle = body; ctx.beginPath(); ctx.arc(0, -4, 19, Math.PI, 0); ctx.quadraticCurveTo(19, 12, 0, 12); ctx.quadraticCurveTo(-19, 12, -19, -4); ctx.fill();
    ctx.fillStyle = unit.accent; ctx.beginPath(); ctx.arc(-8, -16, 4, 0, 7); ctx.arc(7, -20, 3, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(-7, -2, 5.5, 0, 7); ctx.arc(8, -2, 5.5, 0, 7); ctx.fill();
    ctx.fillStyle = "#3b0764"; ctx.beginPath(); ctx.arc(-6, -2, 2.6, 0, 7); ctx.arc(9, -2, 2.6, 0, 7); ctx.fill();
    ctx.strokeStyle = "#3b0764"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(1, 5, 5, 0.15, Math.PI - 0.15); ctx.stroke();
    ctx.fillStyle = "#e9d5ff"; ctx.beginPath(); ctx.arc(24, 10, 7, 0, 7); ctx.fill(); // ink orb
    ctx.fillStyle = "#7e22ce"; ctx.beginPath(); ctx.arc(24, 10, 3.5, 0, 7); ctx.fill();
  } else if (unit.classKey === "clamp") {
    ctx.strokeStyle = dark; ctx.lineWidth = 5; ctx.lineCap = "round";
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(s * 14, 8 + i * 3); ctx.lineTo(s * (26 + i * 3), 18 + i * 4); ctx.stroke();
    }
    ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(0, 2, 22, 15, 0, 0, 7); ctx.fill();
    ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(0, -3, 15, 8, 0, 0, 7); ctx.fill();
    for (const s of [-1, 1]) { // big claws
      ctx.fillStyle = body; ctx.beginPath(); ctx.arc(s * 25, -12, 11, 0, 7); ctx.fill();
      ctx.fillStyle = "#06283a"; ctx.beginPath(); ctx.moveTo(s * 25, -12); ctx.lineTo(s * 38, -20); ctx.lineTo(s * 36, -6); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = dark; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-6, -10); ctx.lineTo(-8, -20); ctx.moveTo(6, -10); ctx.lineTo(8, -20); ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(-8, -22, 4.5, 0, 7); ctx.arc(8, -22, 4.5, 0, 7); ctx.fill();
    ctx.fillStyle = "#4c0519"; ctx.beginPath(); ctx.arc(-8, -22, 2, 0, 7); ctx.arc(8, -22, 2, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff7ed"; ctx.beginPath(); ctx.arc(0, -24, 6, 0, 7); ctx.fill(); // pearl
  } else if (unit.classKey === "shark") {
    ctx.fillStyle = body; ctx.beginPath();
    ctx.moveTo(-30, 0); ctx.quadraticCurveTo(-8, -16, 18, -8); ctx.lineTo(34, 0); ctx.lineTo(18, 10);
    ctx.quadraticCurveTo(-8, 16, -30, 0); ctx.fill();
    ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(-28, 0); ctx.lineTo(-42, -16); ctx.lineTo(-38, 0); ctx.lineTo(-42, 16); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-4, -12); ctx.lineTo(4, -27); ctx.lineTo(12, -10); ctx.closePath(); ctx.fill(); // dorsal
    ctx.fillStyle = "#f1f5f9"; ctx.beginPath(); ctx.ellipse(14, 5, 15, 6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff"; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(20 + i * 3, 2); ctx.lineTo(21.5 + i * 3, 8); ctx.lineTo(23 + i * 3, 2); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = "#0f172a"; ctx.beginPath(); ctx.arc(22, -5, 2.6, 0, 7); ctx.fill();
  } else if (unit.classKey === "urchin") {
    ctx.strokeStyle = flash ? "#fff" : "#111827"; ctx.lineWidth = 4; ctx.lineCap = "round";
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * 13, Math.sin(a) * 13);
      ctx.lineTo(Math.cos(a) * 29, Math.sin(a) * 29); ctx.stroke();
    }
    ctx.fillStyle = body; ctx.beginPath(); ctx.arc(0, 0, 17, 0, 7); ctx.fill();
    ctx.fillStyle = unit.accent; ctx.beginPath(); ctx.arc(-6, -4, 3, 0, 7); ctx.arc(7, -4, 3, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(-6, -4, 1.4, 0, 7); ctx.arc(7, -4, 1.4, 0, 7); ctx.fill();
    ctx.strokeStyle = unit.accent; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 7, 6, Math.PI + 0.3, -0.3); ctx.stroke();
  } else if (unit.classKey === "eel") {
    ctx.strokeStyle = body; ctx.lineWidth = 10; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-34, 14);
    ctx.quadraticCurveTo(-16, -8 + Math.sin(t / 300) * 4, 2, 4);
    ctx.quadraticCurveTo(16, 12, 26, -6); ctx.stroke();
    ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(28, -8, 10, 6, -0.4, 0, 7); ctx.fill();
    ctx.strokeStyle = "#fef08a"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(8, -14); ctx.lineTo(2, -4); ctx.lineTo(9, -4); ctx.lineTo(3, 6); ctx.stroke(); // spark
    ctx.fillStyle = "#083344"; ctx.beginPath(); ctx.arc(31, -10, 2.2, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff"; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(30 + i * 3, -4); ctx.lineTo(31.5 + i * 3, 1); ctx.lineTo(33 + i * 3, -4); ctx.closePath(); ctx.fill(); }
  } else if (unit.classKey === "maw") {
    ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(-4, 0, 34, 25, 0, 0, 7); ctx.fill();
    ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(-2, -4, 30, 20, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#450a0a"; ctx.beginPath(); ctx.ellipse(20, 4, 17, 13, 0, 0, 7); ctx.fill(); // mouth
    ctx.fillStyle = "#fff";
    for (let i = 0; i < 6; i++) { const a = -1.1 + i * 0.44; ctx.beginPath(); const tx = 20 + Math.cos(a) * 15, ty = 4 + Math.sin(a) * 11; ctx.moveTo(tx - 3, ty); ctx.lineTo(tx, ty + (ty < 4 ? 8 : -8)); ctx.lineTo(tx + 3, ty); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = unit.accent; ctx.beginPath(); ctx.arc(6, -17, 5, 0, 7); ctx.fill();
    ctx.fillStyle = "#451a03"; ctx.beginPath(); ctx.arc(7, -17, 2.4, 0, 7); ctx.fill();
    ctx.strokeStyle = unit.accent; ctx.lineWidth = 3; // wreck crown
    ctx.beginPath(); ctx.moveTo(-18, -22); ctx.lineTo(-14, -33); ctx.lineTo(-6, -24); ctx.lineTo(0, -35); ctx.lineTo(6, -23); ctx.stroke();
    ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(-32, 0); ctx.lineTo(-46, -14); ctx.lineTo(-42, 2); ctx.lineTo(-46, 16); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawUnit(ctx, state, unit, t) {
  if (!unit.alive) return;
  const { cx, cy } = tileCenter(unit.px, unit.py);
  const isSel = state.selected && state.selected.id === unit.id;
  const isTarget = state.targets.some((u) => u.id === unit.id);
  const isHover = state.hoverUnit && state.hoverUnit.id === unit.id;
  // side ring: teal reef, coral silt. Ring only, board stays readable.
  ctx.lineWidth = isSel || isHover ? 4 : 3;
  ctx.strokeStyle = isSel ? GOLD : unit.side === "reef" ? "#2dd4bf" : CORAL;
  ctx.beginPath(); ctx.ellipse(cx, cy + 25, 27, 9, 0, 0, 7); ctx.stroke();
  if (isTarget) {
    ctx.strokeStyle = "#fda4af"; ctx.lineWidth = 3;
    const px = BOARD_X + unit.x * TILE, py = BOARD_Y + unit.y * TILE;
    for (const [x, y, dx, dy] of [[px + 4, py + 4, 1, 1], [px + TILE - 4, py + 4, -1, 1], [px + 4, py + TILE - 4, 1, -1], [px + TILE - 4, py + TILE - 4, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(x + dx * 14, y); ctx.lineTo(x, y); ctx.lineTo(x, y + dy * 14); ctx.stroke();
    }
  }
  ctx.save();
  if (unit.acted && unit.side === "reef" && state.phase === "player") ctx.globalAlpha = 0.55;
  drawUnitBody(ctx, unit, cx, cy - 2, unit.classKey === "maw" ? 1.12 : 0.92, t);
  ctx.restore();
  // name + HP bar (measured, never wider than the tile)
  const label = unit.name;
  ctx.font = "800 11px Arial, sans-serif";
  const w = Math.min(TILE - 4, ctx.measureText(label).width + 12);
  rr(ctx, cx - w / 2, BOARD_Y + unit.y * TILE + 3, w, 15, 7);
  ctx.fillStyle = "rgba(3,20,32,.82)"; ctx.fill();
  text(ctx, label, cx, BOARD_Y + unit.y * TILE + 11, 11, unit.side === "reef" ? "#99f6e4" : "#fecdd3", "center", 800, "Arial, sans-serif");
  const bw = 52, bx = cx - bw / 2, by = BOARD_Y + unit.y * TILE + TILE - 9;
  rr(ctx, bx, by, bw, 7, 3); ctx.fillStyle = "rgba(0,0,0,.65)"; ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  rr(ctx, bx + 1, by + 1, (bw - 2) * frac, 5, 2);
  ctx.fillStyle = frac > 0.5 ? "#4ade80" : frac > 0.25 ? "#facc15" : "#f87171"; ctx.fill();
  text(ctx, unit.hp + "", cx + bw / 2 + 9, by + 3, 11, "#fff", "left", 800, "Arial, sans-serif");
  const badges = [];
  if (unit.shield > 0) badges.push("🛡");
  if (unit.blind > 0) badges.push("◉blind");
  if (unit.rooted > 0) badges.push("⚓root");
  if (unit.slowed > 0) badges.push("⚡slow");
  if (badges.length) text(ctx, badges.join(" "), cx, by - 10, 10, GOLD, "center", 800, "Arial, sans-serif");
}

function drawOverlays(ctx, state, t) {
  // move tiles: translucent cyan wash + dot, terrain still visible beneath
  for (const k of state.moveTiles.keys()) {
    const [x, y] = k.split(",").map(Number);
    const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
    ctx.fillStyle = "rgba(34,211,238,.30)"; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = "rgba(165,243,252,.85)"; ctx.lineWidth = 2; ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    ctx.fillStyle = "rgba(236,254,255,.9)"; ctx.beginPath();
    ctx.arc(px + TILE / 2, py + TILE / 2, 4 + Math.sin(t / 240 + x + y) * 1.2, 0, 7); ctx.fill();
  }
  // attack range: coral outline ring only, never a filled wash over the board
  for (const tile of state.attackTiles) {
    const px = BOARD_X + tile.x * TILE, py = BOARD_Y + tile.y * TILE;
    ctx.strokeStyle = "rgba(251,113,133,.75)"; ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 5]); ctx.strokeRect(px + 5, py + 5, TILE - 10, TILE - 10); ctx.setLineDash([]);
  }
  // ability area
  for (const tile of state.abilityTiles) {
    const px = BOARD_X + tile.x * TILE, py = BOARD_Y + tile.y * TILE;
    ctx.fillStyle = "rgba(192,132,252,.28)"; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = "rgba(233,213,255,.9)"; ctx.lineWidth = 2; ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
  }
  // Maw telegraph
  if (state.telegraph) {
    for (const tile of state.telegraph) {
      const px = BOARD_X + tile.x * TILE, py = BOARD_Y + tile.y * TILE;
      ctx.fillStyle = "rgba(239,68,68,.34)"; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      text(ctx, "!", px + TILE / 2, py + TILE / 2, 26, "#fecaca", "center", 900, "Arial, sans-serif");
    }
  }
  // hover path dots
  if (state.hoverPath && state.hoverPath.length) {
    ctx.fillStyle = "#fef08a";
    for (const step of state.hoverPath) {
      const { cx, cy } = tileCenter(step.x, step.y);
      ctx.beginPath(); ctx.arc(cx, cy, 6, 0, 7); ctx.fill();
      ctx.strokeStyle = "#713f12"; ctx.lineWidth = 2; ctx.stroke();
    }
  }
  if (state.hoverTile) {
    const px = BOARD_X + state.hoverTile.x * TILE, py = BOARD_Y + state.hoverTile.y * TILE;
    ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 2.5; ctx.strokeRect(px + 1, py + 1, TILE - 2, TILE - 2);
  }
  if (state.cursorTile) {
    const px = BOARD_X + state.cursorTile.x * TILE, py = BOARD_Y + state.cursorTile.y * TILE;
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.setLineDash([4, 4]);
    ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4); ctx.setLineDash([]);
  }
}

function drawEffects(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const ring of state.rings) {
    ctx.globalAlpha = Math.max(0, ring.life / ring.maxLife) * 0.9;
    ctx.strokeStyle = ring.color; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(ring.x, ring.y, ring.r, 0, 7); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.min(1, f.life / 30);
    ctx.font = "900 " + f.size + "px Arial, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineWidth = 5; ctx.strokeStyle = "rgba(3,20,32,.9)";
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function drawTopBar(ctx, state) {
  panel(ctx, 16, 12, W - 32, 100, "rgba(4,32,48,.92)");
  text(ctx, "GLASSREEF TACTICS", 36, 42, 30, "#ecfeff", "left", 900);
  text(ctx, state.map.title + "  ·  " + state.map.objective, 36, 76, 16, MUTED, "left", 600);
  // turn order strip: fastest first, side-coloured chips with HP
  text(ctx, "TURN ORDER →", 430, 34, 13, GOLD, "left", 800, "Arial, sans-serif");
  const order = state.order;
  order.forEach((unit, i) => {
    const cx = 448 + i * 62, cy = 74;
    const active = (state.selected && state.selected.id === unit.id) || (state.acting && state.acting.id === unit.id);
    ctx.beginPath(); ctx.arc(cx, cy, active ? 25 : 21, 0, 7);
    ctx.fillStyle = unit.side === "reef" ? "rgba(45,212,191,.25)" : "rgba(251,113,133,.25)"; ctx.fill();
    ctx.lineWidth = active ? 4 : 2.5;
    ctx.strokeStyle = active ? GOLD : unit.side === "reef" ? "#2dd4bf" : CORAL; ctx.stroke();
    if (unit.acted) ctx.globalAlpha = 0.45;
    drawUnitBody(ctx, unit, cx, cy + 2, 0.52, 0);
    ctx.globalAlpha = 1;
    text(ctx, unit.hp + "", cx, cy + 27, 11, "#fff", "center", 800, "Arial, sans-serif");
    if (i < order.length - 1) text(ctx, "›", cx + 31, cy, 18, MUTED, "center", 800, "Arial, sans-serif");
  });
  const reefAlive = state.units.filter((u) => u.alive && u.side === "reef").length;
  const siltAlive = state.units.filter((u) => u.alive && u.side === "silt").length;
  text(ctx, "ROUND " + state.round, W - 36, 40, 24, GOLD, "right", 900, "Arial, sans-serif");
  text(ctx, state.phase === "player" ? "● YOUR TURN" : state.phase === "enemy" ? "● SILT TURN" : "● " + state.phase.toUpperCase(),
    W - 36, 68, 15, state.phase === "player" ? "#4ade80" : CORAL, "right", 800, "Arial, sans-serif");
  text(ctx, "Reef " + reefAlive + "  vs  Silt " + siltAlive, W - 36, 92, 14, MUTED, "right", 700, "Arial, sans-serif");
}

function statChip(ctx, x, y, label, value, color) {
  rr(ctx, x, y, 100, 44, 10); ctx.fillStyle = "rgba(255,255,255,.07)"; ctx.fill();
  ctx.strokeStyle = "rgba(153,246,228,.22)"; ctx.lineWidth = 1; ctx.stroke();
  text(ctx, label, x + 50, y + 13, 11, MUTED, "center", 800, "Arial, sans-serif");
  text(ctx, value, x + 50, y + 31, 19, color || "#fff", "center", 900, "Arial, sans-serif");
}

function drawSidePanel(ctx, state) {
  panel(ctx, PANEL_X, BOARD_Y, PANEL_W, 452);
  const x = PANEL_X + 18;
  const f = state.forecast;
  if (f && state.selected && state.hoverUnit) {
    const a = state.selected, d = state.hoverUnit;
    text(ctx, "⚔ DAMAGE FORECAST", x, BOARD_Y + 28, 19, GOLD, "left", 900, "Arial, sans-serif");
    drawUnitBody(ctx, a, x + 42, BOARD_Y + 86, 0.85, 0);
    text(ctx, a.name, x + 42, BOARD_Y + 128, 16, "#99f6e4", "center", 800);
    text(ctx, a.hp + " HP", x + 42, BOARD_Y + 148, 13, MUTED, "center", 700, "Arial, sans-serif");
    text(ctx, "➜", PANEL_X + PANEL_W / 2, BOARD_Y + 84, 30, GOLD, "center", 900, "Arial, sans-serif");
    drawUnitBody(ctx, d, PANEL_X + PANEL_W - 60, BOARD_Y + 86, 0.85, 0);
    text(ctx, d.name, PANEL_X + PANEL_W - 60, BOARD_Y + 128, 16, "#fecdd3", "center", 800);
    text(ctx, d.hp + " HP", PANEL_X + PANEL_W - 60, BOARD_Y + 148, 13, MUTED, "center", 700, "Arial, sans-serif");
    statChip(ctx, x, BOARD_Y + 168, "DAMAGE", f.dmg + (f.lethal ? " ☠" : ""), f.lethal ? "#f87171" : "#fff");
    statChip(ctx, x + 112, BOARD_Y + 168, "HIT CHANCE", f.hit + "%", f.hit >= 80 ? "#4ade80" : f.hit >= 55 ? "#facc15" : "#f87171");
    statChip(ctx, x + 224, BOARD_Y + 168, "CRIT " + f.critChance + "%", f.critDmg + "", "#e9d5ff");
    statChip(ctx, x + 336, BOARD_Y + 168, "COUNTER", f.canCounter ? f.counter + "" : "none", f.canCounter ? CORAL : MUTED);
    let yy = BOARD_Y + 238;
    yy = wrap(ctx, "Ground: " + f.groundName + (f.reasons.length ? " · " + f.reasons.join(" · ") : " · no modifiers"), x, yy, PANEL_W - 36, 15, MUTED, 20);
    if (f.flank) yy = wrap(ctx, "Flanking! An ally holds the far side: +3 dmg, +8% hit.", x, yy + 2, PANEL_W - 36, 15, "#fde68a", 20);
    if (a.classKey === "pike" && a.movedTiles >= 3) yy = wrap(ctx, "Current Charge active: +5 damage from the ride in.", x, yy + 2, PANEL_W - 36, 15, "#fde68a", 20);
    if (f.lethal) yy = wrap(ctx, "☠ Lethal: this strike finishes " + d.name + ".", x, yy + 2, PANEL_W - 36, 16, "#f87171", 20);
    if (yy < BOARD_Y + 282) {
      yy = wrap(ctx, "Combos: blind + coral cover stacks miss chance · pinning a shark stops its rush · shield before the Maw bites.", x, Math.max(yy + 10, BOARD_Y + 292), PANEL_W - 36, 14, "#a5d8e6", 19);
    }
    text(ctx, "Click the enemy again to strike", x, Math.max(BOARD_Y + 356, yy + 14), 16, "#4ade80", "left", 800, "Arial, sans-serif");
  } else if (state.selected) {
    const u = state.selected;
    drawUnitBody(ctx, u, x + 46, BOARD_Y + 66, 1.0, 0);
    text(ctx, u.name, x + 104, BOARD_Y + 44, 27, "#ecfeff", "left", 900);
    text(ctx, u.kind + (u.side === "reef" ? " · Reef Guardian" : " · Silt Invader"), x + 104, BOARD_Y + 72, 15, MUTED, "left", 600);
    // HP bar
    rr(ctx, x + 104, BOARD_Y + 86, 300, 16, 8); ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fill();
    rr(ctx, x + 105, BOARD_Y + 87, 298 * Math.max(0, u.hp / u.maxHp), 14, 7);
    ctx.fillStyle = u.hp / u.maxHp > 0.4 ? "#4ade80" : "#f87171"; ctx.fill();
    text(ctx, u.hp + " / " + u.maxHp + " HP", x + 254, BOARD_Y + 94, 13, "#06283a", "center", 900, "Arial, sans-serif");
    statChip(ctx, x, BOARD_Y + 122, "ATTACK", u.atk + "");
    statChip(ctx, x + 112, BOARD_Y + 122, "DEFENSE", u.def + "");
    statChip(ctx, x + 224, BOARD_Y + 122, "MOVE", u.move + "", CYAN);
    statChip(ctx, x + 336, BOARD_Y + 122, "RANGE", u.range + "", CORAL);
    text(ctx, "✦ " + u.ability, x, BOARD_Y + 196, 19, "#e9d5ff", "left", 900);
    let yy = wrap(ctx, u.abilityText + (u.cooldown ? "  (ready in " + u.cooldown + " rounds)" : ""), x, BOARD_Y + 222, PANEL_W - 36, 15, MUTED, 20);
    yy = wrap(ctx, u.blurb, x, yy + 4, PANEL_W - 36, 15, "#cbd5e1", 20);
    const status = [];
    if (u.shield > 0) status.push("Shielded -4 dmg");
    if (u.blind > 0) status.push("Blinded -30% hit");
    if (u.rooted > 0) status.push("Rooted: cannot move");
    if (u.slowed > 0) status.push("Shocked: -2 move");
    if (status.length) text(ctx, status.join(" · "), x, yy + 8, 15, GOLD, "left", 800, "Arial, sans-serif");
    text(ctx, state.abilityMode ? "Choose a violet tile for " + u.ability : "Cyan = move · coral dashes = attack range",
      x, BOARD_Y + 356, 15, state.abilityMode ? "#e9d5ff" : "#99f6e4", "left", 800, "Arial, sans-serif");
  } else {
    text(ctx, "CHOOSE A GUARDIAN", x, BOARD_Y + 30, 20, GOLD, "left", 900, "Arial, sans-serif");
    let yy = BOARD_Y + 62;
    for (const u of state.units.filter((v) => v.side === "reef")) {
      ctx.globalAlpha = u.alive ? 1 : 0.35;
      drawUnitBody(ctx, u, x + 30, yy + 16, 0.62, 0);
      text(ctx, u.name + " — " + u.kind, x + 68, yy + 6, 16, u.acted ? MUTED : "#ecfeff", "left", 800);
      text(ctx, u.alive ? ("HP " + u.hp + "/" + u.maxHp + " · ATK " + u.atk + " · MOV " + u.move + " · RNG " + u.range + (u.acted ? " · done" : "")) : "fallen",
        x + 68, yy + 28, 13, MUTED, "left", 600, "Arial, sans-serif");
      ctx.globalAlpha = 1;
      yy += 54;
    }
    wrap(ctx, "Click a guardian (or press Tab). Cyan tiles are moves, coral dashes are attack range. Hover an enemy for the damage forecast.", x, yy + 8, PANEL_W - 36, 15, MUTED, 20);
  }
  // battle log
  const logY = BOARD_Y + 384;
  ctx.strokeStyle = "rgba(153,246,228,.22)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x, logY - 14); ctx.lineTo(PANEL_X + PANEL_W - 18, logY - 14); ctx.stroke();
  text(ctx, "BATTLE LOG", x, logY, 12, GOLD, "left", 800, "Arial, sans-serif");
  state.log.slice(-3).forEach((line, i) => {
    text(ctx, "• " + line, x, logY + 22 + i * 19, 14, i === 2 ? INK : MUTED, "left", 600, "Arial, sans-serif");
  });
}

function drawButtons(ctx, state) {
  for (const b of getButtons(state)) {
    rr(ctx, b.x, b.y, b.w, b.h, 12);
    ctx.fillStyle = b.disabled ? "rgba(51,65,85,.55)" : b.primary ? "#0d9488" : "rgba(8,47,73,.92)";
    ctx.fill();
    ctx.strokeStyle = b.primary && !b.disabled ? GOLD : "rgba(153,246,228,.4)";
    ctx.lineWidth = b.primary ? 2.5 : 1.5; ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, b.h > 48 ? 20 : 16,
      b.disabled ? "#94a3b8" : "#ffffff", "center", 900, "Arial, sans-serif");
  }
}

function drawTitle(ctx, state, t) {
  // living reef backdrop: board ghost + heroes parade
  for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) {
    ctx.globalAlpha = 0.35;
    drawTerrainTile(ctx, state.map.rows[y][x], x, y, t);
  }
  ctx.globalAlpha = 1;
  panel(ctx, 240, 54, 800, 612, "rgba(4,30,46,.90)");
  text(ctx, "GLASSREEF", W / 2, 128, 74, "#ecfeff", "center", 900);
  text(ctx, "T A C T I C S", W / 2, 182, 34, GOLD, "center", 900, "Arial, sans-serif");
  text(ctx, "Hold the living reef. Four guardians, three maps, one hungry Maw.", W / 2, 222, 19, MUTED, "center", 600);
  const heroes = ["bastion", "pike", "mira", "clamp"];
  heroes.forEach((k, i) => {
    const cx = 392 + i * 166, cy = 316;
    const fake = { classKey: k, side: "reef", color: CLASSES[k].color, dark: CLASSES[k].dark, accent: CLASSES[k].accent, flash: 0, bobSeed: i * 2 };
    ctx.beginPath(); ctx.arc(cx, cy, 56, 0, 7);
    ctx.fillStyle = "rgba(45,212,191,.14)"; ctx.fill();
    ctx.strokeStyle = "#2dd4bf"; ctx.lineWidth = 2.5; ctx.stroke();
    drawUnitBody(ctx, fake, cx, cy, 1.15, t);
    text(ctx, CLASSES[k].name, cx, cy + 78, 19, "#ecfeff", "center", 900);
    text(ctx, CLASSES[k].kind, cx, cy + 100, 13, MUTED, "center", 600, "Arial, sans-serif");
    text(ctx, "✦ " + CLASSES[k].ability, cx, cy + 120, 13, "#e9d5ff", "center", 700, "Arial, sans-serif");
  });
  text(ctx, "Coral = cover (-25% to be hit) · Kelp hides · Vents burn · Currents shove · Shrines heal", W / 2, 492, 16, "#99f6e4", "center", 700, "Arial, sans-serif");
  text(ctx, "Mouse: click guardian → cyan move → coral enemy    Keys: Tab select · Q ability · Space wait · Enter end turn", W / 2, 518, 14, MUTED, "center", 600, "Arial, sans-serif");
  drawButtons(ctx, state);
}

function drawEndScreen(ctx, state, t) {
  ctx.fillStyle = "rgba(2,16,26,.72)"; ctx.fillRect(0, 0, W, H);
  panel(ctx, 320, 120, 640, 500, "rgba(4,30,46,.97)");
  const win = state.screen === "victory";
  text(ctx, win ? "🏆 REEF HELD!" : "🌊 THE SILT PREVAILS", W / 2, 196, 46, win ? GOLD : CORAL, "center", 900);
  text(ctx, win ? state.map.title + " cleared in " + state.round + " rounds" : "Your guardians drift into the dark…",
    W / 2, 242, 19, MUTED, "center", 600);
  const survivors = state.units.filter((u) => u.side === "reef");
  survivors.forEach((u, i) => {
    const cx = 500 + i * 96, cy = 330;
    ctx.globalAlpha = u.alive ? 1 : 0.3;
    drawUnitBody(ctx, u, cx, cy, 0.95, t);
    ctx.globalAlpha = 1;
    text(ctx, u.name, cx, cy + 52, 15, "#ecfeff", "center", 800);
    text(ctx, u.alive ? u.hp + " HP" : "fallen", cx, cy + 72, 13, u.alive ? "#4ade80" : CORAL, "center", 700, "Arial, sans-serif");
  });
  text(ctx, "Damage dealt " + state.stats.dealt + " · taken " + state.stats.taken + " · crits " + state.stats.crits + " · misses forced " + state.stats.forcedMisses,
    W / 2, 452, 17, INK, "center", 700, "Arial, sans-serif");
  text(ctx, win && state.mapIndex < 2 ? "The current carries you deeper…" : win ? "The Maw is silent. The reef glows on." : "Use coral cover, flank, and blind the big ones.",
    W / 2, 484, 16, MUTED, "center", 600);
  drawButtons(ctx, state);
}

export function drawGame(ctx, state, t) {
  drawBackdrop(ctx, t);
  if (state.screen === "title") { drawTitle(ctx, state, t); drawEffects(ctx, state); return; }
  ctx.save();
  if (state.shake > 0) {
    const s = state.shake;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  // board frame
  rr(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 16);
  ctx.fillStyle = "rgba(4,32,48,.9)"; ctx.fill();
  ctx.strokeStyle = "rgba(153,246,228,.35)"; ctx.lineWidth = 2; ctx.stroke();
  for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) drawTerrainTile(ctx, terrainChar(state.map, x, y), x, y, t);
  drawOverlays(ctx, state, t);
  const sorted = state.units.filter((u) => u.alive).slice().sort((a, b) => a.py - b.py);
  for (const unit of sorted) drawUnit(ctx, state, unit, t);
  drawEffects(ctx, state);
  ctx.restore();
  drawTopBar(ctx, state);
  if (state.screen === "battle") {
    drawSidePanel(ctx, state);
    drawButtons(ctx, state);
  }
  // bottom hint bar under the board
  panel(ctx, BOARD_X - 8, BOARD_Y + ROWS * TILE + 14, COLS * TILE + 16, 46, "rgba(4,32,48,.9)");
  const hint = state.banner || state.hint || "Click a guardian to begin.";
  text(ctx, hint, BOARD_X + 12, BOARD_Y + ROWS * TILE + 37, 17, state.banner ? GOLD : INK, "left", 800, "Arial, sans-serif");
  const terrain = state.hoverTerrain;
  ctx.font = "800 17px Arial, sans-serif";
  const hintW = ctx.measureText(hint).width;
  if (terrain && hintW < 430) text(ctx, terrain.name + ": " + terrain.note, BOARD_X + COLS * TILE - 4, BOARD_Y + ROWS * TILE + 37, 14, MUTED, "right", 600, "Arial, sans-serif");
  if (state.screen === "victory" || state.screen === "defeat") drawEndScreen(ctx, state, t);
}
