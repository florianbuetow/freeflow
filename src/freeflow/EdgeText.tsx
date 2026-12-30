import {
  useLayoutEffect,
  useRef,
  useState,
  type SVGAttributes,
  type ReactNode,
} from 'react'
import type { EdgeLabelStyleOptions } from './types'
import { edgeLabelOptions } from './edgeLabelOptions'

export type EdgeTextProps = Omit<SVGAttributes<SVGGElement>, 'x' | 'y'> & {
  x: number
  y: number
  label: ReactNode
} & EdgeLabelStyleOptions
export function EdgeText({
  x,
  y,
  label,
  labelStyle,
  labelShowBg = true,
  labelBgStyle,
  labelBgPadding = [5, 3],
  labelBgBorderRadius = 6,
  ...props
}: EdgeTextProps) {
  const text = useRef<SVGTextElement>(null),
    [bounds, setBounds] = useState<{
      x: number
      y: number
      width: number
      height: number
    } | null>(null)
  useLayoutEffect(() => {
    if (text.current?.getBBox && labelShowBg) {
      const b = text.current.getBBox()
      setBounds({ x: b.x, y: b.y, width: b.width, height: b.height })
    }
  }, [x, y, label, labelStyle, labelShowBg])
  return (
    <g {...props}>
      {bounds && labelShowBg && (
        <rect
          className="freeflow__edge-textbg"
          x={bounds.x - labelBgPadding[0]}
          y={bounds.y - labelBgPadding[1]}
          width={bounds.width + 2 * labelBgPadding[0]}
          height={bounds.height + 2 * labelBgPadding[1]}
          rx={labelBgBorderRadius}
          fill="var(--ff-surface)"
          style={labelBgStyle}
        />
      )}
      <text
        className="flow-edge__label freeflow__edge-text"
        ref={text}
        x={x}
        y={y}
        textAnchor="middle"
        dominantBaseline="middle"
        style={labelStyle}
      >
        {label}
      </text>
    </g>
  )
}

export function EdgeLabel({
  x,
  y,
  label,
  options,
}: {
  x: number
  y: number
  label: ReactNode
  options: EdgeLabelStyleOptions
}) {
  if (typeof label === 'string' || typeof label === 'number') {
    return <EdgeText x={x} y={y} label={label} {...edgeLabelOptions(options)} />
  }
  return (
    <foreignObject x={x - 70} y={y - 16} width="140" height="32">
      <div
        style={{
          textAlign: 'center',
          fontSize: 12,
          ...options.labelStyle,
          pointerEvents: 'none',
        }}
      >
        {label}
      </div>
    </foreignObject>
  )
}
