'use strict';
const fs=require('node:fs');
const raw=(process.env.PINTEREST_AUTH_URL||'').trim();
if(raw){const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('PINTEREST_AUTH_URL must be a public HTTPS origin');}
fs.writeFileSync('auth-config.json',JSON.stringify({url:raw})+'\n');
