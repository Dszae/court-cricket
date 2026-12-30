# Court Cricket

A batting game for Android and iOS, played on the basketball court at Thapathali Campus. Your stumps stand by the hoop in front of the badminton court. The Library is on your left, H Block on your right.

**[Play it in the browser](https://court-cricket.vercel.app)**, or [read the rules](https://court-cricket.vercel.app/about).

## How to play

You bat. The boundary is the painted rectangle of the basketball court, and only the front line scores: over it on the full is 6, after a bounce is 4. Hitting the glass backboard of either hoop is also 6, even after a bounce. The bowler fields his own bowling. He runs, stops the ball, and catches it if you hit it in the air within his reach. One drop, one hand counts too: now and then he takes the ball one-handed after a single bounce, and that's out. Shorter hits are worth the runs you can finish before he throws it back. A ball that hits your body and not the bat is no run, and there's no LBW.

- Swipe up to loft the ball, down to keep it on the ground. Lean the swipe left or right to aim. Tap to defend.
- The bat starts moving as soon as the swipe does, about 0.16 s before it meets the ball.
- The ball decides which shot it is. A wide swipe at a short ball is a cut or a pull, the same swipe at a full ball is a square drive or a sweep.

Three modes:

- **Six Challenge.** 6 balls to hit a six, and every six gives you 6 fresh balls. Miss a ball or leave it and you're out. A catch is out on the full or one drop, one hand, never after more drops. A ball he only fields, with no run, just uses up a ball. Also out is a hit that clears the roof of the Library or H Block, except an edge. Hitting towards them is fine: off the wall or along the ground, the ball stays in play. An edge over the roof is a dead ball with no run, and an edge is out only if the bowler catches it.
- **Run Chase.** 2 or 5 overs and a target, with wickets, wides and strike rotation. Over the Library or H Block is out here too, unless you edged it.
- **Practice.** Pick the delivery and bat as long as you like.

Beginner, Intermediate and Expert change the kinds of delivery, the bowler's accuracy, his fielding and how much help you get with timing, as well as the pace.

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

- `src/config.js`: every number that shapes the game: court, ball, deliveries, levels, timing.
- `src/physics.js`: ball flight, bounce, swing, spin, the bat's path and contact. `src/fielder.js`: the bowler's fielding. `src/scoring.js`: the rules of each mode. `src/career.js`: saves, statistics, achievements, kit. None of these touch the screen, and `npm test` covers them.
- `src/rig.js` and `src/people.js`: skeletons, batting strokes, bowling action, fielding, umpire.
- `src/scene.js`, `src/camera.js`, `src/match.js`, `src/stage.js`: what is drawn, from where, the flow from ball to ball, and the frame loop.
- `src/ui/` and `App.js`: screens, scoreboard, touch. `src/sound.js`: audio.
- `tools/`: rebuilds the court, players and sounds. `node tools/sweep.mjs expert` prints what happens at each timing error.

### Keeping it fast on phones

- Sun, sky light and building shadows are ray traced once by `tools/export_court.py` and stored in the court's colours. The phone lights only the players.
- The picture is drawn at 720 pixels across (540 on Low) and stretched to the screen. Auto drops to Low when the menu runs under 45 frames a second.
- Bones live in flat arrays and nothing is created per frame while drawing the players.
- Settings has a frame rate display.

### Not there yet

- You only bat, so a Run Chase starts from a target instead of a first innings.
- The leaderboard is on the phone only. `board()` in `src/career.js` returns plain rows, so an online one can replace it.
- Sounds get quieter with distance but don't come from left or right, because expo-audio can't do that.
- The bowler doesn't dive.
- expo-gl can't load compressed textures, so the pictures are kept small instead.

## Credits

- Made by [Dipesh Sapkota](https://www.dipeshsapkota7.com.np/) ([Dszae](https://github.com/Dszae)).
- Campus model: third-party, MIT licence. This game is unofficial and not endorsed by the campus.
- Bodies: MakeHuman base mesh and clothes, CC0, posed with ara3d (MIT).
- Running and standing movement: the data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

Their licences are in [NOTICE.md](NOTICE.md).
