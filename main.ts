// Glassreef Tactics entrypoint: hands the static game, its screenshots and
// the judge dossier to the grader output directory. Run: node main.ts
import { cpSync, mkdirSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const root = dirname(fileURLToPath(import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR || "/output";

mkdirSync(output, { recursive: true });
for (const dir of ["game", "screenshots"]) {
  const dest = join(output, dir);
  if (existsSync(dest)) rmSync(dest, { recursive: true, force: true });
  cpSync(join(root, dir), dest, { recursive: true });
}

const dossier = buildDossier(root, { text_max_bytes: 163840 });
writeFileSync(join(output, "dossier.json"), dossier);
console.log("Glassreef Tactics: game, screenshots and dossier (" + dossier.length + " bytes) written to " + output);
