import {FIRST_BLOCK_ID} from "./ruleset-info.js";
// Shared validation and rule construction. No browser globals required.
export const DEFAULTS = Object.freeze({enabled:true, network:true, trackers:true, cosmetic:true, youtube:true, youtubeMetadata:true, youtubeSeek:false, inspector:false, allowlist:[], customDomains:[]});
export const EMPTY_STATS = Object.freeze({ads:0, trackers:0, custom:0, cosmetic:0, youtubeDetected:0, youtubeSkipped:0, youtubeSeekAttempts:0, youtubeInitial:0, youtubeFetch:0, youtubeXHR:0, youtubeParse:0, youtubeHookReady:0, youtubeHook:0, youtubeHookErrors:0});
export const RESOURCE_TYPES = ["sub_frame","script","image","stylesheet","font","object","xmlhttprequest","ping","media","websocket","other"];
export function normalizeDomain(raw) {
  const value = String(raw).trim().toLowerCase().replace(/\.$/,"");
  if (!value || value.length > 253 || !/^[a-z0-9.-]+$/.test(value) || !value.includes(".") || value.split(".").some(x=>!x || x.length>63 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(x))) throw Error("Invalid domain: "+raw);
  return value;
}
export function normalizeList(items) {
  if (!Array.isArray(items) || items.length>200) throw Error("Maximum 200 domains per list.");
  return [...new Set(items.filter(x=>String(x).trim()).map(normalizeDomain))].sort();
}
export function validateSettings(input) {
  const out = {...DEFAULTS};
  for (const k of ["enabled","network","trackers","cosmetic","youtube","youtubeMetadata","youtubeSeek","inspector"]) {
    if (typeof input[k] !== "boolean") throw Error("Invalid setting: "+k);
    out[k]=input[k];
  }
  out.allowlist=normalizeList(input.allowlist);
  out.customDomains=normalizeList(input.customDomains);
  return out;
}
export function matchesDomain(host, list) {
  return list.some(d=>host===d || host.endsWith("."+d));
}
export const STATIC_RULESETS = ["ads","trackers","easylist","easyprivacy","advanced"];
export function rulePlan(s) {
  const staticIds = [];
  if (s.enabled && s.network) staticIds.push("ads","easylist","advanced");
  if (s.enabled && s.trackers) staticIds.push("trackers","easyprivacy");
  const rules=[];
  if (s.enabled && s.allowlist.length) {
    // Frame-level exceptions propagate to requests from descendant frames.
    rules.push({id:10001,priority:100,action:{type:"allowAllRequests"},condition:{requestDomains:s.allowlist,resourceTypes:["main_frame","sub_frame"]}});
    rules.push({id:10002,priority:100,action:{type:"allow"},condition:{initiatorDomains:s.allowlist,resourceTypes:RESOURCE_TYPES}});
  }
  if (s.enabled && s.network) s.customDomains.forEach((d,i)=>rules.push({id:11000+i,priority:20,action:{type:"block"},condition:{urlFilter:"||"+d+"^",resourceTypes:RESOURCE_TYPES}}));
  return {staticIds,rules};
}
export function safeHost(url) { try { const u=new URL(url); return /^https?:$/.test(u.protocol)||/^wss?:$/.test(u.protocol)?u.hostname:""; } catch {return "";} }
export function ruleCategory(rule) {
  if (Object.hasOwn(FIRST_BLOCK_ID,rule.rulesetId)) {
    if (rule.ruleId<FIRST_BLOCK_ID[rule.rulesetId]) return null;
    return rule.rulesetId==="easyprivacy"?"trackers":"ads";
  }
  if (rule.rulesetId==="ads") return "ads";
  if (rule.rulesetId==="trackers") return "trackers";
  if (rule.rulesetId==="_dynamic" && rule.ruleId>=11000 && rule.ruleId<11200) return "custom";
  if (rule.rulesetId==="_dynamic" && rule.ruleId>=20000 && rule.ruleId<24500) return "ads";
  return null;
}

// Use exact supported hosts instead of wildcard exclusions that may be invalid for IP addresses.
export const YOUTUBE_HOSTS = Object.freeze(["youtube.com","www.youtube.com","m.youtube.com"]);
export const YOUTUBE_SCRIPT_ID = "aend-youtube-metadata";
export const YOUTUBE_METRICS = Object.freeze(["youtubeInitial","youtubeFetch","youtubeXHR","youtubeParse","youtubeHookReady","youtubeHook","youtubeHookErrors"]);
export function youtubePlan(s) {
  if (!s.enabled || !s.youtubeMetadata) return null;
  const matches=YOUTUBE_HOSTS.filter(host=>!matchesDomain(host,s.allowlist)).map(host=>"https://"+host+"/*");
  if (!matches.length) return null;
  return {id:YOUTUBE_SCRIPT_ID,matches,js:["src/youtube-main.js"],runAt:"document_start",world:"MAIN",allFrames:false,persistAcrossSessions:true};
}
