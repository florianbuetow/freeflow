import {
  demoDownloads,
  exampleDownloads,
  nativePreviewFeatures,
} from '../export/downloadCatalog'

type DemoId =
  | (typeof demoDownloads)[number]
  | (typeof exampleDownloads)[number]
  | (typeof nativePreviewFeatures)[number]

function section(category: string, entries: [DemoId, string][]) {
  return entries.map(([id, name]) => {
    if (nativePreviewFeatures.some((item) => item === id))
      return { category, name, route: '/examples/' + id }
    return { category, name, demoId: id, route: '/examples?example=' + id }
  })
}

export const exampleCatalog = [
  ...section('Canvas Basics & Themes', [
    ['feature-overview', 'Canvas Overview'],
    ['theme-playground', 'Theme Playground'],
    ['base', 'Minimal Theme'],
    ['dark', 'Dark Theme'],
    ['tailwind', 'Utility-Class Styling'],
    ['turbo', 'Neon Accent Theme'],
    ['save-restore', 'JSON Snapshot Persistence'],
    ['export-image', 'Client PNG & SVG Export'],
    ['server-image', 'Headless Image Rendering'],
  ]),
  ...section('Nodes, Shapes & Containers', [
    ['custom-nodes', 'Custom Card Templates'],
    ['shapes', 'Geometric Shapes'],
    ['node-resizer', 'Resizable Cards'],
    ['rotate', 'Free Rotation'],
    ['toolbar', 'Contextual Card Actions'],
    ['drag-handle', 'Header-Only Dragging'],
    ['edge-drop', 'Drop-to-Create Node'],
    ['delete-middle', 'Bridge on Node Removal'],
    ['easy-connect', 'Full-Card Connecting'],
    ['node-intersections', 'Overlap Detection'],
    ['update', 'Live Node State Updates'],
    ['node-position-animation', 'Motion Along Paths'],
    ['stress', 'Large Graph Benchmark'],
    ['selection-grouping', 'Group Selected Cards'],
    ['parent-child-relation', 'Nested Group Drop'],
    ['subflow', 'Nested Subgraphs'],
  ]),
  ...section('Connections & Routing', [
    ['edge-types', 'Built-in Link Geometries'],
    ['custom-edges', 'Custom Link Renderers'],
    ['edge-markers', 'Arrowheads & Caps'],
    ['edge-label-renderer', 'Interactive Link Badges'],
    ['edge-toolbar', 'Inline Link Actions'],
    ['floating-edges', 'Perimeter Connectors'],
    ['simple-floating-edges', 'Cardinal Connectors'],
    ['edge-routing', 'Obstacle-Aware Routing'],
    ['editable-edge', 'Waypoint Edge Editing'],
    ['data-edges', 'Animated Data Links'],
    ['connection-line', 'Styled Drag Preview'],
    ['multi-connection', 'Batch Multi-Connect'],
    ['reconnect-edge', 'Rewire Link Endpoints'],
    ['delete-edge-drop', 'Detach Link on Drop'],
    ['edge-intersection', 'Drop Node onto Link'],
    ['temporary', 'Draft Preview Links'],
  ]),
  ...section('Validation & Editing', [
    ['connection-limit', 'Port Capacity Limit'],
    ['prevent-cycles', 'Acyclic Graph Guard'],
    ['target-validation', 'Target Compatibility Rules'],
    ['proximity', 'Magnetic Auto-Connect'],
    ['helper-lines', 'Alignment Guides'],
    ['copy-paste', 'Graph Clipboard'],
    ['undo-redo', 'Edit History'],
    ['context-menu', 'Right-Click Menus'],
    ['drag-drop', 'Palette Drag-and-Drop'],
    ['contextual-zoom', 'Semantic Level of Detail'],
    ['computing', 'Reactive Data Pipeline'],
    ['events', 'Lifecycle Event Hooks'],
    ['touch', 'Touch & Gesture Input'],
    ['collaborative', 'Multiplayer Sync'],
  ]),
  ...section('Layouts & Simulation', [
    ['auto-layout', 'One-Click Auto Arrange'],
    ['dagre-tree', 'Layered Dagre Layout'],
    ['elk-tree', 'ELK Hierarchical Layout'],
    ['elk-multiple-handles', 'ELK Multi-Port Layout'],
    ['horizontal', 'Left-to-Right Graph'],
    ['expand-collapse', 'Collapsible Tree Branches'],
    ['dynamic-layouting', 'Incremental Tree Layout'],
    ['force-layout', 'Physics Force Simulation'],
    ['collisions', 'Collision Avoidance'],
  ]),
  ...section('Drawing & Selection Tools', [
    ['freehand-draw', 'Ink Sketching'],
    ['rectangle', 'Box Drawing Tool'],
    ['lasso', 'Freeform Lasso Select'],
    ['eraser', 'Stroke Eraser'],
  ]),
]
