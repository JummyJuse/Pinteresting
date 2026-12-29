'use strict';
const $=id=>document.getElementById(id), ui=window.studio;
const display=$('display'), overlay=$('maskDisplay'), stage=$('stage'), wrap=$('canvasWrap');
const makeCanvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
let target=null,mask=null,result=null,sources=[],undo=[],painting=false,last=null,erasing=false,showingOriginal=false,busy=false,renderTimer,revision=0;
const definitions=[
 ['size','Tile size',8,150,48,1,''],['variation','Size variation',0,85,45,1,'%'],['rotation','Rotation range',0,180,38,1,'°'],['layers','Stack layers',1,5,2,1,''],['overlap','Overlap',0,100,68,1,'%'],['detail','Edge detail',0,100,65,1,'%'],['shape','Shape matching',0,200,95,1,'%'],['randomness','Selection variety',0,100,15,1,'%'],['reuse','Avoid repeats',0,100,25,1,'%'],['tint','Color correction',0,85,12,1,'%']
];
for(const [id,label,min,max,value,step,suffix] of definitions){const div=document.createElement('div');div.className='setting';const line=document.createElement('div');line.className='line';const l=document.createElement('label');l.htmlFor=id;l.textContent=label;const out=document.createElement('output');out.textContent=value+suffix;line.append(l,out);const input=document.createElement('input');Object.assign(input,{id,type:'range',min,max,value,step});input.addEventListener('input',()=>{out.textContent=input.value+suffix;});input.addEventListener('change',()=>schedule());div.append(line,input);$('settings').append(div);}
function options(){const o={};for(const [id, , , , , ,suffix] of definitions)o[id]=Number($(id).value)/(suffix==='%'?100:1);return {...o,mode:$('mode').value,seed:Number($('seed').value)>>>0};}
function status(t){$('status').textContent=t;}
function controls(){const ready=!!target&&sources.length>0;$('generate').disabled=!ready||busy;$('export').disabled=!result||busy;$('original').disabled=!target;}
function image(url){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Image could not be decoded'));im.src=url;});}
function fit(){if(!target)return;const scale=Math.min((stage.clientWidth-32)/target.width,(stage.clientHeight-32)/target.height);wrap.style.width=Math.max(1,target.width*scale)+'px';wrap.style.height=Math.max(1,target.height*scale)+'px';}
new ResizeObserver(fit).observe(stage);
function draw(){if(!target)return;display.getContext('2d').clearRect(0,0,display.width,display.height);display.getContext('2d').drawImage(showingOriginal||!result?target:result,0,0);drawMask();}
function drawMask(){if(!mask)return;const c=overlay.getContext('2d');c.clearRect(0,0,overlay.width,overlay.height);if($('showMask').checked){c.drawImage(mask,0,0);c.globalCompositeOperation='source-in';c.fillStyle='#f4a9c0';c.fillRect(0,0,overlay.width,overlay.height);c.globalCompositeOperation='source-over';}}
async function open(){try{const f=await ui.target();if(!f)return;const im=await image(f.url);const s=Math.min(1,4000/Math.max(im.naturalWidth,im.naturalHeight));target=makeCanvas(Math.round(im.naturalWidth*s),Math.round(im.naturalHeight*s));target.getContext('2d').drawImage(im,0,0,target.width,target.height);mask=makeCanvas(target.width,target.height);display.width=overlay.width=target.width;display.height=overlay.height=target.height;undo=[];result=null;revision++;showingOriginal=false;$('original').textContent='Show original';$('empty').hidden=true;wrap.hidden=false;fit();draw();controls();status(f.name+' · '+target.width+' × '+target.height+' · brush to select');}catch(e){status(e.message);}}
async function addSources(items){let added=0;const existing=new Set(sources.map(s=>s.key));for(const item of items){if(sources.length>=1800)break;try{const key=item.name+'|'+item.url.length+'|'+item.url.slice(-96);if(existing.has(key))continue;const im=await image(item.url);const c=makeCanvas(96,96),ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#eee';ctx.fillRect(0,0,96,96);ctx.drawImage(im,0,0,96,96);const pixels=ctx.getImageData(0,0,96,96);sources.push({key,name:item.name,canvas:c,pixels,aspect:im.naturalWidth/im.naturalHeight,desc:Engine.descriptor(pixels,48,48,96,96)});existing.add(key);added++;if(added%40===0){status('Indexing images… '+added);await new Promise(r=>setTimeout(r,0));}}catch{}}
  $('count').textContent=sources.length;$('thumbs').replaceChildren();for(const s of sources.slice(0,90)){const im=document.createElement('img');im.src=s.canvas.toDataURL('image/jpeg',.75);im.title=s.name;im.alt=s.name;$('thumbs').append(im);}controls();status(added+' images added · '+sources.length+' available');schedule();}
async function local(folder){try{const items=await ui.sources(folder);if(items.length){status('Indexing images…');await addSources(items);}}catch(e){status(e.message);}}
function storeUndo(){if(!mask)return;undo.push(mask.getContext('2d').getImageData(0,0,mask.width,mask.height));const max=Math.max(1,Math.min(12,Math.floor(128e6/(mask.width*mask.height*4))));if(undo.length>max)undo.shift();}
function point(e){const r=wrap.getBoundingClientRect();return {x:(e.clientX-r.left)*target.width/r.width,y:(e.clientY-r.top)*target.height/r.height};}
function stroke(a,b){const c=mask.getContext('2d');c.globalCompositeOperation=erasing?'destination-out':'source-over';c.lineWidth=Number($('brushSize').value)*Math.max(target.width,target.height)/1000;c.lineCap='round';c.lineJoin='round';c.strokeStyle='#fff';c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x+.001,b.y+.001);c.stroke();c.globalCompositeOperation='source-over';drawMask();}
wrap.addEventListener('pointerdown',e=>{if(!target||e.button!==0)return;wrap.setPointerCapture(e.pointerId);$('showMask').checked=true;storeUndo();painting=true;last=point(e);stroke(last,last);});
wrap.addEventListener('pointermove',e=>{if(!painting)return;const p=point(e);stroke(last,p);last=p;});
function endPaint(){if(!painting)return;painting=false;last=null;revision++;schedule();}
wrap.addEventListener('pointerup',endPaint);wrap.addEventListener('pointercancel',endPaint);
function editMask(fill){if(!mask)return;storeUndo();const c=mask.getContext('2d');c.clearRect(0,0,mask.width,mask.height);if(fill){c.fillStyle='#fff';c.fillRect(0,0,mask.width,mask.height);}revision++;drawMask();schedule();}
function schedule(){clearTimeout(renderTimer);if($('live').checked&&target&&sources.length)renderTimer=setTimeout(generate,170);}
function matchAsync(targetData,maskData,library,settings){return new Promise((resolve,reject)=>{const worker=new Worker('layout-worker.js');worker.onmessage=({data})=>{worker.terminate();if(data.error)reject(Error(data.error));else resolve(data.tiles);};worker.onerror=e=>{worker.terminate();reject(Error(e.message||'Matching worker failed'));};worker.postMessage({target:targetData,mask:maskData,sources:library.map(({aspect,desc})=>({aspect,desc})),options:settings},[targetData.data.buffer,maskData.data.buffer]);});}
async function generate(){
  if(!target||!sources.length)return;if(busy){schedule();return;}
  busy=true;controls();status('Matching colors and shapes…');const rev=revision,photo=target,library=sources.slice(),settings=options();
  await new Promise(r=>setTimeout(r,35));
  try{if(photo!==target)return;const w=target.width,h=target.height;const targetData=target.getContext('2d').getImageData(0,0,w,h),maskData=mask.getContext('2d').getImageData(0,0,w,h);
    const maskSnapshot=makeCanvas(w,h);maskSnapshot.getContext('2d').drawImage(mask,0,0);let tiles;try{tiles=await matchAsync(targetData,maskData,library,settings);}catch(e){console.warn('Worker unavailable; matching on UI thread:',e);if(photo!==target||rev!==revision)return;tiles=Engine.layout(photo.getContext('2d').getImageData(0,0,w,h),maskSnapshot.getContext('2d').getImageData(0,0,w,h),library,settings);}if(photo!==target||rev!==revision){if(photo===target)schedule();return;}status('Compositing '+tiles.length.toLocaleString()+' tiles…');let layer=makeCanvas(w,h),backend='CPU';if($('gpu').checked){try{Engine.gpuRender(layer,library,tiles);backend='WebGL2 GPU';}catch(e){console.warn(e);layer=makeCanvas(w,h);Engine.cpuRender(layer,library,tiles);backend='CPU fallback';}}else Engine.cpuRender(layer,library,tiles);
    const clipped=makeCanvas(w,h),cc=clipped.getContext('2d');cc.drawImage(layer,0,0);cc.globalCompositeOperation='destination-in';cc.drawImage(maskSnapshot,0,0);cc.globalCompositeOperation='source-over';
    result=makeCanvas(w,h);const rc=result.getContext('2d');rc.drawImage(target,0,0);rc.drawImage(clipped,0,0);showingOriginal=false;$('original').textContent='Show original';$('showMask').checked=false;draw();$('backend').textContent='Renderer: '+backend;status(tiles.length.toLocaleString()+' tiles · '+sources.length+' sources');
    if(rev!==revision)schedule();
  }catch(e){status('Generation failed: '+e.message);}finally{busy=false;controls();}
}
$('open').onclick=$('emptyOpen').onclick=open;$('folder').onclick=()=>local(true);$('files').onclick=()=>local(false);
$('clearSources').onclick=()=>{sources=[];$('thumbs').replaceChildren();$('count').textContent='0';controls();status('Library cleared');};
$('paint').onclick=()=>{erasing=false;$('paint').classList.add('selected');$('erase').classList.remove('selected');$('showMask').checked=true;drawMask();};
$('erase').onclick=()=>{erasing=true;$('erase').classList.add('selected');$('paint').classList.remove('selected');$('showMask').checked=true;drawMask();};
$('undo').onclick=()=>{if(mask&&undo.length){mask.getContext('2d').putImageData(undo.pop(),0,0);revision++;drawMask();schedule();}};
$('fill').onclick=()=>editMask(true);$('clearMask').onclick=()=>editMask(false);$('showMask').onchange=drawMask;$('brushSize').oninput=()=>$('brushRead').textContent=$('brushSize').value;
$('generate').onclick=generate;$('mode').onchange=$('seed').onchange=$('gpu').onchange=schedule;$('randomSeed').onclick=()=>{$('seed').value=Math.floor(Math.random()*4294967296);schedule();};
$('original').onclick=()=>{showingOriginal=!showingOriginal;$('original').textContent=showingOriginal?'Show collage':'Show original';draw();};
$('export').onclick=async()=>{if(!result)return;try{if(await ui.save(result.toDataURL('image/png')))status('PNG exported');}catch(e){status(e.message);}};
$('portal').onclick=()=>ui.devportal();
$('openPublicBrowser').onclick=()=>ui.openPublicBrowser().catch(e=>status(e.message));
ui.onPublicImages(items=>{addSources(items).catch(e=>status(e.message));});
$('privacyPolicy').onclick=()=>ui.privacyPolicy();
$('softwareLicense').onclick=()=>ui.softwareLicense();
let loginAttempt=0,oauthConfigured=false;
function displayBoards(boards){$('boardList').replaceChildren();for(const b of boards){const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.value=b.id;label.append(check,document.createTextNode(b.name+(b.pins!=null?' ('+b.pins+')':'')));$('boardList').append(label);} $('importBoards').disabled=!boards.length;$('disconnect').hidden=false;status('Connected · '+boards.length+' boards');}
function clearBoards(){$('boardList').replaceChildren();$('disconnect').hidden=true;$('importBoards').disabled=true;}
function signing(active){$('oauthLogin').disabled=active||!oauthConfigured;$('connect').disabled=active;$('cancelLogin').hidden=!active;}
ui.oauthAvailable().then(available=>{oauthConfigured=available;signing(false);if(!available)$('oauthHint').textContent='Publisher has not configured online sign-in yet. Developer tokens and local images still work.';}).catch(()=>{signing(false);});
$('oauthLogin').onclick=async()=>{const attempt=++loginAttempt;clearBoards();signing(true);status('Opening Pinterest in your browser…');try{const boards=await ui.oauthLogin();if(attempt===loginAttempt)displayBoards(boards);}catch(e){if(attempt===loginAttempt)status(e.message);}finally{if(attempt===loginAttempt)signing(false);}};
$('cancelLogin').onclick=async()=>{++loginAttempt;await ui.disconnect();clearBoards();signing(false);status('Sign-in canceled');};
$('connect').onclick=async()=>{const attempt=++loginAttempt;clearBoards();signing(true);status('Connecting to Pinterest…');try{const boards=await ui.connect($('token').value);$('token').value='';if(attempt===loginAttempt)displayBoards(boards);}catch(e){if(attempt===loginAttempt)status(e.message);}finally{if(attempt===loginAttempt)signing(false);}};
$('disconnect').onclick=async()=>{++loginAttempt;await ui.disconnect();clearBoards();signing(false);status('Pinterest disconnected');};
$('importBoards').onclick=async()=>{const ids=[...$('boardList').querySelectorAll('input:checked')].map(c=>c.value);if(!ids.length){status('Select at least one board');return;}$('importBoards').disabled=true;status('Downloading selected board images…');try{await addSources(await ui.pins(ids));}catch(e){status(e.message);}finally{$('importBoards').disabled=false;}};
controls();
