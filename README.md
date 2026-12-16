# ResQGrid frontend

React + TypeScript + Vite client for the [ResQGrid API](https://github.com/arsalaandar/resqgrid-backend).

## Run it

```bash
npm install
cp .env.example .env      # optional: point VITE_PROXY_TARGET at http://localhost:8000
npm run dev               # http://localhost:5173
```

The dev server forwards `/api` to the backend, so the browser only ever talks to one origin and the backend needs **no CORS setup**. The same idea is used when deployed: `vercel.json` and `public/_redirects` (Netlify) proxy `/api/*` to the Render URL.

## Screens

| Who | Screens |
|---|---|
| Citizen | OTP sign-in, report an incident (2 steps: details, then photos), my reports |
| Field official | Staff sign-in, forced password change, incidents assigned to their tehsil (photos, acknowledge, start work, resolve, reopen, notes and history), report an incident with their district and tehsil pre-filled |
| Admin / super admin | All incidents with filters, pagination, photos, status changes and notes; create officials; create admins (super admin only); list, search, deactivate, reactivate and reset the password of accounts they manage |

## Things worth knowing

- **Refresh tokens rotate and reuse is treated as theft**, so `src/lib/client.ts` allows one refresh in flight. Parallel 401s share a single refresh instead of each spending the same token.
- **Tokens live in `sessionStorage`**: they survive a reload but not closing the tab. The backend returns tokens in the response body, so there is no httpOnly cookie option.
- **A report is a DRAFT until 3 to 10 photos are uploaded.** Each photo needs embedded GPS within 100 m of the reported coordinates. A draft can be finished later from My reports.
- **The free Render server sleeps.** If a request takes longer than 4 seconds, a banner explains why.
- **Photos need the bearer token**, and an `<img>` tag can't send one. So `client.ts` fetches each image as a blob and the gallery shows it from a temporary object URL.
- **This version needs the updated backend** (photo list and image routes, `/incidents/{id}/status`, `/notes`, `/updates`, `/admin/accounts`, and the assigned area on staff login). Apply `resqgrid-backend-changes.patch` and run `alembic upgrade head` first.
- The staff login response now carries the assigned district and tehsil, which pre-fill the report form. They stay editable; the backend still rejects a mismatch with a clear message.
