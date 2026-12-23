import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DEFAULTS,normalizeDomain,normalizeList,validateSettings,matchesDomain,rulePlan,ruleCategory,safeHost,youtubePlan} from "../extension/src/core.js";
test("strict domain input and deduplication",()=>{
  assert.equal(normalizeDomain(" EXAMPLE.COM. "),"example.com");
  for(const s of ["https://example.com","*.example.com","example.com/path","a..com","-a.com","a.com:80"])assert.throws(()=>normalizeDomain(s));
  assert.deepEqual(normalizeList(["A.COM","a.com","b.com"]),["a.com","b.com"]);
});
test("domain match respects label boundaries",()=>{
  assert(matchesDomain("a.example.com",["example.com"]));assert(!matchesDomain("evil-example.com",["example.com"]));
  assert.equal(safeHost("https://example.com/private?token=redacted"),"example.com");
});
test("master switch and independent trackers",()=>{
  assert.deepEqual(rulePlan({...DEFAULTS,enabled:false,customDomains:["a.com"]}),{staticIds:[],rules:[]});
  assert.deepEqual(rulePlan({...DEFAULTS,network:false}).staticIds,["trackers","easyprivacy"]);
});
test("custom and exception rules have separate priorities and IDs",()=>{
  const p=rulePlan(validateSettings({...DEFAULTS,allowlist:["example.com"],customDomains:["ads.example.com"]}));
  assert.deepEqual(p.rules.map(x=>x.id),[10001,10002,11000]);
  assert.equal(p.rules[0].action.type,"allowAllRequests");
  assert(p.rules[1].priority>p.rules[2].priority);
  assert(!p.rules[2].condition.resourceTypes.includes("main_frame"));
  assert.equal(ruleCategory({rulesetId:"_dynamic",ruleId:11000}),"custom");
  assert.equal(ruleCategory({rulesetId:"_dynamic",ruleId:10001}),null);
});
test("manifest and packaged rules",()=>{
  const base=new URL("../extension/",import.meta.url);
  const manifest=JSON.parse(readFileSync(new URL("manifest.json",base)));
  assert.equal(manifest.manifest_version,3);
  assert.equal(manifest.version_name,"0.3.5-alpha");
  assert.equal(manifest.name,"xoxo-oliva");
  let total=0;
  for(const resource of manifest.declarative_net_request.rule_resources){
    const rules=JSON.parse(readFileSync(new URL(resource.path,base)));
    assert.equal(new Set(rules.map(x=>x.id)).size,rules.length);
    total+=rules.length;
    for(const r of rules){
      assert(["block","allow","allowAllRequests"].includes(r.action.type));
      if(r.action.type==="block") {assert(!r.condition.resourceTypes.includes("main_frame"));assert(ruleCategory({rulesetId:resource.id,ruleId:r.id}));}
      else assert.equal(ruleCategory({rulesetId:resource.id,ruleId:r.id}),null);
    }
  }
  assert(total<30000);
});

test("YouTube early registration follows master, metadata switch and site exceptions",()=>{
  const plan=youtubePlan(DEFAULTS);
  assert.equal(plan.world,"MAIN");assert.equal(plan.runAt,"document_start");assert.equal(plan.allFrames,false);
  assert.equal(plan.matches.length,3);assert.equal(youtubePlan({...DEFAULTS,enabled:false}),null);
  assert.equal(youtubePlan({...DEFAULTS,youtubeMetadata:false}),null);
  assert.equal(youtubePlan({...DEFAULTS,allowlist:["youtube.com"]}),null);
  assert(!youtubePlan({...DEFAULTS,allowlist:["www.youtube.com","127.0.0.1"]}).matches.includes("https://www.youtube.com/*"));
  assert(youtubePlan({...DEFAULTS,allowlist:["127.0.0.1"]}).matches.includes("https://www.youtube.com/*"));
});

test("advanced rules are included with network protection",()=>{
 assert(rulePlan(DEFAULTS).staticIds.includes("advanced"));
 assert(!rulePlan({...DEFAULTS,network:false}).staticIds.includes("advanced"));
});
