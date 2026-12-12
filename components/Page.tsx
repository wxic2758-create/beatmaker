import t from '@/i18n/en.json'
import {
  heading,
  description,
  patternTip,
  patternLesson,
  patternLength,
  info,
  patterns,
  origin,
  type Info,
} from '@/lib/site'
import { pathFor } from '@/lib/locales'
import { styles } from '@/lib/beat'
import Studio from './Studio'
import InfoPage from './InfoPage'
import { Logo } from './ui'
import { toolFor, tools } from '@/lib/studio-tools'

export default function Page({ slug }: { slug: string }) {
  const home = pathFor(),
    url = origin + pathFor(slug),
    index = patterns.indexOf(slug)
  const key = toolFor(slug)
  const tool = !slug || index >= 0 || !!key
  const name = heading(t, slug)
  const faqs: readonly (readonly string[])[] = key
    ? tools[key].faq
    : [
        index >= 0
          ? [t.patternHow.replace('{style}', styles[index][1]), patternLesson(t, index)]
          : [t.how, t.lesson],
        [t.generateHow, t.generateTip],
        [t.swingHow, t.swingTip],
        [t.length, index >= 0 ? patternLength(t, index) : t.bar],
        [t.files, t.fileTip],
        [t.storage, t.storageTip],
        [t.shareHow, t.shareTip],
      ]
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': origin + '/#website', name: 'beatmaker', url: origin + '/' },
      {
        '@type': slug === 'about' ? 'AboutPage' : slug === 'contact' ? 'ContactPage' : 'WebPage',
        '@id': url + '#webpage',
        url,
        name,
        description: description(t, slug),
        inLanguage: 'en',
        isPartOf: { '@id': origin + '/#website' },
        ...(tool ? { mainEntity: { '@id': url + '#app' } } : {}),
      },
      ...(tool
        ? [
            {
              '@type': 'WebApplication',
              '@id': url + '#app',
              name: 'beatmaker · ' + name,
              url,
              applicationCategory: 'MultimediaApplication',
              operatingSystem: 'Web',
              inLanguage: 'en',
              description: description(t, slug),
              featureList: [
                ...(key ? [tools[key].heading] : []),
                t.mix + ' (WAV)',
                t.stems + ' (ZIP)',
                t.pattern + ' (MIDI)',
                t.remix,
              ],
              isAccessibleForFree: true,
              offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
              image: origin + '/social/' + styles[Math.max(0, index)][0] + '.jpg',
            },
            {
              '@type': 'ItemList',
              '@id': url + '#library',
              name: t.library,
              itemListElement: patterns.map((path, i) => ({
                '@type': 'ListItem',
                position: i + 1,
                name: heading(t, path),
                url: origin + pathFor(path),
              })),
            },
          ]
        : []),
      ...(key
        ? [
            {
              '@type': 'FAQPage',
              '@id': url + '#faq',
              mainEntity: faqs.map(([name, text]) => ({
                '@type': 'Question',
                name,
                acceptedAnswer: { '@type': 'Answer', text },
              })),
            },
            {
              '@type': 'HowTo',
              name: 'How to use the ' + name.toLowerCase(),
              step: tools[key].steps.map((text) => ({ '@type': 'HowToStep', text })),
            },
          ]
        : []),
      ...(index >= 0 || key
        ? [
            {
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: t.studio, item: origin + home },
                { '@type': 'ListItem', position: 2, name, item: url },
              ],
            },
          ]
        : []),
    ],
  }
  return (
    <html lang="en">
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replaceAll('<', '\\u003c') }}
        />
        <a className="skip" href="#main">
          {t.skip}
        </a>
        {tool ? (
          <Studio
            t={t}
            slug={slug}
            initial={Math.max(0, index)}
            guideTitle={name}
            tip={index >= 0 ? patternTip(t, index) : undefined}
          >
            {faqs.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </Studio>
        ) : (
          <InfoPage t={t} slug={slug as Info} />
        )}
        <footer>
          <div className="wrap">
            <Logo href={home} />
            <div>
              {info.map((s) => (
                <a key={s} href={pathFor(s)}>
                  {t[s]}
                </a>
              ))}
            </div>
          </div>
        </footer>
      </body>
    </html>
  )
}
