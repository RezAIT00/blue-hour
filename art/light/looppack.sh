#!/bin/sh
# Writes the bake out/O2/bake/<name> as the game loads it. No card, two minutes. sh art/light/looppack.sh <name>
O=out/O2/bake/$1; T=out/O2/bake/$1.pack
rm -f $T/*.bin
node art/light/looppack.mjs $O $T && node --no-warnings art/light/squeeze.mjs --from $T --to $T --info $T/info.json || exit 1
# Finished pages share these files with public/ (hard links): put new ones in their place, never write into them.
for q in cg:canalGrand bs:broomeSpring; do
  ls $T/${q%%:*}_* > /dev/null 2>&1 || continue
  mkdir -p public/light/${q##*:} && cp --remove-destination $T/${q%%:*}_* public/light/${q##*:}/ && rm $T/${q%%:*}_*
done
cp --remove-destination $T/* public/light/loop/
