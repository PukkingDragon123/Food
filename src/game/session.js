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
import { canvasMaterial } from './props.js';
import { drawRecipeCard, drawNotepad, RECIPES } from './paper.js';
import { phaseCream, phaseEgg, phaseFlour } from './prep.js';
import { phaseKnead, phaseRoll, phaseCut, phaseDecorate, setupCutters } from './board.js';
import { phaseBake } from './bake.js';
import { phaseShape, phaseAlmonds } from './hedgehogCookie.js';
import { AlmondSpines } from './almonds.js';
import { phaseScoop, phaseDivide, phaseSealShape, skipSeal } from './seal.js';
import { phasePlate, phasePhoto, phaseEat } from './finish.js';
import { phaseHalve, phaseHollow, phaseLemonMix, phaseFill, phaseChill, phaseLemonDecorate, skipLemon } from './lemon.js';
import { phaseChoux, phasePipe, phaseCraquelin, phasePuffCut, phaseWhip, phasePuffFill, phasePuffDecorate, skipPuff } from './puff.js';
import { phaseTartLine, phaseTartFill, phaseTartBerries, phaseTartDecorate } from './tart.js';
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
const NOTE_OF = { recipe: 0, gather: 0, unpack: 0, cream: 1, egg: 2, flour: 3, knead: 4, roll: 4, cut: 4, shape: 4, almonds: 5, decorate: 5, bake: 6, plate: 7, photo: 7, eat: 7 };
const NOTE_OF_HH = { ...NOTE_OF, decorate: 6 };
const NOTE_OF_SEAL = { recipe: 0, gather: 0, unpack: 0, scoop: 1, knead: 2, divide: 3, shape: 4, decorate: 6, plate: 7, photo: 7, eat: 7 };
const NOTE_OF_LEMON = { recipe: 0, gather: 0, unpack: 0, halve: 1, hollow: 2, mix: 3, fill: 4, chill: 5, decorate: 6, plate: 7, photo: 7, eat: 7 };
const NOTE_OF_PUFF = { recipe: 0, gather: 0, unpack: 0, choux: 1, egg: 2, pipe: 3, craquelin: 3, bake: 4, cut: 5, whip: 5, fill: 6, decorate: 6, plate: 7, photo: 7, eat: 7 };
const NOTE_OF_TART = { recipe: 0, gather: 0, unpack: 0, cream: 0, egg: 0, flour: 0, knead: 0, roll: 1, line: 1, bake: 2, whip: 3, fill: 3, berries: 4, decorate: 5, plate: 5, photo: 5, eat: 5 };
const NOTE_OF_HONEY = { recipe: 0, gather: 0, unpack: 0, cream: 1, egg: 1, honey: 2, batter: 3, pour: 4, bake: 5, trim: 6, unmold: 6, bees: 7, photo: 7, eat: 7 };
const NOTES = { honey: NOTE_OF_HONEY, bear: NOTE_OF, hedgehog: NOTE_OF_HH, seal: NOTE_OF_SEAL, lemon: NOTE_OF_LEMON, puff: NOTE_OF_PUFF, tart: NOTE_OF_TART, tartcat: NOTE_OF_TART, tartgrape: NOTE_OF_TART, tartmango: NOTE_OF_TART };

// where each ingredient rests on the prep table (Blender xy, yaw)
export const HOME = {
  Flour: [1.12, 1.55, 2], Sugar: [1.29, 1.57, -4], Cocoa: [1.43, 1.56, 12], Eggs: [1.70, 1.55, -3],
  Butter: [1.56, 1.41, -9], Strawberry: [1.27, 1.40, 6], ChocoChips: [1.12, 1.36, 3], Almonds: [1.35, 1.41, 14],
  ShiroAn: [1.6, 1.53, 8], Lemon: [1.36, 1.43, 10], CreamCheese: [1.74, 1.44, -6], KuroGoma: [1.48, 1.56, 5],
  CreamJug: [1.76, 1.42, 200], Cherries: [1.36, 1.44, 0], FreshStrawberries: [1.36, 1.43, 8], FreshBlueberries: [1.36, 1.43, -6], FreshMuscat: [1.205, 1.40, 12], FreshMango: [1.27, 1.40, 4], HoneyJar: [1.40, 1.40, 0],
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
  lemon: { fridge: ['Lemon', 'CreamCheese'], pantry: ['Sugar', 'ChocoChips', 'KuroGoma'], extra: [], line: ['Sugar, chocolate, and my black sesame paste.', '砂糖、チョコ、黒ごまペースト'], fline: ['A lemon and the cream cheese. Middle shelf.', 'レモンとクリームチーズ。まんなかの段'] },
};
const LABEL = {
  Butter: ['butter', 'バター'], Eggs: ['eggs', 'たまご'], Flour: ['cake flour', '薄力粉'], Sugar: ['sugar', '砂糖'], Cocoa: ['cocoa', 'ココア'],
  Strawberry: ['strawberry powder', 'いちごパウダー'], ChocoChips: ['choco chips', 'チョコチップ'], Almonds: ['caramel almonds', 'キャラメルアーモンド'], ShiroAn: ['white bean paste', '白あん'],
  Lemon: ['lemon', 'レモン'], CreamCheese: ['cream cheese', 'クリームチーズ'], KuroGoma: ['black sesame paste', '黒ごまペースト'],
  CreamJug: ['fresh cream', '生クリーム'], Cherries: ['glacé cherries', 'さくらんぼ'], FreshStrawberries: ['strawberries', 'いちご'], FreshBlueberries: ['blueberries', 'ブルーベリー'], FreshMuscat: ['muscats', 'マスカット'], FreshMango: ['mango', 'マンゴー'], HoneyJar: ['honey', 'はちみつ'],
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
    this.k = await new Kitchen(g).setup();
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
    for (const [card, id] of this.k.cards) {
      const cardMesh = card.getObjectByProperty('name', 'Recipe_Card') || Object.values(card.parts).find((o) => o.userData.canvas === 'recipe');
      if (cardMesh) { const c = canvasMaterial(cardMesh, 1050, 1480, { rough: 0.9, side: THREE.DoubleSide }); await drawRecipeCard(c.ctx, 1050, 1480, RECIPES[id]); c.tex.needsUpdate = true; cardMesh.castShadow = false; }
    }
    const pageMesh = Object.values(this.k.p.Notepad.parts).find((o) => o.userData.canvas === 'notepad');
    if (pageMesh) this.page = canvasMaterial(pageMesh, 824, 1128, { rough: 0.92 });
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

  /** Memo pad on the table: tick off finished steps with a pencil stroke. */
  note(i) {
    this.noteIdx = i;
    if (!this.page) return;
    const steps = [['材料をそろえる', 'gather ingredients'], ...this.R.steps];
    const done = steps.map((_, k) => k < i);
    const draw = (p) => { drawNotepad(this.page.ctx, 824, 1128, { title: this.R.title, steps, now: i, done, progress: p }); this.page.tex.needsUpdate = true; };
    if (i > 0) { tween(0.6, (k) => draw(k), ease.out); this.audio.play('page_turn', { vol: 0.12, rate: 1.4 }); } else draw(1);
  }

  /** Resolve when obj is clicked (with hover lift + label). */
  click(obj, label, jp, o = {}) {
    this.loose.waiting++;                    // your hands are free: anything on the table can be picked up
    return new Promise((res) => {
      const off = this.k.clickable(obj, { label, jp, ...o, onClick: (hit) => { off(); this.loose.waiting--; res(hit); } });
    });
  }

  anyClick() { return new Promise((res) => { const off = this.input.on((t) => { if (t === 'up') { off(); res(); } }); }); }

  // ------------------------------------------------------------------ run
  async run(from = 'recipe') {
    const start = Math.max(0, this.phases.indexOf(from));
    if (start > 0) await this.skipTo(this.phases[start]);
    if (['photo', 'eat'].includes(this.phases[start])) await (await import('./finish.js')).skipPlate(this);
    for (let i = start; i < this.phases.length; i++) {
      const ph = this.phases[i];
      this.phase = ph;
      this.note(NOTES[this.recipe][ph]);
      window.__phase = ph;
      this.ov.keepClear([]);
      await this['phase_' + ph]();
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
    if (this.recipe === 'seal') { await skipSeal(this, ph); return; }
    if (this.recipe === 'lemon') { await skipLemon(this, ph); return; }
    if (this.recipe === 'puff') { await skipPuff(this, ph); return; }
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
    if (this.recipe === 'honey') {
      if (idx > PHASES.indexOf('honey')) {
        this.bowl.parts.honey = 45; this.bowl.grams += 45;
        await this.bowl.ops([{ op: 'ball', c: [0.105, 0.03, 0.105], r: [0.034, 0.006, 0.03], color: [214, 150, 50], lump: 0.0004, k: 0.008 }, { op: 'contain', ...BOWLC },
          ...swirl(36, 0.032, 0.75, { mix: 0.5, toward: [242, 214, 146], towardK: 0.06, puff: 0.00004, bowl: BOWLC })], { nomesh: true });
      }
      if (idx > PHASES.indexOf('batter')) {
        this.bowl.parts.flour = 90; this.bowl.grams += 90;
        await this.bowl.ops([{ op: 'ball', c: [0.105, 0.03, 0.105], r: [0.044, 0.014, 0.044], color: [240, 205, 124], lump: 0.0006, k: 0.01 }, { op: 'contain', ...BOWLC },
          ...swirl(30, 0.03, 0.8, { mix: 0.5, toward: [240, 205, 124], towardK: 0.1, bowl: BOWLC })], { nomesh: true });
      }
      await this.bowl.vol.remesh();
      await skipHoney(this, ph, PHASES);
      return;
    }
    if (idx > PHASES.indexOf('flour')) {
      this.bowl.parts.flour = 110; this.bowl.grams += 110;
      await this.bowl.ops([{ op: 'ball', c: [0.105, 0.03, 0.105], r: [0.045, 0.02, 0.045], color: [240, 222, 182], lump: 0.002, k: 0.01 }, { op: 'contain', ...BOWLC }], { nomesh: true });
      this.state.doughInfo = await this.bowl.gather();
    } else await this.bowl.vol.remesh();
    const { skipBoard } = await import('./board.js');
    await skipBoard(this, ph);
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
    await this.station('fridge', { duration: 1.8 });
    this.say('Recipes are on the fridge. Pick one and read it first.', 'レシピは冷蔵庫。えらんで、まず読んでね');
    const cards = [...k.cards.keys()];
    const hs = cards.map((c) => this.hint(c.userData.recipeEn, c.userData.recipeJp, () => c.getWorldPosition(new THREE.Vector3()), { circle: 40 }));
    const card = await new Promise((res) => {
      const offs = cards.map((c) => k.clickable(c, { label: c.userData.recipeEn, jp: c.userData.recipeJp, onClick: () => { offs.forEach((f) => f()); res(c); } }));
    });
    hs.forEach((h) => h.remove());
    this.recipe = k.cards.get(card); k.layFor(this.recipe);
    this.audio.play('page_turn', { vol: 0.4 });
    const home = { parent: card.parent, pos: card.position.clone(), quat: card.quaternion.clone() };
    const cam = this.game.engine.camera;
    const readPose = () => {
      const pos = cam.localToWorld(new THREE.Vector3(0.0, -0.005, -0.235));
      const m = new THREE.Matrix4().lookAt(pos, cam.position, cam.up);
      const quat = new THREE.Quaternion().setFromRotationMatrix(m).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
      return { pos, quat };
    };
    await arc(card, readPose, { dur: 0.75, height: 0.03, squash: 0 });
    const follow = this.game.engine.add(() => { const p = readPose(); card.position.lerp(p.pos, 0.2); card.quaternion.slerp(p.quat, 0.2); });
    await wait(0.4);
    if (this.recipe === 'hedgehog') this.say('Hedgehogs. Bold choice. I am watching.', 'はりねずみ。いい度胸ね');
    const h2 = this.hint('click to pin it back', 'クリックでもどす', () => cam.localToWorld(new THREE.Vector3(0.05, -0.085, -0.3)));
    await this.anyClick();
    h2.remove(); follow();
    await arc(card, () => {
      home.parent.updateWorldMatrix(true, false);
      const pos = home.pos.clone().applyMatrix4(home.parent.matrixWorld);
      const quat = home.parent.getWorldQuaternion(new THREE.Quaternion()).multiply(home.quat);
      return { pos, quat };
    }, { dur: 0.7, height: 0.02, squash: 0 });
    home.parent.attach(card);
    k.card = card;
    this.audio.play('wood_tap', { vol: 0.35, rate: 1.6 });
    this.ov.setRecipe(this.R.title, this.R.en, [['材料をそろえる'], ...this.R.steps].map((s) => s[0]));
    this.note(0);
    this.ov.setStep(0);
    this.ov.tuck(true);
  }

  // ------------------------------------------------------------------ phases: gather
  holdBasket() {
    const b = this.k.p.Basket, cam = this.game.engine.camera;
    const pose = () => ({ pos: cam.localToWorld(new THREE.Vector3(0.2, -0.36, -0.62)),
      quat: cam.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.62, -0.25, 0.04))) });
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
    const { apt } = { apt: this.game.apartment }, k = this.k;
    await this.holdBasket();
    // fridge
    const door = apt.nodes.Fridge_Door;
    const handlePos = () => door.localToWorld(new THREE.Vector3(-0.5, 0.15, 0.06));
    let h = this.hint('open the fridge', '冷蔵庫をあける', handlePos);
    const g = this.ov.gesture('tap', { anchor: handlePos, size: 40 });
    await this.click(door, 'fridge', '冷蔵庫');
    h.remove(); g.remove();
    apt.hinges.Fridge_Door.toggle(true);
    this.station('fridgeIn', { duration: 1.2 });
    this.say(...(this.needs.fline || ['Butter and eggs. Top shelf.', 'バターとたまご。上の段ね']));
    let release = await this.collect(this.needs.fridge);
    release();
    apt.hinges.Fridge_Door.toggle(false);
    // pantry
    await this.station('pantry', { duration: 1.6 });
    const pdoor = apt.nodes.Pantry_DoorR;
    h = this.hint('open the pantry', '棚をあける', () => pdoor.getWorldPosition(new THREE.Vector3()));
    await new Promise((res) => {
      const offs = ['Pantry_DoorL', 'Pantry_DoorR'].map((n) => this.k.clickable(apt.nodes[n], { label: 'pantry', jp: 'パントリー', onClick: () => { offs.forEach((f) => f()); res(); } }));
    });
    h.remove();
    apt.hinges.Pantry_DoorL.toggle(true); apt.hinges.Pantry_DoorR.toggle(true);
    this.station('pantryIn', { duration: 1.1 });
    this.say(...this.needs.line);
    release = await this.collect(this.needs.pantry, this.needs.extra);
    const basketPos = () => k.p.Basket.getWorldPosition(new THREE.Vector3());
    h = this.hint('to the table', 'テーブルへ', basketPos, { offset: [-150, -60] });
    this.say("That's everything. Table.", 'これでぜんぶ。テーブルへ');
    await this.click(k.p.Basket, 'to the table', 'テーブルへ');
    release(); h.remove();
    apt.hinges.Pantry_DoorL.toggle(false); apt.hinges.Pantry_DoorR.toggle(false);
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
    this.station('prep', { duration: 1.9 });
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
// honeycomb bee cakes: a dipper of honey, a batter, a silicone mold turned out onto a square plate
CookieSession.prototype.phase_honey = function () { return phaseHoney(this); };
CookieSession.prototype.phase_batter = function () { return phaseBatter(this); };
CookieSession.prototype.phase_pour = function () { return phasePour(this); };
CookieSession.prototype.phase_trim = function () { return phaseTrim(this); };
CookieSession.prototype.phase_unmold = function () { return phaseUnmold(this); };
CookieSession.prototype.phase_bees = function () { return phaseBees(this); };
CookieSession.prototype.phase_decorate = function () { return this.recipe === 'lemon' ? phaseLemonDecorate(this) : this.recipe === 'puff' ? phasePuffDecorate(this) : this.base === 'tart' ? phaseTartDecorate(this) : phaseDecorate(this); };

export { FLOW };
