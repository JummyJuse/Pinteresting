const { app, BrowserWindow, ipcMain, dialog, shell, nativeImage } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
let win;
const {AuthClient}=require('./auth-client.cjs');
const {installPublicBrowser}=require('./public-browser.cjs');
const auth=new AuthClient({url:(!app.isPackaged&&process.env.PINTEREST_AUTH_URL)||require('./auth-config.json').url,openBrowser:url=>shell.openExternal(url)});
const imageExt = /\.(png|jpe?g|webp|gif|bmp|avif)$/i;
const mime = p => ({'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.bmp':'image/bmp','.avif':'image/avif'})[path.extname(p).toLowerCase()] || 'application/octet-stream';
function compact(name, bytes, type){
  const im=nativeImage.createFromBuffer(bytes);
  if(!im.isEmpty()){
    const {width,height}=im.getSize();const scale=Math.min(1,256/Math.max(width,height));
    return {name,url:'data:image/png;base64,'+im.resize({width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))}).toPNG().toString('base64')};
  }
  return bytes.length<=2e6?{name,url:'data:'+type+';base64,'+bytes.toString('base64')}:null;
}
async function files(paths, thumbnail=false) {
  const result = [];
  for (const p of paths.slice(0, 1800)) {
    try { const s = await fs.stat(p); if (s.size > 30*1024*1024 || !imageExt.test(p)) continue;
      const bytes=await fs.readFile(p);const item=thumbnail?compact(path.basename(p),bytes,mime(p)):{name:path.basename(p),url:'data:'+mime(p)+';base64,'+bytes.toString('base64')};if(item)result.push(item);
    } catch {}
  } return result;
}
async function walk(dir, out) {
  for (const e of await fs.readdir(dir,{withFileTypes:true})) {
    if(out.length>=1800) return;
    const p=path.join(dir,e.name);
    if(e.isDirectory()) await walk(p,out); else if(e.isFile() && imageExt.test(p)) out.push(p);
  }
}
async function api(endpoint) {
  let all=[], bookmark;
  do {
    const url=new URL('https://api.pinterest.com/v5'+endpoint);
    url.searchParams.set('page_size','100'); if(bookmark) url.searchParams.set('bookmark',bookmark);
    let access=await auth.access();
    const request=token=>fetch(url,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(30000),redirect:'error'});
    let r=await request(access);
    if(r.status===401){access=await auth.access(true,access);r=await request(access);}
    if(!r.ok) throw Error('Pinterest returned '+r.status+' — confirm your token and read scopes.');
    const data=await r.json(); all.push(...(data.items||[])); bookmark=data.bookmark;
  } while(bookmark && all.length<10000);
  return all;
}
ipcMain.handle('target',async()=>{const r=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'Images',extensions:['png','jpg','jpeg','webp','bmp','gif','avif']}]});return r.canceled?null:(await files(r.filePaths))[0]||null;});
ipcMain.handle('sources',async(_,folder)=>{
  const r=await dialog.showOpenDialog(win,{properties:folder?['openDirectory']:['openFile','multiSelections'],...(folder?{}:{filters:[{name:'Images',extensions:['png','jpg','jpeg','webp','bmp','gif','avif']}]})});
  if(r.canceled)return []; const paths=[]; if(folder) await walk(r.filePaths[0],paths);else paths.push(...r.filePaths);
  return files(paths,true);
});
const boards=async()=>(await api('/boards')).map(b=>({id:b.id,name:b.name,pins:b.pin_count}));
ipcMain.handle('oauthAvailable',()=>!!auth.url);
ipcMain.handle('oauthLogin',async()=>{await auth.login();return boards();});
ipcMain.handle('connect',async(_,value)=>{auth.setManual(value);try{return await boards();}catch(e){auth.clear();throw e;}});
ipcMain.handle('disconnect',()=>auth.clear());
ipcMain.handle('pins',async(_,ids)=>{
  if(!Array.isArray(ids)||ids.some(id=>!/^\d+$/.test(id)))throw Error('Invalid board selection');
  const urls=new Map();
  for(const id of ids){
    const pins=await api('/boards/'+id+'/pins');
    for(const p of pins){
      const images=Object.values(p.media?.images||{}).filter(i=>i?.url).sort((a,b)=>(a.width||0)-(b.width||0));
      const img=images.find(i=>i.width>=200)||images.at(-1);
      if(img){try{const u=new URL(img.url);if(u.protocol==='https:' && (u.hostname==='pinimg.com'||u.hostname.endsWith('.pinimg.com')))urls.set(u.href,p.title||'Pin '+p.id);}catch{}}
    }
  }
  const entries=[...urls].slice(0,1800), out=[]; let next=0;
  await Promise.all(Array.from({length:8},async()=>{while(next<entries.length){const [url,name]=entries[next++];try{
    const r=await fetch(url,{signal:AbortSignal.timeout(20000),redirect:'error'});const ct=r.headers.get('content-type')||'';
    if(!r.ok||!ct.startsWith('image/')||Number(r.headers.get('content-length'))>10e6)continue;
    const bytes=Buffer.from(await r.arrayBuffer());if(bytes.length>10e6)continue;
    const item=compact(name,bytes,ct.split(';')[0]);if(item)out.push(item);
  }catch{}}}));
  return out;
});
ipcMain.handle('save',async(_,url)=>{if(!/^data:image\/png;base64,/.test(url))throw Error('Invalid PNG');const r=await dialog.showSaveDialog(win,{defaultPath:'Pinteresting.png',filters:[{name:'PNG image',extensions:['png']}]});if(r.canceled)return false;await fs.writeFile(r.filePath,Buffer.from(url.split(',')[1],'base64'));return true;});
ipcMain.handle('devportal',()=>shell.openExternal('https://developers.pinterest.com/'));
ipcMain.handle('privacyPolicy',()=>shell.openExternal('https://github.com/JummyJuse/Pinteresting/blob/main/PRIVACY.md'));
ipcMain.handle('softwareLicense',()=>shell.openExternal('https://github.com/JummyJuse/Pinteresting/blob/main/LICENSE.md'));
installPublicBrowser({getEditor:()=>win,compact});
app.whenReady().then(()=>{win=new BrowserWindow({width:1450,height:950,minWidth:1000,minHeight:650,backgroundColor:'#121315',icon:path.join(__dirname,'assets','icon.png'),title:'Pinteresting',webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});win.loadFile('index.html');win.webContents.setWindowOpenHandler(()=>({action:'deny'}));});
app.on('window-all-closed',()=>app.quit());
