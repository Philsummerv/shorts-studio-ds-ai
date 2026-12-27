"""Visual variety (owner, 2026-12-23: the visuals must not be generic or reused).

  python tools/visuals.py check 2026-12-23          report repeats and generic pictures for a day's shorts
  python tools/visuals.py sheet 2026-12-23 [1 3]    render each line at three moments into one picture per short (build/sheets/)
  python tools/visuals.py recent [2026-12-23]       which pictures the last two weeks used

pipeline.py uses issues() and recent_text(); the rules are explained in .claude/skills/visual-variety/SKILL.md.
"""
import datetime
import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
STOCK = {"title", "statement", "steps", "compare", "bars", "network", "matrix", "tokens", "code"}  # would fit under almost any line
TEXT = {"title", "statement", "steps", "compare"}
FREE = {"cta", "capture"}  # a screenshot of the tool's own page is new every time
OPENER_DAYS, SCENE_DAYS, SCENE_MAX = 14, 7, 2


def look(sc):
    """What counts as 'the same picture': the scene type plus the mode that changes what is drawn."""
    t = sc.get("type", "")
    mode = sc.get("mode") or (sc.get("fn") if t == "plot" else "") or (sc.get("output") if t == "generate" else "") or (sc.get("object") if t == "reward" else "")
    return f"{t}:{mode}" if mode else t


def shorts_before(date, days):
    d0, out = datetime.date.fromisoformat(date), []
    for k in range(1, days + 1):
        f = ROOT / "days" / (d0 - datetime.timedelta(days=k)).isoformat() / "plan.json"
        if f.exists():
            out += [s for s in json.loads(f.read_text(encoding="utf-8")).get("shorts", []) if s.get("status") != "rejected"]
    return out


def body(short):
    return [l for l in short["lines"] if l["scene"].get("type") != "cta"]


CODE = {"handrules", "rulemeter", "engine", "pywrite"}  # pictures of code or of an if-then rule
CODE_TALK = re.compile(r"\b(code|coded|coding|program(s|med|mer|mers|ming)?|python|javascript|if[- ]then|if statements?|rule[- ]based|expert systems?|hand[- ]?written rules?|rules written by (hand|people))\b", re.I)


def code_issues(lines):
    """HARD RULE (owner 2026-12-26): a picture of code or of an if-then rule only on a line whose voice, or the line just before it,
    talks about code or a program. Code mentioned somewhere else in the script does not count."""
    out = []
    for k, l in enumerate(lines):
        if not (isinstance(l.get("scene"), dict) and l["scene"].get("type") in CODE):
            continue
        said = " ".join(str(x.get("text") or "") for x in lines[max(0, k - 1):k + 1])
        if not CODE_TALK.search(said):
            out.append((l.get("id"), f"'{l['scene']['type']}' shows code or an if-then rule, but the voice on this line does not talk about code or a program; show the thing itself instead"))
    return out


def issues(short, date, same_day=()):
    """[(line id, problem)]. same_day: the day's other shorts."""
    out, lines, seen = [], body(short), {}
    others = [s for s in same_day if s["id"] != short["id"]]
    for l in lines:
        k = look(l["scene"])
        if k in seen and l["scene"]["type"] not in FREE:
            out.append((l["id"], f"same picture as {seen[k]} ({k}); give it its own"))
        seen.setdefault(k, l["id"])
    out += code_issues(lines)
    stock = [l["id"] for l in lines if l["scene"]["type"] in STOCK or (l["scene"]["type"] == "plot" and l["scene"].get("fn"))]
    if len(stock) > 1:
        out.append((", ".join(stock), f"{len(stock)} stock pictures (at most 1 per short)"))
    for a, b in zip(lines, lines[1:]):
        if a["scene"]["type"] in TEXT and b["scene"]["type"] in TEXT:
            out.append((b["id"], f"two text screens in a row ({a['id']}, {b['id']})"))
    if lines:
        op = lines[0]["scene"]["type"]
        if op in STOCK or op == "capture":
            out.append(("l1", f"opens on a stock picture ({op})"))
        for s in others + shorts_before(date, OPENER_DAYS):
            if body(s) and body(s)[0]["scene"]["type"] == op:
                out.append(("l1", f"opener '{op}' already opened {s['id'][:45]}"))
                break
    used = {}
    for s in others + shorts_before(date, SCENE_DAYS):
        for k in {look(l["scene"]) for l in body(s)}:
            used.setdefault(k, []).append(s["id"][:10] + " #" + str(s.get("n", "")))
    for l in lines[1:]:
        k = look(l["scene"])
        if l["scene"]["type"] not in FREE and len(used.get(k, [])) >= SCENE_MAX:
            out.append((l["id"], f"'{k}' was already in {len(used[k])} shorts this week ({', '.join(used[k][:4])})"))
    return out


def recent_text(date):
    """For the headless writers, which cannot run this file: what has been seen lately."""
    openers, count = [], {}
    for s in shorts_before(date, OPENER_DAYS):
        if body(s):
            openers.append(body(s)[0]["scene"]["type"])
    for s in shorts_before(date, SCENE_DAYS):
        for k in {look(l["scene"]) for l in body(s)}:
            count[k] = count.get(k, 0) + 1
    worn = sorted((k for k, v in count.items() if v >= SCENE_MAX and k.split(":")[0] not in FREE), key=lambda k: -count[k])
    return (f"Openers used in the last {OPENER_DAYS} days (do not open on these): {', '.join(sorted(set(openers))) or 'none'}.\n"
            f"Pictures already in {SCENE_MAX} or more shorts this week (do not use these): {', '.join(worn) or 'none'}.")


def sheet(date, numbers=()):
    """Three moments of every line, at about its real length, so motion, overlaps and empty frames can be seen."""
    sys.path.insert(0, str(ROOT / "tools"))
    import pipeline as P
    plan, jobs, out = json.loads((ROOT / "days" / date / "plan.json").read_text(encoding="utf-8")), [], ROOT / "build" / "sheets"
    out.mkdir(parents=True, exist_ok=True)
    for s in plan["shorts"]:
        if numbers and s["n"] not in numbers:
            continue
        lines, at, frames = json.loads(json.dumps(body(s))), 0, []
        for l in lines:
            sc = l["scene"]
            if sc["type"] == "capture":
                rel = f"captures/{s['id']}-{l['id']}.png"
                if (ROOT / "public" / rel).exists() or P.capture(sc["url"], ROOT / "public" / rel, sc.get("tall")):
                    sc["image"] = rel
            span = max(60, round(len(l["text"].split()) / 2.95 * 30))
            l.update(**{"from": at}, durationInFrames=span)
            frames += [{"frame": at + round(span * q), "line": l["id"]} for q in (0.12, 0.5, 0.94)]
            at += span
        props = ROOT / "build" / f"{s['id']}.sheet.json"
        props.write_text(json.dumps({"short": {"id": s["id"], "kind": s["kind"], "title": s["title"], "theme": P.CFG["theme"], "fps": 30, "durationInFrames": at, "lines": lines}}), encoding="utf-8")
        jobs.append({"props": str(props), "frames": [{**x, "out": str(out / f"{date}-{s['n']}-{i:02d}.jpeg")} for i, x in enumerate(frames)], "sheet": str(out / f"{date}-{s['n']}.png")})
    jf = ROOT / "build" / "sheet-jobs.json"
    jf.write_text(json.dumps(jobs), encoding="utf-8")
    subprocess.run(["cmd", "/c", "node", str(ROOT / "tools" / "sheet.mjs"), str(jf)], cwd=str(ROOT), check=True, timeout=900)
    from PIL import Image
    for j in jobs:
        ims = [Image.open(x["out"]) for x in j["frames"]]
        w, h = ims[0].size
        per = 6  # two lines (three moments each) per row
        rows = -(-len(ims) // per)
        sh = Image.new("RGB", (per * w, rows * h))
        for i, im in enumerate(ims):
            sh.paste(im, ((i % per) * w, (i // per) * h))
        sh.save(j["sheet"])
        for x in j["frames"]:
            pathlib.Path(x["out"]).unlink()
        print(j["sheet"])


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    cmd, args = sys.argv[1], sys.argv[2:]
    date = args[0] if args else datetime.date.today().isoformat()
    if cmd == "recent":
        print(recent_text(date))
    elif cmd == "sheet":
        sheet(date, [int(a) for a in args[1:]])
    else:
        day = json.loads((ROOT / "days" / date / "plan.json").read_text(encoding="utf-8"))["shorts"]
        for s in day:
            got = issues(s, date, day)
            print(f"#{s['n']} {s['title']}: {'ok' if not got else ''}  [{', '.join(look(l['scene']) for l in body(s))}]")
            for lid, p in got:
                print(f"   {lid}: {p}")
