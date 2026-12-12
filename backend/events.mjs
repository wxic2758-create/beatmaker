// Anonymous measurement. Never accept customer identifiers or a free-text payload.
const fields = new Set('tool tool_id capability operation action format retry reason code error probe duration duration_ms plan tier product where moment offer variant experiment source state value unit step status result type cta test'.split(' '))
const rates = new Map()
function allowed(request) {
  const key = request.headers.get('x-shipsite-qa-visit') || request.headers.get('CF-Connecting-IP') || 'local'
  const now = Date.now()
  const slot = rates.get(key)
  if (slot && now < slot.until) return ++slot.count <= 100
  if (rates.size >= 4096) rates.delete(rates.keys().next().value)
  rates.set(key, {count: 1, until: now + 60000})
  return true
}
export async function events(request, env) {
  const reply = status => Response.json({ok: status < 300}, {status, headers:{'Cache-Control':'no-store'}})
  if (request.method !== 'POST') return reply(405)
  const origin = request.headers.get('Origin')
  if (origin && origin !== new URL(request.url).origin) return reply(403)
  if (!allowed(request)) return reply(429)
  if (+request.headers.get('content-length') > 8192) return reply(413)
  let body
  try {
    const text = await request.text()
    if (text.length > 8192) return reply(413)
    body = JSON.parse(text)
  } catch {return reply(400)}
  const {name,path,props} = body || {}
  if (typeof name !== 'string' || !/^[a-z][a-z0-9_]{1,39}$/.test(name) || ['purchase','refund','checkout_started'].includes(name)) return reply(400)
  const page = typeof path === 'string' && /^\/[a-z0-9/_-]{0,128}$/i.test(path) ? path : '/'
  const clean = {}
  for (const [k,v] of Object.entries(props || {})) {
    if (!fields.has(k)) continue
    if (typeof v === 'boolean' || Number.isFinite(v) || (typeof v === 'string' && /^[a-z0-9_.:/ -]{0,90}$/i.test(v))) clean[k] = v
  }
  try {
    const id = 'evt_' + crypto.randomUUID().replaceAll('-','').slice(0,16)
    await env.DB.batch([
      env.DB.prepare("INSERT INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES(?,?,?,?,?,'')").bind(id,name,page,JSON.stringify(clean),new Date().toISOString()),
      env.DB.prepare('DELETE FROM shipsite_events WHERE occurred_at < ?').bind(new Date(Date.now()-90*86400000).toISOString())
    ])
    return reply(200)
  } catch {return reply(503)}
}
