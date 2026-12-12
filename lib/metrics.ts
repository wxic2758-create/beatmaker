// Counts only. No URLs, link contents, session IDs, project names or referrers.
type EventName =
  | 'play'
  | 'edit'
  | 'save'
  | 'return'
  | 'copy'
  | 'share'
  | 'card'
  | 'remix'
  | 'open'
  | 'listen'
  | 'mix'
  | 'stems'
  | 'pattern'
  | 'reply'
const seen = new Set<string>()
export function track(event: EventName) {
  if (location.hostname !== 'freebeatstudio.com' || navigator.doNotTrack === '1' || seen.has(event)) return
  seen.add(event)
  void fetch('/api/count', {
    method: 'POST',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    keepalive: true,
    body: event,
  }).catch(() => {})
}
