/** The loading screen: Clawd at his desk, drawn in black and white (scripts/art/ink). When everything is ready the drawing is lifted off, and the studio is behind it. */
const T0 = performance.now(), box = () => document.getElementById('ink'), still = () => document.documentElement.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches; let ended = false, open: () => void = () => {}, hurry: () => void = () => {}; const rush = new Promise<void>((r) => (hurry = r));
/** Kept once the sheet has begun to leave. */
export const inked = new Promise<void>((r) => (open = r));
export const say = (text: string, at: number) => { const b = box(); if (!b || ended) return; b.querySelector('p')!.textContent = text; b.style.setProperty('--at', String(at)); };
/** One plain dark sheet with a soft bent edge. It rises over the window, and goes on rising until the room behind it is free. */
export function sweep() {
  const N = 'http://www.w3.org/2000/svg', c = document.createElementNS(N, 'svg'), p = document.createElementNS(N, 'path'); c.id = 'sweep'; c.setAttribute('viewBox', '0 0 100 100'); c.setAttribute('preserveAspectRatio', 'none'); c.append(p); document.body.append(c);
  /** Where the upper and the lower edge are, from 0 (below the window) to 1 (above it). An edge bends most in the middle of its way. */
  return { draw: (up: number, low: number) => { const y = (k: number) => 101 - k * 102, bend = (k: number) => Math.sin(k * Math.PI) * 26; p.setAttribute('d', `M0 ${y(up)}Q50 ${y(up) - bend(up)} 100 ${y(up)}V${y(low)}Q50 ${y(low) - bend(low)} 0 ${y(low)}Z`); }, end: () => c.remove() };
}
const run = (ms: number, f: (k: number) => void) => new Promise<void>((done) => { const a = performance.now(), go = (now: number) => { const k = Math.min(1, Math.max(0, (now - a) / ms)); f(k); k < 1 ? requestAnimationFrame(go) : done(); }; requestAnimationFrame(go); });
/** Leaves when `ready` is, but never before one round of the drawing has been seen, unless somebody clicks. */
export async function finish(ready: Promise<unknown> = Promise.resolve(), least = 2400) {
  const b = box(); if (!b || ended) return; ended = true; b.addEventListener('pointerdown', () => hurry()); addEventListener('keydown', () => hurry(), { once: true }); await Promise.race([ready.catch(() => {}), new Promise((r) => setTimeout(r, 15000))]); b.style.setProperty('--at', '1'); if (!still()) await Promise.race([rush, new Promise((r) => setTimeout(r, Math.max(0, least - (performance.now() - T0))))]);
  if (still() || document.hidden) { b.style.transition = 'opacity .25s'; b.style.opacity = '0'; open(); setTimeout(() => b.remove(), 260); return; }
// the drawing itself is lifted off the room, with a dark edge under it: there is never a moment with nothing to see
  const w = sweep(), soft = (k: number) => (k < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2); open(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await run(900, (k) => { const at = soft(k) * 1.1, W = innerWidth, H = innerHeight, y = H * (1.01 - at * 1.02), c = y - H * Math.sin(Math.min(1, at) * Math.PI) * .26; b.style.clipPath = `path('M0 0H${W}V${y + 2}Q${W / 2} ${c + 2} 0 ${y + 2}Z')`; w.draw(Math.min(1, at), Math.max(0, at - .1)); }); b.remove(); w.end();
}
