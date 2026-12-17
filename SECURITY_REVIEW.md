# Phase 9 security checkpoint

**Review date:** 2026-12-12  
**Scope:** source/configuration review and scoped fixes. No production deployment or live provider access was performed.

| Area | Result |
|---|---|
| Session fixation | Browser/native login issues a fresh random opaque session secret; refresh rotates to a new secret and revokes the prior session. Legacy JWT issuance and acceptance have been retired. |
| Cookie settings | HttpOnly and path `/`; production uses Secure and SameSite=None. HTTPS is required in production. |
| CSRF | Opaque session cookies require timing-safe CSRF tokens and exact allowed Origin on writes. Legacy JWTs are rejected. Bearer/native requests do not use ambient cookies. |
| XSS | React output is escaped; no user-controlled `dangerouslySetInnerHTML` found in the reviewed source. Static theme bootstrap script is constant. |
| Passwords | bcrypt cost 12 and password policy are present. |
| Page headers | The web app sends `frame-ancestors 'none'`, `nosniff`, a referrer policy, and a permissions policy that allows only its own use of camera and location. |
| Request size | JSON bodies are limited to 5 MB. The 50 MB limit for a backup applies only after the owner's session is checked. |
| Authorization / tenant scope | Business routes use authentication and role checks; reviewed item, party, transaction, order, report, backup, and user data access is shop scoped. Financial reports are limited to owner, manager, and accountant, and only owner and manager may change credit limits and opening balances. Cross-tenant workflow assertions already exist in `scripts/workflow-test.mjs` and `scripts/order-test.mjs`. |
| Login protection | Auth throttle reduced from 50 to 10 failed requests per 15 minutes per process/IP. Multi-instance deployments need a shared limiter store to enforce a global limit. |
| CORS | Exact configured frontend origin allowlist with credentials; browser cookie writes independently validate Origin. |
| Logs | Startup and request error handlers no longer print raw exception text/objects that may carry connection details. Prisma logs omit query event logging. |
| Image uploads | Shop logo/QR accept bounded PNG data with signature validation, HTTPS URLs, or same-site root-relative paths. HTTP and protocol-relative URLs are rejected. Client-side conversion remains in place. |
| Environment | Production JWT secret is mandatory and known placeholder strings are rejected. Local development generates an ephemeral random secret if omitted. Compose seeding defaults off. |
| Session revocation | Opaque sessions support individual, all-device, password-change, logout, and account-deactivation revocation. Legacy JWT tokens are now rejected; clients holding only those tokens must authenticate again. |
| Database rights | Source cannot inspect Atlas database user grants or network access rules. Configure a least-privilege application user and restrict Atlas IP access separately. |
| Proxy trust | Disabled by default; set `TRUST_PROXY_HOPS` only to the exact trusted proxy count when deployed behind controlled proxies. |

## Remaining operational verification

- Run `npm run test:security` and the isolated session/API/Playwright suites against the disposable test stack described in `TEST_PLAN.md`.
- Verify production cookie/CORS behavior over HTTPS from the actual frontend origin.
- Confirm Atlas roles, IP allowlist, TLS, and backup/restore policy in Atlas. These cannot be proven from repository files.
- Old clients that stored legacy JWTs must sign in again. Web/mobile flows in the current app issue opaque revocable sessions.
- Shared rate-limit storage and error-monitoring credentials must be configured by the deployment operator.
