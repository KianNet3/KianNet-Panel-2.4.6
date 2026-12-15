"use strict";
const $=id=>document.getElementById(id);
const OWNER="KianNet3",REPO="KianNet-Panel-2.4.6",BRANCH="main",POLICY_PATH="policy-2.4.6.json";
const API_BASE="https://kiannet-control-api-production.up.railway.app";
let token="",policy={},policySha="",devices=[];
const fa=n=>new Intl.NumberFormat("fa-IR").format(Number(n)||0);
const mins=n=>fa(Math.floor(Math.max(0,Number(n)||0)/60000))+" دقیقه";
const deviceCode=id=>"KN-"+String(id||"").replace(/[^a-f0-9]/gi,"").toUpperCase().slice(-12);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function result(id,msg,bad=false){$(id).textContent=msg;$(id).style.color=bad?"var(--red)":"var(--green)"}
function ghHeaders(){return {"Accept":"application/vnd.github+json","Authorization":"Bearer "+token,"X-GitHub-Api-Version":"2022-11-28"}}
function decode64(s){return decodeURIComponent(escape(atob(s.replace(/\n/g,""))))}
function encode64(s){return btoa(unescape(encodeURIComponent(s)))}
async function readPolicy(){
 const url="https://api.github.com/repos/"+OWNER+"/"+REPO+"/contents/"+POLICY_PATH+"?ref="+BRANCH;
 const r=await fetch(url,{headers:ghHeaders(),cache:"no-store"}),d=await r.json().catch(()=>({}));
 if(!r.ok)throw Error("خواندن تنظیمات GitHub ناموفق بود: "+(d.message||r.status));
 policySha=d.sha;policy=JSON.parse(decode64(d.content));fillPolicy();return policy;
}
async function savePolicy(){
 policy.updatedAt=new Date().toISOString();
 const url="https://api.github.com/repos/"+OWNER+"/"+REPO+"/contents/"+POLICY_PATH;
 const r=await fetch(url,{method:"PUT",headers:{...ghHeaders(),"Content-Type":"application/json"},body:JSON.stringify({message:"panel(2.4.6): update live policy settings",content:encode64(JSON.stringify(policy,null,2)+"\n"),sha:policySha,branch:BRANCH})});
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw Error("ذخیره در GitHub ناموفق بود: "+(d.message||r.status));
 policySha=d.content?.sha||policySha;
}
async function api(path,method="GET",body){
 const r=await fetch(API_BASE+path,{method,headers:{Authorization:"Bearer "+token,"Accept":"application/json","Content-Type":"application/json"},body:body?JSON.stringify(body):undefined,cache:"no-store"});
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw Error(d.error||"خطای API: "+r.status);
 return d;
}
async function audit(action,detail={}){return api("/admin/audit","POST",{action,detail});}
function fillPolicy(){
 const p=policy;
 $("dailyQuotaEnabled").checked=p.freeQuotaEnabled===true;
 $("dailyQuotaMinutes").value=p.freeQuotaTotalMinutes??0;
 $("firstConnectionMinutes").value=p.freeQuotaFirstSessionMinutes??0;
 $("dailyQuotaMinutes").min="0";$("dailyQuotaMinutes").max="999";$("firstConnectionMinutes").min="0";$("firstConnectionMinutes").max="999";$("configFetchWindowMinutes").min="0";$("configFetchWindowMinutes").max="999";
 $("firstConnectionMinutes").max=String(Math.max(0,Number($("dailyQuotaMinutes").value)||0));
 $("configFetchWindowMinutes").value=p.freeConfigRefreshMinutes??0;
 $("enabled").checked=p.enabled!==false;
 $("maintenance").checked=!!p.maintenance;
 $("maintenanceMessage").value=p.maintenanceMessage||"";
 $("publicBlocked").checked=!!p.blocked;
 $("forceUpdate").checked=!!p.forceUpdate;
 $("minimumVersion").value=p.minimumVersion||"2.4.6";
 $("updateUrl").value=p.updateUrl||"";
 $("publicMessage").value=p.message||"";
 $("broadcastText").value=p.announcementText||"";
 $("adTitle").value=p.adTitle||"KianNet";
 $("adBody").value=p.adText||"";
 $("adImage").value=p.adImageUrl||"";
 $("adStart").value=p.adStartAtMs||"";
 $("adEnd").value=p.adEndAtMs||"";
 $("adRepeat").value=p.adRepeatMinutes??0;
 $("adList").textContent=p.adEnabled?(p.adTitle||"KianNet")+" — "+(p.adText||"تبلیغ فعال"):"تبلیغی فعال نیست.";
 updateQuotaPreview();
}
function updateQuotaPreview(){
 const total=Math.max(0,Number($("dailyQuotaMinutes").value)||0),first=Math.max(0,Number($("firstConnectionMinutes").value)||0),windowM=Math.max(0,Number($("configFetchWindowMinutes").value)||0);
 $("quotaPreview").textContent="اتصال دوم: "+fa(Math.max(0,total-first))+" دقیقه · بازنشانی روزانه ساعت ۰۰:۰۰ تهران";
}
async function refreshDevices(){
 const data=await api("/admin/devices");devices=data.devices||[];
 $("total").textContent=fa(devices.length);$("online").textContent=fa(devices.filter(d=>d.active).length);
 const q=($("deviceSearch").value||"").trim().toLowerCase();
 $("deviceRows").innerHTML=devices.filter(d=>(String(d.device_code||"")+" "+String(d.device_id||"")).toLowerCase().includes(q)).map(d=>
 '<tr><td><b>'+esc(d.device_code||deviceCode(d.device_id))+'</b><small style="display:block;opacity:.55;font-size:9px">'+esc(d.device_id)+'</small></td><td>'+mins(d.used_ms)+'</td><td>'+mins(d.remaining_ms)+'</td><td>'+(d.disabled?'<span class="pill">مسدود</span>':d.active?'<span class="pill">آنلاین</span>':'آفلاین')+'</td><td><button class="table-action" data-device="'+esc(d.device_id)+'" data-disabled="'+(d.disabled?0:1)+'">'+(d.disabled?"رفع مسدودی":"مسدودکردن")+'</button></td></tr>'
 ).join("")||'<tr><td colspan="5" class="empty">دستگاهی ثبت نشده است.</td></tr>';
}
async function refresh(){await readPolicy();await refreshDevices();result("conn","اتصال به GitHub و سرور قبلی KianNet برقرار شد.");}
$("connect").onclick=async()=>{
 token=($("key").value||"").trim();
 if(!token){result("conn","توکن GitHub را وارد کن.",true);return}
 $("connect").disabled=true;result("conn","در حال اتصال...");
 try{await refresh()}catch(e){result("conn",e.message,true)}finally{$("connect").disabled=false}
};
$("saveQuota").onclick=async()=>{
 try{
  const total=Number($("dailyQuotaMinutes").value),firstRaw=Number($("firstConnectionMinutes").value),windowM=Number($("configFetchWindowMinutes").value);
  if(!Number.isInteger(total)||total<0||total>999||!Number.isInteger(firstRaw)||firstRaw<0||firstRaw>999||!Number.isInteger(windowM)||windowM<0||windowM>999)throw Error("همه مقادیر باید عدد صحیح بین ۰ تا ۹۹۹ باشند.");
  const first=Math.min(total,Math.max(0,firstRaw));$("firstConnectionMinutes").value=String(first);
  policy.freeQuotaEnabled=$("dailyQuotaEnabled").checked;policy.freeQuotaTotalMinutes=total;policy.freeQuotaFirstSessionMinutes=first;policy.freeConfigRefreshMinutes=windowM;
  await savePolicy();const live=await api("/admin/refresh-policy","POST",{});const actual=Number(live.quota?.totalMinutes);if(actual!==total)throw Error("تنظیمات در GitHub ذخیره شد اما API هنوز "+fa(actual)+" دقیقه را گزارش می‌کند؛ اتصال Railway/API را بررسی کنید.");await audit("quota_saved",{totalMinutes:total,firstSessionMinutes:first,configRefreshMinutes:windowM}).catch(()=>{});result("quotaResult","تنظیمات در GitHub و API تأیید شد: "+fa(actual)+" دقیقه. اپ مقدار جدید را در همگام‌سازی بعدی می‌گیرد.");
 }catch(e){result("quotaResult",e.message,true)}
};
$("saveConfigRefresh").onclick=async()=>{
 try{
  const windowM=Number($("configFetchWindowMinutes").value);
  if(!Number.isInteger(windowM)||windowM<0||windowM>999)throw Error("فاصله باید عدد صحیح بین ۰ تا ۹۹۹ دقیقه باشد.");
  policy.freeConfigRefreshMinutes=windowM;
  await savePolicy();
  try{await api("/admin/refresh-policy","POST",{});}
  catch(apiError){throw Error("در GitHub ذخیره شد؛ اما همگام‌سازی API ناموفق بود: "+apiError.message);}
  await audit("config_refresh_saved",{configRefreshMinutes:windowM}).catch(()=>{});
  result("configRefreshResult",windowM===0?"ذخیره شد؛ بروزرسانی خودکار کانفیگ‌ها خاموش است.":"ذخیره و همگام‌سازی شد؛ برنامه هر "+fa(windowM)+" دقیقه کانفیگ‌ها را دریافت می‌کند.");
 }catch(e){result("configRefreshResult",e.message,true)}
};
$("saveService").onclick=async()=>{
 try{
  policy.enabled=$("enabled").checked;policy.maintenance=$("maintenance").checked;policy.maintenanceMessage=$("maintenanceMessage").value.trim();
  policy.blocked=$("publicBlocked").checked;policy.forceUpdate=$("forceUpdate").checked;policy.minimumVersion=$("minimumVersion").value.trim();
  policy.minVersionCode=policy.minVersionCode||1;policy.latestVersionName="2.4.6";policy.updateUrl=$("updateUrl").value.trim();policy.message=$("publicMessage").value.trim();
  await savePolicy();await audit("service_settings_saved",{enabled:policy.enabled,maintenance:policy.maintenance,blocked:policy.blocked,forceUpdate:policy.forceUpdate}).catch(()=>{});result("serviceResult","تنظیمات سرویس در GitHub ذخیره شد.");
 }catch(e){result("serviceResult",e.message,true)}
};
$("deviceRows").onclick=async e=>{
 const b=e.target.closest("[data-device]");if(!b)return;
 try{await api("/admin/device","POST",{deviceId:b.dataset.device,disabled:b.dataset.disabled==="1"});await refreshDevices();result("deviceResult","وضعیت دستگاه تغییر کرد.");}
 catch(e){result("deviceResult",e.message,true)}
};
$("reloadDevices").onclick=()=>refreshDevices().catch(e=>result("deviceResult",e.message,true));
$("deviceSearch").oninput=()=>{const q=$("deviceSearch").value.toLowerCase();$("deviceRows").querySelectorAll("tr").forEach(row=>row.style.display=row.textContent.toLowerCase().includes(q)?"":"none")};
$("sendBroadcast").onclick=async()=>{
 try{policy.announcementEnabled=true;policy.announcementTitle="اطلاعیه KianNet";policy.announcementText=$("broadcastText").value.trim();if(!policy.announcementText)throw Error("متن اطلاعیه را وارد کن.");await savePolicy();await audit("broadcast_saved",{title:policy.announcementTitle}).catch(()=>{});result("broadcastResult","اطلاعیه در GitHub ثبت شد و برنامه آن را دریافت می‌کند.");}
 catch(e){result("broadcastResult",e.message,true)}
};
$("createAd").onclick=async()=>{
 try{policy.adEnabled=true;policy.adTitle=$("adTitle").value.trim()||"KianNet";policy.adText=$("adBody").value.trim();policy.adImageUrl=$("adImage").value.trim();policy.adStartAtMs=Number($("adStart").value)||0;policy.adEndAtMs=Number($("adEnd").value)||0;policy.adRepeatMinutes=Number($("adRepeat").value)||0;if(policy.adStartAtMs&&policy.adEndAtMs&&policy.adEndAtMs<=policy.adStartAtMs)throw Error("زمان پایان باید بعد از زمان شروع باشد.");await savePolicy();await audit("advertisement_saved",{title:policy.adTitle,startAtMs:policy.adStartAtMs,endAtMs:policy.adEndAtMs}).catch(()=>{});$("adList").textContent=policy.adTitle+" — "+(policy.adText||"تصویر تبلیغ");result("adResult","تبلیغ در GitHub ذخیره شد.");}
 catch(e){result("adResult",e.message,true)}
};
$("loadLogs").onclick=async()=>{try{const d=await api("/admin/logs");const rows=d.logs||[];$("logsList").textContent=rows.length?rows.map(x=>new Date(x.created_at).toLocaleString("fa-IR")+" | "+x.action+" | "+JSON.stringify(x.detail||{})).join("\n"):"هنوز گزارشی ثبت نشده است.";}catch(e){$("logsList").textContent=e.message;}};
$("backup").onclick=async()=>{
 try{if(!policy.targetVersionName)await readPolicy();const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(policy,null,2)],{type:"application/json"}));a.download="kiannet-246-policy-backup.json";a.click();URL.revokeObjectURL(a.href);}
 catch(e){$("logsList").textContent=e.message}
};
$("dailyQuotaMinutes").addEventListener("input",()=>{$("firstConnectionMinutes").max=String(Math.max(0,Number($("dailyQuotaMinutes").value)||0));if(Number($("firstConnectionMinutes").value)>Number($("dailyQuotaMinutes").value))$("firstConnectionMinutes").value=$("dailyQuotaMinutes").value;updateQuotaPreview();});
["firstConnectionMinutes"].forEach(id=>$(id).addEventListener("input",updateQuotaPreview));
