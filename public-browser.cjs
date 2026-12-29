'use strict';
const {BrowserWindow,WebContentsView,ipcMain,session}=require('electron');
const {randomUUID}=require('node:crypto');
const path=require('node:path');
const {pinterestPage,destination,imageURL,visiblePins}=require('./public-browser-utils.cjs');
function installPublicBrowser({getEditor,compact}){
  let active=null;
  const send=(state,event,data)=>{if(!state.window.isDestroyed())state.window.webContents.send(event,data);};
  function validToolbar(event){const state=active;if(!state||state.window.isDestroyed()||event.sender!==state.window.webContents)throw Error('Invalid public browser request');return state;}
  function navigate(state,url){
    if(!pinterestPage(url))throw Error('This public browser does not open login pages or other websites.');
    state.view.webContents.loadURL(url).catch(()=>{});
  }
  function open(){
    const editor=getEditor();if(!editor||editor.isDestroyed())return false;
    if(active&&!active.window.isDestroyed()){active.window.focus();return true;}
    const partition='pinteresting-public-'+randomUUID(), isolated=session.fromPartition(partition,{cache:false});
    isolated.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));
    isolated.setPermissionCheckHandler(()=>false);
    isolated.on('will-download',event=>event.preventDefault());
    const window=new BrowserWindow({parent:editor,modal:false,width:1050,height:850,minWidth:760,minHeight:520,title:'Pinteresting — Public boards',backgroundColor:'#17181b',webPreferences:{preload:path.join(__dirname,'public-browser-preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
    const view=new WebContentsView({webPreferences:{session:isolated,contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true}});
    const state={window,view,seen:new Set(),controller:null,loading:false};active=state;
    window.contentView.addChildView(view);
    const resize=()=>{if(!window.isDestroyed()){const [w,h]=window.getContentSize();view.setBounds({x:0,y:145,width:w,height:Math.max(1,h-145)});}};
    resize();window.on('resize',resize);
    window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    window.webContents.on('will-navigate',e=>e.preventDefault());
    const contents=view.webContents;
    contents.setWindowOpenHandler(({url})=>{if(pinterestPage(url))navigate(state,url);return {action:'deny'};});
    for(const event of ['will-navigate','will-redirect'])contents.on(event,(e,url)=>{if(!pinterestPage(url)){e.preventDefault();send(state,'browser-status','Pinterest requested sign-in or another restricted page. Try a public board link.');}});
    contents.on('did-start-loading',()=>{state.loading=true;send(state,'browser-status','Loading public Pinterest page…');});
    contents.on('did-stop-loading',()=>{state.loading=false;send(state,'browser-location',contents.getURL());send(state,'browser-status','Browse or scroll normally, then import the visible pins.');});
    contents.on('did-navigate-in-page',()=>send(state,'browser-location',contents.getURL()));
    contents.on('did-fail-load',(_e,code,_err,_url,isMain)=>{if(isMain&&code!==-3)send(state,'browser-status','Page unavailable. Try a public profile or board link.');});
    window.on('closed',()=>{state.controller?.abort();if(!contents.isDestroyed())contents.close();isolated.clearStorageData().catch(()=>{});if(active===state)active=null;});
    editor.once('closed',()=>{if(!window.isDestroyed())window.close();});
    window.loadFile('public-browser.html');
    window.webContents.once('did-finish-load',()=>{navigate(state,'https://www.pinterest.com/');});
    return true;
  }
  ipcMain.handle('openPublicBrowser',event=>{const editor=getEditor();if(!editor||editor.isDestroyed()||event.sender!==editor.webContents)throw Error('Invalid editor request');return open();});
  ipcMain.handle('publicNavigate',(e,raw,mode)=>{const s=validToolbar(e);navigate(s,destination(raw,mode));return true;});
  ipcMain.handle('publicBack',e=>{const s=validToolbar(e);const history=s.view.webContents.navigationHistory;if(history.canGoBack())history.goBack();});
  ipcMain.handle('publicImport',async e=>{
    const s=validToolbar(e);if(s.controller)throw Error('An import is already running.');if(s.loading)throw Error('Wait until your page has loaded.');
    const contents=s.view.webContents;if(!pinterestPage(contents.getURL()))throw Error('Open a public Pinterest page first.');
    const controller=new AbortController();s.controller=controller;
    try{
      const data=await contents.executeJavaScriptInIsolatedWorld(1001,[{code:'('+visiblePins.toString()+')()'}]);
      if(!pinterestPage(contents.getURL()))throw Error('The board is no longer available.');
      const candidates=[],unique=new Set();
      for(const row of Array.isArray(data)?data:[]){const url=imageURL(row?.url);if(url&&!s.seen.has(url)&&!unique.has(url)){unique.add(url);candidates.push({url,name:String(row.name||'Pinterest image').slice(0,160)});}}
      if(!candidates.length)return {added:0,message:'No new visible pins. Scroll to more images or open a public board. Sign-in restrictions are not bypassed.'};
      const images=[];let next=0,finished=0;
      const limit=10*1024*1024;
      async function worker(){while(next<candidates.length&&!controller.signal.aborted){const {url,name}=candidates[next++];
        try{
          const r=await fetch(url,{redirect:'error',credentials:'omit',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])});
          const type=(r.headers.get('content-type')||'').split(';')[0];
          if(!r.ok||!/^image\/(jpeg|png|gif|webp|avif|bmp)$/i.test(type)||Number(r.headers.get('content-length'))>limit||!r.body)continue;
          const reader=r.body.getReader(),chunks=[];let count=0;
          while(true){const {value,done}=await reader.read();if(done)break;count+=value.byteLength;if(count>limit){await reader.cancel();break;}chunks.push(Buffer.from(value));}
          if(!count||count>limit)continue;
          if(controller.signal.aborted)break;
          const item=compact(name,Buffer.concat(chunks),type);if(item){images.push(item);s.seen.add(url);}
        }catch{}finally{finished++;send(s,'browser-status','Importing visible pins: '+finished+' / '+candidates.length);}
      }}
      await Promise.all(Array.from({length:Math.min(4,candidates.length)},worker));
      const editor=getEditor();if(images.length&&editor&&!editor.isDestroyed())editor.webContents.send('public-images',images);
      return {added:images.length,message:images.length?'Imported '+images.length+' images. Scroll for more or return to your collage.':'No accessible images could be downloaded.'};
    }finally{s.controller=null;}
  });
}
module.exports={installPublicBrowser};
