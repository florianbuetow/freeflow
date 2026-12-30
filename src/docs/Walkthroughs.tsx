import graphSource from '../../docs/examples/ReleaseGraph.tsx?raw'
import studioSource from '../../docs/examples/Review.tsx?raw'
import group from '../../docs/screenshots/group.png'
import ports from '../../docs/screenshots/ports.png'
import notes from '../../docs/screenshots/notes.png'
import branch from '../../docs/screenshots/branch.png'
import review from '../../docs/screenshots/review.png'
import completed from '../../docs/screenshots/completed.png'
import themes from '../../docs/screenshots/themes.png'

const screenshots = {
  group: [
    group,
    'Design and Build selected between Brief and Ship',
    'The selection ring marks both tasks. Group Nodes is now available.',
  ],
  ports: [
    ports,
    'Parsed JSON connected to Payload beside the existing text connection',
    'The red ports carry JSON. The text connection stays in place.',
  ],
  notes: [
    notes,
    'Two editable notes with a checklist for before and after a release',
    'A dark swatch changes the lettering to a light color.',
  ],
  branch: [
    branch,
    'Friday release passes through Uppercase and reaches the lower output',
    'The condition matched. The other output is marked Skipped.',
  ],
  review: [
    review,
    'Quota Approval paused with the GPU count set to 12 in the inspector',
    'The reviewer can adjust the GPU count and note before the run continues.',
  ],
  completed: [
    completed,
    'Completed run in dark mode with Provision Quota active and Log Decline skipped',
    'The selected sign-off step records both edits. The unused route is dimmed.',
  ],
  themes: [
    themes,
    'Freeflow Theme Playground rendered across all nine built-in themes with Sage in front',
    'Switch between Flowchart, Builder, Sage, Violet glass, Charcoal, Paper, Blueprint, Brutalist, and Swiss at runtime.',
  ],
} as const

function Screenshot({ name }: { name: keyof typeof screenshots }) {
  const [src, alt, caption] = screenshots[name]
  return (
    <figure className="docs-figure">
      <a
        href={src}
        target="_blank"
        rel="noreferrer"
        title="Open full-size screenshot in a new tab"
      >
        <img src={src} alt={alt} loading="lazy" />
      </a>
      <figcaption>{caption}</figcaption>
    </figure>
  )
}

export function ExampleScreenshot({ id }: { id: string }) {
  switch (id) {
    case 'example:selection-grouping':
      return <Screenshot name="group" />
    case 'component:typed-ports':
      return <Screenshot name="ports" />
    case 'component:sticky-notes':
      return <Screenshot name="notes" />
    case 'workflow':
      return <Screenshot name="branch" />
    case 'example:theme-playground':
      return <Screenshot name="themes" />
    default:
      return null
  }
}

export function GettingStarted() {
  return (
    <>
      <p className="docs-lead">
        Use Freeflow to draw a diagram, build an editor in React, or run a
        workflow that pauses for someone to review it.
      </p>
      <h2>Install Freeflow</h2>
      <p>
        Install Freeflow in a React 19 project directly from GitHub (or a local
        checkout / packed tarball). The package’s <code>prepare</code> script
        builds <code>dist/library/</code> automatically on install.
      </p>
      <pre>
        <code>
          {
            'npm install git+https://github.com/florianbuetow/freeflow.git\n# or from a local checkout:\nnpm install /absolute/path/to/freeflow'
          }
        </code>
      </pre>
      <p>
        Use the bundled CLI via <code>npx</code> (Node 24+) to scaffold a
        starter Vite app, copy a runnable example into an existing project, or
        render a saved graph to SVG:
      </p>
      <pre>
        <code>
          {
            'npx github:florianbuetow/freeflow init my-app\nnpx github:florianbuetow/freeflow init my-workflow --flow-studio\nnpx github:florianbuetow/freeflow example graph src/ReleaseGraph.tsx\nnpx github:florianbuetow/freeflow render diagram.json diagram.svg'
          }
        </code>
      </pre>
      <p>
        Import <code>freeflow/style.css</code> once in your app and render{' '}
        <code>{'<Freeflow>'}</code> inside a container with a defined height.
        Freeflow ships three entry points: <code>freeflow</code> (core canvas,
        state hooks, handles and controls), <code>freeflow/ui</code> (node
        headers, typed ports and sticky notes), and{' '}
        <code>freeflow/flow-studio</code> (workflow editor, local runner and
        review forms).
      </p>
      <h2>Group two release tasks</h2>
      <ol>
        <li>
          Open{' '}
          <a href="/canvas/example-selection-grouping">Group Selected Cards</a>{' '}
          and choose <strong>Maximise</strong> on the card.
        </li>
        <li>
          Select <strong>Design</strong>. Hold Shift and select{' '}
          <strong>Build</strong>.
        </li>
        <li>
          Choose <strong>Group Nodes</strong> and drag the group. The two tasks
          move together while Brief and Ship stay put.
        </li>
      </ol>
      <Screenshot name="group" />
      <p>
        Select the group and choose <strong>Ungroup</strong> to move the tasks
        separately again. Use <strong>Close</strong> to return to the directory.
      </p>
      <h2>Switch themes or define your own</h2>
      <p>
        Freeflow ships a pluggable theme engine with 9 built-in presets:{' '}
        <code>flowchart</code>, <code>builder</code>, <code>sage</code>,{' '}
        <code>violet</code>, <code>charcoal</code>, <code>paper</code>,{' '}
        <code>blueprint</code>, <code>brutal</code>, and <code>swiss</code>.
        Pass <code>theme=&quot;sage&quot;</code> to <code>{'<Freeflow>'}</code>{' '}
        or wrap an entire workspace in{' '}
        <code>{'<FreeflowThemeProvider theme="sage">'}</code>.
      </p>
      <pre>
        <code>
          {`import { Freeflow, defineTheme, registerTheme } from 'freeflow'\nimport { THEMED_NODE_TYPES } from 'freeflow/ui'\nimport 'freeflow/style.css'\n\n<Freeflow theme="sage" nodeTypes={THEMED_NODE_TYPES} nodes={nodes} edges={edges} />`}
        </code>
      </pre>
      <Screenshot name="themes" />
      <p>
        Use <code>defineTheme()</code> and <code>registerTheme()</code> to add
        custom presets and <code>themeToCss()</code> to copy a theme’s CSS
        variables. Try all nine presets live in{' '}
        <a href="/canvas/example-theme-playground">Theme Playground</a>.
      </p>
      <h2>Choose your next task</h2>
      <div className="docs-cards">
        <a href="/docs/learn">
          <strong>Build an editor</strong>
          <span>
            Connect tasks in a React component and control which ports can link.
          </span>
        </a>
        <a href="/docs/workflows">
          <strong>Run a branch</strong>
          <span>Use one input to choose between two outputs.</span>
        </a>
        <a href="/docs/flow-studio">
          <strong>Review a quota request</strong>
          <span>
            Pause a run, adjust the allocation and inspect the decision.
          </span>
        </a>
        <a href="/docs/features">
          <strong>Find an example</strong>
          <span>
            Search by task, open a live demo or download its source where
            available.
          </span>
        </a>
      </div>
      <h2>Run the site locally</h2>
      <p>
        From the repository root, use Node.js 24 or newer. Open the address
        printed by Vite.
      </p>
      <pre>
        <code>{'npm ci\nnpx playwright install chromium\nnpm run dev'}</code>
      </pre>
    </>
  )
}

export function GraphGuide() {
  return (
    <>
      <p className="docs-lead">
        Start with three tasks and one connection. Let the person using your
        editor draw the last link from Build to Ship.
      </p>
      <h2>Install Freeflow</h2>
      <p>
        In a React 19 project, install Freeflow from a local checkout or Git
        repository URL (<code>prepare</code> builds <code>dist/library/</code>{' '}
        automatically):
      </p>
      <pre>
        <code>
          {
            'npm install /absolute/path/to/freeflow\nnpx freeflow example graph src/ReleaseGraph.tsx'
          }
        </code>
      </pre>
      <p>
        To start from a fresh Vite app instead, run{' '}
        <code>npx freeflow init my-app</code>.
      </p>
      <h2>Render a release graph</h2>
      <p>
        Save this as <code>ReleaseGraph.tsx</code> and mount{' '}
        <code>{'<ReleaseGraph />'}</code>. The wrapper gives the camera a
        measurable height.
      </p>
      <pre>
        <code>{graphSource}</code>
      </pre>
      <p>
        Drag Build to reposition it. Drag from its output handle to Ship’s
        input. The change handlers update the graph in React state.{' '}
        <code>onConnect</code> adds the new edge. Reloading starts over.
      </p>
      <h2>Connect two ports on the same pair of nodes</h2>
      <p>
        Open{' '}
        <a href="/canvas/component-typed-ports">Typed color-coded handles</a>.
        Focus the dot beside <strong>Parsed JSON</strong> and press Enter. Do
        the same for <strong>Payload</strong>. The new edge runs alongside the
        original text connection.
      </p>
      <Screenshot name="ports" />
      <p>
        Each port has its own ID. Store <code>sourceHandle</code> and{' '}
        <code>targetHandle</code> on the edge so the renderer can find the right
        row. To enforce a rule during drag connections, supply{' '}
        <code>isValidConnection</code> to the graph.
      </p>
      <h2>Leave a note for the next person</h2>
      <p>
        In <a href="/canvas/component-sticky-notes">Sticky notes</a>, replace
        the two sample messages with a release checklist. Choose a different
        swatch for each phase. Drag a note by its header to keep it clear of the
        work area.
      </p>
      <Screenshot name="notes" />
      <p>
        For a custom node, put <code>nodrag</code> on editable fields and
        buttons. Find <code>StickyNoteNode</code> in the{' '}
        <a href="/docs/api">API reference</a> for its text and color callbacks.
      </p>
    </>
  )
}

export function StudioGuide() {
  return (
    <>
      <p className="docs-lead">
        Run a sample compute quota request, adjust the GPU count and see which
        branch handled the decision. The starter runs in the browser with sample
        data. It does not provision real infrastructure.
      </p>
      <a href="/flow-studio" className="docs-action">
        Open Flow Studio
      </a>
      <h2>Pause for review</h2>
      <ol>
        <li>
          Choose <strong>Quota Approval (HITL)</strong> in the workflow
          selector. Choose <strong>Run workflow</strong>.
        </li>
        <li>
          When the status reads <strong>Waiting</strong>, choose{' '}
          <strong>Decide</strong>. The right panel shows the proposal and the
          read-only region.
        </li>
        <li>
          Change <strong>Requested GPUs</strong> to <code>12</code>. Update{' '}
          <strong>Reviewer note</strong> separately to{' '}
          <em>Approved 12 GPUs for eu-central-1.</em>
        </li>
      </ol>
      <Screenshot name="review" />
      <h2>Check where the run went</h2>
      <p>
        Choose <strong>Approve quota</strong>. Provision Quota completes and Log
        Decline is skipped. Select Capacity Sign-Off and open{' '}
        <strong>JSON</strong> to inspect the recorded edits. Expand an event in
        the execution log to see its payload.
      </p>
      <Screenshot name="completed" />
      <p>
        To try the other path, return to edit mode and start a fresh run. Give a
        reason in the decision form and choose <strong>Decline quota</strong>.
        Compare the two output steps.
      </p>
      <h2>Embed Flow Studio</h2>
      <pre>
        <code>{studioSource}</code>
      </pre>
      <p>
        This example starts in memory. To save edits in your own app, pass{' '}
        <code>{'persistence={{ onSave: saveDiagram }}'}</code> and supply the
        saved graph through <code>initialDiagram</code> on the next mount.
      </p>
      <p>
        To run jobs outside the browser, implement{' '}
        <code>WorkflowExecutionPort</code> and pass it as{' '}
        <code>executionPort</code>. Its four methods start a run, subscribe to
        events, resolve a decision and cancel a run. Return an unsubscribe
        function from <code>subscribeRun</code>.
      </p>
    </>
  )
}

export function WorkflowGuide() {
  return (
    <>
      <p className="docs-lead">
        Try the same five-step workflow twice. Change only the input and follow
        the result to a different output.
      </p>
      <a className="docs-action" href="/canvas/workflow">
        Open the workflow example
      </a>
      <h2>Take the uppercasing path</h2>
      <ol>
        <li>
          Maximise the Workflow card. In <strong>Start</strong>, enter{' '}
          <code>Friday release</code>.
        </li>
        <li>
          Leave <strong>True when input contains</strong> set to{' '}
          <code>release</code> and Transform set to <strong>Uppercase</strong>.
        </li>
        <li>
          Choose <strong>Run workflow</strong>. Transform and the output below
          it show <code>FRIDAY RELEASE</code>.
        </li>
      </ol>
      <Screenshot name="branch" />
      <h2>Bypass the transform</h2>
      <p>
        Replace the input with <code>Friday draft</code> and run again. The
        right-hand output now shows the original text. Transform and its
        downstream output are skipped. The condition ignores case, so changing
        only the capitalization will not change the path.
      </p>
      <h2>Try a model instead</h2>
      <p>
        The <a href="/canvas/ai">AI workflow</a> sends a system instruction and
        a prompt to Generate Text. The field guide caption also becomes the
        image prompt. Open <strong>Settings</strong> and enter your provider’s
        full text and image endpoints, model names and any required key. The
        browser sends the inputs directly to those services. Use sample data and
        check your provider’s pricing before running.
      </p>
      <p>
        For a step that needs a person to decide, try the{' '}
        <a href="/docs/flow-studio">quota approval walkthrough</a>.
      </p>
    </>
  )
}
