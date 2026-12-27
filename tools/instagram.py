"""Publish a short as an Instagram Reel through the Instagram Graph API. Standard library only.

    python tools/instagram.py whoami            # shows which account the saved token belongs to
    python tools/instagram.py test <video.mp4>  # sends the video through the tunnel and waits for processing; publishes NOTHING

Needs two files in .secrets/ (never printed):
    ig_token.txt     an access token with the instagram_content_publish permission
    ig_user_id.txt   the Instagram account id the token is for
How the video gets to Instagram (owner, 2026-12-25; same method as the sibling project's tools/ig_post.py): Instagram fetches it from a
temporary public address. This PC serves that one file at a random path through a Cloudflare quick tunnel (cloudflared, no
account), closed as soon as Instagram has processed it. Reason: with a direct (resumable) upload Instagram processes the video
inside the upload request and gives up after about 35 s ("ProcessingFailedError"), which hits longer videos most, whatever their
file size. If the tunnel does not open it is tried once more, then the direct upload is used.
pipeline.py calls publish() for each short.
"""
import http.server
import json
import os
import pathlib
import re
import secrets
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
TOKEN_FILE = ROOT / ".secrets" / "ig_token.txt"
UID_FILE = ROOT / ".secrets" / "ig_user_id.txt"
HOST_FILE = ROOT / ".secrets" / "ig_host.txt"  # optional: graph.instagram.com for an Instagram-login token

CLOUDFLARED = pathlib.Path(r"C:\Program Files (x86)\cloudflared\cloudflared.exe")


class InstagramError(Exception):
    pass


def configured():
    return TOKEN_FILE.exists() and UID_FILE.exists()


def _creds():
    if not configured():
        raise InstagramError("Instagram is not connected yet (.secrets/ig_token.txt and ig_user_id.txt are missing).")
    token = TOKEN_FILE.read_text(encoding="utf-8").strip()
    uid = UID_FILE.read_text(encoding="utf-8").strip()
    host = HOST_FILE.read_text(encoding="utf-8").strip() if HOST_FILE.exists() else ("graph.instagram.com" if token.startswith("IG") else "graph.facebook.com")
    return token, uid, f"https://{host}/v23.0"


def _call(url, token, data=None, headers=None, method=None):
    req = urllib.request.Request(url, data=data, headers=headers or {}, method=method)
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")
        raise InstagramError(f"Instagram API error {e.code}: {body[:400]}".replace(token, "***"))
    except urllib.error.URLError as e:
        raise InstagramError(f"Instagram could not be reached: {e.reason}")


def whoami():
    token, uid, api = _creds()
    r = _call(f"{api}/{uid}?{urllib.parse.urlencode({'fields': 'username,media_count', 'access_token': token})}", token)
    return f"@{r.get('username', '?')}, {r.get('media_count', '?')} posts"


def _arrived(get, cid, wait_s=120):
    """After an upload error: True if the container still reaches FINISHED, meaning the video did arrive."""
    for _ in range(wait_s // 5):
        try:
            code = get(f"/{cid}", fields="status_code").get("status_code")
        except InstagramError:
            return False
        if code == "FINISHED":
            return True
        if code in ("ERROR", "EXPIRED"):
            return False
        time.sleep(5)
    return False


def _one_file_handler(path, secret):
    """Answers only /<secret>/reel.mp4, with byte ranges; everything else is 404."""
    size = os.path.getsize(path)

    class H(http.server.BaseHTTPRequestHandler):
        def _head(self):
            if self.path.split("?")[0] != f"/{secret}/reel.mp4":
                self.send_error(404)
                return None
            start, end, code = 0, size - 1, 200
            m = re.fullmatch(r"bytes=(\d*)-(\d*)", (self.headers.get("Range") or "").split(",")[0].strip())
            if m and (m[1] or m[2]):
                start = int(m[1]) if m[1] else max(0, size - int(m[2]))
                end = min(int(m[2]), size - 1) if m[1] and m[2] else size - 1
                code = 206
                if start > end:
                    self.send_error(416)
                    return None
            self.send_response(code)
            self.send_header("Content-Type", "video/mp4")
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Length", str(end - start + 1))
            if code == 206:
                self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            self.end_headers()
            return start, end

        def do_HEAD(self):
            self._head()

        def do_GET(self):
            part = self._head()
            if not part:
                return
            left = part[1] - part[0] + 1
            with open(path, "rb") as f:
                f.seek(part[0])
                while left > 0:
                    chunk = f.read(min(1 << 20, left))
                    if not chunk:
                        break
                    try:
                        self.wfile.write(chunk)
                    except ConnectionError:
                        return
                    left -= len(chunk)

        def log_message(self, *a):  # the log must not hold the address
            pass

    return H


def _public_dns_ok(host):
    """True once the tunnel's name is on public DNS (asked over HTTPS, so this PC does not cache a "no such name")."""
    try:
        with urllib.request.urlopen(f"https://dns.google/resolve?name={host}&type=A", timeout=10) as r:
            return bool(json.load(r).get("Answer"))
    except Exception:
        return False


class TempPublicUrl:
    """Serves one file at https://<random>.trycloudflare.com/<secret>/reel.mp4 until closed."""

    def __init__(self, path):
        self.path, self.server, self.proc, self.url = path, None, None, None

    def open(self):
        try:
            self._open()
        except BaseException:
            self.close()
            raise
        return self

    def _open(self):
        if not CLOUDFLARED.exists():
            raise InstagramError(f"cloudflared not found at {CLOUDFLARED}")
        secret = secrets.token_urlsafe(24)
        self.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _one_file_handler(self.path, secret))
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.proc = subprocess.Popen([str(CLOUDFLARED), "tunnel", "--no-autoupdate", "--url", f"http://127.0.0.1:{self.server.server_address[1]}"],
                                     stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                                     encoding="utf-8", errors="replace", creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        found = []

        def read():  # in a thread: a silent cloudflared must not hang the post, and its pipe has to stay drained
            for line in self.proc.stdout:
                if not found and (m := re.search(r"https://([a-z0-9-]+\.trycloudflare\.com)", line)):
                    found.append(m[1])

        threading.Thread(target=read, daemon=True).start()
        t0 = time.time()
        while not found and time.time() - t0 < 60 and self.proc.poll() is None:
            time.sleep(0.5)
        if not found:
            raise InstagramError("the tunnel did not start")
        time.sleep(20)  # asking DNS too early can cache "no such name"
        t0 = time.time()
        while not _public_dns_ok(found[0]):
            if time.time() - t0 > 120:
                raise InstagramError("the tunnel's name never appeared on public DNS")
            time.sleep(5)
        time.sleep(10)
        self.url = f"https://{found[0]}/{secret}/reel.mp4"

    def close(self):
        if self.proc and self.proc.poll() is None:
            self.proc.kill()
        if self.server:
            self.server.shutdown()
            self.server.server_close()
        self.proc = self.server = None


def _say(msg):
    print(f"instagram: {msg}", file=sys.stderr, flush=True)


def publish(video: pathlib.Path, caption: str, cover_ms: int = 2000, trial: str = "", test: bool = False):
    """Uploads and publishes the reel. Returns (permalink, was_trial), or raises InstagramError.
    trial: "" for a normal reel, or a graduation strategy for a trial reel (shown to non-followers first, kept off the grid):
    "SS_PERFORMANCE" (Instagram shares it with followers by itself if it does well) or "MANUAL" (shared by hand in the app).
    If Instagram refuses the trial request (account not eligible, or not accepted with this kind of upload), the reel is
    posted as a normal reel, so the slot is not lost; was_trial says which happened.
    test: tunnel only, stop once Instagram has processed the video, publish nothing; returns ("", was_trial)."""
    token, uid, api = _creds()

    def get(path, **params):
        return _call(f"{api}{path}?{urllib.parse.urlencode({**params, 'access_token': token})}", token)

    def post(path, **params):
        return _call(f"{api}{path}", token, data=urllib.parse.urlencode({**params, "access_token": token}).encode())

    base = dict(media_type="REELS", caption=caption[:2150], thumb_offset=str(cover_ms))
    was_trial = bool(trial)

    def container(**source):
        nonlocal was_trial
        if was_trial:
            try:
                c = post(f"/{uid}/media", **base, **source, trial_params=json.dumps({"graduation_strategy": trial}))
                if c.get("id"):
                    return c
            except InstagramError as e:
                _say(f"trial reel refused, posting normally: {str(e)[:200]}")
            was_trial = False
        c = post(f"/{uid}/media", **base, **source, share_to_feed="true")
        if not c.get("id"):
            raise InstagramError(f"No container returned: {str(c)[:200]}")
        return c

    def processed(cid):  # wait for Instagram to process the video (up to 5 minutes)
        for _ in range(60):
            s = get(f"/{cid}", fields="status_code,status")
            if s.get("status_code") == "FINISHED":
                return
            if s.get("status_code") in ("ERROR", "EXPIRED"):
                raise InstagramError(f"Processing failed: {str(s)[:200]}")
            time.sleep(5)
        raise InstagramError("Timed out waiting for Instagram to process the video.")

    def by_tunnel():
        """The id of a processed container, or None when the tunnel would not open or Instagram could not use it."""
        for attempt in (1, 2):
            tunnel = TempPublicUrl(video)
            try:
                tunnel.open()
                _say("tunnel open, Instagram is fetching the video")
                cid = container(video_url=tunnel.url)["id"]
                processed(cid)
                _say("video processed through the tunnel")
                return cid
            except Exception as e:
                _say(f"tunnel try {attempt} of 2 failed: {str(e)[:250]}")
            finally:
                tunnel.close()
        return None

    def by_direct_upload():
        data = video.read_bytes()
        for attempt in (1, 2, 3):  # the upload server sometimes answers "Request processing failed" and accepts the same file a minute later
            c = container(upload_type="resumable")
            cid, uri = c["id"], c.get("uri")
            if not uri:
                raise InstagramError(f"No upload address returned: {str(c)[:200]}")
            try:
                up = _call(uri, token, data=data, headers={"Authorization": f"OAuth {token}", "offset": "0", "file_size": str(len(data))}, method="POST")
                if up.get("success"):
                    break
                err = InstagramError(f"Upload failed: {str(up)[:200]}")
            except InstagramError as e:
                err = e
            # 2026-12-19: the upload server often answers "Request processing failed" although the whole file arrived and the
            # container goes on to FINISHED. Trust the container, not that answer.
            if _arrived(get, cid):
                break
            if attempt == 3:
                raise err
            time.sleep(30)
        processed(cid)
        return cid

    cid = by_tunnel()
    if test:
        if not cid:
            raise InstagramError("The tunnel test failed (reasons above).")
        return "", was_trial
    if not cid:
        _say("using the direct upload instead")
        cid = by_direct_upload()
    mid = post(f"/{uid}/media_publish", creation_id=cid)["id"]
    try:  # the reel is public from here on: a failed link lookup must not count as a failed post and post it twice
        link = get(f"/{mid}", fields="permalink").get("permalink", "")
    except InstagramError:
        link = ""
    return link or str(mid), was_trial


if __name__ == "__main__":
    try:
        if sys.argv[1:] == ["whoami"]:
            print("Instagram:", whoami())
        elif len(sys.argv) == 3 and sys.argv[1] == "test":
            publish(pathlib.Path(sys.argv[2]), "Upload test", test=True)
            print("Tunnel test passed: Instagram fetched and processed the video. Nothing was published.")
        else:
            raise SystemExit(__doc__)
    except InstagramError as e:
        raise SystemExit(str(e))
