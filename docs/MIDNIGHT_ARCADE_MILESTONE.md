# Midnight Arcade · extension milestone

## Why run this experiment?

The first Pi session took a prompt and a design document through to a working six-sled browser game. The overhead camera delivered on the original brief: two players can see the whole circuit. Playing at that distance also makes the racers feel small. For the second session, bring the camera down behind the sled. Keep the midnight palette, the antlered rival and the pond-corner decision. Aim for art a coding model can draw convincingly with a few shapes.

The question for this run is whether the same local model can find and extend the right parts of its own finished code, produce a visibly different game, and preserve the behavior people already play. The two runs have different scope and inputs. Their durations describe the cost of each task; a ratio alone cannot establish which kind of development the model handles better.

| | Greenfield | Extension |
|---|---|---|
| Starting point | Original design, repo instructions and build prompt | Working game at `546d51db8d2b0ab5834fa971f4d887b476aeb564`, this milestone and its kickoff below |
| Deliverable | End-to-end top-down racer | Playable pseudo-3D presentation of that racer |
| Comparison target | [Pinned baseline source](https://github.com/llupin4/sleighbell-scramble/tree/546d51db8d2b0ab5834fa971f4d887b476aeb564) | Implementation tip of `feature/midnight-arcade` |
| Evidence | [Original run report](https://github.com/llupin4/sleighbell-scramble/blob/546d51db8d2b0ab5834fa971f4d887b476aeb564/README.md) | Add a second run report to this branch’s README at handoff |

## Art and camera brief

**The frame to build:** Santa is low in the frame, with a little snow visible behind his runners. Ahead, Juniper leans into a right-hand bend. Three red-and-white peppermints trace the longer outside edge. The inside boost strip flashes cyan against lavender snow. The pond is one flat teal shape. A dark clocktower with one amber face fixes the village on the horizon. Both lines should be visible before the player has to steer. [Midnight Bend concept reference](https://chatgpt.com/library?file_id=libfile_c98fc7327acc8191869fb3df03d96752&account_id=personal)

Start with a low-resolution Canvas 2D view, flat colors, and nearest-neighbor scaling. A hat and pom identify Santa, a forked pair of antlers identifies Juniper. Give the other four racers an equally clear silhouette. A short sideways skid and alternating snowbank patches can sell speed. Keep the look sparse enough to read in half a screen. The description above is sufficient if the concept image is unavailable locally.

## Implementation scope

1. Read the existing repo instructions, track, simulation and renderer. This milestone supersedes the fixed overhead camera requirement on this branch. Establish that the baseline builds and record a pond-approach frame.
2. Project the existing track edges onto the view as short road segments. Project racers, pickups and effects through the same camera, with distance scaling and far-to-near drawing. Use the existing world positions and pickup rules so the visible candy and its collection point coincide. Smooth the chase direction through drifting, a lap wrap and recovery.
3. Prove the pond corner with Santa and Juniper first. Then drive the rest of the circuit, render the full lineup, and connect the new view to the ordinary New Game flow. Solo gets one view. Two Players gets two simultaneous views of one simulation, each with its own readable place, laps, currency and item. Use the branch and pinned baseline for A/B comparison; a runtime renderer toggle is unnecessary.
4. Finish the race through results, rematch and Highscores. Keep existing saved scores readable. Record any changes to simulation or input and the observed reason each was needed.

## Acceptance route

- **Choice at speed.** From the first approach, drive a wide pass that collects three available peppermints, then a tight pass that activates the inside strip. Capture the same approach on both versions at the same viewport. Judge whether the rival, both routes and the turn direction are legible before steering.
- **Projection in motion.** Pass a rival, reach the finish seam, run onto an outer bank and recover. Look for snapped camera headings, scenery drawn over the sled, items appearing behind the player, or a visible pickup missed while driving through it.
- **Two humans.** Move the players apart; steer both independently, pause during a boost, resume and finish. Check both results, refresh Highscores and rematch. Check HUD legibility and console errors in split-screen.
- **Build and evidence.** Run the existing tests and production build. Report exact pass/fail counts, any regressions and which checks actually used browser input. For a rendering cost comparison, sample the same busy course section on both builds with the same browser, window size and racer count. Report median and p95 frame time in milliseconds, with solo and two-player results separately. Record unavailable checks explicitly.

## Measure the Pi run

**Before sending the kickoff**, start a fresh Pi session on the feature branch. Note the HEAD SHA including this brief, start time with timezone, Pi and server versions, GPU, model file, quant, context limit, launch flags, cache state and any image supplied. Keep the session transcript and timestamped llama-server timing output locally. Use the original model and serving setup where practical; record differences. Exclude other clients from the measurement window or filter by request ID. The previously published baseline covers only the fields below.

Start the wall clock at kickoff submission. Stop at Pi’s final implementation handoff after its build and testing. Include tool calls, retries and tests. Note interruption time, human corrections and follow-up prompts separately. Record the first playable pond pass as an intermediate timestamp if observed. Post-run log analysis and writing the final timing table can happen after the clock stops.

| Measurement | Greenfield · README | Extension · fill from this run |
|---|---:|---|
| Harness, model and runtime | Pi; unsloth/Qwen4-35B-A3B-GGUF, UD-Q4_K_XL, two shards; llama-server | Pending |
| End-to-end wall time | ~47 min | Pending |
| Median per-request decode | ~133 tok/s across 132 requests | Pending · include count |
| Peak decode | ~202 tok/s, ~1,100 output tokens at ~37K context | Pending · give output length and context |
| Decode near 97K context | ~73–80 tok/s | Pending · mark “context not reached” if applicable |
| Large-batch prefill | 15.8K / 33K / 35.4K tokens at ~3,281 / 5,751 / 4,268 tok/s | Pending · pair actual processed tokens with rate |
| Fastest reported large prefill | 32,973 tokens in 5.73 s, ~5,751 tok/s | Pending · include tokens and elapsed seconds |
| Cache-hit follow-ups | ~0.1–0.3 s | Pending · report separately |
| First playable pass, human follow-ups, test/build outcome | Timing/intervention breakdown unreported in baseline table | Pending |

Use one completed request per sample. Decode rate is generated tokens divided by eval seconds. Take the median of individual rates. Prefill rate uses prompt tokens actually evaluated divided by prompt-eval seconds. Keep cached follow-ups separate from large fresh evaluations. If available, record total generated tokens, evaluated prompt tokens, and summed inference time alongside wall time. Keep the raw figures for unusually fast samples. If a metric is missing, state why; leave estimates labeled. Pi may lack access to the server log. In that case it should finish the game, record its observed milestones and leave the server-derived cells open for the operator.

## Exact kickoff for Pi

> Implement the Midnight Arcade extension in this checkout. Read this milestone, AGENTS.md and the existing code first. Start from the working game on feature/midnight-arcade. Prove one pond bend with the sparse pseudo-3D chase camera, then integrate the full circuit, roster and two-player split-screen. Drive both pond lines through normal controls and complete the acceptance route you can run. Record the first playable milestone, retries, checks and any human follow-ups. Commit the implementation on this branch. In the branch README add an extension report alongside the original run with the measured values available at handoff, marking any unavailable evidence. Report the commit, launch command, comparison captures and remaining checks. Continue through implementation and verification.

For the final comparison, read the two run reports alongside the matched pond views. Judge the extension by three observable outcomes: can you identify the rider, choose either route in time, and still finish a two-player race with both scores saved?
