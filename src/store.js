// D1 access. Lists travel as one JSON parameter through json_each, so a batch costs one query, not one per row.

const TABLES = [
  "CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, login TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', checked_at INTEGER NOT NULL DEFAULT 0, removed_at INTEGER)",
  "CREATE INDEX IF NOT EXISTS accounts_login ON accounts(login)",
  "CREATE INDEX IF NOT EXISTS accounts_check ON accounts(status, checked_at)",
  "CREATE TABLE IF NOT EXISTS reports (account_id TEXT NOT NULL, category TEXT NOT NULL, install TEXT NOT NULL, net TEXT NOT NULL, reason TEXT NOT NULL, first_at INTEGER NOT NULL, last_at INTEGER NOT NULL, PRIMARY KEY (account_id, category, install))",
  "CREATE INDEX IF NOT EXISTS reports_last ON reports(last_at)",
  "CREATE TABLE IF NOT EXISTS voided (account_id TEXT NOT NULL, install TEXT NOT NULL, PRIMARY KEY (account_id, install))",
  "CREATE TABLE IF NOT EXISTS unconfirmed (account_id TEXT NOT NULL, install TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (account_id, install))",
  "CREATE TABLE IF NOT EXISTS touched (account_id TEXT PRIMARY KEY, at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS published (category TEXT NOT NULL, account_id TEXT NOT NULL, login TEXT NOT NULL, reports INTEGER NOT NULL, first_at INTEGER NOT NULL, last_at INTEGER NOT NULL, reasons TEXT NOT NULL, PRIMARY KEY (category, account_id))",
  "CREATE INDEX IF NOT EXISTS published_account ON published(account_id)",
  "CREATE TABLE IF NOT EXISTS events (version INTEGER NOT NULL, at INTEGER NOT NULL, op TEXT NOT NULL, category TEXT NOT NULL, account_id TEXT NOT NULL, login TEXT, reports INTEGER, why TEXT)",
  "CREATE INDEX IF NOT EXISTS events_version ON events(version)",
  "CREATE TABLE IF NOT EXISTS removals (account_id TEXT NOT NULL, login TEXT NOT NULL, at INTEGER NOT NULL, issue INTEGER, by TEXT)",
  "CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS hits (k TEXT PRIMARY KEY, at INTEGER NOT NULL, n INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS external (login TEXT NOT NULL, list TEXT NOT NULL, category TEXT NOT NULL, PRIMARY KEY (login, list)) WITHOUT ROWID",
  "CREATE TABLE IF NOT EXISTS uploads (id TEXT PRIMARY KEY, at INTEGER NOT NULL, issue INTEGER, body TEXT NOT NULL)",
  // What Twitch says about an account beyond its status: created_at 0 and day '' when Twitch gave no date.
  "CREATE TABLE IF NOT EXISTS facts (account_id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, day TEXT NOT NULL, bare INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS facts_day ON facts(day)",
  "CREATE TABLE IF NOT EXISTS installs (install TEXT PRIMARY KEY, first_at INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS reports_install ON reports(install)",
  // Once: the installations that reported before the relay kept track of them are as old as their first report.
  "INSERT INTO installs (install, first_at) SELECT install, MIN(first_at) FROM reports WHERE NOT EXISTS (SELECT 1 FROM meta WHERE k = 'installs_from_reports') GROUP BY install ON CONFLICT(install) DO NOTHING",
  "INSERT INTO meta (k, v) VALUES ('installs_from_reports', '1') ON CONFLICT(k) DO NOTHING",
  // A reporter took a report back: the next diff of the account reads this, since a report that ran out looks the same.
  "CREATE TABLE IF NOT EXISTS retracted (account_id TEXT PRIMARY KEY, at INTEGER NOT NULL)",
  // Accounts installations may have banned through the list: kept findable for a removal after their reports are gone.
  "CREATE TABLE IF NOT EXISTS confirmed (account_id TEXT PRIMARY KEY, at INTEGER NOT NULL)",
];

// removals.by of a ban lifted without a request; a colon is in no GitHub login.
export const LIFT_BY = "relay:";

// reports.net names who reported: the network operator with this prefix, or the bare hash of the address's network
// where none is known (and in every row from before operators were counted). Only the first is a reporter of its own.
export const OPERATOR = "a:";

const IDS = "SELECT value FROM json_each(?1)";

let schemaReady = null;

export function ensureSchema(db) {
  if (!schemaReady)
    schemaReady = db.batch(TABLES.map(sql => db.prepare(sql))).catch(err => {
      schemaReady = null;
      throw err;
    });
  return schemaReady;
}

const META_DEFAULTS = {
  version: 0, pending_commit: 0, changes_since: 0, prune_at: 0, commit: "", commit_at: 0, error: "", twitch_error: "",
  ext_checked_at: 0, ext_want: "{}", ext_have: "{}", ext_error: "",
  // Removals taken, and how many of them a version has told the installations about.
  removals_n: 0, removals_seen: 0,
};

export async function readMeta(db) {
  const { results } = await db.prepare("SELECT k, v FROM meta").all();
  const meta = { ...META_DEFAULTS };
  for (const { k, v } of results)
    if (k in meta) meta[k] = typeof META_DEFAULTS[k] === "number" ? Number(v) : v;
  return meta;
}

export function writeMeta(db, values) {
  const rows = JSON.stringify(Object.entries(values).map(([k, v]) => ({ k, v: String(v) })));
  return db.prepare("INSERT INTO meta (k, v) SELECT json_extract(value, '$.k'), json_extract(value, '$.v') FROM json_each(?1) WHERE true ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(rows);
}

export async function takeLock(db, now, seconds) {
  const r = await db.prepare("INSERT INTO meta (k, v) VALUES ('lock', ?1) ON CONFLICT(k) DO UPDATE SET v = excluded.v WHERE CAST(meta.v AS INTEGER) < ?2")
    .bind(String(now + seconds), now).run();
  return r.meta.changes > 0;
}

export function releaseLock(db) {
  return db.prepare("UPDATE meta SET v = '0' WHERE k = 'lock'").run();
}

// One counter per key and hour; the answer is the count after this spend.
export async function spend(db, key, now, amount) {
  const row = await db.prepare("INSERT INTO hits (k, at, n) VALUES (?1, ?2, ?3) ON CONFLICT(k) DO UPDATE SET n = hits.n + excluded.n RETURNING n")
    .bind(`${key}:${Math.floor(now / 3600)}`, now, amount).first();
  return Number(row.n);
}

// One counter per key and UTC day. Its row is dated to the day's end, so the hourly prune keeps it until then.
export async function spendDay(db, key, now, amount) {
  const day = Math.floor(now / 86400);
  const row = await db.prepare("INSERT INTO hits (k, at, n) VALUES (?1, ?2, ?3) ON CONFLICT(k) DO UPDATE SET n = hits.n + excluded.n RETURNING n")
    .bind(`${key}:d${day}`, (day + 1) * 86400, amount).first();
  return Number(row.n);
}

// A language file waiting for the submissions workflow. It belongs to one ticket, and only that ticket's number reads it.
export function keepUpload(db, id, now, body) {
  return db.prepare("INSERT INTO uploads (id, at, body) VALUES (?1, ?2, ?3)").bind(id, now, body).run();
}

export function bindUpload(db, id, issue) {
  return db.prepare("UPDATE uploads SET issue = ?2 WHERE id = ?1").bind(id, issue).run();
}

export function dropUpload(db, id) {
  return db.prepare("DELETE FROM uploads WHERE id = ?1").bind(id).run();
}

export async function readUpload(db, id, issue) {
  const row = await db.prepare("SELECT body FROM uploads WHERE id = ?1 AND issue = ?2").bind(id, issue).first();
  return row ? row.body : null;
}

// The first time an installation is heard from starts its waiting time; nothing later moves it.
export function seeInstall(db, install, now) {
  return db.prepare("INSERT INTO installs (install, first_at) VALUES (?1, ?2) ON CONFLICT(install) DO NOTHING").bind(install, now).run();
}

export async function recordReports(db, { install, net, now, items }) {
  const ids = JSON.stringify([...new Set(items.map(i => i.id))]);
  const [known, voided] = await db.batch([
    db.prepare(`SELECT id, status FROM accounts WHERE id IN (${IDS})`).bind(ids),
    db.prepare(`SELECT account_id FROM voided WHERE install = ?2 AND account_id IN (${IDS})`).bind(ids, install),
  ]);
  const status = new Map(known.results.map(r => [r.id, r.status]));
  const isVoided = new Set(voided.results.map(r => r.account_id));

  const accepted = [];
  const ignored = [];
  for (const item of items) {
    if (status.get(item.id) === "protected") ignored.push({ i: item.i, why: "protected" });
    else if (status.get(item.id) === "invalid") ignored.push({ i: item.i, why: "invalid" });
    else if (isVoided.has(item.id)) ignored.push({ i: item.i, why: "removed" });
    else accepted.push(item);
  }
  if (accepted.length === 0) return { accepted: 0, ignored };

  const rows = JSON.stringify(accepted.map(a => ({ id: a.id, login: a.login, category: a.category, reason: a.reason })));
  await db.batch([
    db.prepare("INSERT INTO accounts (id, login) SELECT json_extract(value, '$.id'), json_extract(value, '$.login') FROM json_each(?1) WHERE true ON CONFLICT(id) DO UPDATE SET status = CASE WHEN accounts.status = 'gone' THEN 'pending' ELSE accounts.status END")
      .bind(rows),
    // A repeated report keeps the operator it first came through; a row without one takes the repeat's.
    db.prepare(`INSERT INTO reports (account_id, category, install, net, reason, first_at, last_at) SELECT json_extract(value, '$.id'), json_extract(value, '$.category'), ?2, ?3, json_extract(value, '$.reason'), ?4, ?4 FROM json_each(?1) WHERE true ON CONFLICT(account_id, category, install) DO UPDATE SET reason = excluded.reason, last_at = excluded.last_at, net = CASE WHEN reports.net LIKE '${OPERATOR}%' THEN reports.net ELSE excluded.net END`)
      .bind(rows, install, net, now),
    touch(db, accepted.map(a => a.id)),
  ]);
  return { accepted: accepted.length, ignored };
}

export async function retractReports(db, { install, items }) {
  const rows = JSON.stringify(items.map(i => ({ id: i.id, category: i.category })));
  const named = "install = ?2 AND EXISTS (SELECT 1 FROM json_each(?1) AS j WHERE json_extract(j.value, '$.id') = reports.account_id AND (json_extract(j.value, '$.category') IS NULL OR json_extract(j.value, '$.category') = reports.category))";
  // Dated before the touch below, so the diff that reads the touch also clears this.
  const at = Date.now();
  const [, deleted] = await db.batch([
    db.prepare(`INSERT INTO retracted (account_id, at) SELECT DISTINCT account_id, ?3 FROM reports WHERE ${named} ON CONFLICT(account_id) DO UPDATE SET at = excluded.at`)
      .bind(rows, install, at),
    db.prepare(`DELETE FROM reports WHERE ${named}`).bind(rows, install),
    touch(db, items.map(i => i.id)),
  ]);
  return deleted.meta.changes;
}

export function touch(db, ids) {
  return db.prepare(`INSERT INTO touched (account_id, at) SELECT DISTINCT value, ?2 FROM json_each(?1) WHERE true ON CONFLICT(account_id) DO UPDATE SET at = excluded.at`)
    .bind(JSON.stringify([...new Set(ids)]), Date.now());
}

export async function findAccounts(db, ids, logins) {
  const { results } = await db.prepare(`SELECT id, login, status, removed_at FROM accounts WHERE id IN (${IDS}) OR login IN (SELECT value FROM json_each(?2))`)
    .bind(JSON.stringify(ids), JSON.stringify(logins)).all();
  return results;
}

// Which of these accounts are on a list, and which still have reports: one round trip.
export async function removalState(db, ids) {
  const json = JSON.stringify(ids);
  const [listed, reported] = await db.batch([
    db.prepare(`SELECT DISTINCT account_id FROM published WHERE account_id IN (${IDS})`).bind(json),
    db.prepare(`SELECT DISTINCT account_id FROM reports WHERE account_id IN (${IDS})`).bind(json),
  ]);
  return { listed: new Set(listed.results.map(r => r.account_id)), reported: new Set(reported.results.map(r => r.account_id)) };
}

// Several day counters in one round trip: the counts after this spend, in the order of the keys.
export async function spendDays(db, keys, now, amount) {
  const day = Math.floor(now / 86400);
  const rows = await db.batch(keys.map(key =>
    db.prepare("INSERT INTO hits (k, at, n) VALUES (?1, ?2, ?3) ON CONFLICT(k) DO UPDATE SET n = hits.n + excluded.n RETURNING n")
      .bind(`${key}:d${day}`, (day + 1) * 86400, amount)));
  return rows.map(r => Number(r.results[0].n));
}

// final: a maintainer confirmed the removal, so the reporters of the account are remembered and their next report
// of it is ignored. Until then they are only noted, so a later confirmation still finds them.
// login, issue and by are the audit trail of a removal, read by hand in D1.
export async function removeAccounts(db, accounts, { now, issue, by, final }) {
  const ids = JSON.stringify(accounts.map(a => a.id));
  const rows = JSON.stringify(accounts.map(a => ({ id: a.id, login: a.login })));
  const reporters = final
    ? [
      db.prepare(`INSERT INTO voided (account_id, install) SELECT account_id, install FROM reports WHERE account_id IN (${IDS}) ON CONFLICT DO NOTHING`).bind(ids),
      db.prepare(`INSERT INTO voided (account_id, install) SELECT account_id, install FROM unconfirmed WHERE account_id IN (${IDS}) ON CONFLICT DO NOTHING`).bind(ids),
      db.prepare(`DELETE FROM unconfirmed WHERE account_id IN (${IDS})`).bind(ids),
    ]
    : [
      db.prepare(`INSERT INTO unconfirmed (account_id, install, at) SELECT account_id, install, ?2 FROM reports WHERE account_id IN (${IDS}) ON CONFLICT DO NOTHING`).bind(ids, now),
    ];
  await db.batch([
    ...reporters,
    db.prepare(`DELETE FROM reports WHERE account_id IN (${IDS})`).bind(ids),
    db.prepare(`UPDATE accounts SET removed_at = ?2 WHERE id IN (${IDS})`).bind(ids, now),
    db.prepare("INSERT INTO removals (account_id, login, at, issue, by) SELECT json_extract(value, '$.id'), json_extract(value, '$.login'), ?2, ?3, ?4 FROM json_each(?1)")
      .bind(rows, now, issue, by),
    touch(db, accounts.map(a => a.id)),
    // removed.json changes even when no list does (an account already off the list still has bans to lift), and
    // installations read it only with a new version: the count tells the next pass that one is owed.
    writeMeta(db, { pending_commit: 1 }),
    db.prepare("INSERT INTO meta (k, v) VALUES ('removals_n', '1') ON CONFLICT(k) DO UPDATE SET v = CAST(CAST(meta.v AS INTEGER) + 1 AS TEXT)"),
  ]);
}

// The version moves for removals that changed no list; taken counts the removals this version covers.
export function noteRemovals(db, version, taken) {
  return writeMeta(db, { version, removals_seen: taken, pending_commit: 1 }).run();
}

// An exempt account still marked ok is due at once, so it leaves the lists on the next pass.
// An account checked before the relay kept Twitch's facts has none yet, and is due at once as well.
export async function accountsToCheck(db, staleBefore, limit, exempt = []) {
  const { results } = await db.prepare(`SELECT a.id AS id, a.login AS login, a.status AS status, f.created_at AS created, f.bare AS bare FROM accounts AS a LEFT JOIN facts AS f ON f.account_id = a.id WHERE a.status = 'pending' OR (a.status IN ('ok', 'gone') AND a.checked_at < ?1) OR (a.status = 'ok' AND a.id IN (SELECT value FROM json_each(?3))) OR (a.status = 'ok' AND f.account_id IS NULL) ORDER BY a.status = 'pending' DESC, f.account_id IS NULL DESC, a.checked_at LIMIT ?2`)
    .bind(staleBefore, limit, JSON.stringify(exempt)).all();
  return results;
}

export function setChecked(db, rows, now) {
  return db.prepare("UPDATE accounts SET status = j.status, login = COALESCE(j.login, accounts.login), checked_at = ?2 FROM (SELECT json_extract(value, '$.id') AS id, json_extract(value, '$.status') AS status, json_extract(value, '$.login') AS login FROM json_each(?1)) AS j WHERE accounts.id = j.id")
    .bind(JSON.stringify(rows), now);
}

// rows: {id, created, day, bare} of the accounts Twitch answered about.
export function setFacts(db, rows) {
  return db.prepare("INSERT INTO facts (account_id, created_at, day, bare) SELECT json_extract(value, '$.id'), json_extract(value, '$.created'), json_extract(value, '$.day'), json_extract(value, '$.bare') FROM json_each(?1) WHERE true ON CONFLICT(account_id) DO UPDATE SET created_at = excluded.created_at, day = excluded.day, bare = excluded.bare")
    .bind(JSON.stringify(rows));
}

export async function readTouched(db, limit) {
  const { results } = await db.prepare("SELECT account_id, at FROM touched ORDER BY at LIMIT ?1").bind(limit).all();
  return results;
}

// The reported accounts as they stand, before anything is asked of them: nets counts the network operators among
// the installations known since establishedBefore, and created, day and bare are Twitch's facts (null: none yet).
function desiredRows(db, ids, establishedBefore) {
  return db.prepare(`SELECT r.category AS category, r.account_id AS id, a.login AS login, a.removed_at AS removed_at, COUNT(DISTINCT CASE WHEN i.first_at <= ?2 AND r.net LIKE '${OPERATOR}%' THEN r.net END) AS nets, f.created_at AS created, f.day AS day, f.bare AS bare, EXISTS (SELECT 1 FROM external AS e WHERE e.login = a.login AND e.category = r.category) AS listed, EXISTS (SELECT 1 FROM external AS x WHERE x.login = a.login AND x.category = 'exempt') AS exempt, MIN(r.first_at) AS first_at, MAX(r.last_at) AS last_at, GROUP_CONCAT(DISTINCT r.reason) AS reasons FROM reports AS r JOIN accounts AS a ON a.id = r.account_id LEFT JOIN installs AS i ON i.install = r.install LEFT JOIN facts AS f ON f.account_id = a.id WHERE a.status = 'ok' AND r.account_id IN (${IDS}) GROUP BY r.category, r.account_id`)
    .bind(JSON.stringify(ids), establishedBefore);
}

// Per list and creation day of these accounts: how many reported accounts with an untouched profile share it.
// A known bot day needs no such count, and could be thousands of accounts long.
function clusterCounts(db, ids, { clustered, knownDays }) {
  return db.prepare(`SELECT r.category AS category, f.day AS day, COUNT(DISTINCT f.account_id) AS n FROM facts AS f JOIN accounts AS a ON a.id = f.account_id JOIN reports AS r ON r.account_id = f.account_id WHERE f.bare = 1 AND a.status = 'ok' AND r.category IN (SELECT value FROM json_each(?2)) AND f.day IN (SELECT DISTINCT day FROM facts WHERE account_id IN (${IDS}) AND day <> '' AND day NOT IN (SELECT value FROM json_each(?3))) GROUP BY r.category, f.day`)
    .bind(JSON.stringify(ids), JSON.stringify(clustered), JSON.stringify(knownDays));
}

// Everything one diff reads, in one round trip: {rows, previous, states, clusters, retracted}.
export async function diffInputs(db, ids, establishedBefore, evidence) {
  const json = JSON.stringify(ids);
  const [rows, previous, states, clusters, retracted] = await db.batch([
    desiredRows(db, ids, establishedBefore),
    db.prepare(`SELECT category, account_id AS id, login, reports, first_at, last_at, reasons FROM published WHERE account_id IN (${IDS})`).bind(json),
    db.prepare(`SELECT id, status, removed_at FROM accounts WHERE id IN (${IDS})`).bind(json),
    clusterCounts(db, ids, evidence),
    db.prepare(`SELECT account_id FROM retracted WHERE account_id IN (${IDS})`).bind(json),
  ]);
  return {
    rows: rows.results,
    previous: previous.results,
    states: new Map(states.results.map(r => [r.id, r])),
    clusters: new Map(clusters.results.map(r => [r.category + ":" + r.day, r.n])),
    retracted: new Set(retracted.results.map(r => r.account_id)),
  };
}

// An account that tips its creation day over or under the line changes what the others of that day are worth:
// the ones the day now vouches for and that are not listed, and the listed ones of a day that no longer does.
// Only those, so a day's size never multiplies the work of one report.
export async function dayMates(db, ids, { clustered, knownDays, sameDay }) {
  const { results } = await db.prepare(`WITH days AS (SELECT DISTINCT day FROM facts WHERE account_id IN (${IDS}) AND day <> '' AND day NOT IN (SELECT value FROM json_each(?3))), counted AS (SELECT c.value AS category, d.day AS day, (SELECT COUNT(DISTINCT f.account_id) FROM facts AS f JOIN accounts AS a ON a.id = f.account_id JOIN reports AS r ON r.account_id = f.account_id WHERE f.day = d.day AND f.bare = 1 AND a.status = 'ok' AND r.category = c.value) AS n FROM days AS d JOIN json_each(?2) AS c) SELECT DISTINCT f.account_id AS id FROM counted AS k JOIN facts AS f ON f.day = k.day JOIN accounts AS o ON o.id = f.account_id WHERE (k.n >= ?4 AND f.bare = 1 AND o.status = 'ok' AND o.removed_at IS NULL AND EXISTS (SELECT 1 FROM reports AS r WHERE r.account_id = f.account_id AND r.category = k.category) AND NOT EXISTS (SELECT 1 FROM published AS p WHERE p.category = k.category AND p.account_id = f.account_id)) OR (k.n < ?4 AND EXISTS (SELECT 1 FROM published AS p WHERE p.category = k.category AND p.account_id = f.account_id)) LIMIT 300`)
    .bind(JSON.stringify(ids), JSON.stringify(clustered), JSON.stringify(knownDays), sameDay).all();
  return results.map(r => r.id);
}

// One external list file replaces its rows; accounts whose login arrives or leaves are diffed again.
// Three statements for the caller's batch: a free Worker may send only 50 queries per run.
export function replaceExternal(db, { list, category, logins }) {
  const names = JSON.stringify(logins);
  return [
    db.prepare("INSERT INTO touched (account_id, at) SELECT a.id, ?3 FROM accounts AS a WHERE EXISTS (SELECT 1 FROM external AS e WHERE e.login = a.login AND e.list = ?1) <> (a.login IN (SELECT value FROM json_each(?2))) ON CONFLICT(account_id) DO UPDATE SET at = excluded.at")
      .bind(list, names, Date.now()),
    db.prepare("DELETE FROM external WHERE list = ?1 AND login NOT IN (SELECT value FROM json_each(?2))").bind(list, names),
    db.prepare("INSERT INTO external (login, list, category) SELECT DISTINCT value, ?1, ?3 FROM json_each(?2) WHERE true ON CONFLICT DO NOTHING")
      .bind(list, names, category),
  ];
}

export async function publishedRows(db, ids) {
  const sql = ids
    ? `SELECT category, account_id AS id, login, reports, first_at, last_at, reasons FROM published WHERE account_id IN (${IDS})`
    : "SELECT category, account_id AS id, login, reports, first_at, last_at, reasons FROM published";
  const stmt = db.prepare(sql);
  const { results } = await (ids ? stmt.bind(JSON.stringify(ids)) : stmt).all();
  return results;
}

// Writes one diff: the published table, the events and the touched rows it consumed.
// lifts: {id, login, why} of bans to lift without a request; confirmed: ids at banFrom or more; ids: every account read.
export function applyDiff(db, { desired, removedKeys, events, version, now, touchedIds, touchedUpTo, lifts = [], confirmed = [], ids = touchedIds }) {
  const stmts = [];
  if (lifts.length)
    stmts.push(db.prepare("INSERT INTO removals (account_id, login, at, issue, by) SELECT json_extract(value, '$.id'), json_extract(value, '$.login'), ?2, NULL, ?3 || json_extract(value, '$.why') FROM json_each(?1)")
      .bind(JSON.stringify(lifts), now, LIFT_BY));
  if (confirmed.length)
    stmts.push(db.prepare("INSERT INTO confirmed (account_id, at) SELECT DISTINCT value, ?2 FROM json_each(?1) WHERE true ON CONFLICT(account_id) DO UPDATE SET at = excluded.at")
      .bind(JSON.stringify(confirmed), now));
  stmts.push(db.prepare(`DELETE FROM retracted WHERE account_id IN (${IDS}) AND at <= ?2`).bind(JSON.stringify(ids), touchedUpTo));
  if (desired.length)
    stmts.push(db.prepare("INSERT INTO published (category, account_id, login, reports, first_at, last_at, reasons) SELECT json_extract(value, '$.category'), json_extract(value, '$.id'), json_extract(value, '$.login'), json_extract(value, '$.reports'), json_extract(value, '$.first_at'), json_extract(value, '$.last_at'), json_extract(value, '$.reasons') FROM json_each(?1) WHERE true ON CONFLICT(category, account_id) DO UPDATE SET login = excluded.login, reports = excluded.reports, first_at = excluded.first_at, last_at = excluded.last_at, reasons = excluded.reasons")
      .bind(JSON.stringify(desired.map(r => ({ category: r.category, id: r.id, login: r.login, reports: r.reports, first_at: r.first_at, last_at: r.last_at, reasons: r.reasons || "" })))));
  if (removedKeys.length)
    stmts.push(db.prepare("DELETE FROM published WHERE category || ':' || account_id IN (SELECT value FROM json_each(?1))").bind(JSON.stringify(removedKeys)));
  if (events.length)
    stmts.push(db.prepare("INSERT INTO events (version, at, op, category, account_id, login, reports, why) SELECT ?2, ?3, json_extract(value, '$.op'), json_extract(value, '$.category'), json_extract(value, '$.id'), json_extract(value, '$.login'), json_extract(value, '$.reports'), json_extract(value, '$.why') FROM json_each(?1)")
      .bind(JSON.stringify(events), version, now));
  stmts.push(db.prepare(`DELETE FROM touched WHERE account_id IN (${IDS}) AND at <= ?2`).bind(JSON.stringify(touchedIds), touchedUpTo));
  if (events.length) stmts.push(writeMeta(db, { version, pending_commit: 1 }));
  return db.batch(stmts);
}

export async function eventsSince(db, version) {
  const { results } = await db.prepare("SELECT version, at, op, category, account_id AS id, login, reports, why FROM events WHERE version > ?1 ORDER BY version, rowid").bind(version).all();
  return results;
}

export async function recentRemovals(db, since) {
  // by comes from the row MAX(at) picked: SQLite fills a bare column from that row.
  const { results } = await db.prepare("SELECT account_id, MAX(at) AS at, by FROM removals WHERE at >= ?1 GROUP BY account_id ORDER BY at, account_id").bind(since).all();
  return results;
}

// Hourly: expire old reports, trim the change log and forget what nothing points at any more.
export async function prune(db, now, meta, { keepDays, changesDays, uploadDays, installDays }) {
  const keepFrom = now - keepDays * 86400;
  const changesFrom = now - changesDays * 86400;
  const last = await db.prepare("SELECT MAX(version) AS v FROM events WHERE at < ?1").bind(changesFrom).first();
  const since = Math.max(meta.changes_since, Number(last?.v ?? 0));
  await db.batch([
    // What an installation reported while it was new counts from the hour it has been known long enough.
    db.prepare("INSERT INTO touched (account_id, at) SELECT DISTINCT r.account_id, ?3 FROM reports AS r JOIN installs AS i ON i.install = r.install WHERE i.first_at > ?1 AND i.first_at <= ?2 ON CONFLICT(account_id) DO UPDATE SET at = excluded.at")
      .bind(meta.prune_at - installDays * 86400, now - installDays * 86400, Date.now()),
    db.prepare("INSERT INTO touched (account_id, at) SELECT DISTINCT account_id, ?2 FROM reports WHERE last_at < ?1 ON CONFLICT(account_id) DO UPDATE SET at = excluded.at").bind(keepFrom, Date.now()),
    db.prepare("DELETE FROM reports WHERE last_at < ?1").bind(keepFrom),
    db.prepare("DELETE FROM events WHERE at < ?1").bind(changesFrom),
    db.prepare("DELETE FROM removals WHERE at < ?1").bind(keepFrom),
    db.prepare("DELETE FROM unconfirmed WHERE at < ?1").bind(keepFrom),
    db.prepare("DELETE FROM hits WHERE at < ?1").bind(now - 7200),
    db.prepare("DELETE FROM uploads WHERE at < ?1").bind(now - uploadDays * 86400),
    // An account that was confirmed stays as long as a report would: a ban placed through the list outlives its reports.
    db.prepare("DELETE FROM confirmed WHERE at < ?1").bind(keepFrom),
    db.prepare("DELETE FROM accounts WHERE removed_at IS NULL AND NOT EXISTS (SELECT 1 FROM reports WHERE reports.account_id = accounts.id) AND NOT EXISTS (SELECT 1 FROM published WHERE published.account_id = accounts.id) AND NOT EXISTS (SELECT 1 FROM touched WHERE touched.account_id = accounts.id) AND NOT EXISTS (SELECT 1 FROM confirmed WHERE confirmed.account_id = accounts.id)"),
    db.prepare("DELETE FROM facts WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE accounts.id = facts.account_id)"),
    db.prepare("DELETE FROM installs WHERE first_at < ?1 AND NOT EXISTS (SELECT 1 FROM reports WHERE reports.install = installs.install)").bind(keepFrom),
    writeMeta(db, { changes_since: since, prune_at: now }),
  ]);
  return since;
}

export async function counts(db, banFrom) {
  const [byCategory, pending] = await db.batch([
    db.prepare("SELECT category, COUNT(*) AS n, SUM(reports >= ?1) AS confirmed FROM published GROUP BY category").bind(banFrom),
    db.prepare("SELECT COUNT(*) AS n FROM accounts WHERE status = 'pending'"),
  ]);
  const lists = {};
  for (const r of byCategory.results) lists[r.category] = { count: r.n, confirmed: r.confirmed };
  return { lists, pending: pending.results[0]?.n ?? 0 };
}
