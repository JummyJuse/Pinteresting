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
 assert.equal(variants.length,16);assert.ok(variants.every(({crop:[x,y,w,h]})=>x>=0&&y>=0&&x+w<=1.00001&&y+h<=1.00001));
 const lib=[{aspect:1,desc:variants[0].desc,variants}];
 const target=image(100,100,200,30,30),mask=image(100,100,0,0,0,64);
 const cropped=E.layout(target,mask,lib,{...options,cropChance:1,cropZoom:1});
 assert.ok(cropped.length>5&&cropped.every(t=>t.crop[2]>=.5&&t.crop[2]<1));
 assert.ok(new Set(cropped.map(t=>t.crop.join(','))).size>3);
 const full=E.layout(target,mask,lib,{...options,cropChance:0,cropZoom:2});
 assert.ok(full.every(t=>t.crop[2]===1));
});
