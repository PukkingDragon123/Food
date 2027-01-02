import * as THREE from 'three';
import { B } from '../core/assets.js';
import { Kitchen, TABLE_Y, yaw } from './kitchen.js';
import { Bowl } from './bowl.js';
import { Physics } from '../core/physics.js';
import { Puffs } from '../fx/puffs.js';
import { Mess } from '../fx/mess.js';
import { Drops } from '../fx/drops.js';
import { Loose } from './loose.js';
import { Scale } from './scale.js';
import { tween, wait, arc, ease, updateTweens } from './motion.js';
import { RECIPES, NAMES, boardOf } from './paper.js';
import { drawPad } from '../ui/sheet.js';
import { canvasMaterial } from './props.js';
import { phaseIcon } from '../ui/icons.js';
import { phaseCream, phaseEgg, phaseFlour } from './prep.js';
import { MORE, moreFlow, moreNeeds, TABLE, MORE_LABEL } from './more/index.js';
import { phaseKnead, phaseRoll, phaseCut, phaseDecorate, setupCutters } from './board.js';
import { phaseBake } from './bake.js';
import { phaseShape, phaseAlmonds } from './hedgehogCookie.js';
import { AlmondSpines } from './almonds.js';
import { phaseScoop, phaseDivide, phaseSealShape, skipSeal } from './seal.js';
import { phasePlate, phasePhoto, phaseEat } from './finish.js';
import { phaseHalve, phaseHollow, phaseLemonMix, phaseFill, phaseChill, phaseLemonDecorate, skipLemon } from './lemon.js';
import { phaseOpen, phaseCrush, phaseCocoa, phaseLayer, phaseWorms, skipDirt } from './dirt.js';
import { phaseChoux, phasePipe, phaseCraquelin, phasePuffCut, phaseWhip, phasePuffFill, phasePuffDecorate, skipPuff } from './puff.js';
import { phaseTartLine, phaseTartFill, phaseTartBerries, phaseTartDecorate } from './tart.js';
import { phaseSugar, phaseGriddle, phaseAnko, phaseFace, skipDora } from './dorayaki.js';
import { phaseHoney, phaseBatter, phasePour, phaseTrim, phaseUnmold, phaseBees, skipHoney } from './honey.js';

const FLOW = {
  bear: ['recipe', 'gather', 'unpack', 'cream', 'egg', 'flour', 'knead', 'roll', 'cut', 'decorate', 'bake', 'plate', 'photo', 'eat'],
  hedgehog: ['recipe', 'gather', 'unpack', 'cream', 'egg', 'flour', 'knead', 'roll', 'cut', 'shape', 'almonds', 'decorate', 'bake', 'plate', 'photo', 'eat'],
  seal: ['recipe', 'gather', 'unpack', 'scoop', 'knead', 'divide', 'shape', 'decorate', 'plate', 'photo', 'eat'],
  lemon: ['recipe', 'gather', 'unpack', 'halve', 'hollow', 'mix', 'fill', 'chill', 'decorate', 'plate', 'photo', 'eat'],
  puff: ['recipe', 'gather', 'unpack', 'choux', 'egg', 'pipe', 'craquelin', 'bake', 'cut', 'whip', 'fill', 'decorate', 'plate', 'photo', 'eat'],
  tart: ['recipe', 'gather', 'unpack', 'cream', 'egg', 'flour', 'knead', 'roll', 'line', 'bake', 'whip', 'fill', 'berries', 'decorate', 'plate', 'photo', 'eat'],
};
FLOW.tartcat = FLOW.tartgrape = FLOW.tartmango = FLOW.tart;
FLOW.honey = ['recipe', 'gather', 'unpack', 'cream', 'egg', 'honey', 'batter', 'pour', 'bake', 'trim', 'unmold', 'bees', 'photo', 'eat'];
FLOW.dorayaki = ['recipe', 'gather', 'unpack', 'sugar', 'egg', 'honey', 'batter', 'griddle', 'anko', 'face', 'plate', 'photo', 'eat'];
FLOW.dirt = ['recipe', 'gather', 'unpack', 'open', 'crush', 'cocoa', 'whip', 'layer', 'worms', 'plate', 'photo', 'eat'];
const NOTE_OF_DIRT = { recipe: 0, gather: 0, unpack: 0, open: 1, crush: 2, cocoa: 3, whip: 4, layer: 5, worms: 6, plate: 7, photo: 7, eat: 7 };
const NOTE_OF_DORA = { recipe: 0, gather: 0, unpack: 0, sugar: 1, egg: 1, honey: 2, batter: 3, griddle: 4, anko: 5, face: 6, plate: 7, photo: 7, eat: 7 };
const NOTE_OF = { recipe: 0, gather: 0, unpack: 0, cream: 1, egg: 2, flour: 3, knead: 4, roll: 4, cut: 4, shape: 4, almonds: 5, decorate: 5, bake: 6, plate: 7, photo: 7, eat: 7 };
const NOTE_OF_HH = { ...NOTE_OF, decorate: 6 };
const NOTE_OF_SEAL = { recipe: 0, gather: 0, unpack: 0, scoop: 1, knead: 2, divide: 3, shape: 4, decorate: 6, plate: 7, photo: 7, eat: 7 };
const NOTE_OF_LEMON = { recipe: 0, gather: 0, unpack: 0, halve: 1, hollow: 2, mix: 3, fill: 4, chill: 5, decorate: 6, plate: 7, photo: 7, eat: 7 };
const NOTE_OF_PUFF = { recipe: 0, gather: 0, unpack: 0, choux: 1, egg: 2, pipe: 3, craquelin: 3, bake: 4, cut: 5, whip: 5, fill: 6, decorate: 6, plate: 7, photo: 7, eat: 7 };
const NOTE_OF_TART = { recipe: 0, gather: 0, unpack: 0, cream: 0, egg: 0, flour: 0, knead: 0, roll: 1, line: 1, bake: 2, whip: 3, fill: 3, berries: 4, decorate: 5, plate: 5, photo: 5, eat: 5 };
const NOTE_OF_HONEY = { recipe: 0, gather: 0, unpack: 0, cream: 1, egg: 1, honey: 2, batter: 3, pour: 4, bake: 5, trim: 6, unmold: 6, bees: 7, photo: 7, eat: 7 };
const NOTES = { dirt: NOTE_OF_DIRT, dorayaki: NOTE_OF_DORA, honey: NOTE_OF_HONEY, bear: NOTE_OF, hedgehog: NOTE_OF_HH, seal: NOTE_OF_SEAL, lemon: NOTE_OF_LEMON, puff: NOTE_OF_PUFF, tart: NOTE_OF_TART, tartcat: NOTE_OF_TART, tartgrape: NOTE_OF_TART, tartmango: NOTE_OF_TART };

for (const [id, M] of Object.entries(MORE)) { FLOW[id] = moreFlow(M); NOTES[id] = M.note; }

// where each ingredient rests on the prep table (Blender xy, yaw)
export const HOME = {
  Flour: [1.12, 1.55, 2], Sugar: [1.29, 1.57, -4], Cocoa: [1.43, 1.56, 12], Eggs: [1.70, 1.55, -3],
  Butter: [1.56, 1.41, -9], Strawberry: [1.27, 1.40, 6], ChocoChips: [1.12, 1.36, 3], Almonds: [1.35, 1.41, 14],
  ShiroAn: [1.6, 1.53, 8], Lemon: [1.36, 1.43, 10], CreamCheese: [1.74, 1.44, -6], KuroGoma: [1.48, 1.56, 5],
  CreamJug: [1.76, 1.42, 200], Cherries: [1.36, 1.44, 0], FreshStrawberries: [1.36, 1.43, 8], FreshBlueberries: [1.36, 1.43, -6], FreshMuscat: [1.205, 1.40, 12], FreshMango: [1.27, 1.40, 4], HoneyJar: [1.40, 1.40, 0], Anko: [1.565, 1.545, 8],
  RationTin: [1.23, 1.42, 6], WormPack: [1.60, 1.53, 0], ...TABLE,
};
const NEEDS = {
  bear: { fridge: ['Butter', 'Eggs'], pantry: ['Flour', 'Sugar', 'Cocoa'], extra: ['Strawberry', 'ChocoChips'], line: ['Flour, sugar, cocoa. Extras if you like.', '粉と砂糖とココア。おまけもどうぞ'] },
  hedgehog: { fridge: ['Butter', 'Eggs'], pantry: ['Flour', 'Sugar', 'Almonds', 'ChocoChips'], extra: [], line: ['Flour, sugar, the caramel almonds, chocolate.', '粉と砂糖、キャラメルアーモンド、チョコ'] },
  seal: { fridge: ['ShiroAn'], pantry: ['Cocoa', 'KuroGoma'], extra: [], line: ['The bean paste is in the fridge. Cocoa and my black sesame from the pantry.', '白あんは冷蔵庫。ココアと黒ごまは棚'], fline: ['The jar of bean paste. Middle shelf.', '白あんの瓶。まんなかの段'] },
  puff: { fridge: ['Butter', 'Eggs', 'CreamJug', 'Cherries'], pantry: ['Flour', 'Sugar', 'ChocoChips', 'KuroGoma'], extra: [], line: ['Flour, sugar, chocolate and the sesame paste.', '粉、砂糖、チョコ、黒ごまペースト'], fline: ['Butter, eggs, the cream jug and the cherries.', 'バター、たまご、生クリーム、さくらんぼ'] },
  tart: { fridge: ['Butter', 'Eggs', 'CreamJug', 'FreshStrawberries'], pantry: ['Flour', 'Sugar'], extra: [], line: ['Flour and sugar. That is all from here.', '粉と砂糖。ここからはそれだけ'], fline: ['Butter, eggs, cream, and the strawberries up top.', 'バター、たまご、生クリーム、上の段のいちご'] },
  tartcat: { fridge: ['Butter', 'Eggs', 'CreamJug', 'FreshBlueberries'], pantry: ['Flour', 'Sugar'], extra: [], line: ['Flour and sugar. That is all from here.', '粉と砂糖。ここからはそれだけ'], fline: ['Butter, eggs, cream, and the blueberries on the bottom shelf.', 'バター、たまご、生クリーム、下の段のブルーベリー'] },
  tartgrape: { fridge: ['Butter', 'Eggs', 'CreamJug', 'FreshMuscat', 'FreshBlueberries'], pantry: ['Flour', 'Sugar'], extra: [], line: ['Flour and sugar. That is all from here.', '粉と砂糖。ここからはそれだけ'], fline: ['Butter, eggs, cream, the muscats. And the blueberries, for a hat.', 'バター、たまご、生クリーム、マスカット。帽子用のブルーベリーも'] },
  tartmango: { fridge: ['Butter', 'Eggs', 'CreamJug', 'FreshMango'], pantry: ['Flour', 'Sugar'], extra: [], line: ['Flour and sugar. That is all from here.', '粉と砂糖。ここからはそれだけ'], fline: ['Butter, eggs, cream, and the mango on its board.', 'バター、たまご、生クリーム、まな板のマンゴー'] },
  honey: { fridge: ['Butter', 'Eggs'], pantry: ['Flour', 'Sugar', 'HoneyJar'], extra: [], line: ['Flour, sugar, and the honey jar up top.', '粉と砂糖、上の段のはちみつ'], fline: ['Butter and eggs. Top shelf.', 'バターとたまご。上の段'] },
  dorayaki: { fridge: ['Eggs', 'Anko'], pantry: ['Flour', 'Sugar', 'HoneyJar', 'ChocoChips'], extra: [], line: ['Flour, sugar, honey. And chocolate, for the face.', '粉、砂糖、はちみつ。顔用のチョコも'], fline: ['Eggs, and the dark jar. That is the bean paste.', 'たまごと、黒っぽい瓶。つぶあん'] },
  dirt: { fridge: ['CreamJug'], pantry: ['RationTin', 'WormPack', 'Cocoa'], extra: [], line: ['His biscuit tin, the sweet ration, and cocoa. For the soil.', ''], fline: ['Only the cream. The rest never needed a fridge.', ''] },
  lemon: { fridge: ['Lemon', 'CreamCheese'], pantry: ['Sugar', 'ChocoChips', 'KuroGoma'], extra: [], line: ['Sugar, chocolate, and my black sesame paste.', '砂糖、チョコ、黒ごまペースト'], fline: ['A lemon and the cream cheese. Middle shelf.', 'レモンとクリームチーズ。まんなかの段'] },
};
for (const [id, M] of Object.entries(MORE)) NEEDS[id] = moreNeeds(M);
const LABEL = { ...Object.fromEntries(Object.entries(MORE_LABEL).map(([n, t]) => [n, [t, '']])),
  Butter: ['butter', 'バター'], Eggs: ['eggs', 'たまご'], Flour: ['cake flour', '薄力粉'], Sugar: ['sugar', '砂糖'], Cocoa: ['cocoa', 'ココア'],
  Strawberry: ['strawberry powder', 'いちごパウダー'], ChocoChips: ['choco chips', 'チョコチップ'], Almonds: ['caramel almonds', 'キャラメルアーモンド'], ShiroAn: ['white bean paste', '白あん'],
  Lemon: ['lemon', 'レモン'], CreamCheese: ['cream cheese', 'クリームチーズ'], KuroGoma: ['black sesame paste', '黒ごまペースト'],
  CreamJug: ['fresh cream', '生クリーム'], Cherries: ['glacé cherries', 'さくらんぼ'], FreshStrawberries: ['strawberries', 'いちご'], FreshBlueberries: ['blueberries', 'ブルーベリー'], FreshMuscat: ['muscats', 'マスカット'], FreshMango: ['mango', 'マンゴー'], HoneyJar: ['honey', 'はちみつ'], Anko: ['red bean paste', 'つぶあん'],
  RationTin: ['army biscuits', ''], WormPack: ['sweet ration', ''],
};

/** The first recipe, played start to finish inside the apartment. Each phase is an awaitable scene. */
export class CookieSession {
  constructor(game) {
    this.game = game;
    this.state = { have: new Set(), cookies: [], bake: 0 };
    const q = new URLSearchParams(location.search).get('recipe');
    this.recipe = RECIPES[q] ? q : 'bear';
  }

  get phases() { return FLOW[this.recipe]; }
  get R() { return RECIPES[this.recipe]; }
  /** the recipe family whose steps this one shares (both tarts are 'tart') */
  get base() { return RECIPES[this.recipe]?.base || this.recipe; }
  get needs() { return NEEDS[this.recipe]; }

  async init() {
    const g = this.game;
    g.engine.add((dt) => updateTweens(dt));
    this.k = await new Kitchen(g).setup(this.recipe);
    g.phys ||= new Physics(); g.puffs = new Puffs(this.k.scene, g.apartment.sunDir); g.mess = new Mess(g.engine.renderer, this.k.scene); g.drops = new Drops(this.k.scene, g.mess);
    g.engine.add((dt) => { g.phys.update(dt); g.puffs.update(dt); g.drops.update(dt, TABLE_Y); g.mess.update(); });
    this.loose = new Loose(this);
    this.bowl = await new Bowl(g, this.k).init();
    this.scale = new Scale(g, this.k, () => this.bowl.grams);
    setupCutters(this);
    this.almonds = new AlmondSpines(this.k.kit);
    if (this.k.p.Almonds) this.almonds.coat(this.k.p.Almonds);
    this.k.layFor(this.recipe);
    g.rig.parallax = 0.25;            // close work: the view should not drift with the hand
    // the recipe is a pad on the table, ticked as you go; click it, or press Tab, and you are holding it
    const pad = this.k.p.Notepad, page = Object.values(pad.parts).find((o) => o.userData.canvas === 'notepad'); if (page) this.page = canvasMaterial(page, 824, 1128, { rough: 0.93 }); pad.visible = false;
    this.k.clickable(pad, { label: 'recipe', lift: 0.004, enabled: () => pad.visible && this.loose.waiting > 0, onClick: () => this.readPad() });
    g.input.on((t, key) => { if (t === 'key' && key === 'Tab' && pad.visible) this.readPad(); });
    this.note(0);
    return this;
  }

  // ------------------------------------------------------------------ helpers
  get rig() { return this.game.rig; }
  get ov() { return this.game.overlay; }
  get audio() { return this.game.audio; }
  get input() { return this.game.input; }
  station(name, opts) { return this.rig.goToStation(this.game.apartment.stations[name], opts); }
  view(f, opts = {}) { return this.rig.goTo(f.pos, f.target, { fov: f.fov, ...opts }); }

  /** The hedgehog's lines. Until she is on set, her voice comes from just beside the view. */
  say(text, jp = '', o = {}) {
    const cam = this.game.engine.camera, hh = this.game.hedgehog;
    // the bubble comes from Hana when she is in view; otherwise from just off-screen
    const fromHer = hh && hh.onScreen(cam);
    const anchor = o.anchor || (fromHer ? () => hh.headWorld(new THREE.Vector3()).add(new THREE.Vector3(0, 0.025, 0)) : () => cam.localToWorld(new THREE.Vector3(0.12, 0.07, -0.5)));
    // off-screen voice: the note may take the opposite top corner if this one would cover the work
    const alt = !o.anchor && !fromHer ? () => cam.localToWorld(new THREE.Vector3(-0.12, 0.07, -0.5)) : null;
    hh?.react('talk', Math.max(1.2, text.length * 0.05));
    return this.ov.say(text, { jp, anchor, alt, voice: hh ? 'squeak' : null, ...o });
  }

  hint(text, jp, anchor, o = {}) { return this.ov.hint(text, { jp, anchor, ...o }); }

  /** Which line of the recipe you are on; the pad on the table gets its tick. */
  note(i) { if (i === this.noteIdx && this.padAt === i) return; const on = this.noteIdx > 0 && i > this.noteIdx; this.noteIdx = i; this.ov.setStep(i, i > 0 ? this.padData() : null); if (!this.k?.p.Notepad.visible) return; this.drawPad(); if (on) this.audio.play('page_turn', { vol: 0.1, rate: 1.5 }); }
  showSteps() {
    this.lastStep = this.R.steps.length + 1; this.k.p.Notepad.visible = true; this.drawPad();
    if (!this.told) { this.told = true; const h = this.hint('Tab: the recipe', '', null); setTimeout(() => h.remove(), 9000); }
  }
  padData() { return { id: this.recipe, R: boardOf(this.recipe), at: this.noteIdx || 0 }; }
  async drawPad() { this.padAt = this.noteIdx; if (!this.page) return; await drawPad(this.page.ctx, 824, 1128, this.padData()); this.page.tex.needsUpdate = true; }
  readPad() { this.ov.sheet.show('steps', this.padData()); }

  /** Resolve when obj is clicked (with hover lift + label). */
  /** Whatever you are asked for has to be in the picture: pull back until it is, and say where to go back to. */
  bring(obj) {
    const r = this.rig, d = r.move ? { pos: r.move.to.p, target: r.move.to.t, fov: r.move.to.f } : { pos: r.pos, target: r.target, fov: r.fov }, back = { pos: d.pos.clone(), target: d.target.clone(), fov: d.fov };
    const cam = new THREE.PerspectiveCamera(d.fov, this.game.engine.camera.aspect, 0.01, 20), c = new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3()), seen = (pos, target, pts, x, y) => { cam.position.copy(pos); cam.lookAt(target); cam.updateMatrixWorld(); return pts.every((p) => { const q = p.clone().project(cam); return q.z < 1 && Math.abs(q.x) < x && Math.abs(q.y) < y; }); };
    if (seen(back.pos, back.target, [c], 0.86, 0.82)) return null;
    const dir = back.pos.clone().sub(back.target), T = back.target.clone().lerp(c, 0.5); let D = dir.length(); dir.normalize(); while (D < 1.7 && !seen(T.clone().addScaledVector(dir, D), T, [back.target, c], 0.70, 0.60)) D *= 1.05;
    this.view({ pos: T.clone().addScaledVector(dir, D), target: T, fov: d.fov }, { duration: 0.95 }); return back;
  }

  click(obj, label, jp, o = {}) {
    const back = this.bring(obj);
    this.loose.waiting++;                    // your hands are free: anything on the table can be picked up
    return new Promise((res) => {
      const off = this.k.clickable(obj, { label, jp, ...o, onClick: (hit) => { off(); this.loose.waiting--; if (back) this.view(back, { duration: 0.95 }); res(hit); } });
    });
  }

  anyClick() { return new Promise((res) => { const off = this.input.on((t) => { if (t === 'up') { off(); res(); } }); }); }

  // ------------------------------------------------------------------ run
  async run(from = 'recipe') {
    const start = Math.max(0, this.phases.indexOf(from));
    if (start > 0) await this.skipTo(this.phases[start]);
    if (['photo', 'eat'].includes(this.phases[start])) await (await import('./finish.js')).skipPlate(this);
    if (start > 0) this.showSteps();
    for (let i = start; i < this.phases.length; i++) {
      const ph = this.phases[i];
      this.phase = ph; this.game.apartment.hood = ph === 'choux' || ph === 'griddle'; this.game.apartment.work = ['cream', 'egg', 'flour', 'sugar', 'honey', 'batter', 'mix', 'whip'].includes(ph) ? () => this.bowl.center().add(new THREE.Vector3(-0.10, 0.40, 0.10)) : null;        // somebody cooks: the lamp over the stove goes on
      this.note(['plate', 'photo', 'eat'].includes(ph) && this.lastStep ? this.lastStep : NOTES[this.recipe][ph]);
      window.__phase = ph;
      this.ov.keepClear([]);
      const own = (await MORE[this.recipe]?.code())?.phases?.[ph]; if (own) this.game.hands?.use?.('off'); await (own ? own(this) : this['phase_' + ph]());       // a recipe from elsewhere brings its own steps
      if (!['recipe', 'gather', 'photo'].includes(ph)) this.game.hedgehog?.react('happy');   // a little hop for every finished step
    }
  }

  /** Dev/test: arrange the world as if earlier phases were played. */
  async skipTo(ph) {
    const PHASES = this.phases;
    const idx = PHASES.indexOf(ph);
    const k = this.k;
    const N = this.needs;
    if (idx > PHASES.indexOf('unpack')) {
      for (const n of [...N.fridge, ...N.pantry]) this._putHome(n);
      this.state.have = new Set([...N.fridge, ...N.pantry]);
      k.p.Basket.position.copy(B(2.42, 1.3, 0)); k.p.Basket.quaternion.copy(yaw(-30));
    }
    const far = MORE[this.recipe], code = await far?.code(), how = code && await code.skip(Object.assign(this, { skipping: true }), ph, PHASES); this.skipping = false; if (far && !how) return;
    if (this.recipe === 'seal') { await skipSeal(this, ph); return; }
    if (this.recipe === 'lemon') { await skipLemon(this, ph); return; }
    if (this.recipe === 'puff') { await skipPuff(this, ph); return; }
    if (this.recipe === 'dirt') { await skipDirt(this, ph, PHASES); return; }
    if (this.recipe === 'dorayaki') { await skipDora(this, ph, PHASES); return; }
    if (this.base === 'tart' && idx > PHASES.indexOf('whip')) {     // the cream was whipped in the bowl after the dough left it
      const { skipBoard } = await import('./board.js');
      await skipBoard(this, ph);
      return;
    }
    // batched: one worker round trip per stage instead of one per stroke
    const swirl = (n, r, step, o) => Array.from({ length: n }, (_, i) => { const a = i * step; return { op: 'smudge', c: [0.105 + Math.cos(a) * r, 0.013, 0.105 + Math.sin(a) * r], r: 0.02, delta: [-Math.sin(a) * 0.006, 0, Math.cos(a) * 0.006], flourKeep: 0.9, ...o }; });
    const BOWLC = { c: [0.105, 0.002, 0.105], r0: 0.0465, ax: 0.0565, ay: 0.0814 };
    if (idx > PHASES.indexOf('cream')) {
      this.scale.power(true);
      this.bowl.parts = { butter: 50, sugar: 40 }; this.bowl.grams = 90;
      await this.bowl.ops([{ op: 'ball', c: [0.105, 0.016, 0.1], r: [0.03, 0.014, 0.024], color: [238, 214, 150], lump: 0.0015, k: 0 },
        { op: 'ball', c: [0.11, 0.024, 0.1], r: [0.03, 0.012, 0.028], color: [250, 246, 236], lump: 0.001, k: 0.006 }, { op: 'contain', ...BOWLC },
        ...swirl(40, 0.03, 0.7, { mix: 0.4, toward: [251, 238, 204], towardK: 0.08, puff: 0.00005, bowl: BOWLC })], { nomesh: true });
    }
    if (idx > PHASES.indexOf('egg')) {
      this.bowl.parts.egg = 50; this.bowl.grams += 50;
      await this.bowl.ops([{ op: 'ball', c: [0.1, 0.03, 0.11], r: [0.03, 0.007, 0.026], color: [236, 178, 64], lump: 0.0004, k: 0.008 }, { op: 'contain', ...BOWLC },
        ...swirl(30, 0.035, 0.8, { mix: 0.5, bowl: BOWLC })], { nomesh: true });
    }
    if (this.recipe === 'honey' || how === 'later') {
      if (!how && idx > PHASES.indexOf('honey')) {
        this.bowl.parts.honey = 45; this.bowl.grams += 45;
        await this.bowl.ops([{ op: 'ball', c: [0.105, 0.03, 0.105], r: [0.034, 0.006, 0.03], color: [214, 150, 50], lump: 0.0004, k: 0.008 }, { op: 'contain', ...BOWLC },
          ...swirl(36, 0.032, 0.75, { mix: 0.5, toward: [242, 214, 146], towardK: 0.06, puff: 0.00004, bowl: BOWLC })], { nomesh: true });
      }
      if (idx > PHASES.indexOf('batter')) {
        this.bowl.parts.flour = 90; this.bowl.grams += 90;
        await this.bowl.ops([{ op: 'ball', c: [0.105, 0.03, 0.105], r: [0.044, 0.014, 0.044], color: [240, 205, 124], lump: 0.0006, k: 0.01 }, { op: 'contain', ...BOWLC },
          ...swirl(30, 0.03, 0.8, { mix: 0.5, toward: [240, 205, 124], towardK: 0.1, bowl: BOWLC })], { nomesh: true });
      }
      await this.bowl.vol.remesh(); if (how) { this.skipping = true; await code.later(this, ph, PHASES); this.skipping = false; return; }
      await skipHoney(this, ph, PHASES);
      return;
    }
    if (idx > PHASES.indexOf('flour')) {
      this.bowl.parts.flour = 110; this.bowl.grams += 110;
      await this.bowl.ops([{ op: 'ball', c: [0.105, 0.03, 0.105], r: [0.045, 0.02, 0.045], color: [240, 222, 182], lump: 0.002, k: 0.01 }, { op: 'contain', ...BOWLC }], { nomesh: true });
      this.state.doughInfo = await this.bowl.gather(); await this.afterBowl?.();
    } else await this.bowl.vol.remesh();
    const { skipBoard } = await import('./board.js');
    await skipBoard(this, far?.cutter && !['knead', 'roll', 'cut', 'bake', 'plate', 'photo', 'eat'].includes(ph) ? 'decorate' : ph);
  }

  _putHome(name) {
    const o = this.k.p[name], h = HOME[name];
    this.scene().attach(o);
    o.position.copy(B(h[0], h[1], TABLE_Y)); o.quaternion.copy(yaw(h[2]));
    if (name === 'Eggs' && o.parts.Eggs_Lid) this._eggLidHinge(o);
  }

  scene() { return this.k.scene; }

  // ------------------------------------------------------------------ phases: recipe
  async phase_recipe() {
    const { k } = this;
    await this.station('fridgeDoor', { duration: 1.8 });
    this.say(`${['Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen'][this.k.cards.size - 11] || 'So many'} recipes on the fridge. Pick whatever makes you hungry.`);
    const cards = [...k.cards.keys()], V = (c, y = 0) => c.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, y, 0)), cam = this.game.engine.camera;
    for (;;) {
      const card = await new Promise((res) => {
        const offs = cards.map((c) => k.clickable(c, { label: NAMES[k.cards.get(c)], jp: RECIPES[k.cards.get(c)].title, lift: 0.012, onClick: () => { offs.forEach((f) => f()); res(c); } }));
      });
      // it comes off the door into your hand, and turns into the recipe
      const id = k.cards.get(card), home = { parent: card.parent, pos: card.position.clone(), quat: card.quaternion.clone() }; this.audio.play('wood_tap', { vol: 0.4, rate: 1.5 });
      await arc(card, () => ({ pos: cam.localToWorld(new THREE.Vector3(0, 0, -0.26)), quat: cam.getWorldQuaternion(new THREE.Quaternion()) }), { dur: 0.55, height: 0.02, squash: 0.05 });
      card.visible = false; if (id === 'hedgehog') this.say('Hedgehogs. Bold choice. I am watching.', 'はりねずみ。いい度胸ね');
      const yes = await this.ov.recipeBoard(id, boardOf(id));
      card.visible = true;
      await arc(card, () => { home.parent.updateWorldMatrix(true, false); return { pos: home.pos.clone().applyMatrix4(home.parent.matrixWorld), quat: home.parent.getWorldQuaternion(new THREE.Quaternion()).multiply(home.quat) }; }, { dur: 0.5, height: 0.02, squash: 0.05 });
      home.parent.attach(card); card.position.copy(home.pos); card.quaternion.copy(home.quat); this.audio.play('wood_tap', { vol: 0.35, rate: 1.6 });
      if (!yes) continue;
      this.recipe = id; k.layFor(id); this.noteIdx = 0; this.showSteps(); this.audio.play('page_turn', { vol: 0.25, rate: 1.1 }); break;
    }
  }

  // ------------------------------------------------------------------ phases: gather
  holdBasket() {
    const b = this.k.p.Basket, cam = this.game.engine.camera;
    const pose = () => ({ pos: cam.localToWorld(new THREE.Vector3(-0.27, -0.43, -0.66)),
      quat: cam.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.60, 0.28, -0.04))) });
    this.basketSlots = [];
    return arc(b, pose, { dur: 0.9, height: 0.25, squash: 0 }).then(() => {
      cam.attach(b);
      this.audio.play('cloth', { vol: 0.3 });
    });
  }

  /** Lay an item flat in the basket, stacking on whatever is already there. */
  basketPose(item) {
    const b = this.k.p.Basket;
    const lie = ['Flour', 'Sugar', 'ChocoChips', 'Strawberry'].includes(item.name);
    const q = lie ? new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, Math.PI / 2 + (Math.random() - 0.5) * 0.3)) : yaw((Math.random() - 0.5) * 30);
    const tmp = item.clone(); tmp.position.set(0, 0, 0); tmp.quaternion.copy(q); tmp.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(tmp);
    const size = bb.getSize(new THREE.Vector3());
    const slots = [[-0.09, 0.02], [0.09, -0.03], [-0.07, -0.05], [0.1, 0.05], [0.0, 0.0], [-0.1, 0.06], [0.06, 0.0]];
    const [sx, sz] = slots[this.basketSlots.length % slots.length];
    let floor = (b.tags.inner_floor ?? 0.012);
    for (const s of this.basketSlots) {
      if (Math.abs(s.x - sx) < (s.w + size.x) / 2 && Math.abs(s.z - sz) < (s.d + size.z) / 2) floor = Math.max(floor, s.top);
    }
    const local = new THREE.Vector3(sx, floor - bb.min.y, sz);
    this.basketSlots.push({ x: sx, z: sz, w: size.x, d: size.z, top: floor + size.y });
    return { local, quat: q };
  }

  async toBasket(name) {
    const item = this.k.p[name], b = this.k.p.Basket;
    const { local, quat } = this.basketPose(item);
    this.audio.play(name === 'Eggs' ? 'tray' : name === 'Cocoa' ? 'wood_tap' : 'paper_bag', { vol: 0.35, rate: 1.2 });
    await arc(item, () => ({ pos: b.localToWorld(local.clone()), quat: b.getWorldQuaternion(new THREE.Quaternion()).multiply(quat) }), { dur: 0.75, height: 0.16, spin: 0.6, squash: 0.06 });
    b.attach(item);
    this.audio.play(name === 'Eggs' ? 'plate_set' : 'cardboard', { vol: 0.4, rate: name === 'Eggs' ? 1.6 : 1 });
    this.state.have.add(name);
  }

  async collect(names, optional = []) {
    const { k } = this;
    const all = [...names, ...optional];
    const offs = [];
    const need = new Set(names);
    let doneRes;
    const done = new Promise((r) => { doneRes = r; });
    for (const n of all) {
      const [en, jp] = LABEL[n];
      offs.push(k.clickable(k.p[n], { label: en + (optional.includes(n) ? ' (extra)' : ''), jp, onClick: () => {
        offs[all.indexOf(n)]?.();
        need.delete(n);
        this.toBasket(n).then(() => { if (!need.size) doneRes(); });
      } }));
    }
    await done;
    return () => offs.forEach((f) => f());
  }

  async phase_gather() {
    const { apartment: apt, walker: W } = this.game, k = this.k, H = apt.hinges;
    if (!W.on) await W.enter({ duration: 0.9 });
    this.say('Basket. Fridge first, then the pantry.', 'かごを持って。まず冷蔵庫、それから棚ね');
    await this.holdBasket();
    // what is still missing hangs on the door it is behind; the tag goes when the shelf is done
    const missing = { fridge: new Set(this.needs.fridge), pantry: new Set(this.needs.pantry) }, doors = { fridge: apt.nodes.Fridge_Door, pantry: apt.nodes.Pantry_DoorR };
    const at = { fridge: B(2.64, 2.56, 0.99), pantry: B(0.49, 1.9, 1.32) }, tags = {}, list = (n, i) => n.map((x) => LABEL[x][i]).join(i ? '、' : ', ');
    const tag = (w) => { tags[w]?.remove(); tags[w] = missing[w].size ? this.hint(list([...missing[w]], 0), list([...missing[w]], 1), () => at[w], { offset: [-40, -46] }) : null; };
    const open = { fridge: () => H.Fridge_Door.angle > 0.6, pantry: () => H.Pantry_DoorR.angle > 0.6 || H.Pantry_DoorL.angle > 0.6 };
    const offs = [], sweet = [], all = [['fridge', this.needs.fridge], ['pantry', this.needs.pantry], ['pantry', this.needs.extra, true]];
    await new Promise((res) => {
      for (const [w, names, extra] of all) {
        for (const n of names) {
          const [en, jp] = LABEL[n], off = k.clickable(k.p[n], { label: en + (extra ? ' (extra)' : ''), jp, enabled: () => W.on && open[w](), onClick: (hit) => {
            off(); this.game.hands?.take(hit.point); if (!extra) { missing[w].delete(n); tag(w); }
            this.toBasket(n).then(() => { if (!missing.fridge.size && !missing.pantry.size) res(); });
          } });
          (extra ? sweet : offs).push(off);
        }
        if (!extra) tag(w);
      }
    });
    void doors; void offs;
    this.say("That's everything. Table.", 'これでぜんぶ。テーブルへ');
    const h = this.hint('put the basket down', 'かごを置く', () => B(1.6, 1.0, TABLE_Y + 0.02), { offset: [-60, -60] });
    await new Promise((res) => { const top = apt.nodes.Table_Top || apt.nodes.Table, off = this.input.register(top, { label: 'table', jp: 'テーブル', enabled: () => W.on, onClick: () => { off(); res(); } }); });
    h.remove(); for (const f of sweet) f();
    this.game.room.tidy();
  }

  // ------------------------------------------------------------------ phases: unpack
  _eggLidHinge(pack) {
    const lid = pack.parts.Eggs_Lid;
    if (!lid || lid.userData.pivot) return;
    lid.geometry.computeBoundingBox();
    const bb = lid.geometry.boundingBox;
    const pivot = new THREE.Group();
    pivot.position.set(lid.position.x, lid.position.y + bb.min.y, lid.position.z + bb.min.z);   // back edge
    lid.parent.add(pivot);
    pivot.attach(lid);
    lid.userData.pivot = pivot;
  }

  async phase_unpack() {
    const k = this.k, b = k.p.Basket;
    const tablePose = { pos: B(1.98, 1.46, TABLE_Y), quat: yaw(84) };
    this.game.walker.leave();
    this.station('prep', { duration: 1.5 });
    await arc(b, tablePose, { dur: 1.2, height: 0.2, squash: 0.03 });
    this.scene().attach(b);
    this.audio.play('tray', { vol: 0.4, rate: 0.8 });
    this.say('Unpack. Everything has a spot.', 'ならべてね');
    const items = [...this.state.have];
    await new Promise((res) => {
      let left = items.length;
      for (const n of items) {
        const off = k.clickable(k.p[n], { label: LABEL[n][0], jp: LABEL[n][1], onClick: () => {
          off();
          const h = HOME[n];
          arc(k.p[n], { pos: B(h[0], h[1], TABLE_Y), quat: yaw(h[2]) }, { dur: 0.7, height: 0.12, squash: 0.05 }).then(() => {
            this.scene().attach(k.p[n]);
            if (n === 'Eggs') this._eggLidHinge(k.p[n]);
            this.audio.play(n === 'Eggs' ? 'plate_set' : 'cardboard', { vol: 0.35, rate: 1.1 });
            if (--left === 0) res();
          });
        } });
      }
    });
    await arc(b, { pos: B(2.42, 1.3, 0), quat: yaw(-30) }, { dur: 1.0, height: 0.1, squash: 0.02 });
    this.scene().attach(b);
    this.audio.play('cardboard', { vol: 0.3, rate: 0.7 });
  }
}

for (const [name, fn] of Object.entries({ phaseCream, phaseEgg, phaseFlour, phaseKnead, phaseRoll, phaseCut, phaseShape, phaseAlmonds, phaseDecorate, phaseBake, phasePlate, phasePhoto, phaseEat })) {
  const key = 'phase_' + name.slice(5).toLowerCase();
  CookieSession.prototype[key] = function () { return fn(this); };
}
// seal nerikiri: paste instead of a mixing bowl, pinched pieces instead of cutters
CookieSession.prototype.phase_scoop = function () { return phaseScoop(this); };
CookieSession.prototype.phase_divide = function () { return phaseDivide(this); };
CookieSession.prototype.phase_shape = function () { return this.recipe === 'seal' ? phaseSealShape(this) : phaseShape(this); };
// lemon seal cheesecake: a knife, a spoon, a pour and a cold night instead of an oven
CookieSession.prototype.phase_halve = function () { return phaseHalve(this); };
CookieSession.prototype.phase_hollow = function () { return phaseHollow(this); };
CookieSession.prototype.phase_mix = function () { return phaseLemonMix(this); };
CookieSession.prototype.phase_fill = function () { return this.recipe === 'puff' ? phasePuffFill(this) : this.base === 'tart' ? phaseTartFill(this) : phaseFill(this); };
CookieSession.prototype.phase_line = function () { return phaseTartLine(this); };
CookieSession.prototype.phase_berries = function () { return phaseTartBerries(this); };
CookieSession.prototype.phase_choux = function () { return phaseChoux(this); };
CookieSession.prototype.phase_pipe = function () { return phasePipe(this); };
CookieSession.prototype.phase_craquelin = function () { return phaseCraquelin(this); };
CookieSession.prototype.phase_whip = function () { return phaseWhip(this); };
CookieSession.prototype.phase_cut = function () { return this.recipe === 'puff' ? phasePuffCut(this) : phaseCut(this); };
CookieSession.prototype.phase_chill = function () { return phaseChill(this); };
// worms in dirt: a tin, a key, a rolling pin with a grudge
CookieSession.prototype.phase_open = function () { return phaseOpen(this); };
CookieSession.prototype.phase_crush = function () { return phaseCrush(this); };
CookieSession.prototype.phase_cocoa = function () { return phaseCocoa(this); };
CookieSession.prototype.phase_layer = function () { return phaseLayer(this); };
CookieSession.prototype.phase_worms = function () { return phaseWorms(this); };
// honeycomb bee cakes: a dipper of honey, a batter, a silicone mold turned out onto a square plate
CookieSession.prototype.phase_honey = function () { return phaseHoney(this, this.recipe === 'dorayaki' ? 15 : 45); };
CookieSession.prototype.phase_batter = function () { return phaseBatter(this, this.recipe === 'dorayaki' ? 60 : 90); };
// dorayaki: a griddle, a ladle, and the nerve to wait for the bubbles
CookieSession.prototype.phase_sugar = function () { return phaseSugar(this); };
CookieSession.prototype.phase_griddle = function () { return phaseGriddle(this); };
CookieSession.prototype.phase_anko = function () { return phaseAnko(this); };
CookieSession.prototype.phase_face = function () { return phaseFace(this); };
CookieSession.prototype.phase_pour = function () { return phasePour(this); };
CookieSession.prototype.phase_trim = function () { return phaseTrim(this); };
CookieSession.prototype.phase_unmold = function () { return phaseUnmold(this); };
CookieSession.prototype.phase_bees = function () { return phaseBees(this); };
CookieSession.prototype.phase_decorate = function () { return this.recipe === 'lemon' ? phaseLemonDecorate(this) : this.recipe === 'puff' ? phasePuffDecorate(this) : this.base === 'tart' ? phaseTartDecorate(this) : phaseDecorate(this); };

export { FLOW };
