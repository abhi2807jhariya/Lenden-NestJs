# Lenden Backend API (NestJS + Prisma + PostgreSQL)

Full backend codebase for **Lenden - Mobile App** with complete Database Service logic.

### Setup Instructions
1. Install dependencies:
   ```bash
   npm install
   ```

2. Copy environment file and set your PostgreSQL URL:
   ```bash
   cp .env.example .env
   ```

   The Next.js frontend should use `NEXT_PUBLIC_API_URL=http://localhost:3001` for this backend.

3. Run Prisma Migration & Client Generation:
   ```bash
   npx prisma generate
   npx prisma migrate dev --name init
   ```

4. Run Development Server:
   ```bash
   npm run start:dev
   ```
Server runs locally at the port configured in `.env` (typically `http://localhost:3001`).
In deployment, the server listens on the `PORT` supplied by the platform and binds to `0.0.0.0`.

The frontend runs separately from `F:\Next_Js\Len-Den\len-den-nextjs` with `npm run dev` and uses the API token returned by OTP verification for protected requests. For local testing, the backend returns OTP `1234` in `devOtpHint`.
