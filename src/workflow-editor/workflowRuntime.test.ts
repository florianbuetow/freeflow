import { afterEach, describe, expect, it, vi } from 'vitest'
import { executeWorkflow, type NodeRunState } from './workflowRuntime'
import { makeBlock, template } from './templateData'
const provider = {
  endpoint: 'http://localhost:9000/chat',
  imageEndpoint: 'http://localhost:9000/images',
  textModel: 'text-model',
  imageModel: 'image-model',
  apiKey: 'test-key',
}
const run = () => ({
  signal: new AbortController().signal,
  onNodeState: vi.fn(),
  provider,
})
afterEach(() => vi.unstubAllGlobals())
describe('Workflow execution', () => {
  it('runs only the selected branch and carries transformed results to outputs', async () => {
    const graph = template('workflow'),
      options = run(),
      values = await executeWorkflow({ ...graph, ...options })
    expect(values.get('accepted')).toBe('PRODUCT RELEASE')
    expect(values.has('other')).toBe(false)
    expect(options.onNodeState).toHaveBeenCalledWith('other', {
      status: 'skipped',
    })
  })
  it('combines upstream system and user text, applies model settings and renders returned image data', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ choices: [{ message: { content: 'Aurora' } }] }),
      )
      .mockResolvedValueOnce(Response.json({ data: [{ b64_json: 'AAAA' }] }))
    vi.stubGlobal('fetch', fetch)
    const graph = template('ai')
    graph.nodes[2].data.model = 'custom-text'
    graph.nodes[2].data.temperature = 0.3
    const values = await executeWorkflow({ ...graph, ...run() })
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
      model: 'custom-text',
      temperature: 0.3,
      stream: true,
      messages: [
        { role: 'system', content: graph.nodes[0].data.value },
        { role: 'user', content: graph.nodes[1].data.value },
      ],
    })
    expect(fetch.mock.calls[1][0]).toBe(provider.imageEndpoint)
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({
      prompt: 'Aurora',
      size: '256x256',
    })
    expect(values.get('image-model')).toBe('data:image/png;base64,AAAA')
    expect(values.get('field-caption')).toBe('Aurora')
    expect(fetch).toHaveBeenCalledTimes(2)
  })
  it('runs a single target with its dependencies', async () => {
    const graph = template('ai'),
      fetch = vi
        .fn()
        .mockResolvedValue(
          Response.json({ choices: [{ message: { content: 'ok' } }] }),
        )
    vi.stubGlobal('fetch', fetch)
    const values = await executeWorkflow({
      ...graph,
      ...run(),
      targetId: 'text-model',
    })
    expect(fetch).toHaveBeenCalledOnce()
    expect(values.has('image-model')).toBe(false)
  })
  it('uses the media type of the generated image bytes', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({ choices: [{ message: { content: 'Aurora' } }] }),
        )
        .mockResolvedValueOnce(
          Response.json({
            data: [
              {
                b64_json:
                  'R0lGODlhBAADAPAAABcgM9f2lCH5BAAAAAAALAAAAAAEAAMAAAIEhB1xVgA7',
              },
            ],
          }),
        ),
    )
    const values = await executeWorkflow({ ...template('ai'), ...run() })
    expect(values.get('image-model')).toMatch(/^data:image\/gif;base64,/)
  })
  it('preserves custom OpenAI-compatible endpoints without requiring a key', async () => {
    const graph = template('ai')
    const fetch = vi
      .fn()
      .mockResolvedValue(
        Response.json({ choices: [{ message: { content: 'local result' } }] }),
      )
    vi.stubGlobal('fetch', fetch)
    await executeWorkflow({
      ...graph,
      ...run(),
      provider: { ...provider, apiKey: '' },
      targetId: 'text-model',
    })
    expect(fetch.mock.calls[0][0]).toBe('http://localhost:9000/chat')
    const headers = new Headers(fetch.mock.calls[0][1].headers)
    expect(headers.get('content-type')).toBe('application/json')
    expect(headers.has('authorization')).toBe(false)
  })
  it('rejects invalid graphs, missing input and provider failures', async () => {
    const graph = template('ai'),
      options = run()
    await expect(
      executeWorkflow({
        ...graph,
        ...options,
        edges: [
          ...graph.edges,
          { id: 'cycle', source: 'image-model', target: 'topic' },
        ],
      }),
    ).rejects.toThrow('cycle')
    await expect(
      executeWorkflow({
        ...options,
        nodes: [makeBlock('a', 'generateText', 0, 0)],
        edges: [],
      }),
    ).rejects.toThrow('requires a prompt')
    await expect(
      executeWorkflow({
        ...graph,
        ...options,
        provider: { ...provider, endpoint: '' },
      }),
    ).rejects.toThrow('Configure')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('', { status: 401 })),
    )
    await expect(executeWorkflow({ ...graph, ...options })).rejects.toThrow(
      '401',
    )
  })
  it('cancels the active node when a request aborts', async () => {
    const controller = new AbortController(),
      options = run()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        controller.abort()
        throw new Error('Abort')
      }),
    )
    await executeWorkflow({
      ...template('ai'),
      ...options,
      signal: controller.signal,
    })
    expect(options.onNodeState).toHaveBeenCalledWith('text-model', {
      status: 'cancelled',
    })
  })

  it('rejects stale targets and dangling connections before running nodes', async () => {
    const graph = template('workflow')
    const options = run()
    await expect(
      executeWorkflow({ ...graph, ...options, targetId: 'missing' }),
    ).rejects.toThrow('Unknown run target')
    await expect(
      executeWorkflow({
        ...graph,
        ...options,
        edges: [{ id: 'missing', source: 'start', target: 'removed' }],
      }),
    ).rejects.toThrow('A connection references a missing node')
    expect(options.onNodeState).not.toHaveBeenCalled()
  })

  it('trims and lowercases text before following the false branch', async () => {
    const graph = template('workflow')
    graph.nodes[0].data.value = '  INTERNAL DRAFT  '
    const trim = makeBlock('trim', 'transform', 0, 0)
    trim.data.transform = 'trim'
    const normalize = makeBlock('normalize', 'transform', 0, 0)
    normalize.data.transform = 'lowercase'
    graph.nodes.push(trim, normalize)
    graph.edges = [
      ...graph.edges.filter((edge) => edge.source !== 'start'),
      { id: 'e1', source: 'start', target: trim.id },
      { id: 'e2', source: trim.id, target: normalize.id },
      { id: 'e3', source: normalize.id, target: 'decision' },
    ]
    const values = await executeWorkflow({ ...graph, ...run() })
    expect(values.get('other')).toBe('internal draft')
    expect(values.has('accepted')).toBe(false)
  })

  it.each(['before', 'during'])(
    'cancels a run %s its first node can produce an output',
    async (when) => {
      const controller = new AbortController()
      const onNodeState = vi.fn((_id: string, state: NodeRunState) => {
        if (when === 'during' && state.status === 'running') controller.abort()
      })
      if (when === 'before') controller.abort()
      const values = await executeWorkflow({
        ...template('workflow'),
        ...run(),
        signal: controller.signal,
        onNodeState,
      })
      expect(values.size).toBe(0)
      expect(onNodeState).toHaveBeenLastCalledWith('start', {
        status: 'cancelled',
      })
    },
  )

  it('validates provider settings before sending requests', async () => {
    const request = vi.fn()
    vi.stubGlobal('fetch', request)
    const text = makeBlock('text', 'generateText', 0, 0, 'Write a scene')
    const image = makeBlock('image', 'generateImage', 0, 0, 'Draw a scene')
    const options = { ...run(), nodes: [text], edges: [] }
    await expect(
      executeWorkflow({
        ...options,
        provider: { ...provider, endpoint: 'file:///local' },
      }),
    ).rejects.toThrow('Provider endpoint must use HTTP or HTTPS')
    await expect(
      executeWorkflow({
        ...options,
        provider: {
          ...provider,
          endpoint: 'https://api.openai.com/v1/chat/completions',
          apiKey: '',
        },
      }),
    ).rejects.toThrow('Enter an OpenAI API key in Settings')
    await expect(
      executeWorkflow({
        ...options,
        nodes: [image],
        provider: { ...provider, imageEndpoint: '' },
      }),
    ).rejects.toThrow('Configure the image endpoint')
    image.data.size = 'square'
    await expect(
      executeWorkflow({ ...options, nodes: [image] }),
    ).rejects.toThrow('Invalid image dimensions')
    expect(request).not.toHaveBeenCalled()
  })

  it('reports an empty stream or a missing text message in the running node', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ choices: [] }))
      .mockResolvedValueOnce(
        new Response(
          'data: {"choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
          { headers: { 'content-type': 'text/event-stream' } },
        ),
      )
    vi.stubGlobal('fetch', request)
    const node = makeBlock('text', 'generateText', 0, 0, 'Write a scene')
    const options = { ...run(), nodes: [node], edges: [] }
    for (const error of [
      'Text provider returned no message',
      'Text provider returned no streamed message',
    ]) {
      await expect(executeWorkflow(options)).rejects.toThrow(error)
      expect(options.onNodeState).toHaveBeenLastCalledWith('text', {
        status: 'error',
        error,
      })
    }
  })
})

it('streams text across split UTF-8 frames and executes all descendants of a trigger', async () => {
  const graph = template('ai')
  graph.nodes.push(makeBlock('trigger', 'trigger', 0, 0))
  graph.edges.push({
    id: 'signal',
    source: 'trigger',
    sourceHandle: 'trigger-output',
    target: 'text-model',
    targetHandle: 'trigger-input',
  })
  const bytes = new TextEncoder().encode(
    'data: {"choices":[{"delta":{"content":"星"}}]}\r\n\r\ndata: {"choices":[{"delta":{"content":" sky"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
  )
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < bytes.length; i += 7)
        controller.enqueue(bytes.slice(i, i + 7))
      controller.close()
    },
  })
  const mock = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(stream, {
        headers: { 'Content-Type': 'text/event-stream' },
      }),
    )
    .mockResolvedValueOnce(
      Response.json({ data: [{ url: 'https://example.test/sky.png' }] }),
    )
    .mockResolvedValueOnce(
      new Response(
        Uint8Array.from(
          atob('R0lGODlhBAADAPAAABcgM9f2lCH5BAAAAAAALAAAAAAEAAMAAAIEhB1xVgA7'),
          (byte) => byte.charCodeAt(0),
        ),
      ),
    )
  vi.stubGlobal('fetch', mock)
  const options = run(),
    values = await executeWorkflow({
      ...graph,
      ...options,
      targetId: 'trigger',
    })
  expect(options.onNodeState).toHaveBeenCalledWith('text-model', {
    status: 'running',
    output: '星',
  })
  expect(values.get('text-model')).toBe('星 sky')
  expect(new Request(mock.mock.calls[2][0]).url).toBe(
    'https://example.test/sky.png',
  )
  expect(values.get('image-model')).toMatch(/^data:image\/gif;base64,/)
})
