// أثمان — تغيير مفتاح لوحة التحكم من اللوحة نفسها: POST /api/key {"key":"المفتاح الجديد"}
// يتطلب المفتاح الحالي في Authorization. تُحفظ بصمة المفتاح الجديد فقط، ويتوقف القديم فورًا.
import { ensureSchema, json, adminCors, isAdmin, fingerprint, newSalt } from '../../lib/stats-lib.js';

const cors = (request, env) => adminCors(request, env, 'POST, OPTIONS');

export const onRequestOptions = ({ request, env }) => new Response(null, { status: 204, headers: cors(request, env) });

export async function onRequestPost({ request, env }) {
  const headers = cors(request, env);
  if (!env.DB) return json({ ok: false, error: 'no-db' }, 503, headers);
  await ensureSchema(env.DB);
  if (!(await isAdmin(request, env))) return json({ ok: false, error: 'unauthorized' }, 401, headers);
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: 'bad-request' }, 400, headers); }
  const key = typeof body?.key === 'string' ? body.key.trim() : '';
  if (key.length < 16 || key.length > 128 || /\s/.test(key)) return json({ ok: false, error: 'weak-key' }, 400, headers);
  const salt = newSalt();
  await env.DB.prepare(`INSERT INTO admin_key(id, salt, hash, updated) VALUES(1, ?1, ?2, ?3)
    ON CONFLICT(id) DO UPDATE SET salt = ?1, hash = ?2, updated = ?3`).bind(salt, await fingerprint(salt, key), new Date().toISOString()).run();
  return json({ ok: true }, 200, headers);
}

export const onRequest = ({ request, env }) => json({ ok: false }, 405, { allow: 'POST', ...cors(request, env) });
