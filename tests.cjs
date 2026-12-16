'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { createApp, normalizeConfig, readConfig } = require('./server.cjs');

test('首次启动、配置损坏备份与读取异常隔离', async t => {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'kaze-config-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const file=path.join(root,'config.json');
  assert.equal(readConfig(file).warning,'');
  assert.equal(fs.readdirSync(root).length,0);
  const broken=Buffer.from('{"theme":"light",');
  fs.writeFileSync(file,broken);
  const loaded=readConfig(file);
  const backup=fs.readdirSync(root).find(name=>name.endsWith('.bak'));
  assert.ok(backup && loaded.warning.includes(backup));
  assert.deepEqual(fs.readFileSync(path.join(root,backup)),broken);
  assert.deepEqual(fs.readFileSync(file),broken);
  const viewer=createApp({configPath:root});
  const {origin,token}=await viewer.start();
  t.after(()=>{viewer.server.closeAllConnections();viewer.server.close();});
  const res=await fetch(origin+'/api/settings',{method:'POST',headers:{'X-Viewer-Token':token,'Content-Type':'application/json'},body:'{}'});
  assert.equal(res.ok,false);
  assert.ok(fs.statSync(root).isDirectory());
});

test('递归扫描、中文路径、JSON 恢复与本机访问限制', async t => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'image-viewer-test-'));
  const configFile = path.join(fixture, 'config.json');
  const app = createApp({ configPath: configFile, onClose() {} });
  const { origin, token } = await app.start();
  async function api(endpoint, data, headers = {}) {
    const response = await fetch(origin + endpoint, { method: data === undefined ? 'GET' : 'POST', headers: { 'X-Viewer-Token': token, 'Content-Type': 'application/json', ...headers }, ...(data === undefined ? {} : { body: JSON.stringify(data) }) });
    return { status: response.status, data: await response.json() };
  }
  async function waitScan() {
    for (let i = 0; i < 100; i++) {
      const result = (await api('/api/data')).data;
      if (result.job.status !== 'scanning') return result;
      await new Promise(r => setTimeout(r, 30));
    }
    throw new Error('扫描未完成');
  }
  try {
    fs.mkdirSync(path.join(fixture, '中文 素材', '深层'), { recursive: true });
    fs.mkdirSync(path.join(fixture, '空目录'));
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=', 'base64');
    fs.writeFileSync(path.join(fixture, 'root.PNG'), png);
    fs.writeFileSync(path.join(fixture, '中文 素材', '一张 图片.png'), png);
    fs.writeFileSync(path.join(fixture, '中文 素材', '深层', 'icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="red"/></svg>');
    fs.writeFileSync(path.join(fixture, 'skip.txt'), 'not an image');
    await t.test('扫描所有层级并计算目录图片数量', async () => {
      assert.equal((await api('/api/scan', { root: fixture })).status, 202);
      const result = await waitScan();
      assert.equal(result.job.status, 'ready');
      assert.equal(result.snapshot.files.length, 3);
      assert.equal(result.snapshot.folders.length, 4);
      assert.equal(result.snapshot.folders[0].subtreeCount, 3);
      assert.ok(result.snapshot.files.some(f => f.relative === '中文 素材/一张 图片.png'));
    });
    await t.test('图片按登记的文件 ID 读取，禁止越界和跨站访问', async () => {
      const file = (await api('/api/data')).data.snapshot.files[0];
      const image = await fetch(origin + '/api/image?id=' + file.id + '&token=' + token);
      assert.equal(image.status, 200);
      assert.equal(image.headers.get('content-type'), 'image/png');
      assert.deepEqual(Buffer.from(await image.arrayBuffer()), png);
      assert.equal((await api('/api/image?id=../../secret')).status, 404);
      assert.equal((await fetch(origin + '/api/data')).status, 403);
      assert.equal((await api('/api/settings', { pageSize: 2 }, { Origin: 'https://example.org' })).status, 403);
      const badHostStatus = await new Promise((resolve, reject) => {
        const request = http.request(origin + '/api/settings', { headers: { Host: 'evil.example', 'X-Viewer-Token': token } }, response => { response.resume(); resolve(response.statusCode); });
        request.on('error', reject); request.end();
      });
      assert.equal(badHostStatus, 403);
    });
    await t.test('设置 JSON 保存、范围修正与只验证导入', async () => {
      const saved = (await api('/api/settings', { thumbnailSize: 999, pageSize: 7, selectedFolders: ['中文 素材'], background: 'light' })).data.config;
      assert.equal(saved.thumbnailSize, 420);
      assert.equal(saved.pageSize, 7);
      assert.equal(saved.root, fixture);
      assert.deepEqual(JSON.parse(fs.readFileSync(configFile, 'utf8')), saved);
      const before = fs.readFileSync(configFile, 'utf8');
      assert.equal((await api('/api/validate-settings', { root: 'nonexistent', pageSize: 24 })).data.config.pageSize, 24);
      assert.equal(fs.readFileSync(configFile, 'utf8'), before);
      const reload = createApp({configPath:configFile});
      const info = await reload.start();
      try {
        const response = await fetch(info.origin + '/api/settings?token=' + info.token);
        assert.deepEqual((await response.json()).config.selectedFolders, ['中文 素材']);
      } finally {
        reload.server.closeAllConnections();
        await new Promise(r => reload.server.close(r));
      }
    });
    await t.test('重新扫描保留选择；不存在路径不破坏当前清单', async () => {
      await api('/api/scan', { root: fixture });
      await waitScan();
      assert.deepEqual((await api('/api/settings')).data.config.selectedFolders, ['中文 素材']);
      assert.equal((await api('/api/scan', { root: path.join(fixture, 'missing') })).status, 400);
      assert.equal((await api('/api/data')).data.snapshot.files.length, 3);
    });
    await t.test('已扫描图片被替换后需要重新扫描，再读取新版', async () => {
      const original = (await api('/api/data')).data.snapshot.files.find(item => item.relative === 'root.PNG');
      fs.renameSync(path.join(fixture, 'root.PNG'), path.join(fixture, 'previous.tmp'));
      fs.writeFileSync(path.join(fixture, 'root.PNG'), png);
      const oldUrl = '/api/image?id=' + original.id + '&token=' + token;
      assert.equal((await fetch(origin + oldUrl)).status, 409);
      await assert.rejects(app.resolveCompressibleImage(original.id, png.length), { code: 'STALE_SCAN_FILE' });
      await api('/api/scan', { root: fixture });
      const fresh = (await waitScan()).snapshot.files.find(item => item.relative === 'root.PNG');
      const response = await fetch(origin + '/api/image?id=' + fresh.id + '&token=' + token);
      assert.equal(response.status, 200);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
    });
    await t.test('贴图在切换目录后仍按原扫描根读取，释放后无法读取', async () => {
      const data = (await api('/api/data')).data;
      const file = data.snapshot.files.find(item => item.relative === 'root.PNG');
      assert.equal(app.registerPinnedImage('missing'), null);
      const pin = app.registerPinnedImage(file.id);
      assert.ok(pin);
      const pathname = '/api/pin-image?id=' + pin;
      assert.equal((await fetch(origin + pathname)).status, 403);
      await api('/api/scan', { root: path.join(fixture, '空目录') });
      await waitScan();
      assert.equal((await fetch(origin + '/api/image?id=' + file.id + '&token=' + token)).status, 404);
      const response = await fetch(origin + pathname + '&token=' + token);
      assert.equal(response.status, 200);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
      app.releasePinnedImage(pin);
      assert.equal((await fetch(origin + pathname + '&token=' + token)).status, 404);
    });
    await t.test('空目录正确返回零张图片', async () => {
      await api('/api/scan', { root: path.join(fixture, '空目录') });
      const result = await waitScan();
      assert.equal(result.snapshot.files.length, 0);
      assert.equal(result.snapshot.folders.length, 1);
      assert.equal((await api('/api/settings')).data.config.selectedFolders, null);
    });
    await t.test('非法 JSON 配置类型有明确错误', async () => {
      assert.throws(() => normalizeConfig([]), /JSON/);
      assert.equal((await api('/api/validate-settings', [])).status, 400);
      assert.equal(normalizeConfig({ pageSize: -1 }).pageSize, 1);
      assert.equal(normalizeConfig({ pageSize: 900 }).pageSize, 500);
    });
    await t.test('多语言配置校验与语言包安全读取', async () => {
      assert.equal(normalizeConfig({}).language, 'zh-CN');
      assert.equal(normalizeConfig({}).interfaceTextSize, 'standard');
      assert.equal(normalizeConfig({ interfaceTextSize: 'extra' }).interfaceTextSize, 'extra');
      assert.deepEqual(normalizeConfig({ shortcuts: { pinImage: 'P', recenterImage: '', restoreSolo: 'Control+F' } }).shortcuts,
        { pinImage: 'P', recenterImage: '', restoreSolo: 'Control+Z' });
      assert.equal(normalizeConfig({}).thumbnailQuality, 'original');
      assert.equal(normalizeConfig({ thumbnailQuality: 'efficient' }).thumbnailQuality, 'efficient');
      assert.equal(normalizeConfig({ thumbnailQuality: 'unknown' }).thumbnailQuality, 'original');
      assert.equal(normalizeConfig({}).pinBorder, false);
      assert.equal(normalizeConfig({ pinBorder: true }).pinBorder, true);
      assert.equal(normalizeConfig({ pinBorder: 'true' }).pinBorder, false);
      assert.equal(normalizeConfig({ language: 'en-US' }).language, 'en-US');
      assert.equal(normalizeConfig({ language: 'ja-JP' }).language, 'ja-JP');
      assert.equal(normalizeConfig({ language: 'fr-FR' }).language, 'zh-CN');
      for (const lang of ['zh-CN', 'en-US', 'ja-JP']) {
        const res = await fetch(origin + `/locales/${lang}.json`);
        assert.equal(res.status, 200);
        const dict = await res.json();
        assert.ok(typeof dict.appTitle === 'string' && dict.appTitle.length > 0);
      }
      assert.equal((await fetch(origin + '/locales/%2e%2e%5cserver.cjs')).status, 403);
      assert.equal((await fetch(origin + '/pin')).status, 403);
      const pinPage = await fetch(origin + '/pin?token=' + token);
      assert.equal(pinPage.status, 200);
      assert.match(pinPage.headers.get('content-type'), /text\/html/);
    });
    await t.test('JSON 导出提供可下载附件，中文内容完整', async () => {
      const payload = { root: '中文目录', images: [{ name: '图片.png' }] };
      const exported = await api('/api/export', { name: 'image-manifest.json', data: payload });
      assert.equal(exported.status, 200);
      const response = await fetch(origin + exported.data.url);
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-disposition'), /attachment.*image-manifest.json/);
      assert.deepEqual(await response.json(), payload);
      assert.equal((await api('/api/export', { name: 'other.html', data: payload })).status, 400);
    });
    await t.test('分批扫描保持自然排序、文件编号和计数', async () => {
      const root = path.join(fixture, 'batch');
      fs.mkdirSync(root);
      const names = Array.from({length: 33}, (_, i) => 'img-' + (i+1) + '.png');
      for (const name of [...names].reverse()) fs.writeFileSync(path.join(root, name), png);
      fs.writeFileSync(path.join(root, 'img-10.txt'), 'skip');
      await api('/api/scan', { root });
      const {snapshot, job} = await waitScan();
      assert.equal(job.status, 'ready');
      assert.equal(snapshot.folders[0].directImageCount, names.length);
      assert.deepEqual(snapshot.files.map(f=>f.name), names);
      assert.deepEqual(snapshot.files.map(f=>f.id), names.map((_,i)=>job.id+'-'+i));
    });
  } finally {
    await new Promise(r => app.server.close(r));
    // Only remove the known fixture created above in the operating-system temp folder.
    assert.ok(path.resolve(fixture).startsWith(path.resolve(os.tmpdir()) + path.sep));
    fs.rmSync(fixture, { recursive: true, force: true });
  }
});

test('Windows 只读配置写入失败后可重试，旧偏好保留', {skip:process.platform!=='win32'}, async t => {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'kaze-readonly-'));
  const configPath=path.join(root,'config.json');
  const original=JSON.stringify({language:'ja-JP',shortcuts:{pinImage:'P'}});
  fs.writeFileSync(configPath,original);
  const viewer=createApp({configPath});
  t.after(()=>{
    viewer.server.closeAllConnections();
    viewer.server.close();
    fs.chmodSync(configPath,0o600);
    fs.rmSync(root,{recursive:true,force:true});
  });
  const {origin,token}=await viewer.start();
  const save=()=>fetch(origin+'/api/settings',{method:'POST',headers:{'X-Viewer-Token':token,'Content-Type':'application/json'},body:JSON.stringify({theme:'light'})});
  fs.chmodSync(configPath,0o444);
  assert.equal((await save()).ok,false);
  assert.equal(fs.readFileSync(configPath,'utf8'),original);
  fs.chmodSync(configPath,0o600);
  assert.equal((await save()).ok,true);
  const {config}=readConfig(configPath);
  assert.equal(config.theme,'light');
  assert.equal(config.language,'ja-JP');
  assert.equal(config.shortcuts.pinImage,'P');
});
