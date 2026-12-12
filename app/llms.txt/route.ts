import t from '@/i18n/en.json'
import { origin, patterns } from '@/lib/site'
import { styles } from '@/lib/beat'
import { tools, toolSlugs } from '@/lib/studio-tools'

export const dynamic = 'force-static'
export async function GET() {
  return new Response(
    [
      '# beatmaker',
      '> ' + t.desc,
      '## Studio',
      '- [Drum machine](' + origin + '/)',
      ...toolSlugs.map((key) => '- [' + tools[key].heading + '](' + origin + '/' + key + '/)'),
      ...patterns.map((p, i) => '- [' + styles[i][1] + '](' + origin + '/' + p + '/)'),
      '## Documentation',
      '- [Full guide](' + origin + '/llms-full.txt)',
      '- [Pricing](' + origin + '/pricing/)',
      '- [Privacy](' + origin + '/privacy/)',
      '- [About beatmaker](' + origin + '/about/)',
    ].join('\n\n'),
    { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
  )
}
