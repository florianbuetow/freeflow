import type { ComponentProps } from 'react'

export function Button({ className, ...props }: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      data-slot="button"
      className={[
        'inline-flex items-center justify-center rounded-md px-3 py-2 text-sm font-medium focus-visible:outline-2 disabled:pointer-events-none disabled:opacity-50',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    />
  )
}
