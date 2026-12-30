export const demoDownloads = [
  'auto-layout',
  'collaborative',
  'copy-paste',
  'dynamic-layouting',
  'edge-routing',
  'editable-edge',
  'expand-collapse',
  'force-layout',
  'freehand-draw',
  'helper-lines',
  'node-position-animation',
  'parent-child-relation',
  'selection-grouping',
  'server-image',
  'shapes',
  'undo-redo',
] as const
export const templateDownloads = ['workflow', 'ai'] as const

const nativePreviewDownloads = [
  'feature-overview',
  'node-resizer',
  'custom-nodes',
  'reconnect-edge',
  'context-menu',
  'drag-drop',
  'save-restore',
  'eraser',
  'lasso',
  'rectangle',
  'export-image',
] as const

export const nativePreviewFeatures = [
  ...nativePreviewDownloads,
  'collaboration',
] as const

export const exampleDownloads = [
  'connection-limit',
  'prevent-cycles',
  'target-validation',
  'custom-edges',
  'delete-edge-drop',
  'edge-label-renderer',
  'edge-toolbar',
  'edge-markers',
  'floating-edges',
  'simple-floating-edges',
  'edge-intersection',
  'computing',
  'database',
  'slideshow',
  'data-edges',
  'proximity',
  'validation',
  'edge-drop',
  'delete-middle',
  'contextual-zoom',
  'styling',
  'theme-playground',
  'testing',
  'essentials',
  'multi-connection',
  'floating-intersections',
  'rotate',
  'stress',
  'temporary',
  'edge-workbench',
  'drag-handle',
  'collisions',
  'hierarchy-ports',
  'easy-connect',
  'connection-line',
  'edge-types',
  'node-intersections',
  'dagre-tree',
  'elk-tree',
  'elk-multiple-handles',
  'toolbar',
  'update',
  'events',
  'touch',
  'base',
  'dark',
  'tailwind',
  'turbo',
  'subflow',
  'horizontal',
] as const

export function archiveRequest(url: string) {
  const pathname = decodeURIComponent(new URL(url, 'http://localhost').pathname)
    .replaceAll('\\', '/')
    .replace(/\/{2,}/g, '/')
  return /^\/downloads\/freeflow-([a-z0-9-]+)\.zip$/i
    .exec(pathname)?.[1]
    .toLowerCase()
}
