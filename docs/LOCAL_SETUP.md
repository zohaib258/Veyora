# Connected local development

Run these commands from the repository root in PowerShell. Use the repository's Node and pnpm versions, Docker Desktop, and the local root `.env`. Start with `.env.example` for a fresh checkout and generate the IAM keys locally. The connection URLs must resolve to `localhost:5433/veyora_dev`.

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd local:dev
```

`local:dev` checks the local target and development email sink, starts PostgreSQL and Redis, builds the API and workspace dependencies, and starts both applications. The connected web app uses `http://localhost:3000` and the API uses `http://localhost:4000`.

If those ports are already in use, set `VEYORA_WEB_PORT` to a free web port, set both `PORT` and `VEYORA_API_PORT` to the same free API port, and set `CORS_ORIGINS` to the matching web origin before starting the stack.

## Send real email from the local stack

Use a working relay and its verified sender address. For Resend, verify the sending domain and create a sending key. Run the following from the repository root and enter the sender and key at the prompts.

```powershell
pnpm.cmd local:mail --provider resend
```

Use `--provider gmail` with a Gmail address and a working Google App Password. The launcher verifies the relay login before starting the storefront or API. It keeps credentials in the local process environment. It starts an SMTP-enabled storefront on [port 3001](http://localhost:3001/staff/sign-in) and a loopback API on port 4001 by default. Use `--web-port` and `--api-port` if either port is occupied.

In that storefront, sign in as staff with MFA and resend the pending invitation once. Open the new message in the recipient's inbox to confirm delivery. Only open local links on the computer running Veyora. Resending replaces the previous link. Use the hosted storefront for an invitee who needs to accept from another computer.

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

## Set up the first Super Admin in the browser

1. Open [Register](http://localhost:3000/register) or use your existing local account. In your editor, open `apps/api/.dev-mail-sink.jsonl` or the path configured by `DEV_MAIL_SINK_PATH`. Find the newest `email_verification` entry for your email and open the URL in `textBody`. If the URL expires, request another on the [verification page](http://localhost:3000/verify-email).
2. Sign in, go to [Account security](http://localhost:3000/account), select **Set up MFA**, scan the QR code in an authenticator app, and enter its six-digit code. Then sign out.
3. Stop the running local stack with Ctrl+C in its terminal. From the Veyora folder, run these PowerShell commands with the same verified email. The key is copied to your clipboard without printing it.

```powershell
$env:VEYORA_INITIAL_ADMIN_EMAIL = 'your-verified-account@example.test'
$env:VEYORA_INITIAL_ADMIN_SETUP_KEY = (node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))")
Set-Clipboard -Value $env:VEYORA_INITIAL_ADMIN_SETUP_KEY
pnpm.cmd local:dev
```

4. Sign in with your authenticator code. Open [Set up the first Super Admin](http://localhost:3000/account/initial-admin), paste the setup key and select **Assign Super Admin**.
5. Sign in again with MFA. Open **Admin → Staff → Invitations** to add team members and assign their roles.

After setup, stop the local app, clear the clipboard, remove the two environment variables and restart. The audit event permanently closes initial setup, including the operator CLI. The browser flow is enabled only in development with both database URLs set to the approved local target.

```powershell
Set-Clipboard -Value ''
Remove-Item Env:VEYORA_INITIAL_ADMIN_EMAIL, Env:VEYORA_INITIAL_ADMIN_SETUP_KEY
pnpm.cmd local:dev
```

The first local administrator can also be assigned through the operator CLI. The account must already be active, verified and enrolled in MFA.

```powershell
node apps/api/scripts/bootstrap-admin.mjs <verified-account-uuid>
```

The operator command also accepts the verified account email.

```powershell
node apps/api/scripts/bootstrap-admin.mjs --email 'your-verified-account@example.test'
```

After promotion, sign in again with MFA and open `/admin/staff/invitations`. The connected local stack saves staff invitations in `apps/api/.dev-mail-sink.jsonl` or the path set by `DEV_MAIL_SINK_PATH`. Open the newest `staff_invitation` entry for the invitee and use its `payload.url` in a private browser window. The admin invitation detail displays the result of the latest recorded attempt. Resending creates a new link and invalidates the previous one. A new staff member creates a password, signs in and enrolls MFA before using privileged routes. Keep the invite link private while it is valid.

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
