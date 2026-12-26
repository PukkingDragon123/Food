/** A stand-in for the Messages API that speaks its real streaming protocol, so the real Agent SDK and the real Claude Code can be tested without a key or a cent.
 *  A message carrying  @@[ [step], [step] ]@@  is played back step by step; each step is a list of content blocks. */
import http from 'node:http'; import { randomUUID } from 'node:crypto';
export function mockApi({ delay = 4 } = {}) {
  const log = []; let hold = null; const state = { fail: 0, status: 529 };
  const textOf = (c) => (typeof c === 'string' ? c : (c || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n'));
  const fake = (s) => { if (!s) return null; if (s.enum) return s.enum[0]; const t = Array.isArray(s.type) ? s.type[0] : s.type; if (t === 'object') return Object.fromEntries(Object.entries(s.properties || {}).map(([k, v]) => [k, fake(v)])); if (t === 'array') return [fake(s.items)]; if (t === 'boolean') return true; if (t === 'number' || t === 'integer') return 1; return 'Soft light from the left keeps the bread readable against the walnut table.'; };
  const server = http.createServer((req, res) => {
    let b = ''; req.on('data', (d) => (b += d)); req.on('end', async () => {
      const send = (code, j) => { res.writeHead(code, { 'content-type': 'application/json', 'request-id': 'req_test' }); res.end(JSON.stringify(j)); }; const key = req.headers['x-api-key'] || ''; if (!key.startsWith('sk-ant-good')) return send(401, { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } });
      if (req.url.startsWith('/v1/models')) return send(200, { data: ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5'].map((id) => ({ id, type: 'model', display_name: id })), has_more: false }); if (req.url.includes('count_tokens')) return send(200, { input_tokens: 1234 }); if (!req.url.startsWith('/v1/messages')) return send(404, { type: 'error', error: { type: 'not_found_error', message: 'no' } });
      const q = JSON.parse(b), at = Date.now(); if (state.fail > 0) { state.fail--; return send(state.status, { type: 'error', error: { type: state.status === 529 ? 'overloaded_error' : 'api_error', message: 'Overloaded' } }); }
      let i = q.messages.length - 1, n = 0, script = null; for (; i >= 0; i--) { const m = q.messages[i]; if (m.role === 'assistant') { n++; continue; } const s = /@@(\[[\s\S]*?\])@@/.exec(textOf(m.content)); if (s) { script = JSON.parse(s[1]); break; } } const so = (q.tools || []).find((t) => t.name === 'StructuredOutput'), done = q.messages.some((m) => m.role === 'assistant');
      let step = script?.[n] || [{ text: script ? 'All steps are done.' : 'Understood.' }]; if (so && !done) step = [{ tool: 'StructuredOutput', input: fake(so.input_schema) }]; if (q.output_config?.format) step = [{ text: JSON.stringify(fake(q.output_config.format.schema)) }];
      log.push({ at, model: q.model, system: JSON.stringify(q.system || ''), messages: q.messages, tools: (q.tools || []).map((t) => t.name), effort: q.output_config?.effort, step, bytes: b.length }); if (hold) await hold;
      const size = Math.ceil(b.length / 4), usage = { input_tokens: 40, cache_creation_input_tokens: n || done ? 300 : size, cache_read_input_tokens: n || done ? size : 0, output_tokens: 1 }, id = 'msg_' + randomUUID().replace(/-/g, '').slice(0, 24), wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const msg = (content, stop) => ({ id, type: 'message', role: 'assistant', model: q.model, content, stop_reason: stop, stop_sequence: null, usage }); const stop = step.some((s) => s.tool) ? 'tool_use' : 'end_turn'; if (!q.stream) return send(200, msg(step.map((s) => (s.tool ? { type: 'tool_use', id: 'toolu_' + randomUUID().slice(0, 12), name: s.tool, input: s.input } : { type: 'text', text: s.text || '' })), stop));
      res.writeHead(200, { 'content-type': 'text/event-stream', 'request-id': 'req_test' }); const ev = (type, d) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`); ev('message_start', { message: msg([], null) }); let out = 0, x = 0;
      for (const s of step) { if (res.destroyed) return; if (s.wait) { await wait(s.wait); continue; }
        if (s.think) { ev('content_block_start', { index: x, content_block: { type: 'thinking', thinking: '', signature: '' } }); ev('content_block_delta', { index: x, delta: { type: 'thinking_delta', thinking: s.think } }); ev('content_block_delta', { index: x, delta: { type: 'signature_delta', signature: 'c2ln' } }); }
        else if (s.tool) { ev('content_block_start', { index: x, content_block: { type: 'tool_use', id: 'toolu_' + randomUUID().replace(/-/g, '').slice(0, 20), name: s.tool, input: {} } }); ev('content_block_delta', { index: x, delta: { type: 'input_json_delta', partial_json: JSON.stringify(s.input || {}) } }); }
        else { ev('content_block_start', { index: x, content_block: { type: 'text', text: '' } }); for (const w of s.text.match(/[\s\S]{1,24}/g) || []) { if (res.destroyed) return; ev('content_block_delta', { index: x, delta: { type: 'text_delta', text: w } }); await wait(s.slow || delay); } }
        ev('content_block_stop', { index: x++ }); out += s.tokens || Math.ceil(JSON.stringify(s).length / 4); }
      ev('message_delta', { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: out } }); ev('message_stop', {}); res.end();
    });
  });
  return { log, state, hold(p) { hold = p; }, listen: () => new Promise((r) => server.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${server.address().port}`))), close: () => { server.closeAllConnections(); server.close(); } };
}
export const play = (...steps) => `@@${JSON.stringify(steps)}@@`;
