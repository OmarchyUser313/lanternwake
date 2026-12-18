// LANTERNWAKE — A Duel of Tides
// Builds the make.fun submission: copies game/ and screenshots/ beside this file
// into the output directory, then writes dossier.json with the kit library.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, readGameTree } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outDir, { recursive: true });

for (const dir of ['game', 'screenshots']) {
  const src = join(here, dir);
  if (!existsSync(src)) {
    if (dir === 'game') {
      throw new Error(`LANTERNWAKE: ${dir}/ must sit beside main.ts`);
    }
    console.warn(`LANTERNWAKE: no ${dir}/ beside main.ts; the dossier needs 3-4 captures there.`);
    continue;
  }
  cpSync(src, join(outDir, dir), { recursive: true });
}

// Report what game/ contains before hashing it into the dossier.
const tree = readGameTree(join(outDir, 'game'), {
  game_max_files: caps.game_max_files,
  game_max_bytes: caps.game_max_bytes,
  game_path_max_bytes: caps.game_path_max_bytes,
});
const sources = tree.files.filter((f) => f.cls === 'source');
const assets = tree.files.filter((f) => f.cls !== 'source');
console.log(
  `LANTERNWAKE: game/ has ${sources.length} source files (${sources.reduce((n, f) => n + f.bytes, 0)} bytes), ` +
    `${assets.length} other files, ${tree.count} entries, ${tree.totalBytes} bytes total.`,
);

const dossier = buildDossier(outDir, caps);
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(`LANTERNWAKE: wrote dossier.json (${dossier.byteLength} bytes) in ${outDir}`);
