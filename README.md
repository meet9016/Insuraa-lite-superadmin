# Insuraa-lite-superadmin
## Configuration files

| File | Purpose |
| --- | --- |
| `package.json` | Dependencies and scripts (`npm run dev` serves on port 3004) |
| `package-lock.json` | Exact dependency versions (managed by npm) |
| `tsconfig.json` | TypeScript settings, including the `@/*` path alias |
| `.env.local.example` | `NEXT_PUBLIC_API_URL`: the backend base URL including `/api` (default `http://localhost:5000/api`). Anything prefixed `NEXT_PUBLIC_` is visible in the browser, so never put secrets here |
