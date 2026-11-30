/**
 * Warehouse Management System: Google Sheet server.
 *
 * Easiest: make a copy of a ready "Warehouse Data" spreadsheet that already has this script, then use its
 * Warehouse menu > Set up. Or open a spreadsheet, Extensions > Apps Script, paste this whole file into Code.gs,
 * add the HTML file "index", save, and run "setup" once. A script made at script.google.com works too:
 * setup then makes the "Warehouse Data" spreadsheet by itself.
 * Then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone). Full steps are in SETUP.md.
 *
 * What it does:
 *  - Every list in the app (items, customers, sales orders, attendance, ...) gets its own tab in this spreadsheet,
 *    one row per record. Lists inside a record (like the lines of an invoice) are kept as text in one cell.
 *  - Photos and signatures are saved as files in a Drive folder called "Warehouse photos".
 *  - Everyone signs in with their own username and password, checked here. The office key is only used once,
 *    for the first-time setup. Phones for the time clock use a separate clock key, which can only see
 *    employee names and clock in or out.
 *  - Every night it saves a copy of the spreadsheet and a backup file in the Drive folder "Warehouse backups",
 *    and every hour it rebuilds the easy-to-read "Report -" tabs.
 *  - Add an HTML file named "index" with the index.html from the sheet folder, and the web app address opens the full app.
 *
 * Public functions: doGet, doPost, api, clockRoster, clockPunch (used by the app), setup, onOpen, backupNow,
 * refreshReports, resetAdminPassword (Warehouse menu), onSheetEdit, nightlyBackup, hourlyReports (timers).
 * Every other function ends in "_" so the web page cannot call it. None of the public ones returns data.
 */

var TZ = 'Asia/Manila';
var META = '_meta', BIG = '_big', START = 'Start here';
var CELL_MAX = 45000; // Google Sheets allows 50,000 characters in a cell
var PHOTO_FOLDER = 'Warehouse photos';
var SHEET_NAME = 'Warehouse Data'; // name of the spreadsheet setup makes when this script is not inside one

// ---------------------------------------------------------------- setup

/** Run this once (Warehouse menu > Set up, or choose "setup" in the Apps Script editor and click Run).
 *  It is safe to run again: it never changes existing keys or data. */
function setup() {
  var p = PropertiesService.getScriptProperties();
  if (!p.getProperty('OFFICE_KEY')) p.setProperty('OFFICE_KEY', randomKey_(20));
  if (!p.getProperty('CLOCK_KEY')) p.setProperty('CLOCK_KEY', randomKey_(12));
  if (!p.getProperty('VERSION')) p.setProperty('VERSION', '0');
  var ss = null, made = false, bound = false;
  try { bound = !!SpreadsheetApp.getActiveSpreadsheet(); } catch (e) { }
  try { ss = book_(); } catch (e) { }
  if (!ss) { ss = SpreadsheetApp.create(SHEET_NAME); made = true; CacheService.getScriptCache().remove('ver'); } // standalone script: make the spreadsheet
  p.setProperty('SHEET_ID', ss.getId());
  var trig = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
  // a hand edit in the spreadsheet tells every device to reload
  if (trig.indexOf('onSheetEdit') < 0) ScriptApp.newTrigger('onSheetEdit').forSpreadsheet(ss).onEdit().create();
  // a copy of the spreadsheet every night, and the report tabs every hour
  if (trig.indexOf('nightlyBackup') < 0) ScriptApp.newTrigger('nightlyBackup').timeBased().everyDays(1).atHour(1).inTimezone(TZ).create();
  if (trig.indexOf('hourlyReports') < 0) ScriptApp.newTrigger('hourlyReports').timeBased().everyHours(1).create();
  // the Warehouse menu in the spreadsheet (a script inside the sheet gets it from onOpen by itself)
  if (!bound && trig.indexOf('onOpen') < 0) ScriptApp.newTrigger('onOpen').forSpreadsheet(ss).onOpen().create();
  photoFolder_(); backupFolder_();
  var s = ss.getSheetByName(START) || ss.insertSheet(START, 0);
  s.clear();
  s.getRange(1, 1, 12, 2).setValues([
    ['Warehouse Management System', ''],
    ['', ''],
    ['Office key (first-time setup only)', p.getProperty('OFFICE_KEY')],
    ['Time clock key (phones only)', p.getProperty('CLOCK_KEY')],
    ['', ''],
    ['Keep these keys private. The office key is asked for once, when the app is set up for the first time. After that, everyone signs in with their own username and password.', ''],
    ['Each tab after the report tabs is a list from the app, one row per record. Read them freely,', ''],
    ['but do not rename tabs or the first row, and do not touch the _meta and _big tabs. The "Report -" tabs are easier to read.', ''],
    ['Data version (goes up with every save):', Number(p.getProperty('VERSION'))],
    ['Backups:', 'Every night at 1 AM, in the Drive folder "' + BACKUP_FOLDER + '" (last ' + BACKUP_KEEP + ' kept)'],
    ['Web app address:', (function () { try { return ScriptApp.getService().getUrl() || 'Not deployed yet: Deploy > New deployment > Web app'; } catch (e) { return 'Not deployed yet'; } })()],
    ['Forgot the admin password?', 'Warehouse menu > Reset admin password']
  ]);
  s.getRange('A1').setFontWeight('bold').setFontSize(14);
  s.getRange('B3:B4').setFontFamily('Roboto Mono').setFontWeight('bold').setNumberFormat('@');
  s.setColumnWidth(1, 330); s.setColumnWidth(2, 420);
  var first = ss.getSheetByName('Sheet1'); if (first && ss.getSheets().length > 1 && first.getLastRow() === 0) ss.deleteSheet(first);
  try { refreshReports_(); } catch (e) { }
  Logger.log('Setup done.' + (made ? ' A new spreadsheet was made.' : ''));
  Logger.log('Spreadsheet: ' + ss.getUrl());
  Logger.log('Office key: ' + p.getProperty('OFFICE_KEY') + '   Clock key: ' + p.getProperty('CLOCK_KEY'));
  alert_('Setup done.\n\nOffice key (asked once, at first-time setup in the app): ' + p.getProperty('OFFICE_KEY') +
    '\nTime clock key: ' + p.getProperty('CLOCK_KEY') + '\n\nNext: Extensions > Apps Script > Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone). Both keys are also on the "Start here" tab.');
}

/** The Warehouse menu in the spreadsheet. */
function onOpen() {
  try {
    SpreadsheetApp.getUi().createMenu('Warehouse')
      .addItem('Set up (run once)', 'setup')
      .addItem('Back up now', 'backupNow')
      .addItem('Refresh report tabs', 'refreshReports')
      .addSeparator()
      .addItem('Reset admin password', 'resetAdminPassword')
      .addToUi();
  } catch (e) { }
}
function alert_(msg) { Logger.log(msg); try { SpreadsheetApp.getUi().alert(msg); } catch (e) { } }
// true when the owner runs this from the editor or the menu, not when a web page calls it
function ownerHere_() { try { var a = Session.getActiveUser().getEmail(), e = Session.getEffectiveUser().getEmail(); return !!a && a === e; } catch (x) { return false; } }

/** Forgot the password? Run this from the Warehouse menu. It gives the first Admin a temporary password. */
function resetAdminPassword() {
  if (!ownerHere_()) throw new Error('Run this from the Warehouse menu in the spreadsheet, or from the Apps Script editor, while signed in as the owner.');
  var lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    var d = state_(), admins = ((d && d.users) || []).filter(function (u) { return u.role === 'Admin'; });
    var u = admins.filter(function (x) { return x.active !== false; })[0] || admins[0];
    if (!u) { alert_('There is no Admin account yet. Open the app to do the first-time setup.'); return; }
    var abc = 'abcdefghjkmnpqrstuvwxyz23456789', pw = ''; for (var i = 0; i < 10; i++) pw += abc.charAt(Math.floor(Math.random() * abc.length));
    var rec = {}; for (var k in u) rec[k] = u[k];
    rec.salt = newToken_().slice(0, 16); rec.hash = hashPw_(pw, rec.salt); rec.demo = false; rec.mustChange = true; rec.active = true;
    commit_(d, {}, { users: { up: [rec], rm: [] } }, true);
    cleanSessions_(u.username);
    CacheService.getScriptCache().remove('lf_' + String(u.username).toLowerCase());
    alert_('Sign in as "' + u.username + '" with this temporary password:\n\n' + pw + '\n\nThe app will then ask you to choose a new one.');
  } finally { lock.releaseLock(); }
}

/** Runs on every hand edit of the spreadsheet (installed by setup). */
function onSheetEdit(e) {
  var name = e && e.range ? e.range.getSheet().getName() : '';
  if (name === START || name.indexOf(REPORT) === 0) return;
  bump_(); CacheService.getScriptCache().remove('ver');
}

// ---------------------------------------------------------------- nightly backups

var BACKUP_FOLDER = 'Warehouse backups', BACKUP_KEEP = 30;
function backupFolder_() {
  var id = prop_('BACKUP_FOLDER');
  if (id) { try { var f0 = DriveApp.getFolderById(id); if (!f0.isTrashed()) return f0; } catch (e) { } }
  var f = DriveApp.createFolder(BACKUP_FOLDER);
  try { var parents = DriveApp.getFileById(book_().getId()).getParents(); if (parents.hasNext()) f.moveTo(parents.next()); } catch (e) { }
  PropertiesService.getScriptProperties().setProperty('BACKUP_FOLDER', f.getId());
  return f;
}
/** Installed by setup: runs every night at about 1 AM. */
function nightlyBackup() { backup_(false); try { refreshReports_(); } catch (e) { } }
/** Warehouse menu > Back up now. */
function backupNow() { backup_(true); alert_('Backup saved in the "' + BACKUP_FOLDER + '" folder in your Google Drive.'); }
function backup_(force) {
  var p = PropertiesService.getScriptProperties(), last = Number(p.getProperty('LAST_BACKUP_AT') || 0);
  if (Date.now() - last < (force ? 60000 : 6 * 3600000)) return; // already done just now
  var ss = book_(); if (!ss) return;
  var folder = backupFolder_(), stamp = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HHmm');
  // 1. a copy of the whole spreadsheet, to open and read
  DriveApp.getFileById(ss.getId()).makeCopy('Warehouse Data backup ' + stamp, folder);
  // 2. the same data as a backup file the app can restore (Settings > Backups > Restore from file)
  var d = readAll_(); if (d) folder.createFile('warehouse-backup_' + stamp.replace(' ', '_') + '.json', JSON.stringify(d), MimeType.PLAIN_TEXT);
  p.setProperties({ LAST_BACKUP_AT: String(Date.now()), LAST_BACKUP: stamp });
  prune_(folder, 'Warehouse Data backup ');
  prune_(folder, 'warehouse-backup_');
}
function prune_(folder, prefix) {
  var it = folder.getFiles(), list = [];
  while (it.hasNext()) { var f = it.next(); if (f.getName().indexOf(prefix) === 0) list.push(f); }
  list.sort(function (a, b) { return b.getName() < a.getName() ? -1 : b.getName() > a.getName() ? 1 : 0; });
  list.slice(BACKUP_KEEP).forEach(function (f) { f.setTrashed(true); });
}
function backupInfo_() {
  var on = false; try { on = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'nightlyBackup'; }); } catch (e) { }
  var url = ''; try { url = backupFolder_().getUrl(); } catch (e) { }
  return { last: prop_('LAST_BACKUP') || '', on: on, folder: url, keep: BACKUP_KEEP, sheet: (function () { try { return book_().getUrl(); } catch (e) { return ''; } })() };
}

// ---------------------------------------------------------------- report tabs (plain tables for people to read)

var REPORT = 'Report - ';
/** Installed by setup: runs every hour. */
function hourlyReports() { refreshReports_(); }
/** Warehouse menu > Refresh report tabs. */
function refreshReports() { refreshReports_(); alert_('The report tabs are up to date.'); }
function refreshReports_() {
  var d = state_(), ss = book_(); if (!d || !d.items || !ss) return;
  var now = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'), today = manila_().date;
  var n = function (x) { return Math.round((Number(x) || 0) * 100) / 100; };
  var names = {}; (d.customers || []).forEach(function (c) { names[c.code] = c.name; });
  var whs = (d.warehouses || []).map(function (w) { return w.code; });
  // stock on hand
  var head = ['Item code', 'Name', 'Unit'].concat(whs.map(function (w) { return 'On hand ' + w; })).concat(['On hand total', 'Unit cost', 'Stock value', 'Re-order point', 'Status']);
  var rows = d.items.filter(function (i) { return i.active !== false; }).map(function (i) {
    var oh = n(i.onHand), st = oh <= 0 ? 'Out of stock' : oh <= (Number(i.reorder) || 0) ? 'Low, re-order' : 'OK';
    return [i.code, i.name, i.unit || ''].concat(whs.map(function (w) { return n(i.stock && i.stock[w]); })).concat([oh, n(i.cost), n(oh * (Number(i.cost) || 0)), n(i.reorder), st]);
  });
  var c0 = 4 + whs.length;
  writeReport_(ss, REPORT + 'Stock', 'Stock on hand', now, head, rows, [c0 + 1, c0 + 2]);
  // receivables
  var bal = function (i) { return i.void ? 0 : n(i.total - (i.paid || 0) - (i.credited || 0)); };
  var days = function (a, b) { return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5); };
  rows = (d.invoices || []).filter(function (i) { return bal(i) > 0.009; }).sort(function (a, b) { return String(a.due).localeCompare(String(b.due)); }).map(function (i) {
    var od = i.due ? days(i.due, today) : 0;
    return [i.no, i.date, names[i.customer] || i.customer, i.due, n(i.total), n(i.paid), n(i.credited), bal(i), od > 0 ? od : 0, od <= 0 ? 'Current' : od <= 30 ? '1-30 days' : od <= 60 ? '31-60 days' : od <= 90 ? '61-90 days' : 'Over 90 days'];
  });
  writeReport_(ss, REPORT + 'Receivables', 'Unpaid invoices', now, ['Invoice', 'Date', 'Customer', 'Due', 'Total', 'Paid', 'Credited', 'Balance', 'Days overdue', 'Age'], rows, [5, 6, 7, 8]);
  // sales and collections by month
  var m = {};
  (d.invoices || []).forEach(function (i) { if (i.void || !i.date) return; var k = String(i.date).slice(0, 7), r = m[k] = m[k] || [k, 0, 0, 0, 0, 0]; r[1]++; r[2] += Number(i.sub) || 0; r[3] += Number(i.vat) || 0; r[4] += Number(i.total) || 0; });
  (d.receipts || []).forEach(function (o) { if (o.void || !o.date) return; var k = String(o.date).slice(0, 7), r = m[k] = m[k] || [k, 0, 0, 0, 0, 0]; r[5] += Number(o.amount) || 0; });
  rows = Object.keys(m).sort().reverse().map(function (k) { var r = m[k]; return [r[0], r[1], n(r[2]), n(r[3]), n(r[4]), n(r[5])]; });
  writeReport_(ss, REPORT + 'Sales by month', 'Sales and collections by month', now, ['Month', 'Invoices', 'Net sales', 'VAT', 'Total billed', 'Collected'], rows, [3, 4, 5, 6]);
}
function writeReport_(ss, name, title, now, head, rows, money) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name, Math.min(1 + ss.getSheets().filter(function (x) { return x.getName().indexOf(REPORT) === 0; }).length, ss.getSheets().length));
  sh.clear();
  sh.getRange(1, 1).setValue(title).setFontWeight('bold').setFontSize(13);
  sh.getRange(2, 1).setValue('Updated ' + now + ' (Philippine time). This tab is rebuilt every hour, so anything typed here is replaced.');
  sh.getRange(4, 1, 1, head.length).setValues([head]).setFontWeight('bold');
  if (rows.length) {
    if (sh.getMaxRows() < rows.length + 5) sh.insertRowsAfter(sh.getMaxRows(), rows.length + 5 - sh.getMaxRows());
    sh.getRange(5, 1, rows.length, head.length).setValues(rows);
    money.forEach(function (c) { sh.getRange(5, c, rows.length, 1).setNumberFormat('#,##0.00'); });
  } else sh.getRange(5, 1).setValue('Nothing to show yet.');
  sh.setFrozenRows(4);
}

// ---------------------------------------------------------------- web entry points

function doGet(e) {
  var q = (e && e.parameter) || {};
  if (q.clock !== undefined || q.k) return clockPage_(q.k || q.clock || '');
  if (q.action) return json_(handle_(q));
  var app = null;
  try { app = HtmlService.createHtmlOutputFromFile('index'); } catch (err) { try { app = HtmlService.createHtmlOutputFromFile('App'); } catch (err2) { } }
  if (app) return app.setTitle('Warehouse Management System').addMetaTag('viewport', 'width=device-width, initial-scale=1').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
  return HtmlService.createHtmlOutput('<p style="font:16px sans-serif;margin:40px">The warehouse sheet server is running. Paste this page\'s address and the office key into the app, under Settings, Shared online version.</p>').setTitle('Warehouse server');
}

function doPost(e) {
  var req = {};
  try { req = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return json_({ ok: false, status: 400, error: 'Bad request' }); }
  return json_(handle_(req));
}

/** Called by the app when it runs inside Apps Script (google.script.run). */
function api(req) { return JSON.stringify(handle_(req || {})); }

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function handle_(req) {
  try {
    var a = req.action;
    if (a === 'ping') { var d0 = state_(); return ok_({ access: role_(req.key) || 'none', version: version_(), time: manila_(), ready: hasUsers_(d0), company: (d0 && d0.settings && d0.settings.company) || '' }); }
    if (a === 'login') return login_(req);
    if (a === 'logout') { if (req.token) PropertiesService.getScriptProperties().deleteProperty('S_' + req.token); return ok_({}); }
    var key = role_(req.key), s = session_(req.token);
    if (a === 'roster' || a === 'clock') { if (key || s) return a === 'roster' ? ok_(roster_()) : punch_(req); return err_(401, 'Wrong or missing key'); }
    // Before anyone has an account, the office key may upload the first data set (first-run setup in the app).
    if (!s && key === 'office' && !hasUsers_(state_())) s = { u: '', role: 'Admin', boot: true };
    if (!s) return err_(401, 'Please sign in again.', { signin: true });
    if (a === 'version') return ok_({ version: version_(), updated: prop_('UPDATED') });
    if (a === 'state') return ok_({ version: version_(), updated: prop_('UPDATED'), data: public_(state_()) });
    if (a === 'since') return since_(req);
    if (a === 'me') return ok_({ user: s.user ? publicUser_(s.user) : null });
    if (a === 'password') return password_(req, s);
    if (a === 'backupInfo') return ok_(backupInfo_());
    if (a === 'photos') return ok_({ keys: photoKeys_() });
    if (a === 'photo') { var v = photoGet_(req.k); return v === null ? err_(404, 'No photo') : ok_({ k: req.k, v: v }); }
    if (s.role === 'Owner') return err_(403, 'The Owner role can view but not change anything.');
    if (a === 'save') return save_(req, s);
    if (a === 'photoPut') { if (!req.k) return err_(400, 'Missing key'); photoPut_(String(req.k), req.v || ''); return ok_({}); }
    if (a === 'clockKey') return ok_({ key: prop_('CLOCK_KEY'), url: ScriptApp.getService().getUrl() });
    if (s.role !== 'Admin') return err_(403, 'Only an Admin can do that.');
    if (a === 'backup') { backup_(true); return ok_(backupInfo_()); }
    if (a === 'reports') { refreshReports_(); return ok_({}); }
    return err_(404, 'Unknown action');
  } catch (e) {
    console.error(e && e.stack || e);
    return err_(500, 'Server error: ' + (e && e.message || e));
  }
}
function ok_(o) { o.ok = true; o.status = 200; return o; }
function err_(status, error, extra) { var o = { ok: false, status: status, error: error }; for (var k in (extra || {})) o[k] = extra[k]; return o; }

// ---------------------------------------------------------------- keys and version

function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k); }
function role_(key) {
  if (!key) return '';
  var o = prop_('OFFICE_KEY'), c = prop_('CLOCK_KEY');
  if (!o) throw new Error('Run setup first (in the Apps Script editor, choose setup and click Run).');
  return key === o ? 'office' : key === c ? 'clock' : '';
}
function version_() { return Number(prop_('VERSION') || 0); }
function bump_() {
  var p = PropertiesService.getScriptProperties(), v = Number(p.getProperty('VERSION') || 0) + 1;
  p.setProperties({ VERSION: String(v), UPDATED: new Date().toISOString() });
  return v;
}
function randomKey_(n) {
  var abc = 'abcdefghjkmnpqrstuvwxyz23456789', s = '';
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid() + Date.now());
  for (var i = 0; i < n; i++) s += abc.charAt(((bytes[i % bytes.length] + 256) % 256 + i * 7) % abc.length);
  return s;
}
function manila_(d) { d = d || new Date(); return { date: Utilities.formatDate(d, TZ, 'yyyy-MM-dd'), time: Utilities.formatDate(d, TZ, 'HH:mm') }; }
function book_() {
  var id = prop_('SHEET_ID');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) { throw new Error('The warehouse spreadsheet was deleted or moved. Run setup again to make a new one.'); } }
  var ss = null; try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) { }
  return ss;
}

// ---------------------------------------------------------------- cell encoding
// Plain text is stored as is. Numbers, true/false and lists are stored as JSON text.
// Text that would be mistaken for one of those gets a leading ~ (hidden again when read).

var NUM_RE = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/;
function enc_(v) {
  if (v === undefined) return '';
  if (typeof v === 'string') {
    if (v === '' || v.charAt(0) === '~' || v.charAt(0) === '[' || v.charAt(0) === '{' || v.charAt(0) === '"' || v === 'true' || v === 'false' || v === 'null' || NUM_RE.test(v) || /^[=+\-@']/.test(v)) return '~' + v;
    return v;
  }
  return JSON.stringify(v);
}
function dec_(c) {
  if (c === '' || c === null || c === undefined) return undefined;
  if (typeof c === 'number' || typeof c === 'boolean') return c;
  if (c instanceof Date) return Utilities.formatDate(c, TZ, 'yyyy-MM-dd');
  c = String(c);
  if (c.charAt(0) === '~') return c.slice(1);
  if (c === 'true') return true; if (c === 'false') return false; if (c === 'null') return null;
  if (NUM_RE.test(c)) return Number(c);
  var f = c.charAt(0);
  if (f === '[' || f === '{' || f === '"') { try { return JSON.parse(c); } catch (e) { } }
  return c;
}

// ---------------------------------------------------------------- reading and writing the whole data set

function isRec_(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
function kindOf_(v) {
  if (Array.isArray(v)) return v.length && v.every(isRec_) ? 'rows' : (v.length ? 'list' : 'rows');
  if (isRec_(v)) return 'fields';
  return 'value';
}

/** The whole data set, from the cache when possible. */
function state_() {
  var c = cacheGet_();
  if (c) return c;
  var d = readAll_();
  cachePut_(d);
  return d;
}

function readAll_() {
  var ss = book_(); if (!ss) throw new Error('Run setup first (in the Apps Script editor, choose setup and click Run).');
  var meta = ss.getSheetByName(META);
  if (!meta || meta.getLastRow() < 2) return null;
  var kinds = {};
  meta.getRange(2, 1, meta.getLastRow() - 1, 2).getValues().forEach(function (r) { if (r[0]) kinds[String(r[0])] = String(r[1]); });
  var big = readBig_(ss), out = {};
  Object.keys(kinds).forEach(function (name) {
    var sh = ss.getSheetByName(name), kind = kinds[name];
    var vals = sh && sh.getLastRow() ? sh.getRange(1, 1, sh.getLastRow(), Math.max(1, sh.getLastColumn())).getValues() : [];
    var cell = function (r, c) { var raw = vals[r][c]; if (typeof raw === 'string' && raw.indexOf('~~big:') === 0) raw = big[raw.slice(6)] || ''; return dec_(raw); };
    if (kind === 'rows') {
      var head = (vals[0] || []).map(String), rows = [];
      for (var r = 1; r < vals.length; r++) {
        var o = {}, any = false;
        for (var c = 0; c < head.length; c++) { if (!head[c]) continue; var v = cell(r, c); if (v !== undefined) { o[head[c]] = v; any = true; } }
        if (any) rows.push(o);
      }
      out[name] = rows;
    } else if (kind === 'list') {
      var l = []; for (var i = 1; i < vals.length; i++) { var x = cell(i, 0); if (x !== undefined) l.push(x); } out[name] = l;
    } else if (kind === 'fields') {
      var f = {}; for (var j = 1; j < vals.length; j++) { var k = String(vals[j][0] || ''); if (!k) continue; var y = cell(j, 1); if (y !== undefined) f[k] = y; } out[name] = f;
    } else {
      out[name] = vals.length > 1 ? cell(1, 0) : null;
    }
  });
  return out;
}

function readBig_(ss) {
  var sh = ss.getSheetByName(BIG), big = {};
  if (!sh || sh.getLastRow() < 2) return big;
  sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues().forEach(function (r) { var id = String(r[0]); big[id] = (big[id] || '') + String(r[2]); });
  return big;
}

/** Writes the given collections to their tabs. */
function writeColls_(changes) {
  var ss = book_(), meta = ss.getSheetByName(META) || newTab_(ss, META);
  var kinds = {}, metaRows = meta.getLastRow() >= 2 ? meta.getRange(2, 1, meta.getLastRow() - 1, 2).getValues() : [];
  metaRows.forEach(function (r) { if (r[0]) kinds[String(r[0])] = String(r[1]); });
  var bigSh = ss.getSheetByName(BIG), bigRows = bigSh && bigSh.getLastRow() >= 2 ? bigSh.getRange(2, 1, bigSh.getLastRow() - 1, 3).getValues() : [];
  var bigTouched = false;
  Object.keys(changes).forEach(function (name) {
    if (name.charAt(0) === '_' || name === START || name.length > 90 || /[\[\]\*\?\/\\:]/.test(name)) return;
    var v = changes[name], kind = kindOf_(v), grid;
    kinds[name] = kind;
    if (kind === 'rows') {
      var head = [], seen = {};
      v.forEach(function (o) { for (var k in o) if (!seen[k]) { seen[k] = 1; head.push(k); } });
      if (!head.length) head = ['(empty)'];
      grid = [head].concat(v.map(function (o) { return head.map(function (k) { return enc_(o[k]); }); }));
    } else if (kind === 'list') grid = [['value']].concat(v.map(function (x) { return [enc_(x)]; }));
    else if (kind === 'fields') grid = [['field', 'value']].concat(Object.keys(v).map(function (k) { return [k, enc_(v[k])]; }));
    else grid = [['value'], [enc_(v)]];
    // oversized cells go to the _big tab in pieces
    var before = bigRows.length;
    bigRows = bigRows.filter(function (r) { return String(r[0]).indexOf(name + '|') !== 0; });
    if (bigRows.length !== before) bigTouched = true;
    for (var r = 0; r < grid.length; r++) for (var c = 0; c < grid[r].length; c++) {
      var s = grid[r][c];
      if (s.length > CELL_MAX) {
        var id = name + '|' + r + '|' + c;
        for (var i = 0, part = 0; i < s.length; i += CELL_MAX, part++) bigRows.push([id, part, s.slice(i, i + CELL_MAX)]);
        grid[r][c] = '~~big:' + id; bigTouched = true;
      }
    }
    var sh = ss.getSheetByName(name) || newTab_(ss, name);
    sh.clearContents();
    var w = grid[0].length;
    if (sh.getMaxColumns() < w) sh.insertColumnsAfter(sh.getMaxColumns(), w - sh.getMaxColumns());
    if (sh.getMaxRows() < grid.length + 1) sh.insertRowsAfter(sh.getMaxRows(), grid.length + 1 - sh.getMaxRows());
    sh.getRange(1, 1, grid.length, w).setNumberFormat('@').setValues(grid);
    sh.getRange(1, 1, 1, w).setFontWeight('bold');
  });
  var mg = [['collection', 'kind']].concat(Object.keys(kinds).map(function (k) { return [k, kinds[k]]; }));
  meta.clearContents(); meta.getRange(1, 1, mg.length, 2).setNumberFormat('@').setValues(mg);
  if (bigTouched) {
    bigSh = bigSh || newTab_(ss, BIG);
    bigSh.clearContents();
    var bg = [['id', 'part', 'text']].concat(bigRows);
    bigSh.getRange(1, 1, bg.length, 3).setNumberFormat('@').setValues(bg.map(function (r) { return [String(r[0]), String(r[1]), String(r[2])]; }));
  }
}
function newTab_(ss, name) { var sh = ss.insertSheet(name, ss.getSheets().length); sh.setFrozenRows(1); return sh; }

// ---------------------------------------------------------------- accounts and sign-in
// Passwords are checked here on Google's side. The app never receives the password hashes, and every
// request after sign-in carries a session token that this script checks against the user list.

var SESSION_HOURS = 12, REMEMBER_DAYS = 30;
function hasUsers_(d) { return !!(d && d.users && d.users.some(function (u) { return u.active !== false && u.hash; })); }
function findUser_(d, name) { name = String(name || '').trim().toLowerCase(); return ((d && d.users) || []).filter(function (u) { return String(u.username).toLowerCase() === name; })[0] || null; }
function publicUser_(u) { var o = {}; for (var k in u) if (k !== 'salt' && k !== 'hash') o[k] = u[k]; return o; }
function public_(d) { if (!d) return d; var o = {}; for (var k in d) o[k] = k === 'users' && Array.isArray(d[k]) ? d[k].map(publicUser_) : d[k]; return o; }
function newToken_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').toLowerCase(); }

function session_(token) {
  if (!token || !/^[a-z0-9]{20,64}$/.test(String(token))) return null;
  var p = PropertiesService.getScriptProperties(), raw = p.getProperty('S_' + token); if (!raw) return null;
  var x; try { x = JSON.parse(raw); } catch (e) { return null; }
  if (Date.now() > x.exp) { p.deleteProperty('S_' + token); return null; }
  var u = findUser_(state_(), x.u); if (!u || u.active === false) return null;
  return { u: u.username, role: u.role, user: u, token: token };
}
function cleanSessions_(onlyUser, keep) {
  var p = PropertiesService.getScriptProperties(), all = p.getProperties(), now = Date.now();
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('S_') !== 0 || k === 'S_' + keep) return;
    var x = null; try { x = JSON.parse(all[k]); } catch (e) { }
    if (!x || now > x.exp || (onlyUser && x.u === onlyUser)) p.deleteProperty(k);
  });
}
function login_(req) {
  var d = state_(); if (!hasUsers_(d)) return err_(409, 'This sheet has no accounts yet. Open the app and finish the first-time setup.', { setup: true });
  var name = String(req.username || '').trim().toLowerCase().slice(0, 60), cache = CacheService.getScriptCache(), fk = 'lf_' + name;
  var f = JSON.parse(cache.get(fk) || '{"n":0,"until":0}');
  if (Date.now() < f.until) return err_(429, 'Too many wrong tries. Wait 5 minutes, then try again.');
  var u = findUser_(d, name);
  if (!u || u.active === false || !u.hash || hashPw_(String(req.password || ''), u.salt) !== u.hash) {
    if (++f.n >= 5) { f.until = Date.now() + 300000; f.n = 0; }
    cache.put(fk, JSON.stringify(f), 3600);
    log_('Failed sign-in', name);
    return err_(403, 'Wrong username or password.');
  }
  cache.remove(fk);
  var token = newToken_();
  PropertiesService.getScriptProperties().setProperty('S_' + token, JSON.stringify({ u: u.username, exp: Date.now() + (req.remember ? REMEMBER_DAYS * 864e5 : SESSION_HOURS * 36e5) }));
  try { cleanSessions_(); } catch (e) { }
  return ok_({ token: token, user: publicUser_(u), mustChange: !!(u.demo || u.mustChange), version: version_() });
}
/** Change your own password, or (Admin) reset someone else's. */
function password_(req, s) {
  var target = String(req.username || s.u).toLowerCase(), self = target === String(s.u).toLowerCase();
  if (!self && s.role !== 'Admin') return err_(403, 'Only an Admin can reset other people\'s passwords.');
  var pw = String(req.password || '');
  if (pw.length < 8) return err_(400, 'Use at least 8 characters.');
  if (/^(admin|warehouse|sales|accounting|owner)123$/i.test(pw) || pw.toLowerCase() === target || pw.toLowerCase() === target + '123') return err_(400, 'That password is too easy to guess. Choose another one.');
  var lock = LockService.getScriptLock(), v; if (!lock.tryLock(25000)) return err_(503, 'Busy, try again');
  try {
    var d = state_(), u = findUser_(d, target); if (!u) return err_(404, 'No such user');
    if (self && hashPw_(String(req.old || ''), u.salt) !== u.hash) return err_(403, 'Your current password is wrong.');
    var salt = newToken_().slice(0, 16), rec = {}; for (var k in u) rec[k] = u[k];
    rec.salt = salt; rec.hash = hashPw_(pw, salt); rec.demo = false; rec.mustChange = !self; rec.pwAt = new Date().toISOString();
    v = commit_(d, {}, { users: { up: [rec], rm: [] } }, true);
    cleanSessions_(u.username, self ? s.token : '');
  } finally { lock.releaseLock(); }
  log_(self ? 'Changed own password' : 'Reset password', target, s.u);
  return ok_({ version: v });
}
/** Keeps the stored password hashes: the app cannot change them except by adding a new user. */
function guardUsers_(cur, list) {
  return (list || []).map(function (u) {
    var old = findUser_(cur, u && u.username), o = {}; for (var k in u) o[k] = u[k];
    if (old) { o.salt = old.salt; o.hash = old.hash; o.demo = old.demo; o.mustChange = old.mustChange; }
    else o.mustChange = true; // a new user picks their own password at first sign-in
    return o;
  });
}
/** Adds one line to the audit trail from the server side. */
function log_(action, detail, user) {
  try {
    var lock = LockService.getScriptLock(); if (!lock.tryLock(10000)) return;
    try { var d = state_(); if (!d) return; commit_(d, {}, { audit: { up: [{ id: 'srv' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: new Date().toISOString(), user: user || '', action: action, detail: String(detail || '').slice(0, 300), page: 'server' }], rm: [] } }, true); }
    finally { lock.releaseLock(); }
  } catch (e) { console.error(e); }
}

// ---------------------------------------------------------------- saving
// The app sends either whole lists ("changes") or only the records that changed ("patches"):
// { items: { up: [changed or new records], rm: [keys of deleted records] } }. Patched records are written
// to their own rows, so a new sales order does not rewrite thousands of rows of stock movements.

function save_(req, s) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return err_(503, 'Busy, try again');
  try {
    var cur = state_(), ver = version_();
    if (cur && Number(req.base) !== ver) return err_(409, 'Changed by someone else', { version: ver });
    if (s.boot && hasUsers_(cur)) return err_(401, 'Please sign in again.', { signin: true });
    var changes = req.changes || {}, patches = req.patches || {}, dropped = [];
    if (s.role !== 'Admin') ['users'].forEach(function (k) { if (k in changes || k in patches) { dropped.push(k); delete changes[k]; delete patches[k]; } });
    var v = commit_(cur || {}, changes, patches, !!s.boot);
    return ok_({ version: v, dropped: dropped });
  } finally { lock.releaseLock(); }
}

// the same record keys as the app (src/sync.js recKey)
function recKey_(x) {
  if (!x || typeof x !== 'object') return undefined;
  if (x.no != null) return String(x.no);
  if (x.id != null) return 'id:' + x.id;
  if (x.emp && x.date) return x.emp + '|' + x.date;
  if (x.code != null) return String(x.code);
  if (x.username != null) return String(x.username);
  if (x.plate != null) return String(x.plate);
  if (x.date && x.name) return x.date + '|' + x.name;
  if (x.at && x.action) return [x.at, x.user, x.action, x.detail].join('|');
  return undefined;
}
// replace changed records where they are, add new ones at the end, then drop deleted ones (same as the app)
function applyPatch_(arr, up, rm) {
  var idx = {}, out = arr.slice(), changed = [], from = arr.length;
  out.forEach(function (x, i) { idx[recKey_(x)] = i; });
  (up || []).forEach(function (r) { var k = recKey_(r); if (k !== undefined && idx.hasOwnProperty(k)) { out[idx[k]] = r; changed.push(idx[k]); } else { idx[k] = out.length; out.push(r); } });
  var removed = !!(rm && rm.length);
  if (removed) { var gone = {}; rm.forEach(function (k) { gone[String(k)] = 1; }); out = out.filter(function (x) { return !gone[recKey_(x)]; }); }
  return { arr: out, changed: changed, from: from, removed: removed };
}
/** Saves changes into the state and the sheet, bumps the version, and remembers the step for other devices. */
function commit_(cur, changes, patches, boot) {
  var ss = book_(), full = {}, pub = { c: {}, p: {} };
  Object.keys(changes || {}).forEach(function (k) {
    var v = changes[k]; if (k === 'users' && !boot && Array.isArray(v)) v = guardUsers_(cur, v);
    cur[k] = v; full[k] = v; pub.c[k] = k === 'users' && Array.isArray(v) ? v.map(publicUser_) : v;
  });
  Object.keys(patches || {}).forEach(function (k) {
    var pt = patches[k] || {}, up = pt.up || [], rm = pt.rm || [];
    if (k === 'users' && !boot) up = guardUsers_(cur, up);
    var res = applyPatch_(Array.isArray(cur[k]) ? cur[k] : [], up, rm);
    cur[k] = res.arr; pub.p[k] = { up: k === 'users' ? up.map(publicUser_) : up, rm: rm };
    if (res.removed || full[k] || !writeRows_(ss, k, res)) full[k] = cur[k];
  });
  if (Object.keys(full).length) writeColls_(full);
  var v = bump_();
  cachePut_(cur);
  stamp_(v);
  try { var t = JSON.stringify(pub); if (t.length < 95000) CacheService.getScriptCache().put('step_' + v, t, 21600); } catch (e) { }
  return v;
}
/** Writes only the changed and new rows of one tab. Returns false when the whole tab must be rewritten instead. */
function writeRows_(ss, name, res) {
  var sh = ss.getSheetByName(name); if (!sh) return false;
  var rows = res.changed.slice(); for (var i = res.from; i < res.arr.length; i++) rows.push(i);
  if (!rows.length) return true;
  if (res.changed.length > 40 || res.arr.length - res.from > 500) return false;
  if (sh.getLastRow() !== res.from + 1) return false; // rows were added, removed or left blank by hand
  var w = sh.getLastColumn(); if (!w) return false;
  var head = sh.getRange(1, 1, 1, w).getValues()[0].map(String), known = {};
  if (head[0] === '(empty)') return false;
  head.forEach(function (h) { known[h] = 1; });
  var grid = {};
  for (var j = 0; j < rows.length; j++) {
    var o = res.arr[rows[j]]; if (!isRec_(o)) return false;
    for (var k in o) if (!known[k]) return false; // a new field needs a new column
    var line = head.map(function (h) { return enc_(o[h]); });
    if (line.some(function (c) { return c.length > CELL_MAX; })) return false;
    grid[rows[j]] = line;
  }
  res.changed.forEach(function (r) { sh.getRange(r + 2, 1, 1, w).setNumberFormat('@').setValues([grid[r]]); });
  var add = []; for (var a = res.from; a < res.arr.length; a++) add.push(grid[a]);
  if (add.length) {
    if (sh.getMaxRows() < res.arr.length + 1) sh.insertRowsAfter(sh.getMaxRows(), res.arr.length + 1 - sh.getMaxRows());
    sh.getRange(res.from + 2, 1, add.length, w).setNumberFormat('@').setValues(add);
  }
  return true;
}
/** Everything saved since a version, so devices download only what changed. */
function since_(req) {
  var from = Number(req.from), ver = version_();
  if (!(from >= 0) || from > ver) return ok_({ full: true, version: ver });
  if (from === ver) return ok_({ version: ver, steps: [] });
  if (ver - from > 40) return ok_({ full: true, version: ver });
  var keys = []; for (var v = from + 1; v <= ver; v++) keys.push('step_' + v);
  var got = CacheService.getScriptCache().getAll(keys), steps = [];
  for (var i = 0; i < keys.length; i++) { if (!got[keys[i]]) return ok_({ full: true, version: ver }); steps.push(JSON.parse(got[keys[i]])); }
  return ok_({ version: ver, steps: steps });
}
function stamp_(v) { try { var s = book_().getSheetByName(START); if (s) s.getRange('B9').setValue(v); } catch (e) { } }

// ---------------------------------------------------------------- cache (Google allows 100 KB per entry)

function cachePut_(d) {
  var cache = CacheService.getScriptCache(), s = JSON.stringify(d), ver = String(version_()), parts = {}, n = 0;
  try {
    for (var i = 0; i < s.length; i += 90000, n++) parts['st' + ver + '_' + n] = s.slice(i, i + 90000);
    if (n > 900) return;
    cache.putAll(parts, 21600);
    cache.put('ver', ver + ':' + n, 21600);
  } catch (e) { cache.remove('ver'); }
}
function cacheGet_() {
  var cache = CacheService.getScriptCache(), m = cache.get('ver');
  if (!m) return null;
  var p = m.split(':'), ver = p[0], n = Number(p[1]);
  if (ver !== String(version_())) return null;
  var keys = []; for (var i = 0; i < n; i++) keys.push('st' + ver + '_' + i);
  var got = cache.getAll(keys), s = '';
  for (var j = 0; j < n; j++) { if (got[keys[j]] === undefined || got[keys[j]] === null) return null; s += got[keys[j]]; }
  try { return JSON.parse(s); } catch (e) { return null; }
}

// ---------------------------------------------------------------- photos and signatures (Drive folder)

function photoFolder_() {
  var id = prop_('PHOTO_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { } }
  var f = DriveApp.createFolder(PHOTO_FOLDER);
  try { var file = DriveApp.getFileById(book_().getId()), parents = file.getParents(); if (parents.hasNext()) { var p = parents.next(); f.moveTo(p); } } catch (e) { }
  PropertiesService.getScriptProperties().setProperty('PHOTO_FOLDER', f.getId());
  return f;
}
function photoName_(k) { return encodeURIComponent(k) + '.txt'; }
function photoKeys_() {
  var it = photoFolder_().getFiles(), keys = [];
  while (it.hasNext()) { var n = it.next().getName(); if (/\.txt$/.test(n)) { try { keys.push(decodeURIComponent(n.slice(0, -4))); } catch (e) { } } }
  return keys;
}
function photoGet_(k) { var it = photoFolder_().getFilesByName(photoName_(String(k || ''))); return it.hasNext() ? it.next().getBlob().getDataAsString() : null; }
function photoPut_(k, v) {
  var folder = photoFolder_(), it = folder.getFilesByName(photoName_(k));
  if (it.hasNext()) { var f = it.next(); if (v) { f.setContent(v); return; } f.setTrashed(true); return; }
  if (v) folder.createFile(photoName_(k), v, MimeType.PLAIN_TEXT);
}

// ---------------------------------------------------------------- time clock

// same PIN hashing as the app: salted, 2000 rounds of SHA-256 over a byte string
function sha256hex_(bin) {
  var bytes = []; for (var i = 0; i < bin.length; i++) { var b = bin.charCodeAt(i) & 255; bytes.push(b > 127 ? b - 256 : b); }
  var d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes), s = '';
  for (var j = 0; j < d.length; j++) { var x = (d[j] + 256) % 256; s += (x < 16 ? '0' : '') + x.toString(16); }
  return s;
}
function hashPw_(pw, salt) { var h = unescape(encodeURIComponent(salt + ':' + pw)); for (var n = 0; n < 2000; n++) h = sha256hex_(h + salt); return h; }

function roster_() {
  var d = state_() || {}, today = manila_().date;
  return {
    company: (d.settings && d.settings.company) || '', today: today, time: manila_().time,
    people: (d.employees || []).filter(function (e) { return e.active !== false && e.pinHash; }).map(function (e) {
      var r = (d.attendance || []).filter(function (a) { return a.emp === e.code && a.date === today; })[0];
      return { code: e.code, name: e.name, role: e.role, status: r ? (r.type && r.type !== 'Work' ? 'on leave' : r.out ? 'done ' + r.out : 'in since ' + r.in) : 'not in yet' };
    })
  };
}

function punch_(b) {
  var cache = CacheService.getScriptCache();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return err_(503, 'Busy, try again');
  try {
    var d = state_(); if (!d) return err_(400, 'No data on the server yet');
    var e = (d.employees || []).filter(function (x) { return x.code === b.emp && x.active !== false; })[0];
    if (!e || !e.pinHash) return err_(404, 'Unknown employee');
    var fk = 'fail_' + e.code, f = JSON.parse(cache.get(fk) || '{"n":0,"until":0}');
    if (Date.now() < f.until) return err_(429, 'Too many wrong PINs. Wait 10 minutes or ask the office.');
    if (hashPw_(String(b.pin || ''), e.pinSalt) !== e.pinHash) {
      if (++f.n >= 5) { f.until = Date.now() + 600000; f.n = 0; }
      cache.put(fk, JSON.stringify(f), 3600);
      return err_(403, 'Wrong PIN');
    }
    cache.remove(fk);
    var now = manila_(), date = now.date, time = now.time, action;
    var old = (d.attendance || []).filter(function (x) { return x.emp === e.code && x.date === date; })[0], r = {};
    if (old) for (var k in old) r[k] = old[k];
    var where = typeof b.lat === 'number' ? { lat: Math.round(b.lat * 1e5) / 1e5, lng: Math.round(b.lng * 1e5) / 1e5, acc: Math.round(b.acc || 0) } : null;
    if (!old) { r = { emp: e.code, date: date, 'in': time, out: '', src: 'Phone', inAt: where }; action = 'in'; }
    else if (r.type && r.type !== 'Work') action = 'leave';
    else if (!r.out) { r.out = time; r.outAt = where; action = 'out'; }
    else action = 'done';
    var v = version_();
    if (action === 'in' || action === 'out') v = commit_(d, {}, { attendance: { up: [r], rm: [] } }, true);
    return ok_({ action: action, name: e.name, 'in': r['in'], out: r.out, version: v });
  } finally { lock.releaseLock(); }
}

/** Called by the time clock page. */
function clockRoster(key) { return JSON.stringify(handle_({ action: 'roster', key: key })); }
function clockPunch(key, emp, pin, lat, lng, acc) { return JSON.stringify(handle_({ action: 'clock', key: key, emp: emp, pin: pin, lat: lat, lng: lng, acc: acc })); }

function clockPage_(key) {
  var t = HtmlService.createTemplate(CLOCK_HTML_);
  t.key = key;
  return t.evaluate().setTitle('Time clock').addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1');
}

var CLOCK_HTML_ = '<!DOCTYPE html><html><head><meta charset="utf-8"><base target="_top"><style>' +
  'body{margin:0;font-family:Inter,system-ui,sans-serif;background:#06222e;color:#fff;min-height:100vh;display:flex;justify-content:center}' +
  '.w{width:100%;max-width:420px;padding:22px 18px}.clk{text-align:center;margin:8px 0 18px}.clk b{font-size:44px;display:block;letter-spacing:1px}.clk span{opacity:.75;font-size:14px}' +
  'h2{margin:14px 0 10px;font-size:20px}.p{display:flex;gap:12px;align-items:center;width:100%;text-align:left;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.15);color:#fff;border-radius:14px;padding:12px;margin:0 0 8px;font-size:16px}' +
  '.av{width:40px;height:40px;border-radius:50%;background:#ff2e7e;display:flex;align-items:center;justify-content:center;font-weight:700;flex:none}.s{display:block;font-size:13px;opacity:.7}' +
  '.dots{display:flex;gap:14px;justify-content:center;margin:14px 0}.dots i{width:16px;height:16px;border-radius:50%;border:2px solid #fff}.dots i.on{background:#fff}' +
  '.pad{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.pad button,.bk{font-size:26px;padding:16px 0;border-radius:14px;border:0;background:rgba(255,255,255,.12);color:#fff}' +
  '.bk{font-size:16px;padding:12px 26px;margin:14px auto 0;display:block}.m{text-align:center;font-size:17px;min-height:24px;margin-top:14px}.ok{color:#5ee0a0}.bad{color:#ff8a9a}' +
  '</style></head><body><div class="w" id="w">Loading...</div><script>' +
  'var KEY=<?!= JSON.stringify(String(key)).replace(/</g, "\\\\u003c") ?>,R=null,sel=null,pin="",where=null,busy=false;' +
  'function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c]})}' +
  'function ini(n){return String(n||"").split(/\\s+/).map(function(x){return x[0]||""}).slice(0,2).join("").toUpperCase()}' +
  'if(navigator.geolocation)navigator.geolocation.getCurrentPosition(function(p){where={lat:p.coords.latitude,lng:p.coords.longitude,acc:p.coords.accuracy}},function(){},{enableHighAccuracy:true,timeout:10000});' +
  'function load(msg,ok){google.script.run.withSuccessHandler(function(s){var r=JSON.parse(s);if(!r.ok){document.getElementById("w").innerHTML="<h2>Time clock</h2><p class=bad>"+esc(r.error)+"</p>";return}R=r;draw(msg,ok)}).withFailureHandler(function(e){document.getElementById("w").innerHTML="<p class=bad>Cannot reach the server. Check the internet and reload.</p>"}).clockRoster(KEY)}' +
  'function draw(msg,ok){var h="<div class=clk><b>"+esc(R.time)+"</b><span>"+esc(R.company)+" &middot; "+esc(R.today)+"</span></div>";' +
  'if(!sel){h+="<h2>Who are you?</h2>"+R.people.map(function(p){return "<button class=p data-e=\\""+esc(p.code)+"\\"><span class=av>"+esc(ini(p.name))+"</span><span><b>"+esc(p.name)+"</b><span class=s>"+esc(p.role)+" &middot; "+esc(p.status)+"</span></span></button>"}).join("")+(R.people.length?"":"<p>No employees have a PIN yet. Ask the office to set one.</p>")}' +
  'else{var p=R.people.filter(function(x){return x.code===sel})[0];h+="<h2 style=text-align:center>"+esc(p.name)+"</h2><p class=s style=text-align:center>Enter your 4-digit PIN"+(where?" &middot; location on":"")+"</p><div class=dots>"+[0,1,2,3].map(function(i){return "<i class="+(i<pin.length?"on":"")+"></i>"}).join("")+"</div><div class=pad>"+[1,2,3,4,5,6,7,8,9,"C",0,"D"].map(function(x){return "<button data-k=\\""+x+"\\">"+(x==="D"?"&#9003;":x)+"</button>"}).join("")+"</div>"}' +
  'h+="<p class=\\"m "+(ok?"ok":"bad")+"\\">"+esc(msg||"")+"</p>"+(sel?"<button class=bk data-k=back>Back</button>":"");' +
  'var w=document.getElementById("w");w.innerHTML=h;' +
  'Array.prototype.forEach.call(w.querySelectorAll("[data-e]"),function(b){b.onclick=function(){sel=b.getAttribute("data-e");pin="";draw()}});' +
  'Array.prototype.forEach.call(w.querySelectorAll("[data-k]"),function(b){b.onclick=function(){press(b.getAttribute("data-k"))}})}' +
  'function press(k){if(busy)return;if(k==="back"){sel=null;pin="";draw();return}if(k==="C")pin="";else if(k==="D")pin=pin.slice(0,-1);else if(pin.length<4)pin+=k;if(pin.length<4){draw();return}' +
  'busy=true;draw("Checking...",true);google.script.run.withSuccessHandler(function(s){busy=false;var r=JSON.parse(s);if(!r.ok){pin="";draw(r.error);return}var f=String(r.name).split(" ")[0];' +
  'var m=r.action==="in"?"Timed in at "+r["in"]+". Ingat, "+f+"!":r.action==="out"?"Timed out at "+r.out+". Salamat, "+f+"!":r.action==="leave"?"You are on leave today.":"Already timed in ("+r["in"]+") and out ("+r.out+") today.";' +
  'sel=null;pin="";load(m,r.action==="in"||r.action==="out")}).withFailureHandler(function(){busy=false;pin="";draw("Cannot reach the server. Try again.")})' +
  '.clockPunch(KEY,sel,pin,where?where.lat:null,where?where.lng:null,where?where.acc:null)}' +
  'load();setInterval(function(){if(!sel&&!busy)load()},60000);' +
  '</script></body></html>';
