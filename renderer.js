'use strict';
const $=id=>document.getElementById(id), ui=window.studio;
const display=$('display'), overlay=$('maskDisplay'), stage=$('stage'), wrap=$('canvasWrap');
const makeCanvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
let regionMap=null,styles=[null],pickedStroke=0,activeStroke=null;
let target=null,mask=null,strokeMask=null,result=null,sources=[],undo=[],painting=false,last=null,erasing=false,showingOriginal=false,busy=false,renderTimer,revision=0;
const definitions=[
 ['size','Tile size',4,250,48,1,''],['variation','Size variation',0,300,45,1,'%'],['cropChance','Random crop chance',0,100,45,1,'%'],['cropZoom','Max crop zoom',0,400,125,1,'%'],['rotation','Rotation range',0,180,38,1,'°'],['layers','Stack layers',1,5,2,1,''],['overlap','Overlap',0,100,68,1,'%'],['detail','Edge detail',0,100,65,1,'%'],['shape','Shape matching',0,200,95,1,'%'],['randomness','Selection variety',0,100,15,1,'%'],['reuse','Avoid repeats',0,100,25,1,'%'],['tint','Color correction',0,85,12,1,'%']
];
for(const [id,label,min,max,value,step,suffix] of definitions){const div=document.createElement('div');div.className='setting';const line=document.createElement('div');line.className='line';const l=document.createElement('label');l.htmlFor=id;l.textContent=label;const out=document.createElement('output');out.textContent=value+suffix;line.append(l,out);const input=document.createElement('input');Object.assign(input,{id,type:'range',min,max,value,step});input.addEventListener('input',()=>{out.textContent=input.value+suffix;});div.append(line,input);$('settings').append(div);}
function options(){const o={};for(const [id, , , , , ,suffix] of definitions)o[id]=Number($(id).value)/(suffix==='%'?100:1);return {...o,mode:$('mode').value,seed:Number($('seed').value)>>>0};}
function brushStyle(){const {seed,...style}=options();return style;}
function identifyStyle(style){if(styles.length>=65536)throw Error('Too many strokes. Open a new photo.');const id=styles.length;styles.push(style);return id;}
function clearPicked(){pickedStroke=0;$('updateStroke').disabled=true;}
function pickStyle(p){const x=Math.max(0,Math.min(target.width-1,Math.round(p.x))),y=Math.max(0,Math.min(target.height-1,Math.round(p.y)));const id=regionMap[y*target.width+x],style=styles[id];if(!style){clearPicked();return;}pickedStroke=id;$('updateStroke').disabled=false;for(const [id,,,,,,suffix] of definitions){const input=$(id);input.value=Math.round(style[id]*(suffix==='%'?100:1));input.dispatchEvent(new Event('input'));}$('mode').value=style.mode;status('Picked stroke · adjust settings then Update picked stroke, or paint a new area');}
function status(t){$('status').textContent=t;}
function controls(){const ready=!!target&&sources.length>0;$('generate').disabled=!ready||busy;$('export').disabled=!result||busy;$('original').disabled=!target;}
function image(url){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Image could not be decoded'));im.src=url;});}
function fit(){if(!target)return;const scale=Math.min((stage.clientWidth-32)/target.width,(stage.clientHeight-32)/target.height);wrap.style.width=Math.max(1,target.width*scale)+'px';wrap.style.height=Math.max(1,target.height*scale)+'px';}
new ResizeObserver(fit).observe(stage);
function draw(){if(!target)return;display.getContext('2d').clearRect(0,0,display.width,display.height);display.getContext('2d').drawImage(showingOriginal||!result?target:result,0,0);drawMask();}
function drawMask(){if(!mask)return;const c=overlay.getContext('2d');c.clearRect(0,0,overlay.width,overlay.height);if($('showMask').checked){c.drawImage(mask,0,0);if(painting&&strokeMask){c.globalAlpha=activeStroke.erase?1:Math.max(.15,activeStroke.density/100);c.globalCompositeOperation=activeStroke.erase?'destination-out':'lighter';c.drawImage(strokeMask,0,0);c.globalAlpha=1;}c.globalCompositeOperation='source-in';c.fillStyle='#f4a9c0';c.fillRect(0,0,overlay.width,overlay.height);c.globalCompositeOperation='source-over';}}
async function open(){try{const f=await ui.target();if(!f)return;const im=await image(f.url);const s=Math.min(1,4000/Math.max(im.naturalWidth,im.naturalHeight));target=makeCanvas(Math.round(im.naturalWidth*s),Math.round(im.naturalHeight*s));target.getContext('2d').drawImage(im,0,0,target.width,target.height);mask=makeCanvas(target.width,target.height);strokeMask=makeCanvas(target.width,target.height);regionMap=new Uint16Array(target.width*target.height);styles=[null];clearPicked();painting=false;activeStroke=null;display.width=overlay.width=target.width;display.height=overlay.height=target.height;undo=[];result=null;revision++;showingOriginal=false;$('original').textContent='Show original';$('empty').hidden=true;wrap.hidden=false;fit();draw();controls();status(f.name+' · '+target.width+' × '+target.height+' · brush to select');}catch(e){status(e.message);}}
async function addSources(items){let added=0;const existing=new Set(sources.map(s=>s.key)),fingerprints=new Set(sources.map(s=>s.fingerprint));for(const item of items){if(sources.length>=1800)break;try{const key=item.name+'|'+item.url.length+'|'+item.url.slice(-96);if(existing.has(key))continue;const im=await image(item.url);const n=Engine.SOURCE_SIZE,c=makeCanvas(n,n),ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#eee';ctx.fillRect(0,0,n,n);ctx.drawImage(im,0,0,n,n);const pixels=ctx.getImageData(0,0,n,n);let hash=2166136261,hash2=0;for(let i=0;i<pixels.data.length;i++){hash=Math.imul(hash^pixels.data[i],16777619);hash2=(Math.imul(hash2,31)+pixels.data[i])|0;}const fingerprint=hash+':'+hash2;if(fingerprints.has(fingerprint))continue;fingerprints.add(fingerprint);let seed=2166136261;for(let i=0;i<key.length;i++)seed=Math.imul(seed^key.charCodeAt(i),16777619);const variants=Engine.sourceVariants(pixels,seed);sources.push({key,fingerprint,name:item.name,canvas:c,pixels,aspect:im.naturalWidth/im.naturalHeight,desc:variants[0].desc,variants});existing.add(key);added++;if(added%40===0){status('Indexing images… '+added);await new Promise(r=>setTimeout(r,0));}}catch{}}
  $('count').textContent=sources.length;$('thumbs').replaceChildren();for(const s of sources.slice(0,90)){const im=document.createElement('img');im.src=s.canvas.toDataURL('image/jpeg',.75);im.title=s.name;im.alt=s.name;$('thumbs').append(im);}controls();status(added+' images added · '+sources.length+' available');schedule();}
async function local(folder){try{const items=await ui.sources(folder);if(items.length){status('Indexing images…');await addSources(items);}}catch(e){status(e.message);}}
function storeUndo(){if(!mask)return;undo.push({mask:mask.getContext('2d').getImageData(0,0,mask.width,mask.height),regions:regionMap.slice(),styles:styles.slice()});const max=Math.max(1,Math.min(16,Math.floor(128e6/(mask.width*mask.height*6))));if(undo.length>max)undo.shift();}
function point(e){const r=wrap.getBoundingClientRect();return {x:(e.clientX-r.left)*target.width/r.width,y:(e.clientY-r.top)*target.height/r.height};}
function stroke(a,b){const c=strokeMask.getContext('2d'),s=activeStroke;
  const radius=s.width/2+2;s.x0=Math.min(s.x0,a.x-radius,b.x-radius);s.y0=Math.min(s.y0,a.y-radius,b.y-radius);s.x1=Math.max(s.x1,a.x+radius,b.x+radius);s.y1=Math.max(s.y1,a.y+radius,b.y+radius);
  c.globalCompositeOperation='source-over';c.lineWidth=s.width;c.lineCap='round';c.lineJoin='round';c.strokeStyle='#fff';c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x+.001,b.y+.001);c.stroke();drawMask();
}
wrap.addEventListener('pointerdown',e=>{if(!target||painting||e.button!==0)return;if(e.altKey){pickStyle(point(e));return;}wrap.setPointerCapture(e.pointerId);clearPicked();revision++;$('showMask').checked=true;storeUndo();strokeMask.getContext('2d').clearRect(0,0,strokeMask.width,strokeMask.height);activeStroke={style:brushStyle(),density:Number($('brushDensity').value),erase:erasing,width:Number($('brushSize').value)*Math.max(target.width,target.height)/1000,x0:Infinity,y0:Infinity,x1:-Infinity,y1:-Infinity};painting=true;last=point(e);stroke(last,last);});
wrap.addEventListener('pointermove',e=>{if(!painting)return;const p=point(e);stroke(last,p);last=p;});
function endPaint(){if(!painting)return;const s=activeStroke,c=mask.getContext('2d');
  const x0=Math.max(0,Math.floor(s.x0)),y0=Math.max(0,Math.floor(s.y0)),x1=Math.min(mask.width,Math.ceil(s.x1)),y1=Math.min(mask.height,Math.ceil(s.y1));
  if(x1>x0&&y1>y0){const w=x1-x0,h=y1-y0,paint=strokeMask.getContext('2d').getImageData(x0,y0,w,h),data=c.getImageData(x0,y0,w,h);
    const id=s.erase?0:identifyStyle(s.style);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const local=(y*w+x)*4,k=(y+y0)*mask.width+x+x0,coverage=paint.data[local+3];if(!coverage)continue;
      if(s.erase){data.data[local+3]=Math.round(data.data[local+3]*(1-coverage/255));if(!data.data[local+3])regionMap[k]=0;}
      else {const amount=Math.round(coverage*s.density/100);if(!amount)continue;data.data[local]=data.data[local+1]=data.data[local+2]=255;data.data[local+3]=Math.min(255,data.data[local+3]+amount);regionMap[k]=id;}
    }
    c.putImageData(data,x0,y0);
  }
  painting=false;activeStroke=null;last=null;revision++;drawMask();schedule();
}
wrap.addEventListener('pointerup',endPaint);wrap.addEventListener('pointercancel',endPaint);
function editMask(fill){if(!mask||painting)return;clearPicked();storeUndo();const c=mask.getContext('2d');c.clearRect(0,0,mask.width,mask.height);regionMap.fill(0);if(fill){c.fillStyle='rgba(255,255,255,'+Number($('brushDensity').value)/100+')';c.fillRect(0,0,mask.width,mask.height);regionMap.fill(identifyStyle(brushStyle()));}revision++;drawMask();schedule();}
function schedule(){clearTimeout(renderTimer);if($('live').checked&&target&&sources.length)renderTimer=setTimeout(generate,170);}
function matchAsync(targetData,maskData,library,settings,regions,styleSnapshot){return new Promise((resolve,reject)=>{const worker=new Worker('layout-worker.js');worker.onmessage=({data})=>{worker.terminate();if(data.error)reject(Error(data.error));else resolve(data.tiles);};worker.onerror=e=>{worker.terminate();reject(Error(e.message||'Matching worker failed'));};worker.postMessage({target:targetData,mask:maskData,sources:library.map(({aspect,desc,variants})=>({aspect,desc,variants})),options:settings,regions,styles:styleSnapshot},[targetData.data.buffer,maskData.data.buffer,regions.buffer]);});}
async function generate(){
  if(!target||!sources.length||painting)return;if(busy){schedule();return;}
  busy=true;controls();status('Matching colors and shapes…');const rev=revision,photo=target,library=sources.slice(),settings=options(),regionSnapshot=regionMap.slice(),styleSnapshot=styles.slice();
  await new Promise(r=>setTimeout(r,35));
  try{if(photo!==target||rev!==revision){if(photo===target)schedule();return;}const w=target.width,h=target.height;const targetData=target.getContext('2d').getImageData(0,0,w,h),maskData=mask.getContext('2d').getImageData(0,0,w,h);
    const maskSnapshot=makeCanvas(w,h);maskSnapshot.getContext('2d').drawImage(mask,0,0);let tiles;try{tiles=await matchAsync(targetData,maskData,library,settings,regionSnapshot.slice(),styleSnapshot);}catch(e){console.warn('Worker unavailable; matching on UI thread:',e);if(photo!==target||rev!==revision)return;tiles=Engine.layout(photo.getContext('2d').getImageData(0,0,w,h),maskSnapshot.getContext('2d').getImageData(0,0,w,h),library,settings,regionSnapshot,styleSnapshot);}if(photo!==target||rev!==revision){if(photo===target)schedule();return;}status('Compositing '+tiles.length.toLocaleString()+' tiles…');let layer=makeCanvas(w,h),backend='CPU';if($('gpu').checked){try{Engine.gpuRender(layer,library,tiles);backend='WebGL2 GPU';}catch(e){console.warn(e);layer=makeCanvas(w,h);Engine.cpuRender(layer,library,tiles);backend='CPU fallback';}}else Engine.cpuRender(layer,library,tiles);
    let composite=layer;if($('clipTiles').checked){composite=makeCanvas(w,h);const cc=composite.getContext('2d');cc.drawImage(layer,0,0);const binary=maskSnapshot.getContext('2d').getImageData(0,0,w,h);for(let i=3;i<binary.data.length;i+=4)binary.data[i]=binary.data[i]>8?255:0;const binaryMask=makeCanvas(w,h);binaryMask.getContext('2d').putImageData(binary,0,0);cc.globalCompositeOperation='destination-in';cc.drawImage(binaryMask,0,0);}
    result=makeCanvas(w,h);const rc=result.getContext('2d');rc.drawImage(target,0,0);rc.drawImage(composite,0,0);showingOriginal=false;$('original').textContent='Show original';$('showMask').checked=false;draw();$('backend').textContent='Renderer: '+backend;status(tiles.length.toLocaleString()+' tiles · '+sources.length+' sources');
    if(rev!==revision)schedule();
  }catch(e){status('Generation failed: '+e.message);}finally{busy=false;controls();}
}
$('open').onclick=$('emptyOpen').onclick=open;$('folder').onclick=()=>local(true);$('files').onclick=()=>local(false);
$('clearSources').onclick=()=>{sources=[];$('thumbs').replaceChildren();$('count').textContent='0';controls();status('Library cleared');};
$('paint').onclick=()=>{erasing=false;$('paint').classList.add('selected');$('erase').classList.remove('selected');$('showMask').checked=true;drawMask();};
$('erase').onclick=()=>{erasing=true;$('erase').classList.add('selected');$('paint').classList.remove('selected');$('showMask').checked=true;drawMask();};
$('undo').onclick=()=>{if(mask&&undo.length&&!painting){const saved=undo.pop();mask.getContext('2d').putImageData(saved.mask,0,0);regionMap=saved.regions;styles=saved.styles;clearPicked();revision++;drawMask();schedule();}};
$('updateStroke').onclick=()=>{if(!pickedStroke||!styles[pickedStroke]||painting)return;storeUndo();styles[pickedStroke]=brushStyle();revision++;status('Picked stroke updated');schedule();};
$('fill').onclick=()=>editMask(true);$('clearMask').onclick=()=>editMask(false);$('showMask').onchange=drawMask;$('brushSize').oninput=()=>$('brushRead').textContent=$('brushSize').value;$('brushDensity').oninput=()=>$('densityRead').textContent=$('brushDensity').value+'%';$('clipTiles').onchange=schedule;
$('generate').onclick=generate;$('seed').onchange=$('gpu').onchange=schedule;$('randomSeed').onclick=()=>{$('seed').value=Math.floor(Math.random()*4294967296);revision++;schedule();};
$('original').onclick=()=>{showingOriginal=!showingOriginal;$('original').textContent=showingOriginal?'Show collage':'Show original';draw();};
$('export').onclick=async()=>{if(!result)return;try{if(await ui.save(result.toDataURL('image/png')))status('PNG exported');}catch(e){status(e.message);}};
$('portal').onclick=()=>ui.devportal();
$('openPublicBrowser').onclick=()=>ui.openPublicBrowser().catch(e=>status(e.message));
let publicImportQueue=Promise.resolve();ui.onPublicImages(items=>{publicImportQueue=publicImportQueue.then(()=>addSources(items)).catch(e=>status(e.message));});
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
