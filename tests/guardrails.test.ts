import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approve, canMove, consume, dishBlock, eta, preview, TTL_MS } from '../backend/guardrails.ts';
import type { Cart, Dish, Profile } from '../backend/guardrails.ts';

const p: Profile = { userId: 'u1', diet: 'veg', allergens: ['peanuts'], budgetPaise: 30_000 };
const d: Dish = { id: 'd1', restaurantId: 'r1', pricePaise: 20_000, food: 'veg', jain: false, allergens: [] };
const mk = (qty = 1): Cart => ({ userId: 'u1', version: 1, lines: [{ dish: d, qty }] });
const ready = (cart = mk()) => { const c = preview(p, cart, true, 0, 'c1').confirmation; approve(c, 'u1', 'yes'); return c; };

test('diet and allergens fail closed', () => {
  assert.equal(dishBlock(p, d), null);
  for (const bad of [{ food: null }, { food: 'egg' as const }, { allergens: null }, { allergens: ['groundnut'] }, { allergens: ['mystery'] }])
    assert.ok(dishBlock(p, { ...d, ...bad }));
  assert.ok(dishBlock({ ...p, diet: 'jain' }, d));
  assert.ok(dishBlock({ ...p, allergens: ['kiwi'] }, d));
});
test('confirmation is single use', () => {
  const c = ready();
  assert.equal(consume(c, p, mk(), true, 1), 20_000);
  assert.throws(() => consume(c, p, mk(), true, 2), /used/);
});
test('rejects missing, foreign, expired, edited, mismatched, closed', () => {
  assert.throws(() => consume(undefined, p, mk(), true, 1), /unknown/);
  assert.throws(() => consume(ready(), { ...p, userId: 'u2' }, mk(), true, 1), /unknown/);
  assert.throws(() => consume(ready(), p, mk(), true, TTL_MS), /expired/);
  assert.throws(() => consume(ready(), p, { ...mk(), version: 2 }, true, 1), /changed/);
  assert.throws(() => consume(ready(), p, mk(2), true, 1), /mismatch/);
  assert.throws(() => consume(ready(), p, mk(), false, 1), /closed/);
});
test('approval must be explicit, twice above Rs 2000, budget reported', () => {
  const r = preview(p, mk(11), true, 0, 'c2');
  assert.equal(r.approvalsNeeded, 2);
  assert.equal(r.overBudgetPaise, 190_000);
  assert.equal(approve(r.confirmation, 'u1', 'okay'), false);
  approve(r.confirmation, 'u1', 'yes');
  assert.throws(() => consume(r.confirmation, p, mk(11), true, 1), /approval/);
  approve(r.confirmation, 'u1', 'yes');
  assert.equal(consume(r.confirmation, p, mk(11), true, 1), 220_000);
});
test('lifecycle and ETA', () => {
  assert.ok(canMove('PLACED', 'ACCEPTED'));
  assert.ok(!canMove('PLACED', 'DELIVERED'));
  assert.ok(!canMove('PREPARING', 'CANCELLED'));
  assert.deepEqual(eta(15, null, null), { minutes: 45, estimated: true });
  assert.equal(eta(15, { lat: 12.97, lon: 77.59 }, { lat: 12.97, lon: 77.59 }).minutes, 15);
});
