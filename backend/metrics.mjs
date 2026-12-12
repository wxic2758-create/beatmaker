const events = new Set([
  'visit',
  'first_visit',
  'next_day_visit',
  'draft_loaded',
  'play',
  'edit',
  'first_edit',
  'next_day_edit',
  'save',
  'share_action',
  'copy',
  'share',
  'card',
  'remix',
  'remix_edit',
  'open',
  'listen',
  'mix',
  'stems',
  'pattern',
  'free_complete',
  'studio_prompt',
  'studio_interest',
  'studio_first',
  'reply_open',
])
export async function count(request, env) {
  const reply = (status) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })
  if (request.method !== 'POST') return reply(405)
  if (request.headers.get('Origin') !== new URL(request.url).origin) return reply(403)
  if (request.headers.get('DNT') === '1') return reply(204)
  if (Number(request.headers.get('Content-Length') ?? Infinity) > 16) return reply(413)
  const event = await request.text()
  if (!events.has(event)) return reply(400)
  try {
    await env.DB.prepare(
      "INSERT INTO beat_events(day,event,total) VALUES(date('now'),?,1) ON CONFLICT(day,event) DO UPDATE SET total=total+1",
    )
      .bind(event)
      .run()
    return reply(204)
  } catch {
    return reply(503)
  }
}
