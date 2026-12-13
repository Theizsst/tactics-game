// Three hand-built reef maps. Terrain letters drive movement, cover and hazards.
// . sand   C coral cover   K kelp (slow+hide)   V vent (burns)   ~ current (pushes east)
// S shrine (heals)         R rock (blocked)     D deep trench (blocked)
export const COLS = 10;
export const ROWS = 7;

export const TERRAIN = {
  ".": { name: "Pale Sand", cost: 1, cover: 0, note: "Open ground. No cover." },
  C: { name: "Coral Cover", cost: 1, cover: 25, note: "Coral cover: attackers -25% to hit." },
  K: { name: "Kelp Shade", cost: 2, cover: 15, note: "Kelp: costs 2 to enter, -15% to be hit." },
  V: { name: "Thermal Vent", cost: 1, cover: 0, note: "Vent: 5 burn damage at round end." },
  "~": { name: "East Current", cost: 1, cover: 0, note: "Current: pushed 1 tile east at round end." },
  S: { name: "Tide Shrine", cost: 1, cover: 10, note: "Shrine: heals 6 HP at round end." },
  R: { name: "Reef Rock", cost: 99, cover: 0, note: "Rock. Nobody swims through rock." },
  D: { name: "Deep Trench", cost: 99, cover: 0, note: "Trench. Too deep to cross." },
};

export const MAPS = [
  {
    title: "Map 1 · Coral Gate",
    objective: "Defeat every silt invader",
    intro: "Hold the gate. Coral is cover, kelp is a hiding place.",
    rows: [
      "..C....C..",
      ".K..RR..K.",
      "...C..C...",
      ".~~..S..~.",
      "...C..C...",
      ".K..RR..K.",
      "..C....C..",
    ],
    reef: [["bastion", 1, 3], ["pike", 0, 1], ["mira", 0, 5], ["clamp", 1, 2]],
    silt: [["shark", 8, 1], ["urchin", 7, 3], ["eel", 8, 5], ["shark", 9, 3]],
  },
  {
    title: "Map 2 · Kelp Crosscurrent",
    objective: "Defeat every silt invader",
    intro: "The current shoves everyone east. Plan where you will drift.",
    rows: [
      ".K..~~..K.",
      "..C.~~.C..",
      "K...DD...K",
      ".~~.SS.~~.",
      "K...DD...K",
      "..C.~~.C..",
      ".K..~~..K.",
    ],
    reef: [["bastion", 1, 3], ["pike", 0, 0], ["mira", 0, 6], ["clamp", 1, 5]],
    silt: [["eel", 9, 0], ["shark", 8, 3], ["urchin", 7, 2], ["eel", 9, 6], ["shark", 8, 5]],
  },
  {
    title: "Map 3 · The Vent Maw",
    objective: "Slay the Maw of Silt",
    intro: "Vents burn, the Maw telegraphs its bite. Stand anywhere else.",
    rows: [
      "..V....V..",
      ".C..RR..C.",
      "...V..V...",
      ".K..SS..K.",
      "...V..V...",
      ".C..RR..C.",
      "..V....V..",
    ],
    reef: [["bastion", 1, 3], ["pike", 0, 1], ["mira", 0, 5], ["clamp", 1, 2]],
    silt: [["maw", 8, 3], ["eel", 9, 1], ["urchin", 7, 5], ["shark", 9, 5]],
  },
];

export function terrainAt(map, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return TERRAIN.R;
  return TERRAIN[map.rows[y][x]] || TERRAIN["."];
}
export function terrainChar(map, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return "R";
  return map.rows[y][x];
}
export function isBlocked(map, x, y) { return terrainAt(map, x, y).cost >= 99; }
