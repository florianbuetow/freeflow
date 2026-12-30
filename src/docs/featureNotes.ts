// Each key is a Freeflow example identifier. The first sentence is the compact
// catalog description. Later sentences become the example's local usage steps.
export const featureNotes: Record<string, string> = {
  workflow:
    'Choose a path by matching text in a branch. Enter Friday release in Start, keep the condition set to release, and choose Run workflow. Change the text to Friday draft and run again to bypass the uppercase transform.',
  ai: 'Turn a field observation into an illustrated caption. Configure the text and image endpoints in Settings and edit Field notes. Run the workflow to see the caption and use it as the image prompt.',
  'node-position-animation':
    'Move a recording workflow between different arrangements. Choose Circle and then Grid. Follow Captions as the positions change while the connections remain intact.',
  shapes:
    'Map an incident response with twelve editable shapes. Change the color of Evidence cache and find its matching cylinder in the minimap. Double-click a shape to rename it or drag a corner to resize it.',
  'edge-routing':
    'Follow eight named connections through a webhook pipeline. Move Payload Cleanup toward Release Queue and follow the bends around the cards. Trace the invalid output to Operations Inbox and the clean output to Release Queue.',
  'editable-edge':
    'Edit connection routes by manipulating points on the canvas. Select an edge, choose Linear, Step, Catmull-Rom, or Bezier Catmull-Rom, then insert or drag a route point. Confirm that the visible path and its larger pointer target follow the same geometry.',
  'helper-lines':
    'Align the tasks on a release board. Drag the Release brief toward Quality review and watch for a guide. Resize the brief until its right edge snaps to the guide.',
  collaborative:
    'Share a diagram between two browsers using Yjs. Open the same room in two windows and move a task. Disconnect one client, edit the other graph and reconnect to see the changes arrive.',
  'copy-paste':
    'Copy selected nodes with their eligible internal connections. Select connected nodes, choose Copy, and paste at the pointer or with the toolbar. Confirm that pasted nodes receive new IDs while handles, parents, bend points, and internal edges remain connected.',
  'undo-redo':
    'Step backward and forward through your edits. Click an empty part of the canvas to add a node, then drag it. Undo the move and redo it to return to the new position.',
  'selection-grouping':
    'Move Design and Build together without moving Brief or Ship. Select Design, hold Shift and select Build, then choose Group Nodes. Drag the group by its border and choose Ungroup to move the tasks separately.',
  'parent-child-relation':
    'Attach and detach nodes by dropping them across group boundaries. Drag an ungrouped node over a highlighted container and release it inside. Move the parent, then drag the child outside and confirm that its world position is preserved.',
  'expand-collapse':
    'Explore a tree one branch at a time. Choose Fold branch to hide a branch’s descendants. Open the branch again and choose Add child to grow the tree.',
  'auto-layout':
    'Compare Dagre, D3 Hierarchy and ELK on one graph. Choose a layout engine and direction, change Rank gap and select Apply layout. Check how the spacing changes between levels while the graph stays in view.',
  'force-layout':
    'Arrange a graph with a force simulation. Click the pane to add a node or click a node to attach a child. Adjust Strength and Distance, then resume and pause the simulation to inspect the result.',
  'dynamic-layouting':
    'Add a branch or insert a step into an existing path. Click a placeholder to grow the tree. Choose the plus on a connection to insert a step and watch the tree rearrange.',
  'freehand-draw':
    'Sketch a route between Trailhead and Lookout below the ridge. Choose Drawing Mode and draw a line. Switch to Selection Mode to move the new mark independently of the mountain and sun.',
  'server-image':
    'Preview an SVG or PNG produced by the local server. Drag a node and wait for the preview to update. Download the image and compare it with the latest node positions.',

  'feature-overview':
    'Plan a release with a checklist, a resizable gate and a movable risk marker. Select the compass to choose a different symbol, then select Release gate and edit Node width. Drag the risk marker to see its coordinates change.',
  'edge-drop':
    'Create a destination by dropping an unfinished connection on empty canvas space. Start from an output handle, pan or zoom if desired, and release over the pane. Confirm that Freeflow creates the new node in graph coordinates and connects it to the original source handle.',
  'connection-limit':
    'Cap the number of outgoing connections accepted by a source handle. Create connections until the displayed limit is reached. Try one more target and confirm that the graph keeps the allowed edges without adding the extra connection.',
  'custom-nodes':
    'Render Freeflow nodes with application-specific React content. Add or select a custom node, then edit its exposed fields in the inspector. Confirm that the node data changes while its handles and graph behavior remain active.',
  'delete-middle':
    'Keep the surrounding path intact when you remove a step. Select a middle node and choose Delete and reconnect. Follow the new connection between its former neighbors.',
  'drag-handle':
    'Limit node movement to a designated part of its surface. Drag the example by its header and confirm that the card moves. Interact with its input or body text and confirm that those controls do not start a node drag.',
  'easy-connect':
    'Use a larger target to draw connections between nodes. Start a connection on one node and release it over another. Move the node using its separate grip.',
  'node-intersections':
    'Report overlap using the measured bounds of each graph node. Drag one rectangle across another node and watch the intersection output change. Move it clear again and confirm that the overlap state is removed.',
  'node-resizer':
    'Resize a selected node through Freeflow resize controls. Select the example node and drag a corner or edge control. Confirm that its measured width and height change and attached connections follow the new boundary.',
  toolbar:
    'Show contextual actions beside the selected node. Select the toolbar example and activate one of its visible actions. Confirm that the node data or presentation changes without moving the node.',
  proximity:
    'Preview a connection when two nodes move within a configurable radius. Increase Connection distance, drag one node toward the other, and watch the dotted candidate appear. Leave the radius to cancel it or release in range to commit exactly one edge.',
  rotate:
    'Rotate a node around its measured center with a dedicated drag control. Drag the rotation handle through a visible arc. Confirm that the SVG transform changes from zero while the node remains anchored around its center.',
  stress:
    'Render and inspect a graph containing hundreds of SVG nodes. Move the Rendered nodes slider from its initial value to 900. Confirm that the canvas displays the requested count and remains available for pan and zoom.',
  update:
    'Modify a controlled node through data and style updates. Use the example fields to change its label, color, or visibility. Confirm that the same node ID remains in the graph while its rendered properties update.',
  'data-edges':
    'Compare directional animation techniques that stay attached to moving endpoints. Switch among built-in dashes, SVG motion, and node motion, then drag either connected node. Confirm that the active animation follows the changed path and disappears when its edge is removed.',
  'connection-line':
    'Customize the temporary SVG shown while a connection is being drawn. Drag out from a source handle without releasing immediately. Confirm that the preview uses the selected geometry and tracks the pointer until the gesture completes or cancels.',
  'custom-edges':
    'Render application controls and custom presentation on top of edge geometry. Activate the custom edge button and move one of its connected nodes. Confirm that both the action and the recalculated path continue to work.',
  'delete-edge-drop':
    'Delete a connection by releasing its reconnect endpoint on empty space. Pick up an existing edge endpoint and move it away from every valid target. Release on the pane and confirm that the edge is removed through the reconnect lifecycle.',
  'edge-label-renderer':
    'Render interactive HTML content at a connection’s computed midpoint. Activate the label control, then move one connected node. Confirm that the label remains interactive and follows the updated path.',
  'edge-intersection':
    'Insert a node where it crosses an existing connection. Drag the blocker node onto the rendered edge. Confirm that the original route is replaced by two paths joined through the dropped node.',
  'edge-toolbar':
    'Approve or remove a link from its floating toolbar. Choose Approve to mark the connection as approved. Choose Delete to remove it.',
  'edge-types':
    'Compare Freeflow’s straight, Bezier, simple Bezier, step, and smooth-step geometry. Move the shared source or target used by the examples. Confirm that every path recalculates while retaining its distinct routing style.',
  'floating-edges':
    'Attach a connection where the line from two node centers meets their boundaries. Drag the target around the source. Confirm that the endpoint moves to the nearest facing side rather than staying on a fixed handle.',
  'edge-markers':
    'Compare the ends of two arrows. Look for the filled arrowhead on the first connection and the open arrowhead on the second. Drag the middle node to see the markers turn with the lines.',
  'multi-connection':
    'Draw one gesture from several sources to a common destination. Start the connection across the selected source set and release on the target. Confirm that the canvas creates one connected path for each active source.',
  'reconnect-edge':
    'Move one endpoint of an existing edge to a different handle. Select the reconnectable edge and drag its endpoint control to another node. Confirm that the edge ID is retained while its endpoint and handle IDs change.',
  'simple-floating-edges':
    'Calculate lightweight floating endpoints directly from node positions. Drag either endpoint around its neighbor. Confirm that the connection path changes and stays attached to the appropriate node boundary.',
  temporary:
    'Persist an unfinished connection as a movable temporary endpoint. Release a new connection over the pane and confirm that a ghost endpoint appears. Drag the ghost onto a target and confirm that it becomes a permanent edge.',
  computing:
    'Propagate text values through connected computation nodes. Edit either source input and inspect the uppercase and combined downstream values. Confirm that only dependent outputs recompute after each change.',
  events:
    'Inspect Freeflow connection lifecycle callbacks in order. Start and complete one connection, then begin and cancel another. Compare the event log to confirm that each gesture reports its own start and end state.',
  'context-menu':
    'Open graph actions at the pointer location for nodes, edges, and the pane. Right-click a graph element and choose one of the presented actions. Confirm that the menu closes and the selected element changes as requested.',
  'contextual-zoom':
    'Reveal node controls only above a semantic zoom threshold. Move the Semantic zoom slider below the threshold and confirm that action buttons disappear. Raise it to 1.5 and confirm that the detailed controls return.',
  'drag-drop':
    'Place a palette item at the graph coordinate under the pointer. Drag a node type from the library and release it on the canvas. Confirm that the new node appears at the drop point after accounting for the current camera.',
  'prevent-cycles':
    'Reject connections that would introduce a directed cycle. Extend the existing path with a valid forward edge. Try connecting its final node back to an ancestor and confirm that the edge count does not change.',
  'save-restore':
    'Save a diagram and reopen it with the same camera position. Open the standalone example at /examples/save-restore, then choose Download and Download JSON. Move a node, choose Import JSON and select the file you saved.',
  touch:
    'Connect and zoom through touch-sized graph interactions. Tap the source and destination handles to create a connection. Use a two-finger pinch and confirm that the reported zoom increases.',
  'target-validation':
    'Accept or reject a connection according to its proposed target. Connect the source to an allowed target and confirm the edge appears. Repeat on the incompatible target and confirm that the graph stays unchanged.',
  subflow:
    'Keep child nodes positioned relative to a parent group. Drag the group and confirm that each child moves with it. Move a child within its allowed extent and confirm that its local position remains inside the parent.',
  'dagre-tree':
    'Arrange a directed hierarchy with Dagre using measured node sizes. Change Direction and wait for Layout complete. Confirm that the same relationships are placed along the newly selected axis and fitted into view.',
  'elk-tree':
    'Arrange a hierarchy with the local ELK adapter. Change the direction or spacing control and wait for layout completion. Confirm that all visible nodes receive new positions within the canvas.',
  'elk-multiple-handles':
    'Lay out hierarchical edges through their named source and target ports. Change the flow direction and apply the ELK layout. Confirm that each connection retains its handle IDs and reaches the matching side of its node.',
  horizontal:
    'Present a directed flow from left to right with matching handle sides. Move or select a node in the horizontal scene. Confirm that outgoing connections leave the right side and targets arrive on the left.',
  collisions:
    'Resolve overlaps during a node drag. Push one node into another node’s occupied bounds. Confirm that the collision response moves the obstructing node so the two measured rectangles no longer overlap.',
  base: 'Inspect the minimum structural styles for nodes, handles, and edges. Drag one of the plain nodes to a new position. Confirm that its handles and attached edge move without depending on a custom node component.',
  dark: 'Switch a graph between explicit light, explicit dark, and system color modes. Select System and change the emulated browser preference. Confirm that system mode follows the preference while an explicit selection keeps its chosen theme.',
  tailwind:
    'Apply utility classes while keeping Freeflow’s graph interaction styles in the correct CSS layer. Inspect the styled node and download the example project. Change a utility, rebuild it, and confirm that the node changes without losing handle or selection behavior.',
  turbo:
    'Combine gradient node surfaces with animated directional connections. Move an endpoint and inspect the styled path. Confirm that the animation and marker continue to follow the connection across the custom presentation.',
  eraser:
    'Preview and remove graph elements with an eraser stroke. Sweep across the example node and watch it enter the pending-hit state. Release the stroke and confirm that the node and its connected edges are deleted.',
  lasso:
    'Select graph elements with a freehand polygon. Choose full or partial containment and draw a closed boundary around the example node. Confirm that the node selection reflects the chosen containment rule.',
  rectangle:
    'Create a rectangle by dragging across the canvas in either direction. Start on the rectangle surface and release at the opposite corner. Confirm that Freeflow adds a rectangle node with bounds matching the drag.',
  'export-image':
    'Download the diagram as an image. Open /examples/export-image and arrange the graph. Use Download PNG for a raster image or Download SVG for a scalable one.',
  database:
    'Connect individual database columns through named handles. Start from a column output and release over a target column input. Confirm that the new edge stores both column handle IDs and follows the corresponding rows.',
  slideshow:
    'Navigate a sequence of graph-backed presentation regions. Use the next and previous slide controls. Confirm that the active slide changes while its embedded canvas stays fitted inside the presentation frame.',
  validation:
    'Compare accepted and rejected graph connections. Draw one edge to a permitted target and another to a blocked target. Confirm that only the valid connection is present in the graph.',
  styling:
    'Change the appearance of a node without editing its connections. Pick an Accent color and adjust Corner radius. Move the node to see the new styling stay in place.',
  'theme-playground':
    'Switch between nine built-in pluggable themes on a full pipeline diagram. Choose a theme preset to restyle cards, lanes, decisions, notes, edges, and the canvas grid. Toggle edge geometry, animation, and the minimap, or copy the active CSS tokens.',
  testing:
    'Check node IDs, connections, labels and touch target sizes. Choose Run graph checks and read the four results. Resize a node and run the checks again to see whether its width and height still meet the 44-pixel minimum.',
  essentials:
    'Practice the core node movement, selection, and connection gestures. Move a node, select another, and connect their handles. Confirm that the graph state and visible edge count follow each action.',
  'floating-intersections':
    'Find the geometric point where a floating edge meets each node boundary. Drag either endpoint around the other. Confirm that both intersection points and the SVG path update for the new relative positions.',
  'edge-workbench':
    'Edit edge labels, endpoints, markers, and routing from one control surface. Select a connection and change one workbench setting. Confirm that the visible edge updates while its graph IDs and interaction target remain intact.',
  'hierarchy-ports':
    'Arrange a hierarchy whose nodes expose several attachment points. Change its layout direction and apply the arrangement. Confirm that each edge retains and displays the named port selected for that direction.',
  collaboration:
    'Edit a shared Freeflow room through the native collaboration client. Open the same room in another browser and move or update a node. Confirm that the remote canvas receives the operation and reports the active participant.',
  'component:base':
    'Compose custom node surfaces from Freeflow header, content, footer, action, and annotation parts. Run the full-node action and edit the annotation field. Confirm that each control updates only its owning component state.',
  'component:nodes':
    'Use Freeflow database, status, tooltip, and placeholder components inside ordinary application layouts. Focus the tooltip trigger and inspect the semantic status labels. Add a workflow step through the placeholder and confirm that the local list grows.',
  'component:handles':
    'Compare base, labeled, and button-backed handle presentations. Activate Add branch and choose one of the new port controls. Confirm that the selected handle is identified while its source or target role remains available to the graph.',
  'component:edges':
    'Compare custom edge controls, data labels, endpoint markers, and animated SVG direction. Activate Edit edge in the first specimen. Confirm that the notice reports the action while each compact path keeps its own presentation.',
  'component:typed-ports':
    'Send text and JSON between separate ports on the same pair of nodes. Focus the dot next to Parsed JSON and press Enter to highlight compatible inputs. Focus Payload and press Enter to add a second connection beside the existing text link.',
  'component:loop-edges':
    'See why a feedback path can be valid in a loop. Choose Treat feedback as normal edge and read the cycle warning. Choose Mark as loop edge to allow this one return path again.',
  'component:sticky-notes':
    'Leave color-coded reminders on the canvas. Choose + Add note, type a reminder, and select the dark slate swatch. Drag the header to move the note and check that its lettering stays readable.',
  'component:collapsible-nodes':
    'Minimize node content without removing its connection handles. Choose Minimize on one card or Toggle all for the graph. Confirm that the cards shrink while their edges stay attached to the compact bounds.',
  'component:dynamic-ports':
    'Add and remove branch ports while pruning connections to deleted outputs. Add a branch, connect its typed handle, then remove that branch. Confirm that the orphaned edge disappears and the remaining ports keep their IDs.',
  'component:subflow-collapse':
    'Fold two order checks into one step. Choose Collapse 2 nodes into subflow and follow the connections into and out of Verify order. Choose Expand subflow to restore both steps and their links.',
  'component:multi-output':
    'Switch a node between JSON, text, and table outputs while previewing its payload. Change the active output selector. Confirm that the outgoing edge rewrites its source handle and the Visualize node changes to the chosen format.',
  'component:portal-variables':
    'Insert values from earlier nodes through a theme-scoped portal. Select a variable chip or open the suggestion popover from the prompt field. Confirm that the reference is inserted at the cursor and that the popover follows the selected light or dark theme.',
}
