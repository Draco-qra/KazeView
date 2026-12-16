'use strict';
const {app,BrowserWindow}=require('electron');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {normalizeConfig}=require('./server.cjs');
const qa=path.join(__dirname,'qa-pin-manager');
const data=path.join(qa,'data'), root=path.join(qa,'mixed-gif');
fs.mkdirSync(data,{recursive:true});fs.mkdirSync(root,{recursive:true});
for(let i=0;i<2;i++){
  const folder=path.join(root,'Long directory '.repeat(5)+i);
  fs.mkdirSync(folder,{recursive:true});
  const {GIFEncoder}=require('./vendor/gifenc/gifenc.esm.js');
  const gif=GIFEncoder(), width=i?200:400, height=i?400:200;
  for(const color of [1,2]){
    const pixels=new Uint8Array(width*height);
    pixels.fill(color,width*20,width*(height-20));
    gif.writeFrame(pixels,width,height,{palette:[[0,0,0],[210,60,50],[32,126,190]],transparent:true,transparentIndex:0,delay:200});
  }
  gif.finish();
  fs.writeFileSync(path.join(folder,'pin-same.gif'),gif.bytes());
}
fs.writeFileSync(path.join(data,'config.json'),JSON.stringify(normalizeConfig({root})));
app.setPath('userData',path.join(qa,'profile'));
process.env.PORTABLE_EXECUTABLE_DIR=data;
// Keep the isolated test windows transparent and non-activating while preserving native visibility state.
app.on('browser-window-created',(_event,win)=>{
  win.setOpacity(0); win.setSkipTaskbar(true); win.show=win.showInactive.bind(win);
});
require('./desktop.cjs');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label){
  for(let i=0;i<120;i++){const r=await fn();if(r)return r;await delay(100);}
  throw Error('Timeout: '+label);
}
app.whenReady().then(async()=>{
  try{
    const main=await until(()=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/?token=')),'main viewport');
    const evaluate=code=>main.webContents.executeJavaScript(code,true);
    await until(()=>evaluate("document.querySelectorAll('#grid .card').length===2"),'scan');
    await evaluate("Promise.all(S.filtered.map(f=>pinFileToDesktop(f)))");
    await until(()=>evaluate("desktopHost.listPins().then(x=>x.length===2)"),'two pins');
    let pins=await evaluate("desktopHost.listPins()");
    assert.ok(pins.every(p=>p.visible));assert.ok(pins.every(p=>p.name.startsWith('pin-')));
    const actualPins=()=>BrowserWindow.getAllWindows().filter(w=>w!==main);
    await until(()=>actualPins().length===2&&actualPins().every(w=>w.isVisible()),'native windows visible');
    await evaluate("$('showViewSettings').click();$('settings-pins-tab').click();$('managePinsSettings').click()");
    await until(()=>evaluate("document.querySelectorAll('.pin-manager-row').length===2"),'manager rows');
    await until(()=>evaluate("document.querySelectorAll('.pin-preview img').length===2 && [...document.querySelectorAll('.pin-preview img')].every(img=>img.naturalWidth>0 && img.naturalWidth<=96)"),'preview thumbnails');
    const locked=actualPins().find(w=>new URL(w.webContents.getURL()).searchParams.get('id')===pins[0].id);
    const originBounds=locked.getBounds();
    assert.ok(pins.every(p=>path.dirname(p.directory)===root));
    assert.notEqual(pins[0].directory,pins[1].directory);
    main.setContentSize(940,640);main.webContents.setZoomFactor(1.5);
    await evaluate("S.cfg.interfaceTextSize='extra';applyTextSize()");
    for(const lang of ['en-US','ja-JP','zh-CN']){
      await evaluate("setLanguage('"+lang+"',false)");
      await delay(250);
      assert.ok(await evaluate("[...document.querySelectorAll('#pinManagerDialog,.pin-manager-row,.pin-manager-actions')].every(el=>el.scrollWidth<=el.clientWidth+1)"));
    }
    main.webContents.setZoomFactor(1);await evaluate("S.cfg.interfaceTextSize='standard';applyTextSize()");
    await delay(150);
    await evaluate("renderPinManager([{id:'a',name:'same.gif',directory:'a',preview:''},{id:'b',name:'same.gif',directory:'b',preview:'data:image/png;base64,AAAA'}])");
    await until(()=>evaluate("[...document.querySelectorAll('.pin-preview')].every(el=>el.textContent==='GIF')"),'fallback');
    assert.deepEqual(await evaluate("[...document.querySelectorAll('.pin-directory')].map(el=>el.textContent)"),['a','b']);
    await evaluate("refreshPinManager()");
    await evaluate("document.querySelector('.pin-manager-row button').focus();document.activeElement.click()");
    await until(()=>locked.webContents.executeJavaScript("document.querySelector('#stage').classList.contains('locked')"),'pin locked');
    await evaluate("$('arrangePins').click()");await delay(250);
    assert.deepEqual(locked.getBounds(),originBounds);
    assert.ok(await evaluate("document.activeElement===document.querySelector('.pin-manager-row button')"));
    const nonOverlap=()=>{
      const [a,b]=actualPins().map(w=>w.getBounds());
      return a.x+a.width<=b.x || b.x+b.width<=a.x || a.y+a.height<=b.y || b.y+b.height<=a.y;
    };
    assert.ok(nonOverlap());
    await evaluate("document.querySelector('.pin-manager-row button').click()");
    await until(()=>locked.webContents.executeJavaScript("!document.querySelector('#stage').classList.contains('locked')"),'pin unlocked');
    await evaluate("$('arrangePins').click()");await delay(250);
    assert.ok(nonOverlap());
    for(const w of actualPins()){
      const b=w.getBounds(), a=require('electron').screen.getDisplayMatching(b).workArea;
      assert.ok(b.x>=a.x-1 && b.y>=a.y-1 && b.x+b.width<=a.x+a.width+1 && b.y+b.height<=a.y+a.height+1);
    }
    console.log('Pin previews, lock/unlock, locked bounds and non-overlapping work area arrangement: OK');
    await evaluate("$('hideAllPins').click()");
    await until(()=>actualPins().every(w=>!w.isVisible()),'hide all');
    assert.ok((await evaluate("desktopHost.listPins()")).every(p=>!p.visible));
    await evaluate("$('showAllPins').click()");
    await until(()=>actualPins().every(w=>w.isVisible()),'restore all');
    const id=pins[0].id;
    await evaluate('desktopHost.managePins("hide",'+JSON.stringify(id)+')');
    await until(()=>actualPins().filter(w=>w.isVisible()).length===1,'hide one');
    await evaluate('desktopHost.managePins("show",'+JSON.stringify(id)+')');
    await until(()=>actualPins().filter(w=>w.isVisible()).length===2,'restore one');
    await evaluate("$('closePinManager').click();$('closeViewSettings').click();$('refresh').click()");
    await until(()=>evaluate("!S.busy"),'rescan');
    assert.equal((await evaluate("desktopHost.listPins()")).length,2);
    await evaluate('desktopHost.managePins("close",'+JSON.stringify(id)+')');
    await until(()=>actualPins().length===1,'close one');
    await evaluate("$('showViewSettings').click();$('settings-pins-tab').click();$('managePinsSettings').click();$('closeAllPins').click()");
    await until(()=>actualPins().length===0,'close all');
    assert.equal((await evaluate("desktopHost.listPins()")).length,0);
    console.log('Native pin manager: two real windows; individual and batch visibility/close; rescan persistence: OK');
    const pin=idx=>evaluate("desktopHost.pinImage(S.filtered["+idx+"].id,'en-US',false,'standard','pin-same.gif',fullPath(S.filtered["+idx+"]))");
    for(let i=0;i<10;i++)assert.ok((await pin(i%2)).ok);
    await until(()=>evaluate("desktopHost.listPins().then(p=>p.length===10 && p.every(x=>x.preview))"),'10 previews');
    assert.equal((await pin(0)).error,'PIN_LIMIT');
    assert.ok((await evaluate("desktopHost.managePins('arrange')")).ok);
    const bounds=()=>actualPins().map(w=>w.getBounds());
    const layout=bounds();
    for(const [i,a] of layout.entries())for(const b of layout.slice(i+1)){
      assert.ok(a.x+a.width<=b.x || b.x+b.width<=a.x || a.y+a.height<=b.y || b.y+b.height<=a.y);
    }
    const {screen}=require('electron'), match=screen.getDisplayMatching;
    try {
      screen.getDisplayMatching=()=>({id:1,workArea:{x:0,y:0,width:140,height:140}});
      await evaluate("managePin('arrange')");
      assert.ok(await evaluate("$('pinArrangeStatus').textContent===t('pinNoRoom')"));
      assert.deepEqual(bounds(),layout);
    } finally {screen.getDisplayMatching=match;}
    await evaluate("desktopHost.managePins('hide')");
    await until(()=>actualPins().every(w=>!w.isVisible()),'10 hidden');
    assert.equal((await pin(1)).error,'PIN_LIMIT');
    await evaluate("desktopHost.managePins('show')");
    await until(()=>actualPins().every(w=>w.isVisible()),'10 shown');
    await evaluate("desktopHost.listPins().then(p=>desktopHost.managePins('close',p[0].id))");
    await until(()=>actualPins().length===9,'release slot');
    assert.ok((await pin(1)).ok);
    await evaluate("desktopHost.managePins('close')");
    await until(()=>actualPins().length===0,'10 closed');
    console.log('Ten mixed pins, no-room rollback, limit and slot reuse: OK');
    assert.equal(await evaluate("$('appVersion').textContent"),'v'+require('./package.json').version);
    const {dialog}=require('electron');
    const prompt=dialog.showMessageBoxSync;
    const choices=[0,1,0,0,2];
    try {
      dialog.showMessageBoxSync=(_win,options)=>{
        assert.equal(options.cancelId,0);
        assert.equal(options.buttons.length,3);
        assert.ok(choices.length,'unexpected close prompt');
        return choices.shift();
      };
      await evaluate("window.realSave=saveNow;saveNow=async()=>false;void 0");
      main.close();
      await until(()=>choices.length===4,'failed save prompts before closing');
      assert.ok(!main.isDestroyed());
      main.close();
      await until(()=>choices.length===2,'retry after failure and return');
      assert.ok(!main.isDestroyed());
      await evaluate("saveNow=()=>new Promise(resolve=>{window.completeSave=resolve});void 0");
      const started=Date.now();
      main.close();
      await until(()=>choices.length===1,'timeout prompt');
      assert.ok(Date.now()-started>=3800);
      await evaluate("completeSave(true);delete window.completeSave");
      await delay(250);
      assert.ok(!main.isDestroyed(),'late success must not close after cancel');
      await evaluate("saveNow=window.realSave;delete window.realSave;void 0");
      assert.equal(await evaluate("saveNow()"),true);
      console.log('Cancel, retry, timeout, late completion and recovered save: OK');
      await evaluate("saveNow=async()=>false;void 0");
      const closed=new Promise(resolve=>main.once('closed',resolve));
      main.close();
      await closed;
      assert.equal(choices.length,0);
      console.log('Explicit discard closes the window: OK');
    }finally{dialog.showMessageBoxSync=prompt;}
    process.exitCode=0;
  }catch(error){console.error(error);process.exitCode=1;}
  finally{app.exit(process.exitCode||0);}
});