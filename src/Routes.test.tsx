import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import Routes from './Routes'
import { pageSelection, rememberedSelection } from './routing/pageSelection'
vi.mock('./ui-showcase/Showcase', () => ({
  default: () => <h1>Components</h1>,
}))
it('uses the same page shell for every section', () => {
  render(<Routes initial={{ demo: 'examples' }} />)
  return screen.findByRole('heading', { name: 'Components' })
})
it.each([
  ['/', 'custom'],
  ['/?editor=components', 'custom'],
  ['/unknown', 'custom'],
  ['/components/', 'custom'],
  ['/examples', 'examples'],
  ['/examples/?example=auto-layout', 'examples'],
  ['/workspace/support', 'workspace'],
  ['/examples/node-resizer', 'native:node-resizer'],
  ['/examples/unknown', 'custom'],
  ['/rooms/native/alpha', 'native:collaboration'],
  ['/rooms/yjs/beta', 'example:collaborative'],
])('opens %s in the component page', (path, demo) =>
  expect(pageSelection(new URL(path, 'http://localhost')).demo).toBe(demo),
)
it('passes an incoming invitation to the workspace without retaining its secret in browser history', () => {
  const selection = pageSelection(
    new URL('http://localhost/workspace/invite?token=sample'),
  )
  expect(selection.workspace).toBe('/workspace/invite?token=sample')
  expect(rememberedSelection(selection).workspace).toBe('/workspace/dashboard')
})

it.each(['auto-layout', 'shapes', 'copy-paste', 'dagre-tree', 'custom-edges'])(
  'opens %s in the shared examples browser',
  (example) => {
    expect(
      pageSelection(new URL('http://localhost/examples?example=' + example)),
    ).toEqual({ demo: 'examples', example })
  },
)

it('retains shared room IDs and discards malformed room parameters', () => {
  const route = (query: string) =>
    pageSelection(
      new URL('http://localhost/examples?example=collaborative&room=' + query),
    )
  expect(route('My-room_3').room).toBe('My-room_3')
  expect(route('bad%20room')).not.toHaveProperty('room')
  expect(
    pageSelection(new URL('http://localhost/examples?example=missing')).example,
  ).toBeUndefined()
})

it('remembers public selections while stripping private navigation targets', () => {
  const example = { demo: 'examples', example: 'shapes' }
  expect(rememberedSelection(example)).toEqual(example)
  const member = { demo: 'workspace', workspace: '/workspace/team' }
  expect(rememberedSelection(member)).toEqual(member)
  for (const key of ['returnTo', 'redirectTo']) {
    expect(
      rememberedSelection({
        ...member,
        workspace: '/workspace/sign-in?' + key + '=secret',
      }).workspace,
    ).toBe('/workspace/dashboard')
  }
})
