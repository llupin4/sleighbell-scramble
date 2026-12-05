# Extension run reports

Records from the two Pi sessions that extended the original game. Each report
keeps what changed, what was verified, and what still needs a human. The
greenfield run report lives at [pinned baseline
README](https://github.com/llupin4/sleighbell-scramble/blob/546d51db8d2b0ab5834fa971f4d887b476aeb564/README.md).

# Midnight Arcade (feature/midnight-arcade)

Second Pi session on `feature/midnight-arcade`: the fixed overhead camera is
replaced by a sparse pseudo-3D chase camera, per the
[MIDNIGHT_ARCADE_MILESTONE.md](MIDNIGHT_ARCADE_MILESTONE.md) brief. The
simulation, input, scoring, saves, menus and race rules are unchanged. Every
edit is in the render layer (`src/render/`) plus new tests.

## What changed

- `src/render/chase.ts` — pure projection math (no DOM): a track-anchored
  chase camera. Arc position trails the racer along the centreline. Lateral
  offset and yaw are exponentially smoothed. This smoothing is the single
  place that absorbs drift, the lap wrap (all arc math goes through wrapping
  `Track.delta`/`sampleAt`) and recovery teleports (an explicit jump test
  re-seeds instead of gliding).
- `src/render/chaseview.ts` — one viewport: projects track edges ahead of the
  focused racer as short road segments (far-to-near quads), with alternating
  lavender snowbank patches for speed, the checkered finish seam, sector gate
  lines, the flashing cyan chevron strip, the flat teal pond, and all
  pickups/scenery/sleds through the same camera, sorted far-to-near. The
  focused sled leans with drift and throws skid lines and plumes.
- `src/render/chaseworld.ts`, `src/render/sprites3d.ts` — rear-view roster art
  (Santa's hat and pom, Juniper's forked antlers, elf cap, Claus bun,
  snowperson carrot profile, baker icing) and world sprite painters.
- `src/render/renderer.ts` — orchestrates the views: Solo gets one
  full-width view. Two Players gets two simultaneous views of one
  simulation, each with its own camera and place/lap/candy/item HUD.
  Countdown and midnight overlays span the canvas. Saved scores and results
  are untouched, so older entries stay readable.
- `src/render/scene.ts` — reduced to the shared palette and the top-down card
  sprite; the pre-rendered overhead scene was superseded on this branch.

No simulation or input changes were needed. The visible candy and its
collection point are the same world positions the old renderer drew, so the
routes, gates and items behave exactly as in the baseline.

## Run it

```sh
npm install
npm run dev        # dev server
npm run build && npm run preview
npm test           # 41 tests: simulation, scoring + chase camera
```

## Verification performed (headless)

Starting point `39e8d9c` (baseline verified first: 31/31 tests, build OK).

- `tests/chase.test.ts` (10 new tests): projection geometry and near-plane
  culling; ±π angle wrapping; the lap wrap crosses s=0 without a snap or NaN;
  a recovery teleport snaps rather than glides; lateral drift is smoothed;
  a recorded draw of the pond corner contains the road, the flat teal pond,
  the cyan strip and the P1 HUD with zero non-finite coordinates; both
  split-screen viewports draw their own player HUD.
- Both pond lines driven through the normal simulation controls: a wide
  outside pass collects three peppermints; a tight inside pass activates the
  boost strip. These use the same `StepInput` shape as the keyboard.
- Full suite: **41/41 passing**; production build clean (`tsc --noEmit` +
  Vite, 43.6 kB JS).
- Frame captures (software rasterizer, `captures/`, gitignored, regenerated
  with `node -e "require('esbuild').buildSync({entryPoints:['captures/framegen.ts'],bundle:true,platform:'node',format:'cjs',outfile:'captures/framegen.cjs'}) && node captures/framegen.cjs"`):
  pond approach, mid-sweeper (strip + candy + rival in frame), six-sled
  start grid, top straight, two-player split-screen, and
  `captures/baseline-pond-approach.bmp` from the pinned overhead renderer
  (`captures/framegen-old.ts`) at the same 640×360 viewport and scene for
  the A/B comparison.

Retries during implementation: two test assertions were wrong before the
code (a spline-bend tolerance and an inverted near/far screen-y check); one
art fix after inspecting captures (the workshop landmark was wall-sized at
chase distances, so it moved further off course and shrank).

## Browser verification (added after handoff)

Playwright (npx cache, chromium 1255 / Chrome for Testing 159) drove the
built game (`vite preview`) with real keyboard events
(`captures/browser-playtest.cjs`, artifacts in `captures/browser/`,
full log in `captures/browser/result.json`):

- Menu → New Game → Solo → card pick → Start Race: reached `racing`,
  clock 1:59, HUD legible in screenshots.
- Hold `A` 0.7 s: heading rotated ≈ −2.1 rad, speed dropped 56 → 25, sled
  visibly drifting on the bank with skid lines; camera yaw followed.
- Hold `D` 0.9 s: heading rotated back ≈ +2.7 rad; camera tracked.
- `W` (boost/candy key): no errors. `Escape`: PAUSED overlay with
  Resume/Quit; resumed cleanly.
- **Zero console errors, warnings or page errors** across the whole run.
- Still unverified in-browser: two-player split-screen session, tab-switch
  pause, finish/results/rematch/Highscores flow, frame-time medians/p95.

## Camera arc stutter fix (found by frame-diff probe)

A player-reported flicker was measured, not guessed: consecutive-frame
pixel diffs (`captures/flicker-probe.cjs`) showed periodic 9–26 % whole-scene
spikes while the sled itself moved smoothly. Cause: `Track.project()` returns
the arc position of the nearest ~2 px centreline sample, so the chase camera
crawled then lurched once per sample. Fix: added `Track.projectFine()` /
`Track.frameAt()` (segment-interpolated position and normal) and switched the
camera, road rings and track-anchored sprites to them; the sim keeps the
quantised `project()` for lap/gate logic. After the fix the frame-diff probes
show a flat ~1.7–2 % baseline with no periodic spikes, and a regression test
(`tests/chase.test.ts`) asserts no stalled or lurching camera step.

Follow-up: the llama-server timing table was resolved. The operator supplied
the server-side measurement; see
[MODEL_PERFORMANCE.md](MODEL_PERFORMANCE.md). The session itself still has no
access to the server log.

## Human follow-ups

1. `npm run dev`, then the remaining acceptance route from the milestone:
   wide pass (three peppermints) vs tight pass (inside strip) at the pond;
   pass a rival; reach the finish seam; Two Players with both views; tab
   switch; finish, refresh, inspect Highscores and rematch.
2. Judge the A/B pair `captures/chase-pond-approach.bmp` vs
   `captures/baseline-pond-approach.bmp`: can you identify the rider, choose
   either route in time, and read the turn direction before steering?
3. Sample median/p95 frame times on the busy pond section, solo and
   two-player, on both builds.
4. Fill the server-derived cells of the milestone timing table from the
   llama-server log.

# Three.js / Moonlit Pond Bend (feature/threejs-pond-bend)

Third Pi session on `feature/threejs-pond-bend`, started from `67ca023`.
(The kickoff doc names `a9bd26c` as the Midnight Arcade landing; the actual
branch HEAD at kickoff was two commits later, both docs-only.) The Canvas 2D
race renderer is replaced by a genuine Three.js `WebGLRenderer` scene per
[THREEJS_VISUAL_DESIGN.md](THREEJS_VISUAL_DESIGN.md): low-poly 3D course,
illustrated 2D racer sprites, three collectible peppermints and the inside
boost strip, in solo and simultaneous split-screen. Race rules, controls,
fixed-step sim, scores, menus and audio are untouched; the sim stays DOM-free
and authoritative.

## What changed

- `src/render/three/convert.ts` — the single sim→world conversion (640×360
  logical px → Y-up world at 0.5 units/px). Every rendered position (road,
  banks, pond, landmarks, pickups, sprites, camera) flows through it, so
  gameplay and visuals cannot drift apart.
- `src/render/three/course.ts` — headless (no DOM) course graph built from
  the same `Track` data the sim uses: lavender groomed road ribbon with
  alternating patches, irregular snowbanks, beveled lip dropping to
  turquoise ice with crack lines, timber posts, grouped firs, checkered
  finish seam, sector gates, pulsing chevron boost strip, peppermints and
  presents at their adjudicated spots, clocktower with one amber face and
  workshop with warm windows. One moonlight direction plus contact shadows.
- `src/render/three/camera3d.ts` — pure world-space chase pose reusing the
  existing `ChaseCam` arc-smoothing state (lap wrap and recovery snapping
  already tested), positioned behind the racer and looking into the bend.
- `src/render/three/spriteart.ts` — browser-only canvas painters that
  compose the existing sled/rider art into four billboard frames
  (rear/front/sideL/sideR) per character, dark-plum outlines and two-tone
  shading, transparent background.
- `src/render/three/racers3d.ts` — yaw-billboarded sprite planes with
  contact shadows, boost glow, puff haze, shield ring and a per-human
  pennant. `pickFrame` is a pure function of (heading, camera, drift);
  orientation is recomputed per camera immediately before each scissored
  viewport renders, so P2's viewpoint cannot change how a rival faces P1.
- `src/render/hud.ts` — the 2D HUD overlay (place/lap/clock, six-candy cap,
  held item, countdown, midnight banner) extracted so stub-ctx tests cover
  it without WebGL.
- `src/render/renderer.ts` — rewritten around one `WebGLRenderer`: solo is
  one full-canvas viewport, Two Players is two scissored viewports of the
  same scene; HUD canvas stacks on top. `chaseview.ts`/`chaseworld.ts`
  deleted; `index.html`/`style.css` use a div stage (WebGL + HUD canvases).
  A graceful message replaces the race if WebGL context creation fails.

## Run it

```sh
npm install            # now includes three + @types/three
npm run dev
npm run build && npm run preview
npm test               # 60 tests: sim, scoring, chase camera, 3D world + HUD
```

## Verification performed

- Suite: **60/60 passing** (`tests/three.test.ts` adds 18 headless tests:
  finite geometry everywhere, pond ice at the track-defined centre, road
  ribbon through the sweeper, boost strip on the inside exit, pickups at
  their adjudicated spots, camera pose behind the racer looking into the
  bend, lap-wrap pose stability, split-rect layout, per-camera billboard
  independence, lean clamp, heading interpolation across ±π, HUD candy cap /
  item / banners). The two recorded-draw tests tied to Canvas 2D were
  migrated to these world-graph and camera assertions.
- Build: `tsc --noEmit` clean; Vite bundle 611.8 kB JS / 158.9 kB gzip
  (three.js dominates; Midnight Arcade was 43.6 kB).
- Browser acceptance (`captures/playtest3d.cjs`, artifacts in
  `captures/browser3d/`, gitignored; server run in the same shell because
  the sandbox reaps background processes between commands):
  - Solo: autopilot (same input shape as the keyboard) took the wide candy
    line, collected three peppermints, then the tight inside line, which
    fired the boost strip; item spent with a single press (`shield` →
    `null`, once); pause froze sim time; blur auto-paused and resumed with
    time moving; finish → results → one score row; rematch; refresh →
    Highscores shows the same single row (no duplicate).
  - Two Players: both viewports rendered the same scene from two cameras;
    each human got their own pennant colour and HUD line; both steering
    sets steered; pause, blur and resume verified.
  - **Zero console errors or page errors** across both races.
- Frame pacing probe (`captures/frametime3d.cjs`, headless SwiftShader, a
  floor rather than real-GPU numbers): solo median 16.7 ms / p95 33.4 ms
  (60 fps cadence); two-player median 33.2 ms / p95 33.4 ms (30 fps under
  software GL; expect much faster on a real GPU).
- Split-screen first worked on the first playtest run that reached the couch
  section (after the launch fixes below). Nothing in the split-screen
  rendering itself needed a fix afterwards.

## Fixes required along the way

1. `three` install: the sandbox proxy 403s the tarball CDN and the npm cache
   dir is read-only, so the operator ran `npm install three @types/three
   --cache /tmp/npm-cache` manually.
2. `--use-gl=angle` broke the headless WebGL context (app booted with zero
   menus); default headless Chromium already provides SwiftShader.
3. `PCFSoftShadowMap` was removed in three r182+; switched to `PCFShadowMap`.
4. The clocktower's face was rotated away from the course (atan2 argument
   order) and sat flush inside the keep. Both fixed; the amber face and
   hands now read on the sweeper approach.
5. Peppermints were sled-sized standing coins that read as wheels; scaled to
   candy size.
6. Test-harness fixes (not game bugs): the playtest script paused on blur
   and forgot to resume before the finish check; the first autopilot never
   braked into the sweeper (lap completion is covered by the headless drive
   tests and by the second browser run, which completed lap 1).

Fixed after the first screenshot review:

- The finish seam is now one yaw-aligned group of checker tiles (per-tile
  world offsets; axis-aligned planes overlapped off-axis).
- The boost chevrons carry their flat orientation baked into the geometry
  with a single yaw (mixing `rotation.x` and `rotation.z` on one Euler
  pointed them every which way).
- The side pennant is replaced by a down-pointing chevron hovering over
  each human sled, billboarded per camera.
- The clocktower hands are driven by the race clock, so they start nearly
  together at two minutes to midnight and converge on twelve.

## Comparison evidence

- Midnight Arcade baseline: `captures/baseline-pond-approach.bmp` (pinned
  overhead renderer) and `captures/chase-pond-approach.bmp` (pseudo-3D
  chase) vs this extension's `captures/browser3d/01-pond-sweeper.png` and
  `03-boosting.png` at the same pond corner; split-screen pass in
  `07-split-screen.png` / `08-split-steering.png`.
- Incremental rendering cost vs Midnight Arcade: the Canvas 2D chase renderer
  (~44 kB bundle) is replaced by a WebGL scene (+568 kB minified, +115 kB
  gzip) with 60 fps solo cadence under software GL; the sim, input and test
  surfaces are unchanged, so the cost is entirely in the render layer.

## Run report table

| Field | Capture |
|---|---|
| Reproduction | Start `67ca023` → end `e7c9ae6`; prompt = [PI_THREEJS_KICKOFF.md](PI_THREEJS_KICKOFF.md) block; Pi on llama-server `unsloth/Qwen4-35B-A3B-GGUF` UD-Q4_K_XL (two-shard GGUF), unchanged from the previous runs; operator ran the npm install manually |
| Delivery | End-to-end wall time ≈ 29 min (kickoff wall clock 1796439001 → handoff 1796440728+); first playable pond pass shortly after the first successful browser smoke run (per-step timestamps not recorded); manual interventions: the npm install workaround only; tests 60/60, build clean |
| Decode | Open; llama-server log not reachable from the Pi sandbox; operator-supplied |
| Prefill | Open; same reason |
| Player experience | Matched pond captures above; split-screen pass verified; frame-time medians/p95 measured headless (solo 16.7/33.4 ms, two-player 33.2/33.4 ms) |

## Human follow-ups

1. Judge the A/B pond captures: with the 3D course, can you pick the wide
   candy line vs the tight strip line in time, and does the pond read as a
   drop-off rather than a puddle?
2. Real-GPU frame pacing on the busy sweeper with six sleds, solo and
   two-player, plus HUD legibility at speed.
3. Visual open items from this session: workshop warm windows never appeared
   in a capture, ice crack lines are subtle at chase distance, and the
   striped snowbank band can read as corduroy at close range.