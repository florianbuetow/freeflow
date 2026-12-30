import { afterEach, describe, expect, it, vi } from 'vitest'
import { routePageWheel } from './pageWheel'

function dispatch(scope: string, pane: boolean, options: WheelEventInit = {}) {
  const section = document.createElement('section')
  section.id = scope
  const surface = document.createElement('div')
  if (pane) surface.className = 'freeflow__pane'
  section.append(surface)
  document.body.append(section)
  const graphWheel = vi.fn()
  surface.addEventListener('wheel', graphWheel)
  document.addEventListener('wheel', routePageWheel, {
    capture: true,
    passive: false,
  })
  const event = new WheelEvent('wheel', {
    bubbles: true,
    cancelable: true,
    ...options,
  })
  surface.dispatchEvent(event)
  return {
    reachesGraph: graphWheel.mock.calls.length === 1,
    browserScroll: !event.defaultPrevented,
  }
}
afterEach(() => {
  document.removeEventListener('wheel', routePageWheel, true)
  document.body.replaceChildren()
})
describe('hosted canvas wheel gestures', () => {
  it('lets the browser scroll over the playground', () => {
    expect(dispatch('playground', true)).toEqual({
      reachesGraph: false,
      browserScroll: true,
    })
  })
  it.each([{ ctrlKey: true }, { metaKey: true }])(
    'delivers intentional zoom to the graph',
    (key) => {
      expect(dispatch('playground', true, key)).toEqual({
        reachesGraph: true,
        browserScroll: false,
      })
    },
  )
  it.each([
    ['library', true],
    ['playground', false],
  ] as const)('leaves other wheel targets alone', (scope, pane) => {
    expect(dispatch(scope, pane)).toEqual({
      reachesGraph: true,
      browserScroll: true,
    })
  })
})
