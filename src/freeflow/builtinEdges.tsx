import { BaseEdge, type BaseEdgeProps } from './components'
import { edgeLabelOptions } from './edgeLabelOptions'
import { edgePathBuilders, type PathParams } from './paths'
type EdgePathProps = Omit<BaseEdgeProps, 'path' | 'offset'> &
  PathParams & {
    pathOptions?: {
      curvature?: number
      offset?: number
      borderRadius?: number
      stepPosition?: number
    }
  }
function renderPath(
  props: EdgePathProps,
  path: [string, number, number, number, number],
) {
  const { id, style, markerStart, markerEnd, label, interactionWidth } = props
  return (
    <BaseEdge
      id={id}
      path={path[0]}
      labelX={path[1]}
      labelY={path[2]}
      style={style}
      markerStart={markerStart}
      markerEnd={markerEnd}
      label={label}
      {...edgeLabelOptions(props)}
      interactionWidth={interactionWidth}
    />
  )
}
export function BezierEdge(props: EdgePathProps) {
  return renderPath(
    props,
    edgePathBuilders.bezier({ ...props, ...props.pathOptions }),
  )
}
export function SimpleBezierEdge(props: EdgePathProps) {
  return renderPath(props, edgePathBuilders.simplebezier(props))
}
export function StraightEdge(props: EdgePathProps) {
  return renderPath(props, edgePathBuilders.straight(props))
}
export function StepEdge(props: EdgePathProps) {
  return renderPath(
    props,
    edgePathBuilders.step({ ...props, ...props.pathOptions }),
  )
}
export function SmoothStepEdge(props: EdgePathProps) {
  return renderPath(
    props,
    edgePathBuilders.smoothstep({ ...props, ...props.pathOptions }),
  )
}
