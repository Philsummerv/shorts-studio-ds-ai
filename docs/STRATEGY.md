# Content improvement strategy

Set up 2026-12-20, modeled on a sibling project's weekly analytics (`workflows\12-weekly-content-analytics.md` there).
Goal: find out which hooks, payoffs, topics and lengths keep viewers watching, borrow what works for similar
creators, and test one change at a time. The agents only propose; the owner approves every change, script and video.

## The loop

| When | What | Who | Writes |
|---|---|---|---|
| Every morning 8:00 | Gemini writes each script using the **hook playbook** and this week's **experiment**, and gives 2 other hooks and 1 other payoff | pipeline (`gemini_write`) | the day's `content\<date>\scripts-<date>.md` shows the hook type, payoff type, experiment and the alternatives |
| You, when reviewing | Keep the hook, or paste one of the alternatives into line 1 of the script file; say sync or approve | owner | the edit is fact-checked again |
| Sunday 11:00 | Numbers for every posted short (YouTube views, watch time, view %, subscribers; Instagram views, reach, watch time, shares, saves) | `tools\content_stats.py` | `insights\content_stats.csv`, `insights\history\` |
| Every 2nd Sunday | Similar creators' recent videos, each scored against its own channel's median (3x+ = outlier) | `tools\competitor_stats.py` | `insights\competitors\latest.csv`, outlier thumbnails |
| Every 2nd Sunday | **creator-researcher** agent studies the outliers' hooks and payoffs, searches for new similar creators | `.claude\agents\creator-researcher.md` | `insights\research\creators-<date>.md`, pattern library and *proposed* playbook changes in `insights\hooks.md` |
| Every Sunday | **content-analyst** agent compares our shorts (hook type vs watch time, etc.), judges running experiments, proposes 2-4 new ones | `.claude\agents\content-analyst.md` | `insights\brief.md`, `insights\experiments.md`, `insights\experiments_proposed.json`, `insights\weekly\` |
| You, Sunday or Monday | Read the brief; say which experiments and playbook changes to adopt | owner | Claude copies them to `insights\experiments_active.json` and the `## Playbook` in `insights\hooks.md` |

## Files

- `insights\hooks.md`: **Playbook** (the short list of approved hook and payoff rules Gemini follows every morning), **Pattern library** (every pattern found, with real examples), **Proposed playbook changes** (waiting for the owner).
- `insights\brief.md`: this week's findings and proposed experiments.
- `insights\experiments.md`: log of every experiment and its verdict (keep / drop / retest).
- `insights\experiments_active.json`: the experiments running now, `[{"id", "kind": "tool|academic|all", "slots": [1,3], "instruction"}]`. Each new short records its experiment id, or "control".
- `insights\competitors.json`: the similar creators tracked (edit freely).
- `insights\research\`: the researcher's reports.

## How a short is judged

- **First 3 seconds and average watch time** decide whether YouTube and Instagram show a short to more people, so avg_view_s and avg_view_pct come first.
- Instagram gives a new account's reels about 100-150 views from a test group whatever the content: judge Instagram by watch time, saves and shares, not views.
- Compare tool shorts with tool shorts and concept shorts with concept shorts, at the same age (about 2 days).
- Samples are small: one change at a time, at least 4 shorts per experiment before a verdict.

## By hand

- "run the content analyst" or "research similar creators" in Claude Code (from `shorts-studio`).
- Numbers only: `python tools\content_stats.py`. Similar creators now: `python tools\competitor_stats.py`.
- Turn the Sunday run off: `Disable-ScheduledTask -TaskName "Shorts weekly analytics"`.

## Baseline (2026-12-20, first 11 shorts, 0-2 days old)

- Instagram: 97-145 views a reel (the test pool), median watch **3.9 s** (about 10% of the short). 8 saves, 0 shares, 0 comments.
- YouTube: 13-14 s average watch (31-34%). Concept shorts got 52-121 views, tool shorts 6-15.
- Most viewers leave in the first 4 seconds on Instagram, so the hook is the first thing to improve.
- First brief: `insights\weekly\2026-12-20.md`. First research: `insights\research\creators-2026-12-20.md`.
