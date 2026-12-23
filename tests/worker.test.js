import test from "node:test";
import assert from "node:assert/strict";
const event=()=>({listeners:[],addListener(fn){this.listeners.push(fn);},fire(...args){for(const f of this.listeners)f(...args);}});
function store(){return {data:{},async get(keys){return Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(k=>[k,this.data[k]]));},async set(p){Object.assign(this.data,structuredClone(p));},async remove(k){delete this.data[k];}};}
let enabled=[],dynamic=[],registered=[];
const local=store(),session=store(),debug=event(),completed=event(),failed=event(),messages=event();
globalThis.chrome={
 storage:{local,session},
 scripting:{async getRegisteredContentScripts({ids}){return registered.filter(r=>ids.includes(r.id));},async registerContentScripts(r){registered=structuredClone(r);},async updateContentScripts(r){registered=structuredClone(r);},async unregisterContentScripts({ids}){registered=registered.filter(r=>!ids.includes(r.id));}},
 declarativeNetRequest:{onRuleMatchedDebug:debug,async getDynamicRules(){return dynamic;},async updateDynamicRules({removeRuleIds,addRules}){dynamic=dynamic.filter(r=>!removeRuleIds.includes(r.id)).concat(addRules);},async updateEnabledRulesets({enableRulesetIds,disableRulesetIds}){enabled=[...new Set(enabled.filter(x=>!disableRulesetIds.includes(x)).concat(enableRulesetIds))];},async getEnabledRulesets(){return enabled;}},
 runtime:{id:"test",getURL:p=>"chrome-extension://test/"+p,onInstalled:event(),onStartup:event(),onMessage:messages},
 webRequest:{onCompleted:completed,onErrorOccurred:failed}
};
await import("../extension/src/worker.js");
const ui={id:"test",url:"chrome-extension://test/ui/options.html"};
function msg(type,extra={},sender=ui){return new Promise(resolve=>{const keep=messages.listeners[0]({type,...extra},sender,resolve);if(!keep)resolve(null);});}
test("worker settings, rules, counters, diagnostic privacy and reset",async()=>{
 const initial=await msg("state");assert(initial.ok);assert.deepEqual(enabled,["ads","easylist","advanced","trackers","easyprivacy"]);assert(initial.youtubeRegistered);
 assert.equal(await msg("save",{settings:initial.settings},{id:"test",url:"https://site.test"}),null);
 const save=await msg("save",{settings:{...initial.settings,inspector:true,youtube:true,customDomains:["ads.test"],allowlist:["allowed.test"]}});
 assert(save.ok);assert.deepEqual(dynamic.map(r=>r.id),[10001,10002,11000]);assert.equal(registered[0].world,"MAIN");
 const r={url:"https://ads.test/secret?token=123",tabId:1,type:"script"};
 debug.fire({rule:{rulesetId:"_dynamic",ruleId:11000},request:r});
 debug.fire({rule:{rulesetId:"_dynamic",ruleId:10001},request:r});
 failed.fire(r);
 completed.fire({...r,url:"https://site.test/video"});
 const logs=await msg("logs");assert.equal(logs.logs.length,3);assert(!JSON.stringify(logs).includes("secret"));assert(!JSON.stringify(logs).includes("token"));
 await msg("contentStats",{counts:{cosmetic:2,youtubeDetected:1,youtubeSkipped:1,youtubeFetch:4,youtubeHookReady:1}},{id:"test",url:"https://www.youtube.com/watch",tab:{id:1,url:"https://www.youtube.com/watch"}});
 await msg("contentStats",{counts:{cosmetic:100}},{id:"test",url:"https://allowed.test/",tab:{id:1,url:"https://allowed.test/"}});
 const state=await msg("state");assert.equal(state.stats.custom,1);assert.equal(state.stats.cosmetic,2);assert.equal(state.stats.youtubeSkipped,1);assert.equal(state.stats.youtubeFetch,4);
 assert((await msg("logs")).logs.some(x=>x.status==="YouTube diagnostic"&&x.rule==="youtubeFetch: 4"));
 await msg("contentStats",{counts:{youtubeFetch:100}},{id:"test",frameId:1,url:"https://www.youtube.com/watch",tab:{id:1,url:"https://www.youtube.com/watch"}});
 await msg("contentStats",{counts:{youtubeFetch:100}},{id:"test",url:"https://evil.test/",tab:{id:1,url:"https://evil.test/"}});
 assert.equal((await msg("state")).stats.youtubeFetch,4);
 await msg("save",{settings:{...state.settings,allowlist:["www.youtube.com"]}});
 assert(!registered[0].matches.includes("https://www.youtube.com/*"));
 await msg("save",{settings:{...state.settings,youtubeMetadata:false}});
 assert.deepEqual(registered,[]);
 await msg("contentStats",{counts:{youtubeFetch:5}},{id:"test",url:"https://www.youtube.com/watch",tab:{id:1,url:"https://www.youtube.com/watch"}});
 assert.equal((await msg("state")).stats.youtubeFetch,4);
 await msg("clearLogs");assert.deepEqual((await msg("logs")).logs,[]);
 completed.fire(r);await msg("logs");
 await msg("save",{settings:{...state.settings,inspector:false,enabled:false}});
 assert.deepEqual(enabled,[]);assert.deepEqual(dynamic,[]);assert.deepEqual(registered,[]);assert.deepEqual((await msg("logs")).logs,[]);assert.equal(session.data.logs,undefined);
 await msg("resetStats");assert.equal((await msg("state")).stats.custom,0);
});
