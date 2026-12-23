(() => {
  "use strict";
  // This script runs in the page world, before the YouTube player initializes.
  // Never perform extension actions or transmit data from this untrusted world.
  const HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtubei.googleapis.com"]);
  const AD_FIELDS = ["playerAds", "adPlacements", "adSlots", "adBreakHeartbeatParams", "adBreakParams", "adBreaks"];
  const CHANNEL = "AEND_YOUTUBE_V2";
  const nativeParse = JSON.parse, nativeStringify = JSON.stringify;
  const apply = Reflect.apply, own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
  const post = window.postMessage.bind(window);
  const marker = Symbol.for("aend.adblock.youtube.v2");
  if (window[marker]) return;
  try { Object.defineProperty(window,marker,{value:true,configurable:true}); } catch { return; }
  function report(kind, count=1) {
    // Diagnostic data contains only a fixed metric ID and a bounded number.
    try { if (count>0) post({channel:CHANNEL,kind,count:Math.min(count,100)},location.origin); } catch {}
  }
  function isObject(value) { return value !== null && typeof value === "object" && !Array.isArray(value); }
  function playerShape(value) {
    // Require a recognizable player response; do not recursively strip arbitrary JSON.
    return isObject(value) && isObject(value.playabilityStatus)
      && (isObject(value.videoDetails) || isObject(value.streamingData) || AD_FIELDS.some(k=>own(value,k)));
  }
  function stripPlayer(value) {
    if (!playerShape(value)) return 0;
    let removed=0;
    for (const key of AD_FIELDS) {
      if (!own(value,key)) continue;
      try { if (Reflect.deleteProperty(value,key)) removed++; } catch {}
    }
    return removed;
  }
  function filterObject(value) {
    let count=stripPlayer(value);
    if (!isObject(value)) return count;
    // Known bootstrap/config envelopes used by watch and embedded players.
    for (const envelope of [value, value.args, value.config?.args, value.response]) {
      if(!isObject(envelope))continue;
      for (const key of ["playerResponse","player_response"]) {
        if(!own(envelope,key))continue;
        try {
          const child=envelope[key];
          if (typeof child==="string" && child.length<=8_000_000 && AD_FIELDS.some(k=>child.includes(k))) {
            const parsed=apply(nativeParse,JSON,[child]);
            const n=stripPlayer(parsed);
            if(n && Reflect.set(envelope,key,apply(nativeStringify,JSON,[parsed])))count+=n;
          } else count+=stripPlayer(child);
        } catch {}
      }
    }
    return count;
  }
  function filterText(raw,kind) {
    // Preserve byte-for-byte non-target responses and malformed/oversize input.
    if (typeof raw!=="string" || raw.length>8_000_000) return raw;
    if (!AD_FIELDS.some(k=>raw.includes(k))) return raw;
    try {
      const obj=apply(nativeParse,JSON,[raw]);
      const n=filterObject(obj);
      if (!n) return raw;
      const out=apply(nativeStringify,JSON,[obj]);
      report(kind,n);
      return out;
    } catch { return raw; }
  }
  function filterValue(value,kind) {
    try {
      if (typeof value==="string") return filterText(value,kind);
      report(kind,filterObject(value));
    } catch { report("error"); }
    return value;
  }
  function endpoint(input) {
    try {
      const url=new URL(typeof input==="string" || input instanceof URL ? input : input?.url, location.href);
      return url.protocol==="https:" && HOSTS.has(url.hostname) && ["/youtubei/v1/player","/youtubei/v1/reel/reel_item_watch"].includes(url.pathname.replace(/\/$/,""));
    } catch { return false; }
  }
  function attempt(fn) {
    // A failed hook must not prevent other hooks or normal playback.
    try { if (fn()) report("hook"); else report("error"); } catch { report("error"); }
  }

  // Observe known bootstrap assignments, including a late ytplayer.config.args.
  const watchedSlots=new WeakMap();
  function watchSlot(owner,key,process) {
    if(!isObject(owner))return false;
    let keys=watchedSlots.get(owner);
    if(!keys){keys=new Set();watchedSlots.set(owner,keys);}
    if(keys.has(key))return true;
    const descriptor=Object.getOwnPropertyDescriptor(owner,key);
    if(descriptor && (!descriptor.configurable || !("value" in descriptor) || !descriptor.writable)) {
      if("value" in descriptor)process(descriptor.value);
      return false;
    }
    const transform=value=>{try{return process(value);}catch{report("error");return value;}};
    let current=transform(descriptor?.value);
    Object.defineProperty(owner,key,{configurable:true,enumerable:descriptor?.enumerable??true,
      get(){return current;},set(value){current=transform(value);}});
    keys.add(key);
    return true;
  }
  attempt(()=>{
    const filterInitial=value=>filterValue(value,"initial");
    const watchArgs=args=>{
      if(isObject(args)) {
        watchSlot(args,"player_response",filterInitial);
        watchSlot(args,"playerResponse",filterInitial);
      }
      return args;
    };
    const watchConfig=config=>{
      if(isObject(config))watchSlot(config,"args",watchArgs);
      return config;
    };
    const watchPlayer=player=>{
      if(isObject(player))watchSlot(player,"config",watchConfig);
      return player;
    };
    const initial=watchSlot(window,"ytInitialPlayerResponse",filterInitial);
    const legacy=watchSlot(window,"ytplayer",watchPlayer);
    return initial||legacy;
  });

  // Catch matching player objects parsed by application code, not generic ad-like keys.
  attempt(()=>{
    JSON.parse=function parse(text,reviver) {
      const value=apply(nativeParse,this,arguments);
      // A custom reviver intentionally controls the result. Leave it untouched.
      if (typeof reviver==="function") return value;
      try { report("parse",filterObject(value)); } catch {}
      return value;
    };
    return JSON.parse!==nativeParse;
  });

  // Decorate individual player responses without constructing a new Response.
  // This preserves native URL, status, headers, bodyUsed and stream semantics.
  const decorated=new WeakSet();
  function decorate(response) {
    if (!response || decorated.has(response) || !response.ok || (response.url && !endpoint(response.url))) return response;
    decorated.add(response);
    for (const name of ["json","text","clone"]) {
      try {
        const original=response[name];
        if (typeof original!=="function") continue;
        Object.defineProperty(response,name,{configurable:true,writable:true,value:function(...args){
          const value=apply(original,this,args);
          if (this!==response) return value;
          if (name==="clone") return decorate(value);
          return value.then(v=>filterValue(v,"fetch"));
        }});
      } catch { report("error"); }
    }
    return response;
  }
  attempt(()=>{
    const original=window.fetch;
    if (typeof original!=="function") return false;
    const proto=window.Response?.prototype;
    if(proto)for(const method of ["json","text"]) {
      const descriptor=Object.getOwnPropertyDescriptor(proto,method);
      if(!descriptor?.configurable||typeof descriptor.value!=="function")continue;
      try {
        Object.defineProperty(proto,method,{...descriptor,value:function(...args){
          const result=apply(descriptor.value,this,args);
          if(!this.ok||!endpoint(this.url))return result;
          return result.then(value=>filterValue(value,"fetch"));
        }});
      } catch {report("error");}
    }
    window.fetch=function fetch(input) {
      const result=apply(original,this,arguments);
      // Return the native promise unchanged for unrelated traffic.
      if (!endpoint(input)) return result;
      return result.then(response=>{
        try { return decorate(response); } catch { report("error"); return response; }
      });
    };
    return window.fetch!==original;
  });

  // Scope XHR getters to finished, successful player responses.
  // No changes to open(), send(), request bodies, headers or authentication.
  const xhrCache=new WeakMap();
  function scopedXHR(xhr) {
    return xhr.readyState===4 && xhr.status>=200 && xhr.status<300 && endpoint(xhr.responseURL);
  }
  function xhrText(xhr,raw) {
    const cached=xhrCache.get(xhr);
    if(cached && cached.raw===raw) return cached.out;
    const out=filterText(raw,"xhr");
    xhrCache.set(xhr,{raw,out});
    return out;
  }
  attempt(()=>{
    const proto=window.XMLHttpRequest?.prototype;
    if (!proto) return false;
    let count=0;
    for (const name of ["responseText","response"]) {
      const d=Object.getOwnPropertyDescriptor(proto,name);
      if (!d?.configurable || typeof d.get!=="function") continue;
      try {
        Object.defineProperty(proto,name,{...d,get:function(){
          // Let native errors (e.g. responseText with responseType=json) propagate.
          const value=apply(d.get,this,[]);
          try {
            if (!scopedXHR(this)) return value;
            if (name==="responseText" || this.responseType==="" || this.responseType==="text") return xhrText(this,value);
            if (this.responseType==="json") return filterValue(value,"xhr");
          } catch { report("error"); }
          return value;
        }});
        count++;
      } catch { report("error"); }
    }
    return count>0;
  });
  report("ready");
})();
