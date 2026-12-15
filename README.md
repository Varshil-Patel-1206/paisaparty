# PaisaParty

**Calm, transparent personal cash-flow tracking and fair group bill splitting — down to the exact paisa.**

- **Live Deployment:** https://paisaparty-gilt.vercel.app

---

## Highlights

- **Strict Personal vs. Shared Separation:** Private personal transactions (`/dashboard`, `/transactions`) and shared Party ledgers (`/parties/[id]`) live in separate tables protected by PostgreSQL Row-Level Security (RLS).
- **Exact Integer Paise Math:** All monetary values are stored and split in integer paise (`100 paise = ₹1`) with deterministic remainder handling and zero floating-point drift.
- **Multi-Payer & Flexible Splits:** Supports single or multiple payers (e.g., ₹1,500 + ₹500 on a ₹2,000 hostel bill split 4 ways) with equal or exact fixed participant shares.
- **Inspectable Balances & Manual Settlements:** Simplified *Who-Owes-Whom* repayment suggestions, per-member math breakdown (`Paid − Assigned Shares + Settlements`), and idempotent self-reported manual settlement records.
- **Role-Based Party Governance:** Owner, Admin, Member, and Viewer roles enforced in both Next.js Server Actions and Supabase RLS policies, plus `@username`-only invitations.
- **AI & Voice Quick-Entry:** Natural-language parsing via Gemini (with deterministic local fallback) and browser voice input that pre-fills editable form fields before saving.
- **Responsive Dark Money-Green UI:** Desktop sidebar navigation, mobile top header + safe-area bottom navigation, skeleton loading states, and dark-luxury currency photography with ambient 3D video backgrounds.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js `16.5.1` (App Router, Turbopack, Cache Components) & React `19.3.1` |
| **Styling & UI** | Tailwind CSS `v4`, `class-variance-authority`, `lucide-react`, `Syne` / `Plus Jakarta Sans` / `JetBrains Mono` |
| **Database & Auth** | Supabase (`@supabase/supabase-js`, `@supabase/ssr`, PostgreSQL RLS, Google OAuth 2.0) |
| **Forms & Validation** | `react-hook-form`, `zod`, `@hookform/resolvers`, `date-fns` |
| **Testing** | Vitest (`vitest run`) |
| **Deployment** | Vercel (`https://paisaparty-gilt.vercel.app`) |

---

## Project Structure

```text
src/
├── app/
│   ├── actions/             # Server Actions (profile, transactions, parties, expenses, settlements)
│   ├── api/                 # Health check, username availability, party lookup, AI entry parser
│   ├── auth/                # Google OAuth callback & sign-out route handlers
│   ├── dashboard/           # Private personal cash-flow overview & category breakdown
│   ├── transactions/        # Searchable, filterable personal transaction ledger
│   ├── parties/             # Parties hub + [id] workspace (overview, expenses, balances, settlements, members)
│   ├── login/               # Google sign-in page
│   ├── onboarding/          # Claim unique @username & profile setup
│   └── settings/            # Profile preferences & account status
├── components/              # UI primitives, forms, filters, layout shells, AI & voice inputs
├── lib/                     # Integer paise math, permission guards, validators, Supabase clients, AI parsers
└── types/                   # Database & domain TypeScript definitions
supabase/
└── migrations/              # Ordered SQL migrations (0001 through 0007)
public/
├── images/                  # Dashboard & auth dark-luxury currency photography
└── videos/                  # Looping ambient 3D hero and dashboard motion backdrops
```

---

## Getting Started (Fresh Clone)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

**Option A — Pull from Vercel (recommended after linking to the deployed project):**

```bash
npx vercel login
npx vercel link
npx vercel env pull .env.local
```

**Option B — Manual `.env.local`:**

Copy `.env.example` to `.env.local` and set:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
NEXT_PUBLIC_APP_URL=http://localhost:3000
GEMINI_API_KEY=your-optional-gemini-api-key
```

> **Note:** Never commit `.env.local`. Keep `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` server-side only.

### 3. Database Setup (New Supabase Project)

Run the SQL scripts in `supabase/migrations/` sequentially inside your Supabase **SQL Editor**:

1. `0001_init_extensions.sql`
2. `0002_profiles.sql`
3. `0003_personal_finance.sql`
4. `0004_parties.sql`
5. `0005_party_expenses.sql`
6. `0006_multi_payer_expenses.sql`
7. `0007_settlements.sql`

Configure **Supabase Authentication -> URL Configuration** with your local and production callback URLs (`http://localhost:3000/**` and `https://your-domain.vercel.app/**`).

---

## Scripts

```bash
npm run dev      # Start local development server (http://localhost:3000)
npm test         # Run Vitest unit tests
npm run lint     # Run ESLint
npm run build    # Create optimized production build
npm run start    # Start production server
```


## To run it on GitHub
git clone https://github.com/Varshil-Patel-1206/paisaparty.git
cd paisaparty
npm install
npx vercel login
npx vercel link
npx vercel env pull .env.local
npm run dev