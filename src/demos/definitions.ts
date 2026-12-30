export type ExampleId =
  (typeof import('../export/downloadCatalog').demoDownloads)[number]

interface ExampleDefinition {
  id: ExampleId
  title: string
  category: string
  summary: string
}

export const examples: readonly ExampleDefinition[] = [
  {
    id: 'auto-layout',
    title: 'One-Click Auto Arrange',
    category: 'Layouts & Simulation',
    summary: 'Compare selectable layout engines, directions, and spacing.',
  },
  {
    id: 'collaborative',
    title: 'Multiplayer Sync',
    category: 'Validation & Editing',
    summary: 'Show local and remote graph activity.',
  },
  {
    id: 'copy-paste',
    title: 'Graph Clipboard',
    category: 'Validation & Editing',
    summary: 'Duplicate selected nodes and their internal edges.',
  },
  {
    id: 'dynamic-layouting',
    title: 'Incremental Tree Layout',
    category: 'Layouts & Simulation',
    summary: 'Add children or split edges through placeholders, then relayout.',
  },
  {
    id: 'edge-routing',
    title: 'Obstacle-Aware Routing',
    category: 'Connections & Routing',
    summary: 'Route stepped connections around the graph.',
  },
  {
    id: 'editable-edge',
    title: 'Waypoint Edge Editing',
    category: 'Connections & Routing',
    summary: 'Select an edge to expose draggable route controls.',
  },
  {
    id: 'expand-collapse',
    title: 'Collapsible Tree Branches',
    category: 'Layouts & Simulation',
    summary: 'Reveal descendants and add children in a hierarchical tree.',
  },
  {
    id: 'force-layout',
    title: 'Physics Force Simulation',
    category: 'Layouts & Simulation',
    summary: 'Run an interactive force simulation with configurable forces.',
  },
  {
    id: 'freehand-draw',
    title: 'Ink Sketching',
    category: 'Drawing & Selection Tools',
    summary: 'Draw freehand strokes directly on the canvas.',
  },
  {
    id: 'helper-lines',
    title: 'Alignment Guides',
    category: 'Validation & Editing',
    summary: 'Snap to alignment guides while moving or resizing nodes.',
  },
  {
    id: 'node-position-animation',
    title: 'Motion Along Paths',
    category: 'Nodes, Shapes & Containers',
    summary: 'Switch between layouts with animated node positions.',
  },
  {
    id: 'parent-child-relation',
    title: 'Nested Group Drop',
    category: 'Nodes, Shapes & Containers',
    summary: 'Attach and detach children from a parent container.',
  },
  {
    id: 'selection-grouping',
    title: 'Group Selected Cards',
    category: 'Nodes, Shapes & Containers',
    summary: 'Group selected nodes into a shared container.',
  },
  {
    id: 'server-image',
    title: 'Headless Image Rendering',
    category: 'Canvas Basics & Themes',
    summary: 'Generate a portable diagram rendering payload.',
  },
  {
    id: 'shapes',
    title: 'Geometric Shapes',
    category: 'Nodes, Shapes & Containers',
    summary:
      'Render flowchart shapes with editable labels and connection points.',
  },
  {
    id: 'undo-redo',
    title: 'Edit History',
    category: 'Validation & Editing',
    summary: 'Restore graph changes through history controls.',
  },
]
