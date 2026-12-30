import {
  exampleDownloads,
  demoDownloads,
  nativePreviewFeatures,
} from '../export/downloadCatalog'
import { exampleCatalog } from '../examples/inventory'

const projects = new Set<string>([...exampleDownloads, ...demoDownloads])
export interface PageSelection {
  demo: string
  focus?: string
  room?: string
  example?: string
  workspace?: string
}
export const homeSelection: PageSelection = { demo: 'custom' }

function demoKey(route: string) {
  const url = new URL(route, 'http://localhost')
  const example = url.searchParams.get('example')
  if (url.pathname === '/examples' && example && projects.has(example))
    return 'example:' + example
  const native = url.pathname.split('/')[2]
  if (
    url.pathname.startsWith('/examples/') &&
    nativePreviewFeatures.some((id) => id === native)
  )
    return 'native:' + native
  return undefined
}

export function pageSelection(url: URL): PageSelection {
  const path = url.pathname.replace(/\/+$/, '')
  if (path.startsWith('/canvas/')) {
    const key = path.slice('/canvas/'.length)
    const focus = key.replace(/^(native|example|component)-/, '$1:')
    return { demo: 'custom', focus }
  }
  if (!path || path === '/components') return homeSelection
  const share = /^\/rooms\/(native|yjs)\/([a-zA-Z0-9_-]{1,80})$/.exec(path)
  if (share)
    return {
      demo:
        share[1] === 'native'
          ? 'native:collaboration'
          : 'example:collaborative',
      room: share[2],
    }
  const room = url.searchParams.get('room')
  const roomState = room && /^[a-zA-Z0-9_-]{1,80}$/.test(room) ? { room } : {}
  if (path === '/examples') {
    const example = url.searchParams.get('example')
    return {
      demo: 'examples',
      example: example && projects.has(example) ? example : undefined,
      ...roomState,
    }
  }
  const key = demoKey(url.href)
  if (key) return { demo: key, ...roomState }
  if (
    /^\/workspace(?:\/(?:plans|sign-in|dashboard|support|team|account|invite|email-signin|reset-password))?$/.test(
      path,
    )
  )
    return { demo: 'workspace', workspace: path + url.search }
  return homeSelection
}
export const playgroundChoices = exampleCatalog.map((item) => {
  const id = demoKey(item.route)
  if (!id) throw new Error('Missing component demo: ' + item.name)
  return { ...item, id }
})

export function rememberedSelection(selection: PageSelection): PageSelection {
  if (selection.workspace) {
    const target = new URL(selection.workspace, 'http://localhost')
    if (
      target.searchParams.has('token') ||
      target.searchParams.has('returnTo') ||
      target.searchParams.has('redirectTo')
    )
      return { ...selection, workspace: '/workspace/dashboard' }
  }
  return selection
}
