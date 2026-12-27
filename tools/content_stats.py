"""How each posted short is doing on YouTube and Instagram. Standard library only.

    python tools/content_stats.py

Reads every posted short from days/*/plan.json and writes one row per short per platform to
insights/content_stats.csv (a dated copy goes to insights/history/). Columns include the hook (the first spoken
line), the payoff (the last line before the follow line), the experiment the short was part of, and the numbers.

YouTube: views, likes, comments (YouTube Data API, the existing sign-in). Watch time and average view percentage
need the "YouTube Analytics" permission; if the sign-in lacks it, those columns stay empty and the gap is written
to insights/collector_notes.txt.
Instagram: views, reach, likes, comments, shares, saves, average watch time (Instagram Graph API insights), and
skip_3s_pct: the share of viewers who skipped in the first 3 seconds (Meta's reels_skip_rate, an estimate).

Where viewers leave (owner, 2026-12-24): for YouTube shorts with enough views, YouTube gives the share still watching
at each moment. hold_5s_pct / hold_10s_pct are that share at 5 and 10 seconds (replays can push it past 100), and
drop_line / drop_points / drop_text name the spoken line during which the most viewers left (the follow line is not
counted). The share at the start and end of every line goes to insights/retention.csv.
Secrets are never printed.
"""
import csv
import datetime
import json
import pathlib
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import instagram  # noqa: E402
import youtube  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
INS = ROOT / "insights"
FIELDS = ["platform", "date", "n", "kind", "id", "title", "topic_id", "experiment", "hook", "hook_type", "payoff",
          "words", "length_s", "posted_at", "age_days", "views", "views_per_day", "likes", "comments", "shares", "saves",
          "reach", "avg_view_s", "avg_view_pct", "subs_gained", "skip_3s_pct", "hold_5s_pct", "hold_10s_pct", "drop_line",
          "drop_points", "drop_text", "line2", "url"]
HOLD_FIELDS = ["date", "n", "kind", "id", "title", "views", "line", "from_s", "to_s", "watching_at_start", "watching_at_end", "lost_points", "text"]
holds = []
notes = []


def get_json(url, headers=None):
    req = urllib.request.Request(url, headers=headers or {})
    for attempt in range(4):  # a dropped connection is tried again; an answer from the server (HTTPError) is not
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError:
            raise
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if attempt == 3:
                raise
            time.sleep(3)


def line_times(s):
    """When each spoken line starts and ends in the finished video, from the build's own file: [(line id, from, to, text)]."""
    f = ROOT / "build" / f"{s['id']}.props.json"
    if not f.exists():
        return []
    d = json.loads(f.read_text(encoding="utf-8"))["short"]
    fps = d.get("fps", 30)
    return [(l["id"], l["from"] / fps, (l["from"] + l["durationInFrames"]) / fps, l["text"]) for l in d["lines"]]


def hold(vid, date, s, head, views):
    """The share of viewers still watching at 5 s and 10 s, and the line during which the most of them left."""
    r = get_json("https://youtubeanalytics.googleapis.com/v2/reports?" + urllib.parse.urlencode({
        "ids": "channel==MINE", "startDate": s["posted_at"][:10], "endDate": datetime.date.today().isoformat(),
        "metrics": "audienceWatchRatio", "dimensions": "elapsedVideoTimeRatio", "filters": f"video=={vid}"}), head)
    curve = [(row[0] * (s.get("seconds") or 0), row[1] * 100) for row in r.get("rows") or []]
    if not curve or not curve[-1][0]:
        return {}  # YouTube gives no curve until a short has enough views

    def at(t):
        return next((v for x, v in curve if x >= t), curve[-1][1])
    spans, times = [], line_times(s)
    for i, (lid, a, b, text) in enumerate(times):
        b = times[i + 1][1] if i + 1 < len(times) else b  # the pause after a line belongs to it
        spans.append((lid, a, b, at(a), at(b), text))
        holds.append({**{k: v for k, v in base(date, s).items() if k in HOLD_FIELDS}, "views": views, "line": lid, "from_s": round(a, 1),
                      "to_s": round(b, 1), "watching_at_start": round(at(a)), "watching_at_end": round(at(b)),
                      "lost_points": round(at(a) - at(b)), "text": text})
    out = {"hold_5s_pct": round(at(5)), "hold_10s_pct": round(at(10))}
    spoken = [x for x in spans if x[0] != "cta"]
    if spoken:
        w = max(spoken, key=lambda x: x[3] - x[4])
        out.update(drop_line=w[0], drop_points=round(w[3] - w[4]), drop_text=w[5][:160])
    return out


def shorts():
    for plan in sorted((ROOT / "days").glob("*/plan.json")):
        p = json.loads(plan.read_text(encoding="utf-8"))
        for s in p.get("shorts", []):
            if s.get("status") == "posted":
                yield plan.parent.name, s


def base(date, s):
    spoken = [l for l in s["lines"] if l["id"] != "cta"]
    return {"date": date, "n": s["n"], "kind": s["kind"], "id": s["id"], "title": s["title"], "topic_id": s.get("topic_id", ""),
            "experiment": s.get("experiment", ""), "hook": spoken[0]["text"] if spoken else "", "hook_type": s.get("hook_type", ""),
            "payoff": spoken[-1]["text"] if spoken else "", "line2": spoken[1]["text"] if len(spoken) > 1 else "", "words": sum(len(l["text"].split()) for l in spoken),
            "length_s": s.get("seconds", "")}


def age(ts):
    if not ts:
        return None
    return round((datetime.datetime.now() - datetime.datetime.fromisoformat(ts)).total_seconds() / 86400, 2)


def youtube_rows(items):
    ids = {}
    for date, s in items:
        m = re.search(r"(?:shorts/|v=|youtu\.be/)([\w-]{11})", s.get("url") or "")
        if m:
            ids[m.group(1)] = (date, s)
    if not ids:
        return []
    tok = youtube.access_token()
    head = {"Authorization": f"Bearer {tok}"}
    stats = {}
    keys = list(ids)
    for i in range(0, len(keys), 50):
        r = get_json("https://www.googleapis.com/youtube/v3/videos?" + urllib.parse.urlencode(
            {"part": "statistics", "id": ",".join(keys[i:i + 50])}), head)
        stats.update({v["id"]: v["statistics"] for v in r.get("items", [])})
    analytics = {}
    try:  # needs the yt-analytics.readonly permission
        first = min(s["posted_at"][:10] for _, s in ids.values())
        r = get_json("https://youtubeanalytics.googleapis.com/v2/reports?" + urllib.parse.urlencode({
            "ids": "channel==MINE", "startDate": first, "endDate": datetime.date.today().isoformat(),
            "metrics": "views,averageViewDuration,averageViewPercentage,subscribersGained", "dimensions": "video",
            "filters": "video==" + ",".join(keys), "maxResults": 200}), head)
        analytics = {row[0]: row[1:] for row in r.get("rows", [])}
    except urllib.error.HTTPError as e:
        notes.append(f"YouTube Analytics not available (HTTP {e.code}): average view duration, view percentage and "
                     "subscribers gained are empty. Fix: sign in again with the analytics permission (python tools/youtube.py auth).")
    def held_for(item):
        vid, (date, s) = item
        try:
            return hold(vid, date, s, head, int(stats.get(vid, {}).get("viewCount", 0)))
        except Exception as e:  # the curve is extra: losing it must not lose the row
            notes.append(f"YouTube viewing curve missing for {s['id']}: {str(e)[:120]}")
            return {}
    with ThreadPoolExecutor(6) as pool:  # a few at a time: one after another took minutes
        curves = dict(zip(ids, pool.map(held_for, ids.items())))
    holds.sort(key=lambda h: (h["date"], h["n"], h["from_s"]))
    rows = []
    for vid, (date, s) in ids.items():
        st, an = stats.get(vid, {}), analytics.get(vid)
        a = age(s.get("posted_at"))
        views = int(st.get("viewCount", 0))
        rows.append({**base(date, s), "platform": "youtube", "posted_at": s.get("posted_at", ""), "age_days": a, "views": views,
                     "views_per_day": round(views / max(a or 1, 0.25), 1), "likes": st.get("likeCount", ""),
                     "comments": st.get("commentCount", ""), "avg_view_s": an[1] if an else "", "avg_view_pct": an[2] if an else "",
                     "subs_gained": an[3] if an else "", **curves[vid], "url": s["url"]})
    return rows


def instagram_rows(items):
    items = [(d, s) for d, s in items if s.get("ig_url")]
    if not items or not instagram.configured():
        return []
    token, uid, api = instagram._creds()
    media, url = {}, f"{api}/{uid}/media?" + urllib.parse.urlencode({"fields": "id,permalink", "limit": 100, "access_token": token})
    while url and len(media) < 500:
        r = instagram._call(url, token)
        media.update({m["permalink"].rstrip("/").split("/")[-1]: m["id"] for m in r.get("data", [])})
        url = r.get("paging", {}).get("next")
    failed = []

    def one(item):
        date, s = item
        mid = media.get(s["ig_url"].rstrip("/").split("/")[-1])
        if not mid:
            return None
        vals = {}
        try:
            r = instagram._call(f"{api}/{mid}/insights?" + urllib.parse.urlencode({
                "metric": "views,reach,likes,comments,shares,saved,ig_reels_avg_watch_time", "access_token": token}), token)
            vals = {m["name"]: (m.get("values") or [{}])[0].get("value", m.get("total_value", {}).get("value")) for m in r.get("data", [])}
        except instagram.InstagramError as e:
            failed.append(1)
            if len(failed) == 1:
                notes.append(f"Instagram insights failed: {str(e)[:200]}")
        try:  # asked for on its own: Meta marks it as in development, so it may be refused
            r = instagram._call(f"{api}/{mid}/insights?" + urllib.parse.urlencode({"metric": "reels_skip_rate", "access_token": token}), token)
            m = (r.get("data") or [{}])[0]
            skip = (m.get("values") or [{}])[0].get("value", (m.get("total_value") or {}).get("value"))
        except instagram.InstagramError as e:
            skip = None
            if not any(n.startswith("Instagram skip rate") for n in notes):
                notes.append(f"Instagram skip rate missing: {str(e)[:120]}")
        a = age(s.get("ig_posted_at"))
        views = vals.get("views") or 0
        avg = vals.get("ig_reels_avg_watch_time")
        return {**base(date, s), "platform": "instagram", "posted_at": s.get("ig_posted_at", ""), "age_days": a, "views": views,
                     "views_per_day": round(views / max(a or 1, 0.25), 1), "likes": vals.get("likes", ""), "comments": vals.get("comments", ""),
                     "shares": vals.get("shares", ""), "saves": vals.get("saved", ""), "reach": vals.get("reach", ""),
                     "avg_view_s": round(avg / 1000, 1) if avg else "",
                     "avg_view_pct": round(avg / 10 / s["seconds"], 1) if avg and s.get("seconds") else "",
                     "skip_3s_pct": "" if skip is None else skip, "url": s["ig_url"]}
    with ThreadPoolExecutor(6) as pool:
        return [r for r in pool.map(one, items) if r]


def main():
    items = list(shorts())
    rows = []
    for name, fn in (("YouTube", youtube_rows), ("Instagram", instagram_rows)):
        try:
            rows += fn(items)
        except Exception as e:  # one platform failing must not lose the other
            notes.append(f"{name} stats failed: {str(e)[:200]}")
    INS.mkdir(exist_ok=True)
    (INS / "history").mkdir(exist_ok=True)
    stamp = datetime.date.today().isoformat()
    for path in (INS / "content_stats.csv", INS / "history" / f"content_stats-{stamp}.csv"):
        with path.open("w", encoding="utf-8-sig", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=FIELDS, extrasaction="ignore")
            w.writeheader()
            w.writerows(rows)
    if holds:  # keep the last file if YouTube gave no curves this time
        with (INS / "retention.csv").open("w", encoding="utf-8-sig", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=HOLD_FIELDS)
            w.writeheader()
            w.writerows(holds)
    (INS / "collector_notes.txt").write_text(f"{stamp}\n" + "\n".join(notes or ["no gaps"]) + "\n", encoding="utf-8")
    print(f"{len(rows)} rows ({len(items)} posted shorts) -> insights/content_stats.csv")
    for n in notes:
        print("note:", n)


if __name__ == "__main__":
    main()
