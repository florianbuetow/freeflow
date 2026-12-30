import { createReadStream, existsSync, statSync } from 'node:fs'
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http'
import { extname, normalize, resolve, sep } from 'node:path'
import {
  CollaborationRooms,
  createCollaborationMiddleware,
} from '../collaboration/collaborationServer.js'
import { attachYjsRooms } from '../collaboration/yjsRoomServer.js'
import { createRenderMiddleware } from '../export/renderServer.js'
import { createBillingHandler } from '../workspace/billing/handler.js'
import { PortalDatabase } from '../workspace/server/database.js'
import {
  configuredDirectory,
  deploymentDefaults,
} from '../workspace/server/deployment.js'
import { createWorkspaceMiddleware } from '../workspace/server/workspacePlugin.js'

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.zip': 'application/zip',
  '.txt': 'text/plain; charset=utf-8',
  '.gz': 'application/gzip',
  '.tar': 'application/x-tar',
}

export function serveStatic(
  distDir: string,
  request: IncomingMessage,
  response: ServerResponse,
): void {
  const url = new URL(request.url ?? '/', 'http://localhost')
  let rawPath: string
  try {
    rawPath = decodeURIComponent(url.pathname)
  } catch {
    response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' })
    response.end('Bad Request')
    return
  }
  const relativePath =
    rawPath === '/' ? 'index.html' : rawPath.replace(/^\/+/, '')
  const candidate = resolve(distDir, normalize(relativePath))
  if (candidate !== distDir && !candidate.startsWith(distDir + sep)) {
    response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' })
    response.end('Forbidden')
    return
  }
  const isExistingFile = existsSync(candidate) && statSync(candidate).isFile()
  const isAssetOrArtifactPath =
    rawPath !== '/' &&
    (Boolean(extname(relativePath)) ||
      relativePath.startsWith('sources/') ||
      relativePath.startsWith('downloads/') ||
      relativePath.startsWith('assets/'))
  if (!isExistingFile && isAssetOrArtifactPath) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    response.end('Not Found')
    return
  }
  const filePath = isExistingFile ? candidate : resolve(distDir, 'index.html')
  if (!existsSync(filePath)) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    response.end('Build output not found. Run npm run build first.')
    return
  }
  const contentType =
    MIME_TYPES[extname(filePath)] ?? 'application/octet-stream'
  response.writeHead(200, { 'Content-Type': contentType })
  createReadStream(filePath).pipe(response)
}

export function startServer(): void {
  const distDir = resolve(process.cwd(), 'dist')
  const port = process.env.PORT ? Number(process.env.PORT) : 4173
  const host = process.env.HOST ? process.env.HOST : '127.0.0.1'
  const billing = createBillingHandler(process.env)
  const dataDirectory = configuredDirectory(
    process.env.FREEFLOW_DATA_DIR,
    deploymentDefaults.workspaceDataDirectory,
    process.cwd(),
    'FREEFLOW_DATA_DIR',
  )
  const database = new PortalDatabase({ dataDirectory })
  const mailSpoolDirectory = process.env.FREEFLOW_MAIL_SPOOL_DIR
    ? configuredDirectory(
        process.env.FREEFLOW_MAIL_SPOOL_DIR,
        process.env.FREEFLOW_MAIL_SPOOL_DIR,
        process.cwd(),
        'FREEFLOW_MAIL_SPOOL_DIR',
      )
    : undefined

  const middlewares = [
    createWorkspaceMiddleware(database, {
      billing,
      dataDirectory,
      mailSpoolDirectory,
      publicUrl: process.env.FREEFLOW_PUBLIC_URL,
      smtpUrl: process.env.FREEFLOW_SMTP_URL,
      mailFrom: process.env.FREEFLOW_MAIL_FROM,
    }),
    createRenderMiddleware(),
    createCollaborationMiddleware(new CollaborationRooms()),
  ]

  const server = createServer((request, response) => {
    let index = 0
    const next = () => {
      const middleware = middlewares[index++]
      if (middleware) {
        middleware(request, response, next)
      } else {
        serveStatic(distDir, request, response)
      }
    }
    next()
  })

  attachYjsRooms(server)
  server.listen(port, host, () => {
    console.log(`Freeflow server listening at http://${host}:${port}`)
  })
}

if (import.meta.url === `file://${process.argv[1]}`) {
  startServer()
}
