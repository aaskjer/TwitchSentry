# ❓ TwitchSentry — FAQ

---

## ⚙️ General

**Q: The settings window won't open or shows an error.**

If Streamer.bot's log says *Unable to locate reference* for a TwitchSentry action, import the current release again: its references work wherever Streamer.bot is installed. An older import can be mended by hand: open every `NO TOUCHY!` group, open `Execute Code`, click `Find Refs`, then `OK`.

If one of TwitchSentry's own files (`configs.json`, `messages.json`, `spam.json`) can't be read, the window names it before it opens and offers three ways on: restore it from a backup, fix it by hand, or start on the defaults (the damaged file is kept as `.bak`).

If the window opens, the **Status Log** page under Results usually names the problem. Still stuck? [Open an issue](https://github.com/aaskjer/TwitchSentry/issues).

---

**Q: I saved settings but nothing changed.**

Make sure Streamer.bot does **not** run as administrator, and not from inside a .zip or a cloud-synced folder. If it keeps happening, [report it](https://github.com/aaskjer/TwitchSentry/issues).

---

**Q: How do I reset to defaults?**

☰ → **Reset Everything** rewrites `configs.json` and `messages.json` with the defaults, after asking. **Reset current page** only resets the page you are on, and nothing is written until you press **Save**.

---

**Q: How do I try my settings without punishing anyone?**

☰ → **Test Mode**. Nothing is deleted, timed out or banned and no chat mode is switched on; every module posts what it *would* have done instead. It switches itself off after **Test Duration** under ☰ → **Options...** → *Test Mode* (5 minutes by default), counted down in the notice strip.

---

**Q: What is Expert Mode?**

Message Filter, Raid Protection, Follow Wave Protection, Spam Scoring and the Spam Learner each start with a **sensitivity slider** that sets the numbers behind it. ☰ → **Expert Mode** shows those numbers on every page for tuning by hand, plus a *Custom* step on the slider that keeps your own values, and the rarely needed rows of the Spam Learner, Check Link, Hate Raid Protection and Silent Bot Protection. Switching it on changes no setting. Without it, the note under a page's last card says how many rows it hides and how many of them hold an unsaved change, and a click on the note shows them on that page only, still shown the next time the window opens.

---

**Q: Can I get rid of a notice at the top of the window?**

Its **✕** hides it for good. ☰ → **Options...** → *Notices* lists every hidden notice: **Show Again** brings one back, **Show All Again** all of them.

---

**Q: Where is the longer explanation of a setting?**

The **?** in a card's corner opens the **Manual** page (under Help) at that card's section, and **← Back to …** takes you back. The Manual's **Terms** tab explains the words the window uses, each with a link to where it is, and its **Deck Buttons** tab lists every deck argument with its values. Installing and where the files live are in the [online Manual](Docs/Manual.md).

---

## 🧭 Commands

A moderator's command is never scanned as ordinary chat, because moderators are exempt from the filters; for a viewer's, see *Can a command be flagged as a violation?* under Message Filter. **Allow Chat Commands** and **Allow Whisper Commands** on General Settings decide where the list commands (`!wladd` to `!bwlist`) are accepted. `!tsundo` in chat works even with **Allow Chat Commands** off.

| Command | Who | What it does |
|---|---|---|
| `!tsundo` | Moderators | Takes back TwitchSentry's last timeout, ban, restriction, monitoring or block, whichever module did it, or its last batch: a whole nuke, a wave, a Silent Bot round, up to 40 accounts of a lockdown |
| `!tsundo @user` | Moderators | Takes back the last one for that viewer |
| `!permit @user [seconds]` | Moderators | Grants a temporary link permit |
| `!endpermit [@user]` | Moderators | Ends that viewer's permit, or all of them |
| `!permitme` | Anyone | Asks for a link permit, while **Accept !permitme** is on |
| `!checklink <url>` | Anyone | Scans a link with Check Link |
| `!vote @user` | Anyone | Starts or joins a vote-kick |
| `!endvote` | Moderators | Ends the running vote early |
| `!wladd` / `!wlremove` / `!wllist` | Moderators | Whitelisted Domains on the Link Filter page |
| `!amadd` / `!amremove` / `!amlist` | Moderators | AutoMod Whitelist |
| `!euadd` / `!euremove` / `!eulist` | Moderators | Excluded Users |
| `!egadd` / `!egremove` / `!eglist` | Moderators | Excluded Groups |
| `!veuadd` / `!veuremove` / `!veulist` | Moderators | Vote-Excluded Users |
| `!vegadd` / `!vegremove` / `!veglist` | Moderators | Vote-Excluded Groups |
| `!kwadd` / `!kwremove` / `!kwlist` | Moderators | Keywords on Known Patterns |
| `!tldadd` / `!tldremove` / `!tldlist` | Moderators | Domain endings on Known Patterns |
| `!bwadd <word> [2h] [twitch] [delete\|timeout\|ban]` / `!bwremove` / `!bwlist` | Moderators | Blocked Words on the Word Filter tab of Twitch Integration; `!bwlist` says only how many there are, unless whispered |
| `!nuke <phrase> [seconds back]` | Moderators | Removes every message with that phrase from the last minute of chat, or as far back as given, by default with a timeout for each sender |
| `!hateraid [on\|off]` | Moderators | Starts or lifts a Hate Raid Protection lockdown; without on or off it toggles |
| `!antiraid [on\|off]` | Moderators | Arms or disarms Raid Protection as an incoming raid does; without on or off it toggles |
| `!followwave [on\|off]` | Moderators | Arms or disarms Follow Wave Protection as a follow wave does; without on or off it toggles |

---

**Q: How far back does `!tsundo` reach?**

The last 25 actions from the last 12 hours. If Twitch refuses the undo, the entry stays so you can try again. A deck button can do the same (`tsUndo`).

---

## 🎛️ Deck Buttons

**Q: Can I switch things from a Stream Deck or a Streamer.bot Deck?**

Yes. A key runs the **`[TS] - Deck`** action with an argument: `tsPanic` (the panic button: Under Attack and Raid Protection armed, and everything back as it was on the next press), `tsProfile` (switch profile), `tsModule` (module on/off), `tsNotify` (a Notifications tab on/off), `tsExempt` (Followers/Subscribers/VIPs), `tsAllow` (an Always Allowed switch), `tsAutoMod` and `tsSilentBot` (what those modules do), `tsTestMode`, `tsRaid`, `tsFollowWave` and `tsHateRaid` (arm or lock down now), `tsUndo` and `tsForget`, and `tsPermit`, `tsPermitDeny`, `tsPermitRevoke` and `tsPermitForget` for permits. One key can carry several. Every argument with the values it takes is on the **Deck Buttons** tab of the Manual page in the settings window; setup and examples: [Manual → Deck buttons](Docs/Manual.md#deck-buttons).

---

**Q: Does the settings window notice a key press?**

Yes. Within a couple of seconds its notice strip says so and offers **Reload**. Saving without reloading keeps what the key changed.

---

**Q: Can a key show whether a module is on?**

Yes: with `tsTitle = auto` it shows the name and **On** or **Off** after every press, or words of your own with placeholders such as `{state:LIVE|OFF}`. `tsColor = auto` colours it too, and an *Action Switch* key always shows the side that is true. Details: [Manual → A key that shows what it switched](Docs/Manual.md#a-key-that-shows-what-it-switched).

---

**Q: Can I use the buttons inside OBS?**

Yes. ☰ → **Options...** → *OBS Dock* → **Set Up OBS Dock** writes a dock page and puts its address on the clipboard; in OBS paste it under **Docks → Custom Browser Docks**, with *TwitchSentry* as the name. OBS takes a dock only from that menu, so TwitchSentry cannot add it for you. It needs Streamer.bot's **WebSocket Server** (Servers/Clients) running. At the top it shows which chat modes are on and who holds them, with **Lift All**, and what happened today; below, five tabs: **Buttons** (the panic button and up to 24 buttons you set up yourself with ✎: Test Mode, Undo, a profile, a chat mode, a module's switch or one of its functions, a Notifications tab, an exemption or an Always Allowed switch), **Chat** (Twitch's chat modes, Clear Chat and a nuke), **Viewer** (a viewer looked up in the User History, with timeout, ban, permit and trust buttons), **Log** (what TwitchSentry and the moderators did, with Undo, and the permits) and **Settings** (every switch). Details: [Manual → The OBS dock](Docs/Manual.md#the-obs-dock).

---

## ⚖️ Profiles

**Q: What is the difference between a profile and a backup?**

A backup (**Backup & Restore**, under Help) holds your settings, chat replies, learned spam data, the User History and language files, and if you tick them, logs and cache. A profile (☰ → **Profiles...**) is only the policy, how strict this channel is: 385 of the 594 settings in `configs.json` travel in a profile, while your webhooks, API keys, whitelist, every list naming people and install-specific settings stay out. That is why a profile can be shared and a backup can't.

---

**Q: I picked Under Attack. How do I get back?**

☰ → **Profiles...** → **Balanced**. All built-in profiles name the same settings, so Balanced undoes everything Under Attack turned on. Settings no built-in profile mentions keep your value.

---

**Q: What does *(modified)* in the title bar mean?**

The settings the current profile names no longer match it. A **built-in profile** names 34 settings (four of the five sensitivity sliders, all but the Spam Learner's, the 23 dials behind them and seven switches), so only those count. A **saved profile** names all 389, so almost any change counts.

---

**Q: Can I keep my own profiles?**

Yes: **Save Current Settings** in the Profiles dialog writes them to `TwitchSentry/Settings/Profiles` under a name you choose (the five built-in names are reserved). **✎** renames one, file and all, **↺** overwrites it with what you are running now, and a file dropped into that folder shows up in the list. Nothing in the window deletes a profile file. Each profile shows *would change N settings* with every change listed before you pick it.

---

**Q: I imported someone's profile and my whitelist didn't change. Broken?**

No. A profile carries how strict to be, never who is exempt. Your whitelist, excluded and trusted users, Trusted Raiders, AutoMod allow list, Word Filter list and the Spam Learner's ignored terms stay yours.

---

**Q: Is it safe to share a profile publicly?**

Yes. No webhook URL or API key is ever written into one, and the same filter runs on import, so a hand-edited file can't put a webhook into your settings either. Settings your version doesn't know are ignored, and a file that isn't a profile is refused. ☰ → **Share With Others...** shares a profile through GitHub so others can import it.

---

## 💬 Message Filter

**Q: What does it check?**

*How* someone chats: account age, caps, repeated characters and words, emote spam, flooding or repeated messages, symbol spam, long messages, mass mentions, ASCII art, Zalgo text and code injection. Each check has its own switch; untick all of them to switch the filter off. A list of words you do not want in chat is the [Word Filter](Docs/Manual.md#word-filter)'s job.

People shout and spam emotes when something good happens, so someone with at least *Known After* (15) messages here needs two signals on the same message; anyone with fewer can be acted on for one. A young account only makes the other signals weigh more, and regulars need more against them than strangers. **Require Two Signals** and **Act On Account Age Alone** under Expert Tuning change that balance; with the latter on, a young account can be acted on by itself from the *Strict* step of the slider up.

---

**Q: Can it remove ASCII art?**

Yes, with **ASCII Art Check** on (it is off by default): pictures drawn out of Braille dots (⣿⠄) or block and box characters (█▀═), whether a raid, a bot wave or an ordinary viewer pastes them. A message with at least **Min. Art Characters** of them (20, in Expert mode) is acted on as **Action On Violation** on General Settings says. It is a rule rather than a score, so **Require Two Signals** and the regular's discount do not apply and regulars are caught too. Exempted viewers and anyone with a permit are not. It sits in the **Flood** card and only works while the Flood check is on, because pictures are mostly spammed.

---

**Q: Can someone run harmful code through chat?**

Not through Twitch: it only ever shows a message. A chat overlay, a TTS voice or a Streamer.bot action that hands `%rawInput%` on to a program, a file path or a web page can run it, though. **Code Injection Check** (on by default) acts on the usual shapes of that: HTML and script tags, TTS tags, shell and PowerShell commands, Log4Shell's `${jndi:…}`, SQL, and paths like `../../` or `\\server\share`. Such a message is usually sent once rather than spammed, so it is scored like caps or emotes: with **Require Two Signals** on, a newcomer can be acted on for it alone and a regular needs more. It does not make a weak overlay or action safe, which only escaping the text there can, and in a chat that talks about programming it also catches ordinary code. Links to malware are Check Link's job.

---

**Q: Can a command be flagged as a violation?**

A moderator's or the broadcaster's never: they are exempt from every filter. A viewer's `!checklink <link>` is left to Check Link while Check Link is on, as long as everything after the command is exactly one valid link, and a malicious or suspicious result removes it. With anything else after it, TwitchSentry answers that the message holds more than a link, scans nothing, and every filter checks the message as usual. Any other message is checked whatever word it starts with, so a command in front of a link is not a way past the filters.

---

**Q: What are chat modes?**

A chat-wide safety net on the Message Filter's **Chat Modes** tab: when the Message Filter acts on enough *different* viewers in a short time, a Twitch chat mode (slow, follower-only, emote-only or sub-only) is switched on and lifted again once things calm down. The mode depends on the kind of wave, and the **What Happens** table shows the order for the boxes you have ticked. It is off by default (**Switch Chat Modes On Automatically**), and emote-only and sub-only are opt-in.

---

## 🚫 Spam Scoring

**Q: What does it catch?**

Keywords, custom patterns, disguised links (`twitch. tv`), lookalike characters, @mentions of accounts that don't exist, and voucher codes. None of them is a verdict alone: a message has to look like an **advert**, with at least two parts out of somewhere to go (Destination), something for sale (Offer), a way to redeem it (Instrument), a bot's random `@handle` (Tag) and wording seen in spam before (Signature). The sensitivity slider shifts that balance; **Require Two Parts** is a separate decision and keeps its own switch. On top of that, a **bot wave** (several brand-new chatters naming the same address) and a **text wave** (accounts that are not regulars posting the same words) are acted on as a whole.

---

**Q: Can spam hide behind fancy fonts?**

No. Before any list is read, letters from other alphabets that only look Latin are read back as the letters they show: Cherokee (`ᏙᏆᎬᎳᎬᎡᏚ`), Lisu, Greek, Cyrillic, Canadian syllabics, small capitals, boxed and circled letters (`🅰`, `ⓐ`), letters with strokes or stacked accents, and invisible padding. That holds for Spam Scoring, the Spam Learner, Raid Protection, Hate Raid Protection and the Word Filter's *Catch Disguised Words*. Disguised letters that reveal wording from your lists count as deliberate evasion; harmless words in such a font stay harmless. A Telegram bot named next to "tg" or "telegram" in a message selling viewers or followers counts as a hand-off, like "add me on Discord".

---

**Q: What is the conversation scam?**

The "sales chat": friendly questions, then "your channel looks empty", then a suggestion (logo, overlay, VTuber model), then the pitch ("I work with streamers..."). No single message is spam, so TwitchSentry tracks the four stages per account over 45 minutes. Three in order, with the pitch last, closes it; regulars need all four. Its own action: **Report Only**, **Timeout** (a day by default) or **Ban**.

---

**Q: Where do the block lists come from, and do they update?**

From the Spam Learner, the public Stop The Bots list, and the **spam feed**: with **Receive New Entries** on (Known Patterns tab of the Spam Learner), new entries arrive within about a quarter of an hour, each file checked against its published SHA256 first. Each arrives once, so an entry you delete stays deleted, and the feed never touches your custom or voucher patterns. New detection patterns from the feed watch for a day before they count, and never act on their own. **Share With Other Streamers...** on the same card offers your own entries for everyone.

---

**Q: Can I add my own patterns?**

Yes, on the Spam Learner's **Known Patterns** tab: keywords, strong keywords, domains, TLDs, custom patterns and voucher patterns.

---

## 🧠 Spam Learner

**Q: What does it do?**

It studies the messages that were removed, and with **Learn From Moderators** on also those a moderator deleted by hand when they name a web address, and suggests the sites adverts send people to and their wording. Suggestions wait on the **Suggestions** tab until you approve them. A spam site that has proven itself is added on its own while **Auto Promote Trusted Rules** is on; a phrase always waits for you.

---

**Q: It suggested a normal word like "google". Why?**

Only content violations feed it (keywords, patterns, links), never behaviour like caps or flooding. **Ignore Terms**, your channel and bot names, a clean-chat comparison and a brand denylist filter most mistakes. Reject the rest and add it to **Ignore Terms**.

---

**Q: Probation vs. trusted?**

New suggestions start on probation and become trusted after **Probation Runs Required** learner runs. Only a trusted spam site can be auto-promoted; a phrase always waits for your approval.

---

**Q: How do I clear bad suggestions?**

**Clear File** on the Spam Learner's Suggestions tab. It doesn't touch your active `spam.json` rules.

---

**Q: What is Decay?**

Cleanup of what the Spam Learner added and nobody posts any more. With **Decay Enabled** on, suggestions still on probation go when they stop turning up. A rule the learner added to `spam.json` itself goes once no removed message has named it for the time under **Forget After** (30 days), and only while **Auto Promote Trusted Rules** is on as well. What you typed or approved, what the spam feed brought and what TwitchSentry shipped is never touched, nor is an entry starting with `!` while **Protect Manual Rules** is on (the default).

---

**Q: Where can I see what was removed?**

Under Results → Logs: the **Action Log** shows each action with the message it was taken on, and the **Spam Log** lists every message Spam Scoring and the Link Filter removed; **Clean Chat Log** is the sample of normal chat the learner compares against. Every log has a day list at the top, and the two message logs have search and a per-account filter. The **User History** is the view per person rather than per day: every ban, timeout, deleted message and warning a viewer ever got, from TwitchSentry and from your moderators.

---

**Q: Where did yesterday's log go?**

Each day starts a new `action-log.txt` and `spam-log.txt` at midnight. The day before is moved aside in the same `Logs` folder as `action-log-2026-11-24.txt` / `spam-log-2026-11-24.txt` and so on, and the day list at the top of each log page reads them. Nothing is deleted, so you can remove old days by hand whenever you like.

---

## 🔗 Link Filter & Whitelist

**Q: Can I switch the Link Filter or Spam Scoring off?**

No, they are the core. Narrow them instead: whitelist domains on the Link Filter page, exempt roles or viewers on General Settings, or hand out a `!permit`.

---

**Q: Where are the Link Filter's settings?**

On the **Link Filter** page: **Whitelisted Domains** and **Always Allowed**, with its chat texts on the Messages tab. What happens to such a message is set by **Links** under *Default Action* on General Settings, beside **Spam** and **Conduct**, with the **Timeout Duration** all three share. **Check Every Posted Link** is on the Check Link page.

---

**Q: Do I have to whitelist my own clips?**

No. **Always Allowed** on the Link Filter page covers them. **Only Your Channel** allows links with your channel's name in them (`twitch.tv/<you>/clip/<id>`, `youtube.com/@you`); **Any Channel** allows that kind of link from everybody, so tick those only if you are fine with that. Channel names come from the accounts Streamer.bot is signed in to.

---

**Q: How does the whitelist match?**

| Entry | Matches |
|---|---|
| `youtube.com` | Exactly that address, nothing after it |
| `youtube.com/*` | Anything after `youtube.com/` |
| `*.youtube.com/*` | `youtube.com` and any subdomain (`music.youtube.com`), and anything after it |
| `twitch.tv/aaskjer` | That channel link and everything below it, such as its clips |

So `twitch.tv/yourname` already covers your clips, but not a channel whose name only starts the same way (`twitch.tv/yournamefan`).

---

**Q: What happens to a link that isn't whitelisted?**

It gets your configured action. With **Check Every Posted Link** on, it is also scanned for malware. Exempt viewers are skipped by both.

---

## 🚨 Raid Protection

**Q: How is it different from the Message Filter?**

It arms itself for a while after an incoming raid, is stricter, and adds **swarm detection**: several accounts posting near-identical messages at once. By default a swarm only counts when that line matches your spam lists or carries a link that is not whitelisted, and then it is enough to act. It has its own slider and its own **Chat Modes** tab, with *Step Up If The Wave Continues*. A deck button (`tsRaid`) arms it without a raid.

---

**Q: Which chat mode does a raid get?**

The dominant pattern decides: emote spam prefers slow mode, the same text from many accounts follower-only, caps or character spam emote-only, and a mix slow mode. Only modes you enabled are used; with *Step Up If The Wave Continues* on, the next one is added if the wave keeps going. The **What Happens** table on the Chat Modes tab shows the order.

---

## 👣 Follow Wave Protection

**Q: What does it do?**

It watches follows. When enough different accounts follow within a short window (8 in 30 seconds by default), each is checked for a young account, default avatar, empty profile and throwaway name; age decides whether the cosmetic checks count. Off by default, and **Report Only** by default. On **Block**, the follow is removed and the account can't follow again. Every block stands in the Action Log and in the viewer's User History, and `!tsundo` lifts the last block within 12 hours. **Pause Queues** can hold your follow alerts while a wave is going on.

---

## 👾 AutoMod

**Q: What does it do?**

It answers the messages Twitch's AutoMod holds back, by the level and categories you set. **AutoMod Categories** limits it to certain categories; empty means all.

---

**Q: Held messages are still waiting. What did I miss?**

The switch on the AutoMod tab of Twitch Integration. It ships off, and with it on, a message rated below **AutoMod Min Level** or outside **AutoMod Categories** still waits. Some held messages wait for your moderators on purpose, whatever that switch says: a held link the Link Filter allows, one under a permit and an exempt viewer's link, and a message held for one of your Blocked Terms that no Word Filter entry matches, or that comes from an exempt viewer. TwitchSentry never approves a held link or a held Blocked Term.

---

## 🕵️ Check Link

**Q: Which services does it use?**

VirusTotal (free key) and, with **Use IPQS**, IPQualityScore; either of the two on its own is enough, both together give a second opinion. IPQS flags links from a fraud score of 75, or from 40 for recently registered domains, which are a common phishing sign.

---

## ⚠️ Twitch Warn

**Q: What is Twitch Warn?**

Twitch's own warning screen: the viewer has to click through it before they can chat again. A step below a timeout.

---

**Q: How does escalation work?**

On the **Warning Escalation** card: each violation gets a warning, the one that reaches **Warns Before Final Warning** is the final warning, and the next violation gets the **Escalation Action**: Timeout, Ban or **Restrict** (they stay in chat, but only moderators see their messages). Counts reset after **Warn Count Reset** without a violation.

**Monitor From The Final Warning** also flags the viewer as monitored on Twitch with the final warning. **Count Warnings From Moderators** counts a `/warn` from your mods towards the same ladder. Restrictions and monitoring are lifted with `!tsundo`.

---

## 🔓 Permit

**Q: What is a permit?**

A temporary exception that lets one viewer post a link. It waives the link, spam, message and raid checks for them; with **Check Every Posted Link** on, their links are still scanned for malware.

---

**Q: Can several viewers hold one?**

Yes, each with its own countdown. A running permit is never extended: end it with `!endpermit @user` first. Permits are cleared when Streamer.bot restarts.

---

**Q: What stops a mistyped duration?**

**Max Permit Duration** caps every permit, with a hard ceiling of 24 hours.

---

**Q: Can viewers grant themselves one?**

Yes, with a Channel Points reward: put its ID in **Self-Permit Reward ID** on the Permit page, which switches self-permits on (an empty box switches them off). Turn the reward's **Skip Reward Requests Queue** OFF, or TwitchSentry can't refund points when a redemption can't become a permit. With **When A Self-Permit Is Redeemed** set to *Wait For A Deck Button*, a redemption waits for you on the OBS dock or a `tsPermit` key.

---

**Q: Can viewers ask for one in chat?**

Yes, with **Accept !permitme** on the Permit page: `!permitme` puts the request on the OBS dock's Log tab, under Permits, and on a `tsPermit` key, where you let it through or refuse it. A moderator's `!permit` for that viewer answers it too.

---

## 🗳️ Voting

**Q: How does vote-kick work?**

`!vote @username`. If enough different viewers vote within the time window, the target is timed out, or banned with **Allow Ban**. Otherwise the vote resets.

---

**Q: Can viewers be protected from votes?**

Yes: subscribers and VIPs with the switches on the Voting page, plus users and Streamer.bot groups on its exclusion lists. Everyone above VIP can never be voted against.

---

## 🔔 Notifications

**Q: What can it post?**

Alerts go to Discord (through webhooks or a bot of your own), Stoat, GameVox, ntfy and Windows notifications, each on its own tab of the Notifications page with the same switches. A slider on each tab, from *Only Important* to *Everything*, sets them in one go, and each kind of event has its own switch: deletions, timeouts and bans; Word Filter catches, nukes and changes from the Twitch sync; warnings and escalations; raid arming and raid actions; AutoMod denials, allows, restrictions, blocks and unban requests; malicious and suspicious scans; permits granted, expired and revoked; Spam Learner auto-applies; new spam feed patterns; follow waves and blocked followers; Silent Bots found and viewer spikes; hate raid lockdowns and listed accounts; accounts banned from the Shared Bot List; Offline Protection's chat modes; the summary at stream end; rules TwitchSentry stopped and faults it cannot fix; Shield Mode; settings changed by chat command; and undos, from `!tsundo` or a deck button.

---

**Q: An alert says *TIMEOUT REFUSED*.**

Twitch turned the action down, so nothing happened to the viewer. Usual reasons: the target is a moderator or the broadcaster, the message was already removed, or the Streamer.bot Twitch account lacks a scope (`moderator:manage:banned_users`, `moderator:manage:chat_messages`, `moderator:manage:warnings`). The **Status Log** names which; a missing scope is fixed by re-authorising the account in Streamer.bot.

---

**Q: Will a raid get me throttled by Discord?**

No. Alerts are queued, and a burst is merged into messages of up to five, on GameVox up to ten.

---

**Q: Can I change the name alerts post under?**

**Display Name** and **Avatar URL** on the Discord tab of the Notifications page. Clear them to use the webhook's own. Discord refuses names over 80 characters or containing *discord* or *clyde*, so TwitchSentry drops such a name instead of sending it.

---

**Q: Can TwitchSentry tell me things on the desktop?**

Yes, on the **Windows** tab of the **Notifications** page (Setup). Its own switches cover a new TwitchSentry release or translation, a deck button that could not do what it was asked, and what a deck button just did; below them come the same switches as on the Discord tab, which work without Discord. On by default: new releases, deck button problems, Silent Bots found, new feed patterns and the summary at stream end; the rest start off. They show while the settings window is closed too. A profile never carries these switches.

---

**Q: The test notification never shows up.**

Windows is holding it back. Check *Do Not Disturb* (*Focus Assist*) and *Settings → System → Notifications*, where Streamer.bot has to be allowed to send notifications.

---

## 🏠 Home

**Q: Can I change anything on Home?**

No setting lives there: it reports, and a click on a module's chip or a line opens the page that owns it. The six welcome questions of the first start, which set up the basics, come back under ☰ → *Options...* → *Notices* → **Show The Questions Again**.

---

**Q: What do the numbers count?**

*Activity* counts lines in `action-log.txt` (today, the last seven days, all time; all time includes the earlier days' `action-log-<yyyy-MM-dd>.txt` files); the details below it cover the last seven days. *What It Knows* counts the active block lists and waiting suggestions.

---

## 🐞 Reporting A Bug Or An Idea

**Q: How do I open a ticket?**

☰ → **Report...**, or **Report An Issue Or Idea** on Home. Fill in the form and TwitchSentry opens GitHub's new-issue page with everything filled in. With **Send To GitHub** nothing is sent from the window: you submit it yourself on GitHub, which needs a GitHub account. Without one, **Send Without Account** sends a bug or an idea as it stands and it becomes a public ticket, and **Save As File...** writes a bug or an idea into a text file instead.

---

**Q: What does it say about my setup?**

Versions (TwitchSentry, Streamer.bot, language file), profile, whether betas are announced, language and theme, expert and test mode, which modules are on, the sensitivity steps, whether the API keys, the webhook and the Chat Bot badge's application are **set or not set**, and your Windows version, 32- or 64-bit, and screen size. Never your channel name, keys, webhook URL or file paths. It is shown in full before anything opens.

---

**Q: What helps most in a ticket?**

A line from the **Status Log** page.

---

## 🌍 Languages

**Q: Can I use TwitchSentry in my language?**

English, German, Spanish, French and Brazilian Portuguese ship, and Dutch comes from the community. ☰ → **Change Language**, pick one, **Download** it if it isn't on this PC yet, then **Use This Language**. Missing translations fall back to English.

---

**Q: Can the bot write in my language in chat?**

Yes. ☰ → **Change Language** → *Chat Messages*, pick one, **Download** it if needed, then **Use This Language**: English, German, Spanish, French and Brazilian Portuguese ship, chosen apart from the window's language. Messages you changed yourself keep your wording; if there are any, TwitchSentry lists them and replaces only the ones you tick. Each message can still be changed on its module's **Messages** tab.

---

**Q: Can a chat message use a viewer's pronouns?**

Yes, for viewers who set theirs on [pronouns.alejo.io](https://pronouns.alejo.io). Switch on **Use Viewer Pronouns** (General Settings → Behavior) and put `{pronoun:he|she|they}` into a message, with the words your language needs: the first form is for he/him, the second for she/her, the third for they/them and anyone not known. Other pronouns (xe/xem, fae/faer, it/its…) get the first form with their own words, as long as it is English. Details: [Manual → pronouns](Docs/Manual.md#speaking-of-a-viewer-by-their-pronouns).

---

**Q: Can I fix or write a translation?**

Yes. Texts that read badly: ☰ → **Change Language** → *Improve This Translation...*, or right-click the text in the window. The texts stand page by page; write the better wording into their boxes, and they go out together, with or without a GitHub account, and reach everyone within minutes once accepted. A whole language: ☰ → **Share With Others...** → *A complete translation file*. Both work for chat messages too (*Chat Messages*, *Chat messages*). The files live in `TwitchSentry/Settings/Language/`, the chat languages in its `Chat` folder (📁 on each tab of the Change Language dialog); each key is the exact English text, each value its translation, and placeholders like `{user}` stay as they are. Languages on this PC are kept current from GitHub every ten minutes, so a file of your own belongs under an unused code.

---

## 🔄 Updates

**Q: How do I know a new version is out?**

TwitchSentry checks GitHub when Streamer.bot starts and whenever the settings window opens, for stable releases and betas alike. The window shows a notice at the top, and with Notifications → Windows: 'On New Releases' on (the default) a Windows notification names the release once. A beta notice has **Ignore Betas**, and ☰ → **Options...** → *Notices* brings them back.

---

## 💾 Backup & Restore

**Q: What should I back up?**

`configs.json` and `messages.json` (every setting and chat message), `spam.json` (what the Spam Learner built up) and the User History (`Settings/user-history.jsonl`) can't be recreated; those are ticked by default, and so are the language files. Caches download themselves again.

---

**Q: Where should backups go?**

Ideally another drive, a USB stick or a cloud-synced folder. Left empty, **Backup Folder** uses `TwitchSentry/Backups`, which survives a bad file but not a bad disk.

---

**Q: Is a restore safe if I pick the wrong backup?**

Yes. The current state is saved first, a restore only replaces what the backup contains, and it never deletes anything.

---

**Q: Can I copy a file back by hand?**

Yes. A backup is a plain folder with the same layout as TwitchSentry. Streamer.bot picks up the changed file without a restart.

---

# Is TwitchSentry AI slop?

Partially, yes. It was built with heavy AI assistance and input from the Streamer.bot community, and it is tested against real chat before it ships. AI-assisted code can have bugs, so please [open an issue](https://github.com/aaskjer/TwitchSentry/issues) when you find one.
