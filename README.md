# Sleighbell Scramble

**[▶ Play in the browser](https://llupin4.github.io/sleighbell-scramble/)**

![Sleighbell Scramble main menu: the title card beside sled racers on the millpond](docs/main-menu.png)

A two-minute, lap-based sledding race across four winter courses: Clocktower
Common's frozen millpond loop, the Ridgeline Relay switchbacks, the Twin
Lanterns peanut and the Starlight Point triangle. Race Solo or couch Two
Players against CPU rivals. A Three.js low-poly 3D course carries illustrated
2D racer sprites under plain HTML menus. The build includes the illustrated
racer frames and the game font.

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
3. If Pages is not enabled on the repo yet, open **Settings → Pages**, select
   **Deploy from a branch**, then **gh-pages / (root)** and save. Once GitHub
   finishes publishing, the game is at
   `https://llupin4.github.io/sleighbell-scramble/`.

## Controls

| Action                    | Player 1     | Player 2    |
| ------------------------- | ------------ | ----------- |
| Steer                     | `A` / `D`    | `←` / `→`   |
| Brake (tight turn)        | `S`          | `↓`         |
| Spend candy → boost       | `W`          | `↑`         |
| Use held item             | `Left Shift` | `Enter`     |
| Pause                     | `Escape`     | `Escape`    |
| Spectate after finishing  | `Q` / `E`    | `,` / `.`   |

Accelerating is automatic. In Solo, either control set drives player 1. If
the window loses focus, the game clears all input and pauses until you
resume. When you finish, your sled is handed to the AI, a large FINISHED!
callout shows your place, and the spectate keys cut the camera to another sled.

## Rules

One lap-based race, six sleds: one or two humans plus bots. Each course
offers three, six or nine laps — the longer ones race fewer — and the bell
rings once the last sled takes the line. A lap counts only if every sector
gate is crossed in order and then the finish line goes forward. Rocking over
the line earns nothing.

Every course carries the same toolkit: a chevron boost strip on the fast
line, candy discs on the wider outside line and mystery presents. Three
candies buy one second at 1.4× top speed. A present holds one of six
powerups — Snow Puff, Bell Shield, Snowball Sling, Cookie Tin, Holly Runners
or Dinner Bell. Time of day and weather are random unless you customise them
on the conditions screen.

Scoring: 100 points per completed lap, plus a finish bonus of 400 / 250 /
150 / 90 / 50 / 20 for first through sixth. Human results persist in
`localStorage`, one record per player per race, with the chosen course
recorded too. [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) holds the full
design, including the roster and menu behavior.

## Layout

- `src/game/track.ts`: the single source of truth for the courses: the
  `TRACKS` catalogue of track definitions — control points, elevation
  profile, gates, boost strip, pickup spots and landmarks. Rendering, bot
  routes, course cards and progress all derive from it.
- `src/game/sim.ts`: deterministic fixed-step simulation: movement, gates,
  items, bots and standings. No DOM, so laps and scoring are unit-testable.
- `src/game/roster.ts`, `src/game/constants.ts`: the character roster and
  the handling, scoring and pickup constants.
- `src/game/scores.ts`: versioned score records behind an injectable store.
- `src/render/three/`: Three.js course, chase camera and sprite rendering.
  One conversion module maps sim coordinates to the world, so gameplay and
  visuals cannot drift apart.
- `src/render/hud.ts`, `src/render/minimap.ts`, `src/render/courseart.ts`,
  `src/render/scene.ts`: HUD overlay, course map, course card silhouettes
  and the shared palette.
- `src/input.ts`, `src/audio.ts`: keyboard state (held vs fresh press) and
  WebAudio blips. Audio unlocks on the first gesture.
- `src/main.ts`, `src/ui.ts`: state machine and HTML menu layer.
- `tests/`: lap validation, items, scoring, track invariants, elevation,
  course art, chase camera, 3D world and full headless races.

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