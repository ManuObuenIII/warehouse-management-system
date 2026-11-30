// Makes sheet/index.html (the "index" file in Apps Script) for Google Apps Script from the built index.html.
// The app is stored gzip-compressed as plain base64 text and unpacked in the browser, so nothing in the
// app's code can be changed by Apps Script, the code editor, or copy and paste on the way.
// Run from the wms folder: node sheet/make-app.js
const fs = require('fs'), zlib = require('zlib'), path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'));
const b64 = zlib.gzipSync(html, { level: 9 }).toString('base64').match(/.{1,100}/g).join('\n');
const stamp = 'index.html ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
const out = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Warehouse Management System</title>
</head>
<body style="margin:0;background:#07070a;color:#fff;font:16px system-ui,sans-serif">
<p id="wms-loading" style="margin:40px">Loading the warehouse app... <span style="opacity:.5">(${stamp})</span></p>
<!-- The whole app, compressed. Do not edit the lines below. Size check: ${html.length} -->
<script type="text/plain" id="wms-app">
${b64}
</script>
<script>
(function () {
  var msg = document.getElementById('wms-loading');
  function fail(t) { msg.style.color = '#ff8a9a'; msg.textContent = 'The app could not start: ' + t + '. Copy index.html again, paste it over the old one, save, and deploy a new version.'; }
  if (typeof DecompressionStream === 'undefined') { fail('this browser is too old. Please update Chrome, Edge or Safari'); return; }
  try {
    var b = atob(document.getElementById('wms-app').textContent.replace(/\\s+/g, '')), u = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text().then(function (html) {
      if (html.length < ${Math.floor(html.length * 0.98)}) { fail('the file is incomplete'); return; }
      window.WMS_LOADER = '${stamp}'; document.open(); document.write(html); document.close();
    }, function (e) { fail('the file is damaged (' + e.message + ')'); });
  } catch (e) { fail('the file is damaged (' + e.message + ')'); }
})();
</script>
</body>
</html>
`;
fs.writeFileSync(path.join(__dirname, 'index.html'), out);
console.log(`built sheet/index.html (${out.length} bytes)`);
