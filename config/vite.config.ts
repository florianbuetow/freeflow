import { bundleNotices } from '../scripts/vite/bundleNotices.js'
import { apiReference } from '../scripts/vite/apiReference.js'
import { resolve, relative, isAbsolute } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { exampleDownloads } from '../scripts/vite/exampleDownloads.js'
import { createBillingHandler } from '../src/workspace/billing/handler.js'
import { workspacePlugin } from '../src/workspace/server/workspacePlugin.js'
import { renderPlugin } from '../src/export/renderServer.js'
import { collaborationPlugin } from '../src/collaboration/collaborationServer.js'
import {
  configuredDirectory,
  deploymentDefaults,
  githubOAuthSettings,
  optionalPublicUrl,
} from '../src/workspace/server/deployment.js'

function operatorId(value: string | undefined) {
  if (value === undefined) return undefined
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)))
    throw new Error(
      'FREEFLOW_SUPPORT_OPERATOR_USER_ID must be a positive numeric account ID',
    )
  return Number(value)
}

const workspaceDataDirectory = configuredDirectory(
  process.env.FREEFLOW_DATA_DIR,
  deploymentDefaults.workspaceDataDirectory,
  process.cwd(),
  'FREEFLOW_DATA_DIR',
)
const mailSpoolDirectory = !process.env.FREEFLOW_MAIL_SPOOL_DIR
  ? undefined
  : configuredDirectory(
      process.env.FREEFLOW_MAIL_SPOOL_DIR,
      process.env.FREEFLOW_MAIL_SPOOL_DIR,
      process.cwd(),
      'FREEFLOW_MAIL_SPOOL_DIR',
    )
const privateDirectories = [workspaceDataDirectory, mailSpoolDirectory]
  .filter((v): v is string => !!v && v !== ':memory:')
  .map((p) => resolve(p))
for (const directory of privateDirectories) {
  for (const publicRoot of ['public', 'dist']) {
    const path = relative(resolve(publicRoot), directory)
    if (!path || (!path.startsWith('..') && !isAbsolute(path)))
      throw new Error(
        'Private workspace data must be outside public and dist directories',
      )
  }
}
export default defineConfig({
  build: { license: { fileName: 'bundled-licenses.json' } },
  cacheDir: 'node_modules/.vite-freeflow-site',
  server: {
    fs: {
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem,key,p12,pfx,cer,der}',
        '.npmrc',
        '.yarnrc.yml',
        '**/.git/**',
        '**/workspace.sqlite*',
        '**/*.eml',
        ...privateDirectories.map((path) => path + '/**'),
      ],
    },
  },
  plugins: [
    bundleNotices('site'),
    apiReference(),
    react(),
    collaborationPlugin(),
    renderPlugin(),
    workspacePlugin({
      billing: createBillingHandler(),
      dataDirectory: workspaceDataDirectory,
      publicUrl: optionalPublicUrl(process.env.FREEFLOW_PUBLIC_URL),
      github: githubOAuthSettings(process.env),
      mailFrom: process.env.FREEFLOW_MAIL_FROM,
      smtpUrl: process.env.FREEFLOW_SMTP_URL,
      mailSpoolDirectory,
      supportOperatorUserId: operatorId(
        process.env.FREEFLOW_SUPPORT_OPERATOR_USER_ID,
      ),
    }),
    exampleDownloads(),
  ],
})
