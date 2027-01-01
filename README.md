# Court Cricket

A cricket game for Android and iOS, played on the basketball court at Thapathali Campus. Five a side: you bat one innings and bowl the other. The batter's stumps stand by the hoop in front of the badminton court. The Library is on your left, H Block on your right.

**[Play it in the browser](https://court-cricket.vercel.app)**, or [read the rules](https://court-cricket.vercel.app/about).

## How to play

The boundary is the painted rectangle of the basketball court, and only the front line scores: over it on the full is 6, after a bounce is 4. Everything else you run.

White and green pads mark the part of the front line that scores. The red ones in the corners don't. Past the line is the campus wall, and behind that one five-storey building. A ball that hits the front of the building comes back to the court, and one that misses it drops behind the wall. The runs count either way.

**Batting**

- Swipe up to loft the ball, down to keep it on the ground. Lean the swipe left or right to aim. Tap to defend.
- The bat starts moving as soon as the swipe does, about 0.16 s before it meets the ball.
- The ball decides which shot it is. A wide swipe at a short ball is a cut or a pull, the same swipe at a full ball is a square drive or a sweep.
- Press Step out during the run-up to come down the pitch. The keeper can stump you.
- Your batters run when it's safe. Press Run or Back to decide yourself, or turn automatic running off in Settings.

**Bowling**

- Pick who bowls the over, then the ball and the field. Drag on the pitch to move the mark.
- Tap to let go. In the green the ball goes where you aimed. Early is wilder, and too late is a no-ball.

**Modes**

- **Quick Match.** A toss, then an innings each, 1 to 10 overs.
- **Tournament.** Four departments play each other, and the top two meet in the final. It's saved after every match.
- A match is saved after every ball. If you leave or the app closes, press Carry on in the menu. There is one saved match, and starting another replaces it.
- **Run Chase.** You only bat, with a target.
- **Six Challenge.** Six balls to hit a six, and every six gives you six fresh balls. Miss a ball or leave it and you're out.
- **Time Challenge.** Two minutes. A wicket costs ten seconds.
- **Practice.** Pick the delivery and bat as long as you like.
- **Custom Match.** Choose the overs, opponent, rules, bowling and light.

**Campus rules and standard rules**

Under campus rules there's no LBW, a one-handed catch after one bounce is out, and a hit over the roof of the Library or H Block is out unless you edged it. Hitting the glass backboard of either hoop is 6. Under standard rules LBW is on, a catch counts only on the full, a hit over a roof is 6 and the backboards are part of the field. Both have wides, no-balls, free hits, byes and leg byes, and a tied match goes to a Super Over.

## Install it on Android

Download the APK from [Releases](https://github.com/Dszae/court-cricket/releases/latest) on your phone and open it. Android asks you to allow installs from your browser the first time.

There is no iPhone download. Apple only allows installs from a signed build, which needs a paid Apple Developer account. On an iPhone, use Expo Go as below.

## Run it from the code

    npm install
    npx expo start

Install Expo Go on the phone, join the same Wi-Fi and scan the QR code.

## Make a release

Raise `version` and `android.versionCode` in `app.json`, then push a tag:

    git tag v2.0.1
    git push origin v2.0.1

GitHub Actions runs the tests, builds the APK and attaches it to a release. It is signed with the Android debug key, which is fine for trying it out but not for the Play Store.

The Android code shrinker stays off in `app.json`: it strips the class behind expo-gl's 3D view and the app crashes on launch.

## Code

- `src/config.js`: every number that shapes the game: court, ball, deliveries, levels, timing, graphics quality.
- `src/rules.js`: the laws of a match. `src/scoring.js`: the solo modes. `src/cup.js`: the tournament. `src/career.js`: saves, records, achievements, kit.
- `src/physics.js`: ball flight, bounce, swing, spin, the bat's path and contact. `src/wicket.js`: stumps and bails as falling rods. `src/fielder.js` and `src/team.js`: fielding by one man and by a whole side. `src/brain.js`: how the computer bats and bowls.
- `src/light.js`: where the sun is over Kathmandu, and its colour. `src/commentary.js`: what is said after a ball.
- None of the files above touch the screen, and `npm test` covers them. `tests/match.test.mjs` also plays whole games through `src/match.js`.
- `src/rig.js` and `src/people.js`: skeletons, batting strokes, bowling action, fielding, umpire.
- `src/scene.js`, `src/camera.js`, `src/match.js`, `src/stage.js`: what is drawn, from where, the flow from ball to ball, and the frame loop.
- `src/ui/` and `App.js`: screens, scoreboard, touch. `src/sound.js`: audio, and `src/room.web.js` the 3D sound browsers get.
- `tools/`: rebuilds the court, players, gear and sounds. `docs/MODELS.md` says what a new player or campus model has to look like. `node tools/sweep.mjs expert` prints what happens at each timing error, and `node tools/simulate.mjs expert 100` plays matches between two computer sides.

### Keeping it fast on phones

- Sky light in corners and under roofs is ray traced once by `tools/export_court.py` and stored as a picture, `court-sky.jpg`. Walls and floor use photo scans, packed by `tools/pack_scans.py`. The sun's shadow picture of the campus is redrawn only while the hour changes, and the sky used for reflections once it has. Players, bat and ball have a shadow map of their own that covers just the court.
- High and Ultra add stains and wear on walls, concrete and mat, a faint glow and, in browsers, shade where surfaces meet and a soft background in replays and close-ups (`src/glow.js`). All of it stays off on Low and Medium, where phones need the time for the game.
- Low and Medium draw the players with half the triangles, and Low draws 40% of the leaves.
- The picture is drawn small and stretched to the screen: 540 pixels across on Low, 720 on Medium, 1080 on High, 1440 on Ultra. Auto starts at Medium on phones and High on computers, and goes down a level when the menu runs under 45 frames a second.
- Every fielder shares one body, and stumps and foot shadows are drawn as instances. The busiest frame of a full match has 76 draw calls and 239,000 triangles on Medium, 90 and 380,000 on Ultra, shadows included.
- Bones live in flat arrays, and vectors come from a fixed ring.
- Settings has a frame rate display.

`PROGRESS.md` lists what's done and what isn't. `docs/ONLINE.md` says what online play would need.

## Credits

- Made by [Dipesh Sapkota](https://www.dipeshsapkota7.com.np/) ([Dszae](https://github.com/Dszae)).
- This game is unofficial and not endorsed by the campus.
- Bodies: MakeHuman base mesh and clothes, CC0, posed with ara3d (MIT).
- Running and standing movement: the data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.
