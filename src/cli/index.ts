import { realpathSync } from 'node:fs'
import { access, mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readGraphValue } from '../editor/documentFile.js'
import { exportSvg } from '../export/svgExport.js'

export interface CliOptions {
  cwd?: string
  packageRoot?: string
  stdout?: (message: string) => void
}

const EXAMPLE_FILES: Record<string, string> = {
  graph: 'ReleaseGraph.tsx',
  review: 'Review.tsx',
}

function usage(): string {
  return [
    'Usage: freeflow <command> [options]',
    '',
    'Commands:',
    '  init [dir] [--flow-studio]      Scaffold a React + Vite starter app',
    '  example <graph|review> [out] [--force]  Copy a starter component into your app',
    '  render <input.json> <output.svg>     Render a saved graph JSON to SVG',
    '  --version, -v                        Print the Freeflow version',
    '  --help, -h                           Show this help message',
  ].join('\n')
}

function defaultPackageRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), '../..')
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

async function readPackageVersion(packageRoot: string): Promise<string> {
  const raw = await readFile(join(packageRoot, 'package.json'), 'utf8')
  const manifest = JSON.parse(raw) as { version?: unknown }
  if (typeof manifest.version !== 'string' || !manifest.version) {
    throw new Error('Freeflow package.json is missing a version string')
  }
  return manifest.version
}

async function initProject(
  args: readonly string[],
  cwd: string,
  packageRoot: string,
  stdout: (message: string) => void,
): Promise<void> {
  let flowStudio = false
  let targetDir = 'freeflow-app'
  let positionalCount = 0

  for (const arg of args) {
    if (arg === '--flow-studio') {
      flowStudio = true
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option for init: ${arg}`)
    } else {
      positionalCount += 1
      if (positionalCount > 1) {
        throw new Error('Usage: freeflow init [dir] [--flow-studio]')
      }
      targetDir = arg
    }
  }

  const destination = resolve(cwd, targetDir)
  if (await exists(destination)) {
    const entries = await readdir(destination)
    if (entries.length > 0) {
      throw new Error(`Target directory is not empty: ${destination}`)
    }
  }

  const version = await readPackageVersion(packageRoot)
  const exampleFile = flowStudio ? 'Review.tsx' : 'ReleaseGraph.tsx'
  const exampleSource = await readFile(
    join(packageRoot, 'docs/examples', exampleFile),
    'utf8',
  )
  const componentName = flowStudio ? 'Review' : 'ReleaseGraph'

  const dependencies: Record<string, string> = {
    freeflow: version === '0.0.0' ? `file:${packageRoot}` : `^${version}`,
    react: '^19.0.0',
    'react-dom': '^19.0.0',
  }
  if (flowStudio) {
    dependencies.zustand = '^5.1.0'
  }

  const packageJson = {
    name:
      targetDir.replace(/[^a-zA-Z0-9._-]/g, '-').toLowerCase() ||
      'freeflow-app',
    private: true,
    type: 'module',
    scripts: {
      dev: 'vite',
      build: 'tsc --noEmit && vite build',
      preview: 'vite preview',
    },
    dependencies,
    devDependencies: {
      '@types/react': '^19.0.0',
      '@types/react-dom': '^19.0.0',
      '@vitejs/plugin-react': '^6.0.0',
      typescript: '^5.8.0',
      vite: '^8.0.0',
    },
  }

  const tsconfigJson = {
    compilerOptions: {
      target: 'ES2023',
      lib: ['ES2023', 'DOM', 'DOM.Iterable'],
      module: 'ESNext',
      moduleResolution: 'Bundler',
      jsx: 'react-jsx',
      strict: true,
      noEmit: true,
      skipLibCheck: true,
    },
    include: ['src'],
  }

  const viteConfig = [
    "import react from '@vitejs/plugin-react'",
    "import { defineConfig } from 'vite'",
    '',
    'export default defineConfig({',
    '  plugins: [react()],',
    '})',
    '',
  ].join('\n')

  const indexHtml = [
    '<!doctype html>',
    '<html lang="en">',
    '  <head>',
    '    <meta charset="UTF-8" />',
    '    <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    '    <title>Freeflow App</title>',
    '  </head>',
    '  <body>',
    '    <div id="root"></div>',
    '    <script type="module" src="/src/main.tsx"></script>',
    '  </body>',
    '</html>',
    '',
  ].join('\n')

  const mainTsx = [
    "import { StrictMode } from 'react'",
    "import { createRoot } from 'react-dom/client'",
    `import { ${componentName} } from './${componentName}'`,
    '',
    "const root = document.getElementById('root')",
    "if (!root) throw new Error('Missing #root element')",
    '',
    'createRoot(root).render(',
    '  <StrictMode>',
    `    <${componentName} />`,
    '  </StrictMode>,',
    ')',
    '',
  ].join('\n')

  await mkdir(join(destination, 'src'), { recursive: true })
  await Promise.all([
    writeFile(
      join(destination, 'package.json'),
      JSON.stringify(packageJson, null, 2) + '\n',
      'utf8',
    ),
    writeFile(
      join(destination, 'tsconfig.json'),
      JSON.stringify(tsconfigJson, null, 2) + '\n',
      'utf8',
    ),
    writeFile(join(destination, 'vite.config.ts'), viteConfig, 'utf8'),
    writeFile(join(destination, 'index.html'), indexHtml, 'utf8'),
    writeFile(join(destination, 'src/main.tsx'), mainTsx, 'utf8'),
    writeFile(join(destination, 'src', exampleFile), exampleSource, 'utf8'),
  ])

  stdout(
    [
      `Created Freeflow app in ${destination}`,
      '',
      'Next steps:',
      `  cd ${targetDir}`,
      '  npm install',
      '  npm run dev',
    ].join('\n'),
  )
}

async function copyExample(
  args: readonly string[],
  cwd: string,
  packageRoot: string,
  stdout: (message: string) => void,
): Promise<void> {
  let force = false
  const positionals: string[] = []

  for (const arg of args) {
    if (arg === '--force') {
      force = true
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option for example: ${arg}`)
    } else {
      positionals.push(arg)
    }
  }

  const [name, outArg] = positionals
  if (!name || positionals.length > 2) {
    throw new Error('Usage: freeflow example <graph|review> [out] [--force]')
  }
  const sourceName = EXAMPLE_FILES[name]
  if (!sourceName) {
    throw new Error(
      `Unknown example "${name}". Available examples: ${Object.keys(EXAMPLE_FILES).join(', ')}`,
    )
  }

  const destination = resolve(cwd, outArg ?? sourceName)
  if (!force && (await exists(destination))) {
    throw new Error(
      `Destination already exists: ${destination} (pass --force to overwrite)`,
    )
  }
  const source = await readFile(
    join(packageRoot, 'docs/examples', sourceName),
    'utf8',
  )
  await mkdir(dirname(destination), { recursive: true })
  await writeFile(destination, source, 'utf8')
  stdout(`Copied ${sourceName} to ${destination}`)
}

async function renderDiagram(
  args: readonly string[],
  cwd: string,
  stdout: (message: string) => void,
): Promise<void> {
  const [inputArg, outputArg] = args
  if (!inputArg || !outputArg || args.length !== 2) {
    throw new Error('Usage: freeflow render <input.json> <output.svg>')
  }
  if (extname(outputArg).toLowerCase() !== '.svg') {
    throw new Error('CLI render output must use the .svg extension')
  }
  const inputPath = resolve(cwd, inputArg)
  const outputPath = resolve(cwd, outputArg)
  const raw = await readFile(inputPath, 'utf8')
  let parsed: unknown
  try {
    parsed = JSON.parse(raw) as unknown
  } catch (error) {
    throw new Error('Graph input is not valid JSON', { cause: error })
  }
  const { graph } = readGraphValue(parsed)
  const svg = exportSvg(graph)
  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, svg, 'utf8')
  stdout(`Rendered SVG to ${outputPath}`)
}

export async function runCli(
  argv: readonly string[],
  options: CliOptions = {},
): Promise<void> {
  const cwd = options.cwd ?? process.cwd()
  const packageRoot = options.packageRoot ?? defaultPackageRoot()
  const stdout = options.stdout ?? ((message: string) => console.log(message))
  const [command, ...rest] = argv

  if (
    !command ||
    command === '--help' ||
    command === '-h' ||
    command === 'help'
  ) {
    stdout(usage())
    return
  }
  if (command === '--version' || command === '-v') {
    stdout(await readPackageVersion(packageRoot))
    return
  }
  if (command === 'init') {
    await initProject(rest, cwd, packageRoot, stdout)
    return
  }
  if (command === 'example') {
    await copyExample(rest, cwd, packageRoot, stdout)
    return
  }
  if (command === 'render') {
    await renderDiagram(rest, cwd, stdout)
    return
  }
  throw new Error(`Unknown command "${command}".\n\n${usage()}`)
}

function isDirectExecution(): boolean {
  const entry = process.argv[1]
  if (!entry) return false
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (isDirectExecution()) {
  runCli(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  })
}
