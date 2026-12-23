import {browserApi,t,formatNumber,errorText} from './i18n.js';
export const $=id=>document.getElementById(id);
export async function call(type,extra={}){const result=await browserApi.runtime.sendMessage({type,...extra});if(!result?.ok)throw Error(result?.error||'Extension worker unavailable.');return result;}
export function status(message,error=false,id='status'){const element=$(id);element.textContent=message;element.classList.toggle('error',error);}
export function showError(error,id='status'){status(errorText(error),true,id);}
export function showStats(stats){for(const [key,value] of Object.entries(stats))if($(key))$(key).textContent=formatNumber(Number(value));}
