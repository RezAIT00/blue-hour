/**
 * BLUE HOUR shared contract. Everything the modules know of each other stands here.
 *
 * Units: metres, seconds, radians, kilograms. Light: 1 = 10,000 cd/m2 or lux.
 * World axes: x to her right, y up, she flies towards -Z (that is north, up Greene Street, so +x is the EAST side with the even numbers;
 * O3 confirms this from the survey). x = 0 is the middle of the road and her line of flight.
 * Never write y = 0 for the road: ask `ctx.street`. Never use her world position for "how far": use `distance`. The origin moves every 400 m.
 */
import type { AnimationClip, Camera, Matrix4, Object3D, Quaternion, Scene, Texture, Vector3 } from 'three';
import type { Node, NodeMaterial, WebGPURenderer } from 'three/webgpu';

export type Quality = 'low' | 'medium' | 'high' | 'ultra';
export type Side = 'left' | 'right'; // left = west = -x, right = east = +x
/** What a foot, a jet or a drop meets. */
export type Surface =
  | 'asphalt' | 'block'                // Belgian block of the road
  | 'pavement' | 'ironPlate' | 'vaultGlass' | 'puddle'
  | 'castIron' | 'steel' | 'timber' | 'cloth' | 'cardboard' | 'glass' | 'brick' | 'rubber' | 'body';

// ---------- The courier ----------

/**
 * `ready`: stands and waits for the first press. `launch`: from the ground into the air, about 0.3 s. `fly`: burning or coasting. `fall`: button up,
 * going down. `land`: from the last 0.25 s before the ground until the first full step. `run`: on her feet. `hit`: thrown by a hazard, no control.
 * `down`: the run is over, she lies, kneels or hangs where she stopped.
 */
export type CourierMode = 'ready' | 'launch' | 'fly' | 'fall' | 'land' | 'run' | 'hit' | 'down';

/** Written by the game (O5) in `simulate`. Read-only for everyone else. In `render` use `ctx.interpolated` for place and turn. */
export interface CourierState {
  /** Root of the rig: the point between her soles when she stands. Her middle is about 1.0 m above it. World space. */
  readonly position: Vector3;
  /** Heading and the small lean the game gives. The big lean of the body belongs to the animation (O4). */
  readonly orientation: Quaternion;
  readonly velocity: Vector3;
  readonly speed: number;              // along the street, m/s, 9 to 18
  readonly distance: number;           // metres since the run began, never reset by the origin
  readonly altitude: number;           // metres of `position` above the road under her
  readonly mode: CourierMode;
  readonly modeTime: number;           // seconds in this mode
  readonly burning: boolean;           // the button
  /** What the turbines really give, 0 to 1: rises and falls behind the button. Jets, sound, light and downwash follow this one. */
  readonly thrust: number;
  /** Shaft speed, 0 to 1. Slower than thrust. Never 0 in play: it idles at about 0.35. For sound, gauge and haze. */
  readonly spool: number;
  readonly grounded: boolean;
  readonly surface: Surface;           // under her feet, or straight below her
  /** Seconds until her soles meet the ground if nothing changes, or null while she rises. Legs and hand get ready with it. */
  readonly landsIn: number | null;
  /** From the touch until the run is over, or until she is free again with Second Skin. She stops at the surface, she never enters it. */
  readonly hit: {
    readonly hazard: number;           // HazardSpec.id, -1 for something that belongs to the street
    readonly point: Vector3;           // world, on the surface
    readonly normal: Vector3;          // out of the surface, towards her
    readonly speed: number;            // m/s against the surface at the touch
    readonly surface: Surface;
    readonly time: number;             // seconds since the touch
    readonly forgiven: boolean;        // Second Skin took it: she staggers and flies on
  } | null;
  readonly wetness: number;            // 0..1, spray and rain on suit and visor
}

export type BodyPart =
  | 'helmet' | 'chest' | 'pelvis' | 'pack' | 'parcel' | 'upperArmLeft' | 'upperArmRight' | 'foreArmLeft' | 'foreArmRight' | 'handLeft' | 'handRight'
  | 'thighLeft' | 'thighRight' | 'shinLeft' | 'shinRight' | 'footLeft' | 'footRight';
/** One piece of her body as it is drawn. World space, refreshed in `simulate` of the courier (O4). */
export interface BodyCapsule { readonly part: BodyPart; readonly a: Vector3; readonly b: Vector3; readonly radius: number }
export type Joint =
  | 'helmet' | 'visor' | 'chest' | 'pelvis' | 'handLeft' | 'handRight' | 'kneeLeft' | 'kneeRight' | 'footLeft' | 'footRight' | 'toeLeft' | 'toeRight' | 'parcel';
/** What the drawn body does, for game, camera, effects, light and sound. Implemented by O4. */
export interface CourierVisual {
  /** Every part of her that can meet something. The game tests hits with these and nothing else. */
  readonly body: ReadonlyArray<BodyCapsule>;
  joint(name: Joint, out: Vector3): Vector3;      // drawn world place in this picture
  /** Mouth of a jet and where it blows, drawn world place in this picture. */
  nozzle(side: Side, position: Vector3, direction: Vector3): void;
  readonly footSlipCm: number;                    // running mean over the last 10 planted steps
}

// ---------- The street ----------

/** The two real blocks. Every other one is a later gift. */
export type BlockId = 'canalGrand' | 'broomeSpring';
export type CrossingId = 'grand' | 'spring';
/** A thing with a real place on the street, metres from the start of its block. x as in the world, y above the road there. */
export interface Spot { readonly name: string; readonly at: number; readonly x: number; readonly y: number; readonly side: Side }
/** A window with an open hatch. `y` is the middle of the opening. */
export interface HatchSpot extends Spot { readonly width: number; readonly height: number }
/** Where a hazard may hang or stand, so that it is held by something real. */
export interface AnchorSpot extends Spot { readonly for: ReadonlyArray<HazardKind> }
/** Where light comes from that lies on her and on the road: a street lamp, or a lit shop front. `at`, `x`, `y` is its middle, `width` along the street (0 for a lamp). */
export interface LightSpot extends Spot { readonly kind: 'lamp' | 'shop'; readonly width: number }
/** Measured by O3. Pure data, there as soon as `create()` has run, without a file, so that the game can plan and test without a picture. */
export interface PieceLayout {
  readonly length: number;             // building line to building line of the cross streets for a block, the cross street between them for a crossing
  readonly rise: number;               // metres it climbs from start to end
  readonly kerb: { readonly left: number; readonly right: number };       // x of the kerb edges
  readonly fronts: { readonly left: number; readonly right: number };     // x of the building lines
  readonly hatches: ReadonlyArray<HatchSpot>;
  readonly anchors: ReadonlyArray<AnchorSpot>;
  /** So that the game hangs brass where it can shine, and leads her low past lit shops. Only what is lit in the standing street. */
  readonly lights?: ReadonlyArray<LightSpot>;
  /** Edges that water drips from, for S4's drops and S1's sound. Sorted by `at`, from the numbers the fronts are built with (O3). */
  readonly ledges?: ReadonlyArray<LedgeSpot>;
}
/** `at` the middle along the piece, `width` along the street, `x` the wall it hangs on, `y` the edge the water leaves, `out` how far it stands out. */
export interface LedgeSpot { readonly kind: 'landing' | 'awning' | 'cornice'; readonly side: Side; readonly at: number; readonly width: number; readonly x: number; readonly y: number; readonly out: number }
export interface StreetLayout {
  readonly blocks: Readonly<Record<BlockId, PieceLayout>>;
  readonly crossings: Readonly<Record<CrossingId, PieceLayout>>;
}

/**
 * The endless street is a row of pieces: block, crossing, block, crossing. Written by the game (O5), at least 260 m ahead of her and 60 m behind.
 * Whatever stands always in the same place of a block (fronts, road, lamps, parked cars, baked light) depends on `block` or `crossing` only and is kept
 * on the card for good: a piece that comes again is the same meshes at another place. Only hazards, hatches, tokens and small things differ by `seed`.
 */
export interface StreetPiece {
  readonly id: number;
  readonly seed: number;
  readonly block: BlockId | null;      // one of the two is set
  readonly crossing: CrossingId | null;
  readonly startDistance: number;      // metres of the run
  readonly length: number;
  /** From the space of the piece (x right, y up, road at its start at y = 0, the piece runs to -Z) to the world. The engine keeps it right. */
  readonly entry: Matrix4;
  readonly hazards: ReadonlyArray<HazardSpec>;
  readonly deliveries: ReadonlyArray<DeliverySpec>;
  readonly tokens: ReadonlyArray<TokenSpec>;
  readonly helpers: ReadonlyArray<HelperSpec>;
}

export interface GroundHit {
  height: number;                      // world y of the visible surface
  normal: Vector3;
  surface: Surface;
  wetness: number;                     // 0..1
  waterDepth: number;                  // metres of standing water above `height`
}
/** The street as it is drawn. Implemented by O3. Cheap: called 50 times a step. World space. */
export interface StreetQuery {
  ground(x: number, z: number, out: GroundHit): boolean;   // false where there is none
  /** Height of the road's middle at these metres of the run, world y. */
  roadHeight(distance: number): number;
  /** Everything fixed that she or a loose thing can meet, in the space of the piece. The same array as long as the piece lives. */
  solids(piece: StreetPiece): ReadonlyArray<SolidShape>;
}

// ---------- Hazards: one description for looks, hits and planning ----------

export type HazardKind =
  | 'hoist'          // pallet swinging on a rope from a roof beam (S3)
  | 'gondola'        // window cleaner's gondola going up and down (S3)
  | 'scaffoldPole'   // scaffold with a pole sticking out over the road (S3)
  | 'tailLift'       // lorry with an open tail lift (S3)
  | 'drone'          // delivery drone on a fixed route (S3)
  | 'trafficLight'   // swinging on its wire over a crossing (S3)
  | 'hangingSign'    // big shop sign on a bracket (S2)
  | 'awning'         // torn awning beating in the wind (S2)
  | 'steam'          // column from a cover, throws her up (S4)
  | 'pigeons';       // a flock that rises in front of her (S4)
export interface HazardSpec {
  readonly id: number;
  readonly kind: HazardKind;
  readonly at: number;                 // metres of the run, its middle
  readonly x: number;                  // its middle, metres right of the middle of the road
  readonly y: number;                  // its middle at rest, metres above the road
  readonly side: Side;                 // the side of the street it is held from
  readonly travel: number;             // metres it moves to either side of its middle, 0 when it stands still
  readonly period: number;             // seconds of one full movement
  readonly phase: number;              // 0..1, where it is in the movement at the start of the run
  readonly size: number;               // 1 = as built
  readonly seed: number;
  readonly anchor?: AnchorSpot | null; // the spot it hangs from, null when it needs none (drone, steam, pigeons) or the street names none
}
/** `box`: `a` middle, `b` half sizes, `turn`. `capsule`: from `a` to `b`. `sphere`: `a`. In the space of its part. */
export interface SolidShape {
  readonly kind: 'box' | 'capsule' | 'sphere';
  readonly part: number;               // index into HazardModel.parts, 0 for the street
  readonly a: Vector3;
  readonly b: Vector3;
  readonly turn?: Quaternion;
  readonly radius: number;             // of capsule and sphere, rounding of a box
  readonly surface: Surface;
}
/**
 * What a kind of hazard is. The builder of its looks delivers it from `create()`, without files, and draws the thing with the same `pose`.
 * So what collides is what one sees. The shapes are 2 to 4 cm smaller than the drawn thing, in the player's favour, never larger.
 */
export interface HazardModel {
  readonly kind: HazardKind;
  readonly parts: ReadonlyArray<string>;
  readonly shapes: ReadonlyArray<SolidShape>;
  /** `solid` stops her. `lift` throws her up and does not end the run. `graze` slows and shakes her. */
  readonly effect: 'solid' | 'lift' | 'graze';
  /**
   * Where every part is at `time` seconds of the run, in the space of the hazard: origin on the road under (x, at), x right, y up, -Z ahead.
   * Pure: the same spec and time give the same places, forwards, backwards and in slow motion. `out` has one matrix for each part. No allocation.
   * A part may be scaled along its own axes (a rope that gets longer). Then the ends of a capsule and the half sizes of a box scale with it, a radius does not.
   */
  pose(spec: HazardSpec, time: number, out: ReadonlyArray<Matrix4>): void;
  /** Lowest and highest metres above the road that are closed at `time`, for planning and the bot. */
  closed(spec: HazardSpec, time: number, out: { low: number; high: number }): void;
}

/** An address: a lit window with an open hatch. Pass it at its height and the parcel goes in. */
export interface DeliverySpec { readonly id: number; readonly hatch: HatchSpot; readonly at: number; readonly state: 'open' | 'done' | 'missed' }
export interface TokenSpec { readonly id: number; readonly at: number; readonly y: number; readonly taken: boolean }
/** Long Exposure slows time, Second Skin forgives one hit, Coil draws tokens to her. */
export type HelperKind = 'longExposure' | 'secondSkin' | 'coil';
export interface HelperSpec { readonly id: number; readonly kind: HelperKind; readonly at: number; readonly y: number; readonly taken: boolean }

// ---------- The run ----------

export type TimeOfNight = 'blueHour' | 'night' | 'firstLight';
/** Written by the game (O5). */
export interface RunState {
  /** `ready`: title or start line. `flying`: from the first press. `over`: she has been stopped. */
  readonly phase: 'ready' | 'flying' | 'over';
  readonly score: number;
  readonly best: number;               // metres
  readonly tokens: number;
  readonly deliveries: number;
  readonly multiplier: number;
  readonly helper: { readonly kind: HelperKind; readonly left: number; readonly length: number } | null; // seconds
  /** Second Skin is worn and not used up. */
  readonly shielded: boolean;
  /** 1, less during Long Exposure. The engine multiplies the clock with it. */
  readonly timeScale: number;
  /** 0 blue hour, 1 full night, 2 first light, with everything between. The light (O2) follows it. */
  readonly night: number;
  /** 0..1, how hard it rains. */
  readonly rain: number;
  /** From the workshop. */
  readonly turbine: number;            // 0, 1, 2
  readonly finish: number;
  /** 0 oxblood, 1 the second colour. The workshop changes these three only in phase `ready`, also while `input.pause`: read them in `render`. */
  readonly jacket?: number;
}

// ---------- Light, air ----------

/** The one truth about light and weather. Owned by O2, written in `render` before anyone else draws. */
export interface LightState {
  readonly night: number;              // as in RunState, smoothed
  /** Weights of the two baked layers in this moment. */
  readonly sky: number;
  readonly lamps: number;
  readonly wetness: number;            // 0..1 of the street
  readonly rain: number;               // 0..1
  readonly exposure: number;
  /** Share of the tier's own size at which the scene is drawn, 0.6 to 1. The engine writes it to hold 60 pictures a second on a slow card. */
  fineness?: number;
  /** Missing only in the stand-in. */
  readonly kit?: LightKit;
}
/** The same light for shaders that others write themselves. World space, valid in every shader stage. */
export interface LightKit {
  /** vec3: sky, lamps and bounced light on a surface that moves (probes). Fixed things have it baked: ask for a material. */
  irradiance(position: Node, normal: Node): Node;
  /** vec3: what a smooth or wet surface mirrors from this direction. */
  radiance(position: Node, direction: Node, roughness: Node): Node;
  /** vec3: the open sky in this direction. */
  sky(direction: Node): Node;
  /** vec3: light on drops, steam and smoke at this place, scattered towards the camera. */
  scatter(position: Node, viewDirection: Node): Node;
  /** A lamp that moves or flickers: jets, headlights, drones. `candela` and the place of `source` may change every picture. */
  addLamp(source: Object3D, options: { candela: number; radius: number; color: readonly [number, number, number]; cone?: number }): MovingLamp;
  /** Soft dark patch where a loose thing stands on or near the ground. */
  addContact(source: Object3D, halfWidth: number, halfLength: number): { strength: number; remove(): void };
  /** Objects on this layer are blended after temporal filter and motion blur (drops on the lens, thin spray). */
  readonly lateLayer: number;
  /** vec3: the finished picture behind the late layer at this place of the screen, for heat haze. Only for things in the late layer. */
  behindLate?(uv: Node): Node;
  /** Both layers of one baked light map, `<folder>/<atlas>.sky.bin` and `.lamps.bin`, opened by hand where the card cannot read BC6H. */
  lightMaps?(assets: AssetLoader, folder: string, atlas: string, size: number, group?: LoadGroup): Promise<{ sky: Texture; lamps: Texture }>;
  /** Objects on this layer do not show in the mirrored picture of the wet ground (tiny things, the inside of rooms). */
  readonly noMirrorLayer: number;
}
export interface MovingLamp { candela: number; remove(): void }

/** Wind and what her jets do to the air. Owned by S4. Signs, awnings, cloth, puddles, paper, sound and steam all read this. */
export interface AirState {
  readonly wind: Vector3;              // m/s in the street, slow gusts
  /** Where the jets press on what lies below. `strength` 0 when she is high or the jets idle, 1 a hand above the ground at full burn. */
  readonly downwash: { readonly centre: Vector3; readonly strength: number; readonly radius: number; readonly surface: Surface };
  /** Wind, downwash and the push of her passing at a place, m/s. No allocation. */
  velocityAt(x: number, y: number, z: number, out: Vector3): Vector3;
  /** vec3, the same for shaders. Missing in the stand-in. */
  velocity?(position: Node): Node;
  /** vec2: how far rings of rain and downwash tilt the normal of standing water here, along world x and z. The wet ground (O2) adds it before it normalises. Missing in the stand-in. */
  ripple?(position: Node): Node;
  /** vec3 to add to a surface's normal, in the space of the arguments: drops that run down paint and glass, and their trails (S4). Before a car's own normal is turned into the world. Missing in the stand-in. */
  /** `onCourier`: position in her rest pose, metres, +y up, +z behind her; the drops bend with her speed. */
  runoff?(position: Node, normal: Node, onCourier?: boolean): Node;
  /** Water that still runs off roofs and ledges (S4), renewed 120 times a second: the hardest it rained, seconds since then, how hard it rains now, how much is left up there (0 to 1). */
  readonly drains?: { readonly peak: number; readonly since: number; readonly rain: number; readonly left: number };
}

// ---------- Events ----------

export interface GameEvents {
  /** Back to the start line. Everybody clears what they keep between steps, or two runs with one seed differ. */
  runReset: { seed: number };
  /** The first press. Always follows a `runReset`, at once on a restart. */
  runStarted: { seed: number };
  burnStarted: { position: Vector3 };
  burnEnded: { position: Vector3 };
  tookOff: { position: Vector3; surface: Surface };
  landed: { position: Vector3; surface: Surface; force: number };             // force 0..1
  footContact: { foot: Side; position: Vector3; normal: Vector3; surface: Surface; force: number };  // from O4, at the moment the sole is down
  footLift: { foot: Side; position: Vector3 };
  /** She will reach a hazard in `inSeconds`. Sent once for each, early enough to hear it (1.5 s). */
  hazardAhead: { hazard: number; kind: HazardKind; position: Vector3; inSeconds: number };
  nearMiss: { hazard: number; kind: HazardKind; position: Vector3; missedBy: number };
  hit: { hazard: number; kind: HazardKind | 'street'; part: BodyPart; position: Vector3; normal: Vector3; speed: number; surface: Surface; forgiven: boolean };
  /** A limb touches something after the hit, or a hand the ground. From O4, for grit, water and sound. */
  touched: { part: BodyPart; position: Vector3; normal: Vector3; surface: Surface; speed: number };
  lifted: { hazard: number; position: Vector3 };                              // steam threw her up
  broke: { what: 'glass' | 'crate' | 'sign' | 'drone' | 'cardboard'; hazard: number; position: Vector3; velocity: Vector3 };
  parcelThrown: { delivery: number; from: Vector3; to: Vector3; seconds: number };
  delivered: { delivery: number; position: Vector3; streak: number };
  deliveryMissed: { delivery: number; position: Vector3 };
  tokenTaken: { token: number; position: Vector3; streak: number };
  helperTaken: { helper: HelperKind; position: Vector3 };
  helperEnded: { helper: HelperKind };
  jobDone: { job: string };
  pieceEntered: { piece: number; block: BlockId | null; crossing: CrossingId | null };
  /** She has stopped moving for good. */
  runOver: { distance: number; score: number; tokens: number; deliveries: number; best: boolean };
  /** From a menu. The engine changes the level between two pictures. */
  qualityRequested: { quality: Quality };
  /** `turbine`: the machine that is being tried in the workshop. */
  menu: { sound: 'move' | 'press' | 'back' | 'buy' | 'refused' | 'shutter'; turbine?: number };
  originShifted: { offset: Vector3 };
}
export interface EventBus {
  on<K extends keyof GameEvents>(type: K, fn: (e: GameEvents[K]) => void): () => void;
  emit<K extends keyof GameEvents>(type: K, e: GameEvents[K]): void;
}

// ---------- Materials and files ----------

export type MaterialId =
  | 'asphalt' | 'block' | 'pavement' | 'kerb' | 'castIron' | 'brick' | 'stone' | 'timber' | 'steel' | 'galvanised' | 'aluminium' | 'titanium' | 'copper' | 'brass' | 'chrome'
  | 'glass' | 'shopGlass' | 'lampGlass' | 'vaultGlass' | 'carPaint' | 'rubber' | 'plastic' | 'cardboard' | 'paper' | 'plaster'
  | 'canvas' | 'webbing' | 'leather' | 'helmet' | 'visor' | 'fruit' | 'leaf' | 'emitter';
/** ORM packs occlusion, roughness, metalness in R, G, B. Height is 0..1 in its own map. */
export interface SurfaceMaps { baseColor?: Texture; normal?: Texture; orm?: Texture; height?: Texture; mask?: Texture; emissive?: Texture }
export interface MaterialRequest {
  /** Materials are cached by key. The same key always returns the same instance. */
  key: string;
  id: MaterialId;
  maps?: SurfaceMaps;
  /** Baked light of the street: second UV set, two layers. Without it the material takes its light from probes. */
  baked?: { sky: Texture; lamps: Texture };
  /** Numeric knobs that O2 documents for each id in src/materials/README.md. */
  params?: Readonly<Record<string, number>>;
  skinned?: boolean;
  instanced?: boolean;
}
/** Owned by O2. Nobody else makes a lit material without O2's written agreement. */
export interface MaterialLibrary { get(request: MaterialRequest): NodeMaterial }

/** `first`: before the title shows, 60 MB for everybody together. `stream`: while the title stands. */
export type LoadGroup = 'first' | 'stream';
export interface AssetLoader {
  gltf(url: string, group: LoadGroup): Promise<{ scene: Object3D; animations: AnimationClip[] }>;
  texture(url: string, group: LoadGroup, options: { srgb: boolean; repeat?: boolean }): Promise<Texture>;
  buffer(url: string, group: LoadGroup): Promise<ArrayBuffer>;
  json<T>(url: string, group: LoadGroup): Promise<T>;
}

// ---------- Input ----------

/** What the player wants during one step. */
export interface InputState {
  readonly burn: boolean;              // held
  readonly confirm: boolean;           // starts a run, and restarts one. The engine acts on it
  readonly pause: boolean;             // true for as long as the game should stand still (pause, settings, photo mode). The engine acts on it
  /** Back to the start line: `runReset`, then she waits there in phase `ready`. No `runStarted`. The engine acts on it. */
  readonly home?: boolean;
  /** The player's volumes, 0 to 1. Not part of a run. */
  readonly audio?: { readonly all: number; readonly music: number; readonly effects: number };
}

// ---------- Frame, context, modules ----------

/** Blended between the last two steps before each `render`. Use this in `render`, never CourierState.position, or she shakes. */
export interface InterpolatedState { readonly position: Vector3; readonly orientation: Quaternion; readonly distance: number }
/** Set by tools, null in play. */
export interface ForcedState {
  readonly night: number | null;
  readonly rain: number | null;
  readonly mode: CourierMode | null;
  /** The first piece of the street. */
  readonly block: BlockId | null;
  /** Only this kind of hazard comes. */
  readonly hazard: HazardKind | null;
  /** She holds this altitude, the button does nothing. */
  readonly altitude: number | null;
  /** The bare street for match shots: the game plans no hazards, tokens and deliveries, and she is not drawn. */
  readonly empty: boolean;
  /** From the workshop, and a helper that is with her from the start. Missing or null in play. */
  readonly turbine?: number | null;
  readonly finish?: number | null;
  readonly jacket?: number | null;
  readonly helper?: HelperKind | null;
}
/** Photo mode. Written by the camera (O5) in `render`, read by the light (O2). While it is on, everything stands still and a picture may take as long as it likes. */
export interface PhotoState {
  readonly on: boolean;
  readonly focus: number;              // metres from the lens
  readonly aperture: number;           // f-number, 1.4 to 16. The focal length is the camera's own
  /** Stops brighter or darker than the game, -2 to +2. Missing: 0. */
  readonly exposure?: number;
}
export interface FrameInfo {
  readonly dt: number;                 // fixed step, 1/120 s
  readonly renderDt: number;           // simulated seconds between two pictures, shrinks in slow motion, 0 while paused
  readonly time: number;               // simulated seconds since the run began. In `render` the moment between two steps. HazardModel.pose takes this
  readonly frame: number;
  readonly alpha: number;
}
/**
 * Somebody on the pavement whom one could hear now (O4, for S1). Always the same few objects, written anew with every picture; `id` stays with the person.
 * `x` as everywhere, `ahead` metres before her (behind: negative), `gait` 0 to 1 with the heels at 0 and 0.5 and -1 for one who stands,
 * `shoe` 0 soft, 1 hard, 2 boot, `glance` how far the head is turned towards her, radians.
 */
export interface PersonNear { readonly id: number; readonly x: number; readonly ahead: number; readonly gait: number; readonly shoe: 0 | 1 | 2; readonly umbrella: boolean; readonly glance: number }
export interface GameContext {
  readonly quality: Quality;
  /** What the settings may offer on this browser. With WebGL 2 there is only Low: the shaders of more take so long to build there that Windows takes the card away. */
  readonly qualities: ReadonlyArray<Quality>;
  readonly random: (stream: string) => number; // seeded. Math.random is banned in src
  readonly events: EventBus;
  readonly input: InputState;
  readonly interpolated: InterpolatedState;
  readonly forced: ForcedState;
  readonly courier: CourierState;
  readonly courierVisual: CourierVisual;
  readonly run: RunState;
  readonly pieces: ReadonlyArray<StreetPiece>;
  readonly layout: StreetLayout;
  readonly street: StreetQuery;
  /** Every kind that a module delivers. A kind that is missing is not planned. */
  readonly hazards: ReadonlyMap<HazardKind, HazardModel>;
  readonly light: LightState;
  readonly air: AirState;
  /** Within 18 m of her, the nearest first. Missing while nobody is drawn. */
  readonly people?: ReadonlyArray<PersonNear>;
  readonly camera: Camera;
  readonly materials: MaterialLibrary;
  readonly assets: AssetLoader;
  /** Compute passes and render targets only. Nobody but O2 changes the renderer or draws to the screen. */
  readonly renderer: WebGPURenderer;
  readonly scene: Scene;
  /** Your own group. Everything in it moves along when the origin shifts. */
  readonly world: Object3D;
  /** Sum of all origin shifts of this run. World position minus this never jumps: use it for noise, tiling and wind in shaders. */
  readonly originOffset: Vector3;
  readonly photo?: PhotoState;
  /** The picture that stands there, once more as finely as this tier draws, as PNG without the screens. Takes a third of a second. */
  photograph?(): Promise<Blob>;
}
export interface GameModule {
  readonly name: string;
  init(ctx: GameContext): Promise<void>;
  /** 120 times a second. The same seed and inputs give the same run. No allocation. */
  simulate?(ctx: GameContext, f: FrameInfo): void;
  /** Once per picture. Only shows. */
  render?(ctx: GameContext, f: FrameInfo): void;
  setQuality?(q: Quality): void;
  dispose(): void;
}

/**
 * Each folder's index.ts exports `create()` with the type given here. Until it exists, a grey stand-in from src/core/grey runs in its place.
 * Order of init, simulate and render: light, input, game, courier, street, objects, machines, people, fx, camera, ui, audio.
 */
export interface LightModule extends GameModule {            // O2 src/render
  readonly light: LightState;
  readonly materials: MaterialLibrary;
  /** Draws the finished picture. Called last. */
  draw(ctx: GameContext, f: FrameInfo): void;
  /** Builds every pipeline `object` needs in your passes, without drawing it. null means the whole scene. */
  compile(ctx: GameContext, object: Object3D | null): Promise<void>;
}
export interface InputModule extends GameModule {            // O5 src/game/input
  sample(out: { -readonly [K in keyof InputState]: InputState[K] }): void;
}
export interface GameRules extends GameModule {              // O5 src/game
  readonly courier: CourierState;
  readonly run: RunState;
  readonly pieces: ReadonlyArray<StreetPiece>;
  /** Plays when a tool asks for the bot: presses the button as a good player would. Without it a simple one of the core plays. */
  readonly pilot?: { sample(ctx: GameContext, time: number, skill: number): boolean };
}
export interface CourierModule extends GameModule { readonly visual: CourierVisual }   // O4 src/courier
/** Dresses the pieces of the street. Same piece, same result. `prepare` never works longer than 4 ms without a pause. */
export interface PieceDresser {
  /** Resolve with an object in the space of the piece. The engine places it, moves it with the origin, shows and removes it. Share geometry and materials between pieces. */
  prepare(piece: StreetPiece): Promise<Object3D>;
  release(id: number): void;
}
export interface WorldModule extends GameModule, PieceDresser { readonly hazards?: ReadonlyArray<HazardModel> } // S2 src/world/objects, S3 src/world/machines, O4 src/people
export interface StreetModule extends WorldModule { readonly layout: StreetLayout; readonly query: StreetQuery }  // O3 src/world/street
export interface FxModule extends WorldModule { readonly air: AirState }               // S4 src/fx
export interface PeopleModule extends WorldModule { readonly near?: ReadonlyArray<PersonNear> } // O4 src/people
export interface CameraModule extends GameModule { readonly photo?: PhotoState }       // O5 src/camera
// ui: O5 src/ui, audio: S1 src/audio are plain GameModules

/** One entry of tools/shots.json or of a --shots-file. */
export interface ShotSpec {
  readonly name: string;
  /**
   * `courier`: from her soles, x right, y up, z ahead. `road`: from the road under her. `street`: from the road at `at` metres of the run.
   * `block`: the same at `at` metres from the start of `block`, for match shots. The run then begins with that block.
   */
  readonly space: 'courier' | 'road' | 'street' | 'block';
  readonly block?: BlockId;
  readonly at?: number;
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
  readonly focalLengthMm: number;      // 36 mm across the width of the picture
  readonly rollDegrees?: number;
  /** Lens moved up or down as a share of the picture's height, as architects do to keep walls upright. */
  readonly shiftY?: number;
  readonly time: number;               // simulated seconds after the run began
  readonly night?: number;
  readonly rain?: number;
  readonly mode?: CourierMode;
  readonly altitude?: number;
  readonly hazard?: HazardKind;
  /** Leaves her and all hazards out of the picture, as in the photograph. */
  readonly empty?: boolean;
}

/** window.__bluehour, for tools and tests. */
export interface TestHarness {
  ready: Promise<void>;
  load(options: { seed: number; quality?: Quality; inputs?: string; forced?: Partial<ForcedState> }): Promise<void>;
  step(frames: number): Promise<void>;
  shot(name: string): Promise<void>;
  bot(enabled: boolean): void;
  /** Show only these modules (by name), with light. null restores everything. */
  isolate(modules: ReadonlyArray<string> | null): void;
  timeScale(scale: number): void;
  eventLog(): ReadonlyArray<{ time: number; type: keyof GameEvents; data: unknown }>;
  stats(): {
    fps: number; frameP95Ms: number; drawCalls: number; triangles: number; textureMB: number; footSlipCm: number; distance: number;
    /** Largest number of megabytes sent to the card in one picture of play, and the mean. */
    uploadMaxMB: number; uploadMeanKB: number;
  };
}
