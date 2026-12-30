import { describe, expect, it } from 'vitest'
import { measuredNodeDimensions } from './useMeasurements'

function dimensions(element: HTMLElement, width: number, height: number) {
  Object.defineProperties(element, {
    offsetWidth: { configurable: true, value: width },
    offsetHeight: { configurable: true, value: height },
  })
}

describe('measuredNodeDimensions', () => {
  it('measures a custom node card instead of its initial canvas wrapper', () => {
    const node = document.createElement('fieldset')
    const visual = document.createElement('div')
    const content = document.createElement('div')
    const card = document.createElement('article')
    card.dataset.measureNode = ''
    content.append(card)
    visual.append(content)
    node.append(visual)
    dimensions(node, 150, 48)
    dimensions(card, 264, 116)

    expect(measuredNodeDimensions(node)).toEqual({ width: 264, height: 116 })
  })

  it('tracks a custom node shrinking and keeps ordinary nodes on wrapper bounds', () => {
    const customNode = document.createElement('fieldset')
    const content = document.createElement('div')
    const card = document.createElement('div')
    card.dataset.measureNode = ''
    content.append(card)
    customNode.append(content)
    dimensions(customNode, 264, 116)
    dimensions(card, 196, 46)

    const ordinaryNode = document.createElement('fieldset')
    ordinaryNode.append(document.createElement('strong'))
    dimensions(ordinaryNode, 184, 92)

    expect(measuredNodeDimensions(customNode)).toEqual({
      width: 196,
      height: 46,
    })
    expect(measuredNodeDimensions(ordinaryNode)).toEqual({
      width: 184,
      height: 92,
    })
  })
})
