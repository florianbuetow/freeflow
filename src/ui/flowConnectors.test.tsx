import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { AnimatedSvgEdge } from './index'

it('ties each arrowhead to its own edge and keeps its direction when motion is disabled', () => {
  const path = 'M0 0L40 25'
  const { container, rerender } = render(
    <svg>
      <AnimatedSvgEdge
        path={path}
        color="red"
        duration="2s"
        style={{}}
        motion="none"
      />
      <AnimatedSvgEdge
        path={path}
        color="blue"
        duration="1s"
        style={{}}
        lineStyle="dotted"
        motion="chevrons"
      />
    </svg>,
  )
  const [first, second] = [
    ...container.querySelectorAll('g.ff-ui-animated-edge'),
  ]
  expect(first.querySelector('animateMotion')).toBeNull()
  for (const group of [first, second]) {
    expect(
      group.querySelector('.freeflow__edge-path')?.getAttribute('marker-end'),
    ).toBe('url(#' + group.querySelector('marker')?.id + ')')
  }
  expect(first.querySelector('marker')?.id).not.toBe(
    second.querySelector('marker')?.id,
  )
  expect(second.querySelector('animateMotion')).toHaveAttribute(
    'rotate',
    'auto',
  )
  expect(second.querySelector('.freeflow__edge-path')).toHaveAttribute(
    'stroke-dasharray',
    '1 6',
  )
  rerender(
    <svg>
      <AnimatedSvgEdge
        path={path}
        color="blue"
        duration="1s"
        style={{}}
        lineStyle="dashed"
        motion="stream"
      />
    </svg>,
  )
  expect(container.querySelector('.freeflow__edge-path')).toHaveAttribute(
    'stroke-dasharray',
    '8 6',
  )
  expect(container.querySelector('.freeflow__edge-path')).toHaveClass(
    'ff-flow-march',
  )
  expect(container.querySelector('.ff-flow-march')).toHaveStyle({
    '--ff-flow-offset': '-56px',
  })
})
