import {STATIC_RULESETS,DEFAULTS,EMPTY_STATS,validateSettings,rulePlan,safeHost,ruleCategory,matchesDomain,YOUTUBE_METRICS,YOUTUBE_SCRIPT_ID,YOUTUBE_HOSTS,youtubePlan} from "./core.js";

import {validatePack,validateCollection,parseList,fetchList,planPackRules,summarizePacks,MAX_BYTES} from './filter-packs.js';
const chrome=globalThis.browser??globalThis.chrome;
let filterPacks=[];
let settings={...DEFAULTS}, stats={...EMPTY_STATS}, logs=[], queue=Promise.resolve();
let initialized=false, initPromise;
const dnr=chrome.declarativeNetRequest;
async function applyRules(s,packs=filterPacks) {
  const plan=rulePlan(s);
  // Dynamic rules belong exclusively to this extension.
  const current=await dnr.getDynamicRules();
  await dnr.updateDynamicRules({removeRuleIds:current.map(r=>r.id),addRules:[...plan.rules,...planPackRules(packs,s)]});
  await dnr.updateEnabledRulesets({enableRulesetIds:plan.staticIds,disableRulesetIds:STATIC_RULESETS.filter(x=>!plan.staticIds.includes(x))});
}
async function applyYouTube(s) {
  const script=await chrome.scripting.getRegisteredContentScripts({ids:[YOUTUBE_SCRIPT_ID]});
  const desired=youtubePlan(s);
  if (!desired) {
    if (script.length) await chrome.scripting.unregisterContentScripts({ids:[YOUTUBE_SCRIPT_ID]});
  } else if (script.length) {
    // Registration survives service-worker restarts. Update only on a real difference.
    const curr=script[0];
    if (JSON.stringify(curr.matches)!==JSON.stringify(desired.matches) ||
        JSON.stringify(curr.js)!==JSON.stringify(desired.js) ||
        curr.world!==desired.world || curr.runAt!==desired.runAt ||
        curr.allFrames===true || curr.persistAcrossSessions===false)
      await chrome.scripting.updateContentScripts([desired]);
  } else await chrome.scripting.registerContentScripts([desired]);
}
async function applySettings(s) {
  await applyRules(s);
  await applyYouTube(s);
}
async function initialize() {
  if (initialized) return;
  if (!initPromise) initPromise=(async()=>{
    const local=await chrome.storage.local.get(["settings","stats","filterPacks"]);
    if(Array.isArray(local.filterPacks))try{filterPacks=validateCollection(local.filterPacks);}catch{filterPacks=[];}
    settings=validateSettings({...DEFAULTS,...local.settings});
    stats={...EMPTY_STATS,...local.stats};
    const session=await chrome.storage.session.get("logs");
    logs=settings.inspector && Array.isArray(session.logs)?session.logs.slice(0,500):[];
    await applySettings(settings);
    await chrome.storage.local.set({settings,stats});
    initialized=true;
  })().catch(e=>{ initPromise=null; throw e; });
  return initPromise;
}
function enqueue(fn) {
  const task=queue.then(async()=>{await initialize();return fn();});
  queue=task.catch(e=>console.warn("[xoxo-oliva]",e.message));
  return task;
}
function logRequest(r,status,rule="") {
  if (!settings.inspector || r.tabId<0) return;
  const host=safeHost(r.url);
  if (!host) return;
  logs.unshift({at:Date.now(),tabId:r.tabId,host,type:r.type,status,rule});
  logs.length=Math.min(500,logs.length);
}
// Persist counters and the bounded session buffer together, with serialized updates.
async function persist() {
  await chrome.storage.local.set({stats});
  if (settings.inspector) await chrome.storage.session.set({logs});
}
chrome.runtime.onInstalled.addListener(()=>{void enqueue(()=>{});});
chrome.runtime.onStartup.addListener(()=>{void enqueue(()=>{});});
let feedbackAvailable=false;
try{if(dnr.onRuleMatchedDebug){dnr.onRuleMatchedDebug.addListener(info=>{
  const category=ruleCategory(info.rule);
  if (!category) return;
  void enqueue(async()=>{
    stats[category]++;
    logRequest(info.request,"DNR block",info.rule.rulesetId+":"+info.rule.ruleId);
    await persist();
  });
});feedbackAvailable=true;}}catch{}
// Observation only: no blocking webRequest handler and no payload or header collection.
for (const [event,status] of [[chrome.webRequest.onCompleted,"completed"],[chrome.webRequest.onErrorOccurred,"failed"]]) {
  event.addListener(r=>{
    if(r.tabId<0 || (initialized && !settings.inspector)) return;
    void enqueue(async()=>{
      if (!settings.inspector) return;
      logRequest(r,status);
      await chrome.storage.session.set({logs});
    });
  },{urls:["http://*/*","https://*/*"]});
}
function isExtensionPage(sender) {return sender.url?.startsWith(chrome.runtime.getURL("ui/")) && sender.id===chrome.runtime.id;}
async function changeSettings(next) {
  const previous=settings;
  const validated=validateSettings(next);
  try {
    await applySettings(validated);
    await chrome.storage.local.set({settings:validated});
    settings=validated;
  } catch(e) {
    try {await applySettings(previous);} catch(rollback){console.error("Rule rollback failed",rollback);}
    throw e;
  }
  if (!settings.inspector) {logs=[];await chrome.storage.session.remove("logs");}
  return settings;
}
async function savePacks(next){
  validateCollection(next);
  try{await applyRules(settings,next);await chrome.storage.local.set({filterPacks:next});filterPacks=next;}
  catch(error){try{await applyRules(settings,filterPacks);}catch{}throw error;}
}
chrome.runtime.onMessage.addListener((message,sender,sendResponse)=>{
  if (!message || typeof message.type!=="string") return false;
  const ui=isExtensionPage(sender);
  if (!ui && !["contentStats","contentContext"].includes(message.type)) return false;
  enqueue(async()=>{
    switch(message.type) {
      case "state":return {settings,stats,feedback:feedbackAvailable,filterPacks:summarizePacks(filterPacks),activeRulesets:await dnr.getEnabledRulesets(),youtubeRegistered:(await chrome.scripting.getRegisteredContentScripts({ids:[YOUTUBE_SCRIPT_ID]})).length>0};
      case "save":return {settings:await changeSettings(message.settings)};
      case "filterImportFile":{
        if(typeof message.text!=="string"||message.text.length>MAX_BYTES)throw Error("Filter pack exceeds storage or rule limits.");
        const filename=typeof message.filename==="string"?message.filename.slice(0,100):"Imported list";
        let pack,skipped=0;
        if(message.text.trim().startsWith("{"))pack=validatePack(JSON.parse(message.text));
        else ({pack,skipped}=parseList(message.text,filename,message.mode));
        await savePacks([...filterPacks,{...pack,id:crypto.randomUUID()}]);
        return {filterPacks:summarizePacks(filterPacks),skipped};
      }
      case "filterImportUrl":{
        const result=await fetchList(message.url,message.mode);
        await savePacks([...filterPacks,{...result.pack,id:crypto.randomUUID(),url:result.url,mode:result.mode}]);
        return {filterPacks:summarizePacks(filterPacks),skipped:result.skipped};
      }
      case "filterToggle":{
        const index=filterPacks.findIndex(p=>p.id===message.id);
        if(index<0||!Number.isInteger(message.group)||!filterPacks[index].groups[message.group]||typeof message.enabled!=="boolean")throw Error("Invalid filter pack.");
        const next=structuredClone(filterPacks);next[index].groups[message.group].enabled=message.enabled;
        await savePacks(next);return {filterPacks:summarizePacks(filterPacks)};
      }
      case "filterRemove":{
        await savePacks(filterPacks.filter(p=>p.id!==message.id));return {filterPacks:summarizePacks(filterPacks)};
      }
      case "filterRefresh":{
        const index=filterPacks.findIndex(p=>p.id===message.id&&p.url);
        if(index<0)throw Error("Invalid filter pack.");
        const old=filterPacks[index],result=await fetchList(old.url,old.mode);
        for(const group of result.pack.groups){const previous=old.groups.find(g=>g.name===group.name);if(previous)group.enabled=previous.enabled;}
        const next=[...filterPacks];next[index]={...result.pack,id:old.id,url:result.url,mode:result.mode};await savePacks(next);
        return {filterPacks:summarizePacks(filterPacks),skipped:result.skipped};
      }
      case "toggleSite":{
        const host=safeHost(message.url);
        if (!host) throw Error("Not an HTTP(S) page.");
        const list=matchesDomain(host,settings.allowlist)?settings.allowlist.filter(d=>!matchesDomain(host,[d])):[...settings.allowlist,host];
        return {settings:await changeSettings({...settings,allowlist:list})};
      }
      case "logs":return {logs:settings.inspector?logs:[],enabled:settings.inspector};
      case "clearLogs":logs=[];await chrome.storage.session.remove("logs");return {};
      case "resetStats":stats={...EMPTY_STATS};await persist();return {};
      case "contentContext":return {topHost:sender.tab?safeHost(sender.tab.url):""};
      case "contentStats":{
        if(!sender.tab || !safeHost(sender.url) || !settings.enabled || matchesDomain(safeHost(sender.url),settings.allowlist) || matchesDomain(safeHost(sender.tab.url),settings.allowlist)) return {};
        for(const k of ["cosmetic","youtubeDetected","youtubeSkipped","youtubeSeekAttempts",...YOUTUBE_METRICS]) {
          if(k==="cosmetic" && !settings.cosmetic) continue;
          if(k.startsWith("youtube") && !YOUTUBE_HOSTS.includes(safeHost(sender.url))) continue;
          if(k.startsWith("youtube") && sender.frameId!==undefined && sender.frameId!==0) continue;
          if(k==="youtubeDetected" && !(settings.youtube || settings.youtubeSeek || settings.youtubeMetadata)) continue;
          if(k==="youtubeSkipped" && !settings.youtube) continue;
          if(k==="youtubeSeekAttempts" && !settings.youtubeSeek) continue;
          if(YOUTUBE_METRICS.includes(k) && !settings.youtubeMetadata) continue;
          const n=message.counts?.[k];
          if(Number.isSafeInteger(n)&&n>0&&n<=1000) {
            stats[k]+=n;
            if(k.startsWith("youtube")) logRequest({url:sender.url,tabId:sender.tab.id??-1,type:"player"},"YouTube diagnostic",k+": "+n);
          }
        }
        await persist();return {};
      }
      default:throw Error("Unknown message.");
    }
  }).then(data=>sendResponse({ok:true,...data}),e=>sendResponse({ok:false,error:e.message}));
  return true;
});
