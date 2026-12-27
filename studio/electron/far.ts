import { net } from 'electron'; import { farOk } from '../shared/sources';
/** Small pictures and sound samples from the places in shared/sources.ts and no others, never through a detour, and with nothing about you sent along. Without internet the answer is empty, and the card shows its own picture. */
const seen = new Map<string, { type: string; body: ArrayBuffer }>(), none = () => new Response(null, { status: 204 }), SAFE = { 'cache-control': 'max-age=86400', 'x-content-type-options': 'nosniff' };
export async function far(u: string, range?: string | null) {
  if (!farOk(u)) return new Response('Not shown', { status: 403 }); const h = seen.get(u); if (h) return new Response(h.body, { headers: { 'content-type': h.type, ...SAFE } });
  try {
    const r = await net.fetch(u, { credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(range ? 600e3 : 20e3), headers: range ? { range } : {} }), type = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase(), drop = async () => { await r.body?.cancel().catch(() => {}); return none(); }; if (!r.ok) return drop();
    // a sample is handed on as it comes in, so a long piece starts at once and can be skipped through
    if (/^(audio\/(mpeg|mp3|ogg|wav|x-wav|flac|x-flac|mp4|aac)|application\/ogg)$/.test(type)) { const o: Record<string, string> = { 'content-type': type === 'application/ogg' ? 'audio/ogg' : type, 'accept-ranges': 'bytes', ...SAFE }; for (const k of ['content-length', 'content-range']) { const v = r.headers.get(k); if (v) o[k] = v; } return new Response(r.body, { status: r.status, headers: o }); }
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(type) || Number(r.headers.get('content-length')) > 6e6) return drop(); const body = await r.arrayBuffer(); if (body.byteLength > 6e6) return none(); if (seen.size > 400) seen.delete(seen.keys().next().value!); seen.set(u, { type, body }); return new Response(body, { headers: { 'content-type': type, ...SAFE } });
  } catch { return none(); }
}
