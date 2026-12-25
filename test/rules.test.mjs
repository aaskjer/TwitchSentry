import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseReport, parseRetract, parseRemoval, networkOf, hashKey, constantTimeEqual, verdictOf,
  isPublishable, diff, whyGoneOf, buildFiles, compareIds, normaliseLogin, LIMITS,
  parseExternalList, nextExternal, withWitness, EXTERNAL_LISTS, EXTERNAL_REASON, EXEMPT_IDS,
  factsOf, onKnownDay, isSupported, operatorOf, EVIDENCE, liftsOf,
} from "../src/rules.js";

const INSTALL = "3f2b8c1e-9d4a-4b7e-8a1c-2e5f6a7b8c9d";
const base = { install: INSTALL, version: "v3.2.0" };

test("a report keeps what is readable and says why the rest was left out", () => {
  const r = parseReport({
    ...base,
    reports: [
      { category: "spam", id: "1001", login: "@SpamBot_One", reason: "spam_domain" },
      { category: "spam", id: "1001", login: "spambot_one", reason: "keyword" },
      { category: "lurkbot", id: "1001", login: "spambot_one", reason: "known_day" },
      { category: "nonsense", id: "1002", login: "x", reason: "keyword" },
      { category: "spam", id: "01", login: "x", reason: "keyword" },
      { category: "spam", id: "1003", login: "has space", reason: "keyword" },
      { category: "spam", id: "1004", login: "nightbot", reason: "keyword" },
      { category: "spam", id: "1005", login: "ok_name", reason: "Not-A-Code" },
      { category: "botwave", id: "1006", login: "wave_bot", reason: "brand_new_code" },
      "text",
    ],
  });
  assert.equal(r.error, undefined);
  assert.deepEqual(r.items.map(i => [i.category, i.id, i.login, i.reason]), [
    ["spam", "1001", "spambot_one", "spam_domain"],
    ["lurkbot", "1001", "spambot_one", "known_day"],
    ["botwave", "1006", "wave_bot", "other"],
  ]);
  assert.deepEqual(r.ignored.map(x => [x.i, x.why]), [
    [1, "duplicate"], [3, "category"], [4, "id"], [5, "login"], [6, "service_bot"], [7, "reason"], [9, "not_an_object"],
  ]);
});

test("a report without a proper header is refused whole", () => {
  assert.match(parseReport(null).error, /JSON object/);
  assert.match(parseReport({ ...base, install: "not-a-uuid", reports: [{}] }).error, /UUID/);
  assert.match(parseReport({ ...base, install: "3f2b8c1e-9d4a-3b7e-8a1c-2e5f6a7b8c9d", reports: [{}] }).error, /UUID/);
  assert.match(parseReport({ ...base, version: "3.2.0", reports: [{}] }).error, /release tag/);
  assert.ok(parseReport({ ...base, version: "v3.2.0-beta.1", reports: [{ category: "spam", id: "1", login: "a", reason: "keyword" }] }).items.length === 1);
  assert.match(parseReport({ ...base, reports: [] }).error, /empty/);
  const many = Array.from({ length: LIMITS.maxItems + 1 }, (_, i) => ({ category: "spam", id: String(i + 1), login: "a", reason: "keyword" }));
  assert.match(parseReport({ ...base, reports: many }).error, /more than/);
});

test("an install id is read case-insensitively", () => {
  const r = parseReport({ ...base, install: INSTALL.toUpperCase(), reports: [{ category: "spam", id: "1", login: "a", reason: "keyword" }] });
  assert.equal(r.install, INSTALL);
});

test("a retraction may name a category or leave it open", () => {
  const r = parseRetract({ ...base, retract: [{ id: "1001", category: "spam" }, { id: "1002" }, { id: "x" }, { id: "3", category: "foo" }] });
  assert.deepEqual(r.items.map(i => [i.id, i.category]), [["1001", "spam"], ["1002", null]]);
  assert.deepEqual(r.ignored.map(x => x.why), ["id", "category"]);
});

test("a removal reads logins and ids, digits as both", () => {
  const r = parseRemoval({ names: ["@Some_Bot", " 12345 ", "bad name!", 7, "x".repeat(30)], issue: 42, by: "aaskjer" });
  assert.deepEqual(r.ids, ["12345"]);
  assert.deepEqual(r.logins, ["some_bot", "12345"]);
  assert.deepEqual(r.unreadable, ["bad name!", "7", "x".repeat(30)]);
  assert.equal(r.issue, 42);
  assert.equal(r.by, "aaskjer");
  assert.equal(parseRemoval({ names: ["a"], issue: -1, by: "<script>" }).by, null);
  assert.equal(parseRemoval({ names: ["a"], issue: -1 }).issue, null);
  assert.match(parseRemoval({ names: [] }).error, /empty/);
  assert.equal(r.confirmed, false);
  assert.equal(parseRemoval({ names: ["a"], confirmed: true }).confirmed, true);
  for (const almost of ["true", 1, "yes", {}, [true]])
    assert.equal(parseRemoval({ names: ["a"], confirmed: almost }).confirmed, false, JSON.stringify(almost));
});

test("reporters count per network: IPv4 /24, IPv6 /48", () => {
  assert.equal(networkOf("198.51.100.7"), "v4:198.51.100");
  assert.equal(networkOf("198.51.100.250"), "v4:198.51.100");
  assert.equal(networkOf("256.1.1.1"), null);
  assert.equal(networkOf("2001:db8:abcd:12::1"), "v6:2001:db8:abcd");
  assert.equal(networkOf("2001:0db8:abcd:0012:0000:0000:0000:0001"), "v6:2001:db8:abcd");
  assert.equal(networkOf("2001:db8::"), "v6:2001:db8:0");
  assert.equal(networkOf("::ffff:198.51.100.9"), "v4:198.51.100");
  assert.equal(networkOf("fe80::1%eth0"), "v6:fe80:0:0");
  assert.equal(networkOf("1:2:3:4:5:6:7:8:9"), null);
  assert.equal(networkOf("1::2::3"), null);
  assert.equal(networkOf(""), null);
  assert.equal(networkOf(null), null);
});

test("hashes depend on salt and kind, and never show the input", async () => {
  const a = await hashKey("salt", "net", "v4:1.2.3");
  assert.match(a, /^[0-9a-f]{32}$/);
  assert.notEqual(a, await hashKey("other", "net", "v4:1.2.3"));
  assert.notEqual(a, await hashKey("salt", "install", "v4:1.2.3"));
  assert.equal(a, await hashKey("salt", "net", "v4:1.2.3"));
});

test("the removal key is compared in full", () => {
  assert.ok(constantTimeEqual("Bearer abc", "Bearer abc"));
  assert.ok(!constantTimeEqual("Bearer abc", "Bearer abd"));
  assert.ok(!constantTimeEqual("Bearer ab", "Bearer abc"));
  assert.ok(!constantTimeEqual(null, "x"));
});

test("Twitch decides who may be listed", () => {
  assert.equal(verdictOf(undefined), "gone");
  assert.equal(verdictOf({ login: "a", type: "", broadcaster_type: "" }), "ok");
  assert.equal(verdictOf({ login: "a", type: "", broadcaster_type: "affiliate" }), "protected");
  assert.equal(verdictOf({ login: "a", type: "", broadcaster_type: "partner" }), "protected");
  assert.equal(verdictOf({ login: "a", type: "staff", broadcaster_type: "" }), "protected");
  assert.equal(verdictOf({ login: "StreamElements", type: "", broadcaster_type: "" }), "protected");
  assert.equal(verdictOf({ id: "1208229893", login: "renamed_later", type: "", broadcaster_type: "" }), "protected");
  assert.equal(verdictOf({ id: "1001", login: "cggbot___", type: "", broadcaster_type: "" }), "ok", "by id: whoever takes the login later is not exempt");
});

test("the maintainer's test account never gets in through a report", () => {
  assert.deepEqual([...EXEMPT_IDS], ["1208229893"]);
  const r = parseReport({ ...base, reports: [
    { category: "spam", id: "1208229893", login: "cggbot___", reason: "keyword" },
    { category: "botwave", id: "1208229893", login: "renamed_later", reason: "follow_wave" },
    { category: "spam", id: "1001", login: "cggbot___", reason: "keyword" },
  ] });
  assert.deepEqual(r.items.map(i => i.id), ["1001"]);
  assert.deepEqual(r.ignored.map(x => [x.i, x.why]), [[0, "protected"], [1, "protected"]]);
});

test("one reporter lists an account, a removed one needs three fresh ones", () => {
  assert.ok(!isPublishable(0, false));
  assert.ok(isPublishable(1, false));
  assert.ok(!isPublishable(2, true));
  assert.ok(isPublishable(3, true));
});

test("the diff names adds, changes and removals, in a stable order", () => {
  const prev = [
    { category: "spam", id: "2", login: "b", reports: 1, first_at: 10 },
    { category: "spam", id: "10", login: "c", reports: 2, first_at: 10 },
    { category: "lurkbot", id: "3", login: "d", reports: 1, first_at: 10 },
    { category: "spam", id: "4", login: "e", reports: 1, first_at: 10 },
  ];
  const next = [
    { category: "spam", id: "2", login: "b", reports: 2 },
    { category: "spam", id: "10", login: "c2", reports: 2 },
    { category: "spam", id: "4", login: "e", reports: 1 },
    { category: "botwave", id: "9", login: "w", reports: 1 },
  ];
  const events = diff(prev, next, row => "why-" + row.id);
  assert.deepEqual(events, [
    { op: "add", category: "botwave", id: "9", login: "w", reports: 1 },
    { op: "update", category: "spam", id: "2", login: "b", reports: 2 },
    { op: "update", category: "spam", id: "10", login: "c2", reports: 2 },
    { op: "remove", category: "lurkbot", id: "3", why: "why-3" },
  ]);
  assert.deepEqual(diff(prev, prev, () => "x"), []);
});

test("why an account left the list", () => {
  const row = { first_at: 100 };
  assert.equal(whyGoneOf(undefined, row), "dropped");
  assert.equal(whyGoneOf({ status: "ok", removed_at: 150 }, row), "removed");
  assert.equal(whyGoneOf({ status: "ok", removed_at: 100 }, row), "removed");
  assert.equal(whyGoneOf({ status: "ok", removed_at: 50 }, row), "dropped");
  assert.equal(whyGoneOf({ status: "gone", removed_at: null }, row), "gone");
  assert.equal(whyGoneOf({ status: "protected", removed_at: null }, row), "protected");
  assert.equal(whyGoneOf({ status: "ok", removed_at: null }, row), "dropped");
});

test("ids sort as numbers", () => {
  assert.deepEqual(["10", "9", "100", "11"].sort(compareIds), ["9", "10", "11", "100"]);
});

test("logins are normalised or refused", () => {
  assert.equal(normaliseLogin(" @Foo_Bar "), "foo_bar");
  assert.equal(normaliseLogin("a".repeat(26)), null);
  assert.equal(normaliseLogin("foo-bar"), null);
  assert.equal(normaliseLogin(5), null);
});

test("the branch files: one list per category, txt only from banFrom, change log and removals", () => {
  const now = Date.UTC(2026, 9, 8, 12, 0, 0) / 1000;
  const files = buildFiles({
    version: 7, now, changesSince: 3, repo: "aaskjer/TwitchSentry", form: "botlist-removal.yml",
    published: [
      { category: "spam", id: "2", login: "zed", reports: 2, first_at: now - 86400, last_at: now, reasons: "spam_domain,keyword" },
      { category: "spam", id: "1", login: "alpha", reports: 1, first_at: now, last_at: now, reasons: "keyword" },
      { category: "lurkbot", id: "5", login: "lurk_one", reports: 3, first_at: now, last_at: now, reasons: "known_day" },
    ],
    events: [
      { version: 6, at: now - 60, op: "add", category: "spam", id: "1", login: "alpha", reports: 1, why: null },
      { version: 7, at: now, op: "remove", category: "botwave", id: "8", login: null, reports: null, why: "removed" },
    ],
    removals: [{ account_id: "8", at: now }],
  });
  assert.deepEqual(Object.keys(files).sort(), [
    "README.md", "botwaves.json", "botwaves.txt", "changes.json", "index.json", "lurkbots.json", "lurkbots.txt",
    "removed.json", "spam.json", "spam.txt",
  ]);
  const spam = JSON.parse(files["spam.json"]);
  assert.equal(spam.version, 7);
  assert.equal(spam.banFrom, LIMITS.banFrom);
  assert.deepEqual(spam.accounts, [
    { id: "1", login: "alpha", reports: 1, first: "2026-10-08", last: "2026-10-08", reasons: ["keyword"] },
    { id: "2", login: "zed", reports: 2, first: "2026-10-07", last: "2026-10-08", reasons: ["keyword", "spam_domain"] },
  ]);
  assert.equal(files["spam.txt"], "zed\n");
  assert.equal(files["lurkbots.txt"], "lurk_one\n");
  assert.equal(files["botwaves.txt"], "");
  assert.deepEqual(JSON.parse(files["botwaves.json"]).accounts, []);
  const changes = JSON.parse(files["changes.json"]);
  assert.equal(changes.since, 3);
  assert.deepEqual(changes.changes, [
    { v: 6, at: "2026-10-08T11:59:00Z", op: "add", category: "spam", id: "1", login: "alpha", reports: 1 },
    { v: 7, at: "2026-10-08T12:00:00Z", op: "remove", category: "botwave", id: "8", why: "removed" },
  ]);
  assert.deepEqual(JSON.parse(files["removed.json"]).removed, [{ id: "8", at: "2026-10-08" }]);
  const index = JSON.parse(files["index.json"]);
  assert.deepEqual(index.lists.spam, { file: "spam.json", text: "spam.txt", count: 2, confirmed: 1 });
  assert.equal(index.updated, "2026-10-08T12:00:00Z");
  assert.match(files["README.md"], /issues\/new\?template=botlist-removal\.yml/);
  assert.match(files["README.md"], /CC0 1\.0/);
  for (const [name, text] of Object.entries(files)) if (text) assert.ok(text.endsWith("\n"), name + " ends with a newline");
});

test("removed.json says why a ban is lifted that nobody asked to lift", () => {
  const now = Date.UTC(2026, 9, 8, 12, 0, 0) / 1000;
  const files = buildFiles({
    version: 9, now, changesSince: 3, repo: "aaskjer/TwitchSentry", form: "botlist-removal.yml", published: [], events: [],
    removals: [
      { account_id: "8", at: now - 86400, by: "aaskjer" },
      { account_id: "9", at: now, by: "relay:retracted" },
      { account_id: "10", at: now, by: "relay:protected" },
      { account_id: "11", at: now, by: null },
      { account_id: "12", at: now, by: "retracted" },
    ],
  });
  assert.deepEqual(JSON.parse(files["removed.json"]).removed, [
    { id: "8", at: "2026-10-07" },
    { id: "9", at: "2026-10-08", why: "retracted" },
    { id: "10", at: "2026-10-08", why: "protected" },
    { id: "11", at: "2026-10-08" },
    { id: "12", at: "2026-10-08" },
  ], "a requester named like a reason is still a requester");
  assert.match(files["README.md"], /`removed\.json`: ids whose bans are to be lifted/);
  assert.match(files["README.md"], /Every new entry comes with a new `version`\./);
});

test("a ban is owed a lift when a retraction or Twitch takes an account under banFrom, and for nothing else", () => {
  const row = (category, id, reports) => ({ category, id, login: "bot_" + id, reports });
  const ok = new Map([["1", { status: "ok" }], ["2", { status: "ok" }], ["3", { status: "protected" }], ["4", { status: "gone" }],
    ["5", { status: "ok" }], ["6", { status: "ok" }], ["7", { status: "ok" }]]);
  const previous = [
    row("spam", "1", 2), row("spam", "2", 2), row("spam", "3", 3), row("spam", "4", 2), row("spam", "5", 1),
    row("spam", "6", 2), row("botwave", "6", 2), row("spam", "7", 2), row("lurkbot", "7", 2),
  ];
  const desired = [row("spam", "1", 1), row("spam", "6", 1), row("botwave", "6", 2)];
  const retracted = new Set(["1", "5", "6", "7"]);
  assert.deepEqual(liftsOf(previous, desired, ok, retracted), [
    { id: "1", login: "bot_1", why: "retracted" },
    { id: "3", login: "bot_3", why: "protected" },
    { id: "7", login: "bot_7", why: "retracted" },
  ]);
  // 2: its reports ran out; 4: Twitch no longer has it; 5: never confirmed; 6: still confirmed on another list.
  assert.deepEqual(liftsOf(previous, previous, ok, retracted), [], "nothing changed, nothing to lift");
  assert.deepEqual(liftsOf([row("spam", "1", LIMITS.banFrom - 1)], [], ok, retracted), []);
});

test("an external list file is read one login per line", () => {
  const logins = parseExternalList("Viewer_Bot1\r\n@second\t115\n/unban third\n\n# a note\nhas space\n" + "x".repeat(30) + "\n  last_one\r\nlast_one\n/ban");
  assert.deepEqual(logins, ["viewer_bot1", "second", "third", "has", "last_one", "last_one"], "duplicates are left to SQL");
  assert.deepEqual(parseExternalList(undefined), []);
  assert.deepEqual(parseExternalList("a\nb\nc"), ["a", "b", "c"], "a second call starts at the top again");
});

test("every group confirms one list, the harmless ones confirm nothing", () => {
  assert.deepEqual(Object.values(EXTERNAL_LISTS).filter((c, i, all) => all.indexOf(c) === i).sort(), ["botwave", "exempt", "lurkbot", "spam"]);
  for (const left of ["mad_tos_list.txt", "security_ban_list.txt", "readme.md"]) assert.ok(!(left in EXTERNAL_LISTS), left);
});

test("external files are brought up to date one at a time, exempt ones first", () => {
  const want = { "viewer_bot_list.txt": "a1", "greylisted_bots.txt": "g1", "mad_tos_list.txt": "m1" };
  assert.deepEqual(nextExternal(want, {}), { list: "greylisted_bots.txt", sha: "g1", category: "exempt", clear: null });
  const have = { "greylisted_bots.txt": { sha: "g1", category: "exempt", n: 3 } };
  assert.deepEqual(nextExternal(want, have), { list: "viewer_bot_list.txt", sha: "a1", category: "lurkbot", clear: null });
  have["viewer_bot_list.txt"] = { sha: "a1", category: "lurkbot", n: 5 };
  assert.equal(nextExternal(want, have), null, "an unmapped file is never read");
  assert.equal(nextExternal({ ...want, "viewer_bot_list.txt": "a2" }, have).sha, "a2");
  assert.deepEqual(nextExternal({ "greylisted_bots.txt": "g1" }, have), { list: "viewer_bot_list.txt", sha: null, category: "lurkbot", clear: null });
  assert.deepEqual(nextExternal(want, { ...have, "viewer_bot_list.txt": { sha: "a1", category: "spam", n: 5 } }),
    { list: "viewer_bot_list.txt", sha: "a1", category: "lurkbot", clear: "spam" });
  assert.deepEqual(nextExternal(want, { ...have, "old_list.txt": { sha: "o1", category: "spam", n: 1 } }),
    { list: "old_list.txt", sha: null, category: "spam", clear: null });
});

test("the second witness adds one reporter, never for an exempt or removed account", () => {
  const row = { category: "lurkbot", id: "1", login: "a", removed_at: null, nets: 1, reasons: "known_day" };
  assert.deepEqual(withWitness({ ...row, listed: 1, exempt: 0 }), { category: "lurkbot", id: "1", login: "a", removed_at: null, reports: 2, reasons: "known_day," + EXTERNAL_REASON });
  assert.deepEqual(withWitness({ ...row, listed: 0, exempt: 0 }), { category: "lurkbot", id: "1", login: "a", removed_at: null, reports: 1, reasons: "known_day" });
  assert.equal(withWitness({ ...row, listed: 1, exempt: 1 }).reports, 1);
  assert.equal(withWitness({ ...row, listed: 1, exempt: 0, removed_at: 5 }).reports, 1);
  assert.equal(withWitness({ ...row, listed: 1, exempt: 0, reasons: null }).reasons, EXTERNAL_REASON);
});

test("reporters without an established operator are one voice, and none beside an established one", () => {
  const row = { category: "spam", id: "1", login: "a", removed_at: null, reasons: "keyword", listed: 0, exempt: 0 };
  assert.equal(withWitness({ ...row, nets: 0 }).reports, 1);
  assert.equal(withWitness({ ...row, nets: 1 }).reports, 1);
  assert.equal(withWitness({ ...row, nets: 3 }).reports, 3);
  assert.equal(withWitness({ ...row, nets: 0, listed: 1 }).reports, 2);
  assert.deepEqual(Object.keys(withWitness({ ...row, nets: 1, created: 5, day: "2024-05-05", bare: 1 })).sort(),
    ["category", "id", "login", "reasons", "removed_at", "reports"], "Twitch's facts stay with the relay");
});

test("a network operator is an AS number, or nobody", () => {
  assert.equal(operatorOf(3320), "as3320");
  for (const none of [0, -1, 1.5, "3320", null, undefined, NaN]) assert.equal(operatorOf(none), null, String(none));
});

const DEFAULT_PICTURE = "https://static-cdn.jtvnw.net/user-default-pictures-uv/13e5fa74-defa-11e9-809c-784f43822e80-profile_image-300x300.png";
const OWN_PICTURE = "https://static-cdn.jtvnw.net/jtv_user_pictures/8a6381c7-profile_image-300x300.png";

test("what the relay keeps of an account: when it was made and whether its profile was ever touched", () => {
  const bot = { created_at: "2024-05-05T12:00:00Z", description: "", profile_image_url: DEFAULT_PICTURE };
  assert.deepEqual(factsOf(bot), { created: 1714910400, day: "2024-05-05", bare: 1 });
  assert.equal(factsOf({ ...bot, description: " \n" }).bare, 1);
  assert.equal(factsOf({ ...bot, description: "hi" }).bare, 0);
  assert.equal(factsOf({ ...bot, profile_image_url: OWN_PICTURE }).bare, 0);
  assert.equal(factsOf({ ...bot, profile_image_url: "" }).bare, 0, "no picture named is not the default picture");
  assert.equal(factsOf({ ...bot, created_at: "2024-05-05T23:59:59Z" }).day, "2024-05-05");
  for (const undated of [{ ...bot, created_at: "" }, { ...bot, created_at: "soon" }, { ...bot, created_at: 5 }, {}, null, undefined])
    assert.deepEqual([factsOf(undated).created, factsOf(undated).day], [0, ""], JSON.stringify(undated));
});

test("a known bot day counts wherever on earth it was that day", () => {
  const at = text => Date.parse(text) / 1000;
  assert.deepEqual(EVIDENCE.knownDays, ["2024-05-05"]);
  assert.ok(onKnownDay(at("2024-05-05T00:00:00Z")));
  assert.ok(onKnownDay(at("2024-05-04T10:00:00Z")), "UTC+14");
  assert.ok(!onKnownDay(at("2024-05-04T09:59:59Z")));
  assert.ok(onKnownDay(at("2024-05-06T11:59:59Z")), "UTC-12");
  assert.ok(!onKnownDay(at("2024-05-06T12:00:00Z")));
  assert.ok(!onKnownDay(0));
});

test("Twitch has to support a lurk bot or bot wave report, spam is taken at its word", () => {
  const at = text => Date.parse(text) / 1000;
  const first = at("2026-12-01T00:00:00Z");
  const known = { created: at("2024-05-05T12:00:00Z"), bare: 1 };
  const other = { created: at("2023-03-03T12:00:00Z"), bare: 1 };
  const young = { created: first - 30 * 86400, bare: 1 };
  for (const facts of [known, other, { created: 0, bare: 0 }, null, undefined]) assert.ok(isSupported("spam", facts, 0, first));
  for (const category of ["lurkbot", "botwave"]) {
    assert.ok(isSupported(category, known, 0, first), category);
    assert.ok(!isSupported(category, { ...known, bare: 0 }, 99, first), category + ": a profile somebody filled in");
    assert.ok(!isSupported(category, { created: 0, bare: 1 }, 99, first), category + ": no date from Twitch");
    assert.ok(!isSupported(category, null, 99, first), category + ": not asked yet");
    assert.ok(!isSupported(category, other, EVIDENCE.sameDay - 1, first), category);
    assert.ok(isSupported(category, other, EVIDENCE.sameDay, first), category);
  }
  assert.ok(isSupported("botwave", young, 0, first));
  assert.ok(!isSupported("botwave", { ...young, created: young.created - 1 }, 0, first));
  assert.ok(!isSupported("botwave", { ...young, bare: 0 }, 0, first));
  assert.ok(!isSupported("lurkbot", young, 0, first), "new alone makes no lurk bot");
});

test("the branch names the second witness only when there is one", () => {
  const args = { version: 1, now: 1791460800, changesSince: 0, repo: "aaskjer/TwitchSentry", form: "f.yml", published: [], events: [], removals: [] };
  const without = buildFiles(args);
  assert.equal(JSON.parse(without["index.json"]).witness, undefined);
  assert.doesNotMatch(without["README.md"], /second witness/);
  assert.match(without["README.md"], /2 independent channels\*\*/);
  const withIt = buildFiles({ ...args, external: "isds/lists" });
  assert.deepEqual(JSON.parse(withIt["index.json"]).witness, { repo: "isds/lists", lists: EXTERNAL_LISTS });
  assert.match(withIt["README.md"], /## The second witness/);
  assert.match(withIt["README.md"], /\| `lurkbots` \| `viewer_bot_list\.txt` \|/);
  assert.match(withIt["README.md"], /`whitelisted_bots\.txt`, `greylisted_bots\.txt` or `unban_list` is never confirmed/);
  assert.match(withIt["README.md"], /2 independent sources\*\* reported \(each a channel, or the second witness below\)\./);
  assert.match(withIt["README.md"], /\| Spam Scoring: a decisive hit .* or a bot wave of new accounts/);
  assert.match(without["README.md"], /## What a report has to show/);
  assert.match(without["README.md"], /a known bot day \(2024-05-05\), at least 3 reported accounts made the same day, or for `botwaves` an\s+account at most 30 days old/);
  assert.match(without["README.md"], /once the relay has known it for 7 days/);
  assert.ok(withIt["README.md"].endsWith("\n") && !withIt["README.md"].endsWith("\n\n\n"));
});

test("a hate raid wave is reported with its own reason", () => {
  const r = parseReport({ ...base, reports: [{ category: "botwave", id: "1001", login: "hoss00312", reason: "hate_raid" }] });
  assert.deepEqual(r.items.map(i => [i.category, i.reason]), [["botwave", "hate_raid"]]);
});
