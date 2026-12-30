import type { Edge } from '../freeflow/types'
import { APICallError, generateImage, streamText } from 'ai'
import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import type { Block } from './templateData'
export type NodeRunState =
  | { status: 'running'; output?: string }
  | { status: 'skipped' | 'cancelled' }
  | { status: 'success'; output: string }
  | { status: 'error'; error: string }
interface Provider {
  endpoint: string
  imageEndpoint: string
  apiKey: string
  textModel: string
  imageModel: string
}
type BlockGenerator = (
  node: Block,
  input: string,
  system: string,
  provider: Provider,
  signal: AbortSignal,
  onStream: (output: string) => void,
) => Promise<string>

export interface RunOptions {
  nodes: Block[]
  edges: Edge[]
  provider: Provider
  signal: AbortSignal
  onNodeState: (id: string, state: NodeRunState) => void
  targetId?: string
  generator?: BlockGenerator
}
function order(nodes: Block[], edges: Edge[], targetId?: string) {
  const incoming = new Map(nodes.map((n) => [n.id, [] as Edge[]]))
  for (const e of edges) {
    if (!incoming.has(e.source) || !incoming.has(e.target))
      throw new Error('A connection references a missing node')
    incoming.get(e.target)!.push(e)
  }
  const ordered: Block[] = [],
    done = new Set<string>(),
    visiting = new Set<string>(),
    lookup = new Map(nodes.map((n) => [n.id, n]))
  function visit(id: string) {
    if (done.has(id)) return
    if (visiting.has(id)) throw new Error('Workflow contains a cycle')
    const node = lookup.get(id)
    if (!node) throw new Error('Unknown run target')
    visiting.add(id)
    for (const edge of incoming.get(id)!) visit(edge.source)
    visiting.delete(id)
    done.add(id)
    ordered.push(node)
  }
  if (targetId && lookup.get(targetId)?.data.kind === 'trigger') {
    const targets = new Set([targetId])
    for (const id of targets) {
      for (const edge of edges) if (edge.source === id) targets.add(edge.target)
    }
    for (const id of targets) visit(id)
  } else if (targetId) visit(targetId)
  else for (const n of nodes) visit(n.id)
  return { ordered, incoming }
}
async function generate(
  n: Block,
  prompt: string,
  system: string,
  provider: Provider,
  signal: AbortSignal,
  progress: (value: string) => void,
) {
  const image = n.data.kind === 'generateImage',
    endpoint = image ? provider.imageEndpoint : provider.endpoint,
    model =
      n.data.model.trim() ||
      (image ? provider.imageModel : provider.textModel).trim()
  if (!endpoint || !model)
    throw new Error(
      'Configure the ' +
        (image ? 'image' : 'text') +
        ' endpoint and model in Settings',
    )
  const url = new URL(endpoint)
  if (!['http:', 'https:'].includes(url.protocol))
    throw new Error('Provider endpoint must use HTTP or HTTPS')
  if (url.hostname === 'api.openai.com' && !provider.apiKey.trim())
    throw new Error('Enter an OpenAI API key in Settings')
  const client = createOpenAICompatible({
    name: 'workflow',
    baseURL: url.origin,
    apiKey: provider.apiKey || undefined,
    fetch: async (target, options) => {
      // The settings accept full endpoints. The SDK supplies the method, body,
      // and cancellation signal while image downloads keep their own URL.
      if (options?.method !== 'POST') return fetch(target, options)
      const response = await fetch(url.href, options)
      if (!response.ok)
        throw new Error(
          'Provider request failed with status ' + response.status,
        )
      if (
        image ||
        !response.headers.get('content-type')?.includes('application/json')
      )
        return response

      // Some compatible endpoints return a single completion despite stream=true.
      const result = await response.json()
      const text = result.choices?.[0]?.message?.content
      if (typeof text !== 'string')
        throw new Error('Text provider returned no message')
      const chunk = {
        choices: [
          { index: 0, delta: { content: text }, finish_reason: 'stop' },
        ],
      }
      return new Response(
        'data: ' + JSON.stringify(chunk) + '\n\ndata: [DONE]\n\n',
        {
          headers: { 'Content-Type': 'text/event-stream' },
        },
      )
    },
  })
  try {
    if (image) {
      const size = n.data.size
      if (!isImageSize(size)) throw new Error('Invalid image dimensions')
      const { image: result } = await generateImage({
        model: client.imageModel(model),
        prompt,
        size,
        abortSignal: signal,
        maxRetries: 0,
      })
      return 'data:' + result.mediaType + ';base64,' + result.base64
    }

    const result = streamText({
      model: client.chatModel(model),
      prompt,
      ...(system ? { system } : {}),
      temperature: n.data.temperature,
      abortSignal: signal,
      maxRetries: 0,
    })
    let output = ''
    for await (const part of result.fullStream) {
      if (part.type === 'error') throw part.error
      if (part.type === 'text-delta') {
        output += part.text
        progress(output)
      }
    }
    signal.throwIfAborted()
    if (!output) throw new Error('Text provider returned no streamed message')
    return output
  } catch (error) {
    if (APICallError.isInstance(error) && error.cause instanceof Error)
      throw error.cause
    throw error
  }
}
function isImageSize(value: string): value is `${number}x${number}` {
  return /^[1-9]\d*x[1-9]\d*$/.test(value)
}

export async function executeWorkflow({
  nodes,
  edges,
  provider,
  signal,
  onNodeState,
  targetId,
  generator = generate,
}: RunOptions) {
  const { ordered, incoming } = order(nodes, edges, targetId),
    outputs = new Map<string, string>(),
    branches = new Map<string, string>()
  for (const n of ordered) {
    if (signal.aborted) {
      onNodeState(n.id, { status: 'cancelled' })
      return outputs
    }
    const all = incoming.get(n.id)!,
      active = all.filter(
        (e) =>
          outputs.has(e.source) &&
          (!branches.has(e.source) ||
            branches.get(e.source) === e.sourceHandle),
      )
    if (all.length && !active.length) {
      onNodeState(n.id, { status: 'skipped' })
      continue
    }
    onNodeState(n.id, { status: 'running' })
    try {
      const values = active
        .filter(
          (e) =>
            e.targetHandle !== 'trigger-input' &&
            e.targetHandle !== 'text-system',
        )
        .map((e) => outputs.get(e.source)!)
      const input = values.join('\n') || n.data.value
      let result = input
      switch (n.data.kind) {
        case 'branch':
          branches.set(
            n.id,
            String(
              input.toLowerCase().includes(n.data.condition.toLowerCase()),
            ),
          )
          break
        case 'transform':
          result =
            n.data.transform === 'trim'
              ? input.trim()
              : n.data.transform === 'lowercase'
                ? input.toLowerCase()
                : input.toUpperCase()
          break
        case 'trigger':
          result = 'Triggered'
          break
        case 'generateText':
        case 'generateImage': {
          if (!input.trim())
            throw new Error(n.data.label + ' requires a prompt')
          const system = active
            .filter((e) => e.targetHandle === 'text-system')
            .map((e) => outputs.get(e.source))
            .join('\n')
          result = await generator(
            n,
            input,
            system,
            provider,
            signal,
            (output) => onNodeState(n.id, { status: 'running', output }),
          )
          break
        }
      }
      if (signal.aborted) {
        onNodeState(n.id, { status: 'cancelled' })
        return outputs
      }
      outputs.set(n.id, result)
      onNodeState(n.id, { status: 'success', output: result })
    } catch (error) {
      if (signal.aborted) {
        onNodeState(n.id, { status: 'cancelled' })
        return outputs
      }
      onNodeState(n.id, {
        status: 'error',
        error: error instanceof Error ? error.message : String(error),
      })
      throw error
    }
  }
  return outputs
}
