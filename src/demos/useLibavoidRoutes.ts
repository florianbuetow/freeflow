import { useEffect, useState } from 'react'
import type { Graph } from '../freeflow/canvas/model'
import { routeWithLibavoid, type RoutedEdge } from './libavoidRouting'

export function useLibavoidRoutes(graph: Graph) {
  const [routes, setRoutes] = useState<ReadonlyMap<string, RoutedEdge> | null>(
      null,
    ),
    [error, setError] = useState<Error | null>(null)
  useEffect(() => {
    let active = true
    void routeWithLibavoid(graph).then(
      (next) => {
        if (active) setRoutes(next)
      },
      (reason: unknown) => {
        if (active)
          setError(reason instanceof Error ? reason : new Error(String(reason)))
      },
    )
    return () => {
      active = false
    }
  }, [graph])
  if (error) throw error
  return routes
}
