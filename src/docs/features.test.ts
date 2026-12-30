import { expect, it } from 'vitest'
import { features } from './features'
import { pageSelection } from '../routing/pageSelection'
it('documents each board example and resolves each canvas link to the original feature', () => {
  expect(features).toHaveLength(92)
  expect(new Set(features.map((f) => f.slug)).size).toBe(features.length)
  for (const feature of features) {
    expect(feature.slug).toMatch(/^(example-|native-|component-|workflow$|ai$)/)
    expect(feature.description.trim()).not.toBe('')
    expect(feature.steps.length, feature.id).toBeGreaterThan(0)
    expect(
      pageSelection(new URL('/canvas/' + feature.slug, 'http://localhost')),
    ).toEqual({ demo: 'custom', focus: feature.id })
  }
})

it('explains every runtime export in the API reference', async () => {
  const { default: entries } = await import('virtual:freeflow-reference')
  const { apiNotes } = await import('./apiNotes')
  for (const entry of entries.filter((entry) => entry.kind !== 'Type')) {
    expect(apiNotes[entry.name], entry.name).toBeTruthy()
  }
})
