import { statusLabels } from '../ui/statusLabels'
import { useState } from 'react'
import { Icon } from '../freeflow/canvas/Icon'
import { ComponentDemoCanvas } from './ComponentDemos'
import { ZoomableStage } from './ZoomableStage'
import '../ui/styles.css'
import {
  AnimatedSvgEdge,
  Appendix,
  BaseHandle,
  BaseNode,
  BaseNodeContent,
  BaseNodeFooter,
  BaseNodeHeader,
  BaseNodeHeaderTitle,
  ButtonHandle,
  DatabaseSchemaNode,
  EdgeWithButton,
  EdgeWithData,
  EdgeWithNodeData,
  LabeledHandle,
  PlaceholderNode,
  StatusIndicator,
  Tooltip,
} from '../ui/index'

const LIVE_CANVAS_COMPONENT_DEMOS = new Set([
  'component:typed-ports',
  'component:loop-edges',
  'component:sticky-notes',
  'component:collapsible-nodes',
  'component:dynamic-ports',
  'component:subflow-collapse',
  'component:multi-output',
  'component:portal-variables',
])

function CatalogSpecimens({
  id,
  setNotice,
  addPlaceholderNode,
}: {
  id: string
  setNotice: (message: string) => void
  addPlaceholderNode: () => void
}) {
  const [annotation, setAnnotation] = useState(
    'Keep the critical path visible.',
  )

  return (
    <>
      {id === 'component:base' && (
        <section className="ff-ui-section" aria-labelledby="base-node-title">
          <header>
            <h2 id="base-node-title">Base Node</h2>
            <p>
              Five composable parts, from a minimal label to a complete action
              surface.
            </p>
          </header>
          <div className="ff-ui-base-specimens">
            <BaseNode className="ff-ui-base-specimen ff-ui-base-specimen--full">
              <BaseNodeHeader>
                <Icon name="bolt" size={16} />
                <BaseNodeHeaderTitle>Build release</BaseNodeHeaderTitle>
              </BaseNodeHeader>
              <BaseNodeContent>
                <strong>Ready to run</strong>
                <span>Compile, test, and publish the current release.</span>
              </BaseNodeContent>
              <BaseNodeFooter>
                <button
                  className="nodrag"
                  type="button"
                  onClick={() => setNotice('Started the Build release action.')}
                >
                  Run action
                </button>
              </BaseNodeFooter>
            </BaseNode>

            <BaseNode className="ff-ui-base-specimen ff-ui-base-specimen--actions">
              <BaseNodeHeader>
                <BaseNodeHeaderTitle>Review request</BaseNodeHeaderTitle>
                <button
                  type="button"
                  className="nodrag ff-ui-icon-action"
                  aria-label="Approve review request"
                  onClick={() => setNotice('Review request approved.')}
                >
                  <Icon name="check" size={15} />
                </button>
              </BaseNodeHeader>
              <BaseNodeContent>
                Actions live next to the title without changing the node
                structure.
              </BaseNodeContent>
            </BaseNode>

            <BaseNode className="ff-ui-base-specimen ff-ui-base-specimen--annotation">
              <BaseNodeContent>
                <label>
                  Annotation
                  <textarea
                    aria-label="Standalone annotation"
                    value={annotation}
                    onChange={(event) => setAnnotation(event.target.value)}
                  />
                </label>
              </BaseNodeContent>
            </BaseNode>

            <BaseNode className="ff-ui-base-specimen ff-ui-base-specimen--simple">
              <BaseNodeContent>Simple Base Node</BaseNodeContent>
            </BaseNode>
          </div>
        </section>
      )}
      {id === 'component:nodes' && (
        <section
          className="ff-ui-section ff-ui-section--split"
          aria-labelledby="node-components-title"
        >
          <header>
            <h2 id="node-components-title">Node components</h2>
            <p>
              Standalone building blocks render in ordinary application layouts.
            </p>
          </header>
          <div className="ff-ui-specimen-layout">
            <DatabaseSchemaNode
              table="orders"
              columns={[
                { name: 'id', type: 'uuid', primaryKey: true },
                { name: 'status', type: 'text', primaryKey: false },
              ]}
            />
            <div className="ff-ui-node-utilities">
              <PlaceholderNode
                label="workflow step"
                onAdd={addPlaceholderNode}
              />
              <div
                className="ff-ui-status-list"
                aria-label="Status indicator states"
              >
                <StatusIndicator status="idle" label={statusLabels.idle} />
                <StatusIndicator
                  status="waiting"
                  label={statusLabels.waiting}
                />
                <StatusIndicator
                  status="running"
                  label={statusLabels.running}
                />
                <StatusIndicator
                  status="success"
                  label={statusLabels.completed}
                />
                <StatusIndicator status="error" label={statusLabels.failed} />
              </div>
              <Tooltip label="Displayed on hover and keyboard focus">
                <button type="button" className="ff-ui-tooltip-trigger">
                  Focus or hover for a tooltip
                </button>
              </Tooltip>
              <Appendix title="Implementation note">
                These components work in custom nodes, panels, and normal page
                layouts.
              </Appendix>
            </div>
          </div>
        </section>
      )}
      {id === 'component:handles' && (
        <section className="ff-ui-section" aria-labelledby="handles-title">
          <header>
            <h2 id="handles-title">Handles</h2>
            <p>
              Base, labeled, and button handles work as standalone controls and
              inside nodes.
            </p>
          </header>
          <div className="ff-ui-handle-specimens">
            <div>
              <strong>Base Handle</strong>
              <BaseHandle
                id="base"
                label="Base port"
                position="right"
                type="source"
                onConnect={(handleId) => setNotice(`Selected ${handleId}.`)}
              />
            </div>
            <div>
              <strong>Labeled Handle</strong>
              <LabeledHandle
                id="input"
                label="Input"
                position="left"
                type="target"
                onConnect={(handleId) => setNotice(`Selected ${handleId}.`)}
              />
            </div>
            <div>
              <strong>Button Handle</strong>
              <ButtonHandle
                id="branch"
                label="Add branch"
                position="right"
                onConnect={(handleId) => setNotice(`Selected ${handleId}.`)}
              />
            </div>
          </div>
        </section>
      )}
      {id === 'component:edges' && (
        <section className="ff-ui-section" aria-labelledby="edges-title">
          <header>
            <h2 id="edges-title">Custom edges</h2>
            <p>Four edge presentations share the same compact SVG preview.</p>
          </header>
          <div
            className="ff-ui-edge-catalog"
            aria-label="Custom edge components"
          >
            <article>
              <svg viewBox="0 0 430 52">
                <EdgeWithButton
                  path="M 15 26 C 180 26 230 26 415 26"
                  actionLabel="Edit edge"
                  onAction={() => setNotice('Edge action invoked.')}
                />
              </svg>
              <strong>Edge with button</strong>
            </article>
            <article>
              <svg viewBox="0 0 430 52">
                <EdgeWithData
                  path="M 15 26 C 180 26 230 26 415 26"
                  label="validated"
                />
              </svg>
              <strong>Edge with data</strong>
            </article>
            <article>
              <svg viewBox="0 0 430 52">
                <EdgeWithNodeData
                  path="M 15 26 C 180 26 230 26 415 26"
                  sourceData="order"
                  targetData="receipt"
                />
              </svg>
              <strong>Edge with node data</strong>
            </article>
            {(
              [
                ['Pulse on a solid connector', 'solid', 'pulse'],
                ['Flow along a dashed connector', 'dashed', 'stream'],
                ['Chevrons on a dotted connector', 'dotted', 'chevrons'],
              ] as const
            ).map(([label, lineStyle, motion]) => (
              <article key={motion}>
                <svg viewBox="0 0 430 52" aria-label={label}>
                  <AnimatedSvgEdge
                    path="M 15 38 C 120 38 210 8 410 15"
                    color="#4f46e5"
                    duration="2s"
                    lineStyle={lineStyle}
                    motion={motion}
                    style={{}}
                  />
                </svg>
                <strong>{label}</strong>
              </article>
            ))}
          </div>
        </section>
      )}
    </>
  )
}

export function ComponentDemo({ id }: { id: string }) {
  const [notice, setNotice] = useState('')
  const [steps, setSteps] = useState(0)
  if (LIVE_CANVAS_COMPONENT_DEMOS.has(id)) {
    return <ComponentDemoCanvas id={id} />
  }
  return (
    <ZoomableStage label={`${id} canvas`}>
      <div className="ff-component-demo">
        <CatalogSpecimens
          id={id}
          setNotice={setNotice}
          addPlaceholderNode={() => setSteps((count) => count + 1)}
        />
        {Array.from({ length: steps }, (_, index) => (
          <BaseNode key={index}>
            <BaseNodeContent>Workflow step {index + 1}</BaseNodeContent>
          </BaseNode>
        ))}
        <output aria-live="polite">{notice}</output>
      </div>
    </ZoomableStage>
  )
}
