# Third-party work

## Campus model and textures (`assets/court`)

From https://github.com/baduneev/thapathali-campus-passport

MIT License

Copyright (c) 2026 Neev Badu and contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Surfaces (`assets/court`)

Concrete, brick, plaster, stone, grass and the pitch mat are photo scans from Poly Haven (https://polyhaven.com), released under CC0: concrete_floor_02, red_bricks_04, white_plaster_02, stone_wall, leafy_grass and hessian_230. `tools/pack_scans.py` made them smaller.

The sky is made from kloofendal_48d_partly_cloudy_puresky and the leaves from island_tree_02, both from Poly Haven (CC0). `tools/pack_nature.py` packed them.

## Players (`assets/players`)

Heads, arms, hands and shirts come from Microsoft Rocketbox (https://github.com/microsoft/Microsoft-Rocketbox), figures Sports_Male_01 to 03. `tools/fit_players.py` fitted them and left out the shirt's prints.

MIT License

Copyright (c) 2020 Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

Trousers, shoes, the umpire's hat and the skeleton come from MakeHuman, released under CC0. They were put together with ara3d 0.34.0 (MIT) and its data package ara3d-data 1.4.0 (CC0). `tools/pack_players.py` packs them and `tools/drape.py` loosens the clothes; the trouser folds from `tools/sew_trousers.py`, shirt numbers and shading are its own work.

The movement data was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

The data is free to use, including in products that are sold, but the movement data itself may not be resold.

## Ball, bat and stumps (`assets/gear`)

Drawn from scratch by `tools/make_gear.py`. The maker's name on the bat is made up.

## Barlow Condensed (font)

Copyright 2017 The Barlow Project Authors (https://github.com/jpt/barlow), SIL Open Font License 1.1.
