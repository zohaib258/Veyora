# Connected local development

Run these commands from the repository root in PowerShell. Use the repository's Node and pnpm versions, Docker Desktop, and the local root `.env`. Start with `.env.example` for a fresh checkout and generate the IAM keys locally. The connection URLs must resolve to `localhost:5433/veyora_dev`.

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd local:dev
```

`local:dev` checks the local target and development email sink, starts PostgreSQL and Redis, builds the API and workspace dependencies, and starts both applications. The connected web app uses `http://localhost:3000` and the API uses `http://localhost:4000`.

If those ports are already in use, set `VEYORA_WEB_PORT` to a free web port, set both `PORT` and `VEYORA_API_PORT` to the same free API port, and set `CORS_ORIGINS` to the matching web origin before starting the stack.

For a new empty local database, review and deploy migrations, then run the reference seed once. A populated database already has reference grants and should skip the seed.

```powershell
node scripts/check-local.mjs
docker compose up -d --wait
pnpm.cmd --filter @veyora/database exec prisma migrate deploy
pnpm.cmd --filter @veyora/database exec prisma db seed
pnpm.cmd --filter @veyora/database build
pnpm.cmd catalogue:check
pnpm.cmd catalogue:import
```

For the first local administrator, register a development-only account, verify it through the local email sink and enroll MFA from Account. Pass its UUID to the operator command, then sign in again with TOTP. The audit ledger permanently closes the bootstrap after a successful assignment.

```powershell
node apps/api/scripts/bootstrap-admin.mjs <verified-account-uuid>
```

The operator command also accepts the verified account email.

```powershell
node apps/api/scripts/bootstrap-admin.mjs --email 'your-verified-account@example.test'
```

After promotion, sign in again with MFA and open `/admin/staff/invitations`. The local mail sink contains development invitation links. A new staff member opens the link, creates a password, signs in and enrolls MFA before using privileged routes. Keep the invite link private while it is valid.

To validate the workspace, run `pnpm.cmd lint`, `pnpm.cmd test`, `pnpm.cmd test:integration` and `pnpm.cmd build`. The integration harness uses a disposable database and isolated Redis keys.

## Catalogue browser acceptance

On an existing development database, verify the target and apply pending migrations without re-running the reference seed.

```powershell
node scripts/check-local.mjs
pnpm.cmd --filter @veyora/database exec prisma migrate deploy
pnpm.cmd --filter @veyora/database build
pnpm.cmd catalogue:check
pnpm.cmd catalogue:import
pnpm.cmd local:dev
```

```powershell
Start-Process 'http://localhost:3000/shop/canal-linen-wrap-midi?market=PK&sku=VY-WRP01-OL-M'
Start-Process 'http://localhost:3000/admin/catalogue/products'
```

Switch the dress to Terracotta and check the gallery, selected SKU and size availability. In admin, sign in with an existing MFA-enabled catalogue account, create a draft and use its Media, Attributes and Measurements tabs.
