# Risk rubric (Next.js)

Give every finding one level and quote the matching row as its reason. The overall risk is the highest finding.

## 🔴 High — breaks users or is costly to undo

| Area | Condition |
|---|---|
| Routes | A page or route handler removed or moved; a handler method removed; response shape or status changed for an existing caller |
| Shared code | Props/parameters of a component or function changed, or an export removed/renamed, while importers were not updated |
| Boundary / secrets | Secret env or server-only module reachable from client code; server action without auth on data that needs it |
| Auth | Middleware/proxy matcher, session or cookie handling changed |
| Data integrity | Server action or route handler that writes data lost validation, or stopped revalidating so users see stale data after a write |
| Upgrade | Major version of `next`, `react` or a core library |
| No safety net | Changed logic with no test, tests weakened, or coverage gate lowered/bypassed |
| Unknown contract value | The requirement omits a value others depend on (route path, query param, response field, event name) |

## 🟡 Medium — contained, needs care

| Area | Condition |
|---|---|
| Rendering | A page changed between static and dynamic; `revalidate` or fetch cache options changed |
| Client state | TanStack Query keys changed; optimistic updates changed |
| Layout | A layout or provider changed (affects every page below) |
| Env / config | New env var; `next.config` changed |
| Dependencies | Minor upgrade of a core library; new dependency in client code (bundle size) |
| UI | Shared component behaviour or styling changed in many places |
| Tests | Covered, but tests need updating because behaviour changes |

## 🟢 Low — local and covered

| Area | Condition |
|---|---|
| Local change | One component or module, few importers, tests exist |
| Additive | New page, component or export with no change to existing behaviour |
| Text | Copy, labels, comments |

## Size (not effort)

| Size | Changed source files | Routes to test |
|---|---|---|
| S | ≤ 5 | ≤ 3 |
| M | ≤ 20 | ≤ 15 |
| L | more, or a core upgrade / middleware change | split the work or test the whole app |

Never convert size to hours or days.
