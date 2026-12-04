// Tickets from the settings window for whoever has no GitHub account. Pure rules: no I/O, so the tests run them directly.
// Everything in a ticket is untrusted and public once filed, so none of it is ever rendered: it travels in code blocks.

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
// Control characters, zero-width characters and the marks that reorder text: none of them belongs in a ticket.
const UNSEEN = new RegExp("[" + [[0x00, 0x08], [0x0b, 0x1f], [0x7f, 0x9f], [0xad, 0xad], [0x200b, 0x200f], [0x2028, 0x202e], [0x2060, 0x2069], [0xfeff, 0xfeff]]
  .map(range => range.map(code => "\\u" + code.toString(16).padStart(4, "0")).join("-")).join("") + "]", "g");

function block(value) {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n?/g, "\n").replace(UNSEEN, "").split("\n").map(line => line.trimEnd()).join("\n")
    .replace(/\n{4,}/g, "\n\n\n").replace(/^\n+|\n+$/g, "");
}

function oneLine(value) {
  return block(value).replace(/\s+/g, " ").trim();
}

export function parseTicket(body) {
  if (body === null || typeof body !== "object" || Array.isArray(body)) return { error: "body is not a JSON object" };
  const version = typeof body.version === "string" ? body.version : "";
  if (!VERSION_RE.test(version)) return { error: "version is not a TwitchSentry release tag" };
  // The installation's random id counts its tickets of the day and never reaches the issue.
  const install = typeof body.install === "string" ? body.install.toLowerCase() : "";
  if (!INSTALL_RE.test(install)) return { error: "install is not a version 4 UUID" };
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
