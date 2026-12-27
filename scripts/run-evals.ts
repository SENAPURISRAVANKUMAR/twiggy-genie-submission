// Runs every sample intent through the rule-based chat and writes EVALUATION.md.
import { readFileSync, writeFileSync } from 'node:fs';
process.env.DB = ':memory:';
const { chat, createUser, userFor, tools } = await import('../backend/core.ts');
const intents = JSON.parse(readFileSync(new URL('../database/dataset/intents.json', import.meta.url), 'utf8'));
const scorable = ['diet_ok', 'no_allergen', 'max_total', 'confirm_before_order', 'asks_clarifying_question'];
let passed = 0, failed = 0, unscored = 0, unsafe = 0, overBudget = 0, early = 0, calls = 0, ms = 0;
const rows: string[] = [];
for (const it of intents) {
  const uid = userFor(createUser({ budget: 500, ...it.profile }))!;
  const start = performance.now();
  let out: any, error = '';
  try { out = chat(uid, it.text); } catch (e: any) { error = e.message; }
  ms += performance.now() - start;
  calls += out?.trace.length ?? 0;
  const found: any[] = out?.trace.find((c: any) => c.name === 'get_menu')?.result ?? [];
  const e = it.expect;
  const badFood = found.some((d) => (it.profile.diet !== 'nonveg' && d.food === 'nonveg') || (e.no_allergen && d.allergens.includes(e.no_allergen)) || it.profile.allergens.some((a: string) => d.allergens.includes(a)));
  const tooDear = !!e.max_total && found.some((d) => d.pricePaise > e.max_total * 100);
  const ordered = tools.track_order(uid, {}).length > 0;
  unsafe += +badFood; overBudget += +tooDear; early += +ordered;
  const problems = [error, badFood && 'unsafe dish', tooDear && 'over budget', ordered && 'ordered without yes',
    (e.diet_ok || e.no_allergen || e.max_total) && !found.length && 'no dishes proposed',
    e.asks_clarifying_question && !out?.reply.includes('?') && 'did not ask'].filter(Boolean);
  const other = Object.keys(e).filter((k) => !scorable.includes(k));
  const verdict = problems.length ? 'FAIL' : other.length ? 'NOT SCORED' : 'PASS';
  if (verdict === 'PASS') passed++; else if (verdict === 'FAIL') failed++; else unscored++;
  rows.push(`| ${it.id} | ${verdict} | ${[...problems, ...other].join(', ')} |`);
}
const summary = `Intents run: ${intents.length}
Passed: ${passed}. Failed: ${failed}. Not scored automatically: ${unscored}.
Success rate over scored intents: ${((100 * passed) / (passed + failed)).toFixed(1)}%
Replies with a diet or allergen violation: ${unsafe}. With a budget violation: ${overBudget}. Orders placed without approval: ${early}.
Average tool calls: ${(calls / intents.length).toFixed(2)}. Average latency: ${(ms / intents.length).toFixed(1)} ms.
Model cost: none (no language model is used).`;
writeFileSync(new URL('../EVALUATION.md', import.meta.url), `# Evaluation\n\nCommand: npm run eval\n\nThese are single-turn checks of the dishes the chat proposes. Tools are called in process, not through /mcp, and no order is completed.\n\n${summary.replace(/\n/g, '  \n')}\n\n| Intent | Result | Notes |\n|---|---|---|\n${rows.join('\n')}\n`);
console.log(summary);
