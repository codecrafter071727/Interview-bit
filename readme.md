todo in future

- start mic as soon as ai finishes question, and also detect gap when no sound submit user's asnwer, also let user manually click finished answering
- let ai take code inputs from user if he wants, user will get a box where he can type his code

## Auth / DB setup

1. Env is in `.env.local` + Prisma `.env` (Supabase URL, anon key, DATABASE_URL, DIRECT_URL, AUTH_SECRET).
2. Tables are pushed via Prisma (`User`, `Account`, `Session`, `VerificationToken`, `Interview`).
3. Google OAuth — create credentials at https://console.cloud.google.com/apis/credentials
   - Application type: Web
   - Authorized redirect URI: `http://localhost:3000/api/auth/callback/google`
   - Paste into `.env.local`:
     ```
     GOOGLE_CLIENT_ID=...
     GOOGLE_CLIENT_SECRET=...
     ```
4. Restart `pnpm dev`, open `/login`.

Scripts: `pnpm db:push` · `pnpm db:studio` · `pnpm db:generate`
