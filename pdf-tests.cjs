'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp, normalizeConfig } = require('./server.cjs');

test('PDF 默认关闭，旧 JSON 兼容，关闭时重置 PDF 格式筛选', () => {
  assert.equal(normalizeConfig({}).includePDF, false);
  assert.equal(normalizeConfig({ includePDF: 'true' }).includePDF, false);
  assert.equal(normalizeConfig({ includePDF: true, extension: '.pdf' }).extension, '.pdf');
  assert.equal(normalizeConfig({ includePDF: false, extension: '.pdf' }).extension, 'all');
  assert.deepEqual(normalizeConfig({ selectedFolders: ['中文目录'], pageSize: 18 }).selectedFolders, ['中文目录']);
});

test('图片和 PDF 分别计数，文档访问受保护，PDF 引擎本地离线加载，设置可恢复', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'viewer-pdf-test-'));
  const viewer = createApp({ configPath: path.join(dir, 'settings.json') });
  const { origin, token } = await viewer.start();
  const get = url => fetch(origin + url, { headers: { 'X-Viewer-Token': token } });
  const post = async (url, data) => (await fetch(origin + url, { method: 'POST', headers: { 'X-Viewer-Token': token, 'Content-Type': 'application/json' }, body: JSON.stringify(data) })).json();
  try {
    assert.equal((await (await get('/api/settings')).json()).config.includePDF, false);
    fs.mkdirSync(path.join(dir, '文档'));
    const pdf = '%PDF-1.7\nFixture';
    fs.writeFileSync(path.join(dir, '文档', '中文 文档.PDF'), pdf);
    fs.writeFileSync(path.join(dir, '图片.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
    await post('/api/scan', { root: dir });
    let data;
    for (let i = 0; i < 100; i++) { data = await (await get('/api/data')).json(); if (data.job.status === 'ready') break; await new Promise(r => setTimeout(r, 20)); }
    assert.equal(data.snapshot.files.length, 2);
    assert.equal(data.snapshot.folders[0].subtreeCount, 2);
    assert.equal(data.snapshot.folders[0].subtreeImageCount, 1);
    assert.equal(data.snapshot.folders.find(f => f.id === '文档').directImageCount, 0);
    const document = data.snapshot.files.find(f => f.extension === '.pdf');
    assert.equal((await fetch(origin + '/api/image?id=' + document.id)).status, 403);
    const served = await get('/api/image?id=' + document.id);
    assert.equal(served.headers.get('content-type'), 'application/pdf');
    assert.equal(await served.text(), pdf);
    for (const resource of ['/pdf-preview.js', '/vendor/pdfjs/build/pdf.mjs', '/vendor/pdfjs/build/pdf.worker.mjs', '/vendor/pdfjs/cmaps/UniGB-UCS2-H.bcmap', '/vendor/pdfjs/wasm/openjpeg.wasm']) {
      const response = await fetch(origin + resource);
      assert.equal(response.status, 200, resource);
      assert.ok((await response.arrayBuffer()).byteLength > 0);
    }
    assert.equal((await fetch(origin + '/vendor/pdfjs/%2e%2e%5cserver.cjs')).status, 403);
    await post('/api/settings', { includePDF: true, extension: '.pdf' });
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'))).includePDF, true);
    const reloaded = createApp({ configPath: path.join(dir, 'settings.json') });
    const info = await reloaded.start();
    try { assert.equal((await (await fetch(info.origin + '/api/settings?token=' + info.token)).json()).config.includePDF, true); }
    finally { await new Promise(r => reloaded.server.close(r)); }
  } finally {
    await new Promise(r => viewer.server.close(r));
    assert.ok(path.resolve(dir).startsWith(path.resolve(os.tmpdir()) + path.sep));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
