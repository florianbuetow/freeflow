import { useContext, type ButtonHTMLAttributes } from 'react'
import { ConnectedPortsContext } from '../nodeContext'

type ConnectorProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  className: string
  'data-handle-type': 'source' | 'target'
  'data-handle-id'?: string
}

export function ConnectorButton(props: ConnectorProps) {
  const ports = useContext(ConnectedPortsContext)
  const connected =
    ports?.[props['data-handle-type']].has(props['data-handle-id'] ?? '') ===
    true
  return (
    <button
      {...props}
      className={`ff-connector ${props.className}`}
      data-connected={connected}
    />
  )
}
