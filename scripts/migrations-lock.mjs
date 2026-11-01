#!/usr/bin/env node
/**
 * SYN-3C4 — scripts/migrations-lock.mjs
 *
 * The INTENTIONAL generator for prisma/migrations/MIGRATIONS.lock.
 *
 * This is the only thing in the repository that writes the manifest, it is run
 * by a human (`npm run migrations:lock`), and it is deliberately absent from
 * every build script. The build VERIFIES the manifest; it never writes it. A
 * build that can rewrite its own authority has none.
 *
 *   npm run migrations:lock              regenerate the manifest
 *   node scripts/migrations-lock.mjs --check   verify only; exit 1 if it differs
 *
 * Refuses to run when CI or VERCEL is set (Architect ruling R3).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOCK_NAME, lockText, parseLock, readTree, BASELINE_NAME } from './migration-common.mjs';

const ARGV = process.argv.slice(2);
const CHECK = ARGV.includes('--check');
const PINNED_BASELINE_SHA256 = '2be77085095412e541ac34a1ce9543e6227b6307217eaf820bd73bc57ea5cf8e';

function die(code, detail) { console.error(`ABORT [${code}] ${detail}`); process.exit(code === 'LOCK_GENERATION_REFUSED_IN_CI' ? 2 : 1); }

/* R3: never in an automated environment. */
for (const v of ['CI', 'VERCEL', 'VERCEL_ENV', 'GITHUB_ACTIONS']) {
  if ((process.env[v] || '').trim() !== '') {
    die('LOCK_GENERATION_REFUSED_IN_CI', `${v} is set; ${LOCK_NAME} is generated intentionally by a developer and reviewed in Git, never by a build`);
  }
}

const here = dirname(fileURLToPath(import.meta.url));
const dir = existsSync(resolve(process.cwd(), 'prisma/migrations'))
  ? resolve(process.cwd(), 'prisma/migrations')
  : resolve(here, '..', 'prisma/migrations');
if (!existsSync(dir)) die('MIGRATIONS_DIR_MISSING', dir);

const { entries, problems } = readTree(dir);
if (problems.length) die('MIGRATION_TREE_UNEXPECTED', problems.join('; ') + ' — refusing to pin an unexpected tree');
if (!entries.length) die('MIGRATION_TREE_EMPTY', 'no migration directories found');
const base = entries.find(([n]) => n === BASELINE_NAME);
if (!base) die('BASELINE_ABSENT', `${BASELINE_NAME} is not in the migration tree`);
if (base[1] !== PINNED_BASELINE_SHA256) {
  die('BASELINE_PIN_MISMATCH', `${BASELINE_NAME} is ${base[1]} but the committed pin is ${PINNED_BASELINE_SHA256}; refusing to pin a baseline that is not the certified one`);
}

const lockPath = join(dir, LOCK_NAME);
const next = lockText(entries);
const prev = existsSync(lockPath) ? readFileSync(lockPath, 'utf8') : null;

if (prev === next) { console.log(`${LOCK_NAME} is already exact (${entries.length} migration(s))`); process.exit(0); }

const before = prev === null ? [] : (parseLock(lockPath).entries || []);
const B = new Map(before), N = new Map(entries);
for (const [n, h] of entries) {
  if (!B.has(n)) console.log(`  + ${n}  ${h}`);
  else if (B.get(n) !== h) console.log(`  ! ${n}  ${B.get(n)} -> ${h}   <-- an EXISTING migration changed: review this`);
}
for (const [n] of before) if (!N.has(n)) console.log(`  - ${n}  (removed)`);

if (CHECK) { console.error(`ABORT [MIGRATION_MANIFEST_STALE] ${LOCK_NAME} does not match the migration tree; run: npm run migrations:lock`); process.exit(1); }
writeFileSync(lockPath, next, { encoding: 'utf8' });
console.log(`wrote ${LOCK_NAME} — ${entries.length} migration(s), ${Buffer.byteLength(next)} bytes`);
console.log('Commit it together with the migration it pins, and review the lines above.');
