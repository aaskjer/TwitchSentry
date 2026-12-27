<p align="center">
  <img src="https://github.com/aaskjer/TwitchSentry/blob/main/Utilities/Assets/TwitchSentry-Favicon.png?raw=true" alt="TwitchSentry" width="180" height="200">
</p>

<h1 align="center">TwitchSentry</h1>

<p align="center">
  <b>Your smart chat bodyguard. Built for Streamer.bot.</b><br>
  Removes scams, spam and bot waves from your Twitch chat and tells you what each message said, who sent it and why it was removed.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/platform-Twitch-6441a5" alt="Platform: Twitch">
  <img src="https://img.shields.io/badge/tool-streamer.bot-0b73ff" alt="Streamer.bot">
  <a href="https://opensource.org/licenses/MIT"><img src="https://img.shields.io/badge/License-MIT-yellow" alt="License: MIT"></a>
  <a href="https://creativecommons.org/publicdomain/zero/1.0/"><img src="https://img.shields.io/badge/data-CC0_1.0-lightgrey?logo=creativecommons" alt="Data: CC0 1.0"></a>
  <br>
  <img src="https://img.shields.io/github/v/release/aaskjer/TwitchSentry?label=stable" alt="Latest stable release">
  <img src="https://img.shields.io/github/v/release/aaskjer/TwitchSentry?include_prereleases&filter=*-beta*&label=pre-release" alt="Latest pre-release">
  <img src="https://img.shields.io/github/downloads/aaskjer/TwitchSentry/total" alt="Downloads">
  <img src="https://img.shields.io/github/stars/aaskjer/TwitchSentry" alt="Stars">
</p>

<p align="center">
  <a href="https://github.com/aaskjer/TwitchSentry/releases"><b>Download</b></a> &nbsp;·&nbsp;
  <a href="Docs/Manual.md"><b>Manual</b></a> &nbsp;·&nbsp;
  <a href="FAQ.md"><b>FAQ</b></a> &nbsp;·&nbsp;
  <a href="Docs/Comparison.md"><b>Comparison</b></a> &nbsp;·&nbsp;
  <a href="Docs/CHANGELOG.md"><b>Changelog</b></a> &nbsp;·&nbsp;
  <a href="https://github.com/aaskjer/TwitchSentry/blob/main/Utilities/Import-String.md"><b>Import String</b></a>
</p>

<p align="center">
  <img src="Utilities/preview/TwitchSentry-preview.gif" alt="TwitchSentry at work: a scam advert, a link from a stranger, a flooder, a raid's bot swarm and a wave of fake followers" width="880">
</p>

---

## 📖 Overview

Fake gift links, sketchy URLs, copy-paste scams: TwitchSentry removes them from your Twitch chat and logs
every decision. It runs entirely inside Streamer.bot on Windows, with nothing to pay for and no extra .dll file.

## ✨ Highlights

- 🕵️ **Spam that reads like an advert.** [Spam Scoring](Docs/Manual.md#spam-scoring) looks for the parts of an
  advert — somewhere to go, something on offer, a way to redeem it, the @handle a bot signs with, wording
  already seen in spam — and acts when enough of them fit together, or on a whole wave of new accounts sharing
  one address or the same words. The [Link Filter](Docs/Manual.md#link-filter) blocks links from viewers you have not trusted.
  Both are always on.
- 💬 **How people chat, not just what.** The [Message Filter](Docs/Manual.md#message-filter) watches account age,
  ALL CAPS, emote spam, flooding, repeats and code injection, and optionally repeated words, symbol spam, mass
  mentions, walls of text, ASCII art and Zalgo text. The
  [Word Filter](Docs/Manual.md#word-filter) finds your terms through their disguises and stays in
  step with Twitch's Blocked Terms.
- 🌊 **Protection against waves.** [Raid Protection](Docs/Manual.md#raid-protection) arms itself after an incoming
  raid and watches for accounts posting the same line. [Hate Raid Protection](Docs/Manual.md#hate-raid-protection)
  locks chat down and lifts the lock again. [Follow Wave Protection](Docs/Manual.md#follow-wave-protection) judges
  every account in a burst of follows, and [Silent Bot Protection](Docs/Manual.md#silent-bot-protection) catches silent
  accounts from known bot waves. Its [Viewbot Alarm](Docs/Manual.md#viewbot-alarm) tells you when the viewer count
  jumps without anybody new in chat.
- 🧠 **Learns from your channel and others.** The [Shared Bot List](Docs/Manual.md#shared-bot-list) bans accounts
  other TwitchSentry channels identified as bots. The [Spam Learner](Docs/Manual.md#spam-learner) mines removed
  messages for the sites adverts send people to and for their wording, and proposes them for review. New spam
  wording and detection patterns arrive through the [spam feed](Docs/Manual.md#known-patterns) every ten minutes.
- 🤖 **Clears the AutoMod queue.** TwitchSentry answers the messages Twitch's [AutoMod](Docs/Manual.md#automod)
  holds back and denies the held links and Blocked Terms your rules would remove. Allowed links, permits, exempt
  viewers and terms no entry matches wait for your moderators on purpose: TwitchSentry never approves a held
  link or term. It also catches what AutoMod has nothing to say about:
  raid swarms, follow-bot waves and sales pitches that only show up in the fifth message.
- ⚠️ **Escalation and exceptions.** [Twitch Warn](Docs/Manual.md#twitch-warn) escalates from warnings to a timeout,
  ban or restriction. [Permit](Docs/Manual.md#permit) grants a time-limited link exception, and
  [Check Link](Docs/Manual.md#check-link) scans URLs with VirusTotal and IPQualityScore.
  [Voting](Docs/Manual.md#voting) lets chat vote someone out, never anyone above VIP.
- ↩️ **Undo for every module.** `!tsundo` takes back the last action, whichever module took it. Action, spam,
  clean-chat and status logs show what happened and why, and the [User History](Docs/Manual.md#user-history) keeps
  what was done to each viewer, by TwitchSentry and by your moderators.
- 🎛️ **Control from anywhere.** [Profiles](Docs/Manual.md#profiles) set how strict everything is in one choice, and
  [test mode](Docs/Manual.md#test-mode) tries your settings out without punishing anyone. [Deck Buttons](Docs/Manual.md#deck-buttons)
  on a Stream Deck, a Streamer.bot Deck or the OBS dock switch profiles and modules. [Custom triggers](Docs/Manual.md#custom-triggers)
  start your own Streamer.bot actions when TwitchSentry bans, arms a protection or switches a module. [Notifications](Docs/Manual.md#notifications) go to Discord, Stoat or
  GameVox webhooks, ntfy or Windows, with a summary when the stream ends. [Offline Protection](Docs/Manual.md#offline-protection)
  sets chat modes when the stream ends. *Work in Progress*
- 🌍 **Five languages.** The window and the chat messages come in English, German, Spanish, French and
  Brazilian Portuguese, with community translations on top. Messages can use the pronouns viewers set on
  pronouns.alejo.io.

---

## Credits

- **Author:** [aaskjer on Twitch](https://twitch.tv/aaskjer) · [aaskjer.github.io](https://aaskjer.github.io/)
- **Built for:** [Streamer.bot](https://streamer.bot) by [nate1280](https://www.patreon.com/c/nate1280/home)
- **Data & services:**
  - [stop-words](https://github.com/Alir3z4/stop-words) by Alir3z4 ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)): ordinary words the Spam Learner leaves alone
  - [Unicode confusables](https://www.unicode.org/reports/tr39/) (© Unicode, Inc., [Unicode License V3](https://www.unicode.org/license.txt)) and [YayText](https://yaytext.com): the lookalike-letter table that reads fancy-font spam as plain letters
  - [IANA](https://www.iana.org/domains/root/db): the top-level domains the link checks recognise
  - [Stop The Bots](https://transparent-aluminium.net): the spam domains and keywords TwitchSentry ships with
  - [isdsdataarchive/twitch_ban_lists](https://github.com/isdsdataarchive/twitch_ban_lists): the known hate raid accounts Hate Raid Protection checks, and a second source for the Shared Bot List
  - [pronouns.alejo.io](https://pronouns.alejo.io) by Alejo: viewer pronouns, looked up through Streamer.bot
  - [Reward checker](https://ayrtonalexis.com/reward_checker/reward_check.html) by ayrtonalexis: finds a Channel Points reward's ID for Permit
- **Community:** [TwitchSentry on the Streamer.bot Discord](https://discord.com/channels/834650675224248362/1512133095246270616)
- **Thanks:** [enNemMesS](https://extensions.streamer.bot/u/ennemmess/summary) · [Stoshy89](https://www.twitch.tv/stoshy89) (Tester) · [DutchyRay](https://www.twitch.tv/dutchyray) (Dutch Translation) · YOU ♡
