import { expect, it } from 'vitest'
import { featureConfig, nativePreviewFeature } from './editorFeature'
import { importGraph } from '../freeflow/canvas/model'
it('opens each workspace example in a usable state with a valid selection', () => {
  for (const id of [
    'node-resizer',
    'custom-nodes',
    'reconnect-edge',
    'context-menu',
    'drag-drop',
    'save-restore',
    'collaboration',
    'eraser',
    'lasso',
    'rectangle',
    'export-image',
  ]) {
    const feature = nativePreviewFeature(id)
    if (!feature) throw new Error(`Missing native preview ${id}`)
    const config = featureConfig(feature),
      graph = importGraph(config.seed)
    expect(config.title).not.toBe('Product release')
    expect(config.hint).toBeTruthy()
    expect(
      config.selection.every((key) =>
        [...graph.nodes, ...graph.edges].some((e) => e.id === key),
      ),
    ).toBe(true)
  }
  expect(nativePreviewFeature('unknown')).toBeNull()
  expect(nativePreviewFeature('editable-edge')).toBeNull()
})
