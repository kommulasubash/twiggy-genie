# Architecture

Express authenticates each REST and MCP request against the digest of a bearer token. Signup uses bcrypt. Eval users receive a fresh identity and the coordinates of the chosen city centre. Sessions and eval tokens expire after 24 hours. The web proxy stores the session in an HTTP-only same-site cookie. LLM calls run in Next.js on the server.

The SQLite catalog stores the original dataset records as JSON alongside searchable identifiers, parent restaurant IDs, sanitized text and injection flags. The service uses the immutable packaged catalog for reads. Mutable state lives in users, tokens, carts, cart_items, confirmations, orders and order_events. Each private lookup uses the authenticated user or the cart ID derived from that user. One backend process owns the simulator and event bus. Delivery resumes on restart, one stage per interval.

The shared service rechecks diet, allergens, city and open status at add, preview and purchase. Only the dataset's is_open flag controls availability. ETA rounds up after adding preparation, Haversine travel and handoff. Fees are zero. Budget produces a warning. Notes and location coordinates participate in the cart hash. Allergens reflect the dataset and configured synonym table. The app has no kitchen cross-contact information.

## Consent

An LLM can misinterpret untrusted text. The backend issues a random 128-bit confirmation ID after validating the cart. An immediate SQLite transaction checks ownership, expiry, prior use, current cart digest and high-value flag before writing the order, consuming the ID and clearing the cart. A confirmation authenticates the preview. External MCP clients are responsible for collecting human approval. Genie withholds the placement tool from the model and handles a literal yes on a later turn. Its session-bound signed preview state carries the additional high-value approval step.

## Conversation

The model receives the user's conversation, previous order data and MCP schemas. It should ask one question for a vague request, search when constraints are available, and use the cart tools for edits. Profile restrictions apply to every caller. Restrictions mentioned only in conversation rely on model interpretation until saved in the profile. The browser shows tool arguments, results and latency, refreshes the cart after mutations, and subscribes to authenticated order events.

## Deployment assumptions

The free demo uses ephemeral SQLite storage and one commerce instance. Restarts can erase all mutable data. A production instance needs persistent storage. Multiple backend replicas would require shared order scheduling and pub/sub. Vercel proxies the order event stream subject to the host's request duration. Signup and profile coordinates use decimal degrees. The previous noncancelled order provides the usual suggestion. No optional voice or group-order features were implemented.

## Component diagram

```mermaid
flowchart LR
  Browser -->|HTTPS and session cookie| Next[Next.js on Vercel]
  Next -->|Prompt and tool results| Provider[OpenRouter]
  Next -->|Account, cart and SSE proxy| REST[Express REST]
  Next -->|Bearer token| MCP[Streamable HTTP /mcp]
  External[External MCP clients] --> MCP
  REST --> Service[Commerce service]
  MCP --> Service
  Service --> Policy[Diet, allergens and ETA]
  Service --> DB[(SQLite)]
  Simulator --> DB
  Simulator --> Bus[Order event bus]
  Bus --> REST
```

## Data model

| Tables | Relationship and constraints |
|---|---|
| users, tokens | A user has multiple expiring sessions or eval tokens. Token hashes identify the owner. Passwords use bcrypt. |
| restaurants, dishes | Original restaurant and dish IDs are primary keys. Each dish references one restaurant. Catalog fields are stored as JSON with separate sanitized restaurant text and injection flags. |
| carts, cart_items | Each user has at most one cart. A cart belongs to one restaurant. Each cart and dish pair has one quantity and note. |
| confirmations | Each preview binds a user to a SHA-256 cart digest, total, threshold flag, five-minute expiry and optional consumption timestamp. |
| orders, order_events | Immutable item and address snapshots accompany the order's current status. A timestamped sequence records its transitions. |

## Trade-offs

The first meal turn uses structured model output to reduce model requests. The application then calls the same MCP tools available to external clients. A missing dish or venue triggers a named offer. Accepting a substitute adds it and previews the new cart. A separate yes is required to place it, with one more confirmation above ₹2,000.

The server uses an immediate SQLite transaction to serialize checkout. This makes replay checks straightforward on one instance. Concurrent writers must wait and deploys on ephemeral storage can lose data. A shared transactional database and durable event delivery would support multiple replicas. The cart digest protects integrity, while the client controls the human consent interaction. An external MCP caller can submit an issued ID directly, so an ID alone cannot prove that a person read the preview.

## Model-independent ordering

The server waits up to 25 seconds for initial interpretation and 35 seconds for a streamed model turn. Before any model text or attempted mutation, provider failure can switch the session to a deterministic parser. Users can also select it directly. A partial reply or an attempted state change prevents automatic replay. The browser displays basic mode and keeps it selected for later messages. Confirmation and substitute acceptance run before either interpreter. The model evaluator treats fallback as an unavailable model to keep its scores separate.
