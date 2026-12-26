import * as THREE from 'three';
import { finish } from '../world/surfaces.js';
import { loadTex } from '../core/assets.js';

/** The tools you cook with, and what they can be made of. Everything here changes the real tool in the real kitchen. */
const C = (h) => new THREE.Color(h);
const wood = (tint, rough = 0.62) => (base) => { const m = base.clone(); m.color = C(tint); m.roughness = rough; return finish(m, 'wood'); };
const metal = (tint, kind = 'steel', rough = 0.32) => () => finish(new THREE.MeshStandardMaterial({ name: 'Skin', color: C(tint), metalness: 1, roughness: rough, envMapIntensity: 1.3 }), kind);
const plain = (tint, kind, o = {}) => () => { const m = finish(new THREE.MeshPhysicalMaterial({ name: 'Skin', color: C(tint), roughness: 0.4, ...o }), kind); return m; };
const enamel = (tint) => plain(tint, 'enamel', { clearcoat: 0.55, clearcoatRoughness: 0.16 }), glaze = (tint) => plain(tint, 'glaze', { clearcoat: 0.3, clearcoatRoughness: 0.2 }), rubber = (tint) => plain(tint, 'plastic', { roughness: 0.62 });
const marble = (tint) => () => { const t = loadTex('/assets/ui/tx_marble.webp', { repeat: true }); return new THREE.MeshPhysicalMaterial({ name: 'Skin', map: t, color: C(tint), roughness: 0.34, clearcoat: 0.2, clearcoatRoughness: 0.25 }); };
/** the knife is one scan: only its handle is changed, the steel stays */
const grip = (tint) => (base) => { const m = base.clone(), u = { uGrip: { value: C(tint) } }, old = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { old?.call(m, sh, r); Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vKx;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKx = position.x;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vKx; uniform vec3 uGrip;').replace('#include <color_fragment>', '#include <color_fragment>\n{ float g = 1. - smoothstep(-.0965, -.0945, vKx), l = dot(diffuseColor.rgb, vec3(.35, .5, .15)); diffuseColor.rgb = mix(diffuseColor.rgb, uGrip * (.35 + l * 5.), g); }'); }; m.customProgramCacheKey = () => 'grip'; m.metalness = Math.min(1, m.metalness); return m; };

// parts: which materials of the prop a finish replaces (by name); each finish: [id, name, jp, price, {part: maker}, colour of its sample]
export const TOOLS = [
  { id: 'bowl', prop: 'Bowl', slot: 'Slot_bowl', name: 'Mixing bowl', jp: 'ボウル', size: 0.215, view: [0.55, 0.3], line: 'Every cake you make starts in here.', parts: { all: /./ }, kinds: [['steel', 'Spun steel', 'ステンレス', 0, null, 'metal', 0xb9babb], ['copper', 'Beaten copper', '銅', 900, { all: metal(0xe08a5c, 'brass', 0.3) }, 'metal', 0xc8794c], ['kohiki', 'Kohiki clay', '粉引', 700, { all: glaze(0xe9dfcb) }, 'glaze', 0xe9dfcb], ['celadon', 'Celadon', '青磁', 800, { all: glaze(0xa9c1a6) }, 'glaze', 0xa3bc9f], ['navy', 'Navy enamel', '紺ほうろう', 600, { all: enamel(0x24375c) }, 'enamel', 0x24375c]] },
  { id: 'whisk', prop: 'Whisk', slot: 'Slot_whisk', name: 'Whisk', jp: '泡立て器', size: 0.31, view: [0.25, 0.5], hang: true, line: 'Eleven wires. I counted them while you were eating.', parts: { handle: /SteelSatin/, wire: /Chrome/ }, kinds: [['steel', 'Satin steel', 'ステンレス', 0, null, 'metal', 0xb9babb], ['walnut', 'Walnut handle', 'くるみ', 400, { handle: (b) => finish(new THREE.MeshStandardMaterial({ name: 'Skin', color: C(0x5a3520), roughness: 0.6 }), 'wood') }, 'wood', 0x6b4229], ['brass', 'Brass wires', '真鍮', 650, { wire: metal(0xe3b45f, 'chrome', 0.25), handle: metal(0xc6964a, 'brass', 0.36) }, 'metal', 0xd4a24e], ['red', 'Red lacquer', '朱塗り', 550, { handle: plain(0x9c2a1c, 'enamel', { clearcoat: 0.7, clearcoatRoughness: 0.12 }) }, 'enamel', 0x9c2a1c]] },
  { id: 'pin', prop: 'RollingPin', slot: 'Slot_pin', name: 'Rolling pin', jp: 'めん棒', size: 0.30, view: [0.35, 0.5], line: 'Flattens dough. And disagreements.', parts: { all: /./ }, kinds: [['beech', 'Beech', 'ブナ', 0, null, 'wood', 0xd2a878], ['walnut', 'Walnut', 'くるみ', 450, { all: wood(0x8a5a3c) }, 'wood', 0x6b4229], ['cherry', 'Cherry', 'サクラ', 450, { all: wood(0xd98f6a) }, 'wood', 0xb8714e], ['marble', 'White marble', '大理石', 1100, { all: marble(0xffffff) }, 'marble', 0xe9e6e0]] },
  { id: 'spatula', prop: 'Spatula', slot: 'Slot_spatula', name: 'Spatula', jp: 'ゴムベラ', size: 0.28, view: [0.3, 0.5], hang: true, line: 'Leaves nothing in the bowl for me. Rude.', parts: { blade: /P_Silicone$/, handle: /Handle/ }, kinds: [['cream', 'Milk white', 'ミルク', 0, { blade: rubber(0xe9e0cd) }, 'rubber', 0xeae2d2], ['sage', 'Sage & oak', 'うぐいす', 300, { blade: rubber(0x8c9c78), handle: (b) => finish(new THREE.MeshStandardMaterial({ name: 'Skin', color: C(0xa87a4c), roughness: 0.6 }), 'wood') }, 'rubber', 0x8c9c78], ['rust', 'Brick & walnut', 'れんが', 300, { blade: rubber(0xa8492c), handle: (b) => finish(new THREE.MeshStandardMaterial({ name: 'Skin', color: C(0x5a3520), roughness: 0.6 }), 'wood') }, 'rubber', 0xa8492c], ['ink', 'Ink & brass', '墨', 500, { blade: rubber(0x2c2e35), handle: metal(0xd4a24e, 'brass', 0.34) }, 'rubber', 0x2c2e35]] },
  { id: 'knife', prop: 'Knife', slot: 'Slot_knife', name: 'Kitchen knife', jp: '包丁', size: 0.27, view: [0.35, 0.4], hang: true, line: 'Sharp. Paws off.', parts: { all: /./ }, kinds: [['plain', 'As it came', 'そのまま', 0, null, 'wood', 0x4a3a30], ['magnolia', 'Magnolia', '朴の木', 500, { all: grip(0xd8b585) }, 'wood', 0xcfa878], ['wine', 'Red wood', '紫檀', 600, { all: grip(0x7c2c1c) }, 'wood', 0x7c2c1c], ['indigo', 'Indigo dyed', '藍染め', 700, { all: grip(0x2f4a7a) }, 'wood', 0x2f4a7a]] },
  { id: 'board', prop: 'Board', slot: 'Slot_board', name: 'Cutting board', jp: 'まな板', size: 0.34, view: [0.6, 0.35], line: 'Smells of lemon and butter. I may have licked it.', parts: { all: /./ }, kinds: [['hinoki', 'Hinoki', 'ヒノキ', 0, null, 'wood', 0xe2bd8a], ['walnut', 'Walnut', 'くるみ', 650, { all: wood(0x85563a) }, 'wood', 0x6b4229], ['cherry', 'Cherry', 'サクラ', 650, { all: wood(0xdc9570) }, 'wood', 0xb8714e], ['marble', 'White marble', '大理石', 1500, { all: marble(0xffffff) }, 'marble', 0xe9e6e0], ['slate', 'Dark marble', '黒大理石', 1500, { all: marble(0x5c6068) }, 'marble', 0x5c6068]] },
  { id: 'cutter', prop: 'CutterBear', slot: 'Slot_cutter', name: 'Bear cutter', jp: '抜き型', size: 0.075, view: [0.9, 0.3], hang: true, line: 'Makes small bears. Small bears are delicious.', parts: { all: /./ }, kinds: [['tin', 'Tinned steel', 'ブリキ', 0, null, 'metal', 0xb9babb], ['copper', 'Copper', '銅', 350, { all: metal(0xe08a5c, 'brass', 0.3) }, 'metal', 0xc8794c], ['brass', 'Brass', '真鍮', 350, { all: metal(0xe3b45f, 'brass', 0.3) }, 'metal', 0xd4a24e]] },
];
export const toolOf = (id) => TOOLS.find((t) => t.id === id), kindOf = (t, k) => t.kinds.find((q) => q[0] === k) || t.kinds[0];

/** Remember what each mesh was born as, so any tool can always go back. */
function tagTools(kit) {
  if (kit._tagged) return; kit._tagged = true;
  for (const t of TOOLS) kit.src[t.prop]?.traverse((o) => { if (!o.isMesh) return; const part = Object.keys(t.parts).find((p) => t.parts[p].test(o.material.name || '')); if (!part) return; o.userData.skin = `${t.id}:${part}`; (kit._born ||= {})[o.userData.skin] ||= o.material; });
}
const made = new Map();
export function skinMaterial(kit, tool, kind, part) {
  tagTools(kit); const key = `${tool.id}:${part}`, born = kit._born[key], k = kindOf(tool, kind), mk = k[4]?.[part]; if (!mk) return born;
  const id = key + ':' + kind; if (!made.has(id)) { const m = mk(born); m.side = born.side; m.shadowSide = born.shadowSide; made.set(id, m); } return made.get(id);
}
/** Dress every copy of the tools under `roots` in the finishes the profile has chosen. */
export function restyle(kit, skins = {}, roots = []) {
  tagTools(kit); const put = (o) => { const s = o.userData?.skin; if (!s || !o.isMesh) return; const [id, part] = s.split(':'), t = toolOf(id); o.material = skinMaterial(kit, t, skins[id], part); };
  for (const t of TOOLS) kit.src[t.prop]?.traverse(put); for (const r of roots) r?.traverse(put);
}
