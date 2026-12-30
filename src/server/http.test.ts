import { Readable } from 'node:stream'
import type { ServerResponse } from 'node:http'
import { describe, expect, it } from 'vitest'
import { HttpError, isRecord, readJsonBody, sendJson } from './http'

describe('server http helpers', () => {
  it('validates plain records', () => {
    expect(isRecord({ a: 1 })).toBe(true)
    expect(isRecord(null)).toBe(false)
    expect(isRecord([])).toBe(false)
    expect(isRecord('text')).toBe(false)
  })

  it('reads valid, empty, oversized, and invalid JSON bodies', async () => {
    expect(await readJsonBody(Readable.from(['{"ok":true}']), 100)).toEqual({
      ok: true,
    })
    expect(await readJsonBody(Readable.from([]), 100)).toEqual({})
    await expect(
      readJsonBody(Readable.from(['{"a":"too-long"}']), 4),
    ).rejects.toMatchObject({ status: 413 })
    await expect(
      readJsonBody(Readable.from(['{broken']), 100),
    ).rejects.toMatchObject({ status: 400 })
  })

  it('writes JSON responses and exposes HttpError status', () => {
    const err = new HttpError('Denied', 403)
    expect(err.status).toBe(403)
    expect(err.message).toBe('Denied')
    let status = 0
    let body = ''
    const response = {
      writeHead(code: number) {
        status = code
      },
      end(chunk: string) {
        body = chunk
      },
    } as unknown as ServerResponse
    sendJson(response, 201, { created: true })
    expect(status).toBe(201)
    expect(body).toBe('{"created":true}')
  })
})
