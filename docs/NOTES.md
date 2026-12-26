# Working notes (read first, keep short)

**Direction (from the player):** the original apartment stays: same layout, same colours, richer surfaces. No flat procedural 2D art; everything is a real model, a scan or a Blender render. No lantern over the kitchen table.

## Map
- `src/main.js` boots; `src/play/life.js` is the endless loop: walk, pick a recipe on the fridge, cook, walk again. `?play=1` skips the menu, `?play=opening` runs the intro, `?nomenu&hold` is a still room for pictures.
- `src/play/walker.js` first person (collision read from the real meshes), `src/play/room.js` everything touchable, `src/core/scope.js` undoes one dish completely, `src/core/pointing.js` fast picking (BVH).
- `src/world/surfaces.js` all surface finishes. `relay()` gives a mapped material one of the hero scans (`public/assets/surf/hero_*`, made by `tools/make_hero_textures.py` from `assets_src/hires`, Poly Haven 2k). `finish()` adds wear, chips, floor grime, per-tile glaze.
- Everything the room shows must be loaded before the room is finished: it photographs itself for reflections, and a missing normal map there turns the whole screen black.
- Hands: `tools/make_hands.py` (sculpt, weights, sleeve) then `tools/blender/build_hands.py` give `hands.glb`; `src/play/hands.js` watches what moves (`arc()` announces it) and puts a hand on it. New prop: add a line to `HOLD`. Something held still: `game.hands?.keep(obj, 'Egg')`, then `drop(obj)`.
- Kitchen light: `apt.pendant` / `pendantFill` (at the ceiling, no fixture), switched by `Switch_Main` / `Switch_Genkan`. The Pendant_* meshes are hidden, still in the GLB.

## Test kit (software GL here: the first look at a view takes ~15 s)
- `npx vite --port 5173`, then `node tools/drive.cjs serve 1280 720 &`, `goto "?q"`, `snap out.jpg 2`, `eval js`, `logs`.
- `tools/views.sh DIR stove pantry table side tatami floor genkan bed`: fixed viewpoints. `tools/bot.js`: in-page test hands. Cooking and the intro wait on real time as well as stepped time.

## Next
Hands: check kneading, knife, piping, baking and plating (only egg, whisk, pin, tray, packets, basket and spatula were looked at). One full dish start to finish. Then dorayaki recipe, Dorayaguys and tanuki, title and loading, cooking demo route, contract intro and landlord, scroll, market and the rest of the brief.
Open question for the player: is the landlord Daifuku the tanuki, or somebody new?
