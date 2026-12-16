'use strict';
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createApp, normalizeConfig } = require('./server.cjs');
const qa = path.join(__dirname, 'qa-lightbox');
app.setPath('userData', path.join(qa, 'profile-2'));
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let win, server;
async function evaluate(code) { return win.webContents.executeJavaScript(code, true); }
async function until(code) {
  for (let i=0;i<100;i++) { if (await evaluate(code)) return; await delay(100); }
  throw new Error('Timeout: '+code+'\n'+await evaluate('document.body.innerText'));
}
app.whenReady().then(async () => {
  try {
    const fixture = path.join(qa, 'fixture-'+Date.now(), 'Long path '.repeat(5).trim());
    fs.mkdirSync(fixture, {recursive:true});
    for(let i=0;i<12;i++){
      const stem=String(i).padStart(2,'0')+' '+ 'long image name '.repeat(6);
      if(i<2) fs.writeFileSync(path.join(fixture,stem+'.svg'),'<svg xmlns="http://www.w3.org/2000/svg" width="'+(i?300:1200)+'" height="'+(i?900:600)+'"><rect width="100%" height="100%" fill="#4288bb"/></svg>');
      else fs.copyFileSync(path.join(__dirname,'assets','brand.png'),path.join(fixture,stem+'.png'));
    }
    const configPath=path.join(qa,'config.json');
    fs.writeFileSync(configPath,JSON.stringify(normalizeConfig({root:fixture, pageSize:60})));
    server=createApp({configPath});
    const {origin,token}=await server.start();
    win=new BrowserWindow({width:1460,height:930,show:false,webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true,offscreen:true,backgroundThrottling:false}});
    ipcMain.handle('viewer:set-fullscreen',(event,active)=>{
      assert.equal(event.sender,win.webContents); win.setFullScreen(active); return active;
    });
    let pins=0;
    ipcMain.handle('viewer:pin-image',()=>{pins++;return {ok:true};});
    win.webContents.on('console-message',(_event,details)=>{if(details.level==='error')console.error(details.message);}); await win.loadURL(origin+'/?token='+token);
    await until("document.querySelectorAll('#grid .card').length===12");
    await evaluate("document.querySelector('#grid .card').click()");
    await until("document.getElementById('lightImage').naturalWidth>0");
    const layout=()=>evaluate(`(() => {
      const r = id => document.getElementById(id).getBoundingClientRect();
      const primary = document.querySelector('.light-primary');
      return {title:r('lightTitle').width, footerBottom:r('lightbox').bottom,
        controlsRight:document.querySelector('.light-footer .page-controls').getBoundingClientRect().right,
        boxRight:r('lightbox').right, positionHeight:r('lightPosition').height,
        positionLineHeight:getComputedStyle(document.getElementById('lightPosition')).lineHeight,
        primaryWrap:getComputedStyle(primary).flexWrap,
        pathTruncated:document.getElementById('lightPath').scrollWidth>document.getElementById('lightPath').clientWidth};
    })()`);
    for(const [width,height,zoom] of [[940,640,1],[1280,720,1],[1920,1080,1],[1280,720,1.5]]) {
      win.setContentSize(width,height);win.webContents.setZoomFactor(zoom);await delay(350);
      const x=await layout(); assert.equal(x.primaryWrap,'nowrap');
      assert.ok(x.controlsRight<=x.boxRight+1,JSON.stringify(x));
      assert.ok(x.positionHeight<35,JSON.stringify(x));
      assert.ok(x.title>0,JSON.stringify(x));
      console.log('Layout OK',width,height,zoom,JSON.stringify(x));
    }
    win.webContents.setZoomFactor(1);win.setContentSize(1280,720);await delay(300);
    await evaluate("document.querySelector('#lightMore summary').click()");
    assert.equal(await evaluate("document.getElementById('lightMore').open"),true);
    const menu=await evaluate("document.querySelector('.light-more-panel').getBoundingClientRect().toJSON()");
    assert.ok(menu.width>0&&menu.right<=await evaluate("document.getElementById('lightbox').getBoundingClientRect().right"));
    await evaluate("document.getElementById('lightBg').value='dark';document.getElementById('lightBg').dispatchEvent(new Event('change'))");
    assert.ok(await evaluate("document.getElementById('lightStage').classList.contains('dark')"));
    const key = async (k)=>{await evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,cancelable:true,key:${JSON.stringify(k)}}))`);await delay(100)};
    await key('Escape');
    assert.equal(await evaluate("document.getElementById('lightMore').open"),false);
    await key('F11');
    await until("document.getElementById('lightbox').classList.contains('fullscreen-view')");
    assert.equal(win.isFullScreen(),true);
    const stageFill=await evaluate("Math.abs(document.getElementById('lightStage').getBoundingClientRect().height-innerHeight)<2 && Math.abs(document.getElementById('lightStage').getBoundingClientRect().width-innerWidth)<2");
    assert.equal(stageFill,true);
    const hoverEdge=async side=>evaluate(" $('lightStage').dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:"+(side==='left'?'4':'innerWidth-4')+",clientY:innerHeight/2}))");
    await hoverEdge('left');
    assert.ok(await evaluate("$('edgePrev').disabled && $('edgePrev').classList.contains('near')"));
    await hoverEdge('right');
    assert.ok(await evaluate("$('edgeNext').classList.contains('near') && !$('edgeNext').disabled"));
    const edgePoint=await evaluate("(()=>{const b=$('edgeNext').getBoundingClientRect();return {x:Math.round(b.left+b.width/2),y:Math.round(b.top+b.height/2)}})()");
    for(const type of ['mouseMove','mouseDown','mouseUp']) {
      win.webContents.sendInputEvent({type,...edgePoint,button:'left',clickCount:1});await delay(60);
    }
    await until("$('slideHint').classList.contains('show') && $('slideNumber').textContent==='2 / 12' && $('slideName').textContent===$('lightTitle').textContent");
    await evaluate("$('slideName').textContent='very long title '.repeat(100)");
    assert.ok(await evaluate("$('slideNumber').clientWidth>25 && $('slideName').scrollWidth>$('slideName').clientWidth"));
    await delay(2300);
    assert.ok(await evaluate("!$('lightbox').classList.contains('is-idle')"));
    win.webContents.sendInputEvent({type:'mouseMove',x:600,y:360});
    await delay(100);
    await hoverEdge('left');await evaluate("$('edgePrev').click()");
    await until("$('lightImage').naturalWidth===1200 && S.lightIndex===0");
    await delay(2600);
    assert.ok(await evaluate("!$('slideHint').classList.contains('show') && getComputedStyle($('lightStage')).cursor==='none' && getComputedStyle($('fullscreenExit')).opacity==='0'"));
    await hoverEdge('right');assert.ok(await evaluate("getComputedStyle($('lightStage')).cursor!=='none'"));
    console.log('Fullscreen idle, pointer recovery, edge navigation and long-name hint: OK');
    const selectMode=mode=>evaluate(`$('fullscreenMode').value=${JSON.stringify(mode)};$('fullscreenMode').dispatchEvent(new Event('change'))`);
    const geometry=()=>evaluate("({w:$('lightImage').getBoundingClientRect().width,h:$('lightImage').getBoundingClientRect().height,sw:$('lightStage').clientWidth,sh:$('lightStage').clientHeight,nw:$('lightImage').naturalWidth,nh:$('lightImage').naturalHeight})");
    await selectMode('fit');let g=await geometry();assert.ok(g.w<=g.sw+1&&g.h<=g.sh+1&&Math.abs(g.w/g.h-g.nw/g.nh)<.01);
    await selectMode('original');g=await geometry();assert.ok(Math.abs(g.w-g.nw)<1&&Math.abs(g.h-g.nh)<1);
    await selectMode('fill');g=await geometry();assert.ok(g.w>=g.sw-1&&g.h>=g.sh-1&&Math.abs(g.w/g.h-g.nw/g.nh)<.01);
    const dragFill = (dx,dy) => evaluate(`(() => {
      const stage=$('lightStage');stage.setPointerCapture=()=>{};
      try {
        for(const [type,x,y] of [['pointerdown',100,100],['pointermove',100+${dx},100+${dy}],['pointerup',100+${dx},100+${dy}]])
          stage.dispatchEvent(new PointerEvent(type,{button:0,pointerId:99,clientX:x,clientY:y}));
        const box=$('lightImage').getBoundingClientRect();
        return [L.x,L.y,box.left,box.top,box.right,box.bottom];
      } finally {delete stage.setPointerCapture;}
    })()`);
    const shifted=await dragFill(60,40);
    assert.ok(shifted[0]>0 && Math.abs(shifted[1])<.01 && shifted[2]<=.1);
    const edge=await dragFill(-5000,0);
    assert.ok(Math.abs(edge[4]-g.sw)<1);
    await key('R');
    const vertical=await dragFill(0,80);
    assert.ok(vertical[1]>0 && Math.abs(vertical[0])<.01 && vertical[3]<=.1);
    await key('0');assert.deepEqual(await evaluate('[L.x,L.y]'),[0,0]);
    await selectMode('fit');
    for(const id of ['fullscreenMode','lightBg']){
      await evaluate("$('lightMore').open=true;document.getElementById('"+id+"').focus()");
      assert.equal(await evaluate('document.activeElement.id'),id);
      await key('ArrowRight');assert.equal(await evaluate('S.lightIndex'),0);
      await key('Escape');
    }
    await evaluate("openLight(11)");await until("$('lightImage').complete");
    await evaluate("setLightZoom(2);L.x=50;applyLightTransform()");
    await key('ArrowRight');assert.deepEqual(await evaluate('[S.lightIndex,L.scale,L.x]'),[11,2,50]);
    await evaluate("openLight(0)");await until("$('lightImage').naturalWidth===1200");
    await evaluate("setLightZoom(2);L.x=30;L.y=-18;applyLightTransform()");
    await key('ArrowLeft');assert.deepEqual(await evaluate('[S.lightIndex,L.scale,L.x,L.y]'),[0,2,30,-18]);
    await key('ArrowRight');assert.equal(await evaluate("L.mode"),'fit');
    console.log('Fill pan and bounds, dropdown arrows and first/last view preservation: OK');
    assert.equal(await evaluate("document.getElementById('lightPosition').textContent"),'2 / 12');
    await until("$('lightImage').naturalWidth===300");
    g=await geometry();assert.ok(g.w<=g.sw+1&&g.h<=g.sh+1);
    await evaluate("$('keepLightTransformLight').checked=true;$('keepLightTransformLight').dispatchEvent(new Event('change'));setLightZoom(2);L.x=30;L.y=-18;applyLightTransform()");
    await key('ArrowLeft');await until("$('lightImage').naturalWidth===1200");
    assert.deepEqual(await evaluate("[L.mode,L.scale,L.x,L.y]"),['custom',2,30,-18]);
    await key('ArrowRight');await until("$('lightImage').naturalWidth===300");
    assert.deepEqual(await evaluate("[L.mode,L.scale,L.x,L.y]"),['custom',2,30,-18]);
    await evaluate("$('keepLightTransformLight').checked=false;$('keepLightTransformLight').dispatchEvent(new Event('change'))");
    console.log('Full-screen fit/original/fill and preserve/reset view: OK');
    await key('ArrowLeft');
    assert.equal(await evaluate("document.getElementById('lightPosition').textContent"),'1 / 12');
    await key('+');assert.notEqual(await evaluate("document.getElementById('zoomLevel').textContent"),'适应');
    await key('0');assert.equal(await evaluate("document.getElementById('zoomLevel').textContent"),'适应屏幕');
    await key('R');assert.match(await evaluate("document.getElementById('lightImage').style.transform"),/90deg/);
    await key('T');assert.equal(pins,1);
    await key(' ');assert.equal(await evaluate("document.getElementById('slideshowBtn').getAttribute('aria-pressed')"),'true');
    await key(' ');assert.equal(await evaluate("document.getElementById('slideshowBtn').getAttribute('aria-pressed')"),'false');
    await key('Escape');
    await until("!document.getElementById('lightbox').classList.contains('fullscreen-view')");
    assert.equal(win.isFullScreen(),false);assert.equal(await evaluate("document.getElementById('lightbox').open"),true);
    console.log('Fullscreen, arrow navigation, zoom, rotation, pin, slideshow, Esc: OK');
    await evaluate("document.getElementById('fullscreenLight').click()");
    await until("document.getElementById('lightbox').classList.contains('fullscreen-view')");
    await evaluate("document.getElementById('fullscreenExit').click()");
    await until("!document.getElementById('lightbox').classList.contains('fullscreen-view')");
    await evaluate("$('compareImages').click()");
    await until("$('compareDialog').open && $('compareImg0').naturalWidth>0 && $('compareImg1').naturalWidth>0");
    assert.ok(await evaluate("!$('compareBrowse0').hidden && $('compareSelect0').hidden && $('comparePicker').value==='thumbnails'"));
    await evaluate("$('compareBrowse1').click()");
    await until("$('compareChooser').open && $('chooserGrid').children.length===12 && $('chooserGrid').querySelector('img').naturalWidth>0");
    await evaluate("Promise.all([...document.querySelectorAll('#chooserGrid img')].map(img=>img.decode()))");
    await delay(200);
    fs.writeFileSync(path.join(qa,'chooser.png'),(await win.webContents.capturePage()).toPNG());
    await evaluate("$('chooserSearch').value='03 long';$('chooserSearch').dispatchEvent(new Event('input'))");
    assert.equal(await evaluate("$('chooserGrid').children.length"),1);
    await key('ArrowRight');
    assert.deepEqual(await evaluate("compareState.panes.map(p=>p.index)"),[0,1]);
    await evaluate("$('chooserGrid').firstElementChild.click()");await delay(100);
    assert.deepEqual(await evaluate("compareState.panes.map(p=>p.index)"),[0,3]);
    await evaluate("$('closeCompare').click()");await delay(100);
    await evaluate("$('comparePicker').value='list';$('comparePicker').dispatchEvent(new Event('change'));saveNow()");
    assert.equal(JSON.parse(fs.readFileSync(configPath)).comparePicker,'list');
    await evaluate("openCompare()");
    await until("$('compareBrowse0').hidden && !$('compareSelect0').hidden && $('compareImg0').naturalWidth>0");
    assert.deepEqual(await evaluate("compareState.panes.map(p=>p.index)"),[0,1]);
    await key('ArrowRight');assert.deepEqual(await evaluate("compareState.panes.map(p=>p.index)"),[1,1]);
    await key('ArrowLeft');assert.deepEqual(await evaluate("compareState.panes.map(p=>p.index)"),[0,1]);
    await until("$('compareImg0').naturalWidth===1200");
    console.log('Immediate comparison navigation: OK');
    await evaluate("$('compareZoomIn').click()");
    assert.deepEqual(await evaluate("compareState.panes.map(p=>p.view.zoom)"),[1.25,1.25]);
    const dragCompare=()=>evaluate(`(() => {
      const stage=$('compareStage0');stage.setPointerCapture=()=>{};
      try{stage.dispatchEvent(new PointerEvent('pointerdown',{button:0,pointerId:1,clientX:20,clientY:20}));stage.dispatchEvent(new PointerEvent('pointermove',{pointerId:1,clientX:70,clientY:45}));stage.dispatchEvent(new PointerEvent('pointerup',{pointerId:1}));}finally{delete stage.setPointerCapture;}
    })()`);
    await dragCompare();
    assert.ok(await evaluate("compareState.panes[0].view.x>0 && compareState.panes[0].view.x===compareState.panes[1].view.x"));
    await evaluate("$('compareSync').click();activateCompare(1);$('compareZoomIn').click()");
    assert.deepEqual(await evaluate("compareState.panes.map(p=>p.view.zoom)"),[1.25,1.5625]);
    await evaluate("$('compareSelect1').value='3';$('compareSelect1').dispatchEvent(new Event('change'))");
    assert.equal(await evaluate("compareState.panes[1].index"),3);
    await until("['compareScale0','compareScale1'].every(id=>document.getElementById(id).textContent.endsWith('%'))");
    assert.ok(await evaluate("['compareScale0','compareScale1'].every(id=>document.getElementById(id).getBoundingClientRect().width>20)"));
    const splitBefore=await evaluate("JSON.stringify(compareState.panes)");
    await evaluate(`(()=>{
      const d=$('compareDivider'), box=d.parentElement.getBoundingClientRect();
      d.setPointerCapture=()=>{};
      try { for(const type of ['pointerdown','pointermove','pointerup'])
        d.dispatchEvent(new PointerEvent(type,{button:0,pointerId:23,clientX:box.left+box.width*.65}));
      } finally {delete d.setPointerCapture;}
    })()`);
    assert.ok(await evaluate("$('compareStage0').clientWidth>$('compareStage1').clientWidth*1.4"));
    await key('F11');await until("$('compareDialog').classList.contains('fullscreen-view') && Math.abs($('compareDialog').clientWidth-innerWidth)<2");
    assert.ok(win.isFullScreen());
    await key('Escape');await until("$('compareDialog').open && !$('compareDialog').classList.contains('fullscreen-view')");
    assert.equal(win.isFullScreen(),false);
    assert.equal(await evaluate("JSON.stringify(compareState.panes)"),splitBefore);
    assert.ok(await evaluate("Math.abs(splitRatio-.65)<.02"));
    await evaluate("$('compareDivider').dispatchEvent(new MouseEvent('dblclick'))");
    assert.ok(await evaluate("Math.abs($('compareStage0').clientWidth-$('compareStage1').clientWidth)<2"));
    await evaluate("$('compareFullscreen').click()");await until("$('compareDialog').classList.contains('fullscreen-view')");
    await evaluate("$('compareFullscreen').click()");await until("!$('compareDialog').classList.contains('fullscreen-view')");
    console.log('Comparison split drag, equal reset and fullscreen view retention: OK');
    const positions=await evaluate("compareState.panes.map(p=>[p.index,p.view.zoom,p.view.x,p.view.y])");
    await evaluate("$('compareLock0').click()");
    await key('ArrowRight');
    assert.deepEqual(await evaluate("compareState.panes.map(p=>p.index)"),[0,4]);
    assert.ok(await evaluate("$('compareSelect0').disabled && $('compareNext0').disabled"));
    await key('ArrowLeft');
    await evaluate("$('compareSwap').click()");
    assert.deepEqual(await evaluate("compareState.panes.map(p=>[p.index,p.view.zoom,p.view.x,p.view.y])"),positions.slice().reverse());
    assert.equal(await evaluate("compareState.locked"),1);
    await key('ArrowRight');
    assert.deepEqual(await evaluate("compareState.panes.map(p=>p.index)"),[4,0]);
    await evaluate("$('compareLock1').click()");
    assert.equal(await evaluate("compareState.locked"),null);
    console.log('Lock, navigate, swap with independent views, unlock: OK');
    fs.writeFileSync(path.join(qa,'compare-preview.png'),(await win.webContents.capturePage()).toPNG());
    win.setContentSize(940,640);await delay(300);
    assert.ok(await evaluate("$('compareStage0').clientWidth>300 && $('compareStage1').clientWidth>300"));
    await evaluate("$('closeCompare').click()");await delay(100);
    assert.ok(await evaluate("$('lightbox').open && !$('compareDialog').open"));
    console.log('Comparison selection, sync/independent zoom, synchronized pan, narrow layout: OK');
    await evaluate("window.savedCompareFiles=S.compareFiles;S.compareFiles=Array.from({length:10000},(_,i)=>i===0?S.filtered[0]:{...S.filtered[1],relative:'sample-'+i+'.svg'})");
    const beforeMemory=await win.webContents.executeJavaScript("performance.memory.usedJSHeapSize");
    const perf=await evaluate("(()=>{const t0=performance.now();openCompare();return [performance.now()-t0,$('compareSelect0').length,$('compareRange0').length,$('compareSelect1').length,performance.memory.usedJSHeapSize]})()");
    console.log('10k simulated records: open ms, options per picker/range, heap before/after',perf.slice(0,4),beforeMemory,perf[4]);
    assert.deepEqual(perf.slice(1,4),[100,100,100]);
    win.webContents.setZoomFactor(1.5);
    await evaluate("S.cfg.interfaceTextSize='extra';applyTextSize()");
    for(const lang of ['en-US','ja-JP','zh-CN']){
      await evaluate(`setLanguage('${lang}',false)`);
      await delay(150);
      const sizes=await evaluate(`[document.querySelector('.compare-header'),document.querySelector('.compare-pick'),$('compareSelect0'),$('compareStage0'),$('compareRange0')].map(el=>[el.clientWidth,el.scrollWidth,el.clientHeight])`);
      console.log('Narrow comparison',lang,JSON.stringify(sizes));
      assert.ok(sizes.slice(0,2).every(([w,s])=>s<=w+1) && sizes[2][0]>60 && sizes[3][2]>50 && sizes[4][0]>100);
    }
    win.webContents.setZoomFactor(1);
    await evaluate("S.cfg.interfaceTextSize='standard';applyTextSize()");
    await delay(150);
    await evaluate("setSplit(.01)");
    assert.ok(await evaluate("$('comparePane0').clientWidth>=270 && $('comparePane0').scrollWidth<=$('comparePane0').clientWidth+1"));
    await evaluate("$('compareEqual').click()");
    await evaluate("$('compareRange1').value='9900';$('compareRange1').dispatchEvent(new Event('change'));$('compareSelect1').value='9999';$('compareSelect1').dispatchEvent(new Event('change'))");
    assert.ok(await evaluate("compareState.panes[1].index===9999 && $('compareNext1').disabled"));
    await evaluate("$('comparePrev1').click();$('compareRange1').value='100';$('compareRange1').dispatchEvent(new Event('change'));$('comparePrev1').click()");
    assert.ok(await evaluate("compareState.panes[1].index===99 && $('compareRange1').value==='0' && $('compareSelect1').value==='99'"));
    await evaluate("$('closeCompare').click();S.compareFiles=window.savedCompareFiles;delete window.savedCompareFiles");await delay(100);
    await key('F11');
    await evaluate("$('lightMore').open=true;$('compareImages').focus();$('compareImages').click()");
    await until("$('compareDialog').open && $('compareDialog').classList.contains('fullscreen-view')");
    await key('Escape');await key('F11');
    assert.equal(await evaluate("document.activeElement.id"),'compareStage0');
    await evaluate("$('closeCompare').click()");await delay(100);
    assert.equal(await evaluate("document.activeElement.id"),'lightStage');
    await key('Escape');

    await evaluate("$('closeLight').click();$('showViewSettings').click();$('settings-viewerBehavior-tab').click();$('autoRefresh').click();$('closeViewSettings').click();saveNow()");
    await until("api('/api/changes').then(x=>x.active)");
    await evaluate("document.querySelector('#grid .card').click()");
    const sub=path.join(fixture,'new directory');fs.mkdirSync(sub);fs.copyFileSync(path.join(__dirname,'assets','brand.png'),path.join(sub,'new.png'));
    await delay(4200);assert.equal(await evaluate("S.data.files.length"),12);
    await evaluate("$('closeLight').click()");
    await until("S.data.files.length===13 && S.selected.has('new directory')");
    await evaluate("$('showViewSettings').click();$('settings-viewerBehavior-tab').click();$('autoRefresh').click();$('closeViewSettings').click();saveNow()");
    await until("api('/api/changes').then(x=>!x.active)");
    await evaluate("$('comparePicker').value='thumbnails';$('comparePicker').dispatchEvent(new Event('change'));S.selected=new Set(['new directory']);render();openLight(0);openCompare()");
    await until("$('compareDialog').open && $('compareImg1').naturalWidth>0");
    assert.equal(await evaluate("paneFiles(0).length"),1);
    win.webContents.setZoomFactor(1.5);
    await evaluate("S.cfg.interfaceTextSize='extra';applyTextSize()");
    for(const lang of ['en-US','ja-JP','zh-CN']){
      await evaluate("setLanguage('"+lang+"',false)");
      await evaluate("$('compareBrowse1').click()");
      await delay(250);
      assert.ok(await evaluate("['compareChooser','chooserGrid','comparePane0','comparePane1'].every(id=>$(id).scrollWidth<=$(id).clientWidth+1)"));
      if(lang==='zh-CN')fs.writeFileSync(path.join(qa,'chooser-narrow.png'),(await win.webContents.capturePage()).toPNG());
      await evaluate("$('chooserClose').click()");await delay(80);
    }
    win.webContents.setZoomFactor(1);
    await evaluate("S.cfg.interfaceTextSize='standard';applyTextSize()");
    await evaluate("$('compareBrowse1').click();$('chooserFolder').value='2';$('chooserFolder').dispatchEvent(new Event('change'))");
    assert.equal(await evaluate("$('chooserGrid').children.length"),12);
    await evaluate("$('chooserGrid').children[2].click()");await delay(100);
    assert.deepEqual(await evaluate("[paneFiles(0).length,paneFiles(1).length,compareState.panes[1].index,...S.selected]"),[1,12,2,'new directory']);
    await evaluate("$('compareNext1').click();$('compareLock1').click();$('compareSwap').click()");
    assert.ok(await evaluate("$('compareBrowse0').disabled && paneFiles(0).length===12 && compareState.panes[0].index===3"));
    await evaluate("$('compareBrowse1').click();$('chooserClose').click()");await delay(100);
    assert.equal(await evaluate("paneFiles(1).length"),1);
    await evaluate("$('closeCompare').click()");await delay(100);
    await evaluate("$('closeLight').click();S.selected.add('');render()");
    console.log('Visual chooser, classic setting, independent unselected folders and swap: OK');
    fs.unlinkSync(path.join(sub,'new.png'));await delay(4000);assert.equal(await evaluate("S.data.files.length"),13);
    console.log('Auto-refresh deferred during modal, newly discovered folder selected, disabling stops refresh: OK');
    await evaluate("document.querySelector('#grid .card').click()");
    await evaluate("document.getElementById('closeLight').click()");
    assert.equal(await evaluate("document.getElementById('lightbox').open"),false);
    console.log('Fullscreen buttons and close: OK');
  } catch(error){console.error(error);process.exitCode=1;}
  finally {if(win&&!win.isDestroyed())win.destroy();if(server) await new Promise(resolve=>server.server.close(resolve));app.exit(process.exitCode||0);}
});
