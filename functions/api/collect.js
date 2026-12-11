// أثمان — استقبال الإحصاءات المجهولة: POST /api/collect
// لا يُخزَّن عنوان IP ولا وصف المتصفح؛ الدولة تأتي من Cloudflare (رمز من حرفين).
import { ensureSchema, today, json } from '../../lib/stats-lib.js';

const NAMES = new Set(['open', 'install', 'read', 'surah', 'recite', 'listen', 'tafsir', 'word', 'riwaya', 'search', 'journal']);
const ONE_OF = (v, list, fallback) => (list.includes(v) ? v : fallback);
const clean = (v) => String(v ?? '').replace(/[^\p{L}\p{N}_:.-]/gu, '').slice(0, 40);

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ ok: false, error: 'no-db' }, 503);
  // من الموقع نفسه فقط.
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return json({ ok: false }, 403);
  if (Number(request.headers.get('content-length') || 0) > 8192) return json({ ok: false }, 413);
  let body;
  try { body = await request.json(); } catch { return json({ ok: false }, 400); }
  const vid = String(body?.vid || '');
  if (!/^[a-z0-9]{16,40}$/.test(vid) || !Array.isArray(body.events)) return json({ ok: false }, 400);
  const events = body.events.slice(0, 40).filter((e) => e && NAMES.has(e.n));
  if (!events.length) return json({ ok: true, stored: 0 });

  const day = today();
  const country = clean(request.cf?.country || '').slice(0, 2).toUpperCase() || 'XX';
  const device = ONE_OF(body.device, ['mobile', 'tablet', 'desktop'], 'desktop');
  const os = ONE_OF(body.os, ['android', 'ios', 'windows', 'mac', 'linux', 'other'], 'other');
  const riwaya = ONE_OF(body.riwaya, ['warsh', 'hafs'], 'warsh');
  const standalone = body.standalone ? 1 : 0;
  // من انتقل من العنوان القديم: «app» إن كان قد ثبّت النسخة القديمة، و«web» إن كان يستعملها من المتصفح.
  const legacy = ONE_OF(body.legacy, ['app', 'web'], null);

  // تجميع الأحداث قبل الكتابة: صفّ واحد لكل (اسم، تفصيل) في اليوم.
  const tally = new Map();
  let opens = 0, installed = standalone;
  for (const e of events) {
    const key = e.n + '\u0000' + clean(e.d);
    tally.set(key, (tally.get(key) || 0) + 1);
    if (e.n === 'open') opens++;
    if (e.n === 'install') installed = 1;
  }

  await ensureSchema(env.DB);
  const db = env.DB;
  const stmts = [
    db.prepare(`INSERT INTO visitors(vid, first_day, last_day, country, device, os, riwaya, installed, opens, legacy) VALUES(?1, ?2, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
      ON CONFLICT(vid) DO UPDATE SET last_day = ?2, country = ?3, device = ?4, os = ?5, riwaya = ?6, installed = MAX(installed, ?7), opens = opens + ?8,
        legacy = CASE WHEN legacy = 'app' OR ?9 = 'app' THEN 'app' ELSE COALESCE(?9, legacy) END`)
      .bind(vid, day, country, device, os, riwaya, installed, opens, legacy),
    db.prepare(`INSERT INTO daily(day, vid, standalone) VALUES(?1, ?2, ?3) ON CONFLICT(day, vid) DO UPDATE SET standalone = MAX(standalone, ?3)`)
      .bind(day, vid, standalone)
  ];
  for (const [key, n] of tally) {
    const [name, detail] = key.split('\u0000');
    stmts.push(db.prepare(`INSERT INTO counts(day, name, detail, n) VALUES(?1, ?2, ?3, ?4) ON CONFLICT(day, name, detail) DO UPDATE SET n = n + ?4`).bind(day, name, detail, n));
  }
  await db.batch(stmts);
  return json({ ok: true, stored: events.length });
}

export const onRequest = () => json({ ok: false }, 405, { allow: 'POST' });
