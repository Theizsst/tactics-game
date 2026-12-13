// Unit classes: silhouettes, stats and signature abilities for both forces.
export const CLASSES = {
  bastion: {
    name: "Bastion", kind: "Brine Turtle", side: "reef", hp: 36, atk: 9, def: 4,
    move: 3, range: 1, speed: 4, color: "#2dd4bf", dark: "#0f766e", accent: "#fef08a",
    ability: "Shellguard", abilityText: "Shield self + adjacent allies (-4 dmg, 1 round)",
    blurb: "A living breakwater. Enemies break on his shell.",
  },
  pike: {
    name: "Pike", kind: "Seahorse Lancer", side: "reef", hp: 24, atk: 11, def: 1,
    move: 5, range: 2, speed: 9, color: "#facc15", dark: "#b45309", accent: "#fff7ed",
    ability: "Current Charge", abilityText: "+5 dmg after moving 3+ tiles this turn",
    blurb: "Rides the current in, lance first, gone before teeth close.",
  },
  mira: {
    name: "Mira", kind: "Octopus Inkweaver", side: "reef", hp: 21, atk: 10, def: 0,
    move: 3, range: 3, speed: 7, color: "#c084fc", dark: "#7e22ce", accent: "#fae8ff",
    ability: "Ink Nova", abilityText: "AoE blast: damages + blinds a 3x3 patch",
    blurb: "Eight arms, one storm of ink. Nobody aims well in the dark.",
  },
  clamp: {
    name: "Clamp", kind: "Crab Slinger", side: "reef", hp: 26, atk: 9, def: 2,
    move: 4, range: 3, speed: 6, color: "#fb7185", dark: "#be123c", accent: "#ffe4e6",
    ability: "Pinning Pearl", abilityText: "Roots a target: it cannot move next round",
    blurb: "Lobs pearls like cannonballs and laughs in clicks.",
  },
  shark: {
    name: "Silt Shark", kind: "Silt Shark", side: "silt", hp: 26, atk: 11, def: 1,
    move: 5, range: 1, speed: 8, color: "#94a3b8", dark: "#334155", accent: "#f8fafc",
    ability: "Bloodrush", abilityText: "+3 dmg against wounded prey",
    blurb: "Fast, hungry, and always first to a wounded guardian.",
  },
  urchin: {
    name: "Urchin Brute", kind: "Urchin Brute", side: "silt", hp: 38, atk: 8, def: 4,
    move: 2, range: 1, speed: 3, color: "#1f2937", dark: "#030712", accent: "#f472b6",
    ability: "Thornback", abilityText: "Attackers take 3 thorn damage",
    blurb: "A slow wall of needles. Hitting it hurts you back.",
  },
  eel: {
    name: "Glass Eel", kind: "Glass Eel", side: "silt", hp: 20, atk: 9, def: 0,
    move: 4, range: 2, speed: 10, color: "#67e8f9", dark: "#155e75", accent: "#ecfeff",
    ability: "Shock Coil", abilityText: "Hits cut the target's move by 2",
    blurb: "You hear the crackle a heartbeat before the bite.",
  },
  maw: {
    name: "Maw of Silt", kind: "Maw of Silt", side: "silt", hp: 64, atk: 14, def: 3,
    move: 3, range: 1, speed: 5, color: "#78716c", dark: "#292524", accent: "#fbbf24",
    ability: "Devouring Tide", abilityText: "Telegraphed 3x3 bite every other round",
    blurb: "The reef's oldest nightmare, wearing a crown of wrecks.",
  },
};

let nextId = 1;
export function makeUnit(classKey, x, y) {
  const base = CLASSES[classKey];
  return {
    id: nextId++, classKey, name: base.name, kind: base.kind, side: base.side,
    x, y, px: x, py: y, hp: base.hp, maxHp: base.hp, atk: base.atk, def: base.def,
    move: base.move, range: base.range, speed: base.speed,
    color: base.color, dark: base.dark, accent: base.accent,
    ability: base.ability, abilityText: base.abilityText, blurb: base.blurb,
    acted: false, movedTiles: 0, cooldown: 0, shield: 0, blind: 0, rooted: 0,
    slowed: 0, flash: 0, bobSeed: (x * 7 + y * 13) % 10, alive: true,
  };
}
export function resetUnitIds() { nextId = 1; }
export function isReef(unit) { return unit.side === "reef"; }
