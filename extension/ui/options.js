import {$,call,status,showError} from './common.js';
import {browserApi,t,formatNumber,initializeLocale,languageOptions,setLocale,importTranslation,removeTranslation,downloadTemplate} from './i18n.js';
import {DEFAULTS,validateSettings} from '../src/core.js';
await initializeLocale();
const keys=['enabled','network','trackers','cosmetic','youtube','youtubeMetadata','youtubeSeek','inspector'];
let packs=[],packBusy=false;
function load(s){for(const key of keys)$(key).checked=s[key];for(const key of ['allowlist','customDomains'])$(key).value=s[key].join('\n');}
function renderLanguages(){const {choices,selected,hasCustom}=languageOptions();$('locale').replaceChildren(...choices.map(([value,name])=>{const option=document.createElement('option');option.value=value;option.textContent=name;return option;}));$('locale').value=selected;$('removeTranslation').disabled=!hasCustom;}
function button(label,action){const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=t(label);b.onclick=action;b.disabled=packBusy;return b;}
function renderPacks(){
  const container=$('packList');container.replaceChildren();if(!packs.length){const p=document.createElement('p');p.textContent=t('no_packs');container.append(p);return;}
  for(const pack of packs){
    const card=document.createElement('div');card.className='pack';const head=document.createElement('header'),name=document.createElement('strong');name.textContent=pack.name;head.append(name,button('remove',()=>{if(confirm(t('remove_pack_confirm')))packAction('filterRemove',{id:pack.id});}));card.append(head);
    if(pack.url){const url=document.createElement('small');url.className='host';url.textContent=pack.url;card.append(url);}
    for(const [index,group] of pack.groups.entries()){
      const row=document.createElement('label');row.className='line';const text=document.createElement('span'),title=document.createElement('b'),counts=document.createElement('small');title.textContent=group.name;counts.textContent=t('pack_counts',{rules:formatNumber(group.count),css:formatNumber(group.cosmetic)});text.append(title,counts);const toggle=document.createElement('input');toggle.className='switch';toggle.type='checkbox';toggle.checked=group.enabled;toggle.disabled=packBusy;toggle.onchange=()=>packAction('filterToggle',{id:pack.id,group:index,enabled:toggle.checked});row.append(text,toggle);card.append(row);
    }
    if(pack.url){const buttons=document.createElement('div');buttons.className='buttons';buttons.append(button('refresh',()=>packAction('filterRefresh',{id:pack.id})));card.append(buttons);}container.append(card);
  }
}
async function packAction(action,args){
  if(packBusy)return;packBusy=true;$('importFile').disabled=$('importUrl').disabled=true;renderPacks();
  try{const result=await call(action,args);packs=result.filterPacks;status(result.skipped!==undefined?t('import_ok',{count:formatNumber(result.skipped)}):t('packs_saved'),false,'packStatus');}
  catch(error){showError(error,'packStatus');}finally{packBusy=false;$('importFile').disabled=$('importUrl').disabled=false;renderPacks();}
}
async function initialize(){try{const result=await call('state');load(result.settings);packs=result.filterPacks;$('save').disabled=false;renderPacks();}catch(error){showError(error);}}
$('form').onsubmit=async event=>{event.preventDefault();$('save').disabled=true;try{const settings={};for(const key of keys)settings[key]=$(key).checked;for(const key of ['allowlist','customDomains'])settings[key]=$(key).value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);const result=await call('save',{settings:validateSettings(settings)});load(result.settings);status(t('saved'));}catch(error){showError(error);}finally{$('save').disabled=false;}};
$('defaults').onclick=()=>{load(DEFAULTS);status(t('defaults_loaded'));};$('openInspector').onclick=()=>browserApi.tabs.create({url:browserApi.runtime.getURL('ui/inspector.html')});
$('reset').onclick=async()=>{if(confirm(t('reset_confirm')))try{await call('resetStats');status(t('reset_done'));}catch(error){showError(error);}};
$('importFile').onclick=async()=>{const file=$('filterFile').files[0];if(!file){status(t('choose_file'),true,'packStatus');return;}if(file.size>8_000_000){status(t('pack_too_large'),true,'packStatus');return;}try{await packAction('filterImportFile',{filename:file.name,text:await file.text(),mode:$('listMode').value});$('filterFile').value='';}catch(error){showError(error,'packStatus');}};
$('importUrl').onclick=()=>packAction('filterImportUrl',{url:$('filterUrl').value.trim(),mode:$('listMode').value});
$('locale').onchange=async()=>{try{await setLocale($('locale').value);renderLanguages();renderPacks();status(t('language_saved'),false,'languageStatus');}catch(error){showError(error,'languageStatus');}};
$('downloadTemplate').onclick=downloadTemplate;
$('importTranslation').onclick=async()=>{const file=$('translationFile').files[0];if(!file){status(t('choose_file'),true,'languageStatus');return;}if(file.size>256000){status(t('invalid_translation'),true,'languageStatus');return;}try{await importTranslation(await file.text());renderLanguages();renderPacks();status(t('translation_saved'),false,'languageStatus');$('translationFile').value='';}catch(error){showError(error,'languageStatus');}};
$('removeTranslation').onclick=async()=>{try{await removeTranslation();renderLanguages();renderPacks();status(t('translation_removed'),false,'languageStatus');}catch(error){showError(error,'languageStatus');}};
renderLanguages();initialize();
