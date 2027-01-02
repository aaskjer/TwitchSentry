"""Tests for submission.py.

    python -m unittest discover -s .github/scripts

The tickets here are rendered the way GitHub renders an issue form - a heading per field, the value
under it, "_No response_" for an empty one - and the workflow's calls to git and gh are recorded
rather than made, so nothing touches GitHub.
"""

import io
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
import urllib.error
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import submission as s  # noqa: E402

REPO_ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
TEMPLATES = {
    "spam": os.path.join(REPO_ROOT, ".github", "ISSUE_TEMPLATE", "share-spam-list.yml"),
    "profile": os.path.join(REPO_ROOT, ".github", "ISSUE_TEMPLATE", "share-profile.yml"),
    "translation": os.path.join(REPO_ROOT, ".github", "ISSUE_TEMPLATE", "share-translation.yml"),
    "language": os.path.join(REPO_ROOT, ".github", "ISSUE_TEMPLATE", "share-language.yml"),
}
LABEL = {"spam": "share: spam list", "profile": "share: profile", "translation": "share: translation",
        "language": "share: language"}
TICKED = "- [X] Nothing above is a chat message, a username, or anything else that identifies a person."


def render(pairs):
    return "\n\n".join("### %s\n\n%s" % (label, value if value else "_No response_") for label, value in pairs)


def ticket(kind, pairs, number=42, state="open"):
    return {"number": number, "state": state, "body": render(pairs), "labels": [{"name": LABEL[kind]}],
            "user": {"login": "somestreamer"}, "created_at": "2026-09-14T12:00:00Z"}


def workspace(feed=None, en=None, chat_en=None):
    root = tempfile.mkdtemp(prefix="ts-submission-")
    os.makedirs(os.path.join(root, "Feed"))
    os.makedirs(os.path.join(root, "Language", "Chat"))
    with open(os.path.join(root, "Language", "Chat", "index.json"), "w", encoding="utf-8") as f:
        json.dump([{"code": "en", "name": "English"}, {"code": "de", "name": "Deutsch"}], f)
    with open(os.path.join(root, "Language", "Chat", "en.json"), "w", encoding="utf-8") as f:
        json.dump(chat_en if chat_en is not None else {"__version": 1, "@{user}, please slow down": "@{user}, please slow down"}, f)
    with open(os.path.join(root, "Feed", "spam.json"), "w", encoding="utf-8") as f:
        json.dump(feed or {"schema": 1, "version": 1, "lists": {"spamDomains": ["smmgen"]}, "retracted": {}}, f)
    with open(os.path.join(root, "Language", "index.json"), "w", encoding="utf-8") as f:
        json.dump([{"code": "en", "name": "English"}, {"code": "de", "name": "Deutsch"},
                   {"code": "pt-BR", "name": "Portugu\u00eas (Brasil)"}], f)
    with open(os.path.join(root, "Language", "en.json"), "w", encoding="utf-8") as f:
        json.dump(en if en is not None else {"Save": "Save"}, f)
    return root


def spam_pairs(entries, context="", version="v2.1.0", privacy=TICKED):
    return [("Entries", entries), ("Where did it show up?", context), ("TwitchSentry version", version),
            ("Before you submit", privacy)]


def profile_pairs(name="Small chat, strict links", purpose="For small English chats.", settings=None, raw=None,
                  privacy="- [X] The profile came from TwitchSentry's own export and holds no key, webhook or list of people."):
    if raw is None:
        export = {"twitchSentryProfile": 1, "name": name, "created": "2026-09-14T10:00:00Z", "twitchSentry": "v2.1.0",
                  "settings": settings if settings is not None else {"spamScoreThreshold": 1.0, "discordWebhookEnabled": True,
                                                                     "timeoutDurationSeconds": 300, "autoModCategories": []}}
        raw = json.dumps(export, indent=2)
    return [("Profile name", name), ("What is it for?", purpose), ("Profile file", "```json\n%s\n```" % raw),
            ("Before you submit", privacy)]


def translation_pairs(language="Deutsch (de)", english="Save", current="Speichern!", suggestion="Speichern", why="",
                      where="The settings window", texts=None):
    # where=None: a ticket opened before the form asked where the text shows; texts=None: one from before the list.
    several = [("Several texts at once", "```json\n%s\n```" % (texts if isinstance(texts, str) else json.dumps(texts))
                if texts else "")] if texts is not None else []
    return ([("Where does the text show?", where)] if where is not None else []) + [
        ("Language", language), ("The English text", english), ("What it says now", current),
        ("What it should say", suggestion)] + several + [("Why is it better?", why)]


def sample_language_file(count=25, prefix="Word"):
    """A file with enough texts to pass the not-a-language-file check, none of them in the tiny en.json
    workspace() writes by default - a test that wants some of them to count as coverage passes its own en."""
    return {"%s%d" % (prefix, i): "Vertaling%d" % i for i in range(count)}


def language_pairs(name="Nederlands", code="nl", credit="", file_url="https://github.com/user-attachments/files/9999999/language.json",
                   file_text=None, translates="The settings window",
                   privacy="- [X] This is my own translation of TwitchSentry's English text, or one I checked myself - "
                           "not unread machine output."):
    if file_text is not None:
        file_field = file_text
    elif file_url:
        file_field = "[language.json](%s)" % file_url
    else:
        file_field = ""
    return ([("What does the file translate?", translates)] if translates is not None else []) + [
        ("Language name", name), ("Language code", code), ("Credit (optional)", credit),
        ("Language file", file_field), ("Before you submit", privacy)]


class TemplatesMatchTheScript(unittest.TestCase):
    def test_every_heading_the_script_reads_is_a_label_in_its_form(self):
        for kind, path in TEMPLATES.items():
            with open(path, encoding="utf-8") as f:
                text = f.read()
            labels = set(re.findall(r"^\s+(?:- )?label:\s*(.+?)\s*$", text, re.M))
            for _, label in s.FIELDS[kind]:
                self.assertIn(label, labels, "%s has no field labelled %r" % (os.path.basename(path), label))

    def test_every_form_carries_the_label_the_workflow_routes_on(self):
        with open(os.path.join(REPO_ROOT, ".github", "workflows", "community-submissions.yml"), encoding="utf-8") as f:
            workflow = f.read()
        for kind, path in TEMPLATES.items():
            with open(path, encoding="utf-8") as f:
                text = f.read()
            self.assertRegex(text, r'(?m)^labels:\s*\["%s"\]\s*$' % re.escape(LABEL[kind]))
            self.assertEqual(s.KIND_BY_LABEL[LABEL[kind]], kind)
            self.assertIn("'%s'" % LABEL[kind], workflow)

    def test_the_workflow_closes_tickets_for_the_branch_the_script_opens_pull_requests_into(self):
        with open(os.path.join(REPO_ROOT, ".github", "workflows", "community-submissions.yml"), encoding="utf-8") as f:
            workflow = f.read()
        self.assertIn("branches: [%s]" % s.SUBMISSION_BRANCH, workflow)
        self.assertIn("github.event.pull_request.base.ref == '%s'" % s.SUBMISSION_BRANCH, workflow)
        self.assertIn("startsWith(github.event.pull_request.head.ref, 'submission/')", workflow)
        self.assertTrue(s.TICKET_BRANCH.match("submission/42"))

    def test_the_language_dropdown_offers_exactly_the_published_languages(self):
        with open(TEMPLATES["translation"], encoding="utf-8") as f:
            text = f.read()
        offered = re.findall(r"^\s+- .*\(([A-Za-z-]+)\)\s*$", text, re.M)
        with open(os.path.join(REPO_ROOT, "Language", "index.json"), encoding="utf-8-sig") as f:
            index = json.load(f)
        self.assertEqual(sorted(offered), sorted(e["code"] for e in index))

    def test_every_chat_language_can_be_picked_in_the_dropdown(self):
        with open(TEMPLATES["translation"], encoding="utf-8") as f:
            offered = set(re.findall(r"^\s+- .*\(([A-Za-z-]+)\)\s*$", f.read(), re.M))
        with open(os.path.join(REPO_ROOT, "Language", "Chat", "index.json"), encoding="utf-8-sig") as f:
            chat = set(e["code"] for e in json.load(f))
        self.assertTrue(chat <= offered, "chat languages missing from the dropdown: %s" % sorted(chat - offered))

    def test_the_window_offers_the_answers_the_script_reads_as_chat(self):
        with open(TEMPLATES["translation"], encoding="utf-8") as f:
            self.assertRegex(f.read(), r"(?m)^\s+- %s\s*$" % re.escape(s.CHAT_TEXT))
        with open(TEMPLATES["language"], encoding="utf-8") as f:
            self.assertRegex(f.read(), r"(?m)^\s+- %s\s*$" % re.escape(s.CHAT_FILE))
        gui_path = os.path.join(REPO_ROOT, "TwitchSentry-GUI.cs")
        if not os.path.exists(gui_path):
            self.skipTest("the window's source is not in this checkout")
        with open(gui_path, encoding="utf-8-sig") as f:
            gui = f.read()
        self.assertIn('"%s"' % s.CHAT_TEXT, gui)
        self.assertIn('"%s"' % s.CHAT_FILE, gui)


class ReadingTheTicket(unittest.TestCase):
    def test_values_come_from_under_their_headings(self):
        values = s.parse_form(render(spam_pairs("spamDomains: smmgen")), s.FIELDS["spam"])
        self.assertEqual(values["entries"], "spamDomains: smmgen")
        self.assertEqual(values["context"], "")
        self.assertEqual(values["version"], "v2.1.0")
        self.assertTrue(s.is_checked(values["privacy"]))

    def test_a_missing_heading_reads_as_none(self):
        values = s.parse_form("### Entries\n\nspamDomains: smmgen", s.FIELDS["spam"])
        self.assertIsNone(values["version"])

    def test_windows_line_endings_are_read_the_same(self):
        values = s.parse_form(render(spam_pairs("a: b\nc: d")).replace("\n", "\r\n"), s.FIELDS["spam"])
        self.assertEqual(values["entries"], "a: b\nc: d")

    def test_a_json_textarea_loses_its_fence(self):
        self.assertEqual(s.unfence("```json\n{\"a\": 1}\n```"), "{\"a\": 1}")

    def test_a_fence_outlasts_every_backtick_run_inside_it(self):
        fenced = s.fence("x ```` y")
        self.assertTrue(fenced.startswith("````` text\n"))
        self.assertTrue(fenced.rstrip("\n").endswith("`````"))


class SpamWording(unittest.TestCase):
    def setUp(self):
        self.root = workspace({"schema": 1, "version": 2,
                               "lists": {"spamDomains": ["smmgen"], "strongKeywords": ["botrush"]},
                               "retracted": {"keywords": ["old offer"]},
                               "shipped": {"releases": ["v1.0.1", "v2.0.0"],
                                           "lists": {"keywords": ["cheap"], "spamDomains": ["streamboo"]}}})

    def build(self, entries, **kw):
        return s.build("spam", ticket("spam", spam_pairs(entries, **kw)), self.root)

    def test_entries_are_stored_the_way_installs_store_them(self):
        r = self.build("spamDomains: NewSite\nhandoffPhrases:  !add me on discord \nhandoffphrases: add me on discord\n\n"
                       "keywords: old offer")
        self.assertEqual(r.problems, [])
        self.assertEqual(r.document["entries"], {"keywords": ["old offer"], "spamDomains": ["newsite"],
                                                 "handoffPhrases": ["add me on discord"]})
        self.assertNotIn("counts", r.document)
        self.assertEqual(r.document["twitchSentry"], "v2.1.0")
        self.assertEqual(r.path, "spam/42.json")
        self.assertEqual(r.title, "Spam wording from #42 (3 entries)")

    def test_entries_already_in_the_feed_are_left_out(self):
        r = self.build("spamDomains: smmgen\nspamDomains: newsite")
        self.assertEqual(r.document["entries"], {"spamDomains": ["newsite"]})
        self.assertIn("Already in the feed", r.summary)

    def test_nothing_new_opens_no_pull_request(self):
        r = self.build("spamDomains: smmgen\nstrongKeywords: BotRush")
        self.assertIsNone(r.document)
        self.assertEqual(r.nothing_new, {"spamDomains": ["smmgen"], "strongKeywords": ["botrush"]})

    def test_defaults_a_release_shipped_are_left_out(self):
        # An install that started on an older version still carries that version's defaults, so the
        # window may offer one; the feed could never hand it over.
        r = self.build("keywords: !Cheap\nspamDomains: streamboo\nspamDomains: newsite")
        self.assertEqual(r.document["entries"], {"spamDomains": ["newsite"]})
        self.assertIn("| `keywords` | 0 | 0 | 1 |", r.summary)
        self.assertIn("Built-in defaults of a TwitchSentry release", r.summary)
        self.assertIn("spamDomains: streamboo\nkeywords: cheap", r.summary)
        self.assertIn("and the defaults releases shipped", r.summary)

    def test_a_default_is_not_a_default_in_another_list(self):
        r = self.build("strongKeywords: cheap")
        self.assertEqual(r.document["entries"], {"strongKeywords": ["cheap"]})

    def test_nothing_but_known_entries_and_defaults_opens_no_pull_request(self):
        r = self.build("spamDomains: smmgen\nkeywords: cheap")
        self.assertIsNone(r.document)
        self.assertEqual(r.nothing_new, {"spamDomains": ["smmgen"]})
        self.assertEqual(r.already_shipped, {"keywords": ["cheap"]})

    def test_a_feed_without_the_shipped_block_is_not_claimed_to_be_checked(self):
        r = s.build("spam", ticket("spam", spam_pairs("spamDomains: newsite")), workspace())
        self.assertIn("has no `shipped` block yet", r.summary)
        self.assertNotIn("and the defaults releases shipped", r.summary)

    def test_an_entry_retracted_before_is_kept_and_pointed_out(self):
        r = self.build("keywords: old offer")
        self.assertEqual(r.document["entries"], {"keywords": ["old offer"]})
        self.assertIn("Retracted from the feed before", r.summary)

    def test_mistakes_are_reported_by_line_and_nothing_is_built(self):
        r = self.build("spamDomains: smm gen\nnot a list line\ncustomPatterns: (a+)+$\nstrongKeywords: bot")
        self.assertIsNone(r.document)
        self.assertEqual(len(r.problems), 4)
        self.assertTrue(r.problems[0].startswith("Line 1: `smm gen` is not a bare site name"))
        self.assertIn("Line 2 is not written as `list: entry`", r.problems[1])
        self.assertIn("Line 3: `customPatterns` is not one of the lists", r.problems[2])
        self.assertIn("Line 4: `bot` is shorter than 4 characters", r.problems[3])

    def test_the_privacy_box_has_to_be_ticked(self):
        r = self.build("spamDomains: newsite", privacy="- [ ] Nothing above is a chat message")
        self.assertTrue(any("not ticked" in p for p in r.problems))

    def test_too_many_entries_in_one_ticket(self):
        r = self.build("\n".join("keywords: filler phrase %d" % i for i in range(s.MAX_ENTRIES + 1)))
        self.assertTrue(any("one ticket takes up to" in p for p in r.problems))

    def test_quoted_text_cannot_break_out_of_its_code_span(self):
        r = self.build("spamDomains: bad`site")
        self.assertIn("`bad'site`", r.problems[0])

    def test_the_context_goes_into_a_fence(self):
        r = self.build("spamDomains: newsite", context="raid ``` @someone")
        self.assertIn("```` text\nraid ``` @someone\n````", r.summary)


class Profiles(unittest.TestCase):
    def setUp(self):
        self.root = workspace()

    def build(self, **kw):
        return s.build("profile", ticket("profile", profile_pairs(**kw)), self.root)

    def test_an_export_is_accepted_and_only_its_known_parts_are_kept(self):
        r = self.build()
        self.assertEqual(r.problems, [])
        self.assertEqual(r.document, {"twitchSentryProfile": 1, "name": "Small chat, strict links", "twitchSentry": "v2.1.0",
                                      "purpose": "For small English chats.", "issue": 42, "submittedBy": "somestreamer",
                                      "submittedAt": "2026-09-14T12:00:00Z",
                                      "settings": {"spamScoreThreshold": 1.0, "discordWebhookEnabled": True,
                                                   "timeoutDurationSeconds": 300, "autoModCategories": []}})
        self.assertEqual(r.path, "42.json")

    def test_the_stored_file_is_a_profile_the_window_imports_as_it_is(self):
        # ReadProfileFile wants the marker, a settings object and a name, and passes over everything else.
        document = self.build().document
        self.assertEqual(document["twitchSentryProfile"], 1)
        self.assertIsInstance(document["settings"], dict)
        self.assertEqual(document["name"], "Small chat, strict links")
        self.assertEqual(list(document)[0], "twitchSentryProfile")

    def test_the_custom_slider_stops_an_export_carries_are_accepted(self):
        # The four Dictionary<string, double> settings. Ticket #9, the first profile shared for real, was
        # turned away over exactly these, empty or filled.
        r = self.build(settings={"mgCustomPreset": {"mgScoreThreshold": 0.8, "mgMinAccountAgeDays": 14.0},
                                 "rfCustomPreset": {}, "fgCustomPreset": {"fgScoreThreshold": 2},
                                 "spamCustomPreset": {"spamScoreThreshold": 1.75}})
        self.assertEqual(r.problems, [])

    def test_a_custom_slider_stop_holding_anything_but_numbers_is_turned_away(self):
        for value in ({"mgScoreThreshold": "high"}, {"mgScoreThreshold": True}, {"mgScoreThreshold": {"x": 1}},
                      {"not a name": 1}, [0.8], "0.8"):
            r = self.build(settings={"mgCustomPreset": value})
            self.assertTrue(any("`mgCustomPreset` holds a value no setting has" in p for p in r.problems), value)

    def test_a_number_map_on_any_other_setting_is_turned_away(self):
        r = self.build(settings={"mgScoreThreshold": {"mgScoreThreshold": 0.8}})
        self.assertTrue(any("holds a value no setting has" in p for p in r.problems))

    def test_a_setting_a_profile_never_carries_is_turned_away(self):
        r = self.build(settings={"discordWebhookUrl": "https://discord.com/api/webhooks/1/abc"})
        self.assertTrue(any("`discordWebhookUrl`" in p for p in r.problems))

    def test_such_a_setting_in_another_case_is_turned_away_too(self):
        for name in ("TrustedUsers", "WHITELISTDOMAINS", "excludedusers", "SettingsSchema"):
            r = self.build(settings={name: "evil.example", "mgScoreThreshold": 1.1})
            self.assertTrue(any("`%s`, which a profile never shares" % name in p for p in r.problems), name)

    def test_the_feed_switch_never_travels_in_a_profile(self):
        r = self.build(settings={"spamFeedEnabled": False})
        self.assertTrue(any("`spamFeedEnabled`" in p for p in r.problems))

    def test_a_text_setting_named_like_a_secret_is_turned_away(self):
        r = self.build(settings={"twitchToken": "abc"})
        self.assertTrue(any("`twitchToken`" in p for p in r.problems))

    def test_a_webhook_address_anywhere_is_turned_away(self):
        r = self.build(settings={"someMessage": "see discordapp.com/api/webhooks/1/abc"})
        self.assertTrue(any("does not belong in a shared profile" in p for p in r.problems))

    def test_a_stoat_or_gamevox_webhook_anywhere_is_turned_away(self):
        for address in ("see https://stoat.chat/api/webhooks/01ABC/token",
                        "see https://app-api.gamevox.com/api/v10/webhooks/1/token"):
            r = self.build(settings={"someMessage": address})
            self.assertTrue(any("does not belong in a shared profile" in p for p in r.problems), address)

    def test_a_text_with_an_address_is_left_out_and_the_rest_stored(self):
        texts = {"banMessage": "Banned. Appeal at https://evil.example/appeal", "mgCapsFlagMessage": "@{user} join discord.gg/abc123",
                 "timeoutMessage": "see WWW.evil.example", "warnMessage": "more on bit.ly/x1", "autoModCategories": ["a", "evil.example/x"]}
        kept = {"spamScoreThreshold": 1.0, "timeoutReason": "Spam. Slow down, {user}.", "removeMessage": "Costs 2.50 e.g. at 5.30 p.m.",
                "permitMessage": "z.B. 3 Min. Links.Danke", "votestarted": "mail me@example.com"}
        r = self.build(settings=dict(texts, **kept))
        self.assertEqual(r.problems, [])
        self.assertEqual(r.left_out, sorted(texts))
        self.assertEqual(r.document["settings"], kept)
        comment = s.stored_comment("https://github.com/o/r/blob/profiles/42.json", "o/r", r)
        self.assertIn("Not stored with it: `autoModCategories`, `banMessage`, `mgCapsFlagMessage`, `timeoutMessage`, `warnMessage`. "
                      "They hold an address", comment)
        self.assertNotIn("evil.example", comment)

    def test_twitchsentrys_own_texts_are_stored_whatever_they_name(self):
        own = "Group '{value}' not found in Streamer.bot"
        root = workspace(chat_en={"__version": 1, own: own, "Added to spam.json": "Added to spam.json"})
        with open(os.path.join(root, "Language", "Chat", "de.json"), "w", encoding="utf-8") as f:
            json.dump({"__version": 1, own: "Gruppe '{value}' in Streamer.bot nicht gefunden"}, f)
        settings = {"sccInvalidGroup": own, "learnerAppliedSuccess": "Added to spam.json",
                    "sccFileUnreadable": "Gruppe '{value}' in Streamer.bot nicht gefunden", "banMessage": own + " and evil.example"}
        r = s.build("profile", ticket("profile", profile_pairs(settings=settings)), root)
        self.assertEqual(r.problems, [])
        self.assertEqual(r.left_out, ["banMessage"])
        self.assertEqual(sorted(r.document["settings"]), ["learnerAppliedSuccess", "sccFileUnreadable", "sccInvalidGroup"])

    def test_a_profile_without_an_address_says_nothing_about_one(self):
        r = self.build()
        self.assertEqual(r.left_out, [])
        self.assertNotIn("Not stored", s.stored_comment("https://github.com/o/r/blob/profiles/42.json", "o/r", r))

    def test_a_profile_of_nothing_but_addresses_is_turned_away(self):
        r = self.build(settings={"banMessage": "evil.example"})
        self.assertTrue(any("Every setting in the profile holds an address" in p for p in r.problems))

    def test_a_discord_bot_token_anywhere_is_turned_away(self):
        token = "MTA" + "x" * 21 + ".GaBcDe." + "y" * 38
        r = self.build(settings={"someMessage": "token " + token})
        self.assertTrue(any("does not belong in a shared profile" in p for p in r.problems))

    def test_the_bot_settings_never_travel_in_a_profile(self):
        r = self.build(settings={"discordBotTags": True})
        self.assertTrue(any("`discordBotTags`" in p for p in r.problems))

    def test_the_stoat_and_gamevox_tabs_never_travel_in_a_profile(self):
        r = self.build(settings={"stoatNotifyBans": True, "gameVoxWebhookEnabled": True})
        self.assertTrue(any("`stoatNotifyBans`" in p for p in r.problems))
        self.assertTrue(any("`gameVoxWebhookEnabled`" in p for p in r.problems))

    def test_a_value_no_setting_has_is_turned_away(self):
        r = self.build(settings={"spamScoreThreshold": {"nested": 1}})
        self.assertTrue(any("holds a value no setting has" in p for p in r.problems))

    def test_a_key_twice_is_not_a_profile(self):
        raw = '{"twitchSentryProfile": 1, "settings": {"a": 1, "a": 2}}'
        r = self.build(raw=raw)
        self.assertTrue(any("not valid JSON" in p for p in r.problems))

    def test_something_that_is_not_an_export(self):
        r = self.build(raw='{"spamScoreThreshold": 1.0}')
        self.assertTrue(any("not a TwitchSentry profile" in p for p in r.problems))

    def test_the_built_in_profile_names_are_taken(self):
        r = self.build(name="under attack")
        self.assertTrue(any("built-in profiles" in p for p in r.problems))

    def test_a_name_that_cannot_be_a_file_name(self):
        r = self.build(name="a/b")
        self.assertTrue(any("file name cannot" in p for p in r.problems))


class Translations(unittest.TestCase):
    def setUp(self):
        self.root = workspace(en={"Save": "Save"})

    def build(self, **kw):
        return s.build("translation", ticket("translation", translation_pairs(**kw)), self.root)

    def test_a_fix_is_accepted(self):
        r = self.build()
        self.assertEqual(r.problems, [])
        self.assertEqual(r.document["language"], "de")
        self.assertEqual(r.document["texts"], [{"english": "Save", "current": "Speichern!", "suggestion": "Speichern"}])
        self.assertIn("is in the published", r.summary)
        self.assertEqual(r.path, "translations/de/42.json")

    def test_several_texts_come_from_the_list_the_window_fills_in(self):
        root = workspace(en={"Save": "Save", "Cancel": "Cancel", "Hello {user}": "Hello {user}"})
        listed = [{"english": "Cancel", "suggestion": "Abbruch"}, {"english": "Hello {user}", "current": "Hi {user}",
                                                                  "suggestion": "Hallo {user}"}]
        r = s.build("translation", ticket("translation", translation_pairs(english="", current="", suggestion="",
                                                                           texts=listed)), root)
        self.assertEqual(r.problems, [])
        self.assertEqual(r.document["texts"], [{"english": "Cancel", "suggestion": "Abbruch"},
                                               {"english": "Hello {user}", "current": "Hi {user}", "suggestion": "Hallo {user}"}])
        self.assertIn("**2 translation fixes**", r.summary)
        self.assertIn("**Text 2**", r.summary)
        self.assertIn("Every English text is in the published", r.summary)
        self.assertEqual(r.ticket_title, "Translation (de): 2 texts")

    def test_the_form_s_own_text_and_the_list_go_together(self):
        r = self.build(texts=[{"english": "Cancel", "suggestion": "Abbrechen"}])
        self.assertEqual([t["english"] for t in r.document["texts"]], ["Save", "Cancel"])
        self.assertIn("1 of the English texts is **not** in the published", r.summary)

    def test_a_text_that_loses_a_placeholder_is_refused(self):
        r = self.build(english="Hello {user}", current="", suggestion="Hallo")
        self.assertTrue(any("does not keep the placeholders" in p for p in r.problems), r.problems)

    def test_each_text_of_a_list_is_named_in_what_is_wrong(self):
        r = self.build(english="", current="", suggestion="", texts=[{"english": "Save", "suggestion": "Sichern"},
                                                                     {"english": "Two\nlines", "suggestion": "Eine Zeile"}])
        self.assertTrue(any("(text 2) lost the line break" in p for p in r.problems), r.problems)

    def test_a_list_that_is_not_one(self):
        for raw in ("not json", '{"english": "Save"}'):
            r = self.build(english="", current="", suggestion="", texts=raw)
            self.assertTrue(any("Several texts at once" in p for p in r.problems), (raw, r.problems))

    def test_too_many_texts(self):
        listed = [{"english": "T%d" % i, "suggestion": "U%d" % i} for i in range(s.MAX_TEXTS + 1)]
        r = self.build(english="", current="", suggestion="", texts=listed)
        self.assertTrue(any("Split it" in p for p in r.problems))

    def test_a_ticket_the_relay_files_reads_as_the_window_sent_it(self):
        # Relay/test/tickets.test.mjs holds the relay to writing exactly this file.
        path = os.path.join(REPO_ROOT, "Relay", "test", "fixtures", "translation-ticket.md")
        if not os.path.exists(path):
            self.skipTest("the relay's source is not in this checkout")
        with open(path, encoding="utf-8") as f:
            body = f.read()
        issue = {"number": 42, "state": "open", "body": body, "labels": [{"name": LABEL["translation"]}],
                 "user": {"login": "ts-tickets"}, "created_at": "2026-12-08T12:00:00Z"}
        r = s.build("translation", issue, workspace(en={"Save": "Save", "Two\nlines with ``` in": "Two\nlines with ``` in"}))
        self.assertEqual(r.problems, [])
        self.assertEqual(r.document["texts"], [{"english": "Save", "current": "Speichern!", "suggestion": "Speichern"},
                                               {"english": "Two\nlines with ``` in", "suggestion": "Zwei\nZeilen mit ``` drin"}])
        self.assertEqual((r.document["language"], r.document["why"]), ("de", "Reads better. @someone"))
        self.assertNotIn("target", r.document)
        self.assertIn("Every English text is in the published", r.summary)

    def test_a_ticket_with_no_text_at_all(self):
        r = self.build(english="", current="", suggestion="")
        self.assertTrue(any("no text in the ticket" in p for p in r.problems), r.problems)

    def test_english_is_a_language_like_the_others(self):
        r = self.build(language="English (en)", english="Save", current="Save", suggestion="Save changes")
        self.assertEqual(r.problems, [])
        self.assertEqual(r.document["language"], "en")
        self.assertEqual(r.title, "Translation (en) from #42")

    def test_a_language_with_brackets_in_its_name(self):
        r = self.build(language="Portugu\u00eas (Brasil) (pt-BR)", current="Salvar!", suggestion="Salvar")
        self.assertEqual(r.document["language"], "pt-BR")

    def test_a_language_named_in_other_case_is_the_one_twitchsentry_has(self):
        r = self.build(language="Portugues (Brasil) (pt-br)", current="Salvar!", suggestion="Salvar")
        self.assertEqual(r.problems, [])
        self.assertEqual(r.document["language"], "pt-BR")
        self.assertEqual(r.title, "Translation (pt-BR) from #42")

    def test_english_the_published_file_does_not_have_is_pointed_out(self):
        r = self.build(english="A newer string")
        self.assertIn("**not** in the published", r.summary)

    def test_a_language_twitchsentry_does_not_have(self):
        r = self.build(language="Nederlands (nl)")
        self.assertTrue(any("languages TwitchSentry has" in p for p in r.problems))

    def test_a_suggestion_that_changes_nothing(self):
        r = self.build(current="Speichern", suggestion="Speichern")
        self.assertTrue(any("same as what it says now" in p for p in r.problems))

    def test_an_invisible_character_in_the_suggestion(self):
        r = self.build(suggestion="Spei\u200bchern")
        self.assertTrue(any("invisible character" in p for p in r.problems))

    def test_a_ticket_from_before_the_where_question_is_about_the_window(self):
        r = self.build(where=None)
        self.assertEqual(r.problems, [])
        self.assertNotIn("target", r.document)
        self.assertEqual(r.title, "Translation (de) from #42")

    def test_a_chat_message_is_checked_against_the_chat_files(self):
        r = self.build(where="A chat message", english="@{user}, please slow down", current="@{user}, langsam!",
                       suggestion="@{user}, bitte etwas langsamer")
        self.assertEqual(r.problems, [])
        self.assertEqual(r.document["target"], "chat")
        self.assertEqual(r.title, "Chat translation (de) from #42")
        self.assertIn("is in the published `Language/Chat/en.json`", r.summary)

    def test_a_chat_message_from_a_window_only_language(self):
        r = self.build(where="A chat message", language="Portugu\u00eas (Brasil) (pt-BR)")
        self.assertTrue(any("languages TwitchSentry has for chat messages" in p for p in r.problems))

    def test_a_window_text_and_a_chat_message_are_two_decisions(self):
        elsewhere = s.Elsewhere()
        elsewhere.add({"type": "translation", "issue": 7, "language": "de", "english": "Save", "suggestion": "Speichern",
                       "target": "chat"})
        r = s.build("translation", ticket("translation", translation_pairs()), self.root, elsewhere)
        self.assertIsNone(r.same_as)


class Languages(unittest.TestCase):
    def setUp(self):
        self.root = workspace(en=sample_language_file(count=25, prefix="Word"))
        patcher = mock.patch.object(s, "fetch_attachment",
                                    return_value=json.dumps(sample_language_file()).encode("utf-8"))
        self.fetch = patcher.start()
        self.addCleanup(patcher.stop)

    def build(self, **kw):
        return s.build("language", ticket("language", language_pairs(**kw)), self.root)

    def test_a_new_language_is_accepted(self):
        r = self.build()
        self.assertEqual(r.problems, [])
        self.assertEqual(r.document["languageCode"], "nl")
        self.assertEqual(r.document["languageName"], "Nederlands")
        self.assertTrue(r.document["isNewLanguage"])
        self.assertEqual(r.path, "languages/nl.json")
        self.assertEqual(r.title, "Language (nl) from #42")
        self.fetch.assert_called_once()
        self.assertIn("https://github.com/user-attachments/files/9999999/language.json", self.fetch.call_args[0][0])

    def test_the_file_is_stamped_with_the_form_s_language_and_credit(self):
        document = self.build().document
        self.assertEqual(document["file"]["__languageName"], "Nederlands")
        self.assertEqual(document["file"]["__languageCode"], "nl")
        self.assertEqual(document["file"]["__by"], "somestreamer")
        self.assertEqual(document["file"]["__version"], 1)

    def test_credit_is_used_instead_of_the_login_when_given(self):
        r = self.build(credit="dutchyray")
        self.assertEqual(r.document["credit"], "dutchyray")
        self.assertEqual(r.document["file"]["__by"], "dutchyray")

    def test_updating_a_language_twitchsentry_already_has(self):
        r = self.build(name="Deutsch", code="de")
        self.assertFalse(r.document["isNewLanguage"])

    def test_a_code_in_other_case_is_the_language_twitchsentry_has(self):
        for typed in ("pt-br", "pt-Br", "pt-bR"):
            r = self.build(name="Portugues", code=typed)
            self.assertEqual(r.problems, [], typed)
            self.assertFalse(r.document["isNewLanguage"], typed)
            self.assertEqual((r.document["languageCode"], r.document["file"]["__languageCode"], r.path),
                             ("pt-BR", "pt-BR", "languages/pt-BR.json"), typed)
            self.assertEqual(r.title, "Language (pt-BR) from #42")
            self.assertIn("An update to an existing language", r.summary)

    def test_a_new_code_is_written_one_way_whatever_case_it_comes_in(self):
        self.assertEqual(s.spelled_code("es-mx", ["es", "pt-BR"]), "es-MX")
        self.assertEqual(s.spelled_code("zh-hant", []), "zh-Hant")
        self.assertEqual(s.spelled_code("zh-HANT", []), "zh-Hant")
        self.assertEqual(s.spelled_code("it", ["de"]), "it")
        self.assertEqual(s.spelled_code("sr-latn", ["sr-Latn"]), "sr-Latn")
        r = self.build(name="Espanol (Mexico)", code="es-mx")
        self.assertTrue(r.document["isNewLanguage"])
        self.assertEqual(r.path, "languages/es-MX.json")

    def test_the_credit_is_quoted_so_nothing_in_it_is_a_link_or_a_mention(self):
        r = self.build(credit="[free](https://evil.example) @someone ![x](y) `z`")
        self.assertEqual(r.problems, [])
        self.assertIn("credited as `[free](https://evil.example) @someone ![x](y) 'z'`.", r.summary)
        self.assertEqual(r.summary.count("`") % 2, 0)
        plain = self.build()
        self.assertIn("credited as `somestreamer`.", plain.summary)

    def test_coverage_counts_texts_the_published_english_file_also_has(self):
        root = workspace(en=sample_language_file(count=25, prefix="Word"))
        r = s.build("language", ticket("language", language_pairs()), root)
        self.assertIn("25 of 25 texts", r.summary)

    def test_a_small_pasted_file_works_without_an_attachment(self):
        # Discouraged in the form's own instructions, but not something the check has to fail over.
        r = self.build(file_url=None, file_text=json.dumps(sample_language_file(count=20)))
        self.assertEqual(r.problems, [])
        self.fetch.assert_not_called()

    def test_a_bad_language_code_is_refused(self):
        r = self.build(code="Nederlands")
        self.assertTrue(any("does not look like a language code" in p for p in r.problems))

    def test_a_file_with_too_few_texts_is_not_a_language_file(self):
        r = self.build(file_url=None, file_text=json.dumps({"Save": "Opslaan", "Cancel": "Annuleren"}))
        self.assertTrue(any("carries only 2 text" in p for p in r.problems))

    def test_invalid_json_is_refused(self):
        r = self.build(file_url=None, file_text="{not json")
        self.assertTrue(any("not valid JSON" in p for p in r.problems))

    def test_something_that_is_not_an_object_is_refused(self):
        r = self.build(file_url=None, file_text=json.dumps(["a", "list"]))
        self.assertTrue(any("mapping text to text" in p for p in r.problems))

    def test_no_file_at_all_is_refused(self):
        r = self.build(file_url=None, file_text="")
        self.assertTrue(any("no language file" in p for p in r.problems))

    def test_words_in_the_box_are_not_called_a_broken_file(self):
        # What ticket #101 held: the file was picked in the window and never reached the form.
        for typed in ("test", "de.json", "_No response_ yet"):
            r = self.build(file_url=None, file_text=typed)
            self.assertEqual(len(r.problems), 1, typed)
            self.assertIn("no language file in this ticket, only typed text", r.problems[0])
            self.assertIn("drag the `.json` file itself", r.problems[0])
        self.fetch.assert_not_called()

    def test_a_download_failure_is_reported_not_thrown(self):
        self.fetch.side_effect = urllib.error.URLError("timed out")
        r = self.build()
        self.assertTrue(any("could not be read back" in p for p in r.problems))

    def test_the_privacy_box_must_be_ticked(self):
        r = self.build(privacy="")
        self.assertTrue(any("is not ticked" in p for p in r.problems))

    def test_a_ticket_from_before_the_translates_question_is_a_window_language(self):
        r = self.build(translates=None)
        self.assertEqual(r.problems, [])
        self.assertNotIn("target", r.document)
        self.assertEqual(r.title, "Language (nl) from #42")

    def test_a_chat_language_counts_against_the_chat_english(self):
        root = workspace(chat_en=dict(sample_language_file(count=30, prefix="Word"), __version=1))
        r = s.build("language", ticket("language", language_pairs(translates="Chat messages")), root)
        self.assertEqual(r.problems, [])
        self.assertEqual(r.document["target"], "chat")
        self.assertTrue(r.document["isNewLanguage"])
        self.assertEqual(r.title, "Chat language (nl) from #42")
        self.assertIn("25 of 30 texts from the published `Language/Chat/en.json`", r.summary)

    def test_a_chat_language_twitchsentry_has_is_an_update(self):
        # The file's texts have to be chat messages too, or it is filed for the window whatever the form says.
        root = workspace(chat_en=dict(sample_language_file(count=25, prefix="Word"), __version=1))
        r = s.build("language", ticket("language", language_pairs(name="Deutsch", code="de", translates="Chat messages")), root)
        self.assertFalse(r.document["isNewLanguage"])
        self.assertIn("existing chat language", r.summary)


class TicketsTheRelayFiles(unittest.TestCase):
    """Relay/test/tickets.test.mjs holds the relay to writing exactly these files; here they are read as tickets."""

    def issue(self, kind, name, labels=None):
        path = os.path.join(REPO_ROOT, "Relay", "test", "fixtures", name)
        if not os.path.exists(path):
            self.skipTest("the relay's source is not in this checkout")
        with open(path, encoding="utf-8") as f:
            body = f.read()
        return {"number": 42, "state": "open", "body": body, "user": {"login": "ts-tickets"}, "created_at": "2026-12-24T12:00:00Z",
                "title": "", "labels": [{"name": n} for n in (labels if labels is not None else [LABEL[kind], s.VIA_RELAY])]}

    def test_spam_wording_is_read_out_of_its_code_blocks(self):
        root = workspace({"schema": 1, "version": 2, "lists": {"spamDomains": ["smmgen"]}, "retracted": {}})
        r = s.build("spam", self.issue("spam", "spam-ticket.md"), root)
        self.assertEqual(r.problems, [])
        self.assertEqual(r.document["entries"], {"spamDomains": ["newsite"], "handoffPhrases": ["add me on discord"]})
        self.assertEqual(r.document["context"], "Came with a raid. @someone ``` x")
        self.assertEqual(r.document["twitchSentry"], "v4.2.0")

    def test_the_code_blocks_come_off_only_for_a_ticket_the_relay_filed(self):
        # The same text typed into the form by somebody with an account is that account's own wording.
        r = s.build("spam", self.issue("spam", "spam-ticket.md", labels=[LABEL["spam"]]), workspace())
        self.assertTrue(any("not written as `list: entry`" in p for p in r.problems), r.problems)

    def test_a_profile_keeps_its_name_its_purpose_and_its_escaped_text(self):
        r = s.build("profile", self.issue("profile", "profile-ticket.md"), workspace())
        self.assertEqual(r.problems, [])
        self.assertEqual((r.document["name"], r.document["purpose"]), ("Small chat, strict links", "For small English chats.\n@someone"))
        self.assertEqual(r.document["twitchSentry"], "v4.2.0")
        self.assertEqual(r.document["settings"]["linkWarnMessage"], "@{user} bitte keine Links, \u00e4hm ``` @someone")
        self.assertEqual(r.document["settings"]["spamScoreThreshold"], 1.5)
        self.assertEqual(r.path, "42.json")

    def test_a_language_file_is_fetched_from_the_relay_for_this_ticket(self):
        root = workspace(en=sample_language_file(count=25, prefix="Word"))
        with mock.patch.object(s, "fetch_relay_upload", return_value=json.dumps(sample_language_file()).encode("utf-8")) as fetch, \
                mock.patch.object(s, "fetch_attachment") as attachment:
            r = s.build("language", self.issue("language", "language-ticket.md"), root)
        self.assertEqual(r.problems, [])
        fetch.assert_called_once_with("0123456789abcdef0123456789abcdef", 42)
        attachment.assert_not_called()
        self.assertEqual((r.document["languageCode"], r.document["languageName"]), ("nl", "Nederlands"))
        self.assertEqual(r.document["credit"], "Anouk & dutchyray @someone")
        self.assertEqual(r.document["file"]["__by"], "Anouk & dutchyray @someone")
        self.assertEqual(r.path, "languages/nl.json")
        self.assertIn("25 of 25 texts", r.summary)

    def test_the_relay_s_address_means_nothing_in_a_ticket_somebody_else_opened(self):
        root = workspace(en=sample_language_file(count=25, prefix="Word"))
        with mock.patch.object(s, "fetch_relay_upload") as fetch:
            r = s.build("language", self.issue("language", "language-ticket.md", labels=[LABEL["language"]]), root)
        fetch.assert_not_called()
        self.assertTrue(r.problems)

    def test_only_the_relay_s_own_address_is_fetched_with_the_key(self):
        root = workspace(en=sample_language_file(count=25, prefix="Word"))
        for address in ("https://botlist.twitchsentry.workers.dev.evil.example/v1/upload/0123456789abcdef0123456789abcdef",
                        "https://evil.example/v1/upload/0123456789abcdef0123456789abcdef",
                        "http://botlist.twitchsentry.workers.dev/v1/upload/0123456789abcdef0123456789abcdef",
                        "https://botlist.twitchsentry.workers.dev/v1/upload/0123456789abcdef0123456789abcdef/../../v1/health",
                        "https://botlist.twitchsentry.workers.dev/v1/upload/0123456789ABCDEF0123456789abcdef"):
            issue = self.issue("language", "language-ticket.md")
            issue["body"] = issue["body"].replace(
                "https://botlist.twitchsentry.workers.dev/v1/upload/0123456789abcdef0123456789abcdef", address)
            with mock.patch.object(s, "fetch_relay_upload") as fetch, mock.patch.object(s, "fetch_attachment") as attachment:
                r = s.build("language", issue, root)
            fetch.assert_not_called()
            attachment.assert_not_called()
            self.assertTrue(r.problems, address)

    def test_the_key_goes_to_the_relay_with_the_ticket_s_number_and_follows_no_redirect(self):
        seen = {}

        class Opener:
            def open(self, request, timeout=None):
                seen["url"], seen["auth"] = request.full_url, request.get_header("Authorization")
                return mock.MagicMock(__enter__=lambda self_: mock.Mock(read=lambda: b"{}"), __exit__=lambda *a: False)

        def build_opener(*handlers):
            seen["handlers"] = handlers
            return Opener()

        with mock.patch.dict(os.environ, {"RELAY_UPLOAD_KEY": " the-key\n"}), \
                mock.patch.object(s.urllib.request, "build_opener", build_opener):
            self.assertEqual(s.fetch_relay_upload("0123456789abcdef0123456789abcdef", 42), b"{}")
        self.assertEqual(seen["url"], "https://botlist.twitchsentry.workers.dev/v1/upload/0123456789abcdef0123456789abcdef?issue=42")
        self.assertEqual(seen["auth"], "Bearer the-key")
        handler = seen["handlers"][0]()
        self.assertIsNone(handler.redirect_request(None, None, 302, "Found", {}, "https://evil.example/"))
        with mock.patch.dict(os.environ, {"RELAY_UPLOAD_KEY": ""}):
            self.assertRaises(LookupError, s.fetch_relay_upload, "0123456789abcdef0123456789abcdef", 42)

    def test_a_file_the_relay_no_longer_keeps_is_said_so(self):
        root = workspace(en=sample_language_file(count=25, prefix="Word"))
        gone = urllib.error.HTTPError("https://x", 404, "Not Found", {}, io.BytesIO())
        refused = urllib.error.HTTPError("https://x", 401, "no", {}, io.BytesIO())
        self.addCleanup(gone.close)
        self.addCleanup(refused.close)
        for error, wording in ((gone, "no longer kept"), (LookupError("no key"), "has no key yet"),
                               (refused, "HTTP 401"),
                               (urllib.error.URLError("down"), "could not be read back")):
            with mock.patch.object(s, "fetch_relay_upload", side_effect=error):
                r = s.build("language", self.issue("language", "language-ticket.md"), root)
            self.assertTrue(any(wording in p for p in r.problems), (wording, r.problems))
            self.assertIsNone(r.document)
        self.assertIn("cannot be edited by whoever sent it", s.problems_comment(r, True))
        self.assertIn("Edit the ticket to put it right", s.problems_comment(r))

    def test_a_language_without_a_credit_names_nobody(self):
        root = workspace(en=sample_language_file(count=25, prefix="Word"))
        issue = self.issue("language", "language-ticket.md")
        issue["body"] = issue["body"].replace("```text\nAnouk & dutchyray @someone\n```", "_No response_")
        with mock.patch.object(s, "fetch_relay_upload", return_value=json.dumps(sample_language_file()).encode("utf-8")):
            r = s.build("language", issue, root)
        self.assertTrue(any("nobody to credit" in p for p in r.problems), r.problems)

    def test_the_relay_ticks_the_sentence_the_form_has_its_sender_tick(self):
        path = os.path.join(REPO_ROOT, "Relay", "src", "tickets.js")
        if not os.path.exists(path):
            self.skipTest("the relay's source is not in this checkout")
        with open(path, encoding="utf-8") as f:
            source = f.read()
        for kind in ("spam", "profile", "language"):
            statement = re.search(r'^  %s: "([^"]+)",$' % kind, source, re.M).group(1)
            with open(TEMPLATES[kind], encoding="utf-8") as f:
                self.assertIn("- label: %s\n" % statement, f.read().replace("\r\n", "\n"), kind)


class AwkwardCharacters(unittest.TestCase):
    def test_a_lone_surrogate_in_an_entry_is_refused_not_thrown(self):
        self.assertIsNotNone(s.entry_problem("keywords", chr(0xD835) + " viewers"))

    def test_a_lone_surrogate_anywhere_in_the_ticket_cannot_stop_the_file_being_written(self):
        issue = ticket("spam", spam_pairs("spamDomains: newsite", context="raid " + chr(0xDC00) + " wave"))
        r = s.build("spam", issue, workspace())
        self.assertEqual(r.problems, [])
        json.dumps(r.document, ensure_ascii=False).encode("utf-8")


class ATicketWithoutItsForm(unittest.TestCase):
    def test_edited_away_headings_are_reported(self):
        issue = ticket("spam", spam_pairs("spamDomains: newsite"))
        issue["body"] = "spamDomains: newsite"
        r = s.build("spam", issue, workspace())
        self.assertTrue(r.problems and "no longer has the form's parts" in r.problems[0])


class Recorder:
    """Stands in for subprocess: records every call and answers from a script of responses.

    An answer is (code, stdout) or (code, stdout, stderr). One given as a list is used up one call at a
    time, and its last entry answers every call after."""

    def __init__(self, answers):
        self.calls = []
        self.dirs = []
        self.answers = answers

    def __call__(self, args, check=True, cwd=None):
        self.calls.append(list(args))
        self.dirs.append(cwd)
        key = " ".join(args[:3])
        code, out, err = 0, "", ""
        for prefix, answer in self.answers:
            if key.startswith(prefix):
                if isinstance(answer, list):
                    answer = answer.pop(0) if len(answer) > 1 else answer[0]
                code, out = answer[0], answer[1]
                err = answer[2] if len(answer) > 2 else ""
                break
        if check and code != 0:
            raise subprocess.CalledProcessError(code, args, output=out, stderr=err or "failed")
        return subprocess.CompletedProcess(args, code, stdout=out, stderr=err)

    def commands(self):
        return [" ".join(c[:3]) for c in self.calls]


README = s.submissions_readme("aaskjer/TwitchSentry")
# Before anything else, a spam or translation ticket is held against what the other tickets have already put
# forward: the submissions branch, then every open pull request into it.
LOOKED_AROUND = ["git fetch origin", "git ls-tree -r", "gh pr list"]


class WorkflowHarness(unittest.TestCase):
    """Runs main() on an event, with every call to git and gh recorded instead of made."""

    def run_event(self, event, answers, root=None, name=None):
        """answers is a list for a Recorder, or anything else that stands in for subprocess itself."""
        root = root or workspace()
        handle = tempfile.NamedTemporaryFile("w", encoding="utf-8", suffix=".json", delete=False)
        with handle:
            json.dump(event, handle)
        recorder = Recorder(answers) if isinstance(answers, list) else answers
        # What the run tells the workflow's later jobs.
        self.outputs = handle.name + ".outputs"
        env = {"GITHUB_EVENT_PATH": handle.name, "GITHUB_REPOSITORY": "aaskjer/TwitchSentry", "GITHUB_WORKSPACE": root,
               "GITHUB_OUTPUT": self.outputs, "GITHUB_EVENT_NAME": name or ("issues" if "issue" in event else "pull_request_target")}
        with mock.patch.dict(os.environ, env), mock.patch.object(s, "run", recorder), \
                mock.patch.object(s.time, "sleep"), mock.patch("sys.stdout"), mock.patch("sys.stderr"):
            code = s.main()
        return code, recorder, root

    def told_the_workflow(self):
        if not os.path.exists(self.outputs):
            return ""
        with open(self.outputs, encoding="utf-8") as f:
            return f.read()

    def run_main(self, issue, answers, root=None):
        return self.run_event({"issue": issue, "repository": {"default_branch": "main"}}, answers, root)

    def worktrees(self, rec):
        return [c[4] for c in rec.calls if c[:3] == ["git", "worktree", "add"]]


class TheWorkflowRun(WorkflowHarness):
    def test_a_new_ticket_becomes_a_file_in_a_pull_request_into_the_submissions_branch(self):
        issue = ticket("spam", spam_pairs("spamDomains: newsite"))
        code, rec, root = self.run_main(issue, [
            ("git fetch origin", [(0, ""), (0, ""), (1, "")]),
            ("git show origin/submissions:README.md", (0, README)),
            ("gh pr list", (0, "[]")),
            ("gh pr create", (0, "https://github.com/aaskjer/TwitchSentry/pull/7\n")),
        ])
        self.assertEqual(code, 0)
        self.assertEqual(rec.commands(), LOOKED_AROUND + [
            "git fetch origin", "git show origin/submissions:README.md", "git fetch origin", "git worktree add",
            "git add --all", "git -c user.name=github-actions[bot]", "git push --force", "git worktree remove",
            "gh pr list", "gh pr create", "gh issue comment"])
        self.assertIn("+refs/heads/submissions:refs/remotes/origin/submissions", rec.calls[3])
        self.assertIn("+refs/heads/submission/42:refs/remotes/origin/submission/42", rec.calls[5])
        self.assertEqual(rec.calls[6][-1], "refs/remotes/origin/submissions", "the branch starts from submissions, not from main")
        self.assertEqual(rec.calls[8][-2:], ["-m", "Add submission #42 (spam) from somestreamer"])
        self.assertEqual(rec.calls[9][-1], "HEAD:refs/heads/submission/42")
        work = self.worktrees(rec)[0]
        self.assertEqual(rec.dirs[9], work, "the push goes out from the worktree")
        with open(os.path.join(work, "spam", "42.json"), encoding="utf-8") as f:
            self.assertEqual(json.load(f)["entries"], {"spamDomains": ["newsite"]})
        self.assertEqual(sorted(os.listdir(root)), ["Feed", "Language"], "main's checkout is left as it was")

        created = rec.calls[12]
        self.assertEqual(created[created.index("--base") + 1], "submissions")
        with open(created[created.index("--body-file") + 1], encoding="utf-8") as f:
            body = f.read()
        self.assertTrue(body.startswith("Merging this accepts the submission and closes #42.\n"))
        self.assertNotIn("Closes #", body, "GitHub ignores it outside main, so it would promise what never happens")

    def test_the_first_submission_starts_the_branch_with_its_front_page(self):
        issue = ticket("translation", translation_pairs())
        _, rec, _ = self.run_main(issue, [
            ("git fetch origin", [(128, ""), (128, ""), (0, ""), (0, ""), (1, "")]),
            ("git -c user.name=github-actions[bot]", (0, "0123abcd\n")),
            ("git show origin/submissions:README.md", (128, "")),
            ("gh pr list", (0, "[]")),
            ("gh pr create", (0, "https://github.com/aaskjer/TwitchSentry/pull/8\n")),
        ], workspace(en={"Save": "Save"}))
        # The look around finds no branch at all here: nothing has been put forward yet, so there is no tree to list.
        self.assertEqual(rec.commands(), ["git fetch origin", "gh pr list", "gh issue list",
            "git fetch origin", "git -c user.name=github-actions[bot]", "git push origin",
            "git fetch origin", "git show origin/submissions:README.md", "git worktree add", "git add --all",
            "git -c user.name=github-actions[bot]", "git push origin", "git worktree remove",
            "git fetch origin", "git fetch origin", "git worktree add", "git add --all", "git -c user.name=github-actions[bot]",
            "git push --force", "git worktree remove", "gh pr list", "gh pr create",
            # Whether another ticket for the same arrived meanwhile, and whether enough accounts ask for it by now.
            "gh pr list", "gh issue comment", "gh issue edit", "git fetch origin"])
        self.assertIn("commit-tree", rec.calls[4])
        self.assertIn(s.EMPTY_TREE, rec.calls[4], "it shares nothing with main")
        self.assertEqual(rec.calls[5][-1], "0123abcd:refs/heads/submissions")
        self.assertEqual(rec.calls[10][-2:], ["-m", "Describe the submissions branch"])
        self.assertEqual(rec.calls[11][-1], "HEAD:refs/heads/submissions")
        self.assertIn("+refs/heads/submissions:refs/remotes/origin/submissions", rec.calls[13],
                      "fetched again, so the pull request's branch starts from the front page just pushed")
        self.assertIn("+refs/heads/submission/42:refs/remotes/origin/submission/42", rec.calls[14])
        front, pull = self.worktrees(rec)
        self.assertEqual(os.listdir(front), ["README.md"], "the front page goes onto the branch by itself, not into a pull request")
        with open(os.path.join(front, "README.md"), encoding="utf-8") as f:
            self.assertEqual(f.read(), README)
        self.assertEqual(os.listdir(pull), ["translations"])

    def test_a_front_page_worded_differently_is_written_again_first(self):
        issue = ticket("spam", spam_pairs("spamDomains: newsite"))
        _, rec, _ = self.run_main(issue, [
            ("git fetch origin", [(0, ""), (0, ""), (0, ""), (1, "")]),
            ("git show origin/submissions:README.md", (0, "# Submissions\n\nOlder wording.\n")),
            ("gh pr list", (0, "[]")),
            ("gh pr create", (0, "https://example/pull/7")),
        ])
        self.assertEqual(rec.commands()[:11], LOOKED_AROUND + [
            "git fetch origin", "git show origin/submissions:README.md", "git worktree add", "git add --all",
            "git -c user.name=github-actions[bot]", "git push origin", "git worktree remove", "git fetch origin"])
        self.assertEqual(rec.calls[7][-2:], ["-m", "Describe the submissions branch"])
        self.assertEqual(rec.commands()[-2:], ["gh pr create", "gh issue comment"])

    def test_a_submissions_branch_github_will_not_take_opens_no_pull_request(self):
        issue = ticket("spam", spam_pairs("spamDomains: newsite"))
        code, rec, _ = self.run_main(issue, [
            ("git fetch origin", (128, "")),
            ("git -c user.name=github-actions[bot]", (0, "0123abcd\n")),
            ("gh pr list", (0, "[]")),
            ("git push origin", (1, "", "remote: error: GH013: Repository rule violations found for refs/heads/submissions.")),
        ])
        self.assertEqual(code, 1)
        self.assertEqual(rec.commands().count("git push origin"), 1, "a rule does not change by asking again")
        self.assertFalse(any(c[:3] == ["gh", "pr", "create"] for c in rec.calls), "nothing is proposed")
        with open(rec.calls[-1][rec.calls[-1].index("--body-file") + 1], encoding="utf-8") as f:
            self.assertIn("Something went wrong turning this ticket into a pull request", f.read())

    def test_no_call_carries_the_ticket_text_on_its_command_line(self):
        issue = ticket("spam", spam_pairs("spamDomains: newsite", context="$(rm -rf /) `whoami`"))
        _, rec, _ = self.run_main(issue, [("git fetch origin", [(0, ""), (0, ""), (1, "")]),
                                          ("git show origin/submissions:README.md", (0, README)),
                                          ("gh pr list", (0, "[]")), ("gh pr create", (0, "https://example/pull/7"))])
        self.assertIn("gh pr create", rec.commands())
        for call in rec.calls:
            self.assertFalse(any("rm -rf" in part or "whoami" in part for part in call), call)

    def test_an_edit_that_changes_nothing_pushes_nothing_and_says_nothing(self):
        issue = ticket("spam", spam_pairs("spamDomains: newsite"))
        root = workspace()
        result = s.build("spam", issue, root)
        content = json.dumps(result.document, ensure_ascii=False, indent=2) + "\n"
        _, rec, _ = self.run_main(issue, [
            ("git fetch origin", (0, "")),
            ("git show origin/submissions:README.md", (0, README)),
            ("git show origin/submission/42:spam/42.json", (0, content)),
            ("gh pr list", (0, '[{"number": 7, "url": "https://github.com/aaskjer/TwitchSentry/pull/7", "headRefName": "submission/42"}]')),
        ], root)
        self.assertEqual(rec.commands(), LOOKED_AROUND + ["git fetch origin", "git show origin/submissions:README.md",
                                          "git fetch origin", "git show origin/submission/42:spam/42.json",
                                          "gh pr list", "gh pr edit"])
        self.assertEqual(rec.calls[-1][3], "7")

    def test_a_ticket_the_feed_can_add_nothing_from_only_gets_a_comment_saying_why(self):
        root = workspace({"schema": 1, "version": 2, "lists": {"spamDomains": ["smmgen"]}, "retracted": {},
                          "shipped": {"releases": ["v2.0.0"], "lists": {"keywords": ["cheap"]}}})
        issue = ticket("spam", spam_pairs("spamDomains: smmgen\nkeywords: cheap"))
        code, rec, _ = self.run_main(issue, [], root)
        self.assertEqual(code, 0)
        self.assertEqual(rec.commands(), LOOKED_AROUND + ["gh issue comment"])
        with open(rec.calls[-1][rec.calls[-1].index("--body-file") + 1], encoding="utf-8") as f:
            body = f.read()
        self.assertIn("Already in the spam feed:\n``` text\nspamDomains: smmgen\n```", body)
        self.assertIn("Built-in defaults of a TwitchSentry release", body)
        self.assertIn("``` text\nkeywords: cheap\n```", body)

    def test_a_ticket_with_mistakes_only_gets_a_comment(self):
        issue = ticket("spam", spam_pairs("spamDomains: smm gen"))
        _, rec, _ = self.run_main(issue, [])
        self.assertEqual(rec.commands(), LOOKED_AROUND + ["gh issue comment"])
        self.assertEqual(rec.calls[-1][3], "42")

    def test_closed_tickets_and_other_labels_are_left_alone(self):
        _, rec, _ = self.run_main(ticket("spam", spam_pairs("spamDomains: newsite"), state="closed"), [])
        self.assertEqual(rec.calls, [])
        other = ticket("spam", spam_pairs("spamDomains: newsite"))
        other["labels"] = [{"name": "bug"}]
        _, rec, _ = self.run_main(other, [])
        self.assertEqual(rec.calls, [])

    def test_a_profile_is_committed_to_its_own_branch_and_the_ticket_closed(self):
        issue = ticket("profile", profile_pairs())
        code, rec, _ = self.run_main(issue, [("git fetch origin", (0, "")), ("git show origin/profiles:42.json", (128, ""))])
        self.assertEqual(code, 0)
        self.assertEqual(rec.commands(), [
            "git fetch origin", "git show origin/profiles:42.json", "git worktree add", "git add --all",
            "git -c user.name=github-actions[bot]", "git push origin", "git worktree remove", "gh issue comment", "gh issue close"])
        self.assertFalse(any(c[:2] == ["gh", "pr"] for c in rec.calls), "no pull request, ever")
        self.assertIn("+refs/heads/profiles:refs/remotes/origin/profiles", rec.calls[0])
        self.assertIn("HEAD:refs/heads/profiles", rec.calls[5])
        self.assertEqual(rec.dirs[5], self.worktrees(rec)[0], "the push goes out from the profiles worktree")
        self.assertEqual(rec.calls[-1][-2:], ["--reason", "completed"])

        work = self.worktrees(rec)[0]
        with open(os.path.join(work, "42.json"), encoding="utf-8") as f:
            stored = json.load(f)
        self.assertEqual((stored["twitchSentryProfile"], stored["name"], stored["issue"]), (1, "Small chat, strict links", 42))
        with open(os.path.join(work, "README.md"), encoding="utf-8") as f:
            readme = f.read()
        self.assertIn("| [`Small chat, strict links`](42.json) | [somestreamer](https://github.com/somestreamer) "
                      "| [#42](https://github.com/aaskjer/TwitchSentry/issues/42) | v2.1.0 |", readme)
        self.assertEqual(rec.calls[4][-2:], ["-m", "Store profile #42 from somestreamer"],
                         "the file list shows who shared it beside the file")
        with open(rec.calls[7][rec.calls[7].index("--body-file") + 1], encoding="utf-8") as f:
            body = f.read()
        self.assertIn("https://github.com/aaskjer/TwitchSentry/blob/profiles/42.json", body)
        self.assertIn("https://raw.githubusercontent.com/aaskjer/TwitchSentry/profiles/42.json", body)

    def test_the_first_profile_starts_a_branch_that_shares_nothing_with_main(self):
        issue = ticket("profile", profile_pairs())
        _, rec, _ = self.run_main(issue, [
            ("git fetch origin", [(128, ""), (0, "")]),
            ("git -c user.name=github-actions[bot]", (0, "0123abcd\n")),
            ("git show origin/profiles:42.json", (128, "")),
        ])
        self.assertEqual(rec.commands()[:4], ["git fetch origin", "git -c user.name=github-actions[bot]",
                                              "git push origin", "git fetch origin"])
        self.assertIn("commit-tree", rec.calls[1])
        self.assertIn(s.EMPTY_TREE, rec.calls[1])
        self.assertEqual(rec.calls[2][-1], "0123abcd:refs/heads/profiles")
        self.assertEqual(rec.commands()[-1], "gh issue close")

    def test_a_push_that_loses_a_race_starts_over_from_the_branch_as_it_is(self):
        issue = ticket("profile", profile_pairs())
        code, rec, _ = self.run_main(issue, [("git fetch origin", (0, "")), ("git show origin/profiles:42.json", (128, "")),
                                             ("git push origin", [(1, ""), (0, "")])])
        self.assertEqual(code, 0)
        self.assertEqual(rec.commands().count("git fetch origin"), 2)
        self.assertEqual(rec.commands().count("git worktree remove"), 2, "every worktree is removed, the refused one too")
        self.assertEqual(rec.commands()[-1], "gh issue close")

    def test_a_branch_that_never_holds_still_fails_the_run_and_says_so(self):
        issue = ticket("profile", profile_pairs())
        code, rec, _ = self.run_main(issue, [("git fetch origin", (0, "")), ("git show origin/profiles:42.json", (128, "")),
                                             ("git push origin", (1, ""))])
        self.assertEqual(code, 1)
        self.assertEqual(rec.commands().count("git push origin"), s.PUSH_ATTEMPTS)
        self.assertEqual(rec.commands()[-1], "gh issue comment")
        with open(rec.calls[-1][rec.calls[-1].index("--body-file") + 1], encoding="utf-8") as f:
            self.assertIn("Something went wrong storing this profile", f.read())

    def test_a_push_the_repository_rules_refuse_is_not_retried_and_github_is_quoted(self):
        # What happened to #13 and #14: the ruleset covered every branch with "Restrict updates", so the
        # branch could be created and never written to. The log said the branch kept moving.
        issue = ticket("profile", profile_pairs())
        result = s.build("profile", issue, workspace())
        said = ("remote: error: GH013: Repository rule violations found for refs/heads/profiles.\n"
                "remote: - Cannot update this protected ref.")
        recorder = Recorder([("git fetch origin", (0, "")), ("git show origin/profiles:42.json", (128, "")),
                             ("git push origin", (1, "", said))])
        with mock.patch.object(s, "run", recorder):
            with self.assertRaises(subprocess.CalledProcessError) as caught:
                s.store_profile(result, issue, "aaskjer/TwitchSentry")
        self.assertEqual(recorder.commands().count("git push origin"), 1, "a rule does not change by asking again")
        self.assertIn("GH013", caught.exception.stderr)
        self.assertIn("Cannot update this protected ref", caught.exception.stderr)

    def test_a_ruleset_that_refuses_creating_the_branch_is_quoted_too(self):
        issue = ticket("profile", profile_pairs())
        result = s.build("profile", issue, workspace())
        recorder = Recorder([("git fetch origin", (128, "")), ("git -c user.name=github-actions[bot]", (0, "0123abcd\n")),
                             ("git push origin", (1, "", "remote: error: GH013: Repository rule violations found"))])
        with mock.patch.object(s, "run", recorder):
            with self.assertRaises(subprocess.CalledProcessError) as caught:
                s.store_profile(result, issue, "aaskjer/TwitchSentry")
        self.assertEqual(recorder.commands().count("git push origin"), 1)
        self.assertIn("GH013", caught.exception.stderr)

    def test_an_edit_that_changes_nothing_about_the_profile_writes_nothing(self):
        issue = ticket("profile", profile_pairs())
        stored = json.dumps(s.build("profile", issue, workspace()).document, ensure_ascii=False, indent=2) + "\n"
        _, rec, _ = self.run_main(issue, [("git fetch origin", (0, "")), ("git show origin/profiles:42.json", (0, stored))])
        self.assertEqual(rec.commands(), ["git fetch origin", "git show origin/profiles:42.json"])

    def test_a_profile_with_mistakes_only_gets_a_comment_and_stays_open(self):
        issue = ticket("profile", profile_pairs(settings={"discordWebhookUrl": "https://discord.com/api/webhooks/1/abc"}))
        _, rec, _ = self.run_main(issue, [])
        self.assertEqual(rec.commands(), ["gh issue comment"])
        with open(rec.calls[0][rec.calls[0].index("--body-file") + 1], encoding="utf-8") as f:
            self.assertTrue(f.read().startswith("This profile could not be stored yet:"))

    def test_the_branch_front_page_lists_every_profile_newest_first(self):
        folder = tempfile.mkdtemp(prefix="ts-profiles-test-")
        for number, name, login in ((9, "test", "aaskjer"), (12, "Late night", "night-owl-42"), (10, "odd `name`", None),
                                    (11, "sneaky", "x](https://evil.example)")):
            doc = {"twitchSentryProfile": 1, "name": name, "settings": {}}
            if login is not None:
                doc["submittedBy"] = login
            with open(os.path.join(folder, "%d.json" % number), "w", encoding="utf-8") as f:
                json.dump(doc, f)
        with open(os.path.join(folder, "notes.json"), "w", encoding="utf-8") as f:
            f.write("{}")
        readme = s.profiles_readme(folder, "aaskjer/TwitchSentry")
        rows = [line for line in readme.splitlines() if line.startswith("| [")]
        self.assertEqual([r.split("](")[1].split(")")[0] for r in rows], ["12.json", "11.json", "10.json", "9.json"])
        self.assertIn("[`odd 'name'`](10.json)", readme, "a backtick in a name cannot break out of its code span")
        self.assertIn("| [`Late night`](12.json) | [night-owl-42](https://github.com/night-owl-42) |", readme)
        self.assertIn("| [`test`](9.json) | [aaskjer](https://github.com/aaskjer) |", readme)
        self.assertIn("| [`odd 'name'`](10.json) | - |", readme, "a file from before the column says so")
        self.assertIn("| [`sneaky`](11.json) | - |", readme, "a name GitHub would never issue is left out, not linked")
        self.assertNotIn("evil.example", readme)

    def test_a_pull_request_github_refuses_fails_the_run_and_tells_the_ticket(self):
        issue = ticket("spam", spam_pairs("spamDomains: newsite"))
        code, rec, _ = self.run_main(issue, [("git fetch origin", [(0, ""), (1, "")]),
                                             ("git show origin/submissions:README.md", (0, README)),
                                             ("gh pr list", (0, "[]")), ("gh pr create", (1, ""))])
        self.assertEqual(code, 1)
        self.assertEqual(rec.commands()[-1], "gh issue comment")

    def test_neither_front_page_carries_anything_only_the_maintainer_needs(self):
        # Both pages are read by whoever finds the branch. What the repository is set to, which script writes
        # what, and which local tool gates a promotion are none of their business - and the Actions setting is
        # something a stranger has no reason to be told at all.
        folder = tempfile.mkdtemp(prefix="ts-profiles-front-")
        pages = [README, s.profiles_readme(folder, "aaskjer/TwitchSentry")]
        for page in pages:
            for leak in ("Settings → Actions", "Allow GitHub Actions", "submission.py", "community-submissions.yml",
                         "check-feed.ps1", "tools/", ".github"):
                self.assertNotIn(leak, page, leak)

    def test_the_submissions_front_page_links_out_of_the_branch(self):
        # The branch has no Feed folder and no profiles, so a relative link from it leads nowhere.
        self.assertIn("https://github.com/aaskjer/TwitchSentry/blob/main/Feed/README.md", README)
        self.assertIn("https://github.com/aaskjer/TwitchSentry/tree/profiles", README)
        self.assertNotIn("](../", README)
        for folder in s.FOLDER.values():
            self.assertIn("| `%s/" % folder, README)

    def test_the_submissions_front_page_says_installs_read_the_feed_branch_and_what_an_example_is(self):
        self.assertIn("https://github.com/aaskjer/TwitchSentry/tree/feed", README)
        self.assertIn("within about a quarter of an hour", README)
        self.assertNotIn("within hours", README)
        self.assertIn("opens with an `%s` field" % s.EXAMPLE_FIELD, README)


class NothingIsProposedTwice(WorkflowHarness):
    """A second ticket for wording or a text somebody else already put forward. Two files for one decision is
    one too many, and it also counts one streamer as two when the promotion step asks how many saw it."""

    def waiting(self, document, branch="submission/18"):
        """A ticket in flight: an open pull request into the submissions branch, with its file on its branch."""
        # Both listings and both pull request queries come through the same prefix, so they are answered in
        # the order they happen: the submissions branch first, then the branch of the open pull request.
        return [("git fetch origin", (0, "")),
                ("git ls-tree -r", [(0, "README.md\n"), (0, document["path"] + "\n")]),
                ("git show origin/%s:%s" % (branch, document["path"]), (0, json.dumps(document["body"]))),
                ("git show origin/submissions:README.md", (0, README)),
                ("gh pr list", [(0, json.dumps([{"headRefName": branch}])), (0, "[]")]),
                ("gh pr create", (0, "https://example/pull/9"))]

    def spam_waiting(self, entries, issue=18, seconds=None):
        body = {"type": "spam list", "issue": issue, "submittedBy": "somebodyelse", "entries": entries}
        if seconds:
            body["seconds"] = seconds
        return {"path": "spam/%d.json" % issue, "body": body}

    def test_an_entry_another_ticket_put_forward_is_left_out_and_seconded(self):
        issue = ticket("spam", spam_pairs("spamDomains: newsite\nkeywords: buy cheap viewers here"))
        _, rec, _ = self.run_main(issue, self.waiting(self.spam_waiting({"spamDomains": ["newsite"]})))
        work = self.worktrees(rec)[0]
        with open(os.path.join(work, "spam", "42.json"), encoding="utf-8") as f:
            stored = json.load(f)
        self.assertEqual(stored["entries"], {"keywords": ["buy cheap viewers here"]}, "only what is new is proposed")
        self.assertEqual(stored["seconds"], {"spamDomains": ["newsite"]}, "and the rest is recorded as seen here too")
        created = next(c for c in rec.calls if c[:3] == ["gh", "pr", "create"])
        with open(created[created.index("--body-file") + 1], encoding="utf-8") as f:
            self.assertIn("spamDomains: newsite (#18)", f.read())

    def test_a_ticket_that_only_repeats_another_one_opens_no_pull_request(self):
        issue = ticket("spam", spam_pairs("spamDomains: newsite"))
        code, rec, _ = self.run_main(issue, self.waiting(self.spam_waiting({"spamDomains": ["newsite"]})))
        self.assertEqual(code, 0)
        self.assertFalse(any(c[:3] == ["gh", "pr", "create"] for c in rec.calls))
        with open(rec.calls[-1][rec.calls[-1].index("--body-file") + 1], encoding="utf-8") as f:
            self.assertIn("Another ticket has these in hand already:\n``` text\nspamDomains: newsite (#18)", f.read())

    def test_seconding_counts_as_having_it_in_hand(self):
        # #18 only seconded it, but it is still in front of the maintainer, so a third ticket adds nothing.
        issue = ticket("spam", spam_pairs("spamDomains: newsite"))
        _, rec, _ = self.run_main(issue, self.waiting(
            self.spam_waiting({"keywords": ["something else"]}, seconds={"spamDomains": ["newsite"]})))
        self.assertFalse(any(c[:3] == ["gh", "pr", "create"] for c in rec.calls))

    def test_what_is_already_accepted_counts_too(self):
        issue = ticket("spam", spam_pairs("spamDomains: newsite"))
        accepted = self.spam_waiting({"spamDomains": ["newsite"]}, issue=7)
        _, rec, _ = self.run_main(issue, [
            ("git fetch origin", (0, "")),
            ("git ls-tree -r", (0, "README.md\nspam/7.json\n")),
            ("git show origin/submissions:spam/7.json", (0, json.dumps(accepted["body"]))),
            ("git show origin/submissions:README.md", (0, README)),
            ("gh pr list", (0, "[]")),
        ])
        self.assertFalse(any(c[:3] == ["gh", "pr", "create"] for c in rec.calls), "already on the branch is enough")

    def test_an_example_on_the_branch_has_nothing_in_hand(self):
        # Test data kept on the branch to show the format is not a ticket, whatever entries it carries.
        issue = ticket("spam", spam_pairs("spamDomains: newsite"))
        example = self.spam_waiting({"spamDomains": ["newsite"]}, issue=18)
        example["body"] = dict({s.EXAMPLE_FIELD: "Test data."}, **example["body"])
        _, rec, _ = self.run_main(issue, [
            ("git fetch origin", [(0, ""), (0, ""), (1, "")]),
            ("git ls-tree -r", (0, "README.md\nspam/18.json\n")),
            ("git show origin/submissions:spam/18.json", (0, json.dumps(example["body"]))),
            ("git show origin/submissions:README.md", (0, README)),
            ("gh pr list", (0, "[]")),
            ("gh pr create", (0, "https://example/pull/9")),
        ])
        self.assertTrue(any(c[:3] == ["gh", "pr", "create"] for c in rec.calls), "the example is passed over")
        elsewhere = s.Elsewhere()
        elsewhere.add(example["body"])
        elsewhere.add({s.EXAMPLE_FIELD: "Test data.", "type": "translation", "issue": 7, "language": "de",
                       "english": "Save", "suggestion": "Speichern"})
        self.assertEqual((elsewhere.spam, elsewhere.translations), ({}, []))

    def test_the_ticket_is_not_compared_with_its_own_branch(self):
        # An edited ticket must not find itself waiting and end up proposing nothing.
        issue = ticket("spam", spam_pairs("spamDomains: newsite"))
        mine = self.spam_waiting({"spamDomains": ["newsite"]}, issue=42)
        answers = self.waiting(mine, branch="submission/42")
        _, rec, _ = self.run_main(issue, answers)
        self.assertTrue(any(c[:3] == ["gh", "pr", "create"] for c in rec.calls), "its own branch is passed over")

    def test_a_translation_that_is_accepted_already_opens_no_pull_request(self):
        accepted = {"type": "translation", "issue": 7, "submittedBy": "somebodyelse", "language": "de",
                    "texts": [{"english": "Save", "suggestion": "Speichern"}]}
        issue = ticket("translation", translation_pairs())
        _, rec, _ = self.run_main(issue, [
            ("git fetch origin", (0, "")),
            ("git ls-tree -r", (0, "README.md\ntranslations/de/7.json\n")),
            ("git show origin/submissions:translations/de/7.json", (0, json.dumps(accepted))),
            ("gh pr list", (0, "[]")),
        ], workspace(en={"Save": "Save"}))
        self.assertFalse(any(c[:3] == ["gh", "pr", "create"] for c in rec.calls))
        with open(rec.calls[-1][rec.calls[-1].index("--body-file") + 1], encoding="utf-8") as f:
            self.assertIn("#7 said the same about the same text and is accepted already", f.read())

    def test_a_ticket_branch_counts_for_its_own_ticket_only(self):
        # A ticket's branch starts from the submissions branch and so carries what was accepted by then. None of
        # that is waiting: read as such, one accepted fix would be counted as a voice once per open pull request.
        elsewhere_calls = self.waiting({"path": "translations/de/7.json", "body": {
            "type": "translation", "issue": 7, "submittedBy": "somebodyelse", "language": "de",
            "texts": [{"english": "Save", "suggestion": "Speichern"}]}})
        recorder = Recorder(elsewhere_calls)
        with mock.patch.object(s, "run", recorder):
            elsewhere = s.elsewhere_of("aaskjer/TwitchSentry", "submission/42")
        self.assertEqual(elsewhere.waiting, [], "the file of ticket 7 on the branch of ticket 18 is not ticket 18's")
        self.assertFalse(any(c[:2] == ["git", "show"] for c in recorder.calls), "and it is not even read")

    def test_another_wording_for_the_same_text_is_proposed_and_says_so(self):
        waiting = {"path": "translations/18.json",
                   "body": {"type": "translation", "issue": 18, "language": "de", "english": "Save",
                            "suggestion": "Sichern"}}
        issue = ticket("translation", translation_pairs())
        _, rec, _ = self.run_main(issue, self.waiting(waiting), workspace(en={"Save": "Save"}))
        created = next(c for c in rec.calls if c[:3] == ["gh", "pr", "create"])
        with open(created[created.index("--body-file") + 1], encoding="utf-8") as f:
            self.assertIn("**#18 wants something else for the same text.**", f.read())

    def test_the_same_text_in_another_language_is_its_own_decision(self):
        waiting = {"path": "translations/18.json",
                   "body": {"type": "translation", "issue": 18, "language": "pt-BR", "english": "Save",
                            "suggestion": "Speichern"}}
        issue = ticket("translation", translation_pairs())
        _, rec, _ = self.run_main(issue, self.waiting(waiting), workspace(en={"Save": "Save"}))
        self.assertTrue(any(c[:3] == ["gh", "pr", "create"] for c in rec.calls))


class TheLanguageCode(WorkflowHarness):
    """A translation or language ticket names its language by code: in its title, and in where its file goes."""

    def test_the_title_gets_the_code(self):
        self.assertEqual(s.title_with_code("Language: ", "Language", "nl", "Nederlands"), "Language (nl): Nederlands")
        self.assertEqual(s.title_with_code("Translation: Save", "Translation", "de", "x"), "Translation (de): Save")
        self.assertEqual(s.title_with_code("chat language: Nederlands", "Chat language", "nl", "x"), "Chat language (nl): Nederlands")
        self.assertEqual(s.title_with_code("Translation (fr): Save", "Translation", "de", "x"), "Translation (de): Save",
                         "a wrong code is replaced")
        self.assertEqual(s.title_with_code("My Dutch file (nl)", "Language", "nl", "x"), "My Dutch file (nl)",
                         "a title naming the code already stays")
        self.assertEqual(s.title_with_code(None, "Language", "nl", "Neder\nlands"), "Language (nl): Neder lands")

    def test_a_chat_language_has_its_own_folder(self):
        root = workspace(chat_en={"__version": 1, "Hi": "Hi"})
        with mock.patch.object(s, "fetch_attachment", return_value=json.dumps(sample_language_file()).encode("utf-8")):
            r = s.build("language", ticket("language", language_pairs(translates="Chat messages")), root)
        self.assertEqual(r.path, "languages/chat/nl.json")
        self.assertEqual(r.ticket_title, "Chat language (nl): Nederlands")

    def build_language_file(self, translates, en=None, chat_en=None):
        root = workspace(en=en, chat_en=chat_en)
        with mock.patch.object(s, "fetch_attachment", return_value=json.dumps(sample_language_file()).encode("utf-8")):
            return s.build("language", ticket("language", language_pairs(translates=translates)), root)

    def test_a_chat_file_picked_as_the_window_is_filed_as_chat(self):
        chat_en = dict({"__version": 1}, **{k: k for k in sample_language_file()})
        r = self.build_language_file("The settings window", chat_en=chat_en)
        self.assertEqual(r.problems, [])
        self.assertEqual((r.path, r.document.get("target")), ("languages/chat/nl.json", "chat"))
        self.assertIn("Covers 25 of 25 texts from the published `Language/Chat/en.json`", r.summary)
        self.assertIn("The form said *The settings window*, but the file's texts are the chat messages", r.summary)

    def test_a_window_file_picked_as_chat_is_filed_for_the_window(self):
        r = self.build_language_file("Chat messages", en={k: k for k in sample_language_file()})
        self.assertEqual((r.path, r.document.get("target")), ("languages/nl.json", None))
        self.assertIn("The form said *Chat messages*", r.summary)

    def test_a_file_matching_the_form_says_nothing_about_it(self):
        r = self.build_language_file("The settings window", en={k: k for k in sample_language_file()})
        self.assertEqual(r.path, "languages/nl.json")
        self.assertNotIn("The form said", r.summary)

    def test_the_form_preselects_the_settings_window(self):
        with open(TEMPLATES["language"], encoding="utf-8") as f:
            form = f.read()
        block = form[form.index("id: translates"):form.index("id: language-name")]
        self.assertRegex(block, r"options:\s*\n\s*- The settings window\s*\n\s*- Chat messages")
        self.assertRegex(block, r"(?m)^\s+default: 0\s*$")

    def test_the_ticket_is_retitled_after_its_pull_request(self):
        issue = ticket("translation", translation_pairs())
        issue["title"] = "Translation: Save"
        _, rec, _ = self.run_main(issue, [("gh pr create", (0, "https://github.com/aaskjer/TwitchSentry/pull/8\n"))],
                                  workspace(en={"Save": "Save"}))
        edit = next(c for c in rec.calls if c[:3] == ["gh", "issue", "edit"])
        self.assertEqual(edit[3], "42")
        self.assertEqual(edit[edit.index("--title") + 1], "Translation (de): Save")

    def test_a_title_with_the_code_is_left_alone(self):
        issue = ticket("translation", translation_pairs())
        issue["title"] = "Translation (de): Save"
        _, rec, _ = self.run_main(issue, [("gh pr create", (0, "https://github.com/aaskjer/TwitchSentry/pull/8\n"))],
                                  workspace(en={"Save": "Save"}))
        self.assertNotIn("gh issue edit", rec.commands())

    def test_a_second_open_file_for_the_same_language_is_pointed_out(self):
        others = json.dumps([{"number": 60, "url": "u", "headRefName": "submission/41", "title": "Language (nl) from #41"},
                             {"number": 61, "url": "u", "headRefName": "submission/40", "title": "Chat language (nl) from #40"},
                             {"number": 62, "url": "u", "headRefName": "submission/39", "title": "Language (nl-BE) from #39"}])
        with mock.patch.object(s, "fetch_attachment", return_value=json.dumps(sample_language_file()).encode("utf-8")):
            _, rec, _ = self.run_main(ticket("language", language_pairs()), [
                ("gh pr list", (0, others)),
                ("gh pr create", (0, "https://github.com/aaskjer/TwitchSentry/pull/8\n"))])
        created = next(c for c in rec.calls if c[:3] == ["gh", "pr", "create"])
        with open(created[created.index("--body-file") + 1], encoding="utf-8") as f:
            body = f.read()
        self.assertIn("**#60 brings a file for the same language too.**", body)
        self.assertNotIn("#61", body, "the chat messages are another file")
        self.assertNotIn("#62", body)


OPEN_SPAM_TICKET = '{"state": "OPEN", "labels": [{"name": "share: spam list"}]}'


class AMergedSubmission(WorkflowHarness):
    """What the workflow does when a pull request is closed. GitHub reads "Closes #N" only in a pull request
    into main, so for one into the submissions branch the script closes the ticket itself."""

    def pull(self, merged=True, base="submissions", head="submission/42", head_repo="aaskjer/TwitchSentry"):
        return {"number": 50, "merged": merged, "base": {"ref": base},
                "head": {"ref": head, "repo": {"full_name": head_repo} if head_repo else None}}

    def closed(self, pull, answers):
        return self.run_event({"action": "closed", "pull_request": pull}, answers)

    def test_merging_it_closes_its_ticket_and_says_where_the_file_is(self):
        code, rec, _ = self.closed(self.pull(), [("gh issue view", (0, OPEN_SPAM_TICKET))])
        self.assertEqual(code, 0)
        self.assertEqual(rec.commands(), ["gh issue view", "gh issue comment", "gh issue close"])
        self.assertEqual(rec.calls[0][3], "42")
        self.assertEqual(rec.calls[2][3:], ["42", "--repo", "aaskjer/TwitchSentry", "--reason", "completed"])
        with open(rec.calls[1][rec.calls[1].index("--body-file") + 1], encoding="utf-8") as f:
            body = f.read()
        self.assertIn("#50 was merged", body)
        self.assertIn("https://github.com/aaskjer/TwitchSentry/blob/submissions/spam/42.json", body)
        self.assertIn("spam feed", body)

    def test_a_translation_is_told_where_it_goes_next(self):
        answer = '{"state": "OPEN", "labels": [{"name": "share: translation"}]}'
        files = '{"files": [{"path": "translations/de/42.json"}]}'
        _, rec, _ = self.closed(self.pull(), [("gh issue view", (0, answer)), ("gh pr view", (0, files)),
                                              ("gh pr list", (0, "[]")), ("gh issue list", (0, json.dumps([
                                                  {"number": 42, "author": {"login": "somestreamer"}, "labels": []}]))),
                                              ("git show origin/submissions:translations/de/42.json", (0, json.dumps({
                                                  "type": "translation", "issue": 42, "language": "de",
                                                  "texts": [{"english": "Save", "suggestion": "Speichern"}]})))])
        # The file names the tickets that were counted, and the look around says which of them still wait elsewhere.
        self.assertEqual(rec.commands(), ["gh issue view", "gh pr view", "git fetch origin",
                                          "git show origin/submissions:translations/de/42.json",
                                          "git fetch origin", "git ls-tree -r", "gh pr list", "gh issue list",
                                          "gh issue comment", "gh issue close"])
        self.assertEqual(rec.calls[1][3], "50", "the merged pull request says which file it added")
        with open(rec.calls[8][rec.calls[8].index("--body-file") + 1], encoding="utf-8") as f:
            body = f.read()
        self.assertIn("/blob/submissions/translations/de/42.json", body)
        self.assertIn("language files on the `feed` branch", body)
        self.assertIn("a comment here says when", body)

    def test_a_language_file_is_found_under_its_language_code(self):
        answer = '{"state": "OPEN", "labels": [{"name": "share: language"}]}'
        files = '{"files": [{"path": "languages/chat/nl.json"}]}'
        _, rec, _ = self.closed(self.pull(), [("gh issue view", (0, answer)), ("gh pr view", (0, files))])
        with open(rec.calls[2][rec.calls[2].index("--body-file") + 1], encoding="utf-8") as f:
            body = f.read()
        self.assertIn("/blob/submissions/languages/chat/nl.json", body)
        self.assertIn("A file for a community language goes into the language files on the `feed` branch", body)
        self.assertIn("waits for the maintainer", body)

    def test_closing_it_without_merging_closes_its_ticket_as_not_planned(self):
        # More of it in APullRequestClosedWithoutAMerge.
        code, rec, _ = self.closed(self.pull(merged=False), [("gh api repos", (0, "[]")), ("gh issue view", (0, OPEN_SPAM_TICKET))])
        self.assertEqual(code, 0)
        self.assertEqual([c[3:] for c in rec.calls if c[:3] == ["gh", "issue", "close"]],
                         [["42", "--repo", "aaskjer/TwitchSentry", "--reason", "not planned"]])

    def test_only_a_branch_of_this_workflow_merged_into_submissions_counts(self):
        for merged in (True, False):
            for pull in (self.pull(merged, base="main"), self.pull(merged, head="claude/profiles-branch"),
                         self.pull(merged, head="submission/42/x"), self.pull(merged, head="submission/"),
                         self.pull(merged, head_repo="someone/TwitchSentry"), self.pull(merged, head_repo=None)):
                code, rec, _ = self.closed(pull, [])
                self.assertEqual((code, rec.calls), (0, []), pull)

    def test_a_ticket_already_closed_or_of_another_kind_is_left_as_it_is(self):
        for answer in ('{"state": "CLOSED", "labels": [{"name": "share: spam list"}]}',
                       '{"state": "OPEN", "labels": [{"name": "bug"}]}',
                       '{"state": "OPEN", "labels": [{"name": "share: profile"}]}'):
            code, rec, _ = self.closed(self.pull(), [("gh issue view", (0, answer))])
            self.assertEqual((code, rec.commands()), (0, ["gh issue view"]), answer)

    def test_a_ticket_github_cannot_find_fails_the_run(self):
        code, rec, _ = self.closed(self.pull(), [("gh issue view", (1, "", "GraphQL: Could not resolve to an issue"))])
        self.assertEqual((code, rec.commands()), (1, ["gh issue view"]))


SAVE = {"english": "Save", "suggestion": "Speichern"}
CANCEL = {"english": "Cancel", "suggestion": "Abbrechen"}


class FakeRepo:
    """Stands in for git and GitHub with a repository's state behind it: branches and their files, pull requests
    and tickets. Just enough of each call for what happens once translation tickets wait side by side."""

    def __init__(self):
        self.branches = {"submissions": {"README.md": README}}
        self.commits = {"submissions": "commit-of-submissions"}
        self.worktrees = {}
        self.pulls = {}
        self.tickets = {}
        self.calls = []
        # What GitHub says to a merge before it goes through, by pull request.
        self.refusals = {}
        # Branches another run pushes to between being read and being merged.
        self.moving = set()
        # Pull requests another run merges between being read and being merged here.
        self.taken_meanwhile = set()
        # What other runs do right before a push to a branch goes through, or a pull request from it is opened.
        self.before_push = {}
        self.before_pull = {}
        # Calls to gh that GitHub answers with an error, such as "issue list".
        self.broken = set()
        # Tickets the maintainer deleted.
        self.deleted = set()
        self.pushes = 0

    def asks(self, number, login="somestreamer", texts=None, relayed=False):
        """A translation ticket as an event brings it, open on GitHub."""
        issue = ticket("translation", translation_pairs(english="", current="", suggestion="", texts=texts or [SAVE]), number)
        issue["user"] = {"login": login}
        issue["title"] = "Translation (de): something"
        issue["labels"] = issue["labels"] + ([{"name": s.VIA_RELAY}] if relayed else [])
        said = self.tickets[number]["comments"] if number in self.tickets else []
        self.tickets[number] = {"issue": issue, "state": "OPEN", "comments": said}
        return issue

    def waits(self, number, login="somestreamer", texts=None, voices=(), relayed=False):
        """A translation ticket with its pull request open, #1000 + the ticket's number, and the tickets counted
        there: (number, account), and the English texts it asks the same for when that is not all of them."""
        self.asks(number, login, texts, relayed)
        document = {"type": "translation", "issue": number, "submittedBy": login, "submittedAt": "2026-09-14T12:00:00Z",
                    "language": "de", "texts": texts or [SAVE]}
        for voice in voices:
            wanted = [t for t in document["texts"] if len(voice) < 3 or t["english"] in voice[2]]
            self.asks(voice[0], voice[1], wanted, voice[1] == "TicketRelay")
            document.setdefault("voices", []).append(s.voice_entry(self.tickets[voice[0]]["issue"], document,
                                                                   [t["english"] for t in wanted]))
        branch, path = "submission/%d" % number, "translations/de/%d.json" % number
        content = json.dumps(document, ensure_ascii=False, indent=2) + "\n"
        self.branches[branch] = dict(self.branches["submissions"], **{path: content})
        self.commits[branch] = "commit-of-%d" % number
        self.pulls[1000 + number] = {"head": branch, "state": "OPEN", "sha": self.commits[branch], "path": path,
                                     "title": "Translation (de) from #%d" % number, "files": self.branches[branch],
                                     "body": s.with_voices("Merging this accepts it.", document)}
        return self

    def waits_with(self, kind, number):
        """A ticket with spam wording or a language file, with its pull request open."""
        self.waits(number)
        issue = ticket(kind, spam_pairs("spamDomains: newsite") if kind == "spam" else language_pairs(), number)
        self.tickets[number]["issue"] = issue
        path = "spam/%d.json" % number if kind == "spam" else "languages/nl.json"
        files = dict(self.branches["submissions"], **{path: json.dumps(
            {"type": "spam list" if kind == "spam" else "language", "issue": number})})
        self.branches["submission/%d" % number] = files
        self.pulls[1000 + number].update(files=files, path=path)
        return self

    def document(self, number):
        return json.loads(self.branches["submission/%d" % number]["translations/de/%d.json" % number])

    def counted(self, number):
        return [v["issue"] for v in self.document(number).get("voices", [])]

    def said(self, number):
        return self.tickets[number]["comments"]

    def state(self, number):
        return self.tickets[number]["state"]

    def event(self, number, merged):
        pull = self.pulls[1000 + number]
        return {"action": "closed", "pull_request": {
            "number": 1000 + number, "merged": merged, "base": {"ref": "submissions"},
            "head": {"ref": pull["head"], "sha": pull["sha"], "repo": {"full_name": "aaskjer/TwitchSentry"}}}}

    def merged_by_hand(self, number):
        """The maintainer's merge: the file is on the submissions branch, and GitHub has deleted the ticket's branch."""
        pull = self.pulls[1000 + number]
        self.branches["submissions"][pull["path"]] = self.branches.pop(pull["head"])[pull["path"]]
        pull["state"] = "MERGED"
        return self.event(number, True)

    def closed_by_hand(self, number):
        self.pulls[1000 + number]["state"] = "CLOSED"
        return self.event(number, False)

    def merged(self):
        return sorted(int(p["head"].split("/")[1]) for p in self.pulls.values() if p["state"] == "MERGED")

    def waiting(self):
        return sorted(int(p["head"].split("/")[1]) for p in self.pulls.values() if p["state"] == "OPEN" and not p.get("fork"))

    def merges_asked(self, number):
        return [c for c in self.calls if c[:4] == ["gh", "api", "--method", "PUT"] and "/pulls/%d/" % (1000 + number) in c[4]]

    def ticket_branches(self):
        return sorted(b for b in self.branches if b != "submissions")

    def __call__(self, args, check=True, cwd=None):
        args = list(args)
        self.calls.append(args)
        code, out, err = self.answer(args, cwd)
        if check and code != 0:
            raise subprocess.CalledProcessError(code, args, output=out, stderr=err or "failed")
        return subprocess.CompletedProcess(args, code, stdout=out, stderr=err)

    def answer(self, args, cwd):
        def value(name):
            return args[args.index(name) + 1]

        def text(name):
            with open(value(name), encoding="utf-8") as f:
                return f.read()

        if args[0] == "git":
            return self.git(args, cwd)
        if args[1] == "api":
            return self.api(args)
        what = args[1:3]
        if what == ["issue", "edit"]:
            self.tickets[int(args[3])]["issue"]["title"] = value("--title")
        if " ".join(what) in self.broken:
            return 1, "", "gh: Bad gateway (HTTP 502)"
        if what == ["pr", "list"]:
            return 0, json.dumps([
                {"number": n, "url": "https://example.invalid/pull/%d" % n, "headRefName": p["head"], "headRefOid": p["sha"],
                 "state": p["state"], "isCrossRepository": p.get("fork", False), "title": p.get("title", "")}
                for n, p in sorted(self.pulls.items()) if value("--state") == "all" or p["state"] == value("--state").upper()]), ""
        if what == ["pr", "create"]:
            branch = value("--head")
            self.before_pull.pop(branch, lambda: None)()
            number = 1000 + int(branch.split("/")[1])
            while number in self.pulls:
                number += 1000
            files = self.branches[branch]
            self.pulls[number] = {"head": branch, "state": "OPEN", "sha": self.commits[branch], "title": value("--title"),
                                  "body": text("--body-file"), "files": files,
                                  "path": next(p for p in files if p not in self.branches["submissions"])}
            return 0, "https://example.invalid/pull/%d\n" % number, ""
        if what == ["pr", "view"]:
            pull, field = self.pulls[int(args[3])], value("--json")
            return 0, json.dumps({"files": [{"path": pull["path"]}]}) if field == "files" else pull[field] + "\n", ""
        if what == ["pr", "edit"]:
            self.pulls[int(args[3])]["body"] = text("--body-file")
        if what == ["pr", "close"]:
            self.pulls[int(args[3])].update(state="CLOSED", comment=value("--comment"))
        if what == ["issue", "list"]:
            return 0, json.dumps([
                {"number": n, "author": {"login": t["issue"]["user"]["login"]}, "labels": t["issue"]["labels"]}
                for n, t in sorted(self.tickets.items())
                if t["state"] == "OPEN" and any(label["name"] == value("--label") for label in t["issue"]["labels"])]), ""
        if what == ["issue", "view"]:
            if int(args[3]) in self.deleted:
                return 1, "", "GraphQL: Could not resolve to an issue or pull request with the number of %s. (repository.issue)" % args[3]
            seen = self.tickets[int(args[3])]
            return 0, json.dumps({"state": seen["state"], "labels": seen["issue"]["labels"]}), ""
        if what == ["issue", "comment"]:
            self.tickets[int(args[3])]["comments"].append(text("--body-file"))
        if what == ["issue", "close"]:
            self.tickets[int(args[3])].update(state="CLOSED", reason=value("--reason"))
        return 0, "", ""

    def git(self, args, cwd):
        def files_of(name):
            if name.startswith("pull/"):
                return self.pulls[int(name.split("/")[1])]["files"]
            return self.branches.get(name)

        if args[1] == "fetch":
            return (0, "", "") if files_of(args[-1].split(":refs/remotes/origin/")[-1]) is not None else (128, "", "no such ref")
        if args[1] == "ls-tree":
            files = files_of(args[-1][len("origin/"):])
            return (0, "\n".join(sorted(files)) + "\n", "") if files is not None else (128, "", "")
        if args[1] == "show":
            name, path = args[2][len("origin/"):].split(":", 1)
            text = (files_of(name) or {}).get(path)
            return (0, text, "") if text is not None else (128, "", "no such file")
        if args[1] == "rev-parse":
            branch = args[2][len("refs/remotes/origin/"):]
            read = self.commits[branch]
            if branch in self.moving:
                self.commits[branch] = read + "-and-on"
            return 0, read + "\n", ""
        if args[1:3] == ["worktree", "add"]:
            self.worktrees[args[4]] = dict(files_of(args[5][len("refs/remotes/origin/"):]))
        if args[1] == "push":
            return self.push(args, cwd)
        return 0, "", ""

    def push(self, args, cwd):
        source, branch = args[-1].split(":refs/heads/")
        self.before_push.pop(branch, lambda: None)()
        lease = next((a.rsplit(":", 1)[1] for a in args if a.startswith("--force-with-lease=")), None)
        if lease is not None and self.commits.get(branch if branch in self.branches else None) != lease:
            return 1, "", "! [rejected] (stale info)"
        mine = [p for p in self.pulls.values() if p["head"] == branch and p["state"] == "OPEN" and not p.get("fork")]
        if not source:
            del self.branches[branch]
            for pull in mine:
                pull["state"] = "CLOSED"
            return 0, "", ""
        # The files the script wrote into its worktree, on top of what that started from.
        files = dict(self.worktrees[cwd])
        for folder, _, names in os.walk(cwd):
            for name in names:
                with open(os.path.join(folder, name), encoding="utf-8") as f:
                    files[os.path.relpath(os.path.join(folder, name), cwd).replace(os.sep, "/")] = f.read()
        self.pushes += 1
        self.branches[branch], self.commits[branch] = files, "push-%d" % self.pushes
        for pull in mine:
            pull.update(files=files, sha=self.commits[branch])
        return 0, "", ""

    def api(self, args):
        if "--method" not in args:
            if "/issues/" in args[2]:
                seen = self.tickets[int(args[2].rsplit("/", 1)[1])]
                return 0, json.dumps(dict(seen["issue"], state=seen["state"].lower())), ""
            return 0, json.dumps([{"ref": "refs/heads/" + b, "object": {"sha": self.commits[b]}}
                                  for b in sorted(self.branches) if b.startswith("submission/")]), ""
        method, path = args[args.index("--method") + 1], args[4]
        if method == "DELETE":
            branch = path.split("/git/refs/heads/")[1]
            if branch not in self.branches:
                return 1, "", "gh: Reference does not exist (HTTP 422)"
            del self.branches[branch]
            return 0, "", ""
        number = int(path.split("/pulls/")[1].split("/")[0])
        pull, fields = self.pulls[number], dict(a.split("=", 1) for a in args[5:] if "=" in a)
        if number in self.taken_meanwhile:
            pull["state"] = "MERGED"
            return 1, "", "gh: Pull Request is not mergeable (HTTP 405)"
        if self.refusals.get(number):
            return 1, "", self.refusals[number].pop(0)
        if fields.get("sha") != self.commits[pull["head"]]:
            return 1, "", "gh: Head branch was modified. Review and try the merge again. (HTTP 409)"
        if fields.get("merge_method") != "rebase":
            return 1, "", "gh: Merge commits are not allowed on this repository. (HTTP 405)"
        self.branches["submissions"][pull["path"]] = self.branches[pull["head"]][pull["path"]]
        pull["state"] = "MERGED"
        return 0, "{}", ""


class TranslationHarness(WorkflowHarness):
    def arrives(self, fake, number=42, login="somestreamer", texts=None, relayed=False):
        """A ticket is opened, or edited to ask for this now."""
        return self.looked_at(fake, fake.asks(number, login, texts, relayed))

    def looked_at(self, fake, issue):
        code, _, _ = self.run_main(issue, fake, workspace(en={"Save": "Save", "Cancel": "Cancel"}))
        return code


class OnePullRequestPerWording(TranslationHarness):
    """A translation is proposed once. Whoever asks for the same in the same words is counted in the pull request
    that proposes it, in the file itself, so who asked stays on record and the maintainer decides once."""

    def test_the_first_ticket_for_a_wording_gets_the_pull_request(self):
        fake = FakeRepo()
        self.assertEqual(self.arrives(fake), 0)
        self.assertEqual(fake.waiting(), [42])
        self.assertNotIn("voices", fake.document(42))
        self.assertNotIn("voices", fake.pulls[1042]["body"], "nobody else asks for it yet")
        self.assertIn("This is now a pull request: https://example.invalid/pull/1042", fake.said(42)[-1])

    def test_the_next_one_is_counted_there(self):
        fake = FakeRepo().waits(18, "somebodyelse")
        self.assertEqual(self.arrives(fake), 0)
        self.assertEqual((fake.waiting(), fake.ticket_branches()), ([18], ["submission/18"]), "no second pull request")
        document = fake.document(18)
        self.assertEqual(document["voices"], [{"issue": 42, "by": "somestreamer", "at": "2026-09-14T12:00:00Z"}])
        self.assertEqual((document["issue"], document["submittedBy"], document["texts"]), (18, "somebodyelse", [SAVE]))
        body = fake.pulls[1018]["body"]
        self.assertTrue(body.startswith("Merging this accepts it.\n\n"), "what it said before stays")
        self.assertIn("**2 tickets ask for this wording**, this one's included: #42 asks for the same. Merging this closes "
                      "them too, and closing it without a merge turns them down with it. Once more than 10 different "
                      "accounts ask for every text here, it is accepted without waiting for a merge.", body)
        self.assertEqual((fake.state(42), len(fake.said(42))), ("OPEN", 1), "it waits with the pull request")
        self.assertEqual(self.told_the_workflow(), "", "two accounts take nothing up")
        self.assertIn("#1018 asks for the same in the same words already, so this ticket is counted there", fake.said(42)[0])
        self.assertIn("Editing it checks it again.", fake.said(42)[0])

        self.arrives(fake, 43, "athird")
        self.assertEqual(fake.counted(18), [42, 43])
        self.assertIn("**3 tickets ask for this wording**, this one's included: #42, #43 ask for the same.", fake.pulls[1018]["body"])
        self.assertEqual(fake.pulls[1018]["body"].count(s.VOICES_START), 1, "written anew, not added once more")

    def test_a_counted_ticket_is_titled_like_any_other(self):
        fake = FakeRepo().waits(18, "somebodyelse")
        issue = fake.asks(42)
        issue["title"] = "Translation: Save"
        self.looked_at(fake, issue)
        self.assertEqual(fake.tickets[42]["issue"]["title"], "Translation (de): Save")

    def test_an_edit_that_changes_nothing_writes_nothing(self):
        fake = FakeRepo().waits(18, "somebodyelse")
        self.arrives(fake)
        self.arrives(fake, 18, "somebodyelse")
        pushes, body = fake.pushes, fake.pulls[1018]["body"]
        self.arrives(fake)
        self.arrives(fake, 18, "somebodyelse")
        self.assertEqual(fake.pushes, pushes)
        self.assertEqual(len(fake.said(42)), 1, "nor does it say the same again")
        self.assertEqual((fake.counted(18), fake.pulls[1018]["body"]), ([42], body))

    def test_a_second_ticket_from_an_account_that_asks_already_adds_nothing(self):
        for fake, by, first in ((FakeRepo().waits(18), "SomeStreamer", 18),
                                (FakeRepo().waits(18, "somebodyelse", voices=[(19, "somestreamer")]), "somestreamer", 19)):
            self.assertEqual(self.arrives(fake, login=by), 0)
            self.assertEqual((fake.waiting(), fake.pushes), ([18], 0))
            self.assertIn("#%d says the same about the same text, and is waiting to be picked up" % first, fake.said(42)[-1])
            self.assertIn("A second ticket from the same account adds nothing", fake.said(42)[-1])

    def test_one_that_took_the_place_of_a_closed_ticket_counts(self):
        fake = FakeRepo().waits(18, "somebodyelse", voices=[(19, "somestreamer")])
        fake.tickets[19]["state"] = "CLOSED"
        self.arrives(fake)
        self.assertEqual(fake.counted(18), [19, 42])

    def test_a_second_ticket_without_an_account_adds_nothing(self):
        fake = FakeRepo().waits(18, "TicketRelay", relayed=True)
        self.assertEqual(self.arrives(fake, login="TicketRelay", relayed=True), 0)
        self.assertEqual((fake.waiting(), fake.pushes), ([18], 0))
        self.assertIn("Tickets sent without a GitHub account count as one voice together", fake.said(42)[-1])

        fake = FakeRepo().waits(18, "somebodyelse")
        self.arrives(fake, login="TicketRelay", relayed=True)
        self.assertEqual(fake.counted(18), [42])
        self.assertNotIn("Editing it", fake.said(42)[-1], "whoever sent it cannot")

    def test_a_list_proposes_only_what_nobody_does_yet(self):
        fake = FakeRepo().waits(18, "somebodyelse")
        self.arrives(fake, texts=[SAVE, CANCEL])
        self.assertEqual(fake.document(42)["texts"], [CANCEL])
        self.assertEqual(fake.counted(18), [42])
        self.assertIn("1 other text(s) of the ticket are left out: #18 proposes them already", fake.pulls[1042]["body"])
        self.assertEqual(len(fake.said(42)), 1, "one comment for both")
        self.assertIn("This is now a pull request", fake.said(42)[0])
        self.assertIn("#1018 asks for some of these texts in the same words already", fake.said(42)[0])

    def test_a_ticket_is_counted_for_the_texts_it_asks_for(self):
        fake = FakeRepo().waits(18, "somebodyelse", [SAVE, CANCEL])
        self.arrives(fake)
        self.assertEqual(fake.document(18)["voices"][0]["texts"], ["Save"])
        self.assertIn("Every text here has 1 ticket(s) behind it so far", fake.pulls[1018]["body"])

    def test_other_words_are_a_pull_request_of_their_own(self):
        fake = FakeRepo().waits(18, "somebodyelse", [{"english": "Save", "suggestion": "Sichern"}])
        self.arrives(fake)
        self.assertEqual((fake.waiting(), fake.counted(18)), ([18, 42], []))
        self.assertIn("**#18 wants something else for the same text.**", fake.pulls[1042]["body"])

    def test_a_ticket_that_asks_for_one_text_in_two_wordings_is_answered(self):
        fake = FakeRepo()
        self.arrives(fake, texts=[SAVE, {"english": "Save", "suggestion": "Sichern"}])
        self.assertEqual(fake.waiting(), [])
        self.assertIn("the same English text in two different wordings", fake.said(42)[-1])
        self.arrives(fake, texts=[SAVE, SAVE])
        self.assertEqual(fake.document(42)["texts"], [SAVE], "the same twice is one")

    def test_a_pull_request_from_a_fork_gathers_nobody(self):
        # Anyone can open a pull request into the branch from a fork, and call its branch what they like.
        fake = FakeRepo().waits(18, "somebodyelse")
        fake.pulls[1018]["fork"] = True
        self.arrives(fake)
        self.assertEqual((fake.waiting(), fake.counted(18)), ([42], []))
        self.assertEqual(fake.pulls[1018]["body"], "Merging this accepts it.")

    def test_a_ticket_edited_to_ask_for_something_else_is_no_longer_counted(self):
        fake = FakeRepo().waits(18, "somebodyelse", voices=[(42, "somestreamer")])
        self.arrives(fake, texts=[{"english": "Save", "suggestion": "Sichern"}])
        self.assertNotIn("voices", fake.document(18))
        self.assertEqual(fake.pulls[1018]["body"], "Merging this accepts it.")
        self.assertEqual(fake.document(42)["texts"][0]["suggestion"], "Sichern")

        # Nor when what it says now cannot be read as a translation at all.
        fake = FakeRepo().waits(18, "somebodyelse", voices=[(42, "somestreamer"), (43, "athird")])
        self.arrives(fake, texts=[{"english": "Save", "suggestion": ""}])
        self.assertEqual((fake.counted(18), fake.waiting()), ([43], [18]))
        self.assertIn("There is nothing under *What it should say*", fake.said(42)[-1])

    def test_when_the_first_ticket_is_worded_anew_the_next_one_takes_over(self):
        fake = FakeRepo().waits(18, "somebodyelse", voices=[(42, "somestreamer"), (43, "athird")])
        self.assertEqual(self.arrives(fake, 18, "somebodyelse", [{"english": "Save", "suggestion": "Sichern"}]), 0)
        self.assertEqual(fake.waiting(), [18, 42])
        self.assertNotIn("voices", fake.document(18))
        self.assertNotIn("voices", fake.pulls[1018]["body"])
        self.assertEqual((fake.document(42)["texts"], fake.counted(42)), ([SAVE], [43]))
        self.assertIn("This is now a pull request: https://example.invalid/pull/1042", fake.said(42)[-1])
        self.assertIn("#1042 asks for the same in the same words already", fake.said(43)[-1])

    def test_when_the_first_ticket_changes_one_of_its_texts_only_that_one_moves(self):
        fake = FakeRepo().waits(18, "somebodyelse", [SAVE, CANCEL], voices=[(42, "somestreamer")])
        self.arrives(fake, 18, "somebodyelse", [SAVE, {"english": "Cancel", "suggestion": "Verwerfen"}])
        self.assertEqual(fake.document(18)["voices"][0]["texts"], ["Save"])
        self.assertEqual(fake.document(42)["texts"], [CANCEL])

        # A text it takes on besides is not one the others asked for.
        fake = FakeRepo().waits(18, "somebodyelse", voices=[(42, "somestreamer")])
        self.arrives(fake, 18, "somebodyelse", [SAVE, CANCEL])
        self.assertEqual(fake.document(18)["voices"][0]["texts"], ["Save"])
        self.assertEqual(fake.waiting(), [18])

    def test_a_ticket_left_with_nothing_of_its_own_gives_its_pull_request_up(self):
        fake = FakeRepo().waits(18, "somebodyelse", [{"english": "Save", "suggestion": "Sichern"}], voices=[(20, "athird")])
        fake.waits(42)
        self.assertEqual(self.arrives(fake, 18, "somebodyelse"), 0)
        self.assertEqual((fake.pulls[1018]["state"], fake.counted(42)), ("CLOSED", [18]))
        self.assertIn("Nothing was decided", fake.pulls[1018]["comment"])
        self.assertEqual(fake.document(20)["texts"][0]["suggestion"], "Sichern", "whoever was counted there takes over")
        self.assertEqual(fake.ticket_branches(), ["submission/20", "submission/42"])
        self.assertEqual([fake.state(n) for n in (18, 20, 42)], ["OPEN"] * 3, "and nobody was turned down")

    def test_two_that_arrive_together_end_up_in_one_pull_request(self):
        # Neither run saw the other's pull request before opening its own. Whichever looks again puts it right.
        for other, first, second in ((41, 41, 42), (43, 42, 43)):
            fake = FakeRepo()
            fake.before_pull["submission/42"] = lambda: fake.waits(other, "somebodyelse")
            self.assertEqual(self.arrives(fake), 0)
            self.assertEqual((fake.waiting(), fake.counted(first)), ([first], [second]))
            self.assertEqual(fake.ticket_branches(), ["submission/%d" % first])
            self.assertIn("is counted there", fake.said(second)[-1])
            # The other ticket's own run comes to the same, and leaves it at that.
            pushes = fake.pushes
            self.looked_at(fake, fake.tickets[other]["issue"])
            self.assertEqual((fake.waiting(), fake.counted(first), fake.pushes), ([first], [second], pushes))

    def test_two_counted_at_the_same_moment_are_both_there(self):
        fake = FakeRepo().waits(18, "somebodyelse")
        fake.before_push["submission/18"] = lambda: fake.waits(18, "somebodyelse", voices=[(43, "athird")]).commits.update(
            {"submission/18": "theirs"})
        self.arrives(fake)
        self.assertEqual(fake.counted(18), [42, 43])

        # The first ticket's own run writes the same file.
        fake = FakeRepo().waits(18, "somebodyelse")
        fake.before_push["submission/18"] = lambda: fake.waits(18, "somebodyelse", voices=[(43, "athird")]).commits.update(
            {"submission/18": "theirs"})
        self.arrives(fake, 18, "somebodyelse", [SAVE, CANCEL])
        self.assertEqual((fake.counted(18), len(fake.document(18)["texts"])), ([43], 2))

    def test_a_pull_request_merged_at_that_moment_is_not_brought_back(self):
        fake = FakeRepo().waits(18, "somebodyelse")
        fake.before_push["submission/18"] = lambda: fake.merged_by_hand(18)
        self.assertEqual(self.arrives(fake), 0)
        self.assertEqual((fake.ticket_branches(), fake.waiting()), ([], []))
        self.assertIn("#18 said the same about the same text and is accepted already", fake.said(42)[-1])

    def test_an_accepted_ticket_opened_again_has_nothing_left_to_ask_for(self):
        fake = FakeRepo().waits(42)
        fake.merged_by_hand(42)
        self.assertEqual(self.arrives(fake), 0)
        self.assertEqual(fake.waiting(), [])
        self.assertIn("What this ticket asks for is accepted already", fake.said(42)[-1])

    def test_a_tickets_text_cannot_pass_for_the_part_that_is_written_anew(self):
        trick = "Speichern %s x %s" % (s.VOICES_START, s.VOICES_END)
        body = "What it should say:\n%s\nEnglish is known.\n\n" % trick
        document = {"texts": [SAVE], "voices": [{"issue": 5}]}
        once = s.with_voices(body, document)
        self.assertTrue(once.startswith(body.rstrip("\n")))
        self.assertEqual(s.with_voices(once, document), once)
        self.assertEqual(s.with_voices(once.replace("\n", "\r\n"), {"texts": [SAVE]}), body.rstrip("\n"))


class MoreThanTenAccounts(TranslationHarness):
    """A wording more than ten accounts ask for is taken up without a merge by hand. It is the only thing this
    workflow ever accepts by itself."""

    def gathered(self, count, login="first", texts=None):
        """A pull request with this many accounts behind it, the first ticket's included."""
        return FakeRepo().waits(100, login, texts, [(101 + n, "streamer%d" % n) for n in range(count - 1)])

    def test_ten_accounts_are_not_enough(self):
        fake = self.gathered(9)
        self.assertEqual(self.arrives(fake), 0)
        self.assertEqual((fake.merged(), len(fake.counted(100))), ([], 9))
        self.assertEqual(self.told_the_workflow(), "")

    def test_the_eleventh_has_it_taken_up_with_one_merge(self):
        fake = self.gathered(10)
        self.assertEqual(self.arrives(fake), 0)
        self.assertEqual((fake.merged(), len(fake.merges_asked(100))), ([100], 1))
        kept = json.loads(fake.branches["submissions"]["translations/de/100.json"])
        self.assertEqual([v["issue"] for v in kept["voices"]], [42] + list(range(101, 110)), "who asked stays on record")
        self.assertEqual(fake.ticket_branches(), [])
        for number in [42] + list(range(100, 110)):
            self.assertEqual((fake.state(number), fake.tickets[number]["reason"]), ("CLOSED", "completed"), number)
            self.assertIn("More than 10 different accounts ask for this in the same words, so it is accepted without waiting "
                          "for a merge by hand. #1100 was merged", fake.said(number)[-1])
            self.assertIn("/blob/submissions/translations/de/100.json", fake.said(number)[-1])
            self.assertIn("a comment %s says when" % ("here" if number == 100 else "on #100"), fake.said(number)[-1])
        self.assertEqual(fake.merges_asked(100)[0][5:], ["-f", "merge_method=rebase", "-f", "sha=push-1"],
                         "as it was read: what was pushed since is not what was counted")
        # GitHub starts no run for what the workflow's own token merges, so the feed job has to be told.
        self.assertIn("merged=true", self.told_the_workflow())

    def test_tickets_sent_without_an_account_are_one_voice_together(self):
        # However they came to be listed: whoever sends them has no account, so nothing tells one from another.
        fake = FakeRepo().waits(100, "first", voices=[(101 + n, "streamer%d" % n) for n in range(8)]
                                + [(120 + n, "TicketRelay") for n in range(5)])
        self.arrives(fake)
        self.assertEqual(fake.merged(), [100], "nine accounts, this one, and the relay")

        fake = FakeRepo().waits(100, "first", voices=[(101 + n, "streamer%d" % n) for n in range(7)]
                                + [(120 + n, "TicketRelay") for n in range(5)])
        self.arrives(fake)
        self.assertEqual(fake.merged(), [])

    def test_an_account_counts_once_and_as_github_names_it(self):
        fake = self.gathered(10)
        fake.tickets[105]["issue"]["user"] = {"login": "Streamer0"}
        self.arrives(fake)
        self.assertEqual(fake.merged(), [], "the file names another account for it, but the ticket is streamer0's")

    def test_a_closed_ticket_has_withdrawn_its_voice(self):
        for closed in (100, 105):
            fake = self.gathered(10)
            fake.tickets[closed]["state"] = "CLOSED"
            self.arrives(fake)
            self.assertEqual(fake.merged(), [], closed)

        # Opened again it counts again, and can be the one that was missing.
        fake = self.gathered(11)
        fake.tickets[105]["state"] = "CLOSED"
        fake.tickets[105]["state"] = "OPEN"
        self.looked_at(fake, fake.tickets[105]["issue"])
        self.assertEqual((fake.merged(), fake.pushes), ([100], 0))

    def test_eleven_others_are_enough_when_the_first_ticket_is_closed(self):
        fake = self.gathered(11)
        fake.tickets[100]["state"] = "CLOSED"
        self.arrives(fake)
        self.assertEqual((fake.merged(), fake.said(100)), ([100], []), "it was closed by hand, so nothing is said there")
        self.assertEqual(fake.state(101), "CLOSED")

    def test_other_words_for_the_same_text_keep_waiting(self):
        fake = self.gathered(10).waits(150, "theotherone", [{"english": "Save", "suggestion": "Sichern"}])
        self.arrives(fake)
        self.assertEqual((fake.merged(), fake.waiting(), fake.state(150)), ([100], [150], "OPEN"))

    def test_every_text_of_the_pull_request_needs_the_accounts(self):
        fake = self.gathered(10, texts=[SAVE, CANCEL])
        self.arrives(fake)
        self.assertEqual(fake.merged(), [], "eleven ask for one of the two texts, ten for the other")
        self.arrives(fake, texts=[SAVE, CANCEL])
        self.assertEqual(fake.merged(), [100])

    def test_a_ticket_that_waits_for_something_else_too_stays_open(self):
        fake = self.gathered(10)
        self.arrives(fake, texts=[SAVE, CANCEL])
        self.assertEqual((fake.merged(), fake.waiting()), ([100], [42]))
        self.assertEqual(fake.state(42), "OPEN")
        self.assertIn("This ticket stays open: the rest of what it asks for still waits in #1042.", fake.said(42)[-1])
        self.assertEqual(fake.state(101), "CLOSED")

    def test_a_branch_written_to_since_it_was_read_is_left_to_whoever_did(self):
        fake = self.gathered(10)
        self.arrives(fake, texts=[CANCEL])
        fake.moving.add("submission/100")
        fake.waits(100, "first", voices=[(101 + n, "streamer%d" % n) for n in range(10)])
        self.assertEqual(self.looked_at(fake, fake.tickets[101]["issue"]), 0)
        self.assertEqual((fake.merged(), len(fake.merges_asked(100)), fake.state(101)), ([], 1, "OPEN"))
        self.assertEqual(self.told_the_workflow(), "")

    def test_a_pull_request_another_run_merged_meanwhile_is_no_failure(self):
        fake = self.gathered(10)
        fake.taken_meanwhile.add(1100)
        self.assertEqual(self.arrives(fake), 0)
        self.assertEqual(len(fake.merges_asked(100)), 1, "it is merged, so asking again would only wait for nothing")
        self.assertEqual(fake.said(101), [], "the run that merged it tells its tickets")

    def test_github_not_being_ready_to_merge_is_asked_again(self):
        # After every push to a branch GitHub works out anew whether its pull request can be merged.
        fake = self.gathered(10)
        fake.refusals[1100] = ["gh: Pull Request is not mergeable (HTTP 405)", "gh: Base branch was modified. Review and "
                               "try the merge again. (HTTP 405)"]
        self.assertEqual(self.arrives(fake), 0)
        self.assertEqual((fake.merged(), len(fake.merges_asked(100))), ([100], 3))

        for refusal, asked in (("gh: Pull Request is not mergeable (HTTP 405)", s.MERGE_ATTEMPTS), ("gh: Forbidden (HTTP 403)", 1)):
            fake = self.gathered(10)
            fake.refusals[1100] = [refusal] * s.MERGE_ATTEMPTS
            self.assertEqual(self.arrives(fake), 1, "the run says so")
            self.assertEqual((fake.merged(), len(fake.merges_asked(100))), ([], asked), refusal)
            self.assertEqual(fake.state(101), "OPEN")

    def test_nothing_but_a_translation_is_ever_taken_up_this_way(self):
        # Spam wording never gets as far as counting: a second ticket for an entry seconds it and opens no pull request.
        issue = ticket("spam", spam_pairs("spamDomains: newsite"))
        fake = FakeRepo()
        fake.tickets[42] = {"issue": issue, "state": "OPEN", "comments": []}
        self.run_main(issue, fake)
        self.assertFalse(any(c[:2] == ["gh", "api"] for c in fake.calls))
        self.assertIn("more than 10 different accounts", README)


class ATranslationTheMaintainerDecides(TranslationHarness):
    """Merging the one pull request accepts the wording for every ticket behind it. Closing it turns them all down."""

    def test_merging_it_closes_every_ticket_behind_it(self):
        fake = FakeRepo().waits(42, voices=[(43, "somebodyelse"), (47, "athird")])
        code, _, _ = self.run_event(fake.merged_by_hand(42), fake)
        self.assertEqual((code, fake.merged()), (0, [42]))
        self.assertIn("#1042 was merged, so this is accepted", fake.said(42)[-1])
        for number in (43, 47):
            self.assertIn("#1042 was merged, so the wording this ticket asks for is accepted: "
                          "https://github.com/aaskjer/TwitchSentry/blob/submissions/translations/de/42.json", fake.said(number)[-1])
            self.assertIn("a comment on #42 says when", fake.said(number)[-1])
        self.assertEqual([fake.tickets[n].get("reason") for n in (42, 43, 47)], ["completed"] * 3)
        self.assertEqual(self.told_the_workflow(), "", "a merge by hand starts the feed job by itself")

    def test_one_that_waits_for_something_else_too_stays_open(self):
        fake = FakeRepo().waits(42, voices=[(43, "somebodyelse")]).waits(50, "athird", [CANCEL], voices=[(42, "somestreamer")])
        fake.asks(42, texts=[SAVE, CANCEL])
        self.run_event(fake.merged_by_hand(42), fake)
        self.assertEqual([fake.state(n) for n in (42, 43, 50)], ["OPEN", "CLOSED", "OPEN"])
        self.assertIn("still waits in #1050", fake.said(42)[-1])

    def test_a_ticket_closed_by_hand_is_left_as_it_is(self):
        fake = FakeRepo().waits(42, voices=[(43, "somebodyelse")])
        fake.tickets[42]["state"] = "CLOSED"
        self.run_event(fake.merged_by_hand(42), fake)
        self.assertEqual((fake.said(42), fake.state(43)), ([], "CLOSED"))

    def test_closing_it_turns_every_ticket_behind_it_down(self):
        fake = FakeRepo().waits(42, voices=[(43, "somebodyelse"), (47, "athird")])
        code, _, _ = self.run_event(fake.closed_by_hand(42), fake)
        self.assertEqual((code, fake.ticket_branches()), (0, []))
        for number in (42, 43, 47):
            self.assertEqual((fake.state(number), fake.tickets[number]["reason"]), ("CLOSED", "not planned"))
            self.assertIn("The maintainer decided against this wording, so #1042 was closed without a merge.", fake.said(number)[-1])
            self.assertIn("A different wording is welcome in a new ticket.", fake.said(number)[-1])

        # So nothing is left that could carry the wording over the line later: whoever asks for it starts at one.
        self.arrives(fake, 60, "afourth")
        self.assertEqual((fake.waiting(), fake.counted(60)), ([60], []))

    def test_one_turned_down_in_part_stays_open_for_the_rest(self):
        fake = FakeRepo().waits(42, voices=[(43, "somebodyelse")]).waits(43, "somebodyelse", [CANCEL])
        self.run_event(fake.closed_by_hand(42), fake)
        self.assertEqual([fake.state(n) for n in (42, 43)], ["CLOSED", "OPEN"])
        self.assertIn("This ticket stays open: the rest of what it asks for still waits in #1043.", fake.said(43)[-1])
        self.assertNotIn("closed with it", fake.said(43)[-1])

    def test_a_branch_deleted_along_with_closing_it_changes_nothing(self):
        # The page of a closed pull request has a button for that. GitHub keeps the commit under the pull request.
        fake = FakeRepo().waits(42, voices=[(43, "somebodyelse")])
        event = fake.closed_by_hand(42)
        del fake.branches["submission/42"]
        code, _, _ = self.run_event(event, fake)
        self.assertEqual((code, fake.state(42), fake.state(43)), (0, "CLOSED", "CLOSED"))


class APullRequestClosedWithoutAMerge(WorkflowHarness):
    """GitHub deletes a pull request's branch only when it is merged. One that is closed instead would leave its
    submission/<ticket> branch in the repository for good."""

    def test_its_branch_is_deleted_and_its_ticket_closed_with_an_answer(self):
        for kind, against, instead in (("spam", "taking these entries up", "Other entries are welcome"),
                                       ("language", "taking this language file up", "A reworked file is welcome")):
            fake = FakeRepo().waits_with(kind, 42).waits_with(kind, 43)
            code, _, _ = self.run_event(fake.closed_by_hand(42), fake)
            self.assertEqual((code, fake.ticket_branches()), (0, ["submission/43"]))
            self.assertEqual((fake.state(42), fake.tickets[42]["reason"]), ("CLOSED", "not planned"))
            self.assertEqual(len(fake.said(42)), 1)
            self.assertIn("The maintainer decided against %s, so #1042 was closed without a merge." % against, fake.said(42)[0])
            self.assertIn("This ticket is closed with it. %s in a new ticket." % instead, fake.said(42)[0])
            self.assertEqual((fake.state(43), fake.said(43)), ("OPEN", []), "nobody else hears of it")

    def test_a_ticket_closed_by_hand_or_of_another_kind_is_left_as_it_is(self):
        fake = FakeRepo().waits_with("spam", 42).waits_with("language", 43)
        fake.tickets[42]["state"] = "CLOSED"
        fake.tickets[43]["issue"]["labels"] = [{"name": "bug"}]
        for number in (42, 43):
            code, _, _ = self.run_event(fake.closed_by_hand(number), fake)
            self.assertEqual((code, fake.said(number)), (0, []))
        self.assertEqual((fake.state(43), fake.ticket_branches()), ("OPEN", []))

    def test_a_pull_request_opened_again_meanwhile_turns_nobody_down(self):
        for kind in ("spam", "language", "translation"):
            fake = FakeRepo()
            fake.waits(42, voices=[(43, "somebodyelse")]) if kind == "translation" else fake.waits_with(kind, 42)
            event = fake.closed_by_hand(42)
            fake.pulls[1042]["state"] = "OPEN"
            code, _, _ = self.run_event(event, fake)
            self.assertEqual((code, fake.ticket_branches()), (0, ["submission/42"]), kind)
            self.assertEqual({(t["state"], len(t["comments"])) for t in fake.tickets.values()}, {("OPEN", 0)}, kind)

    def test_what_an_edit_has_put_forward_since_is_not_turned_down_with_it(self):
        fake = FakeRepo().waits_with("language", 42)
        event = fake.closed_by_hand(42)
        fake.pulls[2042] = dict(fake.pulls[1042], state="OPEN")
        code, _, _ = self.run_event(event, fake)
        self.assertEqual((code, fake.state(42), fake.said(42), fake.ticket_branches()), (0, "OPEN", [], ["submission/42"]))

    def test_a_deleted_ticket_is_no_failure_but_an_error_of_github_is(self):
        fake = FakeRepo().waits_with("language", 42).waits_with("spam", 43)
        fake.deleted.add(42)
        code, _, _ = self.run_event(fake.closed_by_hand(42), fake)
        self.assertEqual((code, fake.ticket_branches()), (0, ["submission/43"]))
        fake.broken.add("issue view")
        code, _, _ = self.run_event(fake.closed_by_hand(43), fake)
        self.assertEqual((code, fake.ticket_branches(), fake.state(43)), (1, [], "OPEN"))

    def test_its_branch_is_deleted_even_when_its_ticket_cannot_be_told(self):
        fake = FakeRepo().waits(42)
        fake.broken.add("issue list")
        code, _, _ = self.run_event(fake.closed_by_hand(42), fake)
        self.assertEqual((code, fake.ticket_branches()), (1, []), "and the run says something went wrong")

    def test_a_branch_an_earlier_run_left_behind_goes_with_it(self):
        fake = FakeRepo().waits(42).waits(92)
        fake.closed_by_hand(92)
        self.run_event(fake.closed_by_hand(42), fake)
        self.assertEqual(fake.ticket_branches(), [])

    def test_a_branch_in_use_stays(self):
        fake = FakeRepo().waits(42).waits(43).waits(44).waits(45).waits(46)
        # 43 waits. 44 was merged and GitHub has not deleted it. An edit pushed 45 again after it was closed. 46 was
        # closed, and an edit has opened a new pull request from the same branch.
        fake.pulls[1044]["state"] = "MERGED"
        fake.closed_by_hand(45)
        fake.commits["submission/45"] = "pushed-again"
        fake.closed_by_hand(46)
        fake.pulls[2046] = dict(fake.pulls[1046], state="OPEN")
        self.run_event(fake.closed_by_hand(42), fake)
        self.assertEqual(fake.ticket_branches(), ["submission/43", "submission/44", "submission/45", "submission/46"])

    def test_a_branch_that_is_no_tickets_is_never_touched(self):
        fake = FakeRepo().waits(42)
        fake.branches["submission/42/x"] = {}
        fake.commits["submission/42/x"] = "commit-of-42"
        fake.pulls[1500] = {"head": "submission/42/x", "state": "CLOSED", "sha": "commit-of-42", "path": ""}
        self.run_event(fake.closed_by_hand(42), fake)
        self.assertEqual(fake.ticket_branches(), ["submission/42/x"])

    def test_a_run_by_hand_deletes_what_is_left_over(self):
        fake = FakeRepo().waits(92).waits(43)
        fake.closed_by_hand(92)
        code, _, _ = self.run_event({"inputs": {}}, fake, name="workflow_dispatch")
        self.assertEqual((code, fake.ticket_branches()), (0, ["submission/43"]))

    def test_with_nothing_left_over_it_asks_no_further(self):
        fake = FakeRepo()
        self.run_event({"inputs": {}}, fake, name="workflow_dispatch")
        self.assertEqual([c[:2] for c in fake.calls], [["gh", "api"]])


class TheWorkflowFile(unittest.TestCase):
    """What the script counts on in .github/workflows/community-submissions.yml."""

    @classmethod
    def setUpClass(cls):
        with open(os.path.join(REPO_ROOT, ".github", "workflows", "community-submissions.yml"), encoding="utf-8") as f:
            cls.text = f.read()

    def job(self, name):
        return re.search(r"^  %s:\n(.*?)(?=^  \S|\Z)" % name, self.text, re.S | re.M).group(1)

    def test_what_the_ticket_job_merged_itself_is_published_in_the_same_run(self):
        self.assertIn("merged: ${{ steps.ticket.outputs.merged }}", self.job("submission"))
        self.assertIn("id: ticket", self.job("submission"))
        feed = self.job("feed")
        self.assertIn("needs: [submission, accepted]", feed)
        self.assertIn("needs.submission.outputs.merged == 'true'", feed)
        self.assertIn("!cancelled()", feed, "it runs when the jobs it waits for were skipped, which is every time but one")

    def test_a_pull_request_closed_without_a_merge_has_a_job_that_may_delete_its_branch(self):
        rejected = self.job("rejected")
        self.assertIn("github.event.pull_request.merged == false", rejected)
        self.assertIn("github.event.pull_request.head.repo.full_name == github.repository", rejected)
        self.assertIn("contents: write", rejected)
        self.assertIn("persist-credentials: false", rejected, "nothing of the pull request is checked out or run")

        self.assertIn("issues: write", rejected, "it closes the tickets behind it")

    def test_the_job_after_a_merge_by_hand_can_write_to_tickets_only(self):
        accepted = self.job("accepted")
        self.assertIn("contents: read", accepted)
        self.assertIn("issues: write", accepted)
        self.assertIn("pull-requests: read", accepted)

    def test_a_translation_ticket_opened_again_is_looked_at_again(self):
        self.assertIn("types: [opened, edited, reopened]", self.text)
        self.assertIn("(github.event.action != 'reopened' || contains(github.event.issue.labels.*.name, 'share: translation'))",
                      self.job("submission"))


if __name__ == "__main__":
    unittest.main()
