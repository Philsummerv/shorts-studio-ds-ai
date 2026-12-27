"""Saved reels: looks at reels the owner saved, works out what the person is doing and whether it is worth applying.

    python tools\\reels.py add <link> [<link> ...]   put links in the inbox (or paste them into inbox\\reels.txt, one per line)
    python tools\\reels.py run                       analyse every link not yet analysed (the 8 am task runs this)
    python tools\\reels.py list                      what is waiting and what is done

For each link: reads the post's caption; uses the video's own captions if it has any; only if it has none, downloads the
AUDIO ONLY to inbox\\audio, writes down what is said with the speech model on this laptop, and deletes the download.
An agent that can only search and read the web then checks the tools and claims (prompts\\reel.md).
Notes are written to inbox\\notes\\<date>.md. Nothing is installed or changed by this script.
"""
import datetime
import json
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pipeline as P  # noqa: E402

ROOT = P.ROOT
INBOX = ROOT / "inbox"
LINKS, DONE, AUDIO, NOTES = INBOX / "reels.txt", INBOX / "done.json", INBOX / "audio", INBOX / "notes"
YTDLP = [str(ROOT / ".venv-tools" / "Scripts" / "python.exe"), "-m", "yt_dlp", "--no-warnings", "--no-playlist"]
OK_HOSTS = ("instagram.com", "youtube.com", "youtu.be", "tiktok.com")


def clean(url):
    """The link without its tracking part; None if it is not a reel/short link from a known site."""
    url = url.strip().split("?")[0].rstrip("/") + "/" if "watch?v=" not in url else url.strip().split("&")[0]
    m = re.match(r"https://(?:www\.|m\.)?([a-z.]+)/", url)
    return url if m and m.group(1).endswith(OK_HOSTS) else None


def load_done():
    return json.loads(DONE.read_text(encoding="utf-8")) if DONE.exists() else {}


def pending():
    if not LINKS.exists():
        return []
    done, out = load_done(), []
    for line in LINKS.read_text(encoding="utf-8").split():
        u = clean(line)
        if u and u not in done and u not in out:
            out.append(u)
    return out


def subtitle_text(info):
    """Text of the video's own captions, if the site provides any."""
    for group in ("subtitles", "automatic_captions"):
        for lang, tracks in (info.get(group) or {}).items():
            if not lang.lower().startswith("en"):
                continue
            for t in tracks:
                if t.get("ext") in ("vtt", "srt", "srv1", "ttml") and str(t.get("url", "")).startswith("https://"):
                    raw = urllib.request.urlopen(t["url"], timeout=30).read().decode("utf-8", "replace")
                    lines = [re.sub(r"<[^>]+>", "", x).strip() for x in raw.splitlines()]
                    lines = [x for x in lines if x and "-->" not in x and not x.isdigit() and not x.startswith(("WEBVTT", "Kind:", "Language:"))]
                    text = " ".join(x for i, x in enumerate(lines) if i == 0 or x != lines[i - 1])
                    if len(text) > 40:
                        return text
    return ""


def hear(url, key):
    """No captions: audio only, transcribed here, and the download is deleted whatever happens."""
    AUDIO.mkdir(parents=True, exist_ok=True)
    try:
        subprocess.run(YTDLP + ["-q", "-f", "bestaudio/best", "-x", "--audio-format", "m4a", "--max-filesize", "60M",
                                "-o", str(AUDIO / f"{key}.%(ext)s"), url], check=True, capture_output=True, timeout=300)
        f = next(AUDIO.glob(f"{key}.*"))
        r = subprocess.run([P.CFG["voice_python"], str(ROOT / "scripts" / "transcribe.py"), str(f)], capture_output=True, text=True,
                           encoding="utf-8", errors="replace", timeout=900)
        return json.loads(r.stdout.strip().splitlines()[-1])["text"]
    finally:
        for f in AUDIO.glob(f"{key}.*"):
            f.unlink(missing_ok=True)


def analyse(url):
    r = subprocess.run(YTDLP + ["--dump-single-json", "--skip-download", url], capture_output=True, text=True, encoding="utf-8",
                       errors="replace", timeout=120)
    if r.returncode != 0:
        raise RuntimeError("could not open the link: " + (r.stderr or "").strip()[-200:])
    info = json.loads(r.stdout)
    author = str(info.get("uploader") or info.get("channel") or info.get("uploader_id") or "unknown")[:80]
    caption = str(info.get("description") or info.get("title") or "")[:3000]
    if (info.get("duration") or 0) > 600:
        raise RuntimeError("longer than 10 minutes; not a reel")
    said, how = subtitle_text(info), "from the video's own captions"
    if not said:
        said, how = hear(url, re.sub(r"\W", "", str(info.get("id") or "reel"))[:40]), "no captions; transcribed from the audio, which was then deleted"
    note = P.run_agent(P.fill("reel.md", DATE=P.today(), URL=url, AUTHOR=author, CAPTION=caption or "(none)", HOW=how,
                              TRANSCRIPT=said or "(nothing was said)"), timeout=1200).strip()
    return {"author": author, "how": how, "transcript": said, "note": note}


def cmd_run():
    todo = pending()
    if not todo:
        P.log("reels: nothing new in the inbox")
        return
    NOTES.mkdir(parents=True, exist_ok=True)
    out = NOTES / f"{P.today()}.md"
    for url in todo:
        done = load_done()
        try:
            a = analyse(url)
            m = re.search(r"\*\*Verdict:\*\*\s*(APPLY|CONSIDER|SKIP)", a["note"])
            with out.open("a", encoding="utf-8") as f:
                f.write(f"{a['note']}\n\nLink: {url}\n\n<details><summary>What was said ({a['how']})</summary>\n\n{a['transcript']}\n\n</details>\n\n---\n\n")
            done[url] = {"on": P.today(), "author": a["author"], "verdict": m.group(1) if m else "?", "notes": out.name}
            P.log(f"reels: {url} analysed ({done[url]['verdict']})")
        except Exception as e:
            tries = done.get("_failed", {}).get(url, 0) + 1
            done.setdefault("_failed", {})[url] = tries
            if tries >= 3:  # stop retrying a link that cannot be opened
                done[url] = {"on": P.today(), "author": "", "verdict": "could not be analysed", "notes": ""}
            P.log(f"reels: {url} FAILED (try {tries}): {str(e)[:200]}")
        DONE.write_text(json.dumps(done, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"notes: {out}")


def main():
    args = sys.argv[1:]
    if args[:1] == ["add"] and len(args) > 1:
        INBOX.mkdir(exist_ok=True)
        good = [u for u in map(clean, args[1:]) if u]
        with LINKS.open("a", encoding="utf-8") as f:
            f.writelines(u + "\n" for u in good)
        print(f"added {len(good)} of {len(args) - 1}")
    elif args == ["run"]:
        cmd_run()
    elif args == ["list"]:
        for u in pending():
            print("waiting ", u)
        for u, d in load_done().items():
            if u != "_failed":
                print(f"{d['verdict']:9}", u, d.get("notes", ""))
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
