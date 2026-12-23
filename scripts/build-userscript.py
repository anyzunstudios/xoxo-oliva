"""Produce the standalone userscript from the shared JavaScript engine."""
from pathlib import Path
root = Path(__file__).resolve().parents[1]
header = """// ==UserScript==
// @name         xoxo-oliva YouTube Experimental
// @namespace    https://www.aend-tech.com/
// @version      0.3.5-alpha
// @description  Experimental early player metadata filtering and skip control fallback.
// @match        https://www.youtube.com/*
// @match        https://m.youtube.com/*
// @match        https://youtube.com/*
// @run-at       document-start
// @sandbox      raw
// @grant        none
// @noframes
// ==/UserScript==
"""
tail = """
(() => {
  "use strict";
  // Independent diagnostics, no extension API or storage.
  const metrics = new Set(["initial","parse","fetch","xhr","ready","hook","error"]);
  window.addEventListener("message",e=>{
    if(e.source!==window || e.origin!==location.origin || e.data?.channel!=="AEND_YOUTUBE_V2")return;
    if(metrics.has(e.data.kind)&&Number.isSafeInteger(e.data.count)&&e.data.count>0&&e.data.count<=100)
      console.debug("[xoxo-oliva YouTube]",e.data.kind,e.data.count);
  });
  const selector=".ytp-ad-skip-button,.ytp-ad-skip-button-modern,.ytp-skip-ad-button,button.ytp-ad-skip-button-slot,.ytp-ad-skip-button-container button";
  let active=false, clicked=new WeakMap(), pending=0;
  function scan(){
    const player=document.querySelector(".html5-video-player");
    const ad=!!player&&(player.classList.contains("ad-showing")||player.classList.contains("ad-interrupting"));
    if(ad&&!active){clicked=new WeakMap();console.debug("[xoxo-oliva YouTube] ad state detected");}
    active=ad;
    if(!ad)return;
    for(const b of player.querySelectorAll(selector)){
      if(b.disabled||b.getAttribute("aria-disabled")==="true"||!b.getClientRects().length)continue;
      const prev=clicked.get(b);
      if(prev&&(prev.attempts>=2||Date.now()-prev.at<1500))continue;
      clicked.set(b,{at:Date.now(),attempts:(prev?.attempts||0)+1});
      try{b.click();console.debug("[xoxo-oliva YouTube] skip attempt");}catch{}
      break;
    }
  }
  new MutationObserver(()=>{if(!pending)pending=setTimeout(()=>{pending=0;scan();},180);})
    .observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:["class","disabled","aria-disabled"]});
  setInterval(scan,700);
})();
"""
out=root/"tampermonkey/xoxo-oliva_YouTube_v0.3.5-alpha.user.js"
out.parent.mkdir(parents=True,exist_ok=True)
out.write_text(header+(root/"extension/src/youtube-main.js").read_text()+tail)
