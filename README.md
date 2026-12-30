# Court Cricket

A batting game for Android and iOS, played on the basketball court at Thapathali Campus. Your stumps stand by the hoop in front of the badminton court. The Library is on your left, H Block on your right.

## Rules

- You bat only. The boundary is the painted rectangle of the basketball court.
- Only the front line scores: over it on the full is 6, after a bounce is 4. Shorter hits are 2 or 1, and a ball stopped by the far hoop is 2.
- Over either side line, towards the Library or H Block, is out. So is a ball hit behind you.
- You get 6 balls to hit a six. Every six gives you 6 fresh balls. If 6 balls go by without one, the innings ends.
- One dot ball and you're out. That includes a miss, a block and a ball you leave.

Swipe up to loft the ball, down to keep it on the ground. The bat starts moving as soon as the swipe does, about 0.16 s before it meets the ball.

## Install it on Android

Download the APK from [Releases](https://github.com/Dszae/court-cricket/releases/latest) on your phone and open it. Android asks you to allow installs from your browser the first time.

There is no iPhone download. Apple only allows installs from a signed build, which needs a paid Apple Developer account. On an iPhone, use Expo Go as below.

## Run it from the code

    npm install
    npx expo start

Install Expo Go on the phone, join the same Wi-Fi and scan the QR code.

## Make a release

Raise `version` and `android.versionCode` in `app.json`, then push a tag:

    git tag v1.0.2
    git push origin v1.0.2

GitHub Actions runs the tests, builds the APK and attaches it to a release. It is signed with the Android debug key, which is fine for trying it out but not for the Play Store.

The Android code shrinker stays off in `app.json`: it strips the class behind expo-gl's 3D view and the app crashes on launch.

## Code

- `src/physics.js`: ball flight, bounce, swing, spin, bat contact and the rules. No screen code, tested with `npm test`.
- `src/people.js`: player skeletons, bowling action, batting strokes, umpire signals.
- `src/match.js`: the scene, camera and flow from ball to ball.
- `App.js`: touch, scoreboard, sound.
- `tools/`: rebuilds the court from the campus model, the players and the sounds. `node tools/sweep.mjs` prints results for each timing error.

## Credits

- Campus model: [thapathali-campus-passport](https://github.com/baduneev/thapathali-campus-passport), MIT, © 2026 Neev Badu and contributors. This game is unofficial and not endorsed by the campus.
- Bodies: MakeHuman base mesh and clothes, CC0, posed with ara3d (MIT).
- Running and standing movement: the data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

Their licences are in [NOTICE.md](NOTICE.md).
