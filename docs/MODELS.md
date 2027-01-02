# Models and pictures

How to replace a player or change the campus, and what the files must hold.

## Players

`tools/players/recipe.mjs` describes the three people for ara3d, which writes one GLB each. Then:

    python tools/pack_players.py <folder with the GLBs> batter

Run it once for each of `batter`, `bowler` and `umpire`, one at a time, because each needs over a gigabyte of memory. Then run `python tools/drape.py` once. It loosens the trousers, hangs the shirt outside them and redraws the folds. It writes four files to `assets/players`.

Last, give them the photo-scanned heads, arms, hands and shirts. This needs the `.fbx` and `.tga` files of Sports_Male_01 to 03 from github.com/microsoft/Microsoft-Rocketbox in one folder:

    node tools/read_fbx.mjs <folder>
    python tools/fit_players.py <folder>
    python tools/sew_trousers.py

It works on the packed files and marks them, so a second run does nothing. To run it again, restore the files from before it first.

A GLB from somewhere else works if it has:

- One skin with Mixamo bone names (Hips, Spine, Spine1, Spine2, Neck, Head, LeftArm and so on), including three bones for each finger and `LeftEye` and `RightEye`. At most four bones a corner.
- A resting pose with the arms out to the sides, feet on y = 0, facing +z, in metres.
- An `idle` clip. The bowler's file also needs `run`, `walk` and `cheer`, which the others borrow.
- Separate parts for skin, hair, eyes, shirt, trousers and shoes, so the kit can be recoloured.
- 15,000 to 18,000 triangles. The packer also makes a list with about half as many for Low and Medium.

What the packer writes:

- `<name>.bin` and `.json`: 36 bytes a corner. Position, picture place, normal, kit colour, what the spot is (cloth, skin, hair, eye, shoe), four bones and their weights.
- `<name>-skin.jpg`: 2048 pixels, colour in sRGB. The umpire's is 1024.
- `<name>-relief.jpg`: 1024 pixels. Slopes in red and green. Blue is how solid the hair is, or the printed number on a shirt.

## Campus

    python tools/export_court.py ../repo

This reads the Campus Passport model and takes about three minutes. The houses beyond the campus wall are invented, to stand for the city around it. Everything inside the wall comes from the model.

- `court.bin`: 32 bytes a corner. Position, picture place, normal, colour with sky light, and the place in `court-sky.jpg`.
- `court-sky.jpg`: how much sky each spot on a wall can see.

The sky and the leaves come from Poly Haven: `python tools/pack_nature.py <sky.hdr> <folder with island_tree_02 as tree.gltf>`. `export_court.py` overwrites `leaf.png`, so run this after it.

`export_court.py` leaves the four trees with round crowns. Run `python tools/grow_trees.py` after it to grow their branches and twigs. It marks `court.json`, so a second run does nothing.

## Ball, bat and stumps

`python tools/make_gear.py` draws the pictures. The shapes are in `src/people.js` (bat) and `src/scene.js` (ball and stumps). Their sizes must match `src/config.js`, because the physics uses those.

## Limits

- Pictures are JPG or PNG. expo-gl 58 can't upload compressed textures on a phone, so each one takes four bytes a pixel in graphics memory, plus a third for the smaller copies.
- Android finds packed files by name without the extension, so no picture may share a name with a `.bin` file.
