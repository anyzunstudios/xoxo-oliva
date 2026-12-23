export const browserApi=globalThis.browser??globalThis.chrome;
export const LANGUAGES=[['en-US','English (US)'],['es','Español'],['fr','Français'],['de','Deutsch'],['ja','日本語'],['zh-CN','简体中文']];
let english=null,catalog=null,selected='en-US',custom=null;
const builtIn=new Set(LANGUAGES.map(([locale])=>locale));
const placeholders=text=>[...new Set(text.match(/\{[a-zA-Z]+\}/g)||[])].sort().join(',');
async function readLocale(locale){const response=await fetch(browserApi.runtime.getURL(`locales/${locale}.json`));if(!response.ok)throw Error('Invalid translation file.');return response.json();}
export function validateTranslation(value,base){
  if(!value||value.schema!==1||typeof value.locale!=='string'||value.locale.length>35||typeof value.name!=='string'||!value.name.trim()||value.name.length>80||!value.messages||typeof value.messages!=='object'||Array.isArray(value.messages))throw Error('Invalid translation file.');
  let locale;try{locale=new Intl.Locale(value.locale).toString();}catch{throw Error('Invalid translation file.');}
  const messages=Object.create(null);
  for(const [key,message] of Object.entries(value.messages)){
    if(!Object.hasOwn(base.messages,key)||typeof message!=='string'||!message.trim()||message.length>2000||placeholders(message)!==placeholders(base.messages[key]))throw Error('Invalid translation file.');
    messages[key]=message;
  }
  if(!Object.keys(messages).length)throw Error('Invalid translation file.');
  return {schema:1,locale,name:value.name.trim(),messages};
}
export async function initializeLocale(){
  english=await readLocale('en-US');
  const stored=await browserApi.storage.local.get(['uiLocale','customLocale']);
  if(stored.customLocale)try{custom=validateTranslation(stored.customLocale,english);}catch{custom=null;}
  await select(stored.uiLocale||'en-US',false);
}
async function select(locale,persist){
  if(locale==='custom'&&custom){catalog=custom;selected='custom';}
  else if(builtIn.has(locale)){catalog=locale==='en-US'?english:await readLocale(locale);selected=locale;}
  else{catalog=english;selected='en-US';}
  if(persist)await browserApi.storage.local.set({uiLocale:selected});
  localizeDocument();
}
export function t(key,params={}){
  const message=catalog?.messages[key]??english?.messages[key]??key;
  return message.replace(/\{([a-zA-Z]+)\}/g,(match,parameter)=>Object.hasOwn(params,parameter)?String(params[parameter]):match);
}
export function locale(){return catalog?.locale||'en-US';}
export function formatNumber(number){return new Intl.NumberFormat(locale()).format(number);}
export function localizeDocument(){
  document.documentElement.lang=locale();
  document.documentElement.dir=/^(ar|fa|he|ur|ps|dv|yi)(-|$)/.test(locale())?'rtl':'ltr';
  for(const element of document.querySelectorAll('[data-i18n]'))element.textContent=t(element.dataset.i18n);
  for(const element of document.querySelectorAll('[data-i18n-placeholder]'))element.placeholder=t(element.dataset.i18nPlaceholder);
  for(const element of document.querySelectorAll('[data-i18n-aria]'))element.setAttribute('aria-label',t(element.dataset.i18nAria));
  if(document.body.classList.contains('popup'))document.title='xoxo-oliva';
  else document.title='xoxo-oliva · '+t(document.getElementById('form')?'settings':'inspector');
}
export function languageOptions(){return {choices:[...LANGUAGES,...(custom?[['custom',`${custom.name} · ${t('custom_language')}`]]:[])],selected,hasCustom:!!custom};}
export async function setLocale(locale){await select(locale,true);}
export async function importTranslation(raw){
  if(typeof raw!=='string'||raw.length>256000)throw Error('Invalid translation file.');
  let value;try{value=JSON.parse(raw);}catch{throw Error('Invalid translation file.');}
  custom=validateTranslation(value,english);
  await browserApi.storage.local.set({customLocale:custom});await select('custom',true);
}
export async function removeTranslation(){custom=null;await browserApi.storage.local.remove('customLocale');await select('en-US',true);}
export function downloadTemplate(){
  const value={schema:1,locale:'xx',name:'Your language',messages:english.messages};
  downloadJSON(value,'xoxo-oliva-translation-template.json');
}
export function downloadJSON(value,filename){const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
export function errorText(error){
  const message=error?.message||String(error);
  if(message.startsWith('Invalid domain: '))return t('invalid_domain',{domain:message.slice(16)});
  if(message.includes('Maximum 200'))return t('max_domains');
  if(message.includes('Invalid translation'))return t('invalid_translation');
  if(message.includes('exceeds')||message.includes('Maximum 24'))return t('pack_too_large');
  if(message.includes('Invalid filter pack')||message.includes('Invalid filter list')||message.includes('Invalid JSON'))return t('invalid_pack');
  if(message.includes('HTTPS list URL')||message.includes('Invalid URL'))return t('https_only');
  if(message.includes('download failed')||message.includes('fetch'))return t('download_error');
  if(message.includes('No supported filters'))return t('no_supported');
  return `${t('error_generic')} ${message}`;
}
