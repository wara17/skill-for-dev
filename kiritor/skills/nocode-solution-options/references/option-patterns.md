# Option patterns: a checklist of shapes

Go through the axes that apply to the requirement. Each axis is a question that often splits one idea into real options. Keep only options that fit the stack and constraints.

## Axes

| Axis | Option A | Option B | Option C |
|---|---|---|---|
| Do it at all | build it | do less / manual / existing tool | turn on a feature that already exists (flag, config) |
| Reuse | extend existing code | new module next to it | replace the old one |
| Build vs buy | write it | open-source library | managed / SaaS service |
| Timing | synchronous in the request | asynchronous (queue, event, outbox) | scheduled batch job |
| Where it runs | client (browser, app) | server (API, Server Action, Route Handler) | edge / CDN / DB (trigger, view) |
| Data | new column | new table | separate store (cache, search index, document DB) |
| Integration | call the other system's API | they call us (webhook) | file / batch exchange |
| Rollout | big bang | feature flag / per tenant | parallel run then switch |
| Generic vs specific | hard-coded for this case | configurable (rules in DB or config) | plugin / strategy per case |

## Common requirement types and their usual options

- **Notify users** (email, SMS, push): call provider directly in the request · outbox + worker · provider's own scheduling/templates · reuse existing notification module.
- **Report / export:** query on demand · precomputed table or materialized view · async export job writing a file · BI tool on a read replica.
- **Search / filter:** SQL `LIKE`/indexes · DB full-text search · search engine (OpenSearch, Meilisearch) · client-side filter for small lists.
- **Import data / file upload:** sync parse in request (small files) · upload then async job · direct-to-storage upload with signed URL + job.
- **Permission / role rule:** check in code · annotation / middleware / policy layer · rules in DB editable by admins · external authz service.
- **Integrate with external system:** direct HTTP client with retry · queue between us and them · scheduled sync · iPaaS / existing ESB.
- **Caching / speed up:** query and index tuning · in-process cache · shared cache (Redis) · precompute.
- **Workflow / status changes:** status column + checks in service · state machine library · workflow engine (Temporal, Camunda).
- **UI form / page (Next.js):** Server Action · Route Handler + client fetch (TanStack Query) · reuse existing form component · server component with search params.
- **Scheduled work:** framework scheduler (`@Scheduled`, cron route) · platform cron (k8s CronJob, Vercel Cron) · queue with delay.

## Signs an option should be dropped

- needs a version or platform the repo cannot use soon
- breaks a written rule or ADR and the gain is small
- needs data or access the team does not have
- only differs from another option by a library name (merge them, note the alternatives)
