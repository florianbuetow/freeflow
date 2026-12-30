import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon, type IconName } from '../freeflow/canvas/Icon'
export function Menu({
  title,
  icon,
  primary = false,
  children,
}: {
  title: string
  icon: IconName
  primary?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const chosen = (event: MouseEvent) => {
      if (
        event.target instanceof Element &&
        ref.current?.contains(event.target) &&
        event.target.closest('.menu-pop button,.menu-pop a')
      )
        setOpen(false)
    }
    window.addEventListener('click', chosen)
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('click', chosen)
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', escape)
    }
  }, [open])
  return (
    <div ref={ref} className="menu-wrap">
      <button
        className={'menu-btn' + (primary ? ' primary' : '')}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Icon name={icon} size={15} />
        {title}
        <Icon name="down" size={12} />
      </button>
      {open && <div className="menu-pop">{children}</div>}
    </div>
  )
}
