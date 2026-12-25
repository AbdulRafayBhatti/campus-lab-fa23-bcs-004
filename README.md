# CampusLab — Campus Resource Booking Service

**CSC337 Advanced Web Technologies — Lab Final Term**  
**Abdul Rafay Muhammad — FA23-BCS-004 — Variant 0 (Lab equipment / Loan)**

A modern Next.js App Router application built on the original midterm Express/MongoDB backend. Students browse equipment and request loans; staff approve and complete them. Inventory is reserved atomically and excessive requests return 409 with the original backend message.

## 1. Prerequisites

- Node.js 20.19+ (Node 22 LTS recommended), npm, Docker Desktop, and Git
- For browser tests: Playwright Chromium (`npx playwright install chromium`)
- For public deployment: GitHub, a MongoDB database, a Node API host (e.g. Render), Vercel

## 2. Run locally (Windows PowerShell)

Extract the ZIP and open the **campus-lab** folder in VS Code.

```powershell
npm ci
Copy-Item .env.example .env.local
# Generate strong random secrets. Keep them private.
$jwt = node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
$session = node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
Set-Content .env "JWT_SECRET=$jwt"
@("API_BASE_URL=http://localhost:5000","NEXTAUTH_URL=http://localhost:3000","NEXTAUTH_SECRET=$session") | Set-Content .env.local
docker compose up -d --build
docker compose exec backend npm run seed
npm run dev
```

Open http://localhost:3000. API health: http://localhost:3000/api/health. The backend listens on port 5000. Docker launches MongoDB and Redis; the seeded demo accounts are only intended for the exam environment.

| Role | Username | Password |
|---|---|---|
| Student | student1 | pass1234 |
| Staff | staff1 | pass1234 |

If Docker is unavailable, use a reachable MongoDB URI and optional Redis server: in `backend`, run `npm ci`, copy its `.env.example` to `.env`, configure MONGO_URI and JWT_SECRET, run `npm run seed` and `npm start`. Keep the frontend `API_BASE_URL` pointing to that API.

## 3. Exam requirement map

| Question | Implementation |
| --- | --- |
| Q1 | `app/layout.tsx`, `app/page.tsx`, `app/resources/page.tsx`, `app/resources/[id]/page.tsx`, `app/dashboard/page.tsx`, `app/not-found.tsx`, `DECISIONS.md` |
| Q2(a) | `components/Dashboard.tsx`, `components/BookingForm.tsx`, `app/api/bookings/route.ts`, `app/api/bookings/mine/route.ts` |
| Q2(b) | `lib/auth.ts`, `middleware.ts`, `app/staff/page.tsx`, `lib/route.ts`, `app/api/staff/bookings/route.ts`, `app/api/bookings/[id]/status/route.ts` |
| Q3 | `tests/components.test.tsx`, `tests/e2e/booking.spec.ts`, `tests/integration.mjs`, `evidence/` |
| Q4 | `app/api/health/route.ts`, `lib/logger.ts`, `middleware.ts`, `lib/route.ts`, `evidence/logs.txt` |

## 4. Testing

```powershell
npm test                  # 2 component tests + real Next.js Route Handler/Supertest integration checks
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e          # browser journey, screenshots written into evidence/
# Optional: after npm run build, set $env:E2E_PRODUCTION="1" then npm run test:e2e
```

The automated frontend tests intentionally use an isolated deterministic upstream API fixture on port 5100; they do not use production credentials or mutate a deployed database. The tests exercise the actual NextAuth, middleware, Next.js route handlers, TanStack Query UI, HTTP errors and role checks. The test fixture is **not** the backend deployed in production. The included original backend is under `backend/`.

Run the Mongo-backed contract test separately with working MongoMemoryServer (or set `MONGOMS_SYSTEM_BINARY` to a supported local MongoDB 7 binary):

```powershell
cd backend
npm ci
npm test -- v1.test.js
cd ..
```

The screenshots and logs in `evidence/` are local verification evidence. Capture live screenshots after deployment for submission.

## 5. Demonstration

1. Browse public catalogue; search “Arduino”; use the next/previous pagination controls.
2. Open an equipment detail. Visit `/resources/unknown-id` to see the custom 404.
3. Sign in as student1. Request 1–2 units with a future return date. Watch the optimistic loan appear immediately and then settle.
4. Submit a quantity higher than available, e.g. 999. The backend returns 409; the temporary loan disappears and the backend error appears beside the form.
5. Visit `/staff` as student1; access is denied. Sign out and sign in as staff1. Confirm a pending loan, then complete or cancel it. Final statuses cannot move backwards.
6. Open `/api/health` and show 200. Stop the backend temporarily to demonstrate 503; restart it afterward.
7. In PowerShell (with real production URL or localhost):

```powershell
curl.exe -i -H "x-correlation-id: exam-FA23-BCS-004" http://localhost:3000/api/health
```

Capture at least two actual Pino JSON log lines with the same ID. Logs intentionally contain no passwords or authorization tokens.

## 6. Publish the public GitHub repository

Do not commit `.env`, `.env.local`, real Mongo credentials, or any API/JWT/NextAuth secrets. They are ignored. The demo credentials above are required by the exam.

```powershell
git init
git add .
git status
git commit -m "Implement CampusLab Variant 0 final term"
git branch -M main
# Install GitHub CLI if needed: winget install GitHub.cli
gh auth login
gh repo create campus-lab-fa23-bcs-004 --public --source=. --remote=origin --push
gh repo view --web
```

Alternatively create a new **public** GitHub repo, then follow GitHub's existing-repository push commands.

## 7. Deploy the API (required before Vercel)

Use any public Node.js host supporting Express + a MongoDB service. Example arrangement:
- Provision an isolated MongoDB database (e.g. MongoDB Atlas; configure network access for your own host).
- Deploy the GitHub repository as a Node web service with root directory `backend`, build command `npm ci --omit=dev`, start command `npm start`.
- Set environment variables in the host: `NODE_ENV=production`, `MONGO_URI` (your actual database connection), `JWT_SECRET` (random secret), `REDIS_URL` (optional cache; configure a real service if available), `CLIENT_ORIGIN` (your Vercel frontend origin); the service sets PORT.
- Seed the **same database** using the host shell `npm run seed` or locally from backend after setting the same MONGO_URI and JWT_SECRET privately. The seed is idempotent for a new exam database.
- Verify `https://YOUR-API-HOST/api/health` and `https://YOUR-API-HOST/api/v1/resources?page=1&limit=6` return 200.
- Preserve existing midterm data if reusing its database. The adapter adds the username field and public v1 endpoints; do not reset an existing user's data.

## 8. Deploy the Next.js app to Vercel

- Open Vercel dashboard → Add New → Project → import your public GitHub repo.
- Framework preset: Next.js. Root directory: repository root, not `backend`.
- Set these environment variables in Vercel Project Settings (production and preview as needed):
  - `API_BASE_URL`: deployed backend origin, e.g. https://YOUR-API-HOST (no trailing /api)
  - `NEXTAUTH_SECRET`: generate a fresh random secret with Node's crypto command
  - `NEXTAUTH_URL`: your actual Vercel production URL (e.g. https://YOUR-PROJECT.vercel.app)
- Deploy, then verify homepage/footer, catalogue, test student/staff login, loan creation, and `/api/health`.
- If Vercel initially assigns a different domain, update NEXTAUTH_URL and redeploy. Update backend CLIENT_ORIGIN if needed. Secrets remain in host settings, never in Git.
- **Submit the real links:** public GitHub repo, live Vercel site, and live `/api/health`. Replace the pending placeholders in the Word submission document; attach live screenshots.

## Notes

The original midterm used `/api/auth/login` with email, protected equipment routes and `/api/lab/booking`. The new `/api/v1` routes adapt that same service to the final exam's username login, public catalogue, pagination metadata, 422 validation and PATCH status requirements. Extra GET `/api/v1/bookings` is staff-only to support the staff screen. The stock rule stays in MongoDB, not the browser.

Local test evidence is not proof of a public deployment. Live URLs can only be recorded after deployment to the student's own accounts.
