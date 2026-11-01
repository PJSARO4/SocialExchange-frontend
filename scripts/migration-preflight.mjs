#!/usr/bin/env node
/**
 * SYN-3C4 — migration-preflight.mjs
 * Candidate replacement for scripts/prisma-baseline.js
 *
 * VERIFY-ONLY. This file contains NO statement that writes to the database:
 * no DDL, no DML, no `migrate resolve`, no `db push`. It opens a read-only
 * transaction, classifies the target database from its STRUCTURE, and either
 * lets the build continue or fails it. The one-time baseline resolve lives in a
 * separate, human-gated utility and is deliberately absent from this file.
 *
 * It uses `pg` (a production dependency) rather than the Prisma CLI, so it
 * cannot be defeated by a Prisma engine download failure.
 *
 * A1 (Slice 2C, measured in evidence-a1-20261029T151330Z) added two things:
 *   1. prisma/migrations/MIGRATIONS.lock is verified BEFORE any database is
 *      contacted, because Prisma 5.22 was proved to execute a MODIFIED PENDING
 *      migration and record the modified checksum — so the ledger cannot
 *      establish the intended bytes of a pending migration; the repository must.
 *   2. the verdict now comes from LEDGER/REPOSITORY RECONCILIATION rather than
 *      from a frozen structural fingerprint, so the system survives years of
 *      legitimate forward migrations. Structural equality after deploy is the
 *      job of scripts/migration-postcheck.mjs.
 *
 *   node scripts/migration-preflight.mjs                 reconcile; exit 0 only on
 *                                                        EMPTY, BASELINED or BASELINED_PENDING_FORWARD
 *   node scripts/migration-preflight.mjs --fingerprint-only   print records + digest, exit 0
 *   node scripts/migration-preflight.mjs --emit-tsv <dir>     write capture-shaped TSVs
 *   node scripts/migration-preflight.mjs --json               machine-readable verdict
 *
 * Environment:
 *   DIRECT_URL     the URL Prisma Migrate acts on. Preferred.
 *   DATABASE_URL   the pooled/app URL. If both are set they must resolve to the
 *                  same host:port/database or the preflight FAILS CLOSED.
 *   SYN3C4_BASELINE_FILE   OPTIONAL. When set and non-empty it is the ONLY
 *                  baseline path considered (A-SEM); its absence is a
 *                  fail-closed error, never a fall-back.
 *   SYN3C4_ORACLE_FINGERPRINT   OPTIONAL CORROBORATION ONLY (A1). No state
 *                  depends on it. When set and non-empty the structural
 *                  fingerprint is computed and MUST match (ORACLE_MISMATCH,
 *                  fail closed); when unset it is neither required nor
 *                  consulted. The frozen oracle belongs to the one-time
 *                  baseline cutover procedure, not to routine builds.
 *
 * Credentials are never printed. Only a redacted fingerprint is logged.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
/* R1: ONE authoritative implementation of the security-critical shared rules.
 * The deny-list, the URL rules, the migration-tree reader, the MIGRATIONS.lock
 * format and the reconciliation state machine live in migration-common.mjs and
 * are imported by the pre-gate, the post-gate and the lock generator alike. */
import {
  BASELINE_NAME, LEGACY_LEDGER, LOCK_NAME, PROCEED_STATES, RECONCILE_STATES,
  parseUrl as parseUrlShared, reconcile, readTree, urlsAgree, verifyLock,
} from './migration-common.mjs';

const ARGV = process.argv.slice(2);
const FLAG = (n) => ARGV.includes(n);
const OPT = (n) => { const i = ARGV.indexOf(n); return i >= 0 ? ARGV[i + 1] : undefined; };

const INFRA_TABLES = new Set(['_prisma_migrations']);

/* DENY_ENDPOINTS, LEGACY_LEDGER (now checksum-pinned) and BASELINE_NAME are
 * imported from migration-common.mjs so there is exactly one copy of each. */

/* ===========================================================================
 * CANONICAL BASELINE HASH PIN  (Slice 2C Phase 1, Attempt #1 finding)
 * ---------------------------------------------------------------------------
 * Attempt #1 PROVED that `prisma migrate deploy` 5.22.0 does NOT verify the
 * checksum of an already-applied migration: 0_init was applied, migration.sql
 * was then modified, and deploy returned exit 0 with "No pending migrations to
 * apply." Prisma therefore does not protect the baseline's bytes on the
 * production path, so this program does.
 *
 * The pin is reviewable in Git. It is never auto-generated and never
 * auto-accepted. Changing the baseline after certification requires explicit
 * architectural recertification or a new forward migration. There is
 * deliberately NO bypass flag.
 * ======================================================================== */
const PINNED_BASELINE_SHA256 = '2be77085095412e541ac34a1ce9543e6227b6307217eaf820bd73bc57ea5cf8e';   // <- set in the cutover commit
const SENTINEL = 'PENDING_CERTIFICATION';
const HEX64 = /^[0-9a-f]{64}$/;

/* Deterministic baseline-path resolution contract (A-SEM, approved 2026-10-24).
 *
 * SYN3C4_BASELINE_FILE set and non-empty  -> EXPLICIT OPERATOR INTENT.
 *   That exact path is the ONLY candidate. If it does not exist the program
 *   fails closed with BASELINE_FILE_MISSING; it never falls through to <cwd> or
 *   to the script-relative path. (If it exists but its SHA-256 is not the
 *   committed pin, checkBaselinePin() below fails closed with
 *   BASELINE_HASH_MISMATCH. Both refusals happen before any database contact.)
 *
 * SYN3C4_BASELINE_FILE unset or empty     -> normal repository resolution:
 *   1. <cwd>/prisma/migrations/0_init/...  (repository layout; Vercel's cwd is the repo root)
 *   2. <script dir>/../prisma/migrations/0_init/...   (script invoked from elsewhere)
 *   First existing candidate wins; if neither exists the program fails closed
 *   and names both, so the failure is never ambiguous.
 *
 * Why: a silent fall-through turned an explicitly requested-but-missing
 * baseline into a different, merely discoverable one. Slice 2C Phase 2 measured
 * exactly that — a lab fixture that removed its own baseline was satisfied by
 * the repository copy through the script-relative candidate. Explicit intent
 * must never be widened. */
function resolveBaselineFile() {
  const rel = join('prisma', 'migrations', BASELINE_NAME, 'migration.sql');
  const envp = (process.env.SYN3C4_BASELINE_FILE || '').trim();
  const here = dirname(fileURLToPath(import.meta.url));
  if (envp) {
    /* explicit intent: this path, or nothing */
    const only = { src: 'SYN3C4_BASELINE_FILE', path: isAbsolute(envp) ? envp : resolve(process.cwd(), envp) };
    if (existsSync(only.path)) return only;
    die('BASELINE_FILE_MISSING', `SYN3C4_BASELINE_FILE explicitly names ${only.path} and that file does not exist; refusing to fall back to any other candidate`);
  }
  const cands = [
    { src: 'cwd', path: resolve(process.cwd(), rel) },
    { src: 'script-relative', path: resolve(here, '..', rel) },
  ];
  for (const c of cands) if (existsSync(c.path)) return c;
  die('BASELINE_FILE_MISSING', 'none of the candidates exist: ' + cands.map((c) => `${c.src}=${c.path}`).join(' | '));
}

function checkBaselinePin() {
  /* NOTE: lowercasing the committed value made the sentinel branch unreachable in
   * the first cut of this function (a real defect, caught by the offline negative
   * tests). Compare the sentinel case-insensitively. */
  const committedRaw = String(PINNED_BASELINE_SHA256).trim();
  const committed = committedRaw.toLowerCase();
  const isSentinel = committed === SENTINEL.toLowerCase();
  const envPin = (process.env.SYN3C4_EXPECTED_BASELINE_SHA256 || '').trim().toLowerCase();
  let expected, pinSource;
  if (HEX64.test(committed)) {
    expected = committed; pinSource = 'committed';
    if (envPin && envPin !== expected) die('BASELINE_PIN_CONFLICT', 'the environment pin disagrees with the pin committed in this file; the committed pin is authoritative and cannot be overridden');
  } else if (isSentinel && HEX64.test(envPin)) {
    expected = envPin; pinSource = 'environment (lab, sentinel still in place)';
    out('[preflight] WARNING: the committed baseline pin is still the sentinel; using SYN3C4_EXPECTED_BASELINE_SHA256');
  } else {
    die('BASELINE_PIN_NOT_SET', 'no committed SHA-256 pin and no lab pin supplied; refusing to proceed with an unpinned canonical baseline');
  }
  const found = resolveBaselineFile();
  const bytes = readFileSync(found.path);
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual !== expected) {
    die('BASELINE_HASH_MISMATCH', `${BASELINE_NAME}/migration.sql is ${actual} but the pin is ${expected} — the canonical baseline has been modified since certification`);
  }
  out(`[preflight] baseline pin OK (${pinSource}) ${actual} — ${bytes.length} bytes, resolved via ${found.src}`);
  return { sha256: actual, bytes: bytes.length, source: found.src, pinSource };
}

/* The routine verdict comes from migration-common.mjs::reconcile(). The states
 * and the PROCEED set are defined there, once, and were measured case by case on
 * PostgreSQL 17.11 / Prisma 5.22.0 (MP1-MP18). The former fingerprint-based
 * classifier is deliberately gone from the routine path: it could not survive a
 * legitimate forward migration, which was Finding A1. The structural fingerprint
 * itself remains available through --fingerprint-only for the one-time cutover
 * procedure and for forensics. */

function out(...a) { if (!FLAG('--json')) console.error(...a); }   /* logs -> stderr, so stdout carries only records/JSON */
function die(code, detail = '', extra = {}) {
  /* Attempt #2 defect: this payload carried only {ok,state,detail}, so a
   * fail-closed verdict answered '?' to any queried diagnostic field. A caller
   * then compared a real digest to '?' and reported a structural change that had
   * not happened. The diagnostics are now carried on the fail-closed path too.
   * Exit behaviour is unchanged — this is observability, not safety. */
  const payload = Object.assign({ ok: false, state: code, detail }, extra || {});
  if (FLAG('--json')) console.log(JSON.stringify(payload));
  else console.error(`ABORT [${code}] ${detail}`);
  process.exit(1);
}

/* ------------------------------------------------------------------ URL ---- */
/* The rules live in migration-common.mjs and RETURN their verdict; this gate
 * turns a refusal into a fail-closed exit. */
function parseUrl(raw, which) {
  const r = parseUrlShared(raw, which);
  if (!r.ok) die(r.code, r.detail);
  return r;
}

/* ------------------------------------------------------------- manifest ---- */
/* Verified BEFORE any database contact: the repository's own bytes are the
 * authority over what a pending migration contains, and a build must not be
 * allowed to trust a database while the repository itself is unverified. */
function checkManifest() {
  const here = dirname(fileURLToPath(import.meta.url));
  const relDir = join('prisma', 'migrations');
  const cands = [resolve(process.cwd(), relDir), resolve(here, '..', relDir)];
  const dir = cands.find((d) => existsSync(d));
  if (!dir) die('MIGRATIONS_DIR_MISSING', 'none of the candidates exist: ' + cands.join(' | '));
  const v = verifyLock({ dir, pin: String(PINNED_BASELINE_SHA256).trim().toLowerCase() });
  if (!v.ok) die(v.code, `${v.detail} — the repository migration tree is not what ${LOCK_NAME} pins`);
  out(`[preflight] ${LOCK_NAME} OK — ${v.count} migration(s) pinned and byte-identical`);
  const tree = readTree(dir);
  return { dir, count: v.count, tree };
}

/* ----------------------------------------------------------- normalise ---- */
function defaultClass(expr) {
  if (!expr) return 'none';
  const e = String(expr).trim();
  if (/^CURRENT_TIMESTAMP$/i.test(e) || /^now\(\)$/i.test(e)) return 'now';
  let m;
  if ((m = e.match(/^'([^']*)'::"[A-Za-z_][A-Za-z0-9_]*"$/))) return 'enum-literal:' + m[1];
  if ((m = e.match(/^'([^']*)'::(text|character varying(\(\d+\))?|bpchar)$/))) return 'literal-text:' + m[1];
  if (/^-?\d+$/.test(e)) return 'literal-int:' + e;
  if (/^-?\d+\.\d+$/.test(e)) return 'literal-num:' + e;
  if (/^(true|false)$/i.test(e)) return 'literal-bool:' + e.toLowerCase();
  if (/^'[^']*'::numeric$/.test(e) || /^\(?-?[\d.]+\)?::numeric$/.test(e)) return 'literal-num:' + e.replace(/[^0-9.\-]/g, '');
  if (/^ARRAY\[/.test(e) || /\[\]$/.test(e)) return 'literal-array';
  if (e.includes('nextval(')) return 'sequence';
  return 'expression:' + e.replace(/\s+/g, ' ');
}
const sq = (s) => String(s).replace(/\s+/g, ' ').trim();

/* ------------------------------------------------------------- queries ---- */
const Q = {
  relations: `SELECT n.nspname, c.relname, c.relkind, c.relpersistence, c.relrowsecurity::text, c.relreplident
              FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
              WHERE c.relkind IN ('r','p','v','m','S','f')
                AND n.nspname NOT LIKE 'pg\\_%' AND n.nspname <> 'information_schema'
              ORDER BY 1,3,2`,
  columns:   `SELECT n.nspname, c.relname, a.attnum, a.attname, format_type(a.atttypid,a.atttypmod),
                     a.attnotnull::text, COALESCE(pg_get_expr(d.adbin,d.adrelid,true),''),
                     COALESCE(NULLIF(a.attidentity,''),'-'), COALESCE(NULLIF(a.attgenerated,''),'-'),
                     COALESCE(co.collname,'')
              FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid
              JOIN pg_namespace n ON n.oid=c.relnamespace
              LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
              LEFT JOIN pg_collation co ON co.oid=a.attcollation AND co.collname <> 'default'
              WHERE a.attnum>0 AND NOT a.attisdropped AND c.relkind IN ('r','p','v','m')
                AND n.nspname NOT LIKE 'pg\\_%' AND n.nspname <> 'information_schema'
              ORDER BY 1,2,3`,
  enums:     `SELECT n.nspname, t.typname, e.enumsortorder, e.enumlabel
              FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace
              JOIN pg_enum e ON e.enumtypid=t.oid
              WHERE n.nspname NOT LIKE 'pg\\_%' AND n.nspname <> 'information_schema'
              ORDER BY 1,2,3`,
  domains:   `SELECT n.nspname, t.typname, t.typtype,
                     CASE WHEN t.typtype='d' THEN format_type(t.typbasetype,t.typtypmod) ELSE '' END,
                     CASE WHEN t.typtype='d' THEN COALESCE(t.typdefault,'') ELSE '' END, t.typnotnull::text
              FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace
              WHERE t.typtype IN ('d','c','r')
                AND n.nspname NOT LIKE 'pg\\_%' AND n.nspname <> 'information_schema'
                AND NOT EXISTS (SELECT 1 FROM pg_class c WHERE c.oid=t.typrelid AND c.relkind<>'c')
              ORDER BY 1,2`,
  cons:      `SELECT n.nspname, rel.relname, con.conname, con.contype, con.confupdtype, con.confdeltype,
                     pg_get_constraintdef(con.oid,true)
              FROM pg_constraint con JOIN pg_class rel ON rel.oid=con.conrelid
              JOIN pg_namespace n ON n.oid=rel.relnamespace
              WHERE n.nspname NOT LIKE 'pg\\_%' AND n.nspname <> 'information_schema'
              ORDER BY 1,2,4,3`,
  indexes:   `SELECT n.nspname, c.relname, ic.relname, i.indisunique::text, i.indisprimary::text,
                     i.indisvalid::text, (i.indpred IS NOT NULL)::text, (i.indexprs IS NOT NULL)::text,
                     pg_get_indexdef(i.indexrelid)
              FROM pg_index i JOIN pg_class c ON c.oid=i.indrelid JOIN pg_class ic ON ic.oid=i.indexrelid
              JOIN pg_namespace n ON n.oid=c.relnamespace
              WHERE n.nspname NOT LIKE 'pg\\_%' AND n.nspname <> 'information_schema'
              ORDER BY 1,2,3`,
  triggers:  `SELECT n.nspname, c.relname, t.tgname, t.tgenabled, pg_get_triggerdef(t.oid,true)
              FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
              WHERE NOT t.tgisinternal AND n.nspname NOT LIKE 'pg\\_%' AND n.nspname <> 'information_schema'
              ORDER BY 1,2,3`,
  routines:  `SELECT n.nspname, p.proname, pg_get_function_identity_arguments(p.oid), l.lanname, p.prokind,
                     COALESCE(format_type(p.prorettype,NULL),''), substr(md5(COALESCE(p.prosrc,'')),1,16),
                     length(COALESCE(p.prosrc,''))
              FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace JOIN pg_language l ON l.oid=p.prolang
              WHERE n.nspname NOT LIKE 'pg\\_%' AND n.nspname <> 'information_schema'
              ORDER BY 1,2,3`,
  policies:  `SELECT schemaname, tablename, policyname, permissive, cmd, COALESCE(qual,''), COALESCE(with_check,'')
              FROM pg_policies WHERE schemaname NOT LIKE 'pg\\_%' AND schemaname <> 'information_schema'
              ORDER BY 1,2,3`,
  sequences: `SELECT n.nspname, c.relname, s.seqtypid::regtype::text, s.seqstart, s.seqincrement,
                     s.seqmax, s.seqmin, s.seqcache, s.seqcycle::text
              FROM pg_sequence s JOIN pg_class c ON c.oid=s.seqrelid JOIN pg_namespace n ON n.oid=c.relnamespace
              WHERE n.nspname NOT LIKE 'pg\\_%' AND n.nspname <> 'information_schema' ORDER BY 1,2`,
  views:     `SELECT n.nspname, c.relname, c.relkind, pg_get_viewdef(c.oid,true)
              FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
              WHERE c.relkind IN ('v','m') AND n.nspname NOT LIKE 'pg\\_%' AND n.nspname <> 'information_schema'
              ORDER BY 1,2`,
  ledgerX:   `SELECT (to_regclass('public._prisma_migrations') IS NOT NULL)::text AS present`,
  ledger:    `SELECT migration_name, checksum, applied_steps_count,
                     (finished_at IS NOT NULL)::text AS finished,
                     (rolled_back_at IS NOT NULL)::text AS rolled_back,
                     (logs IS NOT NULL)::text AS has_logs
              FROM public._prisma_migrations ORDER BY started_at, migration_name`,
  session:   `SELECT current_setting('server_version') v, current_setting('server_version_num') vn,
                     current_database() db, current_setting('transaction_read_only') ro`,
};

/* ----------------------------------------------------------- fingerprint -- */
function buildRecords(r) {
  const rec = [];
  const ordinals = [];
  const app = new Set();
  for (const x of r.relations) {
    if (x[0] !== 'public') { rec.push(`NONPUBLIC_RELATION\t${x[0]}\t${x[1]}\t${x[2]}`); continue; }
    if (x[2] === 'r' && !INFRA_TABLES.has(x[1])) { app.add(x[1]); rec.push(`TABLE\t${x[1]}\trls=${x[4]}`); }
    else if (['v','m','S','f'].includes(x[2]) && !INFRA_TABLES.has(x[1])) rec.push(`UNEXPECTED_RELKIND\t${x[1]}\t${x[2]}`);
  }
  for (const x of r.columns) {
    if (x[0] !== 'public' || INFRA_TABLES.has(x[1]) || !app.has(x[1])) continue;
    rec.push(`COLUMN\t${x[1]}\t${x[2]}\t${x[3]}\t${x[4]}\tnotnull=${x[5]}\tdefault=${defaultClass(x[6])}\tidentity=${x[7]}\tgenerated=${x[8]}\tcollation=${x[9] || '-'}`);
    ordinals.push(`ORDINAL\t${x[1]}\t${String(x[2]).padStart(5, '0')}\t${x[3]}`);
  }
  const enums = new Map();
  for (const x of r.enums) {
    if (x[0] !== 'public') continue;
    if (!enums.has(x[1])) enums.set(x[1], []);
    enums.get(x[1]).push([Number(x[2]), x[3]]);
  }
  for (const name of [...enums.keys()].sort()) {
    const vals = enums.get(name).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
    rec.push(`ENUM\t${name}\t${vals.join(',')}`);
  }
  for (const x of r.cons) {
    if (x[0] !== 'public' || INFRA_TABLES.has(x[1]) || !app.has(x[1])) continue;
    const defn = sq(x[6]), t = x[3], U = defn.toUpperCase();
    if (t === 'p') rec.push(`PK\t${x[1]}\t${x[2]}\t${defn}`);
    else if (t === 'u') rec.push(`UNIQUE_CONSTRAINT\t${x[1]}\t${x[2]}\t${defn}`);
    else if (t === 'c') rec.push(`CHECK\t${x[1]}\t${x[2]}\t${defn}`);
    else if (t === 'f') {
      const mm = defn.match(/ON DELETE SET NULL\s*\(([^)]*)\)/i);
      const setnull = mm ? mm[1].replace(/[\s"]/g, '') : '';
      let od = 'NO ACTION';
      for (const [p, v] of [['ON DELETE CASCADE','CASCADE'],['ON DELETE SET NULL','SET NULL'],['ON DELETE RESTRICT','RESTRICT'],['ON DELETE SET DEFAULT','SET DEFAULT']]) if (U.includes(p)) { od = v; break; }
      let ou = 'NO ACTION';
      for (const [p, v] of [['ON UPDATE CASCADE','CASCADE'],['ON UPDATE SET NULL','SET NULL'],['ON UPDATE RESTRICT','RESTRICT'],['ON UPDATE SET DEFAULT','SET DEFAULT']]) if (U.includes(p)) { ou = v; break; }
      const cols = defn.match(/FOREIGN KEY\s*\(([^)]*)\)/i);
      const ref = defn.match(/REFERENCES\s+([^\s(]+)\s*\(([^)]*)\)/i);
      rec.push(`FK\t${x[1]}\t${x[2]}\tcols=${cols ? cols[1].replace(/[\s"]/g,'') : ''}\tref=${ref ? ref[1].replace(/"/g,'') + '(' + ref[2].replace(/[\s"]/g,'') + ')' : ''}\tonDelete=${od}\tonUpdate=${ou}\tsetnullCols=${setnull || '-'}`);
    } else rec.push(`OTHER_CONSTRAINT\t${x[1]}\t${x[2]}\t${t}\t${defn}`);
  }
  for (const x of r.indexes) {
    if (x[0] !== 'public' || INFRA_TABLES.has(x[1]) || !app.has(x[1])) continue;
    rec.push(`INDEX\t${x[1]}\t${x[2]}\tunique=${x[3]}\tprimary=${x[4]}\tvalid=${x[5]}\tpartial=${x[6]}\texpr=${x[7]}\t${sq(x[8])}`);
  }
  for (const [rows, cls] of [[r.domains,'DOMAIN_OR_COMPOSITE'],[r.triggers,'TRIGGER'],[r.routines,'ROUTINE'],
                             [r.policies,'RLS_POLICY'],[r.sequences,'SEQUENCE'],[r.views,'VIEW']]) {
    const keep = rows.filter((x) => x[0] === 'public' && !(x[1] && INFRA_TABLES.has(x[1])));
    if (!keep.length) rec.push(`ABSENT\t${cls}`);
    else for (const x of keep) rec.push(`PRESENT_${cls}\t` + x.slice(1).map(sq).join('\t'));
  }
  rec.sort();
  /* SX_FINGERPRINT_v2 — canonical structural identity.
   * v2 is v1 with the physical COLUMN ordinal (pg_attribute.attnum) removed.
   * Attempt #1 proved production and a from-empty replay of the generated
   * baseline differ ONLY by ordinal permutation in 3 of 36 tables, and that
   * production's attnum space contains HOLES left by historically dropped
   * columns (FeedMetricsHistory has no 7/8/9) which no CREATE TABLE can
   * reproduce. Ordinal position is historical layout, not identity.
   * v1 remains computable, and ordinals remain separately observable. */
  const rec2 = rec.map((line) => {
    if (!line.startsWith('COLUMN\t')) return line;
    const q = line.split('\t');
    return [q[0], q[1], ...q.slice(3)].join('\t');
  });
  rec2.sort(); ordinals.sort();
  return { rec, rec2, ords: ordinals, app };
}
const digestOf = (rec) => createHash('sha256').update(rec.join('\n') + '\n').digest('hex');

/* ----------------------------------------------------------------- main --- */
async function main() {
  /* The baseline hash pin is enforced FIRST — before any database contact and
   * long before `prisma migrate deploy` could run. */
  const baselinePin = checkBaselinePin();
  /* ...and the repository manifest immediately after it, still before any
   * database contact, so an unverified repository can never be used to trust a
   * database. */
  const manifest = checkManifest();
  const direct = process.env.DIRECT_URL;
  const pooled = process.env.DATABASE_URL;
  if (!direct && !pooled) die('NO_DATABASE_URL', 'neither DIRECT_URL nor DATABASE_URL is set');
  const target = parseUrl(direct || pooled, direct ? 'DIRECT_URL' : 'DATABASE_URL');
  if (!direct) out('[warn] DIRECT_URL is not set; Prisma Migrate would use DATABASE_URL');
  if (direct && pooled) {
    const p = parseUrl(pooled, 'DATABASE_URL');
    const agree = urlsAgree(target, p);
    if (!agree.ok) die(agree.code, agree.detail);
  }
  out(`[preflight] target ${target.label} / ${target.db} (user and password withheld)`);

  const client = new pg.Client({
    connectionString: target.raw,
    application_name: 'syn3c4-migration-preflight',
    statement_timeout: 120000,
    connectionTimeoutMillis: 30000,
  });
  await client.connect().catch((e) => die('CONNECT_FAILED', e.code || 'see server log'));
  let verdict;
  try {
    /* the whole inspection runs in a READ ONLY transaction: the server, not this
     * program, guarantees that nothing here can write */
    await client.query('BEGIN TRANSACTION READ ONLY');
    const s = (await client.query(Q.session)).rows[0];
    out(`[preflight] PostgreSQL ${s.v} (${s.vn}), database ${s.db}, transaction_read_only=${s.ro}`);
    if (s.ro !== 'on') die('READ_ONLY_NOT_IN_EFFECT', 'refusing to inspect without a read-only transaction');

    const r = {};
    /* rowMode:'array' is REQUIRED, not stylistic: these queries contain several
     * expression columns that postgres names identically (e.g. three COALESCE
     * columns all arrive as "coalesce"). Keyed rows would silently collapse
     * them and shift every later field. Positional arrays cannot. */
    for (const k of ['relations','columns','enums','domains','cons','indexes','triggers','routines','policies','sequences','views'])
      r[k] = (await client.query({ text: Q[k], rowMode: 'array' })).rows
               .map((row) => row.map((v) => (v === null ? '' : String(v))));
    const present = (await client.query(Q.ledgerX)).rows[0].present === 'true';
    const ledger = { present, rows: present ? (await client.query(Q.ledger)).rows : null };

    const { rec, rec2, ords, app } = buildRecords(r);
    const digestV1 = digestOf(rec);
    const digest = digestOf(rec2);        /* v2 is the canonical identity */
    const digestOrd = digestOf(ords);

    if (FLAG('--emit-tsv')) {
      const dir = OPT('--emit-tsv'); mkdirSync(dir, { recursive: true });
      const files = { '21-relations.tsv':'relations','22-columns.tsv':'columns','23-enums.tsv':'enums',
        '24-domains-composites.tsv':'domains','25-constraints.tsv':'cons','26-indexes.tsv':'indexes',
        '27-triggers.tsv':'triggers','28-routines.tsv':'routines','29-policies-rls.tsv':'policies',
        '30-sequences.tsv':'sequences','32-viewdefs.tsv':'views' };
      for (const [f, k] of Object.entries(files))
        writeFileSync(join(dir, f), r[k].map((x) => x.join('\t')).join('\n') + (r[k].length ? '\n' : ''));
      writeFileSync(join(dir, 'ledger.tsv'),
        (ledger.rows || []).map((x) => [x.migration_name, x.checksum, x.applied_steps_count, x.finished, x.rolled_back, x.has_logs].join('\t')).join('\n') + (ledger.rows && ledger.rows.length ? '\n' : ''));
      out(`[preflight] capture-shaped TSVs written to ${dir}`);
    }

    if (FLAG('--fingerprint-only')) {
      if (!FLAG('--json')) {
        process.stdout.write((FLAG('--v1-records') ? rec : rec2).join('\n') + '\n');
        console.log(`#APP_TABLES ${app.size}`);
        console.log(`#RECORDS ${rec.length}`);
        console.log(`#RECORDS_V2 ${rec2.length}`);
        console.log(`#SX_FINGERPRINT_v1 ${digestV1}`);
        console.log(`#SX_FINGERPRINT_v2 ${digest}`);
        console.log(`#SX_ORDINAL_DIGEST ${digestOrd}`);
        console.log(`#BASELINE_SHA256 ${baselinePin.sha256}`);
      } else console.log(JSON.stringify({ ok: true, appTables: app.size, records: rec.length,
        fingerprint: digest, fingerprintV1: digestV1, ordinalDigest: digestOrd,
        baselineSha256: baselinePin.sha256 }));
      await client.query('ROLLBACK'); await client.end(); process.exit(0);
    }

    /* OPTIONAL CORROBORATION. No state depends on the oracle. If an operator
     * sets it explicitly it becomes a hard requirement for that run, which is
     * what the one-time cutover procedure uses; unset, it is not consulted. */
    const oracle = (process.env.SYN3C4_ORACLE_FINGERPRINT || '').trim().toLowerCase() || null;
    if (oracle && oracle !== digest) {
      await client.query('ROLLBACK').catch(() => {});
      die('ORACLE_MISMATCH', `SYN3C4_ORACLE_FINGERPRINT was set explicitly and the live structure does not match it`,
          { fingerprint: digest, fingerprintV1: digestV1, appTables: app.size });
    }
    if (oracle) out('[preflight] optional oracle corroboration: MATCH');

    /* THE VERDICT: repository migration set x _prisma_migrations ledger. */
    verdict = reconcile({
      tree: manifest.tree,
      ledger,
      appCount: app.size,
      pin: String(PINNED_BASELINE_SHA256).trim().toLowerCase(),
    });
    verdict.manifestCount = manifest.count;
    verdict.oracleCorroborated = Boolean(oracle);
    verdict.fingerprint = digest; verdict.fingerprintV1 = digestV1;
    verdict.ordinalDigest = digestOrd; verdict.appTables = app.size;
    verdict.baselineSha256 = baselinePin.sha256; verdict.baselinePinSource = baselinePin.pinSource;
    verdict.ledgerRows = ledger.rows ? ledger.rows.length : 0;
    verdict.historyOnlyRows = ledger.rows ? ledger.rows.filter((x) => Number(x.applied_steps_count) === 0).length : 0;
    verdict.orphans = ledger.rows ? ledger.rows.filter((x) => x.migration_name !== BASELINE_NAME && !(x.migration_name in LEGACY_LEDGER)).length : 0;
    verdict.pendingForward = verdict.facts ? verdict.facts.pending.length : 0;
    await client.query('ROLLBACK');
  } finally {
    await client.end().catch(() => {});
  }

  /* drift report, every run: migrate status is PROVEN silent about both of these */
  out(`[preflight] ledger rows=${verdict.ledgerRows} history-only(steps=0)=${verdict.historyOnlyRows}`);
  out(`[preflight] fingerprint ${verdict.fingerprint}`);
  out(`[preflight] STATE ${verdict.state} — ${verdict.detail}`);

  out(`[preflight] manifest ${verdict.manifestCount} migration(s); pending forward ${verdict.pendingForward}`);
  /* The PROCEED set is defined ONCE, in migration-common.mjs:
   *   EMPTY                      migrate deploy will apply the baseline as SQL
   *   BASELINED                  nothing pending; deploy is a no-op
   *   BASELINED_PENDING_FORWARD  pinned forward migration(s) will be applied
   * Nothing else proceeds, and LEGACY_LEDGER_AWAITING_CUTOVER never does. */
  const PROCEED = {
    EMPTY: 'migrate deploy will apply the baseline as SQL',
    BASELINED: 'no pending migrations; migrate deploy is a no-op',
    BASELINED_PENDING_FORWARD: 'migrate deploy will apply the pinned pending migration(s)',
  };
  if (PROCEED_STATES.has(verdict.state) && PROCEED[verdict.state]) {
    if (FLAG('--json')) console.log(JSON.stringify({ ok: true, ...verdict }));
    else out(`[preflight] PROCEED — ${PROCEED[verdict.state]}`);
    process.exit(0);
  }
  if (!RECONCILE_STATES.includes(verdict.state)) verdict.state = 'UNKNOWN';
  /* carry every diagnostic the inspection produced, so a refusal is as
   * interpretable as a proceed */
  die(verdict.state, verdict.detail + ' — FAIL CLOSED; no history or schema was modified', {
    fingerprint: verdict.fingerprint, fingerprintV1: verdict.fingerprintV1,
    ordinalDigest: verdict.ordinalDigest, appTables: verdict.appTables,
    ledgerRows: verdict.ledgerRows, historyOnlyRows: verdict.historyOnlyRows,
    orphans: verdict.orphans, baselineOrigin: verdict.baselineOrigin || null,
    baselineSha256: verdict.baselineSha256, baselinePinSource: verdict.baselinePinSource,
    manifestCount: verdict.manifestCount, pendingForward: verdict.pendingForward,
    facts: verdict.facts || null,
  });
}

main().catch((e) => die('PREFLIGHT_INTERNAL_ERROR', e && e.message ? e.message : 'unknown'));
