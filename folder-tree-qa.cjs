'use strict';
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createApp, normalizeConfig } = require('./server.cjs');
const qa = path.join(__dirname, 'qa-tree-v1.3');
fs.mkdirSync(qa, { recursive: true });
app.setPath('userData', path.join(qa, 'profile'));
let win, server;
const result = { checks: [], errors: [], sourceId:require('./tools/qa-source-id.cjs')(), testedAt:new Date().toISOString() };
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const evaluate = code => win.webContents.executeJavaScript(code, true);
async function until(code, label) {
  for (let i=0;i<100;i++) { if(await evaluate(code)){result.checks.push(label);return}await delay(100) }
  throw new Error('Timeout: '+label);
}
async function rows(){return evaluate("[...document.querySelectorAll('#folders .folder')].map(row=>row.dataset.folder)")}
async function toggle(id){await evaluate(`document.querySelectorAll('#folders .folder').values().find(row=>row.dataset.folder===${JSON.stringify(id)}).querySelector('.folder-toggle').click()`)}
async function search(value){await evaluate(`document.getElementById('folderSearch').value=${JSON.stringify(value)};document.getElementById('folderSearch').dispatchEvent(new Event('input'))`)}
async function checked(id){return evaluate(`[...document.querySelectorAll('#folders .folder')].find(row=>row.dataset.folder===${JSON.stringify(id)}).querySelector('input').checked`)}
async function select(id){await evaluate(`[...document.querySelectorAll('#folders .folder')].find(row=>row.dataset.folder===${JSON.stringify(id)}).querySelector('input').click()`)}
async function check(label, fn){await fn();result.checks.push(label)}
app.whenReady().then(async()=>{
  try{
    const fixture=path.join(qa,'fixture'),configPath=path.join(qa,'config.json');
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="100" height="80"><rect width="100" height="80" fill="#5588aa"/></svg>';
    const folders=['','甲','甲/子目录','甲/子目录/深层目标','甲/第二子目录','甲乙','乙','乙/分支'];
    for(let i=0;i<30;i++)folders.push('其他目录 '+String(i+1).padStart(2,'0'));
    for(const folder of folders){fs.mkdirSync(path.join(fixture,folder),{recursive:true});fs.writeFileSync(path.join(fixture,folder,'示例.svg'),svg)}
    fs.mkdirSync(path.join(fixture,'空目录'),{recursive:true});
    fs.mkdirSync(path.join(fixture,'只有PDF'),{recursive:true});
    fs.copyFileSync(path.join(__dirname,'qa','fixture','PDF 文档','两页中文预览.pdf'),path.join(fixture,'只有PDF','文档.pdf'));
    const selected=['甲/子目录/深层目标','乙'];
    fs.writeFileSync(configPath,JSON.stringify(normalizeConfig({root:fixture,selectedFolders:selected,pageSize:500,thumbnailSize:80})));
    server=createApp({configPath});const {origin,token}=await server.start();
    win=new BrowserWindow({width:1460,height:930,show:false,backgroundColor:'#11151c',webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,offscreen:true}});win.setMenu(null);
    win.webContents.on('console-message',(_event,details)=>{if(details.level==='error'||details.level===3)result.errors.push(details.message)});
    await win.loadURL(origin+'/?token='+token);
    await until("document.querySelectorAll('#grid .card').length===2&&document.querySelectorAll('#folders .folder').length===1",'首次打开所有目录收起，已选深层图片仍显示');
    await check('根目录默认折叠且正确半选',async()=>{assert.deepEqual(await rows(),['']);assert.equal(await evaluate("document.querySelector('#folders input').indeterminate"),true);assert.equal(await evaluate("document.querySelector('#folders .folder-toggle').getAttribute('aria-expanded')"),'false')});
    const before=await evaluate("[...document.querySelectorAll('#grid .card')].map(card=>card.title)");
    await toggle('');
    await check('展开只显示直属子目录',async()=>{const ids=await rows();assert.ok(ids.includes('甲'));assert.ok(!ids.includes('甲/子目录'));assert.ok(!ids.includes('空目录'));assert.ok(!ids.includes('只有PDF'))});
    await toggle('甲');await toggle('甲/子目录');
    await check('三级目录可以逐层展开',async()=>assert.ok((await rows()).includes('甲/子目录/深层目标')));
    await toggle('甲');
    await check('单独收起隐藏全部后代，预览和选择不变',async()=>{assert.ok(!(await rows()).includes('甲/子目录'));assert.deepEqual(await evaluate("[...document.querySelectorAll('#grid .card')].map(card=>card.title)"),before)});
    await toggle('甲');
    await check('重新展开父目录保留下级展开状态',async()=>assert.ok((await rows()).includes('甲/子目录/深层目标')));
    await evaluate("document.getElementById('collapseFolders').click()");
    await search('深层目标');
    await check('搜索穿透折叠目录并展示完整父级路径',async()=>assert.deepEqual(await rows(),['','甲','甲/子目录','甲/子目录/深层目标']));
    await toggle('甲');
    await check('搜索结果中的目录也能收起和展开',async()=>{assert.deepEqual(await rows(),['','甲']);await toggle('甲');assert.equal((await rows()).length,4)});
    await search('');
    await check('清空搜索恢复原来的全部收起状态',async()=>assert.deepEqual(await rows(),['']));
    await search('不存在的目录');
    await check('无搜索结果有明确提示',async()=>{assert.deepEqual(await rows(),[]);assert.equal(await evaluate("document.getElementById('folders').innerText"),'没有匹配的文件夹')});
    await evaluate("document.getElementById('expandFolders').click()");
    await check('全部展开清除搜索并展示各级目录',async()=>{assert.equal((await rows()).length,folders.length);assert.equal(await evaluate("document.getElementById('folderSearch').value"),'')});
    await check('深层节点选择和父级半选保持正确',async()=>{assert.equal(await checked('甲/子目录/深层目标'),true);assert.equal(await checked('乙'),false);assert.equal(await evaluate("[...document.querySelectorAll('#folders .folder')].find(row=>row.dataset.folder==='乙').querySelector('input').indeterminate"),true)});
    await toggle('甲');await select('甲');
    await check('勾选收起的父目录仍选中全部下级，不展开目录',async()=>{assert.ok(!(await rows()).includes('甲/子目录'));assert.equal(await checked('甲'),true);assert.equal(await evaluate("document.querySelectorAll('#grid .card').length"),5);assert.equal(await checked('甲乙'),false)});
    await select('甲');
    await check('取消父目录勾选清除隐藏后代，其他分支不受影响',async()=>assert.equal(await evaluate("document.querySelectorAll('#grid .card').length"),1));
    await evaluate("document.getElementById('allFolders').click();document.getElementById('collapseFolders').click()");
    await check('全选与全部收起相互独立',async()=>{assert.deepEqual(await rows(),['']);assert.equal(await evaluate("document.querySelectorAll('#grid .card').length"),folders.length)});
    await evaluate("document.getElementById('expandFolders').click();document.getElementById('includePDF').click()");
    await check('PDF 开关仍控制文档目录显示',async()=>assert.ok((await rows()).includes('只有PDF')));
    if (!(await checked('只有PDF'))) await select('只有PDF');
    await evaluate("document.querySelector('[aria-label=\"查看 只有PDF/文档.pdf\"]').scrollIntoView()");
    await until("document.querySelector('[aria-label=\"查看 只有PDF/文档.pdf\"] canvas')",'PDF 缩略图渲染保留');
    await evaluate('window.scrollTo(0,0)');
    fs.writeFileSync(path.join(qa,'expanded.png'),(await win.webContents.capturePage()).toPNG());
    await evaluate("document.getElementById('collapseFolders').click()");
    fs.writeFileSync(path.join(qa,'collapsed.png'),(await win.webContents.capturePage()).toPNG());
    await evaluate("document.getElementById('expandFolders').click()");
    await delay(700);await win.reload();
    await until("document.querySelectorAll('#folders .folder').length===1&&document.querySelectorAll('#grid .card').length===39",'重开默认全部收起，JSON 设置与勾选保持');
    const saved=JSON.parse(fs.readFileSync(configPath));assert.equal(saved.includePDF,true);assert.equal(saved.selectedFolders.length,39);
    await evaluate("document.getElementById('expandFolders').click();document.getElementById('search').value='深层目标';document.getElementById('search').dispatchEvent(new Event('input'))");
    await until("document.querySelector('.folder-matches')?.textContent==='1 /'&&document.querySelectorAll('#grid .card').length===1",'搜索计数与完整路径匹配一致');
    await check('命中数逐级累加，零命中也显示',async()=>{assert.equal(await evaluate("[...document.querySelectorAll('[data-folder]')].find(r=>r.dataset.folder==='甲').querySelector('.folder-matches').textContent"),'1 /');assert.equal(await evaluate("[...document.querySelectorAll('[data-folder]')].find(r=>r.dataset.folder==='乙').querySelector('.folder-matches').textContent"),'0 /')});
    await evaluate("document.getElementById('noFolders').click()");
    await check('未勾选文件夹仍显示命中数',async()=>{assert.equal(await evaluate("document.querySelector('.folder-matches').textContent"),'1 /');assert.equal(await evaluate("document.querySelectorAll('#grid .card').length"),0)});
    await evaluate("document.getElementById('collapseFolders').click()");
    await check('收起后根目录仍汇总隐藏后代命中数',async()=>assert.equal(await evaluate("document.querySelector('.folder-matches').textContent"),'1 /'));
    await evaluate("document.getElementById('toggleSidebar').click(); document.getElementById('locateMatch').click()");
    await check('零展示时可定位深层命中，不改变任意勾选', async () => {
      assert.equal(await evaluate("document.getElementById('summary').textContent"), '全部目录命中 1 个 · 当前勾选显示 0 个');
      assert.equal(await evaluate("document.getElementById('emptyTitle').textContent"), '命中文件位于未勾选的目录');
      assert.equal(await evaluate("document.activeElement.closest('[data-folder]').dataset.folder"), '甲/子目录/深层目标');
      assert.equal(await checked('甲/子目录/深层目标'), false);
      assert.equal(await evaluate("document.getElementById('shell').classList.contains('sidebar-collapsed')"), false);
    });
    await evaluate("document.getElementById('extension').value='.png';document.getElementById('extension').dispatchEvent(new Event('change'))");
    await check('格式筛选即时更新命中数',async()=>assert.equal(await evaluate("document.querySelector('.folder-matches').textContent"),'0 /'));
    assert.equal(await evaluate("document.getElementById('locateMatch').classList.contains('hidden')"), true);
    await evaluate("document.getElementById('extension').value='all';document.getElementById('extension').dispatchEvent(new Event('change'));document.getElementById('search').value='文档';document.getElementById('search').dispatchEvent(new Event('input'))");
    await until("document.querySelector('.folder-matches').textContent==='1 /'",'PDF 纳入搜索计数');
    await evaluate("document.getElementById('includePDF').click()");
    await check('关闭 PDF 后不再计入文档命中',async()=>assert.equal(await evaluate("document.querySelector('.folder-matches').textContent"),'0 /'));
    await evaluate("document.getElementById('allFolders').click();document.getElementById('expandFolders').click();document.getElementById('search').value='.SVG';document.getElementById('search').dispatchEvent(new Event('input'))");
    await until("document.querySelector('.folder-matches').textContent==='38 /'",'文件搜索不区分大小写');
    fs.writeFileSync(path.join(qa,'search-counts.png'),(await win.webContents.capturePage()).toPNG());
    await evaluate("document.getElementById('search').value='   ';document.getElementById('search').dispatchEvent(new Event('input'))");
    await until("document.querySelectorAll('.folder-matches').length===0",'清空搜索后恢复只显示总数');
    await evaluate("document.getElementById('search').value='深层目标';document.getElementById('search').dispatchEvent(new Event('input'))");
    await until("document.querySelector('.folder-matches')?.textContent==='1 /'",'命中开关前搜索完成');
    await evaluate("document.getElementById('onlyMatchingFolders').click()");
    await check('仅显示命中目录保留父级路径，隐藏零命中分支',async()=>assert.deepEqual(await rows(),['','甲','甲/子目录','甲/子目录/深层目标']));
    fs.writeFileSync(path.join(qa,'only-matches.png'),(await win.webContents.capturePage()).toPNG());
    await evaluate("document.getElementById('noFolders').click()");
    await check('目录过滤不受勾选影响',async()=>assert.equal((await rows()).length,4));
    await evaluate("document.getElementById('search').value='无命中';document.getElementById('search').dispatchEvent(new Event('input'))");
    await until("document.getElementById('folders').textContent==='没有命中的目录'",'零命中有明确提示');
    await evaluate("document.getElementById('search').value='';document.getElementById('search').dispatchEvent(new Event('input'))");
    await until("document.querySelectorAll('#folders .folder').length===38",'无搜索词时开关不隐藏目录');
    await evaluate("document.getElementById('favoriteCurrent').click();document.getElementById('showFavorites').click()");
    await check('收藏当前根目录并显示完整路径',async()=>{assert.equal(await evaluate("document.querySelectorAll('#favoritesList .saved-row').length"),1);assert.equal(await evaluate("document.querySelector('#favoritesList .saved-path').textContent"),fixture)});
    await evaluate("document.getElementById('closeFavorites').click();document.getElementById('showLocation').click()");
    await check('版本与位置位于底部，详情弹窗路径正确',async()=>{assert.equal(await evaluate("document.getElementById('appVersion').textContent"),'v'+require('./package.json').version);assert.equal(await evaluate("document.getElementById('programPath').textContent"),__dirname);assert.equal(await evaluate("document.getElementById('settingsPath').textContent"),configPath)});
    await evaluate("document.getElementById('closeLocation').click()");
    const favoritesSaved = () => {
      const persisted = JSON.parse(fs.readFileSync(configPath));
      return persisted.onlyMatchingFolders && persisted.favoriteFolders.includes(fixture);
    };
    for (let attempt = 0; attempt < 100 && !favoritesSaved(); attempt++) await delay(100);
    assert.ok(favoritesSaved(), '重开前收藏和目录开关已完成保存');
    await win.reload();
    await until("document.getElementById('onlyMatchingFolders').checked&&document.getElementById('favoriteCurrent').textContent==='★ 已收藏'&&!document.getElementById('refresh').disabled",'重开恢复目录开关及收藏');
    await evaluate(`document.getElementById('rootPath').value=${JSON.stringify(path.join(fixture,'甲'))};document.getElementById('loadPath').click()`);
    await until("document.getElementById('rootName').textContent==='甲'&&!document.getElementById('refresh').disabled",'切换测试目录');
    await evaluate("document.getElementById('showFavorites').click();document.querySelector('#favoritesList .saved-row button').click()");
    await until("document.getElementById('rootName').textContent==='fixture'&&!document.getElementById('refresh').disabled",'收藏入口正确返回保存目录');
    await evaluate("document.getElementById('showFavorites').click();document.querySelector('#favoritesList [aria-label]').click()");
    await check('移除收藏不删除目录文件',async()=>{assert.equal(await evaluate("document.querySelectorAll('#favoritesList .saved-row').length"),0);assert.ok(fs.existsSync(path.join(fixture,'示例.svg')))});
    await evaluate("document.getElementById('closeFavorites').click()");
    const solo = id => evaluate(`[...document.querySelectorAll('#folders .folder')].find(row=>row.dataset.folder===${JSON.stringify(id)}).querySelector('.folder-solo').click()`);
    const cards = () => evaluate("[...document.querySelectorAll('#grid .card')].map(card=>card.title)");
    const canRestore = () => evaluate("!document.getElementById('restoreSolo').disabled");
    await evaluate("document.getElementById('noFolders').click();document.getElementById('expandFolders').click()");
    await select('甲/子目录/深层目标');
    await select('乙/分支');
    const original = await cards();
    const directoryTop = () => evaluate("document.getElementById('folders').getBoundingClientRect().top");
    const topBeforeSolo = await directoryTop();
    await check('未仅看时固定显示恢复按钮并禁用',async()=>{
      assert.equal(await canRestore(),false);
      assert.ok(await evaluate("document.getElementById('restoreSolo').getBoundingClientRect().height > 0"));
    });
    await solo('甲');
    await solo('乙');
    await check('连续切换仅看目录，当前行高亮为还原且目录不跳动',async()=>{
      assert.equal(await directoryTop(), topBeforeSolo);
      assert.equal(await canRestore(),true);
      assert.deepEqual((await cards()).sort(),['乙/分支/示例.svg','乙/示例.svg']);
      assert.equal(await evaluate("document.querySelector('.folder-solo.is-restore').textContent"),'还原');
    });
    await solo('乙');
    await check('在目录行还原第一次仅看前的勾选且目录不跳动',async()=>{
      assert.equal(await directoryTop(), topBeforeSolo);
      assert.equal(await canRestore(),false);
      assert.deepEqual(await cards(),original);
    });
    await solo('甲');
    await evaluate("document.getElementById('collapseFolders').click()");
    await check('仅看目录收起后仍可从操作区恢复',async()=>{
      assert.ok(!(await rows()).includes('甲'));
      assert.equal(await canRestore(),true);
      await evaluate("document.getElementById('restoreSolo').click()");
      assert.deepEqual(await cards(),original);
    });
    const shortcut = target => evaluate(`${target}.dispatchEvent(new KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true,cancelable:true}))`);
    await evaluate("document.getElementById('expandFolders').click()");
    await solo('甲');
    await check('编辑搜索框时保留文本快捷键',async()=>{
      assert.equal(await shortcut("document.getElementById('search')"),true);
      assert.equal(await canRestore(),true);
    });
    await check('侧栏收起时可用快捷键恢复原来的勾选',async()=>{
      await evaluate("document.getElementById('toggleSidebar').click()");
      assert.equal(await shortcut('document.body'),false);
      assert.deepEqual(await cards(),original);
      assert.equal(await canRestore(),false);
      assert.equal(await shortcut('document.body'),true);
      await evaluate("document.getElementById('showSidebar').click()");
    });
    await evaluate("document.getElementById('expandFolders').click()");
    await solo('甲');
    await check('可换绑恢复仅看前，原有按键不再触发', async () => {
      await evaluate("const select = document.getElementById('shortcut-restoreSolo'); select.value='U'; select.dispatchEvent(new Event('change'))");
      assert.equal(await shortcut('document.body'), true);
      assert.equal(await canRestore(), true);
      assert.equal(await evaluate("document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'u',bubbles:true,cancelable:true}))"), false);
      assert.deepEqual(await cards(), original);
      await evaluate("document.getElementById('resetShortcuts').click()");
    });
    await evaluate("document.getElementById('expandFolders').click();document.getElementById('noFolders').click()");
    await solo('甲');
    await solo('甲');
    await check('原本没有勾选时也能恢复到空预览',async()=>assert.deepEqual(await cards(),[]));
    await solo('甲');
    await select('乙/分支');
    await check('手动勾选使还原失效',async()=>assert.equal(await canRestore(),false));
    await check('全选、全不选和反选都会清除还原状态',async()=>{
      for(const action of ['allFolders','noFolders','invertFolders']){
        await solo('甲');
        await evaluate(`document.getElementById('${action}').click()`);
        assert.equal(await canRestore(),false);
      }
    });
    await solo('甲');
    await evaluate("document.getElementById('refresh').click()");
    await until("!document.getElementById('refresh').disabled && !document.getElementById('restoreSolo').disabled",'刷新同一根目录仍可恢复');
    await evaluate(`document.getElementById('rootPath').value=${JSON.stringify(path.join(fixture,'甲'))};document.getElementById('loadPath').click()`);
    await until("document.getElementById('rootName').textContent==='甲'&&!document.getElementById('refresh').disabled&&document.getElementById('restoreSolo').disabled",'切换根目录清除仅看前的勾选快照');
    await evaluate("document.querySelector('#folderTools summary').click(); document.getElementById('noFolders').click(); document.getElementById('expandFolders').click()");
    await select('子目录/深层目标');
    await check('目录操作完成后自动收起菜单', async () => assert.equal(await evaluate("document.getElementById('folderTools').open"), false));
    await evaluate("document.getElementById('showViewSettings').click()");
    await check('低频显示选项放入独立弹窗', async () => {
      assert.equal(await evaluate("document.getElementById('viewSettingsDialog').open"), true);
      assert.equal(await evaluate("document.getElementById('pageSize').closest('dialog').id"), 'viewSettingsDialog');
    });
    await evaluate("document.getElementById('closeViewSettings').click(); document.getElementById('sort').value='newest'; document.getElementById('sort').dispatchEvent(new Event('change')); document.getElementById('size').value=210; document.getElementById('size').dispatchEvent(new Event('input')); document.getElementById('search').value='深层目标'; document.getElementById('search').dispatchEvent(new Event('input')); document.getElementById('showFavorites').click(); document.getElementById('saveFavoriteView').click(); document.getElementById('closeFavorites').click()");
    await until("document.getElementById('status').textContent.startsWith('设置已自动保存')", '收藏浏览设置写入配置');
    const view = JSON.parse(fs.readFileSync(configPath)).favoriteViews[0];
    assert.deepEqual(view, {folder:path.join(fixture,'甲'), selectedFolders:['子目录/深层目标'], search:null, searchScope:null, sort:'newest', thumbnailSize:210});
    await evaluate(`document.getElementById('rootPath').value=${JSON.stringify(fixture)}; document.getElementById('loadPath').click()`);
    await until("document.getElementById('rootName').textContent==='fixture'&&!document.getElementById('refresh').disabled", '切换到另一个目录后再打开收藏');
    await evaluate("document.getElementById('sort').value='name'; document.getElementById('sort').dispatchEvent(new Event('change')); document.getElementById('size').value=100; document.getElementById('size').dispatchEvent(new Event('input')); document.getElementById('search').value='无命中'; document.getElementById('search').dispatchEvent(new Event('input')); document.getElementById('showFavorites').click(); document.querySelector('#favoritesList .saved-row button').click()");
    await until("document.getElementById('rootName').textContent==='甲'&&!document.getElementById('refresh').disabled", '收藏恢复目标目录');
    await check('恢复收藏勾选、排序和大小，清空未收藏的搜索词', async () => {
      assert.deepEqual(await cards(), ['子目录/深层目标/示例.svg']);
      assert.equal(await evaluate("document.getElementById('sort').value"), 'newest');
      assert.equal(await evaluate("document.getElementById('size').value"), '210');
      assert.equal(await evaluate("document.getElementById('search').value"), '');
    });
    await evaluate("document.getElementById('search').value='深层目标'; document.getElementById('search').dispatchEvent(new Event('input')); document.getElementById('showFavorites').click(); document.getElementById('favoriteSaveSearch').click(); document.getElementById('saveFavoriteView').click(); document.getElementById('closeFavorites').click()");
    await until("document.getElementById('status').textContent.startsWith('设置已自动保存')", '主动选择时也保存搜索词');
    assert.equal(JSON.parse(fs.readFileSync(configPath)).favoriteViews[0].search, '深层目标');
    await win.reload();
    await until("document.getElementById('rootName').textContent==='甲'&&!document.getElementById('refresh').disabled", '重启恢复应用设置');
    await evaluate("document.getElementById('clearSearch').click(); document.getElementById('showFavorites').click(); document.querySelector('#favoritesList .saved-row button').click()");
    await until("document.getElementById('search').value==='深层目标'&&!document.getElementById('refresh').disabled", '重启后可从收藏恢复主动保存的搜索词');
    await evaluate("document.getElementById('showFavorites').click(); [...document.querySelectorAll('#favoritesList button')].find(button=>button.textContent==='清除设置').click()");
    await check('清除浏览设置后仍保留目录收藏', async () => assert.equal(await evaluate("document.querySelectorAll('#favoritesList .saved-row').length"), 1));
    await evaluate("document.getElementById('closeFavorites').click()");
    await evaluate(`document.getElementById('rootPath').value=${JSON.stringify(fixture)}; document.getElementById('loadPath').click()`);
    await until("document.getElementById('rootName').textContent==='fixture'&&!document.getElementById('refresh').disabled", '切回完整目录测试仅看本级');
    await evaluate("document.getElementById('clearSearch').click(); document.getElementById('noFolders').click(); document.getElementById('expandFolders').click()");
    await select('乙/分支');
    const beforeDirect = await cards();
    const topBeforeDirect = await directoryTop();
    await check('有直属与下级文件的目录显示本级按钮，叶子目录不重复显示', async () => {
      assert.ok(await evaluate("document.querySelector('[data-folder=\"甲\"] .folder-direct')"));
      assert.equal(await evaluate("document.querySelector('[data-folder=\"乙/分支\"] .folder-direct')"), null);
    });
    await evaluate("document.querySelector('[data-folder=\"甲\"] .folder-direct').click()");
    await check('点击本级只展示直属文件且目录不跳动', async () => {
      assert.equal(await directoryTop(), topBeforeDirect);
      assert.deepEqual(await cards(), ['甲/示例.svg']);
      assert.equal(await checked('甲'), false);
      assert.equal(await evaluate("document.querySelector('[data-folder=\"甲\"] input').indeterminate"), true);
      assert.equal(await checked('甲/子目录'), false);
      assert.equal(await evaluate("document.querySelector('.folder-direct.is-restore').textContent"), '还原');
    });
    await evaluate("document.querySelector('[data-folder=\"甲\"] .folder-direct').click()");
    await check('点击本级还原恢复原勾选', async () => {
      assert.deepEqual(await cards(), beforeDirect);
      assert.equal(await canRestore(), false);
    });
    await evaluate("document.querySelector('[data-folder=\"甲\"] input').dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,altKey:true}))");
    await check('Alt+点击复选框只选本级', async () => {
      assert.deepEqual(await cards(), ['甲/示例.svg']);
      assert.equal(await canRestore(), true);
    });
    await evaluate("document.querySelector('[data-folder=\"甲\"] .folder-name').dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,altKey:true}))");
    await check('再次 Alt+点击目录名还原原勾选', async () => {
      assert.deepEqual(await cards(), beforeDirect);
      assert.equal(await canRestore(), false);
    });
    await evaluate("document.getElementById('closeFavorites').click()");
    const numbered = path.join(qa, '批次28');
    fs.mkdirSync(numbered, {recursive: true});
    fs.rmSync(path.join(numbered, '00-new.svg'), {force: true});
    for (const name of ['alpha.svg', '28-good.svg', '28-draft.svg', 'omega.svg']) {
      fs.writeFileSync(path.join(numbered, name), svg);
    }
    await evaluate(`document.getElementById('rootPath').value=${JSON.stringify(numbered)}; document.getElementById('loadPath').click()`);
    await until("document.getElementById('rootName').textContent==='批次28'&&!document.getElementById('refresh').disabled", '打开搜索范围测试目录');
    const subfolder = path.join(numbered, '目录28');
    fs.mkdirSync(subfolder, {recursive: true});
    fs.writeFileSync(path.join(subfolder, 'plain.svg'), svg);
    await evaluate("document.getElementById('refresh').click()");
    await until("!document.getElementById('refresh').disabled", '扫描包含编号的子目录');
    await evaluate("document.getElementById('allFolders').click(); document.getElementById('search').value='28 -draft'; document.getElementById('search').dispatchEvent(new Event('input'))");
    await until("document.querySelectorAll('#grid .card').length===2", '路径搜索匹配子目录名并排除草稿');
    await evaluate("document.getElementById('searchScope').value='name'; document.getElementById('searchScope').dispatchEvent(new Event('change'))");
    await check('仅文件名同步更新卡片和目录命中数', async () => {
      assert.deepEqual(await cards(), ['28-good.svg']);
      assert.equal(await evaluate("document.querySelector('.folder-matches').textContent"), '1 /');
      assert.equal(await evaluate("document.getElementById('summary').textContent"), '全部目录命中 1 个 · 当前勾选显示 1 个');
    });
    await evaluate(`{
      const nativeFetch = window.fetch;
      window.fetch = (url, options) => {
        if (url === '/api/export') window.qaExport = JSON.parse(options.body).data;
        return nativeFetch(url, options);
      };
      document.addEventListener('click', event => {
        if (event.target.matches('a[download]')) event.preventDefault();
      });
      document.getElementById('exportManifest').click();
    }`);
    await check('导出清单使用同一搜索范围', async () => {
      const exported = await evaluate('window.qaExport');
      assert.equal(exported.settings.searchScope, 'name');
      assert.equal(exported.total, 1);
      assert.deepEqual(exported.images.map(file => file.relative), ['28-good.svg']);
    });
    await evaluate("document.getElementById('showFavorites').click(); document.getElementById('favoriteSaveSearch').click(); document.getElementById('saveFavoriteView').click(); document.getElementById('closeFavorites').click()");
    await until("document.getElementById('status').textContent.startsWith('设置已自动保存')", '保存仅文件名搜索范围');
    assert.equal(JSON.parse(fs.readFileSync(configPath)).favoriteViews.find(view => view.folder === numbered).searchScope, 'name');
    await evaluate("document.getElementById('searchScope').value='path'; document.getElementById('searchScope').dispatchEvent(new Event('change')); document.getElementById('showFavorites').click(); [...document.querySelectorAll('#favoritesList .saved-row')].find(row=>row.querySelector('.saved-path').textContent.includes('批次28')).querySelector('button').click()");
    await until("document.getElementById('searchScope').value==='name'&&!document.getElementById('refresh').disabled", '收藏恢复搜索范围');
    win.setSize(960, 640);
    await evaluate("document.getElementById('clearSearch').click(); document.getElementById('sort').value='name'; document.getElementById('sort').dispatchEvent(new Event('change')); document.getElementById('size').value=420; document.getElementById('size').dispatchEvent(new Event('input')); document.getElementById('pageSize').value=1; document.getElementById('pageSize').dispatchEvent(new Event('input')); document.getElementById('page').value=4; document.getElementById('page').dispatchEvent(new Event('change'))");
    assert.deepEqual(await cards(), ['omega.svg']);
    await evaluate("window.scrollTo({top: 230, behavior: 'instant'})");
    const offset = await evaluate("document.querySelector('#grid .card').getBoundingClientRect().top - document.querySelector('header').getBoundingClientRect().bottom");
    assert.ok(await evaluate('window.scrollY > 0'));
    fs.writeFileSync(path.join(numbered, '00-new.svg'), svg);
    await evaluate("document.getElementById('refresh').click()");
    await until("document.getElementById('page').value==='5'&&!document.getElementById('refresh').disabled", '新增图片换页后定位原卡片');
    assert.deepEqual(await cards(), ['omega.svg']);
    assert.ok(Math.abs(await evaluate("document.querySelector('#grid .card').getBoundingClientRect().top - document.querySelector('header').getBoundingClientRect().bottom") - offset) <= 2);
    fs.unlinkSync(path.join(numbered, 'omega.svg'));
    fs.unlinkSync(path.join(subfolder, 'plain.svg'));
    await evaluate("document.getElementById('refresh').click()");
    await until("document.getElementById('page').value==='4'&&!document.getElementById('refresh').disabled", '删除原卡片后回退到最后一页');
    assert.deepEqual(await cards(), ['alpha.svg']);
    result.ok=true;
  }catch(error){result.ok=false;result.error=error.stack;if(win&&!win.isDestroyed())fs.writeFileSync(path.join(qa,'failure.png'),(await win.webContents.capturePage()).toPNG())}
  finally{fs.writeFileSync(path.join(qa,'results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));if(win&&!win.isDestroyed())win.destroy();if(server){server.server.closeAllConnections();await new Promise(resolve=>server.server.close(resolve))}app.exit(result.ok?0:1)}
});
