import { useEffect, useState } from 'react'
import type { Graph } from '../freeflow/canvas/model'

type RenderedImage = { svg: string; png: string }

async function requestImage(
  graph: Graph,
  signal: AbortSignal,
): Promise<RenderedImage> {
  const response = await fetch('/api/render', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ graph }),
    signal,
  })
  if (!response.ok) throw new Error('Server rendering failed')
  const image: unknown = await response.json()
  if (
    typeof image !== 'object' ||
    image === null ||
    !('svg' in image) ||
    !('png' in image) ||
    typeof image.svg !== 'string' ||
    !image.svg.startsWith('<svg') ||
    typeof image.png !== 'string' ||
    !image.png.startsWith('data:image/png;base64,')
  ) {
    throw new Error('Server rendering returned an invalid image')
  }
  return { svg: image.svg, png: image.png }
}

export function ServerImagePreview({ graph }: { graph: Graph }) {
  const [attempt, retry] = useState(0)
  const [result, setResult] = useState<{
    graph: Graph
    attempt: number
    image?: RenderedImage
    error?: string
  }>()
  const current = result?.graph === graph && result.attempt === attempt
  const loading = !current
  const error = current ? result.error : undefined

  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(() => {
      void requestImage(graph, controller.signal).then(
        (image) => {
          if (!controller.signal.aborted) setResult({ graph, attempt, image })
        },
        (reason: unknown) => {
          if (!controller.signal.aborted) {
            setResult({
              graph,
              attempt,
              error: reason instanceof Error ? reason.message : String(reason),
            })
          }
        },
      )
    }, 250)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [graph, attempt])

  return (
    <aside className="graph-render-preview" aria-label="Server preview">
      {loading && <output>Rendering preview…</output>}
      {error && (
        <>
          <p role="alert">{error}</p>
          <button type="button" onClick={() => retry((value) => value + 1)}>
            Retry rendering
          </button>
        </>
      )}
      {result?.image && (
        <img alt="Server-rendered graph" src={result.image.png} />
      )}
      {current && result.image && (
        <div className="graph-demo__toolbar">
          <a
            download="graph.svg"
            href={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(result.image.svg)}`}
          >
            Download SVG
          </a>
          <a download="graph.png" href={result.image.png}>
            Download PNG
          </a>
        </div>
      )}
    </aside>
  )
}
