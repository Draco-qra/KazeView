'use strict';
const {app,BrowserWindow,nativeImage}=require('electron');
const fs=require('node:fs'),path=require('node:path');
const {createApp,normalizeConfig}=require('./server.cjs');
const qa=path.join(__dirname,'qa-large-directory');
app.setPath('userData',path.join(qa,'profile'));
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const memory=()=>Math.round(app.getAppMetrics().reduce((n,p)=>n+p.memory.workingSetSize,0)/1024);
app.whenReady().then(async()=>{
  let server,win;
  try {
    const root=path.join(qa,'images');
    const image=nativeImage.createFromPath(path.join(__dirname,'assets','brand.png')).resize({width:480,height:320}).toJPEG(85);
    for(let i=0;i<100;i++){
      const dir=path.join(root,String(i));
      fs.mkdirSync(dir,{recursive:true});
      for(let j=0;j<100;j++){
        const file=path.join(dir,j+'.jpg');
        if(!fs.existsSync(file))fs.writeFileSync(file,image,{flag:'wx'});
      }
    }
    const configPath=path.join(qa,'config.json');
    fs.writeFileSync(configPath,JSON.stringify(normalizeConfig({root,pageSize:60})));
    server=createApp({configPath});
    const {origin,token}=await server.start();
    win=new BrowserWindow({show:false,width:1280,height:720,webPreferences:{offscreen:true,backgroundThrottling:false}});
    const run=code=>win.webContents.executeJavaScript(code);
    const start=performance.now();
    await win.loadURL(origin+'/?token='+token);
    while(!await run("S.compareFiles?.length===10000 && document.querySelector('#grid .card')!==null")){
      if(performance.now()-start>90000)throw Error('Scan timeout');
      await sleep(50);
    }
    const readyMs=Math.round(performance.now()-start),readyMiB=memory();
    await run("openLight(0);$('lightImage').decode()");
    const result=await run(`(async()=>{
      const start=performance.now();
      openCompare();
      await Promise.all([0,1].map(i=>$('compareImg'+i).decode()));
      const openMs=performance.now()-start, samples=[];
      for(let i=1;i<=100;i++){
        const t=performance.now();
        setCompareImage(0,i);
        await $('compareImg0').decode();
        samples.push(performance.now()-t);
      }
      samples.sort((a,b)=>a-b);
      return {openMs,medianMs:samples[49],p95Ms:samples[94]};
    })()`);
    const compareMiB=memory();
    await run(`(async()=>{
      $('compareBrowse0').click();
      if($('chooserGrid').children.length!==36 || $('chooserPage').length!==278 || $('chooserPage').value!=='2') throw Error('Current page');
      $('chooserNext').click();$('chooserPrev').click();
      if(!$('chooserGrid').querySelector('[aria-pressed="true"]'))throw Error('Current selection');
      $('chooserPage').value='277';$('chooserPage').dispatchEvent(new Event('change'));
      if($('chooserGrid').children.length!==28 || !$('chooserNext').disabled) throw Error('Last page');
      $('chooserGrid').lastElementChild.click();
      await $('compareImg0').decode();
      if(compareState.panes[0].index!==9999)throw Error('Last image');
    })()`);
    console.log('Visual picker: 10,000 images, page restore, 36 cards, last page and final image OK');
    await run("$('closeCompare').click();$('closeLight').click()");
    await sleep(2000);
    console.log(JSON.stringify({readyMs,...result,readyMiB,compareMiB,closedMiB:memory()}));
  }catch(err){console.error(err);process.exitCode=1;}
  finally{win?.destroy();server?.server.closeAllConnections();server?.server.close();app.exit(process.exitCode||0);}
});
