# Submission evidence

Use this page in the final walkthrough. Add the public service URL, verified revision and actual review evidence when available.

| Rubric | Evidence and acceptance |
| --- | --- |
| Application (50) | Demonstrate the [original proposal](PROJECT-PROPOSAL.md) with three accounts. Sign up, request a slot with a photo, exchange private photo messages, check the pending/accepted map, complete a visit and find it in history. Try an unrelated account and a failed upload. Compare manual credential review, password recovery and advanced history filtering to the submitted Unit 12 baseline before claiming extra-feature credit. |
| CI/CD (30) | Link a passing PR, a failed job which blocked deployment, and a passing main release in [Actions](https://github.com/MaxP2027/2-your-house/actions). Both application and database/integration jobs must pass. |
| Containers (20) | Follow the [README](../README.md). Record Windows Docker Desktop and Linux runner results, image ID and startup URL. |
| Cloud (25) | Record the public Cloud Run URL, revision, successful two-role walkthrough and a repeat visit after idle in [SCRUM-22](https://2yourhouse.atlassian.net/browse/SCRUM-22). |
| Git (25) | Keep the three development branches and meaningful commits. Link reviewer feedback and its resolution before merging the release PR. |
| Project management (25) | Link each story to its PR and evidence, log actual work time throughout the sprint, record each retrospective at close and document decisions in [Confluence](https://2yourhouse.atlassian.net/wiki/spaces/SD/pages/4390913). |
| Technical documentation (25) | README includes stack, setup, Docker and deployment. This record summarizes AI contributions and the secure design choices. |

## Production setup

1. In the Supabase dashboard create or select the HVAC Connect project. Copy its project URL and publishable key. Apply the repository migrations in timestamp order. Configure Auth site URL and allowed redirects for the production origin. Copy the confirmation and recovery templates from `supabase/templates` into Auth email templates. Configure SMTP and verify real delivery. Enable realtime on messages. The Storage migration creates two private buckets.
2. Sign up at [Mapbox](https://account.mapbox.com/). Create a public token with default public map read scopes, restrict URLs to the hosted site and add your development origin if using the same token locally. Supply `NEXT_PUBLIC_MAPBOX_TOKEN` at build time. Test pending and accepted markers with the technician account.
3. In GCP use project `hvac-app-515123`, region `us-central1`, service `hvac-app`. Follow the [release setup](../README.md#full-release-to-cloud-run). For the initial origin use the service's project-number-based Cloud Run HTTPS URL from Cloud Run. Verify the final public URL and allowed Supabase callbacks agree. Configure public invoker access for the service.
4. In [GitHub Actions settings](https://github.com/MaxP2027/2-your-house/settings/secrets/actions), add the authorized deployer JSON as secret `GCP_SA_KEY`. In the Variables tab add `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `NEXT_PUBLIC_MAPBOX_TOKEN`. Keep the database password and service-role key out of browser settings and source control.
5. Designate the credential reviewer using trusted Supabase admin tooling by setting the reviewer's **app_metadata** field `credential_reviewer` to boolean true. Have the reviewer sign in again. A technician submits their own license and a different reviewer records the decision.
6. Before approving the release, inspect the diff for sensitive data, verify all migrations and settings in a demo environment, and review CI. After merge, record the hosted walkthrough and previous healthy revision for rollback.

## AI assistance and architecture

Codex drafted the Sprint 3 migration and role checks. Storage policies reuse the request and conversation participant rules so a shared image stays private. The credential reviewer flag comes from server-managed app metadata. The migration has an AI attribution comment. The test suite checks an unrelated account's access separately from UI visibility.

Codex updated the Actions workflow and Docker build to pass Mapbox configuration at build time because Next.js embeds public variables in the browser bundle. Automated tests and the public login check exercise different parts of the release. Hosted user journeys and an actual reviewer supply the remaining acceptance evidence.

Codex also implemented the recovery form and private-image picker. Each reports failures in the form, keeping the user's entry available for retry. For staged files left by abandoned forms, review unreferenced objects before any storage cleanup.

