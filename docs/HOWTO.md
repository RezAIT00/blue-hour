# How to work here

BLUE HOUR was built by ten agents at once, each with its own folders (`tools/owners.json`), and the tools are made for that. Alone, `--as ALL` takes every file as it lies on disk.

Everything from the root of the repository. Replace `O5` with your ID. `--as O5` means: everybody else's files as committed on main, plus your own as they lie on disk. A half-finished file of somebody else can never stop you.

`$Q` stands for an optional queue that lets one heavy job (browser, Blender, encoder) run at a time. Leave it empty, or point the variable `GPU_TURNS` at such a script.
```
node tools/check.mjs --as O5                                      types, rules, unit tests. 2 s, no queue
$Q node tools/shoot.mjs --as O5 --shots street,chase              pictures and sheet.png in out/O5/latest, 5 s
node tools/commit.mjs --as O5 -m "O5: what changed"               checks, then commits only your paths. --leave FILE leaves one out
node tools/dev.mjs --as O5                                        live page on your port (5300 + your line in tools/owners.json)
```
You never need `git add`, `stash`, `reset`, `checkout` or `clean`. Two owners with a change that only works together, once both agree: `--as O3,O2`.

## Pictures
```
$Q node tools/shoot.mjs --as O5 --shots-file art/x/my.json --shots a,b --out out/O5/try1   your own cameras, same format as tools/shots.json (ShotSpec in the contract)
$Q node tools/shoot.mjs --as O5 --isolate courier --shots close                            only that module, plus light
$Q node src/core/tools/share.mjs --as O5                         what each part costs against its share (D10): draws, triangles, memory, files. 10 s
$Q node tools/shoot.mjs --as O5 --strip game --from 5 --to 9                               film through the camera of the game: frames, sheet, MP4. The bot plays
$Q node tools/shoot.mjs --as O5 --strip chase --from 5 --to 6 --scale 0.25                 quarter speed
$Q npm run what -- --as O5 --at "chase:960,540"                                            what is at this pixel, and whose
```
More: `--q low|medium|high|ultra`, `--seed 7`, `--size 960x540`, `--backend webgl2`, `--hud`. The last line says GOOD, HAS ERRORS or NOT VALID. **GOOD means no errors, not that it looks right: open the picture.** Put everything you want to see into one command.
In a ShotSpec: `space: "block"` with `block`, `at` is a fixed place of a real block (match shots; `empty: true` shows the bare street), `courier` is measured from her soles, `road` from the road under her. `night`, `rain`, `altitude`, `mode`, `hazard` force a state.

## Speed
```
$Q node tools/play.mjs --as O5 --seconds 20 [--headed] [--runs 10 --speed 4]    bot plays: frame, CPU, GPU, hitches, late shaders, megabytes per picture, restarts, memory
$Q node tools/play.mjs --as O5 --q low --slowcpu 3                              the same with a processor three times slower (the card stays as it is)
$Q node src/core/tools/late.mjs --as O5 --seeds 1,17                            is a shader built or more than 1 MB sent in play?
$Q node src/core/tools/profile.mjs --as O5                                      where the processor's time goes
```
Do not measure beside other jobs.

## Textures
`node tools/ktx.mjs --preset color-hero --out public/objects art/objects/hydrant_c.png` (no queue). Presets: `color-hero` (UASTC, sRGB), `color-far` (ETC1S, a fifth of the size), `normal` (+Y up), `orm` (occlusion, roughness, metalness), `mask`. Edges a multiple of 4 down to 1024. URLs are relative to `public/`: `ctx.assets.texture('objects/hydrant_c.ktx2', 'first', { srgb: true })`. `x.4k.ktx2` beside `x.ktx2` is fetched and faded in by itself.

## Your module
1. `index.ts` in your folder exports `create()` with the type from the end of `src/contracts/index.ts`. **As soon as that file is there it replaces the grey stand-in** in `src/core/grey` (read it, it is a working example of the interface). So commit it when it shows at least as much as the grey one.
2. `create()` builds the object and its public state, without files. Files and GPU objects in `init(ctx)`.
3. `simulate` runs 120 times a second and decides. `render` runs once per picture and only shows: take her place from `ctx.interpolated`.
4. On `runReset` put back everything you keep between steps.
5. `prepare(piece)`: space of the piece, road at y = 0, running to -Z. Share geometry and materials; never build new ones for a piece in play.
6. Randomness: `ctx.random('name')` or `piece.seed`. `Math.random`, `Date`, `performance.now` make two runs differ.
7. Shaders are built before the run, from what stands in the scene then. Whatever comes only later (a broken pane, a second state) needs one hidden small mesh with that material in your `ctx.world`.
8. Noise and tiling in world space: subtract `ctx.originOffset`, the origin jumps every 400 m.
9. Set `needsUpdate = true` on a buffer you change, or it does not move.

## Blender and big jobs
`$Q "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b file.blend -P script.py -- args` (look up the exact folder). At most 3 minutes a turn, bakes in tiles of at most 10 that can go on where they stopped. Scripts in `art/`, big results in `out/`, only what the game loads in `public/`. Outside files: `docs/ASSETS.csv` at once (file,what,source,author,licence,changes,owner).
