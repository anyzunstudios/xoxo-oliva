(() => {
  "use strict";
  const chrome=globalThis.browser??globalThis.chrome;
  // Isolated-world cosmetic filtering, playback fallback and numeric diagnostic bridge.
  const generic = [
    'ins.adsbygoogle', 'iframe[src*="doubleclick.net/"]',
    'iframe[src*="googlesyndication.com/"]', '[data-ad-client][data-ad-slot]',
    '[id^="google_ads_iframe_"]', 'iframe[src*="/pagead/"]', 'iframe[src*="imasdk.googleapis.com"]'
  ];
  const youtube = [
    'ytd-display-ad-renderer','ytd-promoted-sparkles-web-renderer',
    'ytd-promoted-video-renderer','ytd-in-feed-ad-layout-renderer',
    'ytd-ad-slot-renderer','ytd-banner-promo-renderer',
    'ytd-companion-slot-renderer','ytd-action-companion-ad-renderer','ytd-player-legacy-desktop-watch-ads-renderer',
    'ytm-promoted-sparkles-web-renderer','ytm-ad-slot-renderer','ytd-rich-item-renderer:has(> #content > ytd-ad-slot-renderer)'
  ];
  const skipSelector = '.ytp-ad-skip-button,.ytp-ad-skip-button-modern,.ytp-skip-ad-button,button.ytp-ad-skip-button-slot,.ytp-ad-skip-button-container button';
  const hidden = new Map(), counted = new WeakSet();
  let settings=null, timer=0, observer=null, interval=0, adActive=false, clicked=new WeakMap();
  const metricMap=Object.freeze({initial:"youtubeInitial",fetch:"youtubeFetch",xhr:"youtubeXHR",parse:"youtubeParse",ready:"youtubeHookReady",hook:"youtubeHook",error:"youtubeHookErrors"});
  let counts={};
  let lastNormalSource="",seekCandidate=null,seeked=new Set();
  let reportTimer=0, subscriptionSheet=null, explicitSelector="",resolvedTopHost="",filterPacks=[];
  const isYT=["youtube.com","www.youtube.com","m.youtube.com"].includes(location.hostname);
  const isYTTop=isYT && window.top===window;
  // MAIN-world messages are untrusted; accept only fixed numeric metric IDs.
  // This bridge cannot execute privileged actions or forward page content.
  if(isYTTop) window.addEventListener("message",event=>{
    if(event.source!==window || event.origin!==location.origin || event.data?.channel!=="AEND_YOUTUBE_V2")return;
    const {kind,count}=event.data;
    if(typeof kind!=="string"||!Object.hasOwn(metricMap,kind)||!Number.isSafeInteger(count)||count<1||count>100)return;
    if(settings && (!allowed() || !settings.youtubeMetadata))return;
    report(metricMap[kind],count);
  });
  function excluded(host) {return settings.allowlist.some(d=>host===d || host.endsWith("."+d));}
  function topHost() {
    if(window.top===window)return location.hostname;
    try {const a=location.ancestorOrigins;if(a?.length)return new URL(a[a.length-1]).hostname;}catch {}
    return resolvedTopHost;
  }
  function report(k,n=1) {
    counts[k]=Math.min(1000,(counts[k]||0)+n);
    if (!reportTimer) reportTimer=setTimeout(()=>{
      reportTimer=0; const payload=counts; counts={};
      chrome.runtime.sendMessage({type:"contentStats",counts:payload}).catch(()=>{});
    },400);
  }
  function restore(el,old) {
    // Restore only the value we installed, leaving later page changes intact.
    if(el.style.getPropertyValue("display")==="none"&&el.style.getPropertyPriority("display")==="important") {
      if(old.value) el.style.setProperty("display",old.value,old.priority); else el.style.removeProperty("display");
    }
  }
  function allowed() {const parent=topHost();return settings?.enabled && !!parent && !excluded(location.hostname) && !excluded(parent);}
  function hostSuffixes(host) {
    const labels=host.split(".");
    return labels.map((_,index)=>labels.slice(index).join("."));
  }
  function collectSelectors(dataset,key,host,genericEnabled) {
    const result=[];
    for (const domain of [...(genericEnabled?["*"]:[]),...hostSuffixes(host)]) {
      if(!Object.hasOwn(dataset[key],domain))continue;
      for (const row of dataset[key][domain]) {
        if (typeof row==="string") result.push(row);
        else if (!row[1].some(excludedHost=>host===excludedHost||host.endsWith("."+excludedHost))) result.push(row[0]);
      }
    }
    return result;
  }
  function removeSubscriptionSheet() {
    if(subscriptionSheet) {
      document.adoptedStyleSheets=document.adoptedStyleSheets.filter(sheet=>sheet!==subscriptionSheet);
      subscriptionSheet=null;
    }
    explicitSelector="";
  }
  function configureCosmetic() {
    removeSubscriptionSheet();
    if(!allowed()||!settings.cosmetic)return;
    const lists=[globalThis.AEND_COSMETIC_LISTS,globalThis.AEND_ADVANCED_COSMETIC,...filterPacks.flatMap(pack=>pack.groups.filter(group=>group.enabled).map(group=>group.cosmetic))].filter(Boolean);
    const host=location.hostname;
    const onList=(list,key)=>list[key].some(d=>host===d||host.endsWith("."+d));
    if(lists.some(list=>onList(list,"allOff")))return;
    const genericEnabled=!lists.some(list=>onList(list,"genericOff"));
    const exceptions=new Set(lists.flatMap(list=>collectSelectors(list,"exceptions",host,true)));
    explicitSelector=[...(genericEnabled?generic:[]),...(isYT?youtube:[])].filter(selector=>!exceptions.has(selector)).join(",");
    const selectors=new Set(lists.flatMap(list=>collectSelectors(list,"hide",host,genericEnabled)));
    for(const selector of exceptions)selectors.delete(selector);
    if(!selectors.size||typeof CSSStyleSheet!=="function")return;
    // Each selector has an independent CSS rule so a single invalid entry cannot
    // invalidate a full group. Constructable stylesheets also cover future DOM nodes.
    try {
      const sheet=new CSSStyleSheet();
      sheet.replaceSync([...selectors].map(selector=>selector+"{display:none!important}").join("\n"));
      document.adoptedStyleSheets=[...document.adoptedStyleSheets,sheet];
      subscriptionSheet=sheet;
    } catch { /* Explicit filtering remains available. */ }
  }
  function scan() {
    if(!allowed()) return;
    if(settings.cosmetic && explicitSelector) {
      const selector=explicitSelector;
      for (const [el,old] of hidden) {
        if (!el.isConnected || !el.matches(selector)) {restore(el,old);hidden.delete(el);}
      }
      for(const el of document.querySelectorAll(selector)) {
        if(!hidden.has(el)) hidden.set(el,{value:el.style.getPropertyValue("display"),priority:el.style.getPropertyPriority("display")});
        if(el.style.getPropertyValue("display")!=="none" || el.style.getPropertyPriority("display")!=="important") el.style.setProperty("display","none","important");
        if(!counted.has(el)){counted.add(el);report("cosmetic");}
      }
    }
    if(isYTTop && (settings.youtube || settings.youtubeMetadata || settings.youtubeSeek)) {
      const player=document.querySelector(".html5-video-player");
      const video=player?.querySelector("video.html5-main-video") || player?.querySelector("video");
      const active=!!player&&(player.classList.contains("ad-showing")||player.classList.contains("ad-interrupting"));
      if(active&&!adActive) {clicked=new WeakMap();seekCandidate=null;seeked.clear();report("youtubeDetected");}
      adActive=active;
      if(!active) {
        if(video?.currentSrc)lastNormalSource=video.currentSrc;
        seekCandidate=null;
        return;
      }
      let visibleSkip=false;
      for(const b of player.querySelectorAll(skipSelector)) {
        if(b.disabled||b.getAttribute("aria-disabled")==="true"||!b.getClientRects().length) continue;
        visibleSkip=true;
        const previous=clicked.get(b);
        if(!settings.youtube || (previous && (previous.attempts>=2 || Date.now()-previous.at<1500)))continue;
        clicked.set(b,{at:Date.now(),attempts:(previous?.attempts||0)+1});
        try {b.click();report("youtubeSkipped");} catch {}
        break;
      }
      // Optional, conservative fallback. Never change playbackRate or mute state.
      // Require a stable, different ad media source, visible ad UI and a seekable range.
      if(settings.youtubeSeek && !visibleSkip && player.classList.contains("ad-showing") && video) {
        const overlay=player.querySelector(".ytp-ad-player-overlay,.ytp-ad-text,.ytp-ad-duration-remaining");
        const src=video.currentSrc, duration=video.duration;
        if(!overlay?.getClientRects().length || !lastNormalSource || !src || src===lastNormalSource ||
           !Number.isFinite(duration)||duration<1||duration>180||video.readyState<2||seeked.has(src)||!video.seekable.length) {
          seekCandidate=null;
          return;
        }
        if(seekCandidate?.src!==src || seekCandidate.video!==video || seekCandidate.duration!==duration) {
          seekCandidate={src,video,duration,at:Date.now()};return;
        }
        if(Date.now()-seekCandidate.at<700)return;
        const range=video.seekable.length-1;
        const end=video.seekable.end(range);
        const target=Math.min(duration-0.12,end-0.05);
        if(!Number.isFinite(target)||target<video.seekable.start(range)||target<=video.currentTime+0.5)return;
        // Reconfirm the state immediately before mutating media.
        if(!player.classList.contains("ad-showing")||video.currentSrc!==src)return;
        seeked.add(src);
        try {video.currentTime=target;report("youtubeSeekAttempts");}catch{}
      } else seekCandidate=null;
    }
  }
  function schedule(){if(!timer)timer=setTimeout(()=>{timer=0;scan();},180);}
  function configure(s) {
    settings=s;
    if(observer)observer.disconnect();
    clearInterval(interval);clearTimeout(timer);timer=0;adActive=false;clicked=new WeakMap();seeked.clear();seekCandidate=null;lastNormalSource="";
    for(const [el,old] of hidden)restore(el,old);
    hidden.clear();
    configureCosmetic();
    if(!allowed()||(!settings.cosmetic&&!(isYTTop&&(settings.youtube||settings.youtubeMetadata||settings.youtubeSeek))))return;
    if(!explicitSelector&&!(isYTTop&&(settings.youtube||settings.youtubeMetadata||settings.youtubeSeek)))return;
    observer=new MutationObserver(schedule);
    observer.observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:["class","id","src","data-ad-client","data-ad-slot","disabled","aria-disabled"]});
    if(isYTTop&&(settings.youtube||settings.youtubeMetadata||settings.youtubeSeek))interval=setInterval(scan,700);
    schedule();
  }
  if(window.top!==window&&!topHost())chrome.runtime.sendMessage({type:"contentContext"}).then(r=>{resolvedTopHost=r?.topHost||"";if(settings)configure(settings);}).catch(()=>{});
  chrome.storage.local.get(["settings","filterPacks"]).then(({settings:s,filterPacks:p})=>{filterPacks=p||[];configure(s||{enabled:true,cosmetic:true,youtube:false,youtubeMetadata:false,youtubeSeek:false,allowlist:[]});}).catch(()=>{});
  chrome.storage.onChanged.addListener((changes,area)=>{if(area!=="local")return;if(changes.filterPacks)filterPacks=changes.filterPacks.newValue||[];if(changes.settings||changes.filterPacks){const next=changes.settings?.newValue||settings;if(next)configure(next);}});
})();
