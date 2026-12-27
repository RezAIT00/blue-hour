#!/bin/sh
# Bakes O3's canalGrand anew from out/O2/bake/canalGrand.blend (copy of art/street/bake/proof.blend) with the lamps of art/light/lamps.mjs. sh art/light/street.sh
B="${BLENDER:-C:/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
# GPU_TURNS: the path of a queue script that lets one heavy job run at a time. Without it the commands run directly.
Q=${GPU_TURNS:+node $GPU_TURNS --name bluehour-O2 --}
O=out/O2/bake/canalGrand
until $Q "$B" -b $O.blend -P art/light/bake.py -- --out $O --minutes 2.4 --samples 48 --passes 1 --sizes cg_28:2048,cg_ground:2048 --lamps $O.lamps.json 2>&1 | tee -a out/O2/bake-cg.log | grep -aE "LEFT|rror" | tee /dev/stderr | grep -q "LEFT 0"; do sleep 1; done
node art/light/pack.mjs $O public/light/canalGrand 2>&1 | tail -3 | cut -c1-200
date
