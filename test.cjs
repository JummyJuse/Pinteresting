const test=require('node:test'),assert=require('node:assert/strict'),E=require('./engine.js');
function image(w,h,r,g,b,a=255){let data=new Uint8ClampedArray(w*h*4);for(let i=0;i<data.length;i+=4)data.set([r,g,b,a],i);return {width:w,height:h,data};}
const options={seed:42,size:70,layers:2,overlap:.6,variation:.25,detail:.5,mode:'stacked',rotation:30,shape:1,reuse:0,randomness:0,tint:.2};
const src=[image(96,96,200,30,30),image(96,96,30,40,220)].map(i=>({aspect:1,desc:E.descriptor(i,48,48,96,96)}));
test('color matching and deterministic placement',()=>{const target=image(100,100,200,30,30),mask=image(100,100,0,0,0);const a=E.layout(target,mask,src,options);assert.ok(a.length>0);assert.ok(a.every(t=>t.i===0));assert.deepEqual(a,E.layout(target,mask,src,options));});
test('empty mask prevents placement',()=>assert.deepEqual(E.layout(image(100,100,200,30,30),image(100,100,0,0,0,0),src,options),[]));
test('random orientations respect limit',()=>{const a=E.layout(image(100,100,200,30,30),image(100,100,0,0,0),src,{...options,mode:'random'});assert.ok(a.every(t=>Math.abs(t.angle)<=Math.PI/6));});
