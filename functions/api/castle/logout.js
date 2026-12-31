import { json, sessionCookie } from '../../_castle.js';

// POST /api/castle/logout
export async function onRequestPost({ env, request }) {
  const id = /(?:^|;\s*)castle_session=([\w-]+)/.exec(request.headers.get('cookie') ?? '')?.[1];
  if (id && env.DB) await env.DB.prepare('DELETE FROM castle_sessions WHERE id = ?').bind(id).run();
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie('', 0) });
}
