import type { Page } from '@playwright/test'
import react from '@vitejs/plugin-react'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { createServer } from 'vite'

export async function openTemplateFixture(page: Page, mode: 'workflow' | 'ai') {
  const workspace = process.cwd()
  const directory = await mkdtemp(resolve(tmpdir(), 'freeflow-template-'))
  await writeFile(
    resolve(directory, 'index.html'),
    '<div id="root"></div><script type="module" src="/main.tsx"></script>',
  )
  await writeFile(
    resolve(directory, 'main.tsx'),
    `import {createRoot} from 'react-dom/client'
import WorkflowEditor from 'freeflow-src/workflow-editor/WorkflowEditor'
import 'freeflow-src/index.css'
const root=document.getElementById('root')
if(!root)throw new Error('Missing fixture root')
createRoot(root).render(<WorkflowEditor mode="${mode}" standalone/>)
`,
  )
  const server = await createServer({
    root: directory,
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    plugins: [react()],
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        'freeflow-src': resolve(workspace, 'src'),
        react: resolve(workspace, 'node_modules/react'),
        'react-dom': resolve(workspace, 'node_modules/react-dom'),
      },
    },
    server: {
      host: '127.0.0.1',
      port: 0,
      fs: { allow: [workspace, directory] },
    },
  })
  await server.listen()
  const address = server.httpServer?.address()
  if (!address || typeof address === 'string')
    throw new Error('Template fixture server has no TCP address')
  try {
    await page.goto(`http://127.0.0.1:${address.port}/`)
  } catch (error) {
    await server.close()
    await rm(directory, { recursive: true, force: true })
    throw error
  }
  return async () => {
    await server.close()
    await rm(directory, { recursive: true, force: true })
  }
}
