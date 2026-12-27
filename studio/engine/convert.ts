import zlib from 'node:zlib'; import { promisify } from 'node:util';
/** Turning what the libraries give into what a game can open, with nothing but arithmetic. */
const press = promisify(zlib.deflate) as (b: Buffer, o?: any) => Promise<Buffer>, breathe = () => new Promise<void>((r) => setImmediate(r));

/** What a file really is, by its first bytes. A name or a header can lie. */
export function what(b: Buffer): string {
  const s = b.toString('latin1', 0, 16); if (s.startsWith('\x89PNG\r\n')) return 'png'; if (b[0] === 0xff && b[1] === 0xd8) return 'jpg'; if (s.startsWith('GIF8')) return 'gif'; if (s.startsWith('RIFF')) return s.slice(8, 12) === 'WEBP' ? 'webp' : s.slice(8, 12) === 'WAVE' ? 'wav' : ''; if (s.startsWith('glTF')) return 'glb'; if (s.startsWith('OggS')) return 'ogg'; if (s.startsWith('fLaC')) return 'flac'; if (s.startsWith('#?')) return 'hdr'; if (s.startsWith('PK\x03\x04')) return 'zip'; if (s.startsWith('Kaydara FBX')) return 'fbx';
  if (s.startsWith('ID3') || (b[0] === 0xff && (b[1] & 0xe6) === 0xe2)) return 'mp3'; if (s.slice(4, 8) === 'ftyp') return /M4A|mp42|isom/.test(s.slice(8, 12)) ? 'm4a' : ''; return /^\s*\{/.test(b.toString('utf8', 0, 40)) ? 'json' : '';
}
/** One .glb out of a .gltf and the files it names, so a model is a single thing to move, open and import. */
export function glb(gltf: any, part: (uri: string) => Buffer): Buffer {
  const j = structuredClone(gltf), body: Buffer[] = []; let at = 0; const lay = (b: Buffer) => { const from = at; body.push(b); at += b.length; const pad = (4 - (at % 4)) % 4; if (pad) { body.push(Buffer.alloc(pad)); at += pad; } return from; }; j.bufferViews ||= [];
  const starts = (j.buffers || []).map((x: any) => lay(part(x.uri))); for (const v of j.bufferViews) { v.byteOffset = (v.byteOffset || 0) + starts[v.buffer || 0]; v.buffer = 0; }
  for (const i of j.images || []) if (i.uri) { const b = part(i.uri), k = what(b); if (!/^(png|jpg|webp)$/.test(k)) throw new Error('One of its pictures is in a form that models cannot carry.'); j.bufferViews.push({ buffer: 0, byteOffset: lay(b), byteLength: b.length }); i.bufferView = j.bufferViews.length - 1; i.mimeType = `image/${k === 'jpg' ? 'jpeg' : k}`; delete i.uri; } j.buffers = [{ byteLength: at }];
  let t = Buffer.from(JSON.stringify(j)); if (t.length % 4) t = Buffer.concat([t, Buffer.alloc(4 - (t.length % 4), 0x20)]); const h = Buffer.alloc(20), k = Buffer.alloc(8); h.write('glTF', 0, 'latin1'); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + t.length + at, 8); h.writeUInt32LE(t.length, 12); h.write('JSON', 16, 'latin1'); k.writeUInt32LE(at, 0); k.write('BIN\0', 4, 'latin1'); return Buffer.concat([h, t, k, ...body]);
}
export interface Hdr { w: number; h: number; px: Uint8Array }
/** Radiance pictures: every pixel is three colours and one shared brightness, squeezed line by line. */
export async function hdr(b: Buffer): Promise<Hdr> {
  let p = 0; const line = () => { const e = b.indexOf(10, p); if (e < 0) throw new Error('That sky is damaged.'); const s = b.toString('latin1', p, e); p = e + 1; return s; }; let s = line(); if (!s.startsWith('#?')) throw new Error('That is not a sky picture.'); while (s) s = line(); const m = /^-Y (\d+) \+X (\d+)$/.exec(line().trim()); if (!m) throw new Error('That sky is stored in a way the studio cannot read.');
  const h = +m[1], w = +m[2], px = new Uint8Array(w * h * 4); if (w > 16384 || h > 8192) throw new Error('That sky is too large.');
  for (let y = 0; y < h; y++) { if (y % 256 === 0) await breathe(); const o = y * w * 4; if (w < 8 || w > 32767 || b[p] !== 2 || b[p + 1] !== 2 || b[p + 2] & 128) { px.set(b.subarray(p, p + w * 4), o); p += w * 4; continue; } p += 4; for (let c = 0; c < 4; c++) for (let x = 0; x < w; ) { let n = b[p++]; if (n > 128) { const v = b[p++]; for (n &= 127; n--; x++) px[o + x * 4 + c] = v; } else for (; n--; x++) px[o + x * 4 + c] = b[p++]; } if (p > b.length) throw new Error('That sky did not arrive whole.'); }
  return { w, h, px };
}
/** Where each of Roblox's six pictures looks, and which way is up in it. Lf is the one to the right of Ft: Roblox names them from outside the box. */
export const FACES: Record<string, { to: number[]; up: number[] }> = { Ft: { to: [0, 0, -1], up: [0, 1, 0] }, Lf: { to: [1, 0, 0], up: [0, 1, 0] }, Bk: { to: [0, 0, 1], up: [0, 1, 0] }, Rt: { to: [-1, 0, 0], up: [0, 1, 0] }, Up: { to: [0, 1, 0], up: [1, 0, 0] }, Dn: { to: [0, -1, 0], up: [-1, 0, 0] } };
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Bright enough to read, never burnt out: the middle of the picture is brought to a middle grey, and what is brighter rolls off softly. */
function light(s: Hdr) { let n = 0, sum = 0; for (let y = 0; y < s.h; y += 8) { const k = Math.sin(((y + .5) / s.h) * Math.PI); for (let x = 0; x < s.w; x += 8) { const i = (y * s.w + x) * 4, e = s.px[i + 3] ? 2 ** (s.px[i + 3] - 136) : 0, l = (s.px[i] * .2126 + s.px[i + 1] * .7152 + s.px[i + 2] * .0722) * e; sum += Math.log(l + 1e-4) * k; n += k; } } return Math.max(.25, Math.min(3.2, .2 / Math.exp(sum / n))); }
const TONE = (() => { const t = new Uint8Array(4097); for (let i = 0; i <= 4096; i++) { const v = (i / 4096) ** 2 * 16, a = Math.min(1, (v * (2.51 * v + .03)) / (v * (2.43 * v + .59) + .14)); t[i] = Math.round((a <= .0031308 ? a * 12.92 : 1.055 * a ** (1 / 2.4) - .055) * 255); } return t; })();
/** One square of the sky box, as plain RGB. */
export async function face(s: Hdr, name: string, n: number, k = light(s)): Promise<Buffer> {
  const { to, up } = FACES[name], right = cross(to, up), out = Buffer.alloc(n * n * 3), E = new Float32Array(256); for (let i = 1; i < 256; i++) E[i] = 2 ** (i - 136) * k; const at = (x: number, y: number) => (y * s.w + x) * 4;
  for (let y = 0; y < n; y++) { if (y % 64 === 0) await breathe(); const v = 1 - (2 * (y + .5)) / n; for (let x = 0; x < n; x++) { const u = (2 * (x + .5)) / n - 1, dx = to[0] + right[0] * u + up[0] * v, dy = to[1] + right[1] * u + up[1] * v, dz = to[2] + right[2] * u + up[2] * v, fx = (.5 + Math.atan2(dx, -dz) / (2 * Math.PI)) * s.w - .5, fy = (Math.acos(dy / Math.hypot(dx, dy, dz)) / Math.PI) * s.h - .5, x0 = Math.floor(fx), y0 = Math.max(0, Math.floor(fy)), a = fx - x0, b = Math.max(0, fy - y0), xa = (x0 + s.w) % s.w, xb = (x0 + 1) % s.w, yb = Math.min(s.h - 1, y0 + 1);
    const p = s.px, i0 = at(xa, y0), i1 = at(xb, y0), i2 = at(xa, yb), i3 = at(xb, yb), e0 = E[p[i0 + 3]] * (1 - a) * (1 - b), e1 = E[p[i1 + 3]] * a * (1 - b), e2 = E[p[i2 + 3]] * (1 - a) * b, e3 = E[p[i3 + 3]] * a * b, o = (y * n + x) * 3; for (let c = 0; c < 3; c++) out[o + c] = TONE[Math.min(4096, Math.round(Math.sqrt((p[i0 + c] * e0 + p[i1 + c] * e1 + p[i2 + c] * e2 + p[i3 + c] * e3) / 16) * 4096))]; } }
  return out;
}
/** A .png from plain RGB. Each line is written as the difference from the one above, which keeps skies small. */
export async function png(rgb: Buffer, w: number, h: number): Promise<Buffer> {
  const l = w * 3, raw = Buffer.alloc((l + 1) * h); for (let y = 0; y < h; y++) { const o = y * (l + 1); raw[o] = y ? 2 : 0; for (let x = 0; x < l; x++) raw[o + 1 + x] = y ? rgb[y * l + x] - rgb[(y - 1) * l + x] : rgb[x]; }
  const bit = (t: string, b: Buffer) => { const o = Buffer.alloc(12 + b.length); o.writeUInt32BE(b.length, 0); o.write(t, 4, 'latin1'); b.copy(o, 8); o.writeUInt32BE(zlib.crc32(o.subarray(4, 8 + b.length)), 8 + b.length); return o; }, head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2; return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), bit('IHDR', head), bit('IDAT', await press(raw, { level: 6 })), bit('IEND', Buffer.alloc(0))]);
}
export async function skybox(b: Buffer, n: number, each: (name: string, png: Buffer) => Promise<void>) { const s = await hdr(b), k = light(s); for (const f of Object.keys(FACES)) await each(f, await png(await face(s, f, n, k), n, n)); }
