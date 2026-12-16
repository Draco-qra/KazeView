'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const asar = require('@electron/asar');
const args = process.argv.slice(2);
const packageOnly = args.includes('--package-only');
const output = path.resolve(__dirname, args.find(arg => arg !== '--package-only') || require('./package.json').build.directories.output);
const archive = path.join(output, 'win-unpacked', 'resources', 'app.asar');
const packageInfo = JSON.parse(asar.extractFile(archive, 'package.json').toString());
assert.equal(packageInfo.version, require('./package.json').version);
assert.equal(packageInfo.author, require('./package.json').author);
assert.equal(require('./package-lock.json').packages[''].version,packageInfo.version);
const allowed=new Set(require('./package.json').build.files.concat('package.json'));
for(const entry of asar.listPackage(archive)){
  const name=entry.replaceAll('\\','/').replace(/^\//,'');
  if(asar.statFile(archive,path.normalize(name)).files)continue;
  assert.ok(allowed.has(name)||name.startsWith('vendor/')||/^locales\/(zh-CN|en-US|ja-JP)\.json$/.test(name),'Unexpected entry: '+name);
}
const files = ['LICENSE', 'config.example.json', 'index.html', 'server.cjs', 'png-optimize.cjs', 'desktop.cjs', 'preload.cjs', 'pdf-preview.js', 'gif-copy-worker.mjs', 'vendor/gifenc/gifenc.esm.js', 'vendor/gifenc/LICENSE.md', 'pin.html', 'locales/zh-CN.json', 'locales/en-US.json', 'locales/ja-JP.json', 'build-info.json', 'assets/brand.png', 'assets/icon.ico', 'vendor/pdfjs/build/pdf.mjs', 'vendor/pdfjs/build/pdf.worker.mjs', 'vendor/pdfjs/cmaps/UniGB-UCS2-H.bcmap', 'vendor/pdfjs/wasm/openjpeg.wasm', 'vendor/pdfjs/LICENSE'];
assert.ok(Number.isFinite(Date.parse(JSON.parse(asar.extractFile(archive, 'build-info.json')).builtAt)));
const hashes = {};
for (const relative of files) {
  const packaged = asar.extractFile(archive, path.normalize(relative));
  assert.deepEqual(packaged, fs.readFileSync(path.join(__dirname, relative)), relative);
  hashes[relative] = crypto.createHash('sha256').update(packaged).digest('hex');
}
assert.ok(!asar.listPackage(archive).some(file => path.basename(file) === 'config.json'), 'personal config must not be packaged');
const config = JSON.parse(asar.extractFile(archive, 'config.example.json'));
assert.equal(config.includePDF, false);
assert.equal(config.keepLightTransform, false);
assert.equal(config.autoRefresh, false);
assert.equal(config.comparePicker, 'thumbnails');
assert.equal(config.fullscreenMode, 'fit');
assert.equal(config.language, 'zh-CN');
assert.equal(config.root, '');
assert.equal(config.search, '');
assert.equal(config.selectedFolders,null);
assert.equal(config.windowBounds??null,null);
assert.deepEqual(config.favoriteFolders, []);
assert.deepEqual(config.favoriteViews, []);
assert.deepEqual(config.recentFolders ?? [], []);
const { build } = require('./package.json');
const binaries = [build.win.artifactName, path.join('win-unpacked', build.productName + '.exe')].map(relative => {
  const file = path.join(output, relative);
  const buffer = fs.readFileSync(file);
  assert.equal(buffer.toString('ascii', 0, 2), 'MZ');
  const offset = buffer.readUInt32LE(0x3c);
  assert.equal(buffer.readUInt16LE(offset + 24 + 68), 2, 'GUI subsystem');
  return { file: path.relative(__dirname, file), bytes: buffer.length, subsystem: 'Windows GUI (2)', sha256: crypto.createHash('sha256').update(buffer).digest('hex') };
});
if (packageOnly) {
  console.log(JSON.stringify({ version: packageInfo.version, binaries, checkedFiles: files.length }, null, 2));
} else {
  const tree = JSON.parse(fs.readFileSync(path.join(__dirname, 'qa-tree-v1.3/results.json')));
  assert.equal(tree.ok, true);
  assert.equal(tree.sourceId,require('./tools/qa-source-id.cjs')(),'Source changed. Run folder-tree-qa.cjs again.');
  const result = { version: packageInfo.version, binaries, checkedFiles: files, hashes, interfaceChecks: tree.checks };
  fs.mkdirSync(path.join(__dirname,'qa'),{recursive:true});
  fs.writeFileSync(path.join(__dirname, 'qa/release-verification.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ version: result.version, binaries, checkedFiles: files.length, interfaceChecks: result.interfaceChecks.length }, null, 2));
}
