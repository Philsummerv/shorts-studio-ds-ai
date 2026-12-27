"""Every comment the owner writes in a scripts file is caught, wherever it is written (owner, 2026-12-24: two notes on "On screen"
lines were missed on 12-23, because only brackets inside a **Voice:** line were read).

How: the file as Claude last wrote or read it is kept beside it (.seen.md). The owner's file is compared with that copy. The spoken
line, title, description, definition and scene settings are read as edits; ANY other added, changed or removed text is a comment.
A comment stays open until someone writes down what was done about it, and a short with an open comment cannot be approved or built.

    python tools/pipeline.py comments [date]                     list them
    python tools/pipeline.py comments done <id> what was done    answer one
"""
import datetime
import difflib
import hashlib
import json
import pathlib
import re

STORE = pathlib.Path(__file__).resolve().parent.parent / "insights" / "owner_open_comments.json"
FIELDS = ("Voice", "Title", "Description", "Definition")


def brackets(text):
    """Splits text into (what is left, [notes]): everything in ( ) or [ ], nested or never closed, is a note."""
    left, notes, depth, cur = [], [], 0, []
    for ch in text:
        if ch in "([":
            if depth:
                cur.append(ch)
            depth += 1
        elif ch in ")]" and depth:
            depth -= 1
            if depth:
                cur.append(ch)
            else:
                notes.append("".join(cur)); cur = []; left.append(" ")
        else:
            (cur if depth else left).append(ch)
    if depth:
        notes.append("".join(cur))
    return " ".join("".join(left).split()), [" ".join(n.split()) for n in notes if n.strip()]


def split(text):
    """(rows, fields): rows are the lines outside the editable fields as (short, line, text); fields are the editable parts."""
    rows, fields, sid, lid = [], {}, "", ""
    L = text.replace("\r\n", "\n").split("\n")
    i = 0
    while i < len(L):
        l = L[i]
        if m := re.search(r"<!-- short: (\S+) -->", l):
            sid, lid = m[1], ""
        elif m := re.match(r"\s*## \d+\.(l\d+)\b", l):
            lid = m[1]
        elif re.match(r"\s*## ", l):
            lid = ""
        name = next((k for k in FIELDS if l.startswith(f"**{k}:**")), None)
        if name and (sid, lid, name) not in fields:
            j = i + 1
            while j < len(L) and L[j].strip() and not L[j].startswith(("## ", "<!-- ", "**", "---")):
                j += 1
            fields[(sid, lid, name)] = "\n".join([l[len(name) + 5:].strip()] + L[i + 1:j])
            rows.append((sid, lid, f"@@{name}"))
            i = j
            continue
        if l.startswith("```json") and (sid, lid, "Scene") not in fields:
            j = i + 1
            while j < len(L) and not L[j].startswith(("```", "## ", "<!-- ")):
                j += 1
            fields[(sid, lid, "Scene")] = "\n".join(([l[7:]] if l[7:].strip() else []) + L[i + 1:j])
            rows.append((sid, lid, "@@Scene"))
            if j < len(L) and L[j].startswith("```"):
                if L[j][3:].strip():
                    rows.append((sid, lid, L[j][3:]))
                j += 1
            i = j
            continue
        rows.append((sid, lid, l.rstrip()))
        i += 1
    return rows, fields


def added(old, new):
    """The part of a changed line that is new, without the unchanged start and end."""
    a = 0
    while a < min(len(old), len(new)) and old[a] == new[a]:
        a += 1
    b = 0
    while b < min(len(old), len(new)) - a and old[-1 - b] == new[-1 - b]:
        b += 1
    s, e = a, len(new) - b
    while s > 0 and new[s - 1].isalnum():  # whole words
        s -= 1
    while e < len(new) and new[e].isalnum():
        e += 1
    return new[s:e].strip()


def where(text):
    m = re.match(r"\s*\*\*(.+?):\*\*", text)
    return m[1] if m else "picture" if text.lstrip().startswith("![") else "between the lines"


def find(old, new):
    """Every comment in the owner's file: [{short, line, where, text}]."""
    (ro, fo), (rn, fn), out = split(old), split(new), []
    put = lambda sid, lid, w, text: out.append({"short": sid, "line": lid, "where": w, "text": " ".join(text.split())}) if text.strip() else None
    for tag, a, b, c, d in difflib.SequenceMatcher(None, [r[2] for r in ro], [r[2] for r in rn], autojunk=False).get_opcodes():
        if tag == "equal":
            continue
        olds, spare = ro[a:b], [r[2] for r in ro[a:b]]
        for sid, lid, l in rn[c:d]:
            if not l.strip() or l.startswith("@@"):
                continue
            near = max(spare, key=lambda x: difflib.SequenceMatcher(None, x, l, autojunk=False).ratio(), default="")
            if near.strip() and (l.startswith(near) or difflib.SequenceMatcher(None, near, l, autojunk=False).ratio() > 0.5):
                spare.remove(near)
                put(sid, lid, where(near), added(near, l) or f"[text removed; the line now reads] {l}")
            else:
                put(sid, lid, where(l), l)
        for sid, lid, l in olds:
            if l in spare and l.strip():
                spare.remove(l)
                put(sid, lid, where(l), f"[this was deleted] {l.removeprefix('@@')}")
    for key, text in fn.items():
        sid, lid, name = key
        was = fo.get(key, "")
        if text == was:
            continue
        for n in brackets(text)[1]:
            if name == "Voice" or n not in " ".join(was.split()):
                put(sid, lid, name, n)
        if name == "Scene":
            try:
                json.loads(text)
            except ValueError:
                put(sid, lid, "Scene settings", "[the settings no longer read as settings; changed lines] " + " / ".join(x.strip() for x in text.split("\n") if x.strip() and x not in was.split("\n")))
        elif text.count("\n") > was.count("\n"):
            put(sid, lid, name, "[written under this line without brackets; check whether it is a comment or script] " + " ".join(text.split("\n")[1:]))
    return out


def load():
    return json.loads(STORE.read_text(encoding="utf-8")) if STORE.exists() else []


def save(rows):
    tmp = STORE.with_suffix(".tmp")
    tmp.write_text(json.dumps(rows, indent=1, ensure_ascii=False), encoding="utf-8")
    tmp.replace(STORE)


def record(date, found):
    """Stores new comments as open; the same words written again open the comment again. Returns the ones added."""
    rows, now, new = load(), datetime.datetime.now().isoformat(timespec="seconds"), []
    for c in found:
        cid = hashlib.sha1("|".join([date, c["short"], c["line"], c["where"], c["text"]]).encode("utf-8")).hexdigest()[:8]
        have = next((r for r in rows if r["id"] == cid), None)
        if have and have["status"] == "open":
            continue
        if have:
            have.update(status="open", at=now, how="")
            new.append(have)
        else:
            new.append({"id": cid, "date": date, **c, "at": now, "status": "open", "how": ""})
            rows.append(new[-1])
    if new:
        save(rows)
    return new


def answer(cid, how):
    if not how.strip():
        raise SystemExit("Say what was done about the comment.")
    rows = load()
    r = next((r for r in rows if r["id"] == cid), None)
    if not r:
        raise SystemExit(f"No comment {cid}.")
    r.update(status="done", how=how.strip(), done_at=datetime.datetime.now().isoformat(timespec="seconds"))
    save(rows)
    return r


def of(date, sid=None, status=None):
    """Comments of a day; for one short, also the ones written above all the shorts."""
    return [r for r in load() if r["date"] == date and (sid is None or r["short"] in (sid, "")) and (status is None or r["status"] == status)]


def show(r):
    spot = ", ".join(x for x in (r["line"], r["where"]) if x)
    return f"{'OPEN' if r['status'] == 'open' else 'Done'} ({spot}): \"{r['text']}\"" + (f" - {r['how']}" if r["how"] else "")
