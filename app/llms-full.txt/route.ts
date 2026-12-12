import t from '@/i18n/en.json'
import { origin, patterns, patternTip, patternLesson, patternLength } from '@/lib/site'
import { styles, presets, instruments } from '@/lib/beat'
export const dynamic = 'force-static'
export async function GET() {
  return new Response(
    [
      '# beatmaker',
      origin + '/',
      t.desc,
      t.cost,
      t.lesson,
      t.generateTip,
      t.swingTip,
      t.bar,
      t.fileTip,
      t.storageTip,
      t.shareTip,
      t.shareInfo,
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
