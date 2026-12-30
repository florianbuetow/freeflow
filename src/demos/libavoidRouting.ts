import { AvoidLib, type Avoid } from 'libavoid-js'
import { anchors } from '../editor/nodeHandles'
import type { Graph, Point } from '../freeflow/canvas/model'

export interface RoutedEdge {
  path: string
  points: Point[]
  labelX: number
  labelY: number
}

let loading: Promise<void> | null = null

function direction(Avoid: Avoid, position: string) {
  if (position === 'top') return Avoid.ConnDirFlag.ConnDirUp
  if (position === 'right') return Avoid.ConnDirFlag.ConnDirRight
  if (position === 'bottom') return Avoid.ConnDirFlag.ConnDirDown
  if (position === 'left') return Avoid.ConnDirFlag.ConnDirLeft
  throw new Error('Unsupported libavoid port position: ' + position)
}

function svgPath(points: readonly Point[]) {
  if (points.length < 2) throw new Error('Libavoid returned an empty route')
  return points
    .map(
      (point, index) => (index === 0 ? 'M ' : ' L ') + point.x + ' ' + point.y,
    )
    .join('')
}

function computeLibavoidRoutes(Avoid: Avoid, graph: Graph) {
  const router = new Avoid.Router(Avoid.RouterFlag.OrthogonalRouting)
  try {
    router.setRoutingParameter(Avoid.RoutingParameter.shapeBufferDistance, 10)
    router.setRoutingParameter(Avoid.RoutingParameter.idealNudgingDistance, 10)
    router.setRoutingOption(
      Avoid.RoutingOption.nudgeSharedPathsWithCommonEndPoint,
      true,
    )
    const shapes = new Map<string, ReturnType<typeof router.addShape>>()
    const pins = new Map<string, number>()
    for (const node of graph.nodes) {
      const shape = router.addShape({
        x: node.x,
        y: node.y,
        width: node.width,
        height: node.height,
      })
      shapes.set(node.id, shape)
      anchors(node).forEach((anchor, index) => {
        const classId = index + 1
        const pin = shape.addPin({
          classId,
          x: (anchor.x - node.x) / node.width,
          y: (anchor.y - node.y) / node.height,
          directions: direction(Avoid, anchor.position),
        })
        pin.setExclusive(false)
        pins.set(`${node.id}:${anchor.type}:${anchor.id ?? ''}`, classId)
      })
    }
    const connectors = graph.edges.map((edge) => {
      const source = shapes.get(edge.source),
        target = shapes.get(edge.target),
        sourceHandle =
          typeof edge.freeflow?.sourceHandle === 'string'
            ? edge.freeflow.sourceHandle
            : '',
        targetHandle =
          typeof edge.freeflow?.targetHandle === 'string'
            ? edge.freeflow.targetHandle
            : '',
        sourcePin = pins.get(`${edge.source}:source:${sourceHandle}`),
        targetPin = pins.get(`${edge.target}:target:${targetHandle}`)
      if (!source || !target || !sourcePin || !targetPin)
        throw new Error(
          'Libavoid edge references a missing node or port: ' + edge.id,
        )
      return {
        id: edge.id,
        connector: router.addConnector(
          { shape: source, pin: sourcePin },
          { shape: target, pin: targetPin },
        ),
      }
    })
    router.processTransaction()
    return new Map(
      connectors.map(({ id, connector }) => {
        const points = connector.displayRoute().map(({ x, y }) => ({ x, y }))
        const middle = points[Math.floor(points.length / 2)]
        if (!middle)
          throw new Error('Libavoid returned no route for edge: ' + id)
        return [
          id,
          {
            path: svgPath(points),
            points,
            labelX: middle.x,
            labelY: middle.y,
          },
        ]
      }),
    )
  } finally {
    router.delete()
  }
}

export async function routeWithLibavoid(graph: Graph) {
  loading ??= AvoidLib.load()
  await loading
  return computeLibavoidRoutes(AvoidLib.getInstance(), graph)
}
