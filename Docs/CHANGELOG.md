# 📋 TwitchSentry — Changelog

Everything that changed, release by release, newest first. The [releases](https://github.com/aaskjer/TwitchSentry/releases) carry the short version and the download.

**[Overview](../README.md)** · **[Manual](Manual.md)** · **[FAQ](../FAQ.md)** · **[Comparison](Comparison.md)** · **[Report a problem](https://github.com/aaskjer/TwitchSentry/issues)**

---

## v4.1.0-beta.6 - 2026-12-26

[Rules that hold themselves back, a self-check and a smaller settings window](https://github.com/aaskjer/TwitchSentry/releases/tag/v4.1.0-beta.6) · pre-release

### ⚠️ Older versions

- v4.1.0-beta.1 and earlier take the spam feed from `main` without any SHA256 check. For security reasons that copy leaves `main` with the next stable release, and from then on those versions get no more spam feed updates. Until then nothing changes for them.

### ✨ Added

- TwitchSentry holds itself back when it was wrong, without asking. *General Settings → Adjusted By Itself* lists what it
  changed, with **Put Back** for each.
  - When one rule hits three different viewers you know within ten minutes, it stops until the stream ends, twelve hours
    at most. Its timeouts, bans and restrictions against them are taken back, and one alert tells you.
  - When moderators undo the same rule for three different viewers within thirty days, it acts one step milder for sixty
    days. TwitchSentry never becomes stricter by itself.
  - Blocked words, `!nuke`, votings, your own patterns, the feed's known spam sites and a running lockdown are never
    touched.
  - An action that rested on little is marked *Close Call* in the Action Log and the OBS dock, beside its undo button.
- Self-check: every ten minutes TwitchSentry looks for missing, switched off or doubled actions, commands that are off,
  missing files, a filter that never runs and an account Twitch keeps refusing. It repairs what it can and reports the
  rest once per problem, without the window being open.
- Notifications: a slider on every tab, *How Much To Report*, from *Only Important* over *Actions* to *Everything*. The
  most used switches stay in view, the rest are in expert mode. Existing installs keep exactly the alerts they had.
  - ntfy: the slider replaces *Priorities To Send*.
  - Every tab shows on each switch how much its alert matters, from Max to Min, as ntfy did.
  - *On Stopped Rules And Faults* reports what TwitchSentry stopped by itself and what the self-check cannot fix.
- Link Filter: *Always Allowed* → *Any Channel* has *Channel Pages* for Twitch and Kick and *Clips* for Kick, all off by default.
  - Kick's *VOD Links* also allows `kick.com/anychannel/videos/…`, the address Kick uses now.
- Reply In Chat: the first reply goes out at once, and more of the same kind within ten seconds are counted in one line,
  such as `7 more messages removed.`
- Stream summary: names up to five things that stood out, each with its time.
- User History: *Keep History And Logs For* removes old entries and daily logs after 3, 6, 12 or 24 months. A new install
  keeps a year, existing installs keep everything until you choose. A ban that still stands is always kept.
- Always Allowed: links to your own YouTube and Kick channel pass by default when Streamer.bot is signed in to them, like
  those to your Twitch channel. Existing installs get this once; what you switch off afterwards stays off.
  - `kick.com/yourchannel` has a switch of its own: *Your Channel Page* under Kick, and `Your Kick Channel Page` for deck
    buttons and the OBS dock.
  - *Your Live Stream* under YouTube lets the link to your running stream through, recognised by the id of the broadcast
    Streamer.bot monitors (`Your YouTube Live Stream` for deck buttons and the OBS dock).
  - Raid Protection and the bot wave check no longer count a link to your own channel or stream as spam.
- Notifications: buttons under Discord alerts. Every alert links to the viewer's card and to your Mod View on Twitch
  (*Link To The Viewer Card And Mod View*, on).
  - With *Undo And Inspect Buttons* (off), the alerts your Discord bot posts carry **Undo**, which takes a timeout, ban,
    restriction or block back as `!tsundo` does, and **Inspect**, which shows the clicker the account's age, role and
    User History. Only the roles and members under *Who May Use Undo And Inspect* can use them.
  - A burst of Discord alerts with buttons arrives as up to three per message instead of five.
- Shared Bot List: one request takes 10 accounts a day off the list; a request that names more waits for a maintainer.
  - The channels that reported a removed account are kept from counting for it again once a maintainer confirmed the
    removal; until then it takes three independent reports to list it again.
- Report... and Share With Others: every ticket can go out without a GitHub account. *Send Without Account* now also
  sends a removal from the Shared Bot List, spam wording, a profile and a complete translation file.
  - Removals sent that way count as one requester together.
  - A translation file sent that way needs a name under *Credit*.

### 🔧 Changed

- Default Action is three settings now: **Spam** (Timeout on a new install), **Links** and **Conduct** (Delete). Conduct
  never bans; a viewer's third removed message within ten minutes brings a one-minute timeout. Existing installs keep
  their action for all three, except that a ban for conduct becomes a timeout.
- Several filters that object to the same message agree on the strictest action, instead of whichever was quicker.
- Regulars stay regulars when Streamer.bot restarts. It takes good messages on at least two days, and timeouts and bans
  that still count weigh against it.
- Settings window: 22 pages instead of 29. Action Log, Spam Log and Clean Chat Log are tabs of the new page Logs.
  Known Patterns and Suggestions are tabs of Spam Learner, the Shared Bot List is a tab of Silent Bot Protection, and
  AutoMod, Twitch Warn and Word Filter share the new page Twitch Integration.
  Settings, commands and deck buttons keep their names.
- The *Shared Bot List* action no longer fills Streamer.bot's action history. Applies when `TwitchSentry-pre-release.sb` is
  imported.
- Streamer.bot's Global Variables hold less of TwitchSentry: thirteen that only pace its checks no longer outlive a restart,
  and what earlier versions left behind is removed at the next start.
- Shared Bot List: banning from it is off on a new install until you say yes. The welcome questions ask about it.
  Existing installs keep it on.
- Shared Bot List: followers and subscribers of your channel are never banned through the list.
  - The list takes a Silent Bot or Bot Wave report only when Twitch supports it: the profile was never touched, and the
    account was made on a known bot day, on the same day as at least two other reported accounts, or for a bot wave at
    most 30 days before its report.
  - Two channels confirm an account only when they report through different network operators, and an install counts
    once the list has known it for a week.
- Share With Others: a shared profile is stored without the chat texts that hold an address.
  - A language file or fix sent as `pt-br` belongs to `pt-BR` instead of becoming a second language.
  - A translation with an invisible character above U+FFFF is turned away like any other invisible one.
  - Spam wording or a translation that is not taken up gets an answer on its ticket, which is closed then.
- Spam Learner: it now looks for the sites adverts send people to. Only those are added on their own; a phrase stays a
  suggestion until you approve it, and is suggested only once two different adverts held it.
  - *Learn From Moderators* (on): it also learns from a message a moderator or another bot deletes by hand, when that
    message names a web address. What is found this way is never added on its own.
  - Domain endings are no longer learnt: they come from the official IANA list and from your own list on Known Patterns.
    Endings the learner had suggested are dropped, those already in your lists stay.
  - Decay goes by time: a rule the learner added itself leaves the lists once no removed message has named it for 30 days
    (*Forget After*). It never removes an entry you typed or approved, and Auto Promote no longer adds and removes the
    same rule over and over.
  - Well-known sites, ignored words and words your chat uses every day are not learned from a bot wave.
  - Adverts the Link Filter removes at the same moment all reach the Spam Log and the learner.
  - A learnt phrase keeps the small words between its two (`boost your stream`), so Spam Scoring finds it in the advert
    it came from. Suggestions no message can match are dropped.
  - A domain written in other letters or behind `www.` is learnt as the name it spells. An everyday word, the last word
    of a sentence and the end of a name torn apart are no longer taken for one.
  - A suggestion counts one sighting per removed message that names it, and a trusted one stays until you have looked
    at it.
  - A site merely named beside an advert's own address is suggested but not promoted by itself.
  - A viewer's first three messages stay out of the clean-chat sample, and so do the lines of accounts removed for spam.
  - A spam site it added itself, or one you approved, is offered for sharing in a notice at the top of the window while
    the spam feed lacks it. *Share...* opens the share dialog with those sites ticked; nothing is sent before you say so
    there.
  - The downloaded lists of everyday words and of domain endings are renewed once a month, for Link Filter and Check Link
    too. *Stop-Words Cache* and *TLD Cache* are gone.
  - The custom trigger *Spam Learner Applied* hands over `tsDomains` only; `tsPhrases` and `tsTLDs` are gone.
- Betas have a branch of their own, [`beta`](https://github.com/aaskjer/TwitchSentry/tree/beta): the Manual, the FAQ and
  this changelog as the newest beta has them. A beta's window opens them there, a stable release's on `main`.

### 🐛 Fixed

- Link Filter and Check Link read links as Twitch does: `https://evil.com,join now`, `https:///evil.com` and a path
  that climbs out of an allowed one with `..` no longer slip through.
- User lists: a viewer on Exclude Single Users, Trusted Users, Trusted Raiders or Voting's Excluded Users stays on it after
  changing their name on Twitch, and whoever takes the old name is not on it.
- Bot wave check: every YouTube video, clip and channel and every Discord invite counts on its own, however its address is
  written, so new viewers posting different ones are no longer taken for a wave.
- Link Filter: messages arriving together are each judged on their own, so a Shared Chat guest set to Delete Only is no
  longer banned along with a viewer of yours.
- Message Filter and Word Filter: a character no text may hold (U+FFFF) no longer lets a message past them.
- Message Filter: Korean messages are measured by their characters, not by the letters inside them, and stacked Tibetan
  letters are no longer taken for Zalgo.
- Message Filter: numbers such as 1000000, laughter in Chinese or Korean, `……` and emote names in capitals are no longer
  taken for spam.
- Spam Filter: ordinary sentences that share words with an advert, and questions about one, are left alone.
  - In a bot wave, each account is acted on once.
  - Adverts written with invisible gaps, wide dots, digits for letters or no space after a full stop are recognised.
  - A known spam domain counts in a long friendly message too, and your own whitelist outranks the list of spam domains.
  - A known spam domain written apart (`viewzilla .shop for more`) is found with the sentence going on behind it.
- Hate Raid Protection: a lockdown lifted while it is still starting leaves nothing switched on, and one rehearsed in test
  mode ends with test mode instead of standing in the way of a real one.
  - A raider who is a moderator or VIP in your channel is never banned with the wave.
  - A downloaded list that comes back empty does not replace the full one.
- Follow Wave Protection: an account Twitch gives no information about is reported and never blocked on its name alone.
- Raid Protection, Hate Raid Protection, Follow Wave Protection, Message Filter and Offline Protection switch their chat
  modes on even when a list left over from an earlier stream says they already are.
  - A slow, follower-only, sub-only or emote-only mode you had on yourself comes back as you had it, and is never made
    milder meanwhile.
- Voting: votes that arrive after one has passed no longer start the next, `!vote` with something that is no name no longer
  repeats it in chat, votes cast in test mode do not count afterwards, and nobody is voted out while the VIP list cannot
  be read.
- Twitch Warn: several violations at once escalate once.
  - The warning goes to the viewer who broke the rule. When somebody else wrote while Twitch was still removing the
    message, they could be warned in their place, up to the timeout or ban that ends the warnings.
- `!tsundo` lifts nothing in test mode. It says what it would undo, and the entry stays on the list.
- Backup: a backup into one of TwitchSentry's own folders no longer leaves that folder out, and a file missing from the
  copy is reported.
- Word Filter: words in Japanese, Chinese, Thai, Lao, Burmese and Khmer are found inside a sentence.
  - Held letters with a double one in the middle (`heeelllooo`) and a number behind a disguised word (`h4te123`) no
    longer hide it.
  - The same `!nuke` sent twice at once acts once.
- Chat commands: several names or words separated by commas are added as single entries.
  - `!tsundo` skips an action Twitch refused to take back twice; with the viewer's name it can still be asked for.
- Check Link: while VirusTotal gives no answer, no link is called safe on the second scanner's word alone.
  - Check Every Posted Link judges each link by the viewer who posted it, not by whoever wrote right after.
- Shared Bot List: while Twitch does not answer, accounts wait instead of being given up, and lifting a ban waits for the
  account's name of today.
- Notifications: a slow platform or channel no longer holds up the others, and one alert that fails takes no other along.
  - In a busy chat no alert is lost, and no chat message of TwitchSentry's, because somebody wrote just as it was sent.
  - Links and code marks in a viewer's message show as typed.
  - The Discord bot's token goes to Discord only, whatever host a webhook address names.
- Report...: log lines in a ticket also lose `ws://` and `rtmp://` addresses, paths written with `/`, and tokens.
- Status Log: no warning about the update check when Streamer.bot reloads the settings action while the check is on its
  way.
- Chat Bot badge: a message Twitch took without answering in time is not posted a second time.
- AutoMod: denials arriving together restrict a viewer once.
  - Links Twitch holds for review at the same moment are each answered; the first no longer stays in the queue.
- Word Filter: Reset Everything, or settings without a word list, no longer takes your words off Twitch's Blocked Terms.
- Deck: the panic button does nothing while the settings cannot be read, instead of ending with empty ones.
  - Arguments a TwitchSentry trigger hands over, such as `tsTestMode`, are no longer taken for a button's order.
  - An unban or a lifted timeout on Twitch takes the action off the dock's undo list.
- User History: an entry written after an interrupted one is no longer lost.
  - What cannot be written while another program holds the file is added with the next entry.
  - A viewer whose name is all digits is no longer mixed up with the account of that id.
- Stream summary: chat modes and Shield Mode are named, and nothing a viewer wrote is counted as an action.
- Settings window: a single value of the wrong kind in the settings file no longer keeps it from opening, and a viewer
  trusted from the OBS dock stays trusted when you edit the list in the open window.
  - A profile with negative or absurdly large numbers is applied without them.
  - Importing a profile asks before it replaces a saved one of the same name.
  - A log another program holds, or a language code that is no file name, no longer keeps it from opening.
  - Entries added from chat while the window is open survive the next Save in every case.
  - A number box that holds no number, or a negative one, gets its earlier value back, and a notice names it.
  - Settings files are written whole or not at all, and one cut off half-way is reported as damaged.
  - Durations offer only the steps a module really uses.
- Message Filter: the stricter the slider, the older an account must be to count as established. It ran the wrong way
  round, from 60 days on Very relaxed down to 14 on Very strict. A slider on one of its steps gets the new number.
- Raid Protection: Relaxed and Very relaxed now act on a swarm posting spam wording, which they never did. They still need
  more accounts for it than Normal.
- Profiles saved by v4.0 or an early beta bring their Silent Bot Protection and Shared Chat settings along.
- Action Log: undoing a nuke no longer freezes the window, and actions on viewers whose name is shown in
  another script can be undone from there as well.
  - Home counts timeouts and bans of a text wave, and no longer counts refused ones or what moderators did by hand.
- Improve A Translation: switching the language while a ticket is being sent no longer ends the window or mixes up drafts.
  - What you open with 'Send To GitHub' stays here as a copy for 30 days, and comes back with one click if you did not
    submit it there.
  - A wording that more than ten streamers send in for the same text is accepted by itself and reaches every install
    without waiting for the maintainer. Tickets sent without a GitHub account count as one streamer together.
- Report...: a text too long for a GitHub link is reported instead of opening a page that fails.
- Backup & Restore: a restore that fails half way puts everything back as it was, and the copies in your own backup folder
  are offered even when the settings file is damaged.
- Word Filter: test mode leaves Twitch's Blocked Terms alone.
- Spam Feed: a feed that cannot be read for a moment no longer forgets which patterns you armed.
- OBS dock: a slow answer from Streamer.bot no longer empties a panel, and a double click no longer counts as confirmed.
  - It connects again after Streamer.bot restarts while it signs in, instead of calling the password wrong.
- Shared Bot List: a ban placed through the list is lifted when a channel takes its report back or Twitch comes to
  protect the account, not only when somebody asks for the account to come off the list.
  - A removal reaches every install even when the account had already left the list.
  - A spared account is looked at again after a week, so a former VIP or moderator is no longer spared for good.
  - A list index that cannot be read no longer stops the round, and nothing is banned on fewer than two reports.
- Silent Bot Protection: an account is looked up once more before it is reported or banned, and left alone when its
  profile was filled in since, it became an affiliate or partner, or its name belongs to another account by now.
  - An account a moderator let back in no longer counts towards a same-day group, and neither does one looked up
    under a name shape you have changed since.
  - A same-day group of fewer than three accounts is acted on here as set, but not reported to the Shared Bot List.

---

## v4.1.0-beta.5 - 2026-12-20

[Custom triggers for your own Streamer.bot actions](https://github.com/aaskjer/TwitchSentry/releases/tag/v4.1.0-beta.5) · pre-release

### ⚠️ Older versions

- v4.1.0-beta.1 and earlier take the spam feed from `main` without any SHA256 check. For security reasons that copy leaves `main` with the next stable release, and from then on those versions get no more spam feed updates. Until then nothing changes for them.

### ✨ Added

- Custom triggers: under Custom → TwitchSentry in Streamer.bot, 52 triggers start your own actions when TwitchSentry
  acts, in seven groups: Moderation, Raids And Waves, AutoMod, Links And Permits, Voting, Stream and System.
  - Each moderation trigger fires once per viewer, once Twitch accepted the action: Message Deleted, User Timed Out,
    User Banned, User Restricted, User Monitored, User Warned, User Blocked, and Any Action for all of them.
  - Every trigger hands over `tsModule`, `tsModuleName` and `tsTestMode`. A viewer comes as `tsUser`, `tsUserLogin`
    and `tsUserId`, and as Streamer.bot's own `user`, `userName` and `userId`. Each line of an alert's text comes
    under its own argument, such as `tsRaisedFor`.
  - The Manual lists what each trigger hands over, the window's too, on its new tab Custom Triggers.
  - In test mode the moderation triggers fire for what test mode held back, with `tsTestMode` True.
  - They fire whatever the notification switches say.

### 🔧 Changed

- Deck Buttons, Hate Raid Protection and Silent Bot Protection are excluded from Streamer.bot's action history:
  they run in the background all the time and only filled it up. Applies when `TwitchSentry-pre-release.sb` is imported.

---

## v4.1.0-beta.4 - 2026-12-12

[Improve A Translation, Shared Chat guests and a new OBS dock](https://github.com/aaskjer/TwitchSentry/releases/tag/v4.1.0-beta.4) · pre-release

### ✨ Added

- User History: 'Log Moderators' Actions', on by default, writes what moderators do by hand into the Action Log
  under 'Moderators', with the moderator's name: bans, timeouts, warnings, unbans, lifted timeouts and deleted
  messages.
- Backup & Restore: the User History (`user-history.jsonl` and `.bak`) is an area of its own, ticked by default.
- Report...: the area dropdown offers User History.
  - A bug or an idea opens GitHub's form with every answer in its own field, so its labels arrive on every ticket.
  - A missing summary is named in the window instead of a message box.
  - A bug carries the Status Log's latest errors and failure warnings along, each kind once, without file paths and
    with addresses cut to their host. They show before sending, can be edited and unticked.
  - 'Send Without Account' sends a bug or an idea as it stands, for whoever has no GitHub account: it becomes a public
    ticket marked as sent that way, at most ten a day from one installation. The window names its number, opens its
    page and lists the tickets sent before.
  - 'Save As File...' writes the ticket into a text file in the `Reports` folder instead. Nothing is sent.
  - The setup says whether VIPs, subscribers and followers are excluded and how many names and groups the exemption
    lists hold.
  - The window starts with what it is about, as four choices: something broken, an idea, an account on the list that
    is not a bot, a better translation. Only a bug or an idea asks which part of TwitchSentry it concerns.
- Improve A Translation: a window of its own for texts that read badly, from 'Improve This Translation...' under
  Change Language, from 'A better translation' in Report... and from a right-click on a text in the window.
  - The texts stand page by page as in the sidebar, then the windows of their own and what shows in several places;
    a chat message stands under the page it is set on. Each page lists its texts from the top, the English above a
    box to write the better wording into.
  - Each page counts its texts marked to check, still in English and changed here; a search goes through every page.
  - Any number of texts go out together, 'Send Without Account' included. 'It Is Right As It Is' sends a text marked
    to check (its English was reworded) back as it stands.
  - A text that loses a placeholder or a line break of its English is named under its box at once and never goes
    out. Changes not sent yet wait for the next time the window opens.
  - An accepted translation reaches every install within about ten minutes, without waiting for a release.
- Action Log: 'Report As Wrong...' opens the ticket window for the selected line, with the module chosen and viewer
  and moderator names left out.
  - 'Fix It Here' and a right click on a line change the settings for that entry at once: trust the viewer or never
    act on them, allow the removed link, trust the raiding channel. 'Show It' goes to the changed setting.
  - The same menu takes the action itself back while it is on the undo list, as `!tsundo` does: the timeout, ban,
    restriction, monitoring or block of the selected line, one account out of a wave, or a whole nuke.
  - The same menu shows the viewer in the User History, goes to the module's page and copies the line.
  - A line about a chat message says which role the viewer had (`Role: vip`, `subscriber`, `moderator`, `viewer`), in
    the filters' lines of AutoMod, Check Link, Hate Raid Protection, Link Filter, Message Filter, Raid Protection, Spam
    Filter, Twitch Warn and Word Filter. Details shows it for everyone but an ordinary viewer, and a ticket keeps it.
  - With 'Shared Chat Guests' on anything but Leave Alone, what the moderators of a Shared Chat's other channels do is logged too, with the
    channel it happened in.
  - Notifications: 'On Moderators' Actions' on every tab, off by default, sends the same as an alert.
  - The Action Log shows these lines with a Moderator column and offers no 'Report As Wrong...' for them.
  - Streamer.bot does not pass on who deleted a message, so a message deleted by hand reads 'Moderator' in place of
    a name, in the Action Log, in the alert and in the viewer's history: somebody other than TwitchSentry deleted it.
- Sidebar: a page whose tabs have switches of their own (Notifications, Message Filter, Silent Bot Protection) carries
  a ◐ while some of them are off and the ○ once all are. Hovering over the ◐ names what is off.
- OBS dock: five tabs instead of one long page: Buttons, Chat, Viewer, Log and Settings. Above them, whatever tab is
  open, stand the chat modes that are on, with the module holding each and the time it has left, and today's
  counts.
  - 'Lift All' switches every chat mode off, Shield Mode too, and the modules let go of what they held.
  - Chat: Twitch's chat modes with their steps, 'Clear Chat' and a nuke, as `!nuke` does it.
  - Viewer: a name looked up in the User History, with Timeout 10 min, Ban, Unban, Grant Permit, Trust and Never
    Act On. A name in the Log opens it.
  - Log: TwitchSentry's actions with Undo, removed links, the moderators' actions by hand and the permits, with a
    filter for each.
  - Alerts across the top: test mode, a hate raid lockdown and a viewbot alarm.
  - Settings carries Viewbot Alarm and User History as modules; a deck button switches them with `tsModule` too.
  - Clear Chat, Nuke, Timeout and Ban ask for a second click.
- Deck buttons: new arguments `tsChatMode`, `tsClearChat`, `tsNuke`, `tsTimeout`, `tsBan`, `tsUnban`, `tsTrust` and
  `tsNeverAct`. A timeout or ban from a key goes on the undo list.
- Spam Log: 'Fix It Here' and a right click on a line offer what the Action Log offers for the action behind that
  message, and 'Show In Action Log' opens its entry.
- Clean Chat Log: the same two buttons the other way round, for a message that was let through and should not have
  been. 'Mark As Spam' moves it to the Spam Log for the Spam Learner, a viewer on Trusted Users or Exclude Single
  Users can be taken off that list, and 'Report As Wrong...' opens a ticket for it.
- Language: until one is saved, the window follows the language of Windows where TwitchSentry has it. Chat messages
  stay English.
- Welcome questions: the first time the window opens, five questions come before it, one page each: how busy the
  chat is (a built-in profile), who is left alone, whether bot or hate raids have hit the channel, which links may
  always be posted and whether `!permit` is on, and the language of the window and the chat messages, with a tick
  for test mode. 'Done' saves the answers at once, 'Skip' saves nothing.
  - Options → Notices: 'Show The Questions Again' asks them again, each page starting on what is set.
  - Home's Start Here card is gone.
- Keyboard and screen readers: every tick, switch, tab, sidebar row, '?' mark, 'How does this work?', placeholder and
  Home tile is reached with Tab and pressed with Space or Enter, with a ring around the one in focus. A screen reader
  reads each by its name, the search boxes, day pickers and filters of the logs included.
  - A message's placeholders are one Tab stop; the arrow keys go from one to the next.
- Expert mode per page: a click on the note under a page's last card ('+5 more under ☰ → Expert Mode.') shows that
  page's expert rows, or that tab's, until the window closes. ☰ → 'Expert Mode' still shows them on every page.
  - The note then reads 'Click here to hide Expert Mode on this page.'
  - General Settings in Easy mode keeps the main switches, the Default Action and the exemptions. 'Send As Action',
    'Use Viewer Pronouns', 'Allow Whisper Commands', 'Shared Chat Guests', the Chat Bot Badge card and 'Exclude Groups
    (SB)' are expert rows.
  - A search result or a notice that leads to a hidden row or card shows that page's expert rows first, for as long.
- Right-click menu: the same menu on every setting, its name and its card. What does not apply there is greyed out.
  - 'Restore Last Saved Value' and 'Discard This Card's Changes' put back what was saved last; a slider takes the
    numbers it moved along.
  - 'Open Manual', 'Copy This Path' (`Page → Card: 'Label'`) and 'Report A Problem With This Setting...' with the
    place written in and the value left out.
  - In the name lists 'Show In User History' shows the viewer whose name was clicked.
  - In a text box Cut, Copy and Paste come first.
- Unsaved changes: an orange dot marks the page in the sidebar, a collapsed group and the tab that hold one.
  - Each click on the unsaved count goes to the next unsaved change and lights it up, and starts over after the last.
  - The note under a page's last card counts unsaved changes in the rows Easy mode hides, in orange, instead of the
    rows that differ from the default.
  - Hovering over the count at the bottom, or over a dot, names each changed setting with its page, tab and card.
  - A page's own switch at the top carries the dot beside it while it is changed.
- General Settings → Behavior: 'Shared Chat Guests' replaces the tick 'Ignore Shared Chat' and says what happens to
  the viewers of the other channels in a Twitch Shared Chat: Leave Alone (default), Delete Only (a hit deletes the
  message in your chat, no timeout, ban or warning) or Like My Own Viewers. A ticked 'Ignore Shared Chat' becomes
  Leave Alone, an unticked one Like My Own Viewers.
  - Whatever it says, guests are never reported to the Shared Bot List, never answered in chat, never learned from
    and never counted for waves, rotating accounts, the Message Filter's escalation or Hate Raid Protection. Their
    chat commands do nothing, and `!nuke` takes them along only as the setting says.
  - An Action Log line and an alert about a guest name their channel ('Shared Chat: …').
  - A guest's link to the Twitch channel it wrote from (its page or its clips) counts as your own for Always Allowed,
    so that channel's bots are not filtered for it.
  - As a guest in another streamer's Shared Chat, Raid, Hate Raid and Follow Wave Protection leave Shield Mode off,
    since it would end your part in it, and say so in the Action Log and the alert.
  - The Viewbot Alarm pauses while a Shared Chat runs.
  - OBS dock: a line above the tabs names the other channels of a Shared Chat.

### 🔧 Changed

- Link Filter: an alert no longer gives 'The whitelist is empty, so every link counts' as a reason.
  - When the removed link's site is also on the spam lists Spam Scoring reads, the alert and the Action Log say so
    and name the source: the TwitchSentry Feed, TwitchSentry's built-in list or your Known Patterns list.
- Alerts: every alert about an action has a 'Moderator' entry beside 'Action'. It names the moderator behind a nuke,
  a permit, an armed Raid Protection or Follow Wave Protection, a chat command or an undo, and reads TwitchSentry for
  what TwitchSentry did by itself.
  - An alert's title names the module and nothing else: '— Action Taken', '— Armed', '— Held Link Denied' and the
    like are gone, since the Action entry says what happened. Spam Scoring's alerts for a conversation scam, a
    rotating account, a text wave and a bot wave name it in a 'Check' line instead.
  - On Discord an alert is laid out with divider lines: the title with User, Action and Moderator in one line, a
    line, the details with the Why, a line, and the footer with the time in each reader's own time zone. A burst
    carries up to five alerts in a message. A chat message quoted in an alert pings nobody.
  - Where Discord turns that layout down, the alert arrives as the embed it was before, and the Status Log says so.
    'Send A Test Message' on the Discord tab sends the layout and says when only the embed was taken.
- User History: 'By' names TwitchSentry's own actions by the module alone, `MessageFilter` instead of
  `TwitchSentry (MessageFilter)`.
- User History: a switch at the top of the page, as a module has, in place of 'Keep A User History' in the Recording
  card.
- Shared Bot List: the three ticks of 'What It Bans' stand side by side.
- Chat commands follow their switches: TwitchSentry switches each command on and off in Streamer.bot's Commands tab
  with what it belongs to, when the window opens or saves, when a deck button changes a switch and when Streamer.bot
  starts. The list commands follow 'Allow Chat Commands' and 'Allow Whisper Commands', `!permitme` Permit and
  'Accept !permitme', every other one its module.
  - New switches, both on by default: 'Use !nuke' on Word Filter and 'Use !tsundo' on General Settings. Off, the
    command does nothing and is switched off in Streamer.bot; undo on a deck button and in the OBS dock keeps working.
  - A command switched off by hand in Streamer.bot comes back on while its switch is on.
  - The notice about commands that stayed off in Streamer.bot has 'Switch Them On'.
- Home: one 'Modules' row in the sidebar's order instead of 'Modules On' and 'Modules Off'; a chip lights up in its
  place when its switch flips. 'Always On' is gone.
- Cards: where a card's first tick said what its heading says, it is now a switch in the heading, on 26 cards such
  as Emote Spam, Bot Wave, Nuke and Pause Queues. The whole card greys out while it is off. The setting keeps its
  name in the search, in notices and in the list of unsaved changes.
  - General Settings → Chat Bot Badge and Permit → Channel Points have no switch any more: the badge is on while
    'Client ID' and 'Client Secret' both hold something, self-permits while 'Self-Permit Reward ID' names a reward.
    An install that had filled the boxes in but left the switch off is switched on by this: empty a box to switch
    it off. The reward id's box no longer ships holding a row of x.
  - Fixed: on a page with tabs the '?' in the title bar stood further from the switch than on other pages.
- Lengths of time are picked from a list instead of typed as a number: 50 rows such as Timeout Duration, Permit
  Duration, Lift After and Test Duration, with Twitch's own steps where Twitch has some (timeouts, follower-only, slow
  mode). 'Custom...' at the end of each list takes any other number, and a number that is no step is never rounded.
  - These rows lost the unit in their name: 'Timeout Duration (Seconds)' is 'Timeout Duration'. 'Window (Seconds)'
    and 'Window (Minutes)' are 'Time Window', 'Mention Known Chatter Hours' is 'Mention Known Chatter Time' and
    'Scan Cache Minutes' is 'Scan Cache Duration'.
  - A notice about a permit longer than the maximum names both as times ('15 Minutes'), not as seconds.
- Search: what fits is listed under the search box, settings with the page, tab and card they are on, and the
  sidebar keeps every page. A click, or ↑ ↓ and Enter, opens the page and tab and lands on the setting.
  - A glow in the page's colour pulses for a few seconds around where the window landed, on greyed-out pages too.
    Links from Home, the Manual and a notice light their card the same way.
- Silent Bot Protection: the first tab is called Lurk Bot, after what it looks for.
  - 'Same Day Accounts' is a row of Expert mode.
  - The 'Found Accounts' card and `silentbot-finds.txt` are gone: every find stands in the Action Log, and every ban
    in the viewer's User History as well. Files already written stay in the Logs folder.
- Follow Wave Protection: the 'Blocked Accounts' card and `followbot-blocks.txt` are gone: every block stands in the
  Action Log and in the viewer's User History. Files already written stay in the Logs folder.
  - Home's 'Blocked Followers' counts this month's blocks in the Action Log and opens it.

### 🐛 Fixed

- Fixed window texts: the Commands tab names the Link Filter for the whitelist, the Deck Buttons tab lists `tsNotify`
  in the order a key runs it and `{until}` includes the follow wave window, ntfy's High priority includes viewer
  spikes, 'On New Releases' says translations are checked every ten minutes.

### ⚠️ Older versions

- v4.1.0-beta.1 and earlier take the spam feed from `main` without any SHA256 check. For security reasons that copy leaves `main` with the next stable release, and from then on those versions get no more spam feed updates. Until then nothing changes for them.

### ⚠️ Import again

- The `[TS] - User History` action has five more triggers, sixteen in all, for what moderators do by hand. Import `TwitchSentry-pre-release.sb` again; replacing the scripts alone is not enough.

---

## v4.1.0-beta.3 - 2026-11-28

[User History and user lists as Streamer.bot groups](https://github.com/aaskjer/TwitchSentry/releases/tag/v4.1.0-beta.3) · pre-release

### ⚠️ Older versions

- v4.1.0-beta.1 and earlier take the spam feed from `main` without any SHA256 check. For security reasons that copy leaves `main` with the next stable release, and from then on those versions get no more spam feed updates. Until then nothing changes for them.

### ⚠️ Import again

- This release has a new action, `[TS] - User History`, with eleven triggers. Import `TwitchSentry-pre-release.sb` again; replacing the scripts alone is not enough.

### ✨ Added

- User History: a new page under Results. Every ban, timeout, deleted message, warning, restriction and unban is kept per viewer, by TwitchSentry and by your moderators, in `Settings/user-history.jsonl`.
  - Nothing is removed: an entry is marked Lifted, Expired, Acknowledged or, by hand, Invalid. 'Counts' and 'Note' can be changed in the list and are saved at once.
  - User History → Viewers: 'Reset Viewer...' sets a viewer back to 0. Their entries move to `Settings/user-history.bak` and stay there, the list notes when, and their user variables count from 0 again.
  - The history follows the viewer's ID; names are compared with Twitch each time the stream goes live, and earlier names stay searchable.
  - User History → Recording: 'Write To Streamer.bot User Variables' (on) copies it into `ts_bans`, `ts_timeouts`, `ts_deletes`, `ts_warns` and `ts_history`, where Streamer.bot shows it and your other actions can read it. The copy is made once TwitchSentry has taken no action for half a minute.
  - User History → Recording: 'Keep A User History' (on) switches the recording off altogether; what is already written stays.
- User lists as Streamer.bot groups: 'Exclude Single Users', 'Trusted Users', 'Trusted Raiders' and Voting's 'Excluded Users' are also kept as the groups `TwitchSentry Excluded`, `TwitchSentry Trusted`, `TwitchSentry Trusted Raiders` and `TwitchSentry Vote Excluded`, for your other actions to read.
  - The list decides: a name added or removed in the window or by chat command is added to or removed from its group, never the other way round.
  - A group changed in Streamer.bot is asked about when the settings window opens: keep the list or take the group's, per list.
  - While `configs.json` is missing or does not hold a list, the modules go by the group, and the window offers its names back.
  - Streamer.bot only takes viewers it has already seen into a group; other names wait and are tried again.

---

## v4.1.0-beta.2 - 2026-11-27

[Live spam feed, held links and stream summary](https://github.com/aaskjer/TwitchSentry/releases/tag/v4.1.0-beta.2) · pre-release

### ⚠️ Older versions

- v4.1.0-beta.1 and earlier take the spam feed from `main` without any SHA256 check. For security reasons that copy leaves `main` with the release after next at the latest, and those versions get no more spam feed updates. Update before then.

### ✨ Added

- Spam feed and language files arrive within about a quarter of an hour from the new `feed` branch, checked every ten minutes from Streamer.bot's start, with no window to open.
  - Every downloaded file must match the SHA256 and size in the feed's manifest, or it is not used.
  - Language updates install on their own; a newer version shows a Windows notification. Your own chat texts stay.
  - Each release keeps getting the language files made for it once a later release changes the window's texts; the Languages window only offers versions it can install.
- The spam feed can carry detection patterns: a new one watches for a day, then arms itself. Known Patterns → Spam Feed: 'Arm New Patterns Automatically' (on); off, a pattern waits for you after 5 messages it would have caught.
  - A feed pattern adds evidence in one part of an advert and never acts alone; a pattern that times out three times rests for 10 minutes.
  - Known Patterns → Spam Feed lists the feed's patterns with their state, Arm and Turn Off; arming or turning one off survives feed updates.
- Stream summary at stream end, on every notification platform: deletions, timeouts, bans, blocks, warnings, modules, refusals, feed patterns, test mode.
- New notification switches: On New Feed Patterns and On Stream End, both on by default, on Windows too.
- Links held by Twitch's 'Hold Hyperlinks for Review' are now judged, with the AutoMod module on or off: a link the Link Filter would remove is denied in the moderator queue, never timed out or banned for the link alone.
  - Spam Scoring judges a held link first: spam is denied and the account treated as 'Default Action' says. The Spam Learner reads every denied held link.
  - Allowed links, permits and exempt viewers' links still wait for your moderators; TwitchSentry never approves a held link.
- Messages Twitch holds for one of your Blocked Terms now reach the Word Filter, with the AutoMod module on or off: the matching entry's action applies, Delete denies the message in the moderator queue, and a timeout or ban is followed by the denial. Action Log, notifications and Twitch Warn as for chat.
  - Held messages no entry matches, and exempt viewers' messages, still wait for your moderators; TwitchSentry never approves one.

### 🔧 Changed

- Message Filter → Code Injection: 'Code Injection Check Enabled' is now on by default: a chat message can carry code into an overlay, as shown in a published proof of concept against OBS. An install that had it off gets it switched on once at Streamer.bot's start; turned off after that, it stays off.
- Logs start a new file every day instead of every month: `action-log-2026-11-24.txt` and so on, for the Spam Log, blocked followers, Silent Bot finds and the evidence files too. Each line lands in the day it is dated.
  - Monthly log files of earlier versions are split into their days once, without losing a line.
  - Action Log, Spam Log and Clean Chat Log pick their day like the Status Log; Refresh stays on the day you picked. The Clean Chat Log stays one file, since the Spam Learner measures against all of it.
  - The stream summary reads every day a stream ran through.
- Spam Filter: doubled letters no longer hide a listed phrase ("add me on disscord", "cusstom arrt animation"); hand-offs, service offers, approach stages and keywords all allow them. A letter may repeat but never shrink, so a misspelling in your own list ("cusstom") does not catch the plain word. Domains and links are still read as written.
- Message Filter → Chat Modes: what the messages did picks the chat mode; young accounts decide it only when nothing else leads.
- Message Filter: 'Act On Account Age Alone' acts from the Strict step up (Account Score Hit 1.2; an install still on the old 1.0 moves once).
- Message Filter: the Flood check is on by default for new installs.
- Spam Learner: it runs beside the filters instead of holding them up, never learns from your bot account, and with Spam Learner → Behavior: 'Ignore Chat Bots' (on) leaves out known chat bots such as Nightbot. Its chat messages follow 'Use Bot Account' and 'Send As Action'.
- `!checklink` lets a message past the filters only when it carries one link and nothing else, and a scanner is set up. With more, Check Link answers (Check Link → Messages: 'More Than A Link Message') and the filters judge the message.
- Check Link → Scans That Happen On Their Own: 'Check Every Posted Link' scans the whole link, not only its host.
- Hate Raid Protection: the lookups per wave grow with a big raid, so a raid of several hundred viewers can still start a lockdown.
- A Deck or OBS dock undo is now done by `!tsundo`'s own code: same Action Log line, same notification.
- Voting also asks Twitch's moderator and VIP lists before a vote acts, so 'never anyone above VIP' no longer rests on one account lookup.
- Voting, Twitch Warn and AutoMod fall back on the window's defaults when a key is missing from configs.json.

### 🐛 Fixed

- The share dialog checks the spam feed it downloads against the feed's manifest.
- AutoMod's Whitelist no longer lets a held link or one of your Blocked Terms through.
- Hate Raid Protection no longer counts held links towards its AutoMod signal.
- Hate Raid Protection: Word Filter entries with options ('| twitch', an action, an end date) count as hate words again; patterns and expired entries do not.
- Hate Raid Protection: test mode switched on during a real lockdown stops it deleting messages as well.
- Twitch Warn: 'Exclude Followers' now applies from the first violation after Streamer.bot starts, not only from the second.
- Twitch Warn: 'Count Warnings From Moderators' works, through the Warned User trigger in the import.
- Voting: the end command is `!EndVote`.
- Raid Protection: a raid window that ran out while Streamer.bot was closed lifts its chat modes and Shield Mode even with the module switched off.
- Raid Protection: a link the Link Filter's whitelist allows no longer counts as spam wording.
- Notifications name bot wave and text wave actions and Hate Raid blocks in words (BANNED, BLOCKED) instead of the raw action name.
- Message Filter: a held-down accented letter (ääääää) counts as repeated characters, and Long Messages counts ä as one character.
- Check Link: the Action Log and the alert say whether a harmful link's message was really removed.
- Shared Bot List: the import now runs it every five minutes, and the settings window keeps its timer on; without the timer the list was never read, so nothing was banned or lifted. A missing timer shows a notice.
- Shared Bot List: General Settings' 'Exclude Followers' is honoured, and a ban the list lifts itself no longer keeps that account off the list for good.
- Spam Scoring: the shipped `discord.gg` whitelist entry no longer hides Discord invite waves; on shared hosts a whitelist entry allows only the pages it names, as in the Link Filter.
- Spam Scoring: an account in a bot wave or text wave whose message another filter already removed still gets the wave's timeout or ban, and is reported to the Shared Bot List.

---

## v4.1.0-beta.1 - 2026-11-15

[Bot waves, text waves, viewbot alarm and Silent Bot Protection](https://github.com/aaskjer/TwitchSentry/releases/tag/v4.1.0-beta.1) · pre-release

### ✨ Added

- **Bot wave check**: the Spam Filter counts the brand-new chatters whose first message names the same address within a window (60 s and 5 senders by default, more during a raid, scaled with its size). Once enough share one, that address is decisive for everyone still in the window: the messages already posted get the Default Action in one go, with one undo entry for all of them, every further message naming it goes, and the Spam Learner adds the address to the spam domains. Regulars are never touched, Twitch links and the Link Filter's allowed domains never count. On by default (Spam Scoring → Bot Wave: 'Detect Bot Waves'); the shared bot list gets the wave's accounts with the reason `bot_wave`.

- **Text wave check**: catches chat bot tools that post the lines of a list from several bought accounts in turn, without a link. Once three accounts that are not regulars here have posted the same words within 10 minutes, those words are decisive for everyone still in the window, the earlier messages get the Default Action with one undo entry, and the accounts reach the shared bot list as `text_wave`. Words a regular posted never count, nor do commands, short lines or emote spam, and it rests for ten minutes after a raid. On by default (Spam Scoring → Text Wave: 'Detect Text Waves'). It also catches a single account rotating a list: two different lines, each posted twice or more within the window, from an account that is not a regular here; channel bots like Nightbot never count (Spam Scoring → Text Wave: 'Detect Rotating Accounts', on).

- **Viewbot alarm**: `Silent Bot Protection` compares Twitch's viewer count with the people in chat on every Present Viewers round. When the count jumps (25 viewers and 50 percent within 10 minutes by default), no raid brought them and chat did not grow along, it alerts you, sets a stream marker and writes every count until the spike is over to `Logs/viewbot-evidence.txt`, for a report to Twitch. It never acts on its own. On by default, with its own switch and a notification switch on every platform (Silent Bot Protection → Viewbot Alarm: 'Viewbot Alarm').

- **Code injection check**: the Message Filter can act on messages built to run as code in an overlay, a TTS voice or an action that hands chat on: HTML and script tags, TTS tags, shell and PowerShell commands, Log4Shell lookups, SQL and paths out of a folder or to another computer. Scored like caps and emotes, off by default (Message Filter → Code Injection: 'Code Injection Check Enabled').

- **`tsRaid` toggles**: the deck button takes on, off and toggle like `tsHateRaid` and `tsFollowWave`; arm and disarm still work.

- **`!permitme`**: viewers can ask for a link permit in chat. The request waits on the OBS dock's Permit list and for a `tsPermit` key like a Channel Points request, and a moderator's `!permit` answers it too. Off by default (Permit → Chat Requests: 'Accept !permitme').

### 🔧 Changed

- **LurkBot Filter is now Silent Bot Protection**: it now covers two kinds of bots that never write, the silent accounts in the viewer list and the viewbots behind a viewer spike. Everything carries the new name: the page, alerts and their switches, the Twitch ban reason, `Logs/silentbot-finds.txt` (the old file and its monthly copies are renamed), the settings (`sb*`, `useSilentBotProtection`, taken over from `lb*` once), the deck (`tsSilentBot`, `tsModule "Silent Bot Protection"`; the old names no longer work). The Shared Bot List keeps its public file `lurkbots.json`, so older versions keep their bans.

- **ASCII art and Zalgo text hang off the Flood check**: both moved into the Flood card and only work while 'Flood Check Enabled' is on (Message Filter → Flood).

- **A moderator's `!permit` answers a waiting request**: a viewer's Channel Points request leaves the Permit list with it, and its points are spent instead of given back later.

- **Test mode, Raid and Follow Wave keys say On**: `tsTitle = auto` no longer shows the time the window ends, which read like a countdown; `{until}` still gives it.

- **Spam feed v7**: the pirate-streaming wave of 2026-10-31 (`dovie .tv`, eight sentences in rotation from brand-new accounts): the domain and its wordings join the shared lists, so the hidden address and the pitch make two categories and the message goes.

### 🐛 Fixed

- **Bot wave bar after a raid**: the Spam Filter kept scaling its bot wave bar with the last raid Raid Protection had seen, long after the raid window had closed, so after a big raid a wave needed far more senders until the next raid. It now counts a raid only while Raid Protection's window is open or for five minutes after any raid, and Raid Protection clears the size when it disarms.

- **Streamer.bot Deck buttons**: `[TS] - Deck` recognises the deck a button sits on, so a press that went wrong shows a notification on that deck. A button that names its item with `tsDeckItemId` carries its title and colour, and the import redraws such buttons every 10 seconds. A Deck switch whose sides pass the argument as a Boolean carries its title and colour on both sides and turns itself when the state changes elsewhere.

---

## v4.0.1 - 2026-10-23

[Update and language notifications](https://github.com/aaskjer/TwitchSentry/releases/tag/v4.0.1)

### ✨ Added

- **Update notification at start**: when Streamer.bot starts, TwitchSentry looks for a new release and shows a Windows notification, without the settings window having to be opened (Windows Notifications → Updates Notify: 'On New Releases').
- **Language updates announced**: the same notification tells you when the window's or the chat's language has a newer translation; opening the settings window installs it and says so.
- **Translators in About**: the About page names every translator the published languages credit, a new one included, without waiting for a release.
- **Language code in share tickets**: a translation or complete-language ticket opened from the window carries the language code in its title.

---

## v4.0.0 - 2026-10-20

[New features, fixes, QoL](https://github.com/aaskjer/TwitchSentry/releases/tag/v4.0.0)

### ✨ Added

- **Hate Raid Protection**: a new module (off by default) that recognises a hate raid in a burst of arrivals with signs of hate and locks the chat down until it has calmed down. `!hateraid`, a deck key and the OBS dock start or lift a lockdown by hand.
- **Shared Bot List**: bots the filters identify are reported to a public list on GitHub, and accounts several channels reported are banned in yours too. Only the account is shared, never a message or the channel.
- **Chat Bot badge**: with a Twitch application of your own, every message TwitchSentry posts carries Twitch's Chat Bot badge.
- **Stoat and GameVox**: Notifications sends its alerts to these two platforms as it does to Discord.
- **ntfy**: alerts arrive as push notifications on ios, android or any browser, louder the more serious they are.
- **Chat languages**: TwitchSentry's chat messages come in English, German, Spanish, French and Brazilian Portuguese (☰ → Change Language → *Chat Messages*); texts you changed yourself are kept.
- **`!antiraid` and `!followwave`**: moderators arm or disarm Raid Protection and Follow Wave Protection from chat.
- **Follow Wave Protection switches chat modes and pauses queues** while a wave lasts, your follow alerts for example. It also has a deck key and an OBS dock button.
- **Shared chat modes**: a mode several modules switched on goes off only once none of them needs it any more.
- **Exclude Followers works**: TwitchSentry keeps its own follower list, read from Twitch at start and updated with every follow.
- **Ban reasons you can edit** for LurkBot Filter, Shared Bot List, Hate Raid Protection, AutoMod's Ban Evasion and the Message Filter, whose reason now names the check that acted.
- **`!tsundo` lifts blocks** as well as bans.
- **Check Link answers more precisely**: when a message stays, the reply no longer says it was removed, and `!checklink` without a link gets an answer.
- **Hand-Off Phrases and Service Offers** can be edited on Known Patterns.
- **Languages window** shows who made a community translation; a double-click downloads or switches a language.
- **Expert mode hint**: a page says how many expert settings it hides, and how many of them differ from the default.
- **Spam Learner sensitivity slider**: one slider from Very cautious to Very eager sets the seven learning thresholds.
- **Manual tabs**: Getting Started, Pages, Terms, Commands and Deck Buttons. Terms explains 61 words of the window, A to Z, each with a link to its page; the hint about placeholder chips stands there once instead of on every Messages tab. Deck Buttons lists every deck argument with the values it takes, your saved profiles included.
- **Credits** name every data source and service TwitchSentry uses.
- **Deck keys redraw themselves**: a key that shows a title, a colour or a switch state is drawn again when what it shows changes elsewhere; `tsRefresh` redraws them at once.
- **OBS dock buttons**: up to 24 of your own (✎ → *Buttons Shown*), new ones for the panic button, Refuse Permit Request and Revoke Permit; the list has a search field and shows each module as a heading in its page's colour, its functions beneath it.
- **Notifications on deck keys and in the dock**: `tsNotify` switches the Discord, Stoat, GameVox, ntfy and Windows tabs on or off, and the dock shows them in a Notifications group.
- **`tsPermitRevoke`**: a deck key ends link permits early, as `!endpermit` does; each running permit in the dock has a ✕ for it.
- **The Action Log shows the removed message**: the Spam Filter, the Message Filter and Raid Protection log it too, and it has a column of its own.
- **Dates in the window's language**: each language file sets its date format in `"__dateFormat"` (`dd.MM.yyyy` in German); logs and files keep `yyyy-MM-dd`.
- **Options window** (☰ → *Options...*): tabs for Test Mode, hidden notices and the OBS dock. Each hidden notice can be brought back on its own, at once and without reopening the window.

### 🔧 Changed

- **Home rebuilt**: one line says whether TwitchSentry is watching or in test mode, with the profile beneath; every module and alert channel is a chip that follows its switch and opens its page; *Start Here* has the five first steps with a button each and a link to Getting Started, and can be hidden; activity counters and compact help tiles replace the Jump To tiles.
- **Easy mode shows less**: the Spam Learner's tuning, the pattern and conversation lists on Known Patterns, the statistics columns on Suggestions and Check Link's scanner limits move to expert mode, and *controls N settings* counts only the rows on screen.
- **Notifications**: one new action sends every module's alerts, bundles those that arrive together and shares each platform's rate limit. Discord and Windows are tabs of a new Notifications page.
- **Several webhooks and Discord forums**: a webhook field takes several URLs, and a forum webhook gets one thread per module.
- **Discord bot (optional)**: a bot of your own can post the alerts and tag each module's forum thread with its latest action.
- **Renamed**: Permits is now Permit, Follow Protection is now Follow Wave Protection (action **FollowWaveProtection**), and the script files carry the names the window uses. Deck keys need the new names (`Permit`, `Follow Wave Protection`, `tsNotify` for `Discord`, `tsLurkBot`); settings keep their values.
- **Window reorganised**: each module's chat texts are on a *Messages* tab of its page, the sidebar has new groups, each with one colour for all its pages, and remembers collapsed ones, and the band with title, switch and tabs stays at the top while the page scrolls.
- **Settings moved**: Whitelisted Domains and Always Allowed are on the Link Filter page again, the shared Default Action and Command Replies on General Settings, and each Message Filter check's Score Hit has a card of its own.
- **Chat Modes rebuilt**: the Message Filter and Raid Protection have a Chat Modes tab whose cards each answer one question.
- **Tab switches**: a tab with a main switch of its own shows it in the band and is dimmed with ○ while off.
- **AutoMod always reports unban requests**; Notifications decides where they go.
- **Follow Wave blocks and LurkBot finds** go into monthly files in the Logs folder instead of lists in the window.
- **Raid Protection** steps up at most every 30 seconds instead of per message, and on Strict and Very strict acts on a single signal when *Require Two Signals* is off.
- **`!checklink`** no longer carries spam past the filters: only `!checklink <link>` is left to Check Link.
- **Clearer texts** in the window and docs, in all five maintained languages; a few default chat texts were reworded, your own texts stay.
- **Scripts tidied**: shorter comments, a header with each script's module, version and commands, no conversions from builds before v3.0.0, and less work per chat message.
- **Open A Ticket** lists every module.
- **A deleted feed entry stays deleted.**
- **Chat command replies** name lists as the window does.
- **No more Shield Mode trigger notice**: the window cannot check those triggers.
- **Less work on long lists**: the Spam Learner prepares its window once per run, and the deck reads its files once per change.
- **OBS dock**: removed links stand under Recent Actions with Grant Permit, beside the timeouts and bans; the Permit list keeps running permits and Channel Points requests, and Grant Permit turns green while a viewer asks.
- **One stream at a time**: removed links and permit requests from before the stream went live are no longer offered; an unanswered request is refunded then, or once its viewer has left the chat.
- **Always Allowed on deck keys**: the switches for every channel's links are named *All …* (`All Kick VOD Links`); keys need the new names.
- **Violation Log is now Spam Log** (`spam-log.txt`), since it holds what the Spam Filter and the Link Filter removed; the old files move across.
- **How does this work?** replaces *How this works* above every folded explanation.
- **☰ menu shorter**: Test Duration and Test Notice moved from General Settings to ☰ → Options, and so did *Set Up OBS Dock* and *Show hidden notices again*. Test Mode stays in the menu as well.

### 🐛 Fixed

- **Exclude Subscribers** works again in eight modules which wasn't the case before because of a typo.
- **First Message Only** on the Message Filter no longer switches the account age check off.
- **Settings window**: unsaved changes are never lost without asking, failed saves and imports say so, chat edits made while it was open are kept, the last untranslated texts are translated, and saved profiles show their date in the window's language.
- **Backups** also hold profiles and the Shared Bot List's bans, and Reset Everything makes one first.
- **A damaged `configs.json`** opens the Damaged Files window again.
- **Upgrading from v3.x** carries over a few settings that were lost before.
- **Known Patterns** keeps commas in phrases, and spam wording matches whole words only ("you won" no longer catches "you won't").
- **Spam Filter**: regulars and Trusted Users are never reported to the Shared Bot List, phrases such as "like, follow and sub" are no longer read as ads, and the conversation scam check keeps to its window.
- **Spam Learner** learns phrases and domains it missed, no longer mistakes ordinary words for codes, its suggestions can become trusted again, and it posts the suggestion count in chat only when it found something new.
- **Link Filter and Check Link** read disguised, bracketed and bare links the way a browser does, and a removal message no longer repeats the link.
- **Word Filter**: entries that would hit every message are refused, entries with accents or digits match as typed, `!nuke` reaches its full 600 seconds, and the Twitch sync no longer stalls.
- **AutoMod**: repeated denials restrict a viewer only once, whitelist entries with accents match, and its actions are logged and alerted correctly.
- **Shared Bot List** never bans VIPs or excluded users, and keeps an account banned that is listed again after a removal.
- **LurkBot Filter** honours Exclude Followers and leaves an account let back in with `!tsundo` alone.
- **Follow Wave Protection** alerts when Twitch refuses a block, and an undone block leaves the Shared Bot List.
- **Follow Wave Protection, Raid Protection and the Message Filter** disarm and lift their chat modes on time after a restart or after their action is saved again, without waiting for the next follow or chat message.
- **Raid Protection** no longer reports link-only swarms and disarms with the current settings.
- **Permit** refunds requests left unanswered for 12 hours and keeps refunds and the removed-links list right.
- **Permit** no longer warns about every Channel Points redemption while Self-Permit is off.
- **Deck**: two presses at once no longer cross, and profile and permit keys behave as they should.
- **Shield Mode**: after a restart TwitchSentry asks Twitch whether it is on instead of trusting an old state.
- **Parallel runs**: modules share the undo list and Shield Mode safely, and two copies of one filter no longer both act on a message.
- **Messages close together**: when two chat messages arrive within milliseconds, each module now checks both, each with its own text and sender. Before, one of the two could be skipped or judged with the other's details.
- **Domain endings list**: a cache from an older version, or one that is not the list, is replaced by a fresh download as soon as a message finds it. Without a network the old list stays in use, so Link Filter no longer falls back to 66 common endings and Spam Filter recognises real links again.
- **`!tsundo`** skips a timeout that has run out instead of getting stuck.
- **Timeouts and slow mode** stay within Twitch's limits, so Twitch no longer refuses them.
- **User lists**: Trusted Raiders match the login too, and "name" entries work in every module.
- **Test mode** no longer raises real Twitch Warn counts, and ends on time in Offline Protection.
- **Message Filter and Offline Protection** lift their chat modes on time, also after a restart or with unreadable settings.
- **`!egadd` and `!vegadd`** find Streamer.bot groups again; `!wladd`, `!kwadd` and `!tldadd` no longer create a settings file without defaults.
- **Deck keys** start Raid, Hate Raid and Follow Wave Protection and Permit only through those actions, never through another action of the same name.
- **OBS dock** no longer lists entries older than 12 hours, which its ✕ could not remove and Grant Permit still granted.

---

## v3.2.0-beta.2 - 2026-10-15

[Added new features, ironed out bugs and many improvements](https://github.com/aaskjer/TwitchSentry/releases/tag/v3.2.0-beta.2) · pre-release

### ✨ Added

- **Shared Bot List**: a new page and action (**BotList**, on a timer). Accounts the Spam Filter (a decisive hit), the LurkBot Filter (name shape, bot day and bare profile together) and FollowBot and Raid Protection (follow waves, swarms with spam wording) identify are reported to a public list on GitHub, one each for spam bots, LurkBots and bot waves; only the account goes, never a chat message or the channel. Accounts at least two channels reported are banned here too, a few per round, never moderators, VIPs, partners, affiliates or exempted viewers. A removal requested through *Report...* lifts those bans again. Test mode reports and bans nothing, unbanning an account takes its report back, and Discord and Windows notifications have a switch of their own.
- **Hand-Off Phrases and Service Offers on Known Patterns**: the two lists the spam feed fills can be read and edited in the window.
- **FollowBot Protection pauses queues**: *Pause Queues During A Wave* holds the Streamer.bot queues you name, your follow alerts for example, until the wave window ends. A queue Raid Protection holds as well runs again only once both are done.
- **Languages window**: a community translation shows who made it, and a double-click downloads a language that is missing or out of date, or switches to one that is current.
- **Expert mode is pointed out**: a page with expert-only settings says so under its last card while expert mode is off.
- **Credits name every source**: About & Links and the README list the data and services TwitchSentry uses, from the stop-word lists and Unicode's lookalike letters to the pronoun lookup.

### 🔧 Changed

- **GUI**
  - **Tabs instead of Messages pages**: each module's chat texts are on a *Messages* tab of its own page, and the MESSAGES group is gone. The search box opens the tab that holds what it found.
  - **Sidebar regrouped**: SETUP, CHAT, SPAM FILTER, BOTS & RAIDS, MODERATION, RESULTS and HELP. Offline Protection sits under BOTS & RAIDS.
  - **Fewer pages under SETUP**: Command Replies is a tab of General Settings, and Discord Alerts and Windows Notifications are the *Discord* and *Windows* tabs of a new **Notifications** page. A deck key switches Discord with `tsModule` = `Discord off`, and the ticket area is *Notifications*.
  - **AutoMod always reports unban requests**: the *Unban Requests* card is gone; *On Unban Requests* under Notifications decides whether one reaches Discord or a Windows notification.
  - **The Link Filter has a page again**: Whitelisted Domains and Always Allowed moved there from General Settings.
  - **Default Action on General Settings**: the action the Message Filter, the Link Filter and Spam Scoring share moved there from the Message Filter page.
  - **Chat Modes rebuilt**: the Message Filter and Raid Protection each have a *Chat Modes* tab, in cards that answer one question each: When It Starts, Modes It May Use, How Long It Stays On (Shield Mode on Raid Protection) and What Happens. A sentence says what the numbers add up to, What Happens is a table with one row per kind of wave, and the mode names are translated.
  - **Each check's Score Hit sits in its own card** on the Message Filter (expert mode), and Raid Protection's *Action* card is at the top of its Detection tab.
  - **The page title stays put**: on every page the band with the title, the switch and the tabs stays at the top while the page below it scrolls, as on the Manual.
  - **Sidebar groups stay as you left them**: a collapsed group is still collapsed the next time the window opens, also after a Streamer.bot restart.
- **Open A Ticket lists every module**: LurkBot Filter, Chat Commands, Offline Protection, Deck Buttons and OBS Dock, and Notifications joined the area list.
- **Permits is now Permit**: the page, its Discord titles (*Permit — Permit Granted*), the *Permit Notify* group and the Deck name, so a key switches it with `tsModule` = `Permit on`.
- **Follow Protection is now FollowBot Protection**: the page, its Discord and Windows notification titles, the *FollowBot Protection Notify* groups, the ticket area, the Deck name (`tsModule` = `FollowBot Protection on`) and the action, `TwitchSentry-FollowBotProtection.cs`, imported as **FollowBotProtection**. Its settings keep their values.
- **BOTS & RAIDS has a colour of its own**: Raid Protection, FollowBot Protection, LurkBot Filter, Shared Bot List and Offline Protection are salmon instead of sharing the CHAT green.
- **Blocked and found accounts are files**: FollowBot Protection writes its blocks to `followbot-blocks.txt`, LurkBot Filter its finds to `lurkbot-finds.txt`, both in the Logs folder with a new file each month. The pages have an *Open Folder* button instead of the lists, and *Keep At Most* is gone. The lists an install already has move into the files the first time the settings window opens.
- **Raid Protection on Strict and Very strict acts on a single signal** when *Require Two Signals* is off: those steps now have a score threshold of 1.0. An install on either step takes it over with the next Save.

### 🐛 Fixed

- **Exclude Subscribers** somehow had no effect in some of the modules: they asked Streamer.bot for an argument that did not exist.
- **Exclude Followers fixed**: the follower list is pretty unreliable at times, so from now on, TwichSentry read from Twitch when Streamer.bot starts and kept in `Cache/followers.txt`, so an unfollow drops out there. A new follow counts the moment it arrives, unless FollowBot Protection takes the account for a bot.
- **First Message Only** on the Message Filter switched the account age check off completely; it runs on a viewer's first message again.
- **A damaged `configs.json`** opens the Damaged Files window again after a Streamer.bot restart, instead of the action failing silently.
- **Known Patterns keeps commas**: phrases such as "logo, emotes, sub badges" are no longer split into single words on Save.
- **Spam wording matches whole words**: "you won" no longer catches "you won't" or "you wonder". The shipped "you won" pattern is corrected too, also in an existing `spam.json`.
- **`!egadd` and `!vegadd`** find Streamer.bot groups again.
- **Reset Everything** puts a copy of the current state into Backups first.
- **Link Filter**: `evil.com\@youtube.com` is read the way a browser reads it and no longer passes as youtube.com.
- **Spam Learner**: pending suggestions are counted again on later runs, so they can become trusted and be applied automatically. Its fallbacks for History Lines, Min Doc Frequency and Decay now match the window.
- **Word Filter**: a Twitch sync that could not run waits 15 minutes before the next try instead of retrying on every message.
- **Shared Bot List**: a name added to Exclude Single Users is spared even when it was already queued.
- **Timeouts** are kept within Twitch's 1 second to 14 days; a value outside was refused and the message stayed.
- **Trusted Raiders** match the channel's login as well as its display name; "@name" entries in user lists work in every module.
- **Settings window**: closing it with ✕ asks before unsaved changes are lost; switching theme or language asks before saving them; a failed Save says so; Back Up Now and the profile buttons clear the unsaved-changes count
  - ☰ → Test Mode uses the duration in the box; custom slider values typed with a decimal comma are read correctly
  - Reset current page leaves the Word Filter's list alone; the AutoMod Categories tooltip lists the names Twitch sends.
- **Backups** include saved profiles and the Shared Bot List's record of its bans.
- **Saving merges chat edits**: a list changed by a chat command while the window was open keeps that change.
- **Upgrading from v3.x**: Repeated Characters keeps the score hit Caps had; a configs.json created by a chat command or a module carries the settings layout number; LurkBot Filter's Known Bot Days has its default without a Save.
- **Spam Filter**: regulars and Trusted Users are no longer reported to the Shared Bot List; "like, follow and sub" no longer counts as a list of goods for sale; a link behind `twitch.tv@` is read as the address a browser opens.
- **Word Filter**: an entry of only `*`, or a `/pattern/` that matches empty text, is refused instead of hitting every message; `/pattern/` entries with umlauts or accents match; `!bwadd`, `!bwremove` and `!nuke` keep a first word that starts with "!".
- **AutoMod**: test mode no longer raises Twitch Warn counts; a viewer restricted for repeated denials is not restricted again on every further one, or right after `!tsundo`; whitelist entries with umlauts or accents match.
- **Shared Bot List**: an account that is listed again after a removal stays banned instead of being lifted at the next update.
- **Spam Learner**: phrases such as "cheap viewers" can be learnt; long ordinary words, lines in capitals and a sentence's "!" are no longer read as codes or leetspeak; link-only messages teach their domain; nothing is applied automatically before the clean sample holds 100 messages; failed downloads wait half an hour.
- **Link Filter and Check Link**: a link in brackets or quotes, or with `_` in its address, is checked instead of skipped.
- **Parallel runs**: the undo list and the Shield Mode owner list are shared safely between modules, Twitch Warn counts a burst of messages one by one, and Check Link scans a link posted many times at once only once.
- **`!tsundo`** skips a timeout that has already run out instead of getting stuck on it.
- **Message Filter**: escalation chat modes still running at a Streamer.bot restart are lifted on time again.
- **Permit**: a request left unanswered for 12 hours is refunded, and the deck and the OBS dock stop showing it.
- **Deck**: picking a profile by hand ends a panic for good, so choosing Under Attack later is not taken for one
  - A permit from the removed-links list works when a viewer's display name differs from their login.

---

## v3.2.0-beta.1 - 2026-10-06

[Offline Protection, Lurkbotfilter, Wordfilter and more](https://github.com/aaskjer/TwitchSentry/releases/tag/v3.2.0-beta.1) · pre-release

### ✨ Added

- **ASCII art check**: the Message Filter can remove pictures drawn out of Braille dots (⣿⠄) or block and box characters (█▀═), from raids, bots and viewers alike. Off by default; a rule rather than a score, so regulars are caught too, while exemptions and permits still apply.
- **Fancy-font spam is read back**: letters from other alphabets that only look Latin (Cherokee, Lisu, Greek, Cyrillic, Canadian syllabics, boxed, circled and struck-through letters, invisible padding) are read as the letters they show before the spam lists are checked, in the Spam Filter, the Spam Learner and Raid Protection.
- **Telegram hand-off**: a Telegram bot named next to "tg" or "telegram" in a message selling viewers or followers counts as a destination, like "add me on Discord".
- **Underscores in phrases**: a space in a list phrase also matches an underscore, so `stream promotion bot` finds `STREAM_PROMOTION_BOT`.
- **Word Filter**: a new module with its own action and page. Your own list of blocked words and phrases, matched as whole words and through their disguises (lookalike letters, `h4te`, `h a t e`, `haaaate`), with `*` wildcards and `/patterns/`. Each entry can have its own action, run out on its own, and be put on Twitch's own Blocked Terms; the two lists stay in step both ways. Its Discord alerts have their own group on the Discord Alerts page: caught words, nukes and Twitch sync changes.
- **`!nuke <phrase> [seconds]`**: removes every message with that phrase from the last stretch of chat, by default with a timeout for each sender, and keeps the phrase blocked for a few minutes. One `!tsundo` takes the whole nuke back.
- **`!bwadd` / `!bwremove` / `!bwlist`**: the Word Filter's list from chat, with options for a time, Twitch and the action. `!bwlist` only says how many words there are in chat. (Moderators only)
- **Five more Message Filter checks**, all off by default: repeated words, symbol spam, long messages, mass mentions and Zalgo text (a rule, like ASCII art).
- **Ban Evasion** on the AutoMod page: acts on Twitch's ban-evader rating with a restriction, a ban or a report, written to the Action Log and Discord, and undone with `!tsundo`.
- **Unban requests**: posted to Discord with what TwitchSentry's logs say about the account beside the request.
- **About & Links** got reworked to highlight credit where credit is due, starting with testers and translators, stoshy89 (testing) and dutchyray (Dutch).
- **Offline Protection**: a new page for now under SETUP and action (**OfflineProtection**, triggers *Stream Offline* and *Stream Online*). Puts chat into the modes you pick when the stream ends (emote-only by default; sub-only, follower-only, slow mode, Shield Mode) and lifts exactly those when you go live. Off by default.
- **LurkBot Filter**: a new FILTERS page and action (**LurkBotFilter**, trigger *Present Viewers* with *Live Update* ticked). Looks up accounts sitting in chat whose name has a bot wave's shape (5 letters, 2 digits by default) and reports or bans the ones with a bare profile made on a known bot day (2024-05-05 by default) or on the same day as several others. Each account once, every ban undone with `!tsundo` won't happen again; Discord and Windows notifications of its own. Off by default, Report Only when on.
- **Discord alerts for Offline Protection**: *Chat Modes On* when the stream ends and *Chat Modes Lifted* when it goes live, with any mode Twitch would not switch; own switch *On Chat Modes Switched* on the Discord Alerts page.
- **Deck buttons for LurkBot Filter and Offline Protection**: both modules can be switched with `tsModule`, and `tsLurker` sets LurkBot Filter to `report`, `ban` or `toggle`. The OBS dock lists both modules and has a *LurkBot Action* switch and button.
- **Pause Queues** on Raid Protection: the Streamer.bot queues you name (text-to-speech, alerts) are paused while a harmful raid is being stopped and resumed, optionally cleared, when the raid window ends.
- **Deck buttons for Always Allowed and AutoMod**: `tsAllow` switches any of the twelve Always Allowed links, `tsAutoMod` sets AutoMod to deny, allow or toggle. The OBS dock has both too, in an *Always Allowed* section and as *AutoMod Action* under Modules.
- **✕ on Recent Actions in the OBS dock**: takes one entry off the undo list without asking Twitch; `tsForget` does the same from a key.
- **Own Discord switch for `!tsundo`**: *On Undo via !tsundo* under *Chat Commands Notify*, separate from config changes. An install keeps what *On Config Changes via Chat Commands* said until it is changed.
- **Test message for Discord Alerts**: *Send A Test Message* posts one message to the webhook in the box, before saving and with Discord Alerts off too, and says what Discord answered.
- **Permits from a deck button and the OBS dock**: `tsPermit` grants a link permit the way `!permit` does (`last` for the viewer whose link was removed most recently, `@name` for anyone, seconds optional). The dock lists running permits with their time left and the links the Link Filter removed, each with *Grant Permit* and ✕.
- **Channel Points permits can wait for you**: *When A Self-Permit Is Redeemed* on the Permits page grants at once or waits for a deck button; waiting requests show in the dock's Permits list with *Grant Permit* and ✕ (refuse, points back), and `tsPermitDeny` refuses from a key.
- **How this works on every page**: each page has a one-line explanation under its title.
- **Every Discord alert as a Windows notification**: Windows Notifications has the same switches as Discord Alerts, all off by default and independent of Discord. What one module reports within a few seconds arrives as one notification.

### 🔧 Changed

- **Repeated characters have their own switch**: `aaaaaaa` and `!!!!!!!` moved out of the caps check into the new Repetition Spam card. An install keeps what its caps switch said, and a stretched letter no longer counts towards the caps ratio as well.
- **Group names on Discord Alerts and Windows Notifications lead with the module**: *Chat Commands Notify* instead of *Notify Chat Commands*.
- **Six editable OBS dock buttons**: Test Mode and Raid Protection became buttons of their own you can change, and a button can now hold an Always Allowed switch or AutoMod Action. A dock from before keeps its four and gets Test Mode and Raid Protection as five and six.
- **The sidebar group SPAM is now SPAM FILTER.**
- **AutoMod Action and LurkBot Action sit under their module** in the OBS dock, on a rail, and fade while the module is off; the button editor lists them the same way.
- **Unbans on Twitch reach the undo list**: when a moderator unbans a viewer or lifts a timeout on Twitch, the entry drops off Recent Actions and `!tsundo` by itself.

### 🐛 Fixed

- **Undo on a Recent Actions row takes back that row**: before, it took back the viewer's newest entry, and did nothing on a `!nuke` row.
- **Message Filter timeouts and bans no longer read `({reason})`**: the reason in the spam wording is now filled in with what the message tripped.
- **No more "Unable to convert ... Emote ... to String" log errors**: the Message Filter and the Spam Filter read Streamer.bot's emote list as a list, so emotes in a row are counted again and emote names are no longer scanned as words.

---

## v3.1.0 - 2026-09-30

[OBS Dock support!](https://github.com/aaskjer/TwitchSentry/releases/tag/v3.1.0)

### ✨ Added

- **OBS dock**: ☰ → *Set Up OBS Dock* writes a page for OBS's *Docks → Custom Browser Docks* with the panic button, four big buttons of your own (profiles by default, set up with ✎), test mode, Raid Protection, every module and exemption, and Undo for the last five actions, in sections that fold away. It talks to Streamer.bot's WebSocket Server and runs `[TS] - Deck`.
- **Deck keys that show what they switched**: `tsTitle` (`auto`, or words of your own with `{state}`, `{profile}`, `{until}`, `{last}`, `{name}`) and `tsColor` on a Stream Deck key.
- **`tsState`**: a deck press that changes nothing and only writes where everything stands, for the dock or a status key.

### 🔧 Changed

- **Action Switch keys follow the real state**: after a press a Stream Deck switch key shows the side that is true, and a press that failed flips it back.
- **Panic button that ends again**: `tsPanic` switches to Under Attack and arms Raid Protection, and the next press puts back every setting as it was before and disarms it. The dock's panic button works this way.
- **[TS] - Decks Support** changed to `[TS] - Deck`

---

## v3.0.0 - 2026-09-26

[Next big step: Github integration, Community support and more](https://github.com/aaskjer/TwitchSentry/releases/tag/v3.0.0)

### ✨ Added

- **Share With Others...: a complete translation file.** For a language TwitchSentry does not have yet, or to bring an existing one up to date after an update added new texts. Pick the finished file and the form on GitHub opens ready for it.
- **Windows Notifications page** (Setup): Windows notifications for a new TwitchSentry release and for a deck button that could not do what it was asked (both on by default), and for what a deck button just did (off by default), with a master switch and **Show A Test Notification**. They show while the settings window is closed too, carrying TwitchSentry's icon once the window has cached it. A profile never carries these switches.
- **Viewer pronouns in chat messages.** With **Use Viewer Pronouns** on (General Settings → Behavior, off by default), `{pronoun:he|she|they}` in a message picks the first form for he/him, the second for she/her and the third for they/them or anyone not known on pronouns.alejo.io. Every other set there (xe/xem, fae/faer, it/its, …) gets the first form in its own words: *He is* becomes *Xe is*. Works in every message about a viewer (`{user}`, or `{target}` for votes), offered as a chip under each one. Looked up through Streamer.bot's own Pronouns integration.
- **Manual page** (Help): the longer explanations behind the settings cards, page by page, and a list of every chat command. A **?** in a card's corner opens its section, and **← Back to …** returns to the page where you left it. Short *How this works* texts moved there; longer ones stay on the card in a shorter form. Home's *Manual* link opens this page, and the page links to the online manual. Set-up traps (the Channel Points queue setting, a test notification Windows holds back) stay visible on their card.
- **Two new notices in the settings window:** a TwitchSentry command that is missing from Streamer.bot's Commands tab, and a **Flood Repeat** below 3 (Message Filter and Raid Protection), where ordinary writing like **he*ll*o** or *!!* already counts as character spam.

### 🔧 Changed

- **Discord alerts read the same in every module.** The action is one word in capitals: DELETED, TIMEOUT, BANNED, WARNED, RESTRICTED, BLOCKED and so on, instead of a mix of *DELETE*, *Message deleted* and *Timed out*. A refusal reads *TIMEOUT REFUSED*. Titles name the module as the window does (*Link Filter — Action Taken*, *Check Link — Malicious Link*), and values like `VT malicious=3` read as *VirusTotal: 3 malicious*.
- **Discord Alerts** is drawn in Discord's own blurple instead of purple, so it no longer reads like the Twitch pages (AutoMod, Twitch Warn).
- **Suggest a better translation** moved from *Share With Others...* into *Report...*, under *Which part is it about?* → *A translation*. Fixing one text that reads badly is a bugfix, not something shared with others.
- **The filters no longer hold each other up.** A message now belongs to the first filter that acts on it, and the others leave that one message alone. Before, while any filter was busy (AutoMod with a held message too), every other filter skipped every other viewer's message.
- **Check Every Posted Link scans only while the Check Link module is on**, as the Check Link page says.
- **The list of domain endings comes from IANA** in every module, so links on internationalised endings (such as *.рф*) are recognised.
- **A new action-log.txt and violation-log.txt every month.** The month before stays in the Logs folder as *action-log-2026-09.txt* and so on, and nothing is deleted. Action Log and Violation Log show the current month, Home's all-time count still includes the earlier ones, and the Spam Learner reads back across the change of month.
- **The whisper notice names the switch it means:** *General Settings → Behavior: 'Allow Whisper Commands'*, *Check Link → Scans Someone Asks For: 'Allow Whisper'*, or both, instead of only *Whisper commands are on*.

### 🐛 Fixed

- **`!tsundo` in chat no longer depends on Allow Chat Commands.** With that switch off, it answered *This command is not available here*; the switch is about editing TwitchSentry's lists from chat, and who may undo is still the Streamer.bot command's own permission.
- **`!tsundo` and a deck's undo** wrote the original action's timestamp straight into the *Issued* field of the action log (and the Discord alert) as a raw UTC value instead of local time, so it could show a date that did not match the rest of the entry, especially close to local midnight. It is converted before it is logged now.
- **Check Link no longer reports on a message TwitchSentry has removed.** With *Check Harmful Domains* on, a link the Link Filter had just deleted was still scanned and could end in "link check timed out for ... — could not complete analysis" in chat. A message any module deleted, or whose author it timed out or banned for it, is now skipped, and a scan that was already running stays quiet.
- **A command in front of a message no longer gets it past the filters.** Any viewer could post a link or spam unchecked by starting with `!wladd`, `!checklink` or another command word. Only a viewer's `!checklink` request is left to Check Link, while Check Link is on.
- **Shield Mode events are seen again** on the FollowProtection action, and on RaidProtection while Raid Protection is off, so *Lift Shield Mode Automatically* no longer switches off a Shield Mode you raised yourself.
- **Twitch Warnings no longer switch the Spam Learner off.** With them on, removed messages never reached the learner or the Violation Log.
- **The Link Filter removes a link before the Spam Learner runs**, not after, so the link no longer stays in chat while the learner works.
- **AutoMod with Twitch Warnings on** posts its deny notice, Discord alert and action-log line again, for restricted users too.
- **Check Every Posted Link** no longer scans one message's links for another, or answers a posted link as if somebody had asked, when two link messages arrive together.
- **Twitch Warn** counts warnings under the account id even when the trigger carries none, and a message starting with `!` no longer escapes the warning ladder.
- **A conversation-scam timeout or ban** is now marked as removed for Check Link and can be undone by user id.
- **`!checklink` with Check Link off** no longer logs an error; with it on and no key, the error is logged once per session.
- **First start:** the settings window fetches the stop words and the list of domain endings itself instead of showing two notices that they are missing.
- **Raid Protection** posts its disarmed message once, not once per path that noticed the window ending.
- **`!wladd`** no longer turns every domain down when the Link Filter wrote the shared domain-ending cache.

---

## v2.1.0-beta.2 - 2026-09-18

[Small fixes and adjustments](https://github.com/aaskjer/TwitchSentry/releases/tag/v2.1.0-beta.2) · pre-release

### ✨ Added

- **Twitch Warn: Warning Escalation card.** The escalation settings moved out of *Behavior* into a card of their own, with:
  - **Restrict** as a third choice in the **Escalation Action** dropdown: the viewer stays in chat, but their messages only reach the moderators. Its chat message is *Restriction (Escalated)* on the Warn Messages page.
  - **Monitor From The Final Warning:** the final warning also flags the viewer as monitored on Twitch.
  - **Count Warnings From Moderators:** warnings given in Twitch (`/warn`, viewer card) count towards escalation but never escalate on their own; TwitchSentry's own warnings are not counted twice.
  - `!tsundo` and the deck's `tsUndo` lift restrictions and monitoring. A restriction shows in Discord as *Restricted*, a final warning with monitoring as *Monitored from now on*.

### 🔧 Changed

- The update notice offers the newest release, stable or pre-release, so a beta install is no longer pointed at the older stable one. A beta's notice carries **Ignore Betas**: from then on only stable releases are offered, and a newer stable one takes the notice's place at once. *Show hidden notices again* in the ☰ menu brings betas back. `updateChannel` is removed.
- **Spam Feed card:** *Share With Other Streamers...* sits beside *Receive New Entries*, in the same tile style.

---

## v2.1.0-beta.1 - September 2026

This pre-release is no longer among the releases on GitHub; the releases after it carry everything below.

### 🔒 Security

- A profile never carries a credential: webhook addresses and API keys are left out of an export and refused in an import.

### ✨ Added

- Profiles in the ☰ menu: Relaxed, Balanced, Strict, Under Attack and Just Chatting switch the sensitivity and what goes
  with it in one click. Your own settings can be saved under a name, shared and imported, and each profile lists what it
  would change before you pick it.
- Deck buttons: the action `[TS] - Deck` switches profiles, modules, exemptions and test mode, arms Raid Protection and
  undoes the last action from a Stream Deck or a Streamer.bot Deck.
- The spam feed: new viewer-selling sites and phrases reach the block lists without a new version. 'Receive New Entries'
  switches it off, and an entry you delete stays deleted.
- 'Share With Others...': block list entries, profiles and better translations go to GitHub through a form that is filled
  in already.
- Twitch Warn: Restrict as a third escalation action, monitoring from the final warning, and warnings given by moderators
  can count.
- A Home page, the first page of the window.
- Suggestions are approved where they are listed.
- 'Report...' in the ☰ menu opens a bug or an idea on GitHub with your setup filled in.
- Discord alerts: ten switches where there were three, wording that reads as a sentence, a burst arrives as one message,
  and alerts for an allowed AutoMod message and an expired permit.

### 🔧 Changed

- The Action Log is always written.
- The block lists carry the July 2026 Stop The Bots list and seven more viewer-selling domains.
- Spam Filter: a new account that asks to be added on Discord, or pitches several goods in one message, is caught.
- Always Allowed moved to General Settings and is split by whose link it is, with twelve switches.
- Raid Protection has one name everywhere, Follower Protection is called Follow Protection, and page names are English in
  every language.
- Pre-releases are announced to every install and can be ignored with one click.

### 🐛 Fixed

- A YouTube channel whose name only starts with yours no longer counts as yours.
- Discord alerts from Follow Protection are sent in the right character set.
- A moderation action Twitch refused is no longer reported as done.
- A settings window left open no longer undoes changes made outside it on its second save.
- An unreadable settings file no longer keeps the window from opening, and the window cannot be open twice.

---

## v2.0.0 - 2026-09-05

[(Major) GUI Redesign, improving reliability and new Follower Protection!](https://github.com/aaskjer/TwitchSentry/releases/tag/v2.0.0)

### ✨ Added
- GUI Redesign helping users to understand all functions more quickly.
  - Module header bands with a working master switch.
  - **Sections are cards, and dependency is visible.** Rows that hang off a switch are indented under it with a rail down their left, a switch that owns rows says *controls 3 settings*, and each section heading carries its own state — *3 of 7 on*.
  - **Every page opens the same way**, with the explanation folded behind *How this works* and no longer set in italic. Switches are filled blocks in a grid, tiled by sub-group where a card has several.
  - **Sections grey out when the switch they hang off is off** — the slow-mode delay under a disabled slow mode, and so on. This replaces several warnings that only appeared after saving.
  - Easy & Expert Mode for settings.
- **Test mode** finally. Nothing is deleted, timed out or banned. It ends by itself after five minutes, and the deadline is a timestamp rather than a flag, so a chat cannot be left unguarded by forgetting.
- **Backup & Restore**, under Help. A dated folder of ordinary files, not a zip.
- **Status Log**, under Results. Displays everything that normally went to the streamer.bot log and would be hard to find.
- **Sensitivity presets on all three scoring pages.** Each step drops a whole column of real numbers into the page — thresholds *and* the limits that decide whether a check fires. **Normal is character for character what ships**, and a sixth stop, **Custom**, keeps your own column safe.
- AutoMod now also has a working test mode. Somehow slipped through the last time.
- **Raid Protection disarms itself.** `Disarm()` was only reachable from a chat message, so a raid at the end of a stream left follower-only on until the streamer undid it in Twitch. A watcher lifts it when the window expires.
- **Raid and escalation state survive a restart.** Window, raider, active chat modes and the Message Filter's escalation are persisted; the next event rearms the watcher or disarms outright.
- **Refused AutoMod verdicts are logged.** Deny and approve return values were thrown away, so chat, Discord and the log all reported messages still sitting in Twitch's queue. The missing `moderator:manage:automod_messages` scope is now named.
- **New reply "File Could Not Be Read"** (`sccFileUnreadable`) — sent when a chat command could not read `configs.json` or `spam.json` and therefore changed nothing.
- **Follower Protection** is a new action filter that block and report accounts of follower waves. Since this Filter is considered WIP for now, it does report by default, rather then take action immidiately. If you're satisfied with it, you can activate it in the settings.

### 🔧 Changed
- **Every check on the Message Filter and Raid Protection is its own verdict.** All four hits weigh **1.5**, which is exactly the threshold at Normal, so crossing one is the whole answer there and above; Relaxed and Very relaxed still ask for two. **Require Two Signals** restores the pairing.
- **A young account is a risk factor, not evidence.** It multiplies whatever else the message tripped instead of scoring on its own, so a viewer under thirty days old is no longer actionable on their first message. **Act On Account Age Alone** restores the old behaviour.
- **Regulars need more evidence than strangers**, the way Spam Scoring always worked: sixty messages in your chat halves the score before it is measured.
- **Defaults loosened, and the modules agree with the window.** Raid velocity 3 → 5 per 10s, raid timeout 10 min → 1 min, sub-only and emote-only opt-in. The fallbacks compiled into each module disagreed with what the window ships and now match. Existing values are migrated only where untouched.
- **Raid Protection defaults to Delete, not Timeout.** A check that can be wrong about who it is looking at should lead with the answer you can take back.
- The window rewrote each file wholesale from its load-time state, rolling back whatever chat commands or the Spam Learner had written meanwhile. Disk wins where the window changed nothing; your own edit always wins.
- **The Spam Filter no longer skips replies.** Messages sent with the reply button returned early, which put the normal way of talking to the streamer outside the advert model and the conversation-scam arc entirely.
- **The swarm gate matches whole words, and phrases only.** Substring matching made "GO CHEAP OR GO HOME" a bot wave. Bare tokens and stop-words are left to the Spam Filter, which weighs them against the rest of the message.
- **The community lexicon rebuilds once a minute at most.** The Spam Filter's own `clean-log.txt` append bumped the mtime, so every message re-tokenised up to 2 MB on the chat thread — worst exactly during a flood.
- **Link Filter and Spam Filter honour the global Reply In Chat.** Unticking it silenced two modules while these two carried on announcing every removal.
- **English is a published translation like the other four.** It was pinned as "built in", so a correction to the English wording reached nobody. `en.json` is versioned and downloaded like the rest, and sits *under* the chosen language, so an incomplete translation falls back to current English rather than compiled-in text.
- **The language index is fetched once per window open.** Three separate 8-second fetches ran on the thread that builds the window; on a network that drops requests that was half a minute of blank screen, every open.
- **The rainbow is no longer a menu entry.** Click the theme entry twice quickly. It is also no longer saved: it lasts as long as the window it was found in, and the `Egg` key is gone from `configs.json`.
- **Two log lines moved from warning to info** — the conversation-scam verdict and Check Link's harmful-link verdict. A warning here means TwitchSentry could not do something; both are it working.
- **Restricted-user log lines are prefixed `[TwitchSentry/AutoMod]`**, so they land under AutoMod in the Action Log.
- **Buttons size to their label**, so "Speichern & Schließen" no longer renders as "Speichern & S…". The escalation-order tooltips and the X's tooltip are gone; the ladder and the X explain themselves.

### 🐛 Fixed
- Rare case a switching the theme or the language could crashed the window.  The build-time lists were never emptied between openings, so the second window set properties on the first one's controls, on a thread that no longer existed. Cleared at the start of every build.
- **Two in-memory maps grew without limit.** The Message Filter's trust counter only ever swept entries at one message or below, so a chat where everyone had spoken twice was never trimmed, and it kept exactly the entries worth dropping. Lowest counts go first now; the Spam Filter's chatter map goes by age.
- **Switching the Flood check off switched the other three off with it.** `repeat` was the only decisive category and it is produced inside Flood, so caps and emotes could then only act together. A caps or emote hit at 0.75 could not reach the strictest threshold of 0.80 at any setting either.
- **A young account was counted twice** — the Account check added its own 1.0 before the ×1.5 multiplier, so a new viewer posting an emote wall came out at 2.63 instead of 0.75.
- **Spam talked its way into the regular discount.** The counter behind it rose on every message the module scored, the spam included, so a bot was a "regular" by its 61st emote wall. Only a clean message counts toward the tier now.
- **The conversation-scam detector was switched off for regulars**, silently and before a word was read — and these accounts sit in a channel for hours on purpose to earn exactly that standing. A familiar face now walks four beats instead of three, each one logged.
- **Raid Protection timed out a viewer for their community's raid catchphrase.** Swarm was decisive on shape alone, and by shape a crowd with one catchphrase is a bot wave. **Only Act On Known Spam Wording** now requires the message to match this channel's own lists, and the swarm bar scales with the raid.
- **A stretched word was deleted as "known spam wording".** `(.)\1{6,}` sat in the shipped Custom Patterns, and a signature hit at exactly the threshold was the whole verdict. Character flooding is the Message Filter's job at 0.75; the pattern is out and a repeat-only match is ignored where it is read.
- **A Message Filter that can never act now says so**, and the old warning was calibrated to a model that no longer exists — with Flood off it counted caps and emotes as two and stayed quiet in the exact case that prompted this.
- **The sensitivity sliders looked broken and reached only the threshold.** Nothing showed the product they wrote, and "Very strict" left a caps check still waiting for 65 %. `SensitivityFactor` is gone from all three modules, and schema 4 bakes the old multiplier into the stored threshold.
- **Every list in `spam.json` grew by its own defaults on each save.** `PopulateObject` appends rather than replaces, so ten custom patterns had become 57 and 49 keywords 205 — the same entries five times over, and five times the regex work per message.
- **The escalation chat-mode defaults disagreed** between the window and the Message Filter: the window promised sub-only and emote-only on while the module read them off, and follower-only the other way round.
- Chat Commands read and wrote outside one file gate, so a settings save landing between the two silently discarded the entry it had just confirmed.

---

## v1.4.1-beta.1 - 2026-08-21

[(Beta) - Conversation, Design, Selling, Discord detection and updated defaults](https://github.com/aaskjer/TwitchSentry/releases/tag/v1.4.1-beta.1) · pre-release

#### Viewer and Follower-Selling Domains

Added detection for the following 12 domains associated with viewer- and follower-selling services:

- `bigfollows`
- `boostmap`
- `botrush`
- `eliteviewers`
- `streamrise`
- `mystrm`
- `addviewers`
- `yourfollows`
- `yourfollowz`
- `followonbot`
- `skintrevor`
- `streamviewers`

The impact is immediately measurable. For example:

- `boostmap.ru gives you viewers today`
- `Check out mystrm.store for followers`

These messages previously scored `0.00` and now correctly score `1.00` for the relevant destination category.

#### Design and Discord Detection

Added separate `Design` and `Discord` categories.

The following unambiguous pitches are decisive on their own, including when used by a new viewer:

- `I work with streamers`
- `Professional logo designer`
- `Artwork for streamers`
- `Show you my previous work`
- `Check my portfolio`
- `Kindly chat me on Discord`

The following phrases remain indicators only and require a second category before any action is taken:

- `Logo designer`
- `Graphic designer`
- `Custom art`
- `Logo banner`
- `Channel branding`
- `My previous work`
- `See my work`
- `Design your logo`
- The six Discord-related variants
- `Send me a whisper`

#### Viewer and Follower Phrase Matching

Improved phrase matching by adding:

- `Cheap view`
- `Cheap follow`

This now covers the following variations more reliably:

- `View`
- `Viewer`
- `Follow`
- `Follower`
- `Follows`

Also added support for:

- `Best viewers`
- `Best followers`
- `Real viewers`

### Added Detection Category

#### Social Engineering / Conversation Spam

Added a new `Approach` category for social engineering and conversation-based spam.

This category is intentionally weaker than a normal category to reduce false positives.

#### Detection Rules

- A single beat never triggers anything on its own. Rapport is friendly by definition.
- Two different beats within the configured time window add the `Approach` category as an indicator only.
- The `Approach` category still requires a second category before any action is taken.
- A curious viewer who asks several questions while also complimenting the overlay will therefore receive, at most, one category.
- Three beats are decisive when `pitch` is included and is the most recent beat.
- The following sequence is considered unambiguously malicious:

```text
Questioning → Criticism → Pitch
```

There is no harmless interpretation for this sequence in the context of the detector: the sender first asks questions, then points out or creates a problem, and finally presents an offer.

#### Direction-Aware Detection

Beat direction now matters, rather than simply checking whether all beats occurred.

A beat only counts when it appears after the preceding beat in the sequence. For example:

```text
"Your overlay is great" today
"I'm actually a designer" next week
```

This does not trigger the sequence because the messages do not form a valid directional progression within the relevant context.

#### Trust-Level Handling

The existing trust-level behavior remains unchanged.

Regular viewers with 25 or more messages never lose trust based solely on indicators. A trusted viewer must explicitly attempt to sell or promote something before the detector can take action.

Also some other fixes i missed in the major update, they will ship to the next stable.

---

## v1.4.0 - 2026-08-20

[(Major Update) Changes are always fun right?](https://github.com/aaskjer/TwitchSentry/releases/tag/v1.4.0)

`Check Link` was reading a good deal of ordinary conversation as web addresses, and paying a scanning service for the same answer over and over. This release teaches it what a link actually looks like, and lets it remember what it has already been told.
Permits were built for one viewer at a time and trusted a sleeping timer to end them. This release is about making them hold several people at once, end on their own, and finally deliver the Channel Points feature the settings window has been advertising.
It also works through the switches that were saved but never read by anything. AutoMod's own on/off box was one of them — and a single AutoMod decision could quietly take the Link Filter, the Spam Filter and Check Link down with it for the rest of the stream.

### ✨ Added

- Self-permits actually work now. The settings window has offered **Allow Self-Permit**, a duration and a Reward ID for some time, but nothing read them — turning it on probably did nothing at all. Redeeming the reward now grants a permit, and the points should come back whenever it cannot: the viewer already holds a permit, or the feature is switched off. Set the reward up with **Skip Reward Requests Queue** turned OFF, which is what allows Twitch to refund it; a reward that skips the queue is spent the moment it is redeemed. A successful redemption is marked complete instead of sitting in the queue, and a redemption from some other reward pointed at the same action is left strictly alone — Still considered WIP, so if it still doesn't work, i'm sorry.
- Several viewers can hold a permit at the same time, each with its own countdown, so permits granted at different moments end at different moments. Previously the second one was refused outright until the first ran out.
- `!EndPermit @user` ends one viewer's permit. With no name it now ends *every* active permit and says how many, because there can be more than one — the default text of the "Permit Active" message has been updated to say so.
- **Max Permit Duration Seconds**, on the Permits page, cuts back any longer time a moderator types, and any default or self-permit duration set above it. There is a hard ceiling of 86400 seconds whatever you configure. Without it, `!Permit @user 600000` handed out a week of immunity, and a large enough number overflowed into a negative delay that threw — leaving the permit set with nothing left to clear it.
- A mistyped name is now refused. `!Permit @jhon` used to succeed silently and permit nobody, leaving the moderator sure it had worked. The account is checked first, and the reply uses the viewer's own capitalisation. If the lookup itself fails, the permit is granted anyway — an API hiccup must never block a real one.
- Check Link now remembers a verdict instead of asking again. A raid where thirty accounts paste the same link used to be thirty separate lookups, which on VirusTotal's free allowance (four a minute, five hundred a day) meant running out of quota part-way through the raid — and the messages after that point went unscanned. It is now one lookup, reused for the rest. Every one of those messages is still deleted and still reported: only the asking is skipped. **Cache Scan Results** and **Scan Cache Minutes** on the Check Link page control it, an hour by default. Nothing inconclusive is remembered, so a scan that timed out or hit a rate limit is always retried.
- **Max Links Per Message**, on the Check Link page, limits how many links out of one message are scanned. One message pasted full of them could otherwise spend an entire day's allowance on its own, and hold up moderation while it worked through them. Three by default, and repeats of the same link in one message no longer count twice.
- Malicious links are now written out unclickable. When the bot reports a bad link it posts it as `example[.]com` rather than as a working address. It is a moderator, so nothing filters what it says, and repeating a live scam link back into chat — seconds after deleting the message that carried it — handed it out again from an account your viewers trust. **Defang Links In Chat**, on the Check Link page, turns this off if you would rather they stayed clickable.
- The two whispered Check Link replies can now be edited and translated. *Check Unavailable* and *No Link Found* were fixed English text with no way to change them; they sit under **Whispered Replies** on the Scan Messages page.

### 🐛 Fixed

- One AutoMod decision could switch off the rest of the moderation. While TwitchSentry is acting on a message it sets an internal marker, and the Link Filter, the Spam Filter and Check Link all stand down while they can see it. AutoMod set that marker and — on the deny path, which is the one it takes by default, never handed it back. From the first held message it denied, those three modules ignored every message in chat until AutoMod happened to approve one, which for most channels means the rest of the stream. Every way out of the module now returns the marker, including one that fails part-way through, and the handover to Twitch Warn is the only case that keeps it, because Twitch Warn is what gives it back.
- A restricted user's held message could sit in Twitch's queue forever. With Twitch Warn switched on, a message held from a restricted user was neither approved nor denied: the viewer got their warning and the message stayed pending, waiting on a moderator nobody had told. It is denied now, the same as on the ordinary AutoMod path.
- AutoMod could release a marker it never took. A held message from an exempt viewer, or one Twitch sent through without a message id, cleared the marker on its way out — which handed a message another module was still working on to everyone else at once. Those exits leave it alone now.
- "Use AutoMod" now switches AutoMod on and off, and it starts off. The tickbox on the AutoMod page was saved but never read by anything: the module approved and denied Twitch's held messages whether it was ticked or not. It is read now, and it ships unticked, so if you rely on TwitchSentry handling held messages for you, tick it once before your next stream — otherwise those messages go back to waiting for a moderator. Nothing else on that page changed.
- "Use MessageFilter" has been removed. Every check on that page already had its own switch — Account Check, Caps Check, Emote Check and Flood Check — and a module-wide one sitting on top of them only made "it is on but nothing happens" harder to work out. Unticking those four is what silences the module now. **If you had the master switch off, those four decide again, and all four are on by default, so look at the Message Filter page before your next stream if you want it to stay quiet**.
- *Use Flood Filter* and *Flood Score Threshold* have been removed. Neither was ever read by anything, so both were settings you could change with no effect whatsoever. The flood filter has always been governed by **Flood Check Enabled** and **Score Threshold** on the Message Filter page, which is where it stays.
- The `Link Filter` page is gone, and its settings moved to the pages that own them. Check Harmful Domains and its four notification tickboxes are on the Check Link page now, under "Behavior On Harmful Domains" — the module that actually does the scanning. Action On Violation and Timeout Duration moved to the top of the Message Filter page: they were never link-only settings, the Link Filter, the Spam Filter and the Message Filter have always shared them, which is what Action On Violation's description says now, in all five languages, instead of talking only about links. Whitelisted Domains stays where it has always been, on General Settings. Every value carries over untouched; only where you click to change it has moved.
- Eight Raid Protection settings start working. Caps Ratio, Caps Min. Length, Caps Flood Repeat, Emote Ratio, Emote Min. Count, Sub-Only Mode, Emote-Only Mode and Combine Slow Mode could all be changed in the window, but the value was thrown away the moment you pressed Save, the module never saw it and always used its built-in default. They are saved and read properly now, so if you had moved any of them away from their defaults expecting an effect, this is the update where they finally take it: **check the Raid Protection page before your next stream**. Anyone who left them alone sees no change at all, because the built-in defaults and the window's defaults were the same numbers.
- A permit could outlive the countdown that was meant to end it. Ending a permit relied on the action sitting on a sleeping thread for the whole duration; if that was interrupted, the permit stayed active indefinitely. Each permit now carries its own expiry and stops applying the moment it runs out, whether or not anything is left to clean it up. The action no longer holds a thread while a permit is running, either.
- Permits are matched by login as well as display name, so a viewer whose display name is not simply their login in different capitalization is now recognized.
- A permit no longer stops the malware scan. With **Check Harmful Domains** on, a permitted viewer's links are still sent to Check Link. A permit means "you may post a link here", not "skip the safety check".
- Voting looked for the broadcaster under an argument name no other module uses, so the check never once fired, and Twitch does not report the broadcaster as a moderator either. The vote ran to completion and announced the timeout in chat, even though Twitch would never carry it out. The broadcaster and the bot account are now read from Streamer.bot's own accounts, the way the other modules do it.
- Votes arriving together could be lost, or act twice. Voting kept its tally in one variable and read, changed and wrote it back without a lock, alone among the modules that carry state. Two `!vote` messages in the same instant both read the same tally and one overwrote the other, so a vote went missing; at the threshold, both crossed it and fired two bans and two chat announcements. The tally is now updated under a lock, and cleared the moment it is reached.
- A vote against an unverifiable name is now refused. If the account lookup came back empty (a typo, or Twitch not answering) every exemption was skipped in silence, so a moderator, VIP or subscriber could be voted out, and a misspelled name collected votes toward a timeout that would land on nobody. Unlike a permit, where a failed lookup grants anyway rather than block a real viewer, a vote-kick is a punishment: it now declines rather than proceed with none of its guards checked.
- Voting's Allow Ban now really bans. If you have it ticked, a successful vote-kick used to time the viewer out anyway, and only banned when Timeout Duration also happened to be exactly 0 — an undocumented pairing. The tickbox is now the whole switch, so an install that has been quietly timing people out will start banning them. Untick it if a timeout is what you wanted.
- Voting settings are held to sane values. Required Votes of 0 made the first `!vote` succeed on its own, a Time Window of 0 expired every vote before anyone could join it, and a Timeout Duration past 14 days is more than Twitch accepts. Each is now clamped as it is read.
- Check Link scans far less of your chat. It was treating any two words joined by a full stop as a web address, so "hi there. how are you", "built it with Node.js" and "z.b. so wie gestern" were each sent off to be scanned — about twenty seconds of the bot doing nothing else, and one call against your daily allowance, for a greeting. It now checks the ending against the real list of domain endings, the same one the Link Filter uses. Real links are unaffected.
- Shortened links were being checked as the wrong link. Check Link folded every address to lower case before asking about it. Shortener codes are case-sensitive, so `bit.ly/AbC` and `bit.ly/abc` lead to different places — the verdict that came back could be for a link nobody had posted. It also meant no lookup ever matched, so every link was submitted afresh each time it appeared.
- A slow scanning service could stall the bot for minutes. None of the calls Check Link makes had a time limit, so an unresponsive service held the queue for a hundred seconds a time, and nothing else was moderated meanwhile. Every call now gives up after ten seconds. Running into VirusTotal's rate limit is also recognised for what it is, rather than logged as an error and retried into the same wall.
- Setups using only IPQS could never report a link as clean. With no VirusTotal key configured, every scanned link came back as "unknown" no matter what IPQS said. A clean IPQS verdict is now a clean verdict.
- The VirusTotal API key boxes ship pre-filled with a row of x's as a placeholder, and that counted as "configured" — so a fresh install with scanning switched on fired a doomed request at VirusTotal for every link in chat. The placeholder is now treated as empty, and the module says so plainly instead. Relatedly, a valid IPQS key that happened to contain an x no longer triggers a false "still the placeholder" warning in the window.
- Whispering the bot a link does nothing while Check Link is switched off. The whisper route used to ignore the module's own on/off switch and scan anyway.
- Also the GUI went through a little restyling and i hope you like it as i do

### 🌍 Translations

TwitchSentry's settings window speaks German, Spanish, French and Brazilian Portuguese, with English as the reference every other file is measured against. All of it lives in the `Language` folder.

If you find a string that reads wrong, or awkward, or is still English where it shouldn't be, a correction is genuinely welcome! And so is a new language! Nothing about it needs a developer: the files are plain text, one English sentence to one translated sentence.

---

## v1.3.1 - 2026-08-14

[Another day, another Patch with a lot fixes somehow not showed up till now...](https://github.com/aaskjer/TwitchSentry/releases/tag/v1.3.1)

### ⚠️ Read this before updating

**Expect fewer deletions.** Four kinds of perfectly ordinary message were being removed and are now left alone. If your chat is emote-heavy, or speaks anything other than plain English, you will notice the difference straight away.
Nothing was loosened for actual spam. Every spam message we tested against — viewer-selling, gift-code scams, disguised links — is still caught, and still with the same score it had before.

### ✨ Added

- The link filter now tells you *why* it removed a link. Until now its alert showed the link and the message but never what made that text count as a link in the first place, so if you disagreed with a deletion there was nothing to go on. Alerts now read **user → action → links → reason → message**, and the Action Log has matching columns.
-  The reason is usually the domain ending that was recognised, such as `.moi` or `.de`. Two others can appear, and each explains a lot at a glance:
  - **Your allow-list is empty** — which is why *every* link is being removed, not just this one.
  - **The list of known domain endings could not be loaded** — the filter then treats anything merely shaped like a web address as one, which accounts for a sudden run of strange deletions.

### 🐛 Fixed

- A message of nothing but 🔥 or 😂 was being deleted even when MessageFilter was off, with a stated reason that made no sense. It only ever hit people chatting from Android or iPhone, because phones send real emoji while desktop chatters mostly send Twitch's own emote names. The `SpamFilter` now ignores emotes completely — emoji, Twitch emotes, flags, skin tones, all of it — and a message that is nothing but emotes is skipped entirely. Genuine emote spam is still handled by the message filter's emote check, which is built for exactly that.
- Ordinary sentences were mistaken for hidden web addresses, because a word followed by a dot, a space and a domain ending is one of the ways people disguise a link and also how every sentence in every language is written. A great many domain endings double as everyday words: **de, to, me, us, io, au, eu, ca, ai**. The filter now works out whether that word is being used as a word, and lets the sentence stand when it is. Disguised links are still caught: an address that ends the message, or one using an ending nobody writes as a word, is treated exactly as before.
-  German, French, Spanish, Turkish and similar chat could be flagged purely for having accented letters. Real tricks — lookalike letters borrowed from other alphabets, wide decorative text — are caught exactly as before.
- One very common way of hiding a link was never caught at all. Written as "discord (.) gg", it went straight through. Not any more.
- Spelling a keyword out with emoji between the letters used to defeat the filter completely. It now reads as the word it is.

### 🔧 Changed

- A keyword like "ai" was firing on "said" and "again"; "de" fired on "werden". A keyword now has to start at the beginning of a word. Word *endings* still behave exactly as before, so "viewer" still catches "viewers" and "follow" still catches "followers".
  **Worth knowing:** a keyword no longer matches inside a compound word, which mostly affects German. If you count on a short keyword being found inside a longer joined-up word, add that longer word to your keyword list too.
- A keyword that is just a common word in some language would match almost every message, so it is skipped and a note explaining why goes into the log. Words people choose as keywords on purpose — promo, cheap, viewers, discord, telegram and the like — are never skipped. The keyword list TwitchSentry ships with is unaffected.
- Raid Flood webhook notifications got split into 2 separate embeds, one for the `ARMED` messages and one for `Actions Taken` to be able to disable them separately, which wasn't possible first.
- Some other minor fixes.

### 📝 Notes

- Nothing in your settings needs changing. No setting was added, renamed or removed.
- The link filter's two new columns stay empty for everything already in your Action Log, and fill in from the next action onwards.

---

## v1.2.2 - 2026-08-13

[Hotfix - it's always something...](https://github.com/aaskjer/TwitchSentry/releases/tag/v1.2.2)

* Emotes coming from phones (iphone/android) won't get blocked anymore as obfuscated spam.
* `Reply in chat` is now `true` by default.
* `Emote Min. Count` in `MessageFilter` is raised from 4 to 6 as default.

---

## v1.2.1 - 2026-08-12

[A round of fixes for things that looked like they worked but didn't](https://github.com/aaskjer/TwitchSentry/releases/tag/v1.2.1)

### ⚠️ Read this before updating

Four fixes change what TwitchSentry actually does. None of them need you to touch your config, but if any of these were set, chat behaviour will change on the next message.

**"Ignore Shared Chat" was doing nothing somehow, but now it works.**
Messages from other streamers' viewers during a Shared Chat session were *always* skipped, whatever the toggle said. If you had it switched **off**, those viewers were still being ignored; they will now be moderated like your own chat. Leave it on to keep the old behaviour.

**Twitch Warn and Spam Filter were ignoring your exclusion lists.**
Both read `excludedUsers` / `excludedGroups` in a way that always came back empty, so every user on those lists was still being warned and still being caught by the spam filter. Both now honour the lists — expect **fewer** actions from these two modules if you had exclusions set.

**Lists written one-per-line were silently broken.**
The GUI has always said "one per line", but every module split on commas only — so a list written across several lines was read as one nonsense entry that matched nobody. Newlines now work everywhere. If you wrote your exclusions or whitelisted domains one per line, they were doing **nothing** before and will start taking effect now.

**Flood violations get their own wording.**
Timeouts and bans triggered by message flooding were posting the spam/advertising text. They now use the four `ff…` messages, which were in `messages.json` all along but unused. Check **Messages → Filter Messages** if you had customised the spam wording and want the flood wording to match.

One cosmetic fix: a few log lines were filed under the wrong module name (Spam Filter writing as `LinkFilter`, Twitch Warn as `SpamFilter`). That's corrected, so the Action Log's module dropdown will show slightly different entries for new lines than for old ones.

### ✨ Added

- **Rebuilt settings navigation.** The old two-level tab bar (six tabs, three of which opened a second row of tabs) is replaced by a grouped sidebar with 27 pages across 7 sections — Setup, Filters, Spam, Modules, Messages, Results and Help.
- **Search.** Filter the sidebar by page name, section, setting label or setting key. `Ctrl+F` jumps to the box, `Esc` clears it.
- **Collapsible sections.** Click a section header to fold it away; it shows how many pages it's hiding. The page you're on stays visible so you never lose your place, and searching temporarily expands everything without disturbing what you folded.
- **Messages moved to their own section.** Eleven pages, one per module, instead of a "Messages" block buried at the bottom of every settings page.
- **Clickable placeholder chips.** All 87 message fields list their available placeholders underneath; click one to insert it at the cursor. Every chip was checked against the module that sends the message, so nothing is advertised that wouldn't actually be filled in.
- **Unsaved-changes counter** in the button bar, and **Cancel** now asks before discarding.
- **Reset Page** — restores just the page you're looking at to its defaults, leaving everything else alone.
- **Pre-save sanity checks.** Eleven checks warn about combinations that won't do what you expect — scanning switched on with a placeholder API key, a Discord webhook with no URL, raid protection with every chat mode disabled, and so on. You can always save anyway.
- **Folder buttons** on the Action Log and Suggestions toolbars.
- **New editable settings:** the four flood timeout/ban messages (`ffTimeoutReason`, `ffTimeoutMessage`, `ffBanReason`, `ffBanMessage`) now appear under **Messages → Filter Messages**.

### 🔧 Changed

- **`sccUnknownField` is now actually sent.** Whisper a `!`-prefixed command TwitchSentry doesn't recognise and you get this reply, with `{validFields}` filled in from the real command list. It only applies to whispers — an unrecognised command typed in chat never reaches the script, because Streamer.bot only fires the action for commands it knows. Its default text now reads "Unknown command" rather than "Unknown field"; a customised message is left untouched.
- **Exemption tooltips corrected.** They claimed to be "a global default for all modules". They now name the six modules that actually implement them, and note that Check Link and Permits don't moderate at all while Voting keeps its own separate list.
- **Config is cached in the modules that run per message.** Check Link, Link Filter, Raid Protection and Twitch Warn were re-reading *and* re-parsing `configs.json` and `messages.json` for every single chat message. They now re-read only when the file actually changes, matching what Message Filter and Spam Filter already did. Most noticeable during a raid.
- **Settings window** is wider (940px) to fit the sidebar.
- **Switching theme no longer discards edits.** It used to save only the theme flag, throwing away anything typed on other pages; it now saves the whole window first.
- **Suggestions and Action Log columns size to their content** and scroll sideways instead of being squeezed until the text is cut off. Columns are also draggable now.

### 🐛 Fixed

- **Chat Commands didn't compile.** `SendDiscordWebhook` referenced an `HttpClient` belonging to a different class in the same file. Discord alerts for config changes could never have worked.
- **Check Link and Voting never created the `Logs` folder** before appending to it. On a fresh install neither wrote to `action-log.txt` at all until some other module happened to create the folder first.
- Removed a duplicated, unreachable permission check in Chat Commands.
- Two log lines shipped with a literal `[TwitchSentry/<Module>]` placeholder instead of a module name.

### 🧹 Removed

Dead code, none of it reachable: Raid Protection's entire unused state-tracking block (enum, key and both accessors), `DenyWithWarn()` in AutoMod, `SaveMessages()` in Chat Commands, `GetState()` in Message Filter, `EnsureDir()` and three unused fields in Voting, five never-assigned `_ignoreSharedChatGuests` fields, and the Action Log's Spam Learner column profile — which could never fire, because the Spam Learner writes to `violation-log.txt` and never to `action-log.txt`.

### 📝 Notes

- Nothing in your `configs.json`, `messages.json` or `spam.json` needs changing. No settings were renamed or removed.
- Spam Learner entries still don't appear in the Action Log. The column layout for them existed but was never reachable, so it was removed rather than left as a stub — if you'd like the learner to write there, that's a small addition for a future release.

---

## v1.2.0 - 2026-08-11

[New GUI & New Features](https://github.com/aaskjer/TwitchSentry/releases/tag/v1.2.0)

* Moved from beta to stable
* Reworked GUI
* Fixed some minor typos
* Fixed some minor bugs

---

## v1.1.2-beta.2 - 2026-08-01

[Spam Learner overhaul, performance and other fixes](https://github.com/aaskjer/TwitchSentry/releases/tag/v1.1.2-beta.2) · pre-release

### 🧠 SpamLearner changes

- The spam learner now only looks at messages that were flagged for their actual content (a keyword match, a spam pattern, a blocked link) — not messages flagged for behavior like posting too fast, using excessive caps, or having a brand-new account. Behavior and vocabulary are different things, and mixing them was the main cause of unrelated, everyday words getting suggested as "spam."
- Using a moderator command (`!checklink`, `!wladd`, etc.) — or any other command you've set up in Streamer.bot had rare chances of being flagged. There's no longer risks being scanned as regular chat or fed into the learner anymore.
- Broadcaster and bot accounts are automatically recognized and excluded, both from moderation scanning and from ever having their name learned as a spam term — no manual setup required.
- A new `Ignore Terms` list lets you permanently block any word from ever being suggested (game titles, mod nicknames, anything you know isn't spam).
- The spam learner now keeps a small, size-capped sample of ordinary chat in the background, so it can recognize when a word is just common everyday vocabulary rather than something spam-specific.
- Messages containing gift-code-style strings now boost the confidence of everything mined from them, making genuine scam messages easier to spot.
- Google, YouTube, Twitch, Discord, Steam, and similar platforms can no longer be auto-suggested as blocked domain endings.

### 🔒 Command & Account Safety

- TwitchSentry now reliably recognizes every command it — and Streamer.bot — knows about, so using a command never accidentally triggers moderation action against you.
- Your broadcaster and bot accounts are automatically exempt from all scanning modules (Spam Filter, Message Filter, Link Filter), even if the bot account isn't set as a moderator.
- Fixed a gap where a message starting with `!` could skip spam scanning entirely, regardless of its actual content.

### 💬 Discord Alerts

TwitchSentry can send moderation alerts directly to a Discord channel via a webhook — deletions, timeouts, bans, raid escalations, spam-learner activity, and more, configurable per event type in the Discord Mod Notifications tab. This release improves how those alerts look:

- Alerts now include the TwitchSentry icon.
- Each alert is broken into clearly labeled fields (User, Action, Score, Triggers, Message, etc.) instead of one dense block of text, making them much faster to read at a glance.

### 🎨 Tooltips & GUI Rework

- Every tooltip across every settings tab has been rewritten in plain language, so you can configure TwitchSentry confidently without needing to understand how it works under the hood.
- Some tabs and child tabs got renamed and newly sorted
- Default window size changed being bigger

### ⚡ Performance

Account-age lookups and spam-detection pattern matching aswell some other lookups are now cached instead of being recomputed on every single chat message.

---

## v1.1.2-beta.1 - 2026-07-28

[Beta Update](https://github.com/aaskjer/TwitchSentry/releases/tag/v1.1.2-beta.1) · pre-release

I decided to start beta releases for testing purposes

* Merely to comply with the latest streamer.bot beta releases

---

## v1.1.1 - 2026-07-28

[Service Update](https://github.com/aaskjer/TwitchSentry/releases/tag/v1.1.1)

* Updated to run again fully on streamer.bot stable 1.0.4. Didn't expected issues with compiling in beta.
* Updated notification handle for stable and beta

---

## v1.1.0 - 2026-07-24

[Ignore Shared Chat, Raid Filter and more](https://github.com/aaskjer/TwitchSentry/releases/tag/v1.1.0)

- `Ignore Shared Chat` added to `General` tab. All chat filters now detect Twitch Shared Chat sessions and ignore messages from guest broadcasters' channels (`isFromSharedChatGuest` with source-ID fallback). Viewers from partnered streams can no longer be accidentally moderated or warned.
- `RaidFilter` (new script) added to `Chat Filter` tab. A stricter flood layer armed automatically by incoming raids for a configurable window. Includes per-user velocity/duplicate checks, cross-user swarm detection (multiple accounts posting near-identical messages), a minimum-raid-viewer gate for friendly raids, window extension while spam continues, and its own action defaulting to timeout. Respects users that are vip, sub or exempt for any reason based on your settings in `General`.
    - `RaidFilter` selects Twitch chat modes based on the dominant spam pattern of the wave (emote spam → slow first, coordinated messages → follower-only first, caps floods → emote-only first), applies them on first violation or optionally on arm, and lifts them automatically when the raid window expires.
- `MessageFilter` restructured. Mode selection diagnostics, New debug log line showing pattern, candidates, enabled modes, active modes, and the chosen mode on every escalation trigger.
Changed
    - `Progressive escalation` — If a spam wave punches through an active chat mode and re-crosses the violation threshold, EscalationGuard now activates the next suitable mode on top instead of only extending the window (e.g. emote wave: slow mode first, follower-only added on the second trigger).
- `Settings GUI` New `Flood` section in the `Message Filter` tab, new `Raid Filter` tab. Also the content of `Mass Spam Filter` was merged back to `Message Filter` as splitting it didn't meet my expectations i had in mind.
- Some minor fixes, tooltip rewrites and typos ironed out.
- Up to date with streamer.bot 1.0.5 beta.

### Important
This update adds *a lot* of new options! Make sure to run the GUI check the default settings and hit save once!
As always: hover with your mouse over options > tooltips explain the functions
Also as always: please let me know about issues :)

---

## v1.0.5 - 2026-07-21

[Updated GUI and added Mass Spam Protection](https://github.com/aaskjer/TwitchSentry/releases/tag/v1.0.5)

* Updated the GUI: `Link Filter` is now a child tab of `Chat Filter`.
* Fixed some typos.
* Updated the Update notification window.
* Added `Message Filter` and `Mass Spam Filter` as Child tabs to `Chat Filter`.
`Message Filter` and `Mass Spam Filter` are one action! `Mass Spam Filter` won't work if `Message Filter` is disabled.
The reason why i separated it into two action was, that `Mass Spam Filter` servers a more global approach, like for Raids or bot waves, while `Message Filter` is basically more single user focused but both rely on the same scoring.
Both scan messages of all users for typical attention spam like emotes or capitalized letters. It filters also accounts that are too young.
Enabled `Mass Spam Filter` escalates violations into enabling chat modes like slowmode or subonly mode.

| Dominant pattern  | Preference order | Why |
|--|--|--|
Emote spam | slow → follow → sub | emote-only is explicitly excluded — it would legalize the spam
Young-account wave | follow → sub → slow | follower-only locks out fresh bot accounts entirely
Caps/char flood | emote-only → slow → follow → sub | emote-only makes text spam physically impossible; if that's too drastic for you, disable its bool and slow mode takes over

So basically, you enable the modes you want to use and the script itself decides the best way by the pattern and score it reads.

---

## v1.0.4 - 2026-06-25

[v1.0.4 - Hotfix](https://github.com/aaskjer/TwitchSentry/releases/tag/v1.0.4)

* Minor fixes
* Update notification fix

---

## v1.0.3 - 2026-06-21

[v1.0.3 - Bugfixes and Enhancements](https://github.com/aaskjer/TwitchSentry/releases/tag/v1.0.3)

* Fixed: Forgot to replace some placeholder Tooltips and Labels.
* Fixed: `[TS] - ChatCommands` responded to any command in whisper messages even unrelated ones.
* Fixed: `CheckLink` blocked other Scripts by occuping SentryState for too long.
* Fixed: Rare chance `CheckLink` would block others scripts and set SentryState to an unusable state if a user tries to run with no API-Key specified.
* Fixed: In `LinkFilter`, if `Check On Harmful Domains` was enabled, `CheckLink` still wouldn't run if the user has not enabled the module itself.
* Added New Checkboxes to `LinkFilter` and `CheckLink` if the script should notify on suspicious and malicious domains.
* `CheckLink` can now be used via whisper with `!CheckLink <domain>` (Your bot account needs to have a validated email and phone number on twitch).
* `Use IPQS` is not active on default anymore.
* Some Code-Cleanup and Typos.

---

## v1.0.2 - 2026-06-17

[v1.0.2 - Important Bugfixes](https://github.com/aaskjer/TwitchSentry/releases/tag/v1.0.2)

* Fixed: In `LinkFilter` some domains and subdomains got ignored while in the whitelist because of some logic errors.
* Fixed: The `CheckLink` command was not specified in `LinkFilter` and any message starting with  `!` blocked `LinkFilter` from working.
* Fixed: `AutoMod` - The `TwitchWarn` logic was commented out for testing purposes and wasn't reactivated.
* Updated some tooltips
* SentryState wasn't properly set in some actions and silently failed in many places.
* New action: `[TS] - ChatCommands` now you or your mods can modify entries in the  `configs.json` again from chat or whisper again

```
WhitelistDomains
!WLAdd <Term>
!WLRemove <Term>
!WLList

VoteExcludedUsers
!VEUAdd <userName>
!VEURemove <userName>
!VEUList

autoModWhitelist
!AMAdd <Term>
!AMRemove <Term>
!AMList

keywords
!KWAdd <Keyword>
!KWRemove <Keyword>
!KWList

spacedUrlTlds
!TLDAdd <TLD>
!TLDRemove <TLD>
!TLDList
```
Note: Commands can be edited for chat but are hardcoded for whisper messages due to twitch quirks

---

## v1.0.1 - 2026-06-05

[v1.0.1 - Minor Bugfixes and Adjustments](https://github.com/aaskjer/TwitchSentry/releases/tag/v1.0.1)

* Added a Whitelist to `AutoMod` so it automatically allows messages with words or phrases found that are considered harmless.
* `TwitchWarn` is now also wired up to `AutoMod`. If a users message is removed, the user also receive a warn.
* Minor bugfixes and fixed typos.

---

## v1.0.0 - 2026-06-04

[Release](https://github.com/aaskjer/TwitchSentry/releases/tag/v1.0.0)

Initial release of the successor of TwitchLinkGuard. Same same, but different.
