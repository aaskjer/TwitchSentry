// Pure rules of the bot list relay: no I/O, so the tests run them directly.

export const SCHEMA = 1;
export const CATEGORIES = ["spam", "lurkbot", "botwave"];
export const FILE_OF = { spam: "spam", lurkbot: "lurkbots", botwave: "botwaves" };

export const LIMITS = {
  maxBody: 64 * 1024,
  maxItems: 50,
  maxNames: 50,
  netRequestsPerHour: 120,
  netItemsPerHour: 3000,
  installItemsPerHour: 2000,
  publishFrom: 1,
  banFrom: 2,
  // An installation counts as a reporter of its own once the relay has known it this long; until then, and
  // without a network operator to tell it by, its reports only keep an account listed.
  installDays: 7,
  // A removal is a mistake undone: the account needs this many independent reporters to return, and once a
  // maintainer confirmed it, the installs that reported it are ignored for that account from then on.
  afterRemoval: 3,
  // What comes off without a maintainer's look, a UTC day: per requester and in all. The rest of a ticket waits.
  removalsPerRequesterPerDay: 10,
  removalsPerDay: 50,
  keepDays: 365,
  changesDays: 7,
  // How long a language file sent without a GitHub account waits for the submissions workflow.
  uploadDays: 7,
  recheckDays: 7,
  lockSeconds: 110,
  externalCheckSeconds: 1800,
  externalMaxNames: 100000,
};

// The second witness: a report is confirmed by the matching group of isdsdataarchive/twitch_ban_lists, never made
// by it. The exempt groups (harmless accounts, unbanned ones) cancel that confirmation.
export const EXTERNAL_LISTS = {
  "spam_bot_list.txt": "spam",
  "porn_bot_acc_list.txt": "spam",
  "seller_advertising_list.txt": "spam",
  "viewer_bot_list.txt": "lurkbot",
  "follower_bot_list.txt": "botwave",
  "hate_troll_list_0_g.txt": "botwave",
  "hate_troll_list_h_m.txt": "botwave",
  "hate_troll_list_n_z.txt": "botwave",
  "whitelisted_bots.txt": "exempt",
  "greylisted_bots.txt": "exempt",
  "unban_list": "exempt",
};
export const EXTERNAL_REASON = "external_list";

export const REASONS = new Set([
  "spam_domain", "spam_domain_spaced", "spaced_url", "spelled_dot_url", "bracketed_dot_url", "invite_link",
  "keyword", "strong_keyword", "keyword_phrase", "handoff", "service_offer", "custom_pattern", "conversation_scam",
  "offer", "search_redirect", "offer_quantity", "offer_repeated", "offer_catalogue", "campaign_tag",
  "assembly_instruction", "redemption_code", "voucher_code", "voucher_pattern",
  "known_day", "same_day",
  "follow_wave", "raid_swarm", "hate_raid", "bot_wave", "text_wave",
]);

// What Twitch itself has to show about an account before a report of it counts. A report is a claim by whoever
// sent it; the profile and the creation date are not. Spam has no such test: its reason is a chat message, which
// never reaches the relay.
export const EVIDENCE = {
  // Creation days of known bot farms, as Silent Bot Protection ships them.
  knownDays: ["2024-05-05"],
  // This many reported accounts with an untouched profile, made the same UTC day, vouch for each other.
  sameDay: 3,
  // A bot wave account may also simply be new: made this many days before its first report at most.
  youngDays: 30,
  defaultAvatar: "user-default-pictures",
  clustered: ["lurkbot", "botwave"],
};

// Accounts channels rely on; a misreport must never put one of them on everybody's ban list.
export const SERVICE_BOTS = new Set([
  "nightbot", "streamelements", "moobot", "fossabot", "wizebot", "streamlabs", "sery_bot", "soundalerts",
  "pretzelrocks", "kofistreambot", "blerp", "botrixoficial", "own3d", "tangiabot", "frostytoolsdotcom",
  "streamstickers", "stay_hydrated_bot", "lumiastream", "mixitupbot", "creatisbot", "streamerbot",
  "songlistbot", "deepbot", "phantombot", "coebot", "vivbot", "botisimo", "stream_elements",
]);

// Never listed whatever is reported, by id so a rename cannot slip past: the maintainer's test account (cggbot___).
export const EXEMPT_IDS = new Set(["1208229893"]);

const INSTALL_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const VERSION_RE = /^v\d{1,3}\.\d{1,3}\.\d{1,3}(-[a-z]{1,10}\.\d{1,3})?$/;
const ID_RE = /^[1-9][0-9]{0,19}$/;
const LOGIN_RE = /^[a-z0-9_]{1,25}$/;
const REASON_RE = /^[a-z][a-z0-9_]{1,31}$/;
const GITHUB_LOGIN_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;

export function normaliseLogin(value) {
  if (typeof value !== "string") return null;
  const login = value.trim().replace(/^@/, "").toLowerCase();
  return LOGIN_RE.test(login) ? login : null;
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function headerOf(body) {
  if (!isObject(body)) return { error: "body is not a JSON object" };
  const install = typeof body.install === "string" ? body.install.toLowerCase() : "";
  if (!INSTALL_RE.test(install)) return { error: "install is not a version 4 UUID" };
  const version = typeof body.version === "string" ? body.version : "";
  if (!VERSION_RE.test(version)) return { error: "version is not a TwitchSentry release tag" };
  return { install, version };
}

export function parseReport(body) {
  const head = headerOf(body);
  if (head.error) return { error: head.error };
  if (!Array.isArray(body.reports) || body.reports.length === 0) return { error: "reports is empty" };
  if (body.reports.length > LIMITS.maxItems) return { error: `more than ${LIMITS.maxItems} reports` };

  const items = [];
  const ignored = [];
  const seen = new Set();
  body.reports.forEach((r, i) => {
    if (!isObject(r)) return ignored.push({ i, why: "not_an_object" });
    if (!CATEGORIES.includes(r.category)) return ignored.push({ i, why: "category" });
    const id = typeof r.id === "string" ? r.id.trim() : "";
    if (!ID_RE.test(id)) return ignored.push({ i, why: "id" });
    if (EXEMPT_IDS.has(id)) return ignored.push({ i, why: "protected" });
    const login = normaliseLogin(r.login);
    if (!login) return ignored.push({ i, why: "login" });
    if (SERVICE_BOTS.has(login)) return ignored.push({ i, why: "service_bot" });
    const raw = typeof r.reason === "string" ? r.reason : "";
    if (!REASON_RE.test(raw)) return ignored.push({ i, why: "reason" });
    const key = r.category + ":" + id;
    if (seen.has(key)) return ignored.push({ i, why: "duplicate" });
    seen.add(key);
    items.push({ i, category: r.category, id, login, reason: REASONS.has(raw) ? raw : "other" });
  });
  return { install: head.install, version: head.version, items, ignored };
}

export function parseRetract(body) {
  const head = headerOf(body);
  if (head.error) return { error: head.error };
  if (!Array.isArray(body.retract) || body.retract.length === 0) return { error: "retract is empty" };
  if (body.retract.length > LIMITS.maxItems) return { error: `more than ${LIMITS.maxItems} retractions` };

  const items = [];
  const ignored = [];
  body.retract.forEach((r, i) => {
    if (!isObject(r)) return ignored.push({ i, why: "not_an_object" });
    const id = typeof r.id === "string" ? r.id.trim() : "";
    if (!ID_RE.test(id)) return ignored.push({ i, why: "id" });
    if (r.category !== undefined && !CATEGORIES.includes(r.category)) return ignored.push({ i, why: "category" });
    items.push({ i, id, category: r.category ?? null });
  });
  return { install: head.install, version: head.version, items, ignored };
}

// A name may be a login (with or without @) or a numeric id; all-digit logins exist, so digits are tried as both.
export function parseRemoval(body) {
  if (!isObject(body)) return { error: "body is not a JSON object" };
  if (!Array.isArray(body.names) || body.names.length === 0) return { error: "names is empty" };
  if (body.names.length > LIMITS.maxNames) return { error: `more than ${LIMITS.maxNames} names` };
  const ids = new Set();
  const logins = new Set();
  const unreadable = [];
  for (const raw of body.names) {
    const text = typeof raw === "string" ? raw.trim() : "";
    if (ID_RE.test(text)) ids.add(text);
    const login = normaliseLogin(text);
    if (login) logins.add(login);
    else if (!ID_RE.test(text)) unreadable.push(String(raw).slice(0, 40));
  }
  const issue = Number.isInteger(body.issue) && body.issue > 0 ? body.issue : null;
  const by = typeof body.by === "string" && GITHUB_LOGIN_RE.test(body.by) ? body.by : null;
  // Only the literal true: the workflow sends it for a ticket a maintainer labelled.
  return { ids: [...ids], logins: [...logins], unreadable, issue, by, confirmed: body.confirmed === true };
}

function expandIPv6(ip) {
  const zone = ip.indexOf("%");
  if (zone >= 0) ip = ip.slice(0, zone);
  let tail = [];
  const v4 = ip.match(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const n = v4.slice(1).map(Number);
    tail = [((n[0] << 8) | n[1]).toString(16), ((n[2] << 8) | n[3]).toString(16)];
    ip = ip.slice(0, ip.length - v4[0].length) + "0:0";
  }
  const halves = ip.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - left.length - right.length;
  if (halves.length === 1 ? missing !== 0 : missing < 0) return null;
  const groups = [...left, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...right];
  if (groups.length !== 8 || groups.some(g => !/^[0-9a-f]{1,4}$/i.test(g))) return null;
  if (tail.length) groups.splice(6, 2, ...tail);
  return groups.map(g => parseInt(g, 16).toString(16));
}

// The network an address belongs to, an IPv4 /24 or an IPv6 /48: what the hourly limits count by, and who
// reported where Cloudflare names no operator.
export function networkOf(ip) {
  if (typeof ip !== "string" || ip.length === 0) return null;
  const v4 = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const n = v4.slice(1).map(Number);
    if (n.some(x => x > 255)) return null;
    return `v4:${n[0]}.${n[1]}.${n[2]}`;
  }
  const groups = expandIPv6(ip);
  if (!groups) return null;
  if (groups.slice(0, 5).every(g => g === "0") && groups[5] === "ffff") {
    const a = parseInt(groups[6], 16), b = parseInt(groups[7], 16);
    return `v4:${a >> 8}.${a & 255}.${b >> 8}`;
  }
  return "v6:" + groups.slice(0, 3).join(":");
}

export async function hashKey(salt, kind, value) {
  const data = new TextEncoder().encode(`${salt}\u0000${kind}\u0000${value}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].slice(0, 16).map(b => b.toString(16).padStart(2, "0")).join("");
}

export function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

// What Twitch says about an account decides whether it may be listed at all.
export function verdictOf(user) {
  if (!user) return "gone";
  if (EXEMPT_IDS.has(String(user.id))) return "protected";
  if (user.type || user.broadcaster_type) return "protected";
  if (SERVICE_BOTS.has(String(user.login).toLowerCase())) return "protected";
  return "ok";
}

// What the relay keeps of Twitch's answer: the creation time, its UTC day, and whether the profile was never touched.
export function factsOf(user) {
  const at = Date.parse(user && typeof user.created_at === "string" ? user.created_at : "");
  const created = Number.isFinite(at) && at > 0 ? Math.floor(at / 1000) : 0;
  const bare = String(user?.profile_image_url ?? "").toLowerCase().includes(EVIDENCE.defaultAvatar)
    && String(user?.description ?? "").trim() === "";
  return { created, day: created ? new Date(created * 1000).toISOString().slice(0, 10) : "", bare: bare ? 1 : 0 };
}

// Twitch shows a creation date in the viewer's own time zone, and installs match it that way: the day counts
// wherever on earth it was that day, from UTC+14 to UTC-12.
export function onKnownDay(created) {
  if (!created) return false;
  return EVIDENCE.knownDays.some(day => {
    const start = Date.parse(day + "T00:00:00Z") / 1000;
    return created >= start - 14 * 3600 && created < start + 36 * 3600;
  });
}

// facts: {created, bare} as kept from Twitch; cluster: reported accounts with an untouched profile made the same day;
// firstAt: the account's first report on this list.
export function isSupported(category, facts, cluster, firstAt) {
  if (!EVIDENCE.clustered.includes(category)) return true;
  if (!facts || !facts.created || !facts.bare) return false;
  if (onKnownDay(facts.created) || cluster >= EVIDENCE.sameDay) return true;
  return category === "botwave" && facts.created >= firstAt - EVIDENCE.youngDays * 86400;
}

export function isPublishable(reports, removed) {
  return reports >= (removed ? LIMITS.afterRemoval : LIMITS.publishFrom);
}

// One login per line; a chat command in front of it (/unban name) and anything after it are left aside.
// One expression over the lowered text, duplicates left to SQL: a 13,000-line file has to fit the Worker's CPU budget.
const EXTERNAL_LINE = /^[ \t]*(?:\/[a-z]+[ \t]+)?@?([a-z0-9_]{1,25})(?![a-z0-9_])(?=[ \t\r]|$)/gm;

export function parseExternalList(text) {
  const logins = [];
  const lower = String(text ?? "").toLowerCase();
  EXTERNAL_LINE.lastIndex = 0;
  for (let m; logins.length < LIMITS.externalMaxNames && (m = EXTERNAL_LINE.exec(lower));) logins.push(m[1]);
  return logins;
}

// The next list file to bring up to date: new or changed at the source, or one the source or EXTERNAL_LISTS dropped.
// want: {file: blob sha}; have: {file: {sha, category, n}}. clear names the category to empty first.
// Exempt files go first, so a first import never confirms an account its exemption arrives for a pass later.
export function nextExternal(want, have) {
  const order = Object.entries(EXTERNAL_LISTS).sort(([, a], [, b]) => (a === "exempt" ? 0 : 1) - (b === "exempt" ? 0 : 1));
  for (const [list, category] of order) {
    const sha = want[list] || null;
    const held = have[list];
    if (sha && (!held || held.sha !== sha || held.category !== category))
      return { list, sha, category, clear: held && held.category !== category ? held.category : null };
    if (!sha && held) return { list, sha: null, category: held.category, clear: null };
  }
  for (const [list, held] of Object.entries(have))
    if (!(list in EXTERNAL_LISTS)) return { list, sha: null, category: held.category, clear: null };
  return null;
}

// nets: the network operators among the established installations that reported the account. Whoever else
// reported it (a new installation, one without a known operator) counts as one reporter together, and only
// where no established one did: any number of made-up installations is still one voice.
// A matching external entry counts as one more independent reporter, never for an exempt or a removed account.
export function withWitness(row) {
  const { nets, listed, exempt, created, day, bare, ...rest } = row;
  const own = Math.max(1, nets);
  const reasons = String(row.reasons || "");
  if (!listed || exempt || row.removed_at != null) return { ...rest, reports: own };
  return { ...rest, reports: own + 1, reasons: reasons ? reasons + "," + EXTERNAL_REASON : EXTERNAL_REASON };
}

// The network operator as the relay counts it; a request Cloudflare names none for has no operator.
export function operatorOf(asn) {
  return Number.isInteger(asn) && asn > 0 ? "as" + asn : null;
}

export function keyOf(category, id) {
  return category + ":" + id;
}

// Old and new rows of the touched accounts -> the events a client applies; a row is {category, id, login, reports}.
export function diff(previous, desired, whyGone) {
  const before = new Map(previous.map(r => [keyOf(r.category, r.id), r]));
  const after = new Map(desired.map(r => [keyOf(r.category, r.id), r]));
  const events = [];
  for (const [key, row] of after) {
    const old = before.get(key);
    if (!old) events.push({ op: "add", category: row.category, id: row.id, login: row.login, reports: row.reports });
    else if (old.login !== row.login || old.reports !== row.reports)
      events.push({ op: "update", category: row.category, id: row.id, login: row.login, reports: row.reports });
  }
  for (const [key, row] of before) {
    if (!after.has(key))
      events.push({ op: "remove", category: row.category, id: row.id, why: whyGone(row) });
  }
  const order = { add: 0, update: 1, remove: 2 };
  events.sort((a, b) => order[a.op] - order[b.op] || a.category.localeCompare(b.category) || compareIds(a.id, b.id));
  return events;
}

// removed: by request; gone: Twitch no longer has it; protected: partner, affiliate, staff, a service bot or exempt;
// dropped: its reports were retracted or expired, or Twitch no longer supports them. A removal concerns the row when the row's reports predate it,
// since a returning account only counts reports made after its removal.
export function whyGoneOf(account, row) {
  if (!account) return "dropped";
  if (account.removed_at != null && account.removed_at >= row.first_at) return "removed";
  if (account.status === "gone") return "gone";
  if (account.status === "protected") return "protected";
  return "dropped";
}

// Bans placed through the list that are owed a lift without anyone asking: the account stood at banFrom and no
// longer does on any list, because a reporter took a report back or Twitch now protects it. Reports that ran out,
// an account Twitch no longer has and one Twitch's facts stopped supporting lift nothing.
// previous and desired are published rows; states: id -> {status}; retracted: ids a reporter took a report back for.
export function liftsOf(previous, desired, states, retracted) {
  const stillConfirmed = new Set(desired.filter(r => r.reports >= LIMITS.banFrom).map(r => r.id));
  const lifts = new Map();
  for (const row of previous) {
    if (row.reports < LIMITS.banFrom || stillConfirmed.has(row.id) || lifts.has(row.id)) continue;
    const why = states.get(row.id)?.status === "protected" ? "protected" : retracted.has(row.id) ? "retracted" : null;
    if (why) lifts.set(row.id, { id: row.id, login: row.login, why });
  }
  return [...lifts.values()];
}

export function compareIds(a, b) {
  return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
}

function day(seconds) {
  return new Date(seconds * 1000).toISOString().slice(0, 10);
}

function stamp(seconds) {
  return new Date(seconds * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
}

function json(value) {
  return JSON.stringify(value, null, 1) + "\n";
}

// Why removed.json names an id nobody asked to remove; a removal on request carries none.
const LIFT_WHY = { "relay:retracted": "retracted", "relay:protected": "protected" };

// published rows: {category, id, login, reports, first_at, last_at, reasons}; events: {version, at, op, ...};
// removals: {account_id, at, by}.
export function buildFiles({ version, now, published, events, changesSince, removals, repo, form, external = null }) {
  const files = {};
  const lists = {};
  for (const category of CATEGORIES) {
    const rows = published
      .filter(r => r.category === category)
      .sort((a, b) => a.login.localeCompare(b.login) || compareIds(a.id, b.id));
    const name = FILE_OF[category];
    files[name + ".json"] = json({
      schema: SCHEMA, version, updated: stamp(now), category, banFrom: LIMITS.banFrom,
      accounts: rows.map(r => ({
        id: r.id, login: r.login, reports: r.reports, first: day(r.first_at), last: day(r.last_at),
        reasons: String(r.reasons || "").split(",").filter(Boolean).sort(),
      })),
    });
    const confirmed = rows.filter(r => r.reports >= LIMITS.banFrom).map(r => r.login);
    files[name + ".txt"] = confirmed.length ? confirmed.join("\n") + "\n" : "";
    lists[category] = { file: name + ".json", text: name + ".txt", count: rows.length, confirmed: confirmed.length };
  }
  files["changes.json"] = json({
    schema: SCHEMA, version, since: changesSince,
    changes: events.map(e => {
      const out = { v: e.version, at: stamp(e.at), op: e.op, category: e.category, id: e.id };
      if (e.op === "remove") out.why = e.why;
      else { out.login = e.login; out.reports = e.reports; }
      return out;
    }),
  });
  files["removed.json"] = json({
    schema: SCHEMA, version,
    removed: removals.map(r => ({ id: r.account_id, at: day(r.at), ...(LIFT_WHY[r.by] ? { why: LIFT_WHY[r.by] } : {}) })),
  });
  files["index.json"] = json({
    schema: SCHEMA, version, updated: stamp(now), banFrom: LIMITS.banFrom, lists,
    changes: { file: "changes.json", since: changesSince },
    removed: { file: "removed.json", count: removals.length },
    ...(external ? { witness: { repo: external, lists: EXTERNAL_LISTS } } : {}),
  });
  files["README.md"] = readme(repo, form, external);
  return files;
}

function witnessSection(external) {
  if (!external) return "";
  const files = category => Object.keys(EXTERNAL_LISTS).filter(f => EXTERNAL_LISTS[f] === category).map(f => `\`${f}\``);
  const groups = category => files(category).join(", ");
  const either = category => files(category).join(", ").replace(/, ([^,]*)$/, " or $1");
  return `
## The second witness

An account TwitchSentry reported counts one more independent channel when it is also on the matching list of
[${external}](https://github.com/${external}), and then carries the reason \`${EXTERNAL_REASON}\`. Those lists
never put an account here by themselves: every account on this branch was found by TwitchSentry.

| List here | Confirmed by |
|---|---|
| \`spam\` | ${groups("spam")} |
| \`lurkbots\` | ${groups("lurkbot")} |
| \`botwaves\` | ${groups("botwave")} |

An account on ${either("exempt")} is never confirmed that way, nor is one removed on request.
`;
}

export function readme(repo, form, external = null) {
  const removal = `https://github.com/${repo}/issues/new?template=${form}`;
  const sources = external ? "independent sources" : "independent channels";
  return `# TwitchSentry Bot List

Twitch accounts that [TwitchSentry](https://github.com/${repo}) installations identified as bots, in three lists:

| List | What put an account there |
|---|---|
| \`spam.json\` / \`spam.txt\` | Spam Scoring: a decisive hit (known spam domain, spam keyword, conversation scam, ...) or a bot wave of new accounts sharing one address or the same words |
| \`lurkbots.json\` / \`lurkbots.txt\` | Silent Bot Protection: a bot-shaped name created on a known bot day, or with others the same day |
| \`botwaves.json\` / \`botwaves.txt\` | Follow Wave Protection follow waves, Raid Protection spam swarms and Hate Raid Protection waves |

This branch is written automatically every few minutes and holds nothing else. Use it freely: the data is
dedicated to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

## Was an account listed by mistake?

[Request its removal](${removal}). It comes off the list as soon as the request is read, and every TwitchSentry
installation that banned it through this list lifts that ban. A request takes ${LIMITS.removalsPerRequesterPerDay} accounts a day
off this way; what it names beyond that waits until a maintainer has read it. Once a maintainer confirmed a
removal, the installations that reported the account are not counted for it again.

## What a report has to show

A report is one installation's word, so the relay holds it against what Twitch itself says about the account:

- \`lurkbots\` and \`botwaves\` take only accounts whose profile was never touched (the default picture, no
  description), and only where the day Twitch made the account supports the report:
  a known bot day (${EVIDENCE.knownDays.join(", ")}), at least ${EVIDENCE.sameDay} reported accounts made the same day, or for \`botwaves\` an
  account at most ${EVIDENCE.youngDays} days old when it was first reported. An account that no longer fits leaves the list.
  \`spam\` has no such test: its reason is a chat message, and no message ever reaches the relay.
- Reporters are told apart by their network operator, not by their address, and an installation counts as a
  reporter of its own once the relay has known it for ${LIMITS.installDays} days. Until then its report lists an account and
  confirms nothing, however many installations say the same.

## Reading the lists

- \`*.txt\`: one login per line, only accounts at least **${LIMITS.banFrom} ${sources}** reported${external ? " (each a channel, or the second witness below)" : ""}.
  This is the list to import into a ban tool.
- \`*.json\`: every listed account, with \`reports\` (${sources}), \`first\`/\`last\` report day
  and \`reasons\`. One report is enough to appear here; TwitchSentry only bans from \`banFrom\` reports.
  Twitch ids are stable, logins are refreshed when an account renames.
- \`index.json\`: the current \`version\` and counts. Poll this file; the others only change with it.
  GitHub serves raw files with a five-minute cache, so polling faster gains nothing.
- \`changes.json\`: every change since version \`since\`, oldest first (\`add\`, \`update\`, \`remove\` with
  \`why\`: \`removed\` on request, \`gone\` from Twitch, \`protected\`, \`dropped\` when its reports were
  retracted or expired, or Twitch no longer supports them). A reader at \`since\` or later can catch up from this file alone.
- \`removed.json\`: ids whose bans are to be lifted, from the last ${LIMITS.keepDays} days: accounts removed on request,
  and with a \`why\` accounts that were confirmed and no longer are, because a reporter took its report back
  (\`retracted\`) or Twitch now protects the account (\`protected\`). Every new entry comes with a new \`version\`.

Partners, affiliates, Twitch staff, well-known service bots and the maintainer's test account are never
listed. Neither the reporting channels nor any chat message are published.
${witnessSection(external)}`;
}
