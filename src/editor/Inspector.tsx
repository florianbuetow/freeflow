import { Icon } from '../freeflow/canvas/Icon'
import type { FlowNode, FlowEdge, Graph } from '../freeflow/canvas/model'
interface Props {
  graph: Graph
  selection: string[]
  change: (graph: Graph) => void
  duplicate: () => void
  remove: () => void
}
export function Inspector({
  graph,
  selection,
  change,
  duplicate,
  remove,
}: Props) {
  const node = graph.nodes.find((item) => item.id === selection[0])
  const edge = graph.edges.find((item) => item.id === selection[0])
  const updateNode = (patch: Partial<FlowNode>) =>
    change({
      ...graph,
      nodes: graph.nodes.map((item) =>
        item === node ? { ...item, ...patch } : item,
      ),
    })
  const updateEdge = (patch: Partial<FlowEdge>) =>
    change({
      ...graph,
      edges: graph.edges.map((item) =>
        item === edge ? { ...item, ...patch } : item,
      ),
    })
  return (
    <section className="inspector">
      <h2>
        <Icon name="sliders" size={15} /> Inspector
      </h2>
      {!node && !edge ? (
        <p>Select a node or connection to edit its properties.</p>
      ) : (
        <>
          <label>
            Label
            <input
              value={(node || edge)!.label}
              onChange={(event) =>
                node
                  ? updateNode({ label: event.target.value })
                  : updateEdge({ label: event.target.value })
              }
            />
          </label>
          {node && (
            <>
              <label>
                Color
                <input
                  type="color"
                  value={node.color}
                  onChange={(event) =>
                    updateNode({ color: event.target.value })
                  }
                />
              </label>
              <div className="coords">
                {(['x', 'y', 'width', 'height'] as const).map((key) => (
                  <label key={key}>
                    {key}
                    <input
                      type="number"
                      value={node[key]}
                      onChange={(event) => {
                        const value = event.target.valueAsNumber
                        if (
                          Number.isFinite(value) &&
                          (!['width', 'height'].includes(key) || value > 0)
                        )
                          updateNode({ [key]: value })
                      }}
                    />
                  </label>
                ))}
              </div>
            </>
          )}
          {edge && (
            <label>
              Edge style
              <select
                value={edge.type}
                onChange={(event) =>
                  updateEdge({ type: event.target.value as FlowEdge['type'] })
                }
              >
                <option value="bezier">Bézier</option>
                <option value="step">Step</option>
                <option value="straight">Straight</option>
              </select>
            </label>
          )}
          <div className="actions">
            {node && (
              <button onClick={duplicate}>
                <Icon name="copy" size={14} />
                Duplicate
              </button>
            )}
            <button onClick={remove}>
              <Icon name="trash" size={14} />
              Delete
            </button>
          </div>
        </>
      )}
    </section>
  )
}
