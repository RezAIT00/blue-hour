# sheets -> public/courier. bash art/courier/ktx.sh [names]
cd "$(dirname "$0")/../.."; M=out/O4/work/maps; P=${P:-public/courier}
one() { node tools/ktx.mjs --preset $1 --out $P/$2 $3 $4 $M/$5.png > /dev/null && ls -la $P/$2 | awk '{print $5,$9}'; }
# small: colour and roughness of the first picture, third word: its relief. The large ones come a few seconds later.
both() { n=$1; small=$2; rel=${3:-$2}; one color-hero ${n}_c.4k.ktx2 --rdo 3 ${n}_c & one normal ${n}_n.4k.ktx2 --rdo 2.4 ${n}_n & one orm ${n}_orm.4k.ktx2 --rdo 4 ${n}_orm & wait; tiny color-hero ${n}_c.ktx2 $small 3 ${n}_c & tiny normal ${n}_n.ktx2 $rel 2.6 ${n}_n & tiny orm ${n}_orm.ktx2 $small 4.5 ${n}_orm & wait; }
tiny() { node tools/ktx.mjs --preset $1 --out $P/$2 --size $3 --rdo $4 $M/$5.png > /dev/null && ls -la $P/$2 | awk '{print $5,$9}'; }
for n in ${@:-jacket ochre trousers metal helmet hide webbing}; do case $n in
 ochre) tiny color-hero ochre_c.ktx2 2048 3 ochre_c;; # the second colour of the jacket: folds and wax come from the first
 jacket) both jacket 1024 2048; tiny orm jacket_orm.4k.ktx2 2560 2.5 jacket_orm;; trousers) both trousers 1024;; metal) both metal 1024;; helmet) both helmet 512;; hide) both hide 512;;
 *) one color-hero ${n}_c.ktx2 --rdo 1.5 ${n}_c & one normal ${n}_n.ktx2 --rdo 1 ${n}_n & one orm ${n}_orm.ktx2 --rdo 2 ${n}_orm & wait;;
esac; done
