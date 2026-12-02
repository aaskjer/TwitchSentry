#!/usr/bin/env python3
"""Labels a bug or idea ticket with the part of TwitchSentry it names, so tickets about one thing sit together.

Run by .github/workflows/ticket-labels.yml. The ticket is read from the event file; everything in it is
untrusted, and only a label from AREAS or KINDS ever reaches a command.

The forms apply `bug` or `enhancement` themselves. The part comes from their dropdown, which a form cannot
turn into a label. Installs up to v4.1.0-beta.3 open a blank issue instead, starting with an `**Area:**` line,
and ask for their labels in the address, which GitHub drops for anyone who may not label: those tickets get
both labels here.
"""

import json
import os
import re
import subprocess
import sys

QUESTION = "Which part is it about?"
# The dropdown of bug_report.yml and feature_request.yml, which is IssueAreas in TwitchSentry-GUI.cs.
AREAS = {
    "Not sure": "",
    "Message Filter": "message-filter",
    "Spam Scoring and Learner": "spam",
    "Raid Protection": "raid-protection",
    "Hate Raid Protection": "hate-raid-protection",
    "Follow Wave Protection": "follow-wave-protection",
    "Silent Bot Protection": "silent-bot-protection",
    "Word Filter": "word-filter",
    "Shared Bot List": "bot-list",
    "Link Filter and Check Link": "links",
    "AutoMod": "automod",
    "Twitch Warn": "twitch-warn",
    "Permit": "permit",
    "Voting": "voting",
    "Chat Commands": "chat-commands",
    "Offline Protection": "offline-protection",
    "User History": "user-history",
    "Deck Buttons and OBS Dock": "deck",
    "Notifications": "notifications",
    "The settings window": "settings-window",
    "A translation": "translations",
}
# What a blank issue from the window says under its area line.
KINDS = [("### The idea", "enhancement"), ("### What happened", "bug")]
# Tickets with a workflow of their own; none of their forms asks which part it is about.
ELSEWHERE = ("share: ", "botlist: ")
NEW_LABEL_COLOUR = "c5def5"

FORM_ANSWER = re.compile(r"^### " + re.escape(QUESTION) + r"[ \t]*\n+[ \t]*(\S[^\n]*?)[ \t]*$", re.M)
WINDOW_LINE = re.compile(r"\A\s*\*\*Area:\*\*[ \t]*(\S[^\n]*?)[ \t]*$", re.M)


def read(body):
    """(area, kind) as the ticket states them: the area's name or None, and a kind only for a blank issue."""
    text = (body or "").replace("\r\n", "\n")
    form = FORM_ANSWER.search(text)
    if form:
        return (form.group(1) if form.group(1) in AREAS else None), None
    line = WINDOW_LINE.search(text)
    if not line:
        return None, None
    kind = None
    for heading, label in KINDS:
        if re.search(r"^" + re.escape(heading) + r"[ \t]*$", text, re.M):
            kind = label
            break
    return (line.group(1) if line.group(1) in AREAS else None), kind


def plan(action, body, before, labels):
    """(add, remove) for a ticket carrying `labels`; `before` is the body an edit replaced, else None."""
    area, kind = read(body)
    wanted = AREAS.get(area, "")
    add, remove = [], []
    if action == "edited":
        # Only an answer that changed moves a label: one a maintainer set or took off by hand stays as it is.
        if before is None:
            return add, remove
        was = AREAS.get(read(before)[0], "")
        if was == wanted:
            return add, remove
        if was and was in labels:
            remove.append(was)
    if wanted and wanted not in labels:
        add.append(wanted)
    if kind and action == "opened" and "bug" not in labels and "enhancement" not in labels:
        add.append(kind)
    return add, remove


def run(args):
    return subprocess.run(args, check=True, text=True, encoding="utf-8", errors="replace", capture_output=True)


def ensure_labels(repo, names, gh=run):
    """Creates the ones the repository lacks: adding a label it does not have fails the whole edit."""
    listed = gh(["gh", "label", "list", "--repo", repo, "--limit", "500", "--json", "name"])
    have = {entry.get("name") for entry in json.loads(listed.stdout or "[]")}
    by_label = {label: area for area, label in AREAS.items() if label}
    for name in names:
        if name in have or name not in by_label:
            continue
        gh(["gh", "label", "create", name, "--repo", repo, "--color", NEW_LABEL_COLOUR,
            "--description", "Tickets about " + by_label[name]])
        print("Created the label %s." % name)


def handle(event, repo, gh=run):
    """0 when the ticket was dealt with or is not one of ours."""
    issue = event.get("issue") or {}
    labels = [l.get("name") or "" for l in issue.get("labels") or []]
    if issue.get("state") != "open" or issue.get("pull_request") or any(l.startswith(ELSEWHERE) for l in labels):
        print("Not an open bug or idea ticket - nothing to do.")
        return 0
    action = event.get("action")
    if action not in ("opened", "edited"):
        print("Nothing to do on '%s'." % action)
        return 0
    before = ((event.get("changes") or {}).get("body") or {}).get("from")
    add, remove = plan(action, issue.get("body"), before, labels)
    if not add and not remove:
        print("Ticket #%s: the labels are as they should be." % issue.get("number"))
        return 0

    ensure_labels(repo, add, gh)
    args = ["gh", "issue", "edit", str(issue["number"]), "--repo", repo]
    if add:
        args += ["--add-label", ",".join(add)]
    if remove:
        args += ["--remove-label", ",".join(remove)]
    gh(args)
    print("Ticket #%d: added %s, removed %s." % (issue["number"], ", ".join(add) or "nothing", ", ".join(remove) or "nothing"))
    return 0


def main():
    with open(os.environ["GITHUB_EVENT_PATH"], encoding="utf-8") as f:
        event = json.load(f)
    try:
        return handle(event, os.environ["GITHUB_REPOSITORY"])
    except subprocess.CalledProcessError as ex:
        print("Failed: %s\n%s" % (" ".join(ex.cmd[:3]), (ex.stderr or "").strip()), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
