# 2 YOUR HOUSE

A web application connecting homeowners with independent HVAC technicians in their city.

**Author:** Maximiliano Perez

**Sprint 4 demo:** Open `/demo/customer` from the homepage. Enter a fictional problem and address, then choose **Use North Park sample pin** or enter a neighborhood and coordinates. The selected job appears on the technician map, rounded to the area until it is accepted. Send the request, switch to the technician view in the same tab, reply and accept the job. Switch back to see the reply and booking status. A technician can also decline a pending request. Each visit has its own conversation. The demo uses session storage and reveals the street address to the technician after acceptance. Close the tab to end the session. Real accounts and messages use the separate Supabase workspace.

**Hosted acceptance:** Track hosted acceptance in [SCRUM-22](https://2yourhouse.atlassian.net/browse/SCRUM-22).

## What works in this increment

- Customer and technician registration, email confirmation, login, and logout.
- Technician profiles, service-city filtering, and dated availability.
- Private appointment requests that reserve a slot until accepted, declined, or cancelled.
- Technician request management and a daily agenda.
- Persistent private text conversations, with Realtime refresh and a five-second polling fallback.
- Approximate job locations before acceptance; exact addresses available to the assigned technician while accepted or completed.

- Private photos on requests and messages, unread indicators and visit history filtered by date and status.
- Manual license submission and designated reviewer approval. Directory cards display the review result.
- Email password recovery with single-use links and a retry path.

A Mapbox public token enables interactive location selection and technician request markers. Without a token, use the agenda and manual coordinates. Live token verification and full hosted acceptance are tracked in [SCRUM-22](https://2yourhouse.atlassian.net/browse/SCRUM-22). See the [Sprint 2 verification report](docs/SPRINT-2-REPORT.md) for historical results and the [original proposal](docs/PROJECT-PROPOSAL.md) for the baseline.

## Start the app

Requires Node.js 22 or newer, npm, and Docker Desktop with its engine running. In PowerShell:

```powershell
cd "C:\Users\maxcp\OneDrive\Desktop\Projects\2-your-house"
npm.cmd ci
npm.cmd run db:start
```

If your existing local stack was started with Storage disabled, stop it using `npx.cmd supabase stop` (the default preserves local data), then run `npm.cmd run db:start` again. For an existing local database, apply new migrations with `npx.cmd supabase migration up --local`. Avoid `db:reset` unless you intend to erase and rebuild disposable local data.

If `.env.local` is not already configured, copy [.env.example](.env.example) to `.env.local` and use values from `npx.cmd supabase status`:

| Variable                               | Purpose                                          |
| -------------------------------------- | ------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`             | Local API URL, normally `http://127.0.0.1:54321` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Local publishable key                            |
| `NEXT_PUBLIC_SITE_URL`                 | `http://127.0.0.1:3000` for this local setup     |
| `NEXT_PUBLIC_MAPBOX_TOKEN`             | Optional public token for interactive maps       |

Keep private environment files out of Git. Never use a Supabase service-role key in a `NEXT_PUBLIC_` variable.

```powershell
npm.cmd run dev
```

Open **http://127.0.0.1:3000** and keep the terminal running. Confirm new accounts through the local email inbox at **http://127.0.0.1:54324**. The local database dashboard is at **http://127.0.0.1:54323**. Use separate browser profiles for a customer and a technician.

## Technology

Next.js App Router, React, TypeScript, CSS/Tailwind, Zod, Supabase Auth/PostgreSQL/Storage/Realtime, and Mapbox GL JS. SQL migrations and row-level security enforce permissions independently of the interface. Dependencies are pinned in `package.json` and `package-lock.json`.

## Checks and production build

```powershell
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run typecheck
npx.cmd playwright install chromium
npm.cmd run test:e2e
npm.cmd run db:test
```

Build before type-checking on a fresh checkout so Next.js generates route types. For real local account/booking tests, configure the ignored `.env.test.local` as described in the [test guide](docs/SPRINT-2.md#validation), then run `npm.cmd run test:e2e:auth`.

GitHub Actions runs application and isolated Supabase tests on every push and PR. A passing push to main starts the release job.

## Structure

- `src/app/`: homepage, account pages, protected dashboard, and API handlers.
- `src/components/marketplace/`: discovery, requests, profile/availability, messages, and map UI.
- `src/lib/`: validation, response types, authentication, and Supabase clients.
- `supabase/migrations/`: account and marketplace schema/policies.
- `supabase/tests/database/`: SQL authorization and booking assertions.
- `tests/`: unit, public browser, and real local account/marketplace checks.
- `docs/`: scope, setup, verification, and deployment preparation.

## Deployment and rollback

### Google Cloud homepage preview

`cloudbuild.yaml` builds the Linux image, pushes it to Artifact Registry, and deploys it to Cloud Run. Run this from the project root after enabling the Cloud Build, Artifact Registry, and Cloud Run APIs and creating the Docker repository `hvac-app` in `us-central1`. The Cloud Build service account needs permission to write to that repository, deploy to Cloud Run, use the Cloud Run runtime identity, and write build logs.

```powershell
gcloud builds submit --project=hvac-app-515123 --region=us-central1 --config=cloudbuild.yaml --substitutions="_DEPLOY_MODE=preview,_SERVICE=hvac-app-preview" .
```

The preview serves the homepage with account operations unavailable. It uses a separate `-preview` service, with Cloud Run's default authenticated access for a new service. `.gcloudignore` and `.dockerignore` limit build inputs to application source and build files.

The [submission evidence checklist](docs/SUBMISSION.md) covers production setup, deployment acceptance and AI contributions.

### Full release to Cloud Run

Configure GitHub repository variables `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`, and `NEXT_PUBLIC_MAPBOX_TOKEN`. Use the production HTTPS origin, hosted publishable key, and domain-restricted public Mapbox token. Store the deployment credential in Actions secret `GCP_SA_KEY`. The workflow targets project `hvac-app-515123`, region `us-central1`.

Enable Cloud Build, Cloud Run, IAM Credentials and Artifact Registry. Provide private bucket `hvac-app-515123-github-build-source` and registry `hvac-app`. The deployer submits builds as the build identity. That identity needs staging object access, registry write, Cloud Run deploy, runtime service account use and log write. Grant public invocation on the production service. Use the Cloud Run origin as the Supabase site URL, configure allowed redirects and SMTP, and apply reviewed migrations before releasing.

Require review and both CI jobs on main. A merge submits cloudbuild.yaml and checks public /login. Record both the new and previous revision. Verify the full house-call journey using demo accounts and repeat after idle. Restore traffic to the previous healthy revision if verification fails. Review database changes separately before rollback.

### Run the container

From the repository root run `docker build -t hvac-connect .` followed by `docker run --rm -p 8080:8080 hvac-connect` for the homepage. Open http://localhost:8080. For full mode export the four public variables above first. Supply each via `--build-arg NAME` to docker build, then via `-e NAME` to docker run. Use the actual browser origin for the site URL and a Supabase origin reachable from both browser and container. Use Linux containers on Windows Docker Desktop or a Linux Docker engine. Ctrl+C stops the container.
