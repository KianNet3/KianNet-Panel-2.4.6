import type { Env } from "./index";
const tehranDay=(now=new Date())=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Tehran",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
const out=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","access-control-allow-origin":"*"}});
async function body(req:Request){try{return await req.json() as Record<string,any>}catch{return {}}}
async function audit(env:Env,action:string,target="",detail=""){await env.DB.prepare("INSERT INTO admin_audit(action,target,detail,at_ms) VALUES(?,?,?,?)").bind(action,target,detail,Date.now()).run()}
export async function handleAdmin(request:Request,env:Env,url:URL,now:number):Promise<Response>{
 const p=url.pathname, method=request.method;
 if(!env.ADMIN_API_KEY||request.headers.get("x-admin-key")!==env.ADMIN_API_KEY)return out({error:"admin_unauthorized"},401);
 if(p==="/api/v1/admin/devices"&&method==="GET"){
  const r=await env.DB.prepare("SELECT device_code,quota_day,remaining_ms,CASE WHEN active=1 AND last_heartbeat_ms>? THEN 1 ELSE 0 END AS active,created_at_ms,blocked,admin_note,last_heartbeat_ms FROM devices ORDER BY created_at_ms DESC LIMIT 1000").bind(now-30000).all();
  return out({devices:r.results??[]});
 }
 if(p==="/api/v1/admin/stats"&&method==="GET"){
  const total=await env.DB.prepare("SELECT COUNT(*) n FROM devices").first<any>();
  const online=await env.DB.prepare("SELECT COUNT(*) n FROM devices WHERE active=1 AND last_heartbeat_ms>?").bind(now-30000).first<any>();
  const usage=await env.DB.prepare("SELECT COALESCE(SUM(4200000-remaining_ms),0) n FROM devices WHERE quota_day=?").bind(tehranDay(new Date(now))).first<any>();
  return out({total:total?.n??0,online:online?.n??0,usedTodayMs:usage?.n??0,day:tehranDay(new Date(now))});
 }
 if(p==="/api/v1/admin/settings"&&method==="GET"){
  const r=await env.DB.prepare("SELECT key,value FROM app_settings").all<any>();
  const settings=Object.fromEntries((r.results??[]).map((x:any)=>[x.key,JSON.parse(x.value)]));
  return out({settings});
 }
 if(p==="/api/v1/admin/settings"&&method==="POST"){
  const b=await body(request), allowed=["maintenance","maintenanceMessage","publicBlocked","serviceEnabled","minimumVersion","forceUpdate","updateUrl","publicMessage","maxDevicesPerUser","dailyQuotaEnabled","dailyQuotaMinutes","firstConnectionMinutes","configFetchWindowMinutes"];
  for(const k of allowed)if(k in b)await env.DB.prepare("INSERT INTO app_settings(key,value,updated_at_ms) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at_ms=excluded.updated_at_ms").bind(k,JSON.stringify(b[k]),now).run();
  await audit(env,"settings_update","",Object.keys(b).join(","));
  return out({saved:true});
 }
 if(p==="/api/v1/admin/broadcasts"&&method==="GET"){const r=await env.DB.prepare("SELECT * FROM broadcasts ORDER BY id DESC LIMIT 100").all();return out({broadcasts:r.results??[]})}
 if(p==="/api/v1/admin/broadcasts"&&method==="POST"){
  const b=await body(request);if(typeof b.message!=="string"||!b.message.trim())return out({error:"message_required"},400);
  const r=await env.DB.prepare("INSERT INTO broadcasts(message,active,created_at_ms) VALUES(?,1,?)").bind(b.message.trim().slice(0,2000),now).run();await audit(env,"broadcast_create",String(r.meta.last_row_id??""),b.message.slice(0,120));return out({created:true,id:r.meta.last_row_id});
 }
 if(p==="/api/v1/admin/ads"&&method==="GET"){const r=await env.DB.prepare("SELECT * FROM ads ORDER BY id DESC LIMIT 200").all();return out({ads:r.results??[]})}
 if(p==="/api/v1/admin/ads"&&method==="POST"){
  const b=await body(request);if(typeof b.title!=="string"||!b.title.trim())return out({error:"title_required"},400);
  const r=await env.DB.prepare("INSERT INTO ads(title,body,image_url,placement,starts_at_ms,ends_at_ms,repeat_minutes,active,created_at_ms) VALUES(?,?,?,?,?,?,?,?,?)").bind(b.title.slice(0,120),String(b.body??"").slice(0,2000),String(b.imageUrl??"").slice(0,2000),String(b.placement??"home").slice(0,40),Number.isFinite(b.startsAt)?b.startsAt:null,Number.isFinite(b.endsAt)?b.endsAt:null,Math.max(0,Math.min(10080,Number(b.repeatMinutes)||0)),b.active===false?0:1,now).run();
  await audit(env,"ad_create",String(r.meta.last_row_id??""),b.title);return out({created:true,id:r.meta.last_row_id});
 }
 const adMatch=p.match(/^\/api\/v1\/admin\/ads\/(\d+)$/);
 if(adMatch&&method==="PATCH"){const b=await body(request);const active=b.active?1:0;await env.DB.prepare("UPDATE ads SET active=? WHERE id=?").bind(active,Number(adMatch[1])).run();await audit(env,"ad_toggle",adMatch[1],String(active));return out({updated:true})}
 const devMatch=p.match(/^\/api\/v1\/admin\/devices\/([A-Z0-9-]+)\/(block|note|disconnect|history)$/);
 if(devMatch){const code=devMatch[1],action=devMatch[2];
  if(action==="history"&&method==="GET"){const r=await env.DB.prepare("SELECT event,at_ms,detail FROM device_events WHERE device_code=? ORDER BY at_ms DESC LIMIT 100").bind(code).all();return out({events:r.results??[]})}
  const b=await body(request);
  if(action==="block"&&method==="POST"){await env.DB.prepare("UPDATE devices SET blocked=? WHERE device_code=?").bind(b.blocked?1:0,code).run();await audit(env,b.blocked?"device_block":"device_unblock",code);return out({updated:true})}
  if(action==="note"&&method==="POST"){await env.DB.prepare("UPDATE devices SET admin_note=? WHERE device_code=?").bind(String(b.note??"").slice(0,1000),code).run();await audit(env,"device_note",code);return out({updated:true})}
  if(action==="disconnect"&&method==="POST"){await env.DB.prepare("UPDATE devices SET active=0,last_heartbeat_ms=NULL WHERE device_code=?").bind(code).run();await env.DB.prepare("INSERT INTO device_events(device_code,event,at_ms,detail) VALUES(?,?,?,?)").bind(code,"admin_disconnect",now,"").run();await audit(env,"device_disconnect",code);return out({disconnected:true})}
 }
 if(p==="/api/v1/admin/quota"&&method==="POST"){
  const b=await body(request);if(!b.deviceCode||!Number.isInteger(b.minutes)||b.minutes<0||b.minutes>1440)return out({error:"invalid_quota"},400);
  const r=await env.DB.prepare("UPDATE devices SET remaining_ms=?,active=0,last_heartbeat_ms=NULL,quota_day=? WHERE device_code=?").bind(b.minutes*60000,tehranDay(new Date(now)),b.deviceCode).run();
  if(!r.meta.changes)return out({error:"device_not_found"},404);await audit(env,"quota_set",b.deviceCode,String(b.minutes));return out({updated:true,deviceCode:b.deviceCode,remainingMs:b.minutes*60000});
 }
 if(p==="/api/v1/admin/audit"&&method==="GET"){const r=await env.DB.prepare("SELECT * FROM admin_audit ORDER BY at_ms DESC LIMIT 200").all();return out({logs:r.results??[]})}
 if(p==="/api/v1/admin/backup"&&method==="GET"){
  const [devices,settings,ads,broadcasts]=await Promise.all([env.DB.prepare("SELECT device_code,quota_day,remaining_ms,active,created_at_ms,blocked,admin_note FROM devices").all(),env.DB.prepare("SELECT key,value FROM app_settings").all(),env.DB.prepare("SELECT * FROM ads").all(),env.DB.prepare("SELECT * FROM broadcasts").all()]);
  return out({exportedAt:now,devices:devices.results,settings:settings.results,ads:ads.results,broadcasts:broadcasts.results});
 }
 return out({error:"not_found"},404);
}
