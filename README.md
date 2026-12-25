# TwitchSentry Bot List

Twitch accounts that [TwitchSentry](https://github.com/aaskjer/TwitchSentry) installations identified as bots, in three lists:

| List | What put an account there |
|---|---|
| `spam.json` / `spam.txt` | Spam Scoring: a decisive hit (known spam domain, spam keyword, conversation scam, ...) or a bot wave of new accounts sharing one address or the same words |
| `lurkbots.json` / `lurkbots.txt` | Silent Bot Protection: a bot-shaped name created on a known bot day, or with others the same day |
| `botwaves.json` / `botwaves.txt` | Follow Wave Protection follow waves, Raid Protection spam swarms and Hate Raid Protection waves |

This branch is written automatically every few minutes and holds nothing else. Use it freely: the data is
dedicated to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

## Was an account listed by mistake?

[Request its removal](https://github.com/aaskjer/TwitchSentry/issues/new?template=botlist-removal.yml). It comes off the list as soon as the request is read, and every TwitchSentry
installation that banned it through this list lifts that ban. A request takes 10 accounts a day
off this way; what it names beyond that waits until a maintainer has read it. Once a maintainer confirmed a
removal, the installations that reported the account are not counted for it again.

## What a report has to show

A report is one installation's word, so the relay holds it against what Twitch itself says about the account:

- `lurkbots` and `botwaves` take only accounts whose profile was never touched (the default picture, no
  description), and only where the day Twitch made the account supports the report:
  a known bot day (2024-05-05), at least 3 reported accounts made the same day, or for `botwaves` an
  account at most 30 days old when it was first reported. An account that no longer fits leaves the list.
  `spam` has no such test: its reason is a chat message, and no message ever reaches the relay.
- Reporters are told apart by their network operator, not by their address, and an installation counts as a
  reporter of its own once the relay has known it for 7 days. Until then its report lists an account and
  confirms nothing, however many installations say the same.

## Reading the lists

- `*.txt`: one login per line, only accounts at least **2 independent sources** reported (each a channel, or the second witness below).
  This is the list to import into a ban tool.
- `*.json`: every listed account, with `reports` (independent sources), `first`/`last` report day
  and `reasons`. One report is enough to appear here; TwitchSentry only bans from `banFrom` reports.
  Twitch ids are stable, logins are refreshed when an account renames.
- `index.json`: the current `version` and counts. Poll this file; the others only change with it.
  GitHub serves raw files with a five-minute cache, so polling faster gains nothing.
- `changes.json`: every change since version `since`, oldest first (`add`, `update`, `remove` with
  `why`: `removed` on request, `gone` from Twitch, `protected`, `dropped` when its reports were
  retracted or expired, or Twitch no longer supports them). A reader at `since` or later can catch up from this file alone.
- `removed.json`: ids whose bans are to be lifted, from the last 365 days: accounts removed on request,
  and with a `why` accounts that were confirmed and no longer are, because a reporter took its report back
  (`retracted`) or Twitch now protects the account (`protected`). Every new entry comes with a new `version`.

Partners, affiliates, Twitch staff, well-known service bots and the maintainer's test account are never
listed. Neither the reporting channels nor any chat message are published.

## The second witness

An account TwitchSentry reported counts one more independent channel when it is also on the matching list of
[isdsdataarchive/twitch_ban_lists](https://github.com/isdsdataarchive/twitch_ban_lists), and then carries the reason `external_list`. Those lists
never put an account here by themselves: every account on this branch was found by TwitchSentry.

| List here | Confirmed by |
|---|---|
| `spam` | `spam_bot_list.txt`, `porn_bot_acc_list.txt`, `seller_advertising_list.txt` |
| `lurkbots` | `viewer_bot_list.txt` |
| `botwaves` | `follower_bot_list.txt`, `hate_troll_list_0_g.txt`, `hate_troll_list_h_m.txt`, `hate_troll_list_n_z.txt` |

An account on `whitelisted_bots.txt`, `greylisted_bots.txt` or `unban_list` is never confirmed that way, nor is one removed on request.
