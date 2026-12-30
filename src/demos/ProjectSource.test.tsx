import { Blob as NodeBlob } from 'node:buffer'
import { deflateRawSync } from 'node:zlib'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { ProjectSource } from './ProjectSource'

afterEach(() => vi.unstubAllGlobals())

it('opens the actual source and lets the reader switch between archived files', async () => {
  vi.stubGlobal('Blob', NodeBlob)
  const files = (
    ['src/example.tsx', 'package.json', 'src/config.ts', 'LICENSE'] as const
  ).map((name, index) => {
    const text = Buffer.from(
        index ? '{"name":"freeflow-demo"}' : 'export default 42',
      ),
      data = index ? text : deflateRawSync(text)
    const header = Buffer.alloc(30)
    header.writeUInt32LE(0x04034b50)
    header.writeUInt16LE(index ? 0 : 8, 8)
    header.writeUInt32LE(data.length, 18)
    header.writeUInt32LE(text.length, 22)
    header.writeUInt16LE(name.length, 26)
    return Buffer.concat([header, Buffer.from(name), data])
  })
  const directory = Buffer.alloc(4)
  directory.writeUInt32LE(0x02014b50)
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(new Response(Buffer.concat([...files, directory]))),
  )
  render(<ProjectSource id="test" initialFile="src/example.tsx" />)
  expect(await screen.findByText('export default 42')).toBeInTheDocument()
  expect(screen.getByText('src')).toBeVisible()
  expect(screen.queryByText('LICENSE')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'example.tsx' }))
  expect(screen.getByRole('button', { name: 'example.tsx' })).toHaveAttribute(
    'aria-current',
    'true',
  )
  await userEvent.selectOptions(
    screen.getByLabelText('Project file'),
    'package.json',
  )
  expect(
    await screen.findByText('{"name":"freeflow-demo"}'),
  ).toBeInTheDocument()
})

it('reports failed source downloads inline', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response(null, { status: 403 })),
  )
  render(<ProjectSource id="shapes" initialFile="src/shapes.ts" />)
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not load the source archive',
  )
  expect(screen.queryByLabelText('File contents')).toBeNull()
})

it('reports an invalid archive instead of displaying an HTML response as source', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response('<p>unavailable</p>')),
  )
  render(<ProjectSource id="test" initialFile="index.ts" />)
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Invalid source archive',
  )
})

it.each([
  [4, 0, 'Incomplete source archive'],
  [30, 1, 'Unsupported source archive'],
  [30, 8, 'Unsupported source archive'],
])(
  'rejects invalid archive headers of length %i and flags %i',
  async (length, flags, message) => {
    const bytes = Buffer.alloc(length)
    bytes.writeUInt32LE(0x04034b50)
    if (length >= 8) bytes.writeUInt16LE(flags, 6)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(bytes)))
    render(<ProjectSource id="test" initialFile="index.ts" />)
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
  },
)
