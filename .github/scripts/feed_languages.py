"""Publishes accepted language submissions straight to the feed branch every TwitchSentry install reads.

.github/workflows/community-submissions.yml runs this when a pull request into the submissions branch is merged, and
by hand (workflow_dispatch). Merging is the decision; this script carries it out:

- A translation fix (translations/<code>/<ticket>.json) goes into the language file on the feed branch, and into the
  copy each older generation (Language/v<release>/) keeps where that copy has the same English text.
- A complete file of a community language (languages/<code>.json, languages/chat/<code>.json) becomes that language's
  file, with the translator added to its credit. One for a language the project translates itself (a file without
  "__by") is not published: its differing texts wait for the maintainer, who goes through them.

A changed file goes up one version, the manifest names its new SHA256 and size, and installs pick it up within about a
quarter of an hour. Each ticket it published goes into Language/applied.json on the feed branch, which no install reads:
the project's lang-import-submission.ps1 -Pull brings those tickets into the language files there, and publish-feed.ps1
refuses to publish until it has, so the next publish from the project carries the fix on instead of undoing it.

Every run catches up on every accepted ticket applied.json does not name yet, so a run GitHub cancelled because another
was waiting loses nothing. The rules a text must keep are LangImport.Problem's (tools/LangImport.cs), and the files are
written byte for byte as Newtonsoft writes them; tools/run-lang-import-tests.ps1 holds both to the C#.
"""

import datetime
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import unicodedata

SUBMISSION_BRANCH = "submissions"
FEED_BRANCH = "feed"
APPLIED = "Language/applied.json"
RENAMES = "text-renames.json"
MANIFEST = "manifest.json"
WINDOW = "window"
CHAT = "chat"
CHECK = "__check"
EXAMPLE_FIELD = "__example"
# Tickets published through a pull request into main before this script existed.
BEFORE = (47,)
PUSH_ATTEMPTS = 5
BOT_IDENTITY = ["-c", "user.name=github-actions[bot]",
                "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com"]
LANGUAGE_CODE = re.compile(r"^[a-z]{2,3}(-[A-Za-z]{2,4})?$")
TICKET_FILE = re.compile(r"^(?:translations/[^/]+/\d{1,9}|languages/(?:chat/)?[^/]+)\.json$")
GENERATION_FOLDER = re.compile(r"^v[0-9A-Za-z.\-]+$")
PLACEHOLDER = re.compile(r"\{[^{}]*\}")
GITHUB_LOGIN = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$")
MAX_NAME = 60
APPLIED_ABOUT = ("Accepted language submissions this branch published, oldest first. No install reads this file: "
                 "lang-import-submission.ps1 -Pull brings each ticket into the project, and publish-feed.ps1 refuses to "
                 "publish until it has.")


# ---------------------------------------------------------------------------------------------------
# JSON as Newtonsoft writes it
# ---------------------------------------------------------------------------------------------------

_SHORT = {"\b": "\\b", "\t": "\\t", "\n": "\\n", "\f": "\\f", "\r": "\\r", '"': '\\"', "\\": "\\\\"}


def _string(text):
    out = ['"']
    for c in text:
        o = ord(c)
        if c in _SHORT:
            out.append(_SHORT[c])
        elif o < 0x20 or o in (0x85, 0x2028, 0x2029):
            out.append("\\u%04x" % o)
        else:
            out.append(c)
    out.append('"')
    return "".join(out)


def dump(value, depth=0):
    """JToken.ToString(Formatting.Indented), with LF: two spaces a level, "key": value, empty containers as {} and []."""
    pad = "  " * depth
    if isinstance(value, dict):
        if not value:
            return "{}"
        return "{\n" + ",\n".join(pad + "  " + _string(k) + ": " + dump(v, depth + 1) for k, v in value.items()) + "\n" + pad + "}"
    if isinstance(value, list):
        if not value:
            return "[]"
        return "[\n" + ",\n".join(pad + "  " + dump(v, depth + 1) for v in value) + "\n" + pad + "]"
    if isinstance(value, bool):
        return "true" if value else "false"
    if value is None:
        return "null"
    if isinstance(value, int):
        return str(value)
    if isinstance(value, str):
        return _string(value)
    raise ValueError("no JSON for %r" % type(value))


def language_text(file):
    """A language file's bytes as text: CRLF, no newline at the end (LangImport.Indented)."""
    return dump(file).replace("\n", "\r\n")


def index_text(index, was):
    """index.json in the shape it had: its line endings and its final newline."""
    text = dump(index)
    if was is None or was.endswith("\n"):
        text += "\n"
    return text.replace("\n", "\r\n") if was is not None and "\r\n" in was else text


def parse(text):
    return json.loads(text.lstrip("\ufeff"))


def read_text(path):
    if not os.path.exists(path):
        return None
    with open(path, encoding="utf-8", newline="") as f:
        return f.read()


def write_text(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(text)


def version_of(token):
    return token if isinstance(token, int) and not isinstance(token, bool) else 0


# ---------------------------------------------------------------------------------------------------
# What a translation must keep (LangImport.Problem)
# ---------------------------------------------------------------------------------------------------

def placeholders(text):
    """{user}, {duration}, {0} ... A {pronoun:...} form is the one placeholder a translation may word away."""
    return set(m for m in PLACEHOLDER.findall(text or "") if not m.lower().startswith("{pronoun:"))


def problem(english, value):
    """None when the offered text can stand in for the English; otherwise why not."""
    if not value:
        return "is empty"
    # By character, as .NET's copies of this rule go too: the tag characters above U+FFFF are invisible as well.
    for c in value:
        category = unicodedata.category(c)
        if (category == "Cf" or (category == "Cc" and c not in "\n\t")) and c not in english:
            return "holds an invisible character"
    wanted = placeholders(english)
    if wanted != placeholders(value):
        return "does not keep the placeholders of its English (%s)" % " ".join(sorted(wanted))
    if "\n" in english and "\n" not in value:
        return "lost the line break its English has"
    return None


# ---------------------------------------------------------------------------------------------------
# Reworded English texts (TextRenames)
# ---------------------------------------------------------------------------------------------------

def read_renames(text, shelf):
    if not text:
        return []
    rules = []
    listed = parse(text).get(shelf)
    for rule in listed if isinstance(listed, list) else []:
        if not isinstance(rule, dict):
            continue
        old, new = rule.get("from"), rule.get("to")
        old = old if isinstance(old, str) else None
        new = new if isinstance(new, str) else None
        if not old or not new or old == new or old.startswith("__") or new.startswith("__"):
            raise ValueError("text-renames.json: every %s rule needs a different, non-empty \"from\" and \"to\"" % shelf)
        rules.append((old, new))
    return rules


def resolve(key, rules, has):
    """The text a fix for an older wording belongs to now: the key itself while the file still has it."""
    current, hop = key, 0
    while hop <= len(rules) and not has(current):
        following = next((new for old, new in rules if old == current), None)
        if following is None:
            break
        current = following
        hop += 1
    return current


def checks(file):
    listed = file.get(CHECK)
    return [k for k in listed if isinstance(k, str)] if isinstance(listed, list) else []


def set_checks(file, keys):
    """Right after the other "__" entries at the top, in the order the marks were made; gone once nothing is marked."""
    file.pop(CHECK, None)
    if not keys:
        return
    items = list(file.items())
    at = next((i for i, (k, _) in enumerate(items) if not k.startswith("__")), len(items))
    items.insert(at, (CHECK, list(keys)))
    file.clear()
    file.update(items)


def mark(file, key):
    keys = checks(file)
    if key not in keys:
        keys.append(key)
        set_checks(file, keys)


def clear_check(file, key):
    keys = checks(file)
    if key not in keys:
        return False
    keys.remove(key)
    set_checks(file, keys)
    return True


def apply_renames(file, rules):
    """A translation of an old wording moves to the new one, marked, unless the new one is translated already."""
    for old, new in rules:
        if old not in file:
            continue
        value = file[old]
        translated = isinstance(value, str) and value != old and len(value) > 0
        if new not in file:
            items = []
            for k, v in file.items():
                if k == old:
                    items.append((new, value if translated else new))
                items.append((k, v))
            file.clear()
            file.update(items)
            if translated:
                mark(file, new)
        elif translated and isinstance(file[new], str) and file[new] == new:
            file[new] = value
            mark(file, new)
        del file[old]
        clear_check(file, old)


# ---------------------------------------------------------------------------------------------------
# The feed branch in a folder
# ---------------------------------------------------------------------------------------------------

class Feed:
    """The feed branch as checked out in a folder, and the language files this run changes in it."""

    def __init__(self, folder):
        self.folder = folder
        self.loaded = {}
        self.originals = {}
        self.changed = []
        self.index_meta = {}
        renames = read_text(self.path(RENAMES))
        self.renames = {WINDOW: read_renames(renames, WINDOW), CHAT: read_renames(renames, CHAT)}
        manifest = read_text(self.path(MANIFEST))
        self.manifest = parse(manifest) if manifest else None

    def path(self, rel):
        return os.path.join(self.folder, *rel.split("/"))

    def load(self, rel):
        if rel not in self.loaded:
            text = read_text(self.path(rel))
            self.originals[rel] = text
            try:
                value = parse(text) if text is not None else None
            except ValueError:
                value = None
            self.loaded[rel] = value if isinstance(value, dict) else None
        return self.loaded[rel]

    def put(self, rel, file):
        self.loaded[rel] = file
        if rel not in self.changed:
            self.changed.append(rel)

    def spelled(self, folder, code):
        """The code as the folder's language file spells it, whatever case a ticket uses: pt-br is pt-BR.json, never
        a second file beside it. A language the folder lacks is lower case with its region in capitals (es-MX) or
        its script capitalised (zh-Hant)."""
        wanted = ("%s/%s.json" % (folder, code)).lower()
        there = self.path(folder)
        names = ["%s/%s" % (folder, name) for name in sorted(os.listdir(there))] if os.path.isdir(there) else []
        for rel in names + sorted(rel for rel, file in self.loaded.items() if file is not None):
            if rel.lower() == wanted:
                return rel[len(folder) + 1:-len(".json")]
        language, _, rest = code.partition("-")
        if not rest:
            return language.lower()
        return "%s-%s" % (language.lower(), rest.title() if len(rest) == 4 else rest.upper())

    def english(self, folder):
        """English's texts in a folder, in their order."""
        file = self.load(folder + "/en.json")
        return [k for k in file if not k.startswith("__")] if file else []

    def folders(self, target):
        """Where a shelf's languages are: the current files first, then each older generation that has an en.json."""
        found = ["Language/Chat" if target == CHAT else "Language"]
        top = self.path("Language")
        for name in sorted(os.listdir(top)) if os.path.isdir(top) else []:
            if GENERATION_FOLDER.match(name) and os.path.isdir(os.path.join(top, name)):
                folder = "Language/%s%s" % (name, "/Chat" if target == CHAT else "")
                if os.path.exists(self.path(folder + "/en.json")):
                    found.append(folder)
        return found

    def entries(self):
        return (self.manifest or {}).get("files") if isinstance((self.manifest or {}).get("files"), dict) else {}

    def finish(self):
        """Writes every changed language file one version up, with its index; returns {rel: version} and the
        manifest entries those files need."""
        versions = {}
        listed = self.entries()
        for rel in self.changed:
            file = self.loaded[rel]
            before = self.originals.get(rel)
            was = None
            if before is not None:
                try:
                    was = parse(before)
                except ValueError:
                    was = None
            if isinstance(was, dict) and same_texts(was, file):
                continue
            base = max(version_of((was or {}).get("__version")) if isinstance(was, dict) else 0,
                       version_of((listed.get(rel) or {}).get("version")))
            version = base + 1 if before is not None else max(base, 1)
            file["__version"] = version
            text = language_text(file)
            write_text(self.path(rel), text)
            versions[rel] = version

            match = re.match(r"^(Language(?:/Chat)?)/([^/]+)\.json$", rel)
            if match:
                self.set_index(match.group(1), match.group(2), version)
        return versions

    def set_index(self, folder, code, version):
        rel = folder + "/index.json"
        was = read_text(self.path(rel))
        try:
            index = parse(was) if was else []
        except ValueError:
            index = []
        if not isinstance(index, list):
            index = []
        entry = next((e for e in index if isinstance(e, dict) and e.get("code") == code), None)
        meta = self.index_meta.get((folder, code), {})
        if entry is None:
            entry = {"code": code, "name": meta.get("name") or code, "version": version}
            index.append(entry)
        if meta.get("name"):
            entry["name"] = meta["name"]
        entry["version"] = version
        if meta.get("by"):
            entry["by"] = meta["by"]
        write_text(self.path(rel), index_text(index, was))

    def manifest_text(self, versions, commit, generated):
        """The manifest naming the files commit: every entry as it was, the changed files with their new numbers."""
        files = dict(self.entries())
        for rel, version in versions.items():
            with open(self.path(rel), "rb") as file:
                data = file.read()
            entry = dict(files.get(rel) or {})
            if "minClient" not in entry:
                folder = rel.rsplit("/", 1)[0]
                beside = files.get(folder + "/en.json") or {}
                if isinstance(beside.get("minClient"), str):
                    entry["minClient"] = beside["minClient"]
            files[rel] = {"version": version, "sha256": hashlib.sha256(data).hexdigest(), "size": len(data)}
            if isinstance(entry.get("minClient"), str):
                files[rel]["minClient"] = entry["minClient"]
        manifest = {"schema": 1, "generated": generated, "commit": commit, "files": files}
        return dump(manifest) + "\n"


def same_texts(a, b):
    """The same language file but for its version: anything else differing, even a mark, is a new version."""
    x = {k: v for k, v in a.items() if k != "__version"}
    y = {k: v for k, v in b.items() if k != "__version"}
    return x == y and list(x) == list(y)


# ---------------------------------------------------------------------------------------------------
# One accepted ticket onto the branch
# ---------------------------------------------------------------------------------------------------

def target_of(document):
    return CHAT if document.get("target") == CHAT else WINDOW


def translation_items(document):
    """The (English, suggestion) pairs of a translation ticket: a list of texts, or the one text of an older ticket."""
    texts = document.get("texts")
    if isinstance(texts, list):
        pairs = [(t.get("english"), t.get("suggestion")) for t in texts if isinstance(t, dict)]
    else:
        pairs = [(document.get("english"), document.get("suggestion"))]
    return [(e, s) for e, s in pairs if isinstance(e, str) and e and isinstance(s, str)]


def apply_translation(feed, document, record):
    target = target_of(document)
    code = document.get("language")
    record.update({"kind": "translation", "target": target, "code": code if isinstance(code, str) else None})
    if not isinstance(code, str) or not LANGUAGE_CODE.match(code):
        record["left"] = {"": "the ticket names no language code"}
        return []
    rules = feed.renames[target]
    folders = feed.folders(target)
    code = record["code"] = feed.spelled(folders[0], code)
    current = set(feed.english(folders[0]))
    texts, pending, left, wanted = {}, {}, {}, []
    for english, value in translation_items(document):
        key = resolve(english, rules, current.__contains__)
        if key not in current:
            # A text of a window newer than the published files: the project brings it in and publishes it later.
            why = problem(english, value)
            if why:
                left[english] = why
            else:
                pending[english] = value
            continue
        why = problem(key, value)
        if why:
            left[key] = why
            continue
        texts[key] = value
        wanted.append((english, key, value))

    if feed.load("%s/%s.json" % (folders[0], code)) is None:
        pending.update(texts)
        texts, wanted = {}, []

    touched = []
    for number, folder in enumerate(folders):
        rel = "%s/%s.json" % (folder, code)
        file = feed.load(rel)
        if file is None:
            continue
        here = set(feed.english(folder)) if number else current
        changed = False
        for english, key, value in wanted:
            # An older generation still has the English the ticket was written for, or none of it.
            spot = key if key in here else english if english in here else None
            if spot is None or problem(spot, value):
                continue
            if file.get(spot) != value:
                file[spot] = value
                changed = True
            changed = clear_check(file, spot) or changed
        if changed:
            feed.put(rel, file)
            touched.append(rel)

    record["texts"] = texts
    if pending:
        record["pending"] = pending
    if left:
        record["left"] = left
    return touched


def merge_names(have, new):
    """A second translator is added to the credit: "dutchyray, Anouk"."""
    names = [n.strip() for n in (have or "").split(",") if n.strip()]
    for name in [n.strip() for n in (new or "").split(",") if n.strip()]:
        if not any(name.lower() == n.lower() for n in names):
            names.append(name)
    return ", ".join(names)


def clean_name(text):
    text = (text or "").strip() if isinstance(text, str) else ""
    if len(text) > MAX_NAME or any(unicodedata.category(c) in ("Cc", "Cf") for c in text):
        return ""
    return text


def apply_language(feed, document, record):
    target = target_of(document)
    code = document.get("languageCode")
    record.update({"kind": "language", "target": target, "code": code if isinstance(code, str) else None})
    submitted = document.get("file")
    if not isinstance(code, str) or not LANGUAGE_CODE.match(code) or not isinstance(submitted, dict):
        record["left"] = {"": "the ticket carries no language file with a language code"}
        return []
    folder = feed.folders(target)[0]
    code = record["code"] = feed.spelled(folder, code)
    rel = "%s/%s.json" % (folder, code)
    english = feed.english(folder)
    if not english:
        record["left"] = {"": "the feed branch has no %s/en.json" % folder}
        return []
    there = feed.load(rel)
    offered = dict(submitted)
    apply_renames(offered, feed.renames[target])

    left = {}
    if there is not None and not there.get("__by"):
        # A language the project translates itself: the maintainer goes through what differs.
        review = {}
        for key in english:
            value = offered.get(key)
            if not isinstance(value, str) or (value == key and code != "en") or there.get(key) == value:
                continue
            why = problem(key, value)
            if why:
                left[key] = why
                continue
            review[key] = value
        record["review"] = review
        if left:
            record["left"] = left
        return []

    texts = {}
    for key in english:
        value = offered.get(key)
        mine = (there or {}).get(key)
        why = problem(key, value) if isinstance(value, str) and value != key else "is not translated"
        if why is None:
            texts[key] = value
            continue
        if isinstance(value, str) and value and value != key:
            left[key] = why
        texts[key] = mine if isinstance(mine, str) else key

    name = clean_name(document.get("languageName")) or clean_name((there or {}).get("__languageName")) or code
    by = merge_names((there or {}).get("__by") if isinstance((there or {}).get("__by"), str) else "",
                     clean_name(document.get("credit")))
    date = offered.get("__dateFormat") if isinstance(offered.get("__dateFormat"), str) else (there or {}).get("__dateFormat")
    file = {"__languageName": name, "__languageCode": code, "__version": version_of((there or {}).get("__version"))}
    if by:
        file["__by"] = by
    if isinstance(date, str) and date:
        file["__dateFormat"] = date
    file.update(texts)
    known = set(english)
    marks = checks(offered) + [k for k in checks(there or {}) if k not in offered]
    set_checks(file, [k for i, k in enumerate(marks) if k in known and k not in marks[:i]])

    feed.put(rel, file)
    feed.index_meta[(folder, code)] = {"name": name, "by": by}
    record["translated"] = sum(1 for k in english if texts[k] != k)
    record["of"] = len(english)
    if left:
        record["left"] = left
    return [rel]


# ---------------------------------------------------------------------------------------------------
# A run over the branch
# ---------------------------------------------------------------------------------------------------

class Outcome:
    def __init__(self):
        self.records = []
        self.versions = {}
        self.applied_changed = False


def read_applied(feed):
    text = read_text(feed.path(APPLIED))
    if text is None:
        return {"about": APPLIED_ABOUT, "tickets": [{"issue": n, "before": True} for n in BEFORE]}
    applied = parse(text)
    if not isinstance(applied, dict) or not isinstance(applied.get("tickets"), list):
        raise ValueError("%s is not a list of tickets" % APPLIED)
    return applied


def publish_into(folder, documents, now):
    """Applies every accepted ticket applied.json does not name yet to the feed branch checked out in folder, and
    writes the language files, their indexes and applied.json there. The manifest is left to the caller, which needs
    the commit first. None when there is nothing to do."""
    feed = Feed(folder)
    applied = read_applied(feed)
    done = set(t.get("issue") for t in applied["tickets"] if isinstance(t, dict))
    todo = [d for d in documents if d.get("issue") not in done]
    if not todo:
        return None
    outcome = Outcome()
    touched_by = []
    for document in todo:
        record = {"issue": document["issue"]}
        if document.get("type") == "language":
            touched = apply_language(feed, document, record)
        else:
            touched = apply_translation(feed, document, record)
        record["at"] = now
        touched_by.append((record, touched))
        applied["tickets"].append(record)
        outcome.records.append(record)
    outcome.versions = feed.finish()
    for record, touched in touched_by:
        versions = {rel: outcome.versions[rel] for rel in touched if rel in outcome.versions}
        record["versions"] = versions
        # Keys in the order Pull and a reader expect them.
        ordered = {k: record[k] for k in ("issue", "kind", "target", "code", "versions", "texts", "pending", "review",
                                          "translated", "of", "left", "at") if k in record}
        record.clear()
        record.update(ordered)
    write_text(feed.path(APPLIED), dump(applied) + "\n")
    outcome.feed = feed
    return outcome


# ---------------------------------------------------------------------------------------------------
# Talking to git and GitHub
# ---------------------------------------------------------------------------------------------------

def run(args, check=True, cwd=None):
    return subprocess.run(args, check=check, text=True, encoding="utf-8", errors="replace", capture_output=True, cwd=cwd)


def git(args, check=True, cwd=None):
    # The language files are CRLF and are committed exactly so: their SHA256 and size are in the manifest.
    return run(["git", "-c", "core.autocrlf=false"] + args, check=check, cwd=cwd)


def fetch_branch(branch):
    return git(["fetch", "--quiet", "origin", "+refs/heads/%s:refs/remotes/origin/%s" % (branch, branch)],
               check=False).returncode == 0


def accepted_documents(ref):
    """The accepted translation and language tickets on the submissions branch, in the order they were merged."""
    listed = git(["ls-tree", "-r", "--name-only", ref], check=False)
    paths = [p for p in (listed.stdout or "").splitlines() if TICKET_FILE.match(p)]
    order, commit = {}, 0
    log = git(["log", "--reverse", "--format=%x01", "--name-only", ref, "--", "translations", "languages"], check=False)
    for line in (log.stdout or "").splitlines():
        if line == "\x01":
            commit += 1
        elif line:
            order[line] = commit
    found = []
    for path in paths:
        shown = git(["show", "%s:%s" % (ref, path)], check=False)
        try:
            document = json.loads(shown.stdout) if shown.returncode == 0 else None
        except ValueError:
            continue
        if (not isinstance(document, dict) or EXAMPLE_FIELD in document or document.get("type") not in ("translation", "language")
                or not isinstance(document.get("issue"), int) or isinstance(document.get("issue"), bool)):
            continue
        found.append((order.get(path, 0), document["issue"], document))
    found.sort(key=lambda f: (f[0], f[1]))
    return [f[2] for f in found]


def refused_by_rules(stderr):
    text = (stderr or "").lower()
    return "gh013" in text or "rule violation" in text or "protected ref" in text or "protected branch" in text


def write_temp(text):
    handle = tempfile.NamedTemporaryFile("w", encoding="utf-8", suffix=".md", delete=False)
    with handle:
        handle.write(text)
    return handle.name


def fence(text):
    longest = max([len(r) for r in re.findall(r"`+", text or "")] + [0])
    ticks = "`" * max(3, longest + 1)
    return "%s text\n%s\n%s\n" % (ticks, text or "", ticks)


def short(text):
    one = (text or "").replace("\r", "").replace("\n", " ⏎ ")
    return one[:60] + "…" if len(one) > 60 else one


def ticket_comment(record, repo):
    code = record.get("code") or "?"
    shelf = "chat message" if record.get("target") == CHAT else ""
    feed = "[`feed` branch](https://github.com/%s/tree/%s)" % (repo, FEED_BRANCH)
    lines = []
    if "review" in record:
        count = len(record["review"])
        lines.append("`%s` is a language the project translates itself, so a complete file for it is not published as it "
                     "is. %s, and the maintainer goes through %s before anything of it reaches an install." % (
                         code, "Its %d text(s) that differ from the published file wait for review" % count if count
                         else "No text in it differs from the published file", "them" if count else "nothing"))
    else:
        current = [(rel, v) for rel, v in record.get("versions", {}).items() if re.match(r"^Language/(Chat/)?[^/]+\.json$", rel)]
        if record.get("kind") == "language" and current:
            lines.append("Published: the %s file for `%s` is `%s` v%d on the %s, with %d of %d texts translated. Every "
                         "TwitchSentry install picks it up within about a quarter of an hour." % (
                             shelf or "language", code, current[0][0], current[0][1], feed,
                             record.get("translated", 0), record.get("of", 0)))
        elif current:
            lines.append("Published: %d %stext(s) for `%s`, now `%s` v%d on the %s. Every TwitchSentry install picks %s up "
                         "within about a quarter of an hour." % (
                             len(record.get("texts", {})), shelf + " " if shelf else "", code, current[0][0], current[0][1],
                             feed, "them" if len(record.get("texts", {})) != 1 else "it"))
        elif record.get("texts"):
            lines.append("The published `%s` file already says this, so nothing on the %s changed." % (code, feed))
        if record.get("pending"):
            lines += ["", "%d text(s) are not in the published English yet: a newer window has them. They go out with the "
                          "next publish of the language files." % len(record["pending"])]
    if record.get("left"):
        lines += ["", "Left out:", fence("\n".join(("%s: %s" % (short(k), why)) if k else why
                                               for k, why in record["left"].items()))]
    return "\n".join(lines).strip() + "\n"


def comment(repo, number, text):
    run(["gh", "issue", "comment", str(number), "--repo", repo, "--body-file", write_temp(text)], check=False)


def commit_message(records, what):
    numbers = ", ".join("#%d" % r["issue"] for r in records)
    return "Live data: %s from %s" % (what, numbers)


def publish(repo, now):
    """One try: the branches as they are now, everything not applied yet onto feed, pushed. True when there was
    nothing to do or the push went through; False when feed moved meanwhile."""
    if not fetch_branch(SUBMISSION_BRANCH):
        print("There is no submissions branch - nothing to publish.")
        return True, []
    if not fetch_branch(FEED_BRANCH):
        raise RuntimeError("There is no feed branch to publish to.")
    documents = accepted_documents("origin/" + SUBMISSION_BRANCH)
    work = tempfile.mkdtemp(prefix="ts-feed-")
    git(["worktree", "add", "--detach", work, "refs/remotes/origin/" + FEED_BRANCH])
    try:
        outcome = publish_into(work, documents, now)
        if outcome is None:
            print("Every accepted language submission is on the feed branch already.")
            return True, []
        git(["add", "--all"], cwd=work)
        if outcome.versions:
            git(BOT_IDENTITY + ["commit", "--quiet", "-m", commit_message(outcome.records, "languages")], cwd=work)
            commit = git(["rev-parse", "HEAD"], cwd=work).stdout.strip()
            manifest = outcome.feed.manifest_text(outcome.versions, commit, now)
            for rel, entry in parse(manifest)["files"].items():
                stored = git(["cat-file", "-s", "%s:%s" % (commit, rel)], cwd=work, check=False).stdout.strip()
                if stored != str(entry.get("size")):
                    raise RuntimeError("%s was committed with %s bytes, but the manifest names %s. Nothing is published."
                                       % (rel, stored, entry.get("size")))
            write_text(os.path.join(work, MANIFEST), manifest)
            git(["add", MANIFEST], cwd=work)
            git(BOT_IDENTITY + ["commit", "--quiet", "-m", "Live data: manifest for %s" % commit[:7]], cwd=work)
        else:
            git(BOT_IDENTITY + ["commit", "--quiet", "-m", commit_message(outcome.records, "language submissions recorded")],
                cwd=work)
        pushed = git(["push", "--quiet", "origin", "HEAD:refs/heads/" + FEED_BRANCH], cwd=work, check=False)
        if pushed.returncode != 0:
            if refused_by_rules(pushed.stderr):
                raise RuntimeError("GitHub refused the push to the feed branch: %s" % (pushed.stderr or "").strip())
            return False, []
        for rel, version in sorted(outcome.versions.items()):
            print("  %s is v%d" % (rel, version))
        return True, outcome.records
    finally:
        git(["worktree", "remove", "--force", work], check=False)


def main():
    repo = os.environ["GITHUB_REPOSITORY"]
    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    try:
        for _ in range(PUSH_ATTEMPTS):
            done, records = publish(repo, now)
            if done:
                break
        else:
            raise RuntimeError("The feed branch kept moving; the next run catches up.")
    except (RuntimeError, ValueError, subprocess.CalledProcessError) as ex:
        print("Failed: %s %s" % (ex, (getattr(ex, "stderr", "") or "").strip()), file=sys.stderr)
        return 1
    for record in records:
        print("Ticket #%d published." % record["issue"])
        comment(repo, record["issue"], ticket_comment(record, repo))
    return 0


if __name__ == "__main__":
    sys.exit(main())
