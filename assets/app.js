const $=id=>document.getElementById(id);
let users=[], selectedUserId=null, defaultFreeMinutes=70, adminToken=sessionStorage.getItem("kian246_admin_token")||"";
const API_DEFAULT="https://kiannet-api-246.kian-shirvani-88.workers.dev";
const api=()=>($("api-url").value||"").trim().replace(/\/$/,"");
const key=()=>($("admin-key").value||"").trim();
function show(view){document.querySelectorAll(".view").forEach(x=>x.classList.toggle("hidden",x.id!==view));document.querySelectorAll(".nav").forEach(x=>x.classList.toggle("active",x.dataset.view===view));$("page-title").textContent=({overview:"نمای کلی",devices:"دستگاه‌ها و سهمیه",settings:"اتصال به سرور"})[view];}
async function authenticate(){
 if(!api()||!key())throw Error("آدرس API و کلید مدیریت را وارد کن.");
 const res=await fetch(api()+"/admin/auth/login",{method:"POST",headers:{"content-type":"application/json","accept":"application/json"},body:JSON.stringify({password:key()}),cache:"no-store"});
 const data=await res.json().catch(()=>({error:"پاسخ نامعتبر سرور"}));
 if(!res.ok||!data.token)throw Error(data.error||("ورود ناموفق: HTTP "+res.status));
 adminToken=data.token;sessionStorage.setItem("kian246_admin_token",adminToken);return adminToken;
}
async function request(path,method="GET",body){
 if(!adminToken)await authenticate();
 const send=()=>fetch(api()+path,{method,headers:{"authorization":"Bearer "+adminToken,"content-type":"application/json","accept":"application/json"},body:body===undefined?undefined:JSON.stringify(body),cache:"no-store"});
 let res=await send();
 if(res.status===401){adminToken="";sessionStorage.removeItem("kian246_admin_token");await authenticate();res=await send();}
 const data=await res.json().catch(()=>({error:"پاسخ نامعتبر سرور"}));
 if(!res.ok)throw Error(data.error||data.message||("HTTP "+res.status));
 return data;
}
function fa(n){return new Intl.NumberFormat("fa-IR").format(Number(n)||0)}
function minutes(ms){return fa(Math.floor(Math.max(0,Number(ms)||0)/60000))+" دقیقه"}
function safe(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function deviceCode(id){const raw=String(id||"").replace(/[^a-f0-9]/gi,"").toUpperCase();return raw?"KN-"+raw.slice(-8):"بدون دستگاه"}
function normalizeUsers(rows){
 return (rows||[]).filter(u=>u.device_id).map(u=>{
  const total=Math.max(0,Number(u.free_daily_minutes)||0)*60000;
  const used=Math.max(0,Number(u.free_used_ms)||0);
  return {...u,device_code:deviceCode(u.device_id),remaining_ms:Math.max(0,total-used),active:Number(u.active)===1};
 });
}
function setField(id,value){
 const el=$(id);if(!el)return;
 if(el.type==="checkbox")el.checked=value===true||value==="true"||value===1||value==="1";
 else el.value=value??"";
}
function getNumber(id,fallback=0){const n=Number($(id).value);return Number.isSafeInteger(n)?n:fallback}
function renderRecent(){
 const rows=users.slice(0,5);
 $("recent-list").classList.toggle("empty",!rows.length);
 $("recent-list").innerHTML=rows.length?rows.map(u=>'<div class="device-row"><span class="device-code">'+safe(u.device_code)+'</span><span>'+minutes(u.remaining_ms)+'</span></div>').join(""):"هنوز دستگاهی ثبت نشده است.";
}
function renderDevices(){
 const q=$("search").value.trim().toLowerCase();
 const rows=users.filter(u=>(u.device_code+" "+u.telegram_id+" "+u.display_name).toLowerCase().includes(q));
 $("device-count").textContent=fa(rows.length)+" دستگاه";
 $("device-rows").innerHTML=rows.length?rows.map(u=>'<tr><td><b class="device-code">'+safe(u.device_code)+'</b><small style="display:block;opacity:.55;font-size:9px">'+safe(u.display_name||u.telegram_id||"")+'</small></td><td>'+minutes(u.remaining_ms)+'</td><td><span class="status '+(u.active?"on":"off")+'">'+(u.active?"در حال اتصال":(u.status==="blocked"?"مسدود":"غیرفعال"))+'</span></td><td>'+safe(u.quota_date||"—")+'</td><td><button class="table-action" data-quota="'+safe(u.id)+'">تنظیم سهمیه</button></td></tr>').join(""):'<tr><td colspan="5" class="empty">دستگاهی پیدا نشد.</td></tr>';
}
function fillPolicy(settings,ads){
 const s=settings||{};
 setField("service-enabled",s.service_enabled===undefined?true:s.service_enabled);
 setField("maintenance-enabled",s.maintenance_enabled);
 setField("blocked",s.blocked);
 setField("maintenance-message",s.maintenance_message||"");
 setField("free-quota-enabled",s.free_quota_enabled===undefined?true:s.free_quota_enabled);
 setField("default-free-daily-minutes",s.default_free_daily_minutes??70);
 setField("free-quota-first-session-minutes",s.free_quota_first_session_minutes??40);
 setField("free-config-refresh-minutes",s.free_config_refresh_minutes??30);
 setField("latest-app-version",s.latest_app_version||"2.4.6");
 setField("minimum-supported-app-version",s.minimum_supported_app_version||"2.4.6");
 setField("force-update",s.force_update);
 setField("app-update-message",s.app_update_message||"");
 setField("app-download-url",s.app_download_url||"");
 setField("ads-home-enabled",ads?.home_enabled);
 setField("ads-interstitial-enabled",ads?.interstitial_enabled);
 setField("ad-title",s.ad_title||"KianNet");
 setField("ad-text",s.ad_text||"");
 setField("ad-image-url",s.ad_image_url||"");
 setField("ad-duration-seconds",s.ad_duration_seconds??8);
 setField("ad-repeat-minutes",s.ad_repeat_minutes??60);
 setField("announcement-enabled",s.announcement_enabled);
 setField("announcement-title",s.announcement_title||"");
 setField("announcement-text",s.announcement_text||"");
 setField("price-per-minute-30-days-toman",s.price_per_minute_30_days_toman??1000);
 setField("price-per-minute-60-days-toman",s.price_per_minute_60_days_toman??1650);
 defaultFreeMinutes=Number(s.default_free_daily_minutes||70);
 $("apply-to-existing").checked=false;
}
async function load(){
 try{
  $("connection-warning").classList.add("hidden");
  const [userData,settingsData,adsData]=await Promise.all([request("/admin/users"),request("/admin/settings"),request("/admin/ads")]);
  users=normalizeUsers(userData.users);
  const settings=settingsData.settings||{};
  fillPolicy(settings,adsData.ads||{});
  $("total-devices").textContent=fa(users.length);
  $("active-devices").textContent=fa(users.filter(u=>u.active).length);
  document.querySelector("#overview .stat:nth-child(3) strong").innerHTML=fa(defaultFreeMinutes)+' <i>دقیقه</i>';
  renderRecent();renderDevices();
  $("connection-state").textContent="اتصال برقرار است";
  $("connection-state").style.color="var(--green)";
 }catch(e){
  $("connection-warning").classList.remove("hidden");
  $("connection-warning").querySelector("span").textContent=e.message;
  $("connection-state").textContent=e.message;
  $("connection-state").style.color="var(--red)";
 }
}
function openQuota(id){
 selectedUserId=Number(id);
 const u=users.find(x=>x.id===selectedUserId);
 $("modal-device").textContent=u?.device_code||"";
 $("quota-minutes").value=u?.free_daily_minutes??defaultFreeMinutes;
 $("quota-minutes").max="1000000";
 $("quota-result").textContent="";
 $("quota-modal").classList.remove("hidden");
}
document.querySelectorAll(".nav").forEach(b=>b.addEventListener("click",()=>show(b.dataset.view)));
document.querySelectorAll("[data-goto]").forEach(b=>b.addEventListener("click",()=>show(b.dataset.goto)));
$("refresh").addEventListener("click",load);$("load-devices").addEventListener("click",load);$("search").addEventListener("input",renderDevices);
$("device-rows").addEventListener("click",e=>{const b=e.target.closest("[data-quota]");if(b)openQuota(b.dataset.quota)});
$("close-modal").addEventListener("click",()=>$("quota-modal").classList.add("hidden"));
$("cancel-quota").addEventListener("click",()=>$("quota-modal").classList.add("hidden"));
$("apply-quota").addEventListener("click",async()=>{
 const n=Number($("quota-minutes").value);
 if(!Number.isInteger(n)||n<0||n>1000000){$("quota-result").textContent="عدد باید بین ۰ تا ۱٬۰۰۰٬۰۰۰ باشد.";return}
 try{
  await request("/admin/users/"+selectedUserId+"/quota","PATCH",{free_daily_minutes:n});
  $("quota-result").textContent="سهمیه رایگان دستگاه به‌روزرسانی شد.";
  await load();setTimeout(()=>$("quota-modal").classList.add("hidden"),700);
 }catch(e){$("quota-result").textContent=e.message}
});
$("save-settings").addEventListener("click",async()=>{
 localStorage.setItem("kian246_api",api());
 $("connection-state").textContent="در حال ورود و آزمایش اتصال...";
 try{adminToken="";sessionStorage.removeItem("kian246_admin_token");await authenticate();await load();}
 catch(e){$("connection-state").textContent=e.message;$("connection-state").style.color="var(--red)";}
});
$("save-policy").addEventListener("click",async()=>{
 const button=$("save-policy");button.disabled=true;$("policy-state").textContent="در حال ذخیره...";
 const payload={
  service_enabled:$("service-enabled").checked,
  maintenance_enabled:$("maintenance-enabled").checked,
  blocked:$("blocked").checked,
  maintenance_message:$("maintenance-message").value,
  default_free_daily_minutes:getNumber("default-free-daily-minutes",70),
  free_quota_enabled:$("free-quota-enabled").checked,
  free_quota_first_session_minutes:getNumber("free-quota-first-session-minutes",40),
  free_config_refresh_minutes:getNumber("free-config-refresh-minutes",30),
  latest_app_version:$("latest-app-version").value.trim(),
  minimum_supported_app_version:$("minimum-supported-app-version").value.trim(),
  force_update:$("force-update").checked,
  app_update_message:$("app-update-message").value,
  app_download_url:$("app-download-url").value.trim(),
  ad_title:$("ad-title").value,
  ad_text:$("ad-text").value,
  ad_image_url:$("ad-image-url").value.trim(),
  ad_duration_seconds:getNumber("ad-duration-seconds",8),
  ad_repeat_minutes:getNumber("ad-repeat-minutes",60),
  announcement_enabled:$("announcement-enabled").checked,
  announcement_title:$("announcement-title").value,
  announcement_text:$("announcement-text").value,
  price_per_minute_30_days_toman:getNumber("price-per-minute-30-days-toman",1000),
  price_per_minute_60_days_toman:getNumber("price-per-minute-60-days-toman",1650)
 };
 if($("apply-to-existing").checked)payload.apply_to_existing=true;
 try{
  await request("/admin/settings","PATCH",payload);
  await request("/admin/ads","PATCH",{home_enabled:$("ads-home-enabled").checked,interstitial_enabled:$("ads-interstitial-enabled").checked});
  $("policy-state").textContent="همه تنظیمات ذخیره شد؛ برنامه در درخواست بعدی تنظیمات جدید را دریافت می‌کند.";
  $("policy-state").style.color="var(--green)";
  await load();
 }catch(e){$("policy-state").textContent=e.message;$("policy-state").style.color="var(--red)";}
 finally{button.disabled=false;}
});
$("admin-key").addEventListener("input",()=>{adminToken="";sessionStorage.removeItem("kian246_admin_token");$("connection-state").textContent="برای آزمایش، ذخیره و آزمایش اتصال را بزن.";$("connection-state").style.color="var(--muted)"});
const savedUrl=localStorage.getItem("kian246_api");
$("api-url").value=savedUrl||API_DEFAULT;
if(adminToken)load();
