# Verification record — 25 December 2026
- Next.js production build: passed. The build route map identifies static landing, dynamic resources/dashboard/staff/login, and SSG/ISR detail.
- Jest: 2/2 component tests passed.
- Supertest: actual Next route handlers and NextAuth passed anonymous 401, authenticated 200, 201 creation, 409 conflict, 422 validation, staff-only 403, forward-only transitions, health 200/503 and correlation logging.
- Playwright: 1/1 end-to-end browser test passed on the production Next.js build with a deterministic upstream API fixture. Tested public search/pagination/detail, student and staff login, immediate optimistic row, rollback on 409, staff confirmation, role denial, health and true 404. Screenshots are actual browser captures.
- Original backend v1 Mongo-backed test: attempted, but the local MongoDB binary exited during startup with code 100 (open: Operation not permitted). It did not reach the assertions. Run the included contract test on a laptop with MongoDB or Docker/working MongoMemoryServer.
- Public GitHub repository and Vercel deployment: not performed here; deploy the actual Express/Mongo backend, create the public repo, configure Vercel environment variables, then verify live URLs and capture live evidence. No live link has been invented.
