import type { EdgeLabelStyleOptions } from './types'

export function edgeLabelOptions(
  value: EdgeLabelStyleOptions,
): EdgeLabelStyleOptions {
  return {
    labelStyle: value.labelStyle,
    labelShowBg: value.labelShowBg,
    labelBgStyle: value.labelBgStyle,
    labelBgPadding: value.labelBgPadding,
    labelBgBorderRadius: value.labelBgBorderRadius,
  }
}
