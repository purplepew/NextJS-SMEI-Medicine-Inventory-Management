(2026-07-04)
- Added `POST /api/inventory/transaction` using `google-spreadsheet` with service account auth, row lookup, transaction append, stock update, and JSON error handling.
- Replaced the default home page with a client-side transaction form that uses `useSWRMutation` for optimistic updates and shows the latest inventory snapshot.
- Added `swr` to the app dependencies and updated the app metadata and styling for the inventory UI.
- Added `.env.local` with the required Google Sheets environment variables.
- Added `GET /api/inventory/active` and wired the home page to fetch and render the live active inventory list with `useSWR`, search, and auto-refresh.
- Fixed the inventory sheet lookup to resolve Google Sheets tabs by normalized title, so `Active Inventory`/`Active_Inventory` style naming differences no longer cause 500s.
- Replaced the live active inventory screen with a two-column MUI dashboard layout, sidebar navigation, summary stats, category filters, and an on-hand stock matrix.
- Replaced the remaining hardcoded dashboard data with live SWR-driven inventory rows, derived category filters, and computed summary stats.
- Added a mounted-only render gate to the dashboard so the server and client initial HTML match and hydration warnings are avoided.
