import { lazy, Suspense } from 'react'
import { homeSelection, type PageSelection } from './routing/pageSelection'
const Landing = lazy(() => import('./landing/Landing'))
const Showcase = lazy(() => import('./ui-showcase/Showcase'))
export default function Routes({
  initial = homeSelection,
  landing = initial.demo === 'custom',
}: {
  initial?: PageSelection
  landing?: boolean
}) {
  return (
    <Suspense fallback={<main aria-busy="true">Loading…</main>}>
      {landing ? <Landing initial={initial} /> : <Showcase initial={initial} />}
    </Suspense>
  )
}
