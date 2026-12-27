---
name: concept-check
description: Use whenever a concept (academic) short is planned, written, renamed, rejected or posted in shorts-studio, when a tool short's data science idea is chosen, and before suggesting any new concept topic. Keeps the concept log so no concept gets two shorts, and keeps tool shorts linked to the short that explains their idea.
---

# Concept check

The owner's rule (2026-12-21): every day is two pairs. Each new tool short has a concept short that explains HOW the
idea the tool uses works; the tool short only says WHAT it is and points to the concept short. Posting order:
concept 1, tool 1, concept 2, tool 2. No concept ever gets a second short.

## The log

`insights/concepts.json` lists every concept that has its own short: `concept`, `aliases` (other names for the same idea),
`short` (id), `date`, `status` (planned | posted | dropped) and `url` (filled in when posted).

The morning writer (`prompts/research.md`, run headless by `cmd_morning`) cannot load skills. It sees the log through
`{{CONCEPTS}}`, and the code refuses a reply whose concept is already logged (`concept_find`, matching names and aliases).
`cmd_morning` adds each new concept short as `planned`, `cmd_post_due` fills in the URL, `reject()` marks it `dropped`.

## Choosing the concept for a tool (what the writer does, and what you check)

1. List the 1-3 ideas the tool really uses, from its creators' page or paper, most central first (`concepts`).
2. If the most central one (`concept_link`) has no short: the paired concept short teaches it (`concept_new` = it).
3. If it already has a short: the tool short links that earlier short ("One of our earlier videos explains how X
   works."; owner, 2026-12-25: always "our ... video"), and `concept_new` is the next idea from the tool that has no short.
4. If no idea from the tool is left: `concept_new` is empty and the concept short comes from the topic list (`topics.json`).
5. The two tools of a day never share a `concept_new`.
6. Same idea, other name, counts as a repeat: check meaning, not only spelling (quantization = rounding weights to lower
   precision; hash table = dictionary lookup; SGD = gradient descent). When you find a new synonym, add it to that
   entry's `aliases` so the code catches it next time.

## When you touch shorts by hand

- A concept short renamed or rewritten to teach a different idea: update its `concept` in the log.
- A concept short rejected or replaced: set its entry to `dropped` (the code does this on reject).
- A concept short made outside the morning run: add its entry.
- Before suggesting a concept topic to the owner, check the log.

## Linking (the owner: "the clickable related videos link is very important")

The YouTube API cannot set a Short's related video (checked 2026-12-21). After a tool short posts, `related_todo` adds a
line to `related-videos-to-set.md` with the tool short and the concept short to link. The owner gave a standing OK (2026-12-21) to set them
through Chrome (Claude in Chrome): in each session, open YouTube Studio, set each open line's related video, check it
saved, and tick the line. Change nothing else in Studio. If Chrome or the sign-in is not available, remind the owner. The YouTube description gets
"How X works: <url>" automatically and the Instagram caption points to the reel before it.

## Blocked tools

If a tool short is blocked or held, its concept short does not post either (`pair_ok`); it waits until the tool is cleared.
A tool short never posts before its concept short.
