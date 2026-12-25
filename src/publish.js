// One publish pass: check accounts with Twitch, turn touched accounts into events, write the branch.

import { LIMITS, CATEGORIES, EXEMPT_IDS, EVIDENCE, diff, isPublishable, isSupported, factsOf, withWitness, keyOf, whyGoneOf, verdictOf,
  liftsOf, buildFiles } from "./rules.js";
import * as store from "./store.js";
import { getUsers, twitchConfigured } from "./twitch.js";
import { commitFiles } from "./github.js";
import { refreshExternal } from "./sources.js";

export const REMOVAL_FORM = "botlist-removal.yml";

const TOUCHED_PER_ROUND = 500;
const ROUNDS = 3;
const LOOKUPS_PER_RUN = 16;

// Twitch refuses a whole lookup for one id it calls bad, so a refused lookup is halved until the bad ids stand alone;
// what is not reached within the budget waits for the next run.
async function lookUp(env, db, ids, budget) {
  if (budget.left <= 0) return { users: new Map(), invalid: [], skipped: ids };
  budget.left--;
  try {
    return { users: await getUsers(env, db, { ids }), invalid: [], skipped: [] };
  } catch (err) {
    // Twitch says "Bad Identifiers"; any other 400 is no reason to call an id bad, so it stops the pass instead.
    if (err.status !== 400 || !/identifier/i.test(err.message)) throw err;
    if (ids.length === 1) return { users: new Map(), invalid: ids, skipped: [] };
    const half = Math.ceil(ids.length / 2);
    const a = await lookUp(env, db, ids.slice(0, half), budget);
    const b = await lookUp(env, db, ids.slice(half), budget);
    return { users: new Map([...a.users, ...b.users]), invalid: [...a.invalid, ...b.invalid], skipped: [...a.skipped, ...b.skipped] };
  }
}

export async function verifyAccounts(env, db, now) {
  if (!twitchConfigured(env)) return { checked: 0, error: "Twitch is not configured" };
  const candidates = await store.accountsToCheck(db, now - LIMITS.recheckDays * 86400, 100, [...EXEMPT_IDS]);
  if (candidates.length === 0) return { checked: 0 };
  let found;
  try {
    found = await lookUp(env, db, candidates.map(r => r.id), { left: LOOKUPS_PER_RUN });
  } catch (err) {
    const error = String(err.message || err).slice(0, 300);
    await store.writeMeta(db, { twitch_error: error }).run();
    return { checked: 0, error };
  }
  const { users } = found;
  const invalid = new Set(found.invalid);
  const skipped = new Set(found.skipped);
  const rows = candidates.filter(r => !skipped.has(r.id));
  const updates = rows.map(r => {
    const u = users.get(r.id);
    return { id: r.id, status: invalid.has(r.id) ? "invalid" : verdictOf(u), login: u ? u.login : null };
  });
  // The profile and the creation date decide what a report is worth, so a change in them is a change too.
  const facts = rows.filter(r => users.has(r.id)).map(r => ({ id: r.id, ...factsOf(users.get(r.id)) }));
  const known = new Map(rows.map(r => [r.id, r]));
  const moved = new Set(facts.filter(f => known.get(f.id).created !== f.created || known.get(f.id).bare !== f.bare).map(f => f.id));
  const changed = updates.filter((u, i) => u.status !== rows[i].status || (u.login && u.login !== rows[i].login) || moved.has(u.id)).map(u => u.id);
  const stmts = [store.setChecked(db, updates, now), store.writeMeta(db, { twitch_error: "" })];
  if (facts.length) stmts.push(store.setFacts(db, facts));
  if (changed.length) stmts.push(store.touch(db, changed));
  await db.batch(stmts);
  return { checked: rows.length, changed: changed.length };
}

async function diffTouched(db, version, now) {
  const touched = await store.readTouched(db, TOUCHED_PER_ROUND);
  if (touched.length === 0) return { events: [], version, drained: true };
  const own = touched.map(t => t.account_id);
  const upTo = Math.max(...touched.map(t => t.at));
  const ids = [...new Set([...own, ...await store.dayMates(db, own, EVIDENCE)])];
  const { rows, previous, states, clusters, retracted } = await store.diffInputs(db, ids, now - LIMITS.installDays * 86400, EVIDENCE);
  const desired = rows
    .filter(r => isSupported(r.category, r, clusters.get(r.category + ":" + r.day) ?? 0, r.first_at))
    .map(withWitness)
    .filter(r => isPublishable(r.reports, r.removed_at != null));
  const events = diff(previous, desired, row => whyGoneOf(states.get(row.id), row));
  const kept = new Set(desired.map(r => keyOf(r.category, r.id)));
  const removedKeys = previous.map(r => keyOf(r.category, r.id)).filter(k => !kept.has(k));
  const next = events.length ? version + 1 : version;
  // Leaving banFrom always changes a list, so the entry removed.json gains for it comes with this diff's version.
  const lifts = liftsOf(previous, desired, states, retracted);
  const confirmed = [...new Set(desired.filter(r => r.reports >= LIMITS.banFrom).map(r => r.id))];
  await store.applyDiff(db, { desired, removedKeys, events, version: next, now, touchedIds: own, touchedUpTo: upTo, lifts, confirmed, ids });
  return { events, version: next, drained: touched.length < TOUCHED_PER_ROUND };
}

export function commitMessage(version, events) {
  const parts = [];
  for (const category of CATEGORIES) {
    const added = events.filter(e => e.category === category && e.op === "add").length;
    const removed = events.filter(e => e.category === category && e.op === "remove").length;
    if (added) parts.push(`+${added} ${category}`);
    if (removed) parts.push(`-${removed} ${category}`);
  }
  const updated = events.filter(e => e.op === "update").length;
  if (updated) parts.push(`${updated} updated`);
  return `Bot list v${version}` + (parts.length ? ": " + parts.join(", ") : "");
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function publish(env, { force = false, now = Math.floor(Date.now() / 1000), waitForLock = 0 } = {}) {
  const db = env.DB;
  await store.ensureSchema(db);
  let locked = await store.takeLock(db, now, LIMITS.lockSeconds);
  for (let i = 0; !locked && i < waitForLock; i++) {
    await sleep(2000);
    locked = await store.takeLock(db, now, LIMITS.lockSeconds);
  }
  if (!locked) return { ok: false, skipped: "another publish is running" };

  try {
    const meta = await store.readMeta(db);
    const verified = await verifyAccounts(env, db, now);
    const external = await refreshExternal(env, db, meta, now);
    let since = meta.changes_since;
    if (now - meta.prune_at >= 3600) since = await store.prune(db, now, meta, LIMITS);

    let version = meta.version;
    const events = [];
    for (let round = 0; round < ROUNDS; round++) {
      const r = await diffTouched(db, version, now);
      events.push(...r.events);
      version = r.version;
      if (r.drained) break;
    }

    // Installations read removed.json only when the version moves, so a removal that changed no list moves it too.
    const removalsOwed = meta.removals_n > meta.removals_seen;
    if (removalsOwed) {
      if (version === meta.version) version += 1;
      await store.noteRemovals(db, version, meta.removals_n);
    }

    const due = events.length > 0 || removalsOwed || meta.pending_commit === 1 || !meta.commit || force;
    if (!due) return { ok: true, changed: false, version, verified, external };
    if (!env.GITHUB_TOKEN || !env.GITHUB_REPO || !env.GITHUB_BRANCH) {
      await store.writeMeta(db, { error: "GitHub is not configured" }).run();
      return { ok: false, changed: events.length > 0, committed: false, version, verified, external, error: "GitHub is not configured" };
    }

    const [published, changes, removals] = await Promise.all([
      store.publishedRows(db, null),
      store.eventsSince(db, since),
      store.recentRemovals(db, now - LIMITS.keepDays * 86400),
    ]);
    const files = buildFiles({
      version, now, published, events: changes, changesSince: since, removals,
      repo: env.GITHUB_REPO, form: REMOVAL_FORM, external: env.EXTERNAL_REPO || null,
    });
    try {
      const sha = await commitFiles(env, files, commitMessage(version, events));
      await store.writeMeta(db, { pending_commit: 0, commit: sha, commit_at: now, error: "" }).run();
      return { ok: true, changed: events.length > 0, committed: true, version, commit: sha, verified, external };
    } catch (err) {
      const error = String(err.message || err).slice(0, 300);
      await store.writeMeta(db, { pending_commit: 1, error }).run();
      return { ok: false, changed: events.length > 0, committed: false, version, verified, external, error };
    }
  } finally {
    await store.releaseLock(db);
  }
}

