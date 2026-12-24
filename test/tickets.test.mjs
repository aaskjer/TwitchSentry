import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseTicket, issueOf, wrap, fenced, ticketsConfigured, TICKET_LIMITS, VIA_LABEL,
  parseTranslation, issueOfTranslation, TRANSLATION_LABEL,
  parseRemovalTicket, issueOfRemoval, REMOVAL_LABEL, parseSpam, issueOfSpam, SPAM_LABEL,
  parseProfile, issueOfProfile, PROFILE_LABEL, parseLanguage, issueOfLanguage, LANGUAGE_LABEL,
  filesConfigured, STATEMENTS } from "../src/tickets.js";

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
  const hidden = [0xe0049, 0xe0067, 0x61c, 0x180e, 0x3164, 0x115f, 0xffa0].map(code => String.fromCodePoint(code)).join("");
  assert.equal(parseTicket({ ...base, detail: "one" + hidden + " two " + String.fromCodePoint(0x1f600) }).detail, "one two " + String.fromCodePoint(0x1f600),
    "tag characters and the letters that show as nothing go too, an emoji stays");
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

// ---- translations ----

const translation = {
  version: "v4.2.0", install: INSTALL, target: "window", language: "de", languageName: "Deutsch",
  texts: [{ english: "Save", current: "Speichern!", suggestion: "Speichern" },
          { english: "Two\r\nlines with ``` in", suggestion: "Zwei\nZeilen mit ``` drin" }],
  why: "Reads better. @someone",
};

test("a translation keeps its texts exactly, but for the line ending", () => {
  const t = parseTranslation(translation);
  assert.equal(t.error, undefined);
  assert.deepEqual(t.texts[1], { english: "Two\nlines with ``` in", current: "", suggestion: "Zwei\nZeilen mit ``` drin" });
  assert.deepEqual([t.target, t.language, t.languageName, t.why], ["window", "de", "Deutsch", "Reads better. @someone"]);
  assert.equal(parseTranslation({ ...translation, target: undefined }).target, "window");
  assert.equal(parseTranslation({ ...translation, target: "chat" }).target, "chat");
  assert.equal(parseTranslation({ ...translation, languageName: "<b>x</b>" }).languageName, "", "a name that is not one is left out");
  assert.equal(parseTranslation({ ...translation, languageName: "Português (Brasil)" }).languageName, "Português (Brasil)");
});

test("what a translation needs is asked for, and its size is bounded", () => {
  const one = (text) => parseTranslation({ ...translation, texts: [text] }).error;
  assert.match(parseTranslation({ ...translation, install: "x" }).error, /version 4 UUID/);
  assert.match(parseTranslation({ ...translation, target: "obs" }).error, /neither window nor chat/);
  assert.match(parseTranslation({ ...translation, language: "../de" }).error, /language code/);
  assert.match(parseTranslation({ ...translation, texts: [] }).error, /list of texts/);
  assert.match(parseTranslation({ ...translation, texts: "Save" }).error, /list of texts/);
  assert.match(parseTranslation({ ...translation, texts: Array(TICKET_LIMITS.texts + 1).fill({ english: "a", suggestion: "b" }) }).error, /up to 100/);
  assert.match(one(["Save"]), /not an object/);
  assert.match(one({ english: "Save" }), /needs english and suggestion/);
  assert.match(one({ english: " ", suggestion: "x" }), /needs english and suggestion/);
  assert.match(one({ english: "Save", suggestion: "x".repeat(TICKET_LIMITS.text + 1) }), /suggestion is too long/);
  assert.match(one({ english: "Save", suggestion: "Spei\u200bchern" }), /invisible character/);
  assert.match(one({ english: "Save\u0007", suggestion: "x" }), /english holds an invisible/);
  assert.equal(one({ english: "Save", suggestion: "Spei\tchern" }), undefined, "a tab is fine");
  // Built from their numbers, so no editor can drop them from this file: a tag character, the Arabic letter mark, the
  // Mongolian vowel separator and the Hangul filler.
  for (const code of [0xe0067, 0xe0001, 0x61c, 0x180e, 0x3164, 0x206a])
    assert.match(one({ english: "Save", suggestion: "Spei" + String.fromCodePoint(code) + "chern" }), /suggestion holds an invisible/, code.toString(16));
  assert.equal(one({ english: "Save", suggestion: "Speichern " + String.fromCodePoint(0x1f600) }), undefined, "an emoji above U+FFFF is a character like any other");
  assert.match(parseTranslation({ ...translation, why: "x".repeat(TICKET_LIMITS.why + 1) }).error, /why is too long/);
  const many = Array.from({ length: 40 }, (_, i) => ({ english: "e".repeat(1990) + i, suggestion: "s".repeat(1990) + i }));
  assert.match(parseTranslation({ ...translation, texts: many }).error, /send the texts in two/);
});

test("a translation is laid out as share-translation.yml lays it out, the texts in one JSON block", () => {
  const issue = issueOfTranslation(parseTranslation(translation));
  assert.equal(issue.title, "Translation (de): 2 texts");
  assert.deepEqual(issue.labels, [TRANSLATION_LABEL, VIA_LABEL]);
  // .github/scripts/test_submission.py reads this very file as a ticket and checks what it makes of it.
  assert.equal(issue.body, readFileSync(new URL("./fixtures/translation-ticket.md", import.meta.url), "utf8").replace(/\r\n/g, "\n"));
  assert.equal(issueOfTranslation(parseTranslation({ ...translation, target: "chat", texts: [translation.texts[0]] })).title,
    "Chat translation (de): Save");
  // Outside the code blocks stands only what the relay wrote itself.
  const outside = issue.body.replace(/(`{3,})(text|json)\n[\s\S]*?\n\1(?=\n)/g, "");
  assert.ok(!/@someone|Speichern|Zeilen/.test(outside), outside);
  assert.ok(!JSON.stringify(issue).includes(INSTALL));
});

test("the label workflow finds the part where a form puts it", () => {
  // .github/scripts/ticket_labels.py: FORM_ANSWER, the first match in the body.
  const answer = /^### Which part is it about\?[ \t]*\n+[ \t]*(\S[^\n]*?)[ \t]*$/m;
  const body = issueOf(parseTicket({ ...base, area: "Word Filter", detail: "### Which part is it about?\n\nPermit" })).body;
  assert.equal(body.match(answer)[1], "Word Filter");
});

// ---- The other forms ----

const fixture = name => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const sent = { version: "v4.2.0", install: INSTALL };
// Outside the code blocks stands only what the relay wrote itself.
const outsideOf = body => body.replace(/(`{3,})(text|json)\n[\s\S]*?\n\1(?=\n)/g, "");

const removalTicket = { ...sent, names: ["Some_Account", "@other_one", "some_account"], why: "Both are real viewers. @someone" };

test("a removal names Twitch accounts, each once, and nothing else", () => {
  const t = parseRemovalTicket(removalTicket);
  assert.equal(t.error, undefined);
  assert.deepEqual([t.names, t.why], [["some_account", "other_one"], "Both are real viewers. @someone"]);
  assert.equal(parseRemovalTicket({ ...removalTicket, why: undefined }).why, "");
  assert.match(parseRemovalTicket({ ...removalTicket, install: "x" }).error, /version 4 UUID/);
  assert.match(parseRemovalTicket({ ...removalTicket, names: [] }).error, /names is empty/);
  assert.match(parseRemovalTicket({ ...removalTicket, names: "some_account" }).error, /names is empty/);
  assert.match(parseRemovalTicket({ ...removalTicket, names: ["ok_name", "[x](https://evil.example)"] }).error, /not a Twitch name/);
  assert.match(parseRemovalTicket({ ...removalTicket, names: ["ok_name", 7] }).error, /not a Twitch name/);
  assert.match(parseRemovalTicket({ ...removalTicket, names: Array.from({ length: TICKET_LIMITS.names + 1 }, (_, i) => "name_" + i) }).error, /up to 50 accounts/);
  assert.match(parseRemovalTicket({ ...removalTicket, why: "x".repeat(TICKET_LIMITS.why + 1) }).error, /why is too long/);
});

test("a removal is laid out as botlist-removal.yml lays it out", () => {
  const issue = issueOfRemoval(parseRemovalTicket(removalTicket));
  assert.equal(issue.title, "Bot list removal: some_account and 1 more");
  assert.deepEqual(issue.labels, [REMOVAL_LABEL, VIA_LABEL]);
  // .github/scripts/test_botlist_removal.py reads this very file as a ticket.
  assert.equal(issue.body, fixture("removal-ticket.md"));
  assert.ok(!/@someone/.test(outsideOf(issue.body)));
  assert.ok(!JSON.stringify(issue).includes(INSTALL));
  const one = issueOfRemoval(parseRemovalTicket({ ...removalTicket, names: ["only_one"], why: "" }));
  assert.equal(one.title, "Bot list removal: only_one");
  assert.match(one.body, /\n### Why is it not a bot\?\n\n_No response_\n/);
});

const spamTicket = { ...sent, confirmed: true, entries: "spamDomains: NewSite\r\nhandoffPhrases: add me on discord\n",
  context: "Came with a raid. @someone ``` x" };

test("spam wording is a list of entries its sender vouched for", () => {
  const t = parseSpam(spamTicket);
  assert.equal(t.error, undefined);
  assert.deepEqual([t.entries, t.context], ["spamDomains: NewSite\nhandoffPhrases: add me on discord", "Came with a raid. @someone ``` x"]);
  assert.match(parseSpam({ ...spamTicket, confirmed: undefined }).error, /not confirmed/);
  assert.match(parseSpam({ ...spamTicket, confirmed: "true" }).error, /not confirmed/);
  assert.match(parseSpam({ ...spamTicket, entries: " \n" }).error, /entries is empty/);
  assert.match(parseSpam({ ...spamTicket, entries: "spamDomains: a\njust some text" }).error, /list: entry/);
  assert.match(parseSpam({ ...spamTicket, entries: "### Before you submit" }).error, /list: entry/);
  assert.match(parseSpam({ ...spamTicket, entries: "keywords:" }).error, /list: entry/);
  assert.match(parseSpam({ ...spamTicket, entries: Array.from({ length: TICKET_LIMITS.entries + 1 }, (_, i) => "keywords: k" + i).join("\n") }).error, /up to 200 entries/);
  assert.match(parseSpam({ ...spamTicket, entries: "keywords: " + "x".repeat(TICKET_LIMITS.entriesText) }).error, /entries is too long/);
  assert.match(parseSpam({ ...spamTicket, context: "x".repeat(TICKET_LIMITS.context + 1) }).error, /context is too long/);
});

test("spam wording is laid out as share-spam-list.yml lays it out, the box ticked", () => {
  const issue = issueOfSpam(parseSpam(spamTicket));
  assert.equal(issue.title, "Spam wording from my channel");
  assert.deepEqual(issue.labels, [SPAM_LABEL, VIA_LABEL]);
  // .github/scripts/test_submission.py reads this very file as a ticket and checks what it makes of it.
  assert.equal(issue.body, fixture("spam-ticket.md"));
  assert.ok(!/@someone|NewSite/.test(outsideOf(issue.body)));
  assert.ok(issue.body.includes("\n- [x] " + STATEMENTS.spam + "\n"));
  assert.ok(!JSON.stringify(issue).includes(INSTALL));
  assert.match(issueOfSpam(parseSpam({ ...spamTicket, context: "" })).body, /\n### Where did it show up\?\n\n_No response_\n/);
});

// A profile as the window sends it: every character outside ASCII written as its escape.
const escaped = text => text.replace(/[^\x20-\x7e\n]/g, c => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
const profileFile = escaped(JSON.stringify({
  twitchSentryProfile: 1, name: "Small chat, strict links", created: "2026-09-14T10:00:00Z", twitchSentry: "v4.2.0",
  settings: { spamScoreThreshold: 1.5, discordWebhookEnabled: true, timeoutDurationSeconds: 300, autoModCategories: [],
    linkWarnMessage: "@{user} bitte keine Links, " + String.fromCharCode(0xe4) + "hm ``` @someone" },
}, null, 2));
const profileTicket = { ...sent, confirmed: true, name: " Small chat,  strict links ", purpose: "For small English chats.\n@someone",
  profile: "\r\n" + profileFile.replace(/\n/g, "\r\n") + "\r\n" };

test("a profile is the window's export, named and vouched for", () => {
  const t = parseProfile(profileTicket);
  assert.equal(t.error, undefined);
  assert.deepEqual([t.name, t.purpose, t.profile], ["Small chat, strict links", "For small English chats.\n@someone", profileFile]);
  assert.match(parseProfile({ ...profileTicket, confirmed: false }).error, /not confirmed/);
  assert.match(parseProfile({ ...profileTicket, name: " " }).error, /name is empty/);
  assert.match(parseProfile({ ...profileTicket, name: "x".repeat(TICKET_LIMITS.profileName + 1) }).error, /name is too long/);
  for (const bad of ["a/b", "a`b", "a|b", "a:b"]) assert.match(parseProfile({ ...profileTicket, name: bad }).error, /file name cannot/, bad);
  assert.match(parseProfile({ ...profileTicket, purpose: "" }).error, /purpose is empty/);
  assert.match(parseProfile({ ...profileTicket, purpose: "x".repeat(TICKET_LIMITS.purpose + 1) }).error, /purpose is too long/);
  assert.match(parseProfile({ ...profileTicket, profile: "" }).error, /not a profile file/);
  assert.match(parseProfile({ ...profileTicket, profile: "[1, 2]" }).error, /not a profile file/);
  assert.match(parseProfile({ ...profileTicket, profile: profileFile + "\n### Before you submit" }).error, /not a profile file/);
  assert.match(parseProfile({ ...profileTicket, profile: "{" + " ".repeat(TICKET_LIMITS.profile) + "}" }).error, /profile is too long/);
  assert.match(parseProfile({ ...profileTicket, profile: '{"a": "' + String.fromCharCode(0x200b) + '"}' }).error, /not escaped/);
  assert.match(parseProfile({ ...profileTicket, profile: '{"a": "' + String.fromCharCode(0xe4) + '"}' }).error, /not escaped/);
});

test("a profile is laid out as share-profile.yml lays it out, the box ticked", () => {
  const issue = issueOfProfile(parseProfile(profileTicket));
  assert.equal(issue.title, "Profile: Small chat, strict links");
  assert.deepEqual(issue.labels, [PROFILE_LABEL, VIA_LABEL]);
  // .github/scripts/test_submission.py reads this very file as a ticket and checks what it makes of it.
  assert.equal(issue.body, fixture("profile-ticket.md"));
  assert.ok(!/@someone|spamScoreThreshold|strict links/.test(outsideOf(issue.body)));
  assert.ok(issue.body.includes("\n- [x] " + STATEMENTS.profile + "\n"));
  assert.ok(!JSON.stringify(issue).includes(INSTALL));
});

const languageTicket = { ...sent, confirmed: true, target: "window", language: "nl", languageName: "Nederlands",
  credit: "Anouk & dutchyray @someone", file: '{\n  "Save": "Opslaan"\n}' };
const FILE_URL = "https://botlist.twitchsentry.workers.dev/v1/upload/0123456789abcdef0123456789abcdef";

test("a language file comes with its language, a credit and its sender's word", () => {
  const t = parseLanguage(languageTicket);
  assert.equal(t.error, undefined);
  assert.deepEqual([t.target, t.language, t.languageName, t.credit, t.file],
    ["window", "nl", "Nederlands", "Anouk & dutchyray @someone", languageTicket.file]);
  assert.equal(parseLanguage({ ...languageTicket, target: undefined }).target, "window");
  assert.equal(parseLanguage({ ...languageTicket, target: "chat" }).target, "chat");
  assert.match(parseLanguage({ ...languageTicket, confirmed: 1 }).error, /not confirmed/);
  assert.match(parseLanguage({ ...languageTicket, target: "obs" }).error, /neither window nor chat/);
  assert.match(parseLanguage({ ...languageTicket, language: "../nl" }).error, /language code/);
  assert.match(parseLanguage({ ...languageTicket, languageName: "<b>x</b>" }).error, /language's name/);
  assert.match(parseLanguage({ ...languageTicket, languageName: "" }).error, /language's name/);
  assert.match(parseLanguage({ ...languageTicket, credit: " " }).error, /credit is empty/, "nobody's GitHub name stands in for it");
  assert.match(parseLanguage({ ...languageTicket, credit: "x".repeat(TICKET_LIMITS.credit + 1) }).error, /credit is too long/);
  assert.match(parseLanguage({ ...languageTicket, file: undefined }).error, /not a language file/);
  assert.match(parseLanguage({ ...languageTicket, file: "[]" }).error, /not a language file/);
  assert.match(parseLanguage({ ...languageTicket, file: "{" + " ".repeat(TICKET_LIMITS.fileBytes) + "}" }).error, /file is too large/);
  assert.equal(parseLanguage({ ...languageTicket, file: "{" + " ".repeat(TICKET_LIMITS.fileBytes - 2) + "}" }).error, undefined);
});

test("a language ticket is laid out as share-language.yml lays it out and names where its file waits", () => {
  const issue = issueOfLanguage(parseLanguage(languageTicket), FILE_URL);
  assert.equal(issue.title, "Language (nl): Nederlands");
  assert.deepEqual(issue.labels, [LANGUAGE_LABEL, VIA_LABEL]);
  // .github/scripts/test_submission.py reads this very file as a ticket and checks what it makes of it.
  assert.equal(issue.body, fixture("language-ticket.md"));
  assert.ok(!/@someone|Opslaan/.test(outsideOf(issue.body)));
  assert.ok(issue.body.includes("\n- [x] " + STATEMENTS.language + "\n"));
  assert.ok(!JSON.stringify(issue).includes(INSTALL));
  const chat = issueOfLanguage(parseLanguage({ ...languageTicket, target: "chat" }), FILE_URL);
  assert.equal(chat.title, "Chat language (nl): Nederlands");
  assert.match(chat.body, /\n### What does the file translate\?\n\nChat messages\n/);
});

test("language files wait only where the workflow has a key to fetch them with", () => {
  const env = { GITHUB_REPO: "aaskjer/TwitchSentry", TICKET_TOKEN: "t" };
  assert.equal(filesConfigured({ ...env, UPLOAD_KEY: "k" }), true);
  assert.equal(filesConfigured(env), false);
  assert.equal(filesConfigured({ ...env, UPLOAD_KEY: " " }), false);
  assert.equal(filesConfigured({ GITHUB_REPO: "aaskjer/TwitchSentry", UPLOAD_KEY: "k" }), false);
  assert.equal(filesConfigured({ ...env, UPLOAD_KEY: "k", TICKETS_OFF: "1" }), false);
});
