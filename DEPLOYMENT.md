# Ramna Picnic Planner — Deployment & Firebase Spark Plan Setup

## Architecture Overview

1. **Firebase Spark Plan Compatibility (`ramna-477f6`)**:
   - Uses **Firebase Anonymous Authentication** (no names, emails, or phone numbers collected; one response per anonymous device UID).
   - Uses **Firebase Realtime Database** (`firebase/database`) with hardened rules in `database.rules.json`.
   - **Zero Firebase Storage dependencies.** Admins can either **upload photos directly from their phone/computer** in `/sunny` (resized in the browser, validated by magic bytes, and served safely by our Express server at `/api/uploads/<uuid>.<ext>`) or paste external image URLs (`https://...` / `http://...`).
   - Any photo update saves immediately live and syncs to the main site without redeploying. Broken or missing images gracefully fall back to clean emoji or icon placeholders.

2. **Real-Time Backend (`server.ts`)**:
   - Serves the React app (including the `/sunny` admin route) and `/api/*` endpoints on port `3000`.
   - Verifies Firebase Anonymous ID tokens (`RS256` via Google JWKS) for participant submissions, edits, suggestions, and suggestion votes.
   - Verifies the `/sunny` admin password strictly server-side using `SUNNY_ADMIN_PASSWORD` (if configured) or a salted `scrypt` hash created via one-time setup on `/sunny`.
   - Stores records atomically in `data/picnic-v2-db.json` with a serialized write queue and broadcasts every live change instantly over Server-Sent Events (`/api/events`).

## Deploy Realtime Database Rules to `ramna-477f6`

```bash
npm install -g firebase-tools
firebase login
firebase use ramna-477f6
firebase deploy --only database
```

> **Region note:** If your Realtime Database was created outside the default `us-central1` region (for example `asia-southeast1`), add your exact `databaseURL` property to `firebaseConfig` inside `src/lib/firebase.ts`.

## Environment Variables

Configure these in your hosting environment (or Secrets panel):

- `SUNNY_ADMIN_PASSWORD` *(recommended)* — Admin password for `/sunny`. Never put this in frontend code or database documents. If omitted, the first visit to `/sunny` presents a one-time setup form that securely hashes your password on the server.
- `SESSION_SECRET` *(optional)* — Secret string (16+ chars) for signing `/sunny` admin session cookies.
- `APP_URL` *(optional)* — Public base URL where the app is hosted.

## Build & Start

```bash
npm install
npm run build
npm start
```

For local development:

```bash
npm run dev
```

## Quick Verification Checklist

1. Open `/` and confirm breakfast items, interactive lunch plate, ready-made platters, evening snacks, live voting, and suggestions load cleanly.
2. Open `/sunny`, unlock with your server-configured password (or claim it on first launch), and test updating image URLs for a breakfast item, lunch ingredient, combination photo, and platter.
3. Confirm invalid URLs (such as `javascript:` or `data:`) are rejected, and any unreachable image URL displays a clean fallback instead of a broken image icon.
4. Confirm edits reflect live in another browser tab without refreshing or redeploying.
