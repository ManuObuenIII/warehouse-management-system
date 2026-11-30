# Using a Google Sheet as the warehouse server

A Google spreadsheet keeps the shared data, and every computer and phone reads and saves through it. There is no server to rent and nothing to pay. It takes about 15 minutes.

You start in Google Apps Script, and the program makes the spreadsheet for you. You need two files from this `sheet` folder:
- **Code.gs**, the small program that runs on Google's servers and keeps your spreadsheet.
- **App.html**, the whole warehouse app. This is optional. Add it if you want the app to open from a web link, with nothing to install.

## Part 1. Add the program to Apps Script

1. Go to **script.google.com** and sign in with the Google account that should own the data.
2. Click **New project**. Click "Untitled project" at the top and rename it, for example **Warehouse**.
3. You'll see a file called `Code.gs` with a few lines in it. Delete everything in that file.
4. Open **Code.gs** from this folder in Notepad and press **Ctrl+A**, then **Ctrl+C**. Go back to Apps Script and press **Ctrl+V**.
5. Click the **Save** icon (the floppy disk), or press **Ctrl+S**.

## Part 2. Run setup once (this makes the spreadsheet)

1. At the top of the Apps Script page, next to **Run** and **Debug**, there is a drop-down list of functions. Choose **setup**.
2. Click **Run**.
3. Google asks for permission. Click **Review permissions**, then choose your account.
4. Google says "Google hasn't verified this app". This is normal, because the program is your own. Click **Advanced**, then **Go to Warehouse (unsafe)**, then **Allow**.
5. Wait for the log at the bottom to say **Setup done**. It also shows:
   - the link to the new spreadsheet,
   - the **office key**, for staff computers,
   - the **time clock key**, for employees' phones. This key can only show names and clock in or out.
6. Open the spreadsheet link. You can also find it in Google Drive as **Warehouse Data**. Its **Start here** tab shows both keys again. A Drive folder called **Warehouse photos** is created too.

Keep both keys private. The tabs for items, customers, sales orders and the rest are added automatically the first time the app connects (Part 5).

Already started from a spreadsheet instead (Extensions → Apps Script inside a Sheet)? That works too. Setup then uses that spreadsheet and doesn't make a new one.

If the spreadsheet is ever deleted, run **setup** again to make a fresh one, then connect the computer that has your data. Your keys stay the same.

## Part 3 (optional). Let the web link open the whole app

Skip this part if everyone will use the desktop app or the downloaded `index.html`.

1. In Apps Script, click the **+** next to **Files** and choose **HTML**.
2. Type the name **App** (exactly, with a capital A) and press Enter.
3. Delete what is in the new file. Open **App.html** from this folder in Notepad, press **Ctrl+A**, **Ctrl+C**, then paste it into the App file. The file is large, so the paste may take a few seconds.
4. Press **Ctrl+S** to save.

## Part 4. Publish it as a web app

1. In Apps Script, click the blue **Deploy** button (top right), then **New deployment**.
2. Click the gear icon next to "Select type" and choose **Web app**.
3. Fill in the form:
   - **Description:** Warehouse
   - **Execute as:** **Me**
   - **Who has access:** **Anyone**. This lets phones and computers reach it without a Google sign-in. Nobody can see your data without the office key.
4. Click **Deploy**. If Google asks for permission again, allow it as in Part 2.
5. Copy the **Web app URL**. It looks like `https://script.google.com/macros/s/AKfy…/exec`. This is your server address.

## Part 5. Connect the app

**First, from the computer that has your real data:**

1. Open the warehouse app. You can use the desktop app, `index.html`, or the web app URL if you did Part 3.
2. Save a backup file first: **Settings → Backups → Save backup file**.
3. Go to **Settings → Shared online version**.
4. Paste the **Web app URL** and the **office key**, then click **Connect**.
   - If you opened the app from the web app URL, it only asks for the office key.
5. The data is uploaded to the sheet. In the sheet, you will see one tab per list: items, customers, sales orders, attendance, and so on.

**Then on every other computer:** open the app, go to **Settings → Shared online version**, and connect with the same URL and key. That computer switches to the shared data.

**For phones (time clock):** in the app, click **Settings → Shared online version → Time clock link for phones**. Send that link to drivers and staff. It opens a simple page where they tap their name and enter their PIN. Set each employee's PIN in the app first.

## How it behaves

- **Saving.** Changes are sent within about a second. Other devices see them within about 15 seconds.
- **Two people at the same moment.** Changes to different records are both kept. If two people change the same record at once, the first save wins and the other person gets a message.
- **No internet.** The app keeps working, and the changes are kept on that device. They are sent when the connection is back.
- **Editing the sheet by hand.** You may fix a value in a cell, and every device picks it up. Do not rename tabs or change the first row of a tab. Do not touch the `_meta` and `_big` tabs. Lists inside a record, such as the lines of an invoice, are kept as text in one cell, so be careful with those.
- **Photos and signatures** are saved in a Google Drive folder called **Warehouse photos**, next to the sheet.
- **Stock on hand** is always worked out from the stock movements tab (`moves`), so fix stock with a stock count in the app, not in the `items` tab.

## Updating the program later

When you get a new **Code.gs** or **App.html**:

1. Paste the new file over the old one in Apps Script, and save.
2. Click **Deploy → Manage deployments**, then the pencil (edit) icon.
3. Under **Version**, choose **New version**, then click **Deploy**.

The web app URL stays the same, so no device needs to be reconnected.

## Limits to know

- Google allows each web app call up to 6 minutes and a daily amount of use. This is plenty for a small team of up to about 10 people working at once.
- A spreadsheet holds up to 10 million cells. That is many years of records for a business this size.
- Saving through Google is slower than a paid server, about one to three seconds per save. You can keep working while it saves.

## If something goes wrong

- **"The office key is wrong."** Copy the key again from the **Start here** tab. Watch for extra spaces.
- **"Run setup first"** Do Part 2.
- **"The warehouse spreadsheet was deleted or moved"** Run **setup** again (Part 2).
- **"The address is not the warehouse Google Sheet web app"** The link must end in `/exec`. Copy it again from **Deploy → Manage deployments**.
- **The web link shows only the top bar and an empty page.** The browser blocked the app from saving data for that link. Update to the newest **App.html** (see "Updating the program later"). After that, open the link with your office key added at the end, like `https://script.google.com/macros/s/…/exec?key=YOUROFFICEKEY`, and bookmark it. The app then connects by itself every time.
- **A red box says "The app hit an error"** Send a screenshot of the box. For more detail, press **F12**, click the **Console** tab, and screenshot any red lines.
- **Changes stopped arriving** Check the dot next to your name at the top of the app. Green means up to date, amber means sending, and red means it cannot reach the sheet. Hover over the dot to see why.
