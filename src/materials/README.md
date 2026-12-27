# Materials (O2)
`ctx.materials.get({ key, id, maps, baked, params, skinned, instanced })`. The same key gives the same material. Light, wetness, mirrors and weather come by themselves; never add a light. All of this works without any map.

**For every id**
- `maps`: `baseColor` (sRGB), `normal` (+Y up), `orm`, `emissive`, `mask`, `height`. `params.tile` repeats them, `params.normalScale` their strength.
- `params.color` (0xRRGGBB as a painter gives it): the colour, or a tint when there is a `baseColor`.
- Vertex colours (attribute `color`, linear) tint and darken by themselves: for occlusion you baked into corners.
- `params.local: 1` for **everything that moves**: the fine patterns then cling to the thing. Already so for canvas, webbing, leather, helmet, visor, rubber, plastic, paper, cardboard, carPaint, aluminium, titanium, copper, fruit, leaf and all that is `skinned`. Timber, steel, iron and brass on a moving machine need it.
- `params.wet` 0..1: how much rain it has taken. 0 under a roof or in a room.
- `params.roughness`, `params.metalness`, `params.detail` (strength of my fine relief, 0 off), `params.nits` with `maps.emissive`, `params.cutout` (alpha of `baseColor`), `params.twoSided: 1`.
- `baked: { sky, lamps }`: light maps on the second UV set, for what stands fixed in the street. Without them it takes light from the probes.
- Numbers that change in play: `material.userData.uniforms.<name>.value`.

| id | what it is | own knobs |
|---|---|---|
| `asphalt`, `block`, `pavement`, `kerb`, `vaultGlass` | wet ground with the true mirror. Not drawn in its own mirror | `water` 0..1 how much of it stands under water (asphalt 0.5), `relief`, `shine`, `mirror: 0` probes only. `maps.height`: 1 high, 0 low; water stands in the low places |
| `castIron` | iron in coats of paint | `chips` 0..1 (0.35), `dirt` 0..1 (0.5) |
| `brick`, `stone`, `plaster`, `timber` | soak up rain | |
| `steel`, `galvanised`, `aluminium`, `titanium`, `copper`, `brass`, `chrome` | bare metals | |
| `carPaint`, `helmet` | paint under clear coat with orange peel | `coat` 0..1, `coatRoughness`, `peel` |
| `rubber`, `plastic`, `cardboard`, `paper`, `fruit`, `leaf` | | |
| `canvas`, `webbing`, `leather` | cloth and hide, weave of 1.2 mm | |
| `shopGlass` | clear pane: the room behind and the street in it. `glass`: a dark window with nobody behind | `density` 0 clear .. 1 black (0.1 / 0.9), `dirt`, `wave`, `solid: 1` not see-through, `color` only tints the glass. Let every pane lean by up to half a degree in the model (`pane()` in art/light/rooms.py), then each mirrors its own piece of the street |
| `visor` | dark, mirrors the street | |
| `helmet`, `visor`, `aluminium` with `params.runs` | drops lie and run on it, in its own space, bent by her speed (S4's `runoff(at, normal, true)`) | `runs` 0 dry .. 1 soaked, changes in play: `material.userData.uniforms.runs.value` |
| `emitter`, `lampGlass` | shines by itself | `nits` (70 / 3500 cd/m2), `kelvin` (2900) or `color`, `root: 1` the picture holds the root of the light, `always: 1` burns also when the street lamps go out |

Bulb 20,000 nits, shade of a lamp 1,500 to 4,000, lit ceiling 300, lit curtain 20 to 60, jet core 50,000. White on the screen begins at about 90.

**For your own shaders**: `ctx.light.kit` (contract), positions in world space. `addLamp`: any number, the nearest eight shine; along -Z of `source` when it has a `cone` (half angle, radians). `addContact(object, halfWidth, halfLength)`.
**Mirror**: a mesh on layer `kit.noMirrorLayer` is left out. Coarse version: `mesh.userData.coarse = geometry` (same attributes, same material), I use it in the mirror. Beyond 40 m you switch yourself.
**Late layer**: `mesh.layers.set(kit.lateLayer)`, premultiplied, `depthTest` on, `depthWrite` off.
