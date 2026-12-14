# Workers Builds (optional)

If you deploy with Cloudflare Workers Builds, connect a Worker and set:

| Setting | Value |
|---|---|
| Root directory | repo root (this project) |
| Deploy command (dev) | `npm run deploy` |
| Deploy command (prod) | `npm run deploy:prod` |

## Secrets in Builds

Configure Wrangler secrets in the dashboard or via CLI — never in the repo:

- `SESSION_SECRET`
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`

## Vars

Set in `wrangler.jsonc` (or Builds vars):

- `VYRAL_HOST` — `https://vyral.co.in` (prod) or `https://development.vyral.co.in`
- `APP_ORIGIN` — your Worker public origin (OAuth redirect + webhook base)
- `EMAIL_FROM` — sender for status email (requires Cloudflare Email Sending)

Replace placeholder D1 `database_id` values after `wrangler d1 create`.
