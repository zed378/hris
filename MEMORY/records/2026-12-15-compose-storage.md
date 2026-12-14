# P0-15 — Compose upload persistence

`docs/PLAN/20` §6. Web and worker share `hrms-storage` at `/storage`.
`storage-init` sets the root to 1001:1001 and mode 0700 before either starts,
including when the old backup profile created the volume first. Web uses all
three blob stores. Worker removes photos and orphan leave attachments. Document
reminders query metadata only. The backup profile reads the same volume read-only.
On tar failure it reports `storage_failed` and keeps the latest database-only dump
outside the rotation of complete pairs.

Employee documents and both imports accept 10 MiB files. Leave attachments accept
5 MiB. Nginx allows another 1 MiB per request for multipart framing and fields.
The default 2 MiB covers 512 KiB photos. Application limits are unchanged.

## Verification

The Compose config test failed before the fix with `AssertionError: web: expected []
to deep equally contain ObjectContaining{…}` for `hrms-storage:/storage`. It passed
afterward (1/1). It requires the Docker Compose CLI and no running database.

The isolated probe used existing local images and disposable credentials outside
the checkout. Node 22 ran the real core blob store as 1001:1001 with the Compose
mounts, environment and initializer. Three synthetic blobs survived replacement
of web and worker with `up --force-recreate`. The backup service's tar command
listed all three keys. Worker removed the photo and attachment and web confirmed
both were gone. The first nginx probe returned 404 below the limit. Explicit
`proxy_pass` in both nested locations fixed forwarding.

Project `p015-756ea91e-a` on localhost port 56781 passed 17 HTTP checks with
`nginx:stable-bookworm`, the production proxy files and a byte-counting upstream.
Six paths returned 200 one byte below their limits and 413 one byte above.
All five multipart requests at the file limits reached the upstream. Both probe
projects were removed, including networks and volumes. No images were built or pulled.

Web typecheck and ESLint on the test passed. Full verification and shared tracking
updates belong to the coordinator. The probe did not build production images or
run Next, PostgreSQL, Redis, the expiry scheduler, the dump loop or its failure
branch. API uploads and expiry selection still need end-to-end coverage.
