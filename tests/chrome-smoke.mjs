import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url));
const profile=await mkdtemp(path.join(tmpdir(),'xoxo-oliva-chrome-'));
const chromeBinary=process.env.CHROME_BINARY||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'google-chrome');
const server=createServer((req,res)=>{if(req.url==='/probe.js'){res.writeHead(200,{'Content-Type':'text/javascript'});res.end('window.probe=true');return;}res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Fixture</title><ins class="adsbygoogle" style="min-height:20px">explicit</ins><div id="ad-banner-1">subscription</div><div id="extra-ad">Imported only</div><article id="regular">content</article><script src="/probe.js"></script>');});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}/`;
const chrome=spawn(chromeBinary,['--headless=new','--remote-debugging-pipe','--enable-unsafe-extension-debugging','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--autoplay-policy=no-user-gesture-required','about:blank'],{stdio:['ignore','ignore','pipe','pipe','pipe']});
let buffer='',id=0;const pending=new Map(),events=[];let stderr=''; chrome.stderr.on('data',d=>{stderr+=d.toString();});
chrome.stdio[4].on('data',part=>{buffer+=part.toString();let i;while((i=buffer.indexOf('\0'))>=0){const raw=buffer.slice(0,i);buffer=buffer.slice(i+1);if(!raw)continue;const reply=JSON.parse(raw);if(reply.id){const p=pending.get(reply.id);if(!p)continue;clearTimeout(p.timer);pending.delete(reply.id);reply.error?p.reject(Error(JSON.stringify(reply.error))):p.resolve(reply.result);}else events.push(reply);}});
function call(method,params={},sessionId){const seq=++id;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error(`Timeout ${method}\n${stderr.slice(-2000)}`)),20000);pending.set(seq,{resolve,reject,timer});chrome.stdio[3].write(JSON.stringify({id:seq,method,params,...(sessionId?{sessionId}:{})})+'\0');});}
async function tab(url){const {targetId}=await call('Target.createTarget',{url});const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});await call('Runtime.enable',{},sessionId);return sessionId;}
async function evaluate(s,expression){const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},s);if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
try {
 console.log('Chrome',await call('Browser.getVersion'));
 const {id:ext}=await call('Extensions.loadUnpacked',{path:path.join(root,'extension')});console.log('EXTENSION',ext);
 const ui=await tab(`chrome-extension://${ext}/ui/options.html`);await delay(2000);
 const state=()=>evaluate(ui,`chrome.runtime.sendMessage({type:'state'})`);
 const save=async settings=>{const r=await evaluate(ui,`chrome.runtime.sendMessage({type:'save',settings:${JSON.stringify(settings)}})`);assert(r.ok,r.error);};
 let initial=await state();console.log('INITIAL',initial);assert(initial.ok);assert(initial.youtubeRegistered);assert(initial.activeRulesets.includes('easylist'));assert(initial.activeRulesets.includes('easyprivacy'));
 const match=(url,type='script',initiator='https://publisher.example')=>evaluate(ui,`chrome.declarativeNetRequest.testMatchOutcome(${JSON.stringify({url,type,initiator})})`);
 const ad=await match('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js');
 console.log('AD MATCH',ad);assert(ad.matchedRules.length);
 const videoAd=await match('https://www.youtube.com/youtubei/v1/player/ad_break','xmlhttprequest','https://www.youtube.com');
 console.log('VIDEO AD MATCH',videoAd);assert(videoAd.matchedRules.some(r=>r.rulesetId==='easylist')); 
 const video=await match('https://rr1---sn-example.googlevideo.com/videoplayback?id=sample','media','https://www.youtube.com');
 console.log('NORMAL VIDEO',video);assert.equal(video.matchedRules.length,0);
 const fixture=await tab(url);await delay(1700);
 const displays=()=>evaluate(fixture,`({ad:getComputedStyle(document.querySelector('.adsbygoogle')).display,sub:getComputedStyle(document.querySelector('#ad-banner-1')).display,regular:getComputedStyle(document.querySelector('#regular')).display,extra:getComputedStyle(document.querySelector('#extra-ad')).display,probe:!!window.probe})`);
 let result=await displays();console.log('FIXTURE',result);assert.equal(result.ad,'none');assert.equal(result.sub,'none');assert.equal(result.regular,'block');assert(result.probe);assert.equal(result.extra,'block');
 const imported=await evaluate(ui,`chrome.runtime.sendMessage({type:"filterImportFile",filename:"test.txt",mode:"block",text:"||extra.example^\\n###extra-ad"})`);
 assert(imported.ok,imported.error);await delay(400);assert.equal((await displays()).extra,'none');
 const extraMatch=await match('https://extra.example/script.js');assert(extraMatch.matchedRules.some(r=>r.ruleId===20000));
 const removed=await evaluate(ui,`chrome.runtime.sendMessage({type:"filterRemove",id:${JSON.stringify(imported.filterPacks[0].id)}})`);assert(removed.ok);await delay(400);assert.equal((await displays()).extra,'block');console.log('IMPORT PASS');
 await save({...initial.settings,enabled:false});await delay(500);result=await displays();console.log('DISABLED',result);assert.equal(result.ad,'inline');assert.equal(result.sub,'block');
 await save({...initial.settings,customDomains:['127.0.0.1']});await call('Page.reload',{},fixture);await delay(1000);result=await displays();console.log('BLOCKED',result);assert(!result.probe);
 await save({...initial.settings,customDomains:['127.0.0.1'],allowlist:['127.0.0.1']});await call('Page.reload',{},fixture);await delay(1000);result=await displays();console.log('ALLOWLIST',result);assert(result.probe);assert.equal(result.ad,'inline');
 await save(initial.settings);
 if(process.env.LOCAL_FILTER_PACK){
  const raw=await readFile(process.env.LOCAL_FILTER_PACK,'utf8');const imported=await evaluate(ui,`chrome.runtime.sendMessage({type:"filterImportFile",filename:"local.json",mode:"block",text:${JSON.stringify(raw)}})`);assert(imported.ok,imported.error);console.log('PRIVATE PACK PASS',imported.filterPacks.map(p=>p.groups.map(g=>g.count)));
  const id=imported.filterPacks[0].id;const toggled=await evaluate(ui,`chrome.runtime.sendMessage({type:"filterToggle",id:${JSON.stringify(id)},group:1,enabled:true})`);assert(toggled.ok,toggled.error);console.log('OPTIONAL GROUP PASS');await evaluate(ui,`chrome.runtime.sendMessage({type:"filterRemove",id:${JSON.stringify(id)}})`);
 }
 if(process.env.TEST_REMOTE_LIST){const remote=await evaluate(ui,`chrome.runtime.sendMessage({type:"filterImportUrl",url:${JSON.stringify(process.env.TEST_REMOTE_LIST)},mode:"block"})`);assert(remote.ok,remote.error);console.log('REMOTE IMPORT PASS',remote.filterPacks[0].groups[0].count);}
 await evaluate(ui,`(()=>{const el=document.querySelector('#locale');el.value='ja';el.dispatchEvent(new Event('change'));return true;})()`);await delay(400);assert.equal(await evaluate(ui,`document.querySelector('#save').textContent`),'設定を保存');console.log('JAPANESE UI PASS');
 await evaluate(ui,`(async()=>{const i=await import(chrome.runtime.getURL('ui/i18n.js'));await i.importTranslation(JSON.stringify({schema:1,locale:'it-IT',name:'Italiano',messages:{save:'Salva impostazioni'}}));return document.querySelector('#save').textContent;})()`);assert.equal(await evaluate(ui,`document.querySelector('#save').textContent`),'Salva impostazioni');console.log('CUSTOM LANGUAGE PASS');
 console.log('FINAL STATE',await state());console.log('PASS');
} finally {try{await call('Browser.close');}catch{};chrome.kill();server.closeAllConnections();server.close();await delay(400);await rm(profile,{recursive:true,force:true}).catch(()=>{});console.log('CHROME ERRORS',stderr.split('\n').filter(l=>/rule|extension/i.test(l)).slice(-20).join('\n'));}
