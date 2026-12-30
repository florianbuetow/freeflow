// @vitest-environment node
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { afterEach, describe, expect, it } from 'vitest'
import { serveStatic } from './main'

const tempDirs: string[] = []

async function makeDist(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'freeflow-server-test-'))
  tempDirs.push(dir)
  return dir
}

function invoke(
  distDir: string,
  url: string,
): Promise<{
  status: number
  headers: Record<string, string>
  body: string
}> {
  return new Promise((resolve) => {
    let status = 0
    let headers: Record<string, string> = {}
    const stream = new PassThrough()
    const chunks: Buffer[] = []
    stream.on('data', (chunk: Buffer) => chunks.push(chunk))
    stream.on('end', () => {
      resolve({
        status,
        headers,
        body: Buffer.concat(chunks).toString('utf8'),
      })
    })
    const response = Object.assign(stream, {
      writeHead(code: number, hdrs?: Record<string, string>) {
        status = code
        headers = hdrs ?? {}
        return response
      },
    }) as unknown as ServerResponse
    const request = { url } as IncomingMessage
    serveStatic(distDir, request, response)
  })
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  )
})

describe('serveStatic', () => {
  it('serves SPA routes, static files, and returns 404 for missing artifacts', async () => {
    const distDir = await makeDist()
    await writeFile(join(distDir, 'index.html'), '<html>ok</html>', 'utf8')
    await mkdir(join(distDir, 'sources'), { recursive: true })
    await writeFile(join(distDir, 'sources/notice.txt'), 'license text', 'utf8')

    const home = await invoke(distDir, '/')
    expect(home.status).toBe(200)
    expect(home.headers['Content-Type']).toContain('text/html')
    expect(home.body).toBe('<html>ok</html>')

    const spaRoute = await invoke(distDir, '/flow-studio')
    expect(spaRoute.status).toBe(200)
    expect(spaRoute.body).toBe('<html>ok</html>')

    const asset = await invoke(distDir, '/sources/notice.txt')
    expect(asset.status).toBe(200)
    expect(asset.headers['Content-Type']).toContain('text/plain')
    expect(asset.body).toBe('license text')

    const missingArchive = await invoke(distDir, '/sources/missing.tar.gz')
    expect(missingArchive.status).toBe(404)

    const missingAsset = await invoke(distDir, '/assets/missing.js')
    expect(missingAsset.status).toBe(404)

    const badEncoding = await invoke(distDir, '/%E0%A4%A')
    expect(badEncoding.status).toBe(400)

    const traversal = await invoke(distDir, '/..%2f..%2fetc/passwd')
    expect(traversal.status).toBe(403)
  })

  it('returns 404 when build output index.html is absent', async () => {
    const emptyDist = await makeDist()
    const result = await invoke(emptyDist, '/')
    expect(result.status).toBe(404)
    expect(result.body).toContain('Build output not found')
  })
})
