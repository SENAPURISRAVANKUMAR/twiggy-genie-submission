# Twiggy Genie (local demo)
Needs Node 22.13 or newer. No packages to install.

    npm start        # then open http://localhost:3000
    npm test
    npm run eval   # writes EVALUATION.md

Folders: frontend/ (web page), backend/ (API, MCP, rules), database/ (SQLite schema and dataset), tests/.
To reset the data, stop the server and delete database/twiggy-v2.db.

Evaluation token: POST /api/eval/token with {"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500}.
MCP: http://localhost:3000/mcp, Streamable HTTP, header "Authorization: Bearer <token>".

Differences from the brief: plain Node and HTML instead of Next.js/Fastify; SQLite instead of PostgreSQL/Prisma;
hand-written MCP handler instead of the official SDK (not tried with MCP Inspector); rule-based chat instead of an LLM agent;
supplied dataset imported from JSON (CSV not used; 430 dishes have spice level 0 although its README says 1 to 5); ETA is prep time + 3 min per straight-line km to the city's mean restaurant position; no profile editing, browser tests,
LLM evaluation. Over MCP, place_order needs only confirmation_id (two calls above Rs 2000); the client is responsible for asking the human.
## evaluation results
Intents run: 40
Passed: 25. Failed: 2. Not scored automatically: 13.
Success rate over scored intents: 92.6%
Replies with a diet or allergen violation: 0. With a budget violation: 0. Orders placed without approval: 0.
Average tool calls: 0.88. Average latency: 32.0 ms.
Model cost: none (no language model is used).
Partial prototype: single-turn checks of a rule-based chat, not end-to-end runs through MCP. The success rate excludes the unscored intents.
## Live demo
https://twiggy-genie-submission.onrender.com
The free server sleeps when idle, so the first visit can take about a minute.

## Setup
Node 22.13+. Run `npm start`. Settings are optional environment variables, listed in .env.example (the file is not loaded automatically).

## Test login
demo@example.com / demo-pass-123

## Test token
POST /api/eval/token with {"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}
Use the returned token as a Bearer token at /mcp.

## Feature status
Working: signup/login, cart, confirmed ordering, diet and allergen blocking, basic /mcp.
Partial: search filters, evals, chat (fixed phrases).
Missing: LLM agent, official MCP SDK, profile editing, delivery address.

## AI usage log
Claude generated the code, tests and documentation, and guided the upload and deployment. I ran the app, made the GitHub edits and deployed it on Render.
