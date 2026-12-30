import {
  exampleDownloads,
  nativePreviewFeatures,
  templateDownloads,
} from '../export/downloadCatalog'
import { playgroundChoices } from '../routing/pageSelection'

const catalog = playgroundChoices.map(({ id, name, category }) => ({
  id,
  name,
  category,
}))
const ids = new Set(catalog.map((item) => item.id))
const appendedComponentDemos = [
  { id: 'component:typed-ports', name: 'Typed color-coded handles' },
  { id: 'component:loop-edges', name: 'Loop & feedback edges' },
  { id: 'component:sticky-notes', name: 'Sticky notes' },
  { id: 'component:collapsible-nodes', name: 'Collapsible nodes' },
  { id: 'component:dynamic-ports', name: 'Dynamic branch ports' },
  { id: 'component:subflow-collapse', name: 'Subflow collapse & expand' },
  { id: 'component:multi-output', name: 'Multi-output & Visualize node' },
  { id: 'component:portal-variables', name: 'Variable picker & scoped portal' },
]

const componentDemos = [
  { id: 'component:base', name: 'Base node components' },
  { id: 'component:nodes', name: 'Node utilities' },
  { id: 'component:handles', name: 'Handle components' },
  { id: 'component:edges', name: 'Edge components' },
]

export const extraFeatures = [
  ...componentDemos.map((item) => ({
    ...item,
    category: 'UI components',
  })),
  ...exampleDownloads
    .filter((id) => !ids.has('example:' + id))
    .map((id) => ({
      id: 'example:' + id,
      name: id.replaceAll('-', ' '),
      category: 'More examples',
    })),
  ...nativePreviewFeatures
    .filter((id) => !ids.has('native:' + id))
    .map((id) => ({
      id: 'native:' + id,
      name: id === 'collaboration' ? 'Shared graph room' : id,
      category: 'More examples',
    })),
  ...appendedComponentDemos.map((item) => ({
    ...item,
    category: 'UI components',
  })),
]
export const liveFeatures = [
  ...templateDownloads.map((id) => ({
    id,
    name: id === 'ai' ? 'AI workflow' : 'Workflow',
    category: 'Workflow templates',
  })),
  ...catalog,
  ...extraFeatures,
]
