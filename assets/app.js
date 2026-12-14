const $=id=>document.getElementById(id);
let devices=[], selectedDevice="";
const api=()=>($("api-url").value||"").trim().replace(/\/$/,"");
const key=()=>($("admin-key").value||"").trim();
function show(view){document.querySelectorAll(".view").forEach(x=>x.classList.toggle("hidden",x.id!==view));document.querySelectorAll(".nav").forEach(x=>x.classList.toggle("active",x.dataset.view===view));$("page-title").textContent=({overview:"نمای کلی",devices:"دستگاه‌ها و سهمیه",settings:"اتصال به سرور"})[view];}
async function request(path,method="GET",body){if(!api()||!key())throw Error("آدرس Worker و کلید مدیریت را وارد کن.");const res=await fetch(api()+path,{method,headers:{"x-admin-key":key(),"content-type":"application/json"},body:body?JSON.stringify(body):undefined});const data=await res.json().catch(()=>({error:"پاسخ نامعتبر سرور"}));if(!res.ok)throw Error(data.error||("HTTP "+res.status));return data;}
function fa(n){return new Intl.NumberFormat("fa-IR").format(n)}
function minutes(ms){return fa(Math.floor(Math.max(0,Number(ms)||0)/60000))+" دقیقه"}
function safe(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function renderRecent(){const rows=devices.slice(0,5);$("recent-list").classList.toggle("empty",!rows.length);$("recent-list").innerHTML=rows.length?rows.map(d=>'<div class="device-row"><span class="device-code">'+safe(d.device_code)+'</span><span>'+minutes(d.remaining_ms)+'</span></div>').join(""):"هنوز دستگاهی ثبت نشده است."}
function renderDevices(){const q=$("search").value.trim().toLowerCase();const rows=devices.filter(d=>String(d.device_code).toLowerCase().includes(q));$("device-count").textContent=fa(rows.length)+" دستگاه";$("device-rows").innerHTML=rows.length?rows.map(d=>'<tr><td><b class="device-code">'+safe(d.device_code)+'</b></td><td>'+minutes(d.remaining_ms)+'</td><td><span class="status '+(d.active?"on":"off")+'">'+(d.active?"در حال اتصال":"غیرفعال")+'</span></td><td>'+safe(d.quota_day||"—")+'</td><td><button class="table-action" data-quota="'+safe(d.device_code)+'">تنظیم سهمیه</button></td></tr>').join(""):'<tr><td colspan="5" class="empty">دستگاهی پیدا نشد.</td></tr>'}
async function load(){try{$("connection-warning").classList.add("hidden");const data=await request("/api/v1/admin/devices");devices=data.devices||[];$("total-devices").textContent=fa(devices.length);$("active-devices").textContent=fa(devices.filter(d=>d.active).length);renderRecent();renderDevices();$("connection-state").textContent="اتصال برقرار است";}catch(e){$("connection-warning").classList.remove("hidden");$("connection-warning").querySelector("span").textContent=e.message;$("connection-state").textContent=e.message;$("connection-state").style.color="var(--red)";}}
function openQuota(code){selectedDevice=code;$("modal-device").textContent=code;$("quota-minutes").value=70;$("quota-result").textContent="";$("quota-modal").classList.remove("hidden")}
document.querySelectorAll(".nav").forEach(b=>b.addEventListener("click",()=>show(b.dataset.view)));
document.querySelectorAll("[data-goto]").forEach(b=>b.addEventListener("click",()=>show(b.dataset.goto)));
$("refresh").addEventListener("click",load);$("load-devices").addEventListener("click",load);$("search").addEventListener("input",renderDevices);
$("device-rows").addEventListener("click",e=>{const b=e.target.closest("[data-quota]");if(b)openQuota(b.dataset.quota)});
$("close-modal").addEventListener("click",()=>$("quota-modal").classList.add("hidden"));$("cancel-quota").addEventListener("click",()=>$("quota-modal").classList.add("hidden"));
$("apply-quota").addEventListener("click",async()=>{const n=Number($("quota-minutes").value);if(!Number.isInteger(n)||n<0||n>70){$("quota-result").textContent="عدد باید بین ۰ تا ۷۰ باشد.";return}try{await request("/api/v1/admin/quota","POST",{deviceCode:selectedDevice,minutes:n});$("quota-result").textContent="سهمیه دستگاه به‌روزرسانی شد.";await load();setTimeout(()=>$("quota-modal").classList.add("hidden"),700)}catch(e){$("quota-result").textContent=e.message}});
$("save-settings").addEventListener("click",async()=>{try{await load()}catch(e){}});
$("admin-key").addEventListener("input",()=>{$("connection-state").textContent="برای آزمایش، ذخیره و آزمایش اتصال را بزن.";$("connection-state").style.color="var(--muted)"});
const savedUrl=localStorage.getItem("kian246_api");if(savedUrl)$("api-url").value=savedUrl;
$("save-settings").addEventListener("click",()=>{localStorage.setItem("kian246_api",api())});
