export function routePageWheel(event: WheelEvent) {
  if (
    event.target instanceof Element &&
    event.target.closest('.flow-canvas, .freeflow') &&
    !event.target.closest(
      'textarea,select,input,[data-wheel-scroll],.nowheel,.land-card-canvas',
    )
  ) {
    if (event.cancelable) event.preventDefault()
  }
  if (
    event.target instanceof Element &&
    event.target.closest('.landing #playground') &&
    Math.abs(event.deltaY) >= Math.abs(event.deltaX) &&
    !event.ctrlKey &&
    !event.metaKey
  ) {
    event.stopPropagation()
    return
  }
  if (
    event.target instanceof Element &&
    event.target.closest('.ff-world-example')
  ) {
    if (event.target.closest('textarea,select,input,[data-wheel-scroll]'))
      return
    const pane = event.target
      .closest('#playground')
      ?.querySelector('.freeflow__pane')
    if (!pane) return
    if (event.cancelable) event.preventDefault()
    event.stopPropagation()
    pane.dispatchEvent(
      new WheelEvent('wheel', {
        bubbles: true,
        cancelable: true,
        clientX: event.clientX,
        clientY: event.clientY,
        deltaX: event.deltaX,
        deltaY: event.deltaY,
        deltaMode: event.deltaMode,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
      }),
    )
    return
  }
  if (
    !(event.target instanceof Element) ||
    !event.target.closest('.freeflow__pane') ||
    !event.target.closest('#playground')
  )
    return
  if (event.ctrlKey || event.metaKey) {
    if (event.cancelable) event.preventDefault()
  } else if (!event.target.closest('[data-playground="canvas"]')) {
    event.stopPropagation()
  }
}
