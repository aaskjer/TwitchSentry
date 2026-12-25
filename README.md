# TwitchSentry Bot List Relay

The Cloudflare Worker behind the public [`botlist`](https://github.com/aaskjer/TwitchSentry/tree/botlist) branch.
TwitchSentry installations report accounts they identified as bots here; every two minutes the Worker checks
new accounts with Twitch and writes the branch as one commit. Nothing in TwitchSentry itself holds a credential:
the GitHub and Twitch keys live only in this Worker's secrets.

## Endpoints

| Route | Who | What |
|---|---|---|
| `POST /v1/report` | installations | `{install, version, reports: [{category, id, login, reason}]}`, up to 50 |
| `POST /v1/retract` | installations | `{install, version, retract: [{id, category?}]}`: an action the streamer undid |
| `POST /v1/remove` | the removal workflow | `{names, issue, by, confirmed}` with `Authorization: Bearer <REMOVAL_KEY>`; written to the branch before it answers with `removed`, `cleared`, `waiting`, `already` and `unlisted` |
| `POST /v1/ticket` | settings windows | `{install, version, kind, area, title, detail, setup?, log?}`: a bug or an idea from somebody without a GitHub account, filed as an issue |
| `POST /v1/translation` | settings windows | `{install, version, target, language, languageName?, texts: [{english, current?, suggestion}], why?}`: translation fixes from somebody without a GitHub account, filed as a share ticket |
| `POST /v1/removal` | settings windows | `{install, version, names, why?}`: a request to take accounts off the bot list from somebody without a GitHub account, filed as a removal ticket |
| `POST /v1/spam` | settings windows | `{install, version, confirmed, entries, context?}`: spam wording, filed as a share ticket |
| `POST /v1/profile` | settings windows | `{install, version, confirmed, name, purpose, profile}`: a settings profile, filed as a share ticket |
| `POST /v1/language` | settings windows | the language file as the body, `X-Ticket: <URL-encoded JSON>` with `{install, version, confirmed, target, language, languageName, credit}`: kept here, and filed as a share ticket that names it |
| `GET /v1/upload/<id>?issue=<n>` | the submissions workflow | the language file ticket `n` came with, with `Authorization: Bearer <UPLOAD_KEY>` |
| `GET /v1/health` | anyone | version, last commit, counts, which secrets are set, the second witness's files and errors |

`category` is `spam`, `lurkbot` or `botwave`; `install` is a random version 4 UUID an installation keeps.

## Tickets without a GitHub account

The settings window can send every ticket here instead of opening GitHub: a bug, an idea, translation fixes, a bot
list removal, spam wording, a profile and a complete language file. The Worker files it as an issue, laid out like
GitHub's own forms so the workflows read it as they read those, and marked with the label `via relay`. It answers
`{ok, number, url}`.

- **Tickets have an account of their own.** The secret `TICKET_TOKEN` is a classic token (`public_repo`) of
  [TicketRelay](https://github.com/TicketRelay), an account that does nothing else and is a collaborator here, so
  its labels stay on the issue. The token that writes the bot list never files a ticket: without `TICKET_TOKEN` the
  route answers 503.

- **Nothing in a ticket is rendered.** Description, setup and log each travel in a code block whose fence is longer
  than any run of backticks inside, so no mention, link, image or heading in them is ever read as one. Control
  characters, zero-width characters and the marks that reorder text are taken out.
- `kind` is `bug` or `idea`. `area` is a name of letters and spaces, else it becomes `Not sure`. A title holds 250
  characters, a description 6000, a log 4000, a setup 3000; more is refused, nothing is cut here.
- **Ten tickets per installation and UTC day, twenty per hour for everybody.** A ticket carries `install`, the
  random id the installation also reports bots under. An installation names itself, so a network files twenty a
  day at most, whatever ids come from it. A ticket that cannot be read, one turned away for the hour and one
  GitHub did not take cost nobody a turn.
- Nothing of a ticket is stored in D1 but a language file while it waits, only the counters of the limits, under
  salted hashes of the network and of the installation. The installation's hash is made apart from the bot list's, so
  it matches nothing kept about reports, and the id never reaches the issue.
- **A translation** is filed as share-translation.yml lays its ticket out, labelled `share: translation` and
  `via relay`, its texts in one JSON block, so the submissions workflow takes it like any other: a pull request into
  the `submissions` branch, published only once the maintainer merges it. `target` is `window` or `chat`, `language`
  a language code; up to 100 texts of 2000 characters each, and an issue of 60000 at most. A text is kept exactly but
  for its line endings, because its English has to match the window's: one holding a control or zero-width character
  is refused, not cleaned. Translations count as tickets.
- **The share forms and the removal form** are filed the same way, each as its form lays its ticket out and with its
  form's label, so `community-submissions.yml` and `botlist-removal.yml` act on them as on a form filled in on
  GitHub. What somebody typed stands in a code block; what stands plain was checked letter by letter (Twitch names, a
  language code, a language's name). All of them count as tickets.
  - **A removal** names up to 50 Twitch accounts. The removal workflow asks `/v1/remove` with the ticket's author,
    which is the tickets' account for every one of these: all requests without a GitHub account share one requester's
    ten accounts a day, and the rest of a ticket waits for `botlist: confirmed`.
  - **Spam wording and a profile** need `confirmed: true`: the sender agreed in the window to the sentence the form
    has its sender tick, and the relay ticks that box. Entries are lines of `list: entry`, up to 200. A profile is
    the window's export as text, up to 50000 characters and in ASCII (the window writes every other character as its
    escape), with a name of 40 characters and a purpose of 1000.
  - **A complete language file** is far too long for an issue (65536 characters), so it waits in D1 and the ticket's
    *Language file* names `PUBLIC_URL/v1/upload/<id>`. The file is the request's body, up to 1000000 bytes of UTF-8,
    stored as it came and never parsed here; the submissions workflow checks it text by text. A credit is required,
    since no GitHub name stands in for it. Only the secret `UPLOAD_KEY` reads a file, and only with the number of the
    ticket it came with, so another ticket naming the same address gets nothing. A file is kept for 7 days, an
    installation sends three a day and the relay takes twenty a day in all. Without `UPLOAD_KEY` the route answers
    503 and `health` shows `configured.files` as false. The repository holds the same key as the Actions secret
    `RELAY_UPLOAD_KEY`.
- The variable `TICKETS_OFF = "1"` (dashboard, no deploy needed) switches the route off, as does taking the secret
  away; it then answers 503 and `health` shows `configured.tickets` as false.

## Rules

- **Independent means another network operator.** Each installation counts once per account, by the operator
  (the AS number Cloudflare names) of the network it first reported from, and only once the relay has known it for
  7 days (`installDays`). Reports from newer installations, and from requests no operator is known for, list an
  account and confirm nothing: together they are one reporter, and none beside an established one. Addresses,
  operators and install ids are stored only as salted hashes; the hourly limits count by network (IPv4 /24, IPv6 /48).
- **Twitch has to support a report.** `lurkbot` and `botwave` list an account only with an untouched profile (the
  default picture, no description) and a creation day that fits: a known bot day (`EVIDENCE.knownDays`, wherever on
  earth it was that day), at least 3 reported untouched accounts of the same UTC day, or for `botwave` an account at
  most 30 days old at its first report. `spam` is taken at the reporter's word: its reason is a chat message, and none
  reaches the relay. The facts come with the weekly check (table `facts`), and an account that no longer fits leaves
  with `why: dropped`.
- One report lists an account; installations ban from `banFrom` (2) reports; the `.txt` files hold only those.
- **The second witness.** A reported account on the matching group of
  [isdsdataarchive/twitch_ban_lists](https://github.com/isdsdataarchive/twitch_ban_lists) (`EXTERNAL_REPO`) counts one
  more report: spam, porn and seller lists for `spam`, the viewer bot list for `lurkbot`, follower bot and hate raid
  lists for `botwave` (`EXTERNAL_LISTS` in `src/rules.js`). Whitelisted, greylisted and unbanned accounts, and accounts
  removed on request, are never confirmed that way, and an external entry alone lists nobody. The repository's tree is
  read every 30 minutes through the GitHub API, then one changed file per pass.
- Partners, affiliates and staff (as Twitch reports them), well-known service bots and the maintainer's test account are never listed.
  Accounts are checked again weekly, so renames follow and deleted accounts leave.
- **A removal needs three reporters to undo.** A removed account returns only with three independent reporters.
  A requester takes 10 accounts a day off and all requesters together 50 (`removalsPerRequesterPerDay`,
  `removalsPerDay`), the first a ticket names; the rest is answered as `waiting` and its ticket stays open.
- **A maintainer's confirmation is final for the reporters.** The label `botlist: confirmed` on the ticket sends
  `confirmed: true`: everything the ticket names comes off, uncounted, and the installations that reported those
  accounts, before this removal or an earlier one, are never counted for them again.
- **A ban is lifted when what confirmed it is taken back.** An account that stood at `banFrom` and no longer does on
  any list, because a reporter took its report back or Twitch now protects it, is entered in `removed.json` with
  `why: retracted` or `why: protected`, and installations lift the bans they placed through the list. Reports that
  ran out, a deleted account and one Twitch's facts stopped supporting lift nothing.
- **Every removal moves `version`,** also one that changed no list: installations read `removed.json` only then.
  An account that was confirmed keeps its row for a year after (table `confirmed`), so a removal still finds it
  once its reports are gone.
- Reports expire after a year; `changes.json` keeps a week.
- Limits per hour: 120 requests and 3000 items per network, 2000 items per installation.
