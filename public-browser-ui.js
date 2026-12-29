'use strict';
const $=id=>document.getElementById(id),api=window.browserTools;
const state=text=>$('status').textContent=text;
api.onStatus(state);api.onLocation(url=>$('location').textContent=url);
$('navigation').onsubmit=async e=>{e.preventDefault();try{await api.navigate($('query').value,$('mode').value);}catch(e){state(e.message);}};
$('back').onclick=()=>api.back().catch(e=>state(e.message));
$('import').onclick=async()=>{const button=$('import');button.disabled=true;state('Finding displayed images…');try{const result=await api.importVisible();state(result.message);}catch(e){state(e.message);}finally{button.disabled=false;}};

$('signIn').onclick=()=>api.signIn().catch(e=>state(e.message));
$('forget').onclick=async()=>{if(!confirm('Clear the saved Pinterest browser login and cookies on this device?'))return;$('auto').checked=false;try{await api.forget();state('Saved login cleared.');}catch(e){state(e.message);}};
$('auto').onchange=async()=>{try{await api.autoImport($('auto').checked);}catch(e){$('auto').checked=false;state(e.message);}};
api.onImported(total=>$('imported').textContent=total+' imported');
