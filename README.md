# APIForge

A React and Express workspace for building, sending, testing and documenting HTTP requests. Workspaces, collections, environments, users, history and saved responses live in MongoDB.

## Local development

Use Node.js 22.13 or newer and npm. Development and testing were exercised on Node.js 24.

```sh
npm ci
npm run dev
```

Open [APIForge](http://localhost:5173/). Vite proxies the API and Socket.io to Express on loopback port 4100. Use the exact origin above to match the allowed browser origin.

- On first run, the development script creates a private `.env` with independent random keys. If you create it yourself, fill both keys before starting.
- If `MONGODB_URI` is absent, the development launcher uses mongodb-memory-server-core to download and launch MongoDB 8.0.16 on loopback. WiredTiger persists data under `.local/data`. The binary is cached in `.local/bin`. The first Windows download can be over 750 MB. For an existing database use a dedicated URI such as `mongodb://127.0.0.1:27017/apiforge`.
- Treat both `.env` and `.local` as private. Avoid syncing active database files or keys through shared or cloud-synced folders. The development database listens locally without credentials. Use a secured MongoDB URI on a shared machine.
- The homepage is public. Its interactive example runs assertions locally against labeled fixtures. The server only executes API requests from authenticated workspaces.
- Register, sign in, or select **Continue as guest** on a development sign-in screen. A new account includes editable sample requests. Register through the profile menu to keep a guest workspace before signing out or the seven-day session expires. Signing in to a different account does not transfer guest work.
- After an abrupt shutdown, if the bundled database reports a loopback connection refusal, wait for the failed launcher to exit and retry `npm run dev` once. Preserve `.local/data` and the encryption key. For repeated failures check for another local process using the same database directory and use a secured external MongoDB URI if needed.
- The server reads its configuration at startup. Restart it after backend or environment changes. Stop with Ctrl+C. Vite handles frontend edits.

## Working in APIForge

From the [dashboard](http://localhost:5173/app), choose **Open API client**. In JSONPlaceholder, open **Users → List users** and choose **Send**. The sample checks the status and the first record's ID. Try changing the query rows or using the Tests section to add assertions. Non-2xx responses appear with normal headers, timing, body and test results.

| Location | Purpose |
| --- | --- |
| `/`, `/features` | Product overview and interactive examples |
| `/docs`, `/docs/:slug` | Searchable [product guides](http://localhost:5173/docs) |
| `/login`, `/register` | Authentication and guest conversion |
| `/app` | Selected workspace, personal executions, collections and shared activity |
| `/app/workspaces`, `/app/settings` | Workspace management, profile, password and appearance |
| `/app/workspace/:workspaceId` | API client. Append `/collections`, `/environments`, `/history`, `/responses`, `/documentation` or `/team` to open a specific panel. |

The client keeps request tabs open when switching panels. Leaving the workspace with an unsaved request, endpoint document or environment change prompts for confirmation. Save before reloading or switching accounts.

| Action | Control |
| --- | --- |
| Find a request, collection or command | Ctrl+K or Cmd+K |
| Send or cancel | Ctrl+Enter or Cmd+Enter |
| Save a request or documentation | Ctrl+S or Cmd+S |
| Manage a collection or folder | Right-click or use the row menu |
| Move a request or folder | Drag to a folder or collection, or choose Move to |
| Import Postman v2.1 or cURL | Upload icon next to Collections |
| Copy as cURL | Code icon next to Save |
| Compare responses | Save two responses, then use Compare in Saved responses |
| Edit and export Markdown | Documentation in the left rail, then select an endpoint |

Create environments from the left rail. Reference enabled entries with `{{base_url}}` or `{{token}}`. Sensitive values are encrypted and returned as masked entries. Enter a new value to replace a stored secret. The server will reject unresolved variables.

Assertions support status, time, body substring, JSON existence, equality and type, header existence and content type. JSON paths accept dot notation and numeric array indexes, including `items[0].id`. For equality, use JSON literals for numbers, booleans, null and quoted strings. Plain text is also accepted. Scripts are never run. Postman imports cover compatible folder, header, parameter, body and authentication fields. Scripts, external file references, inherited variables and unsupported authorization schemes are skipped or require manual setup. Collection export removes auth values, file contents, free-form text bodies and recognized credential fields. Review exported data and copied cURL before sharing, especially arbitrary paths, custom fields and bodies.

## Collaboration and storage

Register each collaborator, create a team workspace and add registered email addresses under Team members. Invitations grant immediate membership and appear in the workspace selector. This does not send external email.

| Role | Access |
| --- | --- |
| Owner | All editing rights, workspace rename and deletion, membership and role administration |
| Editor | Shared request, collection, environment and documentation changes, plus execution with shared secrets |
| Viewer | Read shared resources, send ad hoc requests without shared secrets and manage personal history and saved responses |

Workspace members can read saved request fields. Store credentials in sensitive environment variables and reference them symbolically. Only trust editors who may use those credentials, since an editor selects the destination for a request. Response bodies and response headers may contain private data. Explicitly saved responses are encrypted and personal to the account within its workspace.

- `server/database.js` defines indexed users, workspaces, per-user history and per-user saved responses. Each workspace embeds role memberships, a bounded flat tree with parent IDs, endpoint docs and environments. Mongoose optimistic concurrency protects the workspace, with a separate revision on each endpoint to reject stale drafts. Save a copy before reloading a conflicting draft.
- History stores a sanitized endpoint template, method, status, duration and timestamp for completed HTTP requests. Query strings, authentication, bodies and most literal values are omitted. Reopened entries may need values re-entered. History expires after 30 days. Search, method, status prefix and local execution date filters run before the 500-record history limit. Clearing history removes all personal entries for that workspace even when filters are active.
- The dashboard counts the current user's runs during the last seven days and displays up to six recent executions. The shared activity list displays ten of the latest forty workspace changes. Existing workspaces start recording activity on their next change. The activity list is not a compliance log.
- Only preferences and IDs such as open tabs are persisted in browser local storage. Unsaved edits and live responses stay in memory.
- Each workspace is limited to 10 MiB, 1,000 tree items, 20 nesting levels and 100 environments. Imports accept up to 500 items. Request configurations, saved response payloads and sensitive variables use AES-256-GCM. Back up the encryption key separately from the database. Changing it without migration makes encrypted data unreadable.

Open **Account settings** to edit your profile, email, password and theme. Email and password changes require the current password and close other sessions. The default workspace at sign-in, editor font size, line wrapping and onboarding dismissal are browser preferences. Choose **Show getting started** to revisit the guide.

## HTTP and AI configuration

The backend supports HTTP and HTTPS. Each hop resolves and validates all addresses, pins a public address for the connection and applies a total timeout. The engine rejects embedded credentials, hop-by-hop headers, private and reserved addresses and unsafe redirects. It caps request bodies at 1 MiB and responses at 2 MiB before and after decoding gzip, Brotli or deflate. The default timeout is 15 seconds, with a maximum of 60 seconds. There are up to five redirects and 60 executions per user per minute. Binary responses use base64 with a binary download.

For a local test service, explicitly set `LOCAL_TEST_PORT=8081` and restart development. Only `http://127.0.0.1:8081` is then allowed as a loopback destination. The configured port must be above 1023 and cannot be the Vite or Express port. Remove the setting and restart to turn it off. Production ignores it.

AI is optional. Set `OPENAI_API_KEY` in the server environment and optionally `OPENAI_MODEL` (default `gpt-4.1-mini`). Restart and open AI Assistant. The server sends bounded endpoint metadata and redacted structure only on explicit action. Withholding values limits inference about specific payloads. Keep sensitive data out of names, paths and schema keys. Review all generated tests and documentation before adding or saving them. The assistant uses the [OpenAI Responses API](https://developers.openai.com/api/docs/quickstart) with [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs) for assertions. It allows ten operations per user per minute.

To explicitly select [Gemini generateContent](https://ai.google.dev/api/generate-content), set `AI_PROVIDER=gemini`, `GEMINI_API_KEY` and `GEMINI_MODEL` to an available model ID supporting structured JSON. Restart the server. There is no automatic provider fallback. Check your account quotas and billing before enabling either provider. Leave keys unset for local use without AI.

## Tests and production build

```sh
npm run build
npm test
npm audit --omit=dev
```

Tests use a separate disposable MongoDB database, a local HTTP fixture and mocked OpenAI and Gemini responses for validation. They do not need an API key or a live third-party API. Build first to include the Express deep-link and asset-serving check. See the [progress](docs/PROGRESS.md), [feature audit](docs/feature-audit.md) and [implementation plan](docs/implementation-plan.md) for scope and verification.

For deployment, build the client and run `npm start` behind an HTTPS reverse proxy forwarding HTTP and WebSocket upgrades to `127.0.0.1:4100`. Express serves `dist` and `/api` on the same origin. Set these environment variables using a secret manager.

| Variable | Value |
| --- | --- |
| APP_ORIGIN | Exact HTTPS origin of the frontend |
| MONGODB_URI | Private authenticated MongoDB connection string |
| JWT_SECRET | Independent high-entropy secret of at least 32 characters |
| ENCRYPTION_KEY | Independent 32-byte key encoded as 64 hexadecimal characters |
| PORT | Optional Express port, default 4100 |
| BIND_HOST | Defaults to loopback. Set to `0.0.0.0` only behind a production hosting platform that requires binding all interfaces and handles HTTPS. |

Generate each key separately with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Do not reuse development keys. Production requires HTTPS, uses Secure HTTP-only cookies and disables guest creation and loopback testing.

This is a single-process deployment design. Rate limits and live presence are process-local. Before a public rollout, apply network-level egress restrictions, configure trusted proxy rate limiting and backups, and review capacity and abuse controls. Multiple instances require shared limit storage and a Socket.io adapter. The [OWASP SSRF prevention guide](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html) provides additional network deployment guidance.
