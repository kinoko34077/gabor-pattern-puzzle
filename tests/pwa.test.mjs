import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const read=(f)=>fs.readFileSync(path.join(root,f),'utf8');
test('PWAの設定・スコープ・オフライン構成が自己完結する',()=>{
  const manifest=JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.scope,'./');assert.ok(manifest.start_url.startsWith('./'));
  assert.equal(manifest.lang,'ja');assert.equal(manifest.name,'ガボールパターンパズル');
  assert.equal(manifest.display,'standalone');
  assert.equal(manifest.icons.filter(i=>i.purpose==='maskable').length,2);
  for(const icon of manifest.icons)assert.ok(fs.statSync(path.join(root,icon.src)).size>100);
  const sw=read('service-worker.js');
  for(const file of ['index.html','manifest.webmanifest','dist/main.js','dist/game.js','dist/gabor.js','dist/render.js','dist/layout.js','dist/palette.js','dist/viewport.js','dist/settings.js']){
    assert.ok(sw.includes(file),`Missing offline asset ${file}`);
    assert.ok(fs.existsSync(path.join(root,file)));
  }
  assert.ok(sw.includes('self.registration.scope'));
  const html=read('index.html');
  assert.ok(html.includes('manifest.webmanifest'));
  assert.ok(html.includes('rel="apple-touch-icon" sizes="180x180" href="./icons/apple-touch-icon.png"'));
  const touch=fs.readFileSync(path.join(root,'icons/apple-touch-icon.png'));
  assert.equal(touch.readUInt32BE(16),180);
  assert.equal(touch.readUInt32BE(20),180);
  assert.ok(sw.includes('./icons/apple-touch-icon.png'));
  assert.ok(html.includes('<title>ガボールパターンパズル</title>'));
  assert.match(html,/serviceWorker\.register\(\s*'\.\/service-worker\.js'\s*,\s*\{\s*scope\s*:\s*'\.\/'\s*\}\s*\)/);
  assert.ok(html.includes('src="./dist/main.js"'));
});
