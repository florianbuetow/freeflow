import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'
import { chromium, expect } from '@playwright/test'

const run = promisify(execFile)
const png =
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAADAQMAAACOOjyFAAAABlBMVEUXIDPX9pSlqcF0AAAADklEQVQI12NgYEhgYAAAASYAYTbDZMEAAAAASUVORK5CYII='

async function localPort() {
  const socket = createServer()
  await new Promise((resolvePort, reject) => {
    socket.once('error', reject)
    socket.listen(0, '127.0.0.1', resolvePort)
  })
  const { port } = socket.address()
  await new Promise((resolvePort, reject) =>
    socket.close((error) => (error ? reject(error) : resolvePort())),
  )
  return port
}

async function start(cwd, next) {
  const port = String(await localPort())
  const args = next
    ? ['start', '--', '--hostname', '127.0.0.1', '--port', port]
    : [
        'run',
        'preview',
        '--',
        '--host',
        '127.0.0.1',
        '--port',
        port,
        '--strictPort',
      ]
  const child = spawn('npm', args, { cwd, detached: true, stdio: 'inherit' })
  const ended = new Promise((settled) => child.once('close', settled))
  const stop = async () => {
    if (child.exitCode === null) process.kill(-child.pid, 'SIGTERM')
    await ended
  }
  const url = 'http://127.0.0.1:' + port
  try {
    for (let attempt = 0; attempt < 120; attempt += 1) {
      if (child.exitCode !== null) throw new Error('Production server stopped')
      try {
        if ((await fetch(url)).ok) return { url, stop }
      } catch (error) {
        if (error.cause?.code !== 'ECONNREFUSED') throw error
      }
      await delay(250)
    }
    throw new Error('Production server did not start')
  } catch (error) {
    await stop()
    throw error
  }
}

async function workflow(page) {
  await expect(
    page.getByRole('heading', { name: 'Workflow editor' }),
  ).toBeVisible()
  const nodes = page.locator('.freeflow__node')
  await expect(nodes).toHaveCount(5)
  await page
    .getByRole('button', { name: 'Join' })
    .dragTo(page.getByRole('region', { name: 'Workflow canvas' }), {
      targetPosition: { x: 120, y: 120 },
    })
  await expect(nodes).toHaveCount(6)
  const viewport = page.locator('.freeflow__viewport')
  const before = await viewport.getAttribute('style')
  const join = nodes.filter({ hasText: 'Join' })
  const position = await join.getAttribute('style')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByLabel('Color mode').selectOption('dark')
  await expect(page.locator('.freeflow')).toHaveClass(/dark/)
  await page.getByRole('button', { name: 'Auto layout' }).click()
  await expect(join).not.toHaveAttribute('style', position)
  await expect(viewport).not.toHaveAttribute('style', before)
  await page.getByRole('button', { name: 'Close settings' }).click()
  await page.getByRole('button', { name: 'Run workflow' }).click()
  await expect(
    page.getByText('Workflow completed', { exact: true }),
  ).toBeVisible()
  await expect(
    nodes.filter({ hasText: 'Output' }).filter({ hasText: 'PRODUCT RELEASE' }),
  ).toHaveCount(1)
  await expect(
    nodes.filter({ hasText: 'Output' }).filter({ hasText: 'skipped' }),
  ).toHaveCount(1)
}

async function ai(page) {
  let round = 'success'
  let chainedPrompt = ''
  const cancellation = Promise.withResolvers()
  const released = Promise.withResolvers()
  await page.route('http://127.0.0.1:49123/**', async (route) => {
    const headers = { 'Access-Control-Allow-Origin': '*' }
    const request = route.request()
    if (request.method() === 'OPTIONS') {
      await route.fulfill({
        status: 204,
        headers: {
          ...headers,
          'Access-Control-Allow-Methods': 'POST',
          'Access-Control-Allow-Headers': 'authorization,content-type',
        },
      })
      return
    }
    if (round === 'error') {
      await route.fulfill({
        status: 400,
        headers,
        json: { error: 'Test failure' },
      })
      return
    }
    if (round === 'cancel') {
      cancellation.resolve()
      await released.promise
      await route.abort()
      return
    }
    if (request.url().endsWith('/images')) {
      chainedPrompt = request.postDataJSON().prompt
      await route.fulfill({ headers, json: { data: [{ b64_json: png }] } })
      return
    }
    assert.equal(request.postDataJSON().stream, true)
    const parts = [
      { choices: [{ index: 0, delta: { content: 'Aurora ' } }] },
      {
        choices: [
          {
            index: 0,
            delta: { content: 'over a dome' },
            finish_reason: 'stop',
          },
        ],
      },
    ]
    await route.fulfill({
      headers,
      contentType: 'text/event-stream',
      body:
        parts.map((part) => 'data: ' + JSON.stringify(part) + '\n\n').join('') +
        'data: [DONE]\n\n',
    })
  })
  await page.getByRole('button', { name: 'Open Settings' }).click()
  await page
    .getByLabel('Chat completions endpoint')
    .fill('http://127.0.0.1:49123/chat')
  await page
    .getByLabel('Image generations endpoint')
    .fill('http://127.0.0.1:49123/images')
  await page.getByRole('button', { name: 'Close settings' }).click()
  const runWorkflow = page.getByRole('button', {
    name: 'Run workflow',
    exact: true,
  })
  await runWorkflow.click()
  await expect(
    page.getByText('Workflow completed', { exact: true }),
  ).toBeVisible()
  await expect(page.getByAltText('Generated workflow result')).toBeVisible()
  assert.equal(chainedPrompt, 'Aurora over a dome')
  round = 'error'
  await runWorkflow.click()
  await expect(page.locator('.wf-run output')).toHaveText(
    'Provider request failed with status 400',
  )
  round = 'cancel'
  await runWorkflow.click()
  await cancellation.promise
  try {
    await page.getByRole('button', { name: 'Cancel run', exact: true }).click()
    await expect(page.locator('.wf-run output')).toHaveText('Run cancelled')
  } finally {
    released.resolve()
    await page.unrouteAll({ behavior: 'wait' })
  }
}

async function tailwind(page) {
  const node = page.locator('.freeflow__node[data-id="one"]')
  await expect(node).toBeVisible()
  await expect(node.locator('.freeflow__handle-source')).toBeVisible()
  await page.locator('.freeflow__node[data-id="two"]').click()
  await expect(page.locator('.freeflow__node[data-id="two"]')).toHaveClass(
    /selected/,
  )
  await expect(page.locator('.freeflow__edge-path')).toHaveCount(1)
  return node.evaluate((element) => getComputedStyle(element).backgroundColor)
}

const journeys = { workflow, ai, tailwind }
async function buildExamples(tempDirectory) {
  const archives = (await readdir(downloadPath)).filter(
    (name) =>
      name.endsWith('.zip') &&
      !Object.keys(journeys).some((id) => name === 'freeflow-' + id + '.zip'),
  )
  const dependencySets = new Map()
  const failed = []
  async function build(archive) {
    const cwd = join(tempDirectory, archive.slice(0, -4))
    await run('unzip', ['-q', join(downloadPath, archive), '-d', cwd])
    const { dependencies, devDependencies } = JSON.parse(
      await readFile(join(cwd, 'package.json'), 'utf8'),
    )
    const manifest = JSON.stringify({
      private: true,
      dependencies: Object.fromEntries(Object.entries(dependencies).sort()),
      devDependencies: Object.fromEntries(
        Object.entries(devDependencies).sort(),
      ),
    })
    if (!dependencySets.has(manifest)) {
      const location = join(
        tempDirectory,
        'dependencies-' + dependencySets.size,
      )
      dependencySets.set(
        manifest,
        (async () => {
          await mkdir(location)
          await writeFile(join(location, 'package.json'), manifest)
          await install(location)
          return join(location, 'node_modules')
        })(),
      )
    }
    await symlink(
      await dependencySets.get(manifest),
      join(cwd, 'node_modules'),
      'dir',
    )
    await run('npm', ['exec', '--offline', '--', 'vite', 'build'], {
      cwd,
      timeout: 180_000,
    })
    await rm(cwd, { recursive: true, force: true })
  }
  async function worker() {
    for (let archive = archives.shift(); archive; archive = archives.shift()) {
      try {
        await build(archive)
        console.log('Built ' + archive)
      } catch (error) {
        failed.push(
          new Error(archive + ': ' + (error.stdout || error.message), {
            cause: error,
          }),
        )
      }
    }
  }
  await Promise.all([worker(), worker(), worker()])
  if (failed.length)
    throw new AggregateError(failed, 'Example archive builds failed')
}

function install(cwd) {
  return run(
    'npm',
    ['install', '--no-audit', '--no-fund', '--prefer-offline'],
    {
      cwd,
      timeout: 180_000,
    },
  )
}

async function runJourneys(tempDirectory, ids) {
  const browser = await chromium.launch()
  try {
    for (const id of ids) {
      const journey = journeys[id]
      const cwd = join(tempDirectory, id)
      await run('unzip', [
        '-q',
        join(downloadPath, 'freeflow-' + id + '.zip'),
        '-d',
        cwd,
      ])
      await install(cwd)
      console.log('Building extracted ' + id + ' project')
      const build = () =>
        run('npm', ['run', 'build'], {
          cwd,
          timeout: 600_000,
          env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
        })
      await build()
      const page = await browser.newPage({
        viewport: { width: 1280, height: 800 },
      })
      async function exercise() {
        const { url, stop } = await start(cwd, id !== 'tailwind')
        try {
          await page.goto(url)
          return await journey(page)
        } finally {
          await stop()
        }
      }
      try {
        const initial = await exercise()
        if (id === 'tailwind') {
          const sourceFile = join(cwd, 'src/examples/VariantExamples.tsx')
          const source = await readFile(sourceFile, 'utf8')
          assert.match(source, /bg-violet-100/)
          await writeFile(
            sourceFile,
            source.replace('bg-violet-100', 'bg-[#fca5a5]'),
          )
          await build()
          assert.equal(await exercise(), 'rgb(252, 165, 165)')
          assert.notEqual(initial, 'rgb(252, 165, 165)')
        }
      } finally {
        await page.close()
        await rm(cwd, { recursive: true, force: true })
      }
      console.log(
        id + ' passed the extracted production build and browser journey',
      )
    }
  } finally {
    await browser.close()
  }
}

const tempDirectory = await mkdtemp(join(tmpdir(), 'freeflow-downloads-'))
const downloadPath = join(tempDirectory, 'archives')
try {
  await cp(resolve('dist/downloads'), downloadPath, { recursive: true })
  const args = process.argv.slice(2)
  if (args.length === 0) await runJourneys(tempDirectory, Object.keys(journeys))
  else if (args.length === 1 && args[0] === '--archives')
    await buildExamples(tempDirectory)
  else if (
    args.length === 2 &&
    args[0] === '--journey' &&
    Object.hasOwn(journeys, args[1])
  )
    await runJourneys(tempDirectory, [args[1]])
  else
    throw new Error(
      'Usage: npm run test:downloads -- [--archives | --journey workflow|ai|tailwind]',
    )
} catch (error) {
  if (error.stdout) console.error(error.stdout)
  if (error.stderr) console.error(error.stderr)
  throw error
} finally {
  await rm(tempDirectory, { recursive: true, force: true })
}
