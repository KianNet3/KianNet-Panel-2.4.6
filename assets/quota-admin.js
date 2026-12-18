"use strict";
const API="https://kiannet-control-api-production.up.railway.app";
const $=id=>document.getElementById(id);
let token="";
const fa=n=>new Intl.NumberFormat("fa-IR").format(Number(n)||0);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const mins=n=>fa(Math.floor(Math.max(0,Number(n)||0)/60000))+" دقیقه";
function status(t,bad=false){$("status").textContent=t;$("status").style.color=bad?"#ff7b83":"#65d6a5";}
async function api(path,method="GET",body){const r=await fetch(API+path,{method,headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined,cache:"no-store"});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"HTTP "+r.status);return d;}
function render(devices){$("rows").innerHTML=devices.length?devices.map(d=>'<tr><td><b>'+esc(d.device_code)+'</b><small style="display:block;opacity:.55">'+esc(d.device_id)+'</small></td><td>'+fa(d.effective_quota_minutes)+' دقیقه'+(d.custom_quota_active?' <small>(اختصاصی)</small>':'')+'</td><td>'+mins(d.remaining_ms)+'</td><td>'+(d.custom_quota_active?'تا '+esc(new Date(d.custom_quota_expires_at).toLocaleString("fa-IR")):'سهمیه پایه')+'</td><td><input type="number" min="1" max="150000000000" step="1" id="q-'+esc(d.device_id)+'" value="'+esc(d.effective_quota_minutes)+'"></td><td><button class="btn small" data-set="'+esc(d.device_id)+'">ثبت ۳۰روزه</button> <button class="btn small ghost" data-reset="'+esc(d.device_id)+'">بازگشت به پایه</button></td></tr>').join(""):'<tr><td colspan="6">دستگاهی ثبت نشده است.</td></tr>';}
async function load(){const d=await api("/admin/devices");render(d.devices||[]);status("دستگاه‌ها دریافت شدند: "+fa((d.devices||[]).length));}
$("connect").onclick=async()=>{token=$("token").value.trim();if(!token){status("توکن را وارد کنید.",true);return;}try{await load();}catch(e){status(e.message,true);}};
$("reload").onclick=()=>load().catch(e=>status(e.message,true));
$("rows").onclick=async e=>{const set=e.target.closest("[data-set]"),reset=e.target.closest("[data-reset]");if(!set&&!reset)return;const id=(set||reset).dataset.set||(set||reset).dataset.reset;try{if(set){const value=Number($("q-"+id).value);if(!Number.isSafeInteger(value)||value<1||value>150000000000)throw Error("عدد باید بین ۱ تا ۱۵۰٬۰۰۰٬۰۰۰٬۰۰۰ دقیقه باشد.");await api("/admin/device","POST",{deviceId:id,dailyQuotaMinutes:value});status("سهمیه اختصاصی ثبت شد و ۳۰ روز اعتبار دارد.");}else{await api("/admin/device","POST",{deviceId:id,dailyQuotaMinutes:null});status("سهمیه دستگاه به مقدار پایه برگشت.");}await load();}catch(err){status(err.message,true);}};
