'use strict';
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createApp, normalizeConfig } = require('./server.cjs');
const qa = path.join(__dirname, 'qa');
app.setPath('userData', path.join(qa, 'electron-profile'));
let win, server;
const result = { checks: [], console: [] };
const delay = ms => new Promise(r => setTimeout(r, ms));
async function evaluate(code) { return win.webContents.executeJavaScript(code, true); }
async function until(code, label) {
  for (let i = 0; i < 160; i++) { if (await evaluate(code)) { result.checks.push(label); return; } await delay(100); }
  throw new Error('Timeout: ' + label + '\n' + JSON.stringify(await evaluate('document.body.innerText')));
}
async function screenshot(name) { fs.writeFileSync(path.join(qa, name), (await win.webContents.capturePage()).toPNG()); }
app.whenReady().then(async () => {
  try {
    fs.mkdirSync(qa, { recursive: true });
    const configPath = path.join(qa, 'config.json');
    fs.writeFileSync(configPath, JSON.stringify(normalizeConfig({ root: path.join(qa, 'fixture'), thumbnailSize: 240, pageSize: 60 })));
    server = createApp({ configPath });
    const { origin, token } = await server.start();
    win = new BrowserWindow({ width: 1460, height: 930, show: false, backgroundColor: '#11151c', webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, offscreen: true } });
    win.setMenu(null);
    win.webContents.on('console-message', (...args) => { const details = args[1]; result.console.push(typeof details === 'object' ? { level: details.level, message: details.message } : { level: args[1], message: args[2] }); });
    await win.loadURL(origin + '/?token=' + token);
    await until("document.querySelectorAll('#grid .card').length===44", '默认仅显示图片');
    assert.equal(await evaluate('document.documentElement.dataset.theme'), 'dark');
    await evaluate("document.getElementById('themeToggle').click()");
    await until("document.documentElement.dataset.theme==='light' && document.getElementById('themeSelect').value==='light'", '主题切换同步到显示设置');
    await evaluate('saveNow()');
    assert.equal(JSON.parse(fs.readFileSync(configPath, 'utf8')).theme, 'light');
    await win.reload();
    await until("document.documentElement.dataset.theme==='light' && document.querySelectorAll('#grid .card').length===44", '浅色主题重载后恢复');
    const gridWheel = (deltaY, ctrlKey) => evaluate(`document.getElementById('grid').dispatchEvent(new WheelEvent('wheel', {bubbles:true,cancelable:true,deltaY:${deltaY},ctrlKey:${ctrlKey}}))`);
    const keydown = (target, key, ctrlKey = false) => evaluate(`${target}.dispatchEvent(new KeyboardEvent('keydown', {bubbles:true,cancelable:true,key:${JSON.stringify(key)},ctrlKey:${ctrlKey}}))`);
    const size = () => evaluate("Number(document.getElementById('size').value)");
    assert.equal(await gridWheel(-120, false), true);
    assert.equal(await size(), 240);
    assert.equal(await gridWheel(-120, true), false);
    assert.equal(await size(), 250);
    assert.equal(await gridWheel(120, true), false);
    assert.equal(await size(), 240);
    assert.equal(await keydown('document.body', '=', true), false);
    assert.equal(await size(), 250);
    assert.equal(await keydown("document.getElementById('search')", '0', true), true);
    assert.equal(await size(), 250);
    assert.equal(await keydown('document.body', '0', true), false);
    assert.equal(await size(), 180);
    result.checks.push('主界面 Ctrl+滚轮及键盘调整缩略图，普通滚轮和输入框保持原行为');
    assert.equal(await evaluate("document.getElementById('watermarkVersion').textContent"), 'v' + require('./package.json').version);
    assert.equal(await evaluate("document.getElementById('watermarkAuthor').textContent"), 'Draco');
    await evaluate("document.getElementById('showLocation').click()");
    assert.equal(await evaluate("document.getElementById('locationDialog').open"), true);
    assert.equal(await evaluate("document.getElementById('locationAuthor').textContent"), '作者：Draco');
    await evaluate("document.getElementById('closeLocation').click()");
    result.checks.push('侧栏作者、版本和程序信息署名一致');
    assert.equal(await evaluate("document.getElementById('includePDF').checked"), false);
    assert.equal(await evaluate("document.querySelectorAll('#folders .folder').length"), 1);
    await evaluate("document.getElementById('expandFolders').click()");
    assert.equal(await evaluate("document.querySelectorAll('#folders .folder').length"), 45);
    assert.equal(await evaluate("document.getElementById('backTop').classList.contains('hidden')"), true);
    const before = await evaluate("({aside:document.querySelector('aside').getBoundingClientRect().top, folder:document.querySelector('#folders .folder').getBoundingClientRect().top})");
    await evaluate('window.scrollTo(0,650)');
    await until("window.scrollY>=600&&!document.getElementById('backTop').classList.contains('hidden')", '右侧滚动后显示返回顶部');
    const after = await evaluate("({aside:document.querySelector('aside').getBoundingClientRect().top, folder:document.querySelector('#folders .folder').getBoundingClientRect().top})");
    assert.deepEqual(after, before); result.checks.push('左侧目录位置和内容不随右侧滚动');
    await screenshot('sidebar-scroll.png');
    await evaluate("document.getElementById('folders').scrollTop=250");
    assert.equal(await evaluate('window.scrollY'), 650); result.checks.push('目录列表独立滚动');
    await evaluate("document.getElementById('backTop').click()");
    await until("window.scrollY===0&&document.getElementById('backTop').classList.contains('hidden')", '返回顶部平滑滚动并隐藏按钮');
    await evaluate("document.getElementById('folders').scrollTop=0;document.getElementById('includePDF').click()");
    await until("document.querySelectorAll('#grid .card').length===47", '勾选后加入 PDF 和 PDF 专用目录');
    await evaluate("document.getElementById('extension').value='.pdf';document.getElementById('extension').dispatchEvent(new Event('change'))");
    await until("document.querySelectorAll('#grid .card').length===3&&document.querySelector('[aria-label=\"查看 PDF 文档/两页中文预览.pdf\"] canvas')", '中文 PDF 首页缩略图真实渲染');
    const pdfCard = "document.querySelector('[aria-label=\"查看 PDF 文档/两页中文预览.pdf\"]')";
    assert.deepEqual(await evaluate(`[...${pdfCard}.querySelectorAll('.card-action')].map(button => button.textContent)`), ['复制路径', '定位']);
    result.checks.push('PDF 首页渲染后保留快捷操作');
    await until("document.querySelector('[aria-label=\"查看 PDF 文档/加密测试.pdf\"]').innerText.includes('需要密码')&&document.querySelector('[aria-label=\"查看 PDF 文档/损坏测试.pdf\"]').innerText.includes('无法显示')", '加密和损坏 PDF 提供可读提示');
    await screenshot('pdf-thumbnails.png');
    await evaluate("document.querySelector('[aria-label=\"查看 PDF 文档/两页中文预览.pdf\"]').click()");
    await until("document.getElementById('pdfStatus').innerText==='共 2 页'&&document.getElementById('pdfCanvas').width>200", '内置 PDF 阅读窗口');
    const first = await evaluate("document.getElementById('pdfCanvas').toDataURL()");
    await screenshot('pdf-reader.png');
    await evaluate("document.getElementById('pdfNext').click()");
    await until("document.getElementById('pdfPage').value==='2'&&document.getElementById('pdfStatus').innerText==='共 2 页'", 'PDF 下一页');
    assert.notEqual(await evaluate("document.getElementById('pdfCanvas').toDataURL()"), first);
    const fitWidth = await evaluate("document.getElementById('pdfCanvas').style.width");
    await evaluate("document.getElementById('pdfZoom').value='2';document.getElementById('pdfZoom').dispatchEvent(new Event('change'))");
    await until("document.getElementById('pdfCanvas').style.width==='1190px'&&document.getElementById('pdfStatus').innerText==='共 2 页'", 'PDF 200% 缩放');
    assert.notEqual(await evaluate("document.getElementById('pdfCanvas').style.width"), fitWidth);
    await evaluate("document.getElementById('pdfPage').value='1';document.getElementById('pdfPage').dispatchEvent(new Event('change'))");
    await until("document.getElementById('pdfPage').value==='1'&&!document.getElementById('pdfNext').disabled", 'PDF 页码跳转');
    await evaluate("document.getElementById('pdfClose').click();document.querySelector('[aria-label=\"查看 PDF 文档/加密测试.pdf\"]').click()");
    await until("document.getElementById('pdfPassword').open", 'PDF 密码输入窗口');
    await evaluate("document.getElementById('pdfPasswordValue').value='wrong';document.getElementById('pdfPasswordForm').requestSubmit()");
    await until("document.getElementById('pdfPassword').open&&document.getElementById('pdfPasswordHint').innerText.includes('不正确')", '错误密码可重试');
    await evaluate("document.getElementById('pdfPasswordValue').value='viewer-test';document.getElementById('pdfPasswordForm').requestSubmit()");
    await until("!document.getElementById('pdfPassword').open&&document.getElementById('pdfStatus').innerText==='共 2 页'&&document.getElementById('pdfCanvas').width>200", '密码解锁后成功渲染');
    await evaluate("document.getElementById('pdfClose').click()");
    await delay(700);
    assert.equal(JSON.parse(fs.readFileSync(configPath)).includePDF, true); result.checks.push('PDF 开关写入 JSON');
    await win.reload();
    await until("document.getElementById('includePDF').checked&&document.querySelectorAll('#grid .card').length===3", '重新打开恢复 PDF 设置');
    await evaluate("document.getElementById('includePDF').click()");
    await until("document.querySelectorAll('#grid .card').length===44&&document.getElementById('extension').value==='all'", '关闭 PDF 恢复图片且清除 PDF 格式筛选');
    await evaluate("document.querySelector('#grid .card').click()");
    await until("document.getElementById('lightbox').open&&document.getElementById('lightImage').naturalWidth===320", '原图片放大预览保留');
    const actualSize = "document.getElementById('zoomLevel').textContent";
    const doubleClickImage = () => evaluate("document.getElementById('lightImage').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))");
    const clickImage = () => evaluate(`(() => {
      const img = document.getElementById('lightImage');
      const stage = document.getElementById('lightStage');
      let captures = 0;
      stage.setPointerCapture = () => { captures++; };
      try {
        img.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:1,button:0}));
        img.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:1,button:0}));
        return captures;
      } finally { delete stage.setPointerCapture; }
    })()`);
    await doubleClickImage();
    assert.equal(await evaluate(actualSize), '100%');
    assert.equal(await clickImage(), 0);
    assert.equal(await evaluate("document.getElementById('lightbox').open"), true);
    await doubleClickImage();
    assert.equal(await evaluate(actualSize), '适应');
    result.checks.push('双击切换原始尺寸，放大后轻点图片不会进入拖动或关闭预览');
    const gridBackground = await evaluate("document.getElementById('background').value");
    await evaluate("document.getElementById('lightBg').value='light';document.getElementById('lightBg').dispatchEvent(new Event('change'))");
    assert.equal(await evaluate("document.getElementById('background').value"), gridBackground);
    const anchor = await evaluate(`(() => {
      const stage = document.getElementById('lightStage');
      const img = document.getElementById('lightImage');
      const rect = img.getBoundingClientRect();
      const x = rect.left + rect.width / 4, y = rect.top + rect.height / 4;
      stage.dispatchEvent(new WheelEvent('wheel',{deltaY:-1,clientX:x,clientY:y,bubbles:true,cancelable:true}));
      const zoomed = img.getBoundingClientRect();
      return [x - (zoomed.left + zoomed.width / 4), y - (zoomed.top + zoomed.height / 4)];
    })()`);
    assert.ok(anchor.every(distance => Math.abs(distance) < 2), JSON.stringify(anchor));
    await evaluate("document.getElementById('zoomLevel').click()");
    result.checks.push('滚轮以鼠标所在处缩放，大图背景独立于缩略图');
    const moveImage = () => evaluate(`(() => {
      const stage = document.getElementById('lightStage');
      stage.setPointerCapture = () => {};
      try {
        stage.dispatchEvent(new PointerEvent('pointerdown', {button:0, pointerId:1, clientX:20, clientY:20}));
        stage.dispatchEvent(new PointerEvent('pointermove', {pointerId:1, clientX:80, clientY:55}));
        stage.dispatchEvent(new PointerEvent('pointerup', {pointerId:1}));
      } finally { delete stage.setPointerCapture; }
    })()`);
    const transform = () => evaluate("document.getElementById('lightImage').style.transform");
    await evaluate("document.getElementById('zoomIn').click();document.getElementById('rotateRight').click();document.getElementById('flipH').click()");
    const centered = await transform();
    await moveImage();
    assert.notEqual(await transform(), centered);
    assert.equal(await keydown('document.body', 'Home'), false);
    assert.equal(await transform(), centered);
    await moveImage();
    assert.notEqual(await transform(), centered);
    await evaluate("document.getElementById('recenterImage').click()");
    assert.equal(await transform(), centered);
    result.checks.push('大图拖动后可用按钮与 Home 归中，并保留缩放、旋转和翻转');
    await evaluate("document.getElementById('closeLight').click()");
    await evaluate("document.getElementById('includePDF').click();document.getElementById('extension').value='.pdf';document.getElementById('extension').dispatchEvent(new Event('change'));document.getElementById('size').value='80';document.getElementById('size').dispatchEvent(new Event('input'))");
    await until(`!!${pdfCard}?.querySelector('canvas')`, '最小尺寸下 PDF 缩略图仍能渲染');
    for (const size of [150, 120, 100, 80]) {
      await evaluate("document.getElementById('extension').dispatchEvent(new Event('change'));document.getElementById('size').value=" + size + ";document.getElementById('size').dispatchEvent(new Event('input'))");
      await delay(60);
    }
    await until(`!!${pdfCard}?.querySelector('canvas')`, '快速重建网格并调整尺寸后 PDF 缩略图恢复');
    const layout = await evaluate(`(() => {
      const card = ${pdfCard};
      const preview = card.querySelector('.preview').getBoundingClientRect();
      const badge = card.querySelector('.pdf-badge').getBoundingClientRect();
      const buttons = [...card.querySelectorAll('.card-action')].map(button => button.getBoundingClientRect().toJSON());
      return { preview: preview.toJSON(), badge: badge.toJSON(), buttons };
    })()`);
    assert.equal(layout.buttons.length, 2);
    assert.equal(layout.preview.height, 80);
    assert.ok(layout.buttons.every(rect => rect.left >= layout.preview.left && rect.right <= layout.preview.right &&
      rect.bottom <= layout.preview.bottom && rect.top >= layout.badge.bottom), JSON.stringify(layout));
    result.checks.push('最小 PDF 卡片的快捷按钮和角标互不遮挡');
    await evaluate(`(() => {
      const picker = document.getElementById('languageSelect');
      picker.value = 'en-US';
      picker.dispatchEvent(new Event('change'));
    })()`);
    const englishChoose = require('./locales/en-US.json').chooseFolder;
    await until(`document.documentElement.lang === 'en-US' && document.getElementById('choose').textContent === ${JSON.stringify(englishChoose)}`, '英文字典应用到界面');
    await evaluate('saveNow()');
    assert.equal(JSON.parse(fs.readFileSync(configPath, 'utf8')).language, 'en-US');
    await evaluate(`(() => {
      const input = document.getElementById('importFile');
      const data = new DataTransfer();
      data.items.add(new File([JSON.stringify({root:'',language:'ja-JP'})], 'settings.json', {type:'application/json'}));
      input.files = data.files;
      input.dispatchEvent(new Event('change'));
    })()`);
    await until("document.documentElement.lang === 'ja-JP' && document.getElementById('languageSelect').value === 'ja-JP'", '导入时立即应用日语');
    await evaluate('saveNow()');
    assert.equal(JSON.parse(fs.readFileSync(configPath,'utf8')).language, 'ja-JP');
    const shared=await evaluate("sharedPreferences({...S.cfg,root:'private',search:'private',favoriteFolders:['private'],extra:'private'})");
    assert.ok(!JSON.stringify(shared).includes('private'));
    const prior=await evaluate("JSON.stringify([S.cfg.root,S.cfg.search,S.cfg.favoriteFolders,[...S.selected]])");
    await evaluate(`(async()=>{
      const input=$('importFile'), data=new DataTransfer();
      data.items.add(new File([JSON.stringify({type:'kazeview-preferences-v1',
        preferences:{language:'en-US',root:'private',search:'private',favoriteFolders:['private'],comparePicker:'list'}})],'prefs.json'));
      input.files=data.files;
      await input.onchange();
    })()`);
    assert.equal(await evaluate("JSON.stringify([S.cfg.root,S.cfg.search,S.cfg.favoriteFolders,[...S.selected]])"),prior);
    assert.ok(await evaluate("S.cfg.comparePicker==='list' && currentLang==='en-US'"));
    result.checks.push('分享偏好不含路径，导入保留目录和搜索条件');
    await evaluate("$('showViewSettings').click()");
    for (const zoom of [1,1.5]) {
      win.setContentSize(940,640);
      win.webContents.setZoomFactor(zoom);
      await delay(150);
      for (const lang of ['zh-CN','en-US','ja-JP']) {
        await evaluate("S.cfg.interfaceTextSize='extra';applyTextSize();setLanguage('"+lang+"',false)");
        for (let i=0;i<4;i++) {
          const size=await evaluate(`(() => {
            const dialog=$('viewSettingsDialog'), tabs=[...dialog.querySelectorAll('[role=tab]')];
            tabs[${i}].click();
            const panel=dialog.querySelector('[role=tabpanel]:not([hidden])');
            const close=$('closeViewSettings').getBoundingClientRect();
            return [dialog.clientWidth,dialog.clientHeight,panel.clientHeight,
              panel.scrollWidth-panel.clientWidth,dialog.scrollWidth-dialog.clientWidth,
              dialog.scrollHeight-dialog.clientHeight,close.top>=0 && close.bottom<=innerHeight,
              panel.id===tabs[${i}].getAttribute('aria-controls'),panel.scrollHeight-panel.clientHeight];
          })()`);
          assert.ok(size[0]>size[1] && size[2]>100 && size.slice(3,6).every(n=>n<=1) && size[6] && size[7],
            JSON.stringify({zoom,lang,i,size}));
          assert.ok(size[8]<=1, JSON.stringify({lang,i,size}));
          if(i===0 && lang==='zh-CN'){await delay(250);await screenshot('settings-'+zoom+'.png');}
        }
      }
    }
    await evaluate("document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))");
    assert.ok(await evaluate("document.activeElement.id==='settings-display-tab' && $('pageSize').offsetWidth>0"));
    await evaluate("$('closeViewSettings').click()");
    result.checks.push('设置四个标签页，三语特大字号，940×640，100% 和 150%，键盘循环与关闭按钮');
    result.ok = true;
  } catch (error) { result.ok = false; result.error = error.stack; if (win && !win.isDestroyed()) await screenshot('failure.png'); }
  finally {
    fs.writeFileSync(path.join(qa, 'results.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify({ ok: result.ok, checks: result.checks, error: result.error }, null, 2));
    if (win && !win.isDestroyed()) win.destroy();
    if (server) { server.server.closeAllConnections(); await new Promise(r => server.server.close(r)); }
    app.exit(result.ok ? 0 : 1);
  }
});
