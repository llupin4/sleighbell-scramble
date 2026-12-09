# Online Multiplayer — Plan

Status: **plan only, no code written.** Drafted 2026-12-08 with the mindframes
method (divergent inventory → transformation probes → convergent phases), then
revised the same day after reading `~/projects/block-world`, which is the
system this plan mirrors.

**The headline finding:** block-world's multiplayer is **serverless P2P**, not
a server framework. It uses `trystero@0.25.4` (WebRTC data channels, Nostr
relays for signaling) with a **host-authoritative** session model, documented
in three ADRs and proven by a loopback test harness. "The same system" means:
no server process, no deployment, no `server/` directory — a `src/net/` module
in this repo, one peer hosting the authoritative race, the others as views.

## 1. What block-world actually is (the source patterns)

Read: `docs/adr/0018..0020`, `src/net/*`, `src/ui/multiplayer-menu.ts`,
`src/ui/lobby-view.ts`, `src/startup/lobby-session.ts`, `TODO.md`.

| Pattern | Where | What it gives us |
|---|---|---|
| **Host-authoritative model** | ADR 0018 | One `HostSession` owns the only authoritative sim; clients are `ClientSession` **views** whose sim is never ticked, so a client cannot diverge. Only the host calls spawn/despawn. |
| **`Transport` contract** | `src/net/transport.ts` | `send/onMessage/onPeerJoin/onPeerLeave/disconnect`, reliable + ordered. The single seam everything programs against. |
| **`LoopbackHub`** | same file | In-process pump-driven hub with injectable delay/jitter and byte counting: the whole session model is testable **without a network**. |
| **`TrysteroTransport`** | `src/net/trystero.ts` | Real network behind the same contract. One message action (`msg`), JSON codec, `TrysteroLike` structural injection so node tests wire two fake rooms, pinned `RELAY_URLS`, secure-context (`crypto.subtle`) guard with a readable error. |
| **Wire protocol** | `src/net/messages.ts` | `PROTOCOL_VERSION` handshake, `type` discriminant, plain JSON. Paced constants: `NET_STATE_STRIDE 3` (~20 Hz state), `NET_INTERP_TICKS 6`, `INTERP_RING 8`, `PREDICT_BUFFER 120`. |
| **Delta-coded intents** | ADR 0018, `client.ts` | Client computes its intent each tick, sends only on change. Host stores each peer's last intent in a **`RemoteController`** and feeds the authoritative sim — a remote player is driven exactly like a local one. |
| **Idempotent join** | ADR 0019 | Client re-sends `hello` on every `onPeerJoin` until `welcome` arrives; host `onHello` re-sends the welcome instead of duplicating. Required because real join is async. |
| **Interpolation** | `src/net/interp.ts` | Pure, node-tested `PoseRing` + `interpose`: render 6 ticks behind the host tick, lerp position, shortest-arc yaw, hold on wire gaps. |
| **Prediction + reconciliation** | ADR 0020 | Client predicts its own entity locally, buffers intents (~2 s), then on `state`: **snap pose + velocity + flags** (velocity/flags are load-bearing — pose-only snaps drift away) and re-apply buffered intents. Shipped as a phase *after* the no-prediction baseline. |
| **Lobby** | ADR 0019, `lobby-view.ts` | `?host`/`?join=<code>` deep links, `MultiplayerMenu` (name input, host/join buttons), room-code overlay with copy button, peer list polled every 500 ms, `generateRoomCode` (6 chars, unambiguous alphabet), "host left" screen. **No ready/start flow — the world is already running when you join.** That part is ours to add. |
| **Test pyramid** | ADR 0018–0020, `src/__tests__/net-*` | `net-gate` (what must be true), `net-stress` (host tick ms + bytes/s), `net-transport` (fake trystero), `net-predict` (zero-delay 1e-6 match; delayed divergence with bounded correction), e2e two-tab over the real transport with a `__mpResult` gate. |
| **Stated non-goals** | ADR 0019/0020, TODO | No TURN/hosted infrastructure, no host migration (host departure ends the session), no unreliable state channel. |
| **Known gaps to not repeat** | `TODO.md` | Late network callbacks can still mutate state after host departure (guard needed); snap-smoothing lerp pinned but unwired; "hold last intent" is fine for a sandbox but dangerous for a racer (see §5.2). |

## 2. Problem statement

Sleighbell Scramble is single-machine only (Solo + couch Two Players). The
goal is online races using block-world's system: serverless P2P over Trystero,
one host running the authoritative race, guests as interpolated views, plus the
**race-shaped lobby block-world does not have** — room screen, ready, host
start, cancel, character deal, results, rematch. The core challenge is doing
all of that **without breaking** the DOM-free fixed-step `Sim`, couch mode,
scoring invariants, the 960x540 dialog rule, or the static-hosting build.

Why this fits unusually well: block-world's two hardest sync problems have no
Sleighbell equivalent. Its terrain is pristine-from-seed (never sent) and its
world is endless; Sleighbell has **one bundled track catalogue** (only a track
id crosses the wire, like the shared seed) and a **two-minute race with a
defined end** (bell → results → rematch). What remains is small: six sleds,
some projectiles, pickups, and menu state.

## 3. Assets already in Sleighbell

1. **`Sim` is DOM-free, fixed-step** (`SIM.dt = 1/60`, catch-up capped) with
   **injected RNG** — it runs unmodified as the host's authoritative sim, and
   in vitest without a browser.
2. **`StepInput` is the intent** — `{ steer, brake, boost, item }`, four
   fields. Press semantics ("fresh press only, consumed exactly once") already
   exist in the sim.
3. **`SimEvent` is the FX protocol** — `handleEvents()` in `main.ts` already
   maps every event to sound; guests can run the same switch on
   network-delivered events.
4. **Slot model generalizes** — humans hold slots, bots `-1`, `raceLineup`
   fills to six. Online: N humans (slots 0..N-1) + bots to six.
5. **Renderer already splits by human count** (`splitRects`) and has chase
   camera + post-finish spectate. An online client renders **one viewport on
   its own sled** — no renderer redesign.
6. **Attract mode** (bots-only race behind menus) doubles as the lobby
   background.
7. **Scores are versioned/validated**, one record per `raceId:slot` — extend
   with a v1→v2 migration that preserves old records.
8. **Headless hooks** — `window.__sleighbell`, vitest suite, `captures/`
   scripts, Playwright skill — extend to two-page netcode tests (block-world's
   `__mpResult` gate pattern).
9. **Static build from any subdirectory** — unchanged; there is no server to
   host. GitHub Pages is HTTPS, which satisfies Trystero's secure-context
   requirement in production.

## 4. Divergent: everything the complete experience needs

The full inventory (re-anchored to P2P; item numbers kept for reference).

### A. Transport and identity (replaces the old "server" group)
1. Add `trystero` as the only new dependency.
2. `src/net/transport.ts` — the `Transport` contract, copied in shape from
   block-world (reliable, ordered, peer join/leave).
3. `LoopbackHub`/`LoopbackTransport` — pump-driven, delay/jitter injectable,
   byte-counting: the test seam that makes the session model provable without
   a network.
4. `TrysteroTransport` — one `msg` action, JSON codec, `TrysteroLike`
   injection for node tests, pinned relay list (+ a probe script like
   block-world's `scripts/probe-relays.mjs`), dropped-send tolerance.
5. Secure-context guard with a readable message (localhost/HTTPS only; a raw
   LAN IP over http fails WebCrypto).
6. `PROTOCOL_VERSION` handshake in `hello`; mismatch → readable reject.
7. Peer identity: trystero `selfId` + seat assigned by host; optional display
   name (block-world asks for one; blank → generated).
8. Room code: 6 chars, unambiguous alphabet (`generateRoomCode` pattern).
9. Idempotent `hello`/`welcome` (client re-sends on peer join until accepted).
10. Heartbeat-free v1: trystero peer-leave signals + an input staleness timer
    (see §5.2) cover dead peers.

### B. Lobby and room state (host-authoritative FSM)
States: `waiting → dealing → countdown → racing → results → waiting|closed`.
11. Host creates a room (code shown, copy button); guests join by code.
12. **Room screen**: player list (name, character, ready, host badge), room
    code, ping-free status line ("waiting for players…").
13. **Ready button** per guest (host is ready by hosting); Start enabled only
    when every player is ready.
14. **Start Game** (host only) → deal phase. **Cancel** (host disbands; guest
    Cancel = leave → back to title).
15. Host picks course, time of day, weather, laps; broadcast as `config`;
    guests see read-only picks. (Track geometry never crosses the wire — both
    peers have `TRACKS` bundled; only the id syncs, exactly like block-world's
    shared-seed terrain.)
16. Player leaves between races → stay in room; during a race → §H takeover.
17. Host leaves → "host left" screen, session ends (block-world non-goal: no
    host migration). Room empties → host's page returns to title.
18. Mid-race join → rejected ("race in progress"); between races → seated in
    the lobby.
19. Optional deep links `?host` / `?join=<code>` alongside the buttons
    (block-world pattern, cheap once the lobby exists).

### C. Character deal over the network
20. Host deals the four-card deal once per room (`dealCards` with host rng);
    stable during selection; broadcast as `deal:state`.
21. Simultaneous remote picks replace the couch P1-then-P2 order; live pick
    display.
22. Host adjudicates uniqueness: first press wins, conflicting press rejected
    with a toast.
23. All picked → host builds the lineup (`raceLineup` generalized to N humans)
    → countdown. Solo online = 1 human + 5 bots.

### D. Race entity sync
24. **Host runs the only authoritative `Sim`**, stepped at `SIM.dt` in its own
    frame loop; guests never step a sim (block-world's "view, not simulation").
25. Guests send `StepInput` **delta-coded** (only on change); boost/item are
    press flags riding the message that carried the press (reliable ordered
    channel → exactly-once delivery; the sim's consume-once discipline applies
    at the host).
26. Host feeds each guest's latest input through a per-peer holder
    (`RemoteController` analogue) so remote sleds use the same `sim.step`
    path as the host's own — no new sim branch.
27. Host broadcasts `state` every `NET_STATE_STRIDE`-equivalent ticks (~20 Hz):
    every racer (x, y, heading, vx/vy, laps, sectorsDone, place, candy, item,
    effect end-times, finished/finishPlace), projectiles (puffs, slings,
    cookies, bell rings), pickup spots, race clock, phase, countdownLeft.
28. Guests interpolate with a `PoseRing`-style ring (2D + heading, shortest
    arc), rendering ~6 ticks behind; hold-last on wire gaps.
29. Guests write snapshot fields into a **`Sim`-shaped object they never step**
    — the exact analogue of block-world's client sim as an entity container —
    so `Renderer`, HUD, minimap and racer sprites run unchanged.
30. Host batches `SimEvent`s per snapshot; guests replay them through the
    existing `handleEvents` switch (audio/FX for candy, hits, bell, …).
31. Countdown and gun are host-timed (`phase`/`countdownLeft` in `state`);
    guests show the same 3-2-1.
32. A human who finishes hands the sled to the bot (existing behavior); own
    FINISHED! callout local, other players' finishes as small banners.
33. Bell → standings freeze → host broadcasts `results` (`RaceResult[]`);
    every client shows the identical table.

### E. Results, rematch, scores
34. Results screen reused online: six rows, lap points + finish bonus columns.
35. Each client saves **its own** human score locally. `ScoreRecord` gains
    `mode: 'online'` and slots beyond 1 → storage v1→v2 migration preserving
    valid old records (AGENTS.md rule). `raceId` comes from the host so the
    one-record-per-human keying holds.
36. **Race Again** (host) keeps lineup/laps/course → new `Sim` → countdown
    (matches couch "Race Again keeps the lineup"). Guests can also leave to
    title between races.
37. Abandoned races earn no entry; finishing twice never duplicates a row.

### F. Client netcode module (`src/net/`)
38. `messages.ts` — wire types + `PROTOCOL_VERSION` + pacing constants, one
    module imported by all net code (block-world's shape, minus the chunk
    codecs we don't need).
39. `host.ts` — `HostSession`: lobby FSM, deal adjudication, authoritative
    `Sim`, per-peer input holders, stride state/events/results broadcast.
40. `client.ts` — `ClientSession`: hello/until-welcome, input sending
    (delta-coded), snapshot ingest into the view `Sim`, event replay, lobby
    state for the UI.
41. `interp.ts` — copied/adapted `PoseRing` + `interpose` (pure, unit-tested).
42. `lobby.ts` — room code generation, seat assignment, player registry.
43. Connection status surfaced through the existing toast system.
44. **Late-callback guard** built in from the start (block-world's top net TODO:
    queued messages mutating state after host departure).

### G. Menus and UI
45. Title: **Multiplayer** button (block-world binds `M`; we use the menu).
46. Multiplayer menu: optional name, **Host** and **Join** (+ code entry) —
    the `MultiplayerMenu` pattern, restyled to the retro menu spec (uppercase
    chunky buttons, hard offset shadows, rem type; no scanlines).
47. Room screen (§B.12) with Ready / Start / Cancel.
48. Deal screen reused with remote picks; controls screen and countdown reused
    unchanged.
49. In race: HUD shows your slot; other humans get P1..P4 pennants/name tags
    with distinct colors (extend `P_COLORS`, sled outline colors).
50. Results screen reused with an online badge; Rematch/Leave buttons.
51. Highscores: mode column shows Online; old rows unaffected.
52. Errors via existing toast: bad code, version mismatch, room full, pick
    conflict, race in progress, host left, secure context unavailable.
53. House rule: every new dialog measured headlessly — no scrolling at
    960x540.

### H. Disconnect, pause and focus (deliberate divergences — need sign-off)
54. **No pause in online races** (shared clock). Escape shows an overlay
    ("race continues — resume view / leave race").
55. Blur clears input (unchanged). **Held-intent takeover is dangerous for a
    racer**: block-world's `RemoteController` holds the last intent forever —
    fine in a sandbox, but a blurred guest's last steer would drive its sled
    into a bank forever. Rule: **no input for ~2 s → the host converts that
    racer to bot control** (the sim already has bot AI); peer-leave does the
    same immediately. The race always keeps six moving sleds.
56. Reconnect between races → seated again; mid-race rejoin is out of scope
    (the sled finished as a bot or not — no score for an abandoned seat).
57. **Leave race** (concede) → sled to bot, client back to lobby/title after
    the bell.
58. Post-finish spectate keys stay local per client.

### I. Identity and persistence
59. Anonymous v1: no accounts; seat + character + P# tag + optional name is
    the identity.
60. Scores stay client-local (schema v2). No server leaderboard exists —
    there is no server (out of scope, §11).

### J. Tooling, tests, docs
61. No repo-layout change: `trystero` joins the existing `package.json`;
    everything lives in `src/net/`. `npm run check` shape unchanged (net tests
    join vitest).
62. Dev commands unchanged (`npm run dev`; multiplayer needs localhost or
    HTTPS — documented in README).
63. Test pyramid mirroring block-world (§9).
64. Docs: GAME_DESIGN addendum, README multiplayer section (secure context,
    relays, NAT caveat), TODO items per phase.

## 5. Contradiction resolutions (converged decisions)

| # | Contradiction | Resolution | Source pattern |
|---|---------------|------------|----------------|
| 1 | Host-confirmed controls feel laggy vs. prediction complexity | Mirror block-world's order: ship the **no-prediction baseline** (own sled interpolated, ~RTT latency), add prediction + reconciliation as a **gated later phase** only if the playtest says it feels bad. Racing is more latency-sensitive than a sandbox, so the gate is a real playtest, not a formality. | ADR 0019 → ADR 0020 sequencing |
| 2 | "Hold last intent" (block-world) vs. a racer that must not drive off course while its player is away | **Staleness timeout → bot takeover**: no input for ~2 s converts the racer to bot control; peer-leave converts immediately. Keeps six sleds moving; the sim's bot AI already exists. | Diverges from `RemoteController`; justified in §4.H.55 |
| 3 | Renderer consumes a live `Sim` vs. remote state arriving as snapshots | Guests hold a **`Sim`-shaped object they never step** and write snapshot fields into it. This is block-world's client-sim-as-container principle applied literally: zero renderer changes. | ADR 0018 "clients are views" |
| 4 | Exactly-once boost/item presses vs. a network | The channel is **reliable and ordered** (data-channel guarantee, ADR 0019), so press flags ride their message once; the host applies the sim's existing consume-once discipline. No seq/dedup machinery needed for v1. | ADR 0018 delta-coded intents |
| 5 | "Blur pauses the clock" (couch rule) vs. a shared race cannot pause | Segment by mode: online blur clears input, shows an overlay, the race continues; concede hands the sled to a bot. **Diverges from AGENTS.md — needs sign-off.** | §4.H |
| 6 | One record per human vs. new slots/mode | Storage v1→v2 migration; validator accepts slots 0..5 and `mode: 'online'`; old records preserved. Host-issued `raceId` keeps the `raceId:slot` key unique. | Existing scores.ts discipline |
| 7 | Items must be fair vs. guests could cheat | Host-authoritative sim: hits, candy, items all resolve on the host; guest snapshots are display-only. Prediction (if added) never decides hits. | ADR 0018/0020 |
| 8 | Broader network reach (TURN) vs. block-world's "no infrastructure" non-goal | **Copy the non-goal**: STUN-only via trystero defaults; document that some NAT pairs won't connect; pinned public relays + probe script. Revisit only if reach becomes a goal. | ADR 0019 |
| 9 | Late messages after host departure corrupt state | Build block-world's #1 net TODO in from the start: an idempotent "departed" state on the client session guarding message and peer-join callbacks. | block-world `TODO.md` |

## 6. Architecture

```
 Host's browser                                Guest's browser (each)
┌───────────────────────────────────┐      ┌───────────────────────────────────┐
│ InputManager (own sled)           │      │ InputManager (own sled)           │
│ HostSession:                      │      │ ClientSession:                    │
│  · lobby FSM, deal, config        │      │  · hello-until-welcome            │
│  · the ONLY authoritative Sim     │      │  · delta-coded StepInput out      │
│    (60 Hz, unmodified)            │      │  · view Sim (never stepped)  ◄────┼── state/events
│  · per-peer input holder ─────────┼──input┼── (RemoteController analogue)    │    (stride ~20 Hz)
│  · stride state + events + results│      │  · PoseRing interpolation         │
│ Ui screens ◄─ lobby/results msgs  │      │  · events → handleEvents (audio)  │
│ Scores (local, v2)                │      │  · Ui screens ◄─ lobby/results    │
└───────────────┬───────────────────┘      │ Scores (local, v2)                │
                │                          └───────────────┬───────────────────┘
                └──────── TrysteroTransport (WebRTC, Nostr relays for signaling,
                          one `msg` action, JSON, PROTOCOL_VERSION handshake) ───┘
          LoopbackHub implements the same Transport contract for tests (no network)
```

- Star-of-mesh: trystero connects peers in a room; the host is the only
  message consumer that matters (block-world sends `hello`/`intent` to `'all'`;
  at ≤4 humans this is fine).
- The host's frame loop steps the authoritative `Sim` with
  `[ownInput, ...remoteInputs, NO_INPUT/bots]` — the same `sim.step` call the
  couch loop makes. Guests never call `sim.step`.
- Nothing about the track crosses the wire: `config` carries the track id, and
  both peers resolve it from the bundled `TRACKS` catalogue.

### Protocol sketch (shape only; exact fields are Phase 1 work)

| Dir | Message | Payload |
|---|---|---|
| G→H | `hello` | `{ name, protocol }` (re-sent on peer join until welcome) |
| H→G | `welcome` | `{ protocol, seat, lobby, config }` (idempotent re-welcome) |
| H→all | `lobby:state` | `{ phase, players[], hostId, config, dealPicks }` (on change) |
| G→H | `lobby:ready` | `{ ready }` |
| H→all | `lobby:config` | `{ course, time, weather, laps }` (host pick) |
| G→H | `deal:pick` | `{ character }` (host adjudicates uniqueness) |
| H→all | `race:start` | `{ raceId, trackId, laps, config, lineup }` |
| G→H | `input` | `{ tick, steer, brake, boost, item }` (delta-coded; presses ride once) |
| H→all | `state` | `{ tick, time, phase, countdownLeft, racers[], projectiles[], spots }` (~20 Hz) |
| H→all | `events` | `{ tick, events: SimEvent[] }` (batched with `state`) |
| H→all | `results` | `{ raceId, results: RaceResult[] }` (on bell) |
| any | `leave` / `lobby:cancel` | — |

Pacing constants mirroring block-world: state stride 3 ticks (~20 Hz),
interp ring 8, render 6 ticks behind, protocol version 1.

## 7. Menu flow map

```
Title ──[New Game]──▶ mode ─▶ course ─▶ conditions ─▶ deal ─▶ controls ─▶ race   (couch: unchanged)
  │
  └─[Multiplayer]─▶ MP menu (name?, [Host] / [Join + code])
        │ Host: room screen (code + copy, player list, ready, [Start Game] [Cancel],
        │        host-only course/conditions/laps picks)   ◄── attract sim behind it
        │ Join: code entry ─▶ room screen (as guest)
        ▼
  [Start] (all ready) ─▶ deal (remote picks, live) ─▶ controls ─▶ countdown (host-timed)
        ─▶ race (own viewport, P# tags, events→audio)
        ─▶ results (identical on all clients; own score saved locally, schema v2)
        ─▶ [Race Again: same lineup → countdown] / [Leave: title]
```

## 8. Phased plan

One branch per phase, squash-merged into `main`, TODO boxes ticked as
follow-up commits (AGENTS.md workflow). Each phase ends with `npm run check`
green. Phase order mirrors block-world's A→B→C progression.

### Phase 0 — Copy the seams *(unblocked)*
- Add `trystero` dependency; create `src/net/` with the `Transport` contract,
  `LoopbackHub`/`LoopbackTransport`, `TrysteroTransport` (+ pinned relays,
  `TrysteroLike` injection, secure-context guard), `messages.ts`
  (`PROTOCOL_VERSION`, pacing constants, Sleighbell `Msg` union), room-code
  generator. Port block-world's relay probe script.
- Unit tests: loopback routing/delay/jitter, codec round-trip, room code.
- **Done when:** two loopback transports exchange a typed `hello`; `npm run
  check` green; no game behavior changed.

### Phase 1 — Session model on loopback (block-world's "phase A")
- `HostSession` (lobby FSM, deal adjudication, config, authoritative `Sim`
  stepping, per-peer input holders with staleness→bot, stride state/events/
  results broadcast) and `ClientSession` (hello-until-welcome, delta-coded
  input, snapshot ingest, late-callback guard).
- Gate tests (the `net-gate` pattern): join→welcome; lobby FSM transitions;
  two scripted clients' inputs applied by the host sim; state reaches both;
  results identical; host-leave cleanup; staleness takeover; idempotent
  re-hello.
- **Done when:** a full headless race (host + 2 scripted clients) completes on
  `LoopbackHub` with zero network, asserting standings and results.

### Phase 2 — Real transport + lobby UI (block-world's "phase B", lobby half)
- Wire `TrysteroTransport` into the session layer (no session changes — the
  seam holds); Multiplayer menu, room screen (code + copy, player list, Ready,
  Start, Cancel), host config pickers, deal screen with remote picks, error
  toasts; attract sim behind the lobby; optional `?host`/`?join=` deep links.
- E2E: lobby renders and shows the code (robust with/without relay
  reachability, block-world's `mp-lobby` pattern); two Playwright pages host/
  join over the real transport.
- **Done when:** two browsers meet in a room, ready up, and reach the
  countdown; every dialog measures no-scroll at 960x540.

### Phase 3 — Race data path (block-world's "phase B", race half)
- Input delta-coding end-to-end; stride `state`/`events` broadcast; `PoseRing`
  interpolation; view-`Sim` feed; single-viewport rendering with P# name
  tags/pennants; events→`handleEvents` audio on guests; host-timed countdown.
- E2E (the `mp-2tab` pattern): two real browsers see each other's sleds move,
  laps and place sync, a sling hit lands on the right sled, candy pickup
  sounds fire on both.
- **Done when:** two humans race online; own sled is host-confirmed
  interpolated (the documented pre-prediction behavior).

### Phase 4 — Race end, scores, resilience
- `results` broadcast; identical results screens; `ScoreRecord` v2 migration
  (`mode: 'online'`, slots 0..5, old records preserved) + per-client save;
  Race Again (lineup preserved) / Leave; concede; host-left screen;
  reconnect-between-races seating.
- Tests: score migration keeps old rows; one record per human after refresh;
  concede → bot finishes the sled; host-left ends the session cleanly with no
  late-callback mutation.
- **Done when:** a full online loop (join → race → results → rematch →
  refresh → rejoin) works end to end.

### Phase 5 — Own-sled prediction (block-world's "phase C", gated)
- Only if the Phase 3–4 playtest feels laggy. Requires a small sim seam:
  extract the per-sled integration out of `Sim.step` into a pure function the
  predictor reuses (block-world's `stepEntity` analogue), then predict own
  sled, buffer inputs (~2 s), reconcile by snapping pose + velocity + effect
  timers and re-applying buffered inputs. Gate tests mirror `net-predict`:
  zero-delay match within float noise; delayed divergence corrected within a
  bounded gap. Bump interactions may cause small corrections — acceptable,
  reconciliation bounds them.
- **Done when:** gates pass or the decision to ship without prediction is
  recorded with playtest evidence.

### Phase 6 — Verification and docs
- Full AGENTS.md pass: `npm run check`; the manual playtest route (§9);
  960x540 scrollHeight measurements; console error check; frame pacing with
  six sleds; HUD legibility.
- Docs: GAME_DESIGN addendum (online section), README multiplayer section
  (secure context, relays, NAT caveat, no-TURN stance), About if needed, TODO
  ticks as follow-up commits.

## 9. Verification plan

Mirrors block-world's pyramid, using Sleighbell's existing hooks:

- **Loopback gate (vitest, no network):** Phase 1's list above; plus a stress
  variant pinning host tick cost and steady bytes/s per client with N scripted
  clients (the `net-stress` pattern; snapshots here are far smaller than
  block-world's, so the budget should be generous but pinned).
- **Fake-transport test:** `TrysteroTransport` against two fake `TrysteroLike`
  rooms wired together (the `net-transport` pattern) — pins the real adapter
  without WebRTC in node.
- **Prediction gate (Phase 5):** zero-delay 1e-6-class match; 30-tick-delayed
  divergence with bounded correction (the `net-predict` pattern, via
  `LoopbackHub` delay injection).
- **Browser e2e (Playwright, extend `captures/`):** lobby spec + two-page real
  -transport spec; drive both sleds via keyboard or `window.__sleighbell`;
    collect/spend candy, sling + shield interaction, finish, identical
    results, rematch, refresh, reconnect-between-races, host-left.
- **Manual route (if automation is unavailable):**
  1. `npm run dev` (localhost satisfies the secure-context rule).
  2. Two browsers → Multiplayer → Host in A (copy code) → Join in B.
  3. Both Ready → Start → pick characters → race: both sleds move, items fire,
     hits land on the right sled, bell ends it.
  4. Identical results → Race Again → refresh B in the lobby → rejoins.
  5. Kill B mid-race → its sled is taken over by a bot → race finishes.
- **Relay health:** run the probe script when relays misbehave; README notes
  the failure mode ("relay failure from wss://…" → replace pinned URLs).

## 10. Risks

1. **Relay availability** — public Nostr relays can reject anonymous publishers
   (block-world pins a list after an audit and ships a probe script). Rooms
   fail to form; the lobby must show a readable state.
2. **NAT reach** — STUN-only means some peer pairs never connect. Accepted
   (block-world non-goal), but it must be documented, not discovered.
3. **Host machine quality** — the host runs sim + render + network for
   everyone; a slow host degrades the race for all. Six sleds at 60 Hz is
   light; note it in the README.
4. **Scope** — lobby FSM + netcode + UI + results is still substantial.
   Phases 0–3 are the playable minimum; Phase 5 is explicitly gated.
5. **Prediction seam** — `Sim.step` is monolithic; Phase 5 needs the
   per-sled extraction. Contained, but it is real sim surgery; hence gated.
6. **Score migration** — old records must survive; validator tests cover it.
7. **Pause divergence** from couch rules needs explicit sign-off (§5.5).
8. **Secure context** — dev must use localhost; a LAN-IP-over-http demo will
   fail WebCrypto. Guarded with a readable message (block-world pattern).

## 11. Out of scope for v1

Copied from block-world's non-goals plus Sleighbell's own: TURN or any hosted
infrastructure (including a game server — there is none); host migration;
accounts/logins; server-side leaderboards; public matchmaking/ranked;
spectators beyond the finished race; voice; mid-race join; rollback netcode;
mobile/touch; rooms surviving a page close; unreliable state channel.

## 12. Open questions

1. **Max humans per room?** Proposal: 4 (keeps ≥2 bots on the six-sled grid;
   the host's fan-out stays trivial).
2. **Names:** block-world asks for a display name (blank → generated). Want
   names in the lobby/tags, or characters + P# tags only?
3. **Sign-off:** no pause online + concede + staleness→bot takeover (§5.2,
   §5.5)?
4. **Prediction timing:** ship Phase 3 without prediction and gate Phase 5 on
   playtest (block-world's order), or pull prediction earlier because racing
   is latency-sensitive?
5. **Deep links** (`?host`/`?join=`) in v1 alongside the buttons, or buttons
   only?
6. **Relays:** pin block-world's audited `RELAY_URLS` and ship its probe
   script — acceptable, or curate our own list?