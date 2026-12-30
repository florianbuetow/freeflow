import type {
  demoDownloads,
  templateDownloads,
} from '../export/downloadCatalog.ts'
interface Guide {
  file: string
  steps: string[]
}
export const guides: Record<
  (typeof demoDownloads)[number] | (typeof templateDownloads)[number],
  Guide
> = {
  'node-position-animation': {
    file: 'src/editor/useAnimatedLayout.ts',
    steps: [
      'Build each preset as a complete graph while keeping stable node IDs across layouts.',
      'Pass the current graph and target graph to useAnimatedLayout so each animation frame interpolates node coordinates.',
      'Render the interpolated frame while it is active and render the committed target afterward. Reduced-motion mode skips interpolation.',
    ],
  },
  shapes: {
    file: 'src/demos/ShapesDemo.tsx',
    steps: [
      'Represent each shape as node data containing a path key, label and color. ShapeSilhouette resolves the local SVG path table.',
      'Convert a library click or canvas drop into graph coordinates and add a selected shape node with explicit dimensions.',
      'Use node data updates for labels and colors, NodeResizer for dimensions, and the same silhouette component in the minimap.',
    ],
  },
  'edge-routing': {
    file: 'src/demos/libavoidRouting.ts',
    steps: [
      'Load libavoid once, create an orthogonal router, and register node rectangles as routing obstacles.',
      'Convert each Freeflow handle into a directional pin and attach every edge to the matching source and target pins.',
      'Process all routes together and return SVG paths plus label points. RoutedPortsDemo recomputes the map whenever graph geometry changes.',
    ],
  },
  'editable-edge': {
    file: 'src/freeflow/canvas/Canvas.tsx',
    steps: [
      'Store the selected route name and optional graph-space control points on each edge.',
      'Resolve the visible path with editableEdgeGeometry and draw endpoint, insertion and control handles over the canvas path.',
      'Insert, drag or remove points through Canvas callbacks. Freehand edge creation records sampled points while Space is held.',
    ],
  },
  'helper-lines': {
    file: 'src/demos/HelperLinesDemo.tsx',
    steps: [
      'Compare the moving node edges and centers with the stationary node geometry using a fixed graph-space threshold.',
      'Choose the closest horizontal and vertical matches and expose each match as a canvas guide.',
      'Apply the matching coordinate during drag or resize, then clear the guide state when the gesture ends.',
    ],
  },
  collaborative: {
    file: 'src/collaboration/yjsRoomClient.ts',
    steps: [
      'Create a Y.Doc and connect it to the room URL through WebsocketProvider.',
      'Store nodes and edges as field-level Y.Map entries so concurrent edits can merge without replacing an entire record.',
      'Apply local graph changes in Yjs transactions and observe remote updates to rebuild the Freeflow graph. Destroy the provider and document on close.',
    ],
  },
  'copy-paste': {
    file: 'src/freeflow/canvas/model.ts',
    steps: [
      'Collect selected nodes, their descendants, and edges whose endpoints are included in the copied set.',
      'Allocate new IDs on paste and rewrite node parents, edge endpoints, handles and saved bend points through one ID map.',
      'Translate the pasted subgraph to the pointer position or a repeated offset, commit it as one history change, and select the new elements.',
    ],
  },
  'undo-redo': {
    file: 'src/demos/Demos.tsx',
    steps: [
      'Create nodes from pane clicks by converting the pointer to graph coordinates.',
      'Capture one previous graph per committed action and clear the future stack whenever a new action begins.',
      'Coalesce repeated updates from one pointer gesture. Undo and redo exchange the current graph with the appropriate history stack.',
    ],
  },
  'selection-grouping': {
    file: 'src/demos/GroupingDemo.tsx',
    steps: [
      'Collect the selected top-level nodes and pass their IDs to groupNodes.',
      'Create a padded parent around their world-space bounds, assign parentId, and retain child positions relative to the group.',
      'Resize groups after child changes. Ungroup restores each child to world coordinates before removing the parent.',
    ],
  },
  'parent-child-relation': {
    file: 'src/demos/GroupingDemo.tsx',
    steps: [
      'During a drag, test the node center against every available group and mark the containing group as the drop target.',
      'On release, attach the node by converting its world coordinates into coordinates relative to the selected parent.',
      'Detach a child when its center leaves the parent and convert its position back to world coordinates.',
    ],
  },
  'expand-collapse': {
    file: 'src/demos/graphAlgorithms.ts',
    steps: [
      'Keep the complete hierarchy immutable and track expansion as a separate set of node IDs.',
      'Walk from root nodes through outgoing edges, descending only from expanded parents to build the visible subgraph.',
      'Lay out visible nodes, merge their positions back into the full graph, and preserve hidden descendants for the next expansion.',
    ],
  },
  'auto-layout': {
    file: 'src/layout/engines.ts',
    steps: [
      'Validate direction and spacing, then adapt the same Freeflow graph to Dagre, D3 Hierarchy, or ELK.',
      'Feed each engine explicit node dimensions and edges. Convert returned centers or top-left positions back into Freeflow coordinates.',
      'Keep only the latest asynchronous result, update optional ELK bend points, and fit the returned nodes in the canvas.',
    ],
  },
  'force-layout': {
    file: 'src/layout/engines.ts',
    steps: [
      'Convert node centers into simulation particles and edges into D3 link records.',
      'Apply link distance, many-body charge, centering and collision forces, then write each tick back as top-left node coordinates.',
      'Pin dragged nodes with fixed coordinates. The demo can pause, resume, step, clear pins, or add a new connected particle.',
    ],
  },
  'dynamic-layouting': {
    file: 'src/demos/DynamicLayoutDemo.tsx',
    steps: [
      'Append a child node and edge to the selected step. A placeholder becomes a normal step before it receives a new placeholder child.',
      'Insert a node on an edge by deleting that edge and creating two replacement edges through the new node.',
      'Run the local D3 hierarchy adapter after every structural edit and animate from the current graph to the arranged result.',
    ],
  },
  'freehand-draw': {
    file: 'src/freeflow/canvas/Whiteboard.tsx',
    steps: [
      'Capture pointer and coalesced events from the Whiteboard and convert each sample to graph coordinates with optional pen pressure.',
      'On release, compute the stroke bounds and normalize points relative to the new drawing node.',
      'Use perfect-freehand to create the filled outline. Canvas rendering, export, selection and erasing all consume the same stored stroke.',
    ],
  },
  'server-image': {
    file: 'src/export/renderServer.ts',
    steps: [
      'Post the graph and requested format to the local render endpoint after the initial mount and after graph edits settle.',
      'Validate the graph and dimensions, render a self-contained SVG, and queue PNG rasterization through an offline Chromium page.',
      'Ignore stale preview responses and expose the newest SVG or PNG as a downloadable result.',
    ],
  },
  workflow: {
    file: 'src/workflow-editor/workflowRuntime.ts',
    steps: [
      'Edit node configuration directly in the canvas and insert supported steps through an edge action.',
      'Topologically order the graph, gather active incoming values, and evaluate Start, Transform, Join, Branch, and Output nodes in dependency order.',
      'Record running, completed, skipped, cancelled, and failed states per node. A selected branch activates only its matching outgoing handle.',
    ],
  },
  ai: {
    file: 'src/workflow-editor/WorkflowEditor.tsx',
    steps: [
      'Configure chat and image endpoints, credentials, and default models in the editor settings. Node-level models override the defaults.',
      'Gather active text and system inputs by handle, then call the AI SDK text stream or image generator with the configured provider.',
      'Publish streamed text and final images through node run state. AbortController cancellation stops the active request and marks unfinished nodes cancelled.',
    ],
  },
}
