// The real Worker under `wrangler dev` with a local D1, against a fake GitHub and a fake Twitch.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID, createHash } from "node:crypto";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const T0 = 1790000000;
const DAY = 86400;

// ---- fake Twitch and GitHub ----

const twitch = { users: new Map(), tokenCalls: 0, lookups: [], failUsers: 0, bad: new Set() };
const github = { ref: null, trees: new Map(), commits: new Map(), failTrees: 0, n: 0, auth: [], issues: [], failIssues: 0 };
const isds = { files: {}, failTree: 0, trees: 0, blobs: [], auth: [] };
const shaOf = text => createHash("sha1").update(text).digest("hex");

function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(body === undefined ? "" : JSON.stringify(body));
}

async function bodyOf(req) {
  let text = "";
  for await (const chunk of req) text += chunk;
  return text ? JSON.parse(text) : null;
}

const fake = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://fake");
  const p = url.pathname;
  if (p === "/twitch/token" && req.method === "POST") {
    twitch.tokenCalls++;
    return send(res, 200, { access_token: "app-token", expires_in: 5000000, token_type: "bearer" });
  }
  if (p === "/twitch/helix/users") {
    if (req.headers.authorization !== "Bearer app-token" || req.headers["client-id"] !== "client-id") return send(res, 401, {});
    if (twitch.failUsers > 0) {
      twitch.failUsers--;
      return send(res, 503, { error: "Service Unavailable", status: 503, message: "try again" });
    }
    const ids = url.searchParams.getAll("id");
    const logins = url.searchParams.getAll("login");
    twitch.lookups.push({ ids, logins });
    if (ids.some(id => twitch.bad.has(id)))
      return send(res, 400, { error: "Bad Request", status: 400, message: "Invalid username(s), email(s), or ID(s). Bad Identifiers." });
    const data = [...twitch.users.values()].filter(u => ids.includes(u.id) || logins.includes(u.login));
    return send(res, 200, { data });
  }
  const ext = "/github/repos/isds/lists";
  if (p.startsWith(ext)) {
    isds.auth.push(req.headers.authorization);
    const rest = p.slice(ext.length);
    if (rest === "/git/trees/main") {
      if (isds.failTree > 0) {
        isds.failTree--;
        return send(res, 502, { message: "Bad Gateway" });
      }
      isds.trees++;
      const tree = Object.entries(isds.files).map(([file, text]) => ({ path: file, type: "blob", sha: shaOf(text) }));
      return send(res, 200, { sha: "root", tree: [...tree, { path: "docs", type: "tree", sha: "docs" }], truncated: false });
    }
    const blob = rest.match(/^\/git\/blobs\/([0-9a-f]+)$/);
    const text = blob ? Object.values(isds.files).find(t => shaOf(t) === blob[1]) : undefined;
    if (text !== undefined && req.headers.accept === "application/vnd.github.raw") {
      isds.blobs.push(blob[1]);
      res.writeHead(200, { "Content-Type": "application/vnd.github.raw" });
      return res.end(text);
    }
    return send(res, 404, { message: "Not Found" });
  }
  const repo = "/github/repos/aaskjer/TwitchSentry";
  if (p.startsWith(repo)) {
    github.auth.push(req.headers.authorization);
    const rest = p.slice(repo.length);
    const body = await bodyOf(req);
    if (rest === "/issues" && req.method === "POST") {
      if (github.failIssues > 0) {
        github.failIssues--;
        return send(res, 503, { message: "Service Unavailable" });
      }
      github.issues.push(body);
      return send(res, 201, { number: 100 + github.issues.length, html_url: "https://elsewhere.example/not-used" });
    }
    if (rest === "/git/ref/heads/botlist" && req.method === "GET")
      return github.ref ? send(res, 200, { object: { sha: github.ref } }) : send(res, 404, { message: "Not Found" });
    if (rest === "/git/trees" && req.method === "POST") {
      if (github.failTrees > 0) {
        github.failTrees--;
        return send(res, 500, { message: "Server Error" });
      }
      const sha = "tree" + ++github.n;
      github.trees.set(sha, Object.fromEntries(body.tree.map(e => [e.path, e.content])));
      return send(res, 201, { sha });
    }
    if (rest === "/git/commits" && req.method === "POST") {
      const sha = "commit" + ++github.n;
      github.commits.set(sha, body);
      return send(res, 201, { sha });
    }
    if (rest === "/git/refs/heads/botlist" && req.method === "PATCH") {
      if (github.commits.get(body.sha).parents[0] !== github.ref) return send(res, 422, { message: "Update is not a fast forward" });
      github.ref = body.sha;
      return send(res, 200, { object: { sha: body.sha } });
    }
    if (rest === "/git/refs" && req.method === "POST") {
      if (github.ref) return send(res, 422, { message: "Reference already exists" });
      github.ref = body.sha;
      return send(res, 201, { object: { sha: body.sha } });
    }
  }
  send(res, 404, { message: "fake has no " + p });
});

function branch() {
  const files = github.trees.get(github.commits.get(github.ref).tree);
  const read = name => JSON.parse(files[name]);
  return {
    raw: files,
    index: read("index.json"), spam: read("spam.json"), lurkbots: read("lurkbots.json"), botwaves: read("botwaves.json"),
    changes: read("changes.json"), removed: read("removed.json"),
  };
}

function commitCount() {
  let n = 0;
  for (let sha = github.ref; sha; sha = github.commits.get(sha).parents[0]) n++;
  return n;
}

// ---- the Worker ----

let child;
let base;
let persist;
let log = "";

function freePort() {
  return new Promise(resolve => {
    const s = http.createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

before(async () => {
  await new Promise(resolve => fake.listen(0, "127.0.0.1", resolve));
  const f = `http://127.0.0.1:${fake.address().port}`;
  const port = await freePort();
  persist = mkdtempSync(path.join(tmpdir(), "ts-relay-"));
  const vars = {
    TEST_MODE: "1", GITHUB_API: f + "/github", TWITCH_API: f + "/twitch/helix", TWITCH_AUTH: f + "/twitch/token",
    GITHUB_TOKEN: "gh-token", TICKET_TOKEN: "ticket-token", TWITCH_CLIENT_ID: "client-id", TWITCH_CLIENT_SECRET: "client-secret",
    REMOVAL_KEY: "removal-key", UPLOAD_KEY: "upload-key", HASH_SALT: "salt", EXTERNAL_REPO: "isds/lists", EXTERNAL_BRANCH: "main",
  };
  const args = [path.join(root, "node_modules", "wrangler", "bin", "wrangler.js"), "dev", "--local", "--ip", "127.0.0.1",
    "--port", String(port), "--persist-to", persist, "--show-interactive-dev-session=false", "--log-level", "warn"];
  for (const [k, v] of Object.entries(vars)) args.push("--var", `${k}:${v}`);
  child = spawn(process.execPath, args, { cwd: root, env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1" } });
  child.stdout.on("data", d => { log += d; });
  child.stderr.on("data", d => { log += d; });
  base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(base + "/v1/health");
      if (r.status === 200) return;
    } catch { /* not up yet */ }
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error("wrangler dev did not come up:\n" + log);
});

after(() => {
  if (child && child.exitCode === null) {
    if (process.platform === "win32") {
      try { execFileSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" }); } catch { /* already gone */ }
    } else child.kill("SIGTERM");
  }
  fake.close();
  try { rmSync(persist, { recursive: true, force: true }); } catch { /* workerd may still hold it on Windows */ }
});

// asn names the network operator ("none": Cloudflare named none); without it every network is its own operator.
async function call(method, route, body, { ip = "198.51.100.7", now = T0, headers = {}, asn } = {}) {
  const h = { "X-Test-IP": ip, "X-Test-Now": String(now), ...(asn === undefined ? {} : { "X-Test-ASN": String(asn) }), ...headers };
  if (body !== undefined && !("Content-Type" in h)) h["Content-Type"] = "application/json";
  const res = await fetch(base + route, { method, headers: h, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, body: json, text, headers: res.headers };
}

const install = { A: randomUUID(), B: randomUUID(), C: randomUUID(), D: randomUUID(), E: randomUUID(), F: randomUUID() };
const report = (who, items, opts) => call("POST", "/v1/report", { install: install[who], version: "v3.2.0", reports: items }, opts);
const retract = (who, items, opts) => call("POST", "/v1/retract", { install: install[who], version: "v3.2.0", retract: items }, opts);
const publish = (now, force = false) => call("POST", "/__test/publish", { force }, { now });
const removal = (body, key = "removal-key", now) => call("POST", "/v1/remove", body, { headers: { Authorization: "Bearer " + key }, now });
// A bot as the lists know it unless a test says otherwise: made on the known bot day, its profile never touched.
const DEFAULT_PICTURE = "https://static-cdn.jtvnw.net/user-default-pictures-uv/13e5fa74-defa-11e9-809c-784f43822e80-profile_image-300x300.png";
const OWN_PICTURE = "https://static-cdn.jtvnw.net/jtv_user_pictures/8a6381c7-d0c0-4576-b179-38bd5ce1d6af-profile_image-300x300.png";
const user = (id, login, extra = {}) => twitch.users.set(id, {
  id, login, display_name: login, type: "", broadcaster_type: "", description: "", profile_image_url: DEFAULT_PICTURE,
  created_at: "2024-05-05T12:00:00Z", ...extra,
});
// The relay learns of an installation through any report, one it ignores included.
const meet = (id, opts) => call("POST", "/v1/report", { install: id, version: "v3.2.0", reports: [{ category: "spam", id: "9", login: "nightbot", reason: "keyword" }] }, opts);
const reportAs = (id, items, opts) => call("POST", "/v1/report", { install: id, version: "v3.2.0", reports: items }, opts);

// ---- the story ----

test("an empty relay creates the branch on its first pass", async () => {
  const h = await call("GET", "/v1/health");
  assert.equal(h.status, 200);
  assert.deepEqual(h.body.configured, { github: true, twitch: true, salt: true, removals: true, external: true, tickets: true, files: true });
  assert.deepEqual(h.body.external, { repo: "isds/lists", checkedAt: null, lists: {}, error: null });
  assert.equal(h.body.version, 0);

  const p = await publish(T0);
  assert.equal(p.body.ok, true, p.text);
  assert.equal(p.body.committed, true);
  assert.equal(github.commits.get(github.ref).parents.length, 0);
  const b = branch();
  assert.equal(b.index.version, 0);
  assert.deepEqual(b.spam.accounts, []);
  assert.match(b.raw["README.md"], /TwitchSentry Bot List/);
  assert.ok(github.auth.every(a => a === "Bearer gh-token"));

  const again = await publish(T0 + 120);
  assert.equal(again.body.changed, false);
  assert.equal(commitCount(), 1);
});

test("the installations of this story have been known for a month", async () => {
  for (const id of Object.values(install)) {
    const r = await meet(id, { now: T0 - 30 * DAY });
    assert.deepEqual([r.status, r.body.accepted, r.body.ignored], [200, 0, [{ i: 0, why: "service_bot" }]], r.text);
  }
});

test("one report lists an account once Twitch knows it", async () => {
  user("1001", "spambot_one");
  const r = await report("A", [{ category: "spam", id: "1001", login: "SpamBot_One", reason: "spam_domain" }], { now: T0 + 150 });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.accepted, 1);
  assert.equal((await call("GET", "/v1/health")).body.pendingChecks, 1);

  const p = await publish(T0 + 200);
  assert.equal(p.body.committed, true, p.text);
  assert.equal(p.body.version, 1);
  const b = branch();
  assert.deepEqual(b.spam.accounts, [{ id: "1001", login: "spambot_one", reports: 1, first: "2026-09-21", last: "2026-09-21", reasons: ["spam_domain"] }]);
  assert.equal(b.raw["spam.txt"], "");
  assert.deepEqual(b.changes.changes.map(c => [c.v, c.op, c.id, c.reports]), [[1, "add", "1001", 1]]);
  assert.equal(github.commits.get(github.ref).message, "Bot list v1: +1 spam");
});

test("the same install, or another one in the same network, never counts twice", async () => {
  const before = commitCount();
  const lookups = twitch.lookups.length;
  assert.equal((await report("A", [{ category: "spam", id: "1001", login: "spambot_one", reason: "keyword" }], { ip: "203.0.113.9", now: T0 + 300 })).body.accepted, 1);
  assert.equal((await report("B", [{ category: "spam", id: "1001", login: "spambot_one", reason: "keyword" }], { ip: "198.51.100.77", now: T0 + 300 })).body.accepted, 1);
  const p = await publish(T0 + 400);
  assert.equal(p.body.changed, false, p.text);
  assert.equal(commitCount(), before);
  assert.equal(branch().spam.accounts[0].reports, 1);
  assert.equal(twitch.lookups.length, lookups, "a checked account is not looked up again for a new report");
});

test("a second network confirms it and the txt list takes it", async () => {
  await report("C", [{ category: "spam", id: "1001", login: "spambot_one", reason: "keyword" }], { ip: "192.0.2.10", now: T0 + 500 });
  const p = await publish(T0 + 600);
  assert.equal(p.body.version, 2, p.text);
  const b = branch();
  assert.equal(b.spam.accounts[0].reports, 2);
  assert.deepEqual(b.spam.accounts[0].reasons, ["keyword"], "an install's later report replaces its reason");
  assert.equal(b.raw["spam.txt"], "spambot_one\n");
  assert.deepEqual(b.index.lists.spam, { file: "spam.json", text: "spam.txt", count: 1, confirmed: 1 });
  assert.deepEqual(b.changes.changes.at(-1), { v: 2, at: "2026-09-21T14:23:20Z", op: "update", category: "spam", id: "1001", login: "spambot_one", reports: 2 });
});

test("partners, affiliates and service bots never get on", async () => {
  user("1002", "some_affiliate", { broadcaster_type: "affiliate" });
  const r = await report("A", [
    { category: "spam", id: "1002", login: "some_affiliate", reason: "keyword" },
    { category: "spam", id: "1009", login: "Nightbot", reason: "keyword" },
  ], { now: T0 + 700 });
  assert.equal(r.body.accepted, 1);
  assert.deepEqual(r.body.ignored, [{ i: 1, why: "service_bot" }]);
  const p = await publish(T0 + 800);
  assert.equal(p.body.changed, false, p.text);
  assert.ok(!branch().spam.accounts.some(a => a.id === "1002"));
  const again = await report("C", [{ category: "spam", id: "1002", login: "some_affiliate", reason: "keyword" }], { ip: "192.0.2.10", now: T0 + 900 });
  assert.deepEqual(again.body.ignored, [{ i: 0, why: "protected" }]);
});

test("the maintainer's test account is refused by its id, under any login", async () => {
  const r = await report("A", [
    { category: "spam", id: "1208229893", login: "cggbot___", reason: "keyword" },
    { category: "lurkbot", id: "1208229893", login: "a_new_name", reason: "known_day" },
  ], { now: T0 + 950 });
  assert.equal(r.body.accepted, 0, r.text);
  assert.deepEqual(r.body.ignored, [{ i: 0, why: "protected" }, { i: 1, why: "protected" }]);
  assert.equal((await call("GET", "/v1/health")).body.pendingChecks, 0);
});

test("bad requests are refused", async () => {
  assert.equal((await call("POST", "/v1/report", "{}", { headers: { "Content-Type": "text/plain" } })).status, 415);
  assert.equal((await call("POST", "/v1/report", "{nope")).status, 400);
  const badInstall = await call("POST", "/v1/report", { install: "x", version: "v3.2.0", reports: [{}] });
  assert.equal(badInstall.status, 400);
  assert.match(badInstall.body.error, /UUID/);
  const many = Array.from({ length: 51 }, (_, i) => ({ category: "spam", id: String(5000 + i), login: "a", reason: "keyword" }));
  assert.equal((await report("A", many)).status, 400);
  assert.equal((await call("GET", "/v1/report")).status, 405);
  assert.equal((await call("GET", "/nope")).status, 404);
  assert.equal((await call("POST", "/v1/remove", { names: ["x"] })).status, 401);
  assert.equal((await removal({ names: ["x"] }, "wrong-key")).status, 401);
  const big = await call("POST", "/v1/report", JSON.stringify({ pad: "x".repeat(70000) }));
  assert.equal(big.status, 413);
});

test("the three lists are kept apart", async () => {
  user("1003", "lurk_bot77");
  await report("A", [{ category: "lurkbot", id: "1003", login: "lurk_bot77", reason: "known_day" }], { now: T0 + 1000 });
  await report("C", [{ category: "botwave", id: "1003", login: "lurk_bot77", reason: "follow_wave" }], { ip: "192.0.2.10", now: T0 + 1000 });
  const p = await publish(T0 + 1100);
  assert.equal(p.body.committed, true, p.text);
  const b = branch();
  assert.deepEqual(b.lurkbots.accounts.map(a => [a.id, a.reports, a.reasons]), [["1003", 1, ["known_day"]]]);
  assert.deepEqual(b.botwaves.accounts.map(a => [a.id, a.reports, a.reasons]), [["1003", 1, ["follow_wave"]]]);
  assert.equal(b.spam.accounts.length, 1);
  assert.equal(github.commits.get(github.ref).message, "Bot list v3: +1 lurkbot, +1 botwave");
});

test("a retraction takes one report back", async () => {
  const r = await retract("C", [{ id: "1001", category: "spam" }], { ip: "192.0.2.10", now: T0 + 1200 });
  assert.equal(r.body.retracted, 1, r.text);
  await publish(T0 + 1300);
  const b = branch();
  assert.equal(b.spam.accounts[0].reports, 1);
  assert.equal(b.raw["spam.txt"], "");
  assert.equal(b.botwaves.accounts.length, 1, "the retraction named spam only");
  assert.deepEqual(b.removed.removed, [{ id: "1001", at: "2026-09-21", why: "retracted" }], "it stood at two, so whoever banned it through the list lifts that");
});

test("a confirmed removal takes an account off at once and keeps its reporters out", async () => {
  const r = await removal({ names: ["@SpamBot_One", "never_seen"], issue: 77, by: "aaskjer", confirmed: true }, "removal-key", T0 + 1400);
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.body.removed, [{ id: "1001", login: "spambot_one" }]);
  assert.deepEqual(r.body.unlisted, ["never_seen"]);
  assert.deepEqual([r.body.final, r.body.waiting, r.body.already], [true, [], []]);
  assert.equal(r.body.committed, true);
  const b = branch();
  assert.deepEqual(b.spam.accounts, []);
  assert.deepEqual(b.changes.changes.at(-1), { v: 5, at: "2026-09-21T14:36:40Z", op: "remove", category: "spam", id: "1001", why: "removed" });
  assert.deepEqual(b.removed.removed, [{ id: "1001", at: "2026-09-21" }]);

  for (const who of ["A", "B"]) {
    const again = await report(who, [{ category: "spam", id: "1001", login: "spambot_one", reason: "keyword" }], { now: T0 + 1500 });
    assert.deepEqual(again.body.ignored, [{ i: 0, why: "removed" }], who);
  }
});

test("a removed account needs three fresh networks to come back", async () => {
  const item = [{ category: "spam", id: "1001", login: "spambot_one", reason: "spam_domain" }];
  await report("D", item, { ip: "100.64.1.1", now: T0 + 1600 });
  await report("E", item, { ip: "100.64.2.1", now: T0 + 1600 });
  await publish(T0 + 1700);
  assert.deepEqual(branch().spam.accounts, []);
  await report("F", item, { ip: "100.64.3.1", now: T0 + 1800 });
  await publish(T0 + 1900);
  assert.deepEqual(branch().spam.accounts.map(a => [a.id, a.reports]), [["1001", 3]]);
  assert.equal(branch().changes.changes.at(-1).op, "add");
});

test("a rename is followed and a deleted account leaves", async () => {
  user("1003", "renamed_bot");
  await publish(T0 + 8 * DAY);
  let b = branch();
  assert.equal(b.lurkbots.accounts[0].login, "renamed_bot");
  assert.equal(b.botwaves.accounts[0].login, "renamed_bot");
  assert.deepEqual(b.changes.changes.filter(c => c.op === "update" && c.id === "1003").map(c => [c.category, c.login]),
    [["botwave", "renamed_bot"], ["lurkbot", "renamed_bot"]]);

  twitch.users.delete("1003");
  await publish(T0 + 16 * DAY);
  b = branch();
  assert.deepEqual(b.lurkbots.accounts, []);
  assert.deepEqual(b.botwaves.accounts, []);
  assert.deepEqual(b.changes.changes.filter(c => c.op === "remove" && c.id === "1003").map(c => c.why), ["gone", "gone"]);

  user("1003", "renamed_bot");
  await report("A", [{ category: "lurkbot", id: "1003", login: "renamed_bot", reason: "known_day" }], { now: T0 + 16 * DAY + 50 });
  await publish(T0 + 16 * DAY + 60);
  b = branch();
  assert.deepEqual(b.lurkbots.accounts.map(a => a.login), ["renamed_bot"], "a report has a gone account checked again");
  assert.deepEqual(b.botwaves.accounts.map(a => a.login), ["renamed_bot"]);
});

test("a removal finds a renamed account through Twitch", async () => {
  user("1004", "old_name");
  await report("A", [{ category: "spam", id: "1004", login: "old_name", reason: "keyword" }], { now: T0 + 16 * DAY + 100 });
  await publish(T0 + 16 * DAY + 200);
  assert.ok(branch().spam.accounts.some(a => a.id === "1004"));
  user("1004", "new_name");
  const r = await removal({ names: ["new_name"] }, "removal-key", T0 + 16 * DAY + 300);
  assert.deepEqual(r.body.removed, [{ id: "1004", login: "old_name" }], r.text);
  assert.deepEqual(r.body.unlisted, []);
  assert.ok(!branch().spam.accounts.some(a => a.id === "1004"));
});

test("a removal of an account already off the list still reaches removed.json", async () => {
  user("1010", "bot_ten");
  await report("A", [{ category: "spam", id: "1010", login: "bot_ten", reason: "keyword" }], { now: T0 + 16 * DAY + 305 });
  await publish(T0 + 16 * DAY + 310);
  assert.ok(branch().spam.accounts.some(a => a.id === "1010"), "listed, so installs may have banned it");
  await retract("A", [{ id: "1010", category: "spam" }], { now: T0 + 16 * DAY + 312 });
  await publish(T0 + 16 * DAY + 315);
  assert.ok(!branch().spam.accounts.some(a => a.id === "1010"), "off the list again, the bans stay");
  const before = commitCount();
  const version = branch().index.version;
  const r = await removal({ names: ["bot_ten"], issue: 78, by: "aaskjer" }, "removal-key", T0 + 16 * DAY + 320);
  assert.deepEqual(r.body.cleared, [{ id: "1010", login: "bot_ten" }], r.text);
  assert.equal(r.body.committed, true, r.text);
  assert.equal(commitCount(), before + 1);
  assert.ok(branch().removed.removed.some(x => x.id === "1010"), "the installs lift their bans from removed.json");
  assert.deepEqual([r.body.version, branch().index.version], [version + 1, version + 1], "which they read only when the version moves, so it does");
  assert.deepEqual(branch().changes.changes.filter(c => c.v === version + 1), [], "though no list changed");

  const again = await removal({ names: ["bot_ten"], issue: 78, by: "aaskjer" }, "removal-key", T0 + 16 * DAY + 325);
  assert.deepEqual(again.body.already, [{ id: "1010", login: "bot_ten" }], again.text);
  await publish(T0 + 16 * DAY + 328);
  assert.equal(branch().index.version, version + 1, "asking twice takes nothing off and moves nothing");
});

test("a failed Twitch check shows in health and the account waits for the next pass", async () => {
  user("1006", "bot_six");
  await report("A", [{ category: "spam", id: "1006", login: "bot_six", reason: "keyword" }], { now: T0 + 16 * DAY + 330 });
  twitch.failUsers = 1;
  await publish(T0 + 16 * DAY + 340);
  let h = await call("GET", "/v1/health");
  assert.equal(h.body.ok, false);
  assert.match(h.body.twitchError, /Twitch Get Users answered 503: .*try again/);
  assert.equal(h.body.pendingChecks, 1);
  assert.ok(!branch().spam.accounts.some(a => a.id === "1006"));
  await publish(T0 + 16 * DAY + 350);
  h = await call("GET", "/v1/health");
  assert.equal(h.body.twitchError, null);
  assert.equal(h.body.pendingChecks, 0);
  assert.ok(branch().spam.accounts.some(a => a.id === "1006"));
});

test("an id Twitch calls bad is set aside instead of blocking every other check", async () => {
  user("1007", "bot_seven");
  twitch.bad.add("99999999999");
  const before = twitch.lookups.length;
  const r = await report("A", [
    { category: "spam", id: "99999999999", login: "no_such_account", reason: "keyword" },
    { category: "spam", id: "1007", login: "bot_seven", reason: "keyword" },
  ], { now: T0 + 16 * DAY + 360 });
  assert.equal(r.body.accepted, 2);
  await publish(T0 + 16 * DAY + 370);
  const h = await call("GET", "/v1/health");
  assert.equal(h.body.twitchError, null);
  assert.equal(h.body.pendingChecks, 0);
  assert.equal(twitch.lookups.length - before, 3, "one refused lookup, then each id alone");
  const accounts = branch().spam.accounts.map(a => a.id);
  assert.ok(accounts.includes("1007"));
  assert.ok(!accounts.includes("99999999999"));
  const again = await report("C", [{ category: "spam", id: "99999999999", login: "no_such_account", reason: "keyword" }], { ip: "192.0.2.10", now: T0 + 16 * DAY + 380 });
  assert.deepEqual(again.body.ignored, [{ i: 0, why: "invalid" }]);
});

test("a refused commit is kept and retried on the next pass", async () => {
  user("1005", "bot_five");
  await report("A", [{ category: "spam", id: "1005", login: "bot_five", reason: "keyword" }], { now: T0 + 16 * DAY + 400 });
  github.failTrees = 1;
  const p = await publish(T0 + 16 * DAY + 500);
  assert.equal(p.body.committed, false);
  assert.match(p.body.error, /GitHub refused the tree \(500\)/);
  let h = await call("GET", "/v1/health");
  assert.equal(h.body.waitingToCommit, true);
  assert.equal(h.body.ok, false);
  const retry = await publish(T0 + 16 * DAY + 620);
  assert.equal(retry.body.committed, true, retry.text);
  assert.ok(branch().spam.accounts.some(a => a.id === "1005"));
  h = await call("GET", "/v1/health");
  assert.equal(h.body.waitingToCommit, false);
  assert.equal(h.body.ok, true);
});

test("one network is held to its hourly limit", async () => {
  const at = T0 + 20 * DAY;
  for (let i = 0; i < 120; i++) {
    const r = await call("POST", "/v1/retract", "{nope", { ip: "10.20.30.40", now: at });
    assert.equal(r.status, 400, `request ${i + 1}`);
  }
  const over = await call("POST", "/v1/retract", "{nope", { ip: "10.20.30.99", now: at });
  assert.equal(over.status, 429);
  assert.equal(over.headers.get("Retry-After"), String(3600 - (at % 3600)));
  const elsewhere = await call("POST", "/v1/retract", "{nope", { ip: "10.20.31.1", now: at });
  assert.equal(elsewhere.status, 400);
  const nextHour = await call("POST", "/v1/retract", "{nope", { ip: "10.20.30.40", now: at + 3600 });
  assert.equal(nextHour.status, 400);
});

const iso = seconds => new Date(seconds * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");

test("an external list confirms a report in its own group and never makes one", async () => {
  const at = T0 + 21 * DAY;
  user("2001", "viewer_bot1");
  user("2002", "wave_bot2");
  user("2003", "harmless_bot3");
  user("2004", "only_external");
  isds.files = {
    "viewer_bot_list.txt": "viewer_bot1\nWave_Bot2\t12\nharmless_bot3\nonly_external\n",
    "greylisted_bots.txt": "harmless_bot3\n",
    "unban_list": "/unban somebody\n",
    "mad_tos_list.txt": "viewer_bot1\n",
  };
  await report("A", [
    { category: "lurkbot", id: "2001", login: "viewer_bot1", reason: "known_day" },
    { category: "botwave", id: "2002", login: "wave_bot2", reason: "follow_wave" },
    { category: "lurkbot", id: "2003", login: "harmless_bot3", reason: "known_day" },
  ], { now: at });
  const trees = isds.trees;
  const imports = [];
  for (let i = 0; i < 4; i++) imports.push((await publish(at + 60 + i * 120)).body.external);
  assert.deepEqual(imports.map(e => e.imported), ["greylisted_bots.txt", "unban_list", "viewer_bot_list.txt", null], "exempt files first, one per pass");
  assert.equal(isds.trees - trees, 1, "the tree is read once per half hour");
  assert.equal(isds.blobs.length, 3, "an unmapped file is never read");
  assert.ok(isds.auth.every(a => a === "Bearer gh-token"));

  const b = branch();
  const of = (list, id) => list.accounts.find(a => a.id === id);
  assert.deepEqual([of(b.lurkbots, "2001").reports, of(b.lurkbots, "2001").reasons], [2, ["external_list", "known_day"]]);
  assert.match(b.raw["lurkbots.txt"], /^viewer_bot1$/m);
  assert.equal(of(b.lurkbots, "2003").reports, 1, "an exempt account is not confirmed");
  assert.doesNotMatch(b.raw["lurkbots.txt"], /harmless_bot3/);
  assert.equal(of(b.botwaves, "2002").reports, 1, "a group confirms only its own list");
  assert.ok(![b.spam, b.lurkbots, b.botwaves].some(l => of(l, "2004")), "an external entry alone lists nobody");
  assert.deepEqual(b.changes.changes.filter(c => c.id === "2001").map(c => [c.op, c.reports]), [["add", 1], ["update", 2]]);
  assert.equal(b.index.witness.repo, "isds/lists");
  assert.match(b.raw["README.md"], /## The second witness/);

  const h = await call("GET", "/v1/health");
  assert.equal(h.body.ok, true);
  assert.deepEqual(h.body.external, {
    repo: "isds/lists", checkedAt: new Date((at + 60) * 1000).toISOString(),
    lists: { "greylisted_bots.txt": 1, "unban_list": 1, "viewer_bot_list.txt": 4 }, error: null,
  });
});

test("a failing source shows in health, and a changed file is followed", async () => {
  const at = T0 + 21 * DAY + 1900;
  isds.failTree = 1;
  isds.files["viewer_bot_list.txt"] = "harmless_bot3\nonly_external\n";
  const failed = await publish(at);
  assert.match(failed.body.external.error, /isds\/lists answered 502/);
  let h = await call("GET", "/v1/health");
  assert.equal(h.body.ok, false);
  assert.match(h.body.external.error, /502/);
  assert.equal(branch().lurkbots.accounts.find(a => a.id === "2001").reports, 2, "the last lists stay in force");

  const fixed = await publish(at + 120);
  assert.equal(fixed.body.external.imported, "viewer_bot_list.txt", fixed.text);
  h = await call("GET", "/v1/health");
  assert.equal(h.body.ok, true);
  assert.equal(h.body.external.error, null);
  assert.equal(h.body.external.lists["viewer_bot_list.txt"], 2);
  const b = branch();
  assert.deepEqual(b.lurkbots.accounts.find(a => a.id === "2001").reasons, ["known_day"]);
  assert.doesNotMatch(b.raw["lurkbots.txt"], /viewer_bot1/);
  assert.deepEqual(b.changes.changes.filter(c => c.id === "2001").at(-1),
    { v: b.index.version, at: iso(at + 120), op: "update", category: "lurkbot", id: "2001", login: "viewer_bot1", reports: 1 });
});

test("a removed account is never confirmed by the second witness", async () => {
  const at = T0 + 21 * DAY + 4000;
  isds.files["viewer_bot_list.txt"] = "viewer_bot1\n";
  await publish(at);
  assert.equal(branch().lurkbots.accounts.find(a => a.id === "2001").reports, 2);
  const r = await removal({ names: ["viewer_bot1"] }, "removal-key", at + 60);
  assert.deepEqual(r.body.removed, [{ id: "2001", login: "viewer_bot1" }], r.text);
  const item = [{ category: "lurkbot", id: "2001", login: "viewer_bot1", reason: "same_day" }];
  await report("D", item, { ip: "100.64.11.1", now: at + 120 });
  await report("E", item, { ip: "100.64.12.1", now: at + 120 });
  await publish(at + 180);
  assert.ok(!branch().lurkbots.accounts.some(a => a.id === "2001"), "two fresh networks and the witness are not three");
  await report("F", item, { ip: "100.64.13.1", now: at + 240 });
  await publish(at + 300);
  const back = branch().lurkbots.accounts.find(a => a.id === "2001");
  assert.deepEqual([back.reports, back.reasons], [3, ["same_day"]]);
});

test("a list the size of the real follower list imports in one pass", async () => {
  const at = T0 + 21 * DAY + 6000;
  const names = Array.from({ length: 15000 }, (_, i) => "follow_bot_" + i);
  isds.files["follower_bot_list.txt"] = [...names.slice(0, 7000), "wave_bot2", ...names.slice(7000)].join("\n") + "\n";
  const p = await publish(at);
  assert.deepEqual(p.body.external, { imported: "follower_bot_list.txt", names: 15001 }, p.text);
  assert.deepEqual(branch().botwaves.accounts.find(a => a.id === "2002").reasons, ["external_list", "follow_wave"]);
  assert.match(branch().raw["botwaves.txt"], /^wave_bot2$/m);
});

test("reports expire after a year and the change log keeps a week", async () => {
  await publish(T0 + 400 * DAY);
  const b = branch();
  assert.deepEqual(b.spam.accounts, []);
  assert.ok(b.changes.since > 0);
  assert.equal(b.index.changes.since, b.changes.since);
  assert.ok(b.changes.changes.every(c => c.v > b.changes.since));
  assert.ok(b.changes.changes.length > 0 && b.changes.changes.every(c => c.op === "remove" && c.why === "dropped"));
  assert.deepEqual(b.removed.removed, []);
  assert.equal(twitch.tokenCalls, 1, "the app token is cached");
});

// ---- how much one request takes off ----

const named = list => list.map(a => a.login);

// n accounts on the spam list, reported by installation A.
async function listed(prefix, firstId, n, at) {
  const items = Array.from({ length: n }, (_, i) => ({ category: "spam", id: String(firstId + i), login: `${prefix}_${i}`, reason: "keyword" }));
  for (const item of items) user(item.id, item.login);
  for (let i = 0; i < items.length; i += 50)
    assert.equal((await report("A", items.slice(i, i + 50), { now: at })).body.accepted, Math.min(50, items.length - i));
  await publish(at + 60);
  const on = new Set(branch().spam.accounts.map(a => a.id));
  assert.ok(items.every(item => on.has(item.id)), "all of them are listed");
  return items;
}

test("one requester takes ten accounts a day off; the rest waits for a maintainer", async () => {
  const at = T0 - (T0 % DAY) + 410 * DAY;
  const items = await listed("mass_bot", 3001, 13, at + 100);
  const names = items.map(i => i.login);

  const first = await removal({ names, issue: 90, by: "Mallory" }, "removal-key", at + 300);
  assert.equal(first.status, 200, first.text);
  assert.deepEqual(named(first.body.removed), names.slice(0, 10));
  assert.deepEqual(named(first.body.waiting), names.slice(10));
  assert.deepEqual([first.body.final, first.body.limit], [false, { perRequester: 10, perDay: 50 }]);
  assert.deepEqual(branch().spam.accounts.map(a => a.login).sort(), names.slice(10).sort(), "three are still listed");

  const again = await removal({ names: names.slice(10), issue: 91, by: "mallory" }, "removal-key", at + 400);
  assert.deepEqual([named(again.body.removed), named(again.body.waiting)], [[], names.slice(10)], "a second ticket the same day, the name in other case");
  assert.equal(again.body.committed, false);
  assert.equal(branch().spam.accounts.length, 3);

  const back = await report("A", [items[0]], { now: at + 500 });
  assert.deepEqual([back.body.accepted, back.body.ignored], [1, []], "an unconfirmed removal silences no reporter for good");
  await publish(at + 560);
  assert.ok(!branch().spam.accounts.some(a => a.id === items[0].id), "but one report no longer lists a removed account");

  const other = await removal({ names: names.slice(10, 11), issue: 92, by: "someone-else" }, "removal-key", at + 600);
  assert.deepEqual(named(other.body.removed), names.slice(10, 11), "another requester has a day's amount of their own");

  const nextDay = await removal({ names: names.slice(11, 12), issue: 93, by: "mallory" }, "removal-key", at + DAY + 10);
  assert.deepEqual(named(nextDay.body.removed), names.slice(11, 12), "and the next day counts anew");
});

test("a maintainer's confirmation takes the rest off and makes all of it final", async () => {
  const at = T0 - (T0 % DAY) + 411 * DAY + 100;
  const ids = Array.from({ length: 13 }, (_, i) => String(3001 + i));
  const names = ids.map((_, i) => "mass_bot_" + i);
  assert.deepEqual(branch().spam.accounts.map(a => a.login), ["mass_bot_12"]);

  const r = await removal({ names, issue: 90, by: "mallory", confirmed: true }, "removal-key", at);
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(named(r.body.removed), ["mass_bot_12"]);
  assert.deepEqual(named(r.body.cleared), ["mass_bot_0"], "reported again since, never listed again");
  assert.deepEqual(named(r.body.already).sort(), names.slice(1, 12).sort());
  assert.deepEqual([r.body.final, r.body.waiting, r.body.committed], [true, [], true]);
  assert.deepEqual(branch().spam.accounts, []);

  const items = ids.map((id, i) => ({ category: "spam", id, login: names[i], reason: "keyword" }));
  const late = await report("A", items, { now: at + 100 });
  assert.equal(late.body.accepted, 0, late.text);
  assert.deepEqual(late.body.ignored.map(x => x.why), ids.map(() => "removed"), "every one of them, whichever ticket took it off");
});

test("fifty accounts a day come off without a maintainer, whoever asks", async () => {
  const at = T0 - (T0 % DAY) + 420 * DAY;
  const items = await listed("wave_acct", 4001, 55, at + 100);
  const names = items.map(i => i.login);
  for (let n = 0; n < 5; n++) {
    const r = await removal({ names: names.slice(n * 10, n * 10 + 10), issue: 100 + n, by: "requester-" + n }, "removal-key", at + 300 + n);
    assert.deepEqual([r.body.removed.length, r.body.waiting.length], [10, 0], r.text);
  }
  const sixth = await removal({ names: names.slice(50), issue: 110, by: "requester-6" }, "removal-key", at + 400);
  assert.deepEqual([sixth.body.removed.length, named(sixth.body.waiting)], [0, names.slice(50)], sixth.text);
  assert.equal(branch().spam.accounts.length, 5);

  const confirmed = await removal({ names: names.slice(50), issue: 110, by: "requester-6", confirmed: true }, "removal-key", at + 500);
  assert.deepEqual(named(confirmed.body.removed), names.slice(50), "a maintainer's confirmation is not counted");
  assert.deepEqual(branch().spam.accounts, []);
});

// ---- who counts as a reporter ----

const WHO_DAY = T0 - (T0 % DAY) + 430 * DAY;
const known = { P: randomUUID(), Q: randomUUID(), R: randomUUID(), S: randomUUID(), T: randomUUID() };
const spamOf = (id, login) => [{ category: "spam", id, login, reason: "keyword" }];
const reportsOf = (list, id) => list.accounts.find(a => a.id === id)?.reports;

test("an IPv4 and an IPv6 address of one network operator are one reporter, a second operator is another", async () => {
  for (const id of Object.values(known)) await meet(id, { now: WHO_DAY });
  const at = WHO_DAY + 8 * DAY;
  user("5001", "op_bot_one");
  await reportAs(known.P, spamOf("5001", "op_bot_one"), { ip: "198.18.1.1", asn: 64500, now: at });
  await reportAs(known.Q, spamOf("5001", "op_bot_one"), { ip: "2001:db8:77::1", asn: 64500, now: at });
  await publish(at + 60);
  assert.equal(reportsOf(branch().spam, "5001"), 1, "two installations, two address families, one operator");
  assert.equal(branch().raw["spam.txt"], "");

  await reportAs(known.R, spamOf("5001", "op_bot_one"), { ip: "198.18.1.200", asn: 64501, now: at + 120 });
  await publish(at + 180);
  assert.equal(reportsOf(branch().spam, "5001"), 2, "the address's network no longer decides, the operator does");
  assert.equal(branch().raw["spam.txt"], "op_bot_one\n");
});

test("an installation confirms nothing until the relay has known it a week", async () => {
  const at = WHO_DAY + 8 * DAY + 600;
  const fresh = randomUUID();
  user("5002", "op_bot_two");
  await reportAs(fresh, spamOf("5002", "op_bot_two"), { ip: "198.18.9.1", asn: 64509, now: at });
  await publish(at + 60);
  assert.equal(reportsOf(branch().spam, "5002"), 1, "its report lists the account");
  await reportAs(known.P, spamOf("5002", "op_bot_two"), { ip: "198.18.1.1", asn: 64500, now: at + 120 });
  await publish(at + 180);
  assert.equal(reportsOf(branch().spam, "5002"), 1, "beside an established reporter it is no second one");
  for (let i = 0; i < 5; i++)
    await reportAs(randomUUID(), spamOf("5002", "op_bot_two"), { ip: `198.18.${20 + i}.1`, asn: 64520 + i, now: at + 200 + i });
  await publish(at + 300);
  assert.equal(reportsOf(branch().spam, "5002"), 1, "nor are any number of made-up installations");

  await publish(at + 7 * DAY - 3600);
  assert.equal(reportsOf(branch().spam, "5002"), 1, "not an hour early");
  const p = await publish(at + 7 * DAY + 3700);
  assert.equal(p.body.changed, true, p.text);
  assert.equal(reportsOf(branch().spam, "5002"), 7, "a week on each of them counts, without reporting again");
});

test("reporters Cloudflare names no operator for are one voice together, and none beside a known one", async () => {
  const at = WHO_DAY + 16 * DAY;
  user("5003", "op_bot_three");
  await reportAs(known.S, spamOf("5003", "op_bot_three"), { ip: "198.18.40.1", asn: "none", now: at });
  await reportAs(known.T, spamOf("5003", "op_bot_three"), { ip: "198.18.41.1", asn: "none", now: at });
  await publish(at + 60);
  assert.equal(reportsOf(branch().spam, "5003"), 1);
  await reportAs(known.P, spamOf("5003", "op_bot_three"), { ip: "198.18.1.1", asn: 64500, now: at + 120 });
  await publish(at + 180);
  assert.equal(reportsOf(branch().spam, "5003"), 1);
  await reportAs(known.R, spamOf("5003", "op_bot_three"), { ip: "198.18.2.1", asn: 64501, now: at + 240 });
  await publish(at + 300);
  assert.equal(reportsOf(branch().spam, "5003"), 2);

  // Repeated through a known operator, such a report counts from then on, as one from before operators were counted does.
  await reportAs(known.T, spamOf("5003", "op_bot_three"), { ip: "198.18.41.1", asn: 64502, now: at + 360 });
  await publish(at + 420);
  assert.equal(reportsOf(branch().spam, "5003"), 3);
  await reportAs(known.T, spamOf("5003", "op_bot_three"), { ip: "198.18.41.1", asn: 64500, now: at + 480 });
  await reportAs(known.R, spamOf("5003", "op_bot_three"), { ip: "198.18.2.1", asn: "none", now: at + 480 });
  await publish(at + 540);
  assert.equal(reportsOf(branch().spam, "5003"), 3, "and keeps the operator it first came through");
});

// ---- what Twitch has to show for a report ----

const SHOW_DAY = T0 - (T0 % DAY) + 450 * DAY;
const on = (list, ids) => ids.filter(id => list.accounts.some(a => a.id === id));

test("a lurk bot report counts only for an untouched profile made on a known bot day", async () => {
  const at = SHOW_DAY;
  user("5101", "old_viewer", { created_at: "2023-03-03T10:00:00Z" });
  user("5102", "has_picture", { profile_image_url: OWN_PICTURE });
  user("5103", "has_words", { description: "Hi, I watch streams." });
  user("5104", "real_lurkbot");
  user("5105", "far_east", { created_at: "2024-05-04T11:00:00Z" });
  user("5106", "a_day_late", { created_at: "2024-05-06T13:00:00Z" });
  user("5107", "no_date", { created_at: "" });
  const ids = ["5101", "5102", "5103", "5104", "5105", "5106", "5107"];
  const r = await reportAs(known.P, ids.map(id => ({ category: "lurkbot", id, login: twitch.users.get(id).login, reason: "known_day" })), { asn: 64500, now: at });
  assert.equal(r.body.accepted, 7, r.text);
  await reportAs(known.P, spamOf("5101", "old_viewer"), { asn: 64500, now: at });
  await publish(at + 60);
  let b = branch();
  assert.deepEqual(on(b.lurkbots, ids), ["5104", "5105"], "the day counts wherever on earth it was that day");
  assert.deepEqual(on(b.spam, ids), ["5101"], "spam has no such test");
  assert.deepEqual(on(b.botwaves, ids), []);

  // A second reporter changes nothing about what Twitch shows.
  await reportAs(known.R, [{ category: "lurkbot", id: "5102", login: "has_picture", reason: "known_day" }], { ip: "198.18.2.1", asn: 64501, now: at + 120 });
  await publish(at + 180);
  assert.deepEqual(on(branch().lurkbots, ids), ["5104", "5105"]);

  // The weekly look at Twitch follows a profile that changes, either way.
  user("5104", "real_lurkbot", { description: "Now a person." });
  user("5102", "has_picture");
  await publish(at + 8 * DAY);
  b = branch();
  assert.deepEqual(on(b.lurkbots, ids), ["5102", "5105"]);
  assert.equal(reportsOf(b.lurkbots, "5102"), 2);
  assert.deepEqual(b.changes.changes.filter(c => c.id === "5104").at(-1), { v: b.index.version, at: iso(at + 8 * DAY), op: "remove", category: "lurkbot", id: "5104", why: "dropped" });
});

test("three reported accounts made the same day vouch for each other, two do not", async () => {
  const at = SHOW_DAY + 10 * DAY;
  const made = { created_at: "2025-02-02T08:00:00Z" };
  user("5201", "same_day_a", made);
  user("5202", "same_day_b", made);
  user("5203", "same_day_c", { created_at: "2025-02-02T23:30:00Z" });
  user("5204", "same_day_d", { ...made, profile_image_url: OWN_PICTURE });
  const ids = ["5201", "5202", "5203", "5204"];
  const lurk = id => ({ category: "lurkbot", id, login: twitch.users.get(id).login, reason: "same_day" });
  await reportAs(known.P, [lurk("5201"), lurk("5202"), lurk("5204")], { asn: 64500, now: at });
  await publish(at + 60);
  assert.deepEqual(on(branch().lurkbots, ids), [], "two untouched ones and one with a picture are not three");

  await reportAs(known.R, [lurk("5203")], { ip: "198.18.2.1", asn: 64501, now: at + 120 });
  await publish(at + 180);
  let b = branch();
  assert.deepEqual(on(b.lurkbots, ids), ["5201", "5202", "5203"], "the third lists the two that waited");
  assert.deepEqual(on(b.botwaves, ids), [], "each list counts its own reports");

  const back = await retract("A", [{ id: "5203" }], { now: at + 240 });
  assert.equal(back.body.retracted, 0, "another installation's report is not its to take back");
  await call("POST", "/v1/retract", { install: known.R, version: "v3.2.0", retract: [{ id: "5203", category: "lurkbot" }] }, { ip: "198.18.2.1", asn: 64501, now: at + 240 });
  await publish(at + 300);
  b = branch();
  assert.deepEqual(on(b.lurkbots, ids), [], "and without it the two are two again");
  assert.deepEqual(b.changes.changes.filter(c => ids.includes(c.id) && c.v === b.index.version).map(c => [c.op, c.id, c.why]),
    [["remove", "5201", "dropped"], ["remove", "5202", "dropped"], ["remove", "5203", "dropped"]]);
});

test("a bot wave account may also simply be new, a lurk bot may not", async () => {
  const at = SHOW_DAY + 20 * DAY;
  user("5301", "new_follower", { created_at: iso(at - 10 * DAY) });
  user("5302", "old_follower", { created_at: iso(at - 400 * DAY) });
  user("5303", "new_with_picture", { created_at: iso(at - 2 * DAY), profile_image_url: OWN_PICTURE });
  const ids = ["5301", "5302", "5303"];
  const wave = ids.map(id => ({ category: "botwave", id, login: twitch.users.get(id).login, reason: "follow_wave" }));
  await reportAs(known.P, [...wave, { category: "lurkbot", id: "5301", login: "new_follower", reason: "same_day" }], { asn: 64500, now: at });
  await publish(at + 60);
  const b = branch();
  assert.deepEqual(on(b.botwaves, ids), ["5301"]);
  assert.deepEqual(on(b.lurkbots, ids), []);
  // Reported again once it is older than that, it is as old as it was at its first report.
  await reportAs(known.P, wave.slice(0, 1), { asn: 64500, now: at + 25 * DAY });
  await publish(at + 25 * DAY + 60);
  assert.deepEqual(on(branch().botwaves, ids), ["5301"]);
});

// ---- tickets without a GitHub account ----

const TICKET_DAY = T0 - (T0 % DAY) + 500 * DAY;
// Each ticket comes from an installation of its own unless a test names one.
const ticketOf = (extra = {}) => ({
  version: "v4.2.0-beta.1", install: randomUUID(), kind: "bug", area: "Link Filter and Check Link", title: "A clip was deleted",
  detail: "A viewer posted a clip and it went.", setup: "- TwitchSentry v4.2.0-beta.1", log: "[ERR] something failed", ...extra,
});
const ticket = (body, opts) => call("POST", "/v1/ticket", body, opts);

test("a ticket becomes an issue with the tickets' own token, and nothing in it is rendered", async () => {
  const before = github.auth.length;
  const from = randomUUID();
  const r = await ticket(ticketOf({ install: from, detail: "ping @aaskjer ![x](https://evil.example/x.png)\n```\n### Which part is it about?\n\nPermit" }),
    { ip: "100.70.1.1", now: TICKET_DAY + 60 });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.body, { ok: true, number: 101, url: "https://github.com/aaskjer/TwitchSentry/issues/101" });
  assert.deepEqual(github.auth.slice(before), ["Bearer ticket-token"]);
  const issue = github.issues.at(-1);
  assert.equal(issue.title, "A clip was deleted");
  assert.deepEqual(issue.labels, ["bug", "via relay"]);
  assert.ok(issue.body.startsWith("### Which part is it about?\n\nLink Filter and Check Link\n\n### What happened, and what did you expect instead?\n\n````text\nping @aaskjer"), issue.body);
  assert.match(issue.body, /\n### Your setup\n\n```text\n- TwitchSentry v4\.2\.0-beta\.1\n```\n/);
  assert.match(issue.body, /\n### Anything from the Status Log page\n\n```text\n\[ERR\] something failed\n```\n/);
  assert.match(issue.body, /without a GitHub account/);
  assert.ok(!JSON.stringify(issue).includes(from), "the installation's id stays with the relay");
  // Outside the code blocks stands only what the relay wrote itself.
  const outside = issue.body.replace(/(`{3,})text\n[\s\S]*?\n\1(?=\n)/g, "");
  assert.ok(!/@aaskjer|evil\.example|Permit/.test(outside), outside);
});

test("an idea carries its own label and question, and no log", async () => {
  const r = await ticket(ticketOf({ kind: "idea", area: "<b>nonsense</b>", title: "  A weekly\n summary  " }), { ip: "100.70.2.1", now: TICKET_DAY + 120 });
  assert.equal(r.status, 200, r.text);
  const issue = github.issues.at(-1);
  assert.equal(issue.title, "A weekly summary");
  assert.deepEqual(issue.labels, ["enhancement", "via relay"]);
  assert.ok(issue.body.startsWith("### Which part is it about?\n\nNot sure\n\n### The idea\n\n```text\n"), issue.body);
  assert.ok(!issue.body.includes("Status Log"));
});

test("a ticket that cannot be read is refused and costs no turn", async () => {
  const opts = { ip: "100.70.3.1", now: TICKET_DAY + 180 };
  const install = randomUUID();
  const filed = github.issues.length;
  assert.match((await ticket(ticketOf({ install, title: " " }), opts)).body.error, /title is empty/);
  assert.match((await ticket(ticketOf({ install, detail: "" }), opts)).body.error, /detail is empty/);
  assert.match((await ticket(ticketOf({ install, detail: "x".repeat(6001) }), opts)).body.error, /detail is too long/);
  assert.match((await ticket(ticketOf({ install, kind: "removal" }), opts)).body.error, /neither bug nor idea/);
  assert.match((await ticket(ticketOf({ install, version: "4.2" }), opts)).body.error, /release tag/);
  assert.match((await ticket(ticketOf({ install: "me" }), opts)).body.error, /version 4 UUID/);
  assert.match((await ticket(ticketOf({ install: undefined }), opts)).body.error, /version 4 UUID/);
  assert.equal((await ticket("[]", opts)).status, 400);
  assert.equal((await call("GET", "/v1/ticket")).status, 405);
  assert.equal(github.issues.length, filed);
  for (let i = 0; i < 10; i++) assert.equal((await ticket(ticketOf({ install }), opts)).status, 200);
});

test("an installation files ten tickets a day, from whatever network", async () => {
  const at = TICKET_DAY + 3 * 3600;
  const install = randomUUID();
  for (let i = 0; i < 10; i++) assert.equal((await ticket(ticketOf({ install }), { ip: `100.71.${i}.1`, now: at + i })).status, 200);
  const filed = github.issues.length;
  const eleventh = await ticket(ticketOf({ install: install.toUpperCase() }), { ip: "100.71.200.1", now: at + 10 });
  assert.equal(eleventh.status, 429, eleventh.text);
  assert.match(eleventh.body.error, /this installation today/);
  assert.equal(eleventh.headers.get("Retry-After"), String(DAY - 3 * 3600 - 10));
  assert.equal(github.issues.length, filed);
  assert.equal((await ticket(ticketOf(), { ip: "100.71.200.1", now: at + 20 })).status, 200, "another installation is not held back");

  // The hourly clean-up runs with a pass, and leaves the day's count standing.
  await publish(at + 4 * 3600);
  assert.equal((await ticket(ticketOf({ install }), { ip: "100.71.201.1", now: at + 5 * 3600 })).status, 429);
  assert.equal((await ticket(ticketOf({ install }), { ip: "100.71.201.1", now: TICKET_DAY + DAY + 60 })).status, 200, "the next day it files again");
});

test("a network files twenty tickets a day, whatever ids it makes up", async () => {
  const at = TICKET_DAY + 6 * DAY + 60;
  // Two hours, so the hour everybody shares is not what stops it.
  for (let i = 0; i < 20; i++)
    assert.equal((await ticket(ticketOf(), { ip: "100.74.1." + (i + 1), now: at + (i < 10 ? 0 : 3600) + i })).status, 200);
  const filed = github.issues.length;
  const over = await ticket(ticketOf(), { ip: "100.74.1.200", now: at + 2 * 3600 });
  assert.equal(over.status, 429, over.text);
  assert.match(over.body.error, /this network today/);
  assert.equal(over.headers.get("Retry-After"), String(DAY - 2 * 3600 - 60));
  assert.equal(github.issues.length, filed);
  assert.equal((await ticket(ticketOf(), { ip: "100.74.2.1", now: at + 2 * 3600 })).status, 200, "another network is not held back");
});

test("twenty tickets an hour is all there is, whoever sends them", async () => {
  const at = TICKET_DAY + 2 * DAY + 600;
  for (let i = 0; i < 20; i++) assert.equal((await ticket(ticketOf(), { ip: `100.72.${i}.1`, now: at + i })).status, 200);
  const filed = github.issues.length;
  const install = randomUUID();
  const over = await ticket(ticketOf({ install }), { ip: "100.72.99.1", now: at + 60 });
  assert.equal(over.status, 429, over.text);
  assert.match(over.body.error, /this hour/);
  assert.equal(over.headers.get("Retry-After"), String(3600 - 600 - 60));
  assert.equal(github.issues.length, filed);
  // Being turned away for the hour did not cost that installation one of its ten.
  for (let i = 0; i < 10; i++) assert.equal((await ticket(ticketOf({ install }), { ip: "100.72.99.1", now: at + 3600 + i })).status, 200);
});

test("a translation becomes a share ticket the submissions workflow reads, and counts as a ticket", async () => {
  const opts = { ip: "100.75.1.1", now: TICKET_DAY + 8 * DAY + 60 };
  const install = randomUUID();
  const sent = { version: "v4.2.0", install, target: "chat", language: "de", languageName: "Deutsch",
    texts: [{ english: "{user}, no links please.", suggestion: "{user}, bitte keine Links." }] };
  const before = github.auth.length;
  const r = await call("POST", "/v1/translation", sent, opts);
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(github.auth.slice(before), ["Bearer ticket-token"]);
  const issue = github.issues.at(-1);
  assert.equal(issue.title, "Chat translation (de): {user}, no links please.");
  assert.deepEqual(issue.labels, ["share: translation", "via relay"]);
  assert.match(issue.body, /\n### Where does the text show\?\n\nA chat message\n\n### Language\n\nDeutsch \(de\)\n/);
  assert.ok(!JSON.stringify(issue).includes(install));

  const filed = github.issues.length;
  assert.match((await call("POST", "/v1/translation", { ...sent, language: "de/../x" }, opts)).body.error, /language code/);
  assert.match((await call("POST", "/v1/translation", { ...sent, texts: [] }, opts)).body.error, /list of texts/);
  assert.equal((await call("GET", "/v1/translation")).status, 405);
  assert.equal(github.issues.length, filed);
  // Bugs, ideas and translations share an installation's ten a day.
  for (let i = 0; i < 9; i++) assert.equal((await ticket(ticketOf({ install }), opts)).status, 200);
  assert.equal((await call("POST", "/v1/translation", sent, opts)).status, 429);
});

test("a ticket GitHub does not take costs nobody a turn", async () => {
  const opts = { ip: "100.73.1.1", now: TICKET_DAY + 4 * DAY + 60 };
  const install = randomUUID();
  const filed = github.issues.length;
  github.failIssues = 2;
  for (let i = 0; i < 2; i++) {
    const r = await ticket(ticketOf({ install }), opts);
    assert.equal(r.status, 502, r.text);
    assert.match(r.body.error, /GitHub did not take the ticket/);
  }
  assert.equal(github.issues.length, filed);
  for (let i = 0; i < 10; i++) assert.equal((await ticket(ticketOf({ install }), opts)).status, 200);
  assert.equal((await ticket(ticketOf({ install }), opts)).status, 429);
});

// ---- The other forms, without a GitHub account ----

const fromWindow = () => ({ version: "v4.2.0", install: randomUUID() });
const fileAbout = (extra = {}) => ({ ...fromWindow(), confirmed: true, target: "window", language: "nl", languageName: "Nederlands",
  credit: "Anouk", ...extra });
const languageFile = '{\n  "__languageCode": "nl",\n  "Save": "Opsl' + String.fromCharCode(0xe1) + 'n ' + String.fromCodePoint(0x1f600) + '"\n}';
const sendFile = (about, file, opts = {}) => call("POST", "/v1/language", file,
  { ...opts, headers: { "X-Ticket": encodeURIComponent(JSON.stringify(about)), ...(opts.headers || {}) } });
const fetchFile = (id, issue, key = "upload-key") =>
  call("GET", `/v1/upload/${id}${issue === undefined ? "" : "?issue=" + issue}`, undefined, key === null ? {} : { headers: { Authorization: "Bearer " + key } });
const uploadIn = issue => issue.body.match(/\n### Language file\n\n(\S+)\/v1\/upload\/([0-9a-f]{32})\n/);

test("a removal, spam wording and a profile become the tickets their workflows read", async () => {
  const opts = { ip: "100.80.1.1", now: TICKET_DAY + 10 * DAY + 60 };
  const before = github.auth.length;

  const gone = await call("POST", "/v1/removal", { ...fromWindow(), names: ["Some_Viewer", "@other_viewer"], why: "Real people. @aaskjer" }, opts);
  assert.equal(gone.status, 200, gone.text);
  assert.deepEqual(gone.body, { ok: true, number: 100 + github.issues.length, url: `https://github.com/aaskjer/TwitchSentry/issues/${100 + github.issues.length}` });
  let issue = github.issues.at(-1);
  assert.equal(issue.title, "Bot list removal: some_viewer and 1 more");
  assert.deepEqual(issue.labels, ["botlist: removal", "via relay"]);
  assert.match(issue.body, /\n### Accounts\n\nsome_viewer\nother_viewer\n\n### Why is it not a bot\?\n\n```text\nReal people\. @aaskjer\n```\n/);

  const spam = await call("POST", "/v1/spam", { ...fromWindow(), confirmed: true, entries: "spamDomains: newsite\nkeywords: cheap viewers", context: "A wave." }, opts);
  assert.equal(spam.status, 200, spam.text);
  issue = github.issues.at(-1);
  assert.deepEqual(issue.labels, ["share: spam list", "via relay"]);
  assert.match(issue.body, /\n### Entries\n\n```text\nspamDomains: newsite\nkeywords: cheap viewers\n```\n\n### Where did it show up\?\n\n```text\nA wave\.\n```\n\n### TwitchSentry version\n\nv4\.2\.0\n\n### Before you submit\n\n- \[x\] Nothing above is/);

  // A profile is longer than any other ticket: it has room of its own.
  const settings = Object.fromEntries(Array.from({ length: 450 }, (_, i) => ["setting" + i, '"'.repeat(40)]));
  const profileText = JSON.stringify({ twitchSentryProfile: 1, name: "Strict", twitchSentry: "v4.2.0", settings }, null, 2);
  assert.ok(JSON.stringify(profileText).length > 64 * 1024 && profileText.length < 50000, String(profileText.length));
  const profile = await call("POST", "/v1/profile", { ...fromWindow(), confirmed: true, name: "Strict", purpose: "For big chats.", profile: profileText }, opts);
  assert.equal(profile.status, 200, profile.text);
  issue = github.issues.at(-1);
  assert.equal(issue.title, "Profile: Strict");
  assert.deepEqual(issue.labels, ["share: profile", "via relay"]);
  assert.ok(issue.body.includes("\n### Profile file\n\n```json\n" + profileText + "\n```\n\n### Before you submit\n\n- [x] The profile came from"), issue.body.slice(0, 400));
  assert.ok(issue.body.length < 65536, "an issue takes it");
  assert.deepEqual(github.auth.slice(before), ["Bearer ticket-token", "Bearer ticket-token", "Bearer ticket-token"]);

  const filed = github.issues.length;
  assert.match((await call("POST", "/v1/removal", { ...fromWindow(), names: ["not a name"] }, opts)).body.error, /not a Twitch name/);
  assert.match((await call("POST", "/v1/spam", { ...fromWindow(), entries: "keywords: x" }, opts)).body.error, /not confirmed/);
  assert.match((await call("POST", "/v1/profile", { ...fromWindow(), confirmed: true, name: "x", purpose: "y", profile: "no" }, opts)).body.error, /not a profile file/);
  assert.equal((await call("POST", "/v1/spam", { ...fromWindow(), confirmed: true, entries: "keywords: " + "x".repeat(70000) }, opts)).status, 413);
  for (const route of ["/v1/removal", "/v1/spam", "/v1/profile", "/v1/language"]) assert.equal((await call("GET", route)).status, 405, route);
  assert.equal(github.issues.length, filed);

  // They share an installation's ten a day with every other ticket.
  const install = randomUUID();
  for (let i = 0; i < 10; i++) assert.equal((await ticket(ticketOf({ install }), { ...opts, ip: "100.80.2.1" })).status, 200);
  const over = await call("POST", "/v1/removal", { version: "v4.2.0", install, names: ["some_viewer"] }, { ...opts, ip: "100.80.2.1" });
  assert.equal(over.status, 429, over.text);
  assert.match(over.body.error, /this installation today/);
});

test("a language file waits at the relay for the ticket it came with, and only the workflow's key reads it", async () => {
  const at = TICKET_DAY + 11 * DAY + 60;
  const opts = { ip: "100.81.1.1", now: at };
  const h = await call("GET", "/v1/health");
  assert.equal(h.body.configured.files, true);

  const before = github.auth.length;
  const r = await sendFile(fileAbout({ credit: "Anouk & dutchyray @aaskjer" }), languageFile, opts);
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(github.auth.slice(before), ["Bearer ticket-token"]);
  const issue = github.issues.at(-1);
  const number = 100 + github.issues.length;
  assert.equal(r.body.number, number);
  assert.equal(issue.title, "Language (nl): Nederlands");
  assert.deepEqual(issue.labels, ["share: language", "via relay"]);
  assert.match(issue.body, /\n### What does the file translate\?\n\nThe settings window\n\n### Language name\n\nNederlands\n\n### Language code\n\nnl\n\n### Credit \(optional\)\n\n```text\nAnouk & dutchyray @aaskjer\n```\n/);
  assert.match(issue.body, /\n### Before you submit\n\n- \[x\] This is my own translation/);
  assert.ok(!issue.body.includes("Opsl"), "the file itself is not in the ticket");
  const where = uploadIn(issue);
  assert.ok(where, issue.body);
  assert.equal(where[1], "https://botlist.twitchsentry.workers.dev", "the ticket names the relay's public address, whatever address took the file");
  const id = where[2];

  const got = await fetchFile(id, number);
  assert.equal(got.status, 200, got.text);
  assert.equal(got.text, languageFile, "byte for byte what the window sent");
  assert.match(got.headers.get("Content-Type"), /^application\/json/);
  assert.equal((await fetchFile(id, number, null)).status, 401);
  assert.equal((await fetchFile(id, number, "removal-key")).status, 401, "another key of the relay's does not open it");
  assert.equal((await fetchFile(id, number + 1)).status, 404, "another ticket naming the file gets nothing");
  assert.equal((await fetchFile(id)).status, 404);
  assert.equal((await fetchFile(id.replace(/^./, c => (c === "0" ? "1" : "0")), number)).status, 404);
  assert.equal((await fetchFile("x", number)).status, 404);
  assert.equal((await call("POST", `/v1/upload/${id}?issue=${number}`, {}, { headers: { Authorization: "Bearer upload-key" } })).status, 405);

  // It is kept a week, then the hourly clean-up takes it.
  await publish(at + 6 * DAY);
  assert.equal((await fetchFile(id, number)).status, 200);
  await publish(at + 7 * DAY + 3700);
  assert.equal((await fetchFile(id, number)).status, 404);
});

test("a language file that cannot be read is refused, costs no turn and is not kept", async () => {
  const opts = { ip: "100.82.1.1", now: TICKET_DAY + 12 * DAY + 60 };
  const install = randomUUID();
  const about = fileAbout({ install });
  const filed = github.issues.length;
  assert.match((await call("POST", "/v1/language", languageFile, opts)).body.error, /X-Ticket header is missing/);
  assert.match((await sendFile("x", languageFile, opts)).body.error, /not a JSON object/);
  assert.match((await call("POST", "/v1/language", languageFile, { ...opts, headers: { "X-Ticket": "%7Bnot json" } })).body.error, /not JSON/);
  assert.match((await call("POST", "/v1/language", languageFile, { ...opts, headers: { "X-Ticket": "%E0%A4%A" } })).body.error, /not JSON/);
  assert.match((await sendFile({ ...about, credit: "x".repeat(3000) }, languageFile, opts)).body.error, /missing or too long/);
  assert.match((await sendFile({ ...about, confirmed: false }, languageFile, opts)).body.error, /not confirmed/);
  assert.match((await sendFile({ ...about, credit: "" }, languageFile, opts)).body.error, /credit is empty/);
  assert.match((await sendFile({ ...about, language: "nl/../x" }, languageFile, opts)).body.error, /language code/);
  assert.match((await sendFile(about, "[1, 2]", opts)).body.error, /not a language file/);
  assert.match((await sendFile(about, "", opts)).body.error, /not a language file/);
  const big = await sendFile(about, "{" + " ".repeat(1000000) + "}", opts);
  assert.equal(big.status, 413, big.text);
  const notText = await fetch(base + "/v1/language", { method: "POST", body: new Uint8Array([0x7b, 0xff, 0xfe, 0x7d]),
    headers: { "X-Test-IP": opts.ip, "X-Test-Now": String(opts.now), "Content-Type": "application/json", "X-Ticket": encodeURIComponent(JSON.stringify(about)) } });
  assert.equal(notText.status, 400);
  assert.match((await notText.json()).error, /not UTF-8/);
  assert.equal(github.issues.length, filed);

  // A file GitHub does not take a ticket for is dropped again, and nobody loses a turn over it.
  github.failIssues = 2;
  for (let i = 0; i < 2; i++) {
    const r = await sendFile(about, languageFile, opts);
    assert.equal(r.status, 502, r.text);
    assert.match(r.body.error, /GitHub did not take the ticket/);
  }
  assert.equal(github.issues.length, filed);

  // Three files a day for an installation, on top of its ten tickets.
  for (let i = 0; i < 3; i++) assert.equal((await sendFile(about, languageFile, opts)).status, 200);
  const fourth = await sendFile(about, languageFile, opts);
  assert.equal(fourth.status, 429, fourth.text);
  assert.match(fourth.body.error, /language files from this installation today/);
  assert.equal(fourth.headers.get("Retry-After"), String(DAY - 60));
  for (let i = 0; i < 7; i++) assert.equal((await ticket(ticketOf({ install }), opts)).status, 200, "being turned away cost it none of its ten");
  assert.equal((await ticket(ticketOf({ install }), opts)).status, 429);
});

test("twenty language files a day is all the relay keeps, whoever sends them", async () => {
  const at = TICKET_DAY + 13 * DAY + 60;
  // Two hours, so the hour everybody shares is not what stops it.
  for (let i = 0; i < 20; i++)
    assert.equal((await sendFile(fileAbout(), languageFile, { ip: `100.83.${i}.1`, now: at + (i < 10 ? 0 : 3600) + i })).status, 200);
  const filed = github.issues.length;
  const install = randomUUID();
  const over = await sendFile(fileAbout({ install }), languageFile, { ip: "100.83.99.1", now: at + 2 * 3600 });
  assert.equal(over.status, 429, over.text);
  assert.match(over.body.error, /too many language files today/);
  assert.equal(github.issues.length, filed);
  // It cost that installation none of its tickets, and the next day files are taken again.
  for (let i = 0; i < 10; i++) assert.equal((await ticket(ticketOf({ install }), { ip: "100.83.99.1", now: at + 2 * 3600 + i })).status, 200);
  assert.equal((await sendFile(fileAbout(), languageFile, { ip: "100.83.98.1", now: at + DAY })).status, 200);
});

// ---- bans to lift that nobody asked to lift ----

const LIFT_DAY = T0 - (T0 % DAY) + 530 * DAY;
const lifted = id => branch().removed.removed.find(x => x.id === id);
const dayOf = seconds => iso(seconds).slice(0, 10);
const asP = now => ({ asn: 64500, now });
const asR = now => ({ ip: "198.18.2.1", asn: 64501, now });
const takeBack = (who, id, opts) => call("POST", "/v1/retract", { install: who, version: "v3.2.0", retract: [{ id, category: "spam" }] }, opts);

test("a report taken back lifts the bans it had confirmed, and the account stays findable for a removal", async () => {
  const at = LIFT_DAY;
  for (const [id, login] of [["6001", "lift_one"], ["6002", "lift_two"]]) {
    user(id, login);
    await reportAs(known.P, spamOf(id, login), asP(at));
    await reportAs(known.R, spamOf(id, login), asR(at));
  }
  user("6003", "lift_three");
  await reportAs(known.P, spamOf("6003", "lift_three"), asP(at));
  await publish(at + 60);
  let b = branch();
  assert.deepEqual(["6001", "6002", "6003"].map(id => reportsOf(b.spam, id)), [2, 2, 1]);
  assert.match(b.raw["spam.txt"], /^lift_one\nlift_two\n/m);
  assert.doesNotMatch(b.raw["spam.txt"], /lift_three/);
  assert.equal(lifted("6001"), undefined);

  // One of two reporters takes its word back: the account stays listed and is no longer confirmed.
  assert.equal((await takeBack(known.R, "6001", asR(at + 120))).body.retracted, 1);
  assert.equal((await takeBack(known.P, "6003", asP(at + 120))).body.retracted, 1);
  await publish(at + 180);
  b = branch();
  assert.deepEqual(["6001", "6002", "6003"].map(id => reportsOf(b.spam, id)), [1, 2, undefined]);
  assert.deepEqual(lifted("6001"), { id: "6001", at: dayOf(at), why: "retracted" });
  assert.equal(lifted("6002"), undefined, "still confirmed, still banned");
  assert.equal(lifted("6003"), undefined, "one report never banned anybody");

  // The other one follows, and the hourly clean-up forgets what nothing is reported about, but not an account
  // installations may have banned.
  assert.equal((await takeBack(known.P, "6001", asP(at + 240))).body.retracted, 1);
  await publish(at + 300);
  assert.equal(reportsOf(branch().spam, "6001"), undefined);
  await publish(at + 2 * 3600);
  const version = branch().index.version;
  const r = await removal({ names: ["lift_one", "lift_three"], issue: 120, by: "lift-requester" }, "removal-key", at + 2 * 3600 + 60);
  assert.deepEqual(r.body.cleared, [{ id: "6001", login: "lift_one" }], r.text);
  assert.deepEqual(r.body.unlisted, ["lift_three"], "never confirmed, so nothing of it was kept");
  assert.equal(branch().index.version, version + 1);
  assert.deepEqual(lifted("6001"), { id: "6001", at: dayOf(at) }, "now removed on request");

  // And as after any removal, two reporters no longer list it.
  await reportAs(known.P, spamOf("6001", "lift_one"), asP(at + 2 * 3600 + 120));
  await reportAs(known.R, spamOf("6001", "lift_one"), asR(at + 2 * 3600 + 120));
  await publish(at + 2 * 3600 + 180);
  assert.equal(reportsOf(branch().spam, "6001"), undefined);
});

test("an account Twitch comes to protect leaves the list and its bans are lifted", async () => {
  const at = LIFT_DAY + DAY;
  user("6011", "became_affiliate");
  await reportAs(known.P, spamOf("6011", "became_affiliate"), asP(at));
  await reportAs(known.R, spamOf("6011", "became_affiliate"), asR(at));
  await publish(at + 60);
  assert.equal(reportsOf(branch().spam, "6011"), 2);

  user("6011", "became_affiliate", { broadcaster_type: "affiliate" });
  await publish(at + 8 * DAY);
  const b = branch();
  assert.equal(reportsOf(b.spam, "6011"), undefined);
  assert.equal(b.changes.changes.filter(c => c.id === "6011").at(-1).why, "protected");
  assert.deepEqual(lifted("6011"), { id: "6011", at: dayOf(at + 8 * DAY), why: "protected" });
});

test("reports that only run out lift nothing", async () => {
  const at = LIFT_DAY + 366 * DAY;
  assert.equal(reportsOf(branch().spam, "6002"), 2);
  await publish(at);
  const b = branch();
  assert.equal(reportsOf(b.spam, "6002"), undefined);
  assert.equal(b.changes.changes.filter(c => c.id === "6002").at(-1).why, "dropped");
  assert.equal(lifted("6002"), undefined);
});
