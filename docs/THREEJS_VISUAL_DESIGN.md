# Moonlit Pond Bend · Three.js visual design

## The frame to build

Santa takes the outside line. Three peppermints step around the bend ahead of him. In the other seat Juniper is close enough to the frozen pond to see the lip of the bank beside the right runner. Both drivers can see where they want to steer. Target the clean silhouettes of the solo painting and the sense of distance in the split-screen painting.

- [Solo art reference · Midnight Pond Turn](https://chatgpt.com/library?file_id=libfile_c4eff1d87db88191b4fc150ee8bcb98a&account_id=personal)
- [Primary art reference · Moonlit Pond Bend](https://chatgpt.com/library?file_id=libfile_2e502b3a65048191bb573d7809c7daad&account_id=personal)

These are visual references. The live HUD uses actual race state, including the six-candy cap and held item. The following description stands alone for a local Pi session.

## Medium and scope

Use **Three.js with WebGLRenderer**, TypeScript and the existing Vite app. Build a genuinely three-dimensional, low-poly course with illustrated 2D racer sprites. This milestone supersedes the earlier Canvas 2D race-renderer direction. Reuse the existing HTML menus, fixed-step simulation, input, scores and audio. The first art benchmark is the pond bend. The finished milestone covers a complete lap, all six racers, solo and two-player races.

**Course.** Shape the snow with planes large enough to read at speed. A lavender groomed road runs between irregular snowbanks. On the inside, a bright beveled lip drops to still turquoise ice with a few pale cracks. On the outside, spaced timber posts make speed visible. Group firs into a few distinct silhouettes. Give the distant clocktower one amber face and the workshop a warm window. Favor simple materials, one moonlight direction and consistent contact shadows. Leave open sky and quiet snow around the pickups.

**Racers.** Draw rider and sled together, with dark plum outlines, two-tone shading and a transparent background. Give Santa a soft hat and brass runners; give Juniper forked antlers, goggles and a teal scarf. Their straight and leaning poses must read at both player and rival scale. Keep sprite dimensions and runner contact points aligned across poses. Distinguish the elf, Mrs. Claus, snowperson and baker by their existing roster silhouettes. Show a rival from a plausible angle during a pass or spin. Use a small set of directional frames and mirror only symmetric details. Package art locally and use the same visual identities on the selection cards.

## Integrating with the existing game

- Generate the road mesh from the existing sampled centerline and widths. Map simulation x/y to world X/Z through one conversion. Position candy, boost, gates, finish seam and presents from the same track data that adjudicates them. Keep decorative banks outside the drivable surface.
- Carry forward the existing interpolated chase behavior, look-ahead, lap wrapping and recovery snap. Smoothly interpolate render poses between simulation ticks. The camera should show the rival, candy line and inside exit before the route decision.
- Use one scene, renderer and simulation. Give each human a perspective camera, aspect-correct viewport, scissor rectangle and HUD. Update the simulation once per tick. Orient billboard poses for each camera as it renders so P2 cannot change how Juniper faces P1. Anchor shadows and runner tracks to the ground. Clear each view correctly on resize and rematch.
- Keep glowing chevrons tangent to the road and legible against the snow. Preserve visible cues for boosts, puffs, shields, braking and skidding. Restrict the strongest contrast to the riders and race decisions.

## Acceptance route

1. From New Game drive the actual pond approach with Santa and Juniper. Take the wide line and collect three available candies. Take the tight line and activate the strip. Check that the projected contact point agrees with gameplay.
2. In split-screen, watch Juniper lean into the bend both close up in P2 and ahead of Santa in P1. Overtake, separate by half a lap, cross the finish seam, recover from a bank and resize the window. Look for runner float, pose popping, camera lurch, clipped HUD or a pose leaking between views.
3. Finish a full solo and local two-player race. Verify results, both human scores after refresh, rematch, blur/pause and each racer’s item effects. Run the existing tests and production build. Migrate drawing tests tied to obsolete Canvas calls to assertions on equivalent camera, viewport and world-position behavior.
4. Capture the same pond approach on the Midnight Arcade baseline and this branch with matched viewport, racer positions and camera direction. Include a short moving split-screen pass. Compare solo and split-screen median/p95 frame time over the same busy section on the same machine and browser. Record viewport, device pixel ratio and sample duration. Identify anything unverified.
