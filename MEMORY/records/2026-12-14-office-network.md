# P3-18 PostgreSQL office network checks

Seven integration tests exercise `checkOfficeNetwork` through `withTenant()`. The owner creates two random tenants using an existing plan and removes their sites and tenants after the suite. The isolation test requests the configured tenant's ranges from the other tenant's transaction.

Reversing `<<=` to `>>=` made IPv4, IPv6 and IPv4-mapped IPv6 return `matched: false` instead of `true`. The other four tests passed. After restoring `<<=`, `git diff` showed no production change. All 17 office network tests passed, along with the core typecheck and ESLint on the new test.
