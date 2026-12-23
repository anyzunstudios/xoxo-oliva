import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
const code=readFileSync(new URL("../extension/src/content.js",import.meta.url),"utf8");
async function setup(overrides={}) {
  let now=1000,seq=0,ad=false,showSkip=false,clicks=0,visibleAd=true;
  const settings={enabled:true,cosmetic:false,youtube:true,youtubeMetadata:true,youtubeSeek:false,allowlist:[],...overrides};
  const timers=new Map(), intervals=new Map(), handlers={},messages=[];
  const video={currentSrc:"https://media.test/main",currentTime:3,duration:20,readyState:4,seekable:{length:1,start:()=>0,end:()=>20}};
  const button={disabled:false,getAttribute:()=>null,getClientRects:()=>[1],click:()=>clicks++};
  const player={
    classList:{contains:k=>ad&&k==="ad-showing"},
    querySelector(s){return s.startsWith("video")?video:visibleAd?{getClientRects:()=>[1]}:null;},
    querySelectorAll:()=>showSkip?[button]:[]
  };
  const ctx=vm.createContext({
    location:{hostname:"www.youtube.com",origin:"https://www.youtube.com",ancestorOrigins:[]},
    URL,Date:class extends Date{static now(){return now;}},
    document:{querySelector:()=>player,querySelectorAll:()=>[]},
    MutationObserver:class{observe(){}disconnect(){}},
    setTimeout(cb){const id=++seq;timers.set(id,cb);return id;},clearTimeout:id=>timers.delete(id),
    setInterval(cb){const id=++seq;intervals.set(id,cb);return id;},clearInterval:id=>intervals.delete(id),
    addEventListener:(name,cb)=>handlers[name]=cb,
    chrome:{storage:{local:{get:async()=>({settings})},onChanged:{addListener:cb=>handlers.change=cb}},runtime:{sendMessage:async msg=>{messages.push(JSON.parse(JSON.stringify(msg)));}}}
  });
  vm.runInContext("globalThis.window=globalThis;globalThis.top=window;",ctx);
  vm.runInContext(code,ctx);
  await new Promise(resolve=>setImmediate(resolve));
  return {
    ctx,messages,video,button,
    get clicks(){return clicks;},
    setAd(val,skip=false){ad=val;showSkip=skip;},
    setVisible(val){visibleAd=val;},
    tick(ms=0){now+=ms;for(const cb of intervals.values())cb();},
    flush(){for(const [id,cb] of [...timers]){timers.delete(id);cb();}},
    send(data,origin="https://www.youtube.com"){ctx.payload=data;ctx.origin=origin;ctx.deliver=handlers.message;vm.runInContext("deliver({source:window,origin,data:payload})",ctx);},
    change(newSettings){handlers.change({settings:{newValue:{...settings,...newSettings}}},"local");}
  };
}
const total=(s,k)=>s.messages.reduce((n,m)=>n+(m.counts[k]||0),0);
test("auto-skip waits for ad state and bounds retries per visible control",async()=>{
  const s=await setup();
  s.setAd(false,true);s.tick();assert.equal(s.clicks,0);
  s.setAd(true,true);s.tick();assert.equal(s.clicks,1);
  s.tick(700);assert.equal(s.clicks,1);
  s.tick(900);assert.equal(s.clicks,2);
  s.tick(2000);assert.equal(s.clicks,2);
  s.flush();assert.equal(total(s,"youtubeDetected"),1);assert.equal(total(s,"youtubeSkipped"),2);
});
test("seek is opt-in and requires a distinct stable ad source, visible UI and a seekable range",async()=>{
  const off=await setup();off.tick();off.setAd(true);off.video.currentSrc="https://media.test/ad";
  off.tick();off.tick(900);assert.equal(off.video.currentTime,3);
  const on=await setup({youtubeSeek:true});
  on.tick();on.setAd(true);on.tick();on.tick(900);assert.equal(on.video.currentTime,3);
  on.video.currentSrc="https://media.test/ad";on.tick();assert.equal(on.video.currentTime,3);
  on.setVisible(false);on.tick(800);assert.equal(on.video.currentTime,3);
  on.setVisible(true);on.tick();on.tick(800);assert(on.video.currentTime>19);
  on.video.currentTime=2;on.tick(800);assert.equal(on.video.currentTime,2);
  on.flush();assert.equal(total(on,"youtubeSeekAttempts"),1);
});
test("numeric diagnostic bridge rejects unrelated origins, unknown metrics and oversized values",async()=>{
  const s=await setup();
  s.send({channel:"AEND_YOUTUBE_V2",kind:"fetch",count:3});
  s.send({channel:"AEND_YOUTUBE_V2",kind:"fetch",count:3},"https://other.test");
  s.send({channel:"AEND_YOUTUBE_V2",kind:"__proto__",count:3});
  s.send({channel:"AEND_YOUTUBE_V2",kind:"fetch",count:10000});
  s.flush();assert.equal(total(s,"youtubeFetch"),3);
  s.change({youtubeMetadata:false});
  s.send({channel:"AEND_YOUTUBE_V2",kind:"fetch",count:2});s.flush();
  assert.equal(total(s,"youtubeFetch"),3);
});
