import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './freeflow/tokens.css'
import './index.css'
import { routePageWheel } from './ui-showcase/pageWheel'
import Routes from './Routes'
import {
  pageSelection,
  rememberedSelection,
  type PageSelection,
} from './routing/pageSelection'

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Root element #root not found in index.html')
}

document.addEventListener('wheel', routePageWheel, {
  capture: true,
  passive: false,
})
const url = new URL(location.href)
const root = createRoot(rootElement)
if (/^\/docs(?:\/|$)/.test(url.pathname)) {
  const DocsSite = lazy(() => import('./docs/DocsSite'))
  root.render(
    <StrictMode>
      <Suspense fallback={<main>Loading documentation…</main>}>
        <DocsSite path={url.pathname.replace(/\/+$/, '')} />
      </Suspense>
    </StrictMode>,
  )
} else if (/^\/flow-studio(?:\/|$)/.test(url.pathname)) {
  const FlowStudioPage = lazy(() => import('./flow-studio/FlowStudioPage'))
  root.render(
    <StrictMode>
      <Suspense fallback={<main>Loading Flow Studio…</main>}>
        <FlowStudioPage />
      </Suspense>
    </StrictMode>,
  )
} else {
  const previous = history.state?.freeflow as PageSelection | undefined
  const initial =
    url.pathname === '/' && !url.search && !url.hash && previous
      ? previous
      : pageSelection(url)
  history.replaceState({ freeflow: rememberedSelection(initial) }, '', '/')
  root.render(
    <StrictMode>
      <Routes
        initial={initial}
        landing={
          initial.demo === 'custom' || url.pathname.startsWith('/canvas/')
        }
      />
    </StrictMode>,
  )
}
