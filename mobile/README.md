# PaisaParty Mobile (React Native / Expo)

Native mobile companion app for **PaisaParty** built with **Expo Router**, **React Native**, **TypeScript**, and **Supabase** (`@supabase/supabase-js` + PKCE Google OAuth).

## Setup & Run

1. Install dependencies:

```bash
cd mobile
npm install
```

2. Configure environment (`mobile/.env`, ignored by Git):

Copy `.env.example` to `.env` and set your public Supabase URL and anon key:

```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```

3. Add Mobile OAuth Redirect URL in Supabase:

In **Supabase Dashboard -> Authentication -> URL Configuration -> Redirect URLs**, add:

- `paisaparty://auth/callback`
- `exp://**` *(optional for Expo Go local testing)*

4. Start Expo:

```bash
npm start
```

Scan the QR code with **Expo Go** on Android/iPhone, or press `a` for Android emulator.
