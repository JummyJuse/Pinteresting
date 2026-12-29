'use strict';
const {contextBridge,ipcRenderer}=require('electron');
const methods=Object.fromEntries(['target','sources','connect','oauthAvailable','oauthLogin','disconnect','pins','save','devportal','privacyPolicy','softwareLicense','openPublicBrowser'].map(name=>[name,(...args)=>ipcRenderer.invoke(name,...args)]));
methods.onPublicImages=callback=>ipcRenderer.on('public-images',(_e,items)=>callback(items));
contextBridge.exposeInMainWorld('studio',methods);
