"""Upload a short to the personal YouTube channel through Google's YouTube Data API. Standard library only.

    python tools/youtube.py auth      # one time: opens the browser; sign in and pick your PERSONAL channel
    python tools/youtube.py whoami    # shows which channel the saved sign-in belongs to

Needs .secrets/youtube_client.json (an OAuth "Desktop app" client file from Google Cloud). The sign-in is kept
in .secrets/youtube_token.json, separate from a sibling project's sign-in. Neither is ever printed.
pipeline.py calls upload() for each short.
"""
import http.server
import json
import pathlib
import secrets
import sys
import urllib.error
import urllib.parse
import urllib.request
import webbrowser

ROOT = pathlib.Path(__file__).resolve().parent.parent
CLIENT = ROOT / ".secrets" / "youtube_client.json"
TOKEN = ROOT / ".secrets" / "youtube_token.json"
SCOPES = "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly"
PORT = 8766


class YouTubeError(Exception):
    pass


def _http(method, url, data=None, headers=None, timeout=120):
    req = urllib.request.Request(url, data=data, headers=headers or {}, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read()


def _client():
    if not CLIENT.exists():
        raise YouTubeError(f"Missing {CLIENT}. Save the OAuth Desktop-app JSON from Google Cloud there.")
    data = json.loads(CLIENT.read_text(encoding="utf-8"))
    c = data.get("installed") or data.get("web")
    if not c:
        raise YouTubeError('youtube_client.json is not an OAuth client file (expected an "installed" block).')
    return c


def signed_in():
    return CLIENT.exists() and TOKEN.exists()


def _token_request(fields):
    c = _client()
    body = urllib.parse.urlencode({"client_id": c["client_id"], "client_secret": c["client_secret"], **fields}).encode()
    status, _, raw = _http("POST", c["token_uri"], body, {"Content-Type": "application/x-www-form-urlencoded"}, 60)
    tok = json.loads(raw or b"{}")
    return status, tok


def access_token():
    if not TOKEN.exists():
        raise YouTubeError("Not signed in to YouTube yet. Run: python tools/youtube.py auth")
    status, tok = _token_request({"grant_type": "refresh_token",
                                  "refresh_token": json.loads(TOKEN.read_text(encoding="utf-8"))["refresh_token"]})
    if status != 200:
        raise YouTubeError(f"YouTube sign-in no longer works ({tok.get('error_description') or tok.get('error')}). "
                           "Run: python tools/youtube.py auth")
    return tok["access_token"]


def whoami():
    status, _, raw = _http("GET", "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true",
                           headers={"Authorization": f"Bearer {access_token()}"}, timeout=60)
    items = json.loads(raw or b"{}").get("items") or []
    if status != 200 or not items:
        raise YouTubeError(f"No channel found for this sign-in ({status}).")
    ch = items[0]
    return f"{ch['snippet']['title']} ({ch['snippet'].get('customUrl', 'no handle')}), {ch['statistics'].get('videoCount', '?')} videos"


def auth():
    c = _client()
    state = secrets.token_urlsafe(16)
    redirect = f"http://localhost:{PORT}"
    url = "https://accounts.google.com/o/oauth2/v2/auth?" + urllib.parse.urlencode({
        "client_id": c["client_id"], "redirect_uri": redirect, "response_type": "code", "scope": SCOPES,
        "access_type": "offline", "prompt": "consent select_account", "state": state})
    got = {}

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            if "code" in q or "error" in q:
                got.update({k: v[0] for k, v in q.items()})
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(b"<h2>Done. You can close this tab.</h2>")

        def log_message(self, *a):
            pass

    srv = http.server.HTTPServer(("localhost", PORT), Handler)
    srv.timeout = 300
    print("Opening the browser. Sign in, pick your PERSONAL channel (not the sibling project), and allow access.")
    webbrowser.open(url)
    while not got:
        srv.handle_request()
        if not got:
            break
    srv.server_close()
    if got.get("error") or got.get("state") != state or "code" not in got:
        raise YouTubeError(f"Sign-in did not finish ({got.get('error') or 'no code received within 5 minutes'}).")
    status, tok = _token_request({"code": got["code"], "redirect_uri": redirect, "grant_type": "authorization_code"})
    if status != 200 or "refresh_token" not in tok:
        raise YouTubeError(f"Google did not return a lasting sign-in: {tok.get('error_description') or tok.get('error') or status}")
    TOKEN.write_text(json.dumps({"refresh_token": tok["refresh_token"]}), encoding="utf-8")
    print("Signed in and saved.")
    print("Channel:", whoami())


def upload(video: pathlib.Path, title: str, description: str, tags):
    """Uploads as public. Returns (url, privacy) or raises YouTubeError."""
    meta = {"snippet": {"title": title[:100], "description": description[:4900], "tags": tags[:15], "categoryId": "27"},
            "status": {"privacyStatus": "public", "selfDeclaredMadeForKids": False}}
    head = {"Authorization": f"Bearer {access_token()}"}
    size = video.stat().st_size
    status, headers, raw = _http(
        "POST", "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
        json.dumps(meta).encode(),
        {**head, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "video/mp4",
         "X-Upload-Content-Length": str(size)})
    location = headers.get("Location") or headers.get("location")
    if status != 200 or not location:
        raise YouTubeError(f"{status}: {raw[:300].decode('utf-8', 'replace')}")
    status, _, raw = _http("PUT", location, video.read_bytes(),
                           {**head, "Content-Type": "video/mp4", "Content-Length": str(size)}, timeout=900)
    if status not in (200, 201):
        raise YouTubeError(f"{status}: {raw[:300].decode('utf-8', 'replace')}")
    body = json.loads(raw)
    return f"https://youtube.com/shorts/{body['id']}", (body.get("status") or {}).get("privacyStatus", "?")


if __name__ == "__main__":
    try:
        if sys.argv[1:] == ["auth"]:
            auth()
        elif sys.argv[1:] == ["whoami"]:
            print("Channel:", whoami())
        else:
            raise SystemExit(__doc__)
    except YouTubeError as e:
        raise SystemExit(str(e))
