const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('studio', Object.fromEntries(['target','sources','connect','oauthAvailable','oauthLogin','disconnect','pins','save','devportal','privacyPolicy','softwareLicense'].map(name=>[name,(...args)=>ipcRenderer.invoke(name,...args)])));
