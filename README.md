# Submissions

Spam wording, translation fixes and complete language files streamers shared from TwitchSentry. Nothing in this branch reaches an installation by itself.

| Folder | Shared through | Where it goes from here |
|---|---|---|
| `spam/` | ☰ → *Share With Others...*, spam wording from your lists | Weighed against what other streamers sent. What holds up is published in the [spam feed](https://github.com/aaskjer/TwitchSentry/blob/main/Feed/README.md), which every installation picks up within about a quarter of an hour. |
| `translations/<code>/` | ☰ → *Change Language*, *Improve This Translation...* | One file per ticket, a folder per language, one or more texts in it. Published as soon as it is accepted. |
| `languages/<code>.json`, `languages/chat/<code>.json` | ☰ → *Share With Others...*, a complete translation file | One file per language, the newest accepted one. A community language is published as soon as it is accepted; one the project translates itself waits for the maintainer to go through what it changes. |

**Published** means: the share workflow puts the accepted text into the language files on the [`feed` branch](https://github.com/aaskjer/TwitchSentry/tree/feed), which every installation reads, and says so on the ticket. Language/applied.json there lists every ticket it published.

**How a file gets here:** the share form fills a ticket in, the ticket becomes a pull request into this branch, and merging it takes the submission up and closes the ticket. Editing the ticket updates its pull request; a ticket with a mistake in it is answered with what to correct instead. A pull request that is closed instead takes nothing up.

**One pull request per wording:** a translation ticket that asks for what another one proposes already, in the same words, is counted in that one's pull request instead of opening its own. The file names every ticket and account behind it under `voices`, so who asked for what stays on record. Merging the pull request closes all of them, and closing it turns all of them down.

**Taken up without a merge:** one thing only, a translation fix that more than 10 different accounts ask for in the same words. Tickets sent without a GitHub account count as one account together.

**Examples:** a file that opens with an `__example` field is test data from trying the share forms out, kept as an example. It is not a submission, and nothing takes it up.

**What was checked:** for spam wording, that every entry is one an installation would accept, and that TwitchSentry does not already carry it. For a translation, that the language exists, that each text keeps the placeholders and line breaks of its English, and whether the English text is one the settings window really shows. For a complete language file, that it parses and carries enough text to be one - not whether the wording is any good. Whether wording deserves to reach every channel is the judgement the merge stands for - that is the whole point of the wait.

**Profiles are not collected here.** A profile changes nothing about TwitchSentry, so nobody has to take it up: it goes straight to the [`profiles` branch](https://github.com/aaskjer/TwitchSentry/tree/profiles).

This branch has no history in common with `main`, and this page is written by the share workflow.
