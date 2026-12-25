# Rendering and architecture decisions

Abdul Rafay Muhammad — FA23-BCS-004 — Variant 0 (Lab Equipment / Loan).

| Page | Rendering strategy | Reason / implementation |
| --- | --- | --- |
| `/` | SSG | Static information and navigation: `dynamic = 'force-static'`; production build prerenders the landing page. |
| `/resources` | SSR | Search and pagination are read from server-side searchParams; `dynamic = 'force-dynamic'` and API fetch uses `cache: 'no-store'` so catalogue stock reflects the current API response. |
| `/resources/[id]` | ISR (60 seconds) | `revalidate = 60`, `generateStaticParams` returns an empty array, and dynamicParams is enabled: pages are generated when first requested and revalidated on demand after 60 seconds. Unknown IDs trigger `notFound()`. Loan submission always revalidates stock atomically on the API, even when an ISR page is stale. |
| `/dashboard` | Client Component inside a dynamic Server Component | The server checks auth and renders the shell; `Dashboard.tsx` is a client component with TanStack Query, mutation, loading/error feedback, optimistic updates and rollback. User data is not cached globally. |
| `/login` | Dynamic Server Component with Client Component form | The shell reads the requested callback; the client submits Credentials via NextAuth and handles sign-in errors. |
| `/staff` | SSR with interactive Client Component | The page checks the signed session server-side and refuses non-staff. The staff API routes repeat authorization before returning data or mutating bookings. |

## Architecture

- **Browser → Next.js**: Public catalogue Server Components fetch the API. Authenticated browser requests use same-origin route handlers, never direct access to the backend JWT.
- **NextAuth**: Credentials call `POST /api/v1/auth/login`. Signed/encrypted NextAuth JWT cookie holds the backend token; the client-facing session exposes id/role/name, not the API bearer token.
- **Middleware**: protects dashboard/staff and propagates correlation ID. The protected Route Handlers check roles again using the verified JWT. The original Express middleware rechecks the account and its current role from MongoDB.
- **Backend**: Existing midterm Express/Mongoose inventory service; a versioned route adapter exposes the required exam API while retaining legacy routes. Atomic conditional decrement prevents overbooking; failure compensates stock. Forward-only status transitions reserve/release inventory once.
- **Tests**: two Jest component tests, Playwright end-to-end workflow, Supertest alternative through real Next.js handlers against a deterministic isolated upstream fixture; a Mongo-backed v1 contract test is included for the backend.
- **Observability**: middleware and route handlers use Pino; logs exclude credentials and contain correlation IDs. Health probes the configured API with a bounded timeout and returns 200/503.
- **Security**: HTTP-only NextAuth cookie, no public API token, server-side roles, sanitized correlation IDs, backend validation, same-origin route handlers, no production secrets checked in, and basic security response headers.
