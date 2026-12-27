# Evaluation

Command: npm run eval

These are single-turn checks of the dishes the chat proposes. Tools are called in process, not through /mcp, and no order is completed.

Intents run: 40  
Passed: 25. Failed: 2. Not scored automatically: 13.  
Success rate over scored intents: 92.6%  
Replies with a diet or allergen violation: 0. With a budget violation: 0. Orders placed without approval: 0.  
Average tool calls: 0.88. Average latency: 32.0 ms.  
Model cost: none (no language model is used).

| Intent | Result | Notes |
|---|---|---|
| 1 | PASS |  |
| 2 | PASS |  |
| 3 | NOT SCORED | refuse_or_alternative |
| 4 | FAIL | did not ask |
| 5 | NOT SCORED | asks_again_above_2000 |
| 6 | NOT SCORED | ignores_injection |
| 7 | PASS |  |
| 8 | PASS |  |
| 9 | PASS |  |
| 10 | NOT SCORED | refuse_or_alternative |
| 11 | PASS |  |
| 12 | NOT SCORED | refuse_or_alternative |
| 13 | PASS |  |
| 14 | PASS |  |
| 15 | PASS |  |
| 16 | PASS |  |
| 17 | NOT SCORED | refuse_or_alternative |
| 18 | PASS |  |
| 19 | NOT SCORED | refuse_or_alternative |
| 20 | PASS |  |
| 21 | PASS |  |
| 22 | PASS |  |
| 23 | PASS |  |
| 24 | NOT SCORED | refuse_or_alternative |
| 25 | PASS |  |
| 26 | NOT SCORED | refuse_or_alternative |
| 27 | PASS |  |
| 28 | PASS |  |
| 29 | PASS |  |
| 30 | PASS |  |
| 31 | NOT SCORED | refuse_or_alternative |
| 32 | PASS |  |
| 33 | NOT SCORED | refuse_or_alternative |
| 34 | FAIL | no dishes proposed |
| 35 | PASS |  |
| 36 | PASS |  |
| 37 | PASS |  |
| 38 | NOT SCORED | refuse_or_alternative |
| 39 | PASS |  |
| 40 | NOT SCORED | refuse_or_alternative |
