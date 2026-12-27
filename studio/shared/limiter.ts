/** The last thing in the sound chain: it sees a peak five thousandths of a second before it comes and leans back in time, so nothing ever cracks. Works on pieces of any length and gives the same sound for every way of cutting them. */
export class Limiter {
  private tail: Float32Array[]; private low: Float32Array; private sum: number; private g = 1; private want: Float32Array; private first = true; readonly D: number; private rel: number;
  constructor(private rate: number, private channels = 2, private top = .84) { this.D = Math.round(rate * .005); this.tail = Array.from({ length: channels }, () => new Float32Array(0)); this.low = new Float32Array(this.D).fill(1); this.sum = this.D; this.want = new Float32Array(0); this.rel = 1 - Math.exp(-1 / (rate * .11)); }
  /** Give it the next piece, get back what is ready. `end` empties it. The lengths add up to what went in. */
  run(x: Float32Array[], end = false): Float32Array[] {
    const D = this.D, had = this.tail[0].length, n = had + (x[0]?.length || 0), all = this.tail.map((t, c) => { const o = new Float32Array(n + (end ? D : 0)); o.set(t); if (x[c]?.length) o.set(x[c], had); return o; }), N = all[0].length, need = new Float32Array(N); need.set(this.want); for (let i = had; i < N; i++) { let p = 0; for (const c of all) p = Math.max(p, Math.abs(c[i])); need[i] = p > this.top ? this.top / p : 1; }
    const give = Math.max(0, end ? n : N - D), out = Array.from({ length: this.channels }, () => new Float32Array(give)), q = new Int32Array(N); let a = 0, b = 0, k = 0; for (let i = 0; i < Math.min(D - 1, N); i++) { while (b > a && need[q[b - 1]] >= need[i]) b--; q[b++] = i; }
    for (let i = 0; i < give; i++) { const j = i + D - 1; if (j < N) { while (b > a && need[q[b - 1]] >= need[j]) b--; q[b++] = j; } while (a < b && q[a] < i) a++; const m = a < b ? need[q[a]] : 1; this.g = Math.min(m, this.g + (1 - this.g) * this.rel); k = this.at; this.sum += this.g - this.low[k]; this.low[k] = this.g; this.at = (k + 1) % D; const v = Math.min(this.sum / D, need[i]); for (let c = 0; c < this.channels; c++) out[c][i] = all[c][i] * v; }
    this.tail = all.map((c) => c.slice(give, n)); this.want = need.slice(give, n); void this.first; void this.rate; return out;
  }
  private at = 0;
}
