// The counter only accepts action names. Daily deduplication stays in this browser.
type EventName =
  | 'visit'
  | 'draft_loaded'
  | 'play'
  | 'edit'
  | 'save'
  | 'copy'
  | 'share'
  | 'card'
  | 'remix'
  | 'remix_edit'
  | 'open'
  | 'reply_open'
  | 'listen'
  | 'mix'
  | 'stems'
  | 'pattern'
  | 'free_complete'
  | 'studio_prompt'
  | 'studio_interest'
  | 'studio_first'

type Count = EventName | 'first_visit' | 'next_day_visit' | 'first_edit' | 'next_day_edit' | 'share_action'
type Daily = { day: number; firstVisit?: number; firstEdit?: number; actions: Count[] }
const key = 'bm.actions.1'
let memory: Daily | undefined

function record(day: number): Daily {
  let last = memory
  try {
    const data = JSON.parse(localStorage.getItem(key) || 'null')
    if (data && Array.isArray(data.actions) && Number.isInteger(data.day)) last = data
  } catch {}
  if (last?.day === day) return last
  return { day, firstVisit: last?.firstVisit, firstEdit: last?.firstEdit, actions: [] }
}

export function track(event: EventName) {
  if (location.hostname !== 'freebeatstudio.com' || navigator.doNotTrack === '1') return
  const day = Math.floor(Date.now() / 86400000) // UTC, matching D1's daily counters
  const state = record(day)
  if (state.actions.includes(event)) return
  const events: Count[] = [event]
  if (!state.actions.includes('visit')) {
    if (event !== 'visit') events.unshift('visit')
    if (state.firstVisit === undefined) {
      state.firstVisit = day
      events.push('first_visit')
    } else if (state.firstVisit === day - 1) events.push('next_day_visit')
  }
  if (event === 'edit') {
    if (state.firstEdit === undefined) {
      state.firstEdit = day
      events.push('first_edit')
    } else if (state.firstEdit === day - 1) events.push('next_day_edit')
  }
  if ((event === 'copy' || event === 'share' || event === 'card') && !state.actions.includes('share_action'))
    events.push('share_action')
  state.actions.push(...events)
  memory = state
  try {
    localStorage.setItem(key, JSON.stringify(state))
  } catch {}
  for (const action of events) {
    void fetch('/api/count', {
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true,
      body: action,
    }).catch(() => {})
  }
}
