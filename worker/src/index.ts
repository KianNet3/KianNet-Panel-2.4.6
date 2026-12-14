export interface Env {
  DB: D1Database;
  DEVICE_HASH_SECRET: string;
  ADMIN_API_KEY: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const DAILY_QUOTA_MS = 70 * 60 * 1000;
const MAX_HEARTBEAT_GAP_MS = 30_000;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

function tehranDay(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit"
  }).format(now);
}

async function fingerprint(env: Env, androidId: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(env.DEVICE_HASH_SECRET),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(androidId));
  return [...new Uint8Array(sig)].map(v => v.toString(16).padStart(2, "0")).join("");
}

async function tokenHash(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map(v => v.toString(16).padStart(2, "0")).join("");
}

async function stableDeviceToken(env: Env, deviceHash: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(env.DEVICE_HASH_SECRET),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("kiannet-device-token:" + deviceHash));
  return [...new Uint8Array(sig)].map(v => v.toString(16).padStart(2, "0")).join("");
}

async function authDevice(request: Request, env: Env) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const androidId = request.headers.get("x-android-id");
  if (!token || !androidId) return null;
  const deviceHash = await fingerprint(env, androidId);
  const row = await env.DB.prepare(
    "SELECT device_code, token_hash FROM devices WHERE device_hash = ?"
  ).bind(deviceHash).first<{device_code:string;token_hash:string}>();
  if (!row || row.token_hash !== await tokenHash(token)) return null;
  return { deviceHash, deviceCode: row.device_code };
}

async function getQuota(env: Env, deviceHash: string, now: number) {
  const day = tehranDay(new Date(now));
  let row = await env.DB.prepare(
    "SELECT quota_day, remaining_ms, active, last_heartbeat_ms FROM devices WHERE device_hash = ?"
  ).bind(deviceHash).first<{quota_day:string;remaining_ms:number;active:number;last_heartbeat_ms:number|null}>();
  if (!row) throw new Error("device_not_found");
  if (row.quota_day !== day) {
    await env.DB.prepare(
      "UPDATE devices SET quota_day = ?, remaining_ms = ?, active = 0, last_heartbeat_ms = NULL WHERE device_hash = ?"
    ).bind(day, DAILY_QUOTA_MS, deviceHash).run();
    row = { quota_day: day, remaining_ms: DAILY_QUOTA_MS, active: 0, last_heartbeat_ms: null };
  }
  return row;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { headers: {
      "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "content-type, authorization, x-android-id, x-admin-key"
    }});
    try {
      const now = Date.now();
      if (url.pathname.startsWith("/api/v1/admin/")) {
        if (!env.ADMIN_API_KEY || request.headers.get("x-admin-key") !== env.ADMIN_API_KEY) return json({error:"admin_unauthorized"},401);
        if (url.pathname === "/api/v1/admin/devices" && request.method === "GET") {
          const result = await env.DB.prepare("SELECT device_code, quota_day, remaining_ms, active, created_at_ms FROM devices ORDER BY created_at_ms DESC LIMIT 500").all();
          return json({devices:result.results ?? []});
        }
        if (url.pathname === "/api/v1/admin/quota" && request.method === "POST") {
          const body = await request.json() as { deviceCode?: string; minutes?: number };
          if (!body.deviceCode || !Number.isInteger(body.minutes) || body.minutes < 0 || body.minutes > 70) return json({error:"invalid_quota"},400);
          const result = await env.DB.prepare("UPDATE devices SET remaining_ms = ?, active = 0, last_heartbeat_ms = NULL, quota_day = ? WHERE device_code = ?").bind(body.minutes * 60000, tehranDay(new Date(now)), body.deviceCode).run();
          if (!result.meta.changes) return json({error:"device_not_found"},404);
          return json({updated:true,deviceCode:body.deviceCode,remainingMs:body.minutes * 60000});
        }
        return json({error:"not_found"},404);
      }
      if (request.method !== "POST") return json({error:"method_not_allowed"},405);
      if (url.pathname === "/api/v1/quota/register") {
        const body = await request.json() as { androidId?: string };
        if (!body.androidId || body.androidId.length > 256) return json({error:"invalid_device"},400);
        const deviceHash = await fingerprint(env, body.androidId);
        let row = await env.DB.prepare(
          "SELECT device_code, token_hash, quota_day, remaining_ms FROM devices WHERE device_hash = ?"
        ).bind(deviceHash).first<{device_code:string;token_hash:string;quota_day:string;remaining_ms:number}>();
        const token = await stableDeviceToken(env, deviceHash);
        if (!row) {
          const code = "KN-" + crypto.randomUUID().replace(/-/g,"").slice(0,6).toUpperCase();
          await env.DB.prepare(
            "INSERT INTO devices (device_hash, device_code, token_hash, quota_day, remaining_ms, active, created_at_ms) VALUES (?, ?, ?, ?, ?, 0, ?)"
          ).bind(deviceHash, code, await tokenHash(token), tehranDay(new Date(now)), DAILY_QUOTA_MS, now).run();
          row = { device_code: code, token_hash: "", quota_day: tehranDay(new Date(now)), remaining_ms: DAILY_QUOTA_MS };
        }
        return json({ deviceCode: row.device_code, token, remainingMs: row.remaining_ms, dailyLimitMs: DAILY_QUOTA_MS });
      }

      const device = await authDevice(request, env);
      if (!device) return json({error:"unauthorized"},401);
      const quota = await getQuota(env, device.deviceHash, now);

      if (url.pathname === "/api/v1/quota/status") {
        return json({deviceCode:device.deviceCode, remainingMs:quota.remaining_ms, dailyLimitMs:DAILY_QUOTA_MS, day:quota.quota_day, active:!!quota.active});
      }
      if (url.pathname === "/api/v1/quota/start") {
        if (quota.remaining_ms <= 0) return json({error:"quota_exhausted",remainingMs:0},429);
        await env.DB.prepare("UPDATE devices SET active = 1, last_heartbeat_ms = ? WHERE device_hash = ?")
          .bind(now, device.deviceHash).run();
        return json({started:true,remainingMs:quota.remaining_ms,heartbeatEveryMs:10_000});
      }
      if (url.pathname === "/api/v1/quota/heartbeat" || url.pathname === "/api/v1/quota/stop") {
        if (!quota.active || !quota.last_heartbeat_ms) return json({active:false,remainingMs:quota.remaining_ms});
        const elapsed = Math.min(Math.max(0, now - quota.last_heartbeat_ms), MAX_HEARTBEAT_GAP_MS);
        const remaining = Math.max(0, quota.remaining_ms - elapsed);
        const stop = url.pathname.endsWith("/stop") || remaining === 0;
        await env.DB.prepare(
          "UPDATE devices SET remaining_ms = ?, active = ?, last_heartbeat_ms = ? WHERE device_hash = ?"
        ).bind(remaining, stop ? 0 : 1, stop ? null : now, device.deviceHash).run();
        return json({active:!stop,remainingMs:remaining,exhausted:remaining===0});
      }
      return json({error:"not_found"},404);
    } catch (error) {
      return json({error:"server_error",detail:error instanceof Error ? error.message : "unknown"},500);
    }
  }
};
