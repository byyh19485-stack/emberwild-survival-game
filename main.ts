// Emberwild — Survive the Long Night: entrypoint that hands the game to the grader.
//
// The game itself is the static site in game/ (plain HTML/CSS/JS, no build step, no network).
// This program stages game/ and screenshots/ into the output directory the grader names
// (MAKEFUN_OUTPUT_DIR, /output inside the grading container), then asks the vendored
// make.fun library to summarise the staged tree into dossier.json and writes those bytes
// back verbatim — the grader re-runs this file and compares its dossier with the one in
// the repository, so nothing here may pretty-print, reorder or otherwise touch them.
//
// Run locally the same way the grader does:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

// The scorer's caps for this competition; buildDossier refuses anything over them, and the
// diagnostic printer further down quotes the same numbers back when it explains a refusal.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const sourceDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Copy one asset folder (game/ or screenshots/) from beside this file into the output. */
function stageFolder(name: 'game' | 'screenshots', required: boolean): void {
  const from = join(sourceDir, name);
  if (!existsSync(from)) {
    if (required) throw new Error(`entry is incomplete: ${name}/ is missing beside main.ts`);
    return;
  }
  const into = join(outputDir, name);
  mkdirSync(into, { recursive: true });
  cpSync(from, into, { recursive: true });
}

/** Count files and total bytes under a directory, for the run summary and refusal report. */
function measureTree(dir: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  const pending = [dir];
  while (pending.length > 0) {
    const current = pending.pop()!;
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) pending.push(path);
      else if (entry.isFile()) {
        files += 1;
        bytes += statSync(path).size;
      }
    }
  }
  return { files, bytes };
}

/**
 * Explain, in this entry's own words, why the staged tree is over a cap: what game/ and
 * screenshots/ actually measure against each limit buildDossier enforces. buildDossier
 * stops at its first refusal; this walks the whole tree so one run reports every problem.
 */
function explainRefusal(error: DossierError): string {
  const game = measureTree(join(outputDir, 'game'));
  const shotsDir = join(outputDir, 'screenshots');
  const shotNames = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort()
    : [];
  const lines = [
    `emberwild: dossier refused — ${error.message}`,
    `  game/: ${game.files} files, ${game.bytes} bytes (limits: ${CAPS.game_max_files} files, ${CAPS.game_max_bytes} bytes, paths up to ${CAPS.game_path_max_bytes} bytes)`,
    `  screenshots/: ${shotNames.length} image(s) (limit ${CAPS.screenshots.max})`,
  ];
  for (const name of shotNames) {
    const size = statSync(join(shotsDir, name)).size;
    if (size > CAPS.screenshots.max_bytes) {
      lines.push(`  screenshots/${name}: ${size} bytes, over the ${CAPS.screenshots.max_bytes}-byte limit`);
    }
  }
  return lines.join('\n');
}

function main(): void {
  // The page the browser (and the grader's completeness check) opens must be there.
  if (!existsSync(join(sourceDir, 'game', 'index.html'))) {
    throw new Error('entry is incomplete: game/index.html is missing');
  }
  mkdirSync(outputDir, { recursive: true });
  stageFolder('game', true);
  stageFolder('screenshots', true);

  let dossier: string;
  try {
    dossier = buildDossier(outputDir, CAPS);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(explainRefusal(err));
    process.exitCode = 1;
    return;
  }
  // Verbatim on purpose: the grader's re-run must reproduce these exact bytes.
  writeFileSync(join(outputDir, 'dossier.json'), dossier);

  const game = measureTree(join(outputDir, 'game'));
  console.log(
    `emberwild: staged ${game.files} game files (${game.bytes} bytes); dossier.json is ${Buffer.byteLength(dossier)} bytes`,
  );
}

main();
