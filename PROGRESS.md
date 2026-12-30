# Progress

State of the full rebuild on 31 December 2026. Tests, lint and the web build pass. This version hasn't been built or run on Android yet.

## Done

- Rules: one engine (`src/rules.js`) for scoring, extras, ten kinds of dismissal, free hits, strike, bowler limits, innings, chases, ties and Super Overs. Campus rules and standard rules are both settings of it.
- Physics: drag, swing, spin (Magnus), seam, bounce by surface, rolling, and contact with the moving bat, the body, stumps, walls, boards and rims, at 240 steps a second.
- Teams: five a side with a keeper, field settings, chasing, throwing, run-outs, stumpings, a running partner and a computer side that bats and bowls.
- Modes: Quick Match, Tournament, Run Chase, Six Challenge, Time Challenge, Practice, Custom Match.
- Bowling by the player: pick the bowler, the ball, the spot and the field, then time the release.
- Graphics: live sun with shadows, five times of day or a day that moves on, clouds, wind in the leaves, wall and floor relief, four quality levels.
- Players: leg and arm reach that lands where it's aimed, walking, running, throwing, celebrating, kits and skin tones.
- Cameras, exact replays, close-ups, scorecards, commentary, records and 16 achievements.

## Not done

- Hit the ball twice, obstructing the field and timed out are in the rules engine and tested, but nothing in play causes them.
- No Duckworth-Lewis-Stern. It never rains here, and the current tables aren't public.
- No online features. `docs/ONLINE.md` lists what they need.
- Tournament matches between two computer sides are worked out from a score model, not played ball by ball.
- Sound comes from the left or right in fixed versions, because expo-audio can't pan.
- Commentary uses the phone's own voice, so it sounds different on each phone.
- There are three body models. Fielders share one and differ by kit, number and skin.
- The picture and the frame rate still have to be checked on a mid-range Android phone.
