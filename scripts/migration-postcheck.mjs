#!/usr/bin/env node
/**
 * SYN-3C4 — scripts/migration-postcheck.mjs
 *
 * THE POST-DEPLOY STRUCTURAL GATE. Runs after `prisma migrate deploy` and before
 * the application build. It answers one question:
 *
 *     does the live database structurally equal the committed prisma/schema.prisma?
 *
 * WHY IT EXISTS (measured, evidence-a1-20261029T151330Z):
 *   M5 — `schema.prisma` edited with no migration: `migrate deploy` reports "No
 *        pending migrations" and ledger/repository reconciliation is CORRECT to
 *        say BASELINED. Only this gate sees it (150 bytes, naming the object).
 *   M6 — out-of-band DDL: the ledger is BYTE-IDENTICAL afterwards and
 *        reconciliation still reports BASELINED. Only this gate sees it.
 *   M4 — a legitimate forward migration leaves this gate EMPTY (32 bytes), and a
 *        second deploy is idempotent, so the gate is not noisy.
 *
 * DIRECTION AND INVOCATION (measured):
 *   M1  database -> datamodel is the correct direction: a missing object yields
 *       CREATE, an extra object yields DROP, and nothing is executed.
 *   M1d `--from-schema-datasource` contacted DIRECT_URL (24 statements) and NOT
 *       DATABASE_URL (0 statements), proved from the server's own statement log.
 *       It is also the only form that keeps the URL OUT OF ARGV.
 *   M2  identical -> 0, drift -> 2, failure -> 1 with `--exit-code`; M2i showed
 *       exit 2 is overloaded in Prisma's wider convention, so the EMITTED SCRIPT
 *       is the drift signal and the exit code is independent corroboration.
 *
 * THE EMITTED SQL IS EVIDENCE ONLY. This file spawns exactly one program,
 * `prisma migrate diff`, through execFile with an argv array and no shell. It
 * contains no path that executes, stores or forwards the SQL it receives.
 */
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseUrl, urlsAgree, redact } from './migration-common.mjs';

const ARGV = process.argv.slice(2);
const JSONOUT = ARGV.includes('--json');
const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = existsSync(resolve(process.cwd(), 'prisma/schema.prisma'))
  ? resolve(process.cwd())
  : resolve(here, '..');
const SCHEMA = join(repoRoot, 'prisma', 'schema.prisma');

function out(...a) { if (!JSONOUT) console.error(...a); }
function die(code, detail, extra = {}) {
  const payload = Object.assign({ ok: false, state: code, detail: redact(detail) }, extra);
  if (JSONOUT) console.log(JSON.stringify(payload));
  else console.error(`ABORT [${code}] ${redact(detail)}`);
  process.exit(1);
}
function pass(detail, extra = {}) {
  const payload = Object.assign({ ok: true, state: 'STRUCTURALLY_EQUAL', detail }, extra);
  if (JSONOUT) console.log(JSON.stringify(payload));
  else out(`[postcheck] PASS — ${detail}`);
  process.exit(0);
}

/* ------------------------------------------------------------ preconditions */
if (!existsSync(SCHEMA)) die('SCHEMA_MISSING', `prisma/schema.prisma not found at ${SCHEMA}`);
const direct = (process.env.DIRECT_URL || '').trim();
const pooled = (process.env.DATABASE_URL || '').trim();
if (!direct) {
  die('DIRECT_URL_REQUIRED',
      'DIRECT_URL is not set. Prisma 5.22 was MEASURED to read directUrl for --from-schema-datasource, so the structural gate has no authoritative endpoint without it');
}
const t = parseUrl(direct, 'DIRECT_URL');
if (!t.ok) die(t.code, t.detail);
if (pooled) {
  const p = parseUrl(pooled, 'DATABASE_URL');
  if (!p.ok) die(p.code, p.detail);
  const agree = urlsAgree(t, p);
  if (!agree.ok) die(agree.code, agree.detail);
}
out(`[postcheck] target ${t.label} / ${t.db} (user and password withheld)`);

/* --------------------------------------------------------------- the tool -- */
const localBin = join(repoRoot, 'node_modules', '.bin', 'prisma');
const PRISMA = existsSync(localBin) ? localBin : 'prisma';

function runDiff(extraArgs) {
  const args = ['migrate', 'diff',
    '--from-schema-datasource', SCHEMA,   /* the LIVE database, via directUrl — no URL in argv */
    '--to-schema-datamodel', SCHEMA,      /* the committed models */
    ...extraArgs];
  return new Promise((res) => {
    execFile(PRISMA, args, { cwd: repoRoot, maxBuffer: 32 * 1024 * 1024, windowsHide: true },
      (err, stdout, stderr) => res({
        code: err && typeof err.code === 'number' ? err.code : (err ? 1 : 0),
        spawnError: err && err.code !== undefined && typeof err.code !== 'number' ? String(err.code) : null,
        stdout: String(stdout || ''), stderr: String(stderr || ''),
      }));
  });
}

/** A migration script with every comment and blank line removed. Prisma's
 *  measured no-drift output is exactly `-- This is an empty migration.`; any
 *  real statement survives this stripping. */
function strip(sql) {
  return sql.split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '' && !l.startsWith('--'))
    .join('\n')
    .trim();
}

const main = async () => {
  /* ---- signal 1: the emitted script ---------------------------------------- */
  const a = await runDiff(['--script']);
  if (a.spawnError) die('POSTCHECK_TOOL_FAILURE', `could not run prisma migrate diff (${a.spawnError})`);
  if (a.stderr.trim() !== '') {
    die('POSTCHECK_TOOL_FAILURE', `prisma migrate diff wrote to stderr: ${a.stderr.trim().split('\n')[0]}`,
        { exitCode: a.code });
  }
  if (a.code !== 0) die('POSTCHECK_TOOL_FAILURE', `prisma migrate diff --script exited ${a.code}`, { exitCode: a.code });
  const body = strip(a.stdout);
  const emptyByScript = body === '';

  /* ---- signal 2: --exit-code, independent of the script (Architect R2) ----- */
  const b = await runDiff(['--exit-code']);
  if (b.spawnError) die('POSTCHECK_TOOL_FAILURE', `could not run the confirmation pass (${b.spawnError})`);
  if (b.stderr.trim() !== '') {
    die('POSTCHECK_TOOL_FAILURE', `the confirmation pass wrote to stderr: ${b.stderr.trim().split('\n')[0]}`, { exitCode: b.code });
  }
  if (b.code !== 0 && b.code !== 2) {
    die('POSTCHECK_TOOL_FAILURE', `the confirmation pass exited ${b.code}; measured semantics are 0=equal, 2=different, 1=error`, { exitCode: b.code });
  }
  const emptyByExitCode = b.code === 0;

  /* ---- the two signals must agree ----------------------------------------- */
  if (emptyByScript !== emptyByExitCode) {
    die('POSTCHECK_INCONSISTENT',
        `the two structural signals disagree: the emitted script is ${emptyByScript ? 'EMPTY' : 'NON-EMPTY'} while --exit-code returned ${b.code} (${emptyByExitCode ? 'equal' : 'different'})`,
        { scriptBytes: Buffer.byteLength(a.stdout), exitCode: b.code });
  }

  if (emptyByScript) {
    pass(`the live database structurally equals prisma/schema.prisma (empty diff, --exit-code ${b.code})`,
         { scriptBytes: Buffer.byteLength(a.stdout), exitCode: b.code });
  }

  /* ---- drift: print the emitted SQL as EVIDENCE, never execute it --------- */
  out('[postcheck] STRUCTURAL DRIFT — the live database does not match prisma/schema.prisma.');
  out('[postcheck] The SQL below is EVIDENCE ONLY. It is not executed by this gate,');
  out('[postcheck] and it must never be applied by hand: remediate with a new forward migration.');
  for (const line of a.stdout.split('\n')) out(`    ${redact(line)}`);
  die('POSTCHECK_STRUCTURAL_DRIFT',
      `prisma migrate diff emitted ${Buffer.byteLength(a.stdout)} bytes of corrective SQL (${body.split('\n').length} statement line(s)); --exit-code returned ${b.code}`,
      { scriptBytes: Buffer.byteLength(a.stdout), exitCode: b.code });
};

main().catch((e) => die('POSTCHECK_INTERNAL_ERROR', e && e.message ? e.message : 'unknown'));
