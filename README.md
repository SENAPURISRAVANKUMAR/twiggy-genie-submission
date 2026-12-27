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
