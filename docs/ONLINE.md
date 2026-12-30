# Online play: what exists and what is missing

The game has no server. Nothing in the app claims to be online, and every mode works without a connection. This page lists what is ready in the code and what someone has to set up before any online feature can be built.

## Ready now

- `board(history, kind)` in `src/career.js` turns saved innings into plain leaderboard rows. An online board can send the same rows from a server.
- A save is one JSON document with a version number. `repair()` checks every field of whatever it is given, so it can also check a save that came from a server.
- Players can already share a match summary through the phone's own share sheet (`summary()` in `src/career.js`). It needs no account.
- A ball can be replayed exactly from its seed and the player's inputs (the tapes in `src/match.js`). A server running `src/physics.js` could replay a score to check it. None of the rules or physics files touch the screen.

## Needed first

1. A Supabase or Firebase project, owned by whoever runs the game. Supabase is the closer fit: Postgres tables, row level security and sign-in in one place.
2. Sign-in providers. Google needs an OAuth client in Google Cloud. Apple sign-in needs a paid Apple Developer account.
3. A private release key for Android. Google sign-in is tied to the signing key, and releases use the public debug key today.
4. A privacy policy and a way to delete an account. Google Play asks for both once there are accounts.

## Then build

| Feature | Tables | Rules |
| --- | --- | --- |
| Accounts | `profiles(id, name)` | A player can edit only their own row. Clean names with `cleanName()` on the server too. |
| Cloud saves | `saves(user_id, version, data, updated_at)` | Private to the owner. When phone and server differ, keep the higher of each career total and join the histories. |
| Leaderboards | `scores(user_id, mode, level, overs, score, tapes, checked)` | Players can't write here directly. A server function replays the tapes and stores the score only if it matches. |
| Friend challenges | `challenges(from_id, to_id, seed, mode, level, overs, results)` | Only the two players can read it. Both get the same seed, so they face the same bowling. |

A tape lasts only as long as its ball today. Saving all of a game's tapes is the first change the leaderboard needs. The server also needs the same version of the physics as the player, so store the app version with each score.

Never put a service key in the app. Anything packed into an APK can be read.
