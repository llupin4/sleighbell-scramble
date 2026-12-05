# Pi kickoff · Three.js extension

Use this file as the prompt for a fresh Pi session on `feature/threejs-pond-bend`. The starting implementation is Midnight Arcade at `a9bd26c9d99e62a0233563c66f04b89177e2f1ac`. Record the actual branch HEAD at kickoff as well. For the measured run, start the server timing log and wall clock before submitting the block below.

> Build the Moonlit Pond Bend milestone on this branch. Read docs/THREEJS_VISUAL_DESIGN.md and AGENTS.md. Inspect the working chase camera, track projection, sprite renderer and existing tests. Use the new brief as the authority for presentation. Keep the established race rules and controls.
>
> First capture a reproducible baseline pond approach. Then make one playable Three.js corner with actual road and bank geometry, an illustrated Santa, an illustrated Juniper, three collectible peppermints and the inside boost strip. Play it through normal controls. Record when both routes first work and what you had to fix.
>
> Prove the same corner in simultaneous split-screen before expanding the art set. On one screen Juniper is a distant rival. On the other Juniper is the driver. Check sprite direction, ground contact and look-ahead in both views. Then integrate the remaining course, roster, effects and HUD into ordinary solo and couch races. Complete the acceptance route in the design brief and fix regressions.
>
> Run the tests and build. Save comparison evidence, give the launch command, and commit your implementation on the feature branch. Report measured outcomes and any manual checks still open. Keep the original and Midnight Arcade reports in the README and append a Three.js extension report.

## Run report

Use the same timing boundaries as the first two runs: kickoff submission through tested handoff, including tools, retries and playtests. Compare this extension with Midnight Arcade for the incremental rendering cost and with greenfield for project context. Record any changed model, harness, hardware, cache, context limit, asset inputs or operator assistance.

| Field | Capture |
|---|---|
| Reproduction | Starting and ending SHAs, exact prompt, Pi/model/quant/server configuration |
| Delivery | End-to-end wall time, time to first playable pond pass, manual interventions, test/build results |
| Decode | Completed request count, median per-request tok/s, peak with output length and context, observed rate near 97K if reached |
| Prefill | Actually evaluated prompt tokens, duration and rate for representative large batches and fastest large batch; cache-hit follow-ups separately |
| Player experience | Matched pond captures, split-screen pass, baseline and Three.js frame-time median/p95 in solo and two-player |

Use server logs for inference measurements. If the Pi sandbox cannot access them, finish the implementation and leave those fields open for operator-supplied values. Label headless, browser-driven and unverified checks accurately.
