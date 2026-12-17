# FIXTRACE — THE CITY THAT NEVER FORGETS

> *"Every issue reported. Every action tracked. Every repair remembered."*

FIXTRACE is an AI-powered civic infrastructure intelligence platform engineered around **Persistent Infrastructure Memory**. It connects citizens, municipal authorities, and civic administrators through AI visual triage, GPS spatial intelligence (MapLibre + OpenStreetMap), duplicate prevention, evidence-gated repair verification, recurring failure detection, and an explainable 0–100 Smart Priority Engine.

---

## Core Capabilities

- **Original Vector Brand Identity**: Custom geometric location pin integrating the letter **F**, telemetry tracking path, and amber beacon (`public/brand/fixtrace-*.svg` and `public/favicon.svg`).
- **Real Authentication & 6-Digit Email OTP Verification**:
  - `scrypt` password hashing, HTTP-only session cookies, single-use hashed 6-digit OTPs with 5-minute expiry, 60-second resend cooldown, attempt limiting, change-email-before-verification, and OTP password recovery.
  - Ready for **Amazon Cognito** and **Amazon SES / SMTP** via `.env` (includes a development-only local mailbox preview when SMTP is unset, strictly disabled in production).
- **Strict Role-Based Access Control (RBAC)**:
  - `CITIZEN`, `AUTHORITY`, and `ADMIN` roles enforced on backend Express middleware.
  - Public signup creates `CITIZEN` accounts only; `AUTHORITY` and `ADMIN` accounts are onboarded through signed single-use Administrator Invitations (`/accept-invite`).
- **AI-Powered Reporting & GPS Location Intelligence**:
  - Upload or capture photos (`capture="environment"`), run multimodal AI image classification (Gemini Vision when `GEMINI_API_KEY` is configured, with a calibrated local CV + NLP fallback that never presents uncertain predictions as confirmed facts).
  - Live **MapLibre GL JS** dark map with GPS detection, OpenStreetMap Nominatim address search & reverse geocoding, draggable pin placement, and ~40m public location privacy fuzzing.
- **Intelligent Duplicate Detection**:
  - Evaluates geographic proximity, perceptual image hash similarity, category match, description Jaccard similarity, and recency before submission.
- **Unique FIXTRACE Issue Memory (`FX-2026-XXXXX`) & 10-Status Lifecycle**:
  - Append-only chronological timeline recording `SUBMITTED`, `UNDER_REVIEW`, `ACCEPTED`, `REJECTED` (mandatory reason), `ASSIGNED`, `IN_PROGRESS`, `RESOLVED`, `VERIFICATION_PENDING`, `VERIFIED`, and `REOPENED`.
- **Evidence-Gated Repair Verification**:
  - Authorities upload after-repair photographs triggering AI before-vs-after visual delta analysis and citizen confirmation or automatic reopening.
- **Recurring Problem Intelligence**:
  - Automatically links returning defects near previously resolved coordinates, calculates repair lifespan, triggers Recurrence Alerts, and maps chronic hotspots (`/recurring`).
- **Explainable Smart Priority Engine (0–100)**:
  - Transparent point breakdown across Public Safety Hazard, Severity, Supporting Citizens, Recurrence History, SLA Aging, and Sensitive Civic Zones.

---

## Quick Start

```bash
npm install
npm run dev
```

- Frontend (Vite): `http://localhost:5173`
- Backend API (Express + SQLite): `http://localhost:4000`
- Production build & run:
  ```bash
  npm run build
  npm start
  ```

---

## Seeded Demonstration Accounts

On first startup, FIXTRACE automatically initializes `./data/fixtrace.db` with 11 realistic civic issues, 3 multi-occurrence recurring hotspots, timelines, repair proofs, notifications, and audit logs:

| Role | Email | Password |
| --- | --- | --- |
| **Citizen** | `ananya.sharma@fixtrace.demo` | `Citizen@2026` |
| **Authority** (Roads & Highways) | `vikram.nair@authority.fixtrace.demo` | `Authority@2026` |
| **Authority** (Stormwater & Drainage) | `priya.iyer@authority.fixtrace.demo` | `Authority@2026` |
| **Admin** | `admin@fixtrace.demo` | `Admin@2026` |

You can also register any new Citizen account via `/signup` and complete the full 6-digit Email OTP verification flow.
# amazon_projectjiya
# amazon_project
