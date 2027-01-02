# Working notes (read first, keep short)

**Direction (from the player):** the original apartment stays: same layout, same colours, richer surfaces. No flat procedural 2D art; everything is a real model, a scan or a Blender render. No lantern over the kitchen table.

## Map
- `src/main.js` boots; `src/play/life.js` is the endless loop: walk, pick a recipe on the fridge, cook, walk again. `?play=1` skips the menu, `?play=opening` runs the intro, `?nomenu&hold` is a still room for pictures.
- `src/play/walker.js` first person (collision read from the real meshes), `src/play/room.js` everything touchable, `src/core/scope.js` undoes one dish completely, `src/core/pointing.js` fast picking (BVH).
- `src/world/surfaces.js` all surface finishes. `relay()` gives a mapped material one of the hero scans (`public/assets/surf/hero_*`, made by `tools/make_hero_textures.py` from `assets_src/hires`, Poly Haven 2k). `finish()` adds wear, chips, floor grime, per-tile glaze.
- Everything the room shows must be loaded before the room is finished: it photographs itself for reflections, and a missing normal map there turns the whole screen black.
- Hands: `tools/make_hands.py` (sculpt, weights, sleeve) then `tools/blender/build_hands.py` give `hands.glb`; `src/play/hands.js` watches what moves (`arc()` announces it) and puts a hand on it. New prop: add a line to `HOLD`. Something held still: `game.hands?.keep(obj, 'Egg')`, then `drop(obj)`.
- Less hands, by request: hands only come in for whole-hand moves (`BIG` in `src/play/hands.js`: tray, basket, pin, plates, treat, doors, kneading while pressed). `hands.few = false` shows them everywhere. Everything finer is the tool, the pointer and a gauge.
- Gauges: `src/ui/qte.js`. `SkillDial` (zones in real units, food pictures that melt into one another, a plate with the reading, `cheer(read())`), `Meter` (a cookie row: by progress, or one cookie per piece), `WhiskRing`, `EggDial`. All are in `overlay.gauges` and vanish when a dish is left. Pictures: `build_ui3d.py -- pointer dough slab bakes mixes`, then `node tools/ui/pack.mjs NAME..`.
- The dorayaki (pointer, loading screen, later the Dorayaguys): `tools/ui/dora.py faces body` sculpts him as one piece of dough and pipes the face, `build_ui3d.py -- pointer chase` lays it on photographed skin and renders him. **Decided by the player: one face only, two round dots and a short straight line, as chocolate, as simple as possible.** No other expressions, eye shapes, brows, blush or tube arms; moods are how he moves (`src/ui/pointer.js`). The arm's tip is the hot spot.
- Interface style, decided by the player: whittled wood, cosy, real materials. `tools/ui/craft.py` carves (walnut = caramel oak, brass = maple trim, enamel = milk paint, `paper`, `bark`, `leaf`, `pawprint`), `build_ui.py` lights it, `tools/ui/pack.mjs` packs.
- **Progress bars are the café's own cookies** baking from raw to golden on baking paper (`src/ui/row.js`, pictures from the game by `tools/ui/cookies_row.py`). Never a coloured or liquid fill: the player hated it.
- Loading screen: `src/ui/loader.js`. Real file counts, the chase is precomputed keyframes that move and fade only (runs on the compositor), retry on failure. `game.loader.show(text)` / `done()` for other long waits.
- Anything a held button fills or presses counts on the clock, never on when the dough worker is free; strokes add up, so following the drawn guide always finishes the step.
- Dough keeps its volume: worker ops `round`, `conserve`, `tidy`; `rollPass` splits fast strokes. `tools/autoplay.js` plays a whole dish with real input.
- Kitchen light: `apt.pendant` / `pendantFill` (at the ceiling, no fixture), switched by `Switch_Main` / `Switch_Genkan`. The Pendant_* meshes are hidden, still in the GLB.

## Test kit (software GL here: the first look at a view takes ~15 s)
- `npx vite --port 5173`, then `node tools/drive.cjs serve 1280 720 &`, `goto "?q"`, `snap out.jpg 2`, `eval js`, `logs`.
- `tools/views.sh DIR stove pantry table side tatami floor genkan bed`: fixed viewpoints. `tools/bot.js`: in-page test hands. Cooking and the intro wait on real time as well as stepped time.

## Next
Dorayaki recipe, Dorayaguys, title menu and settings, cooking demo route, contract intro and landlord, scroll, market and the rest of the brief. `tools/autoplay.js` has played bear, tart, puff and honey to the plate with the new gauges.
The landlord is Daifuku, the old tanuki as he is (decided by the player).

## The market's back walls (src/market/walls.js, bees.js)
- `tools/blender/market_walls.py` (run through `build_market.py -- walls shot DIR eggs flour fruit | walls bake`, ~5 min at SPP 96) builds what hangs behind the keepers: Kuma's honeycomb, Usu's moon screen, Saru's jungle. Then `node tools/pack_market.mjs walls` -> `walls.glb`. The street itself: `-- bake` (~20 min) and `node tools/pack_market.mjs`.
- Surfaces are named `Mk_*`; `MADE` in street.js holds the shaders of Wax, Honey, Gold, Silk, Leaf; `_moon()` draws the hare pounding rice. Shop meshes are `Zone_<keeper>__Mk_*`, so a shop you do not face is not drawn.
- Bees: a real one (CC0 scan) straightened and striped by `python3 tools/make_bee.py` + `node tools/pack_glb.mjs --float public/assets/models/bee_body.glb`; pail and drops from `tools/blender/build_bee.py`; fur only drawn within 2 m; 56, instanced; goals are comb cells (extras `cells`), pot rims, honey jars, Kuma's hat; one visits you every 15-28 s (`visit`). Drops fall from extras `drips`.
- Keepers' fur: `detail(d)` halves the layers beyond 3.4 m and quarters them beyond 6.5 m.

## The market's sky (src/market/sky.js)
- Night, with another earth hanging upside down far away. Real land (Fuji to Tokyo Bay), limb at 31 deg above the street; Fuji (y = 15 units up the street) hangs off its edge into the stars, right over the gate.
- Rebuild: `fetch_terrain.py` -> `make_sky_map.py` (system python) -> `blender -b --factory-startup --python tools/blender/build_sky.py -- 4096 20` (~7 min, also writes lamps.json) -> `pack_sky.py`. `-- 1400 14 out.png` is a one-minute look.
- Moves in the shader / points: weather + shadows, town lamps, 2600 stars (the Dipper over the gate, Orion behind you), falling stars (`sky.fall()`), geese (`sky.geese()`), paper lanterns. Stars read the earth's alpha so none shines through it.
- The street's bake has the sky in its own channel: `uDusk` / `uDuskI` in street.js are the moonlight. No moon up there on purpose: he lives with Usu.

## Customers (src/story/visits.js, knight.js)
- First customer: Sir Osric. Comes once `profile.data.orders >= 1` (Daifuku eats first), then again after each newly cooked dish. Test: `?play=knight` (he knocks ~3 s after you can walk).
- `Visits.state`: away, knocking, coming, waiting, fed, leaving. Saved in `profile.data.guests.osric` `{n, here, seen}`; `here` puts him straight back at the table after a reload. `Visits.home()` runs whenever you are back on your feet and repairs whatever was cut short.
- Wishes in `WISHES` (recipe, letter, pay, lines). The end of a dish asks who gets it (finish.js); `visits.serve(s)` mirrors `serve.js` and shares `biter()`.
- Things that outlive a dish carry `userData.keep`, otherwise core/scope.js sweeps them out.
- `walker.route(a, b, {also})` finds a way for other people; `walker.folk` are people you bump into.
- Behind the front door is his moor (`tools/make_doorstep.py` -> doorstep/moor.webp), a GroundedSkybox whose shader only draws what is seen through the doorway.
- Body: `tools/make_knight.py` then `node tools/pack_glb.mjs public/assets/models/knight.glb` (source: CREDITS_sketchfab.tsv). All movement is procedural in knight.js. Sounds: `tools/add_sfx.py`.

### Nagi (second customer)
- `src/story/guests.js` decides who may knock (one at a time, longest ago first; `?play=knight`, `?play=octopus` = right away). `visits.js` = what every visit has in common, data per guest (`L`), hooks: `_body _wire voice _live _outside _hello _shoes _closer _away _out _lifts _eat pay`. `nagi.js` = his.
- Body: `src/story/diver.js extends Knight` (knight.js takes `size wide sole palm rest hinge`, hooks `_dress sitFoot lap lapHand _more`). Helmet = tank group on the head bone.
- Suit: `blender -b --factory-startup --python tools/blender/build_diver.py`, then `build_diver2.py`, then `node tools/unrotate.mjs public/assets/models/diver.glb`, then `node tools/pack_glb.mjs ...`. Octopus (a real one, CC0 scan): `tools/fetch_sketchfab.py`, `tools/blender/scan_creatures.py -- octopus 38000 2048`, `make_octopus.py path`, `tools/blender/scan_octopus.py`, `make_octopus.py`, `node tools/pack_glb.mjs --float public/assets/models/octopus.glb`; `src/story/octopus.js` bends one scanned arm eight ways (curve in a small float texture), web between them on the CPU, beak = `mouth`.
- Sea behind the door: `build_sea.py -- 3072 36` + `python3 tools/make_sea.py` -> doorstep/sea.webp. Water in the doorway bends the picture (`WATER` in nagi.js).

### Iwao (third customer: stone head, two hands, rope)
- `src/story/giant.js` = the body: `solid()` lays photographs of rock on from three sides (COLOR_0 = sky, moss, crease, bare), forest light `wood()` only outside the door (world z > 0) plus a spill inside, eyes are two flat dots in the face shader (`EYES`), `sprouts()` = instanced moss/ferns, `threads()` = beard, `Rope` = string with slack that sings when pulled, `Hand` = `go(() => ({p,q}), s)` + `set('bowl'|'grip'|'fist'|'wide'...)`.
- `src/story/iwao.js` = the visit. He never comes in: the wood ends at the doorstep, one hand holds the frame (`JAMB`), the open one waits on the genkan floor (`PALM`) with the order on a leaf; food goes on that hand. Test `?play=giant`.
- Build: `blender -b -P tools/blender/scan_giant.py -- moses_head 210000` / `open_hand 90000`, `python3 tools/make_giant.py`, `build_giant.py`, then `unrotate.mjs` + `pack_glb.mjs --float`; pictures `tools/pack_giant.py`, forest `make_doorstep.py`. Blender forgets a mesh's active colours after baking another one: the export then drops them and it draws black.

### Rowan and Biscuit (fourth customer: a soldier, half a face and half a skull, and his skeleton dog)
- `src/story/soldier.js extends Knight` (blinking eyes `eyeL/eyeR`, `gift()` = hands food to somebody else, `misty()` = fades into the fog outside and gets the white sky's light, `faint(on)` = see-through while out there). `src/story/hound.js` = the dog, all procedural: `walk heel sitTo wagTo tiltTo dipTo jawTo rattle bark`, four planted paws. `src/story/rowan.js` = the visit; a click pats the dog. Test `?play=soldier`.
- Build: soldier `build_soldier.py`, `build_soldier2.py` (face from Blender's CC0 human base mesh, skull, bandages, helmet, scarf, cape), `build_soldier3.py -- uniform` and `-- gear` (paint, ~100 s each), `-- join`; dog `thin_bones.mjs`, `make_bones.py`, `build_dog.py`; then `unrotate.mjs` + `pack_glb.mjs`. Road: `make_doorstep.py`.
- After serving you stand at `back.at` in visits.js: keep it off the guest's way to the door.

### Recipes guests bring from home
- `FOLK[].brings {id, at}` (guestbook.js) = which recipe, handed over on which visit; `book.brought(id)` pins the magnet and stocks the kitchen. The scene is `Visits._bring()`: `L.brings { say:[before, with the thing, with the card], after, card:{back, print, note, by}, thing(s) }`; the card is drawn by `src/story/recipe.js` from RECIPES + `ui/dish_<id>.webp`.
- Rowan: "Jelly Worm Dirt Cup" (`src/game/dirt.js`, recipe id `dirt`, test `?play=1&recipe=dirt`). Biscuit tin with a lid that rolls up, `Rubble` (biscuits, shards, crumbs), mug filled in layers (`fill` op with `dome/from`), sweets from a torn ration pack. The worms are SWEETS: no faces, nothing moves by itself (user's wish). `userData.noHand` = no hand drawn on it. Build: `python3 tools/make_dirt.py`, `blender -b --factory-startup --python tools/blender/build_dirt.py`.
- A dish in a cup: `container` on the piece, eaten with a spoon; `scoop` = size of a spoonful, `enough` = what may be left, `nibble(point, r)`, `clear()`.
- `Apartment._hollow()` gives the tall cupboard an inside (the model is a solid block).

### Claude and the little ones (fifth customer: one order of five to eight dishes)
- He is the real one from Crumbcraft Studio: branch `claude/confident-pascal-62fa5k`, `studio/src/three/{clawd,brood,craft,bamboo}.ts` (another session works there: read only). `tools/pack_claude.mjs` packs the models, `tools/make_claude_print.py` the shirt print and cloth.
- `src/story/plush.js` = what he looks like (fur in shells, shirt, hat, glasses, eyes of 3x3 squares, `EYES`, `KIDS`), `src/story/clawd.js` = how he moves (springs, jumps, planted feet, `face(mood, s)`), `src/story/claude.js` = the visit. Cloth materials from `craft()` are shared and already `misty`: never patch them twice.
- One dish for each little one and the last for himself; ticks live in `guests.claude.done`, so the list may be cooked in any order over many days. The order comes from under his hat (`put`). Visits with several eaters use the hooks `_eater _close _table _tick _more _card` in visits.js.
- Behind the door: `build_claude.py` (terminals), `make_claude_screens.py`, `build_screens.py`, `make_screens.py`. Test `?play=claude`.

## The Messy Room (furniture shop inside a cardboard box)
- **What**: the box marked "misc." beside the bed opens; inside is an attic crammed with 214 pieces of the furniture catalogue. `src/messy/box.js` (flaps, see-through pane drawn with a second camera, climbing in without a cut), `room.js` (room, light, tags, gnome, taking and buying), `book.js` (the wallpaper and floor catalogue on the stool; pages bend), `lines.js`.
- **Buying** goes through `Layout.give` / `profile.data.papers`, so everything bought is waiting in the plan. The gnome only moves while nobody looks. `?play=messy` starts inside.
- **Rebuild**: `node tools/unpack_decor.mjs` · `blender -b --factory-startup --python tools/blender/messy_items.py -- 0 1` · `python3 tools/pack_messy_atlas.py` · `… build_messy.py -- heap` · `… -- light 48` (7 min) · `… -- clean` · `python3 tools/pack_messy.py && node tools/pack_glb.mjs --float public/assets/models/messy.glb`. `… -- look out.png x y z tx ty tz fov` is a quick look.
- **Light** is baked (one 4096 picture; each piece owns a square). Two traps: texels no ray reached must be filled before the denoiser runs, or black creeps over every small thing; and little things need at least 128 texels. The seven largest pieces own 1024 squares of the shared atlas, small ones 256 (`order.json` = x, y, size).
- `_n` atlas: relief in red and green, gloss in blue for scanned walls (`packed`).
- The window and the hatch are pictures of the real flat taken when you climb in (`look()`), so your own furniture stands out there, giant.
- **Arms (first person)**: placed in the VIEW, not the room. A hand slides in and out along its own arm, keeps its speed when it changes what it holds, elbows are pushed up on a spring, no bone swings faster than 6.5 rad/s. `_inReach`: no arm for things out of reach or out of the picture; `MOOD … 'off'` steps (decorate, pour, trim, line, berries, bees…) are done by the pointer alone; crumbs under 2.6 cm never get an arm. Check with `tools/arm_recorder.js` + `tools/autoplay.js`: per-frame maxima should stay under ~5 cm / 9 degrees.
- **Ophi, the angel** (6th, `?play=angel`): body `story/seraph.js` (instanced feather cards, no legs (asked for), 3 gilded wheels and the wings covered in flat eyes that follow `lookAt`: `ROW` = pattern round a wheel, `SPOTS` = which feathers, `EYES` = how many, Ophi says the number; levers `hideTo gloryTo glowTo thinTo whirlTo happy wide`), visit `story/angel.js`, pictures `tools/make_angel.py feathers|gilt|clouds`. Pays with a halo that stays in the air. `L.can: ''` = does not knock over the watering can.
- **Guest book** (on the shoe cupboard): `src/story/guestbook.js`, data table `FOLK` (likes, not, favourite, `brings: {id, at}` = recipe handed over on that visit). Paper book mechanics shared with the Messy Room catalogue: `src/ui/pages.js`. Saved per guest in `profile.data.guests[key]`: `ate`, `liked`. Photos `public/assets/guests/*.webp` are shots of the real models.

## Recipes from elsewhere (src/game/more/)
- `index.js` `MORE[id]` is the whole registration: code file, flow, pantry/fridge, props, card, pin on the fridge, first-bite lines. `paste.js` mochi/moss/pyramid · `pan.js` toffee/tide/banana · `bake.js` shield/claude/marble · `cloud.js` cloud.
- `play.js` holds the shared moves (pound, tear, work rub|pull|push, sift, dots, Pot, tip, pourPan, flock, cold) and the crisp little meshes (`dot`, `line`, `rod`, `shoot`). Every move has an instant form while `s.skipping`. `s.want` says what the game is waiting for: `tools/autoplay.js` plays from that.
- Faces are `dot()` meshes, never painted voxels (1 mm is too coarse). Anything stuck on goes on `c.vol.mesh` and in `c.decor`, in the mesh's own coordinates, so a bite takes it.
- Clear things (jelly, glass) use `clearMat` in pan.js, not the dough material.
- Props: `tools/blender/build_more.py` → more.glb (labels from `tools/make_more.py`). Loaded only when such a recipe is cooked or owned.
- Who brings what: `FOLK[].brings` (guest book) + `L.brings` in the guest's own file; the shopkeepers hand theirs over in market/treat.js. Mapping: shield Osric, tide Nagi, moss Iwao, claude Claude, cloud Ophi, pyramid Anubis, marble Medusa, mochi Usu, toffee Kuma, banana Saru.

## Anubis (`?play=anubis`)
- `story/jackal.js` the body (Knight with ears, jaw, tail, painted eyes; food lies in both hands, `elbow()` keeps the elbows out of each other), `story/balance.js` balance + feather + scarab + sand, `story/anubis.js` the visit. Hook in visits.js: `_first(s)` runs after the plate is down and before the first bite; he weighs there. `verdict(s)` decides which way the beam goes.
- The balance hangs on springs: set `scales.to` (+ = the dish rises), `push(k)` to knock it. It stands on the floor at DOWN while he waits, at HERE on the table while he weighs.
- Models: `build_anubis.py` (head + body) → `build_anubis2.py -- fur | gear | join` → `make_anubis.py` (bakes) → `node tools/pack_glb.mjs public/assets/models/anubis.glb`; `build_anubis3.py` → anubis_kit.glb (`--float`). In the join the skin under the cloth is pushed in and its faces removed.
- Desert: `build_desert.py` → `make_desert.py` (sky, dust, real stars over Giza as points, the sand under the camera folded back from the sand in front). Papers and feather: `make_anubis_paper.py`.
