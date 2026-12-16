const $=id=>document.getElementById(id);
let users=[], selectedUserId=null, defaultFreeMinutes=70, adminToken="";
const API_DEFAULT="https://kiannet-api-staging.kian-shirvani-88.workers.dev";
const api=()=>($("api-url").value||"").trim().replace(/\/$/,"");
const key=()=>($("admin-key").value||"").trim();
function show(view){document.querySelectorAll(".view").forEach(x=>x.classList.toggle("hidden",x.id!==view));document.querySelectorAll(".nav").forEach(x=>x.classList.toggle("active",x.dataset.view===view));$("page-title").textContent=({overview:"نمای کلی",devices:"دستگاه‌ها و سهمیه",settings:"اتصال به سرور"})[view];}
async function request(path,method="GET",body){
 if(!api()||!adminToken)throw Error("ابتدا کلید مدیریت را وارد و اتصال را آزمایش کن.");
 const res=await fetch(api()+path,{method,headers:{"authorization":"Bearer "+adminToken,"content-type":"application/json","accept":"application/json"},body:body?JSON.stringify(body):undefined,cache:"no-store"});
 const data=await res.json().catch(()=>({error:"پاسخ نامعتبر سرور"}));
 if(!res.ok)throw Error(data.error||("HTTP "+res.status));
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
async function load(){
 try{
  $("connection-warning").classList.add("hidden");
  const [userData,settingsData]=await Promise.all([request("/admin/users"),request("/admin/settings")]);
  users=normalizeUsers(userData.users);
  const settings=settingsData.settings||{};
  defaultFreeMinutes=Number(settings.default_free_daily_minutes||70);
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
 try {
  if(!api()||!key()) throw Error("آدرس API و کلید مدیریت را وارد کن.");
  const login=await fetch(api()+"/admin/auth/login",{method:"POST",headers:{"content-type":"application/json","accept":"application/json"},body:JSON.stringify({password:key()}),cache:"no-store"});
  const auth=await login.json().catch(()=>({}));
  if(!login.ok||!auth.success||!auth.token) throw Error(auth.error||"ورود مدیر ناموفق بود.");
  adminToken=auth.token;
  localStorage.setItem("kian246_api",api());
  $("admin-key").value="";
  await load();
 } catch(e) {
  adminToken="";
  $("connection-warning").classList.remove("hidden");
  $("connection-warning").querySelector("span").textContent=e.message;
  $("connection-state").textContent=e.message;
  $("connection-state").style.color="var(--red)";
 }
});
$("admin-key").addEventListener("input",()=>{adminToken="";$("connection-state").textContent="برای آزمایش، ذخیره و آزمایش اتصال را بزن.";$("connection-state").style.color="var(--muted)"});
const savedUrl=localStorage.getItem("kian246_api");
$("api-url").value=savedUrl||API_DEFAULT;
