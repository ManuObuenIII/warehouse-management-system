/**
 * Warehouse Management System: Google Sheet server.
 *
 * Make a new project at script.google.com, paste this whole file into Code.gs (replace what is there), save,
 * and run "setup" once. Setup makes the "Warehouse Data" spreadsheet in your Google Drive by itself
 * (or uses the spreadsheet this script is attached to, if you started from Extensions > Apps Script).
 * Then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 * Full steps are in SETUP.md.
 *
 * What it does:
 *  - Every list in the app (items, customers, sales orders, attendance, ...) gets its own tab in this spreadsheet,
 *    one row per record. Lists inside a record (like the lines of an invoice) are kept as text in one cell.
 *  - Photos and signatures are saved as files in a Drive folder called "Warehouse photos".
 *  - The app talks to this script with an office key. Phones for the time clock use a separate clock key,
 *    which can only see employee names and clock in or out.
 *  - Add an HTML file named "index" with the index.html from the sheet folder, and the web app address opens the full app.
 *
 * Only the functions doGet, doPost, setup, api, clockRoster, clockPunch and onSheetEdit are public.
 * Every other function ends in "_" so the web page cannot call it.
 */

var TZ = 'Asia/Manila';
var META = '_meta', BIG = '_big', START = 'Start here';
var CELL_MAX = 45000; // Google Sheets allows 50,000 characters in a cell
var PHOTO_FOLDER = 'Warehouse photos';
var SHEET_NAME = 'Warehouse Data'; // name of the spreadsheet setup makes when this script is not inside one

// ---------------------------------------------------------------- setup

/** Run this once from the Apps Script editor. It is safe to run again: it never changes existing keys or data. */
function setup() {
  var p = PropertiesService.getScriptProperties();
  if (!p.getProperty('OFFICE_KEY')) p.setProperty('OFFICE_KEY', randomKey_(20));
  if (!p.getProperty('CLOCK_KEY')) p.setProperty('CLOCK_KEY', randomKey_(12));
  if (!p.getProperty('VERSION')) p.setProperty('VERSION', '0');
  var ss = null, made = false; try { ss = book_(); } catch (e) { }
  if (!ss) { ss = SpreadsheetApp.create(SHEET_NAME); made = true; CacheService.getScriptCache().remove('ver'); } // standalone script: make the spreadsheet
  p.setProperty('SHEET_ID', ss.getId());
  // a hand edit in the spreadsheet tells every device to reload
  var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'onSheetEdit'; });
  if (!has) ScriptApp.newTrigger('onSheetEdit').forSpreadsheet(ss).onEdit().create();
  photoFolder_();
  var s = ss.getSheetByName(START) || ss.insertSheet(START, 0);
  s.clear();
  s.getRange(1, 1, 9, 2).setValues([
    ['Warehouse Management System', ''],
    ['', ''],
    ['Office key (for staff computers)', p.getProperty('OFFICE_KEY')],
    ['Time clock key (phones only)', p.getProperty('CLOCK_KEY')],
    ['', ''],
    ['Keep these keys private. Anyone with the office key and the web app address can see and change your data.', ''],
    ['Each tab after this one is a list from the app, one row per record. You can read and edit them,', ''],
    ['but do not rename tabs or the first row, and do not touch the _meta and _big tabs.', ''],
    ['Data version (goes up with every save):', Number(p.getProperty('VERSION'))]
  ]);
  s.getRange('A1').setFontWeight('bold').setFontSize(14);
  s.getRange('B3:B4').setFontFamily('Roboto Mono').setFontWeight('bold').setNumberFormat('@');
  s.setColumnWidth(1, 330); s.setColumnWidth(2, 260);
  var first = ss.getSheetByName('Sheet1'); if (first && ss.getSheets().length > 1 && first.getLastRow() === 0) ss.deleteSheet(first);
  Logger.log('Setup done.' + (made ? ' A new spreadsheet was made.' : ''));
  Logger.log('Spreadsheet: ' + ss.getUrl());
  Logger.log('Office key: ' + p.getProperty('OFFICE_KEY') + '   Clock key: ' + p.getProperty('CLOCK_KEY'));
}

/** Runs on every hand edit of the spreadsheet (installed by setup). */
function onSheetEdit(e) {
  var name = e && e.range ? e.range.getSheet().getName() : '';
  if (name === START) return;
  bump_(); CacheService.getScriptCache().remove('ver');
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
    var who = role_(req.key);
    var a = req.action;
    if (a === 'ping') return { ok: true, access: who || 'none', version: version_(), time: manila_() };
    if (!who) return err_(401, 'Wrong or missing key');
    if (a === 'roster') return ok_(roster_());
    if (a === 'clock') return punch_(req);
    if (who !== 'office') return err_(403, 'This key can only use the time clock');
    if (a === 'version') return ok_({ version: version_(), updated: prop_('UPDATED') });
    if (a === 'clockKey') return ok_({ key: prop_('CLOCK_KEY'), url: ScriptApp.getService().getUrl() });
    if (a === 'state') return ok_({ version: version_(), updated: prop_('UPDATED'), data: state_() });
    if (a === 'save') return save_(req);
    if (a === 'photos') return ok_({ keys: photoKeys_() });
    if (a === 'photo') { var v = photoGet_(req.k); return v === null ? err_(404, 'No photo') : ok_({ k: req.k, v: v }); }
    if (a === 'photoPut') { if (!req.k) return err_(400, 'Missing key'); photoPut_(String(req.k), req.v || ''); return ok_({}); }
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

function save_(req) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return err_(503, 'Busy, try again');
  try {
    var cur = state_(), ver = version_();
    if (cur && Number(req.base) !== ver) return err_(409, 'Changed by someone else', { version: ver });
    var changes = req.changes || {};
    writeColls_(changes);
    var next = cur || {};
    for (var k in changes) next[k] = changes[k];
    var v = bump_();
    cachePut_(next);
    stamp_(v);
    return ok_({ version: v });
  } finally { lock.releaseLock(); }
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
    d.attendance = d.attendance || [];
    var r = d.attendance.filter(function (a) { return a.emp === e.code && a.date === date; })[0];
    var where = typeof b.lat === 'number' ? { lat: Math.round(b.lat * 1e5) / 1e5, lng: Math.round(b.lng * 1e5) / 1e5, acc: Math.round(b.acc || 0) } : null;
    if (!r) { r = { emp: e.code, date: date, 'in': time, out: '', src: 'Phone', inAt: where }; d.attendance.push(r); action = 'in'; }
    else if (r.type && r.type !== 'Work') action = 'leave';
    else if (!r.out) { r.out = time; r.outAt = where; action = 'out'; }
    else action = 'done';
    var v = version_();
    if (action === 'in' || action === 'out') { writeColls_({ attendance: d.attendance }); v = bump_(); cachePut_(d); stamp_(v); }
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
