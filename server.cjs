'use strict';
const http = require('node:http');
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const packageInfo = require('./package.json');
const { spawn, execFile } = require('node:child_process');

const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.bmp': 'image/bmp', '.svg': 'image/svg+xml', '.avif': 'image/avif', '.ico': 'image/x-icon', '.tif': 'image/tiff', '.tiff': 'image/tiff', '.pdf': 'application/pdf' };
const SHORTCUT_OPTIONS = {"pinImage":["T","P","K",""],"recenterImage":["Home","C","J",""],"restoreSolo":["Control+Z","Control+Shift+Z","U",""]};
const DEFAULTS = {
  version: 1,
  root: '',
  selectedFolders: null,
  thumbnailSize: 180,
  pageSize: 60,
  sort: 'path',
  fit: 'contain',
  background: 'checker',
  theme: 'dark',
  language: 'zh-CN',
  pinBorder: false,
  comparePicker: 'thumbnails',
  keepLightTransform: false,
  fullscreenMode: 'fit',
  autoRefresh: false,
  thumbnailQuality: 'original',
  interfaceTextSize: 'standard',
  shortcuts: Object.fromEntries(Object.entries(SHORTCUT_OPTIONS).map(([action, keys]) => [action, keys[0]])),
  search: '',
  searchScope: 'path',
  extension: 'all',
  includePDF: false,
  onlyMatchingFolders: false,
  compactMode: false,
  sidebarWidth: 265,
  favoriteFolders: [],
  favoriteViews: [],
  recentFolders: [],
  windowBounds: null
};
const CONFIG = path.join(__dirname, 'config.json');
const RUNTIME = path.join(__dirname, 'runtime.json');

function normalizePathList(list, limit) {
  if (!Array.isArray(list)) return [];
  const seen = new Map();
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || trimmed.length > 32768) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) seen.set(key, trimmed);
    if (seen.size >= limit) break;
  }
  return [...seen.values()];
}

function normalizeWindowBounds(bounds) {
  if (!bounds || typeof bounds !== 'object' || Array.isArray(bounds)) return null;
  const width = Number(bounds.width), height = Number(bounds.height);
  const x = Number(bounds.x), y = Number(bounds.y);
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
  return {
    width: Math.max(940, Math.min(7680, Math.round(width))),
    height: Math.max(640, Math.min(4320, Math.round(height))),
    x: Number.isFinite(x) ? Math.round(x) : null,
    y: Number.isFinite(y) ? Math.round(y) : null,
    maximized: bounds.maximized === true
  };
}

function normalizeFavoriteViews(input, favorites, thumbnailSize) {
  if (!Array.isArray(input)) return [];
  const favoritesByPath = new Map(favorites.map(folder => [folder.toLowerCase(), folder]));
  const views = new Map();
  for (const entry of input) {
    if (!entry || typeof entry.folder !== 'string') continue;
    const folder = favoritesByPath.get(entry.folder.trim().toLowerCase());
    if (!folder) continue;
    views.set(folder, {
      folder,
      selectedFolders: normalizeFolderSelection(entry.selectedFolders),
      sort: normalizeSort(entry.sort),
      thumbnailSize: thumbnailSize(entry.thumbnailSize),
      search: typeof entry.search === 'string' ? entry.search.slice(0, 500) : null,
      searchScope: typeof entry.search === 'string' ? normalizeSearchScope(entry.searchScope) : null,
    });
  }
  return [...views.values()];
}

function normalizeFolderSelection(folders) {
  return Array.isArray(folders) ? [...new Set(folders.filter(id => typeof id === 'string'))] : null;
}

function normalizeSort(sort) {
  return ['path', 'name', 'newest', 'oldest', 'largest', 'smallest'].includes(sort) ? sort : 'path';
}

function normalizeSearchScope(scope) {
  return scope === 'name' ? 'name' : 'path';
}

function normalizeConfig(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('设置必须是 JSON 对象');
  const num = (v, d, min, max) => Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Math.round(Number(v)))) : d;
  const favoriteFolders = normalizePathList(input.favoriteFolders, 100);
  const thumbnailSize = size => num(size, 180, 80, 420);
  return {
    version: 1,
    root: typeof input.root === 'string' ? input.root : '',
    includePDF: input.includePDF === true,
    onlyMatchingFolders: input.onlyMatchingFolders === true,
    compactMode: input.compactMode === true,
    sidebarWidth: num(input.sidebarWidth, 265, 200, 520),
    favoriteFolders,
    favoriteViews: normalizeFavoriteViews(input.favoriteViews, favoriteFolders, thumbnailSize),
    recentFolders: normalizePathList(input.recentFolders, 10),
    selectedFolders: normalizeFolderSelection(input.selectedFolders),
    thumbnailSize: thumbnailSize(input.thumbnailSize),
    pageSize: num(input.pageSize, 60, 1, 500),
    sort: normalizeSort(input.sort),
    fit: input.fit === 'cover' ? 'cover' : 'contain',
    background: ['checker', 'dark', 'light'].includes(input.background) ? input.background : 'checker',
    theme: input.theme === 'light' ? 'light' : DEFAULTS.theme,
    language: ['zh-CN', 'en-US', 'ja-JP'].includes(input.language) ? input.language : DEFAULTS.language,
    pinBorder: input.pinBorder === true,
    comparePicker: input.comparePicker === 'list' ? 'list' : DEFAULTS.comparePicker,
    keepLightTransform: input.keepLightTransform === true,
    fullscreenMode: ['fit', 'original', 'fill'].includes(input.fullscreenMode) ? input.fullscreenMode : 'fit',
    autoRefresh: input.autoRefresh === true,
    thumbnailQuality: input.thumbnailQuality === 'efficient' ? 'efficient' : 'original',
    interfaceTextSize: ['large', 'extra'].includes(input.interfaceTextSize) ? input.interfaceTextSize : DEFAULTS.interfaceTextSize,
    shortcuts: Object.fromEntries(Object.entries(SHORTCUT_OPTIONS).map(([action, keys]) => {
      const assigned = input.shortcuts?.[action];
      return [action, keys.includes(assigned) ? assigned : keys[0]];
    })),
    search: typeof input.search === 'string' ? input.search.slice(0, 500) : '',
    searchScope: normalizeSearchScope(input.searchScope),
    extension: (input.extension === 'all' || Object.hasOwn(TYPES, input.extension)) && (input.extension !== '.pdf' || input.includePDF === true) ? input.extension : 'all',
    windowBounds: normalizeWindowBounds(input.windowBounds)
  };
}
function readConfig(configPath = CONFIG) {
  let bytes;
  try { bytes=fs.readFileSync(configPath); }
  catch(error) {
    if(error.code==='ENOENT')return {config:normalizeConfig({}),warning:''};
    return {config:normalizeConfig({}),readOnly:true,warning:'无法读取设置，已暂停写入。请检查文件权限后重新启动。'};
  }
  try {
    return {config:normalizeConfig(JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''))),warning:''};
  } catch {
    const backup=configPath+'.invalid-'+crypto.randomUUID()+'.bak';
    try { fs.writeFileSync(backup,bytes,{flag:'wx'}); }
    catch { return {config:normalizeConfig({}),readOnly:true,warning:'配置无效且无法备份，已暂停写入。'}; }
    return {config:normalizeConfig({}),warning:'配置无效，已恢复默认设置。原件已备份到 '+backup};
  }
}
function atomicJSON(file, data) {
  const temp = file + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(temp, file);
}
function powershell(script, timeout = 120000) {
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-STA', '-Command', script], { windowsHide: true, timeout, maxBuffer: 1024 * 1024 }, (err, stdout) => err ? reject(err) : resolve(stdout.trim()));
  });
}
async function chooseFolder() {
  const raw = await powershell("[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding; Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description = '选择需要浏览的图片根文件夹'; $d.ShowNewFolderButton = $false; $w = New-Object System.Windows.Forms.Form; $w.TopMost = $true; try { if ($d.ShowDialog($w) -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Write($d.SelectedPath) } } finally { $d.Dispose(); $w.Dispose() }");
  return raw;
}
function openBrowser(url) {
  const child = spawn('powershell.exe', ['-NoProfile', '-Command', `Start-Process '${url.replace(/'/g, "''")}'`], { windowsHide: true, stdio: 'ignore' });
  child.on('error', () => {});
}

const scannedIdentity = new WeakMap();

async function pathInsideRoot(root, target) {
  const real = await fsp.realpath(target);
  const relative = path.relative(root, real);
  if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
    throw Object.assign(new Error('图片已移出所选文件夹'), { code: 'OUTSIDE_SCAN_ROOT' });
  }
  return real;
}

function sameFile(a, b) {
  return !!a && a.ino !== 0n && a.ino === b.ino && a.dev === b.dev;
}

async function openScannedFile(root, file) {
  const target = path.join(root, file.relative);
  const real = await pathInsideRoot(root, target);
  const handle = await fsp.open(real, 'r');
  try {
    const stat = await handle.stat({ bigint: true });
    const current = await pathInsideRoot(root, target);
    const currentStat = await fsp.lstat(current, { bigint: true });
    if (!stat.isFile() || !currentStat.isFile() || !sameFile(scannedIdentity.get(file), stat) || !sameFile(stat, currentStat)) {
      throw Object.assign(new Error('文件已更新，请重新扫描'), { code: 'STALE_SCAN_FILE' });
    }
    return { handle, stat, real: current };
  } catch (error) {
    await handle.close();
    throw error;
  }
}

async function readOpenedFile(handle, size) {
  const bytes = Buffer.alloc(size);
  let offset = 0;
  while (offset < bytes.length) {
    const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, offset);
    if (!bytesRead) break;
    offset += bytesRead;
  }
  return bytes.subarray(0, offset);
}

const scanOrder = new Intl.Collator('zh-CN', { numeric: true });
const scanBatchSize = 8;
async function inspectEntry(root, dir, entry) {
  const abs = path.join(dir.abs, entry.name);
  const relative = path.relative(root, abs).split(path.sep).join('/');
  if (entry.isSymbolicLink()) return { relative, reason: '跳过目录链接或符号链接' };
  if (entry.isDirectory()) return { directory: { abs, relative, parent: dir.relative } };
  const ext = path.extname(entry.name).toLowerCase();
  if (!entry.isFile() || !TYPES[ext]) return null;
  try {
    const real = await pathInsideRoot(root, abs);
    const stat = await fsp.lstat(real, { bigint: true });
    return stat.isFile() ? { name: entry.name, relative, ext, stat } : null;
  } catch (e) {
    return { relative, reason: e.code || '无法读取' };
  }
}

async function scanRoot(root, job, current) {
  const folders = [], files = [], skipped = [], queue = [{ abs: root, relative: '', parent: null }];
  const check = () => { if (!current()) throw new Error('SCAN_CANCELLED'); };
  for (let q = 0; q < queue.length; q++) {
    check();
    const dir = queue[q];
    const folder = { id: dir.relative, parent: dir.parent, name: dir.relative ? path.basename(dir.abs) : path.basename(root) || root, directCount: 0, subtreeCount: 0, directImageCount: 0, subtreeImageCount: 0 };
    folders.push(folder);
    let entries;
    try {
      const currentDir = await pathInsideRoot(root, dir.abs);
      entries = await fsp.readdir(currentDir, { withFileTypes: true });
    }
    catch (e) { if (!dir.relative) throw e; skipped.push({ path: dir.relative || root, reason: e.code || '无法读取' }); continue; }
    entries.sort((a, b) => scanOrder.compare(a.name, b.name));
    // Bound filesystem work, then assign IDs and enqueue directories in sorted order.
    for (let i = 0; i < entries.length; i += scanBatchSize) {
      check();
      const batch = entries.slice(i, i + scanBatchSize);
      const results = await Promise.all(batch.map(entry => inspectEntry(root, dir, entry)));
      check();
      for (const item of results) {
        if (!item) continue;
        if (item.directory) { queue.push(item.directory); continue; }
        const { name, relative, ext, stat, reason } = item;
        if (reason) { skipped.push({ path: relative, reason }); continue; }
        const file = { id: job.id + '-' + files.length, name, relative, folder: dir.relative, extension: ext, size: Number(stat.size), modified: Number(stat.mtimeMs) };
        scannedIdentity.set(file, stat);
        files.push(file);
        folder.directCount++;
        if (ext !== '.pdf') folder.directImageCount++;
      }
    }
    job.folderCount = folders.length;
    job.imageCount = files.length;
    job.currentFolder = dir.relative || root;
  }
  const map = new Map(folders.map(f => [f.id, f]));
  for (let i = folders.length - 1; i >= 0; i--) {
    const f = folders[i];
    f.subtreeCount += f.directCount;
    f.subtreeImageCount += f.directImageCount;
    if (f.parent !== null) { map.get(f.parent).subtreeCount += f.subtreeCount; map.get(f.parent).subtreeImageCount += f.subtreeImageCount; }
  }
  return { root, folders, files, skipped, scannedAt: new Date().toISOString() };
}
function createApp(options = {}) {
  const configPath = options.configPath || CONFIG;
  const appInfo = { version: packageInfo.version, programPath: __dirname, ...options.appInfo, author: packageInfo.author };
  const loaded = options.loadedConfig || readConfig(configPath);
  let config = loaded.config;
  let snapshot = null, job = { id: 0, status: 'idle' }, fileMap = new Map(), picking = false;
  const exports = new Map();
  const pinnedImages = new Map();
  let thumbnailQueue = Promise.resolve();
  const token = crypto.randomBytes(24).toString('hex');
  let origin = '', server;
  function json(res, status, data) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); }
  async function body(req) {
    let bytes = 0, parts = [];
    for await (const part of req) { bytes += part.length; if (bytes > 5 * 1024 * 1024) throw new Error('JSON 文件过大（上限 5MB）'); parts.push(part); }
    return JSON.parse(Buffer.concat(parts).toString('utf8') || '{}');
  }
  function save() {
    if(loaded.readOnly)throw new Error(loaded.warning);
    atomicJSON(configPath, config);
  }
  let watcher = null, watchRoot = '', watchRevision = 0, scannedRevision = 0, lastChange = 0, watchError = '';
  let retryTimer = null, retries = 0;
  const retryDelays = options.watchRetryDelays || [3000, 10000, 30000];
  function stopWatching() {
    clearTimeout(retryTimer); retryTimer = null; retries = 0;
    if (watcher) watcher.close();
    watcher = null; watchRoot = ''; watchError = '';
  }
  function updateWatcher(manual = false) {
    const root = config.autoRefresh && snapshot?.root;
    if (!root) { stopWatching(); return; }
    if (root === watchRoot && (watcher || !manual)) return;
    stopWatching();
    watchRoot = root;
    scannedRevision = watchRevision;
    attachWatcher(root);
  }
  function watchFailed(root,error) {
    watchError=error.message;
    if (retries >= retryDelays.length) return;
    retryTimer=setTimeout(()=>{
      retryTimer=null;
      if(config.autoRefresh && watchRoot===root && snapshot?.root===root) attachWatcher(root);
    },retryDelays[retries++]);
    retryTimer.unref();
  }
  function attachWatcher(root) {
    try {
      const created = (options.watchDirectory || fs.watch)(root, { recursive: true, persistent: false }, (event, filename) => {
        if (watcher !== created) return;
        if (filename) {
          const changed = path.resolve(root, String(filename));
          const ignored = path.resolve(configPath);
          const key = v => process.platform === 'win32' ? v.toLowerCase() : v;
          if (key(changed) === key(ignored) || key(changed) === key(ignored + '.tmp')) return;
          if (event === 'change' && !TYPES[path.extname(changed).toLowerCase()]) return;
        }
        watchRevision++; lastChange = Date.now();
      });
      watcher = created;
      created.on('error', error => {
        if (watcher !== created) return;
        watcher=null; created.close(); watchFailed(root,error);
      });
      // Rescan once to pick up files written while the watcher was offline.
      if (retries) { watchRevision++; lastChange=Date.now(); }
      watchError=''; retries=0;
    } catch (error) { watchFailed(root,error); }
  }
  server = http.createServer(async (req, res) => {
    try {
      if (req.headers.host !== new URL(origin).host) return json(res, 403, { error: '不允许的主机' });
      const url = new URL(req.url, origin), endpoint = url.pathname;
      if (req.headers.origin && req.headers.origin !== origin) return json(res, 403, { error: '不允许跨站访问' });
      const isPublicAsset = ['/pdf-preview.js', '/gif-copy-worker.mjs', '/vendor/gifenc/gifenc.esm.js'].includes(endpoint) || endpoint.startsWith('/vendor/pdfjs/') || endpoint.startsWith('/locales/');
      if (!isPublicAsset && url.searchParams.get('token') !== token && req.headers['x-viewer-token'] !== token) return json(res, 403, { error: '访问令牌无效，请从启动工具重新打开' });
      if (isPublicAsset && req.method === 'GET') {
        const relative = endpoint === '/pdf-preview.js' ? 'pdf-preview.js' : decodeURIComponent(endpoint.slice(1));
        if (relative.split('/').some(segment => segment === '..' || segment.includes('\\'))) return json(res, 403, { error: '资源路径无效' });
        const abs = path.join(__dirname, relative);
        const resource = await fsp.stat(abs);
        if (!resource.isFile()) return json(res, 404, { error: '资源不存在' });
        const ext = path.extname(abs);
        res.writeHead(200, { 'Content-Type': ['.js', '.mjs'].includes(ext) ? 'text/javascript; charset=utf-8' : ext === '.json' ? 'application/json; charset=utf-8' : ext === '.wasm' ? 'application/wasm' : 'application/octet-stream', 'Content-Length': resource.size, 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' });
        const stream = fs.createReadStream(abs); stream.on('error', () => res.destroy()); return stream.pipe(res);
      }
      if (endpoint === '/' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; worker-src 'self' blob:; font-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'" });
        return fs.createReadStream(path.join(__dirname, 'index.html')).pipe(res);
      }
      if (endpoint === '/pin' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'" });
        return fs.createReadStream(path.join(__dirname, 'pin.html')).pipe(res);
      }
      if (endpoint === '/assets/brand.png' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' });
        const stream = fs.createReadStream(path.join(__dirname, 'assets', 'brand.png'));
        stream.on('error', () => res.destroy()); return stream.pipe(res);
      }
      if (endpoint === '/api/health') return json(res, 200, { ok: true });
      if (endpoint === '/api/export' && req.method === 'POST') {
        const input = await body(req);
        if (!['image-viewer-config.json', 'image-manifest.json', 'kazeview-preferences.json'].includes(input.name)) return json(res, 400, { error: '不支持的导出文件名' });
        const id = crypto.randomBytes(12).toString('hex');
        exports.set(id, { name: input.name, data: JSON.stringify(input.data, null, 2) + '\n' });
        while (exports.size > 4) exports.delete(exports.keys().next().value);
        return json(res, 200, { url: '/api/export-file?token=' + token + '&id=' + id });
      }
      if (endpoint === '/api/export-file' && req.method === 'GET') {
        const item = exports.get(url.searchParams.get('id'));
        if (!item) return json(res, 404, { error: '导出已过期，请重新点击导出' });
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="${item.name}"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        return res.end(item.data);
      }
      if (endpoint === '/api/settings' && req.method === 'GET') return json(res, 200, { config, configPath, shortcutOptions: SHORTCUT_OPTIONS, warning: loaded.warning, appInfo });
      if (endpoint === '/api/validate-settings' && req.method === 'POST') return json(res, 200, { config: normalizeConfig(await body(req)) });
      if (endpoint === '/api/settings' && req.method === 'POST') {
        const input = await body(req);
        config = normalizeConfig({ ...config, ...input, root: snapshot ? snapshot.root : config.root, windowBounds: config.windowBounds });
        save(); updateWatcher(); return json(res, 200, { config });
      }
      if (endpoint === '/api/choose-folder' && req.method === 'POST') {
        if (picking) return json(res, 409, { error: '文件夹选择窗口已经打开' });
        picking = true;
        try { return json(res, 200, { root: await (options.chooseFolder || chooseFolder)(config.root) }); }
        finally { picking = false; }
      }
      if (endpoint === '/api/changes' && req.method === 'GET') {
        return json(res, 200, { active: !!watcher, root: watchRoot, error: watchError, retry: retryTimer ? retries : 0,
          dirty: !!watcher && watchRevision > scannedRevision && Date.now() - lastChange >= 1200 });
      }
      if (endpoint === '/api/scan' && req.method === 'POST') {
        const input = await body(req);
        if (typeof input.root !== 'string' || !input.root.trim()) return json(res, 400, { error: '请选择文件夹或输入完整路径' });
        const root = await fsp.realpath(path.resolve(input.root.trim().replace(/^"|"$/g, '')));
        const stat = await fsp.stat(root);
        if (!stat.isDirectory()) return json(res, 400, { error: stat.isFile() ? '此路径是文件而不是文件夹，请选择或拖入文件夹' : '此路径不是文件夹' });
        const revisionAtStart = watchRevision;
        const active = job = { id: job.id + 1, status: 'scanning', folderCount: 0, imageCount: 0, currentFolder: root };
        scanRoot(root, active, () => job === active).then(result => {
          if (job !== active) return;
          snapshot = result;
          fileMap = new Map(result.files.map(f => [f.id, f]));
          const same = config.root.toLowerCase() === root.toLowerCase();
          config = normalizeConfig({ ...config, root, selectedFolders: same ? config.selectedFolders : null, recentFolders: [root, ...(config.recentFolders || [])] });
          active.status = 'ready';
          scannedRevision = revisionAtStart;
          updateWatcher(true);
          try { save(); } catch (e) { active.warning = '扫描已完成，但设置保存失败：' + e.message; }
        }).catch(e => { if (job === active) { active.status = 'error'; active.error = e.message; scannedRevision = revisionAtStart; } });
        return json(res, 202, active);
      }
      if (endpoint === '/api/cancel-scan' && req.method === 'POST') { job = { id: job.id + 1, status: snapshot ? 'ready' : 'idle' }; scannedRevision = watchRevision; return json(res, 200, { ok: true }); }
      if (endpoint === '/api/data' && req.method === 'GET') return json(res, 200, { job, ...(job.status === 'ready' ? { snapshot } : {}) });
      if ((endpoint === '/api/image' || endpoint === '/api/pin-image') && req.method === 'GET') {
        const id = url.searchParams.get('id');
        const entry = endpoint === '/api/pin-image' ? pinnedImages.get(id) : { root: snapshot?.root, file: fileMap.get(id) };
        if (!entry?.file || !entry.root) return json(res, 404, { error: '图片不存在或已重新扫描' });
        const { root, file } = entry;
        const thumbSize = Number(url.searchParams.get('thumbnail'));
        if (endpoint === '/api/image' && options.createThumbnail && [512, 1024, 1536].includes(thumbSize) &&
            ['.jpg', '.jpeg', '.png'].includes(file.extension)) {
          const thumbnail = thumbnailQueue.then(async () => {
            if (res.destroyed) return null;
            const { handle, stat } = await openScannedFile(root, file);
            try {
              if (stat.size > 24n * 1024n * 1024n) return null;
              const buffer = await options.createThumbnail(await readOpenedFile(handle, Number(stat.size)), thumbSize);
              return buffer?.length && BigInt(buffer.length) <= stat.size ? buffer : null;
            } finally {
              await handle.close();
            }
          }).catch(() => null);
          thumbnailQueue = thumbnail.then(() => {});
          const buffer = await thumbnail;
          if (res.destroyed) return;
          if (buffer) {
            res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': buffer.length, 'Cache-Control': 'private, max-age=120', 'X-Content-Type-Options': 'nosniff' });
            return res.end(buffer);
          }
        }
        const { handle, stat } = await openScannedFile(root, file);
        try {
          if (res.destroyed) return;
          const size = Number(stat.size);
          res.writeHead(200, { 'Content-Type': TYPES[file.extension], 'Content-Length': size, 'Cache-Control': endpoint === '/api/pin-image' ? 'no-store' : 'private, max-age=120', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'" });
          if (!size) return res.end();
          await pipeline(handle.createReadStream({ autoClose: false, end: size - 1 }), res);
        } finally {
          await handle.close();
        }
        return;
      }
      if (endpoint === '/api/reveal' && req.method === 'POST') {
        const input = await body(req), file = fileMap.get(input.id), root = snapshot?.root;
        if (!file || !root) return json(res, 404, { error: '文件不存在' });
        const { real: abs, handle } = await openScannedFile(root, file);
        await handle.close();
        if (options.revealFile) await options.revealFile(abs);
        else {
          const child = spawn('explorer.exe', [`/select,${abs}`], { windowsHide: true, detached: true, stdio: 'ignore' });
          child.on('error', () => {}); child.unref();
        }
        return json(res, 200, { ok: true });
      }
      if (endpoint === '/api/shutdown' && req.method === 'POST') {
        json(res, 200, { ok: true }); setTimeout(() => server.close(() => { if (options.onClose) options.onClose(); else process.exit(0); }), 100); return;
      }
      json(res, 404, { error: '未找到' });
    } catch (e) {
      if (e.code === 'OUTSIDE_SCAN_ROOT' && !res.headersSent) return json(res, 403, { error: e.message });
      if (e.code === 'STALE_SCAN_FILE' && !res.headersSent) return json(res, 409, { error: e.message });
      if (!res.headersSent) json(res, 400, { error: e.code === 'ENOENT' ? '文件夹或图片不存在，请检查路径或重新扫描' : e.code === 'EACCES' || e.code === 'EPERM' ? '没有权限读取此路径' : e.message }); else res.destroy();
    }
  });
  server.on('close', stopWatching);
  return {
    server,
    token,
    async resolveCompressibleImage(id, maxBytes) {
      const file = fileMap.get(id), root = snapshot?.root;
      if (!root || !file || !['.jpg', '.jpeg', '.png', '.webp'].includes(file.extension)) return null;
      const { handle, stat, real } = await openScannedFile(root, file);
      try {
        const size = Number(stat.size);
        const bytes = maxBytes !== undefined && size <= maxBytes ? await readOpenedFile(handle, size) : undefined;
        return { path: real, size, extension: file.extension, bytes };
      } finally {
        await handle.close();
      }
    },
    registerPinnedImage(id) {
      const file = fileMap.get(id);
      if (!snapshot || !file || file.extension === '.pdf') return null;
      const key = crypto.randomBytes(16).toString('hex');
      pinnedImages.set(key, { root: snapshot.root, file });
      return key;
    },
    releasePinnedImage: key => pinnedImages.delete(key),
    setWindowBounds: bounds => {
      config = normalizeConfig({ ...config, windowBounds: bounds });
      try { save(); } catch { }
    },
    start: (port = 0) => new Promise(resolve => server.listen(port, '127.0.0.1', () => { origin = `http://127.0.0.1:${server.address().port}`; resolve({ origin, token, url: origin + '/?token=' + token }); }))
  };
}
if (require.main === module) {
  (async () => {
    try {
      const old = JSON.parse(fs.readFileSync(RUNTIME, 'utf8'));
      if (/^http:\/\/127\.0\.0\.1:\d+$/.test(old.origin) && /^[a-f0-9]{48}$/.test(old.token)) {
        const response = await fetch(old.origin + '/api/health?token=' + old.token, { signal: AbortSignal.timeout(1500) });
        if (response.ok && (await response.json()).ok) {
          if (!process.env.VIEWER_NO_OPEN) openBrowser(old.origin + '/?token=' + old.token);
          console.log('工具已经运行，已重新打开界面。'); return;
        }
      }
    } catch { }
    const app = createApp();
    app.server.on('error', e => { console.error(e); process.exit(1); });
    const info = await app.start();
    atomicJSON(RUNTIME, { pid: process.pid, ...info, startedAt: new Date().toISOString() });
    console.log('图片预览工具：' + info.url);
    if (!process.env.VIEWER_NO_OPEN) openBrowser(info.url);
  })().catch(e => { console.error(e); process.exit(1); });
}
module.exports = { createApp, scanRoot, normalizeConfig, readConfig, TYPES };
