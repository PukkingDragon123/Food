import * as THREE from 'three';
import { NAMES } from './paper.js';
import { verdict } from './fails.js';
import { B } from '../core/assets.js';
import { TABLE_Y, yaw } from './kitchen.js';
import { tween, wait, arc, ease } from './motion.js';
import { save, pack } from '../core/save.js';
import { ASKS } from '../market/asks.js';
import { MORE } from './more/index.js';

const UP = new THREE.Vector3(0, 1, 0);
const _rc = new THREE.Raycaster();
const PLATE_XY = [1.6, 1.13];
/** the plate's place: on the cutting board while it lies there (it is 16 mm thick), on the bare table once it is gone */
const PLATE_AT = (s) => {
  const at = B(...PLATE_XY, TABLE_Y), b = s.k.p.Board; if (!b?.visible) return at;
  const bb = new THREE.Box3().setFromObject(b.body || b);
  if (bb.min.x < at.x && bb.max.x > at.x && bb.min.z < at.z && bb.max.z > at.z && Math.abs(bb.min.y - TABLE_Y) < 0.02) at.y = bb.max.y;
  return at;
};
/** what was finished on the board moves to its left edge and leaves the middle to the plate */
const makeRoom = (s) => {
  const at = B(...PLATE_XY, TABLE_Y); let n = 0;
  return s.state.cookies.filter((c) => c.vol && !c.eaten).map((c) => {
    const p = c.holder.getWorldPosition(new THREE.Vector3());
    if (Math.hypot(p.x - at.x, p.z - at.z) > 0.135 || p.y > TABLE_Y + 0.06) return null;
    return arc(c.holder, { pos: new THREE.Vector3(at.x - 0.153, p.y, at.z + 0.07 - n++ * 0.075), quat: c.holder.getWorldQuaternion(new THREE.Quaternion()) }, { dur: 0.7, height: 0.03, squash: 0.03 });
  });
};

function rayHit(s, objs) {
  _rc.setFromCamera(s.input.ndc, s.game.engine.camera);
  return _rc.intersectObjects(objs, true)[0] || null;
}

function plateSurface(s) {
  const p = s.state.plateObj || s.k.p.PlateRinka;
  return { c: p.getWorldPosition(new THREE.Vector3()), y: p.getWorldPosition(new THREE.Vector3()).y + (p.tags.food_surface ?? 0.0116), r: p.tags.radius ?? 0.088 };
}

/** where each piece goes on the plate, and which way it looks */
function arrange(s, plate, P, from) {
  // arrangement: a loose ring, then the rest leaning on top
  const ring = 5, R = 0.046;
  const spots = [];
  for (let i = 0; i < ring; i++) { const a = (i / ring) * Math.PI * 2 + 0.3; spots.push({ x: Math.cos(a) * R, z: Math.sin(a) * R, lift: 0, tilt: 0, yaw: (Math.random() - 0.5) * 0.5 }); }
  spots.push({ x: 0.004, z: 0.002, lift: 0.0055, tilt: 0.07, yaw: 0.2 });
  for (let i = 0; i < 6; i++) { const a = i * 2.1 + 0.9; spots.push({ x: Math.cos(a) * R * 0.75, z: Math.sin(a) * R * 0.75, lift: 0.0065 + i * 0.001, tilt: 0.11, yaw: Math.random() * 6 }); }
  const cookies = s.state.cookies.filter((c) => c.vol && !c.eaten);
  // character pieces sit flat, side by side, and turn to look at you; cut-out cookies stack and lean
  if (s.recipe === 'puff') {
    spots.length = 0;
    spots.push({ x: -0.036, z: 0.006, lift: 0, tilt: 0, yaw: 0 }, { x: 0.037, z: -0.008, lift: 0, tilt: 0, yaw: 0 });
  } else if (s.base === 'tart') {
    spots.length = 0;
    spots.push({ x: 0.002, z: 0.0, lift: 0, tilt: 0, yaw: 0 });
  } else if (s.recipe === 'dorayaki') {               // one lies flat, the other leans on it and looks at you
    spots.length = 0;
    spots.push({ x: 0.006, z: -0.024, lift: 0, tilt: 0, yaw: 0.06 }, { x: -0.004, z: 0.0235, lift: 0.0172, tilt: 0.5, yaw: -0.05 });
  } else if (s.recipe === 'lemon') {
    spots.length = 0;
    spots.push({ x: -0.018, z: 0.03, lift: 0, tilt: 0, yaw: 0 }, { x: 0.022, z: -0.032, lift: 0, tilt: 0, yaw: 0 });
  } else if (cookies.some((c) => c.face)) {
    spots.length = 0;
    if (cookies.length === 1) spots.push({ x: 0, z: 0, lift: 0, tilt: 0, yaw: 0 });
    else if (s.recipe === 'seal' && cookies.length > 3) for (const [x, z] of [[-0.047, 0.004], [-0.024, 0.030], [-0.017, -0.010], [0.018, 0.019], [0.047, 0.002], [0.020, -0.024]]) spots.push({ x, z, lift: 0, tilt: 0, yaw: 0 });
    else if (cookies.length <= 3) for (const [x, z] of [[-0.037, 0.008], [0.0, -0.016], [0.037, 0.01]]) spots.push({ x, z, lift: 0, tilt: 0, yaw: 0 });
    else {
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.3; spots.push({ x: Math.cos(a) * R, z: Math.sin(a) * R, lift: 0, tilt: 0, yaw: 0 }); }
      spots.push({ x: 0.003, z: 0.002, lift: 0, tilt: 0, yaw: 0 });
    }
  }
  if (cookies.every((c) => c.spot)) { spots.length = 0; spots.push(...cookies.map((c) => c.spot)); }        // it knows where it wants to lie
  const facing = (c, pos) => {
    const qh = c.holder.getWorldQuaternion(new THREE.Quaternion());
    const fw = c.face.clone().applyQuaternion(qh).setY(0).normalize();
    const cam = from ? from.clone() : s.game.engine.camera.getWorldPosition(new THREE.Vector3());
    const dd = cam.sub(pos).setY(0).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * (cookies.length > 1 ? 0.5 : 0.12));
    const a = Math.atan2(fw.z * dd.x - fw.x * dd.z, fw.x * dd.x + fw.z * dd.z);
    return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a).multiply(qh);
  };
  const seat = (c, sp) => {
    const pos = plate.localToWorld(new THREE.Vector3(sp.x, 0, sp.z)); pos.y = P.y + sp.lift;
    const quat = c.rest ? plate.getWorldQuaternion(new THREE.Quaternion()).multiply(yaw(THREE.MathUtils.radToDeg(sp.yaw))).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), sp.lean || 0)).multiply(c.rest) : c.face ? facing(c, pos) : plate.getWorldQuaternion(new THREE.Quaternion()).multiply(yaw(THREE.MathUtils.radToDeg(sp.yaw))).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), sp.tilt));
    return { pos, quat };
  };
  return { cookies, spots, seat };
}

/** dev: straight to the photo with everything already on its plate */
export async function skipPlate(s) {
  if (s.state.plated?.length) return;
  const k = s.k, plate = s.recipe === 'seal' && k.p.GlassPlate ? k.p.GlassPlate : k.p.PlateRinka;
  s.state.plateObj = plate;
  k.scene.attach(plate); plate.position.copy(PLATE_AT(s)); plate.quaternion.copy(yaw(4)); plate.updateWorldMatrix(true, true);
  const { cookies, spots, seat } = arrange(s, plate, plateSurface(s), s.game.apartment.stations.table.pos);
  s.state.plated = cookies.slice(0, spots.length);
  s.state.plated.forEach((c, i) => {
    const { pos, quat } = seat(c, spots[i]);
    k.scene.attach(c.holder); c.holder.position.copy(pos); c.holder.quaternion.copy(quat); plate.attach(c.holder);
  });
  if (plate === k.p.GlassPlate && k.p.Kohaku) { const b = k.p.Board, fp = s.state.face?.pivot; k.scene.attach(b); if (fp) b.attach(fp); b.position.copy(B(1.225, 1.27, TABLE_Y)); plate.position.y = TABLE_Y; plate.updateWorldMatrix(true, true); await scatterKohaku(s, plate, true); }
}

// ------------------------------------------------------------------ plate
export async function phasePlate(s) {
  const k = s.k, glass = s.recipe === 'seal' && k.p.GlassPlate;
  const plate = glass ? k.p.GlassPlate : k.p.PlateRinka;
  s.state.plateObj = plate;
  const [pen, pjp] = glass ? ['pale blue glass plate', '水色のガラス皿'] : ['kohiki rinka plate', '粉引きの輪花皿'];
  if (glass) s.say('The blue glass one. Seals belong on ice.', 'あざらしには、水色のガラス');
  else s.say(s.state.cookies.length > 1 ? 'Plate them. Something pretty.' : 'Plate it. Something pretty.', 'かわいいお皿にのせよう');
  await s.station('plates', { duration: 1.7 });
  const h = s.hint(pen, pjp, () => plate.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.03, 0)), { circle: 60 });
  await s.click(plate, pen, pjp);
  h.remove();
  s.audio.play('ceramic_clink', { vol: 0.45, rate: glass ? 1.35 : 1 });
  const goal = PLATE_AT(s);
  if (glass) { clearForGlass(s); goal.y = TABLE_Y; } else await Promise.all(makeRoom(s));
  s.station('table', { duration: 1.8 });
  await arc(plate, { pos: goal, quat: yaw(4) }, { dur: 1.5, height: 0.25, squash: 0 });
  k.scene.attach(plate);
  s.audio.play('plate_set', { vol: 0.6 });
  const { cookies, spots, seat } = arrange(s, plate, plateSurface(s));
  s.state.plated = [];
  s.say('Click one to move it onto the plate.', 'クリックでお皿にうつして');
  await new Promise((res) => {
    let n = 0;
    const offs = [];
    const finish = () => { offs.forEach((f) => f()); res(); };
    for (const c of cookies) {
      offs.push(k.clickable(c.holder, { label: c.shape, jp: { seal: '練り切り', penguin: 'ペンギン', lemon: 'レモンのあざらし', puff: 'あざらしシュー', tart: 'いちごのくまタルト', tartcat: 'ブルーベリーねこタルト', tartgrape: 'マスカットのくまタルト', tartmango: 'マンゴーひよこタルト', honey: 'はちの巣ケーキ', dorayaki: 'どら焼き' }[s.recipe] || 'クッキー', lift: 0.004, onClick: () => {
        const sp = spots[s.recipe === 'seal' ? (n++, cookies.indexOf(c)) : n++];      // seals on their side of the ice, penguins on theirs
        if (!sp) return;
        k.lifts.delete(c.holder);
        const goal = seat(c, sp);
        s.audio.play('cloth', { vol: 0.12, rate: 1.6 });
        arc(c.holder, goal, { dur: 0.7, height: 0.12, squash: 0.06 }).then(() => {
          plate.attach(c.holder);
          s.audio.play('ceramic_clink', { vol: 0.2, rate: 1.5 + Math.random() * 0.3 });
          s.state.plated.push(c);
          if (s.state.plated.length === cookies.length) finish();
        });
      } }));
    }
    offs.push(k.clickable(plate.parts.Plate_Rinka || plate.parts.GlassPlate_Body || plate, { label: 'done plating', jp: '盛りつけ完了', lift: 0, onClick: () => { if (s.state.plated.length) finish(); } }));
  });
  if (glass && k.p.Kohaku) await scatterKohaku(s, plate);
  s.say('Cute. Very cute. Unbearably cute.', 'かわいい。とても');
}

/** Wagashi go on a clear table: the board (and the leftover cocoa paste on it) slides over to the side, and the
 *  kohakutou wait in the upturned wooden lid of the paste jar. */
function clearForGlass(s) {
  const k = s.k, b = k.p.Board;
  const fp = s.state.face?.pivot;
  if (fp) b.attach(fp);
  if (s.sheetPivot) s.sheetPivot.visible = false;
  arc(b, { pos: B(1.225, 1.27, TABLE_Y), quat: yaw(-3) }, { dur: 1.2, height: 0.12, squash: 0 }).then(() => s.audio.play('wood_tap', { vol: 0.3 }));
  const lid = k.p.ShiroAn?.parts.ShiroAn_Lid, pile = k.p.Kohaku;
  if (lid && pile) {
    const bb = new THREE.Box3().setFromObject(lid), c = bb.getCenter(new THREE.Vector3());
    // rest the shards on the lid's inner face (it is upturned), found by casting straight down onto it
    const rc = new THREE.Raycaster(new THREE.Vector3(c.x, bb.max.y + 0.05, c.z), new THREE.Vector3(0, -1, 0));
    const hit = rc.intersectObject(lid, true)[0];
    k.scene.attach(pile);
    pile.position.set(c.x, hit ? hit.point.y : bb.max.y - 0.002, c.z);
  }
}

/** Kohakutou: crystal sugar jelly, broken into shards, scattered round the seals like sea ice. */
async function scatterKohaku(s, plate, auto = false) {
  const k = s.k, pile = k.p.Kohaku;
  const shards = Object.values(pile.parts).filter((o) => o.isMesh);
  if (!auto) s.say('And some ice. Kohakutou. Sprinkle it round them.', '琥珀糖を、氷みたいに');
  const h = auto ? null : s.hint('kohakutou: scatter it', '琥珀糖をちらす', () => pile.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.02, 0)), { circle: 40 });
  // the shards are small: the lid they rest in takes the click too
  const lid = k.p.ShiroAn?.parts.ShiroAn_Lid;
  if (!auto) await new Promise((res) => {
    const offs = [pile, lid].filter(Boolean).map((o) => k.clickable(o, { label: 'kohakutou', jp: '琥珀糖', lift: o === pile ? 0.004 : 0, onClick: () => { offs.forEach((f) => f()); res(); } }));
  });
  h?.remove();
  const body = plate.parts.GlassPlate_Body;
  const rc = new THREE.Raycaster();
  const seals = s.state.plated.map((c) => plate.worldToLocal(c.holder.getWorldPosition(new THREE.Vector3())));
  const spots = [];
  for (let tries = 0; spots.length < Math.min(14, shards.length) && tries < 900; tries++) {
    const a = Math.random() * Math.PI * 2, r = 0.012 + Math.sqrt(Math.random()) * 0.068;
    const p = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
    if (seals.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < (spots.length < 9 ? 0.0235 : 0.019))) continue;
    if (spots.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < (spots.length < 9 ? 0.0165 : 0.010))) continue;
    spots.push(p);
  }
  body.updateWorldMatrix(true, false);
  const jobs = spots.map(async (p, i) => {
    const o = shards[i];
    const w = plate.localToWorld(p.clone().setY(0.06));
    rc.set(w, new THREE.Vector3(0, -1, 0));
    const hit = rc.intersectObject(body, false)[0];
    const at = hit ? hit.point : plate.localToWorld(p.clone().setY(0.002));
    const n = hit ? hit.face.normal.clone().transformDirection(body.matrixWorld) : new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28));
    if (!auto) await wait(i * 0.09);
    k.scene.attach(o);
    if (auto) { o.position.copy(at); o.quaternion.copy(q); plate.attach(o); return; }
    await arc(o, { pos: at, quat: q }, { dur: 0.55, height: 0.09, squash: 0 });
    plate.attach(o);
    s.audio.play('ceramic_clink', { vol: 0.12, rate: 2.2 + Math.random() * 0.5 });
  });
  await Promise.all(jobs);
  s.state.kohaku = spots.length;
}

// ------------------------------------------------------------------ photo
function viewfinder() {
  const el = document.createElement('div');
  el.className = 'viewfinder';
  el.innerHTML = '<i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i><span class="vf-info"></span><div class="vf-keys">drag to frame &nbsp;·&nbsp; wheel to zoom &nbsp;·&nbsp; click to focus &nbsp;·&nbsp; L for the lamp</div><button class="shutter" aria-label="Take the picture"><i></i></button>';
  document.body.classList.add('shooting');
  document.getElementById('hud').appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));
  return el;
}

/** Pin a print of the photo on the gallery wall: paper, a strip of washi tape, the picture. */
async function pinPrint(s, url, index) {
  const apt = s.game.apartment, st = apt.stations.gallery;
  if (!st) return;
  const dir = st.target.clone().sub(st.pos).normalize();
  _rc.set(st.pos, dir);
  const meshes = [];
  apt.scene.traverse((o) => { if (o.isMesh && o.visible) meshes.push(o); });
  const hit = _rc.intersectObjects(meshes, false)[0];
  if (!hit) return;
  const img = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = url; });
  const W = 0.15, Hh = W * (img.height / img.width);
  const c = document.createElement('canvas'); c.width = 640; c.height = Math.round(640 * (Hh + 0.024) / (W + 0.016));
  const x = c.getContext('2d');
  x.fillStyle = '#f4efe6'; x.fillRect(0, 0, c.width, c.height);
  const pad = Math.round(c.width * 0.05);
  x.drawImage(img, pad, pad, c.width - pad * 2, c.height - pad * 2.6);
  x.fillStyle = 'rgba(60,40,30,0.75)'; x.font = '26px "Zen Kurenaido", serif';
  const d = new Date();
  x.fillText(`${s.R.title}  ${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`, pad, c.height - pad * 0.75);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const geo = new THREE.PlaneGeometry(W + 0.016, Hh + 0.024, 12, 12);
  const pa = geo.attributes.position;
  for (let i = 0; i < pa.count; i++) { const px = pa.getX(i), py = pa.getY(i); pa.setZ(i, 0.0012 * Math.sin(px * 30 + py * 21) + 0.002 * (py / Hh) ** 2); }   // the paper curls a little
  geo.computeVertexNormals();
  const print = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, side: THREE.DoubleSide }));
  const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
  const col = index % 4, row = Math.floor(index / 4) % 3;
  const right = new THREE.Vector3().crossVectors(UP, n).normalize();
  const at = hit.point.clone().addScaledVector(n, 0.004).addScaledVector(right, (col - 1.5) * 0.19).add(new THREE.Vector3(0, 0.12 - row * 0.17, 0));
  print.position.copy(at);
  print.lookAt(at.clone().add(n));
  print.rotateZ((Math.random() - 0.5) * 0.12);
  print.castShadow = true; print.receiveShadow = true;
  const tape = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.016), new THREE.MeshStandardMaterial({ color: 0xe9b7a8, roughness: 0.8, transparent: true, opacity: 0.82 }));
  tape.position.set(0, (Hh + 0.024) / 2 - 0.002, 0.0008); tape.rotation.z = 0.08;
  print.add(tape);
  apt.scene.add(print);
}

/** A white card held beside the lens: soft light back into the shaded side of the food, so faces never go grey. */
function bounce(s) {
  const a = s.game.apartment, L = a.pendantFill, keep = L && { p: L.position.clone(), c: L.color.clone(), d: L.distance };
  if (!L) return { aim() {}, off() {} };
  L.color.set(0xffefdc); L.distance = 1.4;
  const v = new THREE.Vector3(), side = new THREE.Vector3();
  return {
    aim(cam, at, E = 0.95) {
      v.copy(cam).sub(at); const d = v.length(); side.set(-v.z, 0, v.x).normalize();          // to the lens' left, a little above it
      L.position.copy(at).addScaledVector(v, 0.95).addScaledVector(side, d * 0.55); L.position.y += d * 0.2;
      L.intensity = E * L.position.distanceToSquared(at);
    },
    off() { L.position.copy(keep.p); L.color.copy(keep.c); L.distance = keep.d; a.lampOn(a.lamp, a.evening); },
  };
}

export async function phasePhoto(s) {
  const k = s.k, eng = s.game.engine, rig = s.rig;
  const P = plateSurface(s);
  const target = P.c.clone().setY(P.y + 0.012);
  // open on the food, not on the table: far enough back that the pieces fill the middle of the frame
  const bx = new THREE.Box3();
  for (const c of s.state.plated || s.state.cookies) if (c.vol?.mesh) bx.expandByObject(c.vol.mesh, true);
  const sz = bx.getSize(new THREE.Vector3()), pitch = sz.y > 0.055 ? 0.4 : sz.y > 0.024 ? 0.52 : 0.66;       // a tall piece is met at eye level, cookies from above
  const tall = sz.y * Math.cos(pitch) + sz.z * Math.sin(pitch), T17 = 2 * Math.tan(THREE.MathUtils.degToRad(17));
  const near = bx.isEmpty() ? 0.4 : THREE.MathUtils.clamp(Math.max(tall / (0.6 * T17), sz.x / (0.62 * T17 * 1.6)), 0.24, 0.42);
  if (!bx.isEmpty()) { bx.getCenter(target); }
  const st = { yaw: 0.15, pitch, dist: near, fov: 34, ty: target.clone(), focus: near };
  const place = () => {
    const pos = st.ty.clone().add(new THREE.Vector3(Math.sin(st.yaw) * Math.cos(st.pitch), Math.sin(st.pitch), Math.cos(st.yaw) * Math.cos(st.pitch)).multiplyScalar(st.dist));
    return pos;
  };
  const card = bounce(s); card.aim(place(), st.ty);
  await rig.goTo(place(), st.ty, { fov: st.fov, duration: 1.4 });
  const par = rig.parallax, br = rig.breath;
  rig.parallax = 0; rig.breath = 0.35;
  s.say('Picture! Before I eat them all.', '食べちゃう前に写真！');
  const vf = viewfinder();
  const info = vf.querySelector('.vf-info');
  eng.focus(st.dist, 0.13, 1.1);               // the whole dish sharp, the room behind it only just soft
  let last = null, dragged = 0, shots = 0;
  const offIn = s.input.on((t, d) => {
    if (t === 'down') { last = s.input.px.clone(); dragged = 0; }
    if (t === 'up') {
      if (dragged < 6) {   // click: focus where you point
        const meshes = []; k.scene.traverse((o) => { if (o.isMesh && o.visible && !o.isInstancedMesh) meshes.push(o); });
        const hit = rayHit(s, meshes);
        if (hit) { st.focus = hit.distance; st.picked = true; s.audio.play('knob', { vol: 0.08, rate: 2.2 }); }
      }
      last = null;
    }
    if (t === 'wheel') st.dist = THREE.MathUtils.clamp(st.dist * (1 + d * 0.08), 0.16, 0.9);
    if (t === 'key' && (d === 'l' || d === 'L')) { s.game.apartment.lampOn(!s.game.apartment.lamp); s.audio.play('lighter_click', { vol: 0.3 }); }
  });
  const shoot = async () => {
    s.audio.play('shutter', { vol: 0.7 });
    const flash = document.createElement('div'); flash.className = 'flash'; document.body.appendChild(flash);
    eng.composer.render(0.016);
    const url = eng.snapshot('image/jpeg', 0.9);
    requestAnimationFrame(() => flash.classList.add('go'));
    setTimeout(() => flash.remove(), 900);
    // keep the dish: every voxel of every cookie, where it sits on which plate, and the picture
    const plate = s.state.plateObj || k.p.PlateRinka;
    const cookies = await Promise.all(s.state.plated.map(async (c) => {
      const d = await c.vol.exportData();
      const buf = {};
      for (const key of ['d', 'col', 'paint', 'mat', 'expo', 'depth0', 'flour']) buf[key] = await pack(new Uint8Array(d[key].buffer.slice(0)));
      const m = new THREE.Matrix4().copy(plate.matrixWorld).invert().multiply(c.holder.matrixWorld);
      const rel = (o) => new THREE.Matrix4().copy(plate.matrixWorld).invert().multiply(o.matrixWorld).toArray();
      // fruit and pearls ride on the volume (a lidded puff keeps its own on the lid's entry)
      const garnish = c.lid ? [] : (c.decor || []).filter((o) => o.visible).map((o) => ({ prop: o.userData.prop || 'Pearl', matrix: rel(o) }));
      return { shape: c.shape, container: c.container || null, dims: d.dims, h: d.h, baked: d.baked, data: buf, matrix: m.toArray(), garnish };
    }));
    for (const c of s.state.plated) {
      if (!c.lid) continue;
      const d = await c.lid.vol.exportData();
      const buf = {};
      for (const key of ['d', 'col', 'paint', 'mat', 'expo', 'depth0', 'flour']) buf[key] = await pack(new Uint8Array(d[key].buffer.slice(0)));
      const m = new THREE.Matrix4().copy(plate.matrixWorld).invert().multiply(c.lid.vol.mesh.matrixWorld);
      const rel = (o) => new THREE.Matrix4().copy(plate.matrixWorld).invert().multiply(o.matrixWorld).toArray();
      const garnish = [...(c.cherry ? [{ prop: 'Cherry', matrix: rel(c.cherry) }] : []), ...(c.decor || []).filter((o) => o.visible).map((o) => ({ prop: o.userData.prop || 'Pearl', matrix: rel(o) }))];
      cookies.push({ shape: 'puff lid', container: null, dims: d.dims, h: d.h, baked: d.baked, data: buf, matrix: m.toArray(), meshSpace: true, garnish });
    }
    const id = 'dish_' + Date.now();
    // and the finished plate itself, every bead and ribbon in place, so a memory looks exactly like the day it was made
    const { freeze } = await import('../food/frozen.js');
    const frozen = await freeze(plate, k.kit).then((f) => f.data).catch((e) => { console.warn(e); return null; });
    await save.set('dishes', id, { id, frozen, recipe: s.recipe, plate: plate.name || 'PlateRinka', bake: s.state.bake, cookies, date: Date.now() }).catch((e) => console.warn(e));
    const photos = await save.all('photos').catch(() => []);
    await save.set('photos', id, { id, dish: id, url, cam: { yaw: st.yaw, pitch: st.pitch, dist: st.dist, focus: st.focus }, date: Date.now() }).catch(() => {});
    const pr = document.createElement('div'); pr.className = 'print';
    pr.innerHTML = `<img src="${url}"><span>${s.R.title}</span>`;
    document.getElementById('hud').appendChild(pr);
    requestAnimationFrame(() => pr.classList.add('in'));
    setTimeout(() => { pr.classList.add('out'); setTimeout(() => pr.remove(), 900); }, 2600);
    pinPrint(s, url, photos.length);
    shots++;
  };
  await new Promise((res) => {
    const offKey = s.input.on((t, d) => {
      if (t === 'key' && (d === ' ' || d === 'Enter')) snap();
    });
    let taken = false; const snap = () => { if (taken) return; taken = true; vf.classList.add('taken'); shoot().then(() => { offKey(); res(); }); };
    vf.querySelector('.shutter').onclick = snap;
    const loop = eng.add((dt) => {
      if (s.input.down && last) {
        const dx = s.input.px.x - last.x, dy = s.input.px.y - last.y;
        dragged += Math.abs(dx) + Math.abs(dy);
        st.yaw -= dx * 0.006; st.pitch = THREE.MathUtils.clamp(st.pitch + dy * 0.004, 0.12, 1.45);
        last.copy(s.input.px);
      }
      rig.set(place(), st.ty, st.fov);
      const want = st.focus;
      card.aim(eng.camera.position, st.ty);
      if (st.picked) eng.focus(want, Math.max(0.04, want * 0.2), 1.5); else eng.focus(st.dist, 0.13, 1.1);     // the whole dish sharp until you choose a point
      info.textContent = `f/2.8 · ${Math.round(st.dist * 100)}cm · ${s.game.apartment.lamp ? 'lamp' : 'window'}`;
      if (shots) { loop(); }
    });
  });
  offIn(); card.off(); document.body.classList.remove('shooting');
  vf.classList.remove('on'); setTimeout(() => vf.remove(), 600);
  rig.parallax = par; rig.breath = br;
  s.say('Going on the wall.', '壁に飾っとくね');
  s.game.profile.stat('photos');
  await wait(1.2);
}

// ------------------------------------------------------------------ eat
export class Crumbs {
  constructor(scene, floor) {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i); v.multiplyScalar(0.7 + Math.sin(v.x * 7.1 + v.y * 3.3) * 0.18 + Math.cos(v.z * 5.7) * 0.12); v.y *= 0.62; p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.82, flatShading: true }), 600);
    this.mesh.count = 0; this.mesh.castShadow = true; this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
    this.list = []; this.floor = floor;
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3();
  }
  spawn(p, color, vel) {
    if (this.list.length >= 600) this.list.shift();
    const c = { p: p.clone(), v: vel, r: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6), w: new THREE.Vector3().randomDirection().multiplyScalar(14), s: 0.0005 + Math.random() * 0.0013, sleep: false, col: new THREE.Color().setRGB(...color.map((x) => (x / 255) ** 2.2)) };
    this.list.push(c);
    this.mesh.setColorAt(this.list.length - 1, c.col);
  }
  update(dt, onLand) {
    const L = this.list;
    for (let i = 0; i < L.length; i++) {
      const c = L[i];
      if (!c.sleep) {
        c.v.y -= 9.81 * dt; c.p.addScaledVector(c.v, dt);
        c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt;
        const fy = this.floor(c.p) + c.s * 0.5;
        if (c.p.y < fy) {
          c.p.y = fy;
          if (Math.abs(c.v.y) > 0.25) onLand?.(c);
          c.v.y = -c.v.y * 0.22; c.v.x *= 0.5; c.v.z *= 0.5; c.w.multiplyScalar(0.4);
          if (Math.abs(c.v.y) < 0.05) { c.sleep = true; c.v.set(0, 0, 0); }
        }
      }
      this._q.setFromEuler(c.r); this._s.setScalar(c.s);
      this.mesh.setMatrixAt(i, this._m.compose(c.p, this._q, this._s));
      this.mesh.setColorAt(i, c.col);
    }
    this.mesh.count = L.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

/** Crumb colour: surface bits carry the bake, the inside stays pale and toasty. */
function crumbColor(r, g, b, depth, bake) {
  const crust = depth < 2 ? 1 : depth < 4 ? 0.5 : 0.15;
  const k = Math.min(1, bake * 0.75) * crust;
  return [r + (176 - r) * k, g + (112 - g) * k, b + (56 - b) * k].map((x) => Math.max(0, Math.min(255, x * (0.96 + Math.random() * 0.08))));
}

export async function phaseEat(s) {
  const k = s.k, cam = s.game.engine.camera, eng = s.game.engine;
  const P = plateSurface(s);
  const crumbs = s.crumbs || (s.crumbs = new Crumbs(k.scene, (p) => (Math.hypot(p.x - P.c.x, p.z - P.c.z) < P.r ? P.y : TABLE_Y)));
  const offCr = eng.add((dt) => crumbs.update(dt, () => { if (Math.random() < 0.2) s.audio.play('crumbs', { vol: 0.06, rate: 1.4 }); }));
  // sit down to it: the plate fills the view, whatever its size
  const d = Math.max(0.3, P.r * 2.7);
  await s.rig.goTo(new THREE.Vector3(P.c.x, P.y + d * 0.74, P.c.z + d * 0.86), new THREE.Vector3(P.c.x, P.y + 0.008, P.c.z + 0.006), { fov: 36, duration: 1.3 });
  eng.focus(d * 1.13, 0.3, 0);
  // eat it yourself, or bring it to the one who asked
  const lord = s.game.landlord, guest = s.game.visits?.waiting, shop = s.game.asks?.wants(s.recipe), who = lord && await new Promise((res) => {
    const ask = (name, want) => (want === s.recipe ? 'take it to ' : 'offer it to ') + name, all = [guest && ['guest', (guest.wants(s.recipe) ? 'take it to ' : 'offer it to ') + guest.L.name], shop && ['shop', `take it to ${ASKS[shop].name}`], ['lord', ask('Daifuku', s.game.orders?.now?.want)], ['me', 'eat it myself']].filter(Boolean), H = [], n = all.length - 1;
    all.forEach(([v, text], i) => H.push(s.ov.hint(text, { anchor: () => new THREE.Vector3(P.c.x + P.r * (n > 2 ? 1.95 : n > 1 ? 1.42 : 1.0) * (i / n * 2 - 1), P.y + 0.01, P.c.z + P.r * 1.16), choice: () => { H.forEach((h) => h.remove()); res(v); } })));
  }), served = who === 'guest' ? await guest.serve(s) : who === 'shop' ? await (await import('../market/treat.js')).treat(s, shop) : who === 'lord' && await (await import('../story/serve.js')).serve(s);
  if (served && who === 'guest') s.game.book?.ate(guest.L.key, s.recipe, served.wanted);
  if (!served) s.say('Now the best part. Pick one.', 'いちばん大事なところ。どれにする？');
  const bake = s.state.bake?.amount ?? 0.82;
  const card = bounce(s), up = new THREE.Vector3(), offCard = eng.add(() => card.aim(cam.position, cam.localToWorld(up.set(0, -0.02, -0.19)), 0.8));
  let eaten = served ? 2 : 0;
  for (; !served;) {
    const left = s.state.plated.filter((c) => !c.eaten);
    if (!left.length) break;
    const c = await new Promise((res) => {
      const offs = left.map((ck) => k.clickable(ck.holder, { label: eaten ? 'another' : 'eat', jp: eaten ? 'もう一枚' : '食べる', lift: 0.005, onClick: () => { offs.forEach((f) => f()); if (doneOff) doneOff(); res(ck); } }));
      let doneOff = null;
      if (eaten) doneOff = k.clickable((s.state.plateObj || k.p.PlateRinka).parts.Plate_Rinka || s.state.plateObj || k.p.PlateRinka, { label: 'save the rest', jp: '残りはとっておく', lift: 0, onClick: () => { offs.forEach((f) => f()); doneOff(); res(null); } });
    });
    if (!c) break;
    k.lifts.delete(c.holder);
    // bring it up to the camera, top toward you, ears up
    const home = { parent: c.holder.parent, pos: c.holder.position.clone(), quat: c.holder.quaternion.clone() };
    const hold = { pull: 0 };
    const cup = !!c.container;                       // eaten from its peel with a spoon, not bitten
    const pose = () => ({
      pos: cam.localToWorld(new THREE.Vector3(0.0, cup ? -0.035 : -0.01, (cup ? -0.21 : -0.17) + hold.pull)),
      quat: cam.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), cup ? 0.95 : c.face ? 0.62 : Math.PI / 2 - 0.42))
        .multiply(c.face ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(c.face.x, c.face.z)) : new THREE.Quaternion()),   // hedgehogs look at you
    });
    s.audio.play('cloth', { vol: 0.15, rate: 1.3 });
    s.game.hands?.keep(c.holder, 'Treat');
    await arc(c.holder, pose, { dur: 0.75, height: 0.05, squash: 0 });
    const follow = eng.add(() => { const p = pose(); c.holder.position.lerp(p.pos, 0.25); c.holder.quaternion.slerp(p.quat, 0.25); });
    eng.focus(cup ? 0.21 : 0.17, 0.05, 1.8);
    const v = c.vol;
    const info0 = await v.info();
    v.mesh.geometry.computeBoundingBox();
    const bb = v.mesh.geometry.boundingBox, ctr = bb.getCenter(new THREE.Vector3());
    const Rad = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2;
    const midY = (bb.min.y + bb.max.y) / 2;
    const h = eaten === 0 ? s.hint('click: small bite · hold: big bite', 'クリックでひとくち・長押しで大きく', () => cam.localToWorld(new THREE.Vector3(0.06, -0.05, -0.3)), { offset: [10, 10], life: 6 }) : null;
    const tall = bb.max.y - bb.min.y > 0.019;               // a round sweet is bitten where you click it; a biscuit, through its whole thickness
    let bites = 0;
    const vp = new THREE.Vector3();
    // a click beside the food still bites: the crumb of it closest to the pointer
    const nearest = (ray) => {
      const pa = v.mesh.geometry.attributes.position, r0 = ray.ray || ray, M = v.mesh.matrixWorld; let best = 0.05 ** 2, at = null;
      for (let i = 0; i < pa.count; i += 3) { vp.fromBufferAttribute(pa, i).applyMatrix4(M); const d = r0.distanceSqToPoint(vp); if (d < best) { best = d; (at ||= new THREE.Vector3()).copy(vp); } }
      return at && { point: at };
    };
    // how far out there is still food in this direction, or null when that side is gone
    const edgeAt = (a) => {
      const pa = v.mesh.geometry.attributes.position; let m = null;
      for (let i = 0; i < pa.count; i += 2) { const x = pa.getX(i) - ctr.x, z = pa.getZ(i) - ctr.z; let q = Math.abs(Math.atan2(x, z) - a); if (q > Math.PI) q = Math.PI * 2 - q; if (q < 0.3) m = Math.max(m ?? 0, Math.hypot(x, z)); }
      return m;
    };
    for (;;) {
      // where you click is where you bite
      const press = await new Promise((res) => {
        let t0 = 0, hit = null;
        const off = s.input.on((t) => {
          if (t === 'down') { hit = rayHit(s, [v.mesh]) || nearest(s.input.rayFromPointer()); t0 = performance.now(); }
          if (t === 'up') { off(); res({ hit, held: (performance.now() - t0) / 1000 }); }
        });
      });
      const L = press.hit ? v.mesh.worldToLocal(press.hit.point.clone()) : ctr.clone().add(new THREE.Vector3(0, 0, Rad));
      const big = press.held > 0.32;
      if (cup) {
        // a spoonful: scoop down and toward you from where you clicked; the cut shows the smooth set filling
        const r = (big ? 0.0135 : 0.0096) * (c.scoop || 1.5);
        await tween(0.1, (e) => { hold.pull = e * 0.03; }, ease.in);
        s.audio.play('squeeze', { vol: big ? 0.5 : 0.36, rate: big ? 0.75 : 0.9 });
        await v.ops([{ op: 'bite', c: [L.x, L.y - r * (c.scoop ? 0.15 : 0.3), L.z], dir: [0, -1, 0], r, spoon: true }]);
        tween(0.25, (e) => { hold.pull = 0.03 * (1 - e); }, ease.out);
        bites++;
        if (c.nibble?.(L, r)) { s.audio.play('squelch', { vol: 0.35, rate: 1.5 }); s.say(['Sour. Chewy. Good.', 'Strawberry. I knew it.', 'It stuck to my tooth.'][bites % 3]); }
        else if (bites === 1 && eaten === 0) setTimeout(() => s.say(...(s.recipe === 'dirt' ? ['Crunchy, then cold, then crunchy. Very good dirt.', ''] : s.recipe === 'tide' ? ['Cold. Blue. It tastes like holding your breath.', ''] : ['Cold, tangy, smooth. The lemon smell. Yes.', 'ひんやり、さわやか。レモンの香り'])), 900);
        h?.remove();
        const inf = await v.info();
        if (inf.volume < info0.volume * (c.enough || 0.30)) { await v.ops([{ op: 'fill', empty: true }]); c.clear?.(); s.audio.play('ceramic_clink', { vol: 0.25, rate: 1.8 }); break; }
        continue;
      }
      const r = (big ? 0.0118 : 0.0078) * (tall ? 1.3 : 1), biteY = tall ? THREE.MathUtils.clamp(L.y, bb.min.y + r * 0.35, bb.max.y - r * 0.35) : midY;
      const out = new THREE.Vector3(L.x - ctr.x, 0, L.z - ctr.z);
      if (out.lengthSq() < 1e-8) out.set(0, 0, 1);
      out.normalize();
      const rim = edgeAt(Math.atan2(out.x, out.z)) ?? Math.hypot(L.x - ctr.x, L.z - ctr.z);
      const reach = Math.min(rim, Math.max(Math.hypot(L.x - ctr.x, L.z - ctr.z), Rad * 0.55));
      const bc = new THREE.Vector3(ctr.x, biteY, ctr.z).addScaledVector(out, reach + r * (tall ? 0.1 : 0.42));
      await tween(0.11, (e) => { hold.pull = e * 0.045; }, ease.in);
      const soft = MORE[s.recipe]?.soft || s.recipe === 'seal' || s.recipe === 'puff' || s.recipe === 'dorayaki';   // bean paste, cream: a quiet bite, nothing to shatter
      if (c.cherry?.visible) { c.cherry.visible = false; s.audio.play('squeeze', { vol: 0.3, rate: 1.6 }); if (eaten === 0) setTimeout(() => s.say('Cherry first. Always.', 'さくらんぼから。いつも'), 300); }
      if (c.extra) for (const xv of c.extra) { const wp = v.mesh.localToWorld(bc.clone()); const xl = xv.mesh.worldToLocal(wp); const xd = new THREE.Vector3(-out.x, 0, -out.z).transformDirection(v.mesh.matrixWorld).transformDirection(xv.mesh.matrixWorld.clone().invert()); xv.ops([{ op: 'bite', c: [xl.x, xl.y, xl.z], dir: [xd.x, xd.y, xd.z], r: r * 1.1 }]); }
      if (s.recipe === 'puff') setTimeout(() => s.audio.play('cookie_bite', { vol: 0.35, rate: 1.3 }), 40);
      if (soft) s.audio.play('squeeze', { vol: big ? 0.55 : 0.4, rate: big ? 0.7 : 0.85 });
      else s.audio.play('cookie_bite', { vol: big ? 0.9 : 0.7, rate: big ? 0.9 : 1.05 });
      s.rig.shake(soft ? 0.001 : big ? 0.004 : 0.0025);
      const res = await v.ops([{ op: 'bite', c: [bc.x, bc.y, bc.z], dir: [-out.x, 0, -out.z], r }]);
      if (c.decor) for (const o of c.decor) if (o.visible && o.position.distanceTo(bc) < r * 1.2) o.visible = false;   // pearls the bite took
      // almond spines the bite reached go with it; a few caramel flakes fall
      const gone = s.almonds?.bite(c, bc, r) || 0;
      for (let i = 0; i < Math.min(gone, 4); i++) {
        const wp = v.mesh.localToWorld(bc.clone().add(new THREE.Vector3((Math.random() - 0.5) * r, (Math.random() - 0.3) * r, (Math.random() - 0.5) * r)));
        crumbs.spawn(wp, [176, 112, 52], new THREE.Vector3((Math.random() - 0.5) * 0.2, Math.random() * 0.2, (Math.random() - 0.5) * 0.2).add(new THREE.Vector3(0, -0.1, 0.12).applyQuaternion(cam.quaternion)));
      }
      if (gone) setTimeout(() => s.audio.play('crunch_eat', { vol: 0.35, rate: 1.25 }), 140);
      const cr = soft ? [] : res?.results?.[0]?.crumbs || [];
      for (let i = 0; i < cr.length; i += 7) {
        if (Math.random() > (big ? 0.75 : 0.5)) continue;
        const wp = v.mesh.localToWorld(new THREE.Vector3(cr[i], cr[i + 1], cr[i + 2]));
        const vel = new THREE.Vector3((Math.random() - 0.5) * 0.25, Math.random() * 0.25, (Math.random() - 0.5) * 0.25).add(new THREE.Vector3(0, -0.1, 0.12).applyQuaternion(cam.quaternion));
        if (Math.random() < 0.7) {          // you lean over the plate, so that is where most of it ends up
          const a = Math.random() * 6.28, q = Math.sqrt(Math.random()) * P.r * 0.85, t = Math.sqrt(Math.max(0.01, 2 * (wp.y - P.y) / 9.81));
          vel.set((P.c.x + Math.cos(a) * q - wp.x) / t, 0, (P.c.z + Math.sin(a) * q - wp.z) / t);
        }
        crumbs.spawn(wp, crumbColor(cr[i + 3], cr[i + 4], cr[i + 5], cr[i + 6], bake), vel);
      }
      if (s.state.faults?.shell && Math.random() < 0.3) { s.audio.play('egg_crack', { vol: 0.6, rate: 1.35 }); if (!s._shellSaid) { s._shellSaid = true; s.say('...That was shell.', '…今の、殻だよ'); } }
      tween(0.25, (e) => { hold.pull = 0.045 * (1 - e); }, ease.out);
      if (!soft) setTimeout(() => s.audio.play('crunch_eat', { vol: 0.55 }), 260);
      bites++;
      if (bites === 1 && eaten === 0) setTimeout(() => (s.state.faults?.raw ? s.say('Doughy. We are calling it a style.', '生っぽい。こういうスタイルってことで') : s.state.faults?.burnt ? s.say('Smoky. Mostly smoke.', 'スモーキー。ほぼ煙') : s.recipe === 'puff' ? s.say('Crackly top, all that cream. Worth the oven.', 'サクサクの帽子、クリームたっぷり') : MORE[s.recipe]?.bite ? s.say(MORE[s.recipe].bite, '') : soft ? s.say('Smooth. Barely sweet. Correct.', 'なめらか。甘さひかえめ') : s.say('Crunchy edge, soft middle. Correct.', 'ふちはサクッ、中はほろっ')), 900);
      h?.remove();
      const inf = await v.info();
      if (inf.volume < info0.volume * (tall ? 0.24 : 0.16) || bites >= 16) {
        await wait(0.35);
        await v.ops([{ op: 'bite', c: [ctr.x, midY, ctr.z], dir: [0, 0, 1], r: Rad * 1.4 }]);
        s.almonds?.bite(c, new THREE.Vector3(ctr.x, midY, ctr.z), Rad * 3);
        s.audio.play(soft ? 'squeeze' : 'crunch_eat', { vol: 0.5, rate: soft ? 0.8 : 1 });
        break;
      }
    }
    follow();
    c.eaten = true;
    v.dispose();
    if (c.extra) c.extra.forEach((xv) => xv.dispose());
    if (cup) {
      // the empty peel goes back where it was
      await arc(c.holder, { pos: home.pos.clone().applyMatrix4(home.parent.matrixWorld), quat: home.parent.getWorldQuaternion(new THREE.Quaternion()).multiply(home.quat) }, { dur: 0.7, height: 0.05, squash: 0.03 });
      home.parent.attach(c.holder);
    } else c.holder.removeFromParent();
    eaten++;
    s.game.profile.stat('cookies_eaten');
    eng.focus(d * 1.13, 0.3, 0);
    if (eaten === 1) s.say('Another? Or save the rest. For me.', 'もう一枚？ 残りは私の');
  }
  offCr(); offCard(); card.off();
  // reward: first time this recipe is finished, plus a little for eating it fresh
  const prof = s.game.profile;
  const key = s.recipe === 'bear' ? 'animal_cookies_done' : s.recipe + '_done';
  const first = !prof.data.unlocked[key];
  const bad = verdict(s), gain = Math.round(((first ? 800 : 0) + eaten * 60) * (bad?.pay ?? 1) * (prof.data.unlocked.sky_stars ? 1.1 : 1) / 10) * 10 + (served?.extra || 0);
  prof.data.unlocked[key] = true;
  prof.data.yen += gain;
  const skill = { bear: 'cutout_cookies', hedgehog: 'cutout_cookies', seal: 'wagashi', lemon: 'chilled_desserts', dirt: 'chilled_desserts', puff: 'choux_pastry', honey: 'honey_cakes', dorayaki: 'wagashi' }[s.recipe] || MORE[s.recipe]?.skill || (s.recipe.startsWith('tart') ? 'fruit_tarts' : 'cutout_cookies');
  prof.data.skills[skill] = (prof.data.skills[skill] || 0) + 1;
  await prof.store();
  prof.data.dishes = { ...(prof.data.dishes || {}), [s.recipe]: (prof.data.dishes?.[s.recipe] || 0) + 1 };
  const stars = bad ? Math.max(1, 3 - bad.count) : 3; if (stars === 3) prof.stat('three_stars'); await prof.store();
  s.audio.play('plate_set', { vol: 0.4 });
  await s.ov.result({ id: s.recipe, name: NAMES[s.recipe], stars, line: served ? (bad ? 'He ate it anyway.' : served.wanted ? served.note || 'Exactly what he asked for.' : 'He did not ask. He did not mind.') : bad ? bad.line[0] : first ? 'First time, and it looks like the picture.' : 'Not bad, roommate. Not bad at all.', gain });
  if (served && s.game.life) { s.game.life.back = served.back || { at: [5.55, 0.98], look: [4.5, 1.62, 0.7] }; s.game.life.after = () => { s.game.apartment.sit = null; return served.after(); }; } else await wait(2.5);
}
