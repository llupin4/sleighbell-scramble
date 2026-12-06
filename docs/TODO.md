# Fixes / Changes
- [x] Remove "2 minutes to midnight" in game text, replace with "Two minutes on the clock. Meet you at the millpond." Update any race text that assumes the clock strikes midnight. The bell rings when the two minutes are up.
- [x] Give Clocktower Common four times of day: morning, noon, dusk, and night. Weather is a separate setting with three options: clear, light snow, and blizzard. Any weather can occur at any time of day, so a clear night and a noon blizzard are both possible. Let the light tell you the time. Morning has low sunlight and long shadows. Noon is bright, dusk catches the tops of the firs, and at night the workshop windows stand out against the snow. Light snow should drift past the sled. In a blizzard, snow blows across the track and the far bank fades, but you can still spot the peppermints and boost strip in time to choose your line.
- [x] Make the present powerup 2D projections like the characters, same thing with the coins
- [x] Add more coins to the track that randomly appear, make powerups randomly appear too
- [x] Make it clearer what powerup you have and what to press to use it, and what it does
- [x] Make the HUD feel part of the game: character card top right, clock and place top middle, three boost peppermints bottom right that flash with their key when a boost is ready, held item bottom left; use a fun bundled font for all text
- [x] Add a map overlay in the top left, maybe we can reuse the original canvas design for this?
- [x] Make the peppermints and powerups slightly smaller
- [x] Add random spawn locations for the peppermints and powerups, at most 2-3 powerups and 6-10 peppermints
- [x] On the main menu lets show the game being played behind it (AI sledders only) maybe with a camera that slowly sweeps around the course or focuses on different sledders? random time/weather for this
- [x] Rebalance race scoring so both laps and finishing position matter. Award 100 points per completed lap, plus a finish bonus of 400 / 250 / 150 / 90 / 50 / 20 for 1st through 6th. Show lap points and finish bonus separately on the results screen.
- [x] Fix the NaN in the results. A six-racer finish should show exactly six racers, each with a numeric score. Verify that a six-lap finish produces 1,000 / 850 / 750 / 690 / 650 / 620.
- [x] Add a very Christmas themed and cheerful song on the win screen
- [x] switch the game from time to laps, make that configurable. Default 6 laps as it is about 2 minutes or so. Once a player finishes they are controlled by an AI and the screen shows "Finished!" with their pole position in large letters in the middle
- [x] Reduce # of peppermints and power ups by half, it's too chaotic with the current level
- [x] The "Finished" screen should stay up until the race fully concludes.
- [x] Update "About" screen to include scoring updates.
- [x] Revise the trees to look snow topped white all the time, they look brown in some scenes.
- [ ] Fix the course map overlay: it fills the middle of the loop instead of leaving it clear, so the course reads as a solid blob and the pond inside it is hidden. `drawScenery()` in `src/render/minimap.ts` builds each ring with `beginPath()` per edge contour, which drops the first contour before the evenodd fill.

# New powerups
- [x] **Snowball Sling** — Press the item button to lob one snowball straight ahead. It bounces once, then bursts on contact with a rival or on its next landing. A hit briefly slows the rival and kicks their sled sideways while they retain steering. Give the snowball a visible ground shadow so players can judge the bounce. Test a direct hit, a bank shot off the snow, and a clean dodge.
- [x] **Cookie Tin** — Drop three gingerbread cookies in a fan behind the sled, with gaps wide enough for a rival to steer through. Hitting one makes the sled slide wide for a moment and crumbles that cookie. Keep the rest active briefly, and prevent one tin from triggering three slips on the same racer. Test dropping a tin across the inside boost strip and threading the gap.
- [x] **Holly Runners** — Activate for three seconds to carry normal racing speed through deep snow. Show holly wrapped around the runners and play a short jingle as the effect expires. Banks, boundaries, and lap gates still apply. Test taking a snowy shoulder with and without the item, including a run where the effect expires before the sled reaches the road.
- [x] **Dinner Bell** — Ring once to send a short-range pulse around the sled. Nearby rivals get one outward nudge and keep steering. Show an expanding ring that matches the actual reach. Test ringing alongside a rival at the pond bend, just outside bell range, and beside a snowbank.

- [x] **Wire all four into the race** — Add them to the present pool alongside Snow Puff and Bell Shield. Give each a distinct HUD icon and short audio cue. Bots should fire the Sling with a rival ahead, drop cookies with someone behind, use Holly Runners for a snowy line, and ring the bell alongside another sled.
- [x] **Verify shield interactions and couch play** — Bell Shield should absorb one snowball, cookie, or bell pulse and then clear. Test each item through normal controls in split-screen so both players can tell who used it, who got hit, and when they regain full grip.

# More tracks

Three more courses besides Clocktower Common, chosen on a course screen before the conditions pick. Every course is one set of control points plus an elevation profile; the road mesh, the bot routes, the gates, the pickups and the course map all derive from it, so no course can be drawn differently from the one that scores.

- [x] **Track catalogue** — Turn `Track` into a definition-driven class: control points, feature placement (boost strip, candy line, presents), gates, scenery and an elevation profile all come from one `TrackDef`. Export the catalogue as `TRACKS` with `trackById()`. Clocktower Common keeps its exact geometry, so its tests and tuning are unchanged.
- [x] **Elevation** — An elevation profile per course: a height at fractions of the lap, smooth around the loop. The 3D ground becomes a terrain that follows it, the road ribbon and every prop sit on the surface, and the chase camera rides the crest. A climb costs a little top speed and a descent gives a little back, so the hills are a driving decision and not scenery.
- [x] **Course selector** — A course screen between the mode pick and the conditions: one card per course with its silhouette drawn from the same samples the race uses, its name, its lap length and its landmark. Race length options follow the chosen course so a race stays near two minutes. The chosen course is recorded on the score and shown in Highscores.
- [x] **Ridgeline Relay** — The long one. A serpentine of two hairpins and a climbing straight: the sled gains height on every hairpin and gives it back on the straights, so the elevation profile has three crests. Longer lap than Clocktower Common, with fewer laps by default.
- [x] **Twin Lanterns** — Two round lobes joined by a pinched waist, with a chicane through the middle. Silhouette reads as a peanut from any angle. Moderate length, gentle rollers over the waist.
- [x] **Starlight Point** — A three-point course: three long straights meeting at three tight points, each point a launch onto the next straight. Silhouette reads as a rounded triangle. Longest lap of the four, with a climb out of every point.
- [x] **Verify the new courses** — A headless six-bot race on every course in the catalogue: all six finish, every lap time lands in the tuning band, nobody is recovered off course, and every gate is crossed in order. Plus a browser run of each course from the course screen, and a look at the shadow camera: its ortho box is fixed at ±160 world units, which a course filling the view may outrun.