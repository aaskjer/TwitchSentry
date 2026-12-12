# TwitchSentry live data

What every [TwitchSentry](https://github.com/aaskjer/TwitchSentry) install downloads by itself, every ten minutes:
the spam feed and the language files. Nothing here needs to be imported or copied by hand.

| File | What it is |
|---|---|
| `manifest.json` | Every file below except the two `index.json` files, `text-renames.json` and `applied.json`, with its `version`, `sha256`, `size` and, for language files, `minClient`: the oldest release that can read it. `commit` names the commit that holds those very files. |
| `spam.json` | The spam feed: new spam wording and detection patterns. Its format is described in [Feed/README.md](https://github.com/aaskjer/TwitchSentry/blob/main/Feed/README.md). |
| `Language/<code>.json` | The settings window's texts, one file per language, made for the newest release. |
| `Language/Chat/<code>.json` | The chat messages TwitchSentry sends, one file per language. |
| `Language/<release>/...` | The same files as they were for an earlier release, kept for the installs still on it. |
| `Language/index.json`, `Language/Chat/index.json` | The published languages with their names and translators, for the settings window's language list. |
| `text-renames.json` | English texts that were reworded, the old wording beside the new, so a translation written for the old one follows its text. A translation carried over that way is listed under `__check` in its file until somebody confirms it. |
| `Language/applied.json` | Every accepted translation ticket that reached this branch and what it changed, so none is applied twice. |

## How an install uses it

- **The manifest comes first.** An install downloads a file only from the commit the manifest names, and only uses
  it when its size and SHA256 match the manifest. Anything else is left alone and tried again a few minutes later.
- **Each language file is made for one release.** Its texts are keyed by the settings window's English texts, so a
  file made for a later release would lose translations in an earlier one. An install takes, per language, the file
  whose `minClient` is the newest one it has reached. When the texts change, the files made for the release before
  move into `Language/<release>/`. Files older than what the last stable release reads are removed.
- **A version never goes back.** An install keeps a file that is newer than the published one, and every file that
  goes out with other texts is one version higher than the one before.

## How it gets here

- **Accepted translations within minutes.** Translation fixes are sent from the settings window, ☰ → *Change Language* →
  *Improve This Translation...*, with or without a GitHub account. Once the maintainer accepts one, a GitHub Action writes its texts
  into every file here that holds them, raises those files' versions and names the ticket in `applied.json`. A
  complete language file shared through ☰ → *Share With Others...* reaches this branch the same way when it is a
  language translated by the community.
- **Everything else when the maintainer publishes it:** shared spam wording once it holds up, and the files of a new
  release.
