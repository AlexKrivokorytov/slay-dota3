# Security review and boundaries

Scope: local source review, unit/API tests, real local MongoDB replica-set integration tests and Edge browser scenarios. This is not a penetration test of the deployed site, Discord or Atlas configuration.

## Implemented safeguards

- Draft and submit share bounded nomination/member ID validation, including rejection of raw `__proto__` keys before record parsing.
- `VotingService` serializes both operations through an account-document write inside a MongoDB transaction. Vote insertion and draft deletion commit together. A unique user index prevents duplicate ballots; retries cannot modify a submitted vote.
- Stale draft revisions return `saved: false`; the UI shows a conflict and loads the server copy only on explicit action. Cancelled/late responses cannot replace current state. A submission guard prevents duplicate clicks, and storage cleanup failure cannot turn a successful vote into failure.
- Browser and bot JSON responses cross shared Zod boundaries. Local draft data is validated before restoration. Mocks have concrete signatures, and application and tests share strict indexed-access/return checks.
- Admin mutation checks run origin validation, authentication and trusted-IP limiting in that order. Member/admin roles cannot cross boundaries; inactive Discord members lose member access.
- Private API responses, including handler errors, use `private, no-store`. The public ballot retains its bounded cache policy. Submitted state returns only its timestamp and no legacy draft. The admin results API returns aggregates without individual ballots.
- Unhandled server/bot errors log fixed codes rather than raw error objects or payloads. Database configuration details are not returned to browsers.
- Fonts are served locally and CSP does not allow Google Fonts hosts.

## Explicit limitations

- Votes retain a user ID linked to Discord accounts. Database operators can identify selections. `select: false` is defense against accidental queries, not encryption or anonymity. Existing legacy draft records are preserved but hidden after submission.
- Trust in `cf-connecting-ip` requires deployment ingress to overwrite/validate it and prevent bypass. Startup configuration and local tests cannot prove that the real hosting network does so. Verify with forged headers and the direct origin URL before release.
- Request limits do not replace hosting protection against connection floods and slow clients. No infrastructure-level DDoS protection is claimed.
- Real Discord commands, membership events and production Atlas permissions require a deployment smoke test. Browser UI scenarios stub API data; HTTP integration scenarios use real Next.js routes and sessions against a dedicated local database. Transaction tests use an isolated local replica set.

## Publishing results

- The admin preview and stream require an administrator session. Publishing requires the admin mutation guard, a bounded JSON body and the version from the preview after the deadline.
- Vote submission, changes to the poll window or nominations, and publishing serialize through the same MongoDB settings document. A stale preview conflicts and leaves the poll unpublished. A successful publication stores a snapshot and locks the poll window and nominations.
- Before publication the public route returns only a status. After publication its response schema removes raw counts and contains no voter identity or ballot data. The stream presentation also omits counts. The public route avoids serving a cached pre-publication status.

## Verification and rollback

The release check exercises a browser login with a code issued by the real private API using test bot credentials. It clears browser storage before restoring the MongoDB draft, submits the ballot and reloads the receipt. Discord Gateway connectivity and the hosting provider's client-IP header still require verification on the deployed services. Bot command-registration failures log a fixed code and leave roster reconciliation running.

Run `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run test:browser`, `npm run test:integration` with the dedicated test URI, and `npm run build`. See the [developer guide](DEVELOPMENT.md) for test database isolation. Production dependency audit found no known vulnerabilities during this change. Rerun it before deployment.

Back up Atlas before release. The account lock counter is additive and does not require deleting or rewriting existing votes. Rollback code without removing database records; older code will not retain the new concurrency guarantees. Monitor 401/403/409/429 rates and fixed error codes without collecting ballot payloads or login/session secrets.
