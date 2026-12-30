#!/usr/bin/env node

import { readFile, writeFile } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
import { exportSvg } from '../src/export/svgExport.ts'
import { readGraphValue } from '../src/editor/documentFile.ts'

function usage(): string {
  return 'Usage: npm run render -- <graph.json> <output.svg|output.png>'
}

async function main(arguments_: string[]): Promise<void> {
  const [inputPath, outputPath] = arguments_

  if (!inputPath || !outputPath || arguments_.length !== 2) {
    throw new Error(usage())
  }

  const graphJson = await readFile(resolve(inputPath), 'utf8')
  let parsedGraph: unknown
  try {
    parsedGraph = JSON.parse(graphJson) as unknown
  } catch (error) {
    throw new Error('Graph input is not valid JSON', { cause: error })
  }
  const { graph } = readGraphValue(parsedGraph)
  const extension = extname(outputPath).toLowerCase()
  const svg = exportSvg(graph)
  if (extension === '.svg') {
    await writeFile(resolve(outputPath), svg, 'utf8')
    return
  }
  if (extension !== '.png')
    throw new Error('Output must use the .svg or .png extension')
  const { chromium } = await import('@playwright/test')
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    await page.setContent(
      '<style>body{margin:0}svg{display:block}</style>' + svg,
    )
    await page
      .locator('body > svg')
      .screenshot({ path: resolve(outputPath), type: 'png' })
  } finally {
    await browser.close()
  }
}

main(process.argv.slice(2)).catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error)
  process.stderr.write(`${message}\n`)
  process.exitCode = 1
})
