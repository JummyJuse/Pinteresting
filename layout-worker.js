'use strict';
importScripts('engine.js');
self.onmessage=({data})=>{try{const {target,mask,sources,options,regions,styles}=data;self.postMessage({tiles:Engine.layout(target,mask,sources,options,regions,styles)});}catch(e){self.postMessage({error:e.message});}};
