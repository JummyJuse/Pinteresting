const test=require('node:test'),assert=require('node:assert/strict'),E=require('./engine.js');
function image(w,h,r,g,b,a=255){let data=new Uint8ClampedArray(w*h*4);for(let i=0;i<data.length;i+=4)data.set([r,g,b,a],i);return {width:w,height:h,data};}
const options={seed:42,size:70,layers:2,overlap:.6,variation:.25,detail:.5,mode:'stacked',rotation:30,shape:1,reuse:0,randomness:0,tint:.2};
const src=[image(96,96,200,30,30),image(96,96,30,40,220)].map(i=>({aspect:1,desc:E.descriptor(i,48,48,96,96)}));
test('color matching and deterministic placement',()=>{const target=image(100,100,200,30,30),mask=image(100,100,0,0,0);const a=E.layout(target,mask,src,options);assert.ok(a.length>0);assert.ok(a.every(t=>t.i===0));assert.deepEqual(a,E.layout(target,mask,src,options));});
test('empty mask prevents placement',()=>assert.deepEqual(E.layout(image(100,100,200,30,30),image(100,100,0,0,0,0),src,options),[]));
test('random orientations respect limit',()=>{const a=E.layout(image(100,100,200,30,30),image(100,100,0,0,0),src,{...options,mode:'random'});assert.ok(a.every(t=>Math.abs(t.angle)<=Math.PI/6));});
test('paint density adds more local tiles and respects unpainted centers',()=>{
 const target=image(150,150,200,30,30),light=image(150,150,0,0,0,64),dense=image(150,150,0,0,0,192);
 const a=E.layout(target,light,src,options),b=E.layout(target,dense,src,options);
 assert.ok(b.length>a.length*1.6,[a.length,b.length].join(','));
 for(let y=0;y<150;y++)for(let x=75;x<150;x++)dense.data[(y*150+x)*4+3]=0;
 const partial=E.layout(target,dense,src,options);
 assert.ok(partial.length>0&&partial.every(t=>Math.round(t.x)<75));
 // A whole rotated rectangular tile may naturally extend beyond the brush boundary.
 assert.ok(partial.some(t=>t.x+t.w/2>75));
});
test('crop variants use different in-bounds source regions and obey zoom',()=>{
 const input=image(128,128,200,30,30);
 const variants=E.sourceVariants(input,13);
 assert.equal(variants.length,49);assert.ok(variants.every(({crop:[x,y,w,h]})=>x>=0&&y>=0&&x+w<=1.00001&&y+h<=1.00001));
 const lib=[{aspect:1,desc:variants[0].desc,variants}];
 const target=image(100,100,200,30,30),mask=image(100,100,0,0,0,64);
 const cropped=E.layout(target,mask,lib,{...options,cropChance:1,cropZoom:1});
 assert.ok(cropped.length>5&&cropped.every(t=>t.crop[2]>=.5&&t.crop[2]<1));
 assert.ok(new Set(cropped.map(t=>t.crop.join(','))).size>3);
 const full=E.layout(target,mask,lib,{...options,cropChance:0,cropZoom:2});
 assert.ok(full.every(t=>t.crop[2]===1));
});
test('stroke regions retain independent tile sizes and orientation settings',()=>{
 const target=image(240,160,200,30,30),mask=image(240,160,0,0,0,64),regions=new Uint16Array(240*160);
 for(let y=0;y<160;y++)for(let x=0;x<240;x++)regions[y*240+x]=x<120?1:2;
 const common={...options,variation:0,detail:0,overlap:0,layers:1,mode:'aligned'};
 const styles=[null,{...common,size:20},{...common,size:100,mode:'random',rotation:80}];
 const tiles=E.layout(target,mask,src,common,regions,styles);
 const small=tiles.filter(t=>t.region===1),large=tiles.filter(t=>t.region===2);
 assert.ok(small.length>large.length*5&&large.length>1);
 assert.ok(small.every(t=>t.x<120&&t.w===4.8&&t.angle===0));
 assert.ok(large.every(t=>Math.round(t.x)>=120&&t.w===24));
 assert.ok(large.some(t=>t.angle!==0));
 assert.deepEqual(tiles,E.layout(target,mask,src,{...common,size:200,variation:2,rotation:0},regions,styles));
});
test('1% brush density is sparse and still produces pieces',()=>{
 const target=image(200,200,200,30,30),sparse=image(200,200,0,0,0,3),normal=image(200,200,0,0,0,64);
 const o={...options,size:30,layers:1,detail:0,variation:0};
 const a=E.layout(target,sparse,src,o),b=E.layout(target,normal,src,o);
 assert.ok(a.length>0&&a.length<b.length*.2,[a.length,b.length].join(','));
});
test('strong avoid repeats prefers diverse sources rather than one closest color',()=>{
 const target=image(160,160,200,30,30),mask=image(160,160,0,0,0,64);
 const library=Array.from({length:12},(_,i)=>{const im=image(96,96,200-i*2,30+i,30);return {aspect:1,desc:E.descriptor(im,48,48,96,96)};});
 const o={...options,size:60,variation:0,detail:0,layers:1,randomness:0};
 const a=E.layout(target,mask,library,{...o,reuse:0}),b=E.layout(target,mask,library,{...o,reuse:1});
 assert.ok(a.every(t=>t.i===0));
 const counts=Array(12).fill(0);b.forEach(t=>counts[t.i]++);
 assert.ok(counts.filter(Boolean).length>=10&&Math.max(...counts)<b.length*.25,counts.join(','));
});
test('random crop chooses a matching region rather than unrelated parts of source',()=>{
 const im=image(128,128,200,30,30);
 for(let y=0;y<128;y++)for(let x=64;x<128;x++)im.data.set([30,30,220,255],(y*128+x)*4);
 const variants=E.sourceVariants(im,23),library=[{aspect:1,desc:variants[0].desc,variants}];
 const target=image(100,100,200,30,30),mask=image(100,100,0,0,0,64);
 const tiles=E.layout(target,mask,library,{...options,cropChance:1,cropZoom:4,variation:0,detail:0,layers:1});
 assert.ok(tiles.length>10&&tiles.every(t=>t.crop[2]<1));
 const selected=tiles.map(t=>variants.find(v=>v.crop===t.crop).desc.mean);
 assert.ok(selected.every(m=>m[0]>175&&m[2]<60),JSON.stringify(selected.slice(0,4)));
});
