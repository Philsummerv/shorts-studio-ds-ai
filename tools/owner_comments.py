"""Every message the owner has typed to Claude about the shorts, kept forever in insights/owner_comments.jsonl (owner, 2026-12-23:
"make sure a whole log/history of every single edit/comment i make to all scripts ever is logged").

  python tools/owner_comments.py backfill     read all saved Claude Code transcripts for this folder and add any message not yet logged
  python tools/owner_comments.py hook         (used by the Claude Code hook) read one prompt as JSON on stdin and add it
Edits made in the scripts files are logged separately by the pipeline: insights/owner_edits.jsonl and insights/history/owner-scripts/.
"""
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOG = ROOT / "insights" / "owner_comments.jsonl"
TRANSCRIPTS = Path.home() / ".claude" / "projects" / "YOUR-CLAUDE-PROJECT-FOLDER"


def key(at, text):
    return hashlib.sha1(f"{at}|{text}".encode("utf-8")).hexdigest()[:16]


def seen():
    out = set()
    if LOG.exists():
        for line in LOG.read_text(encoding="utf-8").splitlines():
            try:
                out.add(json.loads(line)["key"])
            except (ValueError, KeyError):
                pass
    return out


def add(rows):
    have = seen()
    new = [r for r in rows if r["key"] not in have]
    if new:
        LOG.parent.mkdir(parents=True, exist_ok=True)
        with LOG.open("a", encoding="utf-8") as fh:
            fh.write("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in new))
    return len(new)


def typed_text(msg):
    """The words the owner typed, not tool results or system notices."""
    c = msg.get("content")
    if isinstance(c, str):
        parts = [c]
    elif isinstance(c, list):
        parts = [p.get("text", "") for p in c if isinstance(p, dict) and p.get("type") == "text"]
    else:
        return ""
    text = "\n".join(parts).strip()
    if not text or text.startswith("<") and ("system-reminder" in text[:40] or "task-notification" in text[:40] or "local-command" in text[:40]):
        return ""
    if text.startswith("This session is being continued from a previous conversation"):
        return ""
    return text


ABOUT_SHORTS = re.compile(r"short|script|reel|video|hook|voice|post|youtube|instagram|gemini|checker|scene|animation|caption|"
                          r"visual|payoff|title|line \d|\bl\d\b|playbook|concept|tool|cta|approve|build|clear|handoff|elevenlabs|clone|subscriber", re.I)


def about_shorts(e, text):
    return "shorts-studio" in str(e.get("cwd", "")) or bool(ABOUT_SHORTS.search(text))


def backfill():
    rows = []
    for f in sorted(TRANSCRIPTS.glob("*.jsonl")):
        for line in f.open(encoding="utf-8", errors="replace"):
            try:
                e = json.loads(line)
            except ValueError:
                continue
            if e.get("type") != "user" or e.get("isMeta") or e.get("isCompactSummary"):
                continue
            text = typed_text(e.get("message") or {})
            if not text or not about_shorts(e, text) or "cover letter" in text.lower():
                continue
            at = e.get("timestamp", "")
            rows.append({"key": key(at, text), "at": at, "session": f.stem, "source": "transcript", "text": text})
    rows.sort(key=lambda r: r["at"])
    print(add(rows), "messages added;", len(seen()), "in the log")


def hook():
    data = json.loads(sys.stdin.read() or "{}")
    text = str(data.get("prompt", "")).strip()
    if text and about_shorts({"cwd": data.get("cwd", "")}, text):
        import datetime
        at = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
        add([{"key": key(at, text), "at": at, "session": data.get("session_id", ""), "source": "hook", "text": text}])


if __name__ == "__main__":
    {"backfill": backfill, "hook": hook}[sys.argv[1] if len(sys.argv) > 1 else "backfill"]()
