'use strict';
const {setTimeout:delay}=require('node:timers/promises');
function validatedOrigin(raw){if(!raw)return '';const u=new URL(raw);if((u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Authentication service must be an HTTPS origin');return u.origin;}
class AuthClient {
  constructor({url,openBrowser,fetchImpl=fetch,sleep=delay,now=Date.now}){this.url=validatedOrigin(url);this.openBrowser=openBrowser;this.fetch=fetchImpl;this.sleep=sleep;this.now=now;this.generation=0;this.clear();}
  clear(){this.generation++;this.controller?.abort();this.controller=null;this.tokens=null;this.refreshing=null;}
  setManual(token){this.clear();this.tokens={access_token:String(token).trim(),expiresAt:Infinity};}
  async post(route,body={},key,signal,timeout=20000){
    if(!this.url)throw Error('The publisher has not configured Pinterest sign-in yet.');
    const res=await this.fetch(this.url+route,{method:'POST',headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:JSON.stringify(body),redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(timeout)]):AbortSignal.timeout(timeout)});
    const data=await res.json();if(!res.ok)throw Error(data.error||'Authentication service returned '+res.status);return data;
  }
  setTokens(value){if(!value||typeof value.access_token!=='string'||!value.access_token||!Number.isFinite(Number(value.expires_in))||Number(value.expires_in)<=0)throw Error('Invalid authentication response');this.tokens={access_token:value.access_token,refresh_token:value.refresh_token,expiresAt:this.now()+Number(value.expires_in)*1000};}
  async login(){
    this.clear();const generation=this.generation,controller=new AbortController();this.controller=controller;
    let session,key;
    try{
      const data=await this.post('/oauth/start',{},undefined,controller.signal,90000);session=data.session;key=data.poll_key;
      if(typeof session!=='string'||typeof key!=='string')throw Error('Invalid sign-in session');
      const u=new URL(data.authorization_url);if(u.origin!=='https://www.pinterest.com'||u.pathname!=='/oauth/'||u.username||u.password)throw Error('Unexpected authorization page');
      if(generation!==this.generation)throw Error('Sign-in canceled');
      await this.openBrowser(u.href);
      const deadline=this.now()+10*60*1000;
      while(this.now()<deadline){
        await this.sleep(1500,undefined,{signal:controller.signal});
        const data=await this.post('/oauth/poll',{session},key,controller.signal);
        if(data.status==='ready'){if(generation!==this.generation)throw Error('Sign-in canceled');this.setTokens(data.tokens);session=null;return;}
        if(data.status==='denied')throw Error('Pinterest authorization was canceled.');
        if(data.status==='failed')throw Error('Pinterest could not complete authorization.');
      }
      throw Error('Sign-in timed out. Try again.');
    }catch(error){if(controller.signal.aborted)throw Error('Sign-in canceled.');throw error;}
    finally{if(session&&key)this.post('/oauth/cancel',{session},key).catch(()=>{});if(this.controller===controller)this.controller=null;}
  }
  async access(force=false,rejectedToken){
    if(!this.tokens?.access_token)throw Error('Connect your Pinterest account first.');
    const current=this.tokens;if(force&&rejectedToken&&current.access_token!==rejectedToken)return current.access_token;
    if(!force&&this.now()<current.expiresAt-60000)return current.access_token;
    if(!current.refresh_token)throw Error('Access token expired. Sign in again.');
    if(!this.refreshing){
      const generation=this.generation;
      const task=this.post('/oauth/refresh',{refresh_token:current.refresh_token}).then(data=>{
        if(generation!==this.generation)throw Error('Account changed while renewing the session.');
        this.setTokens({...data.tokens,refresh_token:data.tokens?.refresh_token||current.refresh_token});return this.tokens.access_token;
      }).finally(()=>{if(this.refreshing===task)this.refreshing=null;});
      this.refreshing=task;
    }
    return this.refreshing;
  }
}
module.exports={AuthClient,validatedOrigin};
