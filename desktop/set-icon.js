// electron-builder afterPack hook: puts the app icon and name into the Windows .exe
// without needing Wine (so the installer can be built on Linux or Mac too).
const fs = require('fs'), path = require('path');
exports.default = async ctx => {
  if (ctx.electronPlatformName !== 'win32') return;
  const ResEdit = await import('resedit'); const { NtExecutable, NtExecutableResource, Resource, Data } = ResEdit.default || ResEdit;
  const name = ctx.packager.appInfo.productFilename, version = ctx.packager.appInfo.version;
  const exe = path.join(ctx.appOutDir, name + '.exe');
  const pe = NtExecutable.from(fs.readFileSync(exe), { ignoreCert: true }), res = NtExecutableResource.from(pe);
  const ico = Data.IconFile.from(fs.readFileSync(path.join(__dirname, 'build', 'icon.ico')));
  const groups = Resource.IconGroupEntry.fromEntries(res.entries);
  const id = groups.length ? groups[0].id : 1, lang = groups.length ? groups[0].lang : 1033;
  Resource.IconGroupEntry.replaceIconsForResource(res.entries, id, lang, ico.icons.map(i => i.data));
  const vi = Resource.VersionInfo.fromEntries(res.entries)[0];
  if (vi) { const l = { lang: 1033, codepage: 1200 };
    vi.setStringValues(l, { FileDescription: 'Warehouse Management System', ProductName: 'Warehouse Management System', OriginalFilename: name + '.exe', InternalName: 'Warehouse', CompanyName: 'Warehouse', LegalCopyright: '' });
    const [a, b, c] = version.split('.').map(Number); vi.setFileVersion(a, b, c, 0, 1033); vi.setProductVersion(a, b, c, 0, 1033); vi.outputToResourceEntries(res.entries); }
  res.outputResource(pe); fs.writeFileSync(exe, Buffer.from(pe.generate()));
};
