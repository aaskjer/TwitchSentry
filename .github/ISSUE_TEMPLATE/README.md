# Issue templates

These are **issue forms** (`.yml`), not the older Markdown templates. Keep it that way: a
`bug_report.md` or `feature_request.md` beside them would show up as a second choice for the same thing.

## The dropdown has to match the settings window

`Which part is it about?` lists exactly what `IssueAreas` in `TwitchSentry-GUI.cs` lists, in the same
order. `tools/check-compile.ps1` fails if the two ever drift, because a reporter coming from the
window and one coming from here have to be able to pick the same answer.

## Labels

`bug` and `enhancement` come from the forms themselves, for everybody. The area is the answer to the
dropdown, which a form cannot turn into a label: `.github/workflows/ticket-labels.yml` does, through
`.github/scripts/ticket_labels.py`. Its `AREAS` is the window's list, held level by
`tools/check-compile.ps1`, and a label the repository lacks is created on the way:

- `message-filter` - Message Filter
- `spam` - Spam Scoring and Learner
- `raid-protection` - Raid Protection
- `hate-raid-protection` - Hate Raid Protection
- `follow-wave-protection` - Follow Wave Protection
- `silent-bot-protection` - Silent Bot Protection
- `word-filter` - Word Filter
- `bot-list` - Shared Bot List
- `links` - Link Filter and Check Link
- `automod` - AutoMod
- `twitch-warn` - Twitch Warn
- `permit` - Permit
- `voting` - Voting
- `chat-commands` - Chat Commands
- `offline-protection` - Offline Protection
- `user-history` - User History
- `deck` - Deck Buttons and OBS Dock
- `notifications` - Notifications
- `settings-window` - The settings window

`Not sure` gets no area label. An edit moves the label only when the answer changed, so one set or
taken off by hand stays as it is. The other workflows route on `share: spam list`, `share: profile`,
`share: translation`, `share: language` and `botlist: removal`, which the forms apply themselves; without
them a submission or a removal request is never picked up, and `ticket_labels.py` leaves those tickets alone.

`botlist: confirmed` is the one label set by hand: on a removal ticket that stayed open because it names more
accounts than a requester takes off in a day. Setting it takes everything the ticket names off the list, and only
then are the channels that reported those accounts not counted for them again.

## Do not switch blank issues off yet

The settings window opens the forms (`/issues/new?template=bug_report.yml&area=…&what-happened=…&setup=…`).
Installs up to v4.1.0-beta.3 open `/issues/new?title=…&body=…&labels=…` instead; with blank issues off,
GitHub redirects that to the chooser and throws all of it away, so `config.yml` keeps
`blank_issues_enabled: true` while such installs are around. Their tickets start with an `**Area:**` line,
from which `ticket_labels.py` sets both the area and `bug` or `enhancement`.

## The share forms

`share-spam-list.yml`, `share-profile.yml`, `share-translation.yml` and `share-language.yml` are not
tickets about TwitchSentry. `.github/workflows/community-submissions.yml` turns a spam, translation or
language ticket into a pull request into the `submissions` branch, and commits a profile straight to the
`profiles` branch; the README on each branch says what happens after that. Neither branch shares history
with `main`. They have no *Which part is it about?* dropdown, so `tools/check-compile.ps1` only holds the
forms that ask it (`id: area`) to the window's list.

- **Their labels are what the workflow routes on:** `share: spam list`, `share: profile`,
  `share: translation`, `share: language`. A form applies its own labels for everybody. The `labels=`
  query parameter does not: GitHub ignores it for anyone without permission to label issues, which is
  why the ticket window opens the forms and the area label is set by a workflow.
- **The field labels are what the script reads.** Rename one and `.github/scripts/test_submission.py`
  fails until `FIELDS` in `submission.py` says the same.
- **A translation or language ticket names its language by code.** The window prefills the title
  (`Language (nl): Nederlands`), and `submission.py` adds the code to a title typed without it. On the
  `submissions` branch a complete file is `languages/<code>.json` (chat messages: `languages/chat/<code>.json`),
  a single fix `translations/<code>/<ticket>.json`. Publishing an accepted one into `Language/` on `main` is a
  pull request of its own, which mentions the tickets it carries; installs get it once the language files are
  published to `feed`.
- **`share-language.yml`'s file field expects a dropped file, not pasted text.** A full language file is
  well past the ~64KB an issue body can hold; `submission.py` reads the attachment link GitHub leaves
  behind instead of the field's text. Pasting the JSON directly still works for a small test file, but
  is not what the form asks for.
