# PolicyBridge AI — 48-Hour Hackathon MVP

PolicyBridge AI connects what a government policy promises with available implementation evidence, highlights possible gaps with traceable sources, and sends findings to a human expert for verification.

> **Disclaimer:** PolicyBridge AI is an analytical support tool, not an official government decision-maker or legal authority.

---

## Current Status: Phase 1 Complete

- React + TypeScript + Vite + Tailwind CSS configured
- Professional Landing Page (`/`) and Common Login UI (`/login`)
- Supabase client configuration prepared (`src/lib/supabase.ts`) without faking a connection
- `.env.example` prepared with strict separation between public `VITE_` keys and server-only secrets

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Lucide Icons
- **Database & Auth (Phase 2–3):** Supabase PostgreSQL + Supabase Auth + Private Storage
- **AI & PDF/CSV Processing (Later Phases):** Server-side only (never in browser code)

---

## Folder Structure

```text
PolicyBridge8hrs/
├── .env.example              # Template for environment variables
├── index.html                # HTML entry point
├── package.json              # Dependencies and npm scripts
├── vite.config.ts            # Vite + React + Tailwind CSS v4 config
└── src/
    ├── App.tsx               # App router (/ and /login)
    ├── index.css             # Tailwind CSS import and navy/saffron/green theme tokens
    ├── main.tsx              # React root mount
    ├── components/
    │   ├── Footer.tsx        # Disclaimer + live Supabase config status badge
    │   └── Navbar.tsx        # Responsive top navigation bar
    ├── lib/
    │   └── supabase.ts       # Safe Supabase client (returns null until .env is configured)
    ├── pages/
    │   ├── LandingPage.tsx   # Public landing page (workflow, roles, responsible AI)
    │   └── LoginPage.tsx     # Common login screen for Admin, Analyst, and Reviewer
    └── types/
        └── database.ts       # TypeScript types matching the MVP database schema
```

---

## Local Setup Instructions

1. **Install dependencies** (already done if you just scaffolded):
   ```bash
   npm install
   ```

2. **Create your local `.env` file** (needed for Phase 2):
   ```bash
   cp .env.example .env
   ```
   Fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from your Supabase project settings.
   - **Never** add `SUPABASE_SERVICE_ROLE_KEY`, database passwords, or AI API keys with a `VITE_` prefix.
   - **Never** commit `.env` to Git.

3. **Run the development server**:
   ```bash
   npm run dev
   ```

4. **Build for production**:
   ```bash
   npm run build
   ```
