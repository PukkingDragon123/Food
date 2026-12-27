/** What went wrong, and what it does to the food. Faults come from what your hands did, never from dice. */
const SAY = {
  burnt: ['That is charcoal. With a face.', '炭だね。顔つきの'], raw: ['Raw in the middle. Very brave of us.', '中が生。勇気あるね、私たち'],
  collapsed: ['It fell. You opened the door. I said the door.', 'しぼんだ。扉、開けたでしょ'], shell: ['Crunchy. Cake should not be crunchy.', 'ジャリッ。殻、入ってるよ'],
  dry: ['Cracked like a desert. Too much flour.', '砂漠みたいにひび割れ。粉が多い'], greasy: ['They ran together. Too much butter, not enough flour.', '広がりすぎ。バターが多い'],
  oozed: ['You leaned on it. The beans left.', '押しすぎ。あんこが逃げた'],
  splatter: ['The table ate some of it too.', 'テーブルも食べたみたい'],
};
const COST = { burnt: 0.35, raw: 0.5, collapsed: 0.6, shell: 0.75, dry: 0.8, greasy: 0.85, oozed: 0.95, splatter: 0.95 };

export function fault(s, key, n = 1) { const f = (s.state.faults ||= {}); f[key] = (f[key] || 0) + n; s.game.profile.stat('oops_' + key); }

/** Flour against butter decides the dough: -1 greasy and spreading .. 0 right .. 1 dry and cracking. */
export function mood(s, flour = 110, butter = 50) {
  const f = (s.state.flour ?? flour) / flour, b = (s.state.butter ?? butter) / butter, r = f / Math.max(0.3, 0.45 + 0.55 * b);
  return Math.max(-1, Math.min(1, r > 1 ? Math.max(0, r - 1.14) / 0.36 : -Math.max(0, 0.86 - r) / 0.3));
}

/** The worst thing about this batch, or null. */
export function verdict(s) {
  const f = Object.keys(s.state.faults || {}).filter((k) => SAY[k]).sort((a, b) => COST[a] - COST[b]);
  return f.length ? { key: f[0], line: SAY[f[0]], pay: f.reduce((m, k) => m * COST[k], 1), count: f.length } : null;
}
