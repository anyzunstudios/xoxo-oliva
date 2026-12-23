import {$,call,status,showError,showStats} from './common.js';
import {browserApi,t,formatNumber,initializeLocale} from './i18n.js';
import {safeHost,matchesDomain,YOUTUBE_HOSTS} from '../src/core.js';
await initializeLocale();
let state,tab,host='',busy=false;
async function refresh(){
  state=await call('state');[tab]=await browserApi.tabs.query({active:true,currentWindow:true});host=safeHost(tab?.url);
  const paused=host&&matchesDomain(host,state.settings.allowlist);
  $('host').textContent=host||t('unavailable');$('enabled').checked=state.settings.enabled;$('enabled').disabled=busy;
  $('stateLabel').textContent=t(state.settings.enabled?'enabled':'disabled');$('stateLabel').closest('.protection').dataset.state=state.settings.enabled?'on':'off';
  $('site').textContent=t(paused?'resume_site':'pause_site');$('site').disabled=busy||!host;$('siteNote').textContent=t(paused?'site_paused':'site_note');
  showStats(state.stats);$('ads').textContent=formatNumber(state.stats.ads+state.stats.custom);
  const youtube=YOUTUBE_HOSTS.includes(host),active=state.settings.enabled&&state.settings.youtubeMetadata&&state.youtubeRegistered;
  $('ytFields').textContent=formatNumber(['youtubeInitial','youtubeParse','youtubeFetch','youtubeXHR'].reduce((sum,key)=>sum+(state.stats[key]||0),0));
  $('ytState').textContent=t(youtube&&paused?'yt_paused':active?'yt_registered':'yt_inactive');
  $('ytToggle').textContent=t(state.settings.youtubeMetadata?'disable_metadata':'enable_metadata');$('ytToggle').disabled=busy||!state.settings.enabled;$('ytRecover').disabled=busy||!youtube;
}
async function change(action){
  busy=true;for(const id of ['enabled','site','ytToggle','ytRecover'])$(id).disabled=true;
  try{await action();status(t('saved'));}catch(error){showError(error);}finally{busy=false;await refresh().catch(showError);}
}
$('enabled').onchange=()=>change(()=>call('save',{settings:{...state.settings,enabled:$('enabled').checked}}));
$('site').onclick=()=>change(()=>call('toggleSite',{url:tab.url}));
$('ytToggle').onclick=()=>change(()=>call('save',{settings:{...state.settings,youtubeMetadata:!state.settings.youtubeMetadata}}));
$('ytRecover').onclick=()=>change(async()=>{await call('save',{settings:{...state.settings,youtubeMetadata:false,youtube:false,youtubeSeek:false}});await browserApi.tabs.reload(tab.id);});
$('settings').onclick=()=>browserApi.runtime.openOptionsPage();$('inspect').onclick=()=>browserApi.tabs.create({url:browserApi.runtime.getURL('ui/inspector.html')});
refresh().catch(showError);setInterval(()=>{if(!busy)refresh().catch(showError);},1500);
