# The hydrant close up

Run from the root of the checkout in Git Bash. Source geometry is in millimetres, Blender and both GLBs use metres. Blender +Y is north. In the exported model +Z points towards the street and the two outlets diverge 90 degrees. The foot of a model is the ground plane, with buried geometry below it.

## What is known

* [NYC DEP WM0020, sheet 3](https://www.nyc.gov/assets/ddc/downloads/publications/infrastructure/WATERMAIN_STD_DWGS-2020_1209.pdf#page=3) gives 30 to 36 inches behind the kerb and 3 to 6 inches above grade at the coupling. We used 820 mm and 88 mm to the lower flange.
* [DEP standard specification, section 20.08](https://www.nyc.gov/assets/ddc/downloads/publications/scops/NYCDEPStandard%20Sewer_WaterSpecifications_2022-08-08.pdf#page=80) describes the separate standpipe coupling and nozzle section. [NYC nozzle configuration](https://w2000ww.firehydrant.org/pictures/nyc.html) gives the single 4½ inch and single 2½ inch outlet.
* The rest is estimated from proportions. From [Benoît Prieur, West 56th Street, CC0](https://commons.wikimedia.org/wiki/File:Black_fire_hydrant_Manhattan_(w_56th_Street)_May_2023.JPG) the pentagon is about 56 pixels across, rim 400 pixels, top and foot 785 pixels apart with strong foreshortening. A fitted lens gives an estimated 848 mm to the nut, 308 mm rim and 202 mm pipe. [foxbert, Little Italy, CC BY 2.0](https://commons.wikimedia.org/wiki/File:Little_Italy_Fire_Hydrant.jpg) shows the two outlet profiles and chain from the front. Neither photograph is in the game, bake, nor repo. The number stencil is drawn from line segments, with torn paper in place of the real stickers.
* First position was agreed with O3. Other positions are dressing choices, subject to parking and access. The local solids describe large parts, not the swaying links, beads or individual screw heads.

## Build and repeat

```sh
Q=""   # or a queue that lets one heavy job run at a time
$Q "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup -t 4 --python-exit-code 1 -P art/objects/hydrant.py
python art/objects/enamel.py
$Q node art/objects/pack.mjs hydrant
node tools/check.mjs --as S2
$Q node tools/shoot.mjs --as S2 --shots-file art/objects/shots.json --shots hydrant40,hydrant150,hydrantFoot,hydrantBonnet,hydrantChain --out out/S2/try
$Q node tools/shoot.mjs --as S2 --shots-file art/objects/shots.json --shots hydrantRef --size 960x1280 --out out/S2/try-ref
node art/objects/compare.mjs try
```

1. Author each identified feature in `draw` as a swept strip. Place the seam in a sheltered spot, leave a 6 px margin and allot about two pixels per millimetre along the visible surface at 2K. The barrel occupies 1,348 by 946 working pixels, about 2,000 px/m. Share small fittings' UVs. Each lip gets real profile steps before the long flats. Animate nothing in a fixed blocker.
2. `foundry.py` builds three meshes from this. The master has extra stations at most 3 mm apart along a profile. Normal and occlusion projection use matching parameters so no cage can catch an adjacent part. The ray bake traces a 20 sample cosine hemisphere against the entire master and ground, with a 105 mm limit. The far profile keeps the source UV stations. Inspect the master in `out/S2/hydrant.blend` and the uncompressed blocker in `art/objects/hydrant.glb`.
3. Local Python with NumPy and OpenCV runs `project.py` through the enamel script. Compute curvature, occlusion and the master normals in the game surface's tangent frame. Model wear from curvature, cavities, rain exposure, low-level salt splash, the moving chain and the tool flats. Add the fine cast relief and adhered water. `out/S2/hydrant_wear.png` stores stripped paint, rubbed metal and oxide in RGB. These masks drive the three render maps, so the game need not sample them again.
4. `pack.mjs` writes meshopt and KTX2. The suffix `.4k` means an optional full-resolution replacement in the loader. Here those are 2048², 2048² and 1024². The title loads the 256² versions. Both D16 JSON files are copied into the runtime folder. If changing only the layout, copy both manually without repacking.
5. Both distances share the near model's meshopt node matrix. The far position attribute is brought into its coordinates once for O2's reflection swap. The photo camera selects detail at 40 m. Ground contacts are attached to the chunk and removed on release.
6. For a comparison only, put the licensed 960 px West 56th Street reference in `out/S2/ref/w56.jpg`. Use a fresh folder each round. Open both captures and the pair at full resolution before recording faults.

## Bishop's crook

Use the same Blender command with `art/objects/crook.py`, then `python art/objects/lacquer.py` and `$Q node art/objects/pack.mjs crook`. The ornamental lamp uses [NYC DOT LP-026 sheet 1](https://www.nycstreetdesign.info/sites/default/files/specs/LP-026_1.pdf). From the drawing I used a height of 26 ft ¾ in (7943.85 mm), light centre 21 ft 8 in (6604 mm), return 29 in, arm OD 2⅞ in, 4½ in pipe, access door 5 5/16 by 9 in and two 2 in hinges. I estimated the rest of the flared foot, rolled collars and inner scroll from [Paul Sableman's Lower Manhattan, CC BY 2.0](https://commons.wikimedia.org/wiki/File:Lower_Manhattan_(26196777079).jpg) measured by S5 as r46. No source image is included.

The high model takes part in its own shadow and curvature bake. Each ornamental sector at the foot has one quadrant of UVs repeated four times, about 2,000 px/m. The hatch has its own unwrap. Straight shaft sections share one paint patch. Distant bands and upper ironwork reuse the two collar finishes. The arch and scrolls are swept in their own plane. The opaque geometry is all in the blocker. The glass lathe is instanced on its own at the bake offset. Positions face the street, roadward in local +Z. Initial luminous intensity is estimated from the downward projected area of a 304 mm round diffuser. The photo is a daylight comparison and our game uses its own hour.

For a lamp comparison shoot `lamp40,lamp150,crook`, then in a sibling directory suffixed `-ref` shoot `lampRef --size 1920x2880`. Run `node art/objects/lamp-pair.mjs <directory name under out/S2>`. It only crops the two pictures. It uses the principal point of the original photo, the S5 wet surveyed camera and the same crop for both views.

## Two-way wall connection

Run `standpipe.py` in the same Blender command, then `python art/objects/brass.py` and `$Q node art/objects/pack.mjs standpipe`. The full sizes here are 1024, 1024 and 512. The 384 × 332 mm back plate has its own orthographic unwrap, 768 × 664 at 1K. The camera pair uses `pipeRef --size 1152x768` in the matching `-ref` directory, then `node art/objects/pipe-pair.mjs <directory>`.

* [City of New York, 2013, local law 141, section 4.8.2](https://www.nyc.gov/assets/buildings/local_laws/ll141of2013.pdf#page=1908) gives twin 3 in inlets for the city. Everything outside the nominal diameter is an estimate. The 200 mm spacing, plate ratio, hex fasteners and inlet silhouette come from [Billie Grace Ward's photograph in the Financial District, CC BY 2.0](https://commons.wikimedia.org/wiki/File:MASON_(29536462481).jpg).
* I chose painted red caps and brass with two short retaining chains from the floor-mounted pair in [Gordon Zheng's photograph, CC BY 3.0](https://commons.wikimedia.org/wiki/File:Double_Trouble_(193224551).jpeg). The Fidi photo has green caps. All references stay under out, only for comparison. No marks from the originals.
* On the loading platform of 28–30, the steel sheet is at x = 7.62 − 1.04 and the stiffeners at u = 0.35 and 2.39. The connection sits between them at u = 1.36, on the road side, with its back 12 mm into the sheet. Ground is 0.1076 m above the road at the centreline.

## Checks for the three fixtures

`node art/objects/audit.mjs` compares both copies of the layout, checks the blocker and runtime triangle counts, verifies all mip levels fit inside their KTX2 buffers and reports first and total file sizes. It includes the 256 triangles of the separately instanced glass. The working Blender files and uncompressed bakes only exist under out/S2. `$Q node art/objects/look.mjs v4` captures all the comparison cameras in one browser and makes the three pairs, provided the local reference photos are available. Keep the key unique on every iteration. For the moving shopfront fixtures use `$Q node art/objects/shop-check.mjs shop02`, then check the five views of each hazard in out/S2/shop02, including the approach from 28 m and the underside of the moving hinge.

The last hydrant pass uses an uneven packing lip embedded along a 2% crossfall. Occlusion on that 4 mm transition comes from the aggregate itself, because the visibility plane used for baking has no slope. Sharper, broken wet highlights on the white ridges use the same curvature, grain and corrosion masks as the paint. The short and long drops share a map but differ in loading, neck width, tilt and asymmetry.

After S5's two-view solve the northern lamp moved 2.5 m south and 15 cm towards the road. The archived earlier camera remains fixed for comparisons. Retain LP-026 dimensions and D19 lighting of 3,000 K. The three close cameras moved with the lamp so their distances have not changed.

## Claim check and address

`$Q node art/objects/claim-look.mjs claimG2` stages one real tag on the flight line against houses, shop lighting and by a street lamp. Read detail.png at actual size. A single instanced 35 mm casting has a raised 18 on each face. The hole at the top accepts the hook. Keep the digits upright as seen from each side, including the reverse.png view. The field normals turn by up to 19° on each axis, so a dark window can only cover part of the reflection at a time. On the 12 mm bevel the normals turn from 86° to 13° over four rings. Sample the three ORM texels with linear filtering to blend polished brass at the edge into satin and then into the scuffed, oxidised field. The digits keep the deeper tarnish. The metal has no light of its own. D22 replaced the earlier wire rings and envelopes.

`$Q node art/objects/look.mjs addressG2 --pickups` looks at 36 floor 2 window 6. The diagnostic switches the delivery to done and cycles four sets of fittings on the same opening. The delivery ID chooses both a room from three and a set of tray boards, blind bindings and lantern cage from four. For the actual throw use `$Q node art/objects/handover.mjs handover03 --cost`. It replays O5's G1 input file, records several real frames with delivery state and position, and reads the engine timer for the objects module while playing. With `--cost` the same turn measures an estimate of GPU time for this geometry including the mirror. It holds the chase camera fixed at High 1920 × 1080 and alternates all modules visible and only the object meshes hidden. It records eight medians of 24 frames each, with six warmup frames each time. The difference between the two groups of medians is sensitive to load from other jobs, clock rate and how much of the background is visible. The lamps remain in the scene.

Three real shallow rooms fit between the dark glass and the blind. The light patch on each wall and the diffuser are small half-float textures. The lantern follows the 300 by 150 mm body in the [equipment catalogue](https://www.ircwash.org/sites/default/files/274-95EM-12039.pdf#page=69) with a 120 mm handle for the call at 420 mm. Tank, vent hood and bail positions measured against [Helena Wright's 2015 photograph, CC BY 2.0](https://commons.wikimedia.org/wiki/File:Hurricane_(Kerosene)_Lamp_(19495339491).jpg). Made a new lamp in red enamel with a frosted globe. All this is separate from O3's colour-separated props for baking.

`node art/objects/goods.mjs` writes the seven shop arrangements, only for the offline bake. Each subpart has a closed surface with consistent winding. The queued Blender script `goods-look.py` imports them, checks the footprint and renders a studio contact picture.

## Street groups

Use the root of the repository and the same queued Blender 5.3 background command as above. The food cart uses the [56½ by 35½ inch chassis and 8 inch caster](https://800buycart.com/product/200series/). Its umbrella, individual pots and bent handles are our own. The steel bin follows the [24 inch by 33½ inch receptacle](https://shop.corcraft.ny.gov/corcraftassets/Brochures/WasteReceptacles%26Metal.pdf#page=2). The bicycle has 622 mm bead seats and 35 mm tyres on a 1,040 mm wheelbase. These dimensions are estimates within a [city frame with 700c wheels and 130 mm rear spacing](https://www.johnnysprockets.com/product/fairdale-express-city-bike-441120-1.htm). Do not copy its design. The post box, newspaper boxes, crates, litter bags, board and fittings are estimated from the street photographs, not surveyed. Use the references in docs/ASSETS.csv only to look at local comparisons. None of the meshes or texture maps contains a picture from outside.

For the two ironwork scales see [NPS tech note, page 2](https://home.nps.gov/orgs/1739/upload/tech-note-glass-02-sidewalk-vault-lights.pdf#page=2) for the 38.1 mm lenses on one bay of the vault top and [Manhattan tree grating plan](https://upload.wikimedia.org/wikipedia/commons/6/6f/A_street_tree_system_for_New_York_City%2C_borough_of_Manhattan_.._%28IA_streettreesystem00coxl%29.pdf) for the 4 ft by 6 ft 2 in opening a foot from the kerb. The grating and the two-panel bay of lights follow O3's 2% crossfall. The paired brass door pulls in handles.glb now fit the narrow stiles of No. 36 and selected addresses from the survey. The coil is on the iron loading platform of Nos. 28–30 at 1.0284 m above the street centre. Those positions depend on O3's geometry.

1. Use `node art/objects/layout.mjs` to write all four D16 files and the repeatable cameras in shots.json. This preserves the registered castings and the original test views. The wide shots reserve a clear sightline to the centre of Nos. 28–30.
2. `python art/objects/pages.py` draws the wear, material and OpenGL slope tiles into out/S2. Run `$Q node art/objects/pack.mjs yard` for the KTX stage, using .4k for the streamed replacement. One material and one set of pages cover all new models. Corner colour carries the dye. Most tiles represent a patch 24 cm wide. Large flat surfaces let this stretch and rely on the material's overlaid detail.
3. `node art/objects/yard.mjs --raw` writes uncompressed shading points to out/S2/yard. Run `$Q "$BLENDER" -b --factory-startup -t 6 --python-exit-code 1 --python art/objects/occlude.py`. The script casts 24 cosine-weighted rays in the outward hemisphere of every vertex, taking account of all nearby parts and caching by a hash of silhouette and normals. In the tree crown above 1.8 m those rays travel 1.18 m through the leaves. There is also a falloff from the open tips to the shaded trunk. The sheltered canopy and pitched canvas shed the continuous film of water, keeping the moisture in their own roughness map. The leaves on the tree and planter have a single surface with the material set to draw both sides. That keeps the polygon count low enough for a curve on the outside of the blade.
4. `node art/objects/yard.mjs` folds this occlusion into linear vertex dye, writes the plain metre-scale blockers to art/objects and stores both levels in yard.glb with 8 bits per channel of linear dye. The low meshes receive their own occlusion pass. `node art/objects/audit.mjs` checks the shared files once. Use `$Q node art/objects/yard-look.mjs east02` for the street, optionally adding a comma-separated list such as `yardCart,yardBoard`. That test also verifies finite bounds and no instance buffer uploads for the static batches on two further simulation steps.

For a photo check, keep the four licensed references under out/S2/ref. Run `node art/objects/pairs.mjs east03` after capturing yardLetters, yardNews, yardMessenger and yardVendor. The crops are for comparison only. Each name, angle and scale is fixed in these two scripts. With yardTree selected the street tool also records the stock chase frame and the CPU timings for the inspection.

For a change in the placement of an existing type, repeat step 1 and `node art/objects/clearance.mjs --walk`, then the pictures. The walk report gives possible lines down the two pavements in metres of Canal to Grand, with 70 cm left for an umbrella. It looks only at the fixed objects, so check moving parts and the camera separately. If the lighting grid already exists, tell O2 what moved.

## Suspended tools and origin shifts

A common clip hangs 277 mm above the pickup point. Two halves of a thin steel cable sag from the walls and carry a short line. Over a crossing they reach diagonally to the nearer corners. The hanging tool turns about the clip. The cable stays when the player takes it. The left-hand lever, seven iris blades, brass dial and shutter case form one batch. The winding on a green bobbin has two exposed tails. For Second Skin the cape has a transparent pleated skirt, hood and sleeves in one batch and an opaque yoke, cuffs, binding and snaps in another. Only the three moving tools and their lines use the game's helpers array. The span, clip and tool have no collision.

Use `$Q node art/objects/tools-look.mjs tools04` to look at all three tools at 1, 10 and 30 m. The first nine shots stage one tool in a fixed place. Inspect far.png at native size. It puts the 10 and 30 m crops one above the other. The last picture uses the game bot, seed 14 and the actual origin shift beyond 400 m. The world moves the direct children of a module. The moving batch therefore clears its own parent translation when its children are repopulated with new world matrices. Fixed batches ride on their own piece. See shift.test.ts for three complete shifts and the common hook height.

## Tree detail and the loading view

In trees.mjs the water pulls the inner leaves down 20 to 60 degrees. Retain the fresh upward shoots on the outside of the crown so the bounding box and sphere stay fixed. The midrib arches above the chord from stem to tip. The damp leaf ridges come from tile 12. Tree and cart both use objects.shelter so upward faces keep their own roughness. The tree grate is part of that same mesh.

The far branches follow the same splines. Every leaf has one triangle at distance and a bent blade up close. Give a blade and its coarse counterpart the same stage number from 1 to 24. In the transition region the renderer selects a contiguous run from a shared index buffer containing both meshes. At 28 mm the tree changes over the 8 m centred on 28 m. Longer lenses move the change outward. Inspect `$Q node art/objects/yard-look.mjs stages yardStages23,yardStages25,yardStages27,yardStages29,yardStages31,yardStages33` and `$Q node tools/shoot.mjs --as S2 --shots-file art/objects/shots.json --shots crownNorth,crown54,crown66,crown28,chase --size 1920x1080 --out out/S2/northG2`.

Keep the first block constant across seeds. The opening gravel uses the rotations for seed 1 of the original run. All later blocks scatter only on a change of seed. If a placement or a mesh in the opening view changes, tell O1 to retake the loading photograph. To check a different pedestrian clearance use `node art/objects/clearance.mjs --walk 5.76 .45` for centre 5.76 m from the middle of the street on each side and 45 cm each way.

Use `$Q node art/objects/cost.mjs cost02` for four rounds of High at 1920 × 1080, holding both the clock and the camera fixed. The difference between the full and hidden medians estimates the cost of the object set. Omitting smaller groups isolates the expensive ones but the differences do not add up, especially on a shared card. In a quiet minute add `--quiet` after the folder name. This takes eight balanced quartets of full and hidden passes, each with four warmup and sixteen timed frames. Quote the median of the eight paired differences in cost.json. The lights and simulation stay on throughout.

## Work under the umbrella

Use the recipe for the street groups above. The lower portion of atlas tile 1 contains the pressed stainless steel, the upper strip remains unprinted zinc. Tile 13 carries the beverage wraps, vendor slip and woven towel under the plain plastic. All strokes, digits, paper and reflectance are generated in counter.py. Diameters and positions of the labels are set by service.mjs. Align each seam to a vertex of its bottle to keep the label outside the faceted glass. The bulb uses the lamp glass already in the block batch and an attached cone of light. The gas, lamp, folded paper, spring tongs, baked knots, seasoning, display and drops fit in the cart's single surface.

After changing just geometry run `$Q node art/objects/bench.mjs service03 yardVendor,yardGas,yardCounter,yardTowel,yardDrip cart`. This regenerates the raw data, bakes changed meshes, exports, audits, captures views and puts the comparison with the licensed cart reference in out/S2/service03. Use `$Q node art/objects/handover.mjs edgesAfter --edges` for her live lens and `node art/objects/edges.mjs edgesAfter` to assemble crops from the same frames beside reference photographs. The inputs of edgesBefore are held fixed. Those columns show the same metres of play. The references are in daylight and from their own angles.

## Last delivery and the door

Use `node art/objects/stations.mjs --doors` and `--walk` before choosing a place. These read the actual height of the sill and positions of the glass, jambs and steps from the street survey. `node art/objects/layout.mjs` resolves the measured openings, builds both copies of the solids and placements and regenerates the shot list. Coordinates in inspect() are relative to the model, looking from local positive Z. The camera is reversed on that axis in shots.ts.

The [square dairy case](https://www.milkcratesdirect.com/square-milk-crates-4-gallon-16-quart/white-square-milk-crate) is 13 × 13 × 11 inches. The [hand truck](https://www.lavexproducts.com/product/257SBHT500/) is 20⅞ × 49⅝ inches, on 10 inch tyres, with a 7½ × 18 inch nose. Only the dimensions come from the catalogues. The chain falls over the lower frame and locks around one wheel. The broom rests just outside the upper lip of the stack. A second pair has the opposite hand. The new paper, lettering and dial occupy the lower part of tile 14 on the cart sheet.

Pavement follows profile(x), the gutter follows the crossfall at 4.049 m. Mounted parts use the level of the sill or the platform of that particular doorway. The doormat at 36 sits on the raised ribs of the cellar plates, another 14.5 mm above the foot of the front. The clearance tool checks every vertex of every model against the flight lane and looks for overlaps using projected bounds. A canopy, a sign and the arm of a crook may overhang things in the gutter. Check possible contacts at the height where the boxes overlap.

## The two blocks and crossings

Use `node art/objects/sightline.mjs` for a CPU check of the exported meshes. It prepares both blocks and crossings twice and reports visible fixed geometry in 160 views. Add `--measure` to both yard.mjs and sightline.mjs for a trial with plain occlusion under out/S2/yard. Once baked, `--trial` on yard.mjs uses the real occlusion, also under out/S2/yard. Compare the packed downloads in audit.mjs. The 22 m sections must be shorter than twice the individual reach. Otherwise a near strip could split the visible distant indices in two. Section positions use a signed 16 m unit, so verify bounds before adding a wider corner.

For the dozen close views at 1440 × 900 run `$Q node art/objects/yard-look.mjs twelve dozen`. Run `node art/objects/focus.mjs` after changing a model, then `node art/objects/layout.mjs`. The twelve close cameras keep the aim points from the old views. The lens sits 400 mm from the nearest surface of the featured mesh inside the 16 by 10 picture. The centre ray may go through a gap in a chain or coil. The report gives the original minimum, the adjusted one, then the centre ray in metres. That is the street and its fixtures. To see the edges in the full game use the replay above. Keep the dates and the lighting revision with the pictures.

The mailWet camera at the end of shots.json comes from tools/critic/match.json. The yard inspection resets to the full game at 1920 × 1080 for it. Compare with the same lens in out/O3/e3/wet.png. For the other side of the same box, use yardMailBack, and yardMailEnd for the handle. Each cone is built from rings of exactly the same radius where the vinyl meets the tape. Check the white bands in both yardBand and mailWet. The first uses the close mesh. The second looks down the block at the coarser one.

## Repeat the G2 checks

A changed shape needs a vertex bake. A change to roughness alone can skip the colour and slope encodes. Use the following from the repository root. Each line beginning with $Q is a separate turn. If the first minute runs out before the views, use the separate yard-look command. The first command requires Blender and the local Python used by the other bakes.

```sh
$Q node art/objects/bench.mjs final dozen,yardMailBack,yardMailEnd,yardMailMetre,yardBand,yardBark,yardVendor,yardLetters,mailWet post,cart --orm-only
$Q node art/objects/yard-look.mjs final dozen,yardMailBack,yardMailEnd,yardMailMetre,yardBand,yardBark,yardVendor,yardLetters,mailWet
node art/objects/wet.mjs final
$Q node art/objects/fittings.mjs Final claim cast
$Q node art/objects/fittings.mjs Final address shops
$Q node art/objects/fittings.mjs Final tools wet ride
node art/objects/wet.mjs wetFinal
node art/objects/edges.mjs rideFinal
$Q node src/core/tools/share.mjs --as S2
$Q node src/core/tools/late.mjs --as S2 --q high --seeds 1 --seconds 5 --all
```

The camera at one metre and all twelve close views use the nearest visible surface. Run `node art/objects/focus.mjs` to check their distances. The ride uses `handover.mjs rideFinal --edges --trace`. This records all the draw calls from the primary camera on every frame. Remove `--trace` for just the fifteen pictures.

`wet-pair.png` compares the reference street and the full game at the current exposure. Below are crops of the old and new box, cones and tree at the same resolution. `box-pair.png` shows the side with the key and slot and the narrower end nearest the camera. Neither comparison belongs in the game or the repository. The printed slips come from tile 14. The hatch on that end, the lid on the back opposite the slot and the low ventilation panel face different ways. Place the box by its contact plane. Contact prints and the solid list both affect the ground after the street bake. A box enclosing all four feet of a board also darkens the pavement *between* the feet.

The two mounts of the LOFTS sign and the canvas hem use the same transforms as their collision boxes. Artwork lives in shop.ts. Turn and height use hanging.ts. Keep the holes, tape and loose threads in the hem beside the grazing shape. Use the view above the stock chase shot for the letter heights and awning end in silhouette. In the claim-check comparison the upper strip is the third G1 film and the lower strip is the new replay. Check that a newly collected tag leaves the neighbours in place. A claim check has one instance slot for its entire life.

## Counter, board and gutter

Use this turn from the repository root to rebuild the printed sheets, both levels of the changed meshes, the placement and camera lists, and the views for inspection. Pick a fresh output name each time. The last line is needed only if the bake lasted over a minute and `bench` skipped the photographs.

```sh
SHOTS=closeCart,yardKnot,yardCounter,yardVendor,closeBoard,yardBoardFoot,yardHinge40,yardGutter,yardSpill,yardSilt
$Q node art/objects/bench.mjs bread01 "$SHOTS" cart --pages
$Q node art/objects/tools-look.mjs cape01
$Q node art/objects/yard-look.mjs bread01 "$SHOTS"
```

The cart already has its own instance batch. Give it the same maps with the rain film switched off under the umbrella. Otherwise any surface looking up receives the full smooth coat, even at very low settings. Keep the steel and drink labels glossy in the finish sheet. The centre of the long split on the pretzel lies at pixel (368,455) of tile 14. Along the dough, U runs from tail to tail. At half of V the normal faces up. The salt is geometry. Change its count only after measuring the cans and the bottles together with the cart.

Tile 14 has 32 rows of plain grit for small parts, a gap, a strip of oak in rows 39 to 119, paper stock below and dough at the lower right. The fifth entry of a printed rectangle rotates the crop so local height runs along the grain. The mark left by water at the foot of the sign lives near column 48. Check it with yardBoardFoot and check the edges from yardHinge40.

The four slates occupy the quadrants of tile 15, in reading order coffee, flowers, soup and keys. The drawings use the same stroke function as the original price, now with individual rub marks and leans. Edit chalk.py and pages.py together. Rebuild with `python -B art/objects/pages.py` and the yard pack step above. In slates.ts, assign one design per surveyed board. Keep every repeat at least 60 m away, including across crossings. The lettering and oak offsets are the only changes to each view of the original frame. Its positions, indices, material, bounds and draw groups are shared. Inspect both faces and the distant street. The opening flower stall is already in the merged coarse mesh.

The unpatched lenses in hardware.mjs take their scuffed surface from the upper part of tile 3. Keep these samples clear of the standing water used on the postbox below row 354. Inspect the sky in wet and the putty and scratches in closeVault.

The 30 m sleeve comparison puts three views of the cape above the same street after the collected cape has cleared from the temporal filter. All six are centre crops at one image pixel per screen pixel. The hem and cuff returns are opaque parts sewn into the transparent skin. The old and new seams must meet without sharing faces.

The mixed gutter pocket contains its own leaves. Keep the wristband, filters, slip and lid on the same page and in the same draw. The low mesh keeps only the leaves and lid. The original placement and solid for the lid locate it on the road side of the kerb.

## Contact on the food cart and cardboard

The top of the right steel lid has just four vertices across its flat surface. After reading the stored occlusion, `trayContact` in `contact.mjs` interpolates the existing steel at 35 points inside that plane. The perimeter stays intact. The row centres follow the spring tongs in `service.mjs`. If the tongs move, move the centre line with them. The fine mesh gains 70 triangles when packed, so the raw list for occlusion reads 24,920 and the finished cart reads 24,990.

The top cardboard liner and its tape use a colour falloff in `refuse.mjs`. The coordinates are relative to the base of the open carton. Both contacts are vertex colours. To adjust their strength use `node art/objects/yard.mjs` with the existing occlusion cache, then `node art/objects/audit.mjs`. Check `closeCart` and `closeCardboard` at full size.
