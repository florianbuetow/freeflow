import { forwardRef, type ComponentPropsWithoutRef } from 'react'

export const BaseNode = forwardRef<
  HTMLDivElement,
  ComponentPropsWithoutRef<'div'>
>(function BaseNode({ className, tabIndex = 0, ...props }, ref) {
  return (
    <div
      ref={ref}
      tabIndex={tabIndex}
      className={classes('ff-ui-base-node', className)}
      {...props}
    />
  )
})

export const BaseNodeHeader = forwardRef<
  HTMLElement,
  ComponentPropsWithoutRef<'header'>
>(function BaseNodeHeader({ className, ...props }, ref) {
  return (
    <header
      ref={ref}
      className={classes('ff-ui-base-node-header', className)}
      {...props}
    />
  )
})

export const BaseNodeHeaderTitle = forwardRef<
  HTMLHeadingElement,
  ComponentPropsWithoutRef<'h3'>
>(function BaseNodeHeaderTitle({ className, children, ...props }, ref) {
  return (
    <h3
      ref={ref}
      data-slot="base-node-title"
      className={classes('ff-ui-base-node-title', className)}
      {...props}
    >
      {children}
    </h3>
  )
})

export const BaseNodeContent = forwardRef<
  HTMLDivElement,
  ComponentPropsWithoutRef<'div'>
>(function BaseNodeContent({ className, ...props }, ref) {
  return (
    <div
      ref={ref}
      data-slot="base-node-content"
      className={classes('ff-ui-base-node-content', className)}
      {...props}
    />
  )
})

export const BaseNodeFooter = forwardRef<
  HTMLDivElement,
  ComponentPropsWithoutRef<'div'>
>(function BaseNodeFooter({ className, ...props }, ref) {
  return (
    <div
      ref={ref}
      data-slot="base-node-footer"
      className={classes('ff-ui-base-node-footer', className)}
      {...props}
    />
  )
})

function classes(base: string, custom: string | undefined) {
  return custom ? base + ' ' + custom : base
}
