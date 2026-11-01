/**
 * SYN-3C4 — scripts/migration-common.mjs
 *
 * The SINGLE authoritative implementation of the security-critical rules that
 * the pre-deploy gate, the post-deploy gate and the lock generator must all
 * agree on. Nothing in here touches a database, the network or the filesystem
 * outside the migrations directory it is asked about, and nothing here exits the
 * process: every check RETURNS its verdict so the caller decides how to fail.
 * That is deliberate — a shared module that calls process.exit() cannot be
 * unit-tested, and an untestable security rule is not a security rule.
 *
 * Architect ruling R1 (SYN-3C4 Slice 2C): one implementation, imported by every
 * script, so the deny-list, the URL rules, the migration-tree reader, the
 * MIGRATIONS.lock format and the reconciliation state machine cannot diverge.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, lstatSync } from 'node:fs';
import { join } from 'node:path';

/* ------------------------------------------------------------- constants -- */
export const BASELINE_NAME = '0_init';
export const LOCK_NAME = 'MIGRATIONS.lock';
export const INFRA_FILES = new Set(['migration_lock.toml', LOCK_NAME]);
export const HEX64 = /^[0-9a-f]{64}$/;

/* Preserved-evidence endpoints this program must never address. Production is
 * NOT listed: production is the legitimate target at cutover. The certification
 * harness applies its own stricter loopback-only guard. */
export const DENY_ENDPOINTS = {
  'ep-wispy-salad-ai3q3pj6':    'DENY_SYN3C1_REHEARSAL',
  'ep-broad-sea-aiyayyem':      'DENY_SYN3C3_ATTEMPT1',
  'ep-snowy-resonance-aihia1q2':'DENY_SYN3C3_ATTEMPT2',
};

/* The four accepted pre-cutover production ledger rows, pinned by the SHA-256 of
 * the archived migration.sql they were produced from (PRE-2 archive) AND by
 * applied_steps_count. Measured in Slice 2B: each production ledger checksum
 * equals the SHA-256 of its archived file, which is what makes this allowlist
 * cryptographic rather than nominal. A renamed or altered legacy row therefore
 * degrades to UNKNOWN_LEDGER_ROW instead of being tolerated. */
export const LEGACY_LEDGER = {
  '20260128211729_add_scalability_models': { sha256: 'a161c6bb2bfd6773059f62876d832c4e3dbf5247c6e95ff14012e4b5368b6f96', steps: 0 },
  '20260619000000_add_transfer_prep':      { sha256: '470b26f8cd204db43eff7e3a99fb27d50e931080231b36b9657e460fe7e670f6', steps: 0 },
  '20260619010000_add_saved_listings':     { sha256: '89f83d26d103049dbdf05e64597c53b78ee59e9e4c2b8266ba59f2c61a72f93e', steps: 0 },
  '20260906000000_add_user_presence':      { sha256: '3f2d17231486ffcef3b11b59ce54a54c6738e8f69792e47ebb7a3723dafac495', steps: 1 },
};

/* Every ordering in this system is C BYTE ORDER, never locale collation:
 * measured identical under LC_ALL=C and LC_ALL=tr_TR.UTF-8, and it is also
 * Prisma's own lexicographic migration order. */
export const BY = (a, b) => Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
export const LE = (a, b) => BY(a, b) <= 0;

export function sha256File(p) {
  return createHash('sha256').update(readFileSync(p)).digest('hex');
}

/** Never let a credential or a home path reach a log. */
export function redact(s) {
  return String(s === undefined || s === null ? '' : s)
    .replace(/(postgres(?:ql)?:\/\/)[^\s/@]*@/gi, '$1<redacted>@')
    .replace(/\/(Users|home)\/[^/\s"']+\//g, '/$1/<redacted>/');
}

/* ------------------------------------------------------------------ URL ---- */
/** parseUrl -> { ok:true, host, port, db, label, raw } | { ok:false, code, detail } */
export function parseUrl(raw, which) {
  let u;
  try { u = new URL(raw); } catch { return { ok: false, code: 'BAD_URL', detail: `${which} is not a URL` }; }
  if (!['postgres:', 'postgresql:'].includes(u.protocol)) return { ok: false, code: 'BAD_PROTOCOL', detail: which };
  const host = (u.hostname || '').toLowerCase();
  if (!host) return { ok: false, code: 'NO_HOST', detail: which };
  const db = decodeURIComponent((u.pathname || '').replace(/^\//, ''));
  if (!db) return { ok: false, code: 'NO_DATABASE', detail: which };
  for (const [ep, code] of Object.entries(DENY_ENDPOINTS)) {
    if (host.includes(ep) || (u.search || '').toLowerCase().includes(ep)) {
      return { ok: false, code, detail: `${which} addresses a preserved-evidence endpoint` };
    }
  }
  for (const [k, v] of u.searchParams) {
    if (`${k}=${v}`.toLowerCase().includes('endpoint')) {
      return { ok: false, code: 'ENDPOINT_OVERRIDE_PRESENT', detail: `${which} carries an options=endpoint override` };
    }
  }
  return { ok: true, host, port: u.port || '5432', db, label: host.split('.')[0], raw };
}

/** Two URLs must name the same database; a -pooler suffix is the same compute. */
export function urlsAgree(a, b) {
  const norm = (h) => h.replace(/-pooler(?=\.)/, '');
  if (norm(a.host) !== norm(b.host) || a.db !== b.db) {
    return { ok: false, code: 'URL_IDENTITY_MISMATCH',
             detail: `DIRECT_URL and DATABASE_URL do not resolve to the same database (${a.label}/${a.db} vs ${b.label}/${b.db})` };
  }
  return { ok: true };
}

/* ------------------------------------------------------- migration tree ---- */
/**
 * readTree -> { entries: [[dirname, sha256]], problems: [string] }
 * The repository migration directory is NOT trusted: a hidden entry, a symlink,
 * a stray file, a directory without migration.sql, or an extra file inside a
 * migration directory is a problem, reported before any database is contacted.
 */
export function readTree(dir) {
  const problems = [];
  const entries = [];
  let names;
  try { names = readdirSync(dir); } catch { return { entries: [], problems: ['migrations directory missing or unreadable'] }; }
  for (const name of names.slice().sort(BY)) {
    if (INFRA_FILES.has(name)) continue;          /* Prisma infra / the manifest itself */
    const full = join(dir, name);
    if (name.startsWith('.')) { problems.push(`hidden entry ${name}`); continue; }
    let ls;
    try { ls = lstatSync(full); } catch { problems.push(`unreadable entry ${name}`); continue; }
    if (ls.isSymbolicLink()) { problems.push(`symlink ${name}`); continue; }
    let st;
    try { st = statSync(full); } catch { problems.push(`unreadable entry ${name}`); continue; }
    if (!st.isDirectory()) { problems.push(`non-directory ${name}`); continue; }
    const sql = join(full, 'migration.sql');
    if (!existsSync(sql)) { problems.push(`${name} has no migration.sql`); continue; }
    let extra;
    try { extra = readdirSync(full).filter((f) => f !== 'migration.sql').sort(BY); }
    catch { problems.push(`${name} is unreadable`); continue; }
    if (extra.length) problems.push(`extra file(s) in ${name}: ${extra.join(',')}`);
    entries.push([name, sha256File(sql)]);
  }
  return { entries, problems };
}

/* --------------------------------------------------------- MIGRATIONS.lock -- */
export const LOCK_L1 = '# SYN-3C4 MIGRATIONS.lock v1';
export const LOCK_L2 = '# algo sha256';
export const LOCK_L4 = '# order C-byte-ascending by migration directory name';

/** The byte-exact manifest for a set of tree entries. */
export function lockText(entries) {
  const lines = [LOCK_L1, LOCK_L2, `# count ${entries.length}`, LOCK_L4];
  for (const [n, h] of entries) lines.push(`${h}  ${n}/migration.sql`);
  return lines.join('\n') + '\n';
}

/** parseLock -> { entries: [[dirname, sha256]] | null, problems: [string] } */
export function parseLock(path) {
  let raw;
  try { raw = readFileSync(path); } catch { return { entries: null, problems: ['unreadable'] }; }
  if (raw.includes(0x0d)) return { entries: null, problems: ['CR byte present (LF only)'] };
  const text = raw.toString('utf8');
  if (!text.endsWith('\n') || text.endsWith('\n\n')) return { entries: null, problems: ['exactly one trailing newline is required'] };
  const lines = text.slice(0, -1).split('\n');
  if (lines.length < 4) return { entries: null, problems: ['truncated header'] };
  if (lines[0] !== LOCK_L1 || lines[1] !== LOCK_L2) {
    return { entries: null, problems: [`unsupported header: ${lines[0]} | ${lines[1]}`] };
  }
  if (!lines[2].startsWith('# count ')) return { entries: null, problems: ['count line missing'] };
  const declared = Number(lines[2].slice('# count '.length));
  if (!Number.isInteger(declared) || declared < 0) return { entries: null, problems: ['count is not an integer'] };
  if (lines[3] !== LOCK_L4) return { entries: null, problems: ['order line missing'] };
  const problems = [];
  const entries = [];
  for (const ln of lines.slice(4)) {
    if (ln.startsWith('#')) { problems.push('comment outside the header'); continue; }
    if (ln === '' || ln !== ln.replace(/\s+$/, '')) { problems.push('blank line or trailing whitespace'); continue; }
    const i = ln.indexOf('  ');
    if (i < 0) { problems.push(`line shape: ${ln.slice(0, 60)}`); continue; }
    const dig = ln.slice(0, i);
    const pathPart = ln.slice(i + 2);
    if (!HEX64.test(dig)) { problems.push(`digest: ${ln.slice(0, 60)}`); continue; }
    if (!pathPart.endsWith('/migration.sql') || pathPart.startsWith('/') || (pathPart.match(/\//g) || []).length !== 1) {
      problems.push(`path: ${pathPart.slice(0, 60)}`); continue;
    }
    entries.push([pathPart.slice(0, -'/migration.sql'.length), dig]);
  }
  const names = entries.map(([n]) => n);
  if (entries.length !== declared) problems.push(`count ${declared} does not match ${entries.length} body line(s)`);
  if (names.join('\u0000') !== names.slice().sort(BY).join('\u0000')) problems.push('body is not in C byte order');
  if (new Set(names).size !== names.length) problems.push('duplicate entry');
  return { entries, problems };
}

/**
 * verifyLock — the whole repository-side integrity check, in one call.
 * -> { ok:true, count, entries } | { ok:false, code, detail }
 * Codes: MIGRATIONS_LOCK_MISSING, MIGRATIONS_LOCK_MALFORMED, MIGRATION_TREE_UNEXPECTED,
 *        MIGRATION_FILE_MISSING, MIGRATION_UNEXPECTED_DIRECTORY,
 *        MIGRATION_MANIFEST_MISMATCH, MIGRATIONS_LOCK_BASELINE_CONFLICT
 */
export function verifyLock({ dir, lockPath, pin }) {
  const lp = lockPath || join(dir, LOCK_NAME);
  if (!existsSync(lp)) return { ok: false, code: 'MIGRATIONS_LOCK_MISSING', detail: `${LOCK_NAME} is absent from the migrations directory` };
  const { entries: want, problems: lockProblems } = parseLock(lp);
  if (want === null) return { ok: false, code: 'MIGRATIONS_LOCK_MALFORMED', detail: lockProblems.join('; ') };
  if (lockProblems.length) return { ok: false, code: 'MIGRATIONS_LOCK_MALFORMED', detail: lockProblems.join('; ') };
  const { entries: have, problems: treeProblems } = readTree(dir);
  if (treeProblems.length) return { ok: false, code: 'MIGRATION_TREE_UNEXPECTED', detail: treeProblems.join('; ') };
  const H = new Map(have), W = new Map(want);
  const missing = [...W.keys()].filter((n) => !H.has(n)).sort(BY);
  if (missing.length) return { ok: false, code: 'MIGRATION_FILE_MISSING', detail: `listed in ${LOCK_NAME}, absent on disk: ${missing.join(',')}` };
  const unexpected = [...H.keys()].filter((n) => !W.has(n)).sort(BY);
  if (unexpected.length) return { ok: false, code: 'MIGRATION_UNEXPECTED_DIRECTORY', detail: `present on disk, absent from ${LOCK_NAME}: ${unexpected.join(',')}` };
  /* The lock's own claim about the baseline is cross-checked against the
   * committed source pin BEFORE the per-entry byte comparison. Order matters for
   * the diagnosis, not for safety: when the manifest's 0_init digest disagrees
   * with the pin, "the manifest disagrees with the committed baseline pin" is the
   * precise finding, and a generic byte mismatch would merely be its shadow. */
  if (pin) {
    if (!W.has(BASELINE_NAME)) return { ok: false, code: 'MIGRATIONS_LOCK_BASELINE_CONFLICT', detail: `${BASELINE_NAME} is absent from ${LOCK_NAME}` };
    if (W.get(BASELINE_NAME) !== pin) return { ok: false, code: 'MIGRATIONS_LOCK_BASELINE_CONFLICT', detail: `${BASELINE_NAME} in ${LOCK_NAME} does not equal the committed source pin` };
  }
  const mismatched = [...H.keys()].filter((n) => H.get(n) !== W.get(n)).sort(BY);
  if (mismatched.length) return { ok: false, code: 'MIGRATION_MANIFEST_MISMATCH', detail: `migration bytes differ from the manifest: ${mismatched.join(',')}` };
  return { ok: true, count: have.length, entries: have };
}

/* ------------------------------------------------------- reconciliation ---- */
/**
 * reconcile — the permanent pre-deploy state machine. No schema fingerprint is
 * involved: the inputs are the repository migration set, the _prisma_migrations
 * ledger, the committed baseline pin and the application-table count.
 *
 * Measured on PostgreSQL 17.11 / Prisma 5.22.0 (evidence-a1-20261029T151330Z,
 * cases MP1-MP18). The decision ORDER is part of the contract.
 *
 * -> { state, detail, proceed, facts }
 */
export const PROCEED_STATES = new Set(['EMPTY', 'BASELINED', 'BASELINED_PENDING_FORWARD']);

export function reconcile({ tree, ledger, appCount, pin }) {
  const R = new Map(tree.entries);
  const rows = (ledger && ledger.rows) || [];
  const T = (v) => ['t', 'true', '1', true].includes(typeof v === 'string' ? v.toLowerCase() : v);
  const failed = rows.filter((r) => !T(r.finished) && !T(r.rolled_back));
  const rolled = rows.filter((r) => T(r.rolled_back));
  const applied = rows.filter((r) => T(r.finished) && !T(r.rolled_back));
  const A = new Map(applied.map((r) => [r.migration_name, r]));
  const repoNames = [...R.keys()].sort(BY);
  const appliedNames = [...A.keys()].sort(BY);
  const pending = repoNames.filter((n) => !A.has(n));
  const drift = repoNames.filter((n) => A.has(n) && R.get(n) !== A.get(n).checksum);
  const orphans = appliedNames.filter((n) => !R.has(n));
  const unknown = orphans.filter((n) => {
    const exp = LEGACY_LEDGER[n];
    return !exp || A.get(n).checksum !== exp.sha256 || Number(A.get(n).applied_steps_count) !== exp.steps;
  });
  const newestApplied = appliedNames.length ? appliedNames[appliedNames.length - 1] : '';
  const orderViolation = appliedNames.length ? pending.filter((n) => LE(n, newestApplied)) : [];
  const facts = {
    appTables: appCount, ledgerRows: rows.length, repoMigrations: repoNames.length,
    pending, drift, orphans, unknownRows: unknown, orderViolation,
  };
  const V = (state, detail) => ({ state, detail, proceed: PROCEED_STATES.has(state), facts });

  if (tree.problems && tree.problems.length) return V('MIGRATION_TREE_UNEXPECTED', tree.problems.join('; '));
  if (failed.length) return V('FAILED_MIGRATION_PRESENT', `${failed.length} ledger row(s) with neither finished_at nor rolled_back_at`);
  if (rolled.length) return V('ROLLED_BACK_MIGRATION_PRESENT', `${rolled.length} rolled-back ledger row(s)`);
  if (appCount === 0 && rows.length === 0) return V('EMPTY', '0 application tables, no migration history');
  if (appCount === 0 && rows.length > 0) return V('UNEXPECTED_SCHEMA', `migration history present (${rows.length} row(s)) with 0 application tables`);
  if (drift.length) return V('MIGRATION_CHECKSUM_DRIFT', `applied migration file(s) no longer match their ledger checksum: ${drift.join(',')}`);
  if (unknown.length) return V('UNKNOWN_LEDGER_ROW', `ledger row(s) neither in the repository nor an allowlisted legacy row: ${unknown.join(',')}`);
  if (!A.has(BASELINE_NAME)) {
    const want = Object.keys(LEGACY_LEDGER).sort(BY);
    const exact = appliedNames.length === want.length && want.every((n) =>
      A.has(n) && A.get(n).checksum === LEGACY_LEDGER[n].sha256 &&
      Number(A.get(n).applied_steps_count) === LEGACY_LEDGER[n].steps);
    if (exact) return V('LEGACY_LEDGER_AWAITING_CUTOVER', `the four accepted legacy rows are present and no ${BASELINE_NAME} row is recorded; the one-time baseline cutover has not been performed`);
    return V('UNKNOWN', `no ${BASELINE_NAME} row and the ledger is not the accepted legacy state`);
  }
  const b = A.get(BASELINE_NAME);
  const steps = Number(b.applied_steps_count);
  if (steps !== 0 && steps !== 1) return V('UNKNOWN', `${BASELINE_NAME} has applied_steps_count=${steps}; only 0 (RESOLVED) or 1 (EXECUTED) are legitimate`);
  if (pin && b.checksum !== pin) return V('MIGRATION_CHECKSUM_DRIFT', `${BASELINE_NAME} ledger checksum does not equal the committed source pin`);
  if (orderViolation.length) return V('MIGRATION_ORDER_VIOLATION', `pending migration(s) sort at or before the newest applied migration ${newestApplied}: ${orderViolation.join(',')}`);
  const origin = steps === 1 ? 'EXECUTED' : 'RESOLVED';
  if (pending.length) return V('BASELINED_PENDING_FORWARD', `${BASELINE_NAME} ${origin}; ${pending.length} pinned pending migration(s): ${pending.join(',')}`);
  return V('BASELINED', `${BASELINE_NAME} ${origin}; no pending migrations`);
}

export const RECONCILE_STATES = ['EMPTY', 'BASELINED', 'BASELINED_PENDING_FORWARD',
  'LEGACY_LEDGER_AWAITING_CUTOVER', 'UNEXPECTED_SCHEMA', 'MIGRATION_CHECKSUM_DRIFT',
  'UNKNOWN_LEDGER_ROW', 'MIGRATION_ORDER_VIOLATION', 'FAILED_MIGRATION_PRESENT',
  'ROLLED_BACK_MIGRATION_PRESENT', 'MIGRATION_TREE_UNEXPECTED', 'UNKNOWN'];
