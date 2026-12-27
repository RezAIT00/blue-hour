#!/bin/sh
# The whole proof anew: shapes, shapes for the game, light, files. sh art/light/all.sh [samples] [passes]
set -e
B="${BLENDER:-C:/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
# GPU_TURNS: the path of a queue script that lets one heavy job run at a time. Without it the commands run directly.
Q=${GPU_TURNS:+node $GPU_TURNS --name bluehour-O2 --}
O=out/O2/bake/proof
"$B" -b --factory-startup -P art/light/front.py -- $O.blend 2>&1 | grep -E "rror|Saved|texels"
"$B" -b $O.blend -P art/light/export.py -- --out public/light/proof 2>&1 | grep -E "MB|rror" &
mkdir -p out/O2/bake/old && [ -d $O ] && mv $O out/O2/bake/old/proof-$(date +%H%M%S)
until $Q "$B" -b $O.blend -P art/light/bake.py -- --out $O --minutes 2.4 --samples ${1:-48} --passes ${2:-1} 2>&1 | tee -a out/O2/bake.log | grep -E "LEFT|rror" | tee /dev/stderr | grep -q "LEFT 0"; do sleep 1; done
node art/light/pack.mjs $O public/light/proof
wait
