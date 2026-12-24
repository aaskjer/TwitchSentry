// Tickets from the settings window for whoever has no GitHub account. Pure rules: no I/O, so the tests run them directly.
// Everything in a ticket is untrusted and public once filed, so none of it is ever rendered: it travels in code blocks.

import { normaliseLogin } from "./rules.js";

export const TICKET_LIMITS = {
  // An installation names itself, so its count holds only whoever keeps their id: the network's count holds the rest.
  perInstallPerDay: 10,
  perNetworkPerDay: 20,
  perHour: 20,
  title: 250,
  detail: 6000,
  log: 4000,
  setup: 3000,
  wrapAt: 110,
  // A translation: share-translation.yml's limits, and what a GitHub issue body takes with room to spare.
  texts: 100,
  text: 2000,
  why: 1000,
  translationBody: 60000,
  // The other forms: what their workflows take.
  names: 50,
  entries: 200,
  entriesText: 8000,
  context: 1000,
  profileName: 40,
  purpose: 1000,
  profile: 50000,
  credit: 60,
  profileBody: 130000,
  // A complete language file is far too long for an issue, so it is kept here for the submissions workflow to fetch.
  fileBytes: 1000000,
  fileHeader: 2000,
  filesPerInstallPerDay: 3,
  filesPerDay: 20,
};

// The label that marks a ticket nobody can be asked back about.
export const VIA_LABEL = "via relay";

// Tickets have a token of their own; without it none is filed, and the bot list's token never stands in.
export function ticketsConfigured(env) {
  return Boolean(env && env.TICKET_TOKEN && env.GITHUB_REPO) && env.TICKETS_OFF !== "1";
}

// The headings are the questions of bug_report.yml and feature_request.yml: the label workflow reads the first one.
const AREA_QUESTION = "Which part is it about?";
const KINDS = new Map([
  ["bug", { label: "bug", question: "What happened, and what did you expect instead?" }],
  ["idea", { label: "enhancement", question: "The idea" }],
]);

const VERSION_RE = /^v\d{1,3}\.\d{1,3}\.\d{1,3}(-[a-z]{1,10}\.\d{1,3})?$/;
const INSTALL_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const AREA_RE = /^[A-Za-z][A-Za-z ]{1,59}$/;
// Control characters, zero-width characters, the marks that reorder text, the letters that show as nothing and the tag
// characters above U+FFFF: none of them belongs in a ticket.
const UNSEEN_CLASS = "[" + [[0x00, 0x08], [0x0b, 0x1f], [0x7f, 0x9f], [0xad, 0xad], [0x61c, 0x61c], [0x115f, 0x1160], [0x180e, 0x180e],
  [0x200b, 0x200f], [0x2028, 0x202e], [0x2060, 0x206f], [0x3164, 0x3164], [0xfeff, 0xfeff], [0xffa0, 0xffa0], [0xfff9, 0xfffb],
  [0x1d173, 0x1d17a], [0xe0000, 0xe007f]]
  .map(range => range.map(code => "\\u{" + code.toString(16) + "}").join("-")).join("") + "]";
const UNSEEN = new RegExp(UNSEEN_CLASS, "gu");

function block(value) {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n?/g, "\n").replace(UNSEEN, "").split("\n").map(line => line.trimEnd()).join("\n")
    .replace(/\n{4,}/g, "\n\n\n").replace(/^\n+|\n+$/g, "");
}

function oneLine(value) {
  return block(value).replace(/\s+/g, " ").trim();
}

// What every ticket names: the release it was sent from, and the installation's random id, which counts its tickets of the
// day and never reaches the issue.
function sentFrom(body) {
  if (body === null || typeof body !== "object" || Array.isArray(body)) return { error: "body is not a JSON object" };
  const version = typeof body.version === "string" ? body.version : "";
  if (!VERSION_RE.test(version)) return { error: "version is not a TwitchSentry release tag" };
  const install = typeof body.install === "string" ? body.install.toLowerCase() : "";
  if (!INSTALL_RE.test(install)) return { error: "install is not a version 4 UUID" };
  return { version, install };
}

// Stands above the first question of a share ticket, where its workflow reads nothing.
function sentNote(version) {
  return `_Sent from the settings window of TwitchSentry ${version} without a GitHub account: whoever sent it cannot be asked back here and reads the answer on this page._`;
}

export function parseTicket(body) {
  const from = sentFrom(body);
  if (from.error) return from;
  const { version, install } = from;
  const kind = typeof body.kind === "string" && KINDS.has(body.kind) ? body.kind : null;
  if (!kind) return { error: "kind is neither bug nor idea" };

  const title = oneLine(body.title);
  if (!title) return { error: "title is empty" };
  if (title.length > TICKET_LIMITS.title) return { error: "title is too long" };
  const detail = block(body.detail);
  if (!detail) return { error: "detail is empty" };
  if (detail.length > TICKET_LIMITS.detail) return { error: "detail is too long" };
  // The idea form has no field for the log.
  const log = kind === "bug" ? block(body.log) : "";
  if (log.length > TICKET_LIMITS.log) return { error: "log is too long" };
  const setup = block(body.setup);
  if (setup.length > TICKET_LIMITS.setup) return { error: "setup is too long" };

  const named = oneLine(body.area);
  return { version, install, kind, title, area: AREA_RE.test(named) ? named : "Not sure", detail, log, setup };
}

// Long lines break at a space, so a description reads without scrolling sideways; a word longer than a line stays whole.
export function wrap(text, at) {
  return text.split("\n").map(line => {
    const out = [];
    while (line.length > at) {
      const space = line.lastIndexOf(" ", at);
      if (space <= 0) {
        const next = line.indexOf(" ", at);
        if (next < 0) break;
        out.push(line.slice(0, next));
        line = line.slice(next + 1);
        continue;
      }
      out.push(line.slice(0, space));
      line = line.slice(space + 1);
    }
    out.push(line);
    return out.join("\n");
  }).join("\n");
}

// A fence longer than any run of backticks inside cannot be closed from inside: no mention, link, image or
// heading in the text is ever read as one.
export function fenced(text) {
  const longest = (text.match(/`+/g) || []).reduce((n, run) => Math.max(n, run.length), 0);
  const fence = "`".repeat(Math.max(3, longest + 1));
  return `${fence}text\n${text}\n${fence}`;
}

export function issueOf(ticket) {
  const kind = KINDS.get(ticket.kind);
  const parts = [
    `### ${AREA_QUESTION}`, "", ticket.area, "",
    `### ${kind.question}`, "", fenced(wrap(ticket.detail, TICKET_LIMITS.wrapAt)), "",
  ];
  if (ticket.setup) parts.push("### Your setup", "", fenced(ticket.setup), "");
  if (ticket.log) parts.push("### Anything from the Status Log page", "", fenced(ticket.log), "");
  parts.push("---", "",
    `Sent from the settings window of TwitchSentry ${ticket.version} without a GitHub account: whoever wrote it cannot be asked back here and reads the answer on this page.`);
  return { title: ticket.title, body: parts.join("\n") + "\n", labels: [kind.label, VIA_LABEL] };
}

// ---- Translations: share-translation.yml's form, filled in by the relay. The submissions workflow reads the ticket by
// its questions and skips what stands above the first one, and checks the texts as it checks any other ticket. ----

export const TRANSLATION_LABEL = "share: translation";
const LANGUAGE_RE = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;
const LANGUAGE_NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M} ().'-]{0,59}$/u;
// A text is kept exactly, because its English has to match the window's: only a line ending is unified. Anything unseen
// but a line break or a tab is refused instead of removed.
const HIDDEN = new RegExp(UNSEEN_CLASS, "u");
const NO_RESPONSE = "_No response_";

function exact(value) {
  return typeof value === "string" ? value.replace(/\r\n?/g, "\n") : "";
}

export function parseTranslation(body) {
  const from = sentFrom(body);
  if (from.error) return from;
  const target = body.target === undefined || body.target === "window" ? "window" : body.target === "chat" ? "chat" : null;
  if (!target) return { error: "target is neither window nor chat" };
  const language = typeof body.language === "string" ? body.language : "";
  if (!LANGUAGE_RE.test(language)) return { error: "language is not a language code" };
  const named = oneLine(body.languageName);
  const languageName = LANGUAGE_NAME_RE.test(named) ? named : "";
  if (!Array.isArray(body.texts) || body.texts.length === 0) return { error: "texts is not a list of texts" };
  if (body.texts.length > TICKET_LIMITS.texts) return { error: `one ticket takes up to ${TICKET_LIMITS.texts} texts` };

  const texts = [];
  for (const [i, item] of body.texts.entries()) {
    if (item === null || typeof item !== "object" || Array.isArray(item)) return { error: `text ${i + 1} is not an object` };
    const text = { english: exact(item.english), current: exact(item.current), suggestion: exact(item.suggestion) };
    if (!text.english.trim() || !text.suggestion.trim()) return { error: `text ${i + 1} needs english and suggestion` };
    for (const [key, value] of Object.entries(text)) {
      if (value.length > TICKET_LIMITS.text) return { error: `text ${i + 1}: ${key} is too long` };
      if (HIDDEN.test(value)) return { error: `text ${i + 1}: ${key} holds an invisible character` };
    }
    texts.push(text);
  }
  const why = block(body.why);
  if (why.length > TICKET_LIMITS.why) return { error: "why is too long" };
  const parsed = { ...from, target, language, languageName, texts, why };
  if (issueOfTranslation(parsed).body.length > TICKET_LIMITS.translationBody)
    return { error: "too much for one ticket; send the texts in two" };
  return parsed;
}

function fencedAs(info, text) {
  const longest = (text.match(/`+/g) || []).reduce((n, run) => Math.max(n, run.length), 0);
  const fence = "`".repeat(Math.max(3, longest + 1));
  return `${fence}${info}\n${text}\n${fence}`;
}

export function issueOfTranslation(t) {
  const chat = t.target === "chat";
  // One text per line of JSON: a line break in a text is \n there, so no line in the block can be read as a question.
  const listed = JSON.stringify(t.texts.map(x => (x.current ? { english: x.english, current: x.current, suggestion: x.suggestion }
                                                            : { english: x.english, suggestion: x.suggestion })), null, 2);
  const first = t.texts.length === 1 ? oneLine(t.texts[0].english).slice(0, 80) : `${t.texts.length} texts`;
  const body = [
    sentNote(t.version), "",
    "### Where does the text show?", "", chat ? "A chat message" : "The settings window", "",
    "### Language", "", t.languageName ? `${t.languageName} (${t.language})` : `(${t.language})`, "",
    "### The English text", "", NO_RESPONSE, "",
    "### What it says now", "", NO_RESPONSE, "",
    "### What it should say", "", NO_RESPONSE, "",
    "### Several texts at once", "", fencedAs("json", listed), "",
    "### Why is it better?", "", t.why ? fenced(t.why) : NO_RESPONSE, "",
  ];
  return {
    title: `${chat ? "Chat translation" : "Translation"} (${t.language}): ${first || "texts"}`,
    body: body.join("\n"),
    labels: [TRANSLATION_LABEL, VIA_LABEL],
  };
}

// ---- The other forms, filled in by the relay: a bot list removal, spam wording, a profile and a complete language file.
// Each carries its form's questions, so its workflow reads it as it reads a form filled in on GitHub. What somebody typed
// travels in a code block; what stands plain was checked letter by letter. ----

export const REMOVAL_LABEL = "botlist: removal";
export const SPAM_LABEL = "share: spam list";
export const PROFILE_LABEL = "share: profile";
export const LANGUAGE_LABEL = "share: language";

// The box each form has its sender tick. The relay ticks it only for a sender who confirmed the same sentence in the window.
export const STATEMENTS = {
  spam: "Nothing above is a chat message, a username, or anything else that identifies a person.",
  profile: "The profile came from TwitchSentry's own export and holds no key, webhook or list of people.",
  language: "This is my own translation of TwitchSentry's English text, or one I checked myself - not unread machine output.",
};

function ticked(statement) {
  return `- [x] ${statement}`;
}

// One object from its first brace to its last, whatever stands around it; the workflow reads what is inside.
function braced(text) {
  let a = 0;
  let b = text.length - 1;
  while (a <= b && /\s/.test(text[a])) a++;
  while (b >= a && /\s/.test(text[b])) b--;
  return b > a && text[a] === "{" && text[b] === "}";
}

export function parseRemovalTicket(body) {
  const from = sentFrom(body);
  if (from.error) return from;
  if (!Array.isArray(body.names) || body.names.length === 0) return { error: "names is empty" };
  if (body.names.length > TICKET_LIMITS.names) return { error: `one ticket takes up to ${TICKET_LIMITS.names} accounts` };
  const names = [];
  for (const raw of body.names) {
    const name = normaliseLogin(raw);
    if (!name) return { error: "a name is not a Twitch name" };
    if (!names.includes(name)) names.push(name);
  }
  const why = block(body.why);
  if (why.length > TICKET_LIMITS.why) return { error: "why is too long" };
  return { ...from, names, why };
}

export function issueOfRemoval(t) {
  const body = [
    sentNote(t.version), "",
    "### Accounts", "", t.names.join("\n"), "",
    "### Why is it not a bot?", "", t.why ? fenced(t.why) : NO_RESPONSE, "",
  ];
  return {
    title: `Bot list removal: ${t.names[0]}${t.names.length > 1 ? ` and ${t.names.length - 1} more` : ""}`,
    body: body.join("\n"),
    labels: [REMOVAL_LABEL, VIA_LABEL],
  };
}

export function parseSpam(body) {
  const from = sentFrom(body);
  if (from.error) return from;
  if (body.confirmed !== true) return { error: "the statement about the entries is not confirmed" };
  const entries = block(body.entries);
  if (!entries) return { error: "entries is empty" };
  if (entries.length > TICKET_LIMITS.entriesText) return { error: "entries is too long" };
  const lines = entries.split("\n").filter(line => line.trim());
  if (lines.length > TICKET_LIMITS.entries) return { error: `one ticket takes up to ${TICKET_LIMITS.entries} entries` };
  if (lines.some(line => !/^\s*[A-Za-z]+\s*:\s*\S/.test(line))) return { error: "an entry is not written as list: entry" };
  const context = block(body.context);
  if (context.length > TICKET_LIMITS.context) return { error: "context is too long" };
  return { ...from, entries, context };
}

export function issueOfSpam(t) {
  const body = [
    sentNote(t.version), "",
    "### Entries", "", fenced(t.entries), "",
    "### Where did it show up?", "", t.context ? fenced(t.context) : NO_RESPONSE, "",
    "### TwitchSentry version", "", t.version, "",
    "### Before you submit", "", ticked(STATEMENTS.spam), "",
  ];
  return { title: "Spam wording from my channel", body: body.join("\n"), labels: [SPAM_LABEL, VIA_LABEL] };
}

const PROFILE_NAME_BAD = /[\\/:*?"<>|`]/;
const ASCII_TEXT = /^[\x20-\x7e\n\t]*$/;

export function parseProfile(body) {
  const from = sentFrom(body);
  if (from.error) return from;
  if (body.confirmed !== true) return { error: "the statement about the profile is not confirmed" };
  const name = oneLine(body.name);
  if (!name) return { error: "name is empty" };
  if (name.length > TICKET_LIMITS.profileName) return { error: "name is too long" };
  if (PROFILE_NAME_BAD.test(name)) return { error: "name holds a character a file name cannot" };
  const purpose = block(body.purpose);
  if (!purpose) return { error: "purpose is empty" };
  if (purpose.length > TICKET_LIMITS.purpose) return { error: "purpose is too long" };
  const profile = exact(body.profile).trim();
  if (profile.length > TICKET_LIMITS.profile) return { error: "profile is too long" };
  if (!braced(profile)) return { error: "profile is not a profile file" };
  // The window escapes every character outside ASCII, so nothing unseen rides in a profile.
  if (!ASCII_TEXT.test(profile)) return { error: "profile holds a character that is not escaped" };
  return { ...from, name, purpose, profile };
}

export function issueOfProfile(t) {
  const body = [
    sentNote(t.version), "",
    "### Profile name", "", fenced(t.name), "",
    "### What is it for?", "", fenced(t.purpose), "",
    "### Profile file", "", fencedAs("json", t.profile), "",
    "### Before you submit", "", ticked(STATEMENTS.profile), "",
  ];
  return { title: `Profile: ${t.name}`, body: body.join("\n"), labels: [PROFILE_LABEL, VIA_LABEL] };
}

// The file itself is not read here: the submissions workflow checks it text by text, as it checks a file dropped into the form.
export function parseLanguage(body) {
  const from = sentFrom(body);
  if (from.error) return from;
  if (body.confirmed !== true) return { error: "the statement about the translation is not confirmed" };
  const target = body.target === undefined || body.target === "window" ? "window" : body.target === "chat" ? "chat" : null;
  if (!target) return { error: "target is neither window nor chat" };
  const language = typeof body.language === "string" ? body.language : "";
  if (!LANGUAGE_RE.test(language)) return { error: "language is not a language code" };
  const languageName = oneLine(body.languageName);
  if (!LANGUAGE_NAME_RE.test(languageName)) return { error: "languageName is not a language's name" };
  // Nobody's GitHub name stands in for it here.
  const credit = oneLine(body.credit);
  if (!credit) return { error: "credit is empty" };
  if (credit.length > TICKET_LIMITS.credit) return { error: "credit is too long" };
  const file = typeof body.file === "string" ? body.file : "";
  if (file.length > TICKET_LIMITS.fileBytes) return { error: "file is too large" };
  if (!braced(file)) return { error: "file is not a language file" };
  return { ...from, target, language, languageName, credit, file };
}

// `fileUrl` is where the relay keeps the file for the workflow; nobody else can read it there.
export function issueOfLanguage(t, fileUrl) {
  const chat = t.target === "chat";
  const body = [
    sentNote(t.version), "",
    "### What does the file translate?", "", chat ? "Chat messages" : "The settings window", "",
    "### Language name", "", t.languageName, "",
    "### Language code", "", t.language, "",
    "### Credit (optional)", "", fenced(t.credit), "",
    "### Language file", "", fileUrl, "",
    "### Before you submit", "", ticked(STATEMENTS.language), "",
  ];
  return {
    title: `${chat ? "Chat language" : "Language"} (${t.language}): ${t.languageName}`,
    body: body.join("\n"),
    labels: [LANGUAGE_LABEL, VIA_LABEL],
  };
}

// Language files wait for the workflow only where it has a key to fetch them with.
export function filesConfigured(env) {
  return ticketsConfigured(env) && Boolean(env.UPLOAD_KEY && String(env.UPLOAD_KEY).trim());
}
