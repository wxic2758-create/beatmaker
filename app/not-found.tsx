import t from '@/i18n/en.json'
export const metadata = { title: t.missing + ' | beatmaker', robots: { index: false } }
export default function Missing() {
  return (
    <html lang="en">
      <body>
        <main className="wrap article">
          <h1>404 · {t.missing}</h1>
          <a href="/">{t.back}</a>
        </main>
      </body>
    </html>
  )
}
