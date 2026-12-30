import { statusLabels } from '../ui/statusLabels'
import { useState } from 'react'
import { Icon } from '../freeflow/canvas/Icon'
import {
  Handle,
  Position,
  useFreeflow,
  type Node,
  type NodeProps,
} from '../freeflow/index'
import {
  BaseNode,
  BaseNodeContent,
  BaseNodeFooter,
  DatabaseSchemaNode,
  PlaceholderNode,
  LabeledGroupNode,
  StatusIndicator,
  Appendix,
  Tooltip,
  BaseNodeHeader,
  BaseNodeHeaderTitle,
} from '../ui/index'

export type BaseNodeExample = Node<
  {
    label: string
    variant:
      | 'full'
      | 'actions'
      | 'annotation'
      | 'simple'
      | 'database'
      | 'placeholder'
      | 'group'
      | 'status'
    detail: string
    actionComplete?: boolean
  },
  'base-node-example'
>

function ConnectorHandles() {
  return (
    <>
      <Handle
        id="input"
        type="target"
        position={Position.Left}
        aria-label="Connect to Base Node"
      />
      <Handle
        id="output"
        type="source"
        position={Position.Right}
        aria-label="Connect from Base Node"
      />
    </>
  )
}

function FullNode({ id, data, selected }: NodeProps<BaseNodeExample>) {
  const api = useFreeflow<BaseNodeExample>()
  return (
    <BaseNode
      className="ff-ui-base-demo ff-ui-base-demo--full"
      data-selected={selected || undefined}
      tabIndex={0}
    >
      <BaseNodeHeader className="ff-ui-base-demo__header">
        <Icon name="bolt" size={16} />
        <BaseNodeHeaderTitle>{data.label}</BaseNodeHeaderTitle>
      </BaseNodeHeader>
      <BaseNodeContent className="ff-ui-base-demo__content">
        <strong>Content</strong>
        <p>{data.detail}</p>
      </BaseNodeContent>
      <BaseNodeFooter className="ff-ui-base-demo__footer">
        <span>{data.actionComplete ? 'Action completed' : 'Ready to run'}</span>
        <button
          className="nodrag"
          type="button"
          onClick={() => api.updateNodeData(id, { actionComplete: true })}
        >
          Run action
        </button>
      </BaseNodeFooter>
      <ConnectorHandles />
    </BaseNode>
  )
}

function ActionBarNode({ id, data, selected }: NodeProps<BaseNodeExample>) {
  const api = useFreeflow<BaseNodeExample>()
  const [menuOpen, setMenuOpen] = useState(false)
  const duplicate = () => {
    const source = api.getNode(id)
    if (!source) throw new Error(`Missing Base Node ${id}`)
    api.addNodes({
      ...source,
      id: `${id}-${crypto.randomUUID()}`,
      position: { x: source.position.x + 34, y: source.position.y + 34 },
      selected: false,
    })
    setMenuOpen(false)
  }
  return (
    <BaseNode
      className="ff-ui-base-demo ff-ui-base-demo--actions"
      data-selected={selected || undefined}
      tabIndex={0}
    >
      <BaseNodeHeader className="ff-ui-base-demo__header">
        <Icon name="bolt" size={16} />
        <BaseNodeHeaderTitle>{data.label}</BaseNodeHeaderTitle>
        <div className="ff-ui-base-demo__actions">
          <button
            className="nodrag"
            type="button"
            aria-label="Node actions"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <Icon name="more" size={16} />
          </button>
          <button
            className="nodrag"
            type="button"
            aria-label="Delete action node"
            onClick={() => void api.deleteElements({ nodes: [{ id }] })}
          >
            <Icon name="trash" size={16} />
          </button>
        </div>
        {menuOpen && (
          <div className="ff-ui-base-demo__menu" role="menu">
            <button className="nodrag" role="menuitem" onClick={duplicate}>
              Duplicate node
            </button>
            <button
              className="nodrag"
              role="menuitem"
              onClick={() => {
                api.updateNodeData(id, { detail: 'Marked ready for review.' })
                setMenuOpen(false)
              }}
            >
              Mark ready
            </button>
          </div>
        )}
      </BaseNodeHeader>
      <BaseNodeContent className="ff-ui-base-demo__content">
        <p>{data.detail}</p>
      </BaseNodeContent>
      <ConnectorHandles />
    </BaseNode>
  )
}

function AnnotationNode({ id, data, selected }: NodeProps<BaseNodeExample>) {
  const api = useFreeflow<BaseNodeExample>()
  return (
    <BaseNode
      className="ff-ui-base-demo ff-ui-base-demo--annotation"
      data-selected={selected || undefined}
      tabIndex={0}
    >
      <span className="ff-ui-base-demo__annotation-index">1.</span>
      <BaseNodeContent className="ff-ui-base-demo__content">
        <textarea
          className="nodrag nowheel"
          aria-label="Annotation text"
          value={data.detail}
          onChange={(event) =>
            api.updateNodeData(id, { detail: event.target.value })
          }
        />
      </BaseNodeContent>
      <BaseNodeFooter className="ff-ui-base-demo__footer">
        <Icon name="down" size={13} />
      </BaseNodeFooter>
    </BaseNode>
  )
}

function SimpleNode({ data, selected }: NodeProps<BaseNodeExample>) {
  return (
    <BaseNode
      className="ff-ui-base-demo ff-ui-base-demo--simple"
      data-selected={selected || undefined}
      tabIndex={0}
    >
      <BaseNodeContent className="ff-ui-base-demo__content">
        {data.label}
      </BaseNodeContent>
      <ConnectorHandles />
    </BaseNode>
  )
}

function CatalogNode({ id, data }: NodeProps<BaseNodeExample>) {
  const api = useFreeflow<BaseNodeExample>()
  return (
    <div className="ff-ui-base-demo">
      {data.variant === 'database' && (
        <DatabaseSchemaNode
          table={data.label}
          columns={[
            { name: 'id', type: 'uuid', primaryKey: true },
            { name: 'value', type: 'text', primaryKey: false },
          ]}
        />
      )}
      {data.variant === 'placeholder' && (
        <PlaceholderNode
          label="step"
          onAdd={() =>
            api.updateNodeData(id, { variant: 'simple', label: 'New step' })
          }
        />
      )}
      {data.variant === 'group' && (
        <LabeledGroupNode label={data.label}>
          <span>{data.detail}</span>
        </LabeledGroupNode>
      )}
      {data.variant === 'status' && (
        <BaseNode>
          <BaseNodeHeader>
            <BaseNodeHeaderTitle>{data.label}</BaseNodeHeaderTitle>
          </BaseNodeHeader>
          <BaseNodeContent>
            <Tooltip label="Component status">
              <StatusIndicator status="running" label={statusLabels.running} />
            </Tooltip>
            <Appendix title="Details">{data.detail}</Appendix>
          </BaseNodeContent>
        </BaseNode>
      )}
      <ConnectorHandles />
    </div>
  )
}
export function BaseNodeExampleView(props: NodeProps<BaseNodeExample>) {
  if (props.data.variant === 'full') return <FullNode {...props} />
  if (props.data.variant === 'actions') return <ActionBarNode {...props} />
  if (props.data.variant === 'annotation') return <AnnotationNode {...props} />
  if (props.data.variant === 'simple') return <SimpleNode {...props} />
  return <CatalogNode {...props} />
}
