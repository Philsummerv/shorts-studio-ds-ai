# shorts-studio

An automated pipeline that takes educational short videos from research to posted: it researches topics, writes scripts, fact-checks them, voices and renders the video in code, and posts to YouTube Shorts and Instagram Reels on a schedule. A person approves every script and every finished video before anything is built or uploaded.

The channel teaches data science, statistics, computer science, cloud, AI and machine learning to viewers with no technical background.

## How a day runs

| Step | What happens | Where |
|---|---|---|
| Research | A writer agent (web search only) finds new AI tools, picks concepts from a topic backlog and writes scripts with scenes | `tools/pipeline.py`, `tools/gemini.py`, `prompts/research.md` |
| Fact check | A second, separate agent checks every statement and source. Failures go back to the writer for up to 4 rounds | `prompts/factcheck.md` |
| Review | The owner reads the scripts in one markdown file, edits or comments, and approves. Edited scripts are fact-checked again | `tools/owner_notes.py` |
| Voice | Each sentence is voiced, listened back to and retaken if it does not match the script (ElevenLabs, with a local Chatterbox fallback) | `scripts/voice_eleven.py`, `scripts/voice.py` |
| Render | The video is rendered with Remotion, with a sound bed generated in code | `src/`, `scripts/soundbed.py` |
| Transcript check | The finished video is transcribed and a third agent compares what is said with the script | `scripts/transcribe.py`, `prompts/finalcheck.md` |
| Post | Cleared shorts wait in a carry-over queue and go out at four set times a day, to YouTube and then Instagram | `tools/youtube.py`, `tools/instagram.py` |
| Analytics | Weekly numbers for each posted short, compared by hook type, and a scan of similar creators' outlier videos | `tools/content_stats.py`, `tools/competitor_stats.py`, `.claude/agents/` |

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

1. `npm install` (Remotion and React).
2. Copy `config.example.json` to `config.json` and set the paths for your machine.
3. Create a `.secrets/` folder with your own credentials: `youtube_client.json`, `ig_token.txt`, `ig_user_id.txt`, `elevenlabs_key.txt`, `elevenlabs_voice_id.txt`. These are never committed.
4. Add a `topics.json` backlog and a voice reference clip if you use the local voice clone.
5. `python tools\youtube.py auth`, then `python tools\pipeline.py status`.

Commands and the full set of rules are in [`docs/WORKFLOW.md`](docs/WORKFLOW.md).

## Not included

Credentials, the voice reference, the topic backlog, generated videos and audio, logs and analytics data are kept out of the repository.
