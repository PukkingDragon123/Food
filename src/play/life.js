import * as THREE from 'three';
import { Scope } from '../core/scope.js';
import { arc } from '../game/motion.js';
import { RECIPES, NAMES, boardOf } from '../game/paper.js';
import { restyle } from '../decor/finishes.js';
import { layoutOf } from '../decor/layout.js';
import { Walker } from './walker.js';
import { Room } from './room.js';
import { Hands } from './hands.js';
import { Landlord } from '../story/landlord.js';
import { Orders, drawNote } from '../story/orders.js';
import { Guests } from '../story/guests.js';
import { GuestBook } from '../story/guestbook.js';
import { Stock } from '../market/goods.js';
import { CupboardDoor } from '../market/door.js';
import { Asks } from '../market/asks.js';
import { MiscBox } from '../messy/box.js';

/**
 * A day in the flat: walk about, take a recipe off the freezer, cook it, eat it, walk about. Every dish is cooked on a
 * stage of its own (core/scope.js), so it can be left at any moment and the next one starts in a clean kitchen.
 */
export class Life {
  constructor(game, { veil }) { this.game = game; this.veil = veil; game.life = this; this.cooking = false; }

  async ready() {
    const { game } = this; await layoutOf(game).catch((e) => console.error(e));
    game.apartment.scene.add(game.engine.camera);                       // hands and baskets hang from the view
    if (!game.landlord) { game.landlord = new Landlord(game); await game.landlord.load(); } game.orders ||= new Orders(game); await game.orders.refresh();
    game.walker ||= new Walker(game); game.room ||= new Room(game, game.walker); if (!game.hands) await new Hands(game).load(); if (!game.book) { game.book = new GuestBook(game); await game.book.place(); } await this.stage(); game.walker.scan(); game.stock ||= new Stock(game); if (!game.door) { game.door = new CupboardDoor(game); game.asks ||= new Asks(game); game.asks.hang(game.door, (want) => this.order?.(want)); } game.misc ||= await new MiscBox(game).load(); game.visits ||= new Guests(game); return this.ses;
  }

  /** A fresh kitchen: every packet back on its shelf. */
  async stage() {
    const { game } = this, { CookieSession } = await import('../game/session.js'), scope = this.scope = new Scope(game);
    const ses = this.ses = game.session = await new CookieSession(scope.game).init();
    restyle(ses.k.kit, game.profile.data.tools?.use, [game.apartment.scene]);                // the tools as you left them on the wall
    return ses;
  }

  /** Runs for as long as you live here. */
  async live({ first = null } = {}) {
    const { game } = this, { walker, overlay: ov, profile } = game;
    for (;;) {
      ov.purse.classList.add('off'); game.skyNews?.();
      if (!walker.on) await walker.enter(first || { look: [1.9, 2.9, 1.0] }); first = null;
      game.visits.home(); const id = await this.choose(this.ses); this.cook(id);
      const how = await Promise.race([this.dish, new Promise((r) => { this._leave = () => r('left'); })]); this.cooking = false; this._leave = null; if (how === 'done') game.stock.used(id);
      await this.veil(true, 0.45); await this.clear(); const back = this.back || { at: [1.55, 0.62], look: how === 'left' ? [1.6, 1.4, 0.8] : [2.3, 2.7, 1.1] }; back.cut = true; const after = this.after; this.back = this.after = null;
      await walker.enter(back); this.veil(false, 0.6); after?.();
      if (how === 'broke') ov.say('Something slipped. The kitchen is tidy again, have another go.', { jp: 'ごめん、もう一回' });
    }
  }

  /** Put this dish on. Resolves (never rejects) when it is eaten or when a step falls over. */
  cook(id, from = 'gather') {
    const { ses, game } = this; this.cooking = true; ses.recipe = id; ses.k.layFor(id); ses.noteIdx = 0; ses.showSteps(); game.audio.play('page_turn', { vol: 0.25, rate: 1.1 });
    return (this.dish = ses.run(from).then(() => 'done', (e) => { console.error('step', ses.phase, e); return 'broke'; }));
  }

  /** Walk away from the table, whatever is on it. */
  leave() { this._leave?.(); }

  async clear() {
    this.scope.close(); this.ses.game.phys?.world?.free?.(); this.game.walker.leave(); this.game.room.tidy(); this.game.input.hideCursor(false);
    await this.stage();
  }

  /** A biscuit magnet comes off the freezer door into your hand and turns into its recipe. */
  async choose(ses) {
    const { game } = this, { walker, engine: { camera: cam }, audio, overlay: ov } = game, { k } = ses, cards = [...k.cards.keys()], V = THREE.Vector3, Q = THREE.Quaternion;
    for (;;) {
      const card = await new Promise((res) => {
        const note = game.orders?.mesh, offs = []; this.order = (want) => { offs.forEach((f) => f()); res(want); }; if (note) offs.push(game.input.register(note, { cursor: 'hover', label: 'a note', jp: 'メモ', enabled: () => note.visible && walker.on && !walker.still, onClick: async () => { const o = game.orders.now; walker.pause(true); note.visible = false; const yes = await ov.sheet.show('note', { draw: (ctx) => drawNote(ctx, { order: o }) }); note.visible = true; walker.pause(false); if (yes) { offs.forEach((f) => f()); res(o.want); } else game.input.lock(); } }));
        offs.push(...cards.map((c) => k.clickable(c, { label: NAMES[k.cards.get(c)], jp: RECIPES[k.cards.get(c)].title, lift: 0.012, enabled: () => walker.on && !walker.still, onClick: () => { offs.forEach((f) => f()); res(c); } }))); });
      if (typeof card === 'string') { const yes = await this.read(card); if (yes === true) return card; if (!yes) game.input.lock(); continue; }
      const id = k.cards.get(card), home = { parent: card.parent, pos: card.position.clone(), quat: card.quaternion.clone() }; audio.play('wood_tap', { vol: 0.4, rate: 1.5 }); walker.pause(true); game.hands?.take(card.getWorldPosition(new V()));
      await arc(card, () => ({ pos: cam.localToWorld(new V(0, 0, -0.26)), quat: cam.getWorldQuaternion(new Q()) }), { dur: 0.5, height: 0.02, squash: 0.05 }); card.visible = false;
      const yes = await this.read(id); card.visible = true;
      await arc(card, () => { home.parent.updateWorldMatrix(true, false); return { pos: home.pos.clone().applyMatrix4(home.parent.matrixWorld), quat: home.parent.getWorldQuaternion(new Q()).multiply(home.quat) }; }, { dur: 0.45, height: 0.02, squash: 0.04 });
      home.parent.attach(card); card.position.copy(home.pos); card.quaternion.copy(home.quat); audio.play('wood_tap', { vol: 0.35, rate: 1.6 }); walker.pause(false); game.input.lock();
      if (yes === true) return id;
    }
  }

  /** Read the recipe. If the house is out of what it needs, the page says so, and the cupboard by the door opens by itself. */
  async read(id) {
    const { game } = this, short = game.stock.missing(id); if (!short) return game.overlay.recipeBoard(id, boardOf(id)); const go = await game.overlay.sheet.show('short', { id, R: boardOf(id), short });
    if (go === 'go') { game.door.call(); const p = game.door.pane; game.overlay.hint(game.profile.data.seenMarket ? 'the shoe cupboard' : 'something in the shoe cupboard…', { anchor: () => p.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.55, 0)), life: 9 }); }
    return go;
  }
}
