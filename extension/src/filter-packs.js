import {normalizeDomain,RESOURCE_TYPES} from './core.js';

export const MAX_RULES=4500, MAX_BYTES=8_000_000;
const types=new Set([...RESOURCE_TYPES,'main_frame']);
const typeAliases={subdocument:'sub_frame',document:'main_frame',script:'script',image:'image',media:'media',stylesheet:'stylesheet',font:'font',object:'object',xmlhttprequest:'xmlhttprequest',ping:'ping',websocket:'websocket',other:'other'};
const conditionKeys=new Set(['urlFilter','requestDomains','initiatorDomains','excludedInitiatorDomains','resourceTypes','domainType','isUrlFilterCaseSensitive']);
const emptyCosmetic=()=>({hide:{},exceptions:{},genericOff:[],allOff:[]});
function fail(){throw Error('Invalid filter pack.');}
function plainObject(value){return value&&typeof value==='object'&&!Array.isArray(value);}
function onlyKeys(value,keys){if(!plainObject(value)||Object.keys(value).some(key=>!keys.includes(key)))fail();}
function text(value,max=120){if(typeof value!=='string'||!value.trim()||value.length>max||/[\u0000-\u001f]/.test(value))fail();return value.trim();}
function domains(values,max=200){if(!Array.isArray(values)||values.length>max)fail();return [...new Set(values.map(normalizeDomain))];}
function selector(value){if(typeof value!=='string'||!value||value.length>1500||/[{}\r\n]/.test(value)||/^\s*@/.test(value)||/\/\*|\*\/|:(?:-abp-|has-text\(|matches-|contains\(|upward\(|xpath\(|style\()/i.test(value))fail();return value;}
function rulesCondition(value,action){
  onlyKeys(value,[...conditionKeys]);
  if(!Array.isArray(value.resourceTypes)||!value.resourceTypes.length||value.resourceTypes.some(type=>!types.has(type)))fail();
  const condition={resourceTypes:[...new Set(value.resourceTypes)]};
  if(action==='block'&&condition.resourceTypes.includes('main_frame'))fail();
  if(action==='allowAllRequests'&&condition.resourceTypes.some(type=>!['main_frame','sub_frame'].includes(type)))fail();
  for(const key of ['requestDomains','initiatorDomains','excludedInitiatorDomains'])if(key in value)condition[key]=domains(value[key],2000);
  if('urlFilter' in value){const pattern=text(value.urlFilter,1024);if(!/^[\x21-\x7e]+$/.test(pattern)||pattern.startsWith('||*')||pattern.includes('#'))fail();condition.urlFilter=pattern;}
  if(!condition.urlFilter&&!condition.requestDomains?.length&&!condition.initiatorDomains?.length)fail();
  if('domainType' in value){if(!['firstParty','thirdParty'].includes(value.domainType))fail();condition.domainType=value.domainType;}
  if('isUrlFilterCaseSensitive' in value){if(typeof value.isUrlFilterCaseSensitive!=='boolean')fail();condition.isUrlFilterCaseSensitive=value.isUrlFilterCaseSensitive;}
  return condition;
}
function rule(value){
  onlyKeys(value,['id','priority','action','condition']);onlyKeys(value.action,['type']);
  const type=value.action.type;if(!['block','allow','allowAllRequests'].includes(type))fail();
  return {priority:type==='block'?1:10,action:{type},condition:rulesCondition(value.condition,type)};
}
function cosmetic(value){
  if(value===undefined||value===null)return emptyCosmetic();
  onlyKeys(value,['hide','exceptions','genericOff','allOff']);const result=emptyCosmetic();
  for(const key of ['hide','exceptions']){
    const source=value[key]||{};if(!plainObject(source))fail();
    const target=Object.create(null);
    for(const [host,rows] of Object.entries(source)){
      const normalized=host==='*'?'*':normalizeDomain(host);if(!Array.isArray(rows))fail();
      target[normalized]=rows.map(row=>typeof row==='string'?selector(row):(Array.isArray(row)&&row.length===2?[selector(row[0]),domains(row[1],2000)]:fail()));
    }
    result[key]=target;
  }
  for(const key of ['genericOff','allOff'])result[key]=domains(value[key]||[],10000);
  return result;
}
export function validatePack(value){
  if(!plainObject(value)||value.schema!==1||value.type!=='xoxo-oliva-filter-pack'||!Array.isArray(value.groups)||!value.groups.length||value.groups.length>10)fail();
  const name=text(value.name),groups=value.groups.map(group=>{
    if(!plainObject(group)||typeof group.enabled!=='boolean'||!Array.isArray(group.rules)||group.rules.length>MAX_RULES)fail();
    return {name:text(group.name),enabled:group.enabled,rules:group.rules.map(rule),cosmetic:cosmetic(group.cosmetic)};
  });
  const pack={schema:1,type:'xoxo-oliva-filter-pack',name,groups};
  if(groups.reduce((sum,g)=>sum+g.rules.length,0)>MAX_RULES||JSON.stringify(pack).length>MAX_BYTES)throw Error('Filter pack exceeds storage or rule limits.');
  return pack;
}
export function validateCollection(packs){
  if(!Array.isArray(packs)||packs.length>24)throw Error('Maximum 24 filter packs.');
  const count=packs.reduce((sum,p)=>sum+p.groups.reduce((n,g)=>n+g.rules.length,0),0);
  if(count>MAX_RULES||new TextEncoder().encode(JSON.stringify(packs)).length>MAX_BYTES)throw Error('Filter pack exceeds storage or rule limits.');
  return packs;
}
export function planPackRules(packs,settings){
  if(!settings.enabled||!settings.network)return [];
  let block=20000,allow=25000;
  return packs.flatMap(pack=>pack.groups.filter(group=>group.enabled).flatMap(group=>group.rules.map(rule=>({...rule,id:rule.action.type==='block'?block++:allow++}))));
}
export function summarizePacks(packs){return packs.map(pack=>({id:pack.id,name:pack.name,url:pack.url||'',mode:pack.mode||'',groups:pack.groups.map(g=>({name:g.name,enabled:g.enabled,count:g.rules.length,cosmetic:Object.values(g.cosmetic.hide).reduce((n,rows)=>n+rows.length,0)}))}));}
function scopes(value){const include=[],exclude=[];for(const item of value.split('|'))(item.startsWith('~')?exclude:include).push(normalizeDomain(item.replace(/^~/,'')));return [include,exclude];}
function abpRule(line,mode){
  let allow=mode==='allow'||line.startsWith('@@');const raw=line.replace(/^@@/,'');
  const [pattern,options,...extra]=raw.split('$');if(extra.length||!pattern||pattern.startsWith('/')&&pattern.endsWith('/'))return null;
  const condition={};const positive=new Set(),negative=new Set();let document=false;
  for(const option of options?options.split(','):[]){
    const neg=option.startsWith('~'),key=option.replace(/^~/,'');
    if(key==='document'){if(allow&&!neg)document=true;else if(!neg)return null;}
    else if(typeAliases[key]){(neg?negative:positive).add(typeAliases[key]);}
    else if(key==='third-party')condition.domainType=neg?'firstParty':'thirdParty';
    else if(option.startsWith('domain=')){const [inc,exc]=scopes(option.slice(7));if(inc.length)condition.initiatorDomains=inc;if(exc.length)condition.excludedInitiatorDomains=exc;}
    else if(option==='match-case')condition.isUrlFilterCaseSensitive=true;
    else return null;
  }
  if(document&&(positive.size||negative.size))return null;
  condition.resourceTypes=document?['main_frame','sub_frame']:[...(positive.size?positive:new Set(RESOURCE_TYPES))].filter(t=>!negative.has(t));
  if(!condition.resourceTypes.length)return null;
  const match=pattern.match(/^\|\|([a-z0-9.-]+)\^$/i);if(match&&!condition.isUrlFilterCaseSensitive)condition.requestDomains=[normalizeDomain(match[1])];else condition.urlFilter=pattern;
  return rule({action:{type:document?'allowAllRequests':allow?'allow':'block'},condition});
}
export function parseList(raw,name,mode='block'){
  if(typeof raw!=='string'||raw.length>MAX_BYTES||!['block','allow'].includes(mode))throw Error('Invalid filter list.');
  const rules=[],grouped=new Map(),data=emptyCosmetic();let skipped=0;
  const disabled=new Set(raw.split(/\r?\n/).filter(line=>/\$(?:[^,]*,)*badfilter(?:,|$)/.test(line)).map(line=>line.replace(/,?badfilter,?/,'').replace(/\$$/,'')));
  for(const original of raw.split(/\r?\n/)){
    let line=original.trim();if(!line||line.startsWith('!')||line.startsWith('[')||line.startsWith('#')&&!line.startsWith('##')&&!line.startsWith('#@#')||disabled.has(line))continue;
    try{
      const cosmeticMatch=line.match(/^(.*?)((?:#@#)|(?:##))(.+)$/);
      if(cosmeticMatch){
        const [,scope,marker,css]=cosmeticMatch;if(mode==='allow'&&marker==='##'){skipped++;continue;}
        const [inc,exc]=scope?scopes(scope.replace(/,/g,'|')):[[],[]];
        const key=marker==='#@#'?'exceptions':'hide';for(const host of inc.length?inc:['*']){if(!Object.hasOwn(data[key],host))data[key][host]=[];data[key][host].push(exc.length?[selector(css),exc]:selector(css));}continue;
      }
      if(line.includes('#?#')||line.includes('#$#')||line.includes('#%#')){skipped++;continue;}
      if(/^(?:0\.0\.0\.0|127\.0\.0\.1|::1|::)\s+/.test(line))line=line.split(/\s+/)[1];
      let parsed;
      if(/^[a-z0-9.-]+$/i.test(line)&&line.includes('.'))parsed=rule({action:{type:mode==='allow'?'allow':'block'},condition:{requestDomains:[normalizeDomain(line)],resourceTypes:RESOURCE_TYPES}});
      else parsed=abpRule(line,mode);
      if(!parsed){skipped++;continue;}
      const condition=parsed.condition;if(condition.requestDomains?.length===1&&!condition.initiatorDomains&&!condition.excludedInitiatorDomains){const domain=condition.requestDomains[0];delete condition.requestDomains;const key=JSON.stringify(parsed);if(!grouped.has(key))grouped.set(key,new Set());grouped.get(key).add(domain);}else rules.push(parsed);
      if(rules.length>MAX_RULES)throw Error('Filter pack exceeds storage or rule limits.');
    }catch(error){if(error.message.includes('exceeds'))throw error;skipped++;}
  }
  for(const [key,domains] of grouped){const values=[...domains];for(let i=0;i<values.length;i+=200){const parsed=JSON.parse(key);parsed.condition.requestDomains=values.slice(i,i+200);rules.push(parsed);}}
  if(!rules.length&&!Object.keys(data.hide).length&&!Object.keys(data.exceptions).length)throw Error('No supported filters found.');
  const pack=validatePack({schema:1,type:'xoxo-oliva-filter-pack',name,groups:[{name:mode==='allow'?'Allow rules':'Block rules',enabled:true,rules,cosmetic:data}]});
  return {pack,skipped};
}
export function normalizeListUrl(input){
  const url=new URL(input);if(url.protocol!=='https:'||url.username||url.password||url.hash)throw Error('Use an HTTPS list URL.');
  if(url.hostname==='github.com'&&/^\/[^/]+\/[^/]+\/blob\//.test(url.pathname)){url.hostname='raw.githubusercontent.com';url.pathname=url.pathname.replace('/blob/','/');}
  return url.href;
}
export async function fetchList(input,mode){
  const url=normalizeListUrl(input),response=await fetch(url,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(20000)});
  if(!response.ok||!response.url.startsWith('https:'))throw Error('List download failed.');
  const reader=response.body.getReader(),decoder=new TextDecoder();let raw='',size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES)throw Error('Filter pack exceeds storage or rule limits.');raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}finally{await reader.cancel().catch(()=>{});}
  const filename=decodeURIComponent(new URL(url).pathname.split('/').pop()||'External list').slice(0,100);
  if(raw.trim().startsWith('{'))return {pack:validatePack(JSON.parse(raw)),skipped:0,url,mode};
  return {...parseList(raw,filename,mode),url,mode};
}
