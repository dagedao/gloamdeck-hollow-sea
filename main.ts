// Gloamdeck entry program: hands the static game to the grader.
// Copies game/ and screenshots/ into the output directory and writes
// dossier.json with the kit's buildDossier, byte for byte as the gate
// rebuilds it. Runs on Node 22 with no dependencies and exits when done.
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

mkdirSync(outputDir, { recursive: true });
for (const part of ["game", "screenshots"]) {
  const destination = join(outputDir, part);
  rmSync(destination, { recursive: true, force: true });
  cpSync(join(repoRoot, part), destination, { recursive: true });
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
});
writeFileSync(join(outputDir, "dossier.json"), dossier);
console.log(`gloamdeck: handed in game/ + screenshots/, dossier.json ${dossier.length} bytes, lantern lit`);
