# JEE Tracker

A commercial-grade JEE Main & JEE Advanced preparation tracker built with a **Black Claymorphism** design system, persistent **SQLite** backend, **JWT + device-bound** licensing architecture, and **Capacitor Android APK** support.

> Internal brand name (`JEE Tracker`), ₹99 pricing, and device limits are configurable in `config/brand.json` and `.env`.

---

## Architecture

- **Frontend (`frontend/`)**: React 19 + TypeScript + Vite + Lucide Icons + Capacitor 7 (`@capacitor/android`, `app`, `preferences`, `status-bar`, `splash-screen`, `keyboard`, `local-notifications`).
- **Backend (`backend/`)**: Node.js 24 + Express + TypeScript + built-in `node:sqlite` (`DatabaseSync`) with WAL mode, scrypt password hashing, and JWT access/refresh sessions.
- **Data (`data/`)**:
  - `data/syllabus/jee-syllabus.json`: Configurable Physics, Chemistry, and Mathematics `Subject -> Chapter -> Topic -> Subtopic` hierarchy.
  - `data/questions/starter-questions.json`: Starter conceptual & numerical question bank (separate from application code; official year-tagged PYQs can be imported via JSON/CSV).

---

## Localhost Development

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment
Copy `.env.example` to `.env` and update secrets if needed:
```bash
cp .env.example .env
```

### 3. Start Backend + Frontend Dev Servers
```bash
npm run dev
```
- **Frontend (Vite HMR)**: `http://127.0.0.1:5173`
- **Backend API**: `http://127.0.0.1:4000/api/health`

### 4. Run Tests & Production Builds
```bash
npm test
npm run build
```

---

## Database Setup

SQLite initializes and seeds automatically on backend startup at `backend/data/jeetracker.db` (configurable via `DATABASE_PATH` in `.env`). No external database server is required for local or single-node deployments.

---

## PYQ Dataset Import (JSON / CSV)

Official year-tagged JEE Main and JEE Advanced PYQs can be imported in the **PYQ Engine** tab (`Import PYQ Dataset`) or via `POST /api/questions/import` without modifying code.

---

## Commercial Licensing (₹99)

- Entitlements are stored per student account in `purchase_entitlements` and enforced server-side.
- Active devices are tracked in `device_registrations` (default limit: `MAX_DEVICES_PER_ACCOUNT=2`).
- Configure `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `.env` to enable live Razorpay order creation and HMAC-SHA256 payment verification.

---

## Android APK Build Instructions

### Prerequisites
- JDK 17
- Android SDK (configured in `frontend/android/local.properties`)

### Build Debug APK
```bash
npm run android:build:debug
```
Output APK: `frontend/android/app/build/outputs/apk/debug/app-debug.apk`

### Build Signed Release APK
1. Generate a release keystore:
   ```bash
   keytool -genkey -v -keystore release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias jeetracker
   ```
2. Create `frontend/android/keystore.properties`:
   ```properties
   storeFile=../../release.jks
   storePassword=YOUR_STORE_PASSWORD
   keyAlias=jeetracker
   keyPassword=YOUR_KEY_PASSWORD
   ```
3. Sync web assets and build the signed release APK:
   ```bash
   npm run android:sync
   cd frontend/android
   ./gradlew assembleRelease
   ```
Output APK: `frontend/android/app/build/outputs/apk/release/app-release.apk`
