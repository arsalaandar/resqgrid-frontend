# ResQGrid frontend

React + TypeScript web client for the [ResQGrid API](https://github.com/arsalaandar/resqgrid-backend), an emergency incident reporting platform for Jammu & Kashmir.

> **Disclaimer:** ResQGrid is a demonstration project and is not affiliated with any government body. In an emergency, call 112.

**Live:** [resqgrid-frontend-seven.vercel.app](https://resqgrid-frontend-seven.vercel.app) (the API runs on AWS; see the [backend README](https://github.com/arsalaandar/resqgrid-backend#production-deployment-aws)).

## Tech

React 18, TypeScript (strict), Vite 5, React Router 6. Fonts: Archivo and Atkinson Hyperlegible. Hosted on Vercel.

## What it does

| Who | Screens |
|---|---|
| Anyone (no login) | Landing page with official NDMA SACHET alerts for J&K districts, the J&K Traffic Police road advisory (status chips, road table, traffic control unit contacts), emergency numbers (112, 108, 101, 100), privacy page |
| Citizen | OTP sign-in (SMS), report an incident (details, then camera photos, optional voice message), my reports |
| Field official | Staff sign-in, forced password change, incidents assigned to their tehsil (photos, voice message, acknowledge, start work, resolve, reopen, notes and history), a badge, bell and sound when a new report arrives in their area, report an incident with district and tehsil pre-filled |
| Admin / super admin | All incidents with filters and pagination, photos, status changes and notes; create officials; create admins (super admin only); list, search, deactivate, reactivate and reset passwords of accounts they manage |

## Things worth knowing

- **Reports survive a bad connection.** A report is saved on the phone (IndexedDB) before it is sent and sent again automatically when the connection returns. The same `Idempotency-Key` is reused on every retry, so the server never creates a duplicate.
- **Verified photos come only from the in-app camera.** The camera screen shows live GPS accuracy and the distance to the incident, and prints coordinates and time on each photo. The phone sends capture position, accuracy and time with every photo and the backend checks them. A report is a draft until 3 to 10 photos are uploaded. The allowed distance is set by `VITE_MAX_PHOTO_DISTANCE_M` (500 on the live site) and must match the backend's `INCIDENT_PHOTO_MAX_DISTANCE_METERS`.
- **Voice messages and dictation.** People who cannot type can record a voice message, or dictate the description with the browser's speech recognition (English, Hindi or Urdu where the browser supports it). In Chrome the dictated audio is processed by Google's speech service.
- **Refresh tokens rotate and reuse is treated as theft**, so `src/lib/client.ts` allows one refresh in flight. Parallel 401s share a single refresh instead of each spending the same token.
- **Tokens live in `sessionStorage`**: they survive a reload but not closing the tab. The backend returns tokens in the response body, so there is no httpOnly cookie option.
- **Photos and voice need the bearer token**, and `<img>` and `<audio>` tags cannot send one. `client.ts` fetches each file as a blob and shows it from a temporary object URL.
- **Official information is shown as issued.** Alert and road advisory text comes from the backend, which copies it from the NDMA SACHET feed and the Traffic Police PDF (extracted text, no AI summary), with a link to the source.

## Run it locally

```bash
npm install
cp .env.example .env      # optional, see below
npm run dev               # http://localhost:5173 (the port is fixed)
```

The dev server forwards `/api` to the backend, so the browser only talks to one origin and the backend needs **no CORS setup**.

- **With a backend:** set `VITE_PROXY_TARGET` in `.env` to its address, for example `http://localhost:8000` for a local API.
- **Without a backend:** leave `VITE_PROXY_TARGET` unset and the app starts with a built-in mock backend in demo mode, so every screen can be tried without any server.

| Variable | Purpose |
|---|---|
| `VITE_PROXY_TARGET` | Where the dev server forwards `/api`. Unset means the mock demo backend |
| `VITE_MAX_PHOTO_DISTANCE_M` | Maximum distance between a photo and the incident, in metres. Keep equal to the backend setting |

Scripts: `npm run dev`, `npm run build` (type-check with `tsc --noEmit`, then `vite build`), `npm run preview`.

## Deployment (Vercel)

The site is a static Vite build on Vercel. `vercel.json` does two things:

```json
{
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://resqgrid.duckdns.org/api/:path*" },
    { "source": "/((?!api/).*)", "destination": "/index.html" }
  ]
}
```

The first rule proxies API calls to the backend, so production also runs on one origin with no CORS. The second sends every other path to the single-page app. Set `VITE_MAX_PHOTO_DISTANCE_M` in the Vercel project settings (the key must not contain `=`).

## Project layout

```
src/
  components/   RoadAdvisoryPanel, AdvisoryPanel, EmergencyContacts, camera, galleries
  lib/          API client with token refresh, offline queue, helpers
  pages/        Landing, Login, ChangePassword, Report, IncidentLists, Admin
  env.d.ts      Vite environment typings
mock/           Built-in demo backend used when no proxy target is set
vercel.json     Rewrites for API and SPA fallback
```

## Backend

The API, its documentation, configuration and AWS deployment are in [resqgrid-backend](https://github.com/arsalaandar/resqgrid-backend).
