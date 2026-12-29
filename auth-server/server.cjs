'use strict';
const http = require('node:http');
const {randomBytes,timingSafeEqual} = require('node:crypto');
const random = () => randomBytes(32).toString('base64url');
function same(a,b){if(typeof a!=='string'||typeof b!=='string')return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
function createServer({clientId,clientSecret,publicUrl,providerFetch=fetch,now=Date.now}){
  if(!clientId||!clientSecret||!publicUrl)throw Error('PINTEREST_CLIENT_ID, PINTEREST_CLIENT_SECRET and PUBLIC_URL are required');
  const base=new URL(publicUrl);
  if((base.protocol!=='https:'&&!(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)))||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw Error('PUBLIC_URL must be an HTTPS origin (HTTP loopback for local testing only)');
  const redirectUri=base.origin+'/oauth/callback', sessions=new Map(), states=new Map(), limits=new Map();
  const expires=10*60*1000;
  function clean(){for(const [id,s] of sessions){if(s.expires<=now()){sessions.delete(id);states.delete(s.state);}}for(const [k,l] of limits){if(l.until<=now())limits.delete(k);}}
  function limited(req,kind,max){
    // Use the transport peer address rather than trusting caller-supplied forwarding headers.
    // Providers may proxy multiple users through one peer, so this is deliberately generous.
    const k=kind+':'+req.socket.remoteAddress, l=limits.get(k)||{count:0,until:now()+60000};
    if(limits.size>10000&&!limits.has(k))return true;l.count++;limits.set(k,l);return l.count>max;
  }
  function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});res.end(JSON.stringify(data));}
  function html(res,status,title,message){res.writeHead(status,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><style>body{font-family:system-ui;background:#19191c;color:#eee;max-width:480px;margin:12vh auto;padding:24px}h1{color:#edb1bd}</style><h1>'+title+'</h1><p>'+message+'</p>');}
  async function body(req){let total=0,chunks=[];for await(const chunk of req){total+=chunk.length;if(total>16384){throw Error('Request too large');}chunks.push(chunk);}return JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}');}
  async function exchange(params){const r=await providerFetch('https://api.pinterest.com/v5/oauth/token',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(clientId+':'+clientSecret).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(params),redirect:'error',signal:AbortSignal.timeout(20000)});
    if(!r.ok)throw Error('Pinterest token exchange rejected');const data=await r.json();if(typeof data.access_token!=='string'||!data.access_token||!Number.isFinite(Number(data.expires_in))||Number(data.expires_in)<=0)throw Error('Invalid Pinterest token response');
    return {access_token:data.access_token,refresh_token:typeof data.refresh_token==='string'?data.refresh_token:undefined,expires_in:Number(data.expires_in)};
  }
  const server=http.createServer(async(req,res)=>{clean();try{const parsed=new URL(req.url,'http://local.invalid');const route=parsed.pathname;
    if(req.method==='GET'&&route==='/health')return json(res,200,{ok:true});
    if(req.method==='GET'&&route==='/')return html(res,200,'Pinteresting sign-in','This service connects the desktop app to Pinterest. Open Pinteresting to sign in.');
    if(req.method==='POST'&&route==='/oauth/start'){
      if(limited(req,'start',120)||sessions.size>=2000)return json(res,429,{error:'Sign-in service busy. Try again shortly.'});
      const id=random(),state=random(),key=random();sessions.set(id,{state,key,expires:now()+expires,status:'pending'});states.set(state,id);
      const url=new URL('https://www.pinterest.com/oauth/');url.search=new URLSearchParams({client_id:clientId,redirect_uri:redirectUri,response_type:'code',scope:'boards:read,pins:read',state}).toString();
      return json(res,200,{session:id,poll_key:key,authorization_url:url.href});
    }
    if(req.method==='GET'&&route==='/oauth/callback'){
      const state=parsed.searchParams.get('state'),id=states.get(state),s=sessions.get(id);
      if(!s||s.status!=='pending')return html(res,400,'Sign-in expired','Return to Pinteresting and start a fresh sign-in.');
      states.delete(state); // A callback is one-use, even while the provider request is in flight.
      if(parsed.searchParams.has('error')||!parsed.searchParams.get('code')){s.status='denied';return html(res,400,'Sign-in canceled','Return to Pinteresting to try again.');}
      s.status='exchanging';
      try{s.tokens=await exchange({grant_type:'authorization_code',code:parsed.searchParams.get('code'),redirect_uri:redirectUri,continuous_refresh:'true'});s.status='ready';return html(res,200,'Connected to Pinterest','You may close this browser tab and return to Pinteresting.');}
      catch{s.status='failed';return html(res,502,'Sign-in failed','Pinterest did not complete authorization. Return to the app and try again.');}
    }
    if(req.method==='POST'&&['/oauth/poll','/oauth/cancel'].includes(route)){
      const {session}=await body(req),s=sessions.get(session);const credential=req.headers.authorization;
      if(!s||!same(credential,'Bearer '+s.key))return json(res,404,{error:'Sign-in expired or invalid.'});
      if(route==='/oauth/cancel'){sessions.delete(session);states.delete(s.state);return json(res,200,{status:'canceled'});}
      if(s.status==='ready'){sessions.delete(session);return json(res,200,{status:'ready',tokens:s.tokens});}
      if(['denied','failed'].includes(s.status)){sessions.delete(session);return json(res,200,{status:s.status});}
      return json(res,200,{status:'pending'});
    }
    if(req.method==='POST'&&route==='/oauth/refresh'){
      if(limited(req,'refresh',240))return json(res,429,{error:'Too many refresh requests.'});
      const {refresh_token}=await body(req);if(typeof refresh_token!=='string'||!refresh_token||refresh_token.length>8192)return json(res,400,{error:'Invalid refresh token.'});
      try{return json(res,200,{tokens:await exchange({grant_type:'refresh_token',refresh_token})});}catch{return json(res,401,{error:'Pinterest session expired. Sign in again.'});}
    }
    return json(res,404,{error:'Not found'});
  }catch{if(!res.headersSent)json(res,400,{error:'Invalid request.'});else res.end();}});
  const cleanup=setInterval(clean,30000);cleanup.unref();server.on('close',()=>clearInterval(cleanup));server.requestTimeout=30000;server.headersTimeout=10000;return server;
}
if(require.main===module){const server=createServer({clientId:process.env.PINTEREST_CLIENT_ID,clientSecret:process.env.PINTEREST_CLIENT_SECRET,publicUrl:process.env.PUBLIC_URL||process.env.RENDER_EXTERNAL_URL});server.listen(Number(process.env.PORT)||10000,'0.0.0.0',()=>console.log('Pinteresting authentication service listening'));}
module.exports={createServer};
