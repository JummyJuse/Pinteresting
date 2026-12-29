'use strict';
const Engine=(()=>{
const clamp=(n,l,h)=>Math.max(l,Math.min(h,n));
const SOURCE_SIZE=128;
function rng(seed){let x=seed>>>0;return()=>{x=(x+0x6D2B79F5)|0;let t=Math.imul(x^(x>>>15),1|x);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};}
function pixel(im,x,y){x=clamp(Math.round(x),0,im.width-1);y=clamp(Math.round(y),0,im.height-1);let k=(y*im.width+x)*4;return [im.data[k],im.data[k+1],im.data[k+2]];}
function descriptor(im,x,y,w,h,angle=0){
  const co=Math.cos(angle),si=Math.sin(angle),out=[],mean=[0,0,0];
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
    let rgb=[0,0,0];
    for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++){
      const a=(i/3+u/11)*w,b=(j/3+v/11)*h;
      const p=pixel(im,x+a*co-b*si,y+a*si+b*co);
      for(let c=0;c<3;c++)rgb[c]+=p[c]/9;
    }
    for(let c=0;c<3;c++){out.push(rgb[c]);mean[c]+=rgb[c]/9;}
  }
  return {cells:out,mean};
}
function sourceVariants(im,seed=1){
  const rand=rng(seed),variants=[{crop:[0,0,1,1],desc:descriptor(im,im.width/2,im.height/2,im.width,im.height)}];
  // Stratify each zoom level across the source rather than repeatedly cropping its center.
  for(const size of [.995,.98,.94,.88,.80,.70,.60,.50,.40,.32,.25,.20])for(let n=0;n<4;n++){
    const x=(n%2+rand())*.5*(1-size),y=(Math.floor(n/2)+rand())*.5*(1-size);
    variants.push({crop:[x,y,size,size],desc:descriptor(im,(x+size/2)*im.width,(y+size/2)*im.height,size*im.width,size*im.height)});
  }
  return variants;
}
function dist(a,b){let d=0;for(let i=0;i<3;i++){let w=i===1?1.5:1;d+=w*(a[i]-b[i])**2;}return d;}
function score(a,b,shape){let d=0;for(let i=0;i<27;i+=3){for(let c=0;c<3;c++){const aa=a.cells[i+c]-a.mean[c],bb=b.cells[i+c]-b.mean[c];d+=(aa-bb)**2;}}
  return dist(a.mean,b.mean)+(d/9)*shape;
}
function edge(target,x,y,s){const a=pixel(target,x-s,y),b=pixel(target,x+s,y),c=pixel(target,x,y-s),d=pixel(target,x,y+s);return Math.sqrt(Math.max(dist(a,b),dist(c,d)))/255;}
function maskAt(mask,x,y){return mask.data[(clamp(Math.round(y),0,mask.height-1)*mask.width+clamp(Math.round(x),0,mask.width-1))*4+3];}
// A compact color index bounds the number of candidate crops examined per tile.
const BIN=8;
function colorBin(rgb){return rgb.reduce((n,v,i)=>n+Math.min(BIN-1,Math.floor(v*BIN/256))*BIN**i,0);}
function buildIndex(sources,minCrop,cropped){
  const bins=Array.from({length:BIN**3},()=>[]),bySource=[];
  for(let i=0;i<sources.length;i++){
    const vs=sources[i].variants||[{crop:[0,0,1,1],desc:sources[i].desc}];
    const eligible=cropped?vs.slice(1).filter(v=>v.crop[2]>=minCrop-1e-6):vs.slice(0,1);
    bySource.push(eligible);
    for(const v of eligible)bins[colorBin(v.desc.mean)].push({i,v});
  }
  return {bins,bySource,hasItems:bins.some(b=>b.length>0),orders:new Map()};
}
function nearby(index,goal,rand){
  const key=colorBin(goal);let order=index.orders.get(key);
  if(!order){
    const rgb=n=>[n%BIN,Math.floor(n/BIN)%BIN,Math.floor(n/(BIN*BIN))];
    const a=rgb(key);
    order=index.bins.map((b,i)=>({i,b,d:dist(a,rgb(i))})).filter(x=>x.b.length).sort((a,b)=>a.d-b.d);
    index.orders.set(key,order);
  }
  const found=[];let visited=0;
  for(const {b} of order){
    const remaining=240-found.length;if(remaining<=0)break;
    const take=Math.min(b.length,Math.max(32,Math.min(96,remaining))),offset=Math.floor(rand()*b.length);
    for(let n=0;n<take;n++)found.push(b[(offset+Math.floor(n*b.length/take))%b.length]);
    if(++visited>=4&&found.length>=100)break;
  }
  return found;
}
function regions(mask,regionMap,styles,opt){
  const groups=new Map();
  for(let y=0;y<mask.height;y++)for(let x=0;x<mask.width;x++){
    const k=y*mask.width+x,a=mask.data[k*4+3];if(!a)continue;
    const id=regionMap?regionMap[k]:1;if(!id)continue;
    let r=groups.get(id);
    if(!r){r={id,opt:styles?.[id]||opt,x0:x,x1:x,y0:y,y1:y,max:a,first:{x,y}};groups.set(id,r);}
    else{r.x0=Math.min(r.x0,x);r.x1=Math.max(r.x1,x);r.y0=Math.min(r.y0,y);r.y1=Math.max(r.y1,y);r.max=Math.max(r.max,a);}
  }
  return [...groups.values()].sort((a,b)=>a.id-b.id);
}
function layout(target,mask,sources,opt,regionMap=null,styles=null){
  if(!sources.length)return [];
  const out=[],used=new Uint32Array(sources.length),recent=Array.from({length:sources.length},()=>[]);
  const groups=regions(mask,regionMap,styles,opt),indexes=new Map();
  const indexFor=(zoom,crop)=>{
    const key=crop?zoom:'full';
    if(!indexes.has(key)){if(indexes.size>=5){for(const k of indexes.keys())if(k!=='full'){indexes.delete(k);break;}}indexes.set(key,buildIndex(sources,1/(1+zoom),crop));}
    return indexes.get(key);
  };
  for(const region of groups){
    const o={...opt,...region.opt,seed:opt.seed};
    const rand=rng((opt.seed+Math.imul(region.id-1,2654435761))>>>0);
    const base=o.size*Math.max(target.width,target.height)/1000;
    const passes=Math.ceil(o.layers*region.max/64);
    const density=(x,y)=>{
      const xx=clamp(Math.round(x),0,mask.width-1),yy=clamp(Math.round(y),0,mask.height-1),k=yy*mask.width+xx;
      return regionMap&&regionMap[k]!==region.id?0:mask.data[k*4+3]/64;
    };
    const full=indexFor(0,false),cropIndex=o.cropChance>0&&o.cropZoom>0?indexFor(o.cropZoom,true):null;
    const place=({x,y,e},pass)=>{
      // Symmetric multiplicative variation: 300% spans 1/4 to 4x nominal size.
      const factor=Math.pow(1+o.variation,rand()*2-1);
      const size=Math.max(2,base*factor*(pass?0.82:1)/(1+e*o.detail*2.2));
      let angle=0;
      if(o.mode==='random')angle=(rand()*2-1)*o.rotation*Math.PI/180;
      if(o.mode==='stacked'){const cluster=Math.floor(x/(base*3))+73*Math.floor(y/(base*3))+pass*19;const rr=rng(o.seed+cluster);angle=((rr()-.5)*1.6+(rand()-.5)*.4)*o.rotation*Math.PI/180;}
      const goal=descriptor(target,x,y,size,size,angle);
      const useCrop=!!cropIndex&&rand()<o.cropChance&&cropIndex.hasItems;
      const index=useCrop?cropIndex:full;
      const candidates=nearby(index,goal.mean,rand);
      // A few alternatives outside the nearest color bins let high diversity settings escape repeated sources.
      if(o.reuse>0)for(let k=0;k<Math.min(sources.length,Math.ceil(36*o.reuse));k++){
        const i=Math.floor(rand()*sources.length),vs=index.bySource[i];if(!vs.length)continue;
        let v=vs[Math.floor(rand()*vs.length)];
        for(let j=0;j<Math.min(5,vs.length);j++){const alt=vs[Math.floor(rand()*vs.length)];if(dist(goal.mean,alt.desc.mean)<dist(goal.mean,v.desc.mean))v=alt;}
        candidates.push({i,v});
      }
      const penalties=new Map();
      const penalty=i=>{
        if(penalties.has(i))return penalties.get(i);
        const expected=Math.max(1,out.length/sources.length);
        let local=0;
        for(const p of recent[i]){
          const radius=Math.max(base,size,p.size)*2.5;
          const d=Math.hypot(x-p.x,y-p.y)/radius;
          local=Math.max(local,Math.max(0,1-d)**2);
        }
        const value=o.reuse*(Math.min(8,used[i]/expected)*2800+local*80000);
        penalties.set(i,value);return value;
      };
      // Rerank actual crop content by both local shape and color, not just mean color.
      const perSource=new Map();
      for(const {i,v} of candidates){
        const d=score(goal,v.desc,o.shape)+penalty(i)+rand()*o.randomness*1600;
        let list=perSource.get(i);if(!list){list=[];perSource.set(i,list);}
        if(list.some(x=>x.v===v))continue;
        if(list.length<2||d<list.at(-1).d){list.push({i,v,d});list.sort((a,b)=>a.d-b.d);if(list.length>2)list.pop();}
      }
      const shortlist=[...perSource.values()].flat().sort((a,b)=>a.d-b.d).slice(0,12);
      let best=null;const goals=new Map();
      for(const {i,v} of shortlist){
        const src=sources[i],aspect=clamp(src.aspect,.45,2.2),w=size*Math.sqrt(aspect),h=size/Math.sqrt(aspect);
        let g=goals.get(aspect);if(!g){g=descriptor(target,x,y,w,h,angle);goals.set(aspect,g);}
        const d=score(g,v.desc,o.shape)+penalty(i)+rand()*o.randomness*1600;
        if(!best||d<best.d)best={i,d,w,h,g,v};
      }
      if(!best)return;
      used[best.i]++;const history=recent[best.i];history.push({x,y,size});if(history.length>16)history.shift();
      out.push({x,y,w:best.w,h:best.h,angle,i:best.i,pass,region:region.id,crop:best.v.crop,tint:best.g.mean.map((v,k)=>(v-best.v.desc.mean[k])/255*o.tint)});
    };
    const before=out.length;
    for(let pass=0;pass<passes;pass++){
      const spacing=Math.max(3,base*(1-o.overlap*.65)*(pass===0?1:.7));
      const points=[];
      const minRow=Math.max(0,Math.floor(region.y0/spacing)-1),maxRow=Math.min(Math.ceil(target.height/spacing),Math.ceil(region.y1/spacing)+1);
      const minCol=Math.max(0,Math.floor(region.x0/spacing)-1),maxCol=Math.min(Math.ceil(target.width/spacing),Math.ceil(region.x1/spacing)+1);
      for(let row=minRow;row<maxRow;row++)for(let col=minCol;col<maxCol;col++){
        const x=clamp((col+.5+(rand()-.5)*.65)*spacing,0,target.width-1),y=clamp((row+.5+(rand()-.5)*.65)*spacing,0,target.height-1);
        const amount=density(x,y),coverage=clamp(amount*o.layers-pass,0,1);if(coverage<=0)continue;
        const e=edge(target,x,y,Math.max(1,spacing*.4));
        if(rand()>coverage*(pass===0?1:.55+Math.min(.45,e)))continue;
        points.push({x,y,e});
        if(pass===0&&o.detail>0&&e>.15)for(let k=0;k<Math.min(3,Math.ceil(e*o.detail*5));k++){
          const xx=clamp(x+(rand()-.5)*spacing,0,target.width-1),yy=clamp(y+(rand()-.5)*spacing,0,target.height-1);
          if(density(xx,yy)>0)points.push({x:xx,y:yy,e:e+.25});
        }
      }
      points.sort((a,b)=>a.e-b.e);
      for(const p of points){if(out.length>=35000)return out;place(p,pass);}
    }
    // A very small or sparse stroke should still produce at least one tile.
    if(out.length===before&&out.length<35000){const {x,y}=region.first;place({x,y,e:edge(target,x,y,Math.max(1,base*.4))},0);}
  }
  return out;
}
function shader(gl,type,src){let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
function gpuRender(canvas,sources,tiles){
  const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:false,preserveDrawingBuffer:true});if(!gl)throw Error('WebGL2 unavailable');
  const vs=shader(gl,gl.VERTEX_SHADER,`#version 300 es
  in vec2 corner;in vec4 bounds;in vec2 info;in vec3 shift;in vec4 crop;uniform vec2 resolution;out vec2 uv;flat out float layer;out vec3 tint;
  void main(){vec2 p=corner*bounds.zw;float c=cos(info.x),s=sin(info.x);p=vec2(p.x*c-p.y*s,p.x*s+p.y*c)+bounds.xy;gl_Position=vec4(p.x/resolution.x*2.-1.,1.-p.y/resolution.y*2.,0.,1.);uv=crop.xy+(corner+.5)*crop.zw;layer=info.y;tint=shift;}`);
  const fs=shader(gl,gl.FRAGMENT_SHADER,`#version 300 es
  precision highp float;precision highp sampler2DArray;in vec2 uv;flat in float layer;in vec3 tint;uniform sampler2DArray atlas;out vec4 color;
  void main(){vec4 p=texture(atlas,vec3(uv,layer));color=vec4(clamp(p.rgb+tint,0.,1.),p.a);}`);
  const program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform2f(gl.getUniformLocation(program,'resolution'),canvas.width,canvas.height);gl.uniform1i(gl.getUniformLocation(program,'atlas'),0);
  const quad=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-.5,-.5,.5,-.5,-.5,.5,.5,.5]),gl.STATIC_DRAW);
  let loc=gl.getAttribLocation(program,'corner');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  const instances=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,instances);
  for(const [name,n,offset] of [['bounds',4,0],['info',2,4],['shift',3,6],['crop',4,9]]){loc=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,n,gl.FLOAT,false,52,offset*4);gl.vertexAttribDivisor(loc,1);}
  const max=Math.min(256,gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS)),pages=[];
  for(let start=0;start<sources.length;start+=max){
    let group=sources.slice(start,start+max), tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D_ARRAY,tex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,gl.RGBA8,SOURCE_SIZE,SOURCE_SIZE,group.length);
    group.forEach((s,i)=>gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,i,SOURCE_SIZE,SOURCE_SIZE,1,gl.RGBA,gl.UNSIGNED_BYTE,s.pixels.data));
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);pages.push(tex);
  }
  // Batch contiguous pages without changing the exact stacking order.
  for(let start=0;start<tiles.length;){const page=Math.floor(tiles[start].i/max);let end=start+1;while(end<tiles.length&&Math.floor(tiles[end].i/max)===page)end++;
    const data=new Float32Array((end-start)*13);for(let j=start;j<end;j++){const t=tiles[j];data.set([t.x,t.y,t.w,t.h,t.angle,t.i%max,...t.tint,...(t.crop||[0,0,1,1])],(j-start)*13);}
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,pages[page]);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STREAM_DRAW);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,end-start);start=end;
  }
  gl.finish();for(const t of pages)gl.deleteTexture(t);gl.deleteBuffer(quad);gl.deleteBuffer(instances);gl.deleteProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);
  return canvas;
}
function cpuRender(canvas,sources,tiles){
  const ctx=canvas.getContext('2d'),n=SOURCE_SIZE;
  const temp=document.createElement('canvas');temp.width=temp.height=n;const tc=temp.getContext('2d');
  for(const t of tiles){ctx.save();ctx.translate(t.x,t.y);ctx.rotate(t.angle);let src=sources[t.i].canvas;
    if(t.tint.some(v=>Math.abs(v)>.001)){const p=tc.createImageData(n,n);p.data.set(sources[t.i].pixels.data);for(let k=0;k<p.data.length;k+=4)for(let i=0;i<3;i++)p.data[k+i]+=t.tint[i]*255;tc.putImageData(p,0,0);src=temp;}
    const [x,y,w,h]=t.crop||[0,0,1,1];ctx.drawImage(src,x*n,y*n,w*n,h*n,-t.w/2,-t.h/2,t.w,t.h);ctx.restore();
  }return canvas;
}
return {SOURCE_SIZE,rng,descriptor,sourceVariants,score,layout,gpuRender,cpuRender};})();
if(typeof module!=='undefined')module.exports=Engine;
