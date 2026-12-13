// Glassreef Tactics boot + turn engine: player phase, enemy AI, demo and shot scenes.
import { MAPS, terrainAt, terrainChar } from "./maps.js";
import { makeUnit, resetUnitIds } from "./units.js";
import { reachableTiles, pathTo, attackTiles, forecast, resolveAttack,
  abilityTargets, chooseAiAction, turnOrder, unitAt, dist, key } from "./battle.js";
import { drawGame, tileCenter } from "./render.js";
import { attachInput } from "./input.js";
import { sfx, setMuted, isMuted } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
document.getElementById("fallback").style.display = "none";

let seed = 20261214;
function rng() {
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const state = {
  screen: "title", mapIndex: 0, map: MAPS[0], units: [], round: 1, phase: "player",
  selected: null, acting: null, order: [], targets: [], hoverUnit: null, hoverTile: null,
  hoverPath: null, hoverTerrain: null, cursorTile: null, moveTiles: new Map(),
  attackTiles: [], abilityTiles: [], abilityMode: false, telegraph: null,
  particles: [], rings: [], floaters: [], shake: 0, forecast: null, undo: null,
  demo: false, busy: false, frozen: false, log: [], banner: "", hint: "",
  stats: { dealt: 0, taken: 0, crits: 0, forcedMisses: 0 },
};

function log(line) { state.log.push(line); if (state.log.length > 30) state.log.shift(); }
function burst(x, y, color, count, speed) {
  const { cx, cy } = tileCenter(x, y);
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2, v = (0.4 + rng()) * (speed || 3.2);
    state.particles.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1,
      r: 2 + rng() * 4, color, life: 34 + rng() * 26, maxLife: 60 });
  }
}
function ring(x, y, color) {
  const { cx, cy } = tileCenter(x, y);
  state.rings.push({ x: cx, y: cy, r: 8, color, life: 26, maxLife: 26 });
}
function floater(x, y, textValue, color, size) {
  const { cx, cy } = tileCenter(x, y);
  state.floaters.push({ x: cx, y: cy - 34, text: textValue, color, size: size || 26, life: 62 });
}

function newBattle(mapIndex, demo) {
  resetUnitIds();
  state.mapIndex = mapIndex;
  state.map = MAPS[mapIndex];
  state.units = [
    ...state.map.reef.map(([k, x, y]) => makeUnit(k, x, y)),
    ...state.map.silt.map(([k, x, y]) => makeUnit(k, x, y)),
  ];
  state.round = 1; state.phase = "player"; state.screen = "battle";
  state.selected = null; state.acting = null; state.demo = !!demo;
  state.particles = []; state.rings = []; state.floaters = [];
  state.log = []; state.telegraph = null; state.undo = null;
  state.stats = { dealt: 0, taken: 0, crits: 0, forcedMisses: 0 };
  state.banner = state.map.title + " — " + state.map.objective;
  state.hint = state.map.intro;
  log(state.map.title + ": " + state.map.objective + ".");
  refreshOrder(); refreshOverlays();
  if (demo) runDemo();
}

function refreshOrder() { state.order = turnOrder(state.units); }

function refreshOverlays() {
  state.moveTiles = new Map(); state.attackTiles = []; state.targets = [];
  state.abilityTiles = []; state.forecast = null;
  const u = state.selected;
  if (!u || !u.alive || state.screen !== "battle") return;
  if (state.abilityMode) {
    state.abilityTiles = abilityTargets(state.map, state.units, u);
    return;
  }
  if (!u.acted && u.movedTiles === 0 && state.phase === "player") {
    state.moveTiles = reachableTiles(state.map, state.units, u).tiles;
  }
  if (!u.acted) {
    state.attackTiles = attackTiles(u);
    state.targets = state.units.filter((v) => v.alive && v.side !== u.side && dist(u, v) <= u.range);
  }
  if (state.hoverUnit && state.targets.includes(state.hoverUnit)) {
    state.forecast = forecast(state.map, state.units, u, state.hoverUnit);
  }
}

function selectUnit(unit) {
  state.selected = unit; state.abilityMode = false;
  state.hint = unit ? unit.name + ": cyan = move, coral dashes = range " + unit.range + ". Hover an enemy for forecast." : "";
  sfx.select(); refreshOverlays();
}

async function animateMove(unit, path) {
  for (const step of path) {
    const fromX = unit.px, fromY = unit.py;
    for (let i = 1; i <= 7; i++) {
      unit.px = fromX + (step.x - fromX) * (i / 7);
      unit.py = fromY + (step.y - fromY) * (i / 7) - Math.sin((i / 7) * Math.PI) * 0.16;
      await sleep(24);
    }
    unit.px = step.x; unit.py = step.y;
    burst(step.x, step.y, "rgba(165,243,252,.9)", 3, 1.4);
  }
  unit.x = unit.px; unit.y = unit.py;
}

async function moveUnit(unit, tx, ty) {
  const reach = reachableTiles(state.map, state.units, unit);
  if (!reach.tiles.has(key(tx, ty))) return false;
  const path = pathTo(reach, unit, tx, ty);
  state.undo = { unit, x: unit.x, y: unit.y };
  unit.movedTiles = path.length;
  sfx.move();
  await animateMove(unit, path);
  log(unit.name + " swims to " + terrainAt(state.map, tx, ty).name + ".");
  return true;
}

async function strike(attacker, defender) {
  state.acting = attacker;
  const beforeHp = defender.hp;
  const result = resolveAttack(state.map, state.units, attacker, defender, rng);
  // lunge toward the target and back: attacks should feel heavy
  const ox = attacker.px, oy = attacker.py;
  attacker.px += Math.sign(defender.x - attacker.x) * 0.34;
  attacker.py += Math.sign(defender.y - attacker.y) * 0.34;
  await sleep(130);
  if (result.hit) {
    defender.flash = 8; state.shake = result.crit ? 13 : 8;
    burst(defender.x, defender.y, result.crit ? "#fde68a" : "#fda4af", result.crit ? 34 : 22, 4);
    ring(defender.x, defender.y, result.crit ? "#fde68a" : "#fb7185");
    floater(defender.x, defender.y, (result.crit ? "CRIT -" : "-") + result.dmg, result.crit ? "#fde68a" : "#ffffff", result.crit ? 34 : 28);
    if (result.crit) { sfx.crit(); if (attacker.side === "reef") state.stats.crits++; } else sfx.hit();
    log(attacker.name + " hits " + defender.name + " for " + result.dmg + (result.crit ? " (CRIT!)" : "") + ".");
    if (attacker.side === "reef") state.stats.dealt += result.dmg; else state.stats.taken += result.dmg;
    if (result.thorns) {
      floater(attacker.x, attacker.y, "thorns -" + result.thorns, "#f9a8d4", 20);
      log("Thornback: " + attacker.name + " takes " + result.thorns + ".");
    }
    if (!defender.alive) {
      burst(defender.x, defender.y, defender.color, 42, 4.6);
      floater(defender.x, defender.y, "DOWN!", "#fde68a", 32);
      sfx.death(); log(defender.name + " is down!");
    }
  } else {
    sfx.miss(); state.shake = 3;
    floater(defender.x, defender.y, "MISS", "#bae6fd", 28);
    floater(defender.x, defender.y + 0.55, result.missWhy, "#a5d8e6", 16);
    log(attacker.name + " misses " + defender.name + " — " + result.missWhy + ".");
    if (defender.side === "reef") state.stats.forcedMisses++;
  }
  await sleep(240);
  attacker.px = ox; attacker.py = oy;
  // counterattack if the defender survived and can reach back
  if (result.hit && defender.alive && attacker.alive && dist(attacker, defender) <= defender.range && beforeHp > 0) {
    await sleep(160);
    const counter = resolveAttack(state.map, state.units, defender, attacker, rng);
    defender.px += Math.sign(attacker.x - defender.x) * 0.3;
    defender.py += Math.sign(attacker.y - defender.y) * 0.3;
    await sleep(110);
    if (counter.hit) {
      attacker.flash = 8; state.shake = 6;
      burst(attacker.x, attacker.y, "#fda4af", 16, 3.4);
      floater(attacker.x, attacker.y, "counter -" + counter.dmg, "#fecdd3", 22);
      sfx.hit(); log(defender.name + " counters for " + counter.dmg + ".");
      if (attacker.side === "reef") state.stats.taken += counter.dmg; else state.stats.dealt += counter.dmg;
      if (!attacker.alive) { floater(attacker.x, attacker.y, "DOWN!", "#fde68a", 30); sfx.death(); log(attacker.name + " is down!"); }
    } else {
      floater(attacker.x, attacker.y, "counter MISS", "#bae6fd", 19);
      log(defender.name + "'s counter misses — " + counter.missWhy + ".");
    }
    await sleep(200);
    defender.px = defender.x; defender.py = defender.y;
  }
  attacker.acted = true;
  state.acting = null;
  refreshOrder(); refreshOverlays();
  checkEnd();
}

async function useAbility(unit, tile) {
  unit.cooldown = 3; unit.acted = true; state.abilityMode = false;
  if (unit.classKey === "bastion") {
    const allies = state.units.filter((u) => u.alive && u.side === "reef" && dist(unit, u) <= 1);
    for (const ally of allies) { ally.shield = 1; ring(ally.x, ally.y, "#2dd4bf"); floater(ally.x, ally.y, "SHIELDED", "#99f6e4", 20); }
    sfx.heal(); log("Bastion's Shellguard shields " + allies.length + " guardians.");
  } else if (unit.classKey === "mira") {
    sfx.ink(); state.shake = 12;
    ring(tile.x, tile.y, "#c084fc");
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const tx = tile.x + dx, ty = tile.y + dy;
      if (tx < 0 || ty < 0 || tx > 9 || ty > 6) continue;
      burst(tx, ty, "#a855f7", 16, 3.6);
      const victim = unitAt(state.units, tx, ty);
      if (victim && victim.side !== unit.side) {
        const dmg = Math.max(1, 8 - victim.def);
        victim.hp = Math.max(0, victim.hp - dmg); victim.blind = 1; victim.flash = 8;
        floater(tx, ty, "ink -" + dmg + " BLIND", "#e9d5ff", 22);
        if (victim.hp === 0) { victim.alive = false; floater(tx, ty, "DOWN!", "#fde68a", 28); }
        state.stats.dealt += dmg;
      }
    }
    log("Mira's Ink Nova blinds the silt in a 3x3 storm.");
  } else if (unit.classKey === "clamp") {
    const victim = unitAt(state.units, tile.x, tile.y);
    sfx.crit(); burst(tile.x, tile.y, "#fff7ed", 24, 3.8); ring(tile.x, tile.y, "#fb7185");
    if (victim) {
      const dmg = Math.max(1, 7 - victim.def);
      victim.hp = Math.max(0, victim.hp - dmg); victim.rooted = 1; victim.flash = 8;
      floater(tile.x, tile.y, "PINNED -" + dmg, "#ffe4e6", 24);
      if (victim.hp === 0) { victim.alive = false; floater(tile.x, tile.y, "DOWN!", "#fde68a", 28); }
      state.stats.dealt += dmg;
      log("Clamp pins " + victim.name + " with a pearl. It cannot move.");
    }
  }
  await sleep(420);
  refreshOrder(); refreshOverlays(); checkEnd();
}

function checkEnd() {
  if (state.screen !== "battle") return true;
  const reef = state.units.some((u) => u.alive && u.side === "reef");
  const silt = state.units.some((u) => u.alive && u.side === "silt");
  if (!silt && reef) {
    state.screen = "victory"; state.phase = "done"; sfx.win();
    log("The reef holds!");
    return true;
  }
  if (!reef) {
    state.screen = "defeat"; state.phase = "done"; sfx.lose();
    log("The guardians have fallen.");
    return true;
  }
  return false;
}

async function roundEndEffects() {
  for (const unit of state.units.filter((u) => u.alive)) {
    const ch = terrainChar(state.map, unit.x, unit.y);
    if (ch === "V") {
      unit.hp = Math.max(0, unit.hp - 5); unit.flash = 8;
      burst(unit.x, unit.y, "#fb923c", 18, 3);
      floater(unit.x, unit.y, "vent -5", "#fed7aa", 22);
      log(unit.name + " burns on the vent (-5).");
      if (unit.hp === 0) { unit.alive = false; floater(unit.x, unit.y, "DOWN!", "#fde68a", 28); }
    } else if (ch === "S" && unit.hp < unit.maxHp) {
      const healed = Math.min(6, unit.maxHp - unit.hp);
      unit.hp += healed; sfx.heal();
      floater(unit.x, unit.y, "+" + healed + " shrine", "#4ade80", 21);
      log(unit.name + " heals " + healed + " at the shrine.");
    } else if (ch === "~") {
      const nx = unit.x + 1;
      if (nx <= 9 && !unitAt(state.units, nx, unit.y) && terrainAt(state.map, nx, unit.y).cost < 99) {
        await animateMove(unit, [{ x: nx, y: unit.y }]);
        floater(unit.x, unit.y, "current →", "#7dd3fc", 19);
        log("The current shoves " + unit.name + " east.");
      }
    }
    if (unit.cooldown > 0) unit.cooldown--;
    if (unit.shield > 0) unit.shield--;
    if (unit.blind > 0) unit.blind--;
    if (unit.rooted > 0) unit.rooted--;
    if (unit.slowed > 0) unit.slowed--;
  }
  refreshOrder();
}

async function enemyPhase() {
  state.phase = "enemy"; state.selected = null; refreshOverlays();
  state.banner = "SILT TURN — hold the reef!";
  sfx.turn(); await sleep(520);
  // Maw telegraph resolves first: the red tiles bite
  if (state.telegraph) {
    const maw = state.units.find((u) => u.alive && u.classKey === "maw");
    if (maw) {
      state.shake = 16; sfx.crit();
      for (const tile of state.telegraph) {
        burst(tile.x, tile.y, "#f87171", 14, 3.6);
        const victim = unitAt(state.units, tile.x, tile.y);
        if (victim && victim.side === "reef") {
          const dmg = Math.max(1, 12 - victim.def);
          victim.hp = Math.max(0, victim.hp - dmg); victim.flash = 8;
          floater(tile.x, tile.y, "MAW -" + dmg, "#fca5a5", 26);
          state.stats.taken += dmg;
          if (victim.hp === 0) { victim.alive = false; floater(tile.x, tile.y, "DOWN!", "#fde68a", 28); }
        }
      }
      log("The Maw's telegraphed bite lands!");
      await sleep(520);
    }
    state.telegraph = null;
    if (checkEnd()) return;
  }
  const enemies = turnOrder(state.units).filter((u) => u.side === "silt");
  for (const enemy of enemies) {
    if (!enemy.alive || state.screen !== "battle") continue;
    state.acting = enemy;
    await sleep(260);
    const plan = chooseAiAction(state.map, state.units, enemy);
    if (plan && (plan.moveTo.x !== enemy.x || plan.moveTo.y !== enemy.y)) {
      const path = pathTo(plan.reach, enemy, plan.moveTo.x, plan.moveTo.y);
      enemy.movedTiles = path.length;
      sfx.move(); await animateMove(enemy, path);
    }
    if (plan && plan.target && plan.target.alive && dist(enemy, plan.target) <= enemy.range) {
      await strike(enemy, plan.target);
    } else {
      enemy.acted = true;
    }
    state.acting = null;
    if (checkEnd()) return;
    await sleep(200);
  }
  await roundEndEffects();
  if (checkEnd()) return;
  // Maw telegraphs its next bite around the densest guardian cluster
  const maw = state.units.find((u) => u.alive && u.classKey === "maw");
  if (maw && state.round % 2 === 1) {
    const guardians = state.units.filter((u) => u.alive && u.side === "reef");
    if (guardians.length) {
      const focus = guardians.slice().sort((a, b) =>
        guardians.filter((g) => Math.abs(g.x - b.x) <= 1 && Math.abs(g.y - b.y) <= 1).length -
        guardians.filter((g) => Math.abs(g.x - a.x) <= 1 && Math.abs(g.y - a.y) <= 1).length)[0];
      state.telegraph = [];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const tx = focus.x + dx, ty = focus.y + dy;
        if (tx >= 0 && ty >= 0 && tx <= 9 && ty <= 6) state.telegraph.push({ x: tx, y: ty });
      }
      state.banner = "⚠ The Maw telegraphs a 3x3 bite — move out of the red!";
      log("The Maw telegraphs its bite. Red tiles will be bitten.");
      sfx.miss();
    }
  }
  state.round++;
  for (const unit of state.units) { unit.acted = false; unit.movedTiles = 0; }
  state.phase = "player"; state.undo = null;
  if (!state.telegraph) state.banner = "";
  state.hint = "Round " + state.round + ": choose a guardian. Coral cover saves lives.";
  sfx.turn(); refreshOrder(); refreshOverlays();
}

async function aiTakeTurn(unit) {
  const plan = chooseAiAction(state.map, state.units, unit);
  if (!plan) { unit.acted = true; return; }
  if (plan.moveTo.x !== unit.x || plan.moveTo.y !== unit.y) {
    const path = pathTo(plan.reach, unit, plan.moveTo.x, plan.moveTo.y);
    unit.movedTiles = path.length;
    await animateMove(unit, path);
  }
  if (plan.target && plan.target.alive && dist(unit, plan.target) <= unit.range) {
    selectUnit(unit); state.hoverUnit = plan.target; refreshOverlays();
    await sleep(420);
    await strike(unit, plan.target);
  } else unit.acted = true;
}

async function runDemo() {
  state.banner = "DEMO — AI vs AI. Press Stop Demo to play.";
  while (state.demo && state.screen === "battle") {
    state.phase = "player";
    for (const unit of turnOrder(state.units).filter((u) => u.side === "reef")) {
      if (!state.demo || state.screen !== "battle" || !unit.alive) break;
      state.acting = unit; selectUnit(unit);
      await sleep(300);
      await aiTakeTurn(unit);
      state.acting = null;
      if (checkEnd()) break;
      await sleep(220);
    }
    if (!state.demo || state.screen !== "battle") break;
    await enemyPhase();
    if (state.screen !== "battle") break;
  }
  if (state.demo && state.screen === "victory") {
    await sleep(1600);
    if (state.demo) newBattle((state.mapIndex + 1) % 3, true);
  }
}

async function onTile(tile) {
  if (state.screen !== "battle" || state.busy || state.demo || state.phase !== "player" || !tile) return;
  const clicked = unitAt(state.units, tile.x, tile.y);
  const sel = state.selected;
  if (state.abilityMode && sel) {
    const valid = state.abilityTiles.some((t) => t.x === tile.x && t.y === tile.y);
    if (valid) {
      state.busy = true; await useAbility(sel, tile); state.busy = false;
      maybeAutoEnd();
    } else { state.abilityMode = false; refreshOverlays(); }
    return;
  }
  if (sel && clicked && clicked.side === "silt" && state.targets.includes(clicked)) {
    state.busy = true; await strike(sel, clicked); state.busy = false;
    if (state.selected && state.selected.acted) state.selected = null;
    refreshOverlays(); maybeAutoEnd();
    return;
  }
  if (clicked && clicked.side === "reef" && !clicked.acted) { selectUnit(clicked); return; }
  if (sel && !sel.acted && sel.movedTiles === 0 && state.moveTiles.has(key(tile.x, tile.y))) {
    state.busy = true;
    await moveUnit(sel, tile.x, tile.y);
    state.busy = false;
    state.hint = sel.name + " moved " + sel.movedTiles + " tiles. Strike a coral-ringed enemy, use ability, or Wait.";
    refreshOverlays();
    return;
  }
  if (clicked) { selectUnit(clicked); return; }
  state.selected = null; refreshOverlays();
}

function maybeAutoEnd() {
  if (state.screen !== "battle" || state.phase !== "player" || state.demo) return;
  const pending = state.units.some((u) => u.alive && u.side === "reef" && !u.acted);
  if (!pending) {
    state.busy = true;
    enemyPhase().then(() => { state.busy = false; });
  }
}

async function onButton(button) {
  if (button.disabled) return;
  sfx.select();
  if (button.id === "start") newBattle(0, false);
  else if (button.id === "demo") newBattle(0, true);
  else if (button.id === "next") newBattle(state.screen === "victory" ? (state.mapIndex + 1) % 3 : state.mapIndex, false);
  else if (button.id === "title") { state.demo = false; state.screen = "title"; state.map = MAPS[0]; setupTitleUnits(); }
  else if (button.id === "ability" && state.selected) {
    if (state.selected.classKey === "bastion") {
      state.busy = true; await useAbility(state.selected, { x: state.selected.x, y: state.selected.y }); state.busy = false;
      state.selected = null; refreshOverlays(); maybeAutoEnd();
    } else if (state.selected.classKey === "pike") {
      state.hint = "Current Charge is passive: move Pike 3+ tiles, then strike for +5.";
    } else {
      state.abilityMode = !state.abilityMode; refreshOverlays();
    }
  } else if (button.id === "wait" && state.selected) {
    state.selected.acted = true;
    log(state.selected.name + " waits in the kelp shade.");
    state.selected = null; refreshOverlays(); maybeAutoEnd();
  } else if (button.id === "undo" && state.undo) {
    const { unit, x, y } = state.undo;
    unit.x = x; unit.y = y; unit.px = x; unit.py = y; unit.movedTiles = 0;
    state.undo = null; selectUnit(unit);
    log(unit.name + " undoes the move.");
  } else if (button.id === "end") {
    if (state.demo) { state.demo = false; state.screen = "title"; setupTitleUnits(); return; }
    if (state.phase === "player" && !state.busy) {
      state.busy = true; await enemyPhase(); state.busy = false;
    }
  }
}

function onHover(point, tile) {
  state.hoverTile = tile;
  state.hoverUnit = tile ? unitAt(state.units, tile.x, tile.y) : null;
  state.hoverTerrain = tile ? terrainAt(state.map, tile.x, tile.y) : null;
  state.hoverPath = null;
  const sel = state.selected;
  if (sel && tile && !sel.acted && sel.movedTiles === 0 && state.moveTiles.has(key(tile.x, tile.y))) {
    const reach = reachableTiles(state.map, state.units, sel);
    state.hoverPath = pathTo(reach, sel, tile.x, tile.y);
  }
  if (sel && state.hoverUnit && state.targets.includes(state.hoverUnit)) {
    state.forecast = forecast(state.map, state.units, sel, state.hoverUnit);
  } else if (state.forecast && (!state.hoverUnit || !state.targets.includes(state.hoverUnit))) {
    state.forecast = null;
  }
}

function onKey(k) {
  if (k === "m" || k === "M") { setMuted(!isMuted()); state.hint = isMuted() ? "Sound off (M to unmute)." : "Sound on."; return; }
  if (state.screen === "title") { if (k === "Enter" || k === " ") newBattle(0, false); return; }
  if (state.screen !== "battle" || state.busy || state.demo) return;
  if (k === "Tab") {
    const ready = state.units.filter((u) => u.alive && u.side === "reef" && !u.acted);
    if (!ready.length) return;
    const idx = state.selected ? ready.findIndex((u) => u.id === state.selected.id) : -1;
    selectUnit(ready[(idx + 1) % ready.length]);
  } else if (k === "Enter") {
    onButton({ id: "end" });
  } else if (k === " " && state.selected) {
    onButton({ id: "wait" });
  } else if (k === "q" || k === "Q") {
    onButton({ id: "ability" });
  } else if (k === "Escape") {
    state.abilityMode = false; state.selected = null; refreshOverlays();
  } else if (k.startsWith("Arrow")) {
    const cur = state.cursorTile || (state.selected ? { x: state.selected.x, y: state.selected.y } : { x: 0, y: 3 });
    if (k === "ArrowUp") cur.y = Math.max(0, cur.y - 1);
    if (k === "ArrowDown") cur.y = Math.min(6, cur.y + 1);
    if (k === "ArrowLeft") cur.x = Math.max(0, cur.x - 1);
    if (k === "ArrowRight") cur.x = Math.min(9, cur.x + 1);
    state.cursorTile = cur;
    onHover(null, cur);
  }
}
canvas.addEventListener("dblclick", () => { if (state.cursorTile) onTile(state.cursorTile); });
window.addEventListener("keydown", (e) => { if (e.key === "f" || e.key === "F") { if (state.cursorTile) onTile(state.cursorTile); } });

function setupTitleUnits() {
  resetUnitIds();
  state.units = [...MAPS[0].reef.map(([k, x, y]) => makeUnit(k, x, y)),
    ...MAPS[0].silt.map(([k, x, y]) => makeUnit(k, x, y))];
  state.order = turnOrder(state.units);
  state.selected = null; state.phase = "player"; state.round = 1;
}

// Deterministic screenshot scenes: real game state, frozen mid-action.
function setupShot(name) {
  state.frozen = true;
  if (name === "cover") {
    newBattle(0, false);
    const byClass = (k) => state.units.find((u) => u.classKey === k);
    const place = (u, x, y, hp) => { u.x = x; u.y = y; u.px = x; u.py = y; if (hp) u.hp = hp; };
    place(byClass("bastion"), 3, 3, 31); byClass("bastion").shield = 1;
    place(byClass("pike"), 4, 1, 24);
    place(byClass("mira"), 4, 5, 21);
    place(byClass("clamp"), 2, 2, 22);
    place(state.units.filter((u) => u.classKey === "shark")[0], 6, 2, 14);
    place(byClass("urchin"), 6, 3, 29);
    place(byClass("eel"), 6, 4, 20);
    place(state.units.filter((u) => u.classKey === "shark")[1], 8, 3, 26);
    state.round = 3;
    selectUnit(byClass("mira"));
    state.hoverUnit = byClass("eel");
    state.hoverTile = { x: 6, y: 4 };
    refreshOverlays();
    state.forecast = forecast(state.map, state.units, byClass("mira"), byClass("eel"));
    // ink nova frozen mid-explosion over the enemy cluster
    for (const [x, y] of [[6, 2], [6, 3], [5, 3], [7, 3], [6, 4]]) burst(x, y, "#a855f7", 11, 4.2);
    burst(6, 2, "#fde68a", 14, 4.6);
    for (const p of state.particles) { p.x += p.vx * 6; p.y += p.vy * 6; p.r += 0.4; }
    ring(6, 3, "#c084fc"); ring(6, 2, "#fde68a");
    for (const r of state.rings) r.r = 52;
    floater(6, 1.55, "CRIT -14", "#fde68a", 34);
    floater(7.6, 3, "ink -6 BLIND", "#e9d5ff", 23);
    floater(6, 5.55, "MISS · coral cover", "#bae6fd", 19);
    state.banner = "Mira's Ink Nova — blinded silt cannot aim!";
    state.log = ["Pike charges 4 tiles: Current Charge +5.", "Clamp pins the Glass Eel. It cannot move.", "Mira's Ink Nova blinds the silt cluster!"];
    refreshOrder();
  } else if (name === "forecast") {
    newBattle(1, false);
    const byClass = (k) => state.units.find((u) => u.classKey === k);
    const place = (u, x, y, hp) => { u.x = x; u.y = y; u.px = x; u.py = y; if (hp) u.hp = hp; };
    place(byClass("bastion"), 3, 3, 28); byClass("bastion").shield = 1;
    place(byClass("pike"), 5, 3, 19); byClass("pike").movedTiles = 4;
    place(byClass("mira"), 2, 5, 21);
    place(byClass("clamp"), 7, 3, 26);
    place(state.units.filter((u) => u.classKey === "shark")[0], 6, 3, 17);
    place(byClass("urchin"), 7, 2, 38);
    place(state.units.filter((u) => u.classKey === "eel")[0], 8, 1, 20);
    place(state.units.filter((u) => u.classKey === "eel")[1], 8, 5, 12);
    place(state.units.filter((u) => u.classKey === "shark")[1], 7, 5, 26);
    state.round = 4;
    selectUnit(byClass("pike"));
    state.hoverUnit = state.units.filter((u) => u.classKey === "shark")[0];
    state.hoverTile = { x: 6, y: 3 };
    refreshOverlays();
    state.forecast = forecast(state.map, state.units, byClass("pike"), state.hoverUnit);
    burst(5, 3, "#fde68a", 20, 3);
    for (const p of state.particles) { p.x += p.vx * 6; p.y += p.vy * 6; }
    floater(5, 2.35, "CHARGE +5", "#fde68a", 24);
    floater(7, 2.35, "FLANK!", "#99f6e4", 22);
    state.banner = "Flank + charge: the forecast says lethal. Strike!";
    state.log = ["Current shoves the Urchin Brute east.", "Bastion shields the line. Shrine heals +6.", "Pike rides 4 tiles: Current Charge armed."];
    refreshOrder();
  } else if (name === "boss") {
    newBattle(2, false);
    const byClass = (k) => state.units.find((u) => u.classKey === k);
    const place = (u, x, y, hp) => { u.x = x; u.y = y; u.px = x; u.py = y; if (hp) u.hp = hp; };
    place(byClass("bastion"), 4, 3, 24); byClass("bastion").shield = 1;
    place(byClass("pike"), 3, 1, 24);
    place(byClass("mira"), 3, 5, 15);
    place(byClass("clamp"), 4, 2, 20);
    place(byClass("maw"), 7, 3, 41);
    place(byClass("eel"), 8, 1, 20);
    place(byClass("urchin"), 7, 5, 30);
    place(byClass("shark"), 8, 5, 18);
    state.round = 5;
    state.telegraph = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) state.telegraph.push({ x: 4 + dx, y: 3 + dy });
    byClass("clamp").movedTiles = 2;
    selectUnit(byClass("clamp"));
    state.hoverUnit = byClass("maw");
    state.hoverTile = { x: 7, y: 3 };
    refreshOverlays();
    state.attackTiles = attackTiles(byClass("clamp"));
    state.targets = [byClass("maw")];
    state.forecast = forecast(state.map, state.units, byClass("clamp"), byClass("maw"));
    burst(7, 3, "#fbbf24", 13, 3.8);
    for (const p of state.particles) { p.x += p.vx * 7; p.y += p.vy * 7; }
    ring(7, 3, "#fbbf24");
    for (const r of state.rings) r.r = 48;
    floater(7, 2.3, "MAW 41 HP", "#fde68a", 25);
    floater(4, 4.65, "MOVE OUT!", "#fca5a5", 24);
    state.banner = "⚠ The Maw telegraphs a 3x3 bite — move out of the red!";
    state.log = ["Vent burns the Urchin Brute (-5).", "Mira blinds the Glass Eel.", "The Maw telegraphs its bite!"];
    refreshOrder();
  } else if (name === "victory") {
    newBattle(2, false);
    for (const u of state.units) if (u.side === "silt") u.alive = false;
    state.units.find((u) => u.classKey === "bastion").hp = 19;
    state.units.find((u) => u.classKey === "pike").hp = 12;
    state.units.find((u) => u.classKey === "mira").hp = 15;
    state.units.find((u) => u.classKey === "clamp").hp = 20;
    state.round = 7;
    state.stats = { dealt: 148, taken: 57, crits: 4, forcedMisses: 6 };
    state.screen = "victory"; state.phase = "done";
    for (let i = 0; i < 8; i++) burst(1 + i, 1 + (i % 5), ["#2dd4bf", "#fde68a", "#fb7185", "#c084fc"][i % 4], 18, 3.4);
    refreshOrder();
  } else if (name === "title") {
    state.screen = "title"; setupTitleUnits();
  }
}

const params = new URLSearchParams(location.search);
if (params.get("shot")) setupShot(params.get("shot"));
else if (params.get("demo")) newBattle(0, true);
else setupTitleUnits();

attachInput(canvas, {
  getState: () => state,
  onHover, onTile, onButton, onKey,
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(50, now - last); last = now;
  if (!state.frozen) {
    for (const p of state.particles) { p.x += p.vx; p.y += p.vy; p.vy += 0.045; p.life -= dt / 16.7; }
    state.particles = state.particles.filter((p) => p.life > 0);
    for (const r of state.rings) { r.r += 2.6; r.life -= dt / 16.7; }
    state.rings = state.rings.filter((r) => r.life > 0);
    for (const f of state.floaters) { f.y -= 0.55; f.life -= dt / 16.7; }
    state.floaters = state.floaters.filter((f) => f.life > 0);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 0.05);
    for (const u of state.units) if (u.flash > 0) u.flash--;
  }
  drawGame(ctx, state, state.frozen ? 1000 : now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
