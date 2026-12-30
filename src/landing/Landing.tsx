import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { features } from '../docs/features'
import { Modal } from '../editor/Modal'
import {
  BUILTIN_THEMES,
  FreeflowProvider,
  FreeflowThemeScope,
  resolveTheme,
  themeStyleVariables,
} from '../freeflow/index'
import { FeatureCardCanvas } from '../ui-showcase/FeatureCardCanvas'
import { DemoFrame } from '../ui-showcase/DemoFrame'
import { PlaygroundDemo } from '../ui-showcase/PlaygroundDemo'
import type { PageSelection } from '../routing/pageSelection'
import { FlowStudio } from '../flow-studio/index'
import './landing.css'

const DocsSite = lazy(() => import('../docs/DocsSite'))
const categories = [...new Set(features.map((f) => f.category))]

function jump(section: string) {
  const target = document.getElementById(section)
  if (target) {
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'start' })
  }
}

export default function Landing({ initial }: { initial: PageSelection }) {
  const landing = useRef<HTMLDivElement>(null)
  const [doc, setDoc] = useState('/docs')
  const [query, search] = useState('')
  const [category, filter] = useState('')
  const [focused, setFocused] = useState<string | null>(initial.focus ?? null)
  const [maximised, setMaximised] = useState<string | null>(null)
  const [refitCounts, setRefitCounts] = useState<Record<string, number>>({})
  const [themeId, setThemeId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('freeflow-global-theme')
      return saved && BUILTIN_THEMES.some((t) => t.id === saved) ? saved : ''
    } catch {
      return ''
    }
  })
  const activeTheme = themeId ? resolveTheme(themeId) : null
  const maximisedFeature = maximised
    ? (features.find((f) => f.id === maximised) ?? null)
    : null

  useEffect(() => {
    try {
      if (themeId) localStorage.setItem('freeflow-global-theme', themeId)
      else localStorage.removeItem('freeflow-global-theme')
    } catch {
      // Ignore storage errors in restricted browsing contexts
    }
  }, [themeId])

  const closeMaximised = useCallback(() => {
    setMaximised((current) => {
      if (current) {
        setRefitCounts((counts) => ({
          ...counts,
          [current]: (counts[current] ?? 0) + 1,
        }))
      }
      return null
    })
  }, [])

  useEffect(() => {
    if (!maximisedFeature) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [maximisedFeature])

  const focusFeature = useCallback((featureId: string) => {
    setFocused(featureId)
    search('')
    filter('')
  }, [])

  const navigate = useCallback(
    (path: string) => {
      if (path.startsWith('/docs')) {
        setDoc(path)
        jump('documentation')
        return
      }
      if (path.startsWith('/canvas/')) {
        const feature = features.find((f) => path === '/canvas/' + f.slug)
        if (feature) {
          focusFeature(feature.id)
          return
        }
      }
      window.location.assign(path)
    },
    [focusFeature],
  )

  useEffect(() => {
    if (!focused) return
    const card = landing.current?.querySelector<HTMLElement>(
      `[data-feature="${CSS.escape(focused)}"]`,
    )
    if (card) {
      card.focus({ preventScroll: true })
      card.scrollIntoView({ block: 'center' })
    }
  }, [focused, query, category])

  useEffect(() => {
    const el = landing.current
    function follow(event: MouseEvent) {
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.defaultPrevented
      )
        return
      const link =
        event.target instanceof Element ? event.target.closest('a[href]') : null
      if (
        !(link instanceof HTMLAnchorElement) ||
        link.origin !== location.origin ||
        link.target === '_blank' ||
        link.download
      )
        return
      if (link.pathname.startsWith('/docs')) {
        event.preventDefault()
        setDoc(link.pathname)
        jump('documentation')
        return
      }
      if (link.pathname.startsWith('/canvas/')) {
        const feature = features.find(
          (f) => link.pathname === '/canvas/' + f.slug,
        )
        if (feature) {
          event.preventDefault()
          focusFeature(feature.id)
        }
        return
      }
      if (
        link.pathname === '/' &&
        link.closest('#documentation') &&
        !link.hash
      ) {
        event.preventDefault()
        jump('features')
        return
      }
      if (
        link.hash &&
        link.pathname === '/' &&
        ['#home', '#flow-studio', '#features', '#documentation'].includes(
          link.hash,
        )
      ) {
        event.preventDefault()
        jump(link.hash.slice(1))
      }
    }
    el?.addEventListener('click', follow)
    return () => el?.removeEventListener('click', follow)
  }, [focusFeature])

  const rows = features.filter(
    (f) =>
      (!category || f.category === category) &&
      [f.name, f.category, f.description]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )

  const landingClasses = [
    'landing',
    activeTheme ? 'ff-theme' : '',
    activeTheme?.className ?? '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <FreeflowThemeScope theme={activeTheme}>
      <div
        className={landingClasses}
        ref={landing}
        data-ff-theme={activeTheme?.id}
        data-ff-theme-scheme={activeTheme?.scheme}
        style={activeTheme ? themeStyleVariables(activeTheme) : undefined}
      >
        <a className="land-skip" href="#features">
          Skip to features
        </a>
        <header className="land-bar" id="home" tabIndex={-1}>
          <a className="land-brand" href="#home">
            <img src="/favicon.svg" alt="" />
            Freeflow
          </a>
          <nav aria-label="Page sections">
            <a href="#flow-studio">Flow Studio</a>
            <a href="#features">Features</a>
            <a href="#documentation">Docs</a>
            <select
              aria-label="Theme"
              className="land-theme-select"
              value={themeId}
              onChange={(event) => setThemeId(event.target.value)}
            >
              <option value="">Theme: Default</option>
              {BUILTIN_THEMES.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  Theme: {preset.name}
                </option>
              ))}
            </select>
          </nav>
        </header>
        <main className="land-main">
          <section className="land-hero" aria-labelledby="land-title">
            <div className="land-intro">
              <h1 id="land-title">
                Interactive graphs
                <br />
                for React<span>.</span>
              </h1>
              <p>
                Build node diagrams, connect data, and run workflows. Explore
                every component and setting in its own live canvas.
              </p>
              <div className="land-actions">
                <a className="land-primary" href="#features">
                  Explore live demos ↓
                </a>
                <a href="#documentation">Read docs →</a>
              </div>
            </div>
            <div className="land-map" aria-label="Featured examples">
              <svg
                viewBox="0 0 400 240"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path d="M66 120H135Q145 120 145 110V70Q145 60 155 60H345 M66 120H135Q145 120 145 130V170Q145 180 155 180H345" />
              </svg>
              <a
                className="land-map-input"
                href="/canvas/native-feature-overview"
              >
                Input
              </a>
              <a className="land-map-flow" href="/canvas/workflow">
                Workflow <span>↗</span>
              </a>
              <a className="land-map-ai" href="/canvas/ai">
                AI workflow <span>↗</span>
              </a>
            </div>
          </section>
          <section
            tabIndex={-1}
            id="flow-studio"
            className="land-flow-studio"
            aria-labelledby="land-fs-title"
          >
            <div className="land-fs-head">
              <div>
                <small>Featured full-stack editor</small>
                <h2 id="land-fs-title">Flow Studio</h2>
                <p>
                  Compose multi-step workflows with configurable sidebars,
                  schema forms, variable references, live run telemetry, and
                  human approval pauses backed by a pluggable execution
                  interface.
                </p>
              </div>
              <a
                className="land-card-maximise"
                href="/flow-studio"
                aria-label="Maximise Flow Studio"
              >
                Maximise ⤢
              </a>
            </div>
            <div className="land-fs-stage">
              <FlowStudio.Root persistence="localStorage" />
            </div>
          </section>
          <section tabIndex={-1} id="features" className="land-directory">
            <div className="land-title">
              <h2>Feature directory</h2>
              <output>
                {rows.length === features.length
                  ? features.length
                  : rows.length + ' of ' + features.length}{' '}
                live examples
              </output>
            </div>
            <div className="land-filters">
              <label>
                Find a feature
                <input
                  type="search"
                  placeholder="Search features…"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              <label>
                Category
                <select
                  value={category}
                  onChange={(e) => filter(e.target.value)}
                >
                  <option value="">All categories</option>
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>
            <section className="land-results" aria-label="Feature results">
              {rows.map((f, index) => (
                <article
                  key={f.id}
                  data-feature={f.id}
                  tabIndex={-1}
                  className={`land-feature-card${focused === f.id ? ' is-focused' : ''}`}
                >
                  <div className="land-card-head">
                    <small>{f.category}</small>
                    <h3>
                      <button
                        type="button"
                        className="land-card-trigger"
                        onClick={() => setMaximised(f.id)}
                      >
                        {f.name}
                      </button>
                    </h3>
                    <p>{f.description}</p>
                  </div>
                  <FeatureCardCanvas
                    featureId={f.id}
                    name={f.name}
                    eager={focused === f.id || index < 2}
                    refitKey={refitCounts[f.id] ?? 0}
                    navigate={navigate}
                  />
                  <div className="land-card-actions">
                    <button
                      type="button"
                      className="land-card-maximise"
                      aria-label={'Maximise ' + f.name}
                      onClick={() => setMaximised(f.id)}
                    >
                      Maximise ⤢
                    </button>
                    <a
                      href={'/docs/features/' + f.slug}
                      aria-label={'Read guide for ' + f.name}
                    >
                      Read guide
                    </a>
                  </div>
                </article>
              ))}
              {!rows.length && <p>No features match these filters.</p>}
            </section>
          </section>
          <section
            tabIndex={-1}
            id="documentation"
            className="land-docs"
            aria-label="Documentation"
          >
            <div className="land-section-head">
              <h2>Documentation</h2>
            </div>
            <Suspense fallback={<p>Loading documentation…</p>}>
              <DocsSite path={doc} key={doc} embedded />
            </Suspense>
          </section>
        </main>
        <footer className="land-footer">
          <a className="land-brand" href="#home">
            <img src="/favicon.svg" alt="" />
            Freeflow
          </a>
          {import.meta.env.PROD && (
            <a href="/THIRD-PARTY-NOTICES.txt">Third-party notices</a>
          )}
          <a href="#home">Back to top ↑</a>
        </footer>
        {maximisedFeature && (
          <div className="land-maximised">
            <Modal
              label={maximisedFeature.name + ' full view'}
              onDismiss={closeMaximised}
            >
              <DemoFrame
                category={maximisedFeature.category}
                title={maximisedFeature.name}
                description={maximisedFeature.description}
                actions={
                  <>
                    <a
                      href={'/docs/features/' + maximisedFeature.slug}
                      onClick={closeMaximised}
                    >
                      Read guide
                    </a>
                    <button
                      type="button"
                      className="land-maximised-close"
                      onClick={closeMaximised}
                      aria-label={'Close ' + maximisedFeature.name}
                    >
                      Close ✕
                    </button>
                  </>
                }
              >
                <div className="land-maximised-canvas">
                  <FreeflowProvider initialMinZoom={0.1}>
                    <PlaygroundDemo
                      selection={{ demo: maximisedFeature.id }}
                      navigate={(path) => {
                        closeMaximised()
                        navigate(path)
                      }}
                      promptForKey={false}
                    />
                  </FreeflowProvider>
                </div>
              </DemoFrame>
            </Modal>
          </div>
        )}
      </div>
    </FreeflowThemeScope>
  )
}
