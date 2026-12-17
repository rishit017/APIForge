# APIForge expansion plan

1. Establish the baseline and classify evidence in the [feature audit](feature-audit.md). Keep the existing data model, deployment architecture and public API where possible.
2. Extend the existing authorized workspace router with a minimal dashboard projection, bounded activity entries on the same versioned write, and filtered private history. Harden credential handling and test every supported HTTP verb, body type, auth mode, redirects and origin checks.
3. Replace the catch-all client entry with explicit routes and one session owner. Preserve guest conversion, add auth validation and account navigation, keep the existing API client mounted across panel changes and guard exits using the router and beforeunload.
4. Add a dashboard and management view using actual counts, private executions, role-specific actions and live changes. Reuse the collection, environment, import and request workflows. Pass only resource IDs and explicit actions between views.
5. Add the public product pages, a clearly labeled interactive fixture using shared request and assertion logic, a responsive navigation bar and searchable product documentation. Keep production execution authenticated and separate from the fixture.
6. Validate the expanded suite, production bundle and SPA fallback. Exercise anonymous and signed-in routes, persisted history, direct loads, browser navigation, dirty drafts and responsive layouts. Record limitations and update setup guidance.
