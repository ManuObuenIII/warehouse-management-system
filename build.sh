#!/bin/sh
# Bundles src/ into one self-contained index.html
cd "$(dirname "$0")"
{
cat <<'EOF'
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#07070a">
<title>Warehouse Management System</title>
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon-192.png">
<link rel="apple-touch-icon" href="icon-180.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600&display=swap">
<style>
EOF
cat src/style.css
cat <<'EOF'
</style>
</head>
<body>
<div id="login"></div>
<div class="app" id="app">
<nav class="side" aria-label="Main">
<div class="brand"><svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><path d="M3 12 15 5l12 7v14H3z" fill="#ff2e7e"/><rect x="8" y="15" width="6" height="5" fill="#fff"/><rect x="16" y="15" width="6" height="5" fill="#fff"/><rect x="12" y="21" width="6" height="5" fill="#fff"/></svg>Warehouse</div>
<div id="nav"></div>
</nav>
<div class="scrim" data-act="menu-close"></div>
<div class="mainwrap" style="min-width:0">
<div class="main tbwrap"><div class="topbar">
<button class="btn hamb" data-act="menu" aria-label="Open menu"><svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
<div class="gsearch"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2" fill="none"/><path d="m20 20-4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><input type="search" id="gq" placeholder="Search items, customers, PO, SO, DR, invoice…" autocomplete="off" aria-label="Search everything"><div id="gres"></div></div>
<div class="qnew"><button class="btn pri" data-act="qnew" aria-haspopup="true"><svg width="18" height="18" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg><span class="lbl">New</span></button><div id="qmenu"></div></div>
<div class="uchip" id="uchip"></div>
</div></div>
<main class="main" id="main"></main>
</div>
<nav class="bnav" id="bnav" aria-label="Quick"></nav>
</div>
<script>
// shows any start-up error on screen, so it can be reported
window.addEventListener('error', function (e) { var b = document.getElementById('booterr'); if (!b) { b = document.createElement('div'); b.id = 'booterr'; b.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:99999;background:#3a0d12;color:#fff;border:1px solid #ff5a52;border-radius:10px;padding:12px 14px;font:14px/1.4 system-ui,sans-serif;white-space:pre-wrap'; (document.body || document.documentElement).appendChild(b); }
  b.textContent = 'The app hit an error: ' + (e.message || e.error) + (e.lineno ? ' (line ' + e.lineno + ')' : '') + (window.WMS_LOADER ? ' [' + window.WMS_LOADER + ']' : ' [unpacked file]') + '\nPlease send a screenshot of this box.'; });
</script>
<script>
{
EOF
cat src/core.js src/pwa.js src/art.js src/seed.js src/ui.js src/dashboard.js src/catalog.js src/purchasing.js src/sales.js src/billing.js src/masters.js src/report.js src/ext.js src/ext2.js src/ext3.js src/ext4.js src/ext5.js src/ext6.js src/sync.js src/auth.js src/ext7.js src/main.js
cat <<'EOF'
}
</script>
</body>
</html>
EOF
} > index.html
echo "built index.html ($(wc -c < index.html) bytes)"
mkdir -p server/public && cp index.html server/public/index.html && cp pwa/* server/public/
node sheet/make-app.js
