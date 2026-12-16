'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createApp, normalizeConfig } = require('./server.cjs');
const delay = ms => new Promise(resolve => setTimeout(resolve,ms));
test('新配置默认安全关闭，旧 JSON 与非法值兼容', () => {
  const defaults=normalizeConfig({});
  assert.equal(defaults.autoRefresh,false);
  assert.equal(defaults.keepLightTransform,false);
  assert.equal(defaults.comparePicker,'thumbnails');
  assert.equal(normalizeConfig({comparePicker:'list'}).comparePicker,'list');
  assert.equal(normalizeConfig({comparePicker:'x'}).comparePicker,'thumbnails');
  assert.equal(defaults.fullscreenMode,'fit');
  assert.equal(normalizeConfig({fullscreenMode:'invalid',autoRefresh:'true'}).fullscreenMode,'fit');
  assert.equal(normalizeConfig({fullscreenMode:'invalid',autoRefresh:'true'}).autoRefresh,false);
  assert.equal(normalizeConfig({fullscreenMode:'fill',keepLightTransform:true}).fullscreenMode,'fill');
});
test('自动刷新监听当前目录、稳定合并、重扫确认、关闭与换根', async () => {
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'kaze-watch-test-'));
  const root=path.join(base,'root'),other=path.join(base,'other'),configPath=path.join(root,'config.json');
  fs.mkdirSync(root);fs.mkdirSync(other);
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="100" height="60"/>';
  fs.writeFileSync(path.join(root,'a.svg'),svg);
  fs.writeFileSync(configPath,JSON.stringify(normalizeConfig({autoRefresh:true})));
  const viewer=createApp({configPath});
  const {origin,token}=await viewer.start();
  const api=async (route,data)=>{
    const res=await fetch(origin+route,{method:data===undefined?'GET':'POST',headers:{'X-Viewer-Token':token,'Content-Type':'application/json'},...(data===undefined?{}:{body:JSON.stringify(data)})});
    assert.ok(res.ok);return res.json();
  };
  const until=async (fn,label)=>{
    for(let n=0;n<100;n++){let result=await fn();if(result)return result;await delay(60);}
    throw new Error(label);
  };
  async function scan(dir){await api('/api/scan',{root:dir});return until(async()=>{const r=await api('/api/data');return r.job.status==='ready'?r.snapshot:false;},'scan');}
  async function dirty(){return until(async()=>(await api('/api/changes')).dirty,'watch event');}
  try{
    assert.equal((await scan(root)).files.length,1);
    let changes=await api('/api/changes');assert.equal(changes.active,true);assert.equal(changes.dirty,false);
    await api('/api/settings',{keepLightTransform:true,fullscreenMode:'original'});
    await delay(1400);assert.equal((await api('/api/changes')).dirty,false,'saving settings inside root must not trigger a scan');
    fs.mkdirSync(path.join(root,'nested'));
    fs.writeFileSync(path.join(root,'nested','b.svg'),svg);
    await dirty();assert.equal((await scan(root)).files.length,2);
    assert.equal((await api('/api/changes')).dirty,false);
    fs.writeFileSync(path.join(root,'a.svg'),svg.replace('100','120'));await dirty();
    assert.equal((await scan(root)).files.length,2);
    fs.unlinkSync(path.join(root,'a.svg'));await dirty();assert.equal((await scan(root)).files.length,1);
    fs.writeFileSync(path.join(root,'c.svg'),svg);await dirty();
    await api('/api/cancel-scan',{});assert.equal((await api('/api/changes')).dirty,false);
    await scan(other);assert.equal((await api('/api/changes')).root,other);
    fs.writeFileSync(path.join(root,'old.svg'),svg);await delay(1400);assert.equal((await api('/api/changes')).dirty,false,'old root no longer listened to');
    fs.writeFileSync(path.join(other,'z.svg'),svg);await dirty();
    await api('/api/settings',{autoRefresh:false});changes=await api('/api/changes');assert.equal(changes.active,false);assert.equal(changes.dirty,false);
    fs.writeFileSync(path.join(other,'new.svg'),svg);await delay(1400);assert.equal((await api('/api/changes')).dirty,false);
  }finally{viewer.server.closeAllConnections();await new Promise(resolve=>viewer.server.close(resolve));if(path.dirname(base)===os.tmpdir()&&path.basename(base).startsWith('kaze-watch-test-'))fs.rmSync(base,{recursive:true,force:true});}
});
test('监听异常后重试、补扫、限次停止、手动恢复及取消旧任务', async t => {
  const {EventEmitter}=require('node:events');
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'kaze-retry-'));
  const other=path.join(base,'other');fs.mkdirSync(other);
  let fail=false, live, attempts=0;
  const viewer=createApp({configPath:path.join(base,'config.json'),watchRetryDelays:[80,100,120],
    watchDirectory(){
      attempts++;
      if(fail)throw Error('offline');
      live=new EventEmitter();live.close=()=>{};return live;
    }});
  const {origin,token}=await viewer.start();
  t.after(async()=>{viewer.server.closeAllConnections();await new Promise(resolve=>viewer.server.close(resolve));
    if(path.dirname(base)===os.tmpdir() && path.basename(base).startsWith('kaze-retry-'))fs.rmSync(base,{recursive:true,force:true});});
  const api=async(route,data)=>{const res=await fetch(origin+'/api/'+route,{method:data?'POST':'GET',headers:{'X-Viewer-Token':token,'Content-Type':'application/json'},body:JSON.stringify(data)});assert.ok(res.ok);return res.json()};
  async function scan(root){
    await api('scan',{root});
    for(let i=0;i<100;i++){if((await api('data')).job.status==='ready')return;await delay(20);}
    throw Error('scan timeout');
  }
  await api('settings',{autoRefresh:true});await scan(base);
  live.emit('error',Error('interrupted'));
  await delay(1500);const recovered=await api('changes');
  assert.ok(recovered.active && recovered.dirty && !recovered.error);
  fail=true;const prior=attempts;live.emit('error',Error('offline'));
  await delay(550);assert.equal(attempts-prior,3);
  assert.equal((await api('changes')).retry,0);
  fail=false;await scan(base);assert.ok((await api('changes')).active);
  live.emit('error',Error('switch'));await scan(other);const afterSwitch=attempts;
  await delay(200);assert.equal(attempts,afterSwitch);assert.equal((await api('changes')).root,other);
  live.emit('error',Error('disable'));await api('settings',{autoRefresh:false});
  await delay(200);assert.equal(attempts,afterSwitch);assert.equal((await api('changes')).active,false);
});
