# Verification Record — 25 December 2026

## Student Information

- Name: Abdul Rafay Muhammad
- Registration No: FA23-BCS-004
- Course: CSC337 Advanced Web Technologies
- Variant: 0 — Lab Equipment / Loan
- Conflict Rule: HTTP 409 — Not enough units left

## Q1 — Application Architecture

- Next.js App Router, TypeScript and Tailwind CSS implemented.
- Landing page uses SSG.
- Equipment catalogue uses dynamic SSR.
- Equipment detail pages use ISR with 60-second revalidation.
- Dashboard uses Client Components with TanStack Query.
- Custom 404 page implemented.
- Shared navigation and footer display student identity.
- Rendering strategies documented in DECISIONS.md.
- Production build passed.

## Q2 — Data Fetching and Authentication

- TanStack Query handles loading, errors and booking mutations.
- Optimistic updates and rollback verified through Playwright.
- Live student login successfully demonstrated.
- A loan of two Arduino Uno Kit units was created successfully.
- Available inventory decreased from 20 to 18 units.
- A request for 999 units returned the insufficient-stock error.
- The existing successful loan remained unchanged.
- NextAuth Credentials authentication implemented.
- Middleware and server-side staff authorization implemented.
- Live staff login and Pending-to-Confirmed transition verified.

## Q3 — Automated Testing

- Jest: 2 of 2 component tests passed.
- Playwright: 1 of 1 end-to-end tests passed.
- Supertest integration checks passed for authentication,
  authorization, booking conflicts, validation, health checks
  and correlation logging.
- Frontend automated tests used an isolated upstream API fixture.
- The separate local MongoDB-backed contract test could not
  start its database due to an environment permission error.
- Live MongoDB Atlas integration was subsequently demonstrated.

Evidence:
- evidence/tests.png
- evidence/tests-output.txt
- evidence/build-output.txt

## Q4 — Logging, Monitoring and Deployment

- Health endpoint implements HTTP 200 and HTTP 503 responses.
- Healthy and unhealthy responses verified in integration tests.
- Structured logging implemented using Pino.
- Correlation ID is propagated through middleware and handlers.
- Live curl request returned HTTP 200.
- Four live Vercel log entries shared the correlation ID:
  exam-FA23-BCS-004
- API base URL is read from environment configuration.
- Frontend and Express backend deployed to separate Vercel projects.
- MongoDB Atlas used for persistent storage.
- GitHub repository is public.

## Production Links

- GitHub:
  https://github.com/AbdulRafayBhatti/campus-lab-fa23-bcs-004

- Live Frontend:
  https://campus-lab-fa23-bcs-004.vercel.app

- Frontend Health Check:
  https://campus-lab-fa23-bcs-004.vercel.app/api/health

- Backend Health Check:
  https://campus-lab-api-fa23-bcs-004.vercel.app/api/health

## Production Verification

The public repository, live website, equipment catalogue,
student loan creation, conflict handling, staff approval,
custom 404 page and correlation logs have been verified.

The live deployment health check returned status OK with
the API dependency UP. A temporary degraded response was
also observed and recovered on rechecking.

Live screenshots are included in the final Word submission.

## Exam Test Users

| Role | Username | Password |
| --- | --- | --- |
| Student | student1 | pass1234 |
| Staff | staff1 | pass1234 |

## Submission Status

Implementation, deployment, documentation and required
submission evidence are complete.
