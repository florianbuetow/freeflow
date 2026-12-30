// @vitest-environment node
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { runCli } from './index'

const repoRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const createdDirs: string[] = []

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'freeflow-cli-test-'))
  createdDirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(
    createdDirs
      .splice(0)
      .map((dir) => rm(dir, { recursive: true, force: true })),
  )
})

describe('freeflow CLI', () => {
  it('prints help and version', async () => {
    const out: string[] = []
    await runCli(['--help'], {
      packageRoot: repoRoot,
      stdout: (m) => out.push(m),
    })
    expect(out[0]).toContain('Usage: freeflow <command>')

    await runCli(['--version'], {
      packageRoot: repoRoot,
      stdout: (m) => out.push(m),
    })
    expect(out[1]).toMatch(/^\d+\.\d+\.\d+/)
  })

  it('scaffolds graph and flow-studio starter apps and rejects non-empty dirs', async () => {
    const dir = await makeTempDir()
    const out: string[] = []

    await runCli(['init', 'my-graph'], {
      cwd: dir,
      packageRoot: repoRoot,
      stdout: (m) => out.push(m),
    })
    const pkg = JSON.parse(
      await readFile(join(dir, 'my-graph/package.json'), 'utf8'),
    ) as { dependencies: Record<string, string> }
    expect(pkg.dependencies.freeflow).toBeDefined()
    expect(pkg.dependencies.zustand).toBeUndefined()
    expect(
      await readFile(join(dir, 'my-graph/src/ReleaseGraph.tsx'), 'utf8'),
    ).toContain('Freeflow')

    await expect(
      runCli(['init', 'my-graph'], { cwd: dir, packageRoot: repoRoot }),
    ).rejects.toThrow(/not empty/)

    await runCli(['init', 'my-review', '--flow-studio'], {
      cwd: dir,
      packageRoot: repoRoot,
      stdout: (m) => out.push(m),
    })
    const studioPkg = JSON.parse(
      await readFile(join(dir, 'my-review/package.json'), 'utf8'),
    ) as { dependencies: Record<string, string> }
    expect(studioPkg.dependencies.zustand).toBe('^5.1.0')
    expect(studioPkg.dependencies.freeflow).toBe(`file:${repoRoot}`)
    expect(
      await readFile(join(dir, 'my-review/src/Review.tsx'), 'utf8'),
    ).toContain('FlowStudio')
  })

  it('copies starter examples and enforces --force on existing files', async () => {
    const dir = await makeTempDir()
    const out: string[] = []

    await runCli(['example', 'graph', 'src/Graph.tsx'], {
      cwd: dir,
      packageRoot: repoRoot,
      stdout: (m) => out.push(m),
    })
    expect(await readFile(join(dir, 'src/Graph.tsx'), 'utf8')).toContain(
      'ReleaseGraph',
    )

    await expect(
      runCli(['example', 'graph', 'src/Graph.tsx'], {
        cwd: dir,
        packageRoot: repoRoot,
      }),
    ).rejects.toThrow(/already exists/)

    await runCli(['example', 'review', 'src/Graph.tsx', '--force'], {
      cwd: dir,
      packageRoot: repoRoot,
      stdout: (m) => out.push(m),
    })
    expect(await readFile(join(dir, 'src/Graph.tsx'), 'utf8')).toContain(
      'FlowStudio',
    )

    await expect(
      runCli(['example', 'missing'], { cwd: dir, packageRoot: repoRoot }),
    ).rejects.toThrow(/Unknown example/)
  })

  it('renders a valid graph JSON to SVG and rejects invalid inputs', async () => {
    const dir = await makeTempDir()
    const out: string[] = []
    const input = join(repoRoot, 'docs/examples/diagram.json')
    const output = join(dir, 'out/diagram.svg')

    await runCli(['render', input, output], {
      cwd: dir,
      packageRoot: repoRoot,
      stdout: (m) => out.push(m),
    })
    const svg = await readFile(output, 'utf8')
    expect(svg).toContain('<svg')

    await expect(
      runCli(['render', input, join(dir, 'diagram.png')], { cwd: dir }),
    ).rejects.toThrow(/\.svg extension/)

    const broken = join(dir, 'broken.json')
    await writeFile(broken, '{invalid', 'utf8')
    await expect(
      runCli(['render', broken, join(dir, 'broken.svg')], { cwd: dir }),
    ).rejects.toThrow(/not valid JSON/)
  })

  it('rejects unknown commands, missing args, and bad flags', async () => {
    const dir = await makeTempDir()
    const out: string[] = []
    await runCli([], { packageRoot: repoRoot, stdout: (m) => out.push(m) })
    await runCli(['-v'], { packageRoot: repoRoot, stdout: (m) => out.push(m) })
    expect(out[0]).toContain('Usage: freeflow')
    expect(out[1]).toMatch(/^\d+\.\d+\.\d+/)

    await runCli(['init'], {
      cwd: dir,
      packageRoot: repoRoot,
      stdout: (m) => out.push(m),
    })
    expect(
      await readFile(join(dir, 'freeflow-app/src/ReleaseGraph.tsx'), 'utf8'),
    ).toContain('Freeflow')

    await expect(runCli(['unknown'])).rejects.toThrow(/Unknown command/)
    await expect(runCli(['init', '--bad-flag'])).rejects.toThrow(
      /Unknown option/,
    )
    await expect(runCli(['init', 'a', 'b'])).rejects.toThrow(/Usage:/)
    await expect(runCli(['example', '--bad-flag'])).rejects.toThrow(
      /Unknown option/,
    )
    await expect(runCli(['example'])).rejects.toThrow(/Usage:/)
    await expect(runCli(['render', 'only-one.json'])).rejects.toThrow(/Usage:/)
  })
})
