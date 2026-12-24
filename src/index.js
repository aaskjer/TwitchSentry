// TwitchSentry bot list relay: installs report here, the cron writes the public `botlist` branch.
// It also files the tickets of whoever has no GitHub account.

import { LIMITS, parseReport, parseRetract, parseRemoval, networkOf, operatorOf, hashKey, constantTimeEqual } from "./rules.js";
import { TICKET_LIMITS, parseTicket, issueOf, parseTranslation, issueOfTranslation, ticketsConfigured, filesConfigured,
  parseRemovalTicket, issueOfRemoval, parseSpam, issueOfSpam, parseProfile, issueOfProfile, parseLanguage, issueOfLanguage } from "./tickets.js";
import * as store from "./store.js";
import { publish } from "./publish.js";
import { createIssue } from "./github.js";
import { getUsers, twitchConfigured } from "./twitch.js";

const HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };

function reply(status, body, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...HEADERS, ...extra } });
}

function refuse(status, error, extra) {
  return reply(status, { ok: false, error }, extra);
}

// Tests set the clock and the address with headers; only with TEST_MODE, which production never has.
function clock(env, request) {
  if (env.TEST_MODE === "1") {
    const t = request.headers.get("X-Test-Now");
    if (t && /^\d+$/.test(t)) return Number(t);
  }
  return Math.floor(Date.now() / 1000);
}

async function readJson(request, max = LIMITS.maxBody) {
  const type = (request.headers.get("Content-Type") || "").toLowerCase();
  if (!type.startsWith("application/json")) return { status: 415, error: "send application/json" };
  if (Number(request.headers.get("Content-Length") || 0) > max) return { status: 413, error: "body too large" };
  const text = await request.text();
  if (text.length > max) return { status: 413, error: "body too large" };
  try {
    return { body: JSON.parse(text) };
  } catch {
    return { status: 400, error: "body is not JSON" };
  }
}

function untilNextHour(now) {
  return { "Retry-After": String(3600 - (now % 3600)) };
}

function untilNextDay(now) {
  return { "Retry-After": String(86400 - (now % 86400)) };
}

// The network operator Cloudflare names for the request. Tests name one with a header, "none" for a request
// without; a test that names nothing gets an operator per network, so its addresses stay apart.
function operator(env, request, net) {
  if (env.TEST_MODE !== "1") return operatorOf(request.cf ? request.cf.asn : null);
  const named = request.headers.get("X-Test-ASN");
  if (named === null) return "net:" + net;
  return /^\d+$/.test(named) ? operatorOf(Number(named)) : null;
}

// Who is asking, as salted hashes: the network for limits, its operator for independence, never the address itself.
// Two addresses of one operator (a line's IPv4 and IPv6, two customers of one provider) are one reporter.
async function sender(env, request, now) {
  if (!env.HASH_SALT) return { response: refuse(503, "the relay is not configured yet") };
  const ip = (env.TEST_MODE === "1" && request.headers.get("X-Test-IP")) || request.headers.get("CF-Connecting-IP");
  const net = networkOf(ip);
  if (!net) return { response: refuse(400, "no client address") };
  const netKey = await hashKey(env.HASH_SALT, "net", net);
  if (await store.spend(env.DB, "req:" + netKey, now, 1) > LIMITS.netRequestsPerHour)
    return { response: refuse(429, "too many requests from this network", untilNextHour(now)) };
  const by = operator(env, request, net);
  return { netKey, reporter: by ? store.OPERATOR + await hashKey(env.HASH_SALT, "asn", by) : netKey };
}

async function spendItems(env, netKey, installKey, now, n) {
  const byNet = await store.spend(env.DB, "items:" + netKey, now, n);
  const byInstall = await store.spend(env.DB, "inst:" + installKey, now, n);
  return byNet <= LIMITS.netItemsPerHour && byInstall <= LIMITS.installItemsPerHour;
}

async function report(env, request) {
  const now = clock(env, request);
  const who = await sender(env, request, now);
  if (who.response) return who.response;
  const read = await readJson(request);
  if (read.error) return refuse(read.status, read.error);
  const parsed = parseReport(read.body);
  if (parsed.error) return refuse(400, parsed.error);

  const installKey = await hashKey(env.HASH_SALT, "install", parsed.install);
  if (!await spendItems(env, who.netKey, installKey, now, parsed.items.length))
    return refuse(429, "too many reports this hour", untilNextHour(now));
  await store.seeInstall(env.DB, installKey, now);
  const result = parsed.items.length
    ? await store.recordReports(env.DB, { install: installKey, net: who.reporter, now, items: parsed.items })
    : { accepted: 0, ignored: [] };
  const ignored = [...parsed.ignored, ...result.ignored].sort((a, b) => a.i - b.i);
  return reply(200, { ok: true, accepted: result.accepted, ignored });
}

async function retract(env, request) {
  const now = clock(env, request);
  const who = await sender(env, request, now);
  if (who.response) return who.response;
  const read = await readJson(request);
  if (read.error) return refuse(read.status, read.error);
  const parsed = parseRetract(read.body);
  if (parsed.error) return refuse(400, parsed.error);

  const installKey = await hashKey(env.HASH_SALT, "install", parsed.install);
  if (!await spendItems(env, who.netKey, installKey, now, parsed.items.length))
    return refuse(429, "too many requests this hour", untilNextHour(now));
  const retracted = parsed.items.length ? await store.retractReports(env.DB, { install: installKey, items: parsed.items }) : 0;
  return reply(200, { ok: true, retracted, ignored: parsed.ignored });
}

// One of the day's tickets for this network and this installation, and one of the hour's for everybody. `back` returns it.
async function takeTurn(env, who, install, now) {
  // The network's count comes first, then the installation's: one over its limit never uses up what others share.
  // The installation is hashed apart from the bot list's, so a day's count matches nothing kept about reports.
  const db = env.DB;
  const installHash = await hashKey(env.HASH_SALT, "ticket", install);
  const netKey = "tkt:" + who.netKey;
  const installKey = "tkt:i:" + installHash;
  if (await store.spendDay(db, netKey, now, 1) > TICKET_LIMITS.perNetworkPerDay)
    return { response: refuse(429, "too many tickets from this network today", untilNextDay(now)) };
  if (await store.spendDay(db, installKey, now, 1) > TICKET_LIMITS.perInstallPerDay) {
    await store.spendDay(db, netKey, now, -1);
    return { response: refuse(429, "too many tickets from this installation today", untilNextDay(now)) };
  }
  if (await store.spend(db, "tkt:all", now, 1) > TICKET_LIMITS.perHour) {
    await store.spendDay(db, netKey, now, -1);
    await store.spendDay(db, installKey, now, -1);
    return { response: refuse(429, "too many tickets this hour", untilNextHour(now)) };
  }
  const back = async () => {
    await store.spendDay(db, netKey, now, -1);
    await store.spendDay(db, installKey, now, -1);
    await store.spend(db, "tkt:all", now, -1);
  };
  return { back, installHash };
}

async function fileIssue(env, issue) {
  try {
    return await createIssue(env, issue);
  } catch (err) {
    return { error: String(err && err.message ? err.message : err) };
  }
}

// A ticket from a settings window, filed as an issue by the tickets' own account: a bug, an idea, a translation, a bot
// list removal, spam wording or a profile. Nothing of it is stored here, and all of them share one count.
async function ticket(env, request, parse = parseTicket, issue = issueOf, maxBody = LIMITS.maxBody) {
  if (!ticketsConfigured(env)) return refuse(503, "tickets are not taken here at the moment");
  const now = clock(env, request);
  const who = await sender(env, request, now);
  if (who.response) return who.response;
  const read = await readJson(request, maxBody);
  if (read.error) return refuse(read.status, read.error);
  const parsed = parse(read.body);
  if (parsed.error) return refuse(400, parsed.error);

  const turn = await takeTurn(env, who, parsed.install, now);
  if (turn.response) return turn.response;
  const made = await fileIssue(env, issue(parsed));
  if (made.error) {
    // A ticket GitHub did not take costs nobody a turn.
    await turn.back();
    console.warn("ticket:", made.error);
    return refuse(502, "GitHub did not take the ticket; try again later");
  }
  return reply(200, { ok: true, number: made.number, url: made.url });
}

// A complete language file is far too long for an issue: it waits here, and its ticket says where. The file is the
// request's body as it stands, never parsed here; what the ticket says about it comes in a header.
async function language(env, request) {
  if (!filesConfigured(env)) return refuse(503, "language files are not taken here at the moment");
  const now = clock(env, request);
  const who = await sender(env, request, now);
  if (who.response) return who.response;
  const head = request.headers.get("X-Ticket") || "";
  if (!head || head.length > TICKET_LIMITS.fileHeader) return refuse(400, "the X-Ticket header is missing or too long");
  let about;
  try {
    about = JSON.parse(decodeURIComponent(head));
  } catch {
    return refuse(400, "the X-Ticket header is not JSON");
  }
  if (about === null || typeof about !== "object" || Array.isArray(about)) return refuse(400, "the X-Ticket header is not a JSON object");
  if (Number(request.headers.get("Content-Length") || 0) > TICKET_LIMITS.fileBytes) return refuse(413, "file is too large");
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > TICKET_LIMITS.fileBytes) return refuse(413, "file is too large");
  let file;
  try {
    file = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return refuse(400, "file is not UTF-8");
  }
  const parsed = parseLanguage({ ...about, file });
  if (parsed.error) return refuse(400, parsed.error);

  const turn = await takeTurn(env, who, parsed.install, now);
  if (turn.response) return turn.response;
  // Files have a count of their own on top: they are what fills the database.
  const db = env.DB;
  const fileKeys = ["file:i:" + turn.installHash, "file:all"];
  const back = async () => {
    await store.spendDays(db, fileKeys, now, -1);
    await turn.back();
  };
  const [byInstall, inAll] = await store.spendDays(db, fileKeys, now, 1);
  if (byInstall > TICKET_LIMITS.filesPerInstallPerDay || inAll > TICKET_LIMITS.filesPerDay) {
    await back();
    return refuse(429, byInstall > TICKET_LIMITS.filesPerInstallPerDay
      ? "too many language files from this installation today" : "too many language files today", untilNextDay(now));
  }

  const id = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, "0")).join("");
  let made;
  try {
    await store.keepUpload(db, id, now, parsed.file);
    const home = (env.PUBLIC_URL || new URL(request.url).origin).replace(/\/+$/, "");
    made = await fileIssue(env, issueOfLanguage(parsed, `${home}/v1/upload/${id}`));
  } catch (err) {
    made = { error: String(err && err.message ? err.message : err) };
  }
  if (made.error) {
    await store.dropUpload(db, id);
    await back();
    console.warn("language:", made.error);
    return refuse(502, "GitHub did not take the ticket; try again later");
  }
  await store.bindUpload(db, id, made.number);
  return reply(200, { ok: true, number: made.number, url: made.url });
}

// Read by the submissions workflow only: with its key, and with the number of the ticket the file came with.
async function upload(env, request, id) {
  const key = (env.UPLOAD_KEY || "").trim();
  if (!key) return refuse(503, "language files are not configured yet");
  const auth = (request.headers.get("Authorization") || "").trim();
  if (!constantTimeEqual(auth, "Bearer " + key)) return refuse(401, "not allowed");
  const issue = new URL(request.url).searchParams.get("issue") || "";
  if (!/^[0-9a-f]{32}$/.test(id) || !/^[1-9][0-9]{0,9}$/.test(issue)) return refuse(404, "no such file");
  const body = await store.readUpload(env.DB, id, Number(issue));
  if (body === null) return refuse(404, "no such file");
  return new Response(body, { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
}

// Called by the removal workflow only; a removal is written to the branch before this answers.
async function remove(env, request) {
  const key = (env.REMOVAL_KEY || "").trim();
  if (!key) return refuse(503, "removals are not configured yet");
  const auth = (request.headers.get("Authorization") || "").trim();
  if (!constantTimeEqual(auth, "Bearer " + key)) return refuse(401, "not allowed");
  const now = clock(env, request);
  const read = await readJson(request);
  if (read.error) return refuse(read.status, read.error);
  const parsed = parseRemoval(read.body);
  if (parsed.error) return refuse(400, parsed.error);

  const db = env.DB;
  const found = new Map((await store.findAccounts(db, parsed.ids, parsed.logins)).map(a => [a.id, a]));
  const knownLogins = new Set([...found.values()].map(a => a.login));
  const renamed = new Map();
  const unknown = parsed.logins.filter(l => !knownLogins.has(l));
  if (unknown.length && twitchConfigured(env)) {
    try {
      const users = await getUsers(env, db, { logins: unknown });
      for (const u of users.values()) renamed.set(u.login, u.id);
      for (const a of await store.findAccounts(db, [...renamed.values()], [])) found.set(a.id, a);
    } catch (err) {
      console.warn("removal: Twitch lookup failed", String(err.message || err));
    }
  }

  const accounts = [...found.values()];
  const { listed, reported } = accounts.length ? await store.removalState(db, accounts.map(a => a.id)) : { listed: new Set(), reported: new Set() };
  // Still to do for an account: off a list, its reports dropped, or its first entry in removed.json. One taken off
  // earlier with nothing reported since has none of that left.
  // In the order the ticket names them, so the ones that come off are its first.
  const place = new Map(parsed.logins.map((name, i) => [name, i]));
  for (const [login, id] of renamed) if (!place.has(id)) place.set(id, place.get(login));
  const placeOf = a => Math.min(place.get(a.login) ?? LIMITS.maxNames, place.get(a.id) ?? LIMITS.maxNames);
  const due = accounts.filter(a => listed.has(a.id) || reported.has(a.id) || a.removed_at == null)
    .sort((a, b) => placeOf(a) - placeOf(b));
  const already = accounts.filter(a => !due.includes(a));

  // Without a maintainer's look only so many come off a day, per requester and in all; the rest of the ticket waits.
  let take = due;
  let waiting = [];
  if (!parsed.confirmed && due.length) {
    // Spent first and handed back after, so two tickets at once never share the same room.
    const keys = ["rm:" + (parsed.by || "?").toLowerCase(), "rm:all"];
    const [byRequester, inAll] = await store.spendDays(db, keys, now, due.length);
    const over = Math.max(0, byRequester - LIMITS.removalsPerRequesterPerDay, inAll - LIMITS.removalsPerDay);
    const room = Math.max(0, due.length - over);
    if (room < due.length) await store.spendDays(db, keys, now, room - due.length);
    take = due.slice(0, room);
    waiting = due.slice(room);
  }
  // A confirmation also makes final what the same ticket took off before.
  const acted = parsed.confirmed ? accounts : take;
  if (acted.length) await store.removeAccounts(db, acted, { now, issue: parsed.issue, by: parsed.by, final: parsed.confirmed });

  const matched = new Set();
  for (const a of accounts) {
    matched.add(a.id);
    matched.add(a.login);
  }
  for (const [login, id] of renamed) if (found.has(id)) matched.add(login);
  const unlisted = [...new Set([...parsed.ids, ...parsed.logins])].filter(n => !matched.has(n));

  const result = acted.length ? await publish(env, { now, waitForLock: 5 }) : { ok: true, committed: false };
  const named = list => list.map(a => ({ id: a.id, login: a.login }));
  return reply(200, {
    ok: true,
    removed: named(take.filter(a => listed.has(a.id))),
    cleared: named(take.filter(a => !listed.has(a.id))),
    waiting: named(waiting),
    already: named(already),
    final: parsed.confirmed,
    limit: { perRequester: LIMITS.removalsPerRequesterPerDay, perDay: LIMITS.removalsPerDay },
    unlisted,
    unreadable: parsed.unreadable,
    version: result.version ?? null,
    committed: Boolean(result.committed),
    commit: result.commit ?? null,
    error: result.error ?? result.skipped ?? null,
  });
}

function external(env, meta) {
  if (!env.EXTERNAL_REPO) return null;
  let have = {};
  try { have = JSON.parse(meta.ext_have); } catch { /* shown as empty */ }
  return {
    repo: env.EXTERNAL_REPO,
    checkedAt: meta.ext_checked_at ? new Date(meta.ext_checked_at * 1000).toISOString() : null,
    lists: Object.fromEntries(Object.entries(have).map(([list, h]) => [list, h.n])),
    error: meta.ext_error || null,
  };
}

async function health(env) {
  const meta = await store.readMeta(env.DB);
  const { lists, pending } = await store.counts(env.DB, LIMITS.banFrom);
  return reply(200, {
    ok: !meta.error && !meta.twitch_error && !meta.ext_error,
    version: meta.version,
    commit: meta.commit || null,
    committedAt: meta.commit_at ? new Date(meta.commit_at * 1000).toISOString() : null,
    waitingToCommit: meta.pending_commit === 1,
    error: meta.error || null,
    twitchError: meta.twitch_error || null,
    lists,
    pendingChecks: pending,
    external: external(env, meta),
    configured: {
      github: Boolean(env.GITHUB_TOKEN && env.GITHUB_REPO && env.GITHUB_BRANCH),
      twitch: twitchConfigured(env),
      salt: Boolean(env.HASH_SALT),
      removals: Boolean(env.REMOVAL_KEY),
      external: Boolean(env.EXTERNAL_REPO),
      tickets: ticketsConfigured(env),
      files: filesConfigured(env),
    },
  });
}

function home(env) {
  const branch = `https://github.com/${env.GITHUB_REPO}/tree/${env.GITHUB_BRANCH}`;
  return new Response(`TwitchSentry bot list relay.\nThe list itself: ${branch}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

export default {
  async fetch(request, env) {
    try {
      await store.ensureSchema(env.DB);
      const { pathname } = new URL(request.url);
      const route = `${request.method} ${pathname}`;
      switch (route) {
        case "GET /": return home(env);
        case "GET /v1/health": return await health(env);
        case "POST /v1/report": return await report(env, request);
        case "POST /v1/retract": return await retract(env, request);
        case "POST /v1/remove": return await remove(env, request);
        case "POST /v1/ticket": return await ticket(env, request);
        case "POST /v1/translation": return await ticket(env, request, parseTranslation, issueOfTranslation);
        case "POST /v1/removal": return await ticket(env, request, parseRemovalTicket, issueOfRemoval);
        case "POST /v1/spam": return await ticket(env, request, parseSpam, issueOfSpam);
        case "POST /v1/profile": return await ticket(env, request, parseProfile, issueOfProfile, TICKET_LIMITS.profileBody);
        case "POST /v1/language": return await language(env, request);
      }
      if (request.method === "GET" && pathname.startsWith("/v1/upload/")) return await upload(env, request, pathname.slice(11));
      if (env.TEST_MODE === "1" && route === "POST /__test/publish") {
        const read = await readJson(request);
        return reply(200, await publish(env, { now: clock(env, request), force: Boolean(read.body && read.body.force) }));
      }
      return refuse(pathname.startsWith("/v1/") || pathname === "/" ? 405 : 404, "no such endpoint");
    } catch (err) {
      console.error("relay failed", err && err.stack ? err.stack : String(err));
      return refuse(500, "the relay failed; try again later");
    }
  },

  async scheduled(controller, env, ctx) {
    ctx.waitUntil(publish(env).then(
      r => console.log("publish", JSON.stringify(r)),
      err => console.error("publish failed", err && err.stack ? err.stack : String(err)),
    ));
  },
};
