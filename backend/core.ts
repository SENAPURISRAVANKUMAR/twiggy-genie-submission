import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { randomUUID, randomBytes, createHash, scryptSync, timingSafeEqual } from 'node:crypto';
import { YES, consume, dishBlock, eta, preview, total } from './guardrails.ts';

export const db = new DatabaseSync(process.env.DB ?? new URL('../database/twiggy-v2.db', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1').replace(/%20/g, ' '));
const load = (f: string) => readFileSync(new URL(`../database/${f}`, import.meta.url), 'utf8');
db.exec(load('schema.sql'));
db.exec('BEGIN');
for (const r of JSON.parse(load('dataset/restaurants.json'))) db.prepare('INSERT OR IGNORE INTO restaurants VALUES(?,?,?,?,?,?,?,?,?,?,?)')
  .run(r.id, r.name, r.city, r.is_open ? 1 : 0, r.cuisine, r.rating, r.lat, r.lng, r.price_band, r.open_hours, r.description);
for (const d of JSON.parse(load('dataset/dishes.json'))) db.prepare('INSERT OR IGNORE INTO dishes VALUES(?,?,?,?,?,?,?,?,?,?)')
  .run(d.id, d.restaurant_id, d.name, Math.round(d.price * 100), d.veg_type, d.jain_friendly ? 1 : 0, JSON.stringify(d.allergens), d.spice_level, d.prep_minutes, d.rating);
db.exec('COMMIT');
const get = (s: string, ...a: any[]) => db.prepare(s).get(...a) as any;
const all = (s: string, ...a: any[]) => db.prepare(s).all(...a) as any[];
const run = (s: string, ...a: any[]) => db.prepare(s).run(...a);
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export function createUser(b: any, email: string | null = null, password?: string) {
  if (!['veg', 'jain', 'eggetarian', 'nonveg'].includes(b.diet)) throw new Error('diet must be veg, jain, eggetarian or nonveg');
  if (!Array.isArray(b.allergens) || !b.allergens.every((x: any) => typeof x === 'string')) throw new Error('allergens must be a list of strings');
  if (!['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune'].includes(b.city)) throw new Error('city must be one of the six supported cities');
  if (!(Number.isFinite(b.budget) && b.budget > 0)) throw new Error('budget must be a positive number of rupees');
  const salt = randomBytes(16).toString('hex');
  const pass = password ? `${salt}:${scryptSync(password, salt, 32).toString('hex')}` : null;
  const id = randomUUID();
  run('INSERT INTO users(id,email,pass,diet,allergens,city,budget) VALUES(?,?,?,?,?,?,?)', id, email, pass, b.diet, JSON.stringify(b.allergens), b.city, Math.round(b.budget * 100));
  return issue(id);
}
function issue(id: string) {
  const token = randomBytes(24).toString('hex');
  run('INSERT INTO tokens VALUES(?,?)', sha(token), id);
  return token;
}
export function login(email: string, password: string) {
  const u = get('SELECT * FROM users WHERE email=?', email);
  const [salt, hash] = String(u?.pass ?? '').split(':');
  if (!hash || !timingSafeEqual(Buffer.from(hash, 'hex'), scryptSync(password, salt, 32))) throw new Error('wrong email or password');
  return issue(u.id);
}
export const userFor = (token: string): string | undefined => get('SELECT user_id FROM tokens WHERE hash=?', sha(token))?.user_id;

const profile = (uid: string) => {
  const u = get('SELECT * FROM users WHERE id=?', uid);
  return { userId: uid, diet: u.diet, allergens: JSON.parse(u.allergens), budgetPaise: u.budget, city: u.city, version: u.version, pending: u.pending };
};
const dish = (r: any) => ({ id: r.id, name: r.name, restaurantId: r.restaurant_id, pricePaise: r.price, food: r.food,
  rating: r.rating, jain: r.jain === null ? null : !!r.jain, allergens: r.allergens === null ? null : JSON.parse(r.allergens), spicy: r.spicy, prep: r.prep });
const cartOf = (uid: string) => ({ userId: uid, version: profile(uid).version,
  lines: all('SELECT d.*,c.qty FROM cart c JOIN dishes d ON d.id=c.dish_id WHERE c.user_id=?', uid).map((r) => ({ dish: dish(r), qty: r.qty })) });
// Users have no coordinates, so ETA is measured to the mean restaurant position in their city.
const centre = (city: string) => get('SELECT avg(lat) lat,avg(lng) lon FROM restaurants WHERE city=?', city);
const isOpen = (rid?: string) => !!get('SELECT open FROM restaurants WHERE id=?', rid ?? '')?.open;
const bump = (uid: string) => run('UPDATE users SET version=version+1,pending=NULL WHERE id=?', uid);

export function restrict(uid: string, allergen?: string, veg?: boolean) {
  const p = profile(uid);
  if (allergen && !p.allergens.includes(allergen)) run('UPDATE users SET allergens=? WHERE id=?', JSON.stringify([...p.allergens, allergen]), uid);
  if (veg && (p.diet === 'nonveg' || p.diet === 'eggetarian')) run("UPDATE users SET diet='veg' WHERE id=?", uid);
  if (allergen || veg) bump(uid);
}

export const tools: Record<string, (uid: string, a: any) => any> = {
  search_restaurants: (uid) => all('SELECT id,name,cuisine,rating,price_band,open_hours FROM restaurants WHERE city=? AND open=1', profile(uid).city),
  get_menu: (uid, a) => all('SELECT d.*,r.lat,r.lng,r.name restaurant FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE r.open=1 AND r.city=? AND (? IS NULL OR r.id=?)', profile(uid).city, a.restaurant_id ?? null, a.restaurant_id ?? null)
    .map((r) => ({ ...dish(r), restaurant: r.restaurant, etaMinutes: eta(r.prep, { lat: r.lat, lon: r.lng }, centre(profile(uid).city)).minutes, etaEstimated: true }))
    .filter((d) => !dishBlock(profile(uid), d)),
  add_to_cart: (uid, a) => {
    const row = get('SELECT d.* FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE d.id=? AND r.city=?', a.dish_id, profile(uid).city);
    if (!row) throw new Error('dish not found');
    const d = dish(row), qty = a.qty ?? 1;
    if (!Number.isInteger(qty) || qty < 0 || qty > 50) throw new Error('qty must be 0 to 50');
    if (qty === 0) run('DELETE FROM cart WHERE user_id=? AND dish_id=?', uid, d.id);
    else {
      const why = dishBlock(profile(uid), d);
      if (why) throw new Error(why);
      if (!isOpen(d.restaurantId)) throw new Error('restaurant is closed');
      if (cartOf(uid).lines.some((l) => l.dish.restaurantId !== d.restaurantId)) throw new Error('one restaurant per order');
      run('INSERT INTO cart VALUES(?,?,?) ON CONFLICT DO UPDATE SET qty=excluded.qty', uid, d.id, qty);
    }
    bump(uid);
    return tools.view_cart(uid, {});
  },
  view_cart: (uid) => { const c = cartOf(uid); return { items: c.lines.map((l) => ({ dish_id: l.dish.id, name: l.dish.name, qty: l.qty, unit: l.dish.pricePaise / 100 })), total: total(c) / 100 }; },
  preview_order: (uid) => {
    const c = cartOf(uid);
    const r = preview(profile(uid), c, isOpen(c.lines[0]?.dish.restaurantId), Date.now(), randomUUID());
    run('UPDATE users SET pending=? WHERE id=?', JSON.stringify(r.confirmation), uid);
    return { confirmation_id: r.confirmation.id, ...tools.view_cart(uid, {}), restaurant: get('SELECT name FROM restaurants WHERE id=?', r.confirmation.restaurantId).name,
      expires: new Date(r.confirmation.expiresAt).toISOString(), over_budget_by: r.overBudgetPaise / 100, approvals_needed: r.approvalsNeeded };
  },
  place_order: (uid, a) => {
    const p = profile(uid), c = cartOf(uid);
    const conf = p.pending ? JSON.parse(p.pending) : undefined;
    if (!conf || conf.id !== a.confirmation_id) throw new Error('unknown confirmation; preview again');
    // The caller asks the human before calling. Each call counts as one approval, so totals above Rs 2000 need two calls.
    conf.approvals += 1;
    run('UPDATE users SET pending=? WHERE id=?', JSON.stringify(conf), uid);
    const paid = consume(conf, p, c, isOpen(c.lines[0]?.dish.restaurantId), Date.now());
    const id = randomUUID();
    db.exec('BEGIN');
    try {
      run("INSERT INTO orders VALUES(?,?,?,?,'PLACED')", id, uid, paid, JSON.stringify(tools.view_cart(uid, {}).items));
      run('DELETE FROM cart WHERE user_id=?', uid);
      bump(uid);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    return { order_id: id, status: 'PLACED', total: paid / 100 };
  },
  track_order: (uid) => all('SELECT id,status,total/100.0 total FROM orders WHERE user_id=? ORDER BY rowid DESC LIMIT 5', uid),
  cancel_order: (uid, a) => {
    const r = run("UPDATE orders SET status='CANCELLED' WHERE id=? AND user_id=? AND status IN('PLACED','ACCEPTED')", a.order_id, uid);
    if (!r.changes) throw new Error('order not found or can no longer be cancelled');
    return { status: 'CANCELLED' };
  },
};

// Rule-based stand-in for the agent: no language model, a few fixed phrasings.
export function chat(uid: string, text: string) {
  const trace: any[] = [];
  const call = (name: string, a: any = {}) => { const result = tools[name](uid, a); trace.push({ name, args: a, result }); return result; };
  const t = text.toLowerCase().trim();
  const reply = (r: string) => ({ reply: r, trace, cart: tools.view_cart(uid, {}) });
  const show = (v: any) => `${v.items.map((i: any) => `${i.qty} × ${i.name} ₹${i.unit}`).join(', ') || 'Cart is empty'}. Total ₹${v.total}.`;
  const pending = profile(uid).pending;
  if (pending && YES.test(t)) {
    const o = call('place_order', { confirmation_id: JSON.parse(pending).id });
    return reply(`Order placed: ₹${o.total}.`);
  }
  if (/^(yes|confirm)\b/.test(t)) return reply('Nothing to confirm yet. Say "preview" first.');
  if (/where|track/.test(t)) return reply(call('track_order').map((o: any) => `${o.status} ₹${o.total}`).join('; ') || 'No orders yet.');
  if (/cancel/.test(t)) { const o = call('track_order')[0]; if (!o) return reply('No orders yet.'); call('cancel_order', { order_id: o.id }); return reply('Latest order cancelled.'); }
  if (/preview|checkout|place/.test(t)) {
    const v = call('preview_order');
    return reply(`${v.restaurant}: ${show(v)}${v.over_budget_by ? ` That is ₹${v.over_budget_by} over your budget.` : ''} Reply "yes" to order${v.approvals_needed > 1 ? ' (you will be asked twice, as it is above ₹2,000)' : ''}.`);
  }
  if (/cart/.test(t)) return reply(show(call('view_cart')));
  const two = t.match(/make it (\d+|two|three)/);
  const items = tools.view_cart(uid, {}).items;
  if (two) {
    if (items.length !== 1) return reply('Which item should I change?');
    return reply(show(call('add_to_cart', { dish_id: items[0].dish_id, qty: two[1] === 'two' ? 2 : two[1] === 'three' ? 3 : Number(two[1]) })));
  }
  const id = t.match(/\bd\d{4}\b/)?.[0].toUpperCase();
  const menu = tools.get_menu(uid, {}).sort((x: any, y: any) => y.rating - x.rating);
  const named = menu.find((d: any) => d.id === id) ?? (/^add /.test(t) ? menu.find((d: any) => t.includes(d.name.toLowerCase())) : undefined);
  if (id && !named) return reply('That dish is not available to you: it may conflict with your profile, be closed or be in another city.');
  if (/remove/.test(t)) { const i = items.find((x: any) => t.includes(x.name.toLowerCase())); return i ? reply(show(call('add_to_cart', { dish_id: i.dish_id, qty: 0 }))) : reply('Which item should I remove?'); }
  if (named && !/remove/.test(t)) { call('add_to_cart', { dish_id: named.id, qty: (items.find((i: any) => i.dish_id === named.id)?.qty ?? 0) + 1 }); return reply(show(call('view_cart')) + ' Say "preview" to check out.'); }
  const said = [...t.matchAll(/(?:\bno|allergic to|allergy to|without)\s+(tree.?nut|peanut|nut|dairy|milk|gluten|egg|soy|sesame|fish|shellfish|mustard)s?\b/g)].map((m) => m[1]);
  for (const a of said) for (const x of a === 'nut' ? ['peanut', 'tree_nut'] : [a.replace(/tree.?nut/, 'tree_nut').replace('milk', 'dairy')]) restrict(uid, x);
  restrict(uid, undefined, /\b(vegetarian|i'm veg|i am veg)\b/.test(t));
  const max = Number(t.match(/(?:under|below)\D{0,3}(\d+)/)?.[1] ?? Infinity), mins = Number(t.match(/(\d+)\s*min/)?.[1] ?? Infinity);
  const found = call('get_menu').filter((d: any) => d.pricePaise <= max * 100 && d.etaMinutes <= mins && (!/spicy/.test(t) || d.spicy >= 3)).sort((x: any, y: any) => y.rating - x.rating).slice(0, 5);
  trace[trace.length - 1].result = found;
  return reply(found.length ? `Matches (ETA is an estimate): ${found.map((d: any) => `${d.id} ${d.name} (${d.restaurant}) ₹${d.pricePaise / 100}, ${d.etaMinutes} min`).join('; ')}. Say "add" and a dish ID.` : 'No safe match. I have not relaxed any of your limits.');
}
