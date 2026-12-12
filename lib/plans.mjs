// Shared by the browser, the server ledger and pricing copy. All amounts in USD cents.
export const catalog = Object.freeze({
  currency: 'USD',
  monthly: 499,
  annual: 3990,
  dayProjects: 3,
  freeBars: 16,
  studioBars: 64,
  projects: 20,
  versions: 5,
  kits: 10,
  monthlyPacks: 100,
  freeReset: 'local midnight',
  packReset:
    'each month at the original billing time in UTC, on the last day when the billing date does not exist',
  cancellation:
    'Cancel renewal to keep access until the paid term ends. You can still restore local versions and download saved packs after that.',
})
export const usd = (cents) => '$' + (cents / 100).toFixed(2)
export const annualSavings = catalog.monthly * 12 - catalog.annual
export const pricingSummary =
  'Free WAV, six stems and MIDI for ' +
  catalog.dayProjects +
  ' projects per day. Studio pricing is ' +
  usd(catalog.monthly) +
  ' per month or ' +
  usd(catalog.annual) +
  ' per year for longer arrangements, version history and project packs.'
// A staged introduction. Do not infer enforcement from an offer or grant access from a redirect.
export const rollout = Object.freeze({ meter: true, enforce: false, checkout: false })
