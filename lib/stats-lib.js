// أثمان — أدوات مشتركة لنقاط الإحصاءات (Cloudflare Pages Functions + D1).
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS visitors(vid TEXT PRIMARY KEY, first_day TEXT NOT NULL, last_day TEXT NOT NULL, country TEXT, device TEXT, os TEXT, riwaya TEXT, installed INTEGER NOT NULL DEFAULT 0, opens INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS daily(day TEXT NOT NULL, vid TEXT NOT NULL, standalone INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day, vid))`,
  `CREATE TABLE IF NOT EXISTS counts(day TEXT NOT NULL, name TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day, name, detail))`,
  `CREATE INDEX IF NOT EXISTS visitors_first ON visitors(first_day)`,
  // مفتاح لوحة التحكم: تُخزَّن بصمته فقط (لا المفتاح نفسه)، ويغيّره صاحب اللوحة من اللوحة.
  `CREATE TABLE IF NOT EXISTS admin_key(id INTEGER PRIMARY KEY CHECK(id = 1), salt TEXT NOT NULL, hash TEXT NOT NULL, updated TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT)`
];

// المفتاح الأول الذي سُلّم لصاحب اللوحة (بصمته فقط). يتوقف تلقائيًا بمجرد تغيير المفتاح من اللوحة.
export const BOOTSTRAP = {
  salt: '00e1c30d78112b74ca65bbf760d29557',
  hash: 'c9c4a9ce864d022985ba78f026d44fca62a2ddd824a476284ebd469f7579c2d0'
};

// تعديلات تُطبَّق مرة واحدة على قاعدة قائمة.
const MIGRATIONS = [
  ['v43-legacy-column', ['ALTER TABLE visitors ADD COLUMN legacy TEXT'], true],
  // زيارات الاختبار التي أُرسلت عند تجربة النشر يوم 2026-12-11.
  ['v43-remove-test-visits', [
    `DELETE FROM visitors WHERE vid IN ('qa000000000000000000', '3k2g6s0w0n586q0c3y170g18')`,
    `DELETE FROM daily WHERE vid IN ('qa000000000000000000', '3k2g6s0w0n586q0c3y170g18')`,
    `DELETE FROM counts WHERE name = 'open' AND detail = ''`
  ]]
];

let ready = false;
export async function ensureSchema(db) {
  if (ready) return;
  await db.batch(SCHEMA.map((sql) => db.prepare(sql)));
  const done = new Set(((await db.prepare('SELECT k FROM meta').all()).results || []).map((r) => r.k));
  for (const [name, sqls, tolerant] of MIGRATIONS) {
    if (done.has(name)) continue;
    try { await db.batch(sqls.map((sql) => db.prepare(sql))); }
    catch (e) { if (!tolerant) throw e; } // العمود موجود سلفًا مثلًا
    await db.prepare('INSERT OR IGNORE INTO meta(k, v) VALUES(?1, ?2)').bind(name, new Date().toISOString()).run();
  }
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
export async function fingerprint(salt, key) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + key));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export function newSalt() {
  const b = new Uint8Array(16); crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// نطاقات اللوحة المسموح لها بقراءة الإحصاءات.
export function adminCors(request, env, methods = 'GET, OPTIONS') {
  const origin = request.headers.get('origin') || '';
  const allowed = (env.ADMIN_ORIGIN || 'https://athman-admin.pages.dev').split(',').map((s) => s.trim());
  return allowed.includes(origin)
    ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': methods, 'access-control-max-age': '86400', vary: 'origin' }
    : { vary: 'origin' };
}

// المفتاح صحيح إذا طابق: المفتاح المحفوظ في القاعدة (بعد أي تغيير)، أو المفتاح الأول
// ما دام لم يُغيَّر، أو مفتاح الطوارئ ADMIN_KEY إن وُضع في إعدادات Cloudflare.
export async function isAdmin(request, env) {
  const key = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!key || key.length > 200) return false;
  if (env.ADMIN_KEY && sameKey(key, env.ADMIN_KEY)) return true;
  const row = await env.DB.prepare('SELECT salt, hash FROM admin_key WHERE id = 1').first();
  const ref = row || env.BOOTSTRAP_OVERRIDE || BOOTSTRAP;
  return sameKey(await fingerprint(ref.salt, key), ref.hash);
}
