import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {parseList,planPackRules,validatePack,normalizeListUrl,validateCollection} from '../extension/src/filter-packs.js';
import {validateTranslation} from '../extension/ui/i18n.js';
const base=JSON.parse(readFileSync(new URL('../extension/locales/en-US.json',import.meta.url)));
test('domain and ABP list import, dedup grouping and explicit allow mode',()=>{
 const raw='! sample\n0.0.0.0 ads.example.com\n||tracker.example.com^\n@@||allowed.example.com^\nexample.com##.ad-container\n||bad.example.com^$redirect=script\n';
 const {pack,skipped}=parseList(raw,'Sample','block');assert.equal(skipped,1);const rules=planPackRules([pack],{enabled:true,network:true});assert(rules.some(r=>r.action.type==='block'&&r.condition.requestDomains.includes('ads.example.com')));assert(rules.some(r=>r.action.type==='allow'));assert.deepEqual(pack.groups[0].cosmetic.hide['example.com'],['.ad-container']);assert.equal(planPackRules([pack],{enabled:false,network:true}).length,0);
 const allow=parseList('example.com\n0.0.0.0 other.example.com','Allow','allow').pack;assert(allow.groups[0].rules.every(r=>r.action.type==='allow'));
 assert.equal(normalizeListUrl('https://github.com/example/repo/blob/main/list.txt'),'https://raw.githubusercontent.com/example/repo/main/list.txt');assert.throws(()=>normalizeListUrl('http://example.com/list.txt'));
});
test('reject executable, unsafe and oversized filter pack rules',()=>{
 const group={name:'Test',enabled:true,rules:[{action:{type:'redirect',redirect:{url:'https://example.com'}},condition:{urlFilter:'example.com',resourceTypes:['script']}}]};assert.throws(()=>validatePack({schema:1,type:'xoxo-oliva-filter-pack',name:'Test',groups:[group]}));
 group.rules=[];group.cosmetic={hide:{'*':['div{color:red}']}};assert.throws(()=>validatePack({schema:1,type:'xoxo-oliva-filter-pack',name:'Test',groups:[group]}));
 assert.throws(()=>validateCollection(new Array(25).fill({groups:[]})));
});
test('all six translations cover every UI key and preserve placeholders',()=>{
 const folder=new URL('../extension/locales/',import.meta.url);const files=readdirSync(folder);assert.equal(files.length,6);
 for(const name of files){const value=JSON.parse(readFileSync(new URL(name,folder)));assert.equal(Object.keys(value.messages).length,Object.keys(base.messages).length,name);assert.doesNotThrow(()=>validateTranslation(value,base),name);}
 const custom=validateTranslation({schema:1,locale:'it-IT',name:'Italiano',messages:{settings:'Impostazioni'}},base);assert.equal(custom.messages.settings,'Impostazioni');assert.throws(()=>validateTranslation({schema:1,locale:'it',name:'Italiano',messages:{pack_counts:'No placeholders'}},base));
 for(const filename of ['popup.html','options.html','inspector.html']){const raw=readFileSync(new URL('../extension/ui/'+filename,import.meta.url),'utf8');for(const match of raw.matchAll(/data-i18n(?:-aria|-placeholder)?="([^"]+)"/g))assert(Object.hasOwn(base.messages,match[1]),match[1]);}
});
