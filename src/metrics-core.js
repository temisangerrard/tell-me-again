// First-party, opt-in measurement. No email, family details, IP, page URL,
// device fingerprint, recording or story content enters the product-event table.
export const MEASURE_VERSION = 1;
export const EVENTS = new Set(["app_open", "setup_completed", "account_verified", "story_saved", "book_previewed", "book_downloaded", "book_shared", "print_requested"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const validId = v => typeof v === "string" && UUID.test(v);
export function validMeasurement(body, remove = false) {
  if (!body || typeof body !== "object" || Array.isArray(body) || !validId(body.id) || body.version !== MEASURE_VERSION) return false;
  const keys = Object.keys(body).sort().join(",");
  return remove ? keys === "id,version" : keys === "event,id,version" && EVENTS.has(body.event);
}
export const dayAt = (now = Date.now()) => new Date(now).toISOString().slice(0,10);
export const daysAgo = (n, now = Date.now()) => dayAt(now - n * 86400000);
export function setupMetrics(sql) {
  sql.exec("CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, created INTEGER NOT NULL)");
  sql.exec("CREATE TABLE IF NOT EXISTS activity (id TEXT NOT NULL, event TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY (id,event,day))");
  sql.exec("CREATE INDEX IF NOT EXISTS activity_day ON activity(day)");
  // Temporary unlinked deletion markers prevent a late request recreating an erased row.
  sql.exec("CREATE TABLE IF NOT EXISTS erased_devices (id TEXT PRIMARY KEY, expires INTEGER NOT NULL)");
  sql.exec("CREATE TABLE IF NOT EXISTS erased_accounts (id TEXT PRIMARY KEY, expires INTEGER NOT NULL)");
}
export function recordMetric(sql, id, event, now = Date.now()) {
  if (!validId(id) || !EVENTS.has(event)) throw Error("Invalid event");
  sql.exec("INSERT OR IGNORE INTO activity (id,event,day) SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM erased_devices WHERE id=? AND expires>?)", id, event, dayAt(now),id,now);
}
export function removeMetric(sql, id, now=Date.now()) {
  if (!validId(id)) throw Error("Invalid device");
  sql.exec("INSERT OR REPLACE INTO erased_devices (id,expires) VALUES (?,?)",id,now+90*86400000);
  sql.exec("DELETE FROM activity WHERE id=?", id);
}
export function pruneMetrics(sql, now = Date.now()) {
  sql.exec("DELETE FROM activity WHERE day<?", daysAgo(89, now));
  sql.exec("DELETE FROM erased_devices WHERE expires<=?",now);
  sql.exec("DELETE FROM erased_accounts WHERE expires<=?",now);
}
export function recordAccount(sql, id, created, now=Date.now()) {
  if (!validId(id) || !Number.isFinite(created)) throw Error("Invalid account");
  sql.exec("INSERT OR IGNORE INTO accounts (id,created) SELECT ?,? WHERE NOT EXISTS (SELECT 1 FROM erased_accounts WHERE id=? AND expires>?)", id, created,id,now);
}
export function removeAccount(sql, id, now=Date.now()) {
  if (!validId(id)) throw Error("Invalid account");
  sql.exec("INSERT OR REPLACE INTO erased_accounts (id,expires) VALUES (?,?)",id,now+86400000);
  sql.exec("DELETE FROM accounts WHERE id=?", id);
}
export function metricSnapshot(sql, now = Date.now()) {
  pruneMetrics(sql, now);
  const since = daysAgo(29, now), end = dayAt(now);
  const rows = [...sql.exec("SELECT event, COUNT(DISTINCT id) AS devices FROM activity WHERE day>=? GROUP BY event",since)];
  const counts = Object.fromEntries([...EVENTS].map(event => [event, 0]));
  for (const r of rows) if (EVENTS.has(r.event)) counts[r.event] = r.devices;
  const [{total}] = [...sql.exec("SELECT COUNT(*) AS total FROM accounts")];
  const [{returned}] = [...sql.exec("SELECT COUNT(*) AS returned FROM (SELECT id FROM activity WHERE day>=? AND event='app_open' GROUP BY id HAVING COUNT(DISTINCT day)>1)",since)];
  return {since,end,registered:total,counts,returned};
}
