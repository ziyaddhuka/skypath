import type { ReactNode } from 'react'

interface MessageProps {
  tone: 'neutral' | 'error'
  title: string
  children?: ReactNode
  action?: { label: string; onClick: () => void }
}

/** Full-width message for the idle, empty and error states of the results area. */
export function Message({ tone, title, children, action }: MessageProps) {
  return (
    <div className={`message message--${tone}`} role={tone === 'error' ? 'alert' : undefined}>
      <h2 className="message__title">{title}</h2>
      {children && <div className="message__body">{children}</div>}
      {action && (
        <button type="button" className="message__action" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  )
}

/** Placeholder cards shaped like results, so the page does not jump when they arrive. */
export function ResultsSkeleton() {
  return (
    <div className="skeleton" role="status" aria-live="polite">
      <span className="visually-hidden">Searching for flights…</span>
      {[0, 1, 2].map((index) => (
        <div key={index} className="skeleton__card" aria-hidden="true">
          <div className="skeleton__line skeleton__line--wide" />
          <div className="skeleton__line" />
          <div className="skeleton__line skeleton__line--short" />
        </div>
      ))}
    </div>
  )
}
