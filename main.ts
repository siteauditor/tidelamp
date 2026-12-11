// Tidelamp hand-in program (Node 22, standard library only).
//
// It copies the playable game (game/) and its screenshots (screenshots/) from this repository into the
// output directory, then writes dossier.json there with the vendored make.fun library. Every directory
// walk is sorted and nothing depends on time or randomness, so two runs write identical bytes.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The grader runs it with the repository read-only at /bot and /output writable.

import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The scorer's caps: only text_max_bytes changes the bytes, the rest refuse what the gate would refuse. */
const gateCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Copy `from` into `to`, directories first-made 0755 and files 0644, visiting names in code-unit order. */
function copyTreeSorted(from: string, to: string): number {
  mkdirSync(to, { recursive: true, mode: 0o755 });
  chmodSync(to, 0o755);
  let copied = 0;
  const names = readdirSync(from).sort();
  for (const name of names) {
    const source = join(from, name);
    const target = join(to, name);
    const info = lstatSync(source);
    if (info.isSymbolicLink()) throw new Error(`main.ts: ${source} is a symbolic link; game/ holds plain files only`);
    if (info.isDirectory()) {
      copied += copyTreeSorted(source, target);
    } else if (info.isFile()) {
      copyFileSync(source, target);
      chmodSync(target, 0o644);
      copied += 1;
    }
  }
  return copied;
}

/**
 * Problems with screenshots/ that the gate would refuse: 3 to 4 PNG or JPEG files with plain names, each at
 * most 256 KiB. Checked before anything is copied so a bad shot fails with a plain message.
 */
function screenshotProblems(dir: string): string[] {
  if (!existsSync(dir)) return ['screenshots/ is missing'];
  const shots = readdirSync(dir).filter((name) => !name.startsWith('.')).sort();
  const problems: string[] = [];
  if (shots.length < 3 || shots.length > 4) problems.push(`screenshots/ holds ${shots.length} images; it needs 3 or 4`);
  for (const name of shots) {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(name)) problems.push(`${name}: use letters, digits, '.', '_' and '-' only`);
    if (!/\.(png|jpe?g)$/i.test(name)) problems.push(`${name}: not a PNG or JPEG`);
    const size = lstatSync(join(dir, name)).size;
    if (size > gateCaps.screenshots.max_bytes) problems.push(`${name}: ${size} bytes, over ${gateCaps.screenshots.max_bytes}`);
  }
  return problems;
}

/** Hand in game/ and screenshots/, then write the dossier the judge reads. Returns the exit code. */
function handIn(): number {
  process.umask(0o022);
  const problems = screenshotProblems(join(repoRoot, 'screenshots'));
  if (problems.length > 0) {
    console.error(`main.ts: screenshots/ would be refused:\n  ${problems.join('\n  ')}`);
    return 1;
  }
  mkdirSync(outputDir, { recursive: true, mode: 0o755 });
  const gameFiles = copyTreeSorted(join(repoRoot, 'game'), join(outputDir, 'game'));
  const shotsDir = join(repoRoot, 'screenshots');
  const shotFiles = existsSync(shotsDir) ? copyTreeSorted(shotsDir, join(outputDir, 'screenshots')) : 0;
  try {
    const dossier = buildDossier(outputDir, gateCaps);
    writeFileSync(join(outputDir, 'dossier.json'), dossier, { mode: 0o644 });
  } catch (error) {
    if (!(error instanceof DossierError)) throw error;
    console.error(`main.ts: no dossier.json written (${gameFiles} game files, ${shotFiles} screenshots): ${error.message}`);
    return 1;
  }
  return 0;
}

process.exitCode = handIn();
