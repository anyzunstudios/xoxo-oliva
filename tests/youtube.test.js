import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
const code=readFileSync(new URL("../extension/src/youtube-main.js",import.meta.url),"utf8");
const nativeBody=JSON.stringify({
  playabilityStatus:{status:"OK"},videoDetails:{videoId:"fixture",title:"Test"},
  streamingData:{adaptiveFormats:[{url:"https://media.test/video",itag:137}]},
  playerAds:[{ad:"example"}],adPlacements:[{ad:"example"}],adSlots:[{ad:"example"}]
});
const endpoint="https://www.youtube.com/youtubei/v1/player?key=fixture";
const unrelated="https://www.youtube.com/youtubei/v1/browse";
function env(existing) {
  const events=[];
  class XHR {
    constructor(url, type="", body=nativeBody, status=200, ready=4){
      this.responseURL=url;this.responseType=type;this.readyState=ready;this.status=status;this.raw=body;
      this.decoded=type==="json"?JSON.parse(body):null;
    }
    get responseText(){if(this.responseType!==""&&this.responseType!=="text")throw Error("InvalidStateError");return this.raw;}
    get response(){if(this.responseType==="json")return this.decoded;if(this.responseType==="arraybuffer")return new ArrayBuffer(4);return this.raw;}
  }
  const context=vm.createContext({URL,XMLHttpRequest:XHR,location:new URL("https://www.youtube.com/watch?v=fixture"),
    fetch:input=>Promise.resolve(new Response(nativeBody,{status:200,headers:{"X-Test":"present"}})),
    postMessage:(msg,origin)=>events.push({msg,origin}),existing});
  vm.runInContext("globalThis.window=globalThis;if(existing)window.ytInitialPlayerResponse=existing;",context);
  vm.runInContext(code,context);
  return {events,context,run:source=>vm.runInContext(source,context)};
}
const copy=o=>JSON.parse(JSON.stringify(o));
function assertClean(value) {
  assert.equal(value.videoDetails.videoId,"fixture");
  assert.equal(value.streamingData.adaptiveFormats[0].itag,137);
  assert.equal(value.playabilityStatus.status,"OK");
  for(const key of ["playerAds","adPlacements","adSlots"])assert(!Object.hasOwn(value,key));
}
test("initial response assignment and already-present response preserve regular player fields",()=>{
  const a=env();
  a.run(`window.ytInitialPlayerResponse=${nativeBody}`);
  assertClean(a.run("window.ytInitialPlayerResponse"));
  assert(a.events.some(e=>e.msg.kind==="initial"&&e.msg.count===3));
  assertClean(env(JSON.parse(nativeBody)).run("window.ytInitialPlayerResponse"));
});
test("JSON.parse filters only recognizable player responses, respects revivers and parser errors",()=>{
  const a=env();
  const result=a.run(`JSON.parse(${JSON.stringify(nativeBody)})`);
  assertClean(result);
  assert.deepEqual(copy(a.run('JSON.parse("{\\"adPlacements\\":[1]}")')),{adPlacements:[1]});
  assert(a.run(`JSON.parse(${JSON.stringify(nativeBody)},(k,v)=>v)`).adSlots);
  assert.throws(()=>a.run('JSON.parse("invalid")'));
  assert(a.events.some(e=>e.msg.kind==="parse"&&e.msg.count===3));
});
test("fetch json, text and clone preserve native response and filter player endpoint only",async()=>{
  const a=env(),response=await a.run(`fetch(${JSON.stringify(endpoint)})`);
  assert(response instanceof Response);assert.equal(response.status,200);assert.equal(response.headers.get("X-Test"),"present");
  const clone=response.clone();
  assertClean(await response.json());assert(response.bodyUsed);
  assertClean(JSON.parse(await clone.text()));
  await assert.rejects(response.json());
  const other=await a.run(`fetch(${JSON.stringify(unrelated)})`);
  assert((await other.json()).adSlots);
  const lookalike=await a.run('fetch("https://youtube.com.evil.test/youtubei/v1/player")');
  assert((await lookalike.json()).adSlots);
  assert.equal(a.events.filter(e=>e.msg.kind==="fetch").length,2);
});
test("XHR text and JSON access, cache, non-player preservation and native getter errors",()=>{
  const a=env();
  const x=a.run(`new XMLHttpRequest(${JSON.stringify(endpoint)})`);
  assertClean(JSON.parse(x.responseText));assertClean(JSON.parse(x.response));
  assert.equal(a.events.filter(e=>e.msg.kind==="xhr").length,1);
  const j=a.run(`new XMLHttpRequest(${JSON.stringify(endpoint)},"json")`);
  assertClean(j.response);assert.throws(()=>j.responseText,/InvalidStateError/);
  const other=a.run(`new XMLHttpRequest(${JSON.stringify(unrelated)})`);
  assert(JSON.parse(other.responseText).adSlots);
  const unfinished=a.run(`new XMLHttpRequest(${JSON.stringify(endpoint)},"",${JSON.stringify(nativeBody)},200,3)`);
  assert(JSON.parse(unfinished.responseText).adSlots);
  const error=a.run(`new XMLHttpRequest(${JSON.stringify(endpoint)},"",${JSON.stringify(nativeBody)},500)`);
  assert(JSON.parse(error.responseText).adSlots);
  assert.equal(a.run(`new XMLHttpRequest(${JSON.stringify(endpoint)},"arraybuffer")`).response.byteLength,4);
});
test("hook idempotence and diagnostics contain only fixed metric identifiers and counts",()=>{
  const a=env();
  const before=a.run("JSON.parse");vm.runInContext(code,a.context);
  assert.equal(a.run("JSON.parse"),before);
  a.run(`window.ytInitialPlayerResponse=${nativeBody}`);
  assert.equal(a.events.filter(e=>e.msg.kind==="ready").length,1);
  for(const e of a.events) {
    assert.equal(e.origin,"https://www.youtube.com");
    assert.equal(e.msg.channel,"AEND_YOUTUBE_V2");
    assert.deepEqual(Object.keys(e.msg).sort(),["channel","count","kind"]);
    assert(Number.isSafeInteger(e.msg.count));
  }
});

test("known player envelopes are handled, unrelated nested objects remain unchanged",()=>{
  const a=env();
  const raw=JSON.stringify({playerResponse:JSON.parse(nativeBody),other:JSON.parse(nativeBody)});
  const parsed=a.run(`JSON.parse(${JSON.stringify(raw)})`);
  assertClean(parsed.playerResponse);assert(parsed.other.adSlots);
  const wrapped=JSON.stringify({player_response:nativeBody});
  const result=a.run(`JSON.parse(${JSON.stringify(wrapped)})`);
  assertClean(JSON.parse(result.player_response));
});

test("legacy bootstrap supports late config and args assignments and reel player responses",async()=>{
 const a=env();
 a.run(`window.ytplayer={};window.ytplayer.config={};window.ytplayer.config.args={};window.ytplayer.config.args.player_response=${JSON.stringify(nativeBody)}`);
 assertClean(JSON.parse(a.run("window.ytplayer.config.args.player_response")));
 const response=await a.run('fetch("https://www.youtube.com/youtubei/v1/reel/reel_item_watch")');
 assertClean(await response.json());
 const parsed=a.run(`JSON.parse(${JSON.stringify(JSON.stringify({args:{player_response:nativeBody}}))})`);
 assertClean(JSON.parse(parsed.args.player_response));
});
