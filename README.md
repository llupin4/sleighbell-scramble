# Sleighbell Scramble

```
            *
           /|\
          / | \
         /__|__\
        (_______)
         /\_/\
        ( o.o )
         > ^ <
```

A two-minute, six-sled sledding race around Clocktower Common's frozen millpond.
Canvas 2D racing under HTML menus; every sprite, sound and surface is generated
in code — there are no asset files.

Built with the Pi coding-agent harness driven by
`unsloth/Qwen4-35B-A3B-GGUF` (UD-Q4_K_XL, two-shard GGUF) on llama-server.

### Model performance (llama-server log, this session's run)

| Metric | Throughput |
| --- | ---: |
| Typical decode (median of 132 requests) | ~133 tok/s |
| Peak decode (~1,100 output tokens at ~37K context) | ~202 tok/s |
| Decode near 97K context | ~73-80 tok/s |
| Large-batch prefill (15.8K / 33K / 35.4K tokens) | ~3,281 / 5,751 / 4,268 tok/s |
| Fastest prefill (32,973 tokens in 5.73 s) | ~5,751 tok/s |

Cache-hit follow-ups prefill in ~0.1-0.3 s; their reported tok/s looks low
only because the batches are tiny. Wall-clock session time (~47 min for the
whole game) includes tool execution and test runs, so it is not a generation
throughput figure.

## Run it

```sh
npm install
npm run dev        # dev server with HMR
npm run build      # static bundle in dist/ (works from any subdirectory)
npm run preview    # serve the built bundle
npm test           # headless simulation + scoring unit tests
```

The built `dist/` is plain static files with relative asset URLs (`base: './'`),
so it can be hosted under any subdirectory.

## Controls

| Action              | Player 1   | Player 2    |
| ------------------- | ---------- | ----------- |
| Steer               | `A` / `D`  | `←` / `→`   |
| Brake (tight turn)  | `S`        | `↓`         |
| Spend candy → boost | `W`        | `↑`         |
| Use held item       | `Left Shift` | `Enter`   |
| Pause               | `Escape`   | `Escape`    |

Accelerating is automatic. In Solo either control set drives player 1.
Losing window focus clears all input and pauses the race until resumed.

## Rules in one paragraph

One 120-second race, six sleds (one or two humans plus bots). A lap counts only
if every sector gate is crossed in order and then the finish line forward —
rocking over the line earns nothing. Candy discs and the chevron boost strip on
the pond sweeper's inside line are the two racing lines: the strip is the fast
line, the wide outside candy line funds a boost for later. Mystery presents hold
one puff (slows the first rival it touches) or shield (blocks one puff).
Scoring: 1,000 points per completed lap plus 600/350/200 for first/second/third.
Human results persist in `localStorage`, one record per player per race.

## Layout

- `src/game/track.ts` — the single source of truth: centerline, gates, boost
  strip, pickup spots and the pond; rendering, bot routes and progress all
  derive from it.
- `src/game/sim.ts` — deterministic fixed-step simulation (movement, gates,
  items, bots, standings). No DOM, so laps and scoring are unit-testable.
- `src/game/scores.ts` — versioned score records behind an injectable store.
- `src/render/` — procedural scene and sprite drawing.
- `src/input.ts`, `src/audio.ts` — keyboard state (held vs fresh press) and
  WebAudio blips; audio unlocks on the first gesture.
- `src/main.ts`, `src/ui.ts` — state machine and HTML menu layer.
- `tests/` — lap validation, items, scoring arithmetic, track invariants and a
  full headless race.