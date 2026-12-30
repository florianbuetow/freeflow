export const apiNotes: Record<string, string> = {
  Freeflow:
    'Render an interactive graph inside a sized parent. Use controlled nodes and edges with their change handlers, or supply default collections for internal state.',
  FreeflowProvider:
    'Create a graph store for hooks and controls rendered outside Freeflow.',
  Background:
    'Draw a viewport-aware dot, line, or cross pattern behind the graph.',
  Controls:
    'Add zoom, fit-view, and interaction-lock controls to a graph panel.',
  ControlButton: 'Add a custom action to a Controls panel.',
  MiniMap:
    'Draw a scaled graph overview and optionally support click, pan, keyboard, and wheel navigation.',
  MiniMapNode: 'Render one measured node inside a MiniMap.',
  Panel: 'Position interface content at a named graph corner.',
  ViewportPortal: 'Mount React content in the transformed graph layer.',
  Handle:
    'Add a source or target port to a custom node. Assign an ID when one node exposes multiple ports of the same type.',
  BaseEdge:
    'Render an SVG edge, its wider pointer target, and an optional label.',
  EdgeText:
    'Place SVG text and an optional measured background at graph coordinates.',
  EdgeLabelRenderer: 'Mount interactive HTML edge content in the label layer.',
  NodeToolbar: 'Anchor contextual controls beside one or more nodes.',
  EdgeToolbar: 'Anchor contextual controls at the current edge label position.',
  NodeResizeControl: 'Add one resize handle or side line to a custom node.',
  NodeResizer: 'Add all eight resize controls around a node.',

  BaseNode:
    'Create a focusable custom-node surface that forwards div props and its ref.',
  BaseNodeHeader: 'Create the header region of a composed node.',
  BaseNodeHeaderTitle: 'Render the heading used by a BaseNode header.',
  BaseNodeContent: 'Create the main content region of a composed node.',
  BaseNodeFooter: 'Create the footer region of a composed node.',
  BaseHandle:
    'Render a graph Handle inside a node or an equivalent button outside a node.',
  ButtonHandle: 'Pair a labeled action with a connection handle.',
  LabeledHandle: 'Render a connection handle with a visible port label.',
  DatabaseSchemaNode: 'Render a table name, columns, and primary-key markers.',
  DevTools: 'Display graph counts, viewport values, and change information.',
  NodeSearch: 'Filter the graph by node label and select the chosen result.',
  ZoomSlider: 'Control zoom continuously with a range input.',
  ZoomSelect: 'Choose zoom from a fixed set of percentages.',
  AnimatedSvgEdge:
    'Draw a path with optional dashed styling, marker motion, or animated stroke movement.',
  Appendix: 'Hide supporting details inside a disclosure element.',
  StatusIndicator:
    'Show a labeled idle, waiting, running, completed, or failed state.',
  Tooltip: 'Reveal a short hint while its trigger is focused or hovered.',
  PlaceholderNode: 'Render a compact action for inserting the next graph step.',
  LabeledGroupNode: 'Render a bordered group with a visible heading.',
  EdgeWithButton: 'Place an action button at an edge midpoint.',
  EdgeWithData: 'Render edge data at the path midpoint.',
  EdgeWithNodeData: 'Read connected nodes and display their data on an edge.',

  TypedHandle: 'Render a typed port with visible compatibility state.',
  LoopEdge: 'Render a routed feedback edge around two nodes.',
  SelfConnectingEdge: 'Render a loop that leaves and returns to the same node.',
  CollapsibleNode:
    'Hide node content while retaining configured connection ports.',
  StickyNoteNode:
    'Render editable note text with selectable colors and calculated text contrast.',
  DynamicPortList: 'Render typed port rows with add and remove controls.',
  ScopedPortalProvider:
    'Create and attach a themed DOM container for overlays.',
  ScopedPortal: 'Render children into the nearest scoped portal container.',
  usePortalContainer: 'Read the DOM container created by ScopedPortalProvider.',
  collapseSubflow:
    'Replace selected nodes with one subflow that records inner nodes, edges, and proxy ports.',
  expandSubflow:
    'Restore a subflow’s contents and reconnect its external edges.',
  isTypedPortCompatible: 'Check one source type against accepted target types.',
  hasUncontrolledCycle:
    'Detect directed cycles after excluding edge IDs marked as intentional loops.',
  pruneOrphanedPortEdges:
    'Remove edges whose dynamic source ports no longer exist.',
  copyGraphSelection: 'Copy selected nodes and included internal edges.',
  pasteGraphSelection: 'Insert a copied graph with fresh IDs and an offset.',
  createGraphHistory:
    'Create bounded graph history with undo, redo, and batching.',
  contrastTextColor:
    'Choose dark or light text by calculating background contrast.',
  PORT_TYPE_META:
    'Describe the label and CSS token for each supported typed-port kind.',
  STICKY_NOTE_SWATCHES: 'List the named colors offered by StickyNoteNode.',
  getLoopEdgePath: 'Calculate a routed loop path and label coordinates.',
  getSelfLoopEdgePath: 'Calculate a self-loop path and label coordinates.',

  FlowStudio: 'Expose the builder parts through one compound component object.',
  FlowStudioRoot:
    'Create builder state, runtime context, persistence, and shell.',
  FlowStudioHeader:
    'Render controls for templates, history, notes, layout, theme, panels, and execution.',
  FlowStudioPalette:
    'List searchable node definitions and add them by click or drag.',
  FlowStudioCanvas:
    'Render workflow nodes, typed ports, notes, execution states, edges, and graph controls.',
  FlowStudioInspector:
    'Edit the selected node from its schema and show run output or a waiting decision.',
  FlowStudioRunLog:
    'Render execution events in order with expandable payloads and resize controls.',
  FlowStudioLayout:
    'Compose the default header, palette, canvas, inspector, and log arrangement.',
  createLocalExecutionPort:
    'Run ready nodes in memory, route outputs, pause for decisions, and emit events.',
  applyRunSnapshot:
    'Build client run state from an execution snapshot and its events.',
  createInitialRunViewState:
    'Return the idle client state used before execution.',
  isFinalRunStatus:
    'Recognize completed, incomplete, failed, and cancelled executions.',
  assembleStepInputs:
    'Rebuild one node’s configuration and visible upstream outputs from execution events.',
  reduceRunEvent:
    'Apply one ordered event to run state while ignoring duplicate or stale sequences.',
  ERROR_PORT_ID: 'Identify the output port reserved for handled failures.',
  extractDynamicSourceHandles:
    'Collect port IDs from branches and decision actions.',
  mapDiagramToDefinition:
    'Convert an editable workflow diagram to its execution model.',
  stripRemovedDynamicPortEdges:
    'Remove edges from deleted dynamic source ports.',
  validateExecutableDiagram:
    'Reject missing starts, cycles, reserved ports, and invalid decision requests.',
  matchesOutputPort:
    'Check whether an edge matches a named route or default broadcast.',
  QUOTA_APPROVAL_DIAGRAM: 'Provide the built-in quota approval workflow.',
  SUPPORT_TRIAGE_DIAGRAM: 'Provide the built-in support triage workflow.',
  STARTER_NODE_TYPES:
    'List built-in node definitions, fields, port types, and outputs.',
  STARTER_TEMPLATES:
    'List workflow diagrams available from the builder header.',
  createStarterExecutors:
    'Create local executors for the built-in node definitions.',
  createFlowStudioStore:
    'Create builder state for diagrams, history, panels, runs, drafts, and chat sessions.',
  collectVariableSuggestions:
    'List global values and reachable upstream outputs.',
  getUpstreamAncestors:
    'Traverse incoming edges and return reachable ancestors.',
  isValidWallTime: 'Validate date and time field strings with calendar checks.',
  isWholeVariableReference:
    'Detect a field containing exactly one variable expression.',
  resolveTemplate:
    'Resolve supported variable expressions from an execution context.',
  validateNodeProperties:
    'Validate node values against field definitions and variables.',

  useFreeflow:
    'Access camera, coordinate, query, update, and deletion commands.',
  useNodesState:
    'Create node state and a handler that applies NodeChangeset updates.',
  useEdgesState:
    'Create edge state and a handler that applies EdgeChangeset updates.',
  useNodes: 'Subscribe to the current node collection.',
  useEdges: 'Subscribe to the current edge collection.',
  useNode: 'Subscribe to one node by ID.',
  useEdge: 'Subscribe to one edge by ID.',
  useNodeId: 'Read the custom node ID from node runtime context.',
  useViewport: 'Subscribe to viewport translation and zoom.',
  useNodeConnections: 'Subscribe to connections for a node or handle.',
  useNodesData: 'Subscribe to one node or a list of nodes by ID.',
  useNodesInitialized:
    'Report whether relevant visible nodes have measured dimensions.',
  useUpdateNodeInternals:
    'Remeasure nodes after custom content or handles change.',
  useConnection: 'Select state from the connection currently being drawn.',
  addEdge:
    'Add a connection unless endpoints are missing or an equivalent edge exists.',
  reconnectEdge:
    'Replace an edge’s endpoints and optionally regenerate its ID.',
  getNodesBounds: 'Calculate one rectangle enclosing measured nodes.',
  getViewportForBounds:
    'Calculate a viewport that centers bounds within padding limits.',
  getIncomers: 'Return nodes with an edge into the supplied node.',
  getOutgoers: 'Return nodes reached by edges leaving the supplied node.',
  getConnectedEdges: 'Return edges incident to any supplied node.',
  BackgroundVariant: 'Select dots, lines, or crosses for Background.',
  BezierEdge: 'Render an edge using cubic Bézier geometry.',
  ConnectionLineType: 'Select path geometry for a connection preview.',
  ConnectionMode:
    'Choose strict source-to-target or loose handle connection rules.',
  EdgeChangeset: 'Accumulate edge edits and apply them to an edge collection.',
  NodeChangeset: 'Accumulate node edits and apply them to a node collection.',
  experimental_useOnEdgesChangeMiddleware: 'Register edge-change middleware.',
  experimental_useOnNodesChangeMiddleware: 'Register node-change middleware.',
  getBezierEdgeCenter: 'Evaluate a cubic curve midpoint and source offsets.',
  getBezierPath: 'Create a directional cubic path with label metadata.',
  getEdgeCenter: 'Return the midpoint and source offsets between two points.',
  getSimpleBezierPath:
    'Create a path with controls halfway along handle directions.',
  getSmoothStepPath: 'Create an orthogonal path with optional rounded bends.',
  getStraightPath: 'Create a straight path and midpoint metadata.',
  isEdge: 'Check whether an object has edge identity and endpoints.',
  isNode: 'Check whether an object has node identity and position.',
  MarkerType: 'Select an open or closed arrow marker.',
  PanOnScrollMode:
    'Constrain wheel panning to both axes, horizontal, or vertical.',
  Position: 'Name the left, right, top, or bottom node side.',
  ResizeControlVariant: 'Select a resize handle or line.',
  SelectionMode:
    'Choose full containment or partial overlap for region selection.',
  SimpleBezierEdge: 'Render an edge using simple Bézier geometry.',
  SmoothStepEdge: 'Render an orthogonal edge with rounded bends.',
  StepEdge: 'Render an orthogonal edge with square bends.',
  StraightEdge: 'Render a direct line between endpoints.',
  useConnectionStore: 'Subscribe to a selected connection-store value.',
  useEdgesStore: 'Subscribe to edge records and lookups.',
  useEqualSelector:
    'Retain the previous selector value when comparison succeeds.',
  useInternalNode:
    'Read one internal node with absolute position and measured size.',
  useInternalNodes: 'Read existing internal records for a list of node IDs.',
  useKeyPress:
    'Track a key combination on a target while respecting editable controls.',
  useNodesStore: 'Subscribe to node records and lookups.',
  useOnSelectionChange: 'Run a callback when selected node or edge IDs change.',
  useOnViewportChange:
    'Run callbacks when viewport movement starts, updates, or ends.',
  useOptionsStore: 'Subscribe to a graph option or callback.',
  useFreeflowStoreApi: 'Access the nearest graph store and its state slices.',
  useSelectionStore: 'Subscribe to selection state.',
  useShallow: 'Preserve shallowly equal object or array selector results.',
  useViewportStore: 'Subscribe to viewport state.',
  BASE_THEME_TOKENS:
    'Default CSS custom property values shared by pluggable Freeflow themes.',
  BUILTIN_THEMES: 'List of all nine built-in pluggable Freeflow theme presets.',
  ThemeRegistry:
    'Store and resolve named Freeflow theme presets and custom plugins.',
  createThemeRegistry:
    'Create an isolated theme registry seeded with optional themes.',
  defineTheme: 'Validate and normalize a pluggable Freeflow theme definition.',
  themeToCss:
    'Serialize a Freeflow theme’s CSS custom properties and rules into a stylesheet string.',
  defaultThemeRegistry:
    'Shared registry preloaded with all built-in Freeflow theme presets.',
  registerTheme:
    'Register a custom Freeflow theme into the default theme registry.',
  getTheme: 'Look up a registered Freeflow theme by ID.',
  listThemes: 'Return all themes registered in the default theme registry.',
  resolveTheme:
    'Resolve a theme ID string or FreeflowTheme object using the default registry.',
  flowchartTheme:
    'Built-in Flowchart theme preset with kind-tinted cards and dot grid.',
  builderTheme:
    'Built-in Builder theme preset with inverted dark footers and ringed handles.',
  sageTheme:
    'Built-in Sage theme preset with solid organic cards and dashed arrowless links.',
  violetTheme:
    'Built-in Violet glass dark theme preset with blurred cards and glowing icons.',
  charcoalTheme:
    'Built-in Charcoal dark theme preset with header bands and uppercase titles.',
  paperTheme:
    'Built-in Paper theme preset with soft layered shadows and warm surfaces.',
  blueprintTheme:
    'Built-in Blueprint theme preset with monospace titles and technical line grid.',
  brutalTheme:
    'Built-in Brutalist theme preset with hard shadows, cross grid, and square corners.',
  swissTheme:
    'Built-in Swiss theme preset with top accent bars and square geometry.',
  FreeflowThemeProvider:
    'Scope a pluggable Freeflow theme and its CSS variables to a subtree.',
  FreeflowThemeScope:
    'Provide an already-resolved Freeflow theme context to descendants.',
  themeStyleVariables:
    'Convert a FreeflowTheme into inline React CSS custom properties.',
  useFreeflowTheme:
    'Read the active FreeflowTheme from the nearest theme provider or canvas.',
  THEMED_NODE_TYPES:
    'Ready-to-use nodeTypes map for themed cards, decisions, lanes, and notes.',
  ThemedCardNode:
    'Render a theme-aware pipeline card with kind icon, status pill, and four-side handles.',
  ThemedDecisionNode:
    'Render a theme-aware rotated decision diamond with four-side handles.',
  ThemedLaneNode:
    'Render a theme-aware group lane container with a positioned header.',
  ThemedNoteNode:
    'Render a theme-aware sticky note card with optional rotation.',
}
