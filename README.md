# shorts-studio

An automated pipeline that takes educational short videos from research to posted: it researches topics, writes scripts, fact-checks them, voices and renders the video in code, and posts to YouTube Shorts and Instagram Reels on a schedule. A person approves every script and every finished video before anything is built or uploaded.

The channel teaches data science, statistics, computer science, cloud, AI and machine learning to viewers with no technical background.

## How a day runs

| Step | What happens | Where |
|---|---|---|
| Research | A Claude agent (web search only) finds new AI tools, picks concepts from a topic backlog, gathers sourced facts and drafts each script with scenes | `tools/pipeline.py`, `prompts/research.md` |
| Script writing | Tool shorts keep Claude's researched script. Concept shorts are rewritten by Gemini, called through the Antigravity CLI, from Claude's checked facts and outline | `tools/gemini.py`, `prompts/gemini_*.md`, `prompts/stage.md` |
| Fact check | A second, separate agent checks every statement and source. Failures go back to the writer (for a Gemini script, to the same Gemini conversation) for up to 4 rounds | `prompts/factcheck.md` |
| Review | The owner reads the scripts in one markdown file, edits or comments, and approves. Edited scripts are fact-checked again | `tools/owner_notes.py` |
| Voice | Each sentence is voiced, listened back to and retaken if it does not match the script (ElevenLabs, with a local Chatterbox fallback) | `scripts/voice_eleven.py`, `scripts/voice.py` |
| Render | The video is rendered with Remotion, with a sound bed generated in code | `src/`, `scripts/soundbed.py` |
| Transcript check | The finished video is transcribed and a third agent compares what is said with the script | `scripts/transcribe.py`, `prompts/finalcheck.md` |
| Post | Cleared shorts wait in a carry-over queue and go out at four set times a day, to YouTube and then Instagram | `tools/youtube.py`, `tools/instagram.py` |
| Analytics | Weekly numbers for each posted short, compared by hook type, and a scan of similar creators' outlier videos | `tools/content_stats.py`, `tools/competitor_stats.py`, `.claude/agents/` |

## Which tool does which job, and why

Every model, CLI and service the pipeline calls, with the reason it was picked. "Owner" is the person who runs the channel.

| Job | Tool called | How it is called | Why this one |
|---|---|---|---|
| Research, fact check, transcript review, analysis of saved reels | Claude, through the Claude Code CLI | Headless `claude -p`, restricted to web search and web fetch, no session kept (`run_agent` in `tools/pipeline.py`). Model set by `agent_model` in `config.json` (`claude-opus-5-5`) | The agents need to search and cite sources but must not touch files or run commands. The model was set by the owner on 2026-12-18 |
| Scripts for tool shorts | Claude (the research agent's own script) | Same call as above | Owner, 2026-12-23: Gemini writes concept shorts only; tool shorts keep the researched script |
| Scripts for concept shorts | Gemini, through the **Antigravity CLI** (`agy`) | Headless `agy -p --output-format json --model <gemini_model>` in an empty folder; later turns pass `--conversation` (`tools/gemini.py`). On by `"script_writer": "gemini"` | Owner, 2026-12-20: Gemini's explanations for a non-technical viewer were clearer. The CLI runs on the owner's Google AI Ultra plan, so there is no paid API key. Keeping one conversation means a fact-check failure is sent back to the conversation that wrote the script. If the call fails, the research draft is kept so the day is not lost |
| Staging a Gemini script into scenes | Claude | `prompts/stage.md` | Gemini writes the words; the scenes must come from the fixed list the renderer supports |
| Narration | ElevenLabs API (`eleven_multilingual_v2`) | HTTPS, one sentence at a time with the sentences around it as context (`scripts/voice_eleven.py`) | Owner switched from the local clone on 2026-12-18; settings changed 2026-12-22 after a viewer called the voice monotone |
| Narration fallback and script previews by ear | Chatterbox voice clone, on the laptop | `scripts/voice.py`, `scripts/preview_voice.py` | Free and offline. Used if ElevenLabs fails, and for `listen` previews so they cost no credits |
| Listening back to each take, and the final transcript | faster-whisper `small.en`, on CPU | `scripts/transcribe.py` and inside both voice scripts | A voice model sometimes drops or repeats a phrase; a local speech model catches it at no cost |
| Video render and scene stills | Remotion (React), headless Chrome | `npx remotion render`, `tools/stills.mjs`, `tools/sheet.mjs` | Video as code: scenes are components and simulations are seeded, so a rebuild gives the same picture |
| Screenshots of source pages | Headless Chrome | `capture` in `tools/pipeline.py` | Shows the real page a tool short is about |
| Music | None called: synthesised in code | `scripts/soundbed.py` | Owner, 2026-12-19: royalty free by construction, no Content ID claims |
| Loudness, silence detection, audio conversion | ffmpeg and ffprobe | subprocess | Every short is levelled to the same loudness (`loudness_lufs`) |
| Posting to YouTube | YouTube Data API v3, OAuth | `tools/youtube.py`, standard library only | Official upload route |
| Posting to Instagram | Instagram Graph API, with a Cloudflare quick tunnel (`cloudflared`) | `tools/instagram.py` | Since 2026-12-25 Instagram fetches the file from a temporary address, because a direct upload timed out on longer videos. Direct upload is the fallback if the tunnel does not open |
| Our own numbers | YouTube Analytics API | `tools/content_stats.py` | Watch time per short, compared by hook type |
| Similar creators' outlier videos | YouTube Data API v3 | `tools/competitor_stats.py` | Public figures only |
| Audio of saved reels | yt-dlp | `tools/reels.py` | Only when a reel has no captions; audio only, deleted after it is transcribed |
| Weekly analysis | Two Claude Code subagents | `.claude/agents/` | Run on request inside Claude Code; they propose changes and the owner decides |
| Scheduling | Windows Task Scheduler | `tools/install_tasks.ps1` | The pipeline runs on one laptop |

## Design choices

- **Human approval gates.** Nothing is voiced or rendered before its script is approved, and nothing is uploaded before the finished video is cleared.
- **Agents are sandboxed.** The writer, checker and reviewer agents can search and read the web and nothing else. Their output is validated against a fixed list of scene types before it is used.
- **Plain-language rule.** A script with unexplained jargon cannot pass the checker, and a script without on-screen definitions is refused by the pipeline (`prompts/audience.md`).
- **Deterministic visuals.** Computed scenes (gradient descent, k-means, a Galton board, line fitting, a classifier boundary, confidence intervals, word embeddings) are small seeded simulations, so a rebuild gives the same picture (`src/sims.tsx`).
- **Royalty-free audio by construction.** The music under each short is synthesised in code at build time.
- **Failure isolation.** An Instagram failure never blocks YouTube; it is retried at later posting times.

## Layout

```
tools/      pipeline, posting, analytics, Windows scheduled tasks
scripts/    voice, sound bed, transcription
src/        Remotion composition, scenes, simulations, themes
prompts/    instructions for the writer, checker and reviewer agents
docs/       WORKFLOW.md (the full operating notes) and STRATEGY.md (the analytics loop)
```

## Setup

This repository is the code only. It was built to run on one Windows laptop, so expect to adjust paths.

1. Install the command-line tools the pipeline calls: the Claude Code CLI (`claude`), the Antigravity CLI (`agy`, signed in to a Google account with Gemini access; only needed with `"script_writer": "gemini"`), ffmpeg, Chrome, and `cloudflared` for Instagram. yt-dlp is only needed for `tools/reels.py`.
2. `npm install` (Remotion and React).
3. Copy `config.example.json` to `config.json` and set the paths for your machine.
4. Create a `.secrets/` folder with your own credentials: `youtube_client.json`, `ig_token.txt`, `ig_user_id.txt`, `elevenlabs_key.txt`, `elevenlabs_voice_id.txt`. These are never committed.
5. Add a `topics.json` backlog and a voice reference clip if you use the local voice clone. The voice steps need a Python environment with Chatterbox and faster-whisper (`voice_python` in `config.json`).
6. `python tools\youtube.py auth`, then `python tools\pipeline.py status`.

Commands and the full set of rules are in [`docs/WORKFLOW.md`](docs/WORKFLOW.md).

## Not included

Credentials, the voice reference, the topic backlog, generated videos and audio, logs and analytics data are kept out of the repository.
