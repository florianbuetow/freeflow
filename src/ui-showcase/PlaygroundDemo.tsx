import { lazy, Suspense } from 'react'
import { ComponentDemo } from './CatalogSpecimens'
import { playgroundChoices, type PageSelection } from '../routing/pageSelection'
import { extraFeatures } from './liveFeatures'
import { exampleDownloads, demoDownloads } from '../export/downloadCatalog'
import { nativePreviewFeature } from '../examples/editorFeature'
const Workspace = lazy(() => import('../workspace/client/WorkspaceApp'))
const Gallery = lazy(() => import('../examples/Gallery')),
  Examples = lazy(() => import('../examples/Examples')),
  Demos = lazy(() => import('../demos/Demos')),
  Native = lazy(() => import('../App')),
  Workflow = lazy(() => import('../workflow-editor/WorkflowEditor'))
export function PlaygroundDemoPicker({
  value,
  choose,
}: {
  value: string
  choose: (id: string) => void
}) {
  return (
    <label>
      Try a demo{' '}
      <select value={value} onChange={(e) => choose(e.target.value)}>
        <option value="custom">Component playground</option>
        <optgroup label="Browse">
          <option value="examples">All examples</option>
          <option value="workspace">Self-hosted workspace demo</option>
        </optgroup>
        <optgroup label="Workflow templates">
          <option value="ai">AI workflow</option>
          <option value="workflow">Workflow</option>
        </optgroup>
        <optgroup label="Additional examples">
          {extraFeatures.map((feature) => (
            <option key={feature.id} value={feature.id}>
              {feature.name}
            </option>
          ))}
        </optgroup>
        <optgroup label="Examples">
          {playgroundChoices.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </optgroup>
      </select>
    </label>
  )
}
export function PlaygroundDemo({
  selection,
  navigate,
  shared = false,
  promptForKey = !shared,
}: {
  shared?: boolean
  promptForKey?: boolean
  selection: PageSelection
  navigate: (path: string) => void
}) {
  const { demo: id, example, workspace, room } = selection
  const exampleId = exampleDownloads.find((x) => 'example:' + x === id)
  const demoId = demoDownloads.find((x) => 'example:' + x === id)
  const native = id.startsWith('native:')
    ? nativePreviewFeature(id.slice(7))
    : null
  let demo
  if (id.startsWith('component:')) demo = <ComponentDemo id={id} />
  else if (id === 'workspace')
    demo = (
      <Workspace
        initialPath={workspace ?? '/workspace/dashboard'}
        onNavigate={navigate}
      />
    )
  else if (id === 'examples')
    demo = (
      <Gallery
        key={JSON.stringify([example, room])}
        initialExample={example}
        initialRoom={room}
        onNavigate={navigate}
        embedded
      />
    )
  else if (id === 'ai' || id === 'workflow')
    demo = (
      <Workflow mode={id} standalone embedded promptForKey={promptForKey} />
    )
  else if (demoId)
    demo = <Demos standaloneExample={demoId} initialRoom={room} embedded />
  else if (native)
    demo = (
      <Native
        standaloneFeature={native}
        initialRoom={room}
        showDownload={false}
        onNavigate={navigate}
        embedded
      />
    )
  else if (exampleId) demo = <Examples standaloneExample={exampleId} embedded />
  else throw new Error('Unknown playground demo ' + id)
  return <Suspense fallback={<output>Loading…</output>}>{demo}</Suspense>
}
