import type { ServerResponse } from 'node:http'

export class HttpError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'HttpError'
    this.status = status
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export async function readJsonBody(
  request: AsyncIterable<Uint8Array | string>,
  maximumBytes: number,
): Promise<unknown> {
  const chunks: Buffer[] = []
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let length = 0
  for await (const chunk of request) {
    const bytes = Buffer.from(chunk)
    length += bytes.length
    if (length > maximumBytes) {
      throw new HttpError('Request body is too large', 413)
    }
    chunks.push(bytes)
  }
  if (length === 0) return {}
  try {
    return JSON.parse(decoder.decode(Buffer.concat(chunks, length))) as unknown
  } catch {
    throw new HttpError('Request body is not valid JSON', 400)
  }
}

export function sendJson(
  response: ServerResponse,
  status: number,
  value: unknown,
): void {
  response.writeHead(status, { 'Content-Type': 'application/json' })
  response.end(JSON.stringify(value))
}
