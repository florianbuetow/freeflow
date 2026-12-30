import { bundleNotices } from './vite/bundleNotices.ts'
import { dirname } from 'node:path'
import { build } from 'vite'
import react from '@vitejs/plugin-react'
import {
  appendFile,
  chmod,
  copyFile,
  mkdir,
  readFile,
  writeFile,
} from 'node:fs/promises'
const quiet =
  process.argv.includes('--quiet') ||
  process.env.npm_lifecycle_event === 'prepare'
await build({
  configFile: false,
  publicDir: false,
  logLevel: quiet ? 'error' : 'info',
  plugins: [bundleNotices('library'), react()],
  build: {
    license: { fileName: 'bundled-licenses.json' },
    outDir: 'dist/library',
    lib: {
      entry: {
        index: 'src/freeflow/index.ts',
        ui: 'src/ui/index.ts',
        'flow-studio': 'src/flow-studio/index.ts',
      },
      formats: ['es'],
      fileName: (_format, name) => name + '.js',
      cssFileName: 'style',
    },
    rollupOptions: { external: ['react', 'react-dom', 'react/jsx-runtime'] },
  },
})
await build({
  configFile: false,
  publicDir: false,
  logLevel: quiet ? 'error' : 'info',
  ssr: { noExternal: true },
  build: {
    emptyOutDir: false,
    outDir: 'dist/library',
    ssr: true,
    lib: {
      entry: { cli: 'src/cli/index.ts' },
      formats: ['es'],
      fileName: (_format, name) => name + '.js',
    },
    rollupOptions: {
      external: [/^node:/],
      output: { banner: '#!/usr/bin/env node' },
    },
  },
})
await chmod('dist/library/cli.js', 0o755)
const uiStyles = await readFile('src/ui/styles.css', 'utf8')
await appendFile('dist/library/style.css', `\n${uiStyles}`)
await Promise.all([
  copyFile(
    'src/flow-studio/styles/base.css',
    'dist/library/flow-studio-base.css',
  ),
  copyFile(
    'src/flow-studio/styles/theme.css',
    'dist/library/flow-studio-theme.css',
  ),
  ...[
    'style',
    'flow-studio-base',
    'flow-studio-theme',
    // Emitted component declarations retain relative imports of bundled CSS.
    'types/freeflow/canvas/Canvas',
    'types/freeflow/tokens',
    'types/freeflow/themes/themes',
    'types/ui/stickyNote',
    'types/flow-studio/styles/base',
    'types/flow-studio/styles/theme',
  ].map(async (name) => {
    const declaration = `dist/library/${name}.d.css.ts`
    await mkdir(dirname(declaration), { recursive: true })
    await writeFile(
      declaration,
      'declare const stylesheet: string\nexport default stylesheet\n',
    )
  }),
])
