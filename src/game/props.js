import { tagTools } from '../decor/finishes.js';
import * as THREE from 'three';
import { loadGLTF } from '../core/assets.js';
import { finish } from '../world/surfaces.js';

const WARE = [[/SpunSteel|SteelSatin|TrayAlu|Tinplate|NozzleSteel|P_Wire|TinInside/, 'steel'], [/^Foil$/, 'foil'], [/P_Chrome/, 'chrome'], [/TinGold|LidGold/, 'brass'],
  [/BasketRed|BasketGrip|Silicone|ScaleBody|P_Rubber|P_Magnet/, 'plastic'], [/Kohiki|Porcelain/, 'glaze'], [/Hinoki|Beech|wooden_bowl|Honey_Dipper/, 'wood'], [/P_Bamboo/, 'bamboo'], [/Parchment|P_Paper|P_Kraft/, 'rough']];

/**
 * Hand-modelled cookie props (tools/blender/build_props.py -> props.glb).
 * Every prop is an empty 'Prop_<Name>' with tagged children; make() returns a placeable wrapper whose
 * origin sits on the support surface, with named parts in .parts and Blender tags in .tags.
 */
/** A sheet modelled face down reads its shadows from below itself, and the tray under it shades it in stripes: turn it over. */
function faceUp(geo) {
  const n = geo.attributes.normal, ix = geo.index; let y = 0;
  for (let i = 0; i < n.count; i++) y += n.getY(i);
  if (y >= 0 || !ix) return;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); }
  n.needsUpdate = ix.needsUpdate = true;
}

/** The pan was modelled with the top of its floor at zero, level with the table it stands on: stand it on its underside. */
function seatPan(o) {
  const src = o.geometry.attributes.position, pos = new THREE.BufferAttribute(new Float32Array(src.count * 3), 3), v = new THREE.Vector3();
  o.updateMatrix(); const inv = o.matrix.clone().invert();
  for (let i = 0; i < src.count; i++) {
    v.fromBufferAttribute(src, i).applyMatrix4(o.matrix);
    if (v.y < 0.0012) v.y += 0.0009 * (1 - Math.max(0, v.y) / 0.0012);
    v.applyMatrix4(inv); pos.setXYZ(i, v.x, v.y, v.z);
  }
  o.geometry.setAttribute('position', pos); o.geometry.computeBoundingSphere(); o.geometry.computeBoundingBox();
}

export class PropKit {
  constructor(engine) { this.engine = engine; this.src = {}; }

  /** One kit for the whole game: the title table and the kitchen share it. */
  load() { return (this._ready ||= this._load()); }

  async _load() {
    const g = await loadGLTF('/assets/models/props.glb');
    const aniso = this.engine.renderer.capabilities.getMaxAnisotropy();
    g.scene.traverse((o) => {
      if (o.name.startsWith('Prop_')) this.src[o.name.slice(5)] = o;
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      if (o.name === 'Tray') seatPan(o);
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m.map) m.map.anisotropy = Math.min(8, aniso);
        if (m.name === 'P_PET') {           // thin clear plastic: reflections, no fog of stacked alpha
          m.transparent = true; m.depthWrite = false; m.opacity = 0.16; m.roughness = 0.06;
          m.envMapIntensity = 1.6; o.castShadow = false; o.renderOrder = 2;
        }
        if (/Steel|Chrome|TrayAlu|Tin/.test(m.name)) m.envMapIntensity = 1.35;
        if (m.name.startsWith('P_Print')) m.envMapIntensity = 0.9;
      }
    });
    await Promise.all([this._loadAlmonds(aniso), this._loadPaste(aniso), this._loadSealPlate(aniso), this._loadLemon(aniso), this._loadPuff(aniso), this._loadTart(aniso), this._loadHoney(aniso), this._loadFruit(aniso), this._loadDora(aniso)]);
    // kitchenware gets the same hand-worn surfaces as the room: scoured steel, dulled tin, handled wood, tired plastic
    for (const o of Object.values(this.src)) o.traverse((m) => {
      if (!m.isMesh) return;
      if (m.name === 'Recipe_Card') faceUp(m.geometry);
      for (const t of [m.material].flat()) { const k = WARE.find(([r]) => r.test(t.name || ''))?.[1]; if (k) finish(t, k); if (t.name === 'P_Parchment') { m.castShadow = false; faceUp(m.geometry); } if (t.name === 'P_TrayAlu') t.shadowSide = THREE.BackSide; }
    });
    tagTools(this);                               // so a finish chosen on the tool wall can always find its tool
    return this;
  }

  /** almonds.glb (tools/blender/build_almonds.py): slices cut from a scanned almond + the pantry bowl prop. */
  async _loadAlmonds(aniso) {
    this.almondSlices = [];
    const g = await loadGLTF('/assets/models/almonds.glb').catch(() => null);
    if (!g) return;
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
      if (o.name.startsWith('Prop_')) this.src[o.name.slice(5)] = o;
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material.map) o.material.map.anisotropy = Math.min(8, aniso); }
      if (!/^Almond_Slice_\d+$/.test(o.name)) return;
      const part = {};
      const meshes = o.isMesh ? [o] : o.children.filter((c) => c.isMesh);
      for (const m of meshes) part[/Flesh/.test(m.material.name) ? 'flesh' : 'skin'] = m.geometry;
      part.mats = Object.fromEntries(meshes.map((m) => [/Flesh/.test(m.material.name) ? 'flesh' : 'skin', m.material]));
      part.geoBox = new THREE.Box3().setFromBufferAttribute(part.skin.attributes.position);
      if (part.flesh) part.geoBox.union(new THREE.Box3().setFromBufferAttribute(part.flesh.attributes.position));
      this.almondSlices.push(part);
    });
  }

  /** paste.glb (tools/blender/build_paste.py): shiro-an bean paste in a glass canister. */
  async _loadPaste(aniso) {
    const g = await loadGLTF('/assets/models/paste.glb').catch(() => null);
    if (!g) return;
    g.scene.traverse((o) => {
      if (o.name.startsWith('Prop_')) this.src[o.name.slice(5)] = o;
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      if (o.material.map) o.material.map.anisotropy = Math.min(8, aniso);
      if (o.name.startsWith('ShiroAn_Glass')) {
        // thick borosilicate: clear, glossy, catches the room in its rim
        o.material = new THREE.MeshPhysicalMaterial({ color: 0xf4f8f6, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.1, envMapIntensity: 1.8, clearcoat: 1, clearcoatRoughness: 0.03, depthWrite: false });
        // glass reads by its edges: opacity rises toward grazing angles, so walls show as clean bright outlines
        o.material.onBeforeCompile = (sh) => {
          sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
            float fres = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.6);
            diffuseColor.a = mix(diffuseColor.a, 0.78, fres);
            outgoingLight += vec3(0.9, 0.95, 0.93) * fres * 0.12;
            #include <opaque_fragment>`);
        };
        o.renderOrder = 3; o.castShadow = false;
      } else if (o.name.startsWith('ShiroAn_Paste')) {
        o.material = new THREE.MeshPhysicalMaterial({ color: new THREE.Color().setRGB(0.93, 0.88, 0.79, THREE.SRGBColorSpace), roughness: 0.62, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color(1, 0.97, 0.92), vertexColors: !!o.geometry.attributes.color });
      }
    });
    // the same canister holds homemade black sesame paste: glossy, nearly black, oil catching the light
    const sa = this.src.ShiroAn;
    if (sa) {
      const kg = sa.clone(true);
      kg.name = 'Prop_KuroGoma';
      kg.userData = { ...sa.userData, ingredient: 'black sesame paste' };
      kg.traverse((o) => {
        if (o.isMesh && o.name.startsWith('ShiroAn_Paste')) {
          o.material = o.material.clone();
          o.material.color.setRGB(0.2, 0.19, 0.18, THREE.SRGBColorSpace);
          o.material.roughness = 0.34; o.material.sheen = 0.15; o.material.clearcoat = 0.4; o.material.clearcoatRoughness = 0.3;
        }
        if (o.name.startsWith('ShiroAn_')) o.name = o.name.replace('ShiroAn_', 'KuroGoma_');
      });
      this.src.KuroGoma = kg;
      // tsubuan: the same canister, azuki boiled down with sugar. Dark, wet, reddish where it is thin
      const an = sa.clone(true); an.name = 'Prop_Anko'; an.userData = { ...sa.userData, ingredient: 'sweet red bean paste' };
      an.traverse((o) => {
        if (o.isMesh && o.name.startsWith('ShiroAn_Paste')) { o.material = o.material.clone(); o.material.color.setRGB(0.27, 0.12, 0.115, THREE.SRGBColorSpace); o.material.roughness = 0.42; o.material.sheen = 0.1; o.material.clearcoat = 0.5; o.material.clearcoatRoughness = 0.28; }
        if (o.name.startsWith('ShiroAn_')) o.name = o.name.replace('ShiroAn_', 'Anko_');
      });
      this.src.Anko = an;
    }
  }

  /** sealplate.glb (tools/blender/build_sealplate.py): pale blue pressed-glass plate and kohakutou shards. */
  async _loadSealPlate() {
    const g = await loadGLTF('/assets/models/sealplate.glb').catch(() => null);
    if (!g) return;
    const glass = new THREE.MeshPhysicalMaterial({
      // opal-blue pressed glass: mostly milky, a little light comes through the thin centre
      color: new THREE.Color().setRGB(0.27, 0.58, 0.74, THREE.SRGBColorSpace), roughness: 0.22, metalness: 0,
      transmission: 0.3, thickness: 0.003, ior: 1.5, attenuationColor: new THREE.Color().setRGB(0.36, 0.68, 0.82, THREE.SRGBColorSpace),
      attenuationDistance: 0.05, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.2,
    });
    // sugar-crusted jelly: a frosted skin over a clear, faintly aqua body
    // (drawn without transmission: seen through each other, the glass plate would vanish behind them)
    const kohaku = [[0.55, 0.85, 0.85], [0.80, 0.94, 0.94], [0.62, 0.84, 0.90], [0.62, 0.90, 0.84]].map((c, i) => {
      const m = new THREE.MeshPhysicalMaterial({ color: new THREE.Color().setRGB(...c, THREE.SRGBColorSpace), roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.4, transparent: true, opacity: 0.86, envMapIntensity: 1.2 });
      m.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKo = position;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vKo; float gCr;
          float kh(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
          float kn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
            return mix(mix(mix(kh(i), kh(i + vec3(1,0,0)), f.x), mix(kh(i + vec3(0,1,0)), kh(i + vec3(1,1,0)), f.x), f.y), mix(mix(kh(i + vec3(0,0,1)), kh(i + vec3(1,0,1)), f.x), mix(kh(i + vec3(0,1,1)), kh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
          .replace('#include <color_fragment>', `#include <color_fragment>
          gCr = smoothstep(0.25, 0.95, kn(vKo * 240.) * .5 + kn(vKo * 1100.) * .2 + kn(vKo * 3600.) * .3);                      // the dried sugar crust, thick here, thin there
          float deep = kn(vKo * 190. + 4.);
          diffuseColor.rgb = mix(diffuseColor.rgb * mix(0.84, 1.04, deep), vec3(0.86, 0.95, 0.94), gCr * 0.34);`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.38, 0.72, gCr);')
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += diffuseColor.rgb * (0.17 + 0.42 * pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.));   // light held inside the jelly, brightest along the edges`);
      };
      m.customProgramCacheKey = () => 'kohaku-v4'; return m;
    });
    let nk = 0;
    g.scene.traverse((o) => {
      if (o.name.startsWith('Prop_')) this.src[o.name.slice(5)] = o;
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      if (o.name.startsWith('GlassPlate')) { o.material = glass; o.castShadow = false; }
      else if (o.name.startsWith('Kohaku')) o.material = kohaku[nk++ % kohaku.length];
    });
  }

  /** puff.glb (tools/blender/build_puff.py): brass pan, cream jug, glacé cherries, piping bag. */
  async _loadPuff(aniso) {
    const g = await loadGLTF('/assets/models/puff.glb').catch(() => null);
    if (!g) return;
    // glacé cherry: the scan's fresh fruit, candied: one glossy syrup red for fruit and stem alike
    const glace = (m) => {
      const n = new THREE.MeshPhysicalMaterial({ map: m.map, normalMap: m.normalMap, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0, specularIntensity: 0.8 });
      n.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
          #ifdef USE_MAP
          vec4 ct = texture2D(map, vMapUv);
          float cl = smoothstep(0.02, 0.5, dot(ct.rgb, vec3(0.5, 0.4, 0.1)));
          diffuseColor.rgb = mix(vec3(0.30, 0.006, 0.008), vec3(0.88, 0.03, 0.024), cl);
          #endif`);
      };
      n.customProgramCacheKey = () => 'glace-cherry-v2';
      return n;
    };
    g.scene.traverse((o) => {
      if (o.name.startsWith('Prop_')) this.src[o.name.slice(5)] = o;
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const fix = (m) => {
        if (m.map) m.map.anisotropy = Math.min(8, aniso);
        if (m.name === 'Cherry') return glace(m);
        if (m.name === 'NozzleSteel' || m.name === 'brass_pan_01') m.envMapIntensity = 1.5;
        if (m.name === 'PipingBagFilm') { m.side = THREE.DoubleSide; m.envMapIntensity = 1.3; o.renderOrder = 3; }
        if (m.name === 'FreshCream') return new THREE.MeshPhysicalMaterial({ color: new THREE.Color().setRGB(0.98, 0.97, 0.93, THREE.SRGBColorSpace), roughness: 0.32, sheen: 0.4, sheenRoughness: 0.4, sheenColor: new THREE.Color(1, 1, 0.97) });
        return m;
      };
      o.material = Array.isArray(o.material) ? o.material.map(fix) : fix(o.material);
    });
  }

  /** tart.glb (tools/blender/build_tart.py): fluted tart tin, hulled strawberries (and a bowl of them), a blueberry. */
  async _loadTart(aniso) {
    const g = await loadGLTF('/assets/models/tart.glb').catch(() => null);
    if (!g) return;
    // skin: the model's own texture with its reds pulled deep (AgX lifts a bright red toward salmon); achenes, being
    // yellow, are barely touched. Wet clear coat
    const skin = (m) => {
      const n = new THREE.MeshPhysicalMaterial({ map: m.map, roughness: 0.34, clearcoat: 0.55, clearcoatRoughness: 0.16 });
      n.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          float red = smoothstep(0.04, 0.22, diffuseColor.r - diffuseColor.g);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.96, 0.42, 0.36), red);`);
      };
      n.customProgramCacheKey = () => 'strawberry-skin-v3';
      return n;
    };
    // the hull cut: vertex colour = radial fraction (0 heart .. 1 rim) from build_tart.py; near-white heart, pale pink
    // flesh, a thin red band under the skin. Wet, so a little clear coat too
    const flesh = new THREE.MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.3, vertexColors: true });
    flesh.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `
        float t = vColor.r;
        vec3 heart = vec3(0.92, 0.72, 0.64), pink = vec3(0.72, 0.16, 0.15), rim = vec3(0.3, 0.012, 0.02);
        diffuseColor.rgb = t < 0.55 ? mix(heart, pink, smoothstep(0.15, 0.55, t)) : mix(pink, rim, smoothstep(0.7, 0.96, t));`);
    };
    flesh.customProgramCacheKey = () => 'strawberry-flesh-v1';
    // blueberry: near-black skin under a dusty blue wax bloom, rubbed off in patches where fingers were
    const blue = (m) => {
      const n = new THREE.MeshPhysicalMaterial({ map: m.map, normalMap: m.normalMap, roughness: 0.6, sheen: 0.55, sheenRoughness: 0.55, sheenColor: new THREE.Color(0.30, 0.42, 0.72) });
      n.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBP = position * 160. + (modelMatrix[3].xyz) * 900.;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vBP; float gBl;
          float bh(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
          float bn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
            return mix(mix(mix(bh(i), bh(i + vec3(1,0,0)), f.x), mix(bh(i + vec3(0,1,0)), bh(i + vec3(1,1,0)), f.x), f.y), mix(mix(bh(i + vec3(0,0,1)), bh(i + vec3(1,0,1)), f.x), mix(bh(i + vec3(0,1,1)), bh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
          .replace('#include <map_fragment>', `#include <map_fragment>
          gBl = smoothstep(0.28, 0.72, bn(vBP) * .65 + bn(vBP * 3.1) * .25 + bn(vBP * 11.) * .1);
          diffuseColor.rgb = mix(diffuseColor.rgb * vec3(1.3, 1.2, 1.7), vec3(0.105, 0.150, 0.300), 0.22 + 0.58 * gBl);`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.42, 0.82, gBl);');
      };
      n.customProgramCacheKey = () => 'blueberry-v1';
      return n;
    };
    g.scene.traverse((o) => {
      if (o.name.startsWith('Prop_')) this.src[o.name.slice(5)] = o;
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const fix = (m) => {
        if (m.map) m.map.anisotropy = Math.min(8, aniso);
        if (m.name === 'StrawberrySkin') return skin(m);
        if (m.name === 'StrawberryFlesh') return flesh;
        if (/Blueberry/.test(m.name)) return blue(m);
        if (m.name === 'Tinplate') m.envMapIntensity = 1.4;
        return m;
      };
      o.material = Array.isArray(o.material) ? o.material.map(fix) : fix(o.material);
    });
  }

  /** fruit.glb (tools/blender/build_fruit.py): Shine Muscat grapes, cut mango, cornflower petals. */
  async _loadFruit(aniso) {
    const g = await loadGLTF('/assets/models/fruit.glb').catch(() => null);
    if (!g) return;
    // a green grape is a bag of juice: light goes in and comes out all round it, brightest at the thin edges; pale ribs
    // under the skin, a breath of bloom on it, brown at the stalk scar (vertex colour: r scar, g ribs)
    const muscat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.34, clearcoat: 0.25, clearcoatRoughness: 0.28, specularIntensity: 0.7, vertexColors: true });
    muscat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGP = position * 260. + modelMatrix[3].xyz * 700.;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vGP; float gBloom, gScar;
        float mh(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        float mn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
          return mix(mix(mix(mh(i), mh(i + vec3(1,0,0)), f.x), mix(mh(i + vec3(0,1,0)), mh(i + vec3(1,1,0)), f.x), f.y), mix(mix(mh(i + vec3(0,0,1)), mh(i + vec3(1,0,1)), f.x), mix(mh(i + vec3(0,1,1)), mh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
        .replace('#include <color_fragment>', `
          gScar = smoothstep(.25, .8, vColor.r);
          gBloom = smoothstep(.35, .75, mn(vGP * .5) * .6 + mn(vGP * 1.7) * .4);
          float fleck = smoothstep(.80, .90, mn(vGP * 7.));
          vec3 skin = mix(vec3(.265, .375, .040), vec3(.400, .490, .075), smoothstep(.3, .7, mn(vGP * .22 + 5.)));
          skin = mix(skin, vec3(.50, .60, .17), pow(vColor.g, 5.) * .35);
          skin = mix(skin, vec3(.58, .66, .40), gBloom * .16);
          skin = mix(skin, vec3(.23, .17, .045), fleck * .5);
          diffuseColor.rgb = mix(skin, vec3(.125, .075, .022), gScar);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.24, .52, gBloom) + gScar * .3;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          { float nv = clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0., 1.);
            totalEmissiveRadiance += mix(vec3(.40, .52, .07), vec3(.085, .125, .010), pow(nv, .7)) * .30 * (1. - gScar); }`);
    };
    muscat.customProgramCacheKey = () => 'muscat-v1';
    // ripe mango: wet from the knife, orange light carried through the block
    const flesh = (m) => {
      const n = new THREE.MeshPhysicalMaterial({ map: m.map, normalMap: m.normalMap, normalScale: m.normalScale, roughness: 0.4, clearcoat: 0.32, clearcoatRoughness: 0.3 });
      n.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          diffuseColor.rgb = pow(diffuseColor.rgb, vec3(.94, .80, 1.)) * vec3(1.02, 1.04, .62);`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          { float nv = clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0., 1.);
            totalEmissiveRadiance += diffuseColor.rgb * vec3(.92, .94, .30) * mix(.30, .12, nv); }`);
      };
      n.customProgramCacheKey = () => 'mango-flesh-v1';
      return n;
    };
    const done = new Map();
    g.scene.traverse((o) => {
      if (o.name.startsWith('Prop_')) this.src[o.name.slice(5)] = o;
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const m = o.material;
      if (m.map) m.map.anisotropy = Math.min(8, aniso);
      if (m.name === 'MuscatSkin') {
        const at = o.geometry.attributes; if (at.color_1) { o.geometry.setAttribute('color', at.color_1); o.geometry.deleteAttribute('color_1'); }
        o.material = muscat;
      }
      else if (m.name === 'MangoFlesh') { if (!done.has(m)) done.set(m, flesh(m)); o.material = done.get(m); }
      else if (/^Petal/.test(m.name)) m.side = THREE.DoubleSide;
    });
  }

  /** dora.glb (tools/blender/build_dora.py): cast-iron griddle, ladle and turner for the dorayaki. */
  async _loadDora(aniso) {
    const g = await loadGLTF('/assets/models/dora.glb').catch(() => null); if (!g) return;
    g.scene.traverse((o) => { if (o.name.startsWith('Prop_')) this.src[o.name.slice(5)] = o; if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; for (const m of [o.material].flat()) for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = Math.min(8, aniso); });
  }

  /** honey.glb (tools/blender/build_honey.py): honey jar and dipper (Sketchfab), the seven-cell silicone honeycomb mold,
   *  a white square porcelain plate, and a white-chocolate bee with almond-slice wings. */
  async _loadHoney(aniso) {
    const g = await loadGLTF('/assets/models/honey.glb').catch(() => null);
    if (!g) return;
    const srgb = (r, gg, b) => new THREE.Color().setRGB(r, gg, b, THREE.SRGBColorSpace);
    // glass is drawn as a thin clear film (a transmissive jar would hide the transmissive honey inside it)
    const glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 1.8, specularIntensity: 1 });
    // honey glows: light that enters anywhere leaves everywhere, brightest where the body is thin. Drawn as amber with
    // its own inner light instead of screen-space transmission, which would show the violet shade behind the jar
    const honey = new THREE.MeshPhysicalMaterial({ color: srgb(0.70, 0.40, 0.05), roughness: 0.07, ior: 1.49, specularIntensity: 1, clearcoat: 0.5, clearcoatRoughness: 0.05,
      attenuationColor: srgb(0.82, 0.38, 0.02), attenuationDistance: 0.018 });
    honey.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float nv = clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0., 1.);
          totalEmissiveRadiance += mix(vec3(0.90, 0.50, 0.05), vec3(0.26, 0.085, 0.004), pow(nv, 0.65)) * 0.40; }`);
    };
    honey.customProgramCacheKey = () => 'honey-glow-v1';
    this.honeyMat = honey;
    const silicone = new THREE.MeshPhysicalMaterial({ color: srgb(0.85, 0.5, 0.2), roughness: 0.46, sheen: 0.4, sheenRoughness: 0.6, sheenColor: srgb(1, 0.86, 0.66), specularIntensity: 0.6 });
    const porcelain = new THREE.MeshPhysicalMaterial({ color: srgb(0.95, 0.95, 0.93), roughness: 0.13, clearcoat: 0.85, clearcoatRoughness: 0.05, envMapIntensity: 1.1 });
    const whiteChoc = new THREE.MeshPhysicalMaterial({ color: srgb(0.99, 0.91, 0.62), roughness: 0.36, sheen: 0.25, sheenColor: srgb(1, 0.95, 0.8), clearcoat: 0.12, clearcoatRoughness: 0.4 });
    whiteChoc.onBeforeCompile = (sh) => {      // cocoa butter carries a little light through: soft shadow sides, never grey
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * 0.07;`);
    };
    whiteChoc.customProgramCacheKey = () => 'white-choc-v1';
    const darkChoc = new THREE.MeshPhysicalMaterial({ color: srgb(0.06, 0.04, 0.035), roughness: 0.22, clearcoat: 0.5, clearcoatRoughness: 0.12, specularIntensity: 0.6 });
    // almond slice: ivory flesh, its brown skin round the edge (vertex colour 'Skin' from build_honey.py)
    const almond = new THREE.MeshPhysicalMaterial({ roughness: 0.6, vertexColors: true, sheen: 0.2 });
    almond.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `
        diffuseColor.rgb = mix(vec3(0.93, 0.86, 0.70), vec3(0.50, 0.28, 0.13), smoothstep(0.2, 0.9, vColor.r));`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * 0.17;`);
    };
    almond.customProgramCacheKey = () => 'almond-slice-v1';
    const MATS = { HoneyGlass: glass, Honey: honey, Silicone: silicone, Porcelain: porcelain, BeeChocolate: whiteChoc, BeeDarkChoc: darkChoc, AlmondSlice: almond };
    g.scene.traverse((o) => {
      if (o.name.startsWith('Prop_')) this.src[o.name.slice(5)] = o;
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const fix = (m) => {
        if (m.map) m.map.anisotropy = Math.min(8, aniso);
        if (m.name === 'JarLidGold') m.envMapIntensity = 1.4;
        return MATS[m.name] || m;
      };
      o.material = Array.isArray(o.material) ? o.material.map(fix) : fix(o.material);
      if (o.material === glass) { o.castShadow = false; o.renderOrder = 3; }
    });
  }

  /** lemon.glb (tools/blender/build_lemon.py): whole lemon, half-lemon cup + its baked hollow, knife, spoon, cream cheese. */
  async _loadLemon(aniso) {
    const g = await loadGLTF('/assets/models/lemon.glb').catch(() => null);
    if (!g) return;
    // the cup's peel: the scan's skin outside; the cut edge shows a thin zest band, then white pith all through
    const pith = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0, sheen: 0.5, sheenRoughness: 0.55, sheenColor: new THREE.Color(1, 0.98, 0.9), vertexColors: true });
    pith.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPithP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPithP = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vPithP;
        float ph(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float pn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(ph(i), ph(i + vec3(1,0,0)), f.x), mix(ph(i + vec3(0,1,0)), ph(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(ph(i + vec3(0,0,1)), ph(i + vec3(1,0,1)), f.x), mix(ph(i + vec3(0,1,1)), ph(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
        .replace('#include <color_fragment>', `
        // pith: spongy white, faint fibres running round the fruit, a cream blush toward the zest
        float zest = 1.0 - smoothstep(0.1, 0.3, vColor.r);
        float fib = pn(vPithP * vec3(900.0, 2600.0, 2600.0)) * 0.6 + pn(vPithP * 5200.0) * 0.4;
        vec3 pithC = mix(vec3(0.97, 0.95, 0.86), vec3(0.93, 0.88, 0.70), smoothstep(0.55, 0.0, vColor.r) * 0.6) * (0.94 + 0.08 * fib);
        float pore = smoothstep(0.62, 0.80, pn(vPithP * 1500.0)) * 0.5 + smoothstep(0.55, 0.8, pn(vPithP * 3600.0)) * 0.5;       // a sponge full of small holes
        pithC *= 1.0 - 0.13 * pore;
        diffuseColor.rgb = mix(pithC, vec3(0.9, 0.66, 0.06), zest);`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(0.13, 0.12, 0.09);     // white pith passes light on into its own shade');
    };
    g.scene.traverse((o) => {
      if (o.name.startsWith('Prop_')) this.src[o.name.slice(5)] = o;
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const fix = (m) => {
        if (m.map) m.map.anisotropy = Math.min(8, aniso);
        if (m.name === 'LemonPith') return pith;
        // the scan's albedo is a dull golden yellow (sRGB ~173,137,27); a fresh lemon is far brighter and cleaner
        if (/lemon/i.test(m.name) && m.map) {
          // the scan ships a near-zero roughness map and doubled specular: it rendered as a mirror (white or olive).
          // Waxy, dimpled peel instead; the vertex colours on the cup only drive the pith shader.
          // its albedo also swings from murky to blown-out, so only its luminance is kept and remapped onto a fresh
          // lemon's range (linear albedo stays under 0.85: lit faces no longer burn to white)
          m.color.setRGB(1, 1, 1); m.roughness = 0.44; m.roughnessMap = null; m.metalnessMap = null; m.metalness = 0;
          m.onBeforeCompile = (sh) => {
            sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
              #ifdef USE_MAP
              vec4 lt = texture2D(map, vMapUv);
              float ll = smoothstep(0.03, 0.34, dot(lt.rgb, vec3(0.35, 0.55, 0.1)));
              // even the dim texels stay lemon, not mustard: a dark end with an orange lean reads olive in shade
              diffuseColor.rgb *= mix(vec3(0.82, 0.55, 0.03), vec3(0.97, 0.74, 0.07), ll);
              #endif`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
              totalEmissiveRadiance += diffuseColor.rgb * 0.2;      // waxy peel scatters light: its shaded side stays lemon, never olive`);
          };
          m.customProgramCacheKey = () => 'lemon-skin-v6';
          m.vertexColors = false;
          if (m.specularColor) { m.specularColor.setRGB(1, 0.97, 0.85); m.specularIntensity = 0.45; }
          if (m.normalScale) m.normalScale.setScalar(1.05);
          m.needsUpdate = true;
        }
        if (m.name === 'Foil') { m.metalness = 0.42; m.roughness = 0.4; m.color.setRGB(0.84, 0.85, 0.86); m.side = THREE.DoubleSide; }   // dull side out, the crinkles read as grey folds
        if (m.name === 'CreamCheese') {
          return new THREE.MeshPhysicalMaterial({ color: new THREE.Color().setRGB(0.95, 0.93, 0.87, THREE.SRGBColorSpace), roughness: 0.46, sheen: 0.4, sheenRoughness: 0.5, sheenColor: new THREE.Color(1, 1, 0.96), clearcoat: 0.25, clearcoatRoughness: 0.35 });
        }
        if (/Knife|Spoon/.test(o.name)) m.envMapIntensity = 1.5;
        if (/Spoon/.test(o.name)) { m.metalness = 1; m.roughness = 0.16; m.color.setRGB(0.92, 0.91, 0.89); }
        return m;
      };
      o.material = Array.isArray(o.material) ? o.material.map(fix) : fix(o.material);
      if (o.userData.hidden) o.visible = false;
    });
    const cup = this.src.LemonCup;
    if (cup?.userData.grid) {
      const G = JSON.parse(cup.userData.grid);
      const buf = await fetch('/assets/models/' + G.file).then((r) => r.arrayBuffer()).catch(() => null);
      if (buf) this.lemonGrid = { ...G, data: new Int16Array(buf), cut: cup.userData.cut };
    }
  }

  make(name) {
    const src = this.src[name];
    if (!src) throw new Error('missing prop ' + name);
    const body = src.clone(true);
    const wrap = new THREE.Group();
    wrap.name = name;
    body.position.set(0, src.position.y, 0);     // gallery slot removed; keep the authored lift above the surface
    wrap.add(body);
    wrap.body = body;
    wrap.tags = { ...src.userData };
    wrap.parts = {};
    body.traverse((o) => { if (o !== body && o.name) wrap.parts[o.name] = o; });
    return wrap;
  }
}

/** Swap a mesh's material for a canvas-backed print (recipe card, notepad page, scale display). */
export function canvasMaterial(mesh, w, h, { emissive = false, rough = 0.85, side = THREE.FrontSide } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.flipY = false;                     // glTF UV convention
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: rough, metalness: 0, side });
  if (emissive) { m.emissiveMap = tex; m.emissive = new THREE.Color(1, 1, 1); m.emissiveIntensity = 0; }
  mesh.material = m;
  return { canvas: c, ctx: c.getContext('2d'), tex, mat: m };
}
