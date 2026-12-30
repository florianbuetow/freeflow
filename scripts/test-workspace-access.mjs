import assert from 'node:assert/strict'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build, preview } from 'vite'
import {
  demoDownloads,
  exampleDownloads,
  nativePreviewFeatures,
  templateDownloads,
} from '../src/export/downloadCatalog.ts'

const tempDirectory = await mkdtemp(join(tmpdir(), 'freeflow-downloads-'))
const outDir = join(tempDirectory, 'dist')
const configFile = resolve(import.meta.dirname, '../config/vite.config.ts')
const expected = new Set([
  ...demoDownloads,
  ...exampleDownloads,
  ...templateDownloads,
  ...nativePreviewFeatures.filter((feature) => feature !== 'collaboration'),
])
process.env.FREEFLOW_DATA_DIR = ':memory:'
process.env.FREEFLOW_BILLING_MODE = 'local'
process.env.FREEFLOW_SMTP_URL = ''
process.env.FREEFLOW_MAIL_SPOOL_DIR = ''

let server
try {
  await build({
    root: resolve(import.meta.dirname, '..'),
    configFile,
    logLevel: 'error',
    build: { outDir },
  })
  const files = await readdir(join(outDir, 'downloads'))
  assert.deepEqual(
    new Set(files),
    new Set([...expected].map((id) => `freeflow-${id}.zip`)),
  )

  server = await preview({
    root: resolve(import.meta.dirname, '..'),
    configFile,
    build: { outDir },
    preview: { host: '127.0.0.1', port: 0 },
  })
  const address = server.httpServer.address()
  assert.ok(address && typeof address !== 'string')
  const origin = 'http://127.0.0.1:' + address.port

  for (const id of expected) {
    const url = `${origin}/downloads/freeflow-${id}.zip`
    const head = await fetch(url, { method: 'HEAD', redirect: 'manual' })
    assert.equal(head.status, 200, `${id} HEAD`)
    assert.equal(head.headers.get('content-type'), 'application/zip')
    const get = await fetch(url, { redirect: 'manual' })
    assert.equal(get.status, 200, `${id} GET`)
    assert.equal(
      Buffer.from(await get.arrayBuffer()).readUInt32LE(0),
      0x04034b50,
      `${id} ZIP signature`,
    )
  }
  console.log(`Verified anonymous access to ${expected.size} project archives.`)
} finally {
  await server?.close()
  await rm(tempDirectory, { recursive: true, force: true })
}
