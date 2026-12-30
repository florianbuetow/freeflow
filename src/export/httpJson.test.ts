import { Readable } from 'node:stream'
import { expect, it } from 'vitest'
import { readJsonBody } from './httpJson'
it('preserves graph labels split across HTTP chunk boundaries', async () => {
  const text = '節点 ◆',
    bytes = Buffer.from(JSON.stringify({ text }))
  const chunks = Array.from(bytes, (n) => Buffer.from([n]))
  expect(await readJsonBody(Readable.from(chunks), bytes.length)).toEqual({
    text,
  })
  await expect(
    readJsonBody(Readable.from(chunks), bytes.length - 1),
  ).rejects.toThrow('too large')
})
it('reports malformed UTF-8 before parsing graph data', async () => {
  await expect(
    readJsonBody(Readable.from([Buffer.from([34, 255, 34])]), 50),
  ).rejects.toThrow('not valid JSON')
})
