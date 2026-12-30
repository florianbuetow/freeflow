import { overviewWithPorts } from './examples/overviewFixture'
import { OverviewContent } from './examples/OverviewContent'
import { SharedDiagram, diagramScale } from './freeflow/canvas/sharedDiagram'
import { useContext, useEffect, useRef, useState } from 'react'
import Canvas from './freeflow/canvas/Canvas'
import { importedCanvas } from './editor/importedCanvas'
import {
  featureConfig,
  type NativePreviewFeature,
} from './examples/editorFeature'
import {
  readDocument,
  readViewport,
  freeflowDocument,
} from './editor/documentFile'
import type { Viewport } from './freeflow/types'
import { shapePath } from './editor/shapes'
import { Collaboration } from './collaboration/Collaboration'
import type { BoardTool } from './freeflow/canvas/Whiteboard'
import { exportRenderedSvg, exportPng } from './export/imageExport'
import { Icon, type IconName } from './freeflow/canvas/Icon'
import { Inspector } from './editor/Inspector'
import { Modal } from './editor/Modal'
import { Menu } from './editor/Menu'
import { palette } from './freeflow/canvas/palette'
import { useDocument } from './editor/useDocument'
import {
  copySubgraph,
  createNode,
  deleteElements,
  importGraph,
  pasteSubgraph,
  type Graph,
} from './freeflow/canvas/model'
import './App.css'

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export default function App({
  standaloneFeature,
  showDownload = true,
  embedded = false,
  initialRoom,
  onNavigate,
}: {
  standaloneFeature: NativePreviewFeature
  showDownload?: boolean
  embedded?: boolean
  initialRoom?: string
  onNavigate?: (logicalPath: string) => void
}) {
  const Container = embedded ? 'section' : 'main'
  const shared = useContext(SharedDiagram)
  const [feature] = useState(standaloneFeature)
  const [config] = useState(() => featureConfig(feature))
  const keyPrefix = 'freeflow.example.' + feature
  const { history, change, undo, redo, beginGesture } = useDocument(
    keyPrefix + '.document',
    config.seed,
    config.title,
  )
  const { graph, title } = history.present
  const [camera, setCamera] = useState<{ key: number; initial?: Viewport }>(
    () => {
      const saved =
        embedded || shared
          ? null
          : localStorage.getItem(keyPrefix + '.viewport')
      return {
        key: 0,
        initial: saved === null ? undefined : readViewport(JSON.parse(saved)),
      }
    },
  )
  const viewport = useRef<Viewport>(camera.initial ?? { x: 0, y: 0, zoom: 1 })
  const saveViewport = (vp: Viewport) => {
    viewport.current = vp
    if (!embedded && !shared)
      localStorage.setItem(keyPrefix + '.viewport', JSON.stringify(vp))
  }

  const visible = graph
  const changeTopology = change
  const changeCanvas = change
  const imported = importedCanvas(
    feature === 'feature-overview' ? overviewWithPorts(graph) : graph,
    change,
  )
  const [selection, select] = useState<string[]>(config.selection)
  const [tool, setTool] = useState<'select' | 'pan' | BoardTool>(config.tool)
  const [lassoMode, setLassoMode] = useState<'partial' | 'full'>(
    feature === 'lasso' ? 'full' : 'partial',
  )
  const [locked, setLocked] = useState(false)
  const [snap, setSnap] = useState(true)
  const [tab, setTab] = useState<'Library' | 'Outline'>('Library')
  const [query, search] = useState('')
  const [help, setHelp] = useState(false)
  const [mobile, setMobile] = useState(false)
  const [notice, setNotice] = useState('')
  const clipboard = useRef<Graph | null>(null)
  const stage = useRef<HTMLDivElement>(null),
    pointer = useRef<{ x: number; y: number } | null>(null),
    lastPaste = useRef({ key: '', count: 0 })
  const file = useRef<HTMLInputElement>(null)
  const downloadImage = async (ext: 'png' | 'svg') => {
    try {
      const canvas = stage.current?.querySelector<HTMLElement>(
        '[data-graph-surface]',
      )
      if (!canvas) throw new Error('Graph canvas is unavailable')
      const image =
        ext === 'png'
          ? await exportPng(visible, canvas)
          : new Blob([(await exportRenderedSvg(canvas)).svg], {
              type: 'image/svg+xml',
            })
      download(image, title + '.' + ext)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Image export failed')
    }
  }
  const selectedNodes = graph.nodes.filter((node) =>
    selection.includes(node.id),
  )
  const paste = (clip: Graph | null, atPointer = false) => {
    if (!clip?.nodes.length) return
    const point = atPointer ? pointer.current : null,
      key = JSON.stringify([clip, point])
    const count =
      atPointer && lastPaste.current.key === key
        ? lastPaste.current.count + 1
        : 1
    lastPaste.current = { key, count }
    const x = point
      ? point.x - Math.min(...clip.nodes.map((n) => n.x)) + 24 * (count - 1)
      : 32 * count
    const y = point
      ? point.y - Math.min(...clip.nodes.map((n) => n.y)) + 24 * (count - 1)
      : 32 * count
    const next = pasteSubgraph(graph, clip, { x, y })

    changeTopology(next.graph)
    select(next.nodeIds)
  }
  const duplicate = () => paste(copySubgraph(graph, selection))
  const remove = () => {
    if (selection.length) {
      changeTopology(deleteElements(graph, selection))
      select([])
    }
  }
  const load = (next: Graph, name: string, initial?: Viewport) => {
    setCamera((current) => ({ key: current.key + 1, initial }))
    if (initial) saveViewport(initial)
    else localStorage.removeItem(keyPrefix + '.viewport')
    change(next, name)
    select(
      [...next.nodes, ...next.edges]
        .filter((item) => item.freeflow?.selected === true)
        .map((item) => item.id),
    )
    setMobile(false)
  }
  const add = (kind: string, x: number, y: number) => {
    const item = palette.find((entry) => entry.kind === kind)
    const shape = shapePath(kind)
    if (!item && !shape) return
    const result = createNode(visible, {
      kind,
      id: 'node-' + crypto.randomUUID(),
      label: item?.label ?? kind.slice(6, 7).toUpperCase() + kind.slice(7),
      x,
      y,
      width: shape ? 110 : 184,
      height: 92,
      color: item?.color ?? '#b7a3de',
    })
    changeCanvas(result.graph)
    select([result.node.id])
    setMobile(false)
  }
  function addToView(kind: string) {
    const bounds = stage.current?.getBoundingClientRect()
    if (!bounds) return
    const vp = viewport.current,
      offset = (graph.nodes.length % 5) * 12
    add(
      kind,
      (bounds.width / diagramScale(stage.current) / 2 - vp.x) / vp.zoom -
        92 +
        offset,
      (bounds.height / diagramScale(stage.current) / 2 - vp.y) / vp.zoom -
        46 +
        offset,
    )
  }
  useEffect(() => {
    if (!notice) return
    const timeout = setTimeout(() => setNotice(''), 4500)
    return () => clearTimeout(timeout)
  }, [notice])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (shared && !shared.active()) return
      if (help) {
        if (e.key === 'Escape') setHelp(false)
        return
      }
      if (e.key === 'Escape') {
        setHelp(false)
        setMobile(false)
        select([])
        return
      }
      if (
        e.target instanceof Element &&
        e.target.closest('input,textarea,select,[contenteditable=true]')
      )
        return
      const cmd = e.metaKey || e.ctrlKey,
        k = e.key.toLowerCase()
      if (cmd && k === 'z') {
        if (e.shiftKey) redo()
        else undo()
      } else if (cmd && k === 'y') redo()
      else if (cmd && k === 'a')
        select(
          visible.nodes
            .filter((n) => n.freeflow?.selectable !== false)
            .map((n) => n.id),
        )
      else if (cmd && k === 'd') duplicate()
      else if (k === 'delete' || k === 'backspace') remove()
      else if (!cmd && k === 'v') setTool('select')
      else if (!cmd && k === 'h') setTool('pan')
      else if (k === '?') setHelp(true)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    const isEditing = (target: EventTarget | null) =>
      target instanceof Element &&
      !!target.closest('input,textarea,select,[contenteditable=true]')
    const copy = (e: ClipboardEvent) => {
      if (
        (shared && !shared.active()) ||
        help ||
        isEditing(e.target) ||
        !selectedNodes.length
      )
        return
      lastPaste.current = { key: '', count: 0 }
      clipboard.current = copySubgraph(graph, selection)
      e.clipboardData?.setData('text/plain', JSON.stringify(clipboard.current))
      e.preventDefault()
      if (e.type === 'cut') remove()
    }
    const pasteEvent = (e: ClipboardEvent) => {
      if ((shared && !shared.active()) || help || isEditing(e.target)) return
      const raw = e.clipboardData?.getData('text/plain')
      if (!raw && !clipboard.current) return
      try {
        paste(raw ? importGraph(JSON.parse(raw)) : clipboard.current, true)
        e.preventDefault()
      } catch (error) {
        setNotice(
          error instanceof Error ? error.message : 'Invalid clipboard graph',
        )
      }
    }
    window.addEventListener('copy', copy)
    window.addEventListener('cut', copy)
    window.addEventListener('paste', pasteEvent)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('copy', copy)
      window.removeEventListener('cut', copy)
      window.removeEventListener('paste', pasteEvent)
    }
  })
  const action = (
    icon: IconName,
    label: string,
    fn: () => void,
    active = false,
    disabled = false,
  ) => (
    <button
      type="button"
      className={'icon-btn' + (active ? ' active' : '')}
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={fn}
    >
      <Icon name={icon} size={16} />
    </button>
  )
  const showLibrary = [
    'feature-overview',
    'custom-nodes',
    'drag-drop',
  ].includes(feature)
  const showInspector = [
    'feature-overview',
    'custom-nodes',
    'node-resizer',
    'reconnect-edge',
  ].includes(feature)
  const showSidebar = showLibrary || showInspector
  const drawingTool =
    feature === 'eraser' || feature === 'lasso' || feature === 'rectangle'
  return (
    <Container className="workspace feature-preview" data-preview={feature}>
      <header className="topbar feature-preview__header">
        <a
          className="brand"
          href={onNavigate ? '/' : '/examples'}
          onClick={(event) => {
            if (!onNavigate) return
            event.preventDefault()
            onNavigate('/examples')
          }}
        >
          <img src="/favicon.svg" alt="" />
          Freeflow
        </a>
        <div className="crumb">
          <Icon name="layers" size={15} /> Example <span>/</span>
          <strong>{config.title}</strong>
        </div>
        <div className="bar-tools">
          {feature === 'collaboration' && (
            <Collaboration
              key={initialRoom}
              graph={graph}
              onChange={change}
              initialRoom={initialRoom}
            />
          )}
          {feature === 'save-restore' && (
            <button onClick={() => file.current?.click()}>Import JSON…</button>
          )}
          {(feature === 'save-restore' || feature === 'export-image') && (
            <Menu title="Download" icon="export" primary>
              <button
                hidden={feature !== 'save-restore'}
                onClick={() =>
                  download(
                    new Blob(
                      [
                        JSON.stringify(
                          { ...graph, viewport: viewport.current },
                          null,
                          2,
                        ),
                      ],
                      {
                        type: 'application/json',
                      },
                    ),
                    title + '.json',
                  )
                }
              >
                Download JSON
              </button>
              <button
                hidden={feature !== 'save-restore'}
                onClick={() =>
                  download(
                    new Blob(
                      [
                        JSON.stringify(
                          freeflowDocument(
                            graph,
                            viewport.current,
                            new Set(selection),
                          ),
                          null,
                          2,
                        ),
                      ],
                      { type: 'application/json' },
                    ),
                    title + '.freeflow.json',
                  )
                }
              >
                Freeflow JSON
              </button>
              <button
                disabled={!visible.nodes.length}
                onClick={() => void downloadImage('svg')}
              >
                Download SVG
              </button>
              <button
                disabled={!visible.nodes.length}
                onClick={() => void downloadImage('png')}
              >
                Download PNG
              </button>
            </Menu>
          )}
          {showDownload && (
            <a
              href={
                '/downloads/freeflow-' +
                (feature === 'collaboration' ? 'collaborative' : feature) +
                '.zip'
              }
              download
            >
              Download project
            </a>
          )}
        </div>
        <input
          hidden
          ref={file}
          type="file"
          accept=".json,application/json"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try {
              const document = readDocument(await f.text())
              load(
                document.graph,
                f.name.replace(/\.json$/i, ''),
                document.viewport,
              )
            } catch (error) {
              setNotice(
                error instanceof Error ? error.message : 'Invalid graph file',
              )
            }
          }}
        />
      </header>
      <div
        className={'workbody' + (showSidebar ? '' : ' feature-preview__wide')}
      >
        {showSidebar && (
          <aside
            className={'sidebar' + (mobile ? ' open' : '')}
            aria-label="Node library"
          >
            {showLibrary && (
              <>
                <div className="tabs">
                  {(['Library', 'Outline'] as const).map((t) => (
                    <button
                      key={t}
                      className={t === tab ? 'active' : ''}
                      onClick={() => {
                        setTab(t)
                        search('')
                      }}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <label className="searchbox">
                  <Icon name="search" size={15} />
                  <input
                    aria-label="Search nodes"
                    placeholder="Search nodes…"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
                <div>
                  <h2 className="section-name">
                    {tab === 'Library' ? 'Node library' : 'Canvas nodes'}
                    <Icon name="layers" size={14} />
                  </h2>
                  {showLibrary && tab === 'Library'
                    ? palette
                        .filter((n) =>
                          n.label.toLowerCase().includes(query.toLowerCase()),
                        )
                        .map((n) => (
                          <button
                            key={n.kind}
                            className="library-row"
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData(
                                'application/freeflow-kind',
                                n.kind,
                              )
                              e.dataTransfer.effectAllowed = 'copy'
                            }}
                            onClick={() => addToView(n.kind)}
                          >
                            <span
                              className="node-symbol"
                              style={{
                                background: n.color + '26',
                                color: n.color,
                              }}
                            >
                              <Icon name={n.icon} size={17} />
                            </span>
                            <span>
                              <strong>{n.label}</strong>
                              <small>{n.description}</small>
                            </span>
                            <span className="grip" aria-hidden="true">
                              ⠿
                            </span>
                          </button>
                        ))
                    : null}
                  {!showLibrary || tab === 'Outline'
                    ? graph.nodes
                        .filter((n) =>
                          n.label.toLowerCase().includes(query.toLowerCase()),
                        )
                        .map((n) => (
                          <button
                            key={n.id}
                            className="library-row"
                            onClick={() => select([n.id])}
                          >
                            <span
                              className="node-symbol"
                              style={{ background: n.color + '55' }}
                            >
                              <Icon name="box" size={15} />
                            </span>
                            <strong>
                              {n.label.trim() ||
                                (n.kind === 'group' ? 'Group container' : n.id)}
                            </strong>
                          </button>
                        ))
                    : null}
                </div>
              </>
            )}
            {showInspector && (
              <Inspector
                graph={graph}
                selection={selection}
                change={change}
                remove={remove}
                duplicate={duplicate}
              />
            )}
            {feature === 'feature-overview' && (
              <button className="shortcut" onClick={() => setHelp(true)}>
                <Icon name="keyboard" size={16} />
                Keyboard shortcuts
              </button>
            )}
          </aside>
        )}
        <section className="editor">
          <header className="editor-head">
            <div>
              <div className="doc-heading">
                {showSidebar && (
                  <button
                    className="mobile-library"
                    aria-label="Toggle node library"
                    onClick={() => setMobile(!mobile)}
                  >
                    <Icon name="layers" />
                  </button>
                )}
                <h1>{title}</h1>
              </div>
              <p className="subline">
                {graph.nodes.length}{' '}
                {graph.nodes.length === 1 ? 'node' : 'nodes'} ·{' '}
                {graph.edges.length}{' '}
                {graph.edges.length === 1 ? 'connection' : 'connections'}
              </p>
            </div>
            <div className="tools">
              {feature === 'feature-overview' &&
                action('undo', 'Undo', undo, false, !history.past.length)}
              {feature === 'feature-overview' &&
                action('redo', 'Redo', redo, false, !history.future.length)}
              {action(
                'cursor',
                'Select tool',
                () => setTool('select'),
                tool === 'select',
              )}
              {action('hand', 'Pan tool', () => setTool('pan'), tool === 'pan')}
              {(feature === 'feature-overview' || feature === 'drag-drop') &&
                action('grid', 'Snap to grid', () => setSnap(!snap), snap)}
              {drawingTool && (
                <button
                  onClick={() =>
                    setTool(feature === 'eraser' ? 'erase' : feature)
                  }
                >
                  {config.title}
                </button>
              )}
              {feature === 'feature-overview' && (
                <Menu
                  title={
                    tool === 'select' || tool === 'pan'
                      ? 'Draw'
                      : tool[0].toUpperCase() + tool.slice(1)
                  }
                  icon="note"
                >
                  {(['draw', 'rectangle', 'lasso', 'erase'] as const).map(
                    (mode) => (
                      <button key={mode} onClick={() => setTool(mode)}>
                        {
                          {
                            draw: 'Freehand pen',
                            rectangle: 'Rectangle',
                            lasso: 'Lasso selection',
                            erase: 'Eraser',
                          }[mode]
                        }
                      </button>
                    ),
                  )}
                </Menu>
              )}
              {tool === 'lasso' && (
                <label className="lasso-mode">
                  Selection
                  <select
                    value={lassoMode}
                    onChange={(e) =>
                      setLassoMode(e.target.value as typeof lassoMode)
                    }
                  >
                    <option value="partial">Partial</option>
                    <option value="full">Fully enclosed</option>
                  </select>
                </label>
              )}
            </div>
          </header>
          <div
            className="stage"
            ref={stage}
            onPointerDownCapture={beginGesture}
            onPointerLeave={() => {
              pointer.current = null
            }}
            onPointerMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect(),
                vp = viewport.current
              const scale = diagramScale(e.currentTarget)
              pointer.current = {
                x: ((e.clientX - box.left) / scale - vp.x) / vp.zoom,
                y: ((e.clientY - box.top) / scale - vp.y) / vp.zoom,
              }
            }}
          >
            <Canvas
              {...imported.options}
              interactionToggle={
                feature === 'feature-overview'
                  ? {
                      locked,
                      toggle: () => {
                        setLocked(!locked)
                        select([])
                      },
                    }
                  : undefined
              }
              {...(locked
                ? {
                    isNodeDraggable: () => false,
                    isNodeConnectable: () => false,
                    isNodeSelectable: () => false,
                    isEdgeSelectable: () => false,
                  }
                : {})}
              renderEdge={
                graph.edges.some((e) => e.freeflow)
                  ? imported.renderEdge
                  : undefined
              }
              key={camera.key}
              defaultViewport={embedded ? undefined : camera.initial}
              fitView={!camera.initial}
              onViewportChange={saveViewport}
              graph={graph}
              onChange={changeCanvas}
              selection={selection}
              onSelect={select}
              tool={tool}
              snap={snap}
              lassoMode={lassoMode}
              showNodeResizeControls={feature !== 'feature-overview'}
              freehandEdges
              onPaletteDrop={add}
              renderNode={(n) => {
                const original = imported.renderNode(
                  n,
                  feature === 'feature-overview' ? (
                    <OverviewContent
                      node={n}
                      graph={graph}
                      selected={selection.includes(n.id)}
                      change={changeCanvas}
                    />
                  ) : undefined,
                )
                if (original) return original
                const path = shapePath(n.kind)
                return path ? (
                  <>
                    <svg
                      className="shape-svg"
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                    >
                      <path
                        d={path}
                        fill={n.color}
                        stroke={n.color}
                        vectorEffect="non-scaling-stroke"
                      />
                    </svg>
                    <strong className="shape-label">{n.label}</strong>
                  </>
                ) : undefined
              }}
            />
            {notice && (
              <p role="alert" className="notice">
                {notice}
              </p>
            )}
          </div>
        </section>
      </div>
      <footer className="statusbar">
        <span className="saved">Saved on this device</span>
        <span>
          {config.hint ??
            (selection.length
              ? selection.length + ' selected'
              : tool === 'pan'
                ? 'Drag to pan'
                : 'Shift-click to select multiple')}
        </span>
      </footer>
      {help && (
        <div className="modal">
          <Modal label="Keyboard shortcuts" onDismiss={() => setHelp(false)}>
            <header>
              <h2>Keyboard shortcuts</h2>
              <button
                aria-label="Close shortcuts"
                onClick={() => setHelp(false)}
              >
                <Icon name="close" />
              </button>
            </header>
            <dl>
              {[
                ['Select / pan', 'V / H'],
                ['Select all', 'Ctrl / ⌘ A'],
                ['Copy, cut, paste', 'Ctrl / ⌘ C, X, V'],
                ['Duplicate', 'Ctrl / ⌘ D'],
                ['Undo', 'Ctrl / ⌘ Z'],
                ['Redo', 'Ctrl / ⌘ Shift Z'],
                ['Remove selection', 'Delete'],
                ['Clear selection', 'Esc'],
              ].map(([label, key]) => (
                <div key={label} style={{ display: 'contents' }}>
                  <dt>{label}</dt>
                  <dd>{key}</dd>
                </div>
              ))}
            </dl>
          </Modal>
        </div>
      )}
    </Container>
  )
}
