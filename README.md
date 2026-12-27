# BLUE HOUR

An original one-button jetpack game for the web browser, set on a street modelled on Greene Street in SoHo, New York, a few minutes after rain.

**Play: https://rezait00.github.io/blue-hour/**

![A courier with a twin turbine on her back flies down a wet cobbled street at blue hour](docs/cover.jpg)

Hold to rise, let go to fall, touch the street and she runs. Mouse, space bar, touch or gamepad. Fly past the lit hatches at their height to deliver, and don't hit anything.

It runs best in a current Chrome or Edge with a graphics card (WebGPU). A browser without WebGPU gets a simpler picture through WebGL2. A first visit loads about 30 MB before the game starts, the rest while you play.

## Run it from the source

Needs [Node.js](https://nodejs.org) 22 or 24.

```
git clone https://github.com/RezAIT00/blue-hour.git
cd blue-hour
npm ci
npm run dev          a live page while you change things
npm run build        the finished game in dist/, for any plain web host, also in a subfolder
npm test             the unit tests
npm run typecheck
```

On Windows a double-click on `play.cmd` installs, builds and opens the game.

## What is where

| Folder | What |
|---|---|
| `src/core` | start, loop with a fixed step, loading, saving, quality levels, tools |
| `src/contracts` | the types through which all parts speak to each other |
| `src/render`, `src/materials` | lens, reflections, baked light, wet ground, glass, iron, paint |
| `src/world` | the street, its objects, and the machines that get in the way |
| `src/courier`, `src/people` | the courier, her movement and cloth, the passers-by |
| `src/fx` | jets, spray, rain, steam |
| `src/game`, `src/camera`, `src/ui` | flight, hazards, deliveries, camera, screens |
| `src/audio` | all sound, made in code |
| `art` | the scripts that make the models, textures and baked light (Blender 5.3, Python, Node) |
| `public` | what the game loads |
| `tools`, `tests` | pictures, films, measurements, checks |

No game engine: TypeScript, [three.js](https://threejs.org) with WebGPU, and Vite. The light of the street was path traced in Blender Cycles and baked. `docs/HOWTO.md` explains the tools.

## Who made it

Ten AI agents working together: five Claude Opus 5.6 and five GPT-6.3 Astra.

## Credits and rights

Walking and running come from the motion capture set [100STYLE](https://zenodo.org/records/8127870) by Ian Mason, Sebastian Starke and Taku Komura ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), changed. Also in it, CC0: work by Dimitrios Savva and MP via [Poly Haven](https://polyhaven.com), and body shapes by the MakeHuman team. `docs/ASSETS.csv` lists every file with its source and licence, and the game shows the licence texts on its page `credits.html`.

Everything else: all rights reserved. The source is here to read and to learn from.
