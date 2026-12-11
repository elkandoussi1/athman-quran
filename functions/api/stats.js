// أثمان — قراءة الإحصاءات للوحة التحكم: GET /api/stats?days=30
// محمية بمفتاح الإدارة ADMIN_KEY (متغيّر سري في إعدادات Cloudflare).
import { ensureSchema, today, json, sameKey } from '../../lib/stats-lib.js';

function cors(request, env) {
  const origin = request.headers.get('origin') || '';
  const allowed = (env.ADMIN_ORIGIN || 'https://athman-admin.pages.dev').split(',').map((s) => s.trim());
  return allowed.includes(origin)
    ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization', 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-max-age': '86400', vary: 'origin' }
    : { vary: 'origin' };
}

export const onRequestOptions = ({ request, env }) => new Response(null, { status: 204, headers: cors(request, env) });

export async function onRequestGet({ request, env }) {
  const headers = cors(request, env);
  if (!env.ADMIN_KEY) return json({ ok: false, error: 'admin-key-missing' }, 503, headers);
  const key = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!sameKey(key, env.ADMIN_KEY)) return json({ ok: false, error: 'unauthorized' }, 401, headers);
  if (!env.DB) return json({ ok: false, error: 'no-db' }, 503, headers);
  await ensureSchema(env.DB);
  const db = env.DB;

  const days = Math.min(365, Math.max(1, Number(new URL(request.url).searchParams.get('days')) || 30));
  const end = today();
  const start = today(new Date(Date.now() - (days - 1) * 864e5));
  const all = async (sql, ...args) => (await db.prepare(sql).bind(...args).all()).results || [];
  const one = async (sql, ...args) => (await db.prepare(sql).bind(...args).first()) || {};

  const [periodUsers, totals, todayRow, newToday, active, fresh, opens, installs, riwaya, devices, os, countries, features, details, appUsers] = await Promise.all([
    one(`SELECT COUNT(DISTINCT vid) AS n FROM daily WHERE day BETWEEN ?1 AND ?2`, start, end),
    one(`SELECT COUNT(*) AS users, SUM(installed) AS installed, SUM(opens) AS opens FROM visitors`),
    one(`SELECT COUNT(*) AS active, SUM(standalone) AS app FROM daily WHERE day = ?1`, end),
    one(`SELECT COUNT(*) AS n FROM visitors WHERE first_day = ?1`, end),
    all(`SELECT day, COUNT(*) AS n FROM daily WHERE day BETWEEN ?1 AND ?2 GROUP BY day`, start, end),
    all(`SELECT first_day AS day, COUNT(*) AS n FROM visitors WHERE first_day BETWEEN ?1 AND ?2 GROUP BY first_day`, start, end),
    all(`SELECT day, SUM(n) AS n FROM counts WHERE name = 'open' AND day BETWEEN ?1 AND ?2 GROUP BY day`, start, end),
    all(`SELECT day, SUM(n) AS n FROM counts WHERE name = 'install' AND day BETWEEN ?1 AND ?2 GROUP BY day`, start, end),
    all(`SELECT riwaya AS k, COUNT(*) AS n FROM visitors WHERE last_day BETWEEN ?1 AND ?2 GROUP BY riwaya ORDER BY n DESC`, start, end),
    all(`SELECT device AS k, COUNT(*) AS n FROM visitors WHERE last_day BETWEEN ?1 AND ?2 GROUP BY device ORDER BY n DESC`, start, end),
    all(`SELECT os AS k, COUNT(*) AS n FROM visitors WHERE last_day BETWEEN ?1 AND ?2 GROUP BY os ORDER BY n DESC`, start, end),
    all(`SELECT country AS k, COUNT(*) AS n FROM visitors WHERE last_day BETWEEN ?1 AND ?2 GROUP BY country ORDER BY n DESC LIMIT 12`, start, end),
    all(`SELECT name AS k, SUM(n) AS n FROM counts WHERE day BETWEEN ?1 AND ?2 AND name <> 'open' GROUP BY name ORDER BY n DESC`, start, end),
    all(`SELECT name, detail AS k, SUM(n) AS n FROM counts WHERE day BETWEEN ?1 AND ?2 AND name IN ('read','surah','listen','tafsir','recite') AND detail <> '' GROUP BY name, detail ORDER BY n DESC`, start, end),
    all(`SELECT day, SUM(standalone) AS n FROM daily WHERE day BETWEEN ?1 AND ?2 GROUP BY day`, start, end)
  ]);

  const series = [];
  const map = (rows) => Object.fromEntries(rows.map((r) => [r.day, r.n]));
  const A = map(active), F = map(fresh), O = map(opens), I = map(installs), P = map(appUsers);
  for (let i = days - 1; i >= 0; i--) {
    const d = today(new Date(Date.now() - i * 864e5));
    series.push({ day: d, active: A[d] || 0, new: F[d] || 0, opens: O[d] || 0, installs: I[d] || 0, app: P[d] || 0 });
  }
  const top = (name, limit = 8) => details.filter((r) => r.name === name).slice(0, limit).map(({ k, n }) => ({ k, n }));
  const sum = (key) => series.reduce((s, r) => s + r[key], 0);

  return json({
    ok: true, generated: new Date().toISOString(), days, start, end,
    totals: { users: totals.users || 0, installed: totals.installed || 0, opens: totals.opens || 0 },
    today: { active: todayRow.active || 0, app: todayRow.app || 0, new: newToday.n || 0 },
    period: { active: periodUsers.n || 0, new: sum('new'), opens: sum('opens'), installs: sum('installs') },
    series, riwaya, devices, os, countries, features,
    top: { read: top('read'), surah: top('surah', 10), listen: top('listen'), tafsir: top('tafsir'), recite: top('recite') }
  }, 200, headers);
}
