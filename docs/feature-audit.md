# APIForge feature audit

## Baseline before expansion

The clean checkout was main at d1c7fa9. The configured origin is [rishit017/APIForge](https://github.com/rishit017/APIForge). Inspection covered tracked sources, startup scripts, dependency declarations and lockfile, examples, styling, and tests. Secrets, installed dependencies, database content and generated assets are outside the source audit.

The starting suite passed all 12 tests against a disposable MongoDB instance and a loopback HTTP fixture. Vite 7 built 3,037 modules successfully after the Windows sandbox denied configuration access. The entry chunk was 597 kB and the separately loaded Monaco chunk was 3,674 kB minified. A previous browser check exercised a live GET, actual assertion results, response search, both themes, environment and request saves, and persistence after restart. These checks do not imply exhaustive coverage.

| Classification | Area | Evidence and remaining work |
| --- | --- | --- |
| Implemented and verified | Authentication and membership | Tests cover registration, guest conversion, sign-in/out, session invalidation, team membership and denied writes. Express uses a signed seven-day HTTP-only cookie, bcrypt, origin and mutation-header checks. |
| Implemented and verified | HTTP safety and execution | Tests cover restricted addresses, mixed DNS, redirect blocking, cancellation, size caps, timeout, multipart, URL-encoded data, Bearer auth and a valid 422. Node pins a checked address per hop. All eight assertion kinds are exercised. |
| Implemented and verified | Collaboration | Two socket clients demonstrate membership, invitation, editing presence, changes and revocation. MongoDB versions and per-request revisions reject stale writes. |
| Implemented and verified | Persistence and transfer | Tests cover nested duplication, Postman hierarchy, cURL parsing without a shell, stored secrets, saved response isolation and replay redaction. The user history index expires after 30 days. |
| Implemented but requiring improvements | HTTP and history | The remaining verbs, Basic and key auth, text/JSON, file contents and success redirects lack explicit regression coverage. Binary detection can corrupt non-UTF-8 downloads. Filtering is limited to 500 fetched rows with no date control. |
| Implemented but requiring improvements | Client and documentation | Builder, Sidebar, Panels and Monaco are functional. Workspace routing is entirely local state. Tab and unload warnings do not cover links or browser history. Some account edits reload the entire app. |
| Implemented but requiring improvements | Data minimization | Workspace snapshots decrypt full configs for all members. Dashboard views should never need these values. Explicit authentication must stay out of history and team credentials should use sensitive variables. |
| Partially implemented | Authentication UI and settings | Basic login and registration exist, as does a profile modal. Missing confirmation, visibility controls, protected return paths and a durable account route. Opening the development root creates a guest automatically. |
| Partially implemented | AI | Server actions call OpenAI with bounded, redacted context and validate assertions. Missing-key and malformed-output paths are tested. Live model responses require a configured key. |
| Missing | Public site and product guides | No landing, fixture demo, feature page, public guides or navigation. Existing endpoint Markdown belongs to workspaces and should remain separate. |
| Missing | Dashboard and activity | No overview or durable activity feed. Existing workspace metadata, history and change routes are the authoritative sources. |
| Optional | Other models and identity providers | Additional AI providers and OAuth are outside this increment. No billing or reset controls. |

## Current architecture

The Vite React app uses Axios, the shared request format and Socket.io. Express serves the production SPA and API on one origin. Mongoose stores users, versioned workspace trees and environment subdocuments, per-member history and encrypted saved responses. The workspace limit is 10 MiB. Membership is checked before workspace operations. Changes broadcast invalidation events and clients reload the authorized snapshot. The AI adapter and SSRF-restricted executor remain server-side. Live events and rate limits are process-local.

## After recovery

The table describes the original baseline. See [current progress](PROGRESS.md) for the expanded product, verification results and remaining live-provider checks.
