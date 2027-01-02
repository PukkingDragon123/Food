import { Visits } from './visits.js';
import { Nagi } from './nagi.js';
import { Iwao } from './iwao.js';
import { Rowan } from './rowan.js';
import { Claude } from './claude.js';
import { Angel } from './angel.js';
import { Anubis } from './anubis.js';

/** Everybody who may come to the door. The room is small and so is the table: they come one at a time, whoever was here longest ago first. */
export class Guests {
  constructor(game) {
    this.game = game; this.list = [new Visits(game), new Nagi(game), new Iwao(game), new Rowan(game), new Claude(game), new Angel(game), new Anubis(game)]; this.by = { knight: this.list[0], octopus: this.list[1], giant: this.list[2], soldier: this.list[3], claude: this.list[4], angel: this.list[5], anubis: this.list[6] }; const door = game.apartment.nodes.Entrance_Door;
    if (door) this.off = game.input.register(door, { cursor: 'hover', label: 'answer the door', jp: 'どちらさま？', enabled: () => game.walker.on && !game.walker.still && !!this.knocking, onClick: () => this.knocking?.open() });
  }
  get knocking() { return this.list.find((v) => v.state === 'knocking'); }
  get waiting() { return this.list.find((v) => v.waiting); }
  busy(me) { return this.list.some((v) => v !== me && (v.state !== 'away' || v.soon)); }
  /** the landlord eats before anybody; nobody new comes before the one ahead of them has been */
  turn(me) { if (!(this.game.profile.data.orders >= 1) || this.busy(me)) return false; const may = this.list.filter((v, i) => v.ready && (!i || this.list[i - 1].me.n > 0)), last = (v) => (v.me.n ? v.me.seen : -1); return may.length > 0 && may.reduce((a, b) => (last(b) < last(a) ? b : a)) === me; }
  home() { this.list.forEach((v) => v.home()); }
  dispose() { this.off?.(); this.list.forEach((v) => v.dispose()); }
}
