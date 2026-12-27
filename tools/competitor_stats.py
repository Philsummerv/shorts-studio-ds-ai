"""Similar-creator tracking: what is performing for other educational AI / data science channels on YouTube.
(Ported from a sibling project, 2026-12-20.)

    python tools/competitor_stats.py              # run now
    python tools/competitor_stats.py --if-due     # run only if the last run was 13+ days ago (the Sunday task uses this)

Channels are listed in insights/competitors.json (edit freely: handle + why). For each channel it reads the uploads
from the last 45 days (public data, YouTube Data API), splits Shorts (3 min or less) from long-form, and scores each
video against that channel's own median views for the same kind. A video at 3x its channel's median is an outlier:
the title, thumbnail and topic did something right, whatever the channel's size.

Writes:
    insights/competitors/<date>.csv           every video pulled, with views, ratio to channel median, title, length
    insights/competitors/latest.csv           the same, newest run
    insights/competitors/thumbs/<id>.jpg      thumbnails of the top outliers, for the analyst to look at
    insights/competitors/last_run.txt         date of the last run (every second Sunday)
"""
import csv
import datetime
import json
import pathlib
import re
import statistics
import sys

import urllib.parse
import urllib.request

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import youtube as youtube_post  # noqa: E402  (this project's sign-in)

ROOT = pathlib.Path(__file__).resolve().parent.parent
CONF = ROOT / "insights" / "competitors.json"
OUT = ROOT / "insights" / "competitors"
API = "https://www.googleapis.com/youtube/v3"
DAYS = 45
MIN_AGE_DAYS = 3  # younger videos are listed but not scored: their views are still climbing
TOP_THUMBS = 20
FIELDS = ["channel", "handle", "subscribers", "kind", "published", "age_days", "views", "likes", "comments",
          "channel_median", "ratio", "length_s", "title", "desc_first", "url", "thumb"]


def get(path, tok, **params):
    req = urllib.request.Request(f"{API}/{path}?" + urllib.parse.urlencode(params), headers={"Authorization": f"Bearer {tok}"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def seconds(d):
    m = re.match(r"P(?:\d+D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", d or "")
    return sum(int(x or 0) * k for x, k in zip(m.groups(), (3600, 60, 1))) if m else 0


def due():
    f = OUT / "last_run.txt"
    if not f.exists():
        return True
    last = datetime.date.fromisoformat(f.read_text(encoding="utf-8").strip())
    return (datetime.date.today() - last).days >= 13


def main():
    if "--if-due" in sys.argv and not due():
        print("Competitor tracking is not due (runs every second Sunday).")
        return
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "thumbs").mkdir(exist_ok=True)
    tok = youtube_post.access_token()
    since = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=DAYS)
    rows = []
    for c in json.loads(CONF.read_text(encoding="utf-8"))["youtube"]:
        items = get("channels", tok, part="snippet,statistics,contentDetails", forHandle=c["handle"]).get("items")
        if not items:
            print(f"not found: {c['handle']}")
            continue
        ch = items[0]
        uploads = ch["contentDetails"]["relatedPlaylists"]["uploads"]
        ids, page = [], None
        while len(ids) < 150:
            p = get("playlistItems", tok, part="contentDetails", playlistId=uploads, maxResults=50,
                    **({"pageToken": page} if page else {}))
            fresh = [i["contentDetails"]["videoId"] for i in p["items"]
                     if datetime.datetime.fromisoformat(i["contentDetails"].get("videoPublishedAt", "2000-01-01T00:00:00Z").replace("Z", "+00:00")) >= since]
            ids += fresh
            page = p.get("nextPageToken")
            if not page or len(fresh) < len(p["items"]):
                break
        vids = []
        for i in range(0, len(ids), 50):
            vids += get("videos", tok, part="snippet,statistics,contentDetails", id=",".join(ids[i:i + 50]))["items"]
        chrows = []
        for v in vids:
            pub = datetime.datetime.fromisoformat(v["snippet"]["publishedAt"].replace("Z", "+00:00"))
            length = seconds(v["contentDetails"]["duration"])
            t = v["snippet"].get("thumbnails") or {}
            chrows.append({
                "channel": ch["snippet"]["title"], "handle": c["handle"],
                "subscribers": ch["statistics"].get("subscriberCount", ""),
                "kind": "short" if length <= 180 else "long-form", "published": pub.strftime("%Y-%m-%d"),
                "age_days": round((datetime.datetime.now(datetime.timezone.utc) - pub).total_seconds() / 86400, 1),
                "views": int(v["statistics"].get("viewCount", 0)), "likes": v["statistics"].get("likeCount", ""),
                "comments": v["statistics"].get("commentCount", ""), "length_s": length,
                "title": v["snippet"]["title"], "desc_first": (v["snippet"].get("description") or "").strip().split("\n")[0][:200], "url": f"https://youtu.be/{v['id']}",
                "_thumb_url": (t.get("maxres") or t.get("high") or t.get("medium") or {}).get("url", ""), "_id": v["id"]})
        for kind in ("short", "long-form"):
            scored = [r for r in chrows if r["kind"] == kind and r["age_days"] >= MIN_AGE_DAYS]
            med = statistics.median([r["views"] for r in scored]) if scored else 0
            for r in chrows:
                if r["kind"] == kind:
                    r["channel_median"] = int(med)
                    r["ratio"] = round(r["views"] / med, 2) if med and r["age_days"] >= MIN_AGE_DAYS else ""
        rows += chrows
        print(f"{c['handle']}: {len(chrows)} videos in the last {DAYS} days")
    rows.sort(key=lambda r: -(r["ratio"] or 0))
    for r in [r for r in rows if r["ratio"] and r["ratio"] >= 2][:TOP_THUMBS]:
        if r["_thumb_url"]:
            f = OUT / "thumbs" / f"{r['_id']}.jpg"
            if not f.exists():
                try:
                    with urllib.request.urlopen(r["_thumb_url"], timeout=60) as resp:
                        f.write_bytes(resp.read())
                except OSError:
                    continue
            r["thumb"] = str(f.relative_to(ROOT))
    today = datetime.date.today().isoformat()
    for path in (OUT / f"{today}.csv", OUT / "latest.csv"):
        with path.open("w", encoding="utf-8-sig", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=FIELDS, extrasaction="ignore")
            w.writeheader()
            w.writerows(rows)
    (OUT / "last_run.txt").write_text(today, encoding="utf-8")
    print(f"{len(rows)} videos -> insights/competitors/latest.csv; "
          f"{sum(1 for r in rows if r['ratio'] and r['ratio'] >= 3)} outliers at 3x+ their channel's median")


if __name__ == "__main__":
    main()
