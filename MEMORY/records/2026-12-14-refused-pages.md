# PF-04 refused pages

`usePageSession` captures refused data loads for `AppShell`. Optional data such as dashboard trends and employee names can fail independently. A 402 takes precedence over a concurrent 403. `RefusedState` takes the subscription link from the `settings.subscription` entry in the session menu. Bootstrap exposes permissions without role names.

Direct navigation initially redirected to login when startup and page requests raced to refresh the session. Concurrent requests now share one pending refresh. The gateway and its permission checks are unchanged.

Four component tests cover module details, subscription access, contact guidance and navigation home. A local Chrome run at 360 × 800 used separate PostgreSQL tenants with attendance disabled and enabled without the read permission. On `/attendance/me`, `/attendance/sites` and `/attendance/shifts`, all six checks passed for the HTTP status, Indonesian heading, home link, absence of permission codes and horizontal fit. The browser fixture ran locally outside the regular test suite.
