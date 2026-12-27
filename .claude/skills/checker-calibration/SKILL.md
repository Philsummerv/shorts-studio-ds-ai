---
name: checker-calibration
description: Use whenever the owner of shorts-studio decides on the fact checker's suggestions (takes, rejects or rewords a checker point, or overrides a fix verdict), and in the weekly review. Records the final decision and updates the rulings the checker reads, so it stops repeating suggestions the owner turns down.
---

# Checker calibration

The fact checker (`prompts/factcheck.md`, run by `factcheck()` in `tools/pipeline.py`) runs headless and cannot load
skills. It learns from one place: the `## Rulings` section of `insights/checker_calibration.md`, which is pasted into
its prompt on every run. This skill keeps that section in line with what the owner actually puts out.

## When the owner decides on checker points (in chat or by editing the script file)

1. **Show first, apply second.** Before applying any checker change to an owner-edited script, list each proposed change
   with the checker's reason and your own view, and wait for the owner's choice per line.
2. **Apply exactly what the owner chose** (their wording, the checker's, or yours). Record the decision on the short:
   `factcheck.owner_decision` (one or two sentences) and, if the owner accepts the remaining points, verdict `pass`.
3. **Log every point** as one row in `insights/checker_decisions.jsonl`:
   `{"date", "short", "kind", "line_id", "problem", "correction" (the checker's), "final" (what went out),
   "outcome": "taken" | "not taken" | "changed", "owner_note", "source": "owner in chat <date>"}`.
   The build also writes rows automatically (`record_checker_outcomes`), comparing each open point with the built line;
   don't duplicate a row the build will write, but do log decisions the build can't see (points settled in chat before
   the checker reran, points the owner said were wrong).
4. **Update the rulings.** For each "not taken" or "changed" point ask: would the checker raise this again on another
   short? If yes, add or amend a ruling in `## Rulings`: say in the checker's terms what to flag or not flag, and give
   the example and date. Also add a ruling when the owner *confirms* a kind of point the checker should keep raising.
   Merge with an existing ruling rather than adding a near-duplicate; keep the section under 5000 characters.
5. **Never weaken correctness.** A ruling may stop taste, wording or source-word points; it must never tell the checker to
   let a false or unsupported statement through. If the owner keeps a line the checker showed to be false, say so to the
   owner instead of writing a ruling.
6. If a ruling changes how scripts should be *written* (not only checked), also update the Playbook in `insights/hooks.md`
   and tell the owner.

## Weekly (with the content-analyst brief)

Read the week's rows in `insights/checker_decisions.jsonl`. Count taken / not taken / changed by kind of point. A kind of
point that is mostly not taken needs a ruling; one that is always taken is working. Report the counts and any new rulings
to the owner in a few lines.
