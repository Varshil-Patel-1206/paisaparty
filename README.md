# PaisaParty

Personal cash-flow ledger and group expense-splitting app built with **Next.js 16 (App Router)**, **Supabase (PostgreSQL + Google OAuth + RLS)**, **Tailwind CSS v4**, and optional **Gemini AI + Voice Quick-Entry**.

- **Production URL:** https://paisaparty-gilt.vercel.app

## Features

- **Private Personal Ledger (`/dashboard`, `/transactions`):** Monthly income/expense summaries, category breakdown, date/category/search filters, archive toggles, and direct visual calendar picker.
- **Shared Parties (`/parties`, `/parties/[id]/*`):** Invite members by `@username`, track shared bills with equal or exact fixed splits, support single or multiple payers, inspect exact paise math per member, simplify Who-Owes-Whom debts, and record idempotent manual settlements.
- **Exact Integer Paise Accounting:** All calculations run in integer paise (`100 paise = ₹1`) to prevent floating-point drift.
- **AI & Voice Quick-Entry:** Natural-language parsing via Gemini (with deterministic local fallback parser) and browser speech-to-text, always previewed before saving.

## Fresh Clone & Local Setup

If you re-clone this repository after cleaning up your local machine:

```bash
npm install
```

### 1. Environment Variables

Option A — Pull directly from your linked Vercel project (recommended, since secrets stay off GitHub):

```bash
npx vercel login
npx vercel link
npx vercel env pull .env.local
```

Option B — Copy `.env.example` to `.env.local` and fill in your Supabase & Gemini keys:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_APP_URL` (`http://localhost:3000` locally, `https://paisaparty-gilt.vercel.app` in production)
- `GEMINI_API_KEY` (optional, enables Gemini smart parsing)

### 2. Database Migrations

Run the SQL files in `supabase/migrations/` in order (`0001_init_extensions.sql` through `0007_settlements.sql`) inside your Supabase SQL Editor if setting up a fresh database.

### 3. Run Locally & Verify

```bash
npm run dev       # http://localhost:3000
npm test          # Vitest unit tests
npm run build     # Production build check
```
