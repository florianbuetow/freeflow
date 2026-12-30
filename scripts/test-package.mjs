import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const consumer = await mkdtemp(join(tmpdir(), 'freeflow-consumer-'))

function run(command, args, cwd = root) {
  return execFileSync(command, args, {
    cwd,
    env: { ...process.env, npm_config_cache: join(consumer, '.npm-cache') },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}

try {
  run('npm', ['run', 'build:library'])
  const packed = JSON.parse(
    run('npm', [
      'pack',
      '--json',
      '--ignore-scripts',
      '--pack-destination',
      consumer,
    ]),
  )
  if (!Array.isArray(packed) || typeof packed[0]?.filename !== 'string') {
    throw new Error('npm pack did not return a tarball filename')
  }
  if (
    !packed[0].files.some(
      (file) => file.path === 'dist/library/THIRD-PARTY-NOTICES.txt',
    )
  ) {
    throw new Error('Missing bundled dependency notices in npm package')
  }
  if (!packed[0].files.some((file) => file.path === 'dist/library/cli.js')) {
    throw new Error('Missing bundled CLI binary in npm package')
  }
  // Resolve the package's declared runtime dependencies without a registry.
  const manifest = JSON.parse(
    await readFile(join(root, 'package.json'), 'utf8'),
  )
  if (
    manifest.license !== 'MIT' ||
    !packed[0].files.some((file) => file.path === 'LICENSE')
  ) {
    throw new Error('Missing Freeflow MIT license in npm package')
  }
  const localDependencies = Object.fromEntries(
    Object.keys(manifest.dependencies).map((name) => [
      name,
      `file:${join(root, 'node_modules', name)}`,
    ]),
  )
  await writeFile(
    join(consumer, 'package.json'),
    JSON.stringify({
      name: 'freeflow-package-consumer',
      private: true,
      type: 'module',
      dependencies: {
        ...localDependencies,
        freeflow: `file:${join(consumer, packed[0].filename)}`,
        react: `file:${join(root, 'node_modules/react')}`,
        'react-dom': `file:${join(root, 'node_modules/react-dom')}`,
        scheduler: `file:${join(root, 'node_modules/scheduler')}`,
        csstype: `file:${join(root, 'node_modules/csstype')}`,
        '@types/react': `file:${join(root, 'node_modules/@types/react')}`,
        '@types/react-dom': `file:${join(root, 'node_modules/@types/react-dom')}`,
      },
    }),
  )
  run(
    'npm',
    ['install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund'],
    consumer,
  )
  for (const sample of ['ReleaseGraph.tsx', 'Review.tsx']) {
    await writeFile(
      join(consumer, sample),
      await readFile(
        join(consumer, 'node_modules/freeflow/docs/examples', sample),
      ),
    )
  }
  await writeFile(
    join(consumer, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        noEmit: true,
        target: 'ES2023',
        lib: ['ES2023', 'DOM'],
        module: 'ESNext',
        moduleResolution: 'Bundler',
        jsx: 'react-jsx',
        skipLibCheck: false,
        allowArbitraryExtensions: true,
        paths: {
          react: ['./node_modules/@types/react/index.d.ts'],
          'react/jsx-runtime': ['./node_modules/@types/react/jsx-runtime.d.ts'],
        },
      },
      include: ['*.tsx'],
    }),
  )
  await writeFile(
    join(consumer, 'consumer.tsx'),
    `import {
  ConnectionLineType,
  Freeflow,
  FreeflowProvider,
  useFreeflow,
  type FreeflowJsonObject,
  type FreeflowStoreApi,
  type Point,
  type Edge,
  type Node,
  type NodeProps,
  type NodeTypes,
  type OnConnectStart,
  type OnMove,
  type OnMoveEnd,
  type OnMoveStart,
  type FreeflowInstance,
  type FreeflowProps,
  type FreeflowProviderProps,
  useFreeflowStoreApi,
} from 'freeflow'
import { BaseNode, BaseNodeHeader, BaseNodeHeaderTitle, BaseNodeContent, BaseNodeFooter } from 'freeflow/ui'
import 'freeflow/style.css'

type CustomNode = Node<{ label: string }, 'custom'>
type CustomEdge = Edge<{ weight: number }>

function CustomNodeView(props: NodeProps<CustomNode>) {
  const kind: 'custom' = props.type
  return <BaseNode className="card"><BaseNodeHeader><BaseNodeHeaderTitle>{props.data.label}</BaseNodeHeaderTitle></BaseNodeHeader><BaseNodeContent>{kind}</BaseNodeContent><BaseNodeFooter><button className="nodrag">Run</button></BaseNodeFooter></BaseNode>
}

const nodeTypes: NodeTypes = { custom: CustomNodeView }
const nodes: CustomNode[] = [
  { id: 'a', type: 'custom', position: { x: 0, y: 0 }, data: { label: 'A' } },
]
const edges: CustomEdge[] = []
const connectStart: OnConnectStart = (_event, params) => {
  params.nodeId?.toUpperCase()
  params.handleId?.toUpperCase()
}
const moveStart: OnMoveStart = (event, viewport) => {
  void event
  viewport.zoom.toFixed()
}
const move: OnMove = (event, viewport) => {
  void event
  viewport.x.toFixed()
}
const moveEnd: OnMoveEnd = (event, viewport) => {
  void event
  viewport.y.toFixed()
}
const connectionLineTypes: NonNullable<FreeflowProps['connectionLineType']>[] = [
  ConnectionLineType.Bezier,
  ConnectionLineType.Straight,
  ConnectionLineType.Step,
  ConnectionLineType.SmoothStep,
  ConnectionLineType.SimpleBezier,
]
void connectionLineTypes
const props: FreeflowProps<CustomNode, CustomEdge> = {
  nodes,
  edges,
  nodeTypes,
  connectionLineType: ConnectionLineType.SimpleBezier,
  onConnectStart: connectStart,
  onMoveStart: moveStart,
  onMove: move,
  onMoveEnd: moveEnd,
  onNodesChange(changes) {
    changes.getNewNodes()[0]?.data.label.toUpperCase()
  },
  onEdgesChange(changes) {
    changes.getNewEdges()[0]?.data?.weight.toFixed()
  },
  onInit(instance) {
    instance.getNodes()[0]?.data.label.toUpperCase()
  },
}

declare const instance: FreeflowInstance<CustomNode, CustomEdge>
instance.getEdges()[0]?.data?.weight.toFixed()

function StoreConsumer() {
  const canvas: FreeflowInstance<CustomNode, CustomEdge> = useFreeflow<CustomNode, CustomEdge>()
  const snapshot: FreeflowJsonObject<CustomNode, CustomEdge> = canvas.toObject()
  const origin: Point = snapshot.viewport
  void origin
  const store: FreeflowStoreApi<CustomNode, CustomEdge> = useFreeflowStoreApi<CustomNode, CustomEdge>()
  store.nodesStore.getState().nodes[0]?.data.label.toUpperCase()
  return <Freeflow<CustomNode, CustomEdge> {...props} />
}

const provider: FreeflowProviderProps = { children: <StoreConsumer /> }
const app = <FreeflowProvider {...provider} />
void app
`,
  )
  run(
    process.execPath,
    [join(root, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.json'],
    consumer,
  )
  await writeFile(
    join(consumer, 'ssr.mjs'),
    `import * as flow from 'freeflow'
import * as ui from 'freeflow/ui'
import { stat } from 'node:fs/promises'
if (flow.Freeflow?.$$typeof !== Symbol.for('react.forward_ref')) throw new Error('Freeflow must forward its root ref')
const { createElement: h } = await import('react')
const { renderToStaticMarkup } = await import('react-dom/server')
const graph = renderToStaticMarkup(h(flow.FreeflowProvider, null, h(flow.Freeflow, { width: 400, height: 300, nodes: [], edges: [] }, h(flow.Controls))))
for (const part of ['class="freeflow', 'freeflow__viewport', 'freeflow__controls'])
  if (!graph.includes(part)) throw new Error('Missing canvas selector '+part)
const themedGraph = renderToStaticMarkup(h(flow.FreeflowProvider, null, h(flow.Freeflow, { theme: 'brutal', width: 400, height: 300, nodes: [], edges: [] })))
if (!themedGraph.includes('ff-theme--brutal') || !themedGraph.includes('data-ff-theme="brutal"'))
  throw new Error('Packed Freeflow theme prop failed to render in SSR')
const card = renderToStaticMarkup(h(ui.BaseNode, { id: 'card' },
  h(ui.BaseNodeHeader, null, h(ui.BaseNodeHeaderTitle, null, 'Job')),
  h(ui.BaseNodeContent, null, 'Ready'), h(ui.BaseNodeFooter, null, 'Run')))
for (const part of ['<header', '<h3', 'base-node-title', 'base-node-content', 'base-node-footer', 'id="card"'])
  if (!card.includes(part)) throw new Error('Packed Base Node failed to render '+part)
for (const path of [
  'freeflow/style.css','freeflow/flow-studio/base.css','freeflow/flow-studio/theme.css',
]) {
  await stat(new URL(import.meta.resolve(path)))
}
`,
  )
  run(process.execPath, ['ssr.mjs'], consumer)

  const installed = JSON.parse(
    await readFile(
      join(consumer, 'node_modules/freeflow/package.json'),
      'utf8',
    ),
  )
  if (installed.name !== 'freeflow')
    throw new Error('Packed package was not installed')
  for (const css of [
    'style.css',
    'flow-studio-base.css',
    'flow-studio-theme.css',
  ]) {
    await stat(join(consumer, 'node_modules/freeflow/dist/library', css))
  }

  // Verify the installed bin CLI works through node_modules/.bin/freeflow
  const cliBin = join(consumer, 'node_modules/.bin/freeflow')
  const helpOut = run(cliBin, ['--help'], consumer)
  if (!helpOut.includes('Usage: freeflow <command>')) {
    throw new Error('CLI --help output did not include usage banner')
  }
  const versionOut = run(cliBin, ['--version'], consumer).trim()
  if (versionOut !== manifest.version) {
    throw new Error(
      `CLI --version returned ${versionOut}, expected ${manifest.version}`,
    )
  }
  run(
    cliBin,
    [
      'render',
      'node_modules/freeflow/docs/examples/diagram.json',
      'cli-rendered.svg',
    ],
    consumer,
  )
  const renderedSvg = await readFile(join(consumer, 'cli-rendered.svg'), 'utf8')
  if (!renderedSvg.includes('<svg')) {
    throw new Error('CLI render did not produce valid SVG output')
  }
  run(cliBin, ['example', 'graph', 'cli-example.tsx'], consumer)
  const copiedExample = await readFile(
    join(consumer, 'cli-example.tsx'),
    'utf8',
  )
  if (!copiedExample.includes('ReleaseGraph')) {
    throw new Error('CLI example did not copy ReleaseGraph.tsx')
  }
  run(cliBin, ['init', 'scaffolded-app'], consumer)
  await stat(join(consumer, 'scaffolded-app/src/ReleaseGraph.tsx'))
  run(cliBin, ['init', 'scaffolded-studio', '--flow-studio'], consumer)
  await stat(join(consumer, 'scaffolded-studio/src/Review.tsx'))

  console.log(
    'Packed package passed strict TypeScript, SSR, CSS, UI, and CLI checks.',
  )
} finally {
  await rm(consumer, { recursive: true, force: true })
}
