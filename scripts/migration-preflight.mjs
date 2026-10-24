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
 *   node scripts/migration-preflight.mjs                 classify; exit 0 only on EMPTY or BASELINED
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
 *   SYN3C4_ORACLE_FINGERPRINT   expected SX_FINGERPRINT_v1 (hex). Required for
 *                  any classification other than EMPTY.
 *
 * Credentials are never printed. Only a redacted fingerprint is logged.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const ARGV = process.argv.slice(2);
const FLAG = (n) => ARGV.includes(n);
const OPT = (n) => { const i = ARGV.indexOf(n); return i >= 0 ? ARGV[i + 1] : undefined; };

const INFRA_TABLES = new Set(['_prisma_migrations']);

/* Preserved-evidence endpoints that this program must never address. Production
 * is NOT in this list: production is the legitimate target at cutover. The
 * certification harness applies its own, stricter, loopback-only guard. */
const DENY_ENDPOINTS = {
  'ep-wispy-salad-ai3q3pj6':    'DENY_SYN3C1_REHEARSAL',
  'ep-broad-sea-aiyayyem':      'DENY_SYN3C3_ATTEMPT1',
  'ep-snowy-resonance-aihia1q2':'DENY_SYN3C3_ATTEMPT2',
};

const LEGACY_LEDGER = {
  '20260128211729_add_scalability_models': 0,
  '20260619000000_add_transfer_prep':      0,
  '20260619010000_add_saved_listings':     0,
  '20260906000000_add_user_presence':      1,
};
const BASELINE_NAME = '0_init';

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

const STATES = ['EMPTY', 'LEGACY_LEDGER_AWAITING_CUTOVER', 'BASELINED', 'PARTIAL_SCHEMA',
  'UNEXPECTED_SCHEMA', 'FAILED_MIGRATION_PRESENT', 'UNKNOWN_EXTRA_OBJECTS',
  'ENUM_ORDER_MISMATCH', 'UNKNOWN'];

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
function parseUrl(raw, which) {
  let u;
  try { u = new URL(raw); } catch { die('BAD_URL', `${which} is not a URL`); }
  if (!['postgres:', 'postgresql:'].includes(u.protocol)) die('BAD_PROTOCOL', which);
  const host = (u.hostname || '').toLowerCase();
  if (!host) die('NO_HOST', which);
  const db = decodeURIComponent((u.pathname || '').replace(/^\//, ''));
  if (!db) die('NO_DATABASE', which);
  for (const [ep, code] of Object.entries(DENY_ENDPOINTS)) {
    if (host.includes(ep) || (u.search || '').toLowerCase().includes(ep)) {
      die(code, `${which} addresses a preserved-evidence endpoint`);
    }
  }
  for (const [k, v] of u.searchParams) {
    if (`${k}=${v}`.toLowerCase().includes('endpoint')) {
      die('ENDPOINT_OVERRIDE_PRESENT', `${which} carries an options=endpoint override`);
    }
  }
  return { host, port: u.port || '5432', db, label: host.split('.')[0], raw };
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

/* ------------------------------------------------------------- classify --- */
function classify({ records, digest, oracle, oracleRecords, ledger, appCount }) {
  if (ledger.rows && ledger.rows.some((r) => r.finished === 'false' && r.rolled_back === 'false'))
    return { state: 'FAILED_MIGRATION_PRESENT', detail: 'a ledger row has neither finished_at nor rolled_back_at' };

  const ledgerNames = ledger.rows ? ledger.rows.map((r) => r.migration_name) : [];

  if (appCount === 0) {
    if (!ledger.present || ledgerNames.length === 0) return { state: 'EMPTY', detail: '0 application tables, no migration history' };
    return { state: 'UNEXPECTED_SCHEMA', detail: `migration history present (${ledgerNames.length} row(s)) with 0 application tables — history claims a schema that does not exist` };
  }
  if (!oracle) return { state: 'UNKNOWN', detail: 'SYN3C4_ORACLE_FINGERPRINT not provided; cannot classify a non-empty database' };

  if (digest === oracle) {
    if (ledgerNames.includes(BASELINE_NAME)) {
      /* BASELINED is explicit: the baseline row must be SUCCESSFUL and carry one
       * of exactly two legitimate step counts, and we report which.
       *   applied_steps_count = 1 -> EXECUTED  (empty database, SQL really ran)
       *   applied_steps_count = 0 -> RESOLVED  (legacy cutover, history only)
       * Anything else is UNKNOWN and fails closed. */
      const row = ledger.rows.find((r2) => r2.migration_name === BASELINE_NAME);
      if (row.finished !== 'true') return { state: 'UNKNOWN', detail: `${BASELINE_NAME} row has no finished_at` };
      if (row.rolled_back === 'true') return { state: 'UNKNOWN', detail: `${BASELINE_NAME} row is rolled back` };
      const steps = Number(row.applied_steps_count);
      if (steps !== 0 && steps !== 1) return { state: 'UNKNOWN', detail: `${BASELINE_NAME} has applied_steps_count=${steps}; only 0 (RESOLVED) or 1 (EXECUTED) are legitimate` };
      const origin = steps === 1 ? 'EXECUTED' : 'RESOLVED';
      return { state: 'BASELINED', baselineOrigin: origin,
               detail: `fingerprint matches oracle; ${BASELINE_NAME} recorded, successful, applied_steps_count=${steps} (${origin})` };
    }
    const legacyNames = Object.keys(LEGACY_LEDGER);
    const sameSet = ledgerNames.length === legacyNames.length && legacyNames.every((n) => ledgerNames.includes(n));
    const stepsOk = ledger.rows && ledger.rows.every((r) => {
      const want = LEGACY_LEDGER[r.migration_name];
      return want === undefined ? false : (want === 0 ? Number(r.applied_steps_count) === 0 : Number(r.applied_steps_count) > 0);
    });
    if (sameSet && stepsOk) return { state: 'LEGACY_LEDGER_AWAITING_CUTOVER', detail: 'structure matches oracle; ledger is the legacy four rows; baseline not yet recorded' };
    return { state: 'UNKNOWN', detail: `structure matches oracle but the ledger is unrecognised (${ledgerNames.length} row(s))` };
  }

  /* fingerprint mismatch — characterise it, never tolerate it */
  const oset = new Set(oracleRecords), dset = new Set(records);
  const extra = records.filter((r) => !oset.has(r));
  const missing = oracleRecords.filter((r) => !dset.has(r));
  const onlyEnum = extra.every((r) => r.startsWith('ENUM\t')) && missing.every((r) => r.startsWith('ENUM\t')) && extra.length > 0;
  if (onlyEnum) {
    const vals = (r) => r.split('\t')[2].split(',').slice().sort().join(',');
    const em = new Map(missing.map((r) => [r.split('\t')[1], r]));
    const sameValueSets = extra.every((r) => { const o = em.get(r.split('\t')[1]); return o && vals(o) === vals(r); });
    if (sameValueSets) return { state: 'ENUM_ORDER_MISMATCH', detail: `enum value ORDER differs for: ${extra.map((r) => r.split('\t')[1]).join(',')}` };
  }
  if (extra.length) return { state: 'UNKNOWN_EXTRA_OBJECTS', detail: `${extra.length} object(s) not in the oracle, e.g. ${extra.slice(0, 3).map((r) => r.split('\t').slice(0, 3).join(' ')).join(' | ')}` };
  if (missing.length) return { state: 'PARTIAL_SCHEMA', detail: `${missing.length} oracle object(s) absent, e.g. ${missing.slice(0, 3).map((r) => r.split('\t').slice(0, 3).join(' ')).join(' | ')}` };
  return { state: 'UNEXPECTED_SCHEMA', detail: 'fingerprint differs with no classifiable difference' };
}

/* ----------------------------------------------------------------- main --- */
async function main() {
  /* The baseline hash pin is enforced FIRST — before any database contact and
   * long before `prisma migrate deploy` could run. */
  const baselinePin = checkBaselinePin();
  const direct = process.env.DIRECT_URL;
  const pooled = process.env.DATABASE_URL;
  if (!direct && !pooled) die('NO_DATABASE_URL', 'neither DIRECT_URL nor DATABASE_URL is set');
  const target = parseUrl(direct || pooled, direct ? 'DIRECT_URL' : 'DATABASE_URL');
  if (!direct) out('[warn] DIRECT_URL is not set; Prisma Migrate would use DATABASE_URL');
  if (direct && pooled) {
    const p = parseUrl(pooled, 'DATABASE_URL');
    const norm = (h) => h.replace(/-pooler(?=\.)/, '');
    if (norm(p.host) !== norm(target.host) || p.db !== target.db) {
      die('URL_IDENTITY_MISMATCH', `DIRECT_URL and DATABASE_URL do not resolve to the same database (${target.label}/${target.db} vs ${p.label}/${p.db})`);
    }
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

    const oracle = (process.env.SYN3C4_ORACLE_FINGERPRINT || '').trim().toLowerCase() || null;
    let oracleRecords = [];
    if (process.env.SYN3C4_ORACLE_RECORDS) {
      const { readFileSync } = await import('node:fs');
      oracleRecords = readFileSync(process.env.SYN3C4_ORACLE_RECORDS, 'utf8').split('\n').filter((l) => l && !l.startsWith('#'));
    }
    verdict = classify({ records: rec2, digest, oracle, oracleRecords, ledger, appCount: app.size });
    verdict.fingerprint = digest; verdict.fingerprintV1 = digestV1;
    verdict.ordinalDigest = digestOrd; verdict.appTables = app.size;
    verdict.baselineSha256 = baselinePin.sha256; verdict.baselinePinSource = baselinePin.pinSource;
    verdict.ledgerRows = ledger.rows ? ledger.rows.length : 0;
    verdict.historyOnlyRows = ledger.rows ? ledger.rows.filter((x) => Number(x.applied_steps_count) === 0).length : 0;
    verdict.orphans = ledger.rows ? ledger.rows.filter((x) => x.migration_name !== BASELINE_NAME && !(x.migration_name in LEGACY_LEDGER)).length : 0;
    await client.query('ROLLBACK');
  } finally {
    await client.end().catch(() => {});
  }

  /* drift report, every run: migrate status is PROVEN silent about both of these */
  out(`[preflight] ledger rows=${verdict.ledgerRows} history-only(steps=0)=${verdict.historyOnlyRows}`);
  out(`[preflight] fingerprint ${verdict.fingerprint}`);
  out(`[preflight] STATE ${verdict.state} — ${verdict.detail}`);

  const PROCEED = { EMPTY: 'migrate deploy will apply the baseline as SQL', BASELINED: 'migrate deploy may apply pending forward migrations' };
  if (PROCEED[verdict.state]) {
    if (FLAG('--json')) console.log(JSON.stringify({ ok: true, ...verdict }));
    else out(`[preflight] PROCEED — ${PROCEED[verdict.state]}`);
    process.exit(0);
  }
  if (!STATES.includes(verdict.state)) verdict.state = 'UNKNOWN';
  /* carry every diagnostic the inspection produced, so a refusal is as
   * interpretable as a proceed */
  die(verdict.state, verdict.detail + ' — FAIL CLOSED; no history or schema was modified', {
    fingerprint: verdict.fingerprint, fingerprintV1: verdict.fingerprintV1,
    ordinalDigest: verdict.ordinalDigest, appTables: verdict.appTables,
    ledgerRows: verdict.ledgerRows, historyOnlyRows: verdict.historyOnlyRows,
    orphans: verdict.orphans, baselineOrigin: verdict.baselineOrigin || null,
    baselineSha256: verdict.baselineSha256, baselinePinSource: verdict.baselinePinSource,
  });
}

main().catch((e) => die('PREFLIGHT_INTERNAL_ERROR', e && e.message ? e.message : 'unknown'));
