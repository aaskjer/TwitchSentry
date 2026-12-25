"""Tests for feed_languages.py against feed branches it builds in a temporary folder. Nothing here runs git."""

import hashlib
import json
import os
import shutil
import tempfile
import unittest

import feed_languages as f

NOW = "2026-12-08T10:00:00Z"


def lang(name, code, version, texts, by=None, extra=None):
    file = {"__languageName": name, "__languageCode": code, "__version": version}
    if by:
        file["__by"] = by
    file.update(extra or {})
    file.update(texts)
    return file


ENGLISH = {"Save": "Save", "Hello {user}": "Hello {user}", "New wording": "New wording",
           "Two\nlines": "Two\nlines", "Cancel": "Cancel"}
OLD_ENGLISH = {"Save": "Save", "Old wording": "Old wording", "Cancel": "Cancel"}
CHAT_ENGLISH = {"{user}, no links please.": "{user}, no links please."}


class Branch:
    """A feed branch in a folder: the files of today's release, one older generation, and their manifest."""

    def __init__(self, test):
        self.root = tempfile.mkdtemp(prefix="ts-feed-test-")
        test.addCleanup(shutil.rmtree, self.root, True)
        self.files = {}
        self.write_lang("Language/en.json", lang("English", "en", 17, ENGLISH))
        self.write_lang("Language/de.json", lang("Deutsch", "de", 16, {
            "Save": "Speichern", "Hello {user}": "Hallo {user}", "New wording": "Alte Übersetzung",
            "Two\nlines": "Zwei\nZeilen", "Cancel": "Abbrechen"}, extra={"__check": ["New wording"]}))
        self.write_lang("Language/nl.json", lang("Nederlands", "nl", 7, {
            "Save": "Opslaan", "Hello {user}": "Hallo {user}", "New wording": "New wording",
            "Two\nlines": "Twee\nregels", "Cancel": "Cancel"}, by="dutchyray", extra={"__dateFormat": "dd-MM-yyyy"}))
        self.write_lang("Language/Chat/en.json", lang("English", "en", 4, CHAT_ENGLISH))
        self.write_lang("Language/Chat/de.json", lang("Deutsch", "de", 4, {"{user}, no links please.": "{user}, bitte keine Links."}))
        self.write_lang("Language/v4.1.0-beta.2/en.json", lang("English", "en", 15, OLD_ENGLISH))
        self.write_lang("Language/v4.1.0-beta.2/de.json", lang("Deutsch", "de", 14, {
            "Save": "Speichern", "Old wording": "Alt", "Cancel": "Abbrechen"}))
        self.write("Language/index.json", f.dump([{"code": "en", "name": "English", "version": 17},
                                                  {"code": "de", "name": "Deutsch", "version": 16},
                                                  {"code": "nl", "name": "Nederlands", "version": 7, "by": "dutchyray"}]) + "\n")
        self.write("Language/Chat/index.json", f.dump([{"code": "en", "name": "English", "version": 4},
                                                       {"code": "de", "name": "Deutsch", "version": 4}]) + "\n")
        self.write("text-renames.json", json.dumps({"window": [{"from": "Old wording", "to": "New wording"}], "chat": []}))
        entries = {"spam.json": {"version": 40, "sha256": "0" * 64, "size": 10}}
        for rel in sorted(self.files):
            data = self.files[rel].encode("utf-8")
            entry = {"version": json.loads(self.files[rel])["__version"], "sha256": hashlib.sha256(data).hexdigest(), "size": len(data)}
            entry["minClient"] = "v4.1.0-beta.2" if "/v4.1.0-beta.2/" in rel else "v4.1.0-beta.3"
            entries[rel] = entry
        self.write("manifest.json", f.dump({"schema": 1, "generated": "x", "commit": "a" * 40, "files": entries}) + "\n")

    def write_lang(self, rel, file):
        self.files[rel] = f.language_text(file)
        self.write(rel, self.files[rel])

    def write(self, rel, text):
        f.write_text(os.path.join(self.root, *rel.split("/")), text)

    def text(self, rel):
        return f.read_text(os.path.join(self.root, *rel.split("/")))

    def json(self, rel):
        return f.parse(self.text(rel))

    def index(self, rel, code):
        return next(e for e in self.json(rel) if e["code"] == code)


def fix(issue, code, pairs, target=None):
    document = {"type": "translation", "issue": issue, "submittedBy": "someone", "language": code,
                "texts": [{"english": e, "suggestion": s} for e, s in pairs]}
    if target:
        document["target"] = target
    return document


def complete(issue, code, file, credit="Anouk", name=None, target=None):
    document = {"type": "language", "issue": issue, "submittedBy": "someone", "languageCode": code,
                "languageName": name or file.get("__languageName"), "credit": credit, "file": file}
    if target:
        document["target"] = target
    return document


class TheWriter(unittest.TestCase):
    """The bytes Newtonsoft writes: installs hold each file to the manifest's SHA256."""

    def test_escapes_like_newtonsoft(self):
        text = f.dump({"a": "q\"b\\\n\r\t\b\f\x01\x1f\x7f\x85\u2028\u2029é😀<>&'"})
        self.assertEqual(text, '{\n  "a": "q\\"b\\\\\\n\\r\\t\\b\\f\\u0001\\u001f\x7f\\u0085\\u2028\\u2029é😀<>&\'"\n}')

    def test_nesting_and_empty_containers(self):
        self.assertEqual(f.dump({"x": [{"y": 1}], "e": [], "o": {}, "b": True, "n": None}),
                         '{\n  "x": [\n    {\n      "y": 1\n    }\n  ],\n  "e": [],\n  "o": {},\n  "b": true,\n  "n": null\n}')

    def test_a_language_file_is_crlf_without_a_final_newline(self):
        text = f.language_text({"__version": 1, "A": "B"})
        self.assertEqual(text, '{\r\n  "__version": 1,\r\n  "A": "B"\r\n}')

    def test_an_index_keeps_its_shape(self):
        self.assertEqual(f.index_text([], "[]\n"), "[]\n")
        self.assertEqual(f.index_text([{"code": "de"}], "[\r\n]"), '[\r\n  {\r\n    "code": "de"\r\n  }\r\n]')


class TheTextRules(unittest.TestCase):
    def test_placeholders_and_line_breaks(self):
        self.assertIsNone(f.problem("Hello {user}", "Hallo {user}"))
        self.assertIn("placeholders", f.problem("Hello {user}", "Hallo"))
        self.assertIsNone(f.problem("Hi {pronoun:he|she|they}", "Hallo"))
        self.assertIn("line break", f.problem("Two\nlines", "Zwei Zeilen"))
        self.assertEqual(f.problem("Save", ""), "is empty")

    def test_invisible_characters(self):
        self.assertIn("invisible", f.problem("Save", "Spei\u200bchern"))
        self.assertIsNone(f.problem("A\u200dB", "A\u200dB"))
        # Above U+FFFF too: a tag character hides text, an emoji there is a character like any other.
        tag, emoji = chr(0xE0067), chr(0x1F600)
        self.assertIn("invisible", f.problem("Flag", "Flagge" + tag))
        self.assertIsNone(f.problem("Flag" + tag, "Flagge" + tag))
        self.assertIsNone(f.problem("Hi", "Hi " + emoji))


class TheRenames(unittest.TestCase):
    RULES = [("A", "B"), ("B", "C")]

    def test_resolve_follows_the_chain_while_the_key_is_missing(self):
        self.assertEqual(f.resolve("A", self.RULES, {"C"}.__contains__), "C")
        self.assertEqual(f.resolve("A", self.RULES, {"A"}.__contains__), "A")
        self.assertEqual(f.resolve("X", self.RULES, set().__contains__), "X")

    def test_a_translation_moves_marked(self):
        file = {"__version": 1, "A": "Eins", "Z": "Z"}
        f.apply_renames(file, [("A", "B")])
        self.assertEqual(list(file.items()), [("__version", 1), ("__check", ["B"]), ("B", "Eins"), ("Z", "Z")])

    def test_an_english_placeholder_moves_unmarked(self):
        file = {"A": "A"}
        f.apply_renames(file, [("A", "B")])
        self.assertEqual(file, {"B": "B"})

    def test_bad_rules_are_refused(self):
        with self.assertRaises(ValueError):
            f.read_renames('{"window": [{"from": "A", "to": "A"}]}', "window")


class AFix(unittest.TestCase):
    def setUp(self):
        self.branch = Branch(self)

    def test_it_goes_into_the_file_one_version_up(self):
        outcome = f.publish_into(self.branch.root, [fix(60, "de", [("Save", "Sichern")])], NOW)
        self.assertEqual(self.branch.json("Language/de.json")["Save"], "Sichern")
        self.assertEqual(self.branch.json("Language/de.json")["__version"], 17)
        self.assertEqual(self.branch.index("Language/index.json", "de")["version"], 17)
        # The older generation still has the same English, so it gets the fix too.
        self.assertEqual(self.branch.json("Language/v4.1.0-beta.2/de.json")["Save"], "Sichern")
        self.assertEqual(outcome.versions, {"Language/de.json": 17, "Language/v4.1.0-beta.2/de.json": 15})
        record = outcome.records[0]
        self.assertEqual((record["issue"], record["kind"], record["target"], record["code"]), (60, "translation", "window", "de"))
        self.assertEqual(record["texts"], {"Save": "Sichern"})
        self.assertEqual(record["versions"]["Language/de.json"], 17)

    def test_the_tickets_counted_with_it_change_nothing(self):
        # submission.py names every ticket that asked for the same in the file of the one that was merged.
        counted = dict(fix(60, "de", [("Save", "Sichern")]), voices=[{"issue": 61, "by": "someoneelse", "texts": ["Save"]}])
        outcome = f.publish_into(self.branch.root, [counted], NOW)
        self.assertEqual([(r["issue"], r["texts"]) for r in outcome.records], [(60, {"Save": "Sichern"})])
        self.assertEqual(self.branch.json("Language/de.json")["__version"], 17)
        self.assertNotIn(61, [r["issue"] for r in self.branch.json("Language/applied.json")["tickets"]])

    def test_the_file_keeps_its_format(self):
        f.publish_into(self.branch.root, [fix(60, "de", [("Save", "Sichern")])], NOW)
        text = self.branch.text("Language/de.json")
        self.assertEqual(text, f.language_text(f.parse(text)))
        self.assertNotIn("\n", text.replace("\r\n", ""))
        self.assertFalse(text.endswith("\n"))

    def test_applied_json_starts_with_the_tickets_from_before(self):
        f.publish_into(self.branch.root, [fix(60, "de", [("Save", "Sichern")])], NOW)
        applied = self.branch.json("Language/applied.json")
        self.assertEqual(applied["tickets"][0], {"issue": 47, "before": True})
        self.assertEqual(applied["tickets"][1]["issue"], 60)

    def test_a_ticket_from_before_is_not_applied_again(self):
        old = complete(47, "nl", lang("Nederlands", "nl", 4, {"Save": "Bewaren"}, by="dutchyray"))
        self.assertIsNone(f.publish_into(self.branch.root, [old], NOW))
        self.assertEqual(self.branch.json("Language/nl.json")["Save"], "Opslaan")

    def test_nothing_twice(self):
        tickets = [fix(60, "de", [("Save", "Sichern")])]
        f.publish_into(self.branch.root, tickets, NOW)
        self.assertIsNone(f.publish_into(self.branch.root, tickets, NOW))

    def test_a_later_run_catches_up_on_every_ticket_it_missed(self):
        f.publish_into(self.branch.root, [fix(60, "de", [("Save", "Sichern")])], NOW)
        outcome = f.publish_into(self.branch.root, [fix(60, "de", [("Save", "Sichern")]), fix(61, "de", [("Cancel", "Abbruch")]),
                                                    fix(62, "nl", [("Cancel", "Annuleren")])], NOW)
        self.assertEqual([r["issue"] for r in outcome.records], [61, 62])
        self.assertEqual(self.branch.json("Language/de.json")["__version"], 18)
        self.assertEqual(self.branch.json("Language/nl.json")["Cancel"], "Annuleren")

    def test_two_fixes_in_one_run_raise_the_file_once(self):
        outcome = f.publish_into(self.branch.root, [fix(60, "de", [("Save", "Sichern")]), fix(61, "de", [("Cancel", "Abbruch")])], NOW)
        self.assertEqual(self.branch.json("Language/de.json")["__version"], 17)
        self.assertEqual([r["versions"]["Language/de.json"] for r in outcome.records], [17, 17])

    def test_what_the_file_already_says_changes_nothing(self):
        outcome = f.publish_into(self.branch.root, [fix(60, "de", [("Save", "Speichern")])], NOW)
        self.assertEqual(outcome.versions, {})
        self.assertEqual(self.branch.json("Language/de.json")["__version"], 16)
        self.assertIn("already says", f.ticket_comment(outcome.records[0], "o/r"))

    def test_a_fix_for_a_reworded_text_lands_on_the_new_wording_and_clears_its_mark(self):
        outcome = f.publish_into(self.branch.root, [fix(60, "de", [("Old wording", "Neue Übersetzung")])], NOW)
        de = self.branch.json("Language/de.json")
        self.assertEqual(de["New wording"], "Neue Übersetzung")
        self.assertNotIn("__check", de)
        self.assertEqual(outcome.records[0]["texts"], {"New wording": "Neue Übersetzung"})
        # The older generation has the old wording itself.
        self.assertEqual(self.branch.json("Language/v4.1.0-beta.2/de.json")["Old wording"], "Neue Übersetzung")

    def test_a_text_the_published_english_lacks_waits_for_the_project(self):
        outcome = f.publish_into(self.branch.root, [fix(60, "de", [("Brand new", "Ganz neu")])], NOW)
        self.assertEqual(outcome.records[0]["pending"], {"Brand new": "Ganz neu"})
        self.assertEqual(outcome.records[0]["texts"], {})
        self.assertEqual(outcome.versions, {})
        self.assertIn("newer window", f.ticket_comment(outcome.records[0], "o/r"))

    def test_a_broken_text_is_left_out(self):
        outcome = f.publish_into(self.branch.root, [fix(60, "de", [("Hello {user}", "Hallo"), ("Save", "Sichern")])], NOW)
        record = outcome.records[0]
        self.assertIn("placeholders", record["left"]["Hello {user}"])
        self.assertEqual(self.branch.json("Language/de.json")["Hello {user}"], "Hallo {user}")
        self.assertIn("Left out", f.ticket_comment(record, "o/r"))

    def test_an_older_ticket_with_one_text(self):
        document = {"type": "translation", "issue": 30, "language": "de", "english": "Save", "suggestion": "Sichern"}
        f.publish_into(self.branch.root, [document], NOW)
        self.assertEqual(self.branch.json("Language/de.json")["Save"], "Sichern")

    def test_a_chat_fix(self):
        outcome = f.publish_into(self.branch.root, [fix(60, "de", [("{user}, no links please.", "{user}, keine Links bitte.")], "chat")], NOW)
        self.assertEqual(self.branch.json("Language/Chat/de.json")["{user}, no links please."], "{user}, keine Links bitte.")
        self.assertEqual(outcome.versions, {"Language/Chat/de.json": 5})
        self.assertEqual(self.branch.index("Language/Chat/index.json", "de")["version"], 5)
        self.assertEqual(self.branch.json("Language/de.json")["__version"], 16)

    def test_a_language_the_branch_does_not_have_waits_for_the_project(self):
        outcome = f.publish_into(self.branch.root, [fix(60, "es", [("Save", "Guardar")])], NOW)
        self.assertEqual(outcome.records[0]["pending"], {"Save": "Guardar"})
        self.assertEqual(outcome.versions, {})

    def test_no_language_code_is_no_path(self):
        outcome = f.publish_into(self.branch.root, [fix(60, "../x", [("Save", "Sichern")])], NOW)
        self.assertEqual(outcome.versions, {})
        self.assertIn("", outcome.records[0]["left"])


class TheManifest(unittest.TestCase):
    def setUp(self):
        self.branch = Branch(self)

    def test_it_names_the_commit_and_the_new_bytes(self):
        outcome = f.publish_into(self.branch.root, [fix(60, "de", [("Save", "Sichern")])], NOW)
        manifest = f.parse(outcome.feed.manifest_text(outcome.versions, "b" * 40, NOW))
        self.assertEqual(manifest["commit"], "b" * 40)
        with open(os.path.join(self.branch.root, "Language", "de.json"), "rb") as file:
            data = file.read()
        self.assertEqual(manifest["files"]["Language/de.json"],
                         {"version": 17, "sha256": hashlib.sha256(data).hexdigest(), "size": len(data), "minClient": "v4.1.0-beta.3"})
        self.assertEqual(manifest["files"]["spam.json"]["version"], 40)
        self.assertNotIn("Language/applied.json", manifest["files"])
        self.assertNotIn("Language/index.json", manifest["files"])

    def test_a_new_language_takes_the_minimum_client_of_english_beside_it(self):
        italian = lang("Italiano", "it", 1, {"Save": "Salva", "Cancel": "Annulla"})
        outcome = f.publish_into(self.branch.root, [complete(70, "it", italian, credit="Gianni")], NOW)
        manifest = f.parse(outcome.feed.manifest_text(outcome.versions, "b" * 40, NOW))
        self.assertEqual(manifest["files"]["Language/it.json"]["minClient"], "v4.1.0-beta.3")
        self.assertEqual(list(manifest["files"])[-1], "Language/it.json")


class ACompleteFile(unittest.TestCase):
    def setUp(self):
        self.branch = Branch(self)

    def test_a_community_language_takes_the_translators_file(self):
        offered = lang("Nederlands", "nl", 3, {"Save": "Bewaren", "New wording": "Nieuwe tekst", "Cancel": "Annuleren",
                                               "Unknown": "Weg"}, by="Anouk")
        outcome = f.publish_into(self.branch.root, [complete(80, "nl", offered)], NOW)
        nl = self.branch.json("Language/nl.json")
        self.assertEqual(nl["Save"], "Bewaren")
        self.assertEqual(nl["Two\nlines"], "Twee\nregels")
        self.assertNotIn("Unknown", nl)
        self.assertEqual(nl["__by"], "dutchyray, Anouk")
        self.assertEqual(nl["__dateFormat"], "dd-MM-yyyy")
        self.assertEqual(nl["__version"], 8)
        self.assertEqual(list(nl)[:5], ["__languageName", "__languageCode", "__version", "__by", "__dateFormat"])
        self.assertEqual([k for k in nl if not k.startswith("__")], list(ENGLISH))
        entry = self.branch.index("Language/index.json", "nl")
        self.assertEqual((entry["version"], entry["by"]), (8, "dutchyray, Anouk"))
        record = outcome.records[0]
        self.assertEqual((record["kind"], record["translated"], record["of"]), ("language", 5, 5))
        self.assertIn("5 of 5", f.ticket_comment(record, "o/r"))

    def test_an_old_wording_in_the_file_moves_marked(self):
        offered = lang("Nederlands", "nl", 3, {"Old wording": "Oude tekst"}, by="dutchyray")
        f.publish_into(self.branch.root, [complete(80, "nl", offered, credit="dutchyray")], NOW)
        nl = self.branch.json("Language/nl.json")
        self.assertEqual(nl["New wording"], "Oude tekst")
        self.assertEqual(nl["__check"], ["New wording"])
        self.assertEqual(nl["__by"], "dutchyray")

    def test_a_new_language_starts_at_one(self):
        italian = lang("Italiano", "it", 9, {"Save": "Salva"})
        outcome = f.publish_into(self.branch.root, [complete(70, "it", italian, credit="Gianni")], NOW)
        it = self.branch.json("Language/it.json")
        self.assertEqual((it["__version"], it["__by"], it["Save"], it["Cancel"]), (1, "Gianni", "Salva", "Cancel"))
        self.assertEqual(self.branch.index("Language/index.json", "it"), {"code": "it", "name": "Italiano", "version": 1, "by": "Gianni"})
        self.assertEqual(outcome.versions, {"Language/it.json": 1})

    def test_a_language_the_project_translates_waits_for_review(self):
        offered = lang("Deutsch", "de", 16, {"Save": "Sichern", "Cancel": "Abbrechen", "Hello {user}": "Hallo",
                                             "New wording": "New wording"})
        outcome = f.publish_into(self.branch.root, [complete(90, "de", offered, credit="Jemand")], NOW)
        self.assertEqual(outcome.versions, {})
        self.assertEqual(self.branch.json("Language/de.json")["Save"], "Speichern")
        record = outcome.records[0]
        self.assertEqual(record["review"], {"Save": "Sichern"})
        self.assertIn("placeholders", record["left"]["Hello {user}"])
        self.assertIn("wait for review", f.ticket_comment(record, "o/r"))
        self.assertEqual(f.parse(self.branch.text("Language/applied.json"))["tickets"][-1]["review"], {"Save": "Sichern"})

    def test_a_chat_language(self):
        offered = lang("Nederlands", "nl", 1, {"{user}, no links please.": "{user}, geen links aub."})
        outcome = f.publish_into(self.branch.root, [complete(81, "nl", offered, credit="dutchyray", target="chat")], NOW)
        self.assertEqual(self.branch.json("Language/Chat/nl.json")["{user}, no links please."], "{user}, geen links aub.")
        self.assertEqual(self.branch.index("Language/Chat/index.json", "nl")["version"], 1)
        self.assertEqual(outcome.versions, {"Language/Chat/nl.json": 1})


class ACodeInOtherCase(unittest.TestCase):
    """pt-br is pt-BR: a ticket never makes a second file, or a second language, beside the one the branch has."""

    def setUp(self):
        self.branch = Branch(self)
        self.branch.write_lang("Language/pt-BR.json", lang("Portugues (Brasil)", "pt-BR", 3, {"Save": "Salvar", "Cancel": "Cancelar"}, by="Ana"))
        index = self.branch.json("Language/index.json") + [{"code": "pt-BR", "name": "Portugues (Brasil)", "version": 3, "by": "Ana"}]
        self.branch.write("Language/index.json", f.dump(index) + "\n")

    def spellings(self):
        files = [n for n in os.listdir(os.path.join(self.branch.root, "Language")) if n.lower() == "pt-br.json"]
        listed = [e["code"] for e in self.branch.json("Language/index.json") if e["code"].lower() == "pt-br"]
        return files, listed

    def test_a_fix_goes_into_the_file_the_branch_has(self):
        outcome = f.publish_into(self.branch.root, [fix(61, "pt-br", [("Save", "Gravar")])], NOW)
        self.assertEqual(self.branch.json("Language/pt-BR.json")["Save"], "Gravar")
        self.assertEqual(outcome.versions, {"Language/pt-BR.json": 4})
        self.assertEqual(outcome.records[0]["code"], "pt-BR")
        self.assertEqual(self.spellings(), (["pt-BR.json"], ["pt-BR"]))

    def test_a_complete_file_updates_that_language(self):
        offered = lang("Portugues (Brasil)", "pt-br", 1, {"Save": "Gravar", "Cancel": "Cancelar"}, by="Rui")
        outcome = f.publish_into(self.branch.root, [complete(82, "pt-Br", offered, credit="Rui")], NOW)
        pt = self.branch.json("Language/pt-BR.json")
        self.assertEqual((pt["Save"], pt["__languageCode"], pt["__by"], pt["__version"]), ("Gravar", "pt-BR", "Ana, Rui", 4))
        self.assertEqual(outcome.versions, {"Language/pt-BR.json": 4})
        self.assertEqual(self.spellings(), (["pt-BR.json"], ["pt-BR"]))

    def test_a_new_language_is_spelled_one_way(self):
        offered = lang("Espanol (Mexico)", "es-mx", 1, {"Save": "Guardar"})
        outcome = f.publish_into(self.branch.root, [complete(83, "es-mx", offered, credit="Luz"),
                                                    fix(84, "es-Mx", [("Cancel", "Cancelar")])], NOW)
        self.assertEqual(outcome.versions, {"Language/es-MX.json": 1})
        es = self.branch.json("Language/es-MX.json")
        self.assertEqual((es["__languageCode"], es["Save"], es["Cancel"]), ("es-MX", "Guardar", "Cancelar"))
        self.assertEqual([r["code"] for r in outcome.records], ["es-MX", "es-MX"])


class TheComments(unittest.TestCase):
    def test_a_published_fix_says_where_and_which_version(self):
        record = {"issue": 60, "kind": "translation", "target": "window", "code": "de",
                  "versions": {"Language/de.json": 17}, "texts": {"Save": "Sichern"}}
        text = f.ticket_comment(record, "aaskjer/TwitchSentry")
        self.assertIn("`Language/de.json` v17", text)
        self.assertIn("https://github.com/aaskjer/TwitchSentry/tree/feed", text)

    def test_what_a_ticket_says_stays_in_a_fence(self):
        record = {"issue": 60, "kind": "translation", "code": "de", "versions": {}, "texts": {},
                  "left": {"@someone ```": "is empty"}}
        text = f.ticket_comment(record, "o/r")
        self.assertIn("```` text\n@someone ```: is empty\n````", text)


if __name__ == "__main__":
    unittest.main()
