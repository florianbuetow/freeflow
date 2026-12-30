import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { Graph } from '../freeflow/canvas/model'
import { ServerImagePreview } from './ServerImagePreview'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function response(version: string) {
  return new Response(
    JSON.stringify({ png: 'data:image/png;base64,' + version, svg: '<svg/>' }),
  )
}

it('debounces graph edits, discards late results, and recovers after failure', async () => {
  vi.useFakeTimers()
  const pending: Array<(response: Response) => void> = []
  const fetchImage = vi.fn(
    (_url: string, _request: { body: string }) =>
      new Promise<Response>((resolve) => pending.push(resolve)),
  )
  vi.stubGlobal('fetch', fetchImage)
  const graph: Graph = {
    nodes: [
      {
        id: 'moving',
        x: 0,
        y: 0,
        width: 100,
        height: 50,
        label: 'Moving node',
        color: '#ffffff',
        kind: 'rectangle',
      },
    ],
    edges: [],
  }
  const { rerender } = render(<ServerImagePreview graph={graph} />)
  const moveNode = (x: number) => ({
    ...graph,
    nodes: [{ ...graph.nodes[0], x }],
  })
  const settle = () => act(() => vi.advanceTimersByTimeAsync(250))
  await settle()
  expect(fetchImage).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('status')).toHaveTextContent('Rendering preview')
  for (const x of [1, 2, 3]) {
    rerender(<ServerImagePreview graph={moveNode(x)} />)
    await act(() => vi.advanceTimersByTimeAsync(50))
  }
  expect(fetchImage).toHaveBeenCalledTimes(1)
  await settle()
  expect(fetchImage).toHaveBeenCalledTimes(2)
  expect(JSON.parse(fetchImage.mock.calls[1][1].body).graph.nodes[0].x).toBe(3)
  await act(async () => pending[1](response('new')))
  await act(async () => pending[0](response('old')))
  expect(screen.getByAltText('Server-rendered graph')).toHaveAttribute(
    'src',
    'data:image/png;base64,new',
  )
  expect(screen.getByRole('link', { name: 'Download SVG' })).toHaveAttribute(
    'download',
    'graph.svg',
  )

  rerender(<ServerImagePreview graph={moveNode(4)} />)
  await settle()
  await act(async () => pending[2](new Response(null, { status: 503 })))
  expect(screen.getByRole('alert')).toHaveTextContent('Server rendering failed')
  expect(screen.queryByRole('link', { name: 'Download PNG' })).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Retry rendering' }))
  await settle()
  await act(async () => pending[3](response('recovered')))
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByRole('link', { name: 'Download PNG' })).toHaveAttribute(
    'href',
    'data:image/png;base64,recovered',
  )
})
