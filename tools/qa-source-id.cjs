'use strict';
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
module.exports=function sourceId(){
  const hash=crypto.createHash('sha256');
  const files=['package.json','package-lock.json','folder-tree-qa.cjs','tools/qa-source-id.cjs',
    ...require('../package.json').build.files.filter(f=>!f.includes('*')&&!f.startsWith('!')&&f!=='build-info.json')];
  for(const dir of ['locales','vendor']){
    for(const name of fs.readdirSync(path.join(root,dir),{recursive:true})){
      if(fs.statSync(path.join(root,dir,name)).isFile())files.push(dir+'/'+name.split(path.sep).join('/'));
    }
  }
  for(const file of files.sort()){
    hash.update(file).update('\0').update(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest());
  }
  return hash.digest('hex');
};
