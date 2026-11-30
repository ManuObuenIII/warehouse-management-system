# Putting the warehouse system online

> **Easier option (recommended):** use a Google Sheet as the server instead. It is free and needs no hosting account. See `sheet/SETUP.md`. The steps below are only for running your own Node server.

The app works in one browser until this server is running. Once it runs, every computer, tablet and phone that connects shares the same data. Drivers and staff can clock in from their own phones.

## What you need to set up (about 30 minutes)
1. **A GitHub account** (free) at github.com. Create a private repository and upload this whole `wms` folder.
2. **A hosting account** with a persistent disk. Recommended: **Render** (render.com).
   - Use the "Starter" web service with a 1 GB disk. That is about US$7 a month for the service plus US$0.25 a month for the disk, roughly ₱450 a month.
   - The free plan does not work, because it has no disk and loses the data.
   - Railway, Fly.io, or a small VPS (DigitalOcean, Hostinger) also work. Use the Dockerfile there.
3. **Optional:** your own web address, such as warehouse.yourcompany.ph, from any domain seller.

## Render steps
1. In Render, choose **New → Blueprint** and pick your GitHub repository. Render reads `server/render.yaml`.
2. Render creates the service, the disk, and two random keys:
   - `ACCESS_KEY` is the office key, for staff computers.
   - `CLOCK_KEY` is for the time-clock phones only.
3. Open the service's **Environment** tab and copy `ACCESS_KEY`.
4. Open the web address Render gives you, for example `https://warehouse-xxxx.onrender.com`. Sign in, go to **Settings → Shared online version**, paste the office key, and click **Connect**.
   - The first device to connect uploads its data. Do this from the computer that has your real data, after saving a backup file.
5. On every other computer, open the same address, sign in, and connect with the office key.
6. In **Settings → Shared online version → Time clock link for phones**, copy the link and send it to drivers and staff. It only opens the time clock.

## How it behaves
- **Saving.** Changes are sent within a second, and other devices pick them up within about 8 seconds.
- **Two people at the same moment.**
  - When they change different records, both changes are kept.
  - When they change the same record, the first save wins and the other person is told to check their change.
  - When two new documents get the same number, the second one is given the next number.
- **Stock.** Stock on hand is rebuilt from the stock movement log after every merge.
- **Time clock.** Clock-ins use the server's Philippine time, not the phone's clock. They record the phone's location if the employee allows it. Five wrong PINs lock that employee out for 10 minutes.
- **Backups.** The server keeps a copy of the data for each of the last 60 days in `DATA_DIR/backups`. Still download a backup file from Settings every week.
- **Server log.** `DATA_DIR/changes.log` records which device saved what and when, including clock-ins.
- **Photos.** Item photos and delivery signatures and photos are stored on the server too.

## Running it on an office PC instead (no monthly fee)
Install Node.js 18 or newer, then run:
```
cd server
set ACCESS_KEY=choose-a-long-office-key
set CLOCK_KEY=choose-a-clock-key
node server.js
```
On macOS or Linux, use `export` instead of `set`. Other devices on the office Wi-Fi then open `http://<that-pc's-address>:8080`.

Phones outside the office cannot reach it this way. Phone cameras and GPS also need https. So for drivers on the road, use hosting.

## Security notes
- Treat the office key like a password. It gives full access to the data.
- If someone leaves, change the key in the host's settings, then reconnect every device.
- Staff still sign in with their own username and password.
- For BIR's CAS requirements, the server's change log and daily backups add to the app's audit trail. Ask your CAS consultant about any other controls they need.
