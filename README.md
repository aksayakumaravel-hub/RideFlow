# RideFlow — Full-Stack Cab Booking & Ride-Hailing Platform

A complete, production-ready Uber-style ride-hailing web application built with **Next.js 15, React 19, Tailwind CSS, Express.js, Socket.IO, Prisma ORM, Stripe, Leaflet.js / OpenStreetMap, and PDFKit**.

---

## Implemented Features (All 13 Use Cases)

1. **User Registration & Authentication (`/login`, `/register`)**
   - Sign up & sign in with email or phone number + password (bcrypt + JWT HTTP-only cookies + bearer token).
   - Social login support (Google & GitHub).
   - Role-based access control for **Riders**, **Drivers**, and **Admins** + 1-click demo accounts.
2. **User Profile & Payment Management (`/profile`)**
   - Update personal info, profile avatar, and Driver vehicle/license details.
   - Add, set default, and remove saved **Card** & **UPI** payment methods.
   - Manage **RideFlow Wallet** balance with instant top-up and **Emergency SOS Contacts**.
3. **Interactive Map & Multi-Stop Ride Booking (`/rider`)**
   - Address search (OpenStreetMap Nominatim + presets + browser GPS) and click-on-map pinning.
   - Add up to 4 intermediate stops before confirming.
   - Real-time road routing via OSRM with distance & duration calculation.
4. **Dynamic Fare Estimation & Vehicle Tiers**
   - 4 tiers: **Moto**, **Cab Go**, **Cab Premier**, **Cab XL**.
   - Demand-based surge multiplier, per-stop fee, and nearest-driver ETA calculation.
5. **Promo Codes & Discounts**
   - Apply promo codes (`WELCOME50`, `SAVE10`, `RIDE20`) before booking with live fare updates.
6. **Driver Dashboard & Real-Time Matching (`/driver`)**
   - Online/Offline availability toggle and live incoming ride queue via Socket.IO.
   - Accept or decline ride requests, verify 4-digit Rider OTP to start ride, and stream live GPS movement along the route.
   - Driver earnings ledger and rider reviews feed.
7. **Real-Time GPS Tracking & Notifications**
   - Live Socket.IO driver marker updates, dynamic ETA, and in-app toast + bell notifications across every ride transition (`REQUESTED` → `ACCEPTED` → `ARRIVING` → `IN_PROGRESS` → `COMPLETED`).
8. **Cancelling a Ride**
   - Cancel before pickup with automatic grace-window / time-based cancellation fee calculation.
9. **Stripe Payment Processing & Email Receipts**
   - Secure checkout via **Card (Stripe)**, **UPI**, **RideFlow Wallet**, or **Cash**.
   - Stripe webhook endpoint (`/api/payments/webhook`), 80/20 driver/platform revenue split, and SMTP email receipt delivery.
10. **Ride History & Downloadable PDF Receipts (`/history`)**
    - Filterable trip history (`ALL`, `COMPLETED`, `CANCELLED`) with fare breakdowns, printable view, and server-generated **PDF receipts**.
11. **Ratings & Reviews**
    - 1–5 star driver rating + feedback modal after completion, updating driver aggregate ratings.
12. **Emergency SOS Feature (`/sos/[id]`)**
    - One-tap SOS button during active rides that logs live coordinates, notifies Admin Safety Desk in real time, and generates a shareable public live tracking URL for emergency contacts.
13. **Customer Support & Admin Console (`/support`, `/admin`)**
    - Riders/Drivers can submit categorized support tickets linked to rides and view responses.
    - Admins monitor KPIs, acknowledge/resolve SOS alerts, reply to support tickets, manage promo codes, and toggle user accounts.

---

## Project Structure

```text
cab_booking/
├── package.json                 # Root scripts (dev, build, test, db:setup)
├── docker-compose.yml           # Full-stack PostgreSQL + API + Web Docker setup
├── DEPLOYMENT.md                # Vercel + Render/Railway + Supabase guide
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma        # SQLite schema for instant local run
│   │   ├── schema.postgres.prisma # Production PostgreSQL/Supabase schema
│   │   └── seed.js              # Seeds demo Rider, Drivers, Admin & Promos
│   ├── src/
│   │   ├── app.js               # Express app, Helmet, CORS, rate limiting, routes
│   │   ├── server.js            # HTTP + Socket.IO server entry
│   │   ├── config/              # Environment & Prisma client
│   │   ├── middleware/          # JWT auth, RBAC, error handling, rate limit
│   │   ├── socket/              # Real-time WebSocket rooms & GPS streaming
│   │   ├── utils/               # Fare engine, JWT, PDFKit receipts, Nodemailer
│   │   └── routes/              # auth, users, rides, driver, payments, reviews, promos, sos, support, admin
│   └── tests/api.test.js        # End-to-end API integration test suite
└── frontend/
    └── src/
        ├── app/                 # Next.js App Router pages (/, /login, /register, /rider, /driver, /history, /profile, /support, /admin, /sos/[id])
        ├── components/          # Navbar, MapView (Leaflet + OSRM), LocationSearch, PaymentModal, RatingModal, StatusBadge
        ├── context/             # AuthContext, SocketContext
        └── lib/                 # Typed API client & TypeScript models
```

---

## Quick Local Setup

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Initialize & Seed Database
```bash
npm run db:setup
```

### 3. Run Backend & Frontend Together
```bash
npm run dev
```
- Frontend: `http://localhost:3000`
- Backend API & WebSockets: `http://localhost:5000`

### 4. Demo Accounts (Password: `Password123!`)
- **Rider:** `rider@rideflow.app`
- **Driver 1 (Cab Go):** `driver@rideflow.app`
- **Driver 2 (Cab Premier):** `driver.premier@rideflow.app`
- **Admin:** `admin@rideflow.app`

### 5. Run Tests & Production Build
```bash
npm test
npm run build
```
