import t from '@/i18n/en.json'
import { origin, patterns, patternTip, patternLesson, patternLength } from '@/lib/site'
import { styles, presets, instruments } from '@/lib/beat'
import { tools, toolSlugs } from '@/lib/studio-tools'
import { pricingSummary } from '@/lib/plans.mjs'
export const dynamic = 'force-static'
export async function GET() {
  return new Response(
    [
      '# beatmaker',
      origin + '/',
      t.desc,
      t.cost,
      pricingSummary,
      t.lesson,
      t.generateTip,
      t.swingTip,
      t.bar,
      t.fileTip,
      t.storageTip,
      t.shareTip,
      t.shareInfo,
      ...toolSlugs.map((key) =>
        [
          '## ' + tools[key].heading,
          origin + '/' + key + '/',
          tools[key].answer,
          ...tools[key].steps,
          tools[key].example,
          ...tools[key].faq.flat(),
        ].join('\n'),
      ),
      '## Patterns',
      '0 = rest, 1 = hit, 2 = soft hit. Read left to right.',
      ...presets.map((b, i) =>
        [
          '### ' + styles[i][1] + ' · ' + b.name,
          origin + '/' + patterns[i] + '/',
          b.bpm + ' BPM · ' + b.swing + '% swing',
          patternTip(t, i),
          patternLesson(t, i),
          patternLength(t, i),
          ...instruments.map((id, r) => t[id] + ' ' + b.grid[r]),
        ].join('\n'),
      ),
    ].join('\n\n'),
    { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
  )
}
