import fs from 'node:fs'; import fsp from 'node:fs/promises'; import zlib from 'node:zlib'; import { promisify } from 'node:util';
const press = promisify(zlib.deflateRaw) as (b: Buffer) => Promise<Buffer>;
/** Writes a .zip any computer can open. Files are read one at a time, so a big pack does not fill the memory. */
export async function zip(to: string, files: { name: string; from?: string; text?: string }[]) {
  const part = `${to}.part`, f = await fsp.open(part, 'w'), dir: Buffer[] = []; let at = 0; const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  try {
    for (const x of files) {
      const raw = x.from ? await fsp.readFile(x.from) : Buffer.from(x.text || ''), small = /\.(png|jpe?g|webp|mp4|webm|mp3|ogg|m4a|zip|glb)$/i.test(x.name) ? null : await press(raw), body = small && small.length < raw.length ? small : raw, how = body === raw ? 0 : 8, name = Buffer.from(x.name.replace(/\\/g, '/')), crc = zlib.crc32(raw); if (at + body.length > 0xfffffff0) throw new Error('That pack is over 4 GB. Split it in two.');
      const h = Buffer.alloc(30), c = Buffer.alloc(46); h.writeUInt32LE(0x04034b50, 0); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); for (const [b, o] of [[h, 4], [c, 6]] as [Buffer, number][]) { b.writeUInt16LE(20, o); b.writeUInt16LE(0x0800, o + 2); b.writeUInt16LE(how, o + 4); b.writeUInt16LE(time, o + 6); b.writeUInt16LE(date, o + 8); b.writeUInt32LE(crc, o + 10); b.writeUInt32LE(body.length, o + 14); b.writeUInt32LE(raw.length, o + 18); b.writeUInt16LE(name.length, o + 22); }
      c.writeUInt32LE(at, 42); await f.write(h); await f.write(name); await f.write(body); dir.push(c, name); at += 30 + name.length + body.length;
    }
    const all = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(all.length, 12); e.writeUInt32LE(at, 16); await f.write(all); await f.write(e); await f.close(); await fsp.rename(part, to); return at + all.length + 22;
  } catch (e) { await f.close().catch(() => {}); fs.rmSync(part, { force: true }); throw e; }
}
