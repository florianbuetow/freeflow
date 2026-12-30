import type { Edge } from './types'
type Marker = NonNullable<Edge['markerEnd']>
export function EdgeMarkerDefinition({
  id,
  marker,
  color,
}: {
  id: string
  marker: Marker | undefined
  color?: string | null
}) {
  if (!marker || typeof marker === 'string') return null
  const closed = marker.type === 'arrowclosed',
    stroke = marker.color ?? color ?? 'context-stroke'
  return (
    <marker
      id={id}
      viewBox="0 0 10 10"
      refX="9"
      refY="5"
      markerWidth={marker.width ?? 10}
      markerHeight={marker.height ?? 10}
      orient={marker.orient ?? 'auto-start-reverse'}
      markerUnits={marker.markerUnits ?? 'userSpaceOnUse'}
    >
      <path
        d={closed ? 'M1,1.5 L9,5 L1,8.5 Z' : 'M1,1.5 L9,5 L1,8.5'}
        style={{
          stroke,
          fill: closed ? stroke : 'none',
          strokeWidth: marker.strokeWidth ?? 1,
        }}
      />
    </marker>
  )
}
