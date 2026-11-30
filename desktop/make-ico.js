// Makes build/icon.ico from build/icon.png (Windows needs .ico for the exe and installer).
const fs = require('fs'), path = require('path');
const pngToIco = require('png-to-ico').default || require('png-to-ico');
pngToIco(path.join(__dirname, 'build', 'icon.png')).then(buf => fs.writeFileSync(path.join(__dirname, 'build', 'icon.ico'), buf));
