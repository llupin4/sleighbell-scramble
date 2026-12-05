# Sleighbell Scramble

![Sleighbell Scramble: sleds racing across the midnight pond](docs/splash.svg)

A two-minute sledding race around Clocktower Common's frozen millpond. Race
Solo or couch Two Players against CPU rivals. A Three.js low-poly 3D course
carries illustrated 2D racer sprites under plain HTML menus. The build includes the illustrated racer frames and the game font.

I built this game with a local model running on my RTX 5090. I directed the work
with guidance from a frontier model. Pi drove `unsloth/Qwen4-35B-A3B-GGUF`
(UD-Q4_K_XL) through llama-server. See
[docs/MODEL_PERFORMANCE.md](docs/MODEL_PERFORMANCE.md) for throughput
measurements and [docs/RUN_REPORTS.md](docs/RUN_REPORTS.md) for the session
records.

## Run it

```sh
npm install
npm run dev        # dev server with HMR
npm run build      # static bundle in dist/ (works from any subdirectory)
npm run preview    # serve the built bundle
npm test           # headless simulation, scoring and render unit tests
```

The built `dist/` is plain static files with relative asset URLs
(`base: './'`), so you can host it under any subdirectory.

## Development checks

After cloning, run `npm ci` and `npm run hooks:install` once. The pre-commit
hook checks staged code. Run `npm run check` for the full lint, test and
production build pass used by CI. See [AGENTS.md](AGENTS.md) for the race
playtest route and review conventions.

## Publish the playable build

From a clean checkout of the commit you want to show:

1. Run `npm run deploy:gh-pages -- --dry-run` to check and build the release.
   Use `npm run preview` to play it locally.
2. When ready to publish, run `npm run deploy:gh-pages`. This creates or
   updates the `gh-pages` branch on `origin` with the complete contents of
   `dist/`, including character art. Your source checkout stays in place.
3. For the first release, open **Settings → Pages**, select **Deploy from a
   branch**, then **gh-pages / (root)** and save. Once GitHub finishes publishing,
   the game is at `https://llupin4.github.io/sleighbell-scramble/`.

## Controls

| Action              | Player 1   | Player 2    |
| ------------------- | ---------- | ----------- |
| Steer               | `A` / `D`  | `←` / `→`   |
| Brake (tight turn)  | `S`        | `↓`         |
| Spend candy → boost | `W`        | `↑`         |
| Use held item       | `Left Shift` | `Enter`   |
| Pause               | `Escape`   | `Escape`    |

Accelerating is automatic. In Solo, either control set drives player 1. If
the window loses focus, the game clears all input and pauses until you
resume.

## Rules

One 120-second race, six sleds: one or two humans plus bots. A lap counts
only if every sector gate is crossed in order and then the finish line goes
forward. Rocking over the line earns nothing.

At the pond, two lines race each other. The chevron boost strip on the
sweeper's inside line is the fast line. The candy discs on the wider outside
line fund a boost for later. Mystery presents hold one puff, which slows the
first rival it touches, or one shield, which blocks a puff.

Scoring: 1,000 points per completed lap, plus 600 for first, 350 for second
and 200 for third. Human results persist in `localStorage`, one record per
player per race. [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) holds the full
design, including the roster and menu behavior.

## Layout

- `src/game/track.ts`: the single source of truth for the course:
  centerline, gates, boost strip, pickup spots and the pond. Rendering, bot
  routes and progress all derive from it.
- `src/game/sim.ts`: deterministic fixed-step simulation: movement, gates,
  items, bots and standings. No DOM, so laps and scoring are unit-testable.
- `src/game/scores.ts`: versioned score records behind an injectable store.
- `src/render/three/`: Three.js course, chase camera and sprite rendering.
  One conversion module maps sim coordinates to the world, so gameplay and
  visuals cannot drift apart.
- `src/render/hud.ts`, `src/render/scene.ts`: HUD overlay and shared
  palette.
- `src/input.ts`, `src/audio.ts`: keyboard state (held vs fresh press) and
  WebAudio blips. Audio unlocks on the first gesture.
- `src/main.ts`, `src/ui.ts`: state machine and HTML menu layer.
- `tests/`: lap validation, items, scoring, track invariants, chase camera,
  3D world and a full headless race.

## Docs

- [GAME_DESIGN.md](docs/GAME_DESIGN.md) holds the full design: race format,
  track, roster, menus, tactics, scoring and release scope.
- [RUN_REPORTS.md](docs/RUN_REPORTS.md) records what the two extension
  sessions changed, verified and left open.
- [MODEL_PERFORMANCE.md](docs/MODEL_PERFORMANCE.md) lists llama-server
  throughput from the build sessions.
- [MIDNIGHT_ARCADE_MILESTONE.md](docs/MIDNIGHT_ARCADE_MILESTONE.md) and
  [THREEJS_VISUAL_DESIGN.md](docs/THREEJS_VISUAL_DESIGN.md) are the briefs
  behind the camera and renderer extensions.
- [PI_KICKOFF.md](docs/PI_KICKOFF.md) and
  [PI_THREEJS_KICKOFF.md](docs/PI_THREEJS_KICKOFF.md) are the prompts that
  started each session.

## Credits

Concept and direction: llupin4. Implementation: Qwen4-35B-A3B via the Pi
coding-agent harness. No third-party assets; all art and audio are generated
in code.