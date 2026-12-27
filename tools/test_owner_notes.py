"""Puts a comment at every place in real scripts files and checks that each one is caught. python tools/test_owner_notes.py"""
import concurrent.futures as cf, glob, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import owner_notes as N

STYLES = {
    "own line, brackets": lambda L, i: L[:i] + ["(ZQMARK make this bigger)"] + L[i:],
    "own line, no brackets": lambda L, i: L[:i] + ["ZQMARK make this bigger"] + L[i:],
    "end of line, brackets": lambda L, i: L[:i] + [L[i] + " (ZQMARK make this bigger)"] + L[i + 1:],
    "end of line, never closed": lambda L, i: L[:i] + [L[i] + " (ZQMARK make this bigger"] + L[i + 1:],
    "start of line, square brackets": lambda L, i: L[:i] + ["[ZQMARK like f(x)] " + L[i]] + L[i + 1:],
    "end of line, no brackets": lambda L, i: L[:i] + [L[i] + " ZQMARK make this bigger"] + L[i + 1:],
}


def run(job):
    path, style, part = job
    text = pathlib.Path(path).read_text(encoding="utf-8")
    L, bad, edit, n = text.split("\n"), [], 0, 0
    for i in range(part, len(L), 4):
        n += 1
        new = "\n".join(STYLES[style](L, i))
        if any("ZQMARK" in c["text"] for c in N.find(text, new)):
            continue
        f = N.split(new)[1]
        if style.endswith("no brackets") and any("ZQMARK" in v for k, v in f.items() if k[2] != "Scene"):
            edit += 1  # plain words added to a spoken line, title, description or definition: read as new wording, by design
        else:
            bad.append((i + 1, L[i][:80]))
    return path, style, n, edit, bad


if __name__ == "__main__":
    files = sys.argv[1:] or sorted(glob.glob(str(pathlib.Path(__file__).resolve().parent.parent / "content" / "*" / "scripts-*.md")))[-2:]
    for p in files:
        t = pathlib.Path(p).read_text(encoding="utf-8")
        assert N.find(t, t) == [], "an unchanged file must give no comments"
    tot = {}
    with cf.ProcessPoolExecutor(6) as ex:
        for path, style, n, edit, bad in ex.map(run, [(p, s, k) for p in files for s in STYLES for k in range(4)]):
            r = tot.setdefault((pathlib.Path(path).name, style), [0, 0, []]); r[0] += n; r[1] += edit; r[2] += bad
    for (p, s), (n, edit, bad) in tot.items():
        print(f"{p}  {s}: {n} places, {n - edit - len(bad)} caught as comments, {edit} read as new wording, {len(bad)} MISSED {bad[:6]}")
    sys.exit(any(b for _, _, b in tot.values()))
