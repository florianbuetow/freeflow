import { useEffect, useReducer, useRef } from 'react'
import { importGraph, type Graph } from '../freeflow/canvas/model'
interface DocumentState {
  graph: Graph
  title: string
}
interface History {
  past: DocumentState[]
  present: DocumentState
  future: DocumentState[]
}
type Action =
  | { type: 'change'; graph: Graph; title?: string; checkpoint: boolean }
  | { type: 'undo' | 'redo' }
function reducer(state: History, action: Action): History {
  if (action.type === 'change') {
    const title = action.title ?? state.present.title
    if (action.graph === state.present.graph && title === state.present.title)
      return state
    return {
      past: action.checkpoint
        ? [...state.past.slice(-99), state.present]
        : state.past,
      present: { graph: action.graph, title },
      future: [],
    }
  }
  if (action.type === 'undo' && state.past.length)
    return {
      past: state.past.slice(0, -1),
      present: state.past[state.past.length - 1],
      future: [state.present, ...state.future],
    }
  if (action.type === 'redo' && state.future.length)
    return {
      past: [...state.past, state.present],
      present: state.future[0],
      future: state.future.slice(1),
    }
  return state
}
export function useDocument(
  storageKey: string,
  seed: Graph,
  initialTitle: string,
) {
  const [history, dispatch] = useReducer(reducer, null, () => {
    const stored = localStorage.getItem(storageKey)
    const saved = stored === null ? null : JSON.parse(stored)
    if (saved !== null && typeof saved.title !== 'string')
      throw new Error('Stored document requires a title')
    return {
      past: [],
      present:
        saved === null
          ? { graph: seed, title: initialTitle }
          : { graph: importGraph(saved.graph), title: saved.title },
      future: [],
    }
  })
  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(history.present))
  }, [history.present, storageKey])
  const drag = useRef<'idle' | 'begin' | 'recording'>('idle')
  useEffect(() => {
    const stop = () => {
      drag.current = 'idle'
    }
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
    return () => {
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
    }
  }, [])
  return {
    beginGesture: () => {
      drag.current = 'begin'
    },
    history,
    change: (graph: Graph, title?: string) => {
      const checkpoint = drag.current !== 'recording'
      if (drag.current === 'begin') drag.current = 'recording'
      dispatch({ type: 'change', graph, title, checkpoint })
    },
    undo: () => dispatch({ type: 'undo' }),
    redo: () => dispatch({ type: 'redo' }),
  }
}
