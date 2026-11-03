# Insuraa Lite — Super Admin Panel

The platform owner's panel: clients, their lifecycle and infrastructure, plans, users and Atlas.
Built with **Next.js 15 (App Router)**, **TypeScript** and **Tailwind CSS**.

It talks only to the backend API (`Insuraa-lite-backend`, `/api/v1/platform/*`, Super Admin token).
The backend re-checks every action; hiding a button here is never the security boundary.

## Getting started

Prerequisites: Node.js 18+, the backend running on `http://localhost:5000`, and a Super Admin
account (created with `npm run bootstrap` in the backend).

```bash
npm install
cp .env.local.example .env.local     # NEXT_PUBLIC_API_URL=http://localhost:5000/api
npm run dev                          # http://localhost:3004
```

Anything prefixed `NEXT_PUBLIC_` is visible in the browser, so never put secrets there.
Production build: `npm run build && npm start` (port 3004).

## Pages

| Route | What it is |
| --- | --- |
| `/login`, `/reset-password` | Super Admin sign-in and password reset |
| `/` | Dashboard: clients per lifecycle state (each links to the filtered list) and revenue (MRR) |
| `/tenants` | Clients: search (also from the top bar), filter by lifecycle state, trial days left, policies and AI credits used; add a client (company, owner email, trial days 1–90, counted from when its workspace is ready) |
| `/tenants/[id]` | One client (see below) |
| `/provisioning` | All provisioning jobs |
| `/atlas` | The configured Atlas organization and its project capacity |
| `/plans`, `/users`, `/system`, `/settings` | Plans, platform users, system info, own account |

### Client page (`/tenants/[id]`)

- **Lifecycle card:** state, trial start and end, days left, data kept until, policies and AI
  credits used, and the history of every state change.
- **Actions** (only those the client's state allows): extend trial, activate a plan, suspend or reactivate.
- **Permanent deletion:** only for a `CLEANUP_ELIGIBLE` client (trial over and its 14-day retention
  period passed) that never paid.
  - You confirm by typing the company name.
  - Progress is shown step by step and refreshes every 5 seconds. A deletion that stopped on an error can be retried.
  - The deletion audit trail shows who confirmed it, every step done, failures with their codes, retries and the end.
  - The backend refuses deletion when no background worker is running, and the card says so.
  - Nothing is ever deleted automatically.
- **Infrastructure:** workspace status, Atlas project, cluster, database name and user. Passwords and
  connection strings are never shown.
  - Provisioning jobs can be retried, marked for review or cleaned up.
  - "Provision dedicated database" appears only when the client's state allows it. Otherwise the
    reason is shown (for example: being deleted, trial over).
- **Members and invitations:** activate or deactivate members; resend or revoke invitations.

## Project structure

The look matches the client app (`Insuraa-lite-frontend`): `src/app/globals.css` and
`tailwind.config.ts` are the same design tokens (warm neutrals, teal accent, light and dark), and
the UI components, sidebar and top bar follow the same design. Pages use the full window width.

```
src/
  app/
    login/, reset-password/
    (dashboard)/     dashboard, tenants (+ [id]), provisioning, atlas, plans, users, system, settings
  components/
    layout/          Sidebar, Header, ThemeSwitch (light / dark / system)
    tenants/         LifecycleCard (lifecycle, deletion, audit trail), TenantOperations (infrastructure, jobs, members), CleanupStatus
    ui/              Button, Card, Input, Badge, Modal, ...
  context/AuthContext.tsx   Super Admin session
  lib/api.ts         Axios client (access token in sessionStorage, refresh token in an httpOnly cookie)
  lib/utils.ts       formatting, state labels and colors
  lib/theme.ts, themeBoot.ts  theme choice (saved in this browser, applied before first paint)
  types/index.ts     shared types
```

## Configuration files

| File | Purpose |
| --- | --- |
| `package.json` | Dependencies and scripts (`npm run dev` serves on port 3004) |
| `package-lock.json` | Exact dependency versions (managed by npm) |
| `tsconfig.json` | TypeScript settings, including the `@/*` path alias |
| `.env.local.example` | `NEXT_PUBLIC_API_URL`: the backend base URL including `/api` |
