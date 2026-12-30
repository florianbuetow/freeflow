import { shapePaths } from './shapes'
export function ShapeLibrary({
  onAdd,
  initiallyOpen = false,
}: {
  onAdd: (kind: string) => void
  initiallyOpen?: boolean
}) {
  return (
    <details className="shape-library" open={initiallyOpen}>
      <summary>Flowchart shapes</summary>
      <div>
        {Object.entries(shapePaths).map(([name, path]) => (
          <button
            key={name}
            title={'Add ' + name}
            aria-label={'Add ' + name}
            draggable
            onDragStart={(e) =>
              e.dataTransfer.setData(
                'application/freeflow-kind',
                'shape-' + name,
              )
            }
            onClick={() => onAdd('shape-' + name)}
          >
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <path d={path} />
            </svg>
          </button>
        ))}
      </div>
    </details>
  )
}
