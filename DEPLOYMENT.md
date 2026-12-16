# Deployment Guide — RideFlow Cab Booking Platform

This guide explains how to deploy the **Frontend (Next.js)** to **Vercel**, the **Backend (Express + Socket.IO + Prisma)** to **Render / Railway**, and the **Database (PostgreSQL)** to **Supabase / Neon**.

---

## 1. Database Setup (Supabase or Neon PostgreSQL)

1. Create a new PostgreSQL project on **Supabase** or **Neon**.
2. Copy the connection string (`DATABASE_URL`), e.g.:
   ```env
   DATABASE_URL="postgresql://postgres:<PASSWORD>@db.<PROJECT>.supabase.co:5432/postgres?sslmode=require"
   ```
3. Switch Prisma schema to PostgreSQL before deploying the backend:
   ```bash
   cp backend/prisma/schema.postgres.prisma backend/prisma/schema.prisma
   cd backend
   npx prisma generate
   npx prisma db push
   node prisma/seed.js
   ```

---

## 2. Backend Deployment (Render / Railway / Fly.io)

Deploy the `backend/` folder as a **Node.js Web Service** (note: use a persistent Node host like Render or Railway rather than serverless functions so **Socket.IO WebSockets** stay connected):

- **Root Directory:** `backend`
- **Build Command:** `npm install && npx prisma generate`
- **Start Command:** `npx prisma db push && npm start`
- **Environment Variables:**
  ```env
  PORT=5000
  NODE_ENV=production
  FRONTEND_URL=https://your-app.vercel.app
  DATABASE_URL=postgresql://...
  JWT_SECRET=<generate-64-char-secret>
  JWT_EXPIRES_IN=7d
  STRIPE_SECRET_KEY=sk_live_or_test_...
  STRIPE_WEBHOOK_SECRET=whsec_...
  SMTP_HOST=smtp.resend.com
  SMTP_PORT=587
  SMTP_USER=...
  SMTP_PASS=...
  SMTP_FROM="RideFlow Receipts <receipts@yourdomain.com>"
  ```

### Stripe Webhook Setup
1. In the Stripe Dashboard → **Developers → Webhooks**, add endpoint:
   `https://your-backend-url.onrender.com/api/payments/webhook`
2. Subscribe to `payment_intent.succeeded`.
3. Copy the signing secret into `STRIPE_WEBHOOK_SECRET`.

---

## 3. Frontend Deployment (Vercel)

1. Import the repository into **Vercel**.
2. Set **Root Directory** to `frontend`.
3. Add **Environment Variables**:
   ```env
   NEXT_PUBLIC_API_URL=https://your-backend-url.onrender.com
   NEXT_PUBLIC_SOCKET_URL=https://your-backend-url.onrender.com
   NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...
   ```
4. Click **Deploy**.
5. After Vercel assigns your production URL, update `FRONTEND_URL` in your backend environment variables to match it.

---

## 4. One-Command Docker Deployment (Self-Hosted / VPS)

```bash
docker compose up --build -d
```
Then seed the PostgreSQL database inside the backend container:
```bash
docker compose exec backend node prisma/seed.js
```
