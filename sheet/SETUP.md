# Using a Google Sheet as the warehouse server

A Google spreadsheet keeps the shared data, and every computer and phone reads and saves through it. There is no server to rent and nothing to pay.

There are two ways to set it up:
- **Way A: copy a ready-made sheet (about 5 minutes).** Use this when you already have a template sheet (see "Making the template", below). This is the way to install it for each new client.
- **Way B: paste the two files yourself (about 15 minutes).** Do this once to make your template, or if you have no template yet.

You need two files from this `sheet` folder for Way B: **Code.gs** (the small program that runs on Google's servers) and **index.html** (the whole app, packed so Apps Script can serve it).

---

## Way A. Copy the ready-made sheet

1. Open the template link with **/copy** at the end (for example `https://docs.google.com/spreadsheets/d/…/copy`), signed in with the Google account that should own the data. Click **Make a copy**.
2. Rename the copy if you like, for example **Warehouse Data – ABC Trading**.
3. Reload the copy. After a few seconds a **Warehouse** menu appears next to Help. Click **Warehouse → Set up (run once)**.
4. Google asks for permission. Click **Continue**, choose your account, then **Advanced → Go to Warehouse (unsafe) → Allow**. This warning is normal: the program is your own copy. Click **Warehouse → Set up** again if nothing happened.
5. A box shows the **office key** and the **time clock key**. They are also on the **Start here** tab.
6. Publish it: do **Part 4** below.
7. Open the web app address and do **Part 5** (first-time setup in the app).

## Way B. Paste the two files

### Part 1. Add the program to a spreadsheet

1. Go to **sheets.new** to make a new spreadsheet, signed in with the Google account that should own the data. Name it **Warehouse Data**.
2. Click **Extensions → Apps Script**. A new tab opens with a file called `Code.gs`.
3. Delete everything in `Code.gs`. Open **Code.gs** from this folder in Notepad, press **Ctrl+A**, **Ctrl+C**, go back to Apps Script and press **Ctrl+V**.
4. Click the **+** next to **Files**, choose **HTML**, type the name **index** (all small letters) and press Enter.
5. Delete what is in the new file. Open **index.html** from this folder in Notepad, press **Ctrl+A**, **Ctrl+C**, and paste it in. Most of it is one long block of letters and numbers. That is the app, compressed, and it is normal.
6. Press **Ctrl+S** to save.

(A project made at script.google.com instead also works. Then setup makes the "Warehouse Data" spreadsheet by itself.)

### Part 2. Run setup once

1. In Apps Script, choose **setup** in the drop-down list next to **Run** and **Debug**, then click **Run**. (Or reload the spreadsheet and use **Warehouse → Set up**.)
2. Google asks for permission. Click **Review permissions**, choose your account, then **Advanced → Go to Warehouse (unsafe) → Allow**.
3. Wait for the log to say **Setup done**. It shows the **office key** and the **time clock key**. Both are also on the **Start here** tab of the spreadsheet.

Setup also switches on:
- **Nightly backups** at about 1 AM, into a Drive folder called **Warehouse backups** next to the sheet. The last 30 are kept.
- **Report tabs**, rebuilt every hour: **Report - Stock**, **Report - Receivables** and **Report - Sales by month**. They are plain tables that anyone can read.
- The **Warehouse** menu in the spreadsheet.

---

## Part 4. Publish it as a web app

Google requires this step to be done by hand, once.

1. In the spreadsheet, click **Extensions → Apps Script**. Click the blue **Deploy** button (top right), then **New deployment**.
2. Click the gear icon next to "Select type" and choose **Web app**.
3. Fill in the form:
   - **Description:** Warehouse
   - **Execute as:** **Me**
   - **Who has access:** **Anyone**. This lets phones and computers open it without a Google sign-in. Nobody can see any data without signing in with an account from the app.
4. Click **Deploy**. If Google asks for permission again, allow it.
5. Copy the **Web app URL**. It looks like `https://script.google.com/macros/s/AKfy…/exec`. This is the address everyone uses.

## Part 5. First-time setup in the app

1. Open the **Web app URL**. The app shows **Set up your warehouse**.
2. Paste the **office key** from the **Start here** tab. This is the only time it is needed.
3. Type the company name, your name, a username and a password. You become the first **Admin**.
4. Choose how to start:
   - **An empty system** for your own data (recommended for a real business).
   - **Demo data**, to practise. Later, use **Start fresh** to remove it.
   - **The data already on this device**, when you set it up from a computer that already has your records (desktop app: **Settings → Shared online version**, paste the web app URL, click Connect).
5. Click **Set up and sign in**. The **Getting started** list on the dashboard shows the next steps: company details and TIN, import items and customers, give staff their own accounts, set time clock PINs, and the BIR fields.

**Everyone else:** open the web app URL (or, in the desktop app, **Settings → Shared online version**, paste the URL, **Connect**) and sign in with the account the Admin made for them. People choose their own password the first time they sign in.

**For phones (time clock):** in the app, click **Settings → Shared online version → Time clock link for phones**. Send that link to drivers and staff. It opens a simple page where they tap their name and enter their PIN. Set each employee's PIN in the app first (**Attendance → Set PIN**). New employees have no PIN until you set one.

---

## How it behaves

- **Signing in.** Passwords are checked by Google, inside your sheet's program. The app never receives the stored password codes. After 5 wrong tries, that username waits 5 minutes. Demo passwords and passwords set by an Admin must be changed at the first sign-in.
- **Roles.** The Owner role can see everything and change nothing, and the sheet refuses changes from it. Only an Admin can add users, change roles or reset passwords.
- **Saving.** Changes are sent within about a second. Only the records that changed are written, so saving stays quick as the data grows. Other devices see them within about 15 seconds, and they download only what changed.
- **Two people at the same moment.** Changes to different records are both kept. If two people change the same record at once, the first save wins and the other person gets a message. Two new documents made at the same moment both keep their place; the second gets the next number.
- **No internet.** The app keeps working, and a yellow bar at the top says changes are waiting. They are sent when the connection is back. In the desktop app or the installed app, the changes are also kept if you close the app; they are sent the next time it opens. In a browser tab with the web address, keep the tab open until the bar goes away.
- **Editing the sheet by hand.** You may fix a value in a cell, and every device picks it up. Do not rename tabs or change the first row of a tab. Do not touch the `_meta` and `_big` tabs. The **Report -** tabs are rebuilt every hour, so do not type in them.
- **Photos and signatures** are saved in a Google Drive folder called **Warehouse photos**, next to the sheet.
- **Stock on hand** is always worked out from the stock movements tab (`moves`), so fix stock with a stock count in the app, not in the `items` tab.

## Backups

- Every night the sheet saves two things in the **Warehouse backups** folder: a copy of the spreadsheet (to open and read) and a **warehouse-backup_….json** file (to restore in the app). The last 30 of each are kept.
- **Warehouse → Back up now** in the spreadsheet, or **Settings → Google Sheet backups → Back up now** in the app, makes one at any time.
- **To undo a mistake:** download the newest good **warehouse-backup** file from the folder, then in the app use **Settings → Backups → Restore from file**. Every device then gets the restored data. Passwords are not changed by a restore.
- The copies of the spreadsheet also contain the program. Do not run **Set up** inside a backup copy.

## Forgot the admin password?

In the spreadsheet, click **Warehouse → Reset admin password**. A box shows a temporary password for the first Admin account. Sign in with it, and the app asks for a new one. Only the owner of the spreadsheet can do this.

## Making the template (for Way A)

Do this once, then reuse it for every client:
1. Do **Way B, Part 1 only** in a new spreadsheet named **Warehouse Data (template)**. Do not run setup and do not deploy it, so every copy makes its own keys and backups.
2. Reload the spreadsheet and check that the **Warehouse** menu appears.
3. Click **Share**, set **General access** to **Anyone with the link: Viewer**, and copy the link. Change the end of the link from `/edit…` to `/copy`. That is your template link.
4. Whenever the program is updated, paste the new Code.gs and index.html into the template too.

## Updating the program later

When you get a new **Code.gs** or **index.html**:

1. In the spreadsheet, click **Extensions → Apps Script**. Paste the new file over the old one, and save.
2. Run **setup** once more (or **Warehouse → Set up** in the spreadsheet). It keeps your keys and data, and switches on anything new, such as nightly backups and report tabs.
3. Click **Deploy → Manage deployments**, then the pencil (edit) icon.
4. Under **Version**, choose **New version**, then click **Deploy**.

The web app URL stays the same, so no device needs to be reconnected. People sign in again once.

## Limits to know

- Google allows each web app call up to 6 minutes and a daily amount of use. This is plenty for a small team of up to about 10 people working at once.
- A spreadsheet holds up to 10 million cells. That is many years of records for a business this size.
- Saving through Google is slower than a paid server, about one to three seconds per save. You can keep working while it saves.

## If something goes wrong

- **"That office key is not right"** (first-time setup). Copy the key again from the **Start here** tab. Watch for extra spaces.
- **"Wrong username or password"** Check Caps Lock. An Admin can reset the password in **Settings → Users → Edit → Reset password**. For the Admin account itself, use **Warehouse → Reset admin password**.
- **"Please sign in again"** Your session ended (12 hours, or 30 days with "Keep me signed in"), or an Admin reset your password.
- **"Run setup first"** Do Part 2.
- **"The warehouse spreadsheet was deleted or moved"** Run **setup** again (Part 2).
- **"The address is not the warehouse Google Sheet web app"** The link must end in `/exec`. Copy it again from **Deploy → Manage deployments**.
- **Nightly backups say "Off"** in Settings. Run **Warehouse → Set up** once more.
- **A red box says "The app hit an error"** Send a screenshot of the box. For more detail, press **F12**, click the **Console** tab, and screenshot any red lines.
- **Changes stopped arriving** Check the dot next to your name at the top of the app. Green means up to date, amber means sending, and red means it cannot reach the sheet. Hover over the dot to see why.
