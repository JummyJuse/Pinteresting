'use strict';
function pinterestPage(raw){
  try{const u=new URL(String(raw));return u.protocol==='https:'&&u.hostname==='www.pinterest.com'&&!u.username&&!u.password&&!u.port&&!/^\/(login|signup|oauth|logout|password|settings)(\/|$)/i.test(u.pathname)?u:null;}catch{return null;}
}
function browserPage(raw){
  const page=pinterestPage(raw);if(page)return page;
  try{const u=new URL(String(raw));return u.protocol==='https:'&&u.hostname==='www.pinterest.com'&&!u.username&&!u.password&&!u.port&&/^\/(login|signup|logout)(\/|$)/i.test(u.pathname)?u:null;}catch{return null;}
}
function destination(raw,mode='boards'){
  const value=String(raw).trim();if(!value||value.length>1000)throw Error('Enter a board URL, username or search term.');
  if(/^https?:\/\//i.test(value)){const u=new URL(value);if(u.hostname==='pinterest.com')u.hostname='www.pinterest.com';if(!pinterestPage(u))throw Error('Use a public pinterest.com page URL.');return u.href;}
  if(mode==='profile'||value.startsWith('@')){const name=value.replace(/^@/,'');if(!/^[a-zA-Z0-9_]{1,60}$/.test(name))throw Error('Enter a Pinterest username, without spaces.');return 'https://www.pinterest.com/'+encodeURIComponent(name)+'/';}
  const type=mode==='pins'?'pins':'boards';return 'https://www.pinterest.com/search/'+type+'/?q='+encodeURIComponent(value);
}
function imageURL(raw){
  try{const u=new URL(String(raw));return u.protocol==='https:'&&(u.hostname==='i.pinimg.com'||u.hostname.endsWith('.pinimg.com'))&&!u.username&&!u.password&&!u.port?u.href:null;}catch{return null;}
}
// Run only on user-requested capture of the currently displayed page.
// No scrolling, hidden application state, cookies, or private network endpoints.
function visiblePins(){
  const output=[],known=new Set();
  if(document.querySelector?.('input[type=password]'))return output;
  for(const image of document.images){
    if(output.length>=120)break;
    if(!image.complete||image.naturalWidth<120||image.naturalHeight<120)continue;
    const link=image.closest('a[href*="/pin/"]')||image.closest('[data-test-id="pin"]')?.querySelector('a[href*="/pin/"]');
    if(!link)continue;
    const rect=image.getBoundingClientRect(),left=Math.max(0,rect.left),top=Math.max(0,rect.top),right=Math.min(innerWidth,rect.right),bottom=Math.min(innerHeight,rect.bottom);
    if(right-left<70||bottom-top<70)continue;
    const style=getComputedStyle(image);if(style.visibility!=='visible'||style.display==='none'||Number(style.opacity)===0)continue;
    const visible=[[.5,.5],[.2,.2],[.8,.2],[.2,.8],[.8,.8]].some(([x,y])=>document.elementFromPoint(left+(right-left)*x,top+(bottom-top)*y)===image);
    if(!visible)continue;
    const url=image.currentSrc||image.src;if(!url||known.has(url))continue;
    known.add(url);output.push({url,name:(image.alt||'Pinterest image').slice(0,160)});
  }
  return output;
}
module.exports={pinterestPage,browserPage,destination,imageURL,visiblePins};
