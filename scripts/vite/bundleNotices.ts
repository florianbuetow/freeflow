import { copyFile, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Plugin } from 'vite'

type Notice = {
  name: string
  version: string
  identifier: string
  text?: string
}

export function bundleNotices(surface: 'site' | 'library'): Plugin {
  return {
    name: 'freeflow-bundle-notices',
    apply: 'build',
    async writeBundle({ dir }) {
      if (!dir)
        throw new Error('Missing output directory for dependency notices')
      const entries: Notice[] = JSON.parse(
        await readFile(join(dir, 'bundled-licenses.json'), 'utf8'),
      )
      // Dagre prebundles Graphlib, so it has no separate module in the build graph.
      if (
        entries.some((entry) => entry.name === '@dagrejs/dagre') &&
        !entries.some((entry) => entry.name === '@dagrejs/graphlib')
      ) {
        const folder = 'node_modules/@dagrejs/graphlib'
        const pkg = JSON.parse(
          await readFile(join(folder, 'package.json'), 'utf8'),
        )
        entries.push({
          name: pkg.name,
          version: pkg.version,
          identifier: pkg.license,
          text: await readFile(join(folder, 'LICENSE'), 'utf8'),
        })
      }
      const sections = ['Freeflow third-party notices']
      if (!entries.length) throw new Error('Empty license inventory')
      if (surface === 'site') {
        await copyFile('LICENSE', join(dir, 'LICENSE.txt'))
        for (const [name, version] of [
          ['libavoid-js', '0.5.0'],
          ['elkjs', '0.12.2'],
        ]) {
          if (
            !entries.some(
              (entry) => entry.name === name && entry.version === version,
            )
          )
            throw new Error('Review corresponding source for ' + name)
        }
        sections.push(await readFile('scripts/layout-sources.txt', 'utf8'))
        const elk = await readFile(
          'node_modules/elkjs/lib/elk.bundled.js',
          'utf8',
        )
        const headers = elk
          .match(/\/\*[^]*?\*\//g)
          ?.filter((block) =>
            block.includes('SPDX-License-Identifier: EPL-2.0'),
          )
        if (!headers?.length) throw new Error('Missing ELK copyright notices')
        sections.push(...headers)
        if (
          !entries.some(
            (entry) =>
              entry.identifier === 'Apache-2.0' &&
              entry.text?.includes('END OF TERMS AND CONDITIONS'),
          )
        )
          throw new Error('Missing full Apache 2.0 license')
      }
      for (const entry of entries) {
        const { name, version, identifier, text } = entry
        const title = name + '@' + version + ' (' + identifier + ')'
        if (
          !['MIT', 'ISC', 'Apache-2.0'].includes(identifier) &&
          !(
            surface === 'site' &&
            ((name === 'libavoid-js' && identifier === 'LGPL-2.1-or-later') ||
              (name === 'elkjs' &&
                identifier === 'EPL-2.0 OR GPL-3.0-or-later'))
          )
        )
          throw new Error('Review new bundle license for ' + title)
        if (
          !text &&
          !(name === '@ai-sdk/provider-utils' && identifier === 'Apache-2.0')
        )
          throw new Error('Missing license for ' + title)
        sections.push(
          title +
            '\n' +
            (text ?? 'See the full Apache License 2.0 in this file.'),
        )
        if (name === '@ai-sdk/provider-utils') {
          const embeddedLicense = await readFile(
            'node_modules/@ai-sdk/provider-utils/src/to-json-schema/zod3-to-json-schema/LICENSE',
            'utf8',
          )
          sections.push(
            '@ai-sdk/provider-utils/zod3-to-json-schema (ISC)\n' +
              embeddedLicense.trim(),
          )
        }
      }
      await writeFile(
        join(dir, 'THIRD-PARTY-NOTICES.txt'),
        sections.join('\n\n') + '\n',
      )
    },
  }
}
