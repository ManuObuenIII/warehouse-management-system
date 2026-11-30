// Warehouse Management System — shared server.
// No dependencies: needs Node.js 18 or newer. Run:  node server.js
// Settings come from environment variables:
//   PORT        port to listen on (default 8080)
//   DATA_DIR    folder for the data, backups and photos (default ./data). Must be on a persistent disk.
//   ACCESS_KEY  office key: full access for staff computers and phones (required)
//   CLOCK_KEY   time-clock key: employees' phones can only see names and clock in or out (required)
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const PORT = +process.env.PORT || 8080, DATA = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const ACCESS_KEY = process.env.ACCESS_KEY || '', CLOCK_KEY = process.env.CLOCK_KEY || '';
if (ACCESS_KEY.length < 12 || CLOCK_KEY.length < 8) { console.error('Set ACCESS_KEY (12+ characters) and CLOCK_KEY (8+ characters) before starting.'); process.exit(1); }
for (const d of [DATA, path.join(DATA, 'backups'), path.join(DATA, 'photos')]) fs.mkdirSync(d, { recursive: true });
const STATE = path.join(DATA, 'state.json'), LOG = path.join(DATA, 'changes.log');
const APP = [path.join(__dirname, 'public', 'index.html'), path.join(__dirname, '..', 'index.html')].find(f => fs.existsSync(f));

let state = { version: 0, updated: null, data: null };
try { state = JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch (e) { }
function persist() {
  const tmp = STATE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(state)); fs.renameSync(tmp, STATE);
  const day = manila().date, bk = path.join(DATA, 'backups', day + '.json');
  if (!fs.existsSync(bk)) { fs.copyFileSync(STATE, bk); const all = fs.readdirSync(path.join(DATA, 'backups')).filter(f => f.endsWith('.json')).sort(); all.slice(0, Math.max(0, all.length - 60)).forEach(f => fs.unlinkSync(path.join(DATA, 'backups', f))); }
}
const log = (req, what) => fs.appendFile(LOG, JSON.stringify({ t: new Date().toISOString(), ip: req.socket.remoteAddress, user: String(req.headers['x-user'] || '').slice(0, 40), what }) + '\n', () => { });
// Philippine time is used for every time-clock entry, whatever the phone's clock says.
function manila(d = new Date()) { const x = new Date(d.getTime() + 8 * 3600e3).toISOString(); return { date: x.slice(0, 10), time: x.slice(11, 16) }; }
// same PIN hashing as the app (salted, 2000 rounds of SHA-256)
function hashPw(pw, salt) { let h = Buffer.from(salt + ':' + pw, 'utf8').toString('latin1'); for (let n = 0; n < 2000; n++) h = crypto.createHash('sha256').update(Buffer.from(h + salt, 'latin1')).digest('hex'); return h; }
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const role = req => { const k = req.headers['x-key'] || ''; return k && same(k, ACCESS_KEY) ? 'office' : k && same(k, CLOCK_KEY) ? 'clock' : ''; };

function send(res, code, obj, type = 'application/json') {
  const body = type === 'application/json' ? JSON.stringify(obj) : obj;
  res.writeHead(code, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' }); res.end(body);
}
function readBody(req, limit = 25e6) {
  return new Promise((ok, bad) => { let n = 0; const parts = []; req.on('data', c => { n += c.length; if (n > limit) { bad(new Error('too big')); req.destroy(); } else parts.push(c); });
    req.on('end', () => { try { ok(parts.length ? JSON.parse(Buffer.concat(parts).toString('utf8')) : {}); } catch (e) { bad(e); } }); req.on('error', bad); });
}
const fails = {};
const photoFile = k => path.join(DATA, 'photos', Buffer.from(k).toString('base64url') + '.txt');

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), p = url.pathname, who = role(req);
  try {
    // CORS: the desktop app and phones may call this server from another origin. Access is by X-Key only (no cookies), so any origin is fine.
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, X-Key, X-User', 'Access-Control-Max-Age': '86400' }); return res.end(); }
    // installable-app files (manifest, service worker, icons)
    const STATIC = { '/manifest.webmanifest': 'application/manifest+json', '/sw.js': 'text/javascript', '/icon-180.png': 'image/png', '/icon-192.png': 'image/png', '/icon-512.png': 'image/png', '/icon.svg': 'image/svg+xml' };
    if (req.method === 'GET' && STATIC[p]) { const f = [path.join(__dirname, 'public', p), path.join(__dirname, '..', 'pwa', p)].find(x => fs.existsSync(x)); if (!f) return send(res, 404, { error: 'Not found' });
      res.writeHead(200, { 'Content-Type': STATIC[p], 'Cache-Control': p === '/sw.js' ? 'no-cache' : 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' }); return res.end(fs.readFileSync(f)); }
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) { if (!APP) return send(res, 500, 'index.html is missing. Copy the built app to server/public/index.html.', 'text/plain'); return send(res, 200, fs.readFileSync(APP), 'text/html'); }
    if (p === '/api/ping') return send(res, 200, { ok: true, access: who || 'none', version: state.version, time: manila() });
    if (!who) return send(res, 401, { error: 'Wrong or missing key' });

    // ----- time clock (phones with the clock key, or any office device) -----
    if (p === '/api/roster' && req.method === 'GET') {
      const d = state.data || {}, today = manila().date;
      return send(res, 200, { company: d.settings?.company || '', today, time: manila().time, people: (d.employees || []).filter(e => e.active !== false && e.pinHash).map(e => { const r = (d.attendance || []).find(a => a.emp === e.code && a.date === today);
        return { code: e.code, name: e.name, role: e.role, status: r ? (r.type && r.type !== 'Work' ? 'on leave' : r.out ? 'done ' + r.out : 'in since ' + r.in) : 'not in yet' }; }) });
    }
    if (p === '/api/clock' && req.method === 'POST') {
      const b = await readBody(req, 1e5), d = state.data; if (!d) return send(res, 400, { error: 'No data on the server yet' });
      const e = (d.employees || []).find(x => x.code === b.emp && x.active !== false); if (!e || !e.pinHash) return send(res, 404, { error: 'Unknown employee' });
      const f = fails[e.code] ||= { n: 0, until: 0 }; if (Date.now() < f.until) return send(res, 429, { error: 'Too many wrong PINs. Wait 10 minutes or ask the office.' });
      if (hashPw(String(b.pin || ''), e.pinSalt) !== e.pinHash) { if (++f.n >= 5) { f.until = Date.now() + 600e3; f.n = 0; } log(req, { clockFail: e.code }); return send(res, 403, { error: 'Wrong PIN' }); }
      f.n = 0; const { date, time } = manila(); d.attendance ||= []; let r = d.attendance.find(a => a.emp === e.code && a.date === date), action;
      const where = typeof b.lat === 'number' ? { lat: +b.lat.toFixed(5), lng: +b.lng.toFixed(5), acc: Math.round(b.acc || 0) } : null;
      if (!r) { r = { emp: e.code, date, in: time, out: '', src: 'Phone', inAt: where }; d.attendance.push(r); action = 'in'; }
      else if (r.type && r.type !== 'Work') action = 'leave';
      else if (!r.out) { r.out = time; r.outAt = where; action = 'out'; }
      else action = 'done';
      if (action === 'in' || action === 'out') { state.version++; state.updated = new Date().toISOString(); persist(); log(req, { clock: e.code, action, time, where }); }
      return send(res, 200, { action, name: e.name, in: r.in, out: r.out, version: state.version });
    }
    if (who !== 'office') return send(res, 403, { error: 'This key can only use the time clock' });

    // ----- shared data (office key) -----
    if (p === '/api/version') return send(res, 200, { version: state.version, updated: state.updated });
    if (p === '/api/clock-key') return send(res, 200, { key: CLOCK_KEY });
    if (p === '/api/state' && req.method === 'GET') return send(res, 200, state);
    if (p === '/api/state' && req.method === 'POST') {
      const b = await readBody(req);
      if (state.data && b.base !== state.version) return send(res, 409, { error: 'Changed by someone else', version: state.version });
      if (!state.data) state.data = {};
      for (const [k, v] of Object.entries(b.changes || {})) state.data[k] = v;
      state.version++; state.updated = new Date().toISOString(); persist(); log(req, { saved: Object.keys(b.changes || {}) });
      return send(res, 200, { version: state.version });
    }
    if (p === '/api/photos' && req.method === 'GET') return send(res, 200, { keys: fs.readdirSync(path.join(DATA, 'photos')).map(f => Buffer.from(f.replace(/\.txt$/, ''), 'base64url').toString()) });
    if (p === '/api/photo' && req.method === 'GET') { const k = url.searchParams.get('k') || '', f = photoFile(k); return fs.existsSync(f) ? send(res, 200, { k, v: fs.readFileSync(f, 'utf8') }) : send(res, 404, { error: 'No photo' }); }
    if (p === '/api/photo' && req.method === 'PUT') { const b = await readBody(req, 8e6); if (!b.k) return send(res, 400, { error: 'Missing key' }); const f = photoFile(String(b.k)); if (b.v) fs.writeFileSync(f, String(b.v)); else if (fs.existsSync(f)) fs.unlinkSync(f); return send(res, 200, { ok: true }); }
    return send(res, 404, { error: 'Not found' });
  } catch (e) { console.error(e); return send(res, 500, { error: 'Server error' }); }
});
server.listen(PORT, () => console.log(`Warehouse server on port ${PORT}, data in ${DATA}, version ${state.version}`));
