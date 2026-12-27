"""Gemini, through the Antigravity CLI (agy), signed in with the owner's Google AI Ultra account.

The owner found Gemini's explanations clearer than ours (2026-12-20) and asked that every script be written by Gemini the way
they had been doing it by hand: first "how would you explain this to someone without a technical background?", then "turn it into
a script for a short". Runs draw on the Ultra plan's Gemini quota, not a paid API key.

Each run is a headless `agy -p` call in an empty folder; later turns continue the same conversation with --conversation, so the
revision after a fact check is asked of the same Gemini conversation that wrote the script.
"""
import json
import os
import subprocess
from pathlib import Path

AGY = Path(os.environ.get("LOCALAPPDATA", "")) / "agy" / "bin" / "agy.exe"
WORK = Path(__file__).resolve().parent.parent / "build" / "gemini"


class GeminiError(RuntimeError):
    pass


def ask(prompt, model, conversation=None, timeout=900):
    """One turn. Returns (reply text, conversation id)."""
    if not AGY.exists():
        raise GeminiError(f"Antigravity CLI not found at {AGY}")
    WORK.mkdir(parents=True, exist_ok=True)
    cmd = [str(AGY), "-p", prompt, "--output-format", "json", "--model", model, "--print-timeout", f"{timeout // 60}m"]
    if conversation:
        cmd += ["--conversation", conversation]
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout + 60, cwd=str(WORK))
    out = r.stdout.strip()
    try:
        data = json.loads(out[out.find("{"):])
    except ValueError:
        raise GeminiError(f"agy exited {r.returncode}: {(r.stderr or out)[-400:]}")
    if data.get("status") != "SUCCESS" or not data.get("response"):
        raise GeminiError(f"agy status {data.get('status')}: {str(data.get('error') or r.stderr)[-400:]}")
    return data["response"], data.get("conversation_id") or conversation


def chat(prompts, model, conversation=None):
    """Several turns in one conversation. Returns (list of replies, conversation id)."""
    replies = []
    for p in prompts:
        text, conversation = ask(p, model, conversation)
        replies.append(text)
    return replies, conversation
