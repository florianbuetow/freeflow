import { useState } from 'react'
import { demos } from './projects'
import { exampleCatalog } from './inventory'
import { GraphDemo } from '../demos/Demos'
import { examples } from '../demos/definitions'
import { guides } from '../demos/guides'
import { ProjectSource } from '../demos/ProjectSource'
import { featureNotes } from '../docs/featureNotes'

const projects = [
  ...demos,
  ...examples.map((item) => ({
    id: item.id,
    title: item.title,
    category: item.category,
    description: item.summary,
    render: (room?: string) => <GraphDemo id={item.id} initialRoom={room} />,
  })),
].sort(
  (a, b) =>
    a.category.localeCompare(b.category) || a.title.localeCompare(b.title),
)
type GalleryProps = {
  embedded?: boolean
  initialExample?: string
  initialRoom?: string
  onNavigate?: (logicalPath: string) => void
}

export default function Gallery({
  initialRoom,
  embedded,
  initialExample,
  onNavigate,
}: GalleryProps) {
  const Container = embedded ? 'section' : 'main'
  const [activeId, setActiveId] = useState(
    initialExample ?? (initialRoom ? 'collaborative' : demos[0].id),
  )
  const [view, setView] = useState<'Preview' | 'Code' | 'Guide'>('Preview')
  function choose(id: string) {
    setActiveId(id)
    setView('Preview')
  }
  const [query, setQuery] = useState('')
  const [catalog, setCatalog] = useState<'demos' | 'directory'>('demos')
  const active = projects.find((demo) => demo.id === activeId)
  if (!active) throw new Error(`Unknown example: ${activeId}`)
  const guide = Object.hasOwn(guides, active.id)
    ? guides[active.id as keyof typeof guides]
    : undefined
  const sourceFile =
    guide?.file ??
    (active.id === 'tailwind'
      ? 'src/examples/VariantExamples.tsx'
      : 'src/examples/projects.tsx')
  const visible = projects.filter((demo) =>
    `${demo.title} ${demo.category}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  )
  const directory = exampleCatalog.filter((example) =>
    `${example.name} ${example.category}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  )
  return (
    <Container className="examples">
      <aside>
        <div className="examples-brand">
          <a
            href="/"
            onClick={(event) => {
              if (!onNavigate) return
              event.preventDefault()
              onNavigate('/')
            }}
          >
            Freeflow
          </a>
          <h2>Examples</h2>
        </div>
        <label className="examples-search">
          Find an example
          <input
            aria-label="Find an example"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search demos…"
          />
        </label>
        <div className="catalog-switch" aria-label="Catalog view">
          <button
            type="button"
            className={catalog === 'demos' ? 'active' : ''}
            onClick={() => setCatalog('demos')}
          >
            Interactive demos
          </button>
          <button
            type="button"
            className={catalog === 'directory' ? 'active' : ''}
            onClick={() => setCatalog('directory')}
          >
            Example directory
          </button>
        </div>
        <nav aria-label="Examples">
          {catalog === 'demos'
            ? visible.map((demo) => (
                <button
                  key={demo.id}
                  type="button"
                  className={demo.id === active.id ? 'active' : ''}
                  onClick={() => choose(demo.id)}
                >
                  <small>{demo.category}</small>
                  <strong>{demo.title}</strong>
                </button>
              ))
            : directory.map((example) => (
                <a
                  key={`${example.category}-${example.name}`}
                  className={example.demoId === active.id ? 'active' : ''}
                  href={onNavigate ? '/' : example.route}
                  onClick={(event) => {
                    if (onNavigate) {
                      event.preventDefault()
                      onNavigate(example.route)
                    } else if (example.demoId) {
                      event.preventDefault()
                      choose(example.demoId)
                    }
                  }}
                >
                  <small>{example.category}</small>
                  <strong>{example.name}</strong>
                </a>
              ))}
        </nav>
        <a href="/downloads/freeflow-workflow.zip">Workflow template (ZIP)</a>
        <a href="/downloads/freeflow-ai.zip">AI workflow template (ZIP)</a>
      </aside>
      <section className="examples-main">
        <header>
          <div>
            <span>{active.category}</span>
            <h1>{active.title}</h1>
            <p>{active.description}</p>
          </div>
          <a href={'/downloads/freeflow-' + active.id + '.zip'} download>
            Download project
          </a>
        </header>
        <fieldset className="graph-view-switch" aria-label="Example view">
          {(['Preview', 'Code', 'Guide'] as const).map((item) => (
            <button
              type="button"
              key={item}
              aria-pressed={view === item}
              onClick={() => setView(item)}
            >
              {item}
            </button>
          ))}
        </fieldset>
        <div
          hidden={view !== 'Preview'}
          key={active.id}
          className={guide ? 'graph-preview' : 'examples-stage'}
        >
          {active.render(initialRoom)}
        </div>
        {view === 'Code' && (
          <ProjectSource
            key={active.id}
            id={active.id}
            initialFile={sourceFile}
          />
        )}
        {view === 'Guide' && (
          <section className="graph-guide">
            <h3>Implementation guide</h3>
            {guide ? (
              <ol>
                {guide.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            ) : (
              <p>{featureNotes[active.id]}</p>
            )}
            <p>
              Source file · <code>{sourceFile}</code>
            </p>
          </section>
        )}
      </section>
    </Container>
  )
}
