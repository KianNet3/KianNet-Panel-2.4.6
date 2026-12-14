CREATE TABLE IF NOT EXISTS devices (
  device_hash TEXT PRIMARY KEY,
  device_code TEXT NOT NULL UNIQUE,
  token_hash TEXT NOT NULL,
  quota_day TEXT NOT NULL,
  remaining_ms INTEGER NOT NULL DEFAULT 4200000,
  active INTEGER NOT NULL DEFAULT 0,
  last_heartbeat_ms INTEGER,
  created_at_ms INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_devices_device_code ON devices(device_code);
CREATE INDEX IF NOT EXISTS idx_devices_created_at ON devices(created_at_ms);
