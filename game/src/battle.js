// Battle rules: movement flood-fill, damage forecast, abilities and enemy AI.
import { COLS, ROWS, terrainAt, terrainChar, isBlocked } from "./maps.js";

export function key(x, y) { return x + "," + y; }
export function dist(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }
export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}
export function effectiveMove(unit) {
  if (unit.rooted > 0) return 0;
  return Math.max(1, unit.move - (unit.slowed > 0 ? 2 : 0));
}

// Dijkstra flood-fill: kelp costs 2, rock/trench and bodies block the way.
export function reachableTiles(map, units, unit) {
  const budget = effectiveMove(unit);
  const best = new Map();
  const parent = new Map();
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  best.set(key(unit.x, unit.y), 0);
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > best.get(key(cur.x, cur.y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      if (isBlocked(map, nx, ny)) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.id !== unit.id) continue;
      const step = terrainAt(map, nx, ny).cost;
      const total = cur.cost + step;
      if (total > budget) continue;
      if (total < (best.get(key(nx, ny)) ?? 99)) {
        best.set(key(nx, ny), total);
        parent.set(key(nx, ny), key(cur.x, cur.y));
        queue.push({ x: nx, y: ny, cost: total });
      }
    }
  }
  best.delete(key(unit.x, unit.y));
  return { tiles: best, parent };
}

export function pathTo(reach, unit, tx, ty) {
  const path = [];
  let cur = key(tx, ty);
  const start = key(unit.x, unit.y);
  let guard = 0;
  while (cur !== start && guard++ < 40) {
    const [x, y] = cur.split(",").map(Number);
    path.unshift({ x, y });
    cur = reach.parent.get(cur);
    if (!cur) break;
  }
  return path;
}

export function attackTiles(unit) {
  const tiles = [];
  for (let dx = -unit.range; dx <= unit.range; dx++) {
    for (let dy = -unit.range; dy <= unit.range; dy++) {
      const d = Math.abs(dx) + Math.abs(dy);
      if (d === 0 || d > unit.range) continue;
      const x = unit.x + dx, y = unit.y + dy;
      if (x >= 0 && y >= 0 && x < COLS && y < ROWS) tiles.push({ x, y });
    }
  }
  return tiles;
}

function flankBonus(units, attacker, defender) {
  const allies = units.filter((u) => u.alive && u.side === attacker.side && u.id !== attacker.id);
  const opposite = allies.some((u) => dist(u, defender) === 1 &&
    Math.sign(u.x - defender.x) === -Math.sign(attacker.x - defender.x) &&
    Math.sign(u.y - defender.y) === -Math.sign(attacker.y - defender.y));
  return opposite ? 3 : 0;
}

// The forecast is the game: every number the player sees comes from here,
// and the miss reason names the exact modifier that saved the defender.
export function forecast(map, units, attacker, defender) {
  const ground = terrainAt(map, defender.x, defender.y);
  const reasons = [];
  let hit = 92;
  if (ground.cover) { hit -= ground.cover; reasons.push(ground.name + " -" + ground.cover + "%"); }
  if (attacker.blind > 0) { hit -= 30; reasons.push("Blinded -30%"); }
  const flank = flankBonus(units, attacker, defender);
  if (flank) { hit += 8; reasons.push("Flanking +8%"); }
  hit = Math.max(25, Math.min(98, hit));
  let dmg = attacker.atk - defender.def;
  if (attacker.classKey === "pike" && attacker.movedTiles >= 3) dmg += 5;
  if (attacker.classKey === "shark" && defender.hp < defender.maxHp * 0.6) dmg += 3;
  dmg += flank;
  if (defender.shield > 0) dmg -= 4;
  dmg = Math.max(1, dmg);
  const critChance = flank ? 18 : 10;
  const critDmg = Math.round(dmg * 1.6);
  const canCounter = defender.alive && dist(attacker, defender) <= defender.range;
  let counter = 0;
  if (canCounter) counter = Math.max(1, defender.atk - attacker.def - (attacker.shield > 0 ? 4 : 0));
  return { hit, dmg, critChance, critDmg, counter, canCounter, reasons, flank: flank > 0,
    lethal: dmg >= defender.hp, groundName: ground.name };
}

export function resolveAttack(map, units, attacker, defender, rng) {
  const f = forecast(map, units, attacker, defender);
  const roll = Math.floor(rng() * 100);
  if (roll >= f.hit) {
    const why = f.reasons.length ? f.reasons.join(", ") : "open water, plain luck";
    return { hit: false, dmg: 0, crit: false, forecast: f, missWhy: why };
  }
  const crit = rng() * 100 < f.critChance;
  const dmg = crit ? f.critDmg : f.dmg;
  defender.hp = Math.max(0, defender.hp - dmg);
  if (defender.hp === 0) defender.alive = false;
  let thorns = 0;
  if (defender.classKey === "urchin" && defender.alive) {
    thorns = 3;
    attacker.hp = Math.max(0, attacker.hp - thorns);
    if (attacker.hp === 0) attacker.alive = false;
  }
  if (attacker.classKey === "eel" && defender.alive) defender.slowed = 1;
  return { hit: true, dmg, crit, forecast: f, thorns };
}

export function abilityTargets(map, units, unit) {
  if (unit.cooldown > 0) return [];
  if (unit.classKey === "bastion") return [{ x: unit.x, y: unit.y }];
  if (unit.classKey === "mira") {
    const tiles = [];
    for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) {
      const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
      if (d >= 1 && d <= 3) tiles.push({ x, y });
    }
    return tiles;
  }
  if (unit.classKey === "clamp") {
    return units.filter((u) => u.alive && u.side !== unit.side && dist(unit, u) <= 3)
      .map((u) => ({ x: u.x, y: u.y, unit: u }));
  }
  return [];
}

// Enemy / demo AI: score every reachable tile by the best attack from it,
// preferring kills, wounded prey, cover, and not standing in a vent.
export function chooseAiAction(map, units, unit) {
  const foes = units.filter((u) => u.alive && u.side !== unit.side);
  if (!foes.length) return null;
  const reach = reachableTiles(map, units, unit);
  const spots = [{ x: unit.x, y: unit.y, cost: 0 }];
  for (const [k, cost] of reach.tiles) {
    const [x, y] = k.split(",").map(Number);
    spots.push({ x, y, cost });
  }
  let best = null;
  for (const spot of spots) {
    const ghost = { ...unit, x: spot.x, y: spot.y, movedTiles: spot.cost };
    for (const foe of foes) {
      if (dist(ghost, foe) > unit.range) continue;
      const f = forecast(map, units, ghost, foe);
      let score = f.dmg * (f.hit / 100) + (f.lethal ? 40 : 0) + (foe.maxHp - foe.hp) * 0.25;
      score += terrainAt(map, spot.x, spot.y).cover * 0.08;
      if (terrainChar(map, spot.x, spot.y) === "V") score -= 9;
      score -= spot.cost * 0.35;
      if (!best || score > best.score) best = { score, spot, target: foe };
    }
  }
  if (best) return { moveTo: best.spot, target: best.target, reach };
  // No attack in reach: advance toward the nearest foe, ending on cover if possible.
  let bestSpot = { x: unit.x, y: unit.y };
  let bestScore = -Infinity;
  for (const spot of spots) {
    const nearest = Math.min(...foes.map((f) => Math.abs(f.x - spot.x) + Math.abs(f.y - spot.y)));
    let score = -nearest * 4 + terrainAt(map, spot.x, spot.y).cover * 0.1;
    if (terrainChar(map, spot.x, spot.y) === "V") score -= 12;
    if (terrainChar(map, spot.x, spot.y) === "S") score += 3;
    if (score > bestScore) { bestScore = score; bestSpot = spot; }
  }
  return { moveTo: bestSpot, target: null, reach };
}

export function turnOrder(units) {
  return units.filter((u) => u.alive).slice().sort((a, b) => b.speed - a.speed || a.id - b.id);
}
