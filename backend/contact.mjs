export async function contact(request, env) {
  const reply = (ok, status) => Response.json({ ok }, { status, headers: { 'Cache-Control': 'no-store' } })
  if (request.method !== 'POST') return reply(false, 405)
  const origin = new URL(request.url).origin
  if (request.headers.get('Origin') && request.headers.get('Origin') !== origin) return reply(false, 403)
  if (Number(request.headers.get('Content-Length')) > 40000) return reply(false, 413)
  let data
  try {
    const text = await request.text()
    if (text.length > 40000) return reply(false, 413)
    data = JSON.parse(text)
  } catch {
    return reply(false, 400)
  }
  const { email, message, name = '' } = data ?? {}
  if (
    typeof email !== 'string' ||
    email.length > 320 ||
    !/^\S+@\S+\.\S+$/.test(email) ||
    typeof message !== 'string' ||
    !message.trim() ||
    message.length > 8000 ||
    typeof name !== 'string' ||
    name.length > 200
  )
    return reply(false, 422)
  try {
    await env.DB.prepare('INSERT INTO shipsite_contact_messages(id,path,payload,created_at) VALUES(?,?,?,?)')
      .bind(
        'msg_' + crypto.randomUUID().replaceAll('-', '').slice(0, 16),
        '/contact/',
        JSON.stringify({ name, email, message }),
        new Date().toISOString(),
      )
      .run()
    return reply(true, 201)
  } catch {
    return reply(false, 503)
  }
}
