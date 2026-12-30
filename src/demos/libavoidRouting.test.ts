// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { routeWithLibavoid } from './libavoidRouting'
import { routedPortsGraph } from './routedPortsGraph'

describe('libavoid edge routing demo', () => {
  it('routes every named port connection around the settled node obstacles', async () => {
    const routes = await routeWithLibavoid(routedPortsGraph)
    expect([...routes.keys()]).toEqual(
      routedPortsGraph.edges.map((edge) => edge.id),
    )
    expect([...routes.values()].some((route) => route.points.length > 2)).toBe(
      true,
    )
    for (const route of routes.values()) {
      expect(route.path).toMatch(/^M -?\d/)
      expect(route.path).toContain(' L ')
    }
  })

  it('keeps new branches attached to their named ports when both pins are in use', async () => {
    const branch = {
      ...routedPortsGraph.edges[0],
      id: 'branch',
      target: 'normalizer',
      freeflow: {
        ...routedPortsGraph.edges[0].freeflow,
        targetHandle: 'payload',
      },
    }
    const routes = await routeWithLibavoid({
      ...routedPortsGraph,
      edges: [...routedPortsGraph.edges, branch],
    })
    const points = routes.get('branch')!.points
    expect(points[0]).toEqual(
      routes.get('intake:validate->validator:request')!.points[0],
    )
    expect(points.at(-1)).toEqual(
      routes.get('intake:normalize->normalizer:payload')!.points.at(-1),
    )
    expect(
      points.every(
        (point, index) =>
          !index ||
          point.x === points[index - 1].x ||
          point.y === points[index - 1].y,
      ),
    ).toBe(true)
  })

  it('recomputes unrelated routes when an obstacle moves', async () => {
    const before = await routeWithLibavoid(routedPortsGraph)
    const moved = {
      ...routedPortsGraph,
      nodes: routedPortsGraph.nodes.map((node) =>
        node.id === 'normalizer' ? { ...node, y: node.y + 120 } : node,
      ),
    }
    const after = await routeWithLibavoid(moved)
    for (const id of [
      'intake:normalize->normalizer:payload',
      'normalizer:clean->publisher:clean',
      'normalizer:invalid->alerts:invalid',
    ]) {
      expect(after.get(id)?.path).not.toBe(before.get(id)?.path)
    }
    expect(
      [...after].filter(([id, route]) => route.path !== before.get(id)?.path),
    ).not.toHaveLength(0)
  })
})
