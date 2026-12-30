import { expect, it } from 'vitest'
import { getTemplate } from './templates'
import { branchView, mergeBranchEdit } from './branches'
it('preserves shared descendants and hidden branches when editing a collapsed graph', () => {
  const graph = getTemplate('product-release'),
    visible = branchView(graph, new Set(['idea']))
  expect(visible.nodes.map((n) => n.id)).toEqual(['idea'])
  const edited = mergeBranchEdit(graph, visible, {
    ...visible,
    nodes: visible.nodes.map((n) => ({ ...n, label: 'Start' })),
  })
  expect(edited.nodes).toHaveLength(5)
  expect(edited.edges).toHaveLength(5)
  const partial = branchView(graph, new Set(['research']))
  expect(partial.nodes).toHaveLength(5)
  expect(partial.edges).toHaveLength(4)
})
