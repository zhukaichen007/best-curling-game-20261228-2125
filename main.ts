// Lanternlight Curling Club — entry program (Node 22+, standard library only).
//
// The game is the static site under game/ (open game/index.html in a desktop
// browser; it plays offline with no build step). This program hands the entry
// in: it copies game/ and screenshots/ from beside this file into the output
// directory ($MAKEFUN_OUTPUT_DIR, or /output in the grader) and writes
// dossier.json there with the vendored make.fun library.
//
// The output directory itself is never removed or re-permissioned: in the
// grader it is a root-owned mount and this program runs as an unprivileged
// user, so touching the directory itself would fail. Only its contents are
// cleared and rewritten, files mode 0644 and directories mode 0755.
//
// Local run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Create the output directory if it is missing. If it already exists (the
// grader's mount), recursive mkdir leaves it exactly as it is.
mkdirSync(out, { recursive: true });

// Clear only what is inside the output directory, never the directory itself.
for (const entry of readdirSync(out)) {
  rmSync(join(out, entry), { recursive: true, force: true });
}

// Copy a tree, normalising modes as we go: directories 0755, files 0644.
function copyTree(src: string, dst: string): void {
  mkdirSync(dst, { recursive: true });
  chmodSync(dst, 0o755);
  const entries = readdirSync(src, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const from = join(src, entry.name);
    const to = join(dst, entry.name);
    if (entry.isDirectory()) {
      copyTree(from, to);
    } else if (entry.isFile()) {
      writeFileSync(to, readFileSync(from), { mode: 0o644 });
      chmodSync(to, 0o644);
    } else {
      throw new Error(`main.ts: ${from} is not a plain file or directory`);
    }
  }
}

copyTree(join(here, 'game'), join(out, 'game'));
if (existsSync(join(here, 'screenshots'))) {
  copyTree(join(here, 'screenshots'), join(out, 'screenshots'));
} else {
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  chmodSync(join(out, 'screenshots'), 0o755);
}

// The scorer's caps: at most 4 screenshots of 256 KiB, a bounded game tree,
// and a text budget for the dossier's source listing.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  const dossierPath = join(out, 'dossier.json');
  writeFileSync(dossierPath, dossier, { mode: 0o644 });
  chmodSync(dossierPath, 0o644);
  const size = statSync(dossierPath).size;
  console.log(`main.ts: wrote ${dossierPath} (${size} bytes)`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
