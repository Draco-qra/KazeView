'use strict';
const { app, BrowserWindow, dialog, ipcMain, nativeImage, screen, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { createApp, normalizeConfig, readConfig } = require('./server.cjs');
const { optimizePngLosslessly } = require('./png-optimize.cjs');

app.setAppUserModelId('local.draco.kazeview');
let mainWindow = null, localApp = null, allowClose = false, closeTimer = null, closing = false, serverInfo = null;
const pinnedWindows = new Map();
const hasLock = app.requestSingleInstanceLock();

const PIN_MIN = 120;
const COPY_FORMATS = new Map([['webp', 'WebP'], ['png', 'PNG'], ['jpg', 'JPG'], ['gif', 'GIF']]);

function matchesImageFormat(bytes, format) {
  switch (format) {
    case 'webp': return bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP' && bytes.readUInt32LE(4) + 8 === bytes.length;
    case 'png': return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) && bytes.toString('ascii', bytes.length - 8, bytes.length - 4) === 'IEND';
    case 'jpg': return bytes[0] === 255 && bytes[1] === 216 && bytes.at(-2) === 255 && bytes.at(-1) === 217;
    case 'gif': return ['GIF87a', 'GIF89a'].includes(bytes.toString('ascii', 0, 6)) && bytes.at(-1) === 0x3b;
    default: return false;
  }
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

// Plan all displays before moving any windows. Locked pins reserve their rectangles.
function arrangeVisiblePins() {
  const visible=[...pinnedWindows].filter(([win,pin])=>pin.visible && !win.isDestroyed());
  const groups=new Map(), moves=[];
  for(const [win,pin] of visible) {
    if(pin.locked)continue;
    const display=screen.getDisplayMatching(win.getBounds());
    if(!groups.has(display.id))groups.set(display.id,{area:display.workArea,items:[]});
    groups.get(display.id).items.push([win,pin]);
  }
  const gap=8;
  for(const {area,items} of groups.values()){
    const fixed=visible.filter(([,pin])=>pin.locked).map(([win])=>win.getBounds());
    const right=area.x+area.width,bottom=area.y+area.height;
    let plan=null;
    for(let step=20;step>=0 && !plan;step--){
      const placed=fixed.slice(), candidate=[];
      for(const [win,pin] of items){
        const side=Math.max(PIN_MIN,Math.floor(pin.side*step/20));
        const width=Math.max(PIN_MIN,Math.round(side*Math.min(1,pin.aspect)));
        const height=Math.max(PIN_MIN,Math.round(side*Math.min(1,1/pin.aspect)));
        const xs=[area.x,...placed.map(p=>p.x+p.width+gap)].sort((a,b)=>a-b);
        const ys=[area.y,...placed.map(p=>p.y+p.height+gap)].sort((a,b)=>a-b);
        let bounds=null;
        search: for(const y of ys)for(const x of xs){
          if(x<area.x || y<area.y || x+width>right || y+height>bottom)continue;
          if(placed.some(p=>x<p.x+p.width+gap && p.x<x+width+gap && y<p.y+p.height+gap && p.y<y+height+gap))continue;
          bounds={x,y,width,height};break search;
        }
        if(!bounds)break;
        placed.push(bounds);candidate.push({win,pin,bounds,side});
      }
      if(candidate.length===items.length)plan=candidate;
    }
    if(!plan)return false;
    moves.push(...plan);
  }
  for(const {win,pin,bounds,side} of moves){
    Object.assign(pin,{width:bounds.width,height:bounds.height,side,drag:null});
    win.setBounds(bounds);
  }
  return true;
}

function resizePin(win, pin, requestedSide) {
  const cur = win.getBounds();
  const { workArea: area } = screen.getDisplayMatching(cur);
  const ratioW = Math.min(1, pin.aspect), ratioH = Math.min(1, 1 / pin.aspect);
  const maxW = Math.max(PIN_MIN, Math.min(Math.floor(area.width * 0.9),pin.locked ? area.x+area.width-cur.x : Infinity));
  const maxH = Math.max(PIN_MIN, Math.min(Math.floor(area.height * 0.9),pin.locked ? area.y+area.height-cur.y : Infinity));
  const side = clamp(requestedSide, PIN_MIN, Math.min(maxW / ratioW, maxH / ratioH));
  const width = Math.max(PIN_MIN, Math.round(side * ratioW));
  const height = Math.max(PIN_MIN, Math.round(side * ratioH));
  pin.side = side;
  if (width === pin.width && height === pin.height) return;
  Object.assign(pin, { width, height });
  const x = clamp(Math.round(cur.x + (cur.width - width) / 2), area.x, Math.max(area.x, area.x + area.width - width));
  const y = clamp(Math.round(cur.y + (cur.height - height) / 2), area.y, Math.max(area.y, area.y + area.height - height));
  win.setBounds({ x:pin.locked ? cur.x : x, y:pin.locked ? cur.y : y, width, height });
}

function resolveInitialWindowOptions(savedBounds) {
  const defaults = { width: 1460, height: 930, minWidth: 940, minHeight: 640 };
  if (!savedBounds) return { ...defaults, maximized: false };
  const opts = { ...defaults, width: savedBounds.width, height: savedBounds.height, maximized: savedBounds.maximized === true };
  if (typeof savedBounds.x === 'number' && typeof savedBounds.y === 'number') {
    const displays = screen.getAllDisplays();
    const visible = displays.some(d => {
      const area = d.workArea;
      const overlapX = Math.min(savedBounds.x + savedBounds.width, area.x + area.width) - Math.max(savedBounds.x, area.x);
      const overlapY = Math.min(savedBounds.y + savedBounds.height, area.y + area.height) - Math.max(savedBounds.y, area.y);
      return overlapX >= 120 && overlapY >= 80;
    });
    if (visible) { opts.x = savedBounds.x; opts.y = savedBounds.y; }
  }
  return opts;
}

if (!hasLock) app.quit();
else {
  app.on('second-instance', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show(); mainWindow.focus();
  });
  app.whenReady().then(async () => {
    const preferredDir = process.env.PORTABLE_EXECUTABLE_DIR || (app.isPackaged ? path.dirname(process.execPath) : __dirname);
    let dataDir = preferredDir;
    // The bundled archive is read-only. Keep portable settings next to the executable.
    try { fs.accessSync(dataDir, fs.constants.W_OK); }
    catch { dataDir = app.getPath('userData'); fs.mkdirSync(dataDir, { recursive: true }); }
    const configPath = path.join(dataDir, 'config.json');
    if (!fs.existsSync(configPath)) fs.writeFileSync(configPath, JSON.stringify(normalizeConfig({}), null, 2) + '\n');
    const loadedConfig = readConfig(configPath);
    const initialConfig = loadedConfig.config;
    const winOpts = resolveInitialWindowOptions(initialConfig.windowBounds);
    mainWindow = new BrowserWindow({
      ...winOpts,
      title: 'KazeView', icon: path.join(__dirname, 'assets', 'icon.ico'),
      backgroundColor: initialConfig.theme === 'light' ? '#eef6f8' : '#0d131b', show: false, autoHideMenuBar: true,
      webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false }
    });
    mainWindow.setMenu(null);
    if (winOpts.maximized) mainWindow.maximize();
    localApp = createApp({
      appInfo: {
        programPath: process.env.PORTABLE_EXECUTABLE_FILE || (app.isPackaged ? path.join(preferredDir, 'KazeView.exe') : __dirname),
        builtAt: app.isPackaged && fs.existsSync(path.join(__dirname, 'build-info.json'))
          ? require('./build-info.json').builtAt
          : null
      },
      configPath,
      loadedConfig,
      createThumbnail: process.platform === 'win32' || process.platform === 'darwin'
        ? (bytes, size) => {
            const image = nativeImage.createFromBuffer(bytes);
            if (image.isEmpty()) return null;
            const { width, height } = image.getSize();
            if (Math.max(width, height) <= size) return null;
            return image.resize(width >= height ? { width: size, quality: 'best' } : { height: size, quality: 'best' }).toPNG();
          }
        : undefined,
      chooseFolder: async currentRoot => {
        const result = await dialog.showOpenDialog(mainWindow, { title: '选择图片根文件夹', defaultPath: currentRoot || dataDir, properties: ['openDirectory', 'dontAddToRecent'] });
        return result.canceled ? '' : result.filePaths[0] || '';
      },
      revealFile: abs => shell.showItemInFolder(abs),
      onClose: () => { allowClose = true; app.quit(); }
    });
    let wasMaximized = winOpts.maximized;
    const captureWindowBounds = () => {
      if (!mainWindow || mainWindow.isDestroyed() || !localApp || mainWindow.isFullScreen()) return;
      if (!mainWindow.isMinimized()) wasMaximized = mainWindow.isMaximized();
      const bounds = mainWindow.getNormalBounds();
      localApp.setWindowBounds({ ...bounds, maximized: wasMaximized });
    };
    let boundsTimer = null;
    const scheduleBoundsCapture = () => {
      clearTimeout(boundsTimer);
      boundsTimer = setTimeout(captureWindowBounds, 300);
    };
    mainWindow.on('resize', scheduleBoundsCapture);
    mainWindow.on('move', scheduleBoundsCapture);
    mainWindow.on('maximize', () => { wasMaximized = true; scheduleBoundsCapture(); });
    mainWindow.on('unmaximize', () => { wasMaximized = false; scheduleBoundsCapture(); });
    mainWindow.on('restore', scheduleBoundsCapture);
    mainWindow.on('minimize', scheduleBoundsCapture);
    localApp.server.on('error', error => { dialog.showErrorBox('KazeView 启动失败', error.message); allowClose = true; app.quit(); });
    const info = serverInfo = await localApp.start();
    const allowedURL = url => {
      try { const value = new URL(url); return value.origin === info.origin && ['/', '/api/export-file'].includes(value.pathname); }
      catch { return false; }
    };
    mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    mainWindow.webContents.on('will-navigate', (event, url) => { if (!allowedURL(url)) event.preventDefault(); });
    mainWindow.webContents.session.setPermissionRequestHandler((contents, permission, callback) => callback(contents === mainWindow.webContents && permission === 'clipboard-sanitized-write'));
    mainWindow.webContents.session.on('will-download', (event, item, contents) => {
      if (contents !== mainWindow.webContents || !item.getURL().startsWith(info.origin + '/api/export-file?')) { event.preventDefault(); return; }
      item.setSaveDialogOptions({ title: '导出 JSON', defaultPath: path.join(dataDir, item.getFilename()), filters: [{ name: 'JSON 文件', extensions: ['json'] }], properties: ['showOverwriteConfirmation', 'createDirectory'] });
      item.once('done', (_event, state) => { if (state === 'interrupted') dialog.showErrorBox('导出失败', 'JSON 文件未能完整保存，请重试。'); });
    });
    mainWindow.on('page-title-updated', event => event.preventDefault());
    mainWindow.once('ready-to-show', () => mainWindow.show());
    let closeAttempt=0;
    function finishAttempt(attempt,saved,lang=initialConfig.language){
      if(!closing || attempt!==closeAttempt || mainWindow.isDestroyed())return;
      clearTimeout(closeTimer);
      closeAttempt++;
      if(!saved){
        const labels={
          'zh-CN':['未能确认设置已保存。是否继续退出？','返回程序','重试保存','放弃更改并退出'],
          'en-US':['Settings may not have been saved. Exit anyway?','Go back','Retry saving','Exit without saving'],
          'ja-JP':['設定の保存を確認できません。終了しますか？','戻る','再試行','保存せずに終了']
        };
        const [message,...buttons]=labels[lang]||labels['zh-CN'];
        const choice=dialog.showMessageBoxSync(mainWindow,{type:'warning',message,buttons,defaultId:0,cancelId:0});
        if(choice!==2){
          closing=false;
          if(choice===1)mainWindow.close();
          return;
        }
      }
      allowClose=true;
      mainWindow.close();
    }
    mainWindow.on('close', event => {
      if (allowClose) return;
      event.preventDefault();
      if (closing) return;
      closing = true;
      clearTimeout(boundsTimer);
      captureWindowBounds();
      const attempt=++closeAttempt;
      mainWindow.webContents.send('viewer:before-close',attempt);
      closeTimer=setTimeout(()=>finishAttempt(attempt,false),4000);
    });
    const listPins = () => [...pinnedWindows].filter(([win]) => !win.isDestroyed()).map(([, pin]) => ({
      id: pin.id, name: pin.name, directory: pin.directory, visible: pin.visible, locked: !!pin.locked, preview: pin.preview || ""
    }));
    const notifyPins = () => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('viewer:pins-changed');
    };
    const fromViewer = event => mainWindow && !mainWindow.isDestroyed() && event.sender === mainWindow.webContents;
    ipcMain.handle('viewer:list-pins', event => fromViewer(event) ? listPins() : []);
    ipcMain.handle('viewer:manage-pins', (event, payload) => {
      if (!fromViewer(event) || !['hide','show','close','lock','unlock','arrange'].includes(payload?.action)) return [];
      if(payload.action==='arrange')return {ok:arrangeVisiblePins()};
      if(['lock','unlock'].includes(payload.action) && typeof payload.id!=='string')return [];
      const targets = [...pinnedWindows].filter(([, pin]) => payload.id === null || pin.id === payload.id);
      for (const [win, pin] of targets) {
        if (win.isDestroyed()) continue;
        if(payload.action==='lock' || payload.action==='unlock'){
          pin.locked=payload.action==='lock';pin.drag=null;
          win.webContents.send('pin:locked',pin.locked);
        } else if (payload.action === 'close') win.close();
        else {
          pin.visible = payload.action === 'show';
          if (pin.visible) win.showInactive(); else win.hide();
        }
      }
      notifyPins();
      return listPins();
    });
    const closeAllPins = () => {
      for (const win of [...pinnedWindows.keys()]) { if (!win.isDestroyed()) win.close(); }
      pinnedWindows.clear();
    };
    ipcMain.handle('viewer:set-fullscreen', (event, active) => {
      if (!mainWindow || mainWindow.isDestroyed() || event.sender !== mainWindow.webContents || typeof active !== 'boolean') return false;
      mainWindow.setFullScreen(active);
      return active;
    });
    mainWindow.on('enter-full-screen', () => {
      mainWindow.webContents.send('viewer:fullscreen-changed', true);
    });
    mainWindow.on('leave-full-screen', () => {
      mainWindow.webContents.send('viewer:fullscreen-changed', false);
      scheduleBoundsCapture();
    });
    let optimizingPng = false;
    ipcMain.handle('viewer:optimize-png', async (event, id) => {
      if (!mainWindow || event.sender !== mainWindow.webContents || typeof id !== 'string' || optimizingPng) throw new Error('PNG optimization unavailable');
      optimizingPng = true;
      try {
        const original = await localApp.resolveCompressibleImage(id, 128 * 1024 * 1024);
        if (!original || original.extension !== '.png') throw new Error('PNG source is no longer available');
        if (!original.bytes) return { status: 'limit' };
        const source = original.bytes;
        const result = await optimizePngLosslessly(source);
        if (result.bytes?.length > 64 * 1024 * 1024) return { status: 'output-limit' };
        return { ...result, originalSize: source.length };
      } finally {
        optimizingPng = false;
      }
    });
    let savingCompressedImage = false;
    ipcMain.handle('viewer:save-compressed-image', async (event, payload) => {
      if (!mainWindow || event.sender !== mainWindow.webContents || savingCompressedImage) return { saved: false };
      const format = payload?.format;
      if (typeof payload?.id !== 'string' || !COPY_FORMATS.has(format) || !(payload.bytes instanceof Uint8Array) ||
          payload.bytes.byteLength < 16 || payload.bytes.byteLength > 64 * 1024 * 1024) throw new Error('Invalid image data');
      const bytes = Buffer.from(payload.bytes.buffer, payload.bytes.byteOffset, payload.bytes.byteLength);
      if (!matchesImageFormat(bytes, format)) throw new Error('Image data does not match its format');
      savingCompressedImage = true;
      try {
        const original = await localApp.resolveCompressibleImage(payload.id);
        if (!original) throw new Error('Source image is no longer available');
        if (format === 'png' && original.extension === '.png' && bytes.length >= original.size) return { saved: false, notSmaller: true };
        const { dir, name } = path.parse(original.path);
        const selection = await dialog.showSaveDialog(mainWindow, {
          defaultPath: path.join(dir, name + '-compressed.' + format),
          filters: [{ name: COPY_FORMATS.get(format), extensions: format === 'jpg' ? ['jpg', 'jpeg'] : [format] }],
          properties: ['dontAddToRecent']
        });
        if (selection.canceled || !selection.filePath) return { saved: false };
        const ext = path.extname(selection.filePath).toLowerCase();
        const hasExtension = ext === '.' + format || (format === 'jpg' && ext === '.jpeg');
        const dest = hasExtension ? selection.filePath : selection.filePath + '.' + format;
        const handle = await fs.promises.open(dest, 'wx').catch(error => {
          if (error.code === 'EEXIST') return null;
          throw error;
        });
        if (!handle) return { saved: false, exists: true };
        try {
          await handle.writeFile(bytes);
          await handle.close();
        } catch (error) {
          await handle.close().catch(() => {});
          await fs.promises.unlink(dest).catch(() => {});
          throw error;
        }
        return { saved: true, name: path.basename(dest) };
      } finally {
        savingCompressedImage = false;
      }
    });
    ipcMain.handle('viewer:pin-image', (event, payload) => {
      if (!mainWindow || event.sender !== mainWindow.webContents || !serverInfo) return { ok: false, error: 'DENIED' };
      const id = typeof payload?.id === 'string' ? payload.id.trim() : '';
      const lang = ['zh-CN', 'en-US', 'ja-JP'].includes(payload?.lang) ? payload.lang : 'zh-CN';
      if (!id || id.length > 128) return { ok: false, error: 'INVALID_ID' };
      if (pinnedWindows.size >= 10) return { ok: false, error: 'PIN_LIMIT' };
      const pinId = localApp.registerPinnedImage(id);
      if (!pinId) return { ok: false, error: 'INVALID_ID' };
      const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
      const offset = pinnedWindows.size * 28;
      const x = display.x + clamp(80 + offset, 0, Math.max(0, display.width - 360));
      const y = display.y + clamp(80 + offset, 0, Math.max(0, display.height - 360));
      let pinWin;
      try {
        pinWin = new BrowserWindow({
          width: 360, height: 360, minWidth: PIN_MIN, minHeight: PIN_MIN, x, y,
          frame: false, transparent: true, alwaysOnTop: true, skipTaskbar: true,
          resizable: false, thickFrame: false, hasShadow: false, show: false,
          webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false }
        });
      } catch (error) {
        localApp.releasePinnedImage(pinId);
        throw error;
      }
      pinWin.setMenu(null);
      pinWin.setAlwaysOnTop(true, 'screen-saver');
      pinWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      pinWin.webContents.on('will-navigate', e => e.preventDefault());
      pinnedWindows.set(pinWin, { id: pinId, directory: typeof payload.source === 'string' ? path.dirname(payload.source) : '', name: typeof payload?.name === 'string' ? payload.name.slice(0, 500) : id, visible: true, aspect: 1, side: 360, width: 360, height: 360, drag: null });
      notifyPins();
      pinWin.on('closed', () => {
        pinnedWindows.delete(pinWin);
        localApp.releasePinnedImage(pinId);
        notifyPins();
      });
      pinWin.once('ready-to-show', () => { if (pinnedWindows.get(pinWin)?.visible) pinWin.show(); });
      const query = new URLSearchParams({ token: serverInfo.token, id: pinId, lang, border: payload?.border === true ? '1' : '0', textSize: ['large', 'extra'].includes(payload?.textSize) ? payload.textSize : 'standard' });
      return pinWin.loadURL(serverInfo.origin + '/pin?' + query).then(() => ({ ok: true }), () => {
        if (!pinWin.isDestroyed()) pinWin.destroy();
        return { ok: false, error: 'PIN_LOAD' };
      });
    });
    ipcMain.on('pin:fit-image', (event, size) => {
      const win = BrowserWindow.fromWebContents(event.sender);
      const pin = pinnedWindows.get(win);
      if (!pin || win.isDestroyed()) return;
      const { width, height } = size || {};
      if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) return;
      pin.aspect = width / height;
      if(typeof size.preview==='string' && size.preview.length<80000 && size.preview.startsWith('data:image/png;base64,'))pin.preview=size.preview;
      notifyPins();
      resizePin(win, pin, Math.min(440, Math.max(width, height)));
    });
    ipcMain.on('pin:zoom', (event, factor) => {
      const win = BrowserWindow.fromWebContents(event.sender);
      const pin = pinnedWindows.get(win);
      if (!pin || win.isDestroyed() || !Number.isFinite(factor) || factor <= 0 || pin.drag) return;
      resizePin(win, pin, pin.side * clamp(factor, 0.5, 2));
    });
    ipcMain.on('pin:drag', (event, action) => {
      const win = BrowserWindow.fromWebContents(event.sender);
      const pin = pinnedWindows.get(win);
      if (!pin || pin.locked || win.isDestroyed()) return;
      if (action === 'start') {
        pin.drag = { cursor: screen.getCursorScreenPoint(), bounds: win.getBounds(), moved: false };
      } else if (action === 'move' && pin.drag) {
        const cursor = screen.getCursorScreenPoint();
        const area = screen.getDisplayNearestPoint(cursor).workArea;
        const { cursor: start, bounds } = pin.drag;
        const x = clamp(bounds.x + cursor.x - start.x, area.x + 32 - bounds.width, area.x + area.width - 32);
        const y = clamp(bounds.y + cursor.y - start.y, area.y, area.y + area.height - 32);
        pin.drag.moved = true;
        const [oldX, oldY] = win.getPosition();
        if (x !== oldX || y !== oldY) win.setBounds({ x, y, width: pin.width, height: pin.height });
      } else if (action === 'end') {
        pin.drag = null;
      }
    });
    ipcMain.on('pin:set-opacity', (event, value) => {
      const win = BrowserWindow.fromWebContents(event.sender);
      if (!win || !pinnedWindows.has(win) || win.isDestroyed()) return;
      const op = Math.max(0.25, Math.min(1, Number(value) || 1));
      win.setOpacity(op);
    });
    ipcMain.on('pin:set-top', (event, flag) => {
      const win = BrowserWindow.fromWebContents(event.sender);
      if (!win || !pinnedWindows.has(win) || win.isDestroyed()) return;
      win.setAlwaysOnTop(Boolean(flag), 'screen-saver');
    });
    ipcMain.on('pin:close', event => {
      const win = BrowserWindow.fromWebContents(event.sender);
      if (win && pinnedWindows.has(win) && !win.isDestroyed()) win.close();
    });
    mainWindow.on('closed', closeAllPins);
    ipcMain.on('viewer:request-close',event=>{if(fromViewer(event))mainWindow.close();});
    ipcMain.on('viewer:close-ready',(event,attempt,saved,lang)=>{
      if(fromViewer(event))finishAttempt(attempt,saved===true,lang);
    });
    await mainWindow.loadURL(info.url);
  }).catch(error => { dialog.showErrorBox('KazeView 启动失败', error.stack || error.message); allowClose = true; app.quit(); });
  app.on('window-all-closed', () => { allowClose = true; app.quit(); });
  app.on('before-quit', event => {
    if (!allowClose && mainWindow && !mainWindow.isDestroyed()) { event.preventDefault(); mainWindow.close(); return; }
    if (localApp) { localApp.server.closeAllConnections(); localApp.server.close(); }
  });
}
