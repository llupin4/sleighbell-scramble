# Sleighbell Scramble

Six sleds round the frozen millpond under the workshop lights. You’re half a length behind Santa. There’s a boost strip on the inside exit, but one more peppermint on the outside buys a boost you can spend anywhere. Laps, not minutes, decide it: the bell rings once the last sled takes the line.

## Race format
One or two humans, six racers total, one lap-based race: six laps by default, three or nine on the conditions screen. Every sled races the target laps; a rider who takes the line hands the sled to the AI while a big FINISHED! callout shows their place, and the bell rings for everyone once the last sled finishes. One fixed top-down pixel-art view keeps both players on screen even a lap apart. Target an 18–24 second clean lap. Auto-accelerate so a new player can concentrate on steering. Velocity takes a moment to follow the sled’s heading. Braking tightens turns. Deep snow costs speed and the outer banks guide a wayward sled back onto the course. Sleds can pass through each other so nobody gets pinned.

## Clocktower Common
Start on the lower straight facing left, under a brass bell. A wide left-side sweeper climbs between dark firs. The top straight passes a toy workshop with amber windows and the first mystery present. The track curves down around the pond on the right, then rejoins the clocktower straight. Keep turns wide enough for three sleds. At the pond put a chevron boost strip on the inside exit and three candy discs on the longer outside line. Both routes cross the same sector gate. Tune until the strip is faster on this corner but the wide line can fund a pass farther down the straight.

Draw at a logical 640 × 360 with nearest-neighbor scaling. Reserve a strip above the circuit for the HUD. Use lavender snow shadows, dark evergreen borders and warm windows. Give sleds twin runners, leaning riders and trailing scarves. Speed lengthens the scarf and throws up two short snow plumes. Mark humans with P1/P2 pennants and contrasting outlines. Keep upcoming turns visible through effects.

## Menus and roster
- **New Game** → Solo or Two Players → deal four distinct character cards from Santa, Pip the elf, Juniper the reindeer, Mrs. Claus, a snowperson and a gingerbread baker. P1 chooses, then P2 chooses from the remaining cards. Keep the deal stable during selection. Fill the remaining grid slots from the unused roster. Characters handle alike. Identify each by silhouette as well as color.
- Show controls before a 3–2–1 countdown. During the race show time left plus place, completed laps, candy and held item for each human.
- **Results** shows the six finishing positions and each human’s points breakdown. Race Again keeps the lineup and resets the race. Main Menu returns to title. New Game deals fresh cards.
- **Highscores** lists every completed human result saved in this browser, including both humans in a shared race. Show score, racer, player slot, mode, laps, place and date. Sort by points descending, then better place, then earlier entry. Support scrolling and an empty state. Abandoned races earn no entry.
- **About** credits concept and direction to a configurable creator handle (default llupin4), implementation to Qwen4-35B-A3B via Pi once built, and any third-party assets actually used. Include the scoring rule.

## Controls and tactics
| Action | P1 | P2 |
|---|---|---|
| Steer | A / D | Left / Right |
| Brake | S | Down |
| Spend candy on boost | W | Up |
| Use held item | Left Shift | Enter |

Either set works in Solo. Escape pauses everyone. Losing focus clears input and pauses the clock and effects until explicit resume.

Peppermints add one candy, capped at six. Spend three for one second at 1.4× normal top speed. Strips grant the same burst on entry. Overlap refreshes duration. Candy resets each race and contributes no points.

A present fills one empty slot with an equal chance of any of the six powerups: Snow Puff, Bell Shield, Snowball Sling, Cookie Tin, Holly Runners or Dinner Bell. Bots use them in context: the Sling fires with a rival ahead, cookies drop with someone behind, Holly Runners carry a snowy line and the bell rings alongside another sled. Drop a puff behind you for three seconds. The first rival through it loses 30% speed for one second. A shield blocks one puff for up to five seconds. The Snowball Sling is lobbed straight ahead: it bounces once, then bursts on contact with a rival or on its next landing. A hit briefly slows the rival and kicks their sled sideways while they keep steering, and a shield absorbs the whole shot. A ground shadow marks the snowball's landing spot. The Cookie Tin drops three gingerbread cookies in a fan behind the sled, gaps wide enough to steer through; a rival who touches one slides wide for a moment and that cookie crumbles, the rest stay on the snow for a few seconds, and one tin can only slip a given racer once. Holly Runners carry a sled through deep snow at normal racing speed for three seconds, holly lashed around the runners and a short jingle as the effect expires; banks, boundaries and lap gates still apply. The Dinner Bell rings one pulse around the sled: rivals inside its short reach take a single outward nudge and keep steering, and the expanding ring is drawn to exactly the reach that nudges. Give each a distinct silhouette and sound. A full slot leaves the present available. Collected candy and parcels return after four race seconds. Bots use the same pickups, handling and gates. Vary their lines so they can overtake.

## Laps, place and points
Start at zero completed laps. A lap requires every sector gate in order followed by a forward finish crossing. The grid release earns nothing. Rank by completed laps, then cleared sectors, then distance along the current sector. Resolve an exact tie by original grid order. Recovery returns a stranded racer to its last valid gate without awarding progress.

When the last sled takes the line the bell rings and the standings freeze. Award 100 points per completed lap plus a finish bonus of 400 / 250 / 150 / 90 / 50 / 20 for first through sixth; the results screen shows lap points and the finish bonus as separate columns. A six-lap finish earns 1,000 / 850 / 750 / 690 / 650 / 620. Partial laps determine place only. Countdown and pauses consume no race time.

## First release
Ship one polished circuit, solo, simultaneous two-player racing, and persistent local scores. A successful playtest includes one complete race in each mode, an independent input check, a rematch and two human scores surviving refresh. Target smooth 60 Hz desktop play. Extra tracks, online play and unlocks can wait.
