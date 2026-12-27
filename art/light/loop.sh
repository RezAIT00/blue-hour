#!/bin/sh
# The light of the whole street anew from what stands in the game now. About four minutes. sh art/light/loop.sh <name> [--things 1] [--samples 96]
# A new <name> begins from nothing (out/O2/bake/<name>), a known one goes on where it stopped. Then sh art/light/looppack.sh <name> puts it into public/.
B="${BLENDER:-C:/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
# GPU_TURNS: the path of a queue script that lets one heavy job run at a time. Without it the commands run directly.
Q=${GPU_TURNS:+node $GPU_TURNS --name bluehour-O2 --}
N=$1; shift
O=out/O2/bake/$N
mkdir -p $O
[ -f $O.json ] || node art/light/scene.mjs $O | head -1
until $Q "$B" -b --factory-startup -P art/light/loop.py -- --in $O --out $O --minutes 1.8 "$@" 2>&1 | tee -a $O.log | grep -aE "LEFT|rror" | tee /dev/stderr | grep -q "LEFT 0"; do sleep 1; done
date
