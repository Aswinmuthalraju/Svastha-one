# Operations

Draft runbook. Have the breach section checked by a lawyer.

## Deploy
1. A server in an **Indian region** with a persistent disk, behind HTTPS (a reverse proxy that sets `X-Forwarded-*`).
2. Set `NODE_ENV=production`, `BASE_URL`, `PATIENT_PORTAL_URL`, `SESSION_SECRET`, `FILE_KEY`, `WEBHOOK_SECRET`, `SETUP_TOKEN`. The server refuses to start with weak secrets.
3. Clinic App: `docker build -t svastha . && docker run -d -p 3000:3000 -v svastha-data:/data --env-file .env svastha`
4. Standalone Patient Portal (sharing the same `svastha-data:/data` volume): `docker run -d -p 3001:3001 -v svastha-data:/data --env-file .env svastha node patient-portal/server.js`
5. Open the clinic site and run the setup wizard with the setup token. Then remove `SETUP_TOKEN`.
6. Monitor `GET /healthz` on both services. Run **one** Clinic App instance only.

## Backups
- Daily: `npm run backup /path/outside/the/data/disk` (consistent database copy plus encrypted files).
- Copy backups off the server. Keep `FILE_KEY` in a password manager, never with the backups.
- Monthly: restore a backup to a scratch folder and sign in. An untested backup is not a backup.
- Restore: stop the app, put `svastha.db` and `files/` back, delete any `-wal` and `-shm` files, start.

## Suspected data breach
1. **Contain** (first hour): take the app offline or block the source; rotate `SESSION_SECRET` (signs everyone out), provider API keys and staff passwords. Do not rotate `FILE_KEY` without re-encrypting files.
2. **Preserve**: copy the database, files and server logs before changing anything else. The `audit_log` table records who viewed and changed records.
3. **Assess**: which clinics, which patients, what data, how long.
4. **Notify**: tell each affected clinic (they are the data fiduciary) the same day. Under the DPDP Act and its rules, and CERT-In directions, authorities and affected people must be told within fixed time limits, some as short as hours. Confirm the current limits with your lawyer now, and write them here before launch.
5. **Fix and review**: record the cause, the fix and what will detect it next time.

Contacts to fill in: founder on call, lawyer, hosting provider, WhatsApp provider, CERT-In.

## Routine
- Weekly: check failed messages in the log, error output and disk space.
- Monthly: usage against fair-use limits for each clinic; hours spent per clinic (price sheet, Part 8).
