'use client'
import { useEffect, useRef, type ReactNode, type ButtonHTMLAttributes } from 'react'
import { X } from 'lucide-react'
import { type Copy } from '@/lib/locales'
export function Logo({ href }: { href: string }) {
  return (
    <a className="logo" href={href} dir="ltr">
      <svg width="37" height="36" viewBox="0 0 37 36" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="brand">
            <stop stopColor="#9774ff" />
            <stop offset="1" stopColor="#d8a9ff" />
          </linearGradient>
        </defs>
        <path
          d="M3 15v6M10.5 9v18M18 3v30M25.5 11v14M33 15v6"
          stroke="url(#brand)"
          strokeLinecap="round"
          strokeWidth="5"
        />
      </svg>
      beatmaker
    </a>
  )
}
export function Icon({
  title,
  children,
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { title: string }) {
  return (
    <button aria-label={title} title={title} className={'icon ' + className} {...rest}>
      {children}
    </button>
  )
}
export function Modal({
  title,
  close,
  t,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  t: Copy
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      aria-labelledby="modalTitle"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="sheet">
        <div className="between">
          <h2 id="modalTitle">{title}</h2>
          <Icon title={t.close} onClick={close}>
            <X />
          </Icon>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Drum({ index }: { index: number }) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {
        [
          <g key="kick">
            <circle cx="12" cy="11" r="8.7" />
            <circle cx="12" cy="11" r="5.7" />
            <path d="M5.5 17 3 21m15.5-4 2.5 4M12 13v8m-2 0h4" />
          </g>,
          <g key="snare">
            <ellipse cx="12" cy="8.5" rx="9.5" ry="3.3" />
            <path d="M2.5 8.5v7c0 4.5 19 4.5 19 0v-7M4 11l3.5 6.5 4.5-5.7 4.6 5.7L20 11M10 7l8-5" />
          </g>,
          <g key="hat">
            <path d="M12 3v3m0 5v9m-4 1 4-2 4 2M2 10l8-3h4l8 3H2Zm1 3h18" />
          </g>,
          <g key="open">
            <path d="M12 2v3m0 4v11m-4 1 4-2 4 2M2 11l7-5 4-1 8 1-19 5Zm1 3h18" />
          </g>,
          <g key="clap">
            <path d="M7.8 13 5.4 8.8c-.8-1.5 1.2-2.6 2.1-1.2l2.9 4.1-2.7-5c-.8-1.5 1.4-2.5 2.2-1.2l3.2 5.1-2.2-4.3c-.7-1.4 1.4-2.3 2.2-1l3.9 6.5.4-2.4c.3-1.6 2.4-1.5 2.4.2v4.8a6.5 6.5 0 0 1-11.5 4.2l-4.5-6c-.9-1.3.7-2.5 1.9-1.4L8 13.6M16 2l.5 1.6m4 .1-1.3 1.6M3 5l-1.5-1" />
          </g>,
          <g key="perc" transform="rotate(32,12,12)">
            <rect x="7" y="2" width="10" height="20" rx="4" />
            <path d="M7 8h10M7 16h10M10 11v.2m4 1.7v.2" />
          </g>,
        ][index]
      }
    </svg>
  )
}
export function Slider({
  label,
  value,
  max = 100,
  onChange,
  disabled = false,
}: {
  label: string
  disabled?: boolean
  value: number
  max?: number
  onChange: (n: number) => void
}) {
  return (
    <input
      disabled={disabled}
      aria-label={label}
      type="range"
      min={0}
      max={max}
      value={value}
      onChange={(e) => onChange(+e.target.value)}
      style={{ backgroundSize: (100 * value) / max + '% 4px, 100% 4px' }}
    />
  )
}
