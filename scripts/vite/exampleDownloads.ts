import { readFile, readdir } from 'node:fs/promises'
import { resolve, relative, dirname, sep } from 'node:path'
import { crc32, deflateRawSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import type { Connect, Plugin } from 'vite'
import ts from 'typescript'
import { guides } from '../../src/demos/guides.ts'
import {
  archiveRequest,
  nativePreviewFeatures,
  exampleDownloads as exampleIds,
  demoDownloads,
  templateDownloads,
} from '../../src/export/downloadCatalog.ts'

const project = fileURLToPath(new URL('../../', import.meta.url))
type Entry = { name: Buffer; bytes: number; crc: number; deflated: Buffer }
function entry(name: string, value: string | Buffer): Entry {
  const bytes = Buffer.from(value)
  return {
    name: Buffer.from(name),
    bytes: bytes.length,
    crc: crc32(bytes),
    deflated: deflateRawSync(bytes),
  }
}
// ZIP local and central records share file size, checksum and UTF-8 name fields.
function archive(entries: Entry[]): Buffer {
  const data: Buffer[] = [],
    directory: Buffer[] = []
  let offset = 0
  for (const file of entries) {
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x800, 6)
    local.writeUInt16LE(8, 8)
    local.writeUInt16LE(33, 12)
    local.writeUInt32LE(file.crc, 14)
    local.writeUInt32LE(file.deflated.length, 18)
    local.writeUInt32LE(file.bytes, 22)
    local.writeUInt16LE(file.name.length, 26)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50)
    central.writeUInt16LE(20, 4)
    local.copy(central, 6, 4, 30)
    central.writeUInt32LE(offset, 42)
    data.push(local, file.name, file.deflated)
    directory.push(central, file.name)
    offset += local.length + file.name.length + file.deflated.length
  }
  const index = Buffer.concat(directory),
    end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(index.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...data, index, end])
}
interface SourceFile {
  file: Entry
  imports: string[]
  content: string
}
async function projectFiles(
  dir: string,
  files = new Map<string, SourceFile>(),
) {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const path = resolve(dir, item.name)
    if (item.isDirectory()) {
      if (item.name !== 'assets') await projectFiles(path, files)
      continue
    }
    if (
      !/\.(tsx?|css)$/.test(item.name) ||
      /\.test\.|^test-setup\.ts$|^main\.tsx$/.test(item.name)
    )
      continue
    const content = await readFile(path, 'utf8')
    files.set(path, {
      file: entry(relative(project, path).split(sep).join('/'), content),
      content,
      imports: path.endsWith('.css')
        ? []
        : ts
            .preProcessFile(content, true, true)
            .importedFiles.map((i) => i.fileName),
    })
  }
  return files
}
function reachableFiles(
  files: Map<string, SourceFile>,
  roots: string[],
  layeredStyles: boolean,
) {
  const packages = new Set<string>()
  const seen = new Set<string>(),
    entries: Entry[] = []
  function visit(path: string) {
    if (seen.has(path)) return
    seen.add(path)
    const source = files.get(path)
    if (!source) throw new Error('Missing example source ' + path)
    entries.push(
      layeredStyles &&
        path === resolve(project, 'src/freeflow/canvas/Canvas.css')
        ? entry(
            'src/freeflow/canvas/Canvas.css',
            '@layer freeflow {\n' + source.content + '\n}',
          )
        : source.file,
    )
    for (const name of source.imports) {
      if (!name.startsWith('.')) {
        if (!name.startsWith('node:'))
          packages.add(
            name
              .split('/')
              .slice(0, name.startsWith('@') ? 2 : 1)
              .join('/'),
          )
        continue
      }
      const base = resolve(dirname(path), name.replace(/\.js$/, '')),
        target = [
          base,
          base + '.ts',
          base + '.tsx',
          resolve(base, 'index.ts'),
        ].find((p) => files.has(p))
      if (!target)
        throw new Error('Unresolved example import ' + name + ' from ' + path)
      visit(target)
    }
  }
  roots.forEach((root) => visit(resolve(project, 'src', root)))
  return { entries, packages }
}
const ids = new Set<string>([
  ...demoDownloads,
  ...templateDownloads,
  ...exampleIds,
  ...nativePreviewFeatures.filter((feature) => feature !== 'collaboration'),
])
const tailwindVersion = '4.3.5'
const tailwindLayers = '@layer theme, base, freeflow, components, utilities;'

function nextProject(id: string) {
  return [
    entry(
      'app/layout.tsx',
      `import type { ReactNode } from 'react'
import './globals.css'
import { cn } from '@/lib/utils'

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body className={cn('min-h-screen bg-background text-foreground')}>{children}</body></html>
}
`,
    ),
    entry(
      'lib/utils.ts',
      `export { twMerge as cn } from 'tailwind-merge'
`,
    ),
    entry(
      'app/page.tsx',
      `'use client'
import WorkflowEditor from '../src/workflow-editor/WorkflowEditor'

export default function Page() {
  return <WorkflowEditor mode="${id}" standalone />
}
`,
    ),
    entry(
      'app/globals.css',
      tailwindLayers +
        `
@import "tailwindcss";
@import "../src/index.css" layer(base);
@custom-variant dark (&:where(.dark, .dark *));
@theme inline {
  --color-background: var(--background); --color-foreground: var(--foreground);
  --color-card: var(--card); --color-card-foreground: var(--foreground);
  --color-popover: var(--card); --color-popover-foreground: var(--foreground);
  --color-primary: var(--primary); --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--muted); --color-secondary-foreground: var(--foreground);
  --color-accent: var(--muted); --color-accent-foreground: var(--foreground);
  --color-muted: var(--muted); --color-muted-foreground: var(--muted-foreground);
  --color-border: var(--border); --color-input: var(--border);
  --color-ring: var(--primary); --color-destructive: var(--destructive);
}
:root {
  --background:#fff; --foreground:#2d302c; --card:#fff; --primary:#43583c;
  --primary-foreground:#fff; --muted:#eff2ed; --muted-foreground:#52604f;
  --border:#dce1d7; --destructive:#a5322b;
}
.dark {
  --background:#222622; --foreground:#eee; --card:#292d29; --primary:#b5cda9;
  --primary-foreground:#192218; --muted:#343b33; --muted-foreground:#b5c0b1;
  --border:#4e554f; --destructive:#ffa299;
}
`,
    ),
    entry(
      'postcss.config.mjs',
      'export default { plugins: { "@tailwindcss/postcss": {} } }\n',
    ),
    entry(
      'components.json',
      JSON.stringify(
        {
          $schema: 'https://ui.shadcn.com/schema.json',
          style: 'new-york',
          rsc: true,
          tsx: true,
          tailwind: {
            config: '',
            css: 'app/globals.css',
            baseColor: 'neutral',
            cssVariables: true,
            prefix: '',
          },
          aliases: {
            components: '@/components',
            utils: '@/lib/utils',
            ui: '@/src/workflow-editor/ui',
            lib: '@/lib',
            hooks: '@/hooks',
          },
          iconLibrary: 'lucide',
        },
        null,
        2,
      ),
    ),
  ]
}
async function writeProject(id: string, files: Map<string, SourceFile>) {
  const isTemplate = (templateDownloads as readonly string[]).includes(id)
  const isTailwind = id === 'tailwind'
  const isExample = (exampleIds as readonly string[]).includes(id)
  const nativePreview = nativePreviewFeatures.some(
    (feature) => feature !== 'collaboration' && feature === id,
  )
  const featureFile = nativePreview
    ? 'App.tsx'
    : isTemplate
      ? 'workflow-editor/WorkflowEditor.tsx'
      : isTailwind
        ? 'examples/VariantExamples.tsx'
        : isExample
          ? 'examples/Examples.tsx'
          : 'demos/Demos.tsx'
  const component = nativePreview
    ? `<Example standaloneFeature="${id}" showDownload={false}/>`
    : isTailwind
      ? '<Example mode="tailwind"/>'
      : `<Example standaloneExample="${id}"/>`
  const imported = `import Example from './${featureFile.replace(/\.tsx$/, '')}'`
  const appStyles = isTailwind ? './tailwind.css' : './index.css'
  const main = `import {createRoot} from 'react-dom/client'\nimport '${appStyles}'\n${imported}\nconst root=document.getElementById('root')\nif(!root)throw new Error('Missing application root')\ncreateRoot(root).render(${component})\n`
  const renderer = id === 'server-image',
    collaboration = nativePreview || id === 'collaborative'
  const { entries: source, packages } = reachableFiles(
    files,
    [
      'index.css',
      featureFile,
      ...(renderer ? ['export/renderServer.ts'] : []),
      ...(collaboration ? ['collaboration/collaborationServer.ts'] : []),
    ],
    isTailwind || isTemplate,
  )
  const lock = JSON.parse(
    await readFile(resolve(project, 'package-lock.json'), 'utf8'),
  )
  const version = (name: string) => {
    const v = lock.packages['node_modules/' + name]?.version
    if (!v) throw new Error('Missing locked version for ' + name)
    return v
  }
  const devDependencies = Object.fromEntries(
    [
      ...(isTemplate ? [] : ['vite', '@vitejs/plugin-react']),
      'typescript',
      '@types/node',
      '@types/react',
      '@types/react-dom',
      ...(renderer ? ['@playwright/test'] : []),
      ...(packages.has('ws') ? ['@types/ws'] : []),
      ...[...packages]
        .filter(
          (name) =>
            name.startsWith('d3-') &&
            lock.packages['node_modules/@types/' + name],
        )
        .map((name) => '@types/' + name),
    ].map((name) => [name, version(name)]),
  )
  const manifest = {
    name: 'freeflow-' + id,
    license: 'MIT',
    version: '1.0.0',
    private: true,
    type: 'module',
    engines: { node: '>=24' },
    scripts: isTemplate
      ? {
          dev: 'next dev',
          build: 'next build',
          start: 'next start',
        }
      : {
          dev: 'vite',
          build: 'tsc --noEmit && vite build',
          preview: 'vite preview',
        },
    dependencies: {
      react: version('react'),
      'react-dom': version('react-dom'),
      ...(isTemplate ? { next: '16.5.0', 'tailwind-merge': '3.7.3' } : {}),
      ...Object.fromEntries(
        [...packages]
          .filter((name) => !Object.hasOwn(devDependencies, name))
          .map((name) => [name, version(name)]),
      ),
    },
    devDependencies: {
      ...devDependencies,
      ...(isTemplate ? { '@tailwindcss/postcss': tailwindVersion } : {}),
      ...(isTailwind ? { '@tailwindcss/vite': tailwindVersion } : {}),
      ...(isTemplate || isTailwind ? { tailwindcss: tailwindVersion } : {}),
    },
  }
  const plugins = [
    'react()',
    ...(isTailwind ? ['tailwindcss()'] : []),
    ...(renderer ? ['renderPlugin()'] : []),
    ...(collaboration ? ['collaborationPlugin()'] : []),
  ]
  const config =
    [
      "import {defineConfig} from 'vite'",
      "import react from '@vitejs/plugin-react'",
      ...(isTailwind ? ["import tailwindcss from '@tailwindcss/vite'"] : []),
      ...(renderer
        ? ["import {renderPlugin} from './src/export/renderServer.ts'"]
        : []),
      ...(collaboration
        ? [
            "import {collaborationPlugin} from './src/collaboration/collaborationServer.ts'",
          ]
        : []),
      'export default defineConfig({build:{license:{fileName:"THIRD-PARTY-NOTICES.txt"}},plugins:[' +
        plugins.join(',') +
        ']})',
    ].join('\n') + '\n'
  const tsconfig = {
    compilerOptions: {
      target: 'ES2023',
      module: 'ESNext',
      moduleResolution: 'Bundler',
      jsx: 'react-jsx',
      strict: true,
      allowImportingTsExtensions: true,
      skipLibCheck: true,
      noEmit: true,
      types: isTemplate ? ['node'] : ['vite/client', 'node'],
      ...(isTemplate
        ? {
            lib: ['DOM', 'DOM.Iterable', 'ESNext'],
            allowJs: true,
            incremental: true,
            esModuleInterop: true,
            resolveJsonModule: true,
            isolatedModules: true,
            plugins: [{ name: 'next' }],
            paths: { '@/*': ['./*'] },
          }
        : {}),
    },
    include: isTemplate
      ? [
          'src',
          'app',
          'lib',
          'next-env.d.ts',
          '.next/types/**/*.ts',
          '.next/dev/types/**/*.ts',
        ]
      : ['src', 'vite.config.ts'],
    ...(isTemplate ? { exclude: ['node_modules'] } : {}),
  }
  const frontend = isTemplate
    ? nextProject(id)
    : [
        entry('src/main.tsx', main),
        entry('vite.config.ts', config),
        entry(
          'index.html',
          '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Freeflow</title></head><body style="margin:0"><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>',
        ),
        ...(isTailwind
          ? [
              entry(
                'src/tailwind.css',
                tailwindLayers +
                  '\n@import "tailwindcss";\n.example-canvas { height: 100dvh; }\n',
              ),
            ]
          : []),
      ]
  const start = isTemplate
    ? 'Run `npm run build && npm start` for production. The entry point is app/page.tsx.'
    : 'Run `npm run build` to type-check and create the production bundle. The entry point is src/main.tsx.'
  const providerHelp =
    id === 'ai'
      ? '\n\nIn Settings, configure the complete OpenAI-compatible chat and image endpoints. The browser calls the provider directly, so it must allow cross-origin requests. The editor keeps the key in memory for the active page.'
      : ''
  const layoutSources = [
    ...(packages.has('elkjs')
      ? [
          'ELK is available under EPL 2.0. If your build ships ELK, preserve its notices and license and identify the corresponding sources.',
          'https://github.com/kieler/elkjs/tree/4ef2a1def157aab8a5ba6ae0807f888c982f8f7d',
          'https://github.com/eclipse-elk/elk/tree/v0.12.2',
        ]
      : []),
    ...(packages.has('libavoid-js')
      ? [
          'If your build ships libavoid, include the LGPL notice and license. Supply corresponding sources at the distribution site and allow recipients to rebuild and replace the library. Keep the WebAssembly asset replaceable.',
          'https://github.com/Aksem/libavoid-js/tree/463f313458eecc7da6ba6cb703049832573edda8',
          'https://github.com/Aksem/adaptagrams/tree/v1.0.9',
        ]
      : []),
  ].join('\n')
  return archive([
    ...source,
    ...(Object.hasOwn(guides, id)
      ? [
          entry(
            'GUIDE.md',
            '# ' +
              id +
              '\n\n' +
              guides[id as keyof typeof guides].steps
                .map((step, i) => i + 1 + '. ' + step)
                .join('\n\n') +
              '\n\nImplementation: ' +
              guides[id as keyof typeof guides].file +
              '\n',
          ),
        ]
      : []),
    ...frontend,
    entry('LICENSE', await readFile(resolve(project, 'LICENSE'), 'utf8')),
    ...(packages.has('elkjs') || packages.has('libavoid-js')
      ? [entry('layout-sources.txt', layoutSources)]
      : []),
    entry('package.json', JSON.stringify(manifest, null, 2)),
    entry('tsconfig.json', JSON.stringify(tsconfig, null, 2)),
    entry(
      'README.md',
      `# Freeflow ${id}\n\nRun \`npm install\` and \`npm run dev\` using Node.js 24 or newer. ${start} Edit src/${featureFile} to change the example.${renderer ? '\n\nInstall Chromium with `npx playwright install chromium` for server-side PNG rendering.' : ''}${providerHelp}\n\nThis source archive excludes installed dependencies. Review package.json and preserve dependency notices when distributing a build.${layoutSources ? ' See layout-sources.txt before hosting a build.' : ''}\n`,
    ),
  ])
}
export function exampleDownloads(): Plugin {
  const serve: Connect.NextHandleFunction = (request, response, next) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      next()
      return
    }
    let id: string | undefined
    try {
      id = archiveRequest(request.url ?? '/')
    } catch {
      response.writeHead(400)
      response.end('Invalid download path')
      return
    }
    if (!id || !ids.has(id)) {
      next()
      return
    }
    const name = id
    void projectFiles(resolve(project, 'src'))
      .then((files) => writeProject(name, files))
      .then((bytes) => {
        response.writeHead(200, {
          'Content-Type': 'application/zip',
          'Content-Length': bytes.length,
          'Content-Disposition':
            'attachment; filename="freeflow-' + name + '.zip"',
          'Cache-Control': 'no-cache',
        })
        response.end(request.method === 'HEAD' ? undefined : bytes)
      }, next)
  }
  return {
    name: 'freeflow-example-downloads',
    configureServer(server) {
      server.middlewares.use(serve)
    },
    async generateBundle() {
      const source = await projectFiles(resolve(project, 'src'))
      for (const id of ids) {
        this.emitFile({
          type: 'asset',
          fileName: 'downloads/freeflow-' + id + '.zip',
          source: await writeProject(id, source),
        })
      }
    },
  }
}
