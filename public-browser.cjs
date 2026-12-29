'use strict';
const {BrowserWindow,WebContentsView,ipcMain,session}=require('electron');
const path=require('node:path');
const {pinterestPage,browserPage,destination,imageURL,visiblePins}=require('./public-browser-utils.cjs');
function installPublicBrowser({getEditor,compact}){
  let active=null;
  const send=(state,event,data)=>{if(!state.window.isDestroyed())state.window.webContents.send(event,data);};
  function validToolbar(event){const state=active;if(!state||state.window.isDestroyed()||event.sender!==state.window.webContents)throw Error('Invalid public browser request');return state;}
  function navigate(state,url){
    if(!browserPage(url))throw Error('This browser only opens Pinterest pages.');
    state.view.webContents.loadURL(url).catch(()=>{});
  }
  function open(){
    const editor=getEditor();if(!editor||editor.isDestroyed())return false;
    if(active&&!active.window.isDestroyed()){active.window.focus();return true;}
    const isolated=session.fromPartition('persist:pinteresting-pinterest-browser',{cache:true});
    isolated.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));
    isolated.setPermissionCheckHandler(()=>false);
    if(!isolated.__pinterestingDownloadsGuard){isolated.on('will-download',event=>event.preventDefault());isolated.__pinterestingDownloadsGuard=true;}
    const window=new BrowserWindow({icon:require('node:path').join(__dirname,'assets','icon.png'),parent:editor,modal:false,width:1050,height:850,minWidth:760,minHeight:520,title:'Pinteresting — Boards',backgroundColor:'#17181b',webPreferences:{preload:path.join(__dirname,'public-browser-preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
    const view=new WebContentsView({webPreferences:{session:isolated,contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true}});
    const state={window,view,session:isolated,seen:new Set(),retryAfter:new Map(),controller:null,automatic:false,loading:false,auto:false,timer:null,processed:0};active=state;
    window.contentView.addChildView(view);
    const resize=()=>{if(!window.isDestroyed()){const [w,h]=window.getContentSize();view.setBounds({x:0,y:178,width:w,height:Math.max(1,h-178)});}};
    resize();window.on('resize',resize);
    window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    window.webContents.on('will-navigate',e=>e.preventDefault());
    const contents=view.webContents;
    contents.setWindowOpenHandler(({url})=>{if(browserPage(url))navigate(state,url);return {action:'deny'};});
    for(const event of ['will-navigate','will-redirect'])contents.on(event,(e,url)=>{if(!browserPage(url)){e.preventDefault();send(state,'browser-status','External sign-in or navigation is unavailable. Use Pinterest’s own sign-in or a public board.');}});
    contents.on('did-start-loading',()=>{state.loading=true;state.controller?.abort();send(state,'browser-status','Loading Pinterest page…');});
    contents.on('did-stop-loading',()=>{state.loading=false;send(state,'browser-location',contents.getURL());send(state,'browser-status',state.auto?'Auto-import is on. Scroll normally.':'Browse or scroll, then import visible pins.');});
    contents.on('did-navigate-in-page',()=>send(state,'browser-location',contents.getURL()));
    contents.on('did-fail-load',(_e,code,_err,_url,isMain)=>{if(isMain&&code!==-3)send(state,'browser-status','Page unavailable. Try a public profile or board link.');});
    window.on('closed',()=>{state.controller?.abort();clearInterval(state.timer);if(!contents.isDestroyed())contents.close();isolated.flushStorageData();isolated.cookies.flushStore().catch(()=>{});if(active===state)active=null;});
    editor.once('closed',()=>{if(!window.isDestroyed())window.close();});
    window.loadFile('public-browser.html');
    window.webContents.once('did-finish-load',()=>{navigate(state,'https://www.pinterest.com/');});
    return true;
  }
  ipcMain.handle('openPublicBrowser',event=>{const editor=getEditor();if(!editor||editor.isDestroyed()||event.sender!==editor.webContents)throw Error('Invalid editor request');return open();});
  ipcMain.handle('publicNavigate',(e,raw,mode)=>{const s=validToolbar(e);navigate(s,destination(raw,mode));return true;});
  ipcMain.handle('publicBack',e=>{const s=validToolbar(e);const history=s.view.webContents.navigationHistory;if(history.canGoBack())history.goBack();});
  async function capture(s,automatic=false){
    if(s.controller)throw Error('An import is already running.');if(s.loading)throw Error('Wait until your page has loaded.');
    const contents=s.view.webContents;if(!pinterestPage(contents.getURL()))throw Error('Open a public Pinterest page first.');
    const controller=new AbortController();s.controller=controller;s.automatic=automatic;
    try{
      const data=await contents.executeJavaScriptInIsolatedWorld(1001,[{code:'('+visiblePins.toString()+')()'}]);
      if(!pinterestPage(contents.getURL())||controller.signal.aborted)throw Error('The board is no longer available.');
      const candidates=[],unique=new Set();
      for(const row of Array.isArray(data)?data:[]){const url=imageURL(row?.url);if(url&&!s.seen.has(url)&&!unique.has(url)&&(!automatic||(s.retryAfter.get(url)||0)<=Date.now())){unique.add(url);candidates.push({url,name:String(row.name||'Pinterest image').slice(0,160)});}}
      if(!candidates.length)return {added:0,message:'No new visible pins. Scroll for more or open a board.'};
      const images=[];let next=0,finished=0;
      const limit=10*1024*1024;
      async function worker(){while(next<candidates.length&&!controller.signal.aborted){const {url,name}=candidates[next++];s.retryAfter.set(url,Date.now()+60000);
        try{
          const r=await fetch(url,{redirect:'error',credentials:'omit',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])});
          const type=(r.headers.get('content-type')||'').split(';')[0];
          if(!r.ok||!/^image\/(jpeg|png|gif|webp|avif|bmp)$/i.test(type)||Number(r.headers.get('content-length'))>limit||!r.body)continue;
          const reader=r.body.getReader(),chunks=[];let count=0;
          while(true){const {value,done}=await reader.read();if(done)break;count+=value.byteLength;if(count>limit){await reader.cancel();break;}chunks.push(Buffer.from(value));}
          if(!count||count>limit)continue;
          if(controller.signal.aborted)break;
          const item=compact(name,Buffer.concat(chunks),type);if(item){images.push(item);s.seen.add(url);s.retryAfter.delete(url);}
        }catch{}finally{finished++;send(s,'browser-status','Importing visible pins: '+finished+' / '+candidates.length);}
      }}
      await Promise.all(Array.from({length:Math.min(4,candidates.length)},worker));
      const editor=getEditor();if(images.length&&editor&&!editor.isDestroyed()){s.processed+=images.length;editor.webContents.send('public-images',images);send(s,'browser-imported',s.processed);}
      return {added:images.length,message:images.length?'Imported '+images.length+' images. Scroll for more or return to your collage.':'No accessible images could be downloaded.'};
    }finally{s.controller=null;s.automatic=false;}
  }
  ipcMain.handle('publicImport',e=>capture(validToolbar(e)));
  ipcMain.handle('publicSignIn',e=>{const s=validToolbar(e);navigate(s,'https://www.pinterest.com/login/');});
  ipcMain.handle('publicForgetLogin',async e=>{const s=validToolbar(e);s.auto=false;clearInterval(s.timer);s.timer=null;s.controller?.abort();s.view.webContents.stop();await s.view.webContents.loadURL('about:blank').catch(()=>{});await s.session.clearStorageData();await s.session.clearCache();s.session.flushStorageData();await s.session.cookies.flushStore();s.seen.clear();s.retryAfter.clear();navigate(s,'https://www.pinterest.com/');send(s,'browser-status','Saved Pinterest session cleared.');});
  ipcMain.handle('publicAutoImport',(e,enabled)=>{
    const s=validToolbar(e);s.auto=enabled===true;clearInterval(s.timer);s.timer=null;if(!s.auto&&s.automatic)s.controller?.abort();
    if(s.auto){
      const tick=async()=>{if(!s.auto||s.loading||s.controller||s.window.isDestroyed()||!s.window.isVisible()||s.window.isMinimized()||!pinterestPage(s.view.webContents.getURL()))return;
        try{const result=await capture(s,true);if(result.added)send(s,'browser-status',result.message);}catch{}};
      s.timer=setInterval(tick,1800);tick();
    }
    send(s,'browser-status',s.auto?'Auto-import enabled. Scroll the board normally.':'Auto-import stopped.');return s.auto;
  });
}
module.exports={installPublicBrowser};
