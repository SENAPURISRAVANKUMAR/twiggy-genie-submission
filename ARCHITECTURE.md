# Architecture
Browser (frontend/index.html) -> Node HTTP server (backend/server.ts) -> tools (backend/core.ts) -> SQLite.
The chat endpoint and /mcp call the same tool functions, so both obey the same rules. The chat does not go through MCP itself.

- Auth: scrypt password hashes; random bearer tokens stored hashed. Every query is filtered by the token's user.
- Safety: backend/guardrails.ts blocks dishes by diet and allergen, and treats missing or unknown data as unsafe.
- Confirmation: enforced in the backend; single use, 5 minute expiry, invalidated by cart edits, two approvals above Rs 2000.
  The web chat requires an explicit yes; an MCP client is responsible for asking its user.
- Budget: the preview reports the excess; approving that preview approves it.
- Closed restaurants: excluded from search and checked again when adding, previewing and ordering.
- Prompt injection: restaurant descriptions are stored but never returned by tools or interpreted.
- Simulator: the server advances each active order one status every 20 seconds.
- Evaluation: scripts/run-evals.ts, results in EVALUATION.md.


## Diagram
```mermaid
flowchart LR
  Browser --> Server
  MCPClient --> Server
  Server --> Tools
  Tools --> Guardrails
  Tools --> SQLite
```

## Data model
- users: login, diet, allergens, city, budget, pending confirmation
- tokens: hashed bearer tokens, linked to users
- restaurants and dishes: imported from the dataset
- cart: user, dish, quantity
- orders: user, items, total, status

## Trade-offs
- SQLite and no packages keep setup simple, but data can be lost on restart or redeploy.
- Rule-based chat is predictable but understands only a few phrasings.
- A hand-written MCP handler is small but not verified with a real MCP client.
