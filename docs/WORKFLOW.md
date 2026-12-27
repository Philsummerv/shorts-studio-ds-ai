# Daily educational shorts: from research to posted

Written 2026-12-17, widened 2026-12-18. Four shorts a day on the personal YouTube channel and, once connected, the same four as Reels on Instagram @psummerv.ds.ai: 2 new AI tools (what each is, how it works, and the data science idea it rests on: all three required) and 2 concepts from the whole range (data science, statistics, computer science, cloud, AI, machine learning). No separate business shorts (owner, 2026-12-18); the business code and topics remain but are not used. The channel is for teaching: understandable to most people, tied to business where that use is common. The channel also supports the owner's AI automation work for local businesses; the shorts teach and never pitch. Same pattern as the sibling project's daily reels, in its own folder so the two never share a queue or a sign-in.

## The day

| Time | What happens | Who |
|---|---|---|
| 8:00 am | Research: finds 2 new AI tools, picks 2 concepts from `topics.json`, writes 4 scripts with scenes | Writer agent (web search only) |
| right after | Fact check: a second, separate agent checks every statement and source. If it does not pass, the checker's problems go to the writer, the revised script and the writer's reply go back to the checker, and so on for up to 4 rounds (`fix_rounds` in `config.json`) until it passes | Checker agent (web search only) |
| after the fact check | The scripts are in `content\<date>\scripts-<date>.md`. The review page no longer opens (owner, 2026-12-24: they only use the .md files) | |
| when you are up | You read the 4 scripts, edit or comment in the .md file, and tell Claude in chat which ones to build | You |
| after approval | Each approved short is voiced (cloned voice) and rendered, about 10 to 15 minutes each | Laptop |
| after each build | Transcript check: the finished video is transcribed on the laptop and a third agent compares what is said with the script (repeated or missing words, spelled-out words, screen text that disagrees) | Reviewer agent |
| any time | You watch each finished video from its file path in `out\` and tell Claude in chat whether it is cleared | You |
| 10:00 am, 1:00, 4:00, 7:00 pm | The next short you have cleared goes out | Laptop |

## The posting queue (backlog)

Every approved, built short waits in one queue that carries over from day to day (decided 2026-12-18). At each posting time one short goes out: slots go tool, concept, tool, concept (shorts moved to the front by hand post in that order first), and within a kind the oldest build goes first. If the wanted kind is not waiting, the oldest waiting short fills the slot. At most 4 post per day; a 8:30 pm run catches up one missed slot.

- The 8 am research still runs every day; what you approve joins the back of the queue.
- A tool short more than 5 days old is dropped as stale. Concept and business shorts never go stale.
- `python tools\pipeline.py queue` shows the order. `python tools\pipeline.py front 2 3 2026-12-17` moves shorts to the front.
- Telling Claude to reject a short removes it from the queue at any time before it is uploaded.

## Rules the pipeline follows

- Nothing is voiced or rendered before you approve its script.
- A short that still has not passed after those rounds cannot be approved. It shows as "Blocked" with the checker's reasons; `python tools\pipeline.py fix <n> [date]` sends it round again.
- If you edit a script, the edited version is fact-checked again before it is built. If that fails it is held, not posted.
- A built short posts only after you have watched it and pressed **OK to post** (asked for 2026-12-18, after a voice fault got through). Nothing you have not cleared is ever uploaded. Rejecting works until the moment it is uploaded.
- While voicing, each sentence is listened back to and taken again (3 takes at most) if it does not match the script.
- A day with no approval adds nothing to the queue; whatever is already waiting still posts.
- A concept topic is marked used only when its short is actually posted.
- The agents can search and read the web and nothing else: no files, no commands. What they return is checked against a fixed list of scene types before it is used.
- **Hard rule (owner, 2026-12-18): every short must be understandable by everyone.** The rule is in `prompts\audience.md`; the writer follows it, the checker cannot pass a script with unexplained jargon, and a script without 1 to 3 on-screen definitions is refused by the pipeline. `python tools\pipeline.py plain 1 3` rewrites existing shorts under it.
- Every script is written for a viewer with no technical background (asked for 2026-12-18): what it means for an ordinary person comes first, and a term such as "diffusion model" gets a written definition card at the top of the screen (`define` on a line; the voice does not read it). The checker also checks the definitions.
- Business shorts state no invented clients, savings or prices; a number needs a source and the checker enforces it. They mention consent or privacy rules where they apply.
- Each short that posts to YouTube is then posted to Instagram as a Reel. An Instagram failure never blocks YouTube; it is retried at later posting times that day and the next, 6 tries in all. Instagram fetches the video through a temporary Cloudflare tunnel (`tools\instagram.py`, since 2026-12-25); if the tunnel does not open twice, the direct upload is used. Test without publishing: `python tools\instagram.py test out\<video>.mp4`.
- Only concepts come from the course folders. No assignment work appears on screen.

## What needs to be true on the laptop

- On, plugged in and open at 8:00 am and at the four posting times (the tasks wake it from sleep, not from shutdown).
- Signed in to the personal channel once: `python tools\youtube.py auth` (check with `python tools\youtube.py whoami`).
- Instagram: `.secrets\ig_token.txt` holds a token for @psummerv.ds.ai from the Meta app "reel-stats" (check with `python tools\instagram.py whoami`). Without it only YouTube posts.
- The voice step can run. It uses the sibling project's voice environment and model (paths in `config.json`).
- The Claude Code CLI (`claude`) is installed and signed in: the research, fact-check, transcript-review and reel agents run through it.
- The Antigravity CLI (`agy`, at `%LOCALAPPDATA%\agy\bin\agy.exe`) is installed and signed in to the owner's Google AI Ultra account: Gemini writes the concept scripts through it (`tools\gemini.py`; `"script_writer": "gemini"` and `"gemini_model"` in `config.json`). If it is missing or fails, the research draft is kept and the log says so.
- ffmpeg, Chrome and `cloudflared` are installed (loudness and audio, rendering and page screenshots, the Instagram tunnel).

## Where things are

| What | Where |
|---|---|
| Today's plan (scripts, fact checks, status) | `days\<date>\plan.json` |
| Topic backlog for concept and business shorts | `topics.json` (edit freely) |
| Settings: posting times, look, word limits, closing line | `config.json` |
| Writer and checker instructions | `prompts\research.md`, `prompts\factcheck.md` |
| Finished videos | `out\` |
| Logs | `log\pipeline.log`, `log\build.log`, `log\morning_task.log`, `log\post_task.log` |
| The look (blueprint, picked 2026-12-17; chalk and paper also exist) | `src\themes.ts`; `"theme"` in `config.json` |
| Writing voice guide (from the owner's own presentation script and final projects) | `prompts\voice.md` |
| Voice reference | `voice-ref\voice-ref.wav` (the 2026-12-16 plain clone take, no accent) |

## Commands (run from `shorts-studio\`)

```
python tools\pipeline.py status
python tools\pipeline.py morning            (add --force to redo today's research)
python tools\pipeline.py serve --open       (or double-click tools\review.cmd)
python tools\pipeline.py approve all        (or: approve 1 3)
python tools\pipeline.py reject 2 "reason"
python tools\pipeline.py factcheck 2
python tools\pipeline.py release 5 6        (OK to post, same as the button)
python tools\pipeline.py finalcheck 2       (run the transcript check again)
python tools\pipeline.py revoice 2 l5 l6    (say those lines again and re-render)
python tools\pipeline.py post-due --dry-run
powershell -ExecutionPolicy Bypass -File tools\install_tasks.ps1          (turn the schedule on)
powershell -ExecutionPolicy Bypass -File tools\install_tasks.ps1 -Remove  (turn it off)
```

## Not built yet

- Running a new tool on this laptop to film its real output. For now a tool short can show a screenshot of the maker's own page, and the review page notes when a tool could be run for real.
- Chemistry, physics, biology and wider math topics (add them to `topics.json` and widen `prompts\research.md`).
- Higgsfield inserts.
- A closing line or link for the automation service (the owner chose to keep the plain follow line for now).

## Saved reels (added 2026-12-18)

Reels the owner wants looked at (a Claude skill or plugin, an AI tool, a posting tactic) go into `inbox\reels.txt`, one link per line, or with `python tools\reels.py add <link>`. The 8 am task runs `python tools\reels.py run` after the research:

- It reads the post's caption and uses the video's own captions if there are any. Only when there are none does it download the audio alone to `inbox\audio`, write down what is said with the speech model on this laptop, and delete the download.
- An agent that can only search and read the web then finds each tool's own page, says who makes it and whether the reel is an advert, an affiliate pitch or a "comment a word" lead capture, reads the code of any skill or plugin that is public, and gives a verdict: APPLY, CONSIDER or SKIP (`prompts\reel.md`).
- Notes go to `inbox\notes\<date>.md`. Nothing is installed or changed by this step; the owner decides what is applied.
- The downloader (yt-dlp) lives in `.venv-tools`. It runs without the owner's Instagram sign-in, so it only opens public reels, and it cannot read the saved collection in the Instagram app: links have to reach `inbox\reels.txt`.

## ElevenLabs voice (switched on 2026-12-18 by the owner)

`scripts\voice_eleven.py` narrates with the owner's ElevenLabs voice instead of Chatterbox. It needs `.secrets\elevenlabs_key.txt` and `.secrets\elevenlabs_voice_id.txt`. `python scripts\voice_eleven.py --check` shows the plan and credits left; `--sample build\<id>.short.json` (run with the voice Python) writes one file to `out\voice-test\` for comparison and changes nothing else. `"voice_engine": "elevenlabs"` in `config.json` makes every build use it; if ElevenLabs fails (no credits, no network) the build falls back to the Chatterbox clone on this laptop and the log says so. Remove the line to go back to Chatterbox only. Model and settings: `"elevenlabs": {"model": ..., "stability": ..., "similarity_boost": ..., "speed": ...}` in `config.json`.

## Trial reels (added 2026-12-18, off)

`"ig_trial_slots"` in `config.json` lists the posting times whose Reel is sent as a trial reel (shown to non-followers first, kept off the grid), for example `["15:00"]`; empty means off. `"ig_trial_graduation"` is `SS_PERFORMANCE` (Instagram shares it with followers itself if it does well) or `MANUAL`. If Instagram refuses the trial request, the Reel is posted normally and the log says so. Untested: Meta documents the setting for the ordinary upload, not for the direct upload this pipeline uses, and the account's eligibility is unknown.
- `"agent_model"` in `config.json` sets which Claude model the pipeline agents (writer, fact checker, transcript reviewer, reel analyst) run on; set to `claude-opus-5-5` on 2026-12-18 at the owner's request. Remove the line to use the account default.

## Computed visuals and the sound bed (added 2026-12-19)

The owner asked for visuals and a viewing experience at the level of the best science and maths animation accounts, and for a quiet house sound bed under every short.

- **Computed scenes** (`src\sims.tsx`): `descent` (balls rolling down an error landscape), `kmeans`, `galton` (bell curve from bouncing balls), `fit` (a line fitting itself), `boundary` (a classifier learning its border), `intervals` (confidence intervals catching the true value), `embed` (related words gathering) and `scale` (the one clear scale: a zoom through powers of ten or a grid of dots with one lit). Each is a small seeded simulation, so a rebuild gives the same picture. The writer is told to use at least one per short where it honestly fits, and a `scale` scene when the topic has one striking, sourced number (`prompts\research.md`). The pipeline checks their settings (`clean_sim` in `tools\pipeline.py`).
- **Look:** the background grid drifts, light moves behind it, faint dust floats up, the grid brightens slightly on each kick drum, and scenes fade and sharpen in and out instead of cutting. Curves, bars and network nodes glow; the network scene shows signals travelling forward.
- **Sound bed** (`scripts\soundbed.py`): original music made in code for each short at build time (`public\music\<id>.wav`), so it is royalty free by construction and cannot get a copyright claim. Deep tropical house most of the time, sometimes deep house or dub techno; the same short always gets the same track. Levels are in `config.json` `"music"`: `speech_volume` under the voice and `gap_volume` in the pauses. `"enabled": false` turns it off; a short's own `"music_style"` (`tropical`, `deephouse`, `dubtechno`, `none`) overrides the style.
- Preview of every computed scene: `out\previews\computed-visuals-demo.mp4` (made from `build\demo.props.json`).

## The owner's comments in the scripts files (added 2026-12-24)

Two notes the owner wrote on "On screen" lines were missed on 2026-12-23, because only brackets inside a **Voice:** line were read. Now every sync compares the owner's file with the copy Claude last wrote or read (`content\<date>\.seen.md`). The spoken line, title, description, definition and scene settings are read as edits; any other added, changed or removed text is a comment, wherever it is (`tools\owner_notes.py`).

- Comments are kept in `insights\owner_open_comments.json` and listed under each short in the scripts file, with what was done.
- A short with an open comment cannot be approved or built (`approve` and `cmd_build` both refuse).
- `python tools\pipeline.py comments [date]` syncs and lists them. `python tools\pipeline.py comments done <id> what was done` answers one. Answer one only after doing it, or after the owner has said to leave it.
- `python tools\test_owner_notes.py` puts a comment at every place in the two newest scripts files, in six writing styles, and fails if one is missed. Run it after any change to the layout of the scripts file (`doc_section`), `doc_parse` or `owner_notes.py`.
- Known limit: words without brackets added to a spoken line, title, description or definition are read as new wording. Show the owner every such edit before building.

## Audio preview of the scripts (owner, 2026-12-25)

`python tools\pipeline.py listen [date] [numbers]` makes one MP3 per short in `content\<date>\audio\`, voiced with the free Chatterbox clone, so the owner can review scripts by ear. It reads the scripts file first, so edits count and bracketed notes are not spoken. A soft tone separates the lines (`--numbers` says "Line two" instead). About 30 minutes per short on this laptop the first time; sentences are kept, so after an edit only changed sentences are voiced again. Edits are still made in the .md file.
