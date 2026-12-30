import { lazy, Suspense, useEffect, useState } from 'react'
import { features } from './features'
import {
  GettingStarted,
  StudioGuide,
  WorkflowGuide,
  GraphGuide,
  ExampleScreenshot,
} from './Walkthroughs'
import './docs.css'
const Api = lazy(() => import('./Reference'))
const topics = [
  ['Getting started', '/docs'],
  ['Working with graphs', '/docs/learn'],
  ['Run a workflow', '/docs/workflows'],
  ['Flow Studio', '/docs/flow-studio'],
  ['Feature directory', '/docs/features'],
  ['API reference', '/docs/api'],
]
const categories = [...new Set(features.map((f) => f.category))]
const categoryUrl = (category: string) =>
  '/docs/categories/' + category.toLowerCase().replace(/[^a-z0-9]+/g, '-')
const featureUrl = (slug: string) => '/docs/features/' + slug
export default function DocsSite({
  path,
  embedded = false,
}: {
  path: string
  embedded?: boolean
}) {
  const Article = embedded ? 'article' : 'main'
  const Heading = embedded ? 'h3' : 'h1'
  const currentCategory = categories.find((c) => path === categoryUrl(c))
  const [query, search] = useState(''),
    [category, filter] = useState('All categories')
  const feature = features.find((f) => featureUrl(f.slug) === path)
  const title =
    currentCategory ??
    feature?.name ??
    topics.find((t) => t[1] === path)?.[0] ??
    'Page not found'
  useEffect(() => {
    if (!embedded) document.title = title + ' · Freeflow Docs'
  }, [title, embedded])
  const rows = features.filter(
    (f) =>
      (!currentCategory || currentCategory === f.category) &&
      (category === 'All categories' || f.category === category) &&
      [f.name, f.category, f.description]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  return (
    <div className="docs">
      <a className="docs-skip" href="#article">
        Skip to content
      </a>
      {!embedded && (
        <header className="docs-bar">
          <a className="docs-brand" href="/docs">
            <img src="/favicon.svg" alt="" />
            Freeflow <span>Docs</span>
          </a>
          <nav aria-label="Site">
            <a href="/docs/features">Features</a>
            <a href="/docs/api">API</a>
            <a className="docs-action" href="/">
              Open Freeflow ↗
            </a>
          </nav>
        </header>
      )}
      <div className="docs-layout">
        <aside aria-label="Documentation navigation">
          <strong>Documentation</strong>
          {topics.map(([label, href]) => (
            <a
              key={href}
              href={href}
              aria-current={path === href ? 'page' : undefined}
            >
              {label}
            </a>
          ))}
          <strong>Browse by category</strong>
          {categories.map((c) => (
            <a
              key={c}
              href={categoryUrl(c)}
              aria-current={currentCategory === c ? 'page' : undefined}
            >
              {c}
            </a>
          ))}
        </aside>
        <Article id="article" className="docs-article">
          <div className="docs-crumb">
            <a href="/docs">Docs</a> /{' '}
            {feature ? (
              <a href={categoryUrl(feature.category)}>{feature.category}</a>
            ) : (
              title
            )}
          </div>
          <Heading className="doc-title">{title}</Heading>
          {path === '/docs' ? (
            <GettingStarted />
          ) : path === '/docs/learn' ? (
            <GraphGuide />
          ) : path === '/docs/workflows' ? (
            <WorkflowGuide />
          ) : path === '/docs/flow-studio' ? (
            <StudioGuide />
          ) : path === '/docs/features' || currentCategory ? (
            <>
              <p className="docs-lead">
                Search by task or choose a category. Each guide links to a
                working example you can edit.
              </p>
              <div className="docs-filters">
                <label>
                  Search features
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                    placeholder="Search nodes, edges, layouts…"
                  />
                </label>
                {!currentCategory && (
                  <label>
                    Category
                    <select
                      value={category}
                      onChange={(e) => filter(e.target.value)}
                    >
                      {['All categories', ...categories].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              <output>
                {rows.length} {rows.length === 1 ? 'example' : 'examples'}
              </output>
              {categories.map((c) => {
                const group = rows.filter((f) => f.category === c)
                return (
                  group.length > 0 && (
                    <section key={c} id={c}>
                      <h2>{c}</h2>
                      <ul className="docs-list">
                        {group.map((f) => (
                          <li key={f.id}>
                            <a href={featureUrl(f.slug)}>{f.name}</a>
                            <p>{f.description}</p>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )
                )
              })}
              {!rows.length && <p>Try a different search or category.</p>}
            </>
          ) : feature ? (
            <>
              <p className="docs-lead">{feature.description}</p>
              <a className="docs-action" href={'/canvas/' + feature.slug}>
                Open live example ↗
              </a>
              <h2>Try it</h2>
              <ol>
                {feature.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <ExampleScreenshot id={feature.id} />
              {feature.implementation && (
                <>
                  <h2>Implementation guide</h2>
                  <ol>
                    {feature.implementation.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </>
              )}
              {feature.archive && (
                <p>
                  <a href={'/downloads/freeflow-' + feature.archive + '.zip'}>
                    Download example source (.zip)
                  </a>
                </p>
              )}
              <h2>Related examples</h2>
              <div className="docs-related">
                {features
                  .filter(
                    (f) => f.category === feature.category && f !== feature,
                  )
                  .slice(0, 5)
                  .map((f) => (
                    <a key={f.id} href={featureUrl(f.slug)}>
                      {f.name} →
                    </a>
                  ))}
                <a href="/docs/features">All features →</a>
              </div>
            </>
          ) : path === '/docs/api' ? (
            <Suspense fallback={<p>Loading reference…</p>}>
              <Api />
            </Suspense>
          ) : (
            <p>
              That documentation page could not be found.{' '}
              <a href="/docs/features">Browse the feature directory.</a>
            </p>
          )}
        </Article>
      </div>
    </div>
  )
}
