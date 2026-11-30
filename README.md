# Warehouse Management System

A self-contained web app for an import-and-distribute business in the Philippines (PHP base currency).

## Google Apps Script files
To run the app from a Google Sheet, you only need two files:
- [`sheet/Code.gs`](sheet/Code.gs): paste into **Code.gs** in Extensions → Apps Script
- [`sheet/index.html`](sheet/index.html): add an HTML file named **index** and paste this in

Open each file on GitHub, click **Copy raw file**, and paste it in. Full steps are in [`sheet/SETUP.md`](sheet/SETUP.md),
including how to make a template sheet so a new install is just File → Make a copy, Warehouse → Set up, and Deploy.

## Sign in
- **On a Google Sheet:** the first person to open the web app does a one-time setup with the office key from the sheet's
  **Start here** tab and makes the first Admin account. Passwords are checked by the sheet's program; the app never receives them.
- **On its own (index.html or the desktop app before connecting):** demo accounts exist for trying the app. Each one must
  choose a new password at its first sign-in. Ask the developer for the demo sign-in.

Roles: Admin (everything), Owner (sees everything, changes nothing), Warehouse (items, photos, receiving, stock counts, deliveries),
Sales (sales orders, returns), Accounting (purchase orders, billing, returns, collections, payroll).
People whose password was set by an Admin choose their own at the first sign-in.

## Run it
Open `index.html` in Chrome, Edge or Firefox. No install, no server. Data is saved in that browser (localStorage).
Use Settings → Copy backup / Restore from backup to move data between computers.

## Added in v7 (going live)
- **Passwords checked on Google's side** when the app runs on the Google Sheet, with sign-in sessions, a 5-try lockout,
  and Admin-only user changes. The office key is only used once, for the first-time setup screen.
- **Demo passwords must be changed** at the first sign-in, and new users choose their own password.
- **Start fresh** (Settings, or the Getting started list) removes all demo records and keeps company settings, your account,
  chart of accounts, units, terms, currencies and holidays.
- **Getting started list** on the Admin's dashboard: password, demo data, company and TIN, items, customers, staff accounts,
  time clock PINs, backups and BIR details.
- **Nightly backups** of the Google Sheet (a copy of the spreadsheet and a restorable backup file, last 30 kept) and
  **report tabs** in the spreadsheet (stock, receivables, sales by month), rebuilt every hour.
- **Warehouse menu** in the spreadsheet: Set up, Back up now, Refresh report tabs, Reset admin password.
- **Offline**: a bar shows when changes are waiting; the desktop and installed apps keep them even if closed.
- **Faster saves**: only changed records are written to the sheet and downloaded by other devices.
- **Payroll rates** are editable (Payroll → Rates). The 2026 SSS, PhilHealth and Pag-IBIG rates were checked in
  November 2026 and are unchanged from 2025. Holidays for the next year can be filled in with one click.

## Flow
Purchase order (foreign currency, FX rate, freight/insurance/duty/brokerage → landed cost per unit)
→ Receiving (stock in at landed cost, moving-average cost)
→ Inventory catalog (product cards with pictures, price, discounts, stock, re-order point; PNG/JPG photos per item or in bulk by file name = item code)
→ Inventory report (custom date range: beginning, received, delivered, returns, write-offs, adjustments, ending; qty and value; CSV, copy, print)
→ Sales order (price list + 5 chained discounts, credit-limit check)
→ Delivery (truck, driver, helper, destination; stock out on loading)
→ Sales invoice (VAT 12%, terms → due date)
→ Returns / credit memos (good stock back to shelf, damaged written off)
→ Collections (official receipts applied to invoices) → Receivables aging & statement of account.

Master files mirror the legacy system: Chart of accounts, Customers, Destinations, Employees, Foreign exchange,
Items (Code, Name, Description, ItemType, Packs, Pcs, CostPrice, UnitPrice, CostOfSales, Unit, Disc1–5, ReorderPt,
Active, LockPrice, Non-loc, Comment), Suppliers, Terms, Trucks, Units, Price list.

## Edit the source
Source is in `src/`. Run `sh build.sh` to bundle it into `index.html`.

## Added in v4
- **Warehouses and transfers**: stock is kept per warehouse (Main and Cebu in the demo). Stock transfers (ST-) move goods between them. Catalog, deliveries, receiving and the inventory report can be filtered by warehouse.
- **Lots and expiry**: lot-tracked items record the lot number and expiry date at receiving. Deliveries pick the earliest expiry first (FEFO). The dashboard lists lots expiring within 90 days.
- **Barcodes**: each item has an EAN-13 barcode (printable on the item page). Scan with a phone camera (Chrome on Android), a USB scanner, or by typing the number into search.
- **Supplier payments** (PV-): pay import POs in foreign currency; the difference between the booked and the paid peso rate posts as FX gain or loss.
- **Customer advances**: overpayments and credit memos become credit, applied to the customer's oldest invoices (CA-).
- **Voiding**: unpaid invoices and receipts can be voided with a reason; they stay on file marked VOID.
- **Accounting**: journal entries are made automatically from every document, with a trial balance for any date range.
- **Attendance and payroll**:
  - The time clock opens from the sign-in screen. Each employee taps their name and enters a 4-digit PIN; the demo PIN is 1234.
  - Late, undertime and overtime are worked out from each person's shift.
  - Payroll is semi-monthly. It deducts SSS, PhilHealth, Pag-IBIG and withholding tax using the 2025 tables. Check these against current rates before you use the figures for real pay.
  - Payslips can be printed and the register downloaded.

Everything is still stored in this browser only. Employees can clock in on the device where the app is open (for example a tablet at the warehouse door), not from their own phones. That needs a shared server version.

## Added in v5
- **Import from Excel or CSV**: Settings → Import, or the Import button in Master files. It reads items, customers, suppliers and employees from .xlsx or .csv files, and recognises the old system's column names (Code, Name, Description, ItemType, Packs, Pcs, CostPrice, UnitPrice, CostOfSales, Disc1–5, ReorderPt and so on). It shows a preview first and can remove the demo data. An "Opening qty" column sets the starting stock. Old .xls files must be saved as .xlsx or CSV first.
- **Backups**: the dashboard reminds you when no backup file has been saved for 7 days. Settings has "Save backup file" and "Restore from file". A copy is also kept automatically in this browser for each of the last 14 days, for undoing mistakes.
- **Payroll additions**:
  - Holiday pay: regular holidays at 200% and special days at 130%. Rest-day work is 130%. Unworked regular holidays are paid to daily-paid staff.
  - Night differential of 10% from 10 PM to 6 AM.
  - Paid and unpaid leave, with yearly leave credits (5 days by default).
  - 13th month pay, worked out from the posted payrolls.
  - Employer shares of SSS (with EC), PhilHealth and Pag-IBIG.
  - A monthly remittance report with tax withheld for BIR 1601-C.
  - An editable list of 2026 holidays.

## Added in v6
- **Credit control.** Sales orders show the customer's balance, open orders and credit limit. An order that goes over the limit, or for a customer with overdue invoices, needs approval. Accounting or Admin can approve it when saving. Sales staff can only save it on credit hold until Accounting approves.
- **Pick lists** sorted by bin, showing lot and expiry, from each delivery receipt.
- **Proof of delivery.** When marking a delivery as delivered, capture the customer's signature on screen and a photo of the signed DR.
- **Import bills.** Record the actual freight, insurance, duty, brokerage and import VAT bills on each PO. Actual amounts replace the estimates, and "Close import costs" posts any difference to freight-in. VAT on these bills counts as input VAT.
- **Returns to supplier** (debit memo DM-) from a receiving report. They reduce stock and the amount owed to the supplier.
- **Stock counts** (SC-) with a USB barcode scanner, a phone camera or typing. An optional blind count hides the system quantity. Posting a count adjusts the differences.
- **Sales and profit.** Profit by customer, by item and by sales rep (including collections and overdue balances), and a list of slow-moving and dead stock.
- **BIR-ready.**
  - The invoice shows "SALES INVOICE", business style, branch code, buyer TIN, and VATable, VAT-exempt and zero-rated amounts.
  - It also shows the CAS acknowledgement/PTU number and invoice series, all set in Settings.
  - Reprints are counted and marked REPRINT.
  - Accounting → Books and VAT downloads the sales, cash receipts, cash disbursements, purchase and general journals, the general ledger, and VAT by month.
- **Audit trail** (Setup → Audit trail): every change, sign-in, failed sign-in, print and import, with the user and the time.
- **Owner role**: sees every page, report, account and payroll, and can print and download, but cannot change anything. The demo sign-in is owner / owner123.
- **Shared online version**: a server is ready in `server/`. See `server/DEPLOY.md`.

## Install as an app
- **Windows desktop app**: `downloads/Warehouse-Setup-1.0.0.exe` installs it with a Start menu and desktop shortcut. `downloads/Warehouse-Portable-1.0.0.exe` runs without installing (for a USB stick). The files are not code-signed, so Windows SmartScreen may say "Windows protected your PC": click **More info → Run anyway**. Data in the desktop app is kept on that PC, separate from any browser; move it with Settings → Save backup file / Restore from file, or connect to the shared online data.
- **Phones and browsers (PWA)**: when the app is opened from its web address (https), Chrome/Edge show an **Install app** button in the top bar (Android: menu → Add to home screen; iPhone Safari: Share → Add to Home Screen). It opens in its own window and works offline.
- **Rebuild the installer** after changing `src/`: `sh desktop/build-desktop.sh` (Node.js 20+; easiest on a Windows PC). Building on Linux without Wine needs the uninstaller-extraction tweak noted in that script.
