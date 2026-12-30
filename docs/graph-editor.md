# Build a graph editor

Start with [ReleaseGraph.tsx](examples/ReleaseGraph.tsx). It gives you three tasks and one existing connection. The missing link between Build and Ship is your first edit.

## Mount the component

1. Install Freeflow in your React 19 project from GitHub with `npm install git+https://github.com/florianbuetow/freeflow.git` (or from a local checkout with `npm install /absolute/path/to/freeflow` — `prepare` builds `dist/library/` automatically).
2. Copy [ReleaseGraph.tsx](examples/ReleaseGraph.tsx) into your app with `npx github:florianbuetow/freeflow example graph src/ReleaseGraph.tsx` (or scaffold a new Vite app with `npx github:florianbuetow/freeflow init my-app`; once installed locally you can also run `npx freeflow ...`).
3. Render `<ReleaseGraph />` on a page. The example imports `freeflow/style.css` and gives the graph a 420-pixel-high container.
4. Drag **Build** to a new position. Draw a connection from Build’s output to the input on **Ship**.

The node positions and links live in React state. `onNodesChange` records moves and `onEdgesChange` records edits to existing edges. Drawing a new link calls `onConnect`, which passes the proposed connection to `addEdge`. Reloading the example resets its in-memory state.

If your canvas is blank, check the container height first. If a node moves and immediately snaps back, check that you pass the updated collection from `useNodesState` to the graph.

## Group a pair of tasks

In the running site, open `/canvas/example-selection-grouping` and maximise the card. This version adds a parallel Design task to the release graph.

![The selected Design and Build tasks make Group Nodes available](screenshots/group.png)

Select **Design**, then Shift-click **Build**. Choose **Group Nodes** and drag the parent. Its children travel with it. Select the parent and choose **Ungroup** to leave the tasks where they are and move them independently.

## Connect a second pair of ports

Open `/canvas/component-typed-ports`. The two cards already have a text connection. You can also send structured data between them.

1. Tab to the handle beside **Parsed JSON** and press Enter.
2. Find the highlighted **Payload** input. Press Enter on its handle.
3. Look for the second line between the cards and the message `Connected out-json → in-json.`

![Text and JSON travel along separate connections between the same two cards](screenshots/ports.png)

A node ID identifies the card. A handle ID identifies the port on that card. Here the second edge uses `out-json` and `in-json`. Retain both IDs when saving the graph. To enforce a compatibility rule during a drag, pass `isValidConnection` to the canvas. The `isTypedPortCompatible` helper in `freeflow/ui` checks a source type against the target’s accepted types.

## Add a reminder

Open `/canvas/component-sticky-notes`. Write a reminder on each note and choose different swatches. Use the header to move a note and the text field to edit it.

![Before and after release reminders on yellow and slate notes](screenshots/notes.png)

To use the same control in your editor, search for `StickyNoteNode` at `/docs/api`. Store the text and color on your node and update them in the two change callbacks.

## Save a copy

Open the standalone **Save and Restore** example at `/examples/save-restore`. Open **Download** and choose **Download JSON**. Move a node, then use **Import JSON** to open the saved graph. To turn the file into a PNG or SVG, use the [render commands](../README.md#render-a-saved-graph).
