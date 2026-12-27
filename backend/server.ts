import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { chat, createUser, db, login, tools, userFor } from './core.ts';
import { canMove, STATUSES } from './guardrails.ts';

try { createUser({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 500 }, 'demo@example.com', 'demo-pass-123'); } catch {}
export const server = createServer(async (req, res) => {
  const send = (code: number, v?: unknown) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(v === undefined ? '' : JSON.stringify(v)); };
  try {
    if (req.method === 'GET' && req.url === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(readFileSync(new URL('../frontend/index.html', import.meta.url))); }
    if (req.method !== 'POST') return send(405);
    if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return send(403, { error: 'bad origin' });
    let raw = '';
    for await (const c of req) { raw += c; if (raw.length > 10_000) return send(413); }
    const b = JSON.parse(raw || '{}');
    if (req.url === '/api/eval/token') return send(200, { token: createUser(b) });
    if (req.url === '/api/signup') {
      if (!b.email || String(b.password).length < 8) throw new Error('email and a password of 8+ characters required');
      return send(200, { token: createUser(b, b.email, b.password) });
    }
    if (req.url === '/api/login') return send(200, { token: login(b.email, String(b.password)) });
    const uid = userFor(req.headers.authorization?.replace('Bearer ', '') ?? '');
    if (!uid) return send(401, { error: 'bearer token required' });
    if (req.url === '/api/chat') return send(200, chat(uid, String(b.text)));
    if (req.url !== '/mcp') return send(404);
    if (b.id === undefined) return send(202);
    const ok = (result: unknown) => send(200, { jsonrpc: '2.0', id: b.id, result });
    if (b.method === 'initialize') return ok({ protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'twiggy', version: '0.1' } });
    if (b.method === 'ping') return ok({});
    const args: Record<string, string> = { get_menu: 'restaurant_id', add_to_cart: 'dish_id qty', place_order: 'confirmation_id', cancel_order: 'order_id' };
    if (b.method === 'tools/list') return ok({ tools: Object.keys(tools).map((name) => ({ name, inputSchema: { type: 'object', properties: Object.fromEntries((args[name]?.split(' ') ?? []).map((k) => [k, { type: k === 'qty' ? 'integer' : 'string' }])), required: (args[name]?.split(' ') ?? []).filter((k) => k !== 'qty' && k !== 'restaurant_id') } })) });
    if (b.method !== 'tools/call' || !Object.hasOwn(tools, b.params?.name)) return send(200, { jsonrpc: '2.0', id: b.id, error: { code: -32601, message: 'unknown method or tool' } });
    try { return ok({ content: [{ type: 'text', text: JSON.stringify(tools[b.params.name](uid, b.params.arguments ?? {})) }] }); }
    catch (e: any) { return ok({ isError: true, content: [{ type: 'text', text: e.message }] }); }
  } catch (e: any) { send(400, { error: e.message }); }
});

// Status simulator: one step every 20 seconds.
setInterval(() => {
  for (const o of db.prepare("SELECT id,status FROM orders WHERE status NOT IN('DELIVERED','CANCELLED')").all() as any[]) {
    const next = STATUSES[STATUSES.indexOf(o.status) + 1];
    if (canMove(o.status, next)) db.prepare('UPDATE orders SET status=? WHERE id=?').run(next, o.id);
  }
}, 20_000).unref();
server.listen(Number(process.env.PORT ?? 3000), process.env.HOST ??'127.0.0.1', () => console.log('Open http://localhost:' + (server.address() as any).port));
