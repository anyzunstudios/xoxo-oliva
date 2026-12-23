import {$,call,showError} from './common.js';
import {browserApi,t,locale,formatNumber,initializeLocale,downloadJSON} from './i18n.js';
await initializeLocale();
let logs=[];
const events={'DNR block':'event_block',completed:'event_completed',failed:'event_failed','YouTube diagnostic':'event_youtube'};
function filtered(){const q=$('search').value.toLowerCase();return logs.filter(x=>x.host.includes(q)&&(!$('type').value||x.status===$('type').value));}
function render(){const fragment=document.createDocumentFragment(),rows=filtered();for(const x of rows){const row=document.createElement('tr');if(x.status==='DNR block')row.className='block';for(const value of [new Date(x.at).toLocaleTimeString(locale()),x.host,x.tabId,x.type,events[x.status]?t(events[x.status]):x.status,x.rule||'—']){const cell=document.createElement('td');cell.textContent=value;row.append(cell);}fragment.append(row);}$('rows').replaceChildren(fragment);$('export').disabled=!rows.length;}
async function refresh(){try{const result=await call('logs');logs=result.logs;$('summary').textContent=result.enabled?t('event_count',{count:formatNumber(logs.length)}):t('inspector_disabled');render();}catch(error){showError(error);}}
$('search').oninput=render;$('type').onchange=render;$('refresh').onclick=refresh;$('settings').onclick=()=>browserApi.runtime.openOptionsPage();$('clear').onclick=async()=>{try{await call('clearLogs');await refresh();}catch(error){showError(error);}};$('export').onclick=()=>downloadJSON(filtered(),'xoxo-oliva-session.json');refresh();setInterval(refresh,2000);
