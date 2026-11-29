const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../scripts/main.js'), 'utf8');
const deb = 'https://github.com/VoxelChatApp/voxel-download-page/releases/download/v1.0.142/Voxel-1.0.142-amd64.deb';
const appimage = 'https://github.com/VoxelChatApp/voxel-download-page/releases/download/v1.0.142/Voxel-1.0.142-x86_64.AppImage';
function page(userAgent) {
  const element = () => ({ attrs: {}, textContent: '', setAttribute(k,v) { this.attrs[k]=v; }, getAttribute(k) { return k === 'href' ? this.href : this.attrs[k]; }, addEventListener(_e,fn) { this.click=fn; } });
  const ids = Object.fromEntries(['primaryDownloadTitle','primaryDownloadSub','primaryDownloadIcon','primaryDownloadBtn'].map(id=>[id,element()]));
  const header = element(), sticky = element(), tag = element(), image = element(); image.href = appimage;
  let downloads = 0;
  const context = vm.createContext({ window: { navigator: { userAgent, platform: userAgent }, location: {} }, console,
    document: { addEventListener() {}, getElementById: id=>ids[id],
      querySelector: selector=>selector === '.sticky-cta-tag' ? tag : null,
      querySelectorAll: selector=>selector.includes('a[download$=".exe"]') ? [header,sticky].filter(a=>a.attrs.download?.endsWith('.exe')) : selector.includes('.header-actions') ? [header,sticky] : [image],
      createElement() { downloads++; return element(); } },
    fetch: async()=>({ok:true,json:async()=>({tag_name:'v1.0.999', assets:[{name:'Voxel-Setup-1.0.999.exe',browser_download_url:'https://example.test/Voxel-Setup-1.0.999.exe',size:24000000}]})}), setTimeout() {} });
  vm.runInContext(source,context);
  return { ids,header,sticky,tag,image,downloads:()=>downloads,run:code=>vm.runInContext(code,context) };
}
test('a Windows release never replaces Linux primary, header or sticky downloads', async()=>{
  const p=page('Linux x86_64'); p.run('detectUserPlatform()'); await p.run('fetchLatestRelease()');
  for(const link of [p.ids.primaryDownloadBtn,p.header,p.sticky]) { assert.equal(link.href,deb);assert.equal(link.attrs.download,'Voxel-1.0.142-amd64.deb'); }
  assert.equal(p.tag.textContent,'Linux • v1.0.142');
});
test('AppImage click keeps its original file instead of triggering the Windows download',()=>{
  const p=page('Linux');p.run('setupDownloadRedirects()');
  p.image.click({preventDefault(){throw Error('Linux download intercepted');}});
  assert.equal(p.downloads(),0);
});
test('Windows and Android still use their own packages',async()=>{
  const windows=page('Windows');await windows.run('fetchLatestRelease()');
  assert.match(windows.ids.primaryDownloadBtn.href,/Voxel-Setup-1\.0\.999\.exe$/);
  const android=page('Android Linux');await android.run('fetchLatestRelease()');
  assert.match(android.ids.primaryDownloadBtn.href,/Voxel-Android-1\.0\.8\.apk$/);
});
test('Linux redirects agree across Nginx, Apache and Vercel',()=>{
  for(const file of ['nginx.conf','.htaccess','vercel.json']) {
    const text=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
    assert.ok(text.includes(deb));assert.ok(text.includes(appimage));
    assert.ok(!text.includes('Voxel-1.0.129'));
  }
});
test('the current homepage offers Linux packages alongside the current Windows installer',()=>{
  const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  const card=html.match(/<div class="pf"[^>]*><span class="badge">LNX[\s\S]*?<\/div>/)?.[0];
  assert.ok(card);assert.ok(card.includes(deb));assert.ok(card.includes(appimage));assert.ok(!card.includes('.tar.gz'));
  assert.ok(html.includes('Voxel-Setup-1.0.143.exe'));
});
