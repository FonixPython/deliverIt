---
name: "deliverIt Project Guide"
description: "Architecture, stack, and coding conventions for deliverIt"
alwaysApply: true
---

# CONTINUE.md — deliverIt Project Guide

## 1. Project Overview

**deliverIt** is a self-hosted delivery web app for photography/event work, with different modes for different types of client work:

- **Single event delivery**: one shared gallery per event, optional embedded YouTube videos, can appear in a public listing.
- **Multi client shoot** (photo booth use case): each client registers on the spot and receives a unique code (displayed as a QR code); operators can upload images per client and notify them individually via email.

Key characteristics:
- Per-instance branding (logo, name, dark/light variants)
- Per-instance notification lists (email by default)
- User permission levels: **Admin** (server administration, user approval, branding, project visibility, server stats) and **User** (projects, uploads, reviews)
- Project visibility: `public`, `link-only`, `private`
- Dual-resolution image storage: full-res JPEG (85%) for download/direct view, low-res WebP (65%, 2048px long side) for gallery thumbnails
- Planned: studio app sync (user sync, auto project creation, embedded gallery)

### Technologies

| Layer | Technology |
|---|---|
| Frontend | React 19 (with React Compiler via `babel-plugin-react-compiler`), Vite 8 (rolldown-based), TypeScript |
| Backend | Express 5, TypeScript (CommonJS), ts-node/nodemon |
| Database | SQLite via Prisma 7 (`@prisma/adapter-better-sqlite3`), local file `deliverIt.db` |
| Validation | Zod 4 (request body schemas) |
| Auth | Cookie-based sessions (`sessionToken` httpOnly cookie), bcrypt password hashing |
| Linting | oxlint |

### High-Level Architecture

```
frontend/ (React SPA, Vite dev server)
    │  HTTP JSON API (cookie session auth)
    ▼
backend/index.ts (Express app, PORT 3000, CORS open, serves ./public static)
    ├── Middleware/auth.ts          → session lookup + permission levels
    ├── Middleware/requestValidation.ts → Zod body validation
    ├── Controllers/userController.ts   → register/login/logout/edit/delete/password
    ├── Controllers/projectController.ts → projects + sub clients (photo booth)
    └── db.ts (Prisma client)
            ▼
prisma/schema.prisma → SQLite (deliverIt.db)
Image files stored on disk under backend/files/ (FILES_PATH env)
```

## 2. Getting Started

> Note: dependency setup details below are partially inferred — **verify against your actual setup**.

### Prerequisites
- Node.js (modern version; the project uses Vite 8, TypeScript 7 beta, React 19)
- npm
- SQLite (file-based, no server needed)

### Environment
A `.env` file is required at the repo root with at least:
- `DATABASE_URL` — path to the SQLite database (e.g. `file:./deliverIt.db`)
- `PORT` — backend port (defaults to `3000`)
- `SALT_ROUNDS` — bcrypt cost (defaults to `10`)
- `FILES_PATH` — uploads directory (defaults to `files`, relative to `backend/`)

### Installation
```bash
npm install                       # root workspace holds all deps (see quirk below)
npx prisma migrate dev            # apply migrations in prisma/migrations/
```

### Running (inferred — verify)
The backend has no dedicated npm script in the root `package.json`; typical dev commands:
```bash
npx nodemon --exec ts-node -r tsconfig-paths/register backend/index.ts   # backend (dev)
npm run dev                                                            # frontend (Vite, from root scripts)
```
- Frontend dev server: `npm run dev` (Vite)
- Frontend build: `npm run build` (`tsc -b && vite build`)
- Lint: `npm run lint` (oxlint)

### Tests
**No test suite currently exists.** No test runner is configured. (Marked as needing verification if tests were added recently.)

## 3. Project Structure

```
.
├── package.json            # ROOT package.json is named "frontend" and holds ALL deps
│                           # (both backend and frontend). Vite scripts live here. ⚠️
├── tsconfig.json           # Root TS config
├── prisma7.config.ts       # Prisma 7 config (schema path, migrations path, datasource URL)
├── prisma/
│   ├── schema.prisma       # Database schema (User, Session, FileObject, Project, SubClient, Image, ProjectPermissions)
│   └── migrations/         # SQL migrations (prisma migrate)
├── deliverIt.db            # SQLite database file (committed in repo — ⚠️ consider gitignoring)
├── goal.txt                # Product requirements / feature spec (authoritative roadmap input)
├── TODO.md                 # Feature progress checklist
├── backend/
│   ├── index.ts            # Express bootstrap, CORS, cookie parser, static files, LAN IP logging
│   ├── routes.ts           # All API routes with validation + auth middleware
│   ├── db.ts               # Prisma client singleton (better-sqlite3 adapter)
│   ├── Controllers/
│   │   ├── userController.ts      # Register, Login, Logout, EditUser, DeleteUser, ChangePassword, GetCurrentUser
│   │   └── projectController.ts   # Project CRUD, SubClient CRUD/listing, visibility & write-permission checks
│   └── Middleware/
│       ├── auth.ts               # Cookie-session auth → req.user with PermissionLevel ("none" | "user" | "admin")
│       └── requestValidation.ts  # validateBody(schema) Zod middleware
├── frontend/
│   ├── index.html          # SPA entry
│   ├── vite.config.ts      # React plugin + React Compiler (babel preset)
│   ├── src/
│   │   ├── main.tsx        # React root
│   │   └── App.tsx         # Currently still the Vite starter template (frontend not yet built out)
│   └── public/             # favicon.svg, icons.svg
└── .env                    # Local secrets/config (do not commit values publicly)
```

### Key files
- **`goal.txt`** — the product spec. Read it before implementing features; it defines branding, permissions, project types, visibility modes, dual-res image storage, and studio sync.
- **`TODO.md`** — progress tracker. Users and projects/sub-clients backend features are DONE; image upload/transcoding backend work is pending.
- **`prisma/schema.prisma`** — the data model; changes require a migration.

## 4. Development Workflow

### Coding Conventions (observed in codebase)
- **TypeScript everywhere**, strict mode on backend.
- **Controllers export two things per endpoint**: a Zod schema (`XxxBody`) and an async handler (`Xxx`). Schemas are then wired into routes via `validateBody`.
- **Route pattern**: `router.post("/api/<action>", validateBody(<BodySchema>), auth("<level>"), <Handler>)` — all endpoints are currently POST, verb-in-URL style (no RESTful PUT/DELETE verbs).
- **Consistent JSON responses**: every handler returns `{ error: <message>, detail: <message> }` (note: `error` carries a human message even on success), plus optional payload keys (`user`, `subClients`, `code`, etc.).
- **Error handling**: Prisma known-request errors are inspected (`P2002` unique → 409, `P2025` not found → 404); everything else → 500 with a generic message (no internals leaked).
- **Auth data flow**: `auth()` middleware attaches `req.user` (with `permission`, `passwordHash`, etc.); typed as `Request & Record<string, any>` in handlers.
- **Passwords**: bcrypt hash/compare; changing password kills all other sessions.

### Testing approach
None established. If adding tests, consider Vitest (pairs well with Vite) for frontend and Vitest/Jest + supertest for backend endpoints.

### Build & deployment
- Frontend: `npm run build` → static assets (deployment target/`backend/public` serving not yet wired — verify).
- Backend: `backend/tsconfig.json` compiles to `../dist` (CommonJS). No build script defined yet.
- App logs all LAN IPv4 addresses on startup, implying LAN/self-hosted use (photo booth scenario).

### Contribution guidelines
- Follow the controller/schema/middleware pattern above for new endpoints.
- Update `TODO.md` when completing a feature.
- Check `goal.txt` for the intended behavior before deviating.

## 5. Key Concepts

- **Session token**: opaque UUID stored in an httpOnly `sessionToken` cookie; the cookie value is the `Session.id` in the DB. Sessions belong to users; password change invalidates all but the current session.
- **User acceptance**: newly registered users are NOT usable until `accepted = true`. Exception: the very first registered user is auto-accepted (bootstrap admin). Admins can approve/register other admins.
- **PermissionLevel**: `"none" | "user" | "admin"` — derived from `isAdmin` + `accepted`. `auth(level)` enforces a minimum level on routes.
- **SubClient**: a photo-booth client attached to a multi-client project (`isMultiClient`). Its UUID is the "code" clients use (to be shown as QR). Has `done` flag driving delivery/notification workflow.
- **FileObject**: content-addressable file record (`filename`, `mimeType`, `size`, `hash`). Files live on disk (`FILES_PATH`); DB rows are deleted together with disk files when projects/sub clients are deleted.
- **Image**: links a project + optional sub client + optional uploader to **two** FileObjects — full-res (`fileId`) and low-res (`lowresFileId`) — matching the dual-resolution delivery strategy.
- **ProjectPermissions**: per-user, per-project `writePerm` grant. Owner implicitly has write perm; admins bypass all checks.
- **Project visibility**: `public` | `link-only` | `private`. Only admins may change visibility. Private projects require owner/write-perm/admin to view.
- **Cascade behavior**: schema uses `onDelete: Cascade` for most relations (except Image→Uploader which is `SetNull`), so deleting a user/project cleans up related rows.

### Design patterns
- Middleware factory pattern (`auth(level)`, `validateBody(schema)` returning Express middleware).
- Schema-then-handler colocation in controllers.
- Singleton Prisma client shared across the app.

## 6. Common Tasks

### Add a new API endpoint
1. In the relevant controller (`backend/Controllers/*.ts`), define `export const XxxBody = z.object({...})` and `export async function Xxx(req, res)`.
2. Register the route in `backend/routes.ts`:
   ```ts
   router.post("/api/xxx", validateBody(XxxBody), auth("user"), Xxx)
   ```
3. Return `{ error, detail, ...payload }` JSON; handle `P2002`/`P2025` Prisma errors explicitly.

### Change the database schema
1. Edit `prisma/schema.prisma`.
2. Run `npx prisma migrate dev --name <description>` (config comes from `prisma7.config.ts`).
3. Regenerate client if needed: `npx prisma generate`.
4. Migrations are committed under `prisma/migrations/`.

### Add a new frontend page/component
- Components go in `frontend/src/` (React 19 + React Compiler is enabled — no manual `useMemo`/`useCallback` needed).
- The frontend currently has no API client layer yet; when adding one, centralize fetch calls and rely on cookie sessions (`credentials: "include"` for cross-origin dev, or proxy via Vite).

### Implement image upload/transcoding (next up per TODO.md)
- Store bytes under `FILES_PATH` (defaults to `backend/files`), create `FileObject` rows, transcode: full-res JPEG @85% and low-res WebP @65% max 2048px long side.
- Assign to `Image` with both `fileId` and `lowresFileId`.

## 7. Troubleshooting

- **Prisma client errors / "query engine" issues**: run `npx prisma generate`; with Prisma 7 ensure the better-sqlite3 adapter is used (see `backend/db.ts`) and `prisma7.config.ts` datasource matches `DATABASE_URL`.
- **CORS issues in dev**: backend currently sets `Access-Control-Allow-Origin: *` and does **not** allow credentials headers (`Allow-Credentials` is not set) — cookie auth across origins will fail. Fix by proxying `/api` through the Vite dev server or setting the frontend origin explicitly.
- **401 "No session token"**: cookie missing — check cookie options (`httpOnly`, `secure` in production) and that the request actually sends cookies.
- **403 "Not accepted!"**: the user hasn't been approved by an admin yet (first registered user is the exception).
- **Backend won't start / DB locked**: ensure no other process holds `deliverIt.db`; SQLite allows a single writer.
- **TypeScript build errors with `tsc` package in dependencies**: the root `package.json` lists `tsc@2.0.4` as a dependency (the deprecated wrapper package) — likely accidental; prefer using the real `typescript` devDependency and remove the stray `tsc` dep. (Verify before removing.)

### Debugging tips
- Backend logs LAN IPs at startup — use those URLs from a phone/laptop on the same network for photo-booth testing.
- Inspect the DB with `npx prisma studio` or any SQLite client against `deliverIt.db`.
- Zod validation failures return `details: z.treeifyError(...)` — read the tree in the 400 response.

## 8. References

- `goal.txt` — authoritative product spec (branding, permissions, project types, image pipeline, studio sync)
- `TODO.md` — current feature progress
- `frontend/README.md` — Vite starter README
- [Prisma 7 docs](https://www.prisma.io/docs) · [Express 5](https://expressjs.com) · [React 19](https://react.dev) · [Vite](https://vite.dev) · [Zod](https://zod.dev) · [Tailwind (planned)](https://tailwindcss.com)

---
*Generated by Continue. Sections marked "verify" are inferred from code and should be confirmed by the team.*
