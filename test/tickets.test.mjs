import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTicket, issueOf, wrap, fenced, ticketsConfigured, TICKET_LIMITS, VIA_LABEL } from "../src/tickets.js";

const INSTALL = "3f2a9c1e-8b47-4d05-9a6e-51c0f7d2b8a4";
const base = { version: "v4.2.0", install: INSTALL, kind: "bug", area: "Permit", title: "Permit ends early", detail: "It ended after a minute.", setup: "- setup", log: "a line" };

test("tickets need a token of their own", () => {
  const repo = { GITHUB_REPO: "aaskjer/TwitchSentry" };
  assert.equal(ticketsConfigured({ ...repo, TICKET_TOKEN: "t" }), true);
  assert.equal(ticketsConfigured({ ...repo, GITHUB_TOKEN: "g" }), false, "the bot list's token never files a ticket");
  assert.equal(ticketsConfigured({ ...repo, TICKET_TOKEN: "" }), false);
  assert.equal(ticketsConfigured({ TICKET_TOKEN: "t" }), false);
  assert.equal(ticketsConfigured({ ...repo, TICKET_TOKEN: "t", TICKETS_OFF: "1" }), false);
  assert.equal(ticketsConfigured(undefined), false);
});

test("a ticket is read into plain text", () => {
  const t = parseTicket({ ...base, title: " Permit\tends\r\nearly ", detail: "one  \r\ntwo\u200b\u202e\u0007\n\n\n\n\n\nthree\n\n" });
  assert.equal(t.error, undefined);
  assert.equal(t.title, "Permit ends early");
  assert.equal(t.detail, "one\ntwo\n\n\nthree", "line ends unified, what cannot be seen removed, a gap never longer than two empty lines");
  assert.deepEqual([t.kind, t.area, t.log, t.setup, t.version], ["bug", "Permit", "a line", "- setup", "v4.2.0"]);
  assert.equal(parseTicket({ ...base, install: INSTALL.toUpperCase() }).install, INSTALL, "an installation is one whatever case its id comes in");
});

test("the installation's id counts its tickets and never reaches the issue", () => {
  for (const install of [undefined, "", 7, "someone", INSTALL.replace("-4d05-", "-1d05-"), INSTALL + "0", " " + INSTALL])
    assert.match(parseTicket({ ...base, install }).error, /version 4 UUID/, String(install));
  const issue = issueOf(parseTicket(base));
  assert.ok(!JSON.stringify(issue).includes(INSTALL));
  assert.ok(TICKET_LIMITS.perInstallPerDay <= TICKET_LIMITS.perNetworkPerDay, "a made-up id never buys more than the network's day");
});

test("what a ticket needs is asked for, and its size is bounded", () => {
  assert.match(parseTicket(null).error, /JSON object/);
  assert.match(parseTicket([base]).error, /JSON object/);
  assert.match(parseTicket({ ...base, version: "latest" }).error, /release tag/);
  assert.match(parseTicket({ ...base, kind: "constructor" }).error, /neither bug nor idea/);
  assert.match(parseTicket({ ...base, kind: 1 }).error, /neither bug nor idea/);
  assert.match(parseTicket({ ...base, title: "\u200b \n" }).error, /title is empty/);
  assert.match(parseTicket({ ...base, title: "x".repeat(TICKET_LIMITS.title + 1) }).error, /title is too long/);
  assert.match(parseTicket({ ...base, detail: 5 }).error, /detail is empty/);
  assert.match(parseTicket({ ...base, detail: "x".repeat(TICKET_LIMITS.detail + 1) }).error, /detail is too long/);
  assert.match(parseTicket({ ...base, log: "x".repeat(TICKET_LIMITS.log + 1) }).error, /log is too long/);
  assert.match(parseTicket({ ...base, setup: "x".repeat(TICKET_LIMITS.setup + 1) }).error, /setup is too long/);
  assert.equal(parseTicket({ ...base, title: "x".repeat(TICKET_LIMITS.title), detail: "x".repeat(TICKET_LIMITS.detail) }).error, undefined);
  assert.equal(parseTicket({ ...base, setup: undefined, log: undefined }).setup, "", "setup and log may be missing");
});

test("the part is a name or Not sure, never anything else", () => {
  assert.equal(parseTicket({ ...base, area: "Deck Buttons and OBS Dock" }).area, "Deck Buttons and OBS Dock");
  for (const area of [undefined, "", "bot-list", "Permit\n### x", "@someone", "x".repeat(61), "1 Permit"])
    assert.equal(parseTicket({ ...base, area }).area, "Not sure", String(area));
});

test("an idea has no log", () => {
  assert.equal(parseTicket({ ...base, kind: "idea", log: "a line" }).log, "");
  assert.equal(parseTicket({ ...base, kind: "idea", log: "x".repeat(TICKET_LIMITS.log + 1) }).error, undefined);
});

test("long lines break at a space, and a word longer than a line stays whole", () => {
  assert.equal(wrap("aaa bbb ccc ddd", 7), "aaa bbb\nccc ddd");
  assert.equal(wrap("short\n\naaa bbb ccc", 7), "short\n\naaa bbb\nccc");
  assert.equal(wrap("https://example.com/a-very-long-address and more", 10), "https://example.com/a-very-long-address\nand more");
  assert.equal(wrap("nospacesatallinthisline", 5), "nospacesatallinthisline");
});

test("a code block cannot be closed from inside", () => {
  assert.equal(fenced("plain"), "```text\nplain\n```");
  assert.equal(fenced("a ``` b"), "````text\na ``` b\n````");
  assert.equal(fenced("```\n`````\n"), "``````text\n```\n`````\n\n``````");
});

test("an issue is laid out as GitHub's forms lay theirs out", () => {
  const bug = issueOf(parseTicket({ ...base, area: "Twitch Warn" }));
  assert.equal(bug.title, "Permit ends early");
  assert.deepEqual(bug.labels, ["bug", VIA_LABEL]);
  assert.equal(bug.body, [
    "### Which part is it about?", "", "Twitch Warn", "",
    "### What happened, and what did you expect instead?", "", "```text", "It ended after a minute.", "```", "",
    "### Your setup", "", "```text", "- setup", "```", "",
    "### Anything from the Status Log page", "", "```text", "a line", "```", "",
    "---", "",
    "Sent from the settings window of TwitchSentry v4.2.0 without a GitHub account: whoever wrote it cannot be asked back here and reads the answer on this page.",
    "",
  ].join("\n"));

  const idea = issueOf(parseTicket({ ...base, kind: "idea", setup: "" }));
  assert.deepEqual(idea.labels, ["enhancement", VIA_LABEL]);
  assert.match(idea.body, /^### Which part is it about\?\n\nPermit\n\n### The idea\n\n```text\nIt ended after a minute\.\n```\n\n---\n/);
  assert.ok(!idea.body.includes("Your setup") && !idea.body.includes("Status Log"));
});

test("the label workflow finds the part where a form puts it", () => {
  // .github/scripts/ticket_labels.py: FORM_ANSWER, the first match in the body.
  const answer = /^### Which part is it about\?[ \t]*\n+[ \t]*(\S[^\n]*?)[ \t]*$/m;
  const body = issueOf(parseTicket({ ...base, area: "Word Filter", detail: "### Which part is it about?\n\nPermit" })).body;
  assert.equal(body.match(answer)[1], "Word Filter");
});
