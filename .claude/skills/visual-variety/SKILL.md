---
name: visual-variety
description: Use whenever the pictures for a short in shorts-studio are chosen, changed or reviewed - writing or rewriting scripts, staging scenes, before showing scripts to the owner, before a build - so that no visual is generic or reused. Gives the test for a generic picture, the limits the checker enforces, how to build a new computed scene, and how to look at the result.
---

# Visual variety

The owner's rule (2026-12-23): the visuals must not be generic or reused. On 12-22 and 12-23 seven of eight shorts opened on
the same `sort` animation or another worn one, and most lines used steps, bars, a network diagram or a list. The standard is 2026-12-21
Lyria 4 (8.5/10): almost every line has its own computed animation showing that line's idea happening, with just enough text.

## 1. For every line, before choosing a scene

Write one sentence: **"The viewer sees ___ change into ___."** The things named must come from the line itself (a receipt, a
robot in a maze, a hidden instruction), not from a diagram kit (boxes, arrows, layers).

Then the **swap test**: could this picture sit under a line of a different short with only its labels changed? If yes, it is generic.
A network diagram for "agents share work", bars for "it improved", a two-column list for "unlike X" all fail.

## 2. Limits (checked by code)

`python tools/visuals.py check <date>` reports, for each line:
- the same picture twice in one short (same scene type and mode);
- more than one stock picture in a short (title, statement, steps, compare, bars, network, matrix, tokens, code, a plain function plot);
- two text screens in a row;
- an opener type that opened any short in the last 14 days or another short the same day;
- a picture already in 2 or more shorts in the last 7 days.

Aim for "ok". A reported picture may stay only when it is the concept's own plot, or when the repeat itself explains something
(owner, 2026-12-22); say which and why when showing the scripts.

**Hero object:** the same thing coming back is wanted, the same picture is not. Give each return a new view that adds something:
the maze robot wanders (`wander`), collects rewards (`tries`), builds a policy (`policy`), finds a shorter route (`explore`), and
runs the learned route (`learned`).

## 3. When no scene fits, build one

Do this rather than bending a worn scene. `src/scenes3.tsx` (newest) and `src/scenes2.tsx` hold the scenes made for one idea each; add to `scenes3.tsx`.
1. Compute the picture from the idea (run the real algorithm where there is one: Q-learning, rule matching, a fit), with `rand(seed)`.
   Numbers on screen come from that run, never typed in.
2. Give it stages, so something changes about every 3 seconds, timed as shares of `dur` (lines last 4 to 11 s).
3. Text at least 30 px, few words, all of it from the scene's settings so another short can use it with its own words.
4. Register it: the `Scene3` type and `VIEWS3` in `src/scenes3.tsx`; its settings in `SCENES3` and one plain description in `scene_text`, both
   in `tools/pipeline.py` (the scripts file and the final video check read that description); one catalog
   line in `prompts/research.md` under "Scenes you can use" (the morning writers choose from that list). Run `npx tsc --noEmit -p .`.
5. Read the source before drawing how a product behaves, and leave out what it does not say. Honesty as always: made-up numbers and examples say so in the kicker or caption; no invented detail about how a product works. Never label a picture "Illustration", in a kicker or a caption (owner, 2026-12-23): viewers can see that it is one. Made-up numbers, quotes and examples still say so. The opening picture gets only a short pause after its voice (0.5 s, `opening_hold_seconds` in config.json; owner, 2026-12-24: 2 s was too long). Only when an opening picture has a lot to take in, give that one short its own `opening_hold_seconds` in the plan. Its last frame must look finished.

## 4. Look at it

`python tools/visuals.py sheet <date> [numbers]` renders three moments of every line into `build/sheets/<date>-<n>.png`. Open each
sheet and check: overlapping or cut-off text, empty or motionless frames, a picture that disagrees with the voice, a definition card
repeating the screen, and whether two lines look alike from arm's length. Fix and render again. Never show scripts on settings alone.

## The 8:00 run

It is headless and cannot load skills or build scenes. It gets the list of worn pictures through `{{VISUALS_RECENT}}` in
`prompts/research.md` and `prompts/stage.md`, a staged short with problems is sent back once, and whatever is left is listed under
"Visuals to improve before building" in the day's scripts file. In the next session, clear that list with steps 1 to 4 before
asking the owner to review.
