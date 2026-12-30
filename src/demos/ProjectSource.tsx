import { useEffect, useMemo, useState } from 'react'

type FileEntry = { name: string; contents: Blob; compressed: boolean }

function entries(bytes: ArrayBuffer): FileEntry[] {
  const view = new DataView(bytes),
    files: FileEntry[] = []
  let offset = 0
  while (
    offset + 4 <= view.byteLength &&
    view.getUint32(offset, true) === 0x04034b50
  ) {
    if (offset + 30 > view.byteLength)
      throw new Error('Incomplete source archive')
    const flags = view.getUint16(offset + 6, true),
      method = view.getUint16(offset + 8, true),
      length = view.getUint32(offset + 18, true)
    const nameStart = offset + 30,
      nameEnd = nameStart + view.getUint16(offset + 26, true)
    const start = nameEnd + view.getUint16(offset + 28, true),
      end = start + length
    if ((flags & 9) !== 0 || ![0, 8].includes(method) || end > view.byteLength)
      throw new Error('Unsupported source archive')
    const name = new TextDecoder().decode(bytes.slice(nameStart, nameEnd))
    if (/\.(tsx?|jsx?|mjs|css|html|json|md)$/.test(name))
      files.push({
        name,
        contents: new Blob([bytes.slice(start, end)]),
        compressed: method === 8,
      })
    offset = end
  }
  if (
    !files.length ||
    offset + 4 > view.byteLength ||
    view.getUint32(offset, true) !== 0x02014b50
  )
    throw new Error('Invalid source archive')
  return files.sort((a, b) => a.name.localeCompare(b.name))
}
interface SourceFolder {
  folders: Map<string, SourceFolder>
  files: FileEntry[]
}
function sourceTree(files: FileEntry[]) {
  const root: SourceFolder = { folders: new Map(), files: [] }
  for (const entry of files) {
    const parts = entry.name.split('/')
    let at = root
    for (const folder of parts.slice(0, -1)) {
      let child = at.folders.get(folder)
      if (!child) {
        child = { folders: new Map(), files: [] }
        at.folders.set(folder, child)
      }
      at = child
    }
    at.files.push(entry)
  }
  return root
}
function FileTree({
  tree,
  selected,
  openFile,
  prefix = '',
}: {
  tree: SourceFolder
  selected: string
  openFile: (name: string) => void
  prefix?: string
}) {
  return (
    <ul>
      {[...tree.folders].map(([name, folder]) => (
        <li key={name}>
          <details open={selected.startsWith(prefix + name + '/')}>
            <summary>{name}</summary>
            <FileTree
              tree={folder}
              selected={selected}
              openFile={openFile}
              prefix={prefix + name + '/'}
            />
          </details>
        </li>
      ))}
      {tree.files.map((file) => (
        <li key={file.name}>
          <button
            type="button"
            aria-current={file.name === selected ? 'true' : undefined}
            onClick={() => openFile(file.name)}
          >
            {file.name.slice(prefix.length)}
          </button>
        </li>
      ))}
    </ul>
  )
}
export function ProjectSource({
  id,
  initialFile,
}: {
  id: string
  initialFile: string
}) {
  const [files, setFiles] = useState<FileEntry[]>(),
    [selected, select] = useState(initialFile),
    [content, setContent] = useState<string>(),
    [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const response = await fetch('/downloads/freeflow-' + id + '.zip', {
        redirect: 'manual',
        signal: controller.signal,
      })
      if (!response.ok) throw new Error('Could not load the source archive')
      const list = entries(await response.arrayBuffer())
      if (controller.signal.aborted) return
      if (!list.some((f) => f.name === initialFile)) select(list[0].name)
      setFiles(list)
    }
    void load().catch((e: unknown) => {
      if (!controller.signal.aborted)
        setError(e instanceof Error ? e.message : String(e))
    })
    return () => controller.abort()
  }, [id, initialFile])
  useEffect(() => {
    const file = files?.find((f) => f.name === selected)
    if (!file) return
    let active = true
    async function read(entry: FileEntry) {
      const stream = entry.contents.stream()
      const text = await new Response(
        entry.compressed
          ? stream.pipeThrough(new DecompressionStream('deflate-raw'))
          : stream,
      ).text()
      if (active) setContent(text)
    }
    void read(file).catch((e: unknown) => {
      if (active) setError(e instanceof Error ? e.message : String(e))
    })
    return () => {
      active = false
    }
  }, [files, selected])
  const tree = useMemo(() => (files ? sourceTree(files) : undefined), [files])
  const openFile = (name: string) => {
    if (selected !== name) {
      setContent(undefined)
      select(name)
    }
  }
  if (error) return <p role="alert">{error}</p>
  if (!tree || !files) return <output>Loading source…</output>
  return (
    <section className="graph-project-source" aria-label="Project source">
      <nav className="graph-source-files" aria-label="Project files">
        <FileTree tree={tree} selected={selected} openFile={openFile} />
      </nav>
      <div className="graph-source-document">
        <label>
          Project file{' '}
          <select
            value={selected}
            onChange={(event) => openFile(event.target.value)}
          >
            {files.map((file) => (
              <option key={file.name}>{file.name}</option>
            ))}
          </select>
        </label>
        <pre aria-label="File contents">
          <code>{content ?? 'Loading file…'}</code>
        </pre>
      </div>
    </section>
  )
}
