'use strict';
importScripts('engine.js');
self.onmessage=({data})=>{try{const {target,mask,sources,options}=data;self.postMessage({tiles:Engine.layout(target,mask,sources,options)});}catch(e){self.postMessage({error:e.message});}};
