import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
/** Stands in for the sound and song libraries. The recordings it hands out are the studio's own. */
const FX = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'art', 'fx').replace(/test[\\/]\.build[\\/]?/, '');
export async function sounds(dir = FX) {
  const song = fs.readFileSync(path.join(dir, 'applause_1.mp3')), hit = fs.readFileSync(path.join(dir, 'hit_4.mp3')), asked = [], j = (r, x) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(x)); };
  const s = http.createServer((q, r) => { const u = decodeURIComponent(q.url).slice(1); asked.push(u); if (/\.mp3$/.test(u)) { r.setHeader('content-type', 'audio/mpeg'); return r.end(/usc|Library|TAPE/i.test(u) ? hit : song); }
    if (u.startsWith('archive.org/advancedsearch')) return j(r, { response: { numFound: 1, docs: [{ identifier: 'pond_tunes' }] } }); if (u.startsWith('archive.org/metadata/')) return j(r, { metadata: { creator: 'Frog Label', title: 'Pond Tunes', licenseurl: 'http://creativecommons.org/licenses/by/3.0/', subject: ['piano', 'calm'] }, files: ['Tadpole Funk', 'Morning Pond', 'Lily Steps'].map((t, i) => ({ artist: i ? 'Frog Label' : 'Ada Reed', name: `0${i + 1}.mp3`, format: 'VBR MP3', title: t, length: `${120 + i * 10}`, size: String(song.length) })) });
    if (u.startsWith('commons.wikimedia.org')) return j(r, {}); r.statusCode = 404; r.end('{}'); });
  await new Promise((f) => s.listen(0, '127.0.0.1', f)); return { asked, url: `http://127.0.0.1:${s.address().port}`, close: () => { s.closeAllConnections(); s.close(); } };
}
