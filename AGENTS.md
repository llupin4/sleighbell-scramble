# Working on Sleighbell Scramble
Read docs/GAME_DESIGN.md for controls, race rules and release scope. Inspect the tree and existing scripts first. Preserve the user’s changes. For an empty repo use TypeScript, Vite, Canvas 2D for racing and HTML for menus. Provide dev, test and build commands. Bundle assets locally and support static hosting under a subdirectory.

## Workflow
- One local branch per TODO item or feature; squash-merge into local `main` and delete the branch. Notify when done, or ask when a spec is unclear. Push only when asked.
- Read the exact TODO wording before coding and review the codebase first. A wrong-spec first attempt is cheaper to revert than to patch.
- Tick the TODO box in `docs/TODO.md` as its own follow-up commit after the merge.

## Implementation
- Clean retro menus: uppercase chunky buttons, hard offset shadows, rem-scaled type. The CRT scanline overlay was rejected as distracting; do not reintroduce it.
- Scale all UI with the window, HUD canvas and DOM menus alike. Dialogs must not scroll at 960x540; measure scrollHeight against clientHeight in a headless capture.
- Derive UI copy from constants (SCORE, CREATOR) so text cannot drift from behaviour.
- Music is scheduled ahead of the audio clock and respects mute. Menus, race and results each keep their own loop entry point.
- Prove one sled on the real pond bend before building the menus or decorating the whole course. Then finish a timed race with bots, add items and P2, and integrate the roster, results and score history.
- Use one fixed-step simulation for movement, timed effects, gates and standings. Render with requestAnimationFrame. Cap catch-up after stalls and reset frame timing on resume.
- Define track geometry once and derive rendering, bot routes, gates and progress from it. Keep handling constants together so a playtest can inform a small tuning change.
- Model held steering/brake separately from fresh presses for boost, item and confirmation. Clear inputs on blur and transitions. A held confirmation must not use an item on race start.
- Store versioned score records keyed by race and player. Finishing twice or revisiting results must not duplicate a row. Preserve valid older entries. If saving fails, keep scores in memory and show a brief notice.
- Keep lap validation and scoring testable without rendering. Comment on decisions a reader cannot infer, such as tie resolution. Prefer direct code and a few focused modules.

## Verification
Check the build and relevant tests at each increment. Test reverse and skipped gates, rocking over the start line, lapped opponents, podium arithmetic, one press spending candy once, and one record per human. A shortened test clock is fine. Ship the full 120 seconds.

Use the normal browser entry point when available. Drive a solo race, take both pond lines, collect and spend candy, hit a shield with a puff, finish and rematch. In Two Players, steer both sleds while one brakes. Pause during a boost, switch tabs, resume and check input and time. Finish, refresh and inspect both scores. Check About, console errors, HUD legibility and frame pacing with six sleds visible.

Report launch commands, observed outcomes and unverified checks. If browser input is unavailable, run simulation checks and provide the exact manual playtest route. On a context reset, resume from the last verified increment. Keep transient captures and build output out of source control.

Run `npm run build` before every headless capture: preview serves `dist/`, so a stale bundle silently tests old code. Relaunch the preview server in each shell call and never `pkill -f "vite preview"`, which also matches the calling shell.

`window.__sleighbell` exposes the live Game for headless driving. main.ts clears `sim.events` every frame, so assert gameplay events in sim tests, not from the browser. In sim tests: a finished phase needs every racer non-human, a teleport to the finish line needs sectorsDone set to 3 first, and clear `sim.events` between phases. Ad-hoc TypeScript debug scripts must live inside the repo for `npx vite-node` to resolve imports.

## Before review
Run `npm run check` for lint, tests, type checking and the release build.
For a gameplay change, report the input you tried and what happened on screen.
Read the comments in your diff. Keep explanations of constraints a maintainer could
miss. Move edit history to the PR and give unclear values or conditions names.
