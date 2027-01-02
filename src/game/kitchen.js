import * as THREE from 'three';
import { B } from '../core/assets.js';
import { PropKit } from './props.js';
import { spring } from './motion.js';
import { loadMagnets, makeMagnet } from './magnets.js';
import { dirtKit } from './dirt.js';
import { MORE, SHELF, COUNTER } from './more/index.js';
import { moreKit } from './more/play.js';

export const TABLE_Y = 0.72;
const UP = new THREE.Vector3(0, 1, 0);
const yaw = (deg) => new THREE.Quaternion().setFromAxisAngle(UP, THREE.MathUtils.degToRad(deg));

/**
 * The cooking set inside the apartment: where every prop lives (fridge shelf, pantry, counter, table),
 * hover feedback for anything you can pick up, and camera framings for close work.
 * Coordinates are authored in Blender space via B(x, y, z) (z up) to match the apartment model.
 */
export class Kitchen {
  constructor(game) {
    this.game = game;
    this.apt = game.apartment;
    this.scene = game.apartment.scene;
    this.kit = game.kit ||= new PropKit(game.engine);
    this.p = {};          // placed props by name
    this.lifts = new Map();
  }

  async setup(recipe) {
    await Promise.all([this.kit.load(), loadMagnets()]); if (recipe === 'dirt' || this.game.book?.brought('dirt')) await dirtKit(this.kit);        // what somebody brought from home
    const far = Object.keys(MORE).filter((id) => id === recipe || this.game.book?.brought(id)); if (far.length) await moreKit(this.kit);
    const { apt } = this;
    const place = (name, pos, rotDeg = 0, parent = this.scene) => {
      const o = this.kit.make(name);
      o.position.copy(pos);
      o.quaternion.copy(yaw(rotDeg));
      parent.add(o);
      this.p[name] = o;
      return o;
    };
    // fridge, top shelf of the chilled compartment
    place('Butter', B(2.53, 2.83, 0.785), -8);
    place('Eggs', B(2.74, 2.86, 0.785), 4);
    // pantry: middle shelf faces the room (+x)
    place('Flour', B(0.2, 1.62, 0.918), 88);
    place('Sugar', B(0.2, 1.80, 0.918), 93);
    place('Cocoa', B(0.19, 1.96, 0.918), 70);
    place('Strawberry', B(0.21, 2.12, 0.918), 96);
    place('ChocoChips', B(0.2, 1.76, 1.318), 90);
    // prep table
    place('Board', B(1.58, 1.11, TABLE_Y), 1.5);
    place('Scale', B(1.97, 1.08, TABLE_Y), -6);
    place('Notepad', B(1.16, 1.02, TABLE_Y), 9);
    place('Tray', B(1.02, 2.9, 0.85), 2);          // toaster tray waits on the counter
    // bowl sits on the scale platform
    const scaleTop = this._topOf(this.p.Scale.parts.Scale_Platform || this.p.Scale) + 0.0005;
    place('Bowl', new THREE.Vector3(this.p.Scale.position.x, scaleTop, this.p.Scale.position.z), 0);
    // utensils wait on the counter behind the table, clear of the stove
    place('Whisk', B(1.37, 2.835, 0.89), 172);
    place('Spatula', B(0.62, 2.645, 0.85), 88);
    // tools wait on the counter's wooden board (x 1.16..1.56, top at 0.89), clear of the stove
    place('RollingPin', B(1.36, 2.755, 0.89), 2);
    place('Skewer', B(1.42, 3.10, 0.89), 10);
    place('CutterBear', B(1.25, 3.03, 0.89), 0);
    place('PlateRinka', B(2.61, 0.29, 0.876), 0);          // three plates in a row at the front of the sideboard
    if (this.kit.src.GlassPlate) place('GlassPlate', B(2.84, 0.265, 0.876), 0);
    if (this.kit.src.Kohaku) place('Kohaku', B(2.725, 0.405, 0.876), 0);
    // shopping basket waits by the fridge
    place('Basket', B(2.12, 2.25, 0.0), -24);
    // eleven iced biscuits on the freezer door, one per recipe
    this.cards = new Map();
    const pin = (id, col, row) => {
      const card = makeMagnet(id); card.position.copy(B(2.475 + col * 0.165, 2.5535, 1.387 - row * 0.108)); card.rotation.z = ((id.charCodeAt(0) * 7 + id.length * 5) % 9 - 4) * 0.012;
      this.scene.add(card);
      const door = ['Fridge_FreezerDoor', 'Fridge_Door'].map((n) => apt.nodes[n]).find((d) => d && new THREE.Box3().setFromObject(d).expandByScalar(0.02).containsPoint(card.position));
      if (door) door.attach(card);
      this.cards.set(card, id); this.magnets[id] = card;
      return card;
    };
    this.magnets = {};
    const card = pin('bear', 0, 0); pin('hedgehog', 1, 0); pin('seal', 2, 0);
    if (this.kit.src.Lemon) pin('lemon', 0, 1);
    this.card = card;
    // caramel almonds wait on the pantry's top shelf
    if (this.kit.src.Almonds) place('Almonds', B(0.22, 1.98, 1.318), 75);
    // homemade white bean paste keeps in the fridge, middle shelf
    if (this.kit.src.ShiroAn) place('ShiroAn', B(2.64, 2.86, 0.556), 12);
    // lemon cheesecake: lemon and cream cheese in the fridge's lower shelf, black sesame paste in the pantry, knife and spoon on the counter
    if (this.kit.src.Lemon) {
      place('Lemon', B(2.5, 2.84, 0.556), -14);
      place('CreamCheese', B(2.8, 2.88, 0.556), 6);
      place('Knife', B(1.3, 2.632, 0.85 + (this.kit.src.Knife.userData.thick ?? 0.005)), 0).body.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
      this.p.Knife.quaternion.copy(yaw(-4));
      place('Spoon', B(1.52, 2.635, 0.85), 4);
    }
    // seal cream puffs: the pan waits on the right burner, handle angled out; cream and cherries at the back of the
    // fridge's middle shelf; the piping bag lies on the counter
    if (this.kit.src.Pan) {
      place('Pan', B(2.06, 2.95, 1.035), 145);
      place('CreamJug', B(2.57, 3.0, 0.556), 160);
      place('Cherries', B(2.77, 3.0, 0.556), 20);
      const bag = place('PipingBag', B(0.93, 2.645, 0.85), 3);
      bag.body.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
      bag.body.position.set(0.12, 0.034, 0);
      bag.userData.home = { pos: bag.position.clone(), quat: bag.quaternion.clone(), bodyQ: bag.body.quaternion.clone(), bodyP: bag.body.position.clone() };
      const pc = bag.parts.PipingBag_Cream;
      if (pc) { pc.material = pc.material.clone(); pc.visible = false; }
      pin('puff', 1, 1);
    }
    // strawberry bear tart: the tin on the counter, a bowl of strawberries on the fridge's top shelf
    if (this.kit.src.TartTin) {
      place('TartTin', B(1.42, 2.93, 0.89), 0);
      place('FreshStrawberries', B(2.62, 2.86, 0.785), -10);
      pin('tart', 2, 1);
      if (this.kit.src.FreshBlueberries) {
        place('FreshBlueberries', B(2.478, 2.87, 0.306), 15);          // the bottom shelf: the top one is full
        pin('tartcat', 0, 2);
      }
      if (this.kit.src.FreshMuscat) {
        place('FreshMuscat', B(2.757, 2.88, 0.306), -20);
        place('FreshMango', B(2.612, 2.88, 0.306), 90);
        pin('tartgrape', 1, 2);
        pin('tartmango', 2, 2);
      }
    }
    // honeycomb bee cakes: honey in the pantry, the mold and dipper on the counter, the square plate with the others
    if (this.kit.src.HoneyJar) {
      place('HoneyJar', B(0.21, 1.575, 1.318), 95);
      place('HexMold', B(2.77, 0.085, 0.876), 4);
      place('HoneyDipper', B(2.95, 0.075, 0.876), -4);
      place('SquarePlate', B(3.08, 0.285, 0.876), 4);
      pin('honey', 1, 3);
    }
    if (this.kit.src.ShiroAn) {
      // homemade black sesame paste: the same canister, charcoal paste
      const kg = place('KuroGoma', B(0.22, 2.14, 1.318), -20);
      void kg;
    }
    // dorayaki: the griddle takes the pan's burner, ladle, turner and a square plate wait beside it, only when that card is picked
    if (this.kit.src.Griddle && this.kit.src.Anko) {
      place('Anko', B(2.66, 2.985, 0.785), 0); place('Griddle', B(2.06, 2.95, 1.035), 90); place('Ladle', B(2.285, 3.03, 0.85), 4); place('Turner', B(2.285, 2.86, 0.85), -3);
      for (const n of ['Griddle', 'Ladle', 'Turner']) this.p[n].visible = false; pin('dorayaki', 0, 3);
    }
    // worms in dirt, once Rowan has brought it: his tin lies on the pantry's top shelf with its key on the lid, the mug hangs about the counter
    if (this.kit.dirt) {
      place('RationTin', B(0.215, 1.885, 0.918), 90); const key = place('TinKey', B(0, 0, 0), 0), tin = this.p.RationTin; tin.body.add(key); key.position.set(-0.009, tin.tags.h + 0.0024, 0.0175);
      place('WormPack', B(0.215, 1.868, 1.318), 84); place('TinMug', B(1.76, 2.66, 0.85), 200); pin('dirt', 2, 3);
    }
    // the same for every other recipe somebody brought: its things stand ready, out of sight until its card is picked
    if (far.length) { for (const [n, [x, y, z, a]] of Object.entries({ ...SHELF, ...COUNTER })) if (this.kit.src[n]) place(n, B(x, y, z), a).visible = false; for (const id of far) pin(id, ...MORE[id].pin); }
    this.scene.add(this.game.engine.camera);   // camera-held objects (the basket) render as its children
    this.game.engine.add((dt) => this.update(dt));
    return this;
  }

  /** the tools one recipe needs come out onto the table when its card is picked; the others keep it clear */
  layFor(recipe) {
    const M = MORE[recipe]; if (M || this.p.Rice) { const want = new Set(M ? [...M.needs.pantry, ...M.needs.fridge, ...(M.props || [])] : []); for (const n of [...Object.keys(SHELF), ...Object.keys(COUNTER)]) if (this.p[n]) this.p[n].visible = want.has(n); for (const n of ['Flour', 'Sugar', 'Cocoa', 'Strawberry', 'RationTin']) if (this.p[n]) this.p[n].visible = !M || want.has(n); }
    const { HexMold: m, HoneyDipper: d } = this.p; if (!m || !d) return;
    const on = recipe === 'honey';
    const dora = recipe === 'dorayaki', { Pan, Griddle, Ladle, Turner } = this.p;
    if (Griddle) { Pan.visible = !dora; for (const o of [Griddle, Ladle, Turner]) o.visible = dora; }
    // the iron kettle lives on the other burner; for dorayaki it stands on the tray and leaves the burner to the bowl
    const pot = this.game.apartment.nodes.SK_tetsubin; if (pot) { const h = pot.userData.home ||= pot.position.clone(); pot.position.copy(h); if (dora) pot.position.add(new THREE.Vector3(-0.72, -0.163, 0)); }
    m.position.copy(on ? B(1.29, 1.23, TABLE_Y) : B(2.77, 0.085, 0.876)); d.position.copy(on || dora ? B(1.75, 1.30, TABLE_Y) : B(2.95, 0.075, 0.876));
  }

  _topOf(obj) { obj.updateWorldMatrix(true, true); return new THREE.Box3().setFromObject(obj).max.y; }

  /** Pick-up affordance: hovering lifts the prop a few millimetres on a spring and shows its name. */
  clickable(obj, h) {
    const st = { x: 0, v: 0, target: 0, base: obj.body ? obj.body.position.y : obj.position.y, node: obj.body || obj };
    this.lifts.set(obj, st);
    const off = this.game.input.register(obj, {
      cursor: 'hover',
      ...h,
      onEnter: (hit) => { st.target = h.lift ?? 0.006; this.game.audio.play('cloth', { vol: 0.05, rate: 1.6 }); h.onEnter?.(hit); },
      onLeave: () => { st.target = 0; h.onLeave?.(); },
    });
    return () => { off(); if (this.lifts.delete(obj)) st.node.position.y = st.base; };   // let go at once; if it was handed on before (lifts.delete), its new owner keeps the height
  }

  update(dt) {
    for (const [, st] of this.lifts) {
      if (Math.abs(st.x - st.target) < 1e-5 && Math.abs(st.v) < 1e-5) continue;
      spring(st, st.target, dt, 5, 0.55);
      st.node.position.y = st.base + st.x;
    }
  }

  /** Camera framing relative to a world point: back (toward the player), up, side, fov. */
  frame(target, { back = 0.32, up = 0.34, side = 0, fov = 34, lookUp = 0 } = {}) {
    const pos = target.clone().add(new THREE.Vector3(side, up, back));
    return { pos, target: target.clone().add(new THREE.Vector3(0, lookUp, 0)), fov };
  }

  world(name) { const o = this.p[name]; o.updateWorldMatrix(true, false); return o.getWorldPosition(new THREE.Vector3()); }
}

export { yaw };
