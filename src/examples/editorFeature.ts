import { overviewFixture, whiteboardFixture } from './overviewFixture'
import { nativePreviewFeatures } from '../export/downloadCatalog'
import type { Graph } from '../freeflow/canvas/model'
import { getTemplate } from '../editor/templates'
import type { BoardTool } from '../freeflow/canvas/Whiteboard'
const configurations = {
  'feature-overview': [
    'Feature overview',
    'Build a flow using the node library, inspector and canvas controls.',
  ],
  'node-resizer': [
    'Node resizer',
    'Drag the corner of the selected node to resize it.',
  ],
  'custom-nodes': [
    'Custom nodes',
    'Choose a node from the library and edit its properties in the inspector.',
  ],
  'reconnect-edge': [
    'Reconnect an edge',
    'Drag an endpoint of the selected connection to another node.',
  ],
  'context-menu': [
    'Context menu',
    'Right-click a node or connection to open its actions.',
  ],
  'drag-drop': [
    'Drag and drop',
    'Drag a node from the library onto the canvas.',
  ],
  'save-restore': [
    'Save and restore',
    'Export a JSON document and restore it from the File menu.',
  ],
  collaboration: [
    'Collaborative editing',
    'Choose Share room and open the link in another browser to edit together.',
  ],
  eraser: ['Eraser', 'Drag across nodes or connections to erase them.'],
  lasso: ['Lasso selection', 'Draw a loop around nodes to select them.'],
  rectangle: ['Rectangle', 'Drag on the canvas to create a rectangle.'],
  'export-image': ['Image export', 'Choose SVG or PNG from the Export menu.'],
} as const
export type NativePreviewFeature = (typeof nativePreviewFeatures)[number]
export function nativePreviewFeature(value: string | null) {
  return value && nativePreviewFeatures.some((feature) => feature === value)
    ? (value as NativePreviewFeature)
    : null
}
export function featureConfig(id: NativePreviewFeature) {
  const graph = getTemplate('product-release')
  let tool: 'select' | BoardTool = 'select',
    selection: string[] = []
  if (id === 'eraser') tool = 'erase'
  if (id === 'rectangle' || id === 'lasso') tool = id
  const seed: Graph =
    id === 'feature-overview'
      ? overviewFixture()
      : id === 'eraser' || id === 'lasso'
        ? whiteboardFixture(id === 'eraser')
        : graph
  if (id === 'node-resizer' || id === 'custom-nodes') selection = ['idea']
  if (id === 'reconnect-edge') selection = [graph.edges[0].id]
  return {
    seed,
    tool,
    selection,
    title: configurations[id][0],
    hint: configurations[id][1],
  }
}
