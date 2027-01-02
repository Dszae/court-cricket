# Progress

State of the full rebuild on 31 December 2026. Tests, lint and the web build pass. The new graphics have been played in a browser only. The last Android build tested on an android-34 emulator is from before them, so run that check again before a release.

## Done

- Rules: one engine (`src/rules.js`) for scoring, extras, ten kinds of dismissal, free hits, strike, bowler limits, innings, chases, ties and Super Overs. Campus rules and standard rules are both settings of it.
- Physics: drag, swing, spin (Magnus), seam, bounce by surface, rolling, and contact with the moving bat, the body, stumps, walls, boards and rims, at 240 steps a second.
- Stumps and bails are rigid bodies: the ball gives them exactly the push it loses, a stump stays in its base if the blow is light, and a bail stays on while both its stumps stand. The bowler's stumps and the umpire stop a ball too.
- Nothing but replays runs slow. There is no pause on the hit and no slow motion for a six.
- Teams: five a side with a keeper, field settings, chasing, throwing, run-outs, stumpings, a running partner and a computer side that bats and bowls.
- Modes: Quick Match, Tournament, Run Chase, Six Challenge, Time Challenge, Practice, Custom Match.
- A match is saved after every ball and carried on from the menu. The solo modes aren't.
- Balance (1 January 2027): `STRENGTH` in `src/config.js` decides how far a mistimed loft carries. Two computer sides make about 7, 8.5 and 11 an over, and chase targets follow that. Measured with simulated timing errors, not yet with people playing.
- Bowling by the player: pick the bowler, the ball, the spot and the field, then time the release.
- Graphics: live sun with shadows, five times of day or a day that moves on, gliding from one hour to the next, clouds, wind in the leaves and shirts, scanned walls and floor, sky light baked into a picture, four quality levels. The houses outside the campus wall are made up, and so is the five-storey building in front. The side net on the Library side isn't on the real court either.
- Players have photo-scanned faces, hair, arms and hands, and the sky and the leaves are made from photographs too (2 January 2027). The trees have real branches, grown by `tools/grow_trees.py`.
- Players: feet that roll over the ball of the foot and stay on the ground, walking and running in step with each other, a bowling action with a leap, back foot, braced front leg and follow-through, strokes and throws where the hips turn before the chest, runners and fielders who brake instead of stopping dead, celebrating, kits and skin tones. Only the walk, run, idle and cheer are motion capture. The cricket movements are made by hand.
- Cameras of their own for sixes, fours and wickets, three replay angles, exact replays, close-ups, scorecards, commentary, records and 16 achievements.

## Not done

- Hit the ball twice, obstructing the field and timed out are in the rules engine and tested, but nothing in play causes them.
- No Duckworth-Lewis-Stern. It never rains here, and the current tables aren't public.
- No online features. `docs/ONLINE.md` lists what they need.
- Tournament matches between two computer sides are worked out from a score model, not played ball by ball.
- On phones sound comes from the left or right in fixed versions, because expo-audio can't pan. Browsers have full 3D sound, with echoes worked out from the court's walls.
- All sounds are made in code, not recorded, so the bat and the crowd aren't as rich as real ones.
- Falling stumps don't knock into each other or into players, and the umpire doesn't duck.
- Commentary uses the phone's own voice, so it sounds different on each phone.
- There are three body models. Fielders share one and differ by kit, number and skin.
- No compressed textures, because expo-gl has no loader for them. Only the ball has motion blur. Phones don't get the soft background in replays or the shade where surfaces meet: reading depth through expo-gl hasn't been tried on one.
- Players don't have moving faces or simulated cloth. The shirt only ripples in the wind.
- The frame rate still has to be checked on a real mid-range Android phone. The emulator draws in software, so it can't tell.
