'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {pinterestPage,destination,imageURL,visiblePins}=require('./public-browser-utils.cjs');
test('Public navigation accepts official board URLs, profiles, and encoded search terms',()=>{
  assert.equal(destination('https://pinterest.com/example/board/','boards'),'https://www.pinterest.com/example/board/');
  assert.equal(destination('@example','profile'),'https://www.pinterest.com/example/');
  assert.equal(destination('rose & cream','boards'),'https://www.pinterest.com/search/boards/?q=rose%20%26%20cream');
});
test('Reject navigation to other hosts, login, insecure URLs and invalid usernames',()=>{
  for(const url of ['https://www.pinterest.com.evil.test/','http://www.pinterest.com/','https://www.pinterest.com/login/','https://www.pinterest.com/oauth/','https://user@www.pinterest.com/','https://www.pinterest.com:1234/'])assert.equal(pinterestPage(url),null,url);
  assert.throws(()=>destination('https://evil.test','boards'),/public/);
  assert.throws(()=>destination('@name/path','profile'),/username/);
});
test('Image fetch allows only HTTPS pinimg hosts',()=>{
  assert.equal(imageURL('https://i.pinimg.com/736x/a.jpg'),'https://i.pinimg.com/736x/a.jpg');
  for(const url of ['https://pinimg.com.bad.test/a.jpg','http://i.pinimg.com/a.jpg','https://i.pinimg.com:1234/a.jpg','file:///c:/foo.jpg','https://user@i.pinimg.com/a.jpg'])assert.equal(imageURL(url),null,url);
});
test('Collector only returns visible, loaded, unobscured pin images',()=>{
  const make=(url,options={})=>({complete:true,naturalWidth:300,naturalHeight:400,currentSrc:url,alt:'Pin',closest:()=>options.link===false?null:{},getBoundingClientRect:()=>options.rect||{left:10,top:10,right:160,bottom:160},...options});
  const visible=make('https://i.pinimg.com/visible.jpg'),hidden=make('https://i.pinimg.com/hidden.jpg',{rect:{left:10,top:1500,right:160,bottom:1650}}),noPin=make('https://i.pinimg.com/avatar.jpg',{link:false});
  global.document={images:[visible,hidden,noPin],elementFromPoint:()=>visible};global.innerWidth=500;global.innerHeight=500;global.getComputedStyle=()=>({visibility:'visible',display:'block',opacity:'1'});
  try{assert.deepEqual(visiblePins(),[{url:visible.currentSrc,name:'Pin'}]);global.document.elementFromPoint=()=>({});assert.deepEqual(visiblePins(),[]);}finally{delete global.document;delete global.innerWidth;delete global.innerHeight;delete global.getComputedStyle;}
});
test('browser allows Pinterest sign-in but image capture rejects login routes',()=>{
 const {browserPage,pinterestPage}=require('./public-browser-utils.cjs');
 assert.ok(browserPage('https://www.pinterest.com/login/'));assert.equal(pinterestPage('https://www.pinterest.com/login/'),null);
 assert.equal(browserPage('https://evil.test/login/'),null);
 assert.equal(browserPage('https://www.pinterest.com/oauth/'),null);
});
