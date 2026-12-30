import type { ServerResponse } from 'node:http'
export async function readJsonBody(
  request: AsyncIterable<Uint8Array | string>,
  maximumBytes: number,
): Promise<unknown> {
  const chunks: Buffer[] = [],
    decoder = new TextDecoder('utf-8', { fatal: true })
  let length = 0
  for await (const chunk of request) {
    const bytes = Buffer.from(chunk)
    length += bytes.length
    if (length > maximumBytes) throw new Error('Request body is too large')
    chunks.push(bytes)
  }
  try {
    return JSON.parse(decoder.decode(Buffer.concat(chunks, length))) as unknown
  } catch (error) {
    throw new Error('Request body is not valid JSON', { cause: error })
  }
}
export function sendJson(
  response: ServerResponse,
  status: number,
  value: unknown,
) {
  response.writeHead(status, { 'Content-Type': 'application/json' })
  response.end(JSON.stringify(value))
}
