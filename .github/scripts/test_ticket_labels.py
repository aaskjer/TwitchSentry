import json
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ticket_labels as t  # noqa: E402


def form(area, heading="What happened, and what did you expect instead?"):
    return "### Which part is it about?\n\n%s\n\n### %s\n\nIt broke.\n\n### Your setup\n\n```text\n- TwitchSentry v4.1.0\n```\n" % (area, heading)


def window(area, heading="### What happened"):
    return "**Area:** %s\n\n%s\n\nIt broke.\n\n### Setup\n\n- TwitchSentry v4.1.0-beta.3\n" % (area, heading)


def event(body, action="opened", labels=("bug",), before=None, state="open", pull=False):
    issue = {"number": 7, "state": state, "body": body, "labels": [{"name": l} for l in labels]}
    if pull:
        issue["pull_request"] = {"url": "x"}
    out = {"action": action, "issue": issue}
    if before is not None:
        out["changes"] = {"body": {"from": before}}
    return out


class Answer:
    def __init__(self, stdout=""):
        self.stdout = stdout


class Recorder:
    def __init__(self, have=("bug", "enhancement", "message-filter", "links")):
        self.calls = []
        self.have = list(have)

    def __call__(self, args):
        self.calls.append(args)
        if args[1:3] == ["label", "list"]:
            return Answer(json.dumps([{"name": n} for n in self.have]))
        return Answer()

    def edits(self):
        return [c for c in self.calls if c[1:3] == ["issue", "edit"]]

    def created(self):
        return [c[3] for c in self.calls if c[1:3] == ["label", "create"]]


class Reading(unittest.TestCase):
    def test_a_form_names_its_area_under_the_question(self):
        self.assertEqual(t.read(form("Message Filter")), ("Message Filter", None))
        self.assertEqual(t.read(form("Message Filter").replace("\n", "\r\n")), ("Message Filter", None))

    def test_a_blank_issue_from_the_window_names_area_and_kind(self):
        self.assertEqual(t.read(window("Link Filter and Check Link")), ("Link Filter and Check Link", "bug"))
        self.assertEqual(t.read(window("Voting", "### The idea")), ("Voting", "enhancement"))

    def test_an_answer_that_is_no_area_is_none(self):
        self.assertEqual(t.read(form("_No response_")), (None, None))
        self.assertEqual(t.read(form("bug`; rm -rf /")), (None, None))
        self.assertEqual(t.read(window("Something else"))[0], None)

    def test_a_ticket_typed_by_hand_says_nothing(self):
        self.assertEqual(t.read("It broke.\n\n**Area:** Message Filter"), (None, None))
        self.assertEqual(t.read(None), (None, None))
        self.assertEqual(t.read(""), (None, None))


class Planning(unittest.TestCase):
    def test_a_new_form_ticket_gets_its_area(self):
        self.assertEqual(t.plan("opened", form("Message Filter"), None, ["bug"]), (["message-filter"], []))

    def test_not_sure_gets_nothing(self):
        self.assertEqual(t.plan("opened", form("Not sure"), None, ["bug"]), ([], []))

    def test_a_blank_issue_gets_area_and_kind(self):
        self.assertEqual(t.plan("opened", window("Voting", "### The idea"), None, []), (["voting", "enhancement"], []))
        self.assertEqual(t.plan("opened", window("Not sure"), None, []), (["bug"], []))

    def test_labels_already_there_are_not_added_twice(self):
        self.assertEqual(t.plan("opened", window("Voting"), None, ["bug", "voting"]), ([], []))
        self.assertEqual(t.plan("opened", window("Voting"), None, ["enhancement"]), (["voting"], []))

    def test_an_edit_that_changes_the_answer_moves_the_label(self):
        add, remove = t.plan("edited", form("Link Filter and Check Link"), form("Message Filter"), ["bug", "message-filter"])
        self.assertEqual((add, remove), (["links"], ["message-filter"]))
        add, remove = t.plan("edited", form("Not sure"), form("Message Filter"), ["bug", "message-filter"])
        self.assertEqual((add, remove), ([], ["message-filter"]))

    def test_an_edit_that_keeps_the_answer_touches_nothing(self):
        # The maintainer took the label off, or added a second one: neither comes back or goes with a typo fix.
        self.assertEqual(t.plan("edited", form("Message Filter"), form("Message Filter"), ["bug"]), ([], []))
        self.assertEqual(t.plan("edited", form("Message Filter"), form("Message Filter"), ["bug", "message-filter", "links"]), ([], []))

    def test_an_edit_of_the_title_alone_touches_nothing(self):
        self.assertEqual(t.plan("edited", form("Message Filter"), None, ["bug"]), ([], []))

    def test_an_edit_never_adds_the_kind(self):
        add, _ = t.plan("edited", window("Voting"), window("Permit"), [])
        self.assertEqual(add, ["voting"])


class Handling(unittest.TestCase):
    def test_the_label_goes_on_through_gh(self):
        gh = Recorder()
        self.assertEqual(t.handle(event(form("Message Filter")), "o/r", gh), 0)
        self.assertEqual(gh.edits(), [["gh", "issue", "edit", "7", "--repo", "o/r", "--add-label", "message-filter"]])
        self.assertEqual(gh.created(), [])

    def test_a_label_the_repository_lacks_is_made_first(self):
        gh = Recorder()
        t.handle(event(form("Voting")), "o/r", gh)
        self.assertEqual(gh.created(), ["voting"])
        self.assertLess(gh.calls.index([c for c in gh.calls if c[1:3] == ["label", "create"]][0]), gh.calls.index(gh.edits()[0]))

    def test_a_moved_answer_adds_and_removes_in_one_edit(self):
        gh = Recorder()
        t.handle(event(form("Link Filter and Check Link"), "edited", ("bug", "message-filter"), form("Message Filter")), "o/r", gh)
        self.assertEqual(gh.edits(), [["gh", "issue", "edit", "7", "--repo", "o/r", "--add-label", "links", "--remove-label", "message-filter"]])

    def test_tickets_with_their_own_workflow_are_left_alone(self):
        for label in ("share: spam list", "share: profile", "share: translation", "share: language", "botlist: removal"):
            gh = Recorder()
            self.assertEqual(t.handle(event(window("Voting"), labels=(label,)), "o/r", gh), 0)
            self.assertEqual(gh.calls, [])

    def test_closed_tickets_and_pull_requests_are_left_alone(self):
        for ev in (event(form("Voting"), state="closed"), event(form("Voting"), pull=True), event(form("Voting"), action="labeled")):
            gh = Recorder()
            self.assertEqual(t.handle(ev, "o/r", gh), 0)
            self.assertEqual(gh.calls, [])

    def test_nothing_from_the_ticket_reaches_a_command(self):
        gh = Recorder()
        t.handle(event(form("Message Filter --repo evil/x") + "\n**Area:** $(whoami)", labels=()), "o/r", gh)
        self.assertEqual(gh.calls, [])


class Forms(unittest.TestCase):
    """The two forms ask the question this script reads, and offer exactly the areas it knows."""

    def test_both_forms_offer_the_areas_in_AREAS(self):
        folder = os.path.join(HERE, "..", "ISSUE_TEMPLATE")
        for name in ("bug_report.yml", "feature_request.yml"):
            with open(os.path.join(folder, name), encoding="utf-8") as f:
                text = f.read()
            self.assertIn("label: " + t.QUESTION, text, name)
            self.assertEqual(re.findall(r'(?m)^\s+-\s+"([^"]+)"\s*$', text), list(t.AREAS), name)


if __name__ == "__main__":
    unittest.main()
