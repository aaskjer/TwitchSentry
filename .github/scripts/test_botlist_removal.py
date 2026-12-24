import os
import re
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import botlist_removal as r  # noqa: E402


def ticket(accounts, state="open", labels=("botlist: removal",), login="someone", action="opened", label=None):
    body = "### Accounts\n\n%s\n\n### Why is it not a bot?\n\n_No response_\n" % accounts
    event = {"action": action, "issue": {"number": 7, "state": state, "body": body, "user": {"login": login},
                                         "labels": [{"name": l} for l in labels]}}
    if label:
        event["label"] = {"name": label}
    return event


class Recorder:
    def __init__(self):
        self.calls = []
        self.texts = []

    def __call__(self, args):
        self.calls.append(args[:3])
        if "--body-file" in args:
            with open(args[args.index("--body-file") + 1], encoding="utf-8") as f:
                self.texts.append(f.read())


class Names(unittest.TestCase):
    def test_logins_are_read_whatever_way_they_are_written(self):
        names, bad = r.names_of("@Some_Bot\nhttps://www.twitch.tv/Other_Bot/videos, `third_bot`; some_bot\n12345")
        self.assertEqual(names, ["some_bot", "other_bot", "third_bot", "12345"])
        self.assertEqual(bad, [])

    def test_anything_else_is_left_out_and_named(self):
        names, bad = r.names_of("good_one\nnot-a-login\nüber\n" + "x" * 26)
        self.assertEqual(names, ["good_one"])
        self.assertEqual(bad, ["not-a-login", "über", "x" * 26])

    def test_nothing_in_nothing_out(self):
        self.assertEqual(r.names_of(None), ([], []))
        self.assertEqual(r.names_of("  @ \n"), ([], []))

    def test_the_form_is_read_by_its_headings(self):
        values = r.parse_form("### Accounts\n\na\nb\n\n### Why is it not a bot?\n\n_No response_", r.FIELDS)
        self.assertEqual(values, {"accounts": "a\nb", "why": ""})

    def test_quoted_text_cannot_break_out_of_a_code_span(self):
        self.assertEqual(r.printable("a`b‮c"), "a'b?c")


class Answer(unittest.TestCase):
    def test_every_outcome_is_named(self):
        text = r.answer({"removed": [{"id": "1", "login": "bot_a"}], "cleared": [{"id": "2", "login": "bot_b"}],
                         "unlisted": ["bot_c"], "committed": True}, ["no!"])
        self.assertIn("Taken off the shared bot list: `bot_a`.", text)
        self.assertIn("lifts that ban within minutes", text)
        self.assertIn("Reported but not on the list yet: `bot_b`.", text)
        self.assertIn("Not on the list at all: `bot_c`.", text)
        self.assertIn("Not Twitch names, so left alone: `no!`.", text)
        self.assertNotIn("written again", text)

    def test_a_list_not_yet_written_is_said(self):
        text = r.answer({"removed": [{"id": "1", "login": "bot_a"}], "committed": False}, [])
        self.assertIn("written again within a few minutes", text)

    def test_only_a_confirmed_removal_promises_that_its_reporters_stay_out(self):
        removed = {"removed": [{"id": "1", "login": "bot_a"}], "committed": True}
        plain = r.answer(dict(removed, final=False), [])
        self.assertIn("it takes three independent reports to list it again", plain)
        self.assertNotIn("not counted", plain)
        final = r.answer(dict(removed, final=True), [])
        self.assertIn("the channels that reported it are not counted for it again", final)
        self.assertNotIn("three independent", final)

    def test_what_waits_is_named_with_the_amount_a_day_takes(self):
        text = r.answer({"removed": [{"id": "1", "login": "bot_a"}], "waiting": [{"id": "2", "login": "bot_b"},
                                                                                  {"id": "3", "login": "bot_c"}],
                         "limit": {"perRequester": 10, "perDay": 50}, "committed": True}, [])
        self.assertIn("Still on the list for now: `bot_b`, `bot_c`.", text)
        self.assertIn("10 accounts a day for one requester and 50 a day in all", text)
        self.assertIn("these wait until a maintainer has read this ticket", text)
        self.assertIn("only so many accounts a day", r.answer({"waiting": [{"id": "2", "login": "bot_b"}]}, []))

    def test_what_came_off_earlier_is_said_too(self):
        earlier = {"already": [{"id": "1", "login": "bot_a"}], "committed": True}
        self.assertEqual(r.answer(dict(earlier, final=False), []), "Taken off earlier already: `bot_a`.")
        self.assertIn("are not counted for it again", r.answer(dict(earlier, final=True), []))


class Handling(unittest.TestCase):
    def run_ticket(self, event, status=200, result=None, key="secret"):
        gh = Recorder()
        asked = []

        def relay(names, number, by, k, confirmed=False):
            asked.append((names, number, by, k))
            self.confirmed.append(confirmed)
            return status, result

        code = r.handle(event, "aaskjer/TwitchSentry", key, relay=relay, gh=gh)
        return code, gh, asked

    def setUp(self):
        self.confirmed = []

    def test_a_removal_is_asked_for_answered_and_closed(self):
        result = {"ok": True, "removed": [{"id": "1", "login": "bot_a"}], "cleared": [], "unlisted": ["bot_z"], "committed": True}
        code, gh, asked = self.run_ticket(ticket("@Bot_A\nbot_z"), result=result)
        self.assertEqual(code, 0)
        self.assertEqual(asked, [(["bot_a", "bot_z"], 7, "someone", "secret")])
        self.assertEqual(self.confirmed, [False])
        self.assertEqual(gh.calls, [["gh", "issue", "comment"], ["gh", "issue", "close"]])
        self.assertIn("`bot_a`", gh.texts[0])

    def test_a_ticket_the_relay_files_is_read_like_the_form_and_counts_for_one_requester(self):
        # Relay/test/tickets.test.mjs holds the relay to writing exactly this file.
        path = os.path.join(FormMatchesTheScript.ROOT, "Relay", "test", "fixtures", "removal-ticket.md")
        if not os.path.exists(path):
            self.skipTest("the relay's source is not in this checkout")
        with open(path, encoding="utf-8") as f:
            body = f.read()
        event = ticket("", labels=("botlist: removal", "via relay"), login="TicketRelay")
        event["issue"]["body"] = body
        result = {"ok": True, "removed": [{"id": "1", "login": "some_account"}], "waiting": [{"id": "2", "login": "other_one"}],
                  "limit": {"perRequester": 10, "perDay": 50}, "final": False, "committed": True}
        code, gh, asked = self.run_ticket(event, result=result)
        self.assertEqual(code, 0)
        self.assertEqual(asked, [(["some_account", "other_one"], 7, "TicketRelay", "secret")])
        self.assertIn("Requests sent without a GitHub account count as one requester together.", gh.texts[0])
        self.assertNotIn("count as one requester", r.answer(result, []))

    def test_a_ticket_with_accounts_still_waiting_stays_open(self):
        result = {"ok": True, "removed": [{"id": "1", "login": "bot_a"}], "waiting": [{"id": "2", "login": "bot_b"}],
                  "limit": {"perRequester": 10, "perDay": 50}, "final": False, "committed": True}
        code, gh, _ = self.run_ticket(ticket("bot_a\nbot_b"), result=result)
        self.assertEqual(code, 0)
        self.assertEqual(gh.calls, [["gh", "issue", "comment"]])
        self.assertIn("Still on the list for now: `bot_b`.", gh.texts[0])

    def test_the_maintainers_label_confirms_what_the_ticket_names_then(self):
        both = ("botlist: removal", "botlist: confirmed")
        result = {"ok": True, "removed": [{"id": "2", "login": "bot_b"}], "already": [{"id": "1", "login": "bot_a"}],
                  "final": True, "committed": True}
        code, gh, asked = self.run_ticket(ticket("bot_a\nbot_b", labels=both, action="labeled", label="botlist: confirmed"),
                                          result=result)
        self.assertEqual((code, self.confirmed), (0, [True]))
        self.assertEqual(asked[0][2], "someone", "the count stays the requester's")
        self.assertEqual(gh.calls, [["gh", "issue", "comment"], ["gh", "issue", "close"]])

    def test_an_edit_after_the_label_is_the_requesters_again(self):
        both = ("botlist: removal", "botlist: confirmed")
        result = {"ok": True, "removed": [], "unlisted": ["bot_a"], "committed": False}
        for action in ("edited", "opened"):
            self.run_ticket(ticket("bot_a", labels=both, action=action), result=result)
        self.assertEqual(self.confirmed, [False, False])

    def test_any_other_label_reads_nothing_again(self):
        for label in ("botlist: removal", "bug", "bot-list"):
            code, gh, asked = self.run_ticket(ticket("bot_a", action="labeled", label=label,
                                                     labels=("botlist: removal", "botlist: confirmed")))
            self.assertEqual((code, gh.calls, asked), (0, [], []), label)

    def test_the_relay_is_told_in_so_many_words(self):
        sent = []

        class Answer:
            status = 200

            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False

            def read(self):
                return b'{"ok": true}'

        def opened(request, timeout=0):
            sent.append(r.json.loads(request.data.decode("utf-8")))
            return Answer()

        kept = r.urllib.request.urlopen
        r.urllib.request.urlopen = opened
        try:
            r.ask_relay(["bot_a"], 7, "someone", "secret")
            r.ask_relay(["bot_a"], 7, "someone", "secret", True)
        finally:
            r.urllib.request.urlopen = kept
        self.assertEqual([s["confirmed"] for s in sent], [False, True])
        self.assertEqual(sent[1], {"names": ["bot_a"], "issue": 7, "by": "someone", "confirmed": True})

    def test_an_author_github_would_never_name_is_not_passed_on(self):
        result = {"ok": True, "removed": [], "cleared": [], "unlisted": ["bot_a"], "committed": False}
        _, _, asked = self.run_ticket(ticket("bot_a", login="bad login`"), result=result)
        self.assertIsNone(asked[0][2])

    def test_no_readable_name_asks_for_an_edit_and_stays_open(self):
        code, gh, asked = self.run_ticket(ticket("not-a-login!\n@"))
        self.assertEqual(code, 0)
        self.assertEqual(asked, [])
        self.assertEqual(gh.calls, [["gh", "issue", "comment"]])
        self.assertIn("Edit it", gh.texts[0])

    def test_too_many_names_are_turned_away(self):
        code, gh, asked = self.run_ticket(ticket("\n".join("bot_%d" % i for i in range(51))))
        self.assertEqual(asked, [])
        self.assertIn("at most 50", gh.texts[0])

    def test_an_unreachable_relay_keeps_the_ticket_open_and_fails_the_run(self):
        code, gh, asked = self.run_ticket(ticket("bot_a"), status=0, result=None)
        self.assertEqual(code, 1)
        self.assertEqual(gh.calls, [["gh", "issue", "comment"]])
        self.assertIn("Nothing was removed yet", gh.texts[0])

    def test_a_refusing_relay_is_no_success_either(self):
        code, gh, _ = self.run_ticket(ticket("bot_a"), status=401, result={"ok": False, "error": "not allowed"})
        self.assertEqual(code, 1)
        self.assertNotIn(["gh", "issue", "close"], gh.calls)

    def test_without_the_key_nothing_is_asked_or_said(self):
        for key in ("", " \n"):
            code, gh, asked = self.run_ticket(ticket("bot_a"), key=key)
            self.assertEqual((code, gh.calls, asked), (1, [], []))

    def test_a_key_pasted_with_spaces_or_a_line_break_still_fits(self):
        result = {"ok": True, "removed": [], "cleared": [], "unlisted": ["bot_a"], "committed": False}
        _, _, asked = self.run_ticket(ticket("bot_a"), result=result, key=" secret\n")
        self.assertEqual(asked[0][3], "secret")

    def test_other_tickets_are_left_alone(self):
        for event in (ticket("bot_a", state="closed"), ticket("bot_a", labels=("bug",)), {"issue": {}}):
            code, gh, asked = self.run_ticket(event)
            self.assertEqual((code, gh.calls, asked), (0, [], []))


class FormMatchesTheScript(unittest.TestCase):
    ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

    def read(self, *parts):
        with open(os.path.join(self.ROOT, ".github", *parts), encoding="utf-8") as f:
            return f.read()

    def test_every_heading_the_script_reads_is_a_label_in_the_form(self):
        labels = set(re.findall(r"^\s+(?:- )?label:\s*(.+?)\s*$", self.read("ISSUE_TEMPLATE", "botlist-removal.yml"), re.M))
        for _, label in r.FIELDS:
            self.assertIn(label, labels)

    def test_the_form_and_the_workflow_carry_the_label_the_script_handles(self):
        self.assertRegex(self.read("ISSUE_TEMPLATE", "botlist-removal.yml"),
                         r'(?m)^labels:\s*\["%s"\]\s*$' % re.escape(r.LABEL))
        self.assertIn("'%s'" % r.LABEL, self.read("workflows", "botlist-removal.yml"))

    def test_the_workflow_runs_when_a_label_is_set_and_no_form_sets_the_confirmation(self):
        workflow = self.read("workflows", "botlist-removal.yml")
        self.assertRegex(workflow, r"(?m)^\s+types:\s*\[[^\]]*\blabeled\b[^\]]*\]\s*$")
        self.assertIn("'%s'" % r.CONFIRMED, workflow)
        folder = os.path.join(self.ROOT, ".github", "ISSUE_TEMPLATE")
        for name in os.listdir(folder):
            if name.endswith(".yml"):
                self.assertNotIn(r.CONFIRMED, self.read("ISSUE_TEMPLATE", name), name)

    def test_the_form_names_the_amount_the_relay_counts(self):
        path = os.path.join(self.ROOT, "Relay", "src", "rules.js")
        if not os.path.isfile(path):
            self.skipTest("the relay's source is not in this checkout")
        with open(path, encoding="utf-8") as f:
            per_requester = re.search(r"removalsPerRequesterPerDay:\s*(\d+)", f.read()).group(1)
        self.assertIn("takes %s accounts a day off" % per_requester, self.read("ISSUE_TEMPLATE", "botlist-removal.yml"))


if __name__ == "__main__":
    unittest.main()
