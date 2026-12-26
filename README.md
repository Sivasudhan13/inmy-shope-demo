# INMY Shopping Platform

Multi-business WhatsApp & Instagram shopping automation SaaS platform powered by a centralized Node.js/Express/MongoDB backend and a React/TypeScript/Tailwind Admin Dashboard.

## Project Structure

```
.
├── backend/            # Express, Mongoose, Socket.IO, JWT Auth, Meta & Razorpay integrations
└── admin-dashboard/    # React, Vite, TypeScript, Tailwind CSS, TanStack Query, Axios
```

## Phase 1 Setup

### 1. Backend
1. Copy `backend/.env.example` to `backend/.env` and update `MONGODB_URI` with your MongoDB Atlas connection string.
2. Install dependencies:
   ```bash
   cd backend
   npm install
   ```
3. (Optional) Seed an initial Super Admin and Demo Business:
   ```bash
   npm run seed
   ```
4. Start the backend:
   ```bash
   npm run dev
   ```
5. Verify health endpoint: `GET http://localhost:5000/api/health`

### 2. Admin Dashboard
1. Install dependencies:
   ```bash
   cd admin-dashboard
   npm install
   ```
2. Start the development server:
   ```bash
   npm run dev
   ```
3. Open `http://localhost:5173` in your browser.
