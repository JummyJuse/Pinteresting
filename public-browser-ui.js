'use strict';
const $=id=>document.getElementById(id),api=window.browserTools;
const state=text=>$('status').textContent=text;
api.onStatus(state);api.onLocation(url=>$('location').textContent=url);
$('navigation').onsubmit=async e=>{e.preventDefault();try{await api.navigate($('query').value,$('mode').value);}catch(e){state(e.message);}};
$('back').onclick=()=>api.back().catch(e=>state(e.message));
$('import').onclick=async()=>{const button=$('import');button.disabled=true;state('Finding displayed images…');try{const result=await api.importVisible();state(result.message);}catch(e){state(e.message);}finally{button.disabled=false;}};
