# Savat.uz — Unified Social Commerce Marketplace (Uzbekistan)

Full-stack multi-vendor social commerce marketplace built for Uzbekistan (`UZS`, Uzbek / Russian / English) with three integrated interfaces powered by one shared Express + PostgreSQL + Prisma backend:

1. **Customer Panel** (`/`, `/stores`, `/explore`, `/chats`, `/profile`, `/store/:username`)
2. **Seller Panel** (`/seller`, `/seller/products`, `/seller/studio`, `/seller/orders`, `/seller/messages`, `/seller/settings`)
3. **Admin Panel** (`/admin`, `/admin/users`, `/admin/sellers`, `/admin/moderation`, `/admin/orders`, `/admin/reports`, `/admin/settings`, `/admin/logs`)

## Architecture

- `shared/` (`@savat/shared`): Shared TypeScript types, RBAC roles/permissions, Uzbekistan phone validation (`+998`), UZS formatting, and marketplace categories.
- `server/` (`@savat/server`): Node.js, Express, TypeScript, Prisma ORM, PostgreSQL, Zod, JWT + rotating refresh tokens, bcrypt, TOTP 2FA, Socket.IO, and embedded local PostgreSQL (`PGlite`) wire server for zero-install development.
- `client/` (`@savat/client`): React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Lucide React, Axios, Recharts, Socket.IO client, and UZ/RU/EN localization.

## Local Development

1. Copy `.env.example` to `.env` (or use the defaults for local embedded PostgreSQL).
2. Start local PostgreSQL (if you don't have an external Postgres server running):
   ```bash
   npm run db:local
   ```
3. Push the Prisma schema and seed initial roles, categories, admin, stores, and sample customer:
   ```bash
   npm run db:push
   npm run db:seed
   ```
4. Start backend and frontend dev servers:
   ```bash
   npm run dev:server
   npm run dev:client
   ```
   Or run all together via `npm run dev`.

## Seeded Local Accounts

- **Admin**: `admin` / `Admin1234!`
- **Seller (Verified)**: `tashkent_style` / `Seller1234!`
- **Customer**: `aziz_buyer` / `Customer1234!`

## Verification Commands

- `npm run build` — compiles `shared`, `server`, and `client`
- `npm run typecheck` — runs `tsc --noEmit` across all workspaces
- `npm run test:server` — runs PostgreSQL + Prisma + Express Stage 1 integration tests
