'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('browserTools',{
  navigate:(text,mode)=>ipcRenderer.invoke('publicNavigate',text,mode),
  back:()=>ipcRenderer.invoke('publicBack'),
  importVisible:()=>ipcRenderer.invoke('publicImport'),
  signIn:()=>ipcRenderer.invoke('publicSignIn'),
  forget:()=>ipcRenderer.invoke('publicForgetLogin'),
  autoImport:value=>ipcRenderer.invoke('publicAutoImport',value),
  onImported:callback=>ipcRenderer.on('browser-imported',(_e,value)=>callback(value)),
  onStatus:callback=>ipcRenderer.on('browser-status',(_e,value)=>callback(value)),
  onLocation:callback=>ipcRenderer.on('browser-location',(_e,value)=>callback(value))
});
