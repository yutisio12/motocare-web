# MotoCare

Local-first motorcycle maintenance, service logbook and GPS trip tracker. Static PWA, no backend.

**Version 1.0.0: all five steps are complete.** Dashboard and reminders, GPS trips, service logbook with receipts, XML/ZIP backup and optional Google Drive sync.

## Run

Requires Node.js 22.12 or newer.

```bash
npm install        # also copies the SQLite WASM binary into public/
npm run dev        # development at http://localhost:3000 (no service worker)
npm test
npm run typecheck
npm run build      # static export to out/, then builds the service worker
npm start          # serve out/ at http://localhost:3000 to try offline and install
```

To try it on a phone, deploy `out/` to any HTTPS static host at the domain root. Service workers,
install, GPS and Wake Lock need HTTPS (localhost is the exception).

## Architecture

Layered monolith: Presentation → Application → Domain. Infrastructure implements the interfaces.
`tests/unit/architecture.test.ts` fails if a layer imports something it should not.

| Layer | Location | Responsibility |
|---|---|---|
| Presentation | `src/app`, `src/components`, `src/providers` | Pages, components, loading and error states. No SQL. |
| Application | `src/application` | Use cases and ports for browser capabilities. No React. |
| Domain | `src/domain` | Entities, validation, repository and unit-of-work interfaces. Pure TypeScript. |
| Infrastructure | `src/infrastructure` | SQLite WASM, IndexedDB, repositories, storage APIs. |

`src/infrastructure/container.ts` is the composition root. `DatabaseProvider` is the only
presentation file that imports it.

### Folder structure

```
public/            manifest, icons (WASM is copied here on install)
scripts/           copy-wasm, build-sw
src/app/           routes and the service worker source (sw.ts)
src/components/    ui, layout, dashboard, maintenance, trips, logbook, settings
src/hooks, utils/  React data hooks, formatting and input parsing
src/application/   ports, system, motorcycle, maintenance, trip, service, backup
src/domain/        entities, enums, errors, interfaces, services
src/infrastructure/
  database/        sqlite, indexedDb, sqliteUnitOfWork, singleTabLock, migrations/, repositories/
  storage/         receiptStorage, imageCompression, durability
  gps/             geolocation, wakeLock, draftStore
  backup/          xml (serialize/parse), backupFormat (XML or ZIP), fileDownloader
  google-drive/    googleAuth (Identity Services), googleDriveClient (REST)
tests/             unit, integration, helpers
```

## Reminder rules

- Due distance = last service km + interval; due date = last service date + months (clamped to month end).
- OVERDUE at 0 km or 0 days left. WARNING within the last 10% of the distance or 7 days. The worse one wins.
- A new motorcycle counts from today and its current reading until you enter the real last service.
- Default intervals are in `src/domain/services/defaultMaintenance.ts`; check them against your manual.
- Odometer input takes digits and at most one decimal. Thousands separators are rejected.

## GPS trip tracking

- Fixes are ignored when accuracy is worse than 20 m, when they are under 5 m from the last accepted point, or when they imply more than 360 km/h. Distance uses the Haversine formula between accepted points.
- Stopping saves the trip, adds its distance to the odometer and writes an odometer history entry in one transaction. Reminder status is derived from the odometer, so it is current on the next read.
- Tracking lives in `TripTracker` (application layer), created once at startup, so it continues while you move between screens. A banner shows while tracking.
- Progress is saved to `localStorage` every 15 s and whenever the page is hidden. If the app is killed mid-trip, the Trips screen offers to save the trip up to its last point.
- Maps: Leaflet with OpenStreetMap tiles when online. Offline, or if tiles cannot load, an SVG route outline is shown. Tracking never depends on tiles. The public OSM tile server is meant for light use; use a tile provider for heavy traffic.
- Screen Wake Lock is requested while tracking and re-acquired when the page becomes visible again.
- Deleting a trip does not change the odometer.

## Service logbook and receipts

- Totals are never accepted from the UI. `subtotal = round(quantity × unit price)`, `total parts = Σ subtotals`, `grand total = fee + parts`, all calculated in `domain/services/expense.ts` on every save. The form shows an estimate only.
- Money is whole rupiah. Input accepts `50000`, `50.000` or `50,000` and rejects decimals. Quantity allows two decimals (0.8 litre).
- **Reminder reset:** a part line linked to a component ("Resets: Oli Mesin") resets only that component to the service date and odometer. For labour-only work, add a line with price 0. A component is not reset if its current last service is newer than the record (old or back-dated entries never move a reminder backwards); the app tells you when that happens.
- If the service odometer is higher than the stored odometer, the odometer is raised to it (recorded in history as "service").
- Saving a record, its lines, the resets and the odometer change is one transaction.
- **Receipts:** compressed with Canvas to at most 1080 px wide, JPEG at 75% quality, aspect ratio kept, then stored as a blob in IndexedDB (not in SQLite) and linked by `receipt_key`. IndexedDB and SQLite cannot share a transaction, so the image is written first and removed again if the database save fails; replaced or deleted images are removed after the database commit. Images left behind by a crash are removed at startup.
- Two inputs: "Take photo" (`capture="environment"`) and "Choose image", because `capture` alone can block the photo library on some Android browsers.
- Editing a record re-applies resets for its linked components. Deleting a record does not undo earlier resets, because the previous values are not kept.

## Backup and restore

**What a backup contains:** motorcycles, odometer history, maintenance items, trips with routes, service records and their lines, the active motorcycle, and metadata (`format-version`, `app-version`, `exported-at`, and whether receipts are `included` or `excluded`). Receipt images are never embedded in the XML.

**Two formats, chosen at export:**

| Option | File | Receipt images |
|---|---|---|
| Default | `motocare-backup-YYYY-MM-DD.xml` | Not included. Records keep their `receipt-key`, so the image is found again if it is still on the device. |
| "Include receipt images" | `motocare-backup-YYYY-MM-DD.zip` (`backup.xml` + `receipts/<key>`) | Included. Can be large. |

The XML is built with `XMLSerializer` and read with `DOMParser`. A skeleton:

```xml
<motocare-backup format-version="1" app-version="1.0.0" exported-at="…" receipts="excluded" active-motorcycle-id="…">
  <motorcycles><motorcycle id="…" name="…" plate-number="…" current-odometer="…" created-at="…" updated-at="…"/></motorcycles>
  <odometer-history/> <maintenance-items/> <trips/> <service-records/> <receipt-manifest/>
</motocare-backup>
```

**Reading a file is strict.** Before anything is written the file is validated: well-formed XML, the right root, a supported format version (a newer one is refused), every required attribute, numeric ranges, real calendar dates, unique ids, receipt keys limited to safe characters, and every reference (trip → motorcycle, service line → component) pointing at something in the file. ZIPs are size-checked before unpacking, and only `backup.xml` and declared receipt files are read. Service totals are **recalculated** from the lines, never trusted from a file; the preview says if any differed.

**Restore always shows a preview first** (what the file contains versus what is on the device), then asks how:

- **Merge (default).** Records only in the backup are added. A record in both takes whichever was edited later (`updated-at`); a tie keeps this device's. Trips and odometer entries never change, so they are only added. Records only on this device are kept. Running the same merge twice changes nothing. This device's active motorcycle is kept.
- **Replace everything.** Deletes all data on this device and uses the backup. It needs a second tap, and offers (on by default) to download a copy of the current data first. Receipt images no longer referenced afterwards are deleted.

Either way the database change is **one transaction**: everything is applied or nothing is. Bundled images are written first and removed again if the transaction fails. An image already on the device is never overwritten.

## Google Drive sync (optional)

MotoCare works fully without it. When no client ID is configured the Drive card only explains how to enable it.

**Setup**

1. In [Google Cloud Console](https://console.cloud.google.com/) create a project and enable the **Google Drive API**.
2. Configure the **OAuth consent screen** (the `drive.file` scope is the narrowest Drive scope; check Google's current verification rules for your audience and publishing status).
3. Create an **OAuth client ID → Web application**. Under *Authorized JavaScript origins* add the exact origin you will host on (for example `https://motocare.example.com`, and `http://localhost:3000` for local tests). No redirect URI is needed.
4. Copy `.env.local.example` to `.env.local` and set `NEXT_PUBLIC_GOOGLE_CLIENT_ID=…`, then run `npm run build`. The value is compiled into the static files, so rebuild after changing it. A client ID is public by design; there is no secret.

**How it behaves**

- Uses Google Identity Services' token client and the Drive REST API through `fetch`. No backend, no client secret.
- Scope `https://www.googleapis.com/auth/drive.file`: MotoCare can see only the backup file it created, never the rest of your Drive.
- The access token is kept **in memory only**, never in SQLite, IndexedDB or localStorage. Closing the app signs out, and tokens expire after about an hour; the next action asks you to connect again.
- "Back up to Drive" updates one file (`motocare-backup.xml` or `.zip`) instead of creating duplicates. "Restore latest from Drive" downloads the newest backup and goes through the same preview and Merge/Replace steps as a file.
- Shows connection state and the last Drive backup time. Handles an expired sign-in, a denied permission, a full Drive, rate limiting, being offline and Google outages with a specific message, and never changes local data on failure.

## Deploying

```bash
npm ci
NEXT_PUBLIC_GOOGLE_CLIENT_ID=… npm run build   # omit the variable to turn Drive off
# upload the contents of out/ to any static host
```

- **HTTPS and the domain root are required.** Service workers, installation, GPS and Wake Lock need HTTPS, and the app must be served from `/` (for example `https://motocare.example.com/`, not `https://user.github.io/motocare/`).
- Hosts that work: Netlify, Cloudflare Pages, Vercel (static), Firebase Hosting, an Nginx or Caddy site, or a GitHub Pages **user/organization** site or custom domain.
- Serve `sw.js` and `manifest.json` with `Cache-Control: no-cache` so updates are noticed; hashed files under `_next/static/` can be cached for a year. Serve `.wasm` as `application/wasm` (most hosts already do).
- Updates: after you deploy, users see "A new version is ready. Update" and the new version is applied only when they tap it.
- **Install:** Android Chrome (Install app), desktop Chrome/Edge (install icon), iOS Safari (Share → Add to Home Screen). On iOS, install before entering data, because the installed app and Safari keep separate storage.
- Offline fallback: pages and assets are precached at build time, so everything works offline after the first visit. Map tiles and Google sign-in need a connection.

## Data guarantees

- `UnitOfWork.write` runs in one SQLite transaction and resolves only after the database file is
  committed to IndexedDB. If saving fails, memory is restored to the last saved state.
- Reads and writes are queued, so nothing sees an unsaved change.
- Only one tab may open the database (Web Locks), so tabs cannot overwrite each other.
- A corrupt database, or one from a newer app version, is never overwritten.
- Before a migration, a `pre-migration-vN` copy is stored.
- Foreign keys are re-enabled after every `export()`, which otherwise silently turns them off.

To change the schema, add a file in `database/migrations/` and append it to the list. Never edit a
shipped migration. The schema is in `001_initial.ts`.

## Decisions that differ from, or add to, the brief

| Decision | Reason |
|---|---|
| `@serwist/build` after export instead of `@serwist/next` | Precaches the files the static export actually emits, and works with the default Next build. |
| Tailwind 3.4 | Supports the requested `tailwind.config.ts` directly. |
| TypeScript 5.9 | Conservative choice over the new 7.x compiler. |
| Schema as TypeScript strings, not `schema.sql` | No custom loader needed in Next or Vitest. |
| Money stored as whole rupiah | Avoids floating-point rounding. |
| Odometer stored as REAL | Trips add fractions of a kilometre. |
| `fflate` for ZIP | Small, no dependencies; used only by backup. |
| Backups are XML first, ZIP only on request | Matches the brief: images are never embedded in XML, and the big file is opt-in. |
| `jsdom` as a dev dependency | Runs the real DOMParser/XMLSerializer code paths in unit tests. Not shipped. |
| Deleting a motorcycle cascades | Removes its maintenance, trips, services and history. The UI must confirm. |
| Deleting a maintenance item keeps expense lines | The link is cleared, the cost history stays. |

## Known limitations

- Every write saves the whole database. Fine for this data size; long GPS routes may later
  justify simplifying or compressing coordinates.
- Browsers can delete site data. MotoCare requests persistent storage, but it is not guaranteed.
  Make backups regularly (Settings). Safari may clear data for sites unused for 7 days; adding
  the app to the Home Screen avoids that rule.
- An installed iOS app and Safari can have separate storage. Install before entering data.
- Without the Web Locks API (old browsers) the single-tab protection is off.
- The app must be hosted at the domain root (no sub-path).
- Receipt images are only in a backup if you tick "Include receipt images". HEIC photos that the browser cannot decode are rejected with a message.
- Restore reads the whole file into memory (limit 150 MB). Merge compares `updated-at` timestamps, so two devices with badly wrong clocks can pick the older edit. Deleted records are not tracked: merging a backup can bring back something you deleted since.
- Drive sync is manual (no background or automatic sync) and keeps one file, so each backup overwrites the previous one on Drive. The Google sign-in popup needs a connection and pop-ups allowed.
- Zoom is button-based (100–400%); there is no pinch gesture inside the viewer.
- **GPS in the background:** browsers can pause GPS and timers when the app is hidden or the phone locks, and this cannot be guaranteed away. The UI says so and shows when no fix has arrived for 20 s. Time while paused is not recorded; the distance across the gap is a straight line to the next accepted point.
- Trips are tied to the motorcycle active when they started. Very long routes are stored in full.
- The 20 m accuracy filter can ignore points entirely under poor signal (tunnels, dense buildings).
- Verified in headless Chromium with simulated GPS only; not on real Android or iOS devices, and real map tiles could not be tested in the build sandbox.
- Google sign-in and the Drive API were tested against mocks of Google's script and endpoints, not against a real Google account.
