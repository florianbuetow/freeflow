import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'

// These immutable inputs are checked independently of the npm registry packages.
// Do not extract or execute files from upstream archives.
const sources = [
  {
    name: 'libavoid-js',
    path: 'Aksem/libavoid-js/tar.gz/463f313458eecc7da6ba6cb703049832573edda8',
    hash: '58251da92888a18950abfc3e023cf198ac041e8da5ecccb760209e9699cc3b43',
  },
  {
    name: 'adaptagrams',
    path: 'Aksem/adaptagrams/tar.gz/refs/tags/v1.0.9',
    hash: 'ccb991729268983a3d70fe0f6c3f487aadd8b6b73757ad0d9a9970039ab21be3',
  },
  {
    name: 'elkjs',
    path: 'kieler/elkjs/tar.gz/4ef2a1def157aab8a5ba6ae0807f888c982f8f7d',
    hash: '9c42714a51222ce5af098676c3bda7ea2f7c10a0061030166268b53f90dee296',
  },
]

const digest = (data) => createHash('sha256').update(data).digest('hex')
const wasm = (await readdir('dist/assets')).filter((file) =>
  /^libavoid-.*\.wasm$/.test(file),
)
if (
  wasm.length !== 1 ||
  digest(await readFile('dist/assets/' + wasm[0])) !==
    'd4ec423db7a38fa75ec4f415aa22d9f5db161a254cfa576077b75551da75ea38'
)
  throw new Error('Review the source for the shipped libavoid module')
if (
  digest(await readFile('node_modules/elkjs/lib/elk.bundled.js')) !==
  'f17e0d78eb2b7262907c4503376399f75a4c6e78cfbc6ad677c94a3def5cd54c'
)
  throw new Error('Review the source for the installed ELK package')
await mkdir('dist/sources', { recursive: true })
const notices = await readFile('dist/THIRD-PARTY-NOTICES.txt', 'utf8')
for (const { name, path, hash } of sources) {
  const archive = '/sources/' + name + '.tar.gz'
  if (!notices.includes(archive))
    throw new Error('Missing source instructions for ' + name)
  const data = execFileSync(
    'curl',
    [
      '--fail',
      '--silent',
      '--show-error',
      '--max-time',
      '90',
      'https://codeload.github.com/' + path,
    ],
    { maxBuffer: 10 * 1024 * 1024 },
  )
  if (digest(data) !== hash)
    throw new Error('Source checksum mismatch for ' + name)
  await writeFile('dist' + archive, data)
  console.log('Verified ' + archive)
}
