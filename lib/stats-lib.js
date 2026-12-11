// أثمان — أدوات مشتركة لنقطتي الإحصاءات (Cloudflare Pages Functions + D1).
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS visitors(vid TEXT PRIMARY KEY, first_day TEXT NOT NULL, last_day TEXT NOT NULL, country TEXT, device TEXT, os TEXT, riwaya TEXT, installed INTEGER NOT NULL DEFAULT 0, opens INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS daily(day TEXT NOT NULL, vid TEXT NOT NULL, standalone INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day, vid))`,
  `CREATE TABLE IF NOT EXISTS counts(day TEXT NOT NULL, name TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day, name, detail))`,
  `CREATE INDEX IF NOT EXISTS visitors_first ON visitors(first_day)`
];
let ready = false;
export async function ensureSchema(db) {
  if (ready) return;
  await db.batch(SCHEMA.map((sql) => db.prepare(sql)));
  ready = true;
}
export const today = (d = new Date()) => d.toISOString().slice(0, 10);
export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
}
// مقارنة في زمن ثابت حتى لا يُستنتج المفتاح من زمن الرد.
export function sameKey(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}
