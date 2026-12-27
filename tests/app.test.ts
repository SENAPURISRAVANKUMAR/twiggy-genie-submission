import { test } from 'node:test';
import { after } from 'node:test';
import assert from 'node:assert/strict';
process.env.DB = ':memory:'; process.env.PORT = '0';
const { server } = await import('../backend/server.ts');
after(() => server.close());
const { db, chat, createUser, userFor, tools } = await import('../backend/core.ts');

test('dataset import and safety on real data', () => {
  assert.equal((db.prepare('SELECT count(*) n FROM restaurants').get() as any).n, 120);
  assert.equal((db.prepare('SELECT count(*) n FROM dishes').get() as any).n, 3000);
  const uid = userFor(createUser({ diet: 'jain', allergens: ['tree_nut', 'dairy'], city: 'Pune', budget: 500 }))!;
  const menu = tools.get_menu(uid, {});
  assert.ok(menu.length > 0);
  assert.ok(menu.every((d: any) => d.food === 'veg' && d.jain && !d.allergens.includes('tree_nut') && !d.allergens.includes('dairy')));
});

test('chat order and user isolation', () => {
  const who = { diet: 'veg', allergens: ['peanut'], city: 'Bengaluru', budget: 2000 };
  const a = userFor(createUser(who))!, b = userFor(createUser(who))!;
  const found = chat(a, 'something spicy under 300').trace[0].result;
  assert.ok(found.length > 0);
  chat(a, `add ${found[0].id}`);
  assert.equal(chat(a, 'make it two').cart.items[0].qty, 2);
  assert.equal(chat(a, `add ${found[0].id}`).cart.items[0].qty, 3);
  assert.match(chat(a, 'yes').reply, /preview/);
  chat(a, 'preview');
  assert.match(chat(a, 'yes').reply, /Order placed/);
  assert.equal(tools.track_order(b, {}).length, 0);

});

test('MCP places with only the confirmation id; chat reads allergy phrases', () => {
  const uid = userFor(createUser({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 5000 }))!;
  const dish = tools.get_menu(uid, {})[0];
  tools.add_to_cart(uid, { dish_id: dish.id });
  const p = tools.preview_order(uid, {});
  assert.equal(tools.place_order(uid, { confirmation_id: p.confirmation_id }).status, 'PLACED');
  assert.throws(() => tools.place_order(uid, { confirmation_id: p.confirmation_id }));
  chat(uid, 'I am allergic to milk, no nuts');
  assert.ok(tools.get_menu(uid, {}).every((d: any) => !d.allergens.some((a: string) => ['dairy', 'peanut', 'tree_nut'].includes(a))));
});
