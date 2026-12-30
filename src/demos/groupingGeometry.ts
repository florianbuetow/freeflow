import type { FlowNode, Graph } from '../freeflow/canvas/model'

const padding = 36

export function resizeGroups(graph: Graph): Graph {
  const children = new Map<string, FlowNode[]>()
  for (const item of graph.nodes) {
    if (!item.parentId) continue
    children.set(item.parentId, [...(children.get(item.parentId) ?? []), item])
  }
  return {
    ...graph,
    nodes: graph.nodes.map((item) => {
      if (item.kind !== 'group') return item
      const members = children.get(item.id)
      if (!members?.length) return item
      const left = Math.min(...members.map((member) => member.x))
      const top = Math.min(...members.map((member) => member.y))
      const right = Math.max(
        ...members.map((member) => member.x + member.width),
      )
      const bottom = Math.max(
        ...members.map((member) => member.y + member.height),
      )
      return {
        ...item,
        x: left - padding,
        y: top - padding - 16,
        width: right - left + padding * 2,
        height: bottom - top + padding * 2 + 16,
      }
    }),
  }
}
