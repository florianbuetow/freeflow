import { useId, type ReactNode } from 'react'
import './DemoFrame.css'

export function DemoFrame({
  category,
  title,
  description,
  actions,
  children,
}: {
  category: string
  title: string
  description: string
  actions: ReactNode
  children: ReactNode
}) {
  const titleId = useId()

  return (
    <section className="ff-demo-frame" aria-labelledby={titleId}>
      <header className="ff-demo-frame__bar">
        <div className="ff-demo-frame__heading">
          <span>{category}</span>
          <h2 id={titleId}>{title}</h2>
        </div>
        <div className="ff-demo-frame__actions">{actions}</div>
      </header>
      <p className="ff-demo-frame__description">{description}</p>
      <div className="ff-demo-frame__content">{children}</div>
    </section>
  )
}
