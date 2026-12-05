'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createApp, normalizeConfig } = require('./server.cjs');

test('桌面适配：独立配置、原生选择和原生打开文件夹', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'viewer-desktop-test-'));
  const configPath = path.join(dir, 'config.json');
  fs.writeFileSync(configPath, JSON.stringify(normalizeConfig({ thumbnailSize: 240, pageSize: 9, compactMode: true, sidebarWidth: 320 })));
  fs.writeFileSync(path.join(dir, '测试图片.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=', 'base64');
  fs.writeFileSync(path.join(dir, '位图.png'), png);
  let picked = false, revealed = '';
  const viewer = createApp({
    configPath,
    chooseFolder: async () => { picked = true; return dir; },
    revealFile: file => { revealed = file; }
  });
  const { origin, token } = await viewer.start();
  const api = async (endpoint, body) => {
    const res = await fetch(origin + endpoint, { method: body === undefined ? 'GET' : 'POST', headers: { 'X-Viewer-Token': token, 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: res.status, data: await res.json() };
  };
  try {
    const settingsRes = await api('/api/settings');
    assert.equal(settingsRes.status, 200);
    const settings = settingsRes.data;
    assert.equal(settings.config.thumbnailSize, 240);
    assert.equal(settings.config.compactMode, true);
    assert.equal(settings.config.sidebarWidth, 320);
    assert.equal(settings.configPath, configPath);
    assert.equal((await api('/api/choose-folder', {})).data.root, dir); assert.ok(picked);
    const fileAsRoot = await api('/api/scan', { root: path.join(dir, '位图.png') });
    assert.equal(fileAsRoot.status, 400);
    assert.match(fileAsRoot.data.error, /文件夹/);
    await api('/api/scan', { root: dir });
    let data;
    for (let i = 0; i < 50; i++) { data = (await api('/api/data')).data; if (data.job.status === 'ready') break; await new Promise(r => setTimeout(r, 20)); }
    assert.equal(data.snapshot.files.length, 2);
    const svgFile = data.snapshot.files.find(f => f.extension === '.svg');
    await api('/api/reveal', { id: svgFile.id });
    assert.equal(revealed, path.join(dir, '测试图片.svg'));
    viewer.setWindowBounds({ width: 1200, height: 800, x: 100, y: 120, maximized: false });
    await api('/api/settings', { pageSize: 17 });
    const persisted = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    assert.equal(persisted.pageSize, 17);
    assert.deepEqual(persisted.recentFolders, [await fs.promises.realpath(dir)]);
    assert.deepEqual(persisted.windowBounds, { width: 1200, height: 800, x: 100, y: 120, maximized: false });
    const logo = await fetch(origin + '/assets/brand.png?token=' + token);
    assert.equal(logo.status, 200); assert.equal(logo.headers.get('content-type'), 'image/png');
    assert.equal(Buffer.from(await logo.arrayBuffer()).length, fs.statSync(path.join(__dirname, 'assets', 'brand.png')).size);
  } finally {
    await new Promise(r => viewer.server.close(r));
    assert.ok(path.resolve(dir).startsWith(path.resolve(os.tmpdir()) + path.sep));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
