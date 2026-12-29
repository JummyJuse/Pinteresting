const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('studio', Object.fromEntries(['target','sources','connect','disconnect','pins','save','devportal'].map(name=>[name,(...args)=>ipcRenderer.invoke(name,...args)])));
