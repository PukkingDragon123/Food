#!/bin/sh
# tools/views.sh OUTDIR name... : pictures of the flat from fixed places (needs drive.cjs with ?nomenu&hold)
O=$1; shift; cd "$(dirname "$0")/.."
v() { case $1 in
  stove) echo "1.75,0.45,1.42,1.55,2.9,0.95,52";; pantry) echo "1.75,1.0,1.35,0.2,2.1,1.0,52";; table) echo "1.5,0.35,1.35,1.6,1.4,0.68,46";;
  side) echo "1.35,1.95,1.4,2.9,0.1,1.0,54";; tatami) echo "3.75,0.75,1.35,6.4,2.2,0.7,56";; floor) echo "2.75,0.5,1.35,2.65,2.6,0.25,50";; genkan) echo "2.35,1.35,1.42,0.6,0.0,0.98,50";; bed) echo "3.8,2.5,1.3,6.2,0.5,0.6,56";; esac; }
for n in "$@"; do c=$(v $n); timeout 50 node tools/drive.cjs eval "(()=>{const g=window.game,c=[$c],B=(x,y,z)=>new THREE.Vector3(x,z,-y);g.walker&&g.walker.leave();g.rig.parallax=0;g.rig.breath=0;g.rig.set(B(c[0],c[1],c[2]),B(c[3],c[4],c[5]),c[6]);return 1})()" >/dev/null; timeout 55 node tools/drive.cjs snap "$O/$n.jpg" 2; done
