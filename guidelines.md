# Medicine Inventory Guidelines

## Current Stack
- Next.js App Router.
- MUI is the standard UI component system for new screens and shared controls.
- SWR for all client-side reads and the transaction mutation.
- Google Sheets via `google-spreadsheet` and a Google service account.
- Deployed on Vercel.

## Current App Shape
- `app/page.tsx` is the main UI.
- `app/api/inventory/active/route.ts` serves the live inventory list.
- `app/api/inventory/transaction/route.ts` appends transactions and updates stock.
- `app/lib/googleSheets.ts` holds shared spreadsheet auth and sheet lookup logic.

## Important Live Context
- `Record ID` is not guaranteed to be unique in the sheet data.
- Use a composite React key for inventory rows, not `recordId` alone.
- Sheet titles are matched by normalized name, so `Active Inventory` and `Active_Inventory` both work.
- The active inventory route supports `?search=...`.

## Rules To Follow
- Prefer MUI components, `sx`, and theme overrides for UI work; avoid adding new ad hoc CSS patterns.
- Keep the MUI theme in one shared file and reuse it everywhere.
- Use SWR for reads and optimistic updates; do not add ad hoc fetch logic in components.
- Keep API routes on standard HTTP status codes and JSON responses.
- Do not assume spreadsheet column names or row counts without checking the route code.
- Treat `Transaction Log` as append-only.
- Keep Google credentials in `.env.local` / Vercel env vars only.

## Data Contract
- Active inventory fields: `Record ID`, `Item Name`, `Category`, `Station Location`, `On-Hand Stock`, `Unit of Measure`, `Low Stock Threshold`, `Earliest Expiry Date`.
- Transaction payload: `{ recordId, action, quantity, stationCode, staffPin, remarks }`.
- Transaction response returns the updated item plus the log metadata.

## When Editing
- Prefer the smallest change that matches the current route and sheet behavior.
- If a sheet lookup fails, check normalized sheet titles before changing UI code.
- If a list key collision appears, it is usually a duplicate `Record ID` row, not a React bug.

## Feature Safety Tips
- Keep server-rendered HTML and the first client render identical; avoid `Date`, `Math.random`, locale-dependent formatting, or browser-only values during render.
- If a screen must depend on client-only state, gate the UI until mounted instead of letting SSR and client markup drift.
- Prefer `sx`, theme overrides, and MUI slot props over passing layout props directly to DOM nodes.
- When adding a new MUI input, check the current API first so deprecated props like `InputProps` do not leak warnings.
- For lists and tables, use stable keys from real data; if a field may repeat, compose the key from multiple fields.
- When reading live sheet data, derive stats and filters from the response instead of hardcoding counts or categories.
- Re-run lint and inspect runtime warnings after adding any dashboard or data-fetching feature.

