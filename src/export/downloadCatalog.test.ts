import { expect, it } from 'vitest'
import { archiveRequest } from './downloadCatalog'

it('recognizes valid encoded source-project paths', () => {
  expect(archiveRequest('/downloads/%66reeflow-Shapes.zip?cache=off')).toBe(
    'shapes',
  )
  expect(archiveRequest('/downloads/freeflow-elk-tree.zip')).toBe('elk-tree')
  expect(archiveRequest('/api/workspace/account')).toBeUndefined()
})
