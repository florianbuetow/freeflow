import { liveFeatures } from '../ui-showcase/liveFeatures'
import { guides } from '../demos/guides'
import { featureNotes } from './featureNotes'
export const features = liveFeatures.map((feature) => {
  const key = feature.id.startsWith('component:')
    ? feature.id
    : feature.id.split(':').pop()!
  const guide = Object.hasOwn(guides, key)
    ? guides[key as keyof typeof guides]
    : undefined
  const notes = featureNotes[key]
  if (!notes) throw new Error('Missing documentation for ' + feature.id)
  const [description, ...steps] = notes.split(/(?<=\.) /)
  return {
    ...feature,
    archive:
      feature.id.startsWith('component:') ||
      feature.id === 'native:collaboration'
        ? undefined
        : key,
    slug: feature.id.replace(':', '-'),
    name: feature.name[0].toUpperCase() + feature.name.slice(1),
    description,
    steps,
    implementation: guide?.steps,
  }
})
