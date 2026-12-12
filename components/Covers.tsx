import { useEffect, useRef, useState } from 'react'
import { cover, styles } from '@/lib/beat'

export const thumbnail = (index: number) => '/covers/thumb/' + styles[index][0] + '.webp'

export function HeroCover({ index }: { index: number }) {
  const cat = index === 0
  return (
    <img
      className="art"
      alt=""
      fetchPriority="high"
      src={cover(index)}
      srcSet={
        cat
          ? '/covers/thumb/lofi-hero.webp 1104w, /covers/thumb/lofi-retina.webp 1620w, ' +
            cover(index) +
            ' 2172w'
          : undefined
      }
      sizes={cat ? '(max-width: 600px) 540px, (max-width: 760px) 720px, 90vw' : undefined}
      data-cat={cat}
    />
  )
}

// Browser lazy-loading can fetch the entire library well before it is visible.
export function LibraryCover({ index }: { index: number }) {
  const ref = useRef<HTMLImageElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    if (!window.IntersectionObserver) {
      setNear(true)
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setNear(true)
        observer.disconnect()
      },
      { rootMargin: '60px' },
    )
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  return (
    <>
      <img ref={ref} alt="" fetchPriority="low" loading="lazy" src={near ? thumbnail(index) : undefined} />
      <noscript>
        <img alt="" loading="lazy" src={thumbnail(index)} />
      </noscript>
    </>
  )
}
